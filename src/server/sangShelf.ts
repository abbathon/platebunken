/**
 * The prepared songs of "Sangstjerner" and each child's shelf of them (sang.ts has the game's routes, and
 * tells what a prepared song is). Apart from it, because settings.ts and synge.ts ask whether there are any.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { profileSettings } from "../store/profiles.ts";
import { config } from "./config.ts";
import type { SungLine } from "./notes.ts";

export const KEY = "sanger";
/** Covers on one screen, two rows of six: all within reach of the arrows, and of twelve pads. */
export const SHELF_MAX = 12;

export interface Prepared {
  id: string; title: string; artist: string;
  /** The one recording it was laid over, and how long that is. */
  uri: string; duration: number;
  /** Music Assistant's number for the picture. */
  cover: string | null;
  /** Whose shelf it stands on until the parent has chosen; and where on it. */
  for: "his" | "hers" | "both"; rank: number;
  lines: SungLine[];
}

const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isPrepared = (x: unknown): x is Prepared => {
  const p = x as Prepared | null;
  return !!p && [p.id, p.title, p.artist, p.uri].every((s) => typeof s === "string" && s.length > 0) && /^[\w-]{1,80}$/.test(p.id) && num(p.duration) && num(p.rank)
    && ["his", "hers", "both"].includes(p.for) && Array.isArray(p.lines) && p.lines.length > 0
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
/** This child's songs. Ticked ones in the order they were ticked; before any choice, the first that are meant for them. */
export function shelfOf(db: DatabaseSync, profileId: string, all = preparedSongs()): Prepared[] {
  const v = profileSettings(db, profileId)[KEY], mine = isHis(profileId) ? "his" : "hers";
  const own = Array.isArray(v) ? v.flatMap((id) => all.find((s) => s.id === id) ?? []) : all.filter((s) => s.for === mine || s.for === "both");
  return own.slice(0, SHELF_MAX);
}
/** There is something to sing: without it the game has no tile and no door. */
export const sangReady = (db: DatabaseSync, profileId: string): boolean => shelfOf(db, profileId).length > 0;
