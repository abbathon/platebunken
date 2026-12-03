/**
 * His four buttons as commands to Music Assistant: pause, play, back, forward.
 *
 * Three things were wrong with how they were sent (review, 2026-12-03):
 *
 *   - Pause and play were one toggle (`play_pause`). The page decides which to send from what
 *     it believes, and a belief that is a few seconds old turned his Pause into a play. They
 *     are two commands now, and each means one thing whatever the queue is doing.
 *   - Forward on the last track sent `next`, which MA answers by doing nothing (position.ts
 *     `atQueueEnd`), while his page went back to the crate: the sound carried on with every
 *     control dead. The end of the queue is decided here, from MA's own queue, and is a stop.
 *   - Only play went through the latest-wins lane (latestWins.ts). While MA hung, every other
 *     tap was sent on top of it. They share the lane now: one command in MA per speaker, and
 *     of the taps made meanwhile only the newest is sent.
 *
 * Its own module, with MA passed in, so it can be tested without one (speaker.ts makes the one
 * the server uses).
 */
import { MaTimeout } from "../ma/client.ts";
import { atQueueEnd } from "../ma/position.ts";
import type { PlayerQueue } from "../ma/types.ts";
import { latestWins, SKIPPED } from "./latestWins.ts";

export interface TransportMa {
  queue(id: string): PlayerQueue | undefined;
  pause(id: string): Promise<unknown>;
  play(id: string): Promise<unknown>;
  stop(id: string): Promise<unknown>;
  next(id: string): Promise<unknown>;
  previous(id: string): Promise<unknown>;
}

/** `SKIPPED`: a newer tap took this one's place before it was sent. */
export type Sent<T> = T | typeof SKIPPED;

/**
 * A command that timed out is slow, not refused: MA may still carry it out. So the lane is
 * held until MA has really finished with it (MaTimeout.answered), as `playAlbum` does.
 */
export async function held<T>(command: Promise<T>): Promise<T> {
  try {
    return await command;
  } catch (e) {
    if (e instanceof MaTimeout) await e.answered;
    throw e;
  }
}

export function createTransport(ma: () => Promise<TransportMa>, lane: ReturnType<typeof latestWins> = latestWins()) {
  const send = <T>(player: string, job: (c: TransportMa) => Promise<T>): Promise<Sent<T>> =>
    lane(player, async () => job(await ma()));
  return {
    pause: (player: string) => send(player, async (c) => { await held(c.pause(player)); }),
    resume: (player: string) => send(player, async (c) => { await held(c.play(player)); }),
    previous: (player: string) => send(player, async (c) => { await held(c.previous(player)); }),
    /**
     * `ended`: that was the last track, and the speaker was stopped instead. Only for a caller
     * that asks for it (`stopAtEnd`, his page): her wall's forward on a station or an episode,
     * a queue of one, stays the nothing it was.
     */
    next: (player: string, opts: { stopAtEnd?: boolean } = {}) => send(player, async (c) => {
      // Asked when the command is sent, not when it was tapped: the lane may have waited.
      if (opts.stopAtEnd && atQueueEnd(c.queue(player))) {
        await held(c.stop(player));
        return { ended: true };
      }
      await held(c.next(player));
      return { ended: false };
    }),
  };
}
