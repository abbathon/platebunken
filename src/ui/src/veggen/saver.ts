// The drift (logic.ts, restFor): her wall's screen saver. When nobody has touched the wall for a
// minute and nothing plays, the room goes dark and her own covers drift across it, slowly, at
// three depths, with the time and the day's weather large enough to read from the bed.
//
// Kiosk 2 is slow at anything the GPU must repaint (0.9.27). Everything here is transform and
// opacity on a handful of layers: each cover is one layer that slides, and nothing is drawn
// again while it does. The clock moves to a new place every few minutes so nothing stands
// still long enough to mark the screen.

/** Covers drifting at once: three at each depth. Each is a layer of its own, so few. */
export const SAVER_COVERS = 9;

/** Share of the screen's height, from the top, that the covers keep to; the clock stands below it. */
export const CLEAR_BELOW = 0.58;

/** The records the drift draws from: anything with a cover (a painted sleeve is no picture). */
export interface SaverRecord { uri: string; cover: { lg: string } | null }

/**
 * Which of her records drift this time. Every record once before any comes again; a wall
 * larger than the drift shows the next window of it each round, so all of it comes by.
 */
export function saverPicks<T extends SaverRecord>(wall: readonly T[], round: number, n = SAVER_COVERS): T[] {
  const seen = new Set<string>();
  const withArt = wall.filter((a) => {
    if (!a.cover?.lg || seen.has(a.cover.lg)) return false;
    seen.add(a.cover.lg);
    return true;
  });
  if (!withArt.length || n < 1) return [];
  const take = Math.min(n, withArt.length);
  const r = ((Math.trunc(round) % withArt.length) + withArt.length) % withArt.length;
  const from = withArt.length > n ? (r * n) % withArt.length : r;
  return Array.from({ length: take }, (_, i) => withArt[(from + i) % withArt.length]);
}

/**
 * One depth of the room: far ones are small, dim and slow; near ones larger, brighter, quicker.
 * `light` is how much of the cover shows through the dark (1 is all of it). Covers stay opaque,
 * so one passing in front hides the one behind instead of the two showing through each other.
 */
interface Depth { size: number; light: number; seconds: number; top: number; bottom: number; z: number }
// size is a share of the screen's height; top/bottom the band (shares of the height) the
// cover's centre stays in. All of them keep to the upper room: the clock has the lower part
// (CLEAR_BELOW), and nothing drifts behind its digits.
const DEPTHS: readonly Depth[] = [
  { size: 0.27, light: 0.86, seconds: 150, top: 0.22, bottom: 0.40, z: 3 },
  { size: 0.15, light: 0.36, seconds: 290, top: 0.12, bottom: 0.46, z: 1 },
  { size: 0.21, light: 0.58, seconds: 210, top: 0.15, bottom: 0.44, z: 2 },
];

export interface Drift {
  /** Side of the square, in CSS pixels. */
  size: number;
  light: number;
  z: number;
  /** One crossing, right to left, in ms; the animation repeats it for ever. */
  duration: number;
  /** Negative: the crossing is already under way when the drift starts, so the room is never empty. */
  delay: number;
  /** Keyframes for `transform`, start, middle and end of the crossing. */
  frames: string[];
}

const frac = (x: number) => x - Math.floor(x);
const px = (n: number) => Math.round(n * 10) / 10;
const tf = ([x, y, r]: Pt) => `translate3d(${px(x)}px, ${px(y)}px, 0) rotate(${px(r)}deg)`;
type Pt = readonly [x: number, y: number, deg: number];
interface Lane { size: number; light: number; z: number; duration: number; phase: number; pts: readonly [Pt, Pt, Pt] }

/**
 * Where each of `count` covers crosses a `w` × `h` room. The i-th cover goes to depth i % 3, so
 * a few covers still use all three; covers at the same depth move at the same speed an even
 * distance apart and never meet, and covers at different depths pass behind one another.
 * `round` varies the lanes from one drift to the next.
 */
function lanes(count: number, w: number, h: number, round: number): Lane[] {
  const n = Math.max(0, Math.min(count, SAVER_COVERS));
  const perDepth = [0, 1, 2].map((d) => Math.ceil(Math.max(0, n - d) / 3));
  return Array.from({ length: n }, (_, i) => {
    const d = DEPTHS[i % 3], k = Math.floor(i / 3), m = perDepth[i % 3];
    const size = Math.round(d.size * h);
    const pad = Math.round(h * 0.04);
    const x0 = w + pad, x1 = -size - pad;
    // Lanes by the golden ratio: spread over the band, never two the same, a new set each round.
    const lane = frac(0.5 + (k + 1 + round * 0.37 + i * 0.11) * 0.618034);
    const y0 = (d.top + (d.bottom - d.top) * lane) * h - size / 2;
    const rise = (lane < 0.5 ? 1 : -1) * h * 0.025;
    const tilt = (k % 2 ? 1 : -1) * (1.2 + lane * 1.6);
    return {
      size, light: d.light, z: d.z, duration: d.seconds * 1000,
      phase: frac(k / m + (i % 3) * 0.17 + round * 0.29),
      pts: [[x0, y0, tilt], [(x0 + x1) / 2, y0 + rise, -tilt * 0.4], [x1, y0 - rise * 0.3, tilt * 0.6]],
    };
  });
}

export function saverDrift(count: number, w: number, h: number, round = 0): Drift[] {
  return lanes(count, w, h, round).map((l) => ({
    size: l.size, light: l.light, z: l.z, duration: l.duration,
    delay: -Math.round(l.phase * l.duration),
    frames: l.pts.map(tf),
  }));
}

/**
 * The same room standing still, for reduced motion: every cover where its crossing would have
 * it as the drift starts, so nothing moves and the picture still changes from one drift to the next.
 */
export function saverStill(count: number, w: number, h: number, round = 0): { size: number; light: number; z: number; transform: string }[] {
  return lanes(count, w, h, round).map((l) => {
    const [a, b] = l.phase < 0.5 ? [l.pts[0], l.pts[1]] : [l.pts[1], l.pts[2]];
    const t = l.phase < 0.5 ? l.phase * 2 : (l.phase - 0.5) * 2;
    return { size: l.size, light: l.light, z: l.z, transform: tf([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]) };
  });
}

/** How long the clock stays in one place before it moves on. */
export const CLOCK_STAY_MS = 4 * 60_000;

export interface ClockSpot { side: "start" | "end"; lift: number }
// Lower left, lower right, a little higher each time round: no pixel lit by the same digit for long.
const SPOTS: readonly ClockSpot[] = [
  { side: "start", lift: 0 }, { side: "end", lift: 0.02 }, { side: "start", lift: 0.035 },
  { side: "end", lift: 0.005 }, { side: "start", lift: 0.015 }, { side: "end", lift: 0.035 },
];

/** Where the clock stands at `ms` (Date.now()): lift is a share of the screen's height, upward. */
export function clockSpot(ms: number): ClockSpot {
  return SPOTS[Math.floor(ms / CLOCK_STAY_MS) % SPOTS.length];
}
