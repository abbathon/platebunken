/**
 * The prepared songs of "Sangstjerner" and each child's shelf of them (sang.ts has the game's routes, and
 * tells what a prepared song is). Apart from it, because settings.ts and synge.ts ask whether there are any.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "../store/profiles.ts";
import { config } from "./config.ts";
import type { SungLine } from "./notes.ts";

/** The songs a parent has taken away from this child, and the ones the child has given a heart. */
const AWAY_KEY = "sangerBort", HEART_KEY = "sangerHjerter";
/** The parts of the shelf. The page has a picture for each (sang.ts there). */
export const GROUPS = ["rock", "dans", "film", "rolig", "jul"] as const;

export interface Prepared {
  id: string; title: string; artist: string;
  /** The one recording it was laid over, and how long that is. */
  uri: string; duration: number;
  /** Music Assistant's number for the picture. */
  cover: string | null;
  /** Whose songs it stands first among: every song is on both shelves. And where there. */
  for: "his" | "hers" | "both"; rank: number;
  /** The part of the shelf it is in; without one it is only among all of them. */
  group?: (typeof GROUPS)[number];
  lines: SungLine[];
}

const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isPrepared = (x: unknown): x is Prepared => {
  const p = x as Prepared | null;
  return !!p && [p.id, p.title, p.artist, p.uri].every((s) => typeof s === "string" && s.length > 0) && /^[\w-]{1,80}$/.test(p.id) && num(p.duration) && num(p.rank)
    && ["his", "hers", "both"].includes(p.for) && (p.group === undefined || GROUPS.includes(p.group)) && Array.isArray(p.lines) && p.lines.length > 0
    && p.lines.every((l) => num(l?.t) && Array.isArray(l.notes) && l.notes.length > 0 && l.notes.every((n) => num(n?.t) && num(n.d) && num(n.midi) && typeof n.text === "string"));
};

/** Where they lie: on the data volume, beside the database. */
export const sangFolder = (): string => join(dirname(config.databasePath), "sanger");
/** Read once, and again only when a file is another one. A file that is not a song is left out and told of. */
const read = new Map<string, { stamp: string; song: Prepared | null }>();
export function preparedSongs(dir = sangFolder()): Prepared[] {
  let names: string[];
  try { names = readdirSync(dir).filter((f) => f.endsWith(".json")); } catch { return []; }
  const out: Prepared[] = [];
  for (const f of names) {
    const path = join(dir, f);
    try {
      const s = statSync(path), stamp = `${s.mtimeMs}:${s.size}`;
      let hit = read.get(path);
      if (hit?.stamp !== stamp) {
        let song: Prepared | null = null;
        try { const x: unknown = JSON.parse(readFileSync(path, "utf8")); song = isPrepared(x) ? x : null; } catch { /* told of below */ }
        if (!song) console.error(`[sang] not a prepared song: ${f}`);
        read.set(path, (hit = { stamp, song }));
      }
      if (hit.song) out.push(hit.song);
    } catch { /* taken away between the two looks */ }
  }
  return out.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, "nb"));
}

export const isHis = (profileId: string): boolean => profileId === config.profile.id;
const idsOf = (db: DatabaseSync, profileId: string, key: string): string[] => {
  const v = profileSettings(db, profileId)[key];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
};
const put = (db: DatabaseSync, profileId: string, key: string, id: string, on: boolean): void => {
  const rest = idsOf(db, profileId, key).filter((x) => x !== id);
  setProfileSettings(db, profileId, { [key]: on ? [...rest, id] : rest });
};
/** This child's songs: all of them (owner, 2026-12-30: "give them all on both"), but for those a parent took away. The child's own kind first. */
export function shelfOf(db: DatabaseSync, profileId: string, all = preparedSongs()): Prepared[] {
  const away = new Set(idsOf(db, profileId, AWAY_KEY)), others = isHis(profileId) ? "hers" : "his", left = all.filter((s) => !away.has(s.id));
  return [...left.filter((s) => s.for !== others), ...left.filter((s) => s.for === others)];
}
export const setAway = (db: DatabaseSync, profileId: string, id: string, away: boolean): void => put(db, profileId, AWAY_KEY, id, away);
export const heartsOf = (db: DatabaseSync, profileId: string): Set<string> => new Set(idsOf(db, profileId, HEART_KEY));
export const setHeart = (db: DatabaseSync, profileId: string, id: string, on: boolean): void => put(db, profileId, HEART_KEY, id, on);
/** There is something to sing: without it the game has no tile and no door. */
export const sangReady = (db: DatabaseSync, profileId: string): boolean => shelfOf(db, profileId).length > 0;
