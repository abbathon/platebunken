/**
 * Syng med's rules (syng.ts), pure, so voicefx.test.ts drives them under node: which voice a pad
 * or a key picks, how high his voice is, and when a song he sang is done and goes on the shelf.
 *
 * THE TEN VOICES. Along the bottom of the screen, in this order, left to right: echo, stadium,
 * choir, mouse, giant, robot, alien, telephone, wah, cave. "plain" is no picture lit: his own
 * voice. The JP-1's pads 1–10 are the ten pictures in the same order (pad 1 is the bottom-left
 * pad, as on the other games' strips), and the keyboard plays the same map (record.ts `keyPad`,
 * C is pad 1). A pad past the pictures is never dead: pads 11–16 go back to his own voice, and so
 * does the lit picture's own pad, as a second tap on the picture does (prototype QC 2026-12-04).
 */

export type EffectId =
  | "plain" | "ekko" | "hall" | "robot" | "mus" | "kjempe" | "romvesen" | "telefon" | "kor" | "wah" | "hule";

/** The order the pictures stand in (plain is "none lit", not a picture). */
export const EFFECTS: readonly Exclude<EffectId, "plain">[] = ["ekko", "hall", "kor", "mus", "kjempe", "robot", "romvesen", "telefon", "wah", "hule"];

/** The voice a pad picks, given the voice on now. */
export function fxForPad<T extends string>(index: number, effects: readonly T[], current: T | "plain"): T | "plain" {
  const id: T | "plain" = index >= 0 && index < effects.length ? effects[index] : "plain";
  return id === current ? "plain" : id;
}

/**
 * His pitch in Hz from one window of the microphone, or null (too quiet, or no clear note). A
 * plain normalised autocorrelation: enough for the ribbon's height, which is all it is used
 * for; no note is ever right or wrong here. The first strong peak wins, so octave slips stay rare.
 */
export function detectPitch(buf: Float32Array, sr: number): number | null {
  const n = buf.length;
  let rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  if (Math.sqrt(rms / n) < 0.012) return null;
  const minLag = Math.floor(sr / 1000), maxLag = Math.min(Math.floor(sr / 75), n >> 1);
  const m = n - maxLag;
  let best = 0, bestLag = -1, e0 = 0;
  for (let i = 0; i < m; i++) e0 += buf[i] * buf[i];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0, e1 = 0;
    for (let i = 0; i < m; i++) { s += buf[i] * buf[i + lag]; e1 += buf[i + lag] * buf[i + lag]; }
    const r = s / Math.sqrt(e0 * e1 + 1e-12);
    if (r > best) { best = r; bestLag = lag; }
    if (best > 0.9 && r < best - 0.1) break;
  }
  return best > 0.75 && bestLag > 0 ? sr / bestLag : null;
}

export const hzToMidi = (hz: number): number => 69 + 12 * Math.log2(hz / 440);

/**
 * Where his voice sits on the screen, 0 (bottom) to 1 (top): two and a half octaves around a
 * child's voice (E3–C6; research note 15 §5 puts a five-year-old at about C4–C5), folded by
 * octaves so a slip up or down stays close to where he was.
 */
export function pitchHeight(hz: number): number {
  let m = hzToMidi(hz);
  while (m > 84) m -= 12;
  while (m < 52) m += 12;
  return (m - 52) / 32;
}

/** Frames of the screen (about 60 a second) he must have sung before a song counts: about 3 s. */
export const TAKE_MIN_FRAMES = 90;
/** Then this long quiet, and the song goes on the shelf. */
export const TAKE_QUIET_S = 6;
/** The longest song the shelf keeps (the tape's length), and how many songs it keeps. */
export const TAKE_MAX_S = 30;
export const SHELF_MAX = 6;

/**
 * A few words now and then (talk, a cough, a laugh) never add up to a song: under TAKE_MIN_FRAMES,
 * this long quiet forgets them, so the shelf keeps only songs and never loses one to noise.
 */
export const TAKE_FORGET_S = 10;
/** The frames he has sung so far, `now` (s), his voice last heard at `lastVoice` (s). */
export function sungSoFar(sungFrames: number, lastVoice: number, now: number): number {
  return sungFrames < TAKE_MIN_FRAMES && now - lastVoice >= TAKE_FORGET_S ? 0 : sungFrames;
}

/**
 * Is his song done? He sang long enough, and has been quiet long enough since (or he is leaving:
 * `leaving` keeps a song he sang even without the quiet after it). Returns the seconds to keep
 * from the tape's end: from just before he started to now, at most TAKE_MAX_S; or 0 for "not yet".
 */
export function takeDue(sungFrames: number, firstVoice: number, lastVoice: number, now: number, leaving = false): number {
  if (sungFrames < TAKE_MIN_FRAMES) return 0;
  if (!leaving && now - lastVoice < TAKE_QUIET_S) return 0;
  return Math.min(TAKE_MAX_S, now - firstVoice + 1.5);
}

/** The effect he used most in a song: its badge on the shelf. */
export function mostUsed<T extends string>(use: ReadonlyMap<T, number>, fallback: T): T {
  let top = fallback, n = 0;
  for (const [k, v] of use) if (v > n) { top = k; n = v; }
  return top;
}
