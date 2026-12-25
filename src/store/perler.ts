/**
 * Her shelf in Perlekoden: the bead programs she chose to keep («Behold»), and which colours of
 * beads she has («Fargene mine»), in `profile_setting` under a key of their own. Nothing comes here by itself: a program she did not keep stays in her
 * page. Every program is judged (perleprogram.ts) on the way in, and again on the way out.
 */
import type { DatabaseSync } from "node:sqlite";
import { cleanColours, cleanProgram, patternName, START_COLOURS, type Line } from "./perleprogram.ts";
import { profileSettings, setProfileSettings } from "./profiles.ts";

export const PERLER_KEY = "perler";
export const MAX_PATTERNS = 40;

export interface Pattern { id: number; name: string; lines: Line[] }
/** `next`: a number is used once, so "Mønster 3" is never two. `gone`: the last one she took away, for «Angre». */
interface Kept { next: number; items: Pattern[]; gone: Pattern | null; /** What this version cannot read (a newer one's words): never shown, never thrown away. */ odd: unknown[]; /** The colours she has; null until she has chosen. */ colours: string[] | null }

const pattern = (x: unknown): Pattern | null => {
  const p = x as Partial<Pattern> | null, name = patternName(p?.name), lines = cleanProgram(p?.lines);
  return p && Number.isInteger(p.id) && name && lines?.length ? { id: p.id!, name, lines } : null;
};

function read(db: DatabaseSync, profileId: string): Kept {
  const v = profileSettings(db, profileId)[PERLER_KEY] as Partial<Kept> | undefined;
  const all: unknown[] = Array.isArray(v?.items) ? v.items : [], gone = pattern(v?.gone);
  const items = all.map(pattern).filter((p): p is Pattern => !!p), odd = all.filter((x) => !pattern(x));
  return { items, gone, odd, colours: cleanColours(v?.colours), next: Math.max(Number.isInteger(v?.next) ? v!.next! : 1, ...[...items, ...(gone ? [gone] : [])].map((p) => p.id + 1)) };
}
const write = (db: DatabaseSync, profileId: string, { odd, items, ...k }: Kept): void => setProfileSettings(db, profileId, { [PERLER_KEY]: { ...k, items: [...items, ...odd] } });

/** The oldest first, each where it has always been. */
export const patterns = (db: DatabaseSync, profileId: string): Pattern[] => read(db, profileId).items;

/** The colours she is offered. They say nothing about what a pattern may have: one with a colour she has no more is still hers. */
export const beadColours = (db: DatabaseSync, profileId: string): readonly string[] => read(db, profileId).colours ?? START_COLOURS;
export function setBeadColours(db: DatabaseSync, profileId: string, raw: unknown): boolean {
  const colours = cleanColours(raw);
  if (colours) write(db, profileId, { ...read(db, profileId), colours });
  return !!colours;
}

export type KeepResult = { ok: true; id: number } | { ok: false; error: "program" | "name" | "full" | "unknown" };

/** A new one on the shelf, or (with an id) another program or name for one that is there. */
export function keepPattern(db: DatabaseSync, profileId: string, p: { id?: unknown; name?: unknown; lines?: unknown }): KeepResult {
  const k = read(db, profileId), old = p.id === undefined ? undefined : k.items.find((x) => x.id === p.id);
  if (p.id !== undefined && !old) return { ok: false, error: "unknown" };
  const lines = p.lines === undefined ? old?.lines : cleanProgram(p.lines);
  if (!lines?.length) return { ok: false, error: "program" };
  const name = p.name === undefined ? old?.name ?? `Mønster ${k.next}` : patternName(p.name);
  if (!name) return { ok: false, error: "name" };
  if (old) {
    write(db, profileId, { ...k, items: k.items.map((x) => (x === old ? { id: old.id, name, lines } : x)) });
    return { ok: true, id: old.id };
  }
  if (k.items.length >= MAX_PATTERNS) return { ok: false, error: "full" };
  write(db, profileId, { ...k, next: k.next + 1, items: [...k.items, { id: k.next, name, lines }] });
  return { ok: true, id: k.next };
}

/** Taken off the shelf. The last one can come back (putBack). */
export function removePattern(db: DatabaseSync, profileId: string, id: unknown): boolean {
  const k = read(db, profileId), gone = k.items.find((x) => x.id === id);
  if (!gone) return false;
  write(db, profileId, { ...k, items: k.items.filter((x) => x !== gone), gone });
  return true;
}

/** «Angre»: the one she took away last, back in its own place. */
export function putBack(db: DatabaseSync, profileId: string): number | null {
  const k = read(db, profileId);
  if (!k.gone || k.items.length >= MAX_PATTERNS) return null;
  write(db, profileId, { ...k, items: [...k.items, k.gone].sort((a, b) => a.id - b.id), gone: null });
  return k.gone.id;
}
