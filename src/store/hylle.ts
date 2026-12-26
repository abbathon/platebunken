/**
 * "Ukas hylle" (docs/plans/2026-12-26-learning-library.md): what a parent has put beside the week's practice
 * (ukas.ts): short articles, games that go with the week, and what the practice words mean. Kept whole in one
 * row of `profile_setting`, so that her page has it with no internet; no migration. A week is known by its
 * Monday, as in ukas.ts, and is forgotten when it is long past.
 */
import type { DatabaseSync } from "node:sqlite";
import type { Artikkel } from "../server/oppslag.ts";
import { SPILLNAVN } from "../ukeplan/emner.ts";
import { WORDS_MAX } from "../ukeplan/ukas.ts";
import { newGamesOn, NEW_GAMES } from "./newGames.ts";
import { profileSettings, setProfileSettings } from "./profiles.ts";
import { mondayOf, ukasNow, weekNumber, type UkasWeek } from "./ukas.ts";

const KEY = "hylle", KEEP_DAYS = 28;
export const MAX_ARTICLES = 3, MAX_GAMES = 4, MEANING_MAX = 160;
export interface Hylle { articles: Artikkel[]; games: string[]; meanings: Record<string, string>; at: string }
/** The week as her page gets it: what she practises, and what stands beside it. */
export interface Week extends UkasWeek { articles?: Pick<Artikkel, "id" | "tittel" | "tekst" | "av">[]; games?: string[]; meanings?: Record<string, string> }

function stored(db: DatabaseSync, profileId: string): Record<string, Hylle> {
  const v = profileSettings(db, profileId)[KEY];
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, Hylle>) : {};
}
export const shelfOf = (db: DatabaseSync, profileId: string, monday: string): Hylle | null => stored(db, profileId)[monday] ?? null;

/** The games she has: a new one only while it is on. */
export const hasGame = (db: DatabaseSync, profileId: string, id: string): boolean => id in SPILLNAVN && (!NEW_GAMES.some((g) => g.id === id) || newGamesOn(db, profileId).includes(id));

export function weekNow(db: DatabaseSync, profileId: string, now: Date = new Date()): Week | null {
  const practice = ukasNow(db, profileId, now), monday = mondayOf(now), h = shelfOf(db, profileId, monday);
  if (!h) return practice;
  const base = practice ?? { week: weekNumber(monday), tables: [], words: [] }, games = h.games.filter((g) => hasGame(db, profileId, g));
  if (!practice && !h.articles.length && !games.length) return null;
  return { ...base, articles: h.articles.map(({ id, tittel, tekst, av }) => ({ id, tittel, tekst, av })), games, meanings: Object.fromEntries(Object.entries(h.meanings).filter(([w]) => base.words.includes(w))) };
}

/** Puts a week's shelf as the parent chose it. Empty takes it away. */
export function putShelf(db: DatabaseSync, profileId: string, monday: string, s: { articles: Artikkel[]; games: string[]; meanings: Record<string, string> }, now: Date = new Date()): { ok: true } | { ok: false; error: string } {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
  if (monday !== mondayOf(now) && monday !== mondayOf(next)) return { ok: false, error: "Bare denne uka og neste kan fylles." };
  if (s.articles.length > MAX_ARTICLES) return { ok: false, error: `Høyst ${MAX_ARTICLES} artikler. Få ting er bedre enn mange.` };
  if (s.games.length > MAX_GAMES) return { ok: false, error: `Høyst ${MAX_GAMES} spill.` };
  if (!s.games.every((g) => hasGame(db, profileId, g))) return { ok: false, error: "Et av spillene er ikke på." };
  const meanings = Object.fromEntries(Object.entries(s.meanings).map(([w, m]): [string, string] => [w, m.replace(/\s+/g, " ").trim()]).filter(([w, m]) => w && m).slice(0, WORDS_MAX));
  const long = Object.entries(meanings).find(([, m]) => m.length > MEANING_MAX);
  if (long) return { ok: false, error: `Forklaringen av «${long[0]}» er for lang (høyst ${MEANING_MAX} tegn).` };
  const oldest = mondayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - KEEP_DAYS));
  const { [monday]: _, ...rest } = stored(db, profileId), kept = Object.fromEntries(Object.entries(rest).filter(([m]) => m >= oldest));
  const empty = !s.articles.length && !s.games.length && !Object.keys(meanings).length;
  setProfileSettings(db, profileId, { [KEY]: empty ? kept : { ...kept, [monday]: { articles: s.articles, games: [...new Set(s.games)], meanings, at: now.toISOString() } } });
  return { ok: true };
}
