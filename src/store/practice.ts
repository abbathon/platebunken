/**
 * Her practice in the games on her wall (plan §8): one row per finished round, kept in
 * `profile_setting` under a key DEFAULTS does not have, so the child's settings screen can never
 * write it. No migration: the table exists since v7. Capped, because nothing needs a year of
 * rounds: the wall wants her best stars, and the parent the last week.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";

/**
 * The parent's switch in /admin: do the games on her wall sleep from 19 to 7 with the wall's
 * light (ui/src/veggen/logic.ts, gamesAsleep)? They do until it is turned off.
 */
const SLEEP_KEY = "gamesSleep";
export const gamesSleep = (db: DatabaseSync, profileId: string): boolean => profileSettings(db, profileId)[SLEEP_KEY] !== false;
export const setGamesSleep = (db: DatabaseSync, profileId: string, on: boolean): void => setProfileSettings(db, profileId, { [SLEEP_KEY]: on });

const KEY = "practice.rounds";
const CAP = 2000;

export const SUBJECTS = ["matte", "norsk", "engelsk", "naturfag", "samfunnsfag"] as const;
export type Subject = (typeof SUBJECTS)[number];

export interface Round { game: string; subject: string; level: number; right: number; asked: number; seconds: number }
interface Kept extends Round { at: string }

/** ★★★ for all right, ★★ for four in five, ★ for three in five. Never a penalty, only stars. */
export function starsFor(right: number, asked: number): number {
  if (asked <= 0) return 0;
  const r = right / asked;
  return r >= 1 ? 3 : r >= 0.8 ? 2 : r >= 0.6 ? 1 : 0;
}

function rounds(db: DatabaseSync, profileId: string): Kept[] {
  const v = profileSettings(db, profileId)[KEY];
  return Array.isArray(v) ? (v as Kept[]) : [];
}

/** false for a round that cannot be real; the page is told nothing more. */
export function recordRound(db: DatabaseSync, profileId: string, r: Round, at: Date = new Date()): boolean {
  const ok = /^[a-z0-9-]{1,32}$/.test(r.game) && (SUBJECTS as readonly string[]).includes(r.subject)
    && Number.isInteger(r.level) && r.level >= 1 && r.level <= 10
    && Number.isInteger(r.asked) && r.asked > 0 && r.asked <= 100
    && Number.isInteger(r.right) && r.right >= 0 && r.right <= r.asked
    && Number.isFinite(r.seconds) && r.seconds >= 0 && r.seconds <= 3 * 3600;
  if (!ok) return false;
  const kept: Kept = { game: r.game, subject: r.subject, level: r.level, right: r.right, asked: r.asked, seconds: Math.round(r.seconds), at: at.toISOString() };
  setProfileSettings(db, profileId, { [KEY]: [...rounds(db, profileId), kept].slice(-CAP) });
  return true;
}

/** Her best stars, as "game:level" → 0..3. */
export function bestStars(db: DatabaseSync, profileId: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rounds(db, profileId)) {
    const k = `${r.game}:${r.level}`;
    out[k] = Math.max(out[k] ?? 0, starsFor(r.right, r.asked));
  }
  return out;
}

export interface PracticeSummary {
  /** Minutes practised per subject, rounded. */
  minutes: Record<string, number>;
  games: { game: string; subject: string; rounds: number; right: number; asked: number; levels: number[] }[];
}

/** The last `days` days, for the parent's weekly digest. */
export function practiceSummary(db: DatabaseSync, profileId: string, days: number, at: Date = new Date()): PracticeSummary {
  const since = new Date(at.getTime() - days * 86_400_000).toISOString();
  const recent = rounds(db, profileId).filter((r) => r.at >= since && r.at <= at.toISOString());
  const seconds: Record<string, number> = {};
  const games = new Map<string, PracticeSummary["games"][number]>();
  for (const r of recent) {
    seconds[r.subject] = (seconds[r.subject] ?? 0) + r.seconds;
    const g = games.get(r.game) ?? { game: r.game, subject: r.subject, rounds: 0, right: 0, asked: 0, levels: [] };
    g.rounds++; g.right += r.right; g.asked += r.asked;
    if (!g.levels.includes(r.level)) g.levels.push(r.level);
    games.set(r.game, g);
  }
  const minutes = Object.fromEntries(Object.entries(seconds).map(([k, v]) => [k, Math.round(v / 60)]));
  return { minutes, games: [...games.values()].map((g) => ({ ...g, levels: g.levels.sort((a, b) => a - b) })) };
}
