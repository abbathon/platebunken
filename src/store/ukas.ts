/**
 * "Ukas øving" (2026-12-24): the week's times table and practice words, as the parent confirmed
 * them in /admin → Uke. The school plan only proposes (ukeplan/ukas.ts); her page is told of a
 * week when a parent has confirmed it, and of nothing else. One row in `profile_setting`, under a
 * key DEFAULTS does not have; no migration.
 *
 * A week is known by its Monday, so week 53 and week 1 cannot be mixed up over New Year.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";
import { storedUkeplan } from "./ukeplan.ts";
import { isWord, proposeWeek, TABLE_MAX, unique, WORDS_MAX, WORD_MAX, type Proposal } from "../ukeplan/ukas.ts";

const KEY = "ukas";
/** Weeks long past are forgotten. */
const KEEP = 4;

interface Confirmed { tables: number[]; words: string[]; at: string }
/** The week as her page gets it. */
export interface UkasWeek { week: number; tables: number[]; words: string[] }
/** The week as the parent gets it: what the plan proposes, and what stands. */
export interface WeekToConfirm {
  monday: string;
  week: number;
  /** Whether the school plan covers it. */
  planned: boolean;
  proposal: Proposal;
  confirmed: Confirmed | null;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** The Monday of a day's week. */
export const mondayOf = (d: Date): string => iso(plusDays(d, -((d.getDay() + 6) % 7)));
const dateOf = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
/** ISO week number: the week belongs to the year its Thursday is in. */
export function weekNumber(monday: string): number {
  const thursday = plusDays(dateOf(monday), 3), first = new Date(thursday.getFullYear(), 0, 4);
  return 1 + Math.round((dateOf(monday).getTime() - dateOf(mondayOf(first)).getTime()) / (7 * 86_400_000));
}

function stored(db: DatabaseSync, profileId: string): Record<string, Confirmed> {
  const v = profileSettings(db, profileId)[KEY];
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, Confirmed>) : {};
}

/** This week's practice, once a parent has confirmed it; null until then, and when it is empty. */
export function ukasNow(db: DatabaseSync, profileId: string, now: Date = new Date()): UkasWeek | null {
  const monday = mondayOf(now), c = stored(db, profileId)[monday];
  return c && (c.tables.length || c.words.length) ? { week: weekNumber(monday), tables: c.tables, words: c.words } : null;
}

/** For /admin: this week, and the next one when the plan has it or the week-end is near. */
export function weeksToConfirm(db: DatabaseSync, profileId: string, now: Date = new Date()): WeekToConfirm[] {
  const plan = storedUkeplan(db, profileId), have = stored(db, profileId), thisWeek = mondayOf(now), nextWeek = iso(plusDays(dateOf(thisWeek), 7));
  const planned = (monday: string) => plan?.days.find((d) => mondayOf(dateOf(d.date)) === monday)?.week ?? null;
  const endOfWeek = now.getDay() === 0 || now.getDay() >= 5;
  return [thisWeek, nextWeek].filter((m) => m === thisWeek || endOfWeek || planned(m) !== null || have[m]).map((monday) => {
    const week = planned(monday);
    return {
      monday, week: week || weekNumber(monday), planned: week !== null,
      proposal: plan && week !== null ? proposeWeek(plan, week) : { tables: [], words: [], lines: [] },
      confirmed: have[monday] ?? null,
    };
  });
}

/**
 * The parent's word for a week. Empty in both takes the week away again. Refused, with the reason in
 * the parent's language, rather than corrected: what is saved is what the parent saw.
 */
export function confirmWeek(db: DatabaseSync, profileId: string, w: { monday: string; tables: unknown; words: unknown }, now: Date = new Date()): { ok: true } | { ok: false; error: string } {
  const thisWeek = mondayOf(now), nextWeek = iso(plusDays(dateOf(thisWeek), 7));
  if (w.monday !== thisWeek && w.monday !== nextWeek) return { ok: false, error: "Bare denne uka og neste kan bekreftes." };
  if (!Array.isArray(w.tables) || !w.tables.every((n) => Number.isInteger(n) && n >= 1 && n <= TABLE_MAX)) return { ok: false, error: `Gangetabellen må være fra 1 til ${TABLE_MAX}.` };
  if (!Array.isArray(w.words) || !w.words.every((x) => typeof x === "string")) return { ok: false, error: "Ordene kunne ikke leses." };
  const words = unique((w.words as string[]).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean));
  const bad = words.find((x) => !isWord(x));
  if (bad) return { ok: false, error: `«${bad.slice(0, 40)}» er ikke ett ord. Skill ordene med komma (høyst ${WORD_MAX} bokstaver i hvert).` };
  if (words.length > WORDS_MAX) return { ok: false, error: `Høyst ${WORDS_MAX} ord. Nå er det ${words.length}.` };
  const tables = [...new Set(w.tables as number[])].sort((a, b) => a - b);

  const { [w.monday]: _, ...others } = stored(db, profileId);
  const oldest = iso(plusDays(dateOf(thisWeek), -7 * KEEP));
  const kept = Object.fromEntries(Object.entries(others).filter(([m]) => m >= oldest));
  setProfileSettings(db, profileId, { [KEY]: tables.length || words.length ? { ...kept, [w.monday]: { tables, words, at: now.toISOString() } } : kept });
  return { ok: true };
}
