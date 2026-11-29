/**
 * Whose listen this was, and which account it goes to (docs/plans/2026-11-29-studio-and-sibling.md §5.8).
 *
 * `ma/listens.ts` follows exactly one queue and knows nothing about children. Before profiles,
 * `speaker.ts` kept one tracker for the default profile's speaker and one scrobbler with
 * `LISTENBRAINZ_TOKEN`. Now each profile with a speaker has a tracker on that speaker's queue,
 * and each profile has its own scrobbler with its own token.
 *
 * **The attribution is fixed when a tracker is made, and never changes.** A tracker is made for
 * one (queue, profile) pair and reports only to that profile. When a queue changes hands, which
 * happens when a parent moves a profile to another speaker, the old tracker is flushed first.
 * Its open listen happened while it was the old profile's, so it is kept as the old profile's,
 * and the new owner starts clean. There is no code path that hands one profile's listen to the
 * other profile's sink or scrobbler. That is what the tests check.
 *
 * A queue that no profile owns is not tracked at all. Somebody else in the house playing on a
 * speaker that is not either child's is not either child's listening.
 *
 * "Loved feedback is never submitted" is untouched: this only ever calls `submit()`.
 */
import { createListenTracker, type Listen, type ListenTracker, type NowPlaying } from "../ma/listens.ts";
import type { PlayerQueue } from "../ma/types.ts";
import { createScrobbler, type Scrobbler, type ScrobblerOptions } from "./scrobble.ts";

export interface ListenRouterOptions {
  /** Which profile plays to this queue right now, or null. Asked on every event. */
  profileOf: (queueId: string) => string | null;
  /** This profile's ListenBrainz token. Empty means nothing is submitted for it, silently. */
  tokenFor: (profileId: string) => string;
  /** Where a finished listen is stored, under the profile it belongs to. */
  onListen?: (profileId: string, listen: Listen) => void;
  /** Passed to every scrobbler. Injectable for tests. */
  scrobble?: Omit<ScrobblerOptions, "token">;
  /** The trackers' clock. Injectable for tests. */
  now?: () => number;
}

export function createListenRouter(opts: ListenRouterOptions) {
  const tracked = new Map<string, { profileId: string; tracker: ListenTracker }>();
  const scrobblers = new Map<string, { token: string; scrobbler: Scrobbler }>();

  /**
   * The profile's scrobbler, made again if its token changed. The token is looked up per listen
   * rather than once, so a profile added with `pb profile` after boot, or one whose token is
   * refused because it clashes (config.ts), is right from its first listen.
   */
  function scrobblerFor(profileId: string): Scrobbler {
    const token = opts.tokenFor(profileId);
    const had = scrobblers.get(profileId);
    if (had && had.token === token) return had.scrobbler;
    const scrobbler = createScrobbler({ ...opts.scrobble, token });
    scrobblers.set(profileId, { token, scrobbler });
    return scrobbler;
  }

  function heard(profileId: string, listen: Listen): void {
    const how = listen.deliberate ? "chose" : "auto";
    const of = listen.durationSec ? `/${listen.durationSec}s` : "";
    (opts.scrobble?.onLog ?? console.log)(
      `[listen] ${profileId} ${how} ${listen.trackNumber ?? "?"} ${listen.name} ` +
      `${listen.heardSec}s${of} ${listen.completed ? "complete" : "partial"}`,
    );
    // Fire and forget, by contract: it never throws and never blocks. A scrobble that fails
    // must not be able to affect what the child hears.
    scrobblerFor(profileId).submit(listen);
    opts.onListen?.(profileId, listen);
  }

  /** The tracker for this queue's current owner, or null when nobody owns it. */
  function trackerFor(queueId: string): ListenTracker | null {
    const owner = opts.profileOf(queueId);
    const had = tracked.get(queueId);
    if (had && had.profileId === owner) return had.tracker;
    if (had) {
      // Changed hands. What was open is the old owner's; close it before forgetting it.
      tracked.delete(queueId);
      had.tracker.flush();
    }
    if (!owner) return null;
    const tracker = createListenTracker({ queueId, onListen: (l) => heard(owner, l), now: opts.now });
    tracked.set(queueId, { profileId: owner, tracker });
    return tracker;
  }

  return {
    /** One queue event from Music Assistant, for whichever queue it is. */
    observe(q: PlayerQueue): void {
      trackerFor(q.queue_id)?.observe(q);
    },

    /** Call immediately BEFORE a play command on this player (see `expectDeliberate`). */
    expectDeliberate(queueId: string): void {
      trackerFor(queueId)?.expectDeliberate();
    },

    /** What is on this queue now, or null. */
    current(queueId: string): NowPlaying | null {
      return tracked.get(queueId)?.tracker.current() ?? null;
    },

    /**
     * Re-check every followed queue's owner now, rather than at its next event. Called when a
     * speaker changes hands, so a listen open on the old speaker is closed as the old owner's
     * at once and is not left waiting for an event that may never come.
     */
    reassign(): void {
      for (const queueId of [...tracked.keys()]) trackerFor(queueId);
    },

    /** End every open listen: on shutdown, or when MA goes away. */
    flush(): void {
      const all = [...tracked.values()];
      tracked.clear();
      for (const t of all) t.tracker.flush();
    },

    /** For a settings screen: is submission on for this profile, and is anything stuck? */
    status(profileId: string): { enabled: boolean; pending: number } {
      const s = scrobblerFor(profileId);
      return { enabled: s.enabled, pending: s.pending };
    },

    /** Wait for every scrobbler's current drain, so a test or a shutdown can settle. */
    async settle(): Promise<void> {
      await Promise.all([...scrobblers.values()].map((s) => s.scrobbler.settle()));
    },
  };
}

export type ListenRouter = ReturnType<typeof createListenRouter>;
