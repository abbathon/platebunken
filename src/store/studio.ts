/**
 * What the studio keeps for a child (plan §9): his chop and his own tracks.
 *
 * A **chop** is the last seconds of a record cut into sixteen pad sounds. Only the newest is on
 * his bank 2; a new one replaces it there. His newest CHOPS_KEPT are kept, so a chop made by
 * accident has not thrown the one before it away, and an older chop survives while a track of
 * his still plays it, because a track is a list of hits, and a hit on bank 2 means "this chop's
 * slice".
 *
 * A **track** is what he played, as timed events. It holds no audio, so the record he played
 * along to is never in it, and it is a few kilobytes.
 *
 * A **clip** is the bit of a record he asked to hear again (the JP-1's ‹): the record's own
 * audio, a few seconds of it. His newest CLIPS_KEPT are kept, for him alone.
 *
 * A **song** is what he made in a game, with its audio: a Syng med song or a voice take in
 * Bandet. His newest few of each are kept. His **band** and the **kit on each bank** are kept as
 * small JSON state. His **own sounds** are what he recorded onto the pads of the kit "Mine", one
 * for each pad.
 *
 * The parent can clear all of it (`clearStudio`, from /admin).
 */
import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";

export interface Slice { start: number; end: number }

export interface ChopMeta { id: string; madeAt: string; rate: number; slices: Slice[] }

/** One thing he did, `t` seconds into the track. Same shape the page records. */
export type TrackEvent =
  | { t: number; k: "pad"; b: 0 | 1 | 2; i: number; v: number }
  | { t: number; k: "key"; n: number; v: number; on: boolean };

export interface TrackMeta { id: string; madeAt: string; chopId: string | null; bpm: number; lengthS: number }
export interface Track extends TrackMeta { events: TrackEvent[] }

/** 30 s of mono s16 at 48 kHz is ~2.9 MB; the page sends ~8 s. Anything bigger is refused. */
export const CHOP_MAX_BYTES = 4 * 1024 * 1024;
/**
 * His newest chops kept, the one on bank 2 among them. ~0.7 MB each as the page sends them
 * (8 s mono s16 at 44.1–48 kHz), so ~3 MB in the database and in each night's backup.
 */
export const CHOPS_KEPT = 4;
/** A track is at most this long. Long enough for a song; short enough that he finishes one. */
export const TRACK_MAX_S = 180;
export const TRACK_MAX_EVENTS = 6000;
/** His newest tracks are kept; the oldest go beyond this, so the shelf never becomes a wall. */
export const TRACKS_KEPT = 30;

const now = () => new Date().toISOString();

const finite = (x: unknown, lo: number, hi: number): x is number =>
  typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;

/** Sixteen ordered cuts within `samples`, or null. */
export function validSlices(x: unknown, samples: number): Slice[] | null {
  if (!Array.isArray(x) || x.length !== 16) return null;
  const out: Slice[] = [];
  for (const s of x) {
    const { start, end } = (s ?? {}) as Record<string, unknown>;
    if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
    if ((start as number) < 0 || (end as number) > samples || (start as number) >= (end as number)) return null;
    out.push({ start: start as number, end: end as number });
  }
  return out;
}

/** The events of a track as sent by the page, checked one by one, or null. */
export function validEvents(x: unknown, lengthS: number): TrackEvent[] | null {
  if (!Array.isArray(x) || x.length > TRACK_MAX_EVENTS) return null;
  const out: TrackEvent[] = [];
  for (const e of x) {
    const r = (e ?? {}) as Record<string, unknown>;
    if (!finite(r.t, 0, lengthS) || !finite(r.v, 0, 1)) return null;
    if (r.k === "pad" && (r.b === 0 || r.b === 1 || r.b === 2) && Number.isInteger(r.i) && finite(r.i, 0, 15)) {
      out.push({ t: r.t, k: "pad", b: r.b, i: r.i, v: r.v });
    } else if (r.k === "key" && Number.isInteger(r.n) && finite(r.n, 0, 127) && typeof r.on === "boolean") {
      out.push({ t: r.t, k: "key", n: r.n, v: r.v, on: r.on });
    } else return null;
  }
  return out;
}

/** Chops older than his newest CHOPS_KEPT and played by no track. */
function prune(db: DatabaseSync, profileId: string): void {
  db.prepare(`
    DELETE FROM studio_chop WHERE profile_id = ?
      AND id NOT IN (SELECT id FROM studio_chop WHERE profile_id = ? ORDER BY made_at DESC, rowid DESC LIMIT ?)
      AND id NOT IN (SELECT chop_id FROM studio_track WHERE chop_id IS NOT NULL)
  `).run(profileId, profileId, CHOPS_KEPT);
}

export function saveChop(db: DatabaseSync, profileId: string, rate: number, slices: Slice[], pcm: Uint8Array): ChopMeta {
  const meta: ChopMeta = { id: randomUUID(), madeAt: now(), rate, slices };
  db.exec("BEGIN");
  try {
    db.prepare("INSERT INTO studio_chop (id, profile_id, made_at, rate, slices, pcm) VALUES (?, ?, ?, ?, ?, ?)")
      .run(meta.id, profileId, meta.madeAt, rate, JSON.stringify(slices), pcm);
    prune(db, profileId);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return meta;
}

type ChopRow = { id: string; made_at: string; rate: number; slices: string };
const chopMeta = (r: ChopRow): ChopMeta => ({ id: r.id, madeAt: r.made_at, rate: r.rate, slices: JSON.parse(r.slices) });

/** The chop on his bank 2, or null. */
export function currentChop(db: DatabaseSync, profileId: string): ChopMeta | null {
  const r = db.prepare("SELECT id, made_at, rate, slices FROM studio_chop WHERE profile_id = ? ORDER BY made_at DESC, rowid DESC LIMIT 1")
    .get(profileId) as ChopRow | undefined;
  return r ? chopMeta(r) : null;
}

export function chopById(db: DatabaseSync, profileId: string, id: string): ChopMeta | null {
  const r = db.prepare("SELECT id, made_at, rate, slices FROM studio_chop WHERE profile_id = ? AND id = ?")
    .get(profileId, id) as ChopRow | undefined;
  return r ? chopMeta(r) : null;
}

export function chopAudio(db: DatabaseSync, profileId: string, id: string): Uint8Array | null {
  const r = db.prepare("SELECT pcm FROM studio_chop WHERE profile_id = ? AND id = ?").get(profileId, id) as { pcm: Uint8Array } | undefined;
  return r?.pcm ?? null;
}

export function saveTrack(db: DatabaseSync, profileId: string,
  t: { chopId: string | null; bpm: number; lengthS: number; events: TrackEvent[] }): TrackMeta {
  const chopId = t.chopId && chopById(db, profileId, t.chopId) ? t.chopId : null;
  const meta: TrackMeta = { id: randomUUID(), madeAt: now(), chopId, bpm: t.bpm, lengthS: t.lengthS };
  db.exec("BEGIN");
  try {
    db.prepare("INSERT INTO studio_track (id, profile_id, made_at, chop_id, bpm, length_s, events) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(meta.id, profileId, meta.madeAt, chopId, t.bpm, t.lengthS, JSON.stringify(t.events));
    db.prepare(`
      DELETE FROM studio_track WHERE profile_id = ? AND id NOT IN
        (SELECT id FROM studio_track WHERE profile_id = ? ORDER BY made_at DESC, rowid DESC LIMIT ?)
    `).run(profileId, profileId, TRACKS_KEPT);
    prune(db, profileId);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return meta;
}

type TrackRow = { id: string; made_at: string; chop_id: string | null; bpm: number; length_s: number };
const trackMeta = (r: TrackRow): TrackMeta => ({ id: r.id, madeAt: r.made_at, chopId: r.chop_id, bpm: r.bpm, lengthS: r.length_s });

/** His tracks, newest first. */
export function tracks(db: DatabaseSync, profileId: string): TrackMeta[] {
  return (db.prepare("SELECT id, made_at, chop_id, bpm, length_s FROM studio_track WHERE profile_id = ? ORDER BY made_at DESC, rowid DESC")
    .all(profileId) as TrackRow[]).map(trackMeta);
}

export function track(db: DatabaseSync, profileId: string, id: string): Track | null {
  const r = db.prepare("SELECT id, made_at, chop_id, bpm, length_s, events FROM studio_track WHERE profile_id = ? AND id = ?")
    .get(profileId, id) as (TrackRow & { events: string }) | undefined;
  return r ? { ...trackMeta(r), events: JSON.parse(r.events) } : null;
}

export function deleteTrack(db: DatabaseSync, profileId: string, id: string): boolean {
  const n = db.prepare("DELETE FROM studio_track WHERE profile_id = ? AND id = ?").run(profileId, id).changes;
  prune(db, profileId);
  return Number(n) > 0;
}

/*
 * Letter SOUNDS for Bokstavbandet ("sss", "mmm"): a speech voice can only say a letter's name,
 * so the parent records the sounds in /admin, one per letter. What the parent's browser recorded
 * is kept as it came (webm/opus, ogg or mp4), with its content type. The parent manages them in
 * their own section of /admin, one delete per letter; `clearStudio` (his own things) leaves them.
 * (The same table holds his own sounds for the pads, under keys that are no letters: below.)
 *
 * Next to them, the letters of his name ('name-letters' in studio_state), which jump the
 * game's queue. Only the distinct letters are kept, never the name.
 */

/** The 29 letters of the Norwegian alphabet, in order (the game's LETTER_NAMES keys). */
export const STUDIO_LETTERS: readonly string[] = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ"];
/** A ~1.5 s recording is 10–40 KB in the browser's own codecs; anything near this is not a letter. */
export const LETTER_MAX_BYTES = 200 * 1024;

export const isStudioLetter = (x: unknown): x is string => typeof x === "string" && STUDIO_LETTERS.includes(x);
/** `audio/webm;codecs=opus` and the like: audio, a sane length, no line breaks. */
export const isAudioType = (x: unknown): x is string =>
  typeof x === "string" && x.length <= 100 && /^audio\/[\w.+-]+(\s*;[\w\s=.,"+-]*)?$/i.test(x);

export interface LetterMeta { letter: string; madeAt: string }

/** Keep (or replace) a letter's sound. Throws on a letter not of the 29, a non-audio type, or an empty or oversized recording. */
export function saveLetter(db: DatabaseSync, profileId: string, letter: string, type: string, audio: Uint8Array): LetterMeta {
  if (!isStudioLetter(letter)) throw new Error("not a letter");
  if (!isAudioType(type)) throw new Error("not audio");
  if (audio.length === 0 || audio.length > LETTER_MAX_BYTES) throw new Error("audio size");
  const meta: LetterMeta = { letter, madeAt: now() };
  db.prepare(`
    INSERT INTO studio_letter (profile_id, letter, type, audio, made_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (profile_id, letter) DO UPDATE SET type = excluded.type, audio = excluded.audio, made_at = excluded.made_at
  `).run(profileId, letter, type, audio, meta.madeAt);
  return meta;
}

/** The letters that have a sound, in the alphabet's order. */
export function letterSounds(db: DatabaseSync, profileId: string): LetterMeta[] {
  const rows = db.prepare("SELECT letter, made_at FROM studio_letter WHERE profile_id = ?").all(profileId) as { letter: string; made_at: string }[];
  return rows.filter((r) => isStudioLetter(r.letter))
    .sort((a, b) => STUDIO_LETTERS.indexOf(a.letter) - STUDIO_LETTERS.indexOf(b.letter))
    .map((r) => ({ letter: r.letter, madeAt: r.made_at }));
}

export function letterAudio(db: DatabaseSync, profileId: string, letter: string): { type: string; audio: Uint8Array; madeAt: string } | null {
  const r = db.prepare("SELECT type, audio, made_at FROM studio_letter WHERE profile_id = ? AND letter = ?").get(profileId, letter) as
    { type: string; audio: Uint8Array; made_at: string } | undefined;
  return r ? { type: r.type, audio: r.audio, madeAt: r.made_at } : null;
}

export function deleteLetter(db: DatabaseSync, profileId: string, letter: string): boolean {
  return Number(db.prepare("DELETE FROM studio_letter WHERE profile_id = ? AND letter = ?").run(profileId, letter).changes) > 0;
}

/** His name's distinct letters, in the order they come in it (uppercase, only the 29). The name itself is never kept. */
export function lettersOfName(name: string): string[] {
  const out: string[] = [];
  for (const ch of name.toLocaleUpperCase("nb")) if (isStudioLetter(ch) && !out.includes(ch)) out.push(ch);
  return out;
}

const NAME_KEY = "name-letters";

export function nameLetters(db: DatabaseSync, profileId: string): string[] {
  const r = db.prepare("SELECT value FROM studio_state WHERE profile_id = ? AND key = ?").get(profileId, NAME_KEY) as { value: string } | undefined;
  if (!r) return [];
  try {
    const v: unknown = JSON.parse(r.value);
    return Array.isArray(v) ? lettersOfName(v.filter((x) => typeof x === "string").join("")) : [];
  } catch {
    return [];
  }
}

/** Keep the distinct letters of `name`; an empty name forgets them. Returns what is kept. */
export function setNameLetters(db: DatabaseSync, profileId: string, name: string): string[] {
  const letters = lettersOfName(name);
  if (!letters.length) {
    db.prepare("DELETE FROM studio_state WHERE profile_id = ? AND key = ?").run(profileId, NAME_KEY);
    return [];
  }
  db.prepare(`
    INSERT INTO studio_state (profile_id, key, value, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (profile_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(profileId, NAME_KEY, JSON.stringify(letters), now());
  return letters;
}

/*
 * His own sounds: the kit "Mine" (studio/mine.ts). He holds a pad, makes a noise and lets go, and
 * that pad keeps it. One sound for each of the sixteen pads: a new one replaces the pad's old one,
 * and none ever goes by age, so nothing he made is gone because he made something else.
 *
 * They lie in studio_letter, which already is what this needs: one sound for one key and child,
 * replaced by its key, with its type beside it. A letter's key is one of the 29 capitals; a pad's
 * is its number as one hexadecimal digit, 0-9 and a-f. The two never meet: every letter route takes
 * the capitals only, and these functions the digits only.
 *
 * It is his voice. It is served to his own kiosk and to the parent, and to nobody else.
 */
export const PAD_SLOTS = 16;
/** The page stops a recording at three seconds; anything longer is refused. */
export const PAD_MAX_S = 3;
export const PAD_MIN_S = 0.05;
export const PAD_RATE_MAX = 48_000;
/** Three seconds of mono s16 at the highest rate; the page sends about 24 kHz, 144 KB at most. */
export const PAD_MAX_BYTES = PAD_MAX_S * PAD_RATE_MAX * 2;

export interface PadSound { id: string; slot: number; madeAt: string; rate: number; seconds: number }

export const isPadSlot = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < PAD_SLOTS;
const padKey = (slot: number): string => slot.toString(16);
const padType = (rate: number): string => `audio/L16;rate=${rate};channels=1`;
/** Which recording it is, not only which pad: a page that asks for a replaced one gets nothing. */
const padId = (slot: number, madeAt: string): string => `pad-${slot}-${Date.parse(madeAt).toString(36)}`;

type PadRow = { letter: string; type: string; made_at: string; bytes: number };
const padSound = (r: PadRow): PadSound => {
  const slot = parseInt(r.letter, 16), rate = Number(/rate=(\d+)/.exec(r.type)?.[1] ?? 0);
  return { id: padId(slot, r.made_at), slot, madeAt: r.made_at, rate, seconds: rate ? r.bytes / 2 / rate : 0 };
};

/** Keep (or replace) a pad's sound: mono s16 at `rate`. Throws on what is not one. */
export function savePad(db: DatabaseSync, profileId: string, slot: number, rate: number, pcm: Uint8Array): PadSound {
  if (!isPadSlot(slot)) throw new Error("not a pad");
  if (!validPadAudio(rate, pcm.length)) throw new Error("audio");
  const row: PadRow = { letter: padKey(slot), type: padType(rate), made_at: now(), bytes: pcm.length };
  db.prepare(`
    INSERT INTO studio_letter (profile_id, letter, type, audio, made_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (profile_id, letter) DO UPDATE SET type = excluded.type, audio = excluded.audio, made_at = excluded.made_at
  `).run(profileId, row.letter, row.type, pcm, row.made_at);
  return padSound(row);
}

/** Whole samples at a rate the pads take, between a click and three seconds. */
export const validPadAudio = (rate: number, bytes: number): boolean =>
  Number.isInteger(rate) && rate >= 8000 && rate <= PAD_RATE_MAX && bytes % 2 === 0
  && bytes >= PAD_MIN_S * rate * 2 && bytes <= PAD_MAX_S * rate * 2;

/** The pads that have a sound of his, in pad order. */
export function padSounds(db: DatabaseSync, profileId: string): PadSound[] {
  return (db.prepare("SELECT letter, type, made_at, length(audio) AS bytes FROM studio_letter WHERE profile_id = ? AND letter GLOB '[0-9a-f]' ORDER BY letter")
    .all(profileId) as PadRow[]).map(padSound);
}

export function padAudio(db: DatabaseSync, profileId: string, slot: number): (PadSound & { pcm: Uint8Array }) | null {
  if (!isPadSlot(slot)) return null;
  const r = db.prepare("SELECT letter, type, made_at, length(audio) AS bytes, audio FROM studio_letter WHERE profile_id = ? AND letter = ?")
    .get(profileId, padKey(slot)) as (PadRow & { audio: Uint8Array }) | undefined;
  return r ? { ...padSound(r), pcm: r.audio } : null;
}

export function deletePad(db: DatabaseSync, profileId: string, slot: number): boolean {
  return isPadSlot(slot) && Number(db.prepare("DELETE FROM studio_letter WHERE profile_id = ? AND letter = ?").run(profileId, padKey(slot)).changes) > 0;
}

/** A clip is at most ~12 s of mono s16 at 48 kHz; the page sends two bars, ≤ 10 s. */
export const CLIP_MAX_BYTES = 1_200_000;
/** His newest clips are kept; the oldest go beyond this. */
export const CLIPS_KEPT = 12;

export interface ClipMeta { id: string; madeAt: string; rate: number; bpm: number | null; albumUri: string | null }

export function saveClip(db: DatabaseSync, profileId: string,
  c: { rate: number; bpm: number | null; albumUri: string | null }, pcm: Uint8Array): ClipMeta {
  const meta: ClipMeta = { id: randomUUID(), madeAt: now(), rate: c.rate, bpm: c.bpm, albumUri: c.albumUri };
  db.exec("BEGIN");
  try {
    db.prepare("INSERT INTO studio_clip (id, profile_id, made_at, rate, bpm, album_uri, pcm) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(meta.id, profileId, meta.madeAt, c.rate, c.bpm, c.albumUri, pcm);
    db.prepare(`
      DELETE FROM studio_clip WHERE profile_id = ? AND id NOT IN
        (SELECT id FROM studio_clip WHERE profile_id = ? ORDER BY made_at DESC, rowid DESC LIMIT ?)
    `).run(profileId, profileId, CLIPS_KEPT);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return meta;
}

type ClipRow = { id: string; made_at: string; rate: number; bpm: number | null; album_uri: string | null };

/** His clips, newest first. */
export function clips(db: DatabaseSync, profileId: string): ClipMeta[] {
  return (db.prepare("SELECT id, made_at, rate, bpm, album_uri FROM studio_clip WHERE profile_id = ? ORDER BY made_at DESC, rowid DESC")
    .all(profileId) as ClipRow[]).map((r) => ({ id: r.id, madeAt: r.made_at, rate: r.rate, bpm: r.bpm, albumUri: r.album_uri }));
}

export function clipAudio(db: DatabaseSync, profileId: string, id: string): { rate: number; pcm: Uint8Array } | null {
  const r = db.prepare("SELECT rate, pcm FROM studio_clip WHERE profile_id = ? AND id = ?").get(profileId, id) as { rate: number; pcm: Uint8Array } | undefined;
  return r ? { rate: r.rate, pcm: r.pcm } : null;
}

/*
 * His songs: what he made in the studio's games, with its audio (schema v13 studio_song).
 *
 *   'syng'  a Syng med song: the record and his voice as he heard them, at most TAKE_MAX_S (30 s,
 *           games/voicefx.ts). The page sends it mono s16 at about 24 kHz (games/keep.ts), so a
 *           full one is ~1.44 MB. His newest SONGS_KEPT.syng are kept: the shelf shows six.
 *   'voice' a voice take in Bandet: two bars of his voice alone, ≤ 12 s at the slowest tempo
 *           (40 bpm), ~576 KB at 24 kHz. His band has four voice slots and a slot is never
 *           emptied, so the newest SONGS_KEPT.voice cover them with room to spare.
 *
 * Worst case for one child: 6 × 1.44 MB + 8 × 0.58 MB ≈ 13 MB; a usual one is a few MB.
 */
export type SongKind = "syng" | "voice";
export const SONG_KINDS: readonly SongKind[] = ["syng", "voice"];
/** 30 s of mono s16 at 24 kHz is 1.44 MB; anything bigger is refused. */
export const SONG_MAX_BYTES = 1_600_000;
/** The page's own words about a song (cover, effect, tempo), as JSON. Small. */
export const SONG_META_MAX = 2048;
export const SONGS_KEPT: Record<SongKind, number> = { syng: 6, voice: 8 };

export interface SongMeta { id: string; kind: SongKind; madeAt: string; rate: number; meta: Record<string, unknown> }

export const isSongKind = (x: unknown): x is SongKind => x === "syng" || x === "voice";

/** The page's meta for a song: a JSON object of at most SONG_META_MAX characters, or null. */
export function validSongMeta(raw: string | null): Record<string, unknown> | null {
  if (raw === null || raw === "") return {};
  if (raw.length > SONG_META_MAX) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;
  } catch { return null; }
}

export function saveSong(db: DatabaseSync, profileId: string,
  s: { kind: SongKind; rate: number; meta: Record<string, unknown> }, pcm: Uint8Array, keep = SONGS_KEPT[s.kind]): SongMeta {
  const out: SongMeta = { id: randomUUID(), kind: s.kind, madeAt: now(), rate: s.rate, meta: s.meta };
  db.exec("BEGIN");
  try {
    db.prepare("INSERT INTO studio_song (id, profile_id, kind, made_at, rate, meta, pcm) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(out.id, profileId, s.kind, out.madeAt, s.rate, JSON.stringify(s.meta), pcm);
    db.prepare(`
      DELETE FROM studio_song WHERE profile_id = ? AND kind = ? AND id NOT IN
        (SELECT id FROM studio_song WHERE profile_id = ? AND kind = ? ORDER BY made_at DESC, rowid DESC LIMIT ?)
    `).run(profileId, s.kind, profileId, s.kind, keep);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return out;
}

type SongRow = { id: string; kind: SongKind; made_at: string; rate: number; meta: string };
const songMeta = (r: SongRow): SongMeta => {
  let meta: Record<string, unknown> = {};
  try { meta = JSON.parse(r.meta); } catch { /* checked on the way in */ }
  return { id: r.id, kind: r.kind, madeAt: r.made_at, rate: r.rate, meta };
};

/** Every sung song of this child gone (/admin → Synge). How many there were. */
export const clearSongs = (db: DatabaseSync, profileId: string): number =>
  Number(db.prepare("DELETE FROM studio_song WHERE profile_id = ? AND kind = 'syng'").run(profileId).changes);

/** His songs of one kind, newest first. */
export function songs(db: DatabaseSync, profileId: string, kind: SongKind): SongMeta[] {
  return (db.prepare("SELECT id, kind, made_at, rate, meta FROM studio_song WHERE profile_id = ? AND kind = ? ORDER BY made_at DESC, rowid DESC")
    .all(profileId, kind) as SongRow[]).map(songMeta);
}

export function songAudio(db: DatabaseSync, profileId: string, id: string): { rate: number; pcm: Uint8Array } | null {
  const r = db.prepare("SELECT rate, pcm FROM studio_song WHERE profile_id = ? AND id = ?").get(profileId, id) as { rate: number; pcm: Uint8Array } | undefined;
  return r ? { rate: r.rate, pcm: r.pcm } : null;
}

/*
 * Small things the studio remembers (schema v13 studio_state), as JSON by name. Only these keys
 * are the studio page's to read and write: 'band' (Bandet: style, what plays, mutes, volumes,
 * which voice take is in which slot) and 'kits' (the kit on each pad bank). No audio here.
 */
export type StateKey = "band" | "kits";
export const STATE_KEYS: readonly StateKey[] = ["band", "kits"];
export const STATE_MAX_BYTES = 32 * 1024;
export const isStateKey = (x: unknown): x is StateKey => x === "band" || x === "kits";

/** A state value as the page sent it: a JSON object of at most STATE_MAX_BYTES, or null. */
export function validState(raw: string): Record<string, unknown> | null {
  if (Buffer.byteLength(raw) > STATE_MAX_BYTES) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;
  } catch { return null; }
}

export function studioState(db: DatabaseSync, profileId: string, key: StateKey): unknown {
  const r = db.prepare("SELECT value FROM studio_state WHERE profile_id = ? AND key = ?").get(profileId, key) as { value: string } | undefined;
  if (!r) return null;
  try { return JSON.parse(r.value); } catch { return null; }
}

export function setStudioState(db: DatabaseSync, profileId: string, key: StateKey, value: Record<string, unknown>): void {
  db.prepare(`
    INSERT INTO studio_state (profile_id, key, value, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (profile_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(profileId, key, JSON.stringify(value), now());
}

export interface Cleared { chops: number; tracks: number; clips: number; songs: number; voices: number; pads: number; state: number }

/**
 * Everything the studio keeps for this child. For /admin. The studio's own state goes too (his
 * band, his kits); state another part of the studio keeps for the parent (the letters of his
 * name) is not his work and stays.
 */
export function clearStudio(db: DatabaseSync, profileId: string): Cleared {
  db.exec("BEGIN");
  try {
    const tracksGone = Number(db.prepare("DELETE FROM studio_track WHERE profile_id = ?").run(profileId).changes);
    const chopsGone = Number(db.prepare("DELETE FROM studio_chop WHERE profile_id = ?").run(profileId).changes);
    const clipsGone = Number(db.prepare("DELETE FROM studio_clip WHERE profile_id = ?").run(profileId).changes);
    const songsGone = Number(db.prepare("DELETE FROM studio_song WHERE profile_id = ? AND kind = 'syng'").run(profileId).changes);
    const voicesGone = Number(db.prepare("DELETE FROM studio_song WHERE profile_id = ? AND kind = 'voice'").run(profileId).changes);
    const padsGone = Number(db.prepare("DELETE FROM studio_letter WHERE profile_id = ? AND letter GLOB '[0-9a-f]'").run(profileId).changes);
    const stateGone = Number(db.prepare(`DELETE FROM studio_state WHERE profile_id = ? AND key IN (${STATE_KEYS.map(() => "?").join(", ")})`)
      .run(profileId, ...STATE_KEYS).changes);
    db.exec("COMMIT");
    return { chops: chopsGone, tracks: tracksGone, clips: clipsGone, songs: songsGone, voices: voicesGone, pads: padsGone, state: stateGone };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export interface StudioCounts { chop: boolean; tracks: number; clips: number; songs: number; voices: number; band: boolean; pads: number }

/** Counts, for /admin. */
export function studioCounts(db: DatabaseSync, profileId: string): StudioCounts {
  const n = (sql: string, ...args: string[]) => Number((db.prepare(sql).get(profileId, ...args) as { n: number }).n);
  return {
    chop: currentChop(db, profileId) !== null,
    tracks: n("SELECT COUNT(*) AS n FROM studio_track WHERE profile_id = ?"),
    clips: n("SELECT COUNT(*) AS n FROM studio_clip WHERE profile_id = ?"),
    songs: n("SELECT COUNT(*) AS n FROM studio_song WHERE profile_id = ? AND kind = ?", "syng"),
    voices: n("SELECT COUNT(*) AS n FROM studio_song WHERE profile_id = ? AND kind = ?", "voice"),
    band: n("SELECT COUNT(*) AS n FROM studio_state WHERE profile_id = ? AND key = ?", "band") > 0,
    pads: padSounds(db, profileId).length,
  };
}
