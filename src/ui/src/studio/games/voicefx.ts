/**
 * Syng med's rules (syng.ts), pure, so voicefx.test.ts drives them under node: which voices there
 * are and where they stand, how high his voice is, and what goes on the shelf.
 *
 * THE TEN VOICES, in one order on both kiosks (karaoke review, 2026-12-24): the funniest and most
 * different nearest the hand. Keys 1-9 and 0, his pads 1-10, her row of buttons. "plain" is no
 * creature: his own voice.
 */

export type EffectId =
  | "plain" | "mus" | "kjempe" | "robot" | "romvesen" | "spokelse" | "kor" | "vann" | "ekko" | "hule" | "synger"
  | "hall" | "telefon" | "wah";
export type Creature = Exclude<EffectId, "plain">;

/** Mouse, giant, robot, alien, ghost, choir, under water, echo, cave, the singing robot. */
export const EFFECTS: readonly Creature[] = ["mus", "kjempe", "robot", "romvesen", "spokelse", "kor", "vann", "ekko", "hule", "synger"];
/**
 * Stadium, telephone and wah: no pad and no key since 2026-12-24 (each was closer to his own voice
 * than any of the ten that are left). What was recorded with them still shows and plays.
 */
export const RETIRED: readonly Creature[] = ["hall", "telefon", "wah"];
/** Is this a voice we know, from a recording's own note of what it was made with? */
export const isEffect = (x: unknown): x is EffectId => x === "plain" || EFFECTS.includes(x as Creature) || RETIRED.includes(x as Creature);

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

/** How many of his songs the shelf holds. */
export const SHELF_MAX = 6;

/** The effect he used most in a song: its badge on the shelf. */
export function mostUsed<T extends string>(use: ReadonlyMap<T, number>, fallback: T): T {
  let top = fallback, n = 0;
  for (const [k, v] of use) if (v > n) { top = k; n = v; }
  return top;
}
