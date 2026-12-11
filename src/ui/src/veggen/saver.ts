// The drift (logic.ts, restFor): her wall's screen saver. Its picture is the weather
// seen through a window (sky.ts); this is where the clock stands in it. Every few minutes the
// clock moves to another place, so no digit lights the same pixels for long.

/** How long the clock stays in one place before it moves on. */
export const CLOCK_STAY_MS = 4 * 60_000;

export interface ClockSpot { side: "start" | "end"; lift: number }
// Lower left, lower right, a little higher each time round.
const SPOTS: readonly ClockSpot[] = [
  { side: "start", lift: 0 }, { side: "end", lift: 0.02 }, { side: "start", lift: 0.035 },
  { side: "end", lift: 0.005 }, { side: "start", lift: 0.015 }, { side: "end", lift: 0.035 },
];

/** Where the clock stands at `ms` (Date.now()): lift is a share of the screen's height, upward. */
export function clockSpot(ms: number): ClockSpot {
  return SPOTS[Math.floor(ms / CLOCK_STAY_MS) % SPOTS.length];
}
