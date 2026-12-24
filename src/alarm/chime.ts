/**
 * The wake-up chime: what an alarm plays when no station or record is chosen, or the chosen one
 * cannot be played (server/alarmRunner.ts). Music-box notes on a pentatonic scale, almost
 * nothing at first and growing to the end. Our own sound, made here: no sample, no licence.
 *
 *   node scripts/alarm-chime.ts      # writes src/ui/public/alarm/chime.wav
 *
 * Only + − × ÷ and rounding, never Math.sin or Math.exp: those may differ in the last bit
 * between two versions of node, and the file is meant to be the same bytes wherever it is made.
 */
export const RATE = 16_000;
export const SECONDS = 22;
/** The loudest sample, −6 dBFS. The speaker's level is the alarm's (alarmRunner.ts); this is the file's. */
export const PEAK = 0.5;

/** D major pentatonic in whole-number ratios, from D4. */
const ROOT = 293.66;
const D4 = 1, A4 = 3 / 2, D5 = 2, E5 = 9 / 4, FS5 = 5 / 2, A5 = 3;

/** When (seconds), what, and how hard (1 is the hardest). */
const SCORE: readonly (readonly [number, number, number])[] = [
  [0.2, D5, 0.03], [1.6, A4, 0.045], [3.0, D5, 0.06], [4.3, E5, 0.085],
  [5.6, FS5, 0.12], [6.9, A4, 0.16], [8.1, D5, 0.2], [8.1, D4, 0.12],
  [9.3, FS5, 0.27], [10.5, A5, 0.33], [10.5, A4, 0.2], [11.6, FS5, 0.42],
  [12.7, E5, 0.5], [13.8, D5, 0.6], [13.8, D4, 0.35], [14.9, E5, 0.7],
  [15.9, FS5, 0.8], [15.9, A4, 0.4], [17.0, A5, 0.85], [18.2, D5, 0.8], [18.2, D4, 0.5],
];

/** One note's partials: frequency, strength, and the seconds it takes to fall to a third. The near-double beats slowly. */
const PARTIALS: readonly (readonly [number, number, number])[] = [
  [1, 1, 1.4], [1.003, 0.35, 1.4], [2, 0.28, 0.7], [3, 0.09, 0.35], [4.2, 0.04, 0.12],
];
const ATTACK_S = 0.05;
const END_FADE_S = 3;

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Sine and cosine by their series; good to the last digits for the angles used here (under 1.5). */
function turn(w: number): [number, number] {
  let sin = 0, cos = 0, term = 1;
  for (let n = 0; n < 24; n++) {
    const sign = n % 4 < 2 ? 1 : -1;
    if (n % 2) sin += sign * term; else cos += sign * term;
    term = (term * w) / (n + 1);
  }
  return [sin, cos];
}

/** The samples, −1..1. */
export function chimeSamples(): Float64Array {
  const out = new Float64Array(RATE * SECONDS);
  for (const [at, note, hard] of SCORE) {
    const from = Math.round(at * RATE);
    for (const [ratio, strength, fall] of PARTIALS) {
      const [sin, cos] = turn((2 * 3.141592653589793 * ROOT * note * ratio) / RATE);
      const keep = 1 - 1 / (fall * RATE);
      let s = 0, c = hard * strength;
      for (let i = from; i < out.length; i++) {
        out[i] += s * smooth((i - from) / (ATTACK_S * RATE));
        const next = (s * cos + c * sin) * keep;
        c = (c * cos - s * sin) * keep;
        s = next;
      }
    }
  }
  let top = 0;
  for (const v of out) top = Math.max(top, v < 0 ? -v : v);
  for (let i = 0; i < out.length; i++) out[i] *= (PEAK / top) * smooth((out.length - 1 - i) / (END_FADE_S * RATE));
  return out;
}

/** The file: WAV, 16-bit, mono. */
export function chimeWav(samples: Float64Array = chimeSamples()): Uint8Array {
  const size = samples.length * 2;
  const v = new DataView(new ArrayBuffer(44 + size));
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  text(0, "RIFF"); v.setUint32(4, 36 + size, true); text(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, "data"); v.setUint32(40, size, true);
  samples.forEach((x, i) => v.setInt16(44 + i * 2, Math.round(x * 32767), true));
  return new Uint8Array(v.buffer);
}

/** Level in dBFS of a stretch of the samples: its loudest sample, and its average (RMS). */
export function levelOf(samples: Float64Array, fromS: number, toS: number): { peak: number; rms: number } {
  const part = samples.subarray(Math.round(fromS * RATE), Math.round(toS * RATE));
  let top = 0, sum = 0;
  for (const x of part) { top = Math.max(top, Math.abs(x)); sum += x * x; }
  const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-9));
  return { peak: db(top), rms: db(Math.sqrt(sum / Math.max(1, part.length))) };
}
