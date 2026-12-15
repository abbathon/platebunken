/**
 * His band as it is kept between visits (band.ts saves it, keep.ts sends it; store key 'band').
 * Pure: no DOM, no audio (save.test.ts).
 *
 * What is kept: the style (the generated clips are the style's own, made again from its name,
 * clips.ts), what each track plays, its mute and volume, and which voice take is in which voice
 * slot (by its id on the server, with the tempo it was sung at). What is not: the record track's
 * clips ("Plata"), which are always cut from the record playing now, the solo (a hold, a moment's
 * thing), the tempo (the record's) and the undo history.
 */
import { KINDS, ROWS, type Lane, type TrackKind } from "./grid.ts";

export interface SavedTrack { playing: number; muted: boolean; vol: number }
export interface SavedVoice { id: string; bpm: number }
export interface SavedBand {
  v: 1;
  style: string;
  tracks: Partial<Record<TrackKind, SavedTrack>>;
  /** The voice track's four slots. */
  voice: (SavedVoice | null)[];
}

/** The audio slot shape the band keeps an id on (engine.ts Slot). */
type Slotish = { type: string; id?: string; srcBpm?: number } | null;

/**
 * The band to save. `prevVoice` is what was saved before: a voice slot that is empty now only
 * because its take did not come back from the server (or there is no voice track on this visit,
 * the microphone not plugged in) keeps its take for next time.
 */
export function bandToSave(lanes: readonly Lane<Slotish>[], style: string, prevVoice: readonly (SavedVoice | null)[]): SavedBand {
  const tracks: SavedBand["tracks"] = {};
  for (const t of lanes) {
    const playing = t.queued !== undefined ? t.queued : t.playing;
    tracks[t.kind] = { playing: t.kind === "record" ? 0 : Math.max(-1, playing), muted: t.muted, vol: Math.round(t.vol * 1000) / 1000 };
  }
  const v = lanes.find((t) => t.kind === "voice");
  const voice = Array.from({ length: ROWS }, (_, r): SavedVoice | null => {
    const s = v?.slots[r];
    if (s && s.type === "audio" && s.id) return { id: s.id, bpm: s.srcBpm ?? 100 };
    return s ? null : prevVoice[r] ?? null;
  });
  return { v: 1, style, tracks, voice };
}

const num = (x: unknown, lo: number, hi: number): x is number => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;

/** A saved band as the server gave it back, checked field by field; null if it is not one. */
export function readBand(x: unknown, styles: readonly string[]): SavedBand | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (o.v !== 1 || typeof o.style !== "string" || !styles.includes(o.style)) return null;
  const tracks: SavedBand["tracks"] = {};
  const tIn = (o.tracks && typeof o.tracks === "object" ? o.tracks : {}) as Record<string, unknown>;
  for (const k of KINDS) {
    const t = tIn[k] as Record<string, unknown> | undefined;
    if (!t || !Number.isInteger(t.playing) || !num(t.playing, -1, ROWS - 1) || typeof t.muted !== "boolean" || !num(t.vol, 0, 1)) continue;
    tracks[k] = { playing: t.playing, muted: t.muted, vol: t.vol };
  }
  const vIn = Array.isArray(o.voice) ? o.voice : [];
  const voice = Array.from({ length: ROWS }, (_, r): SavedVoice | null => {
    const s = vIn[r] as Record<string, unknown> | null | undefined;
    return s && typeof s.id === "string" && /^[\w-]{1,64}$/.test(s.id) && num(s.bpm, 40, 240) ? { id: s.id, bpm: s.bpm } : null;
  });
  return { v: 1, style: o.style, tracks, voice };
}
