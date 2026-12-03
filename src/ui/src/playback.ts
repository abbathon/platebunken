/**
 * What his page believes is playing, set against what Music Assistant says.
 *
 * The page used to know only what had been pressed on it. `state.now` was written by `play()`
 * and by nothing else, and the position was not even asked for while it was empty. So after a
 * Chromium restart, an /admin reload, his alarm, or a parent starting a record, sound played
 * with the now-playing bar idle and Pause dead; and a record that ended by itself never ended
 * on screen, because "nothing is playing" only removed the progress bar.
 *
 * This file is the judgement, pulled out of main.ts so it can be tested: no DOM, no fetch, no
 * clock. main.ts asks `/api/speaker/position` every two seconds, hands the answer here, and
 * draws what comes back.
 *
 * What Music Assistant does with each command was read in its source (2.9.9, 2.10.0, 2.10.15;
 * controllers/player_queues and controllers/players), not assumed:
 *   - `next` on the last item of the queue returns without doing anything;
 *   - `previous` restarts the track once it is 5 s in, and steps back before that;
 *   - a queue paused for 30 s is stopped by MA itself and goes idle, keeping its item, and
 *     `play` then carries it on from where it was;
 *   - a queue that played to its end is marked `ended` (2.10) or cleared (2.9).
 */
import { sameUri } from "../../ma/position.ts";

/** `/api/speaker/position`, as the page uses it (src/ma/position.ts `Position`). */
export interface PosLike {
  albumUri: string | null;
  trackUri: string | null;
  trackNumber: number | null;
  /** Absent from an older server. */
  discNumber?: number | null;
  elapsedSec: number;
  durationSec: number;
  playing: boolean;
  queueIndex?: number | null;
  queueItems?: number;
}

export interface AlbumLike {
  uri: string;
  tracks: readonly { n: number; uri: string | null }[];
}

/**
 * The record in his crate that the speaker is on, or null. By the album's uri, or by one of
 * its tracks (a library album whose tracks are the provider's, or the other way round).
 * **Only ever a record from the crate he was given**: this is the one way anything the page
 * did not start can reach his screen.
 */
export function albumOf<A extends AlbumLike>(crate: readonly (A | null)[], p: PosLike): A | null {
  for (const a of crate) if (a && sameUri(a.uri, p.albumUri)) return a;
  if (!p.trackUri) return null;
  for (const a of crate) if (a && a.tracks.some((t) => sameUri(t.uri, p.trackUri))) return a;
  return null;
}

/**
 * Which row of his number line is playing; 0 when the track is not on it.
 *
 * By the track's uri first. The list keeps the first of each track number (store/crate.ts
 * `setTracks`), which for a record of two discs is disc 1, while MA's queue holds both: by
 * number alone, disc 2's first track lit row 1. The number is the fallback, for a list without
 * uris or a queue whose uris are of another kind, and never for a track MA says is on a later
 * disc.
 */
export function trackOf(album: AlbumLike, p: PosLike): number {
  const byUri = album.tracks.find((t) => sameUri(t.uri, p.trackUri));
  if (byUri) return byUri.n;
  if ((p.discNumber ?? 1) > 1) return 0;
  return p.trackNumber !== null && album.tracks.some((t) => t.n === p.trackNumber) ? p.trackNumber : 0;
}

/** The row after this one on his list, or null: at its end only MA's queue knows what follows. */
export function nextRow(album: AlbumLike, track: number): number | null {
  const i = album.tracks.findIndex((t) => t.n === track);
  return i >= 0 && i + 1 < album.tracks.length ? album.tracks[i + 1]!.n : null;
}

/** MA restarts the track at or past this many seconds in, and steps back before it. */
export const PREVIOUS_RESTARTS_AFTER_SEC = 5;

/**
 * The row "back" will land on, to draw at once. `elapsedSec` null (nothing known): no guess,
 * the row stays and the next poll says.
 */
export function previousRow(album: AlbumLike, track: number, elapsedSec: number | null): number {
  if (elapsedSec === null || elapsedSec >= PREVIOUS_RESTARTS_AFTER_SEC) return track;
  const i = album.tracks.findIndex((t) => t.n === track);
  return i > 0 ? album.tracks[i - 1]!.n : track;
}

export interface Belief<A> {
  /** `track` is the row's number; 0 for a track of this record that is not on his list. */
  now: { album: A; track: number } | null;
  playing: boolean;
  /** Polls in a row that said the page is wrong: nothing playing, or something not his. */
  misses: number;
}

/** How long after his own press a poll is not allowed to overrule it. */
export const GRACE_MS = 4000;
/** One odd answer is not the truth yet; this many in a row is. Two polls is four seconds. */
export const MISSES = 2;

/**
 * One answer from the speaker, and what the page should believe after it.
 *
 * `settled` is false while a command of his is still on its way or just landed (main.ts): then
 * nothing changes. `ended` is the one thing that is more than belief: the record ran out by
 * itself, and the screen goes back to the crate with it (main.ts `endOfRecord`).
 */
export function reconcile<A extends AlbumLike>(
  b: Belief<A>, p: PosLike | null, crate: readonly (A | null)[], settled: boolean,
): Belief<A> & { ended: boolean } {
  if (!settled) return { ...b, misses: 0, ended: false };

  if (p === null) {
    // Paused is not ended: MA lets go of a paused queue after 30 s and the position is null
    // from then on. His Play still carries the record on (speaker.ts `queueHolds`).
    if (!b.now || !b.playing) return { ...b, misses: 0, ended: false };
    if (b.misses + 1 < MISSES) return { ...b, misses: b.misses + 1, ended: false };
    return { now: null, playing: false, misses: 0, ended: true };
  }

  // An item MA has not resolved yet carries no uris: it says nothing either way.
  if (!p.albumUri && !p.trackUri) return { ...b, misses: 0, ended: false };

  const album = albumOf(crate, p);
  if (!album) {
    // Something that is not in his crate is on his speaker. It is never shown; what the page
    // believed goes too, since it is no longer what sounds.
    if (!b.now) return { now: null, playing: false, misses: 0, ended: false };
    if (b.misses + 1 < MISSES) return { ...b, misses: b.misses + 1, ended: false };
    return { now: null, playing: false, misses: 0, ended: false };
  }
  return { now: { album, track: trackOf(album, p) }, playing: p.playing, misses: 0, ended: false };
}

/**
 * His Play on a sleeve: carry on what he paused, or start this record.
 *
 * Resume only when this is the record the page holds as paused AND the last thing the speaker
 * was seen on is this record. It used to be a bare toggle whenever the sleeve matched, which
 * resumed whatever queue MA last held. The server asks MA's own queue once more before it
 * resumes, and starts the record at his track otherwise.
 */
export function playIntent<A extends AlbumLike>(album: A, b: Belief<A>, lastSeen: PosLike | null): "resume" | "start" {
  if (!b.now || b.playing || b.now.album.uri !== album.uri) return "start";
  return lastSeen && albumOf([album], lastSeen) ? "resume" : "start";
}

/**
 * The speaker's level as blocks: the inverse of the server's `levelFor` (speaker.ts), so the
 * blocks show what the room does. A level above the ceiling is full blocks; there is nothing
 * above full.
 */
export function blocksFor(level: number, ceiling: number, steps: number): number {
  if (!Number.isFinite(level) || !(ceiling > 0) || !(steps > 0)) return 0;
  return Math.max(0, Math.min(steps, Math.round((level / ceiling) * steps)));
}

/** A cursor that is on the list, whatever the list has shrunk to. */
export function clampCursor(cursor: number, length: number): number {
  return Math.max(0, Math.min(length - 1, cursor));
}
