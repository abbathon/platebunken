/**
 * The band's audio clips, as arithmetic (band.ts and engine.ts do the Web Audio): his voice
 * take, the record cut into one-bar loops, and the little waveform each clip shows. Pure: no DOM
 * and no audio (take.test.ts).
 */

/**
 * When a voice take happens. He presses an empty voice cell; the next bar line is a bar of
 * count-in (four wood clicks he can see as four dots), and the two bars after it are his take.
 * He hears the beat late by the output latency and sings to what he hears, so the take window
 * is that much later than the bar lines.
 */
export function takeWindow(nextBar: number, barDur: number, latency: number): { count: number; from: number; to: number } {
  const from = nextBar + barDur + latency;
  return { count: nextBar, from, to: from + 2 * barDur };
}

/** Quieter than this at its loudest, a take was silence (he did not sing): nothing is kept. */
export const SILENT_PEAK = 0.03;

/**
 * The take from the blocks the microphone tap collected (each stamped with the context time of
 * its first sample): `seconds` of it from `from`, at `rate`, with a few ms of fade at both ends
 * so the loop does not click. Null if it was silence.
 */
export function stitch(blocks: readonly { t: number; d: Float32Array }[], from: number, seconds: number, rate: number): Float32Array<ArrayBuffer> | null {
  const n = Math.round(seconds * rate);
  if (n <= 0) return null;
  const out = new Float32Array(n);
  for (const b of blocks) {
    const at = Math.round((b.t - from) * rate);
    for (let k = 0; k < b.d.length; k++) { const j = at + k; if (j >= 0 && j < n) out[j] = b.d[k]; }
  }
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  if (peak < SILENT_PEAK) return null;
  const f = Math.min(Math.floor(0.008 * rate), n >> 1);
  for (let k = 0; k < f; k++) { out[k] *= k / f; out[n - 1 - k] *= k / f; }
  return out;
}

/**
 * The record track's four clips: one-bar loops at bars 1, 3, 5 and 7 of the record (or as far
 * as it goes), as offsets in seconds into its buffer.
 */
export function recordLoops(song: { duration: number; bpm: number; downbeat: number }): number[] {
  const bar = (60 / song.bpm) * 4;
  const bars = Math.max(1, Math.floor((song.duration - song.downbeat) / bar));
  return [0, 2, 4, 6].map((b) => song.downbeat + Math.min(b, bars - 1) * bar);
}

/** Peaks for a clip's little waveform picture: `n` bars 0..1 of `data` from sample `from`, `len` long. */
export function peaks(data: Float32Array, from: number, len: number, n = 40): number[] {
  const w = Math.max(1, Math.floor(len / n));
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    let m = 0;
    for (let j = from + k * w; j < Math.min(data.length, from + (k + 1) * w); j += 8) m = Math.max(m, Math.abs(data[j]));
    out.push(m);
  }
  const top = Math.max(0.001, ...out);
  return out.map((x) => x / top);
}
