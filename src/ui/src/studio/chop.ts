/**
 * The chop (plan §9): the last few seconds of the record, cut into sixteen pad sounds where the
 * beats hit. Pure arithmetic on samples, so node:test can check it; making AudioBuffers from the
 * slices is the caller's one line.
 *
 * Cut where the beats hit, because a slice that starts on a drum hit sounds like an instrument
 * and one that starts half-way through a note sounds like a mistake. The detector is the plain
 * one — the rise in short-time energy, picked at local peaks — since a record's drums are what
 * it should find, and that is what energy finds best.
 *
 * Pads are in time order: pad 0 (bottom-left) is the oldest slice, so playing the pads in order
 * plays the record back, which is the first thing a child tries.
 */

export interface Slice { start: number; end: number }   // sample indices into the mono tape

/** How many pads a chop fills. */
export const SLICES = 16;
/** Only the newest stretch of the tape is chopped: a few bars at any ordinary tempo. */
export const CHOP_SECONDS = 8;
/** A pad never plays longer than this, so a slow record still gives short, hittable sounds. */
export const MAX_SLICE_S = 1.2;
/** Two hits closer than this are one hit (a flam), not two pads. */
const MIN_GAP_S = 0.09;
/** Every slice starts this much before its onset, so the attack is not cut off. */
const PRE_ROLL_S = 0.004;
/** Fades on both ends so no slice clicks. */
const FADE_IN_S = 0.002, FADE_OUT_S = 0.012;

const HOP = 256, WIN = 512;

/** The tape's frame (see platebunken-vis.py: "T", u32 rate, stereo s16) → mono float, rate. */
export function decodeTape(bytes: ArrayBuffer): { rate: number; mono: Float32Array } | null {
  const v = new DataView(bytes);
  if (bytes.byteLength < 5 || v.getUint8(0) !== 0x54) return null;
  const rate = v.getUint32(1, true);
  const frames = Math.floor((bytes.byteLength - 5) / 4);
  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const at = 5 + i * 4;
    mono[i] = (v.getInt16(at, true) + v.getInt16(at + 2, true)) / 65536;
  }
  return rate > 0 ? { rate, mono } : null;
}

/** Onset strength per hop: how much the (log) energy rose since the hop before, never below 0. */
export function onsetStrength(x: Float32Array): Float32Array {
  const hops = Math.max(0, Math.floor((x.length - WIN) / HOP) + 1);
  const out = new Float32Array(hops);
  let prev = -Infinity;
  for (let h = 0; h < hops; h++) {
    let e = 0;
    // First difference: a cheap high-pass, so a bass note's long swell counts less than a hit.
    for (let i = h * HOP + 1; i < h * HOP + WIN; i++) { const d = x[i] - x[i - 1]; e += d * d; }
    const db = 10 * Math.log10(e / WIN + 1e-10);
    out[h] = h === 0 ? 0 : Math.max(0, db - prev);
    prev = db;
  }
  return out;
}

/** Hop indices of onsets, strongest first: local maxima above the average, at least MIN_GAP apart. */
export function pickOnsets(strength: Float32Array, rate: number): number[] {
  const gap = Math.max(1, Math.round((MIN_GAP_S * rate) / HOP));
  let mean = 0;
  for (const s of strength) mean += s;
  mean /= Math.max(1, strength.length);
  const cands: number[] = [];
  for (let h = 1; h < strength.length; h++) {
    const s = strength[h];
    if (s <= mean * 1.5 || s < 1) continue;          // 1 dB: below that nothing was hit
    let peak = true;
    for (let j = Math.max(0, h - gap); j <= Math.min(strength.length - 1, h + gap); j++) {
      if (strength[j] > s || (strength[j] === s && j < h)) { peak = false; break; }
    }
    if (peak) cands.push(h);
  }
  return cands.sort((a, b) => strength[b] - strength[a]);
}

/**
 * Sixteen slices of `mono`'s last CHOP_SECONDS, in time order. With fewer clear hits than pads
 * (a quiet passage, speech) the longest slices are halved until there are sixteen, so every pad
 * always has a sound. A tape shorter than a second gives none: there is nothing to chop yet.
 */
export function chop(mono: Float32Array, rate: number): Slice[] {
  const from = Math.max(0, mono.length - Math.round(CHOP_SECONDS * rate));
  const x = mono.subarray(from);
  if (x.length < rate) return [];
  const pre = Math.round(PRE_ROLL_S * rate), maxLen = Math.round(MAX_SLICE_S * rate);

  const starts = pickOnsets(onsetStrength(x), rate)
    .slice(0, SLICES)
    .map((h) => Math.max(0, hitIn(x, h) - pre))
    .sort((a, b) => a - b);
  if (starts.length === 0 || starts[0] > 0) starts.unshift(0);

  let cuts: Slice[] = starts.map((s, i) => ({ start: s, end: i + 1 < starts.length ? starts[i + 1] : x.length }));
  // Keep the newest sixteen when the forced start at 0 made seventeen.
  if (cuts.length > SLICES) cuts = cuts.slice(cuts.length - SLICES);
  while (cuts.length < SLICES) {
    let longest = 0;
    for (let i = 1; i < cuts.length; i++) if (len(cuts[i]) > len(cuts[longest])) longest = i;
    const c = cuts[longest], mid = c.start + Math.floor(len(c) / 2);
    if (mid - c.start < rate * 0.02) break;          // nothing left worth halving
    cuts.splice(longest, 1, { start: c.start, end: mid }, { start: mid, end: c.end });
  }
  return cuts.map((c) => ({ start: c.start + from, end: Math.min(c.end, c.start + maxLen) + from }));
}

const len = (s: Slice): number => s.end - s.start;

/**
 * The sample where the hit is, for an onset at hop `h`. The energy of window h rose because
 * something new entered its last hop, so the sharpest change in that hop is the hit.
 */
function hitIn(x: Float32Array, h: number): number {
  const from = h * HOP + WIN - HOP, to = Math.min(x.length, h * HOP + WIN);
  let best = from, m = -1;
  for (let i = Math.max(1, from); i < to; i++) {
    const d = Math.abs(x[i] - x[i - 1]);
    if (d > m) { m = d; best = i; }
  }
  return best;
}

/** One slice as samples, with its fades, ready for an AudioBuffer. */
export function render(mono: Float32Array, s: Slice, rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(mono.subarray(s.start, s.end));
  const fi = Math.min(out.length >> 1, Math.round(FADE_IN_S * rate));
  const fo = Math.min(out.length >> 1, Math.round(FADE_OUT_S * rate));
  for (let i = 0; i < fi; i++) out[i] *= i / fi;
  for (let i = 0; i < fo; i++) out[out.length - 1 - i] *= i / fo;
  return out;
}
