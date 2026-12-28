/**
 * Silence on a speaker, believed only when the speaker says so.
 *
 * A pause that was sent is not a pause that happened: Music Assistant can be away, slow, or say yes
 * and play on. The alarm and the sleep timer both took the one for the other, and put the child's own
 * level back over music that still played (review C2 and C3, 2026-12-27). So the level goes down
 * first, then the pause, then a look; and whoever asked puts the level back only on a true. On a
 * false the speaker is left at almost nothing, and the caller's next tick asks again.
 */
export interface Silencing {
  /** The level down to almost nothing. */
  low(): Promise<unknown>;
  stop(): Promise<unknown>;
  /** From what the speaker last reported, which may be a moment behind the command. */
  playing(): Promise<boolean>;
  /** The tests' clock. */
  wait?: (ms: number) => Promise<void>;
}

export const realWait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const LOOKS = 8;
const LOOK_MS = 250;

/** Never throws; `log` hears why not. */
export async function silence(s: Silencing, log: (m: string) => void): Promise<boolean> {
  let why = "the speaker still plays";
  try { await s.low(); } catch (e) { why = (e as Error).message; }
  try { await s.stop(); } catch (e) { why = (e as Error).message; }
  try {
    for (let i = 0; i < LOOKS; i++) {
      if (i) await (s.wait ?? realWait)(LOOK_MS);
      if (!(await s.playing())) return true;
    }
  } catch (e) { why = (e as Error).message; }
  log(why);
  return false;
}
