/**
 * Her passport in Verden rundt (kloden.ts): a stamp for each country she has looked at, and one for each
 * she has found in «Finn landet», with the day it was the first time. One `profile_setting` row,
 * `kloden.pass`. Stamps are only ever added: nothing here takes one away or makes one newer, and there is
 * no count of what is left.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";

export const PASS_KEY = "kloden.pass";
/** More than there are countries and areas on the globe: a page that goes wrong cannot fill the store. */
const MOST = 320;
/** A country's key on the map (ui/src/veggen/verdenLand.ts, Land.id): its number, or a name where it has none. */
const KEY = /^(?:\d{3}|\p{L}[\p{L} .'-]{1,39})$/u;

/** The first time she looked at it, and the first time she found it in the game (ISO). */
export interface Stamp { seen: string; found?: string }

export function pass(db: DatabaseSync, profileId: string): Record<string, Stamp> {
  const raw = profileSettings(db, profileId)[PASS_KEY], out: Record<string, Stamp> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const day = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));
  for (const [k, v] of Object.entries(raw as Record<string, Partial<Stamp> | null>)) if (KEY.test(k) && v && day(v.seen)) out[k] = { seen: v.seen, ...(day(v.found) ? { found: v.found } : {}) };
  return out;
}

const first = (a: string | undefined, b: string): string => (a !== undefined && a <= b ? a : b);
/** Stamps she has earned, also some that waited while the server was away. What is there already keeps its first day. */
export function stamp(db: DatabaseSync, profileId: string, more: readonly { id: unknown; found?: unknown; at: Date }[]): Record<string, Stamp> {
  const all = pass(db, profileId), before = JSON.stringify(all);
  for (const { id, found, at } of more.slice(0, MOST)) {
    if (typeof id !== "string" || !KEY.test(id) || (!all[id] && Object.keys(all).length >= MOST)) continue;
    const day = at.toISOString(), had = all[id], when = found === true ? first(had?.found, day) : had?.found;
    all[id] = { seen: first(had?.seen, day), ...(when ? { found: when } : {}) };
  }
  if (JSON.stringify(all) !== before) setProfileSettings(db, profileId, { [PASS_KEY]: all });
  return all;
}
