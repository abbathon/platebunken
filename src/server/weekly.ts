/**
 * "Ukens musikk" (0.9.25): a profile's week of music for the parent's Home Assistant dashboard.
 * The sensor's state is how many records were played this week; its attributes say which were
 * heard longest, what she took home, which cards are new, her number 1 and how long was heard.
 *
 * The week is the ISO week in Oslo: Monday 00:00 to the next Monday 00:00, Oslo's wall time,
 * whatever the server's TZ and across the clock changes. Computed from the store only (the
 * play log, the listen log, wall.found, her wall and her top 10), never Music Assistant.
 *
 * One thing the store cannot say afterwards is whether her number 1 changed during the week,
 * so the number 1 at the start of the week is kept, with last week's finished summary
 * (`last_week`, so Monday morning shows the week that just ended), in one profile_setting row,
 * `ha.week`, a key no route reads or writes. No migration.
 */
import type { DatabaseSync } from "node:sqlite";
import { dayStart } from "../alarm/alarm.ts";
import { tracks as storedTracks } from "../store/crate.ts";
import { foundOnWall } from "../store/found.ts";
import { profileSettings, setProfileSettings, type Profile } from "../store/profiles.ts";
import { top10 } from "../store/top10.ts";
import { sameUri } from "../ma/position.ts";
import { kindOf } from "./albumKind.ts";
import { cardsFor } from "./cards.ts";

export const WEEK_KEY = "ha.week";
/** Records in "most played". */
export const MOST_PLAYED = 5;
/** Records taken home and new cards that ride along at most: a week of a keen seven-year-old. */
export const WEEK_LIST_MAX = 20;
const NAME_MAX = 60;
const DAY = 86_400_000;
const short = (v: string, n = NAME_MAX) => (v.length > n ? `${v.slice(0, n - 1)}…` : v);
const named = (title: string, artist: string) => short([title, artist].filter(Boolean).join(" — "), 255);

/** Oslo's calendar date of an instant. */
function osloDate(ms: number): { y: number; m: number; d: number } {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(ms);
  const n = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return { y: n("year"), m: n("month"), d: n("day") };
}

/** The ISO week an instant is in, in Oslo: its label ("2026-W49") and its two ends. */
export function isoWeek(now: number): { week: string; start: number; end: number } {
  const { y, m, d } = osloDate(now);
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // Monday 0
  // Monday's midnight in Oslo: 10:00 UTC on that calendar day is always inside it, DST or not.
  const monday = Date.UTC(y, m - 1, d - dow);
  const start = dayStart(monday + 10 * 3600_000);
  const end = dayStart(monday + 7 * DAY + 10 * 3600_000);
  // ISO week number: the week's Thursday decides the year.
  const thu = new Date(monday + 3 * DAY);
  const jan1 = Date.UTC(thu.getUTCFullYear(), 0, 1);
  const n = Math.floor((thu.getTime() - jan1) / (7 * DAY)) + 1;
  return { week: `${thu.getUTCFullYear()}-W${String(n).padStart(2, "0")}`, start, end };
}

export interface WeekSummary {
  week: string;
  /** Records played (each once), the sensor's state. */
  count: number;
  /** Presses, every one: a five-year-old can press a record twenty times in a minute. */
  plays: number;
  /** The records heard longest (minutes from the listen log), presses breaking a tie. */
  most_played: { title: string; artist: string; minutes: number; plays: number }[];
  /** Minutes heard, from the listen log. */
  listening_minutes: number;
  /** Walls only. */
  taken_home?: { title: string; artist: string; kind: string | null; from: string | null; at: string }[];
  new_cards?: string[];
  top10_number_1?: string | null;
  /** null: not known (the week before was not seen). */
  top10_changed?: boolean | null;
}

/** One week from the store, `top1` aside. `wall`: the profile has a wall (stories, cards, top 10). */
export function summarize(db: DatabaseSync, profile: Profile, range: { week: string; start: number; end: number }, wall: boolean): WeekSummary {
  const from = new Date(range.start).toISOString(), to = new Date(range.end).toISOString();
  const rows = db.prepare(
    `SELECT p.uri, a.title, a.artist, COUNT(*) AS plays, MAX(p.played_at) AS last FROM play p JOIN album a ON a.uri = p.uri
      WHERE p.profile_id = ? AND p.played_at >= ? AND p.played_at < ?
      GROUP BY p.uri`,
  ).all(profile.id, from, to) as { uri: string; title: string; artist: string; plays: number; last: string }[];
  const heardBy = db.prepare(
    `SELECT album_uri AS uri, SUM(heard_sec) AS s FROM listen
      WHERE profile_id = ? AND started_at >= ? AND started_at < ? AND album_uri IS NOT NULL GROUP BY album_uri`,
  ).all(profile.id, from, to) as { uri: string; s: number }[];
  // The listen log keeps Music Assistant's instance uri, the store may keep the domain one.
  const secs = (uri: string) => heardBy.reduce((n, h) => n + (sameUri(h.uri, uri) ? Number(h.s) : 0), 0);
  const ranked = rows
    .map((r) => ({ ...r, sec: secs(r.uri), plays: Number(r.plays) }))
    .sort((a, b) => b.sec - a.sec || b.plays - a.plays || b.last.localeCompare(a.last));
  const heard = db.prepare(
    `SELECT COALESCE(SUM(heard_sec), 0) AS s FROM listen WHERE profile_id = ? AND started_at >= ? AND started_at < ?`,
  ).get(profile.id, from, to) as { s: number };
  const out: WeekSummary = {
    week: range.week,
    count: ranked.length,
    plays: ranked.reduce((n, r) => n + r.plays, 0),
    most_played: ranked.slice(0, MOST_PLAYED).map((r) => ({ title: short(r.title), artist: short(r.artist), minutes: Math.round(r.sec / 60), plays: r.plays })),
    listening_minutes: Math.round(Number(heard.s) / 60),
  };
  if (!wall) return out;
  const inWeek = (at: string) => { const t = Date.parse(at); return t >= range.start && t < range.end; };
  const albums = new Map((db.prepare(`SELECT uri, title, artist FROM album WHERE uri IN (SELECT uri FROM approved WHERE profile_id = ?)`)
    .all(profile.id) as { uri: string; title: string; artist: string }[]).map((a) => [a.uri, a]));
  out.taken_home = Object.entries(foundOnWall(db, profile.id))
    .filter(([uri, f]) => f.known && inWeek(f.at) && albums.has(uri))
    .sort((a, b) => a[1].at.localeCompare(b[1].at))
    .slice(-WEEK_LIST_MAX)
    .map(([uri, f]) => {
      const a = albums.get(uri)!;
      return { title: short(a.title), artist: short(a.artist), kind: kindOf(uri, undefined, storedTracks(db, uri).length, a.title), from: f.from, at: f.at };
    });
  out.new_cards = cardsFor(db, profile, { peek: () => undefined }).cards.filter((c) => inWeek(c.at)).slice(0, WEEK_LIST_MAX).map((c) => short(c.artist, 40));
  return out;
}

/** Her number 1 now, as its uri and as "Title — Artist". */
function numberOne(db: DatabaseSync, profileId: string): { uri: string | null; name: string | null } {
  const uri = top10(db, profileId)[0] ?? null;
  if (!uri) return { uri: null, name: null };
  const a = db.prepare(`SELECT title, artist FROM album WHERE uri = ?`).get(uri) as { title: string; artist: string } | undefined;
  return { uri, name: a ? named(a.title, a.artist) : null };
}

interface Kept { week: string; top1AtStart: string | null; lastWeek: WeekSummary | null }

function readKept(db: DatabaseSync, profileId: string): Kept | null {
  const k = profileSettings(db, profileId)[WEEK_KEY] as Partial<Kept> | undefined;
  return k && typeof k.week === "string" ? { week: k.week, top1AtStart: typeof k.top1AtStart === "string" ? k.top1AtStart : null, lastWeek: (k.lastWeek as WeekSummary) ?? null } : null;
}

/**
 * The sensor's whole message for one profile now: this week, and `last_week` finished. The
 * first call in a new week closes the old one: its summary is made from the store, its number 1
 * is the one at that moment, and whether it changed is known only if the week before was seen.
 */
export function weekState(db: DatabaseSync, profile: Profile, now: number, wall: boolean): WeekSummary & { last_week: WeekSummary | null } {
  const thisWeek = isoWeek(now);
  const prev = isoWeek(thisWeek.start - DAY / 2);
  const one = wall ? numberOne(db, profile.id) : { uri: null, name: null };
  let kept = readKept(db, profile.id);
  if (!kept || kept.week !== thisWeek.week) {
    const last = summarize(db, profile, prev, wall);
    if (wall) {
      last.top10_number_1 = one.name;
      last.top10_changed = kept && kept.week === prev.week ? one.uri !== kept.top1AtStart : null;
    }
    kept = { week: thisWeek.week, top1AtStart: one.uri, lastWeek: last };
    setProfileSettings(db, profile.id, { [WEEK_KEY]: kept });
  }
  const cur = summarize(db, profile, thisWeek, wall);
  if (wall) {
    cur.top10_number_1 = one.name;
    cur.top10_changed = one.uri !== kept.top1AtStart;
  }
  return { ...cur, last_week: kept.lastWeek };
}

export const weekHaState = (s: ReturnType<typeof weekState>): string => JSON.stringify(s);
