/** The tablet's own small rules (tablet.ts), pure. */

/** Where she is: on the covers, or in one of the games' screens (spill/ui.ts, spillAt). */
export type At = "wall" | "hub" | "levels" | "play" | "week" | "step" | "done" | "room";

/** In a round. It is not cut off by bedtime at once, nor by the page being loaded anew. */
export const inRound = (at: At): boolean => at === "play" || at === "week" || at === "step";

/** What the way back says, or null where the two tabs stand instead. */
export function backWord(at: At): string | null {
  if (at === "wall" || at === "hub") return null;
  return inRound(at) ? "Slutt" : "Alle spillene";
}

/**
 * A tablet sleeps for hours with the page open, where the kiosks are told to load a new version.
 * Coming back after this long, it loads the page anew, unless she is in the middle of something.
 */
export const STALE_MS = 60 * 60_000;
export const stale = (hiddenMs: number, at: At): boolean => hiddenMs >= STALE_MS && !inRound(at) && at !== "room";

/** A round may end after bedtime; this many minutes, then it closes too (as on her wall, main.ts). */
export const ROUND_MIN = 15;
export const closesAt = (at: At, slept: number | null): boolean => at !== "wall" && !(inRound(at) && (slept ?? 0) < ROUND_MIN);
