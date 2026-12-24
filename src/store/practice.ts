/**
 * Her practice in the games on her wall (plan §8), kept in `profile_setting` under keys DEFAULTS
 * does not have, so the child's settings screen can never write them. No migration: the table
 * exists since v7. What her stars mean is stars.ts; here they are stored.
 *
 *   practice.rounds  every finished round, the newest 2000: the parent's week, and what fits her
 *   practice.stars   her stars per "game:level", their own value: they never go down
 *   practice.missed  what she got wrong, per "game:level", until she gets it right another day
 *   practice.left    minutes in rounds she left; they count for nothing else
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";
import { advice, after, fitting, NONE, type Result, type Standing } from "./stars.ts";

/**
 * The parent's switch in /admin: do the games on her wall sleep from 19 to 7 with the wall's
 * light (ui/src/veggen/logic.ts, gamesAsleep)? They do until it is turned off.
 */
const SLEEP_KEY = "gamesSleep";
export const gamesSleep = (db: DatabaseSync, profileId: string): boolean => profileSettings(db, profileId)[SLEEP_KEY] !== false;
export const setGamesSleep = (db: DatabaseSync, profileId: string, on: boolean): void => setProfileSettings(db, profileId, { [SLEEP_KEY]: on });

const ROUNDS = "practice.rounds";
const STARS = "practice.stars";
const MISSED = "practice.missed";
const LEFT = "practice.left";
/** All of it, for a wall that starts anew (onboarding.ts, freshStart). */
export const PRACTICE_KEYS = [ROUNDS, STARS, MISSED, LEFT];
const CAP = 2000;
/** Missed questions kept per game and level: the newest. */
const MISSED_CAP = 30;
/** The words of what she missed are for the parent's week; a round older than this lets them go. */
const MISSED_WORDS_DAYS = 31;
/** A round the page could not deliver at once may come this much later (veggen/api.ts). */
const LATE_DAYS = 14;

export const SUBJECTS = ["matte", "norsk", "engelsk", "naturfag", "samfunnsfag"] as const;
export type Subject = (typeof SUBJECTS)[number];

/**
 * A question she got wrong, small enough to keep: the seed and the place in it that make it again
 * (ui/src/veggen/spill/round.ts), and `key`, which says it is still the same question. The games
 * may have been changed since.
 */
export interface MissedQuestion { seed: number; i: number; key: string }
interface KeptMissed extends MissedQuestion { at: string }

export interface Round {
  game: string; subject: string; level: number;
  /** Right at the first try, of the round's questions; the second time round is not in it. */
  right: number; asked: number; seconds: number;
  /** The page's own number for the round, so one sent twice is kept once. */
  id?: string;
  /** This is the highest level the game has. */
  top?: boolean;
  missed?: (MissedQuestion & { text: string })[];
  /** Keys she had right at the first try, or that no longer make a question. */
  known?: string[];
}
interface Kept {
  id?: string; game: string; subject: string; level: number; right: number; asked: number; seconds: number; at: string;
  /** Played under the star rule of 2026-12-24. A round without it also keeps what the old rule gave. */
  rule?: 2;
  top?: true;
  missed?: string[];
}
interface Left { at: string; game: string; subject: string; level: number; seconds: number }

/** Ukas øving (ukas.ts) goes with its week: no stars, no level. Its rounds are the parent's to see. */
export const ofTheWeek = (game: string): boolean => game.startsWith("ukas-");

const day = (at: string | Date): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const asResult = (r: Kept): Result & { level: number } => ({ right: r.right, asked: r.asked, level: r.level, day: day(r.at), ...(r.rule ? {} : { old: true }) });
const keyOf = (r: { game: string; level: number }) => `${r.game}:${r.level}`;

const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const record = <T>(v: unknown): Record<string, T> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, T>) : {});
const rounds = (db: DatabaseSync, profileId: string): Kept[] => list<Kept>(profileSettings(db, profileId)[ROUNDS]);

/** Where she stands per "game:level", from the rounds alone. */
function standings(all: readonly Kept[]): Record<string, Standing> {
  const out: Record<string, Standing> = {};
  for (const r of all) if (!ofTheWeek(r.game)) out[keyOf(r)] = after(out[keyOf(r)] ?? NONE, asResult(r));
  return out;
}

/**
 * Her stars: the greater of what is stored and what her rounds give. The first time there is
 * nothing stored, and this is the conversion of 2026-12-24: every old round is judged by the old
 * rule and by the new, and the best stands. It can be run again at any time and changes nothing,
 * also after a night back on the version before.
 */
function starsNow(stored: Record<string, number>, from: Record<string, Standing>): Record<string, number> {
  const out = { ...stored };
  for (const [k, s] of Object.entries(from)) out[k] = Math.max(out[k] ?? 0, s.stars);
  return out;
}

const small = (n: unknown, lo: number, hi: number): n is number => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;
const isMissed = (m: MissedQuestion): boolean => !!m && small(m.seed, 0, 0xffffffff) && small(m.i, 0, 99) && /^[a-z0-9]{1,16}$/.test(m.key);
const gameOk = (r: { game: string; subject: string; level: number }) =>
  /^[a-z0-9-]{1,32}$/.test(r.game) && (SUBJECTS as readonly string[]).includes(r.subject) && small(r.level, 1, 10);

/** false for a round that cannot be real; the page is told nothing more. `at` is when she finished it. */
export function recordRound(db: DatabaseSync, profileId: string, r: Round, at: Date = new Date()): boolean {
  const ok = gameOk(r) && small(r.asked, 1, 100) && small(r.right, 0, r.asked)
    && Number.isFinite(r.seconds) && r.seconds >= 0 && r.seconds <= 3 * 3600;
  if (!ok) return false;
  const have = profileSettings(db, profileId), before = list<Kept>(have[ROUNDS]);
  const id = typeof r.id === "string" && /^[a-z0-9-]{1,32}$/.test(r.id) ? r.id : undefined;
  if (id && before.some((x) => x.id === id)) return true;

  const missed = (r.missed ?? []).filter(isMissed).slice(0, 10);
  const words = missed.map((m) => String(m.text ?? "").trim().slice(0, 120)).filter(Boolean);
  const kept: Kept = {
    ...(id ? { id } : {}), game: r.game, subject: r.subject, level: r.level, right: r.right, asked: r.asked, seconds: Math.round(r.seconds),
    at: at.toISOString(), rule: 2, ...(r.top ? { top: true as const } : {}), ...(words.length ? { missed: words } : {}),
  };
  const oldest = new Date(at.getTime() - MISSED_WORDS_DAYS * 86_400_000).toISOString();
  const all = [...before, kept].sort((a, b) => a.at.localeCompare(b.at))
    .map((x) => { if (!x.missed || x.at >= oldest) return x; const { missed: _, ...rest } = x; return rest; });

  // What she missed comes back another day; what came back and was right has done its work.
  const waiting = record<KeptMissed[]>(have[MISSED]), known = new Set(list<string>(r.known).map(String)), k = keyOf(r), today = day(at);
  const mine = list<KeptMissed>(waiting[k]).filter((m) => !(known.has(m.key) && day(m.at) < today) && !missed.some((x) => x.key === m.key));
  const next = [...mine, ...missed.map((m) => ({ seed: m.seed, i: m.i, key: m.key, at: at.toISOString() }))].slice(-MISSED_CAP);
  const { [k]: _, ...others } = waiting;

  setProfileSettings(db, profileId, {
    [ROUNDS]: all.slice(-CAP),
    [STARS]: starsNow(record<number>(have[STARS]), standings(all)),
    [MISSED]: next.length ? { ...others, [k]: next } : others,
  });
  return true;
}

/** A round she left. It counts for nothing to her; the parent's minutes have it. */
export function recordLeft(db: DatabaseSync, profileId: string, r: { game: string; subject: string; level: number; seconds: number }, at: Date = new Date()): boolean {
  if (!gameOk(r) || !Number.isFinite(r.seconds) || r.seconds < 0 || r.seconds > 3 * 3600) return false;
  const oldest = new Date(at.getTime() - MISSED_WORDS_DAYS * 86_400_000).toISOString();
  const before = list<Left>(profileSettings(db, profileId)[LEFT]).filter((x) => x.at >= oldest);
  setProfileSettings(db, profileId, { [LEFT]: [...before, { at: at.toISOString(), game: r.game, subject: r.subject, level: r.level, seconds: Math.round(r.seconds) }].slice(-CAP) });
  return true;
}

/** When a round was played, from how long ago the page says it was: its clock may be wrong, its count is not. */
export const playedAt = (ago: unknown, now: Date = new Date()): Date => {
  const s = Number(ago);
  return Number.isFinite(s) && s > 0 && s <= LATE_DAYS * 86_400 ? new Date(now.getTime() - s * 1000) : now;
};

/** What the page needs to draw the games and to make the next round. */
export interface PracticeState {
  /** "game:level" → 1..3. */
  stars: Record<string, number>;
  /** At two stars: the day she had nine of ten there. Another such day gives the third. */
  nine: Record<string, string>;
  /** The level that fits her, per game her rounds say something about (stars.ts, fitting). */
  fits: Record<string, number>;
  /** What she missed another day than today, per "game:level", the longest ago first. */
  again: Record<string, MissedQuestion[]>;
}

export function practiceState(db: DatabaseSync, profileId: string, now: Date = new Date()): PracticeState {
  const have = profileSettings(db, profileId), all = list<Kept>(have[ROUNDS]);
  const from = standings(all), stored = record<number>(have[STARS]), stars = starsNow(stored, from);
  if (Object.keys(stars).some((k) => stars[k] !== stored[k])) setProfileSettings(db, profileId, { [STARS]: stars });

  const nine = Object.fromEntries(Object.entries(from).filter(([k, s]) => s.nine && stars[k] === 2).map(([k, s]) => [k, s.nine!]));
  const byGame = new Map<string, Kept[]>();
  for (const r of all) {
    if (ofTheWeek(r.game)) continue;
    const g = byGame.get(r.game);
    if (g) g.push(r); else byGame.set(r.game, [r]);
  }
  const fits = Object.fromEntries([...byGame].map(([g, rs]) => [g, fitting(rs[0].subject, rs.map(asResult))]));
  const today = day(now), again: Record<string, MissedQuestion[]> = {};
  for (const [k, ms] of Object.entries(record<KeptMissed[]>(have[MISSED]))) {
    const due = list<KeptMissed>(ms).filter((m) => day(m.at) < today).sort((a, b) => a.at.localeCompare(b.at));
    if (due.length) again[k] = due.map(({ seed, i, key }) => ({ seed, i, key }));
  }
  return { stars, nine, fits, again };
}

/** One game at one level in the parent's week. Ukas øving is one row whatever its level. */
export interface PracticeRow {
  game: string; subject: string; level: number;
  /** Finished rounds, and their right answers at the first try. */
  rounds: number; right: number; asked: number;
  /** With the rounds she left. */
  minutes: number;
  /** What she missed most, at most three. */
  missed: { text: string; times: number }[];
  stars: number;
  newStars: number;
  advice: { way: "up" | "down"; rounds: number } | null;
}
export interface PracticeSummary {
  /** Minutes practised per subject, rounded. */
  minutes: Record<string, number>;
  games: PracticeRow[];
}

/** The last `days` days, for the parent's weekly digest. */
export function practiceSummary(db: DatabaseSync, profileId: string, days: number, at: Date = new Date()): PracticeSummary {
  const until = at.toISOString(), since = new Date(at.getTime() - days * 86_400_000).toISOString();
  const all = rounds(db, profileId).filter((r) => r.at <= until), recent = all.filter((r) => r.at >= since);
  const left = list<Left>(profileSettings(db, profileId)[LEFT]).filter((r) => r.at >= since && r.at <= until);
  const now = standings(all), then = standings(all.filter((r) => r.at < since));
  const stars = practiceState(db, profileId, at).stars;

  const seconds: Record<string, number> = {}, spent: Record<string, number> = {}, rows = new Map<string, PracticeRow>();
  for (const r of [...recent, ...left]) {
    const k = keyOf(r);
    seconds[r.subject] = (seconds[r.subject] ?? 0) + r.seconds;
    spent[k] = (spent[k] ?? 0) + r.seconds;
    if (!rows.has(k)) rows.set(k, {
      game: r.game, subject: r.subject, level: r.level, rounds: 0, right: 0, asked: 0, minutes: 0, missed: [],
      stars: stars[k] ?? 0, newStars: (now[k]?.stars ?? 0) - (then[k]?.stars ?? 0), advice: null,
    });
  }
  for (const r of recent) { const row = rows.get(keyOf(r))!; row.rounds++; row.right += r.right; row.asked += r.asked; }
  for (const [k, row] of rows) {
    row.minutes = Math.round(spent[k] / 60);
    const times = new Map<string, number>();
    // The newest first, so of those missed equally often the parent sees the latest.
    for (const r of [...recent].reverse()) if (keyOf(r) === k) for (const t of r.missed ?? []) times.set(t, (times.get(t) ?? 0) + 1);
    row.missed = [...times].map(([text, n]) => ({ text, times: n })).sort((a, b) => b.times - a.times).slice(0, 3);
    if (ofTheWeek(row.game)) continue;
    const here = all.filter((r) => keyOf(r) === k), said = advice(here.map(asResult)), last = here.at(-1);
    // "Ready for the next" needs a next one; a round from before 2026-12-24 does not say.
    if (row.rounds && said && (said.way === "down" || (last?.rule && !last.top))) row.advice = said;
  }
  const minutes = Object.fromEntries(Object.entries(seconds).map(([k, v]) => [k, Math.round(v / 60)]));
  const order = (r: PracticeRow) => (SUBJECTS as readonly string[]).indexOf(r.subject);
  return { minutes, games: [...rows.values()].sort((a, b) => order(a) - order(b) || a.game.localeCompare(b.game) || a.level - b.level) };
}
