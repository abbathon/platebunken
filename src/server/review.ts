/**
 * The review queue, as the parent's phone receives it.
 *
 * ARCHITECTURE.md §6: cover, artist, preview, annotations, ✓ / ✗. Ten seconds a day. It is the
 * only way anything reaches the child's crate, and `approve()` in the store is what enforces
 * that — this module is the surface, never the gate. Nothing here may insert an album, and
 * nothing here may decide one on the parent's behalf.
 *
 * **Annotations are advisory and nothing is ever auto-rejected.** §5 gives the case that
 * settles it: Burzum's Metal Archives themes read "Mythology, Folklore, Odalism", so the most
 * notorious record in the genre passes every automated theme filter. Flags sort the queue —
 * `reviewQueue()` orders by flag count — and a person decides. This module must never gain a
 * rule that turns a flag into a decision.
 *
 * Music Assistant is not consulted. Same reason as `crate.ts`: everything needed to *draw* a
 * candidate is already in SQLite, so the queue reviews fine with MA switched off.
 */
import type { DatabaseSync } from "node:sqlite";
import {
  approve, crateEntries, getAlbum, heldForTracks, recentlyRejected, reject, release, reopenRejected, restore,
  reviewQueue, setRecommended, tracks, unapprove as unapproveInStore, waitingToRelease, withdraw, type QueueEntry, type WaitingAlbum,
} from "../store/crate.ts";
import { coverPath } from "../ma/images.ts";
import { blockList } from "../store/blocks.ts";
import { lastReleaseAt, localDate, RELEASE_HOUR } from "./trickle.ts";

/** A phone, held in one hand. Bigger than the crate tile, smaller than a desktop hero. */
const cover = (proxyId: string | null) =>
  proxyId ? { sm: coverPath(proxyId, 256, 2), lg: coverPath(proxyId, 512, 2) } : null;

export interface WireFlag {
  kind: string;
  detail: string | null;
  source: string;
}

export interface WireCandidate {
  uri: string;
  artist: string;
  title: string;
  year: number | null;
  /** null means unknown, and unknown is never clean (docs/research/03). */
  explicit: boolean | null;
  cover: { sm: string; lg: string } | null;
  source: string;
  sourceDetail: string | null;
  at: string;
  /** Advisory. Sorted on, never filtered on, and never acted on without a person. */
  flags: WireFlag[];
  /** Cached at suggestion time when the worker had them; empty is normal, not an error. */
  tracks: { n: number; title: string }[];
}

const wire = (db: DatabaseSync, e: QueueEntry): WireCandidate => ({
  uri: e.album.uri,
  artist: e.album.artist || "—",
  title: e.album.title,
  year: e.album.year,
  explicit: e.album.explicit,
  cover: cover(e.album.coverProxyId),
  source: e.source,
  sourceDetail: e.sourceDetail,
  at: e.suggestedAt,
  flags: e.flags,
  tracks: tracks(db, e.album.uri).map((t) => ({ n: t.n, title: t.title })),
});

/** An approved album on its way to the crate, but not there yet. */
export interface WireWaiting {
  uri: string;
  artist: string;
  title: string;
  cover: { sm: string; lg: string } | null;
  /**
   * The parent pushing this one to the front of the queue. Only ever meaningful here — once
   * released there is no queue order left to influence, so this field does not exist on
   * `WireCandidate` or on anything already in the crate.
   */
  recommended: boolean;
}

/**
 * The next record out, for the "I morgen tidlig" card: the position it will take and when the
 * trickle will put it there. `today` is before RELEASE_HOUR with nothing released yet today,
 * `tomorrow` when today's release has happened, `soon` when it is due now (the next check).
 */
export interface WireNext { position: number; when: "today" | "tomorrow" | "soon"; hour: number }

export function nextRelease(db: DatabaseSync, profileId: string, waiting: number, now = new Date()): WireNext | null {
  if (waiting <= 0) return null;
  const position = Number((db.prepare(`SELECT COALESCE(MAX(position) + 1, 0) AS n FROM approved WHERE profile_id = ?`)
    .get(profileId) as { n: number }).n);
  const last = lastReleaseAt(db, profileId);
  const when = last && localDate(last) === localDate(now) ? "tomorrow"
    : now.getHours() < RELEASE_HOUR ? "today" : "soon";
  return { position, when, hour: RELEASE_HOUR };
}

export interface WireReview {
  pending: WireCandidate[];
  next: WireNext | null;
  /**
   * Approved, waiting for a position. In the exact order the trickle will release them, so
   * the parent can see what "release now" is about to put in front of the child.
   */
  waiting: WireWaiting[];
  /**
   * Approved, but not releasable yet: Music Assistant has not given up a track list, and
   * `release()` will not spend a permanent crate position on an album that opens onto
   * nothing. Sent so the parent is never left wondering why a ✓ produced no record — the
   * answer is "it is coming", and the page says so.
   */
  held: WireWaiting[];
  /**
   * The way back from a mis-tapped ✗. `approve()` refuses to reach past a rejection, so
   * without this a wrong tap on a phone loses the album silently and for good.
   */
  rejected: WireCandidate[];
}

const wireWaiting = (a: WaitingAlbum): WireWaiting => ({
  uri: a.uri,
  artist: a.artist || "—",
  title: a.title,
  cover: cover(a.coverProxyId),
  recommended: a.recommended,
});

export function wireReview(db: DatabaseSync, profileId: string): WireReview {
  // A blocked record is not a question any more: the parent already answered it, for both
  // children. Left out of the queue rather than shown with a ✓ that `decide` would refuse.
  const blocks = blockList(db);
  const waiting = waitingToRelease(db, profileId).map(wireWaiting);
  return {
    pending: reviewQueue(db).filter((e) => !blocks.isBlocked(e.album)).map((e) => wire(db, e)),
    next: nextRelease(db, profileId, waiting.length),
    waiting,
    held: heldForTracks(db, profileId).map(wireWaiting),
    rejected: recentlyRejected(db, 10).map((e) => wire(db, e)),
  };
}

export interface ReleaseResult {
  ok: boolean;
  released: { artist: string; title: string; position: number }[];
  error?: string;
}

/**
 * Put approved albums on the grid now, rather than waiting for the morning.
 *
 * The trickle (§4.1) exists so the shelf changes while he is asleep and there is nearly always
 * a reason to walk over and look. This is the parent overriding that on purpose, which is
 * theirs to do — they are the authority the whole product is built around.
 *
 * It deliberately goes through the same `release()` as the trickle, so positions come from one
 * place and stay append-only. It also stamps `released_at`, which means a manual release
 * counts as the day's release and the automatic one will not fire again today. That is the
 * honest behaviour rather than a special case: a release is a release.
 */
export function releaseNow(db: DatabaseSync, profileId: string, count: number): ReleaseResult {
  const n = Math.max(1, Math.min(Number.isFinite(count) ? Math.trunc(count) : 1, 50));
  try {
    const out = release(db, profileId, n);
    // Read the positions back rather than assuming: release() is the only thing that knows
    // what number each album actually got.
    const placed = out.map((a) => {
      const row = db.prepare(`SELECT position FROM approved WHERE profile_id = ? AND uri = ?`)
        .get(profileId, a.uri) as { position: number } | undefined;
      return { artist: a.artist || "—", title: a.title, position: Number(row?.position ?? -1) };
    });
    return { ok: true, released: placed };
  } catch (e) {
    return { ok: false, released: [], error: (e as Error).message };
  }
}

export type Decision = "approved" | "rejected";

export interface DecideResult {
  ok: boolean;
  /** What to tell the parent when it did not go through. Never shown to the child. */
  error?: string;
}

/**
 * Record one decision.
 *
 * Both outcomes are idempotent from the caller's side — a phone on a flaky connection retries,
 * and a double tap is a tap. What is NOT allowed is reaching past a decision already taken:
 * the store throws, and that throw is reported rather than swallowed, because a parent who
 * thinks they approved something and did not is worse off than one who sees an error.
 */
export function decide(db: DatabaseSync, profileId: string, uri: string, decision: Decision): DecideResult {
  try {
    if (decision === "approved") {
      // The block list outranks a ✓ from a stale tab: blocked means never, for both children.
      const a = getAlbum(db, uri);
      if (a && blockList(db).isBlocked(a)) {
        return { ok: false, error: "Albumet eller artisten er blokkert." };
      }
      approve(db, profileId, uri);
    }
    else reject(db, uri);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Take back a ✓ while the record is still waiting (store `unapprove`). A released record keeps
 * its position; the parent is told so rather than silently refused.
 */
export function unapprove(db: DatabaseSync, profileId: string, uri: string): DecideResult {
  try {
    return unapproveInStore(db, profileId, uri)
      ? { ok: true }
      : { ok: false, error: "Plata har allerede fått plass i bunken hans. Bruk «Ta ut» under Bunken." };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Put a rejected album back in the queue — the parent undoing themselves.
 *
 * This was first built as `suggest()` again, on the theory that a change of mind should be a
 * new candidacy rather than an edit. Driving the real page showed that silently does nothing:
 * `suggest` is ON CONFLICT DO NOTHING and there are only four legal sources, so an album
 * already rejected from that source never comes back. The button reported success and the
 * album stayed gone — the worst of both.
 *
 * `reopenRejected` is therefore its own verb in the store, and `suggest` deliberately keeps
 * its no-op behaviour so the daily curation worker can never resurrect a rejection.
 */
export function reopen(db: DatabaseSync, uri: string): DecideResult {
  try {
    if (!reopenRejected(db, uri)) {
      return { ok: false, error: "Albumet var ikke avvist, så det er ingenting å angre." };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * The parent pre-selecting which approved album goes out next. Only ever true for something
 * still waiting — `setRecommended` refuses a released album, so `ok:false` here means either
 * the uri is not this profile's, or it is already in the crate and there is nothing left for
 * the flag to change.
 */
export function recommend(db: DatabaseSync, profileId: string, uri: string, on: boolean): DecideResult {
  if (!setRecommended(db, profileId, uri, on)) {
    return { ok: false, error: "Albumet er ikke i køen for utgivelse." };
  }
  return { ok: true };
}

/* ── the crate itself, for the parent ────────────────────────────────────── */

/** His grid as the parent sees it: every released record, on it or taken out. */
export function wireCrateAdmin(db: DatabaseSync, profileId: string) {
  return {
    albums: crateEntries(db, profileId).map(({ coverProxyId, ...rest }) => ({ ...rest, cover: cover(coverProxyId) })),
  };
}

/**
 * Take a record off his grid, or put it back. Both are reversible — see `restore` in the
 * store — so /admin offers them as a button with an undo, not behind a warning.
 */
export function setInCrate(db: DatabaseSync, profileId: string, uri: string, on: boolean): DecideResult {
  const done = on ? restore(db, profileId, uri) : withdraw(db, profileId, uri);
  if (!done) {
    return { ok: false, error: on ? "Plata er ikke tatt ut, så det er ingenting å sette tilbake." : "Plata står ikke i bunken." };
  }
  return { ok: true };
}
