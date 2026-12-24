/**
 * The approved set — the only thing the child's crate is ever allowed to read from.
 *
 * The gate, stated once: an album reaches the crate only by being suggested, then approved.
 * `approve()` refuses an album that was never in the queue, so there is no function in this
 * module that can put music in front of the child without a person having seen it first.
 * That is ARCHITECTURE.md §5's "architectural boundary, not a setting", made literal.
 */
import type { DatabaseSync } from "node:sqlite";
import type { Album } from "../ma/types.ts";
import { coverProxyId } from "../ma/images.ts";

export type CandidateSource = "seed" | "similar" | "chart" | "request";

export interface AlbumInput {
  uri: string;
  provider: string;
  itemId: string;
  artist: string;
  title: string;
  year?: number | null;
  mbid?: string | null;
  coverProxyId?: string | null;
  /** undefined and null both mean unknown. Never pass false for "no warning present". */
  explicit?: boolean | null;
}

export interface StoredAlbum {
  uri: string;
  provider: string;
  itemId: string;
  artist: string;
  title: string;
  year: number | null;
  mbid: string | null;
  coverProxyId: string | null;
  explicit: boolean | null;
}

/**
 * One slot in the crate. `album` is null for a withdrawn slot, which renders as an empty
 * tile — callers must not compact this array. The gap is the point: it is what keeps every
 * position after it exactly where the child left it.
 */
export interface CrateSlot {
  position: number;
  album: StoredAlbum | null;
}

/**
 * An approved album not yet in the crate, with the one fact about it that belongs to
 * `approved` rather than to the album itself — whether the parent has pushed it toward the
 * front of the release queue. Not on `StoredAlbum`: that type mirrors the `album` table, which
 * knows nothing about a candidacy's position in the queue.
 */
export interface WaitingAlbum extends StoredAlbum {
  recommended: boolean;
}

export interface QueueEntry {
  album: StoredAlbum;
  source: CandidateSource;
  sourceDetail: string | null;
  suggestedAt: string;
  flags: { kind: string; detail: string | null; source: string }[];
}

const now = () => new Date().toISOString();
const bool = (v: boolean | null | undefined) => (v === null || v === undefined ? null : v ? 1 : 0);

const toAlbum = (r: Record<string, unknown>): StoredAlbum => ({
  uri: r.uri as string,
  provider: r.provider as string,
  itemId: r.item_id as string,
  artist: r.artist as string,
  title: r.title as string,
  year: (r.year as number | null) ?? null,
  mbid: (r.mbid as string | null) ?? null,
  coverProxyId: (r.cover_proxy_id as string | null) ?? null,
  explicit: r.explicit === null || r.explicit === undefined ? null : r.explicit === 1,
});

/** Music Assistant's album shape, narrowed to what the store keeps. */
export function fromMassAlbum(a: Album): AlbumInput {
  return {
    uri: a.uri,
    provider: a.provider ?? "library",
    itemId: a.item_id,
    // "[unknown]" — brackets included — is what a tag-less rip comes through as.
    artist: a.artists?.[0]?.name ?? "",
    title: a.name,
    year: a.year ?? null,
    coverProxyId: coverProxyId(a),
    explicit: a.metadata?.explicit ?? null,
  };
}

export function ensureProfile(db: DatabaseSync, id: string, label: string): void {
  db.prepare(
    `INSERT INTO profile (id, label, created_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET label = excluded.label`,
  ).run(id, label, now());
}

/**
 * Record an album we know about. This is not approval and does not touch the crate.
 * Re-running keeps first_seen and refreshes the metadata, so a later beets pass that
 * finally gives an album artwork updates it in place without disturbing its position.
 */
export function upsertAlbum(db: DatabaseSync, a: AlbumInput): void {
  db.prepare(
    `INSERT INTO album (uri, provider, item_id, artist, title, year, mbid, cover_proxy_id, explicit, first_seen)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(uri) DO UPDATE SET
       provider = excluded.provider, item_id = excluded.item_id,
       artist = excluded.artist, title = excluded.title, year = excluded.year,
       mbid = COALESCE(excluded.mbid, album.mbid),
       cover_proxy_id = excluded.cover_proxy_id,
       explicit = COALESCE(excluded.explicit, album.explicit)`,
  ).run(
    a.uri, a.provider, a.itemId, a.artist, a.title,
    a.year ?? null, a.mbid ?? null, a.coverProxyId ?? null, bool(a.explicit), now(),
  );
}

export function getAlbum(db: DatabaseSync, uri: string): StoredAlbum | null {
  const r = db.prepare(`SELECT * FROM album WHERE uri = ?`).get(uri) as Record<string, unknown> | undefined;
  return r ? toAlbum(r) : null;
}

/** Put an album into the review queue. Idempotent per (album, source). */
export function suggest(
  db: DatabaseSync,
  uri: string,
  source: CandidateSource,
  sourceDetail: string | null = null,
): void {
  db.prepare(
    `INSERT INTO candidate (uri, source, source_detail, suggested_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(uri, source) DO NOTHING`,
  ).run(uri, source, sourceDetail, now());
}

/** Advisory only. Nothing in this module reads flags to make a decision. */
export function addFlag(db: DatabaseSync, uri: string, kind: string, source: string, detail: string | null = null): void {
  db.prepare(
    `INSERT INTO flag (uri, kind, detail, source) VALUES (?, ?, ?, ?)
     ON CONFLICT(uri, kind) DO UPDATE SET detail = excluded.detail, source = excluded.source`,
  ).run(uri, kind, detail, source);
}

/**
 * What the parent sees on their phone. Flagged albums first — sorted, never filtered.
 *
 * No LIMIT. This used to cap at 50 and sort oldest-first, which was fine while the queue
 * stayed near-empty — but once the backlog passed 50, that combination made anything newer
 * silently unreachable: a fresh suggestion, or a parent's own manual request, sorted to the
 * bottom of a list that was already too long to scroll to the end of. Found live: the queue
 * had grown to 142 undecided candidates and the newest one visible on the page was five days
 * old. A long page on a bad week is the honest cost; a candidate nobody can ever see is not.
 */
export function reviewQueue(db: DatabaseSync): QueueEntry[] {
  const rows = db.prepare(
    `SELECT c.source, c.source_detail, c.suggested_at, a.*
       FROM candidate c JOIN album a ON a.uri = c.uri
      WHERE c.decision IS NULL
      ORDER BY (SELECT COUNT(*) FROM flag f WHERE f.uri = c.uri) DESC, c.suggested_at ASC`,
  ).all() as Record<string, unknown>[];
  const flags = db.prepare(`SELECT kind, detail, source FROM flag WHERE uri = ?`);
  return rows.map((r) => ({
    album: toAlbum(r),
    source: r.source as CandidateSource,
    sourceDetail: (r.source_detail as string | null) ?? null,
    suggestedAt: r.suggested_at as string,
    flags: flags.all(r.uri as string) as { kind: string; detail: string | null; source: string }[],
  }));
}

/** How many records wait for a decision, and how many of those carry a flag (/metrics). */
export function reviewCounts(db: DatabaseSync): { waiting: number; flagged: number } {
  const r = db.prepare(
    `SELECT COUNT(*) AS waiting,
            COALESCE(SUM(EXISTS (SELECT 1 FROM flag f WHERE f.uri = c.uri)), 0) AS flagged
       FROM candidate c WHERE c.decision IS NULL`,
  ).get() as { waiting: number; flagged: number };
  return { waiting: Number(r.waiting), flagged: Number(r.flagged) };
}

/**
 * The gate. Approving does not release: the album is in the crate's future, not yet in the
 * crate. `release()` decides when it appears, so a dozen approvals on a Sunday still arrive
 * one at a time.
 *
 * Throws if the album was never suggested. That refusal is the boundary — it is why no
 * caller can reach the child's crate by inserting an album directly.
 */
export function approve(db: DatabaseSync, profileId: string, uri: string): void {
  const rows = db.prepare(`SELECT decision FROM candidate WHERE uri = ?`).all(uri) as { decision: string | null }[];
  if (!rows.length) throw new Error(`Refusing to approve ${uri}: it was never in the review queue.`);

  /**
   * A rejection is a decision, and approving past it is not "changing your mind" — it is two
   * records disagreeing. Without this the UPDATE below is a no-op (it matches only undecided
   * rows) while the INSERT still queues the album for the crate, leaving `candidate` saying
   * rejected and `approved` saying otherwise. The album then appears in front of the child.
   *
   * Found by probing the gate before building /admin on top of it, which is precisely the
   * caller that produces this: a stale phone tab, a double tap, a back button.
   *
   * An album may arrive from several sources and each is its own row (see schema v1), so the
   * test is whether ANY candidacy is still open or already approved. To genuinely change your
   * mind, `suggest()` it again — that is a new candidacy, and it is visible as one.
   */
  if (!rows.some((r) => r.decision === null || r.decision === "approved")) {
    throw new Error(`Refusing to approve ${uri}: every suggestion of it was rejected. Suggest it again first.`);
  }
  const t = now();
  db.exec("BEGIN");
  try {
    db.prepare(`UPDATE candidate SET decision = 'approved', decided_at = ? WHERE uri = ? AND decision IS NULL`).run(t, uri);
    db.prepare(
      // An approval the parent took back before it was released (unapprove) comes back as a
      // new one, at the end of the line. A released row is never touched: its position is his.
      `INSERT INTO approved (profile_id, uri, approved_at) VALUES (?, ?, ?)
       ON CONFLICT(profile_id, uri) DO UPDATE SET withdrawn_at = NULL, approved_at = excluded.approved_at
        WHERE approved.position IS NULL AND approved.withdrawn_at IS NOT NULL`,
    ).run(profileId, uri, t);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/**
 * Take back a ✓ before the record has a position: the parent undoing an approval.
 *
 * The approval gate is the product's one hard boundary, and until now it was the only decision
 * with no way back. A released record is never touched — its position is his, and the crate
 * is append-only — so this only works while the record is still waiting. Rows are never
 * deleted (`approved_never_deleted`): the waiting row is stamped `withdrawn_at`, which every
 * waiting-list query excludes, and the candidacy goes back to undecided so it is in the queue
 * again exactly as before. Approving it again clears the stamp (see `approve`).
 *
 * Returns false when there was nothing to take back: already released, or never approved.
 */
export function unapprove(db: DatabaseSync, profileId: string, uri: string): boolean {
  db.exec("BEGIN");
  try {
    const out = db.prepare(
      `UPDATE approved SET withdrawn_at = ?
        WHERE profile_id = ? AND uri = ? AND position IS NULL AND withdrawn_at IS NULL`,
    ).run(now(), profileId, uri);
    if (Number(out.changes) === 0) { db.exec("ROLLBACK"); return false; }
    db.prepare(`UPDATE candidate SET decision = NULL, decided_at = NULL WHERE uri = ? AND decision = 'approved'`).run(uri);
    db.exec("COMMIT");
    return true;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/**
 * Withdraw a rejection, putting the album back in the queue.
 *
 * This is the parent's undo on /admin, and it is deliberately NOT `suggest()` again. Two
 * reasons, the first found by driving the real page:
 *
 *   - `suggest` is ON CONFLICT DO NOTHING and `source` is constrained to four values, so
 *     re-suggesting an album that was already rejected from that same source is a silent
 *     no-op. The undo button did nothing at all, and said it had worked.
 *   - `suggest` must never resurrect a rejection, because the curation worker calls it every
 *     day. If it did, every album the parent has ever turned down would come back forever.
 *
 * So reopening is its own verb, called only by a person who is undoing themselves. It clears
 * the rejection rather than recording a competing candidacy: a rejected row sitting beside an
 * open one is two records disagreeing, which is the same fault this module refuses elsewhere.
 *
 * An APPROVED candidacy is never touched — undo is for a rejection, not for taking an album
 * back out of the crate. That is `withdraw()`, and it works differently on purpose.
 */
export function reopenRejected(db: DatabaseSync, uri: string): boolean {
  const out = db.prepare(
    `UPDATE candidate SET decision = NULL, decided_at = NULL
      WHERE uri = ? AND decision = 'rejected'`,
  ).run(uri);
  return Number(out.changes) > 0;
}

/**
 * The parent asks for a record by name again: their own earlier request is open once more, as new.
 * Like `reopenRejected` a verb of its own, never called for a worker or a child. False when there
 * was no decided request to open.
 */
export function askAgain(db: DatabaseSync, uri: string, detail: string): boolean {
  return Number(db.prepare(
    `UPDATE candidate SET decision = NULL, decided_at = NULL, source_detail = ?, suggested_at = ?
      WHERE uri = ? AND source = 'request' AND decision IS NOT NULL`,
  ).run(detail, now(), uri).changes) > 0;
}

/** Rejection closes the queue entries. It never touches an already-approved album. */
export function reject(db: DatabaseSync, uri: string): void {
  db.prepare(`UPDATE candidate SET decision = 'rejected', decided_at = ? WHERE uri = ? AND decision IS NULL`)
    .run(now(), uri);
}

/**
 * The last albums turned down, newest first.
 *
 * Exists because `approve()` refuses to reach past a rejection, which makes a mis-tapped ✗ on
 * a phone unrecoverable unless something shows what was just rejected. The way back is a NEW
 * candidacy — `suggest()` again — so the decision that was taken stays on the record and the
 * change of mind is visible as its own row rather than as an edit.
 *
 * Only albums with no open or approved candidacy are listed: one still in the queue from
 * another source has not actually been turned down.
 */
export function recentlyRejected(db: DatabaseSync, limit = 10): QueueEntry[] {
  const rows = db.prepare(
    `SELECT c.source, c.source_detail, c.decided_at AS suggested_at, a.*
       FROM candidate c JOIN album a ON a.uri = c.uri
      WHERE c.decision = 'rejected'
        AND NOT EXISTS (
          SELECT 1 FROM candidate o
           WHERE o.uri = c.uri AND (o.decision IS NULL OR o.decision = 'approved'))
      GROUP BY c.uri
      ORDER BY c.decided_at DESC
      LIMIT ?`,
  ).all(limit) as Record<string, unknown>[];
  const flags = db.prepare(`SELECT kind, detail, source FROM flag WHERE uri = ?`);
  return rows.map((r) => ({
    album: toAlbum(r),
    source: r.source as CandidateSource,
    sourceDetail: (r.source_detail as string | null) ?? null,
    suggestedAt: r.suggested_at as string,
    flags: flags.all(r.uri as string) as { kind: string; detail: string | null; source: string }[],
  }));
}

/**
 * An album may not take a position until its number line is cached.
 *
 * A position is permanent — `approved_position_set_once` refuses to let anyone change one —
 * so releasing an album whose tracks are not yet known spends one of the child's memorised
 * slots on a record that opens onto nothing, and no later fix can move it. The album is not
 * lost and nothing is decided against it: it keeps its place at the front of the queue and
 * goes out on the next release after `src/server/tracks.ts` has filled the list in.
 *
 * This is the SQL fragment rather than a helper because `release()` and `waitingToRelease()`
 * must agree exactly, and the cheapest way to guarantee that is for them to share the text.
 */
const RELEASABLE = `
  SELECT uri, recommended FROM approved
   WHERE profile_id = ? AND position IS NULL AND withdrawn_at IS NULL
     AND EXISTS (SELECT 1 FROM track t WHERE t.album_uri = approved.uri)
   ORDER BY recommended DESC, approved_at ASC, rowid ASC LIMIT ?`;

/**
 * What is approved and waiting, in the exact order the trickle will release it.
 *
 * Same query as `release()` — and it has to stay that way, because this is what the parent
 * is shown before they press "release now". A list that disagreed with what actually came out
 * would be worse than no list. That is also why an album still waiting for its track list is
 * absent here: it is not going to come out, so promising it would be a lie. `heldForTracks()`
 * is where the parent is told about those instead.
 */
export function waitingToRelease(db: DatabaseSync, profileId: string, limit = 20): WaitingAlbum[] {
  const rows = db.prepare(RELEASABLE).all(profileId, limit) as { uri: string; recommended: number }[];
  return rows.map((r) => {
    const a = getAlbum(db, r.uri);
    return a ? { ...a, recommended: r.recommended === 1 } : null;
  }).filter((a): a is WaitingAlbum => !!a);
}

/**
 * Approved, but held back because Music Assistant has not yet given up its track list.
 *
 * Shown on /admin so the parent is never left wondering why a ✓ produced nothing. An album
 * that stays here for days is a real signal — usually a provider that has dropped it — and
 * the answer is to look, not to let it through. Sorted by `recommended` too, same as the
 * releasable queue: a recommended-but-trackless album should visibly jump this list, and it
 * heals into first position automatically once its tracks land.
 */
export function heldForTracks(db: DatabaseSync, profileId: string, limit = 20): WaitingAlbum[] {
  const rows = db.prepare(
    `SELECT uri, recommended FROM approved
      WHERE profile_id = ? AND position IS NULL AND withdrawn_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM track t WHERE t.album_uri = approved.uri)
      ORDER BY recommended DESC, approved_at ASC, rowid ASC LIMIT ?`,
  ).all(profileId, limit) as { uri: string; recommended: number }[];
  return rows.map((r) => {
    const a = getAlbum(db, r.uri);
    return a ? { ...a, recommended: r.recommended === 1 } : null;
  }).filter((a): a is WaitingAlbum => !!a);
}

/**
 * The parent pushing one approved-but-unreleased album to the front of the queue.
 *
 * Restricted to `position IS NULL`: once released there is no queue order left to influence,
 * and a toggle that visibly does nothing is the exact bug `tricklePerDay` and the source
 * toggles already taught this codebase to refuse. Returns false (not found, or already
 * released) so the caller can say so rather than pretend it worked.
 */
export function setRecommended(db: DatabaseSync, profileId: string, uri: string, on: boolean): boolean {
  const out = db.prepare(
    `UPDATE approved SET recommended = ? WHERE profile_id = ? AND uri = ? AND position IS NULL AND withdrawn_at IS NULL`,
  ).run(on ? 1 : 0, profileId, uri);
  return Number(out.changes) > 0;
}

/**
 * `at` is when this release happened, and it defaults to now. It is a parameter because the
 * trickle (src/server/trickle.ts) decides whether a release is due by comparing TODAY against
 * the newest `released_at`, and it cannot do that honestly if its own clock and this one are
 * different clocks. That mismatch is not theoretical: it made two of the trickle's tests pass
 * for the wrong reason, and the "already released today" path was never exercised at all.
 *
 * Release up to `limit` approved albums into the crate, oldest approval first, assigning
 * each the next position. Call it once a day with NEW_SHELF_TRICKLE_PER_DAY; call it with
 * the full count when seeding the initial crate, where there is nothing to trickle into.
 *
 * Returns the albums that became visible.
 */
export function release(db: DatabaseSync, profileId: string, limit: number, at: string = now()): StoredAlbum[] {
  if (limit <= 0) return [];
  // RELEASABLE, not every waiting row: an album with no cached track list must not be given
  // a permanent position. rowid breaks the tie, not uri — a batch approved inside the same
  // millisecond must enter the crate in the order the parent approved it, not alphabetically.
  const due = db.prepare(RELEASABLE).all(profileId, limit) as { uri: string; recommended: number }[];
  if (due.length === 0) return [];

  const t = at;
  const out: StoredAlbum[] = [];
  db.exec("BEGIN");
  try {
    // Never MAX(position)+1 off a compacted set: withdrawn slots keep their numbers, so the
    // next position must always be past the highest ever issued.
    let next = Number(
      (db.prepare(`SELECT COALESCE(MAX(position) + 1, 0) AS n FROM approved WHERE profile_id = ?`)
        .get(profileId) as { n: number }).n,
    );
    const set = db.prepare(`UPDATE approved SET position = ?, released_at = ? WHERE profile_id = ? AND uri = ?`);
    for (const { uri } of due) {
      set.run(next++, t, profileId, uri);
      out.push(getAlbum(db, uri)!);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return out;
}

/**
 * The crate, in order, gaps included. Index N of the returned array is position N; a slot
 * whose album is null was withdrawn and must stay empty.
 */
export function crate(db: DatabaseSync, profileId: string): CrateSlot[] {
  const rows = db.prepare(
    `SELECT p.position, a.*, p.withdrawn_at
       FROM approved p JOIN album a ON a.uri = p.uri
      WHERE p.profile_id = ? AND p.position IS NOT NULL
      ORDER BY p.position ASC`,
  ).all(profileId) as Record<string, unknown>[];

  const slots: CrateSlot[] = [];
  for (const r of rows) {
    const position = Number(r.position);
    // Defensive: a hole here would mean a position was issued and its row lost, which the
    // triggers forbid. Render it as empty rather than letting the array index drift.
    while (slots.length < position) slots.push({ position: slots.length, album: null });
    slots.push({ position, album: r.withdrawn_at ? null : toAlbum(r) });
  }
  return slots;
}

/**
 * The crate, alphabetical by artist — what the child's grid actually displays.
 *
 * `crate()` above is untouched and still the append-only, position-ordered truth `release()`
 * and the triggers reason about; this is a second, independent read of the same rows for a
 * different purpose. There is no gap-padding here and no `position` in the result, because
 * neither means anything under alphabetical order: a withdrawn or still-trackless album simply
 * is not a row a four-year-old can open, so it is excluded rather than rendered as a hole in a
 * layout that no longer has fixed holes to begin with.
 *
 * `position` is still assigned append-only, is still permanent, and still drives which album
 * releases before which — see `newlyReleased()`. It has stopped being what the child sees, not
 * stopped being real.
 */
export function crateAlphabetical(db: DatabaseSync, profileId: string): StoredAlbum[] {
  const rows = db.prepare(
    `SELECT a.* FROM approved p JOIN album a ON a.uri = p.uri
      WHERE p.profile_id = ? AND p.position IS NOT NULL AND p.withdrawn_at IS NULL
      ORDER BY a.artist COLLATE NOCASE ASC, a.title COLLATE NOCASE ASC`,
  ).all(profileId) as Record<string, unknown>[];
  return rows.map(toAlbum);
}

/**
 * The most recently released albums, newest first — feeds the *new* shelf.
 *
 * Used to be derived on the client as "the tail of the crate, reversed", which was exact only
 * because the crate's own display order was append-only. Now that the grid is alphabetical
 * (`crateAlphabetical`), that derivation would return whichever albums happen to sort last by
 * artist — not what is new at all. `position` still only ever increases, so `ORDER BY position
 * DESC` is "newest release" independent of how the grid chooses to draw the crate.
 */
export function newlyReleased(db: DatabaseSync, profileId: string, limit: number): string[] {
  return (db.prepare(
    `SELECT uri FROM approved
      WHERE profile_id = ? AND position IS NOT NULL AND withdrawn_at IS NULL
      ORDER BY position DESC LIMIT ?`,
  ).all(profileId, limit) as { uri: string }[]).map((r) => r.uri);
}

/** Take an album back. The slot stays, and stays empty, forever. */
export function withdraw(db: DatabaseSync, profileId: string, uri: string): boolean {
  return Number(db.prepare(
    `UPDATE approved SET withdrawn_at = ? WHERE profile_id = ? AND uri = ? AND position IS NOT NULL AND withdrawn_at IS NULL`,
  ).run(now(), profileId, uri).changes) > 0;
}

/**
 * Put a withdrawn album back. Its position was never given away — positions are permanent and
 * the triggers refuse to move or reuse one — so it returns as exactly the record it was, in its
 * alphabetical place on his grid, with its play history intact. This is what makes "ta ut" at
 * /admin safe to offer with an undo rather than behind a warning.
 */
export function restore(db: DatabaseSync, profileId: string, uri: string): boolean {
  // Only a record that was on his grid. An un-approved row is withdrawn too, but un-withdrawing
  // it would approve again an album the parent may since have rejected, past the gate.
  return Number(db.prepare(
    `UPDATE approved SET withdrawn_at = NULL
      WHERE profile_id = ? AND uri = ? AND position IS NOT NULL AND withdrawn_at IS NOT NULL`,
  ).run(profileId, uri).changes) > 0;
}

export interface CrateEntry {
  uri: string;
  artist: string;
  title: string;
  year: number | null;
  coverProxyId: string | null;
  /** His permanent slot. A withdrawn record keeps it, as an empty tile. */
  position: number;
  releasedAt: string | null;
  withdrawnAt: string | null;
  plays: number;
  lastPlayed: string | null;
}

/**
 * Everything released to this profile, on the grid or taken out, for the parent's crate list at
 * /admin. Alphabetical by artist like his grid, so the parent looks for a record where he would.
 */
export function crateEntries(db: DatabaseSync, profileId: string): CrateEntry[] {
  return (db.prepare(
    `SELECT a.uri, a.artist, a.title, a.year, a.cover_proxy_id AS cover,
            p.position, p.released_at, p.withdrawn_at,
            (SELECT COUNT(*) FROM ${CHOICES} x WHERE x.profile_id = p.profile_id AND x.uri = p.uri) AS plays,
            (SELECT MAX(played_at) FROM play x WHERE x.profile_id = p.profile_id AND x.uri = p.uri) AS last
       FROM approved p JOIN album a ON a.uri = p.uri
      WHERE p.profile_id = ? AND p.position IS NOT NULL
      ORDER BY a.artist COLLATE NOCASE, a.year, a.title COLLATE NOCASE`,
  ).all(profileId) as Record<string, unknown>[]).map((r) => ({
    uri: r.uri as string,
    artist: r.artist as string,
    title: r.title as string,
    year: (r.year as number | null) ?? null,
    coverProxyId: (r.cover as string | null) ?? null,
    position: Number(r.position),
    releasedAt: (r.released_at as string | null) ?? null,
    withdrawnAt: (r.withdrawn_at as string | null) ?? null,
    plays: Number(r.plays),
    lastPlayed: (r.last as string | null) ?? null,
  }));
}

export interface Counts {
  albums: number;
  pending: number;
  approved: number;
  inCrate: number;
  withdrawn: number;
  /**
   * Approved and actually releasable. Excludes albums held back for a missing track list —
   * this number drives the trickle, so it has to mean "records that will come out", not
   * "rows in the table".
   */
  waitingToRelease: number;
  /** Approved, but with no cached number line yet, so `release()` will not place them. */
  heldForTracks: number;
  /**
   * In the crate, released, and still with no track list. The page draws these as empty
   * slots rather than as a record that opens onto nothing — see `wireCrate`. Every one is a
   * cover the child cannot reach, so it is counted and said at boot.
   */
  silentSlots: number;
  /** Approved albums with no artwork. In a cover-art interface these are invisible albums. */
  invisible: number;
}

export function counts(db: DatabaseSync, profileId: string): Counts {
  const one = (sql: string, ...args: (string | number)[]) =>
    Number((db.prepare(sql).get(...args) as { n: number }).n);
  return {
    albums: one(`SELECT COUNT(*) AS n FROM album`),
    pending: one(`SELECT COUNT(*) AS n FROM candidate WHERE decision IS NULL`),
    approved: one(`SELECT COUNT(*) AS n FROM approved WHERE profile_id = ?`, profileId),
    inCrate: one(`SELECT COUNT(*) AS n FROM approved WHERE profile_id = ? AND position IS NOT NULL AND withdrawn_at IS NULL`, profileId),
    withdrawn: one(`SELECT COUNT(*) AS n FROM approved WHERE profile_id = ? AND withdrawn_at IS NOT NULL`, profileId),
    waitingToRelease: one(
      `SELECT COUNT(*) AS n FROM approved
        WHERE profile_id = ? AND position IS NULL AND withdrawn_at IS NULL
          AND EXISTS (SELECT 1 FROM track t WHERE t.album_uri = approved.uri)`, profileId),
    heldForTracks: one(
      `SELECT COUNT(*) AS n FROM approved
        WHERE profile_id = ? AND position IS NULL AND withdrawn_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM track t WHERE t.album_uri = approved.uri)`, profileId),
    silentSlots: one(
      `SELECT COUNT(*) AS n FROM approved
        WHERE profile_id = ? AND position IS NOT NULL AND withdrawn_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM track t WHERE t.album_uri = approved.uri)`, profileId),
    invisible: one(
      `SELECT COUNT(*) AS n FROM approved p JOIN album a ON a.uri = p.uri
        WHERE p.profile_id = ? AND a.cover_proxy_id IS NULL`, profileId),
  };
}

/* ── The number line, and what has been played ─────────────────────────── */

export interface TrackInput {
  n: number;
  title: string;
  /** `play_media`'s documented `start_item`. Null means the two-command fallback. */
  uri?: string | null;
}

export interface StoredTrack {
  n: number;
  title: string;
  uri: string | null;
}

/**
 * Replace an album's track list.
 *
 * Replace, not merge: a re-tag that drops a bonus track must drop it here too, or the number
 * line grows a number that plays nothing. This is the one place in the store where old rows
 * are deleted, and it is safe precisely because tracks are cached from Music Assistant rather
 * than owned here — unlike a crate position, which the triggers refuse to let anyone touch.
 */
export function setTracks(db: DatabaseSync, albumUri: string, tracks: readonly TrackInput[]): void {
  db.exec("BEGIN");
  try {
    db.prepare(`DELETE FROM track WHERE album_uri = ?`).run(albumUri);
    const ins = db.prepare(`INSERT INTO track (album_uri, n, title, uri) VALUES (?, ?, ?, ?)`);
    // FIRST write wins on a duplicate number rather than throwing: a malformed tag must not
    // be able to fail a run, and a duplicate n is a tagging bug, not a store bug. First and
    // not last is what makes a deluxe edition usable — Music Assistant answers with forty
    // tracks for Abbey Road, disc one followed by the session outtakes, and keeping the
    // first of each number yields the seventeen-track record rather than the outtakes.
    const seen = new Set<number>();
    for (const t of tracks) {
      if (seen.has(t.n)) continue;
      seen.add(t.n);
      ins.run(albumUri, t.n, t.title, t.uri ?? null);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function tracks(db: DatabaseSync, albumUri: string): StoredTrack[] {
  return (db.prepare(`SELECT n, title, uri FROM track WHERE album_uri = ? ORDER BY n ASC`)
    .all(albumUri) as Record<string, unknown>[])
    .map((r) => ({ n: Number(r.n), title: r.title as string, uri: (r.uri as string | null) ?? null }));
}

/** Every album's tracks in one query, keyed by uri. The crate endpoint sends the lot. */
export function allTracks(db: DatabaseSync, profileId: string): Map<string, StoredTrack[]> {
  const rows = db.prepare(
    `SELECT t.album_uri, t.n, t.title, t.uri
       FROM track t JOIN approved p ON p.uri = t.album_uri
      WHERE p.profile_id = ? AND p.position IS NOT NULL AND p.withdrawn_at IS NULL
      ORDER BY t.album_uri, t.n ASC`,
  ).all(profileId) as Record<string, unknown>[];
  const out = new Map<string, StoredTrack[]>();
  for (const r of rows) {
    const uri = r.album_uri as string;
    let list = out.get(uri);
    if (!list) out.set(uri, (list = []));
    list.push({ n: Number(r.n), title: r.title as string, uri: (r.uri as string | null) ?? null });
  }
  return out;
}

/**
 * He played a record. Appended, never counted in place.
 *
 * Silently ignores an album that is not in this profile's crate. The page is the caller and
 * principle 4 says a failure there must not reach the child — but more than that, an album
 * outside the crate has no business appearing on a shelf, and a shelf is the only thing this
 * log feeds. The gate holds on the way in *and* on the way back out.
 */
export function recordPlay(
  db: DatabaseSync,
  profileId: string,
  uri: string,
  trackN?: number | null,
): boolean {
  if (!inCrate(db, profileId, uri)) return false;
  appendPlay(db, profileId, uri, trackN);
  return true;
}

/**
 * Is this record in the profile's crate now: approved, released and not withdrawn?
 *
 * One question with two askers: the play log above, and the play gate (server/playGate.ts)
 * before any sound starts. They used to disagree: a record withdrawn while his page still
 * held it played, and was then refused by the log.
 */
export function inCrate(db: DatabaseSync, profileId: string, uri: string): boolean {
  return db.prepare(
    `SELECT 1 FROM approved WHERE profile_id = ? AND uri = ? AND position IS NOT NULL AND withdrawn_at IS NULL`,
  ).get(profileId, uri) !== undefined;
}

/**
 * The append itself, with no gate. `recordPlay` above is the approval gate's caller; the open
 * gate's caller is `app.ts`, which asks `gate.ts` first, because the older child may play a
 * clean record she has not pinned and the parent's weekly digest needs to see that she did.
 * Nothing else may call this.
 */
export function appendPlay(db: DatabaseSync, profileId: string, uri: string, trackN?: number | null): void {
  // A track number that is not a positive integer is stored as unknown rather than coerced.
  // Null is not zero here: an invented track 1 would invent a favourite nobody played.
  const n = Number.isInteger(trackN) && (trackN as number) > 0 ? (trackN as number) : null;
  db.prepare(`INSERT INTO play (profile_id, uri, played_at, track_n) VALUES (?, ?, ?, ?)`)
    .run(profileId, uri, now(), n);
}

/**
 * A press is not a choice until it is the first one in a while.
 *
 * The log takes every play() the page makes, and the page used to make one per keyboard
 * auto-repeat: Enter held on the number line fired about thirty a second, and each one was a
 * row. A month of that put "2. Hell Raiser" at the top of his charts with 234 plays nobody
 * ever heard — a burst of restarts, not a song. The page now ignores auto-repeat, but the
 * rows already written stay written: the log is append-only, and it should be, because it is
 * a record of what happened.
 *
 * So the counting is where it is fixed, and fixed for the past as well as the future: a press
 * of the same track within REPRESS_SEC of the previous press of it is the same choice, not
 * another one. Everything that COUNTS plays — favourites, most-played, the billboard, the
 * parent's numbers — reads CHOICES instead of the raw table. A track pressed again a minute
 * later is genuinely chosen again, and counts.
 */
export const REPRESS_SEC = 60;
export const CHOICES = `(SELECT profile_id, uri, track_n, played_at, seq FROM (
    SELECT profile_id, uri, track_n, played_at, rowid AS seq,
           LAG(played_at) OVER (PARTITION BY profile_id, uri, track_n ORDER BY played_at, rowid) AS prev
      FROM play)
   WHERE prev IS NULL OR (julianday(played_at) - julianday(prev)) * 86400 >= ${REPRESS_SEC})`;

/**
 * How many deliberate plays a track needs before it is marked at all.
 *
 * Three, because one is an accident and two is a coincidence. An album played straight through
 * once gives every track a single play, and marking all of them would say nothing — a mark
 * that is always on is a mark he stops seeing.
 */
export const FAVOURITE_MIN_PLAYS = 3;

/**
 * And how far behind the album's best-loved track a track may fall and still be marked.
 *
 * Half. The question a mark answers is "which ones do you keep coming back to", and on an
 * album where he plays track 7 ten times and everything else twice, only 7 is an honest
 * answer. Two tracks at 8 and 10 are both honest answers.
 */
export const FAVOURITE_SHARE_OF_TOP = 0.5;

/**
 * The tracks he keeps choosing, per album — the ALGORITHMIC mark.
 *
 * Derived from behaviour, never declared here. This was once the product's only mark, on the
 * theory that a declared "like" would turn listening into a game with a score. The parent has
 * since overridden that for a second, MANUAL mark (`manualFavourites`, below) — this function
 * and its reasoning are otherwise unchanged: it is still only ever a description of what he
 * already did, and it is still never wired to anything he can press.
 *
 * Returns album uri -> the set of track numbers to mark. An album with no qualifying track is
 * absent rather than present-and-empty, so callers cannot accidentally render an empty mark.
 */
export function favouriteTracks(db: DatabaseSync, profileId: string): Map<string, Set<number>> {
  const rows = db.prepare(
    `SELECT uri, track_n, COUNT(*) AS plays
       FROM ${CHOICES}
      WHERE profile_id = ? AND track_n IS NOT NULL
      GROUP BY uri, track_n`,
  ).all(profileId) as Record<string, unknown>[];

  const byAlbum = new Map<string, { n: number; plays: number }[]>();
  for (const r of rows) {
    const uri = r.uri as string;
    let list = byAlbum.get(uri);
    if (!list) byAlbum.set(uri, (list = []));
    list.push({ n: Number(r.track_n), plays: Number(r.plays) });
  }

  const out = new Map<string, Set<number>>();
  for (const [uri, tracks] of byAlbum) {
    const top = Math.max(...tracks.map((t) => t.plays));
    const marked = tracks
      .filter((t) => t.plays >= FAVOURITE_MIN_PLAYS && t.plays >= top * FAVOURITE_SHARE_OF_TOP)
      .map((t) => t.n);
    if (marked.length) out.set(uri, new Set(marked));
  }
  return out;
}

/**
 * The tracks he has manually liked, per album — the MANUAL mark.
 *
 * Same shape as `favouriteTracks` on purpose, so both can be merged onto a track the same way.
 * Unlike that one, this is declared rather than derived: it exists because the parent decided
 * the risk named in `favouriteTracks`'s comment was worth taking. Scope, deliberately narrow —
 * it reaches the child through the kiosk's own trackpad, and it is not wired to anything else
 * (see `setManualFavourite` and `src/server/scrobble.ts`).
 */
export function manualFavourites(db: DatabaseSync, profileId: string): Map<string, Set<number>> {
  const rows = db.prepare(
    `SELECT album_uri, track_n FROM manual_favourite WHERE profile_id = ?`,
  ).all(profileId) as { album_uri: string; track_n: number }[];
  const out = new Map<string, Set<number>>();
  for (const r of rows) {
    let set = out.get(r.album_uri);
    if (!set) out.set(r.album_uri, (set = new Set()));
    set.add(Number(r.track_n));
  }
  return out;
}

/**
 * Set or clear a manual like. A preference, not a record of what happened, so clearing it
 * deletes the row rather than marking it withdrawn — there is nothing here worth keeping
 * evidence of once he changes his mind, unlike a play or a crate position.
 *
 * Gated on crate membership, same reasoning as `recordPlay`: "the gate holds on the way out
 * too." An album that is not released, or was withdrawn, has no business being likeable.
 */
export function setManualFavourite(
  db: DatabaseSync, profileId: string, albumUri: string, trackN: number, on: boolean,
): boolean {
  const inCrate = db.prepare(
    `SELECT 1 FROM approved WHERE profile_id = ? AND uri = ? AND position IS NOT NULL AND withdrawn_at IS NULL`,
  ).get(profileId, albumUri);
  if (!inCrate) return false;
  if (on) {
    db.prepare(
      `INSERT INTO manual_favourite (profile_id, album_uri, track_n, set_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(profile_id, album_uri, track_n) DO NOTHING`,
    ).run(profileId, albumUri, trackN, now());
  } else {
    db.prepare(
      `DELETE FROM manual_favourite WHERE profile_id = ? AND album_uri = ? AND track_n = ?`,
    ).run(profileId, albumUri, trackN);
  }
  return true;
}

/* ── settings that outlive a reboot ────────────────────────────────────── */

/**
 * Read every stored setting. Values are JSON; a row that will not parse is skipped rather
 * than thrown, because one corrupt setting must not stop the crate from rendering.
 */
export function settings(db: DatabaseSync): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const r of db.prepare(`SELECT key, value FROM setting`).all() as Record<string, unknown>[]) {
    try {
      out[r.key as string] = JSON.parse(r.value as string);
    } catch {
      console.warn(`[store] setting ${r.key} is not valid JSON; ignoring it`);
    }
  }
  return out;
}

/** Write settings. Only the keys passed are touched; anything else keeps its value. */
export function setSettings(db: DatabaseSync, patch: Record<string, unknown>): void {
  const stmt = db.prepare(
    `INSERT INTO setting (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  );
  const t = now();
  db.exec("BEGIN");
  try {
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) continue;
      stmt.run(k, JSON.stringify(v), t);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/**
 * Distinct albums, most recently played first. Feeds the *recent* shelf.
 *
 * rowid breaks the tie, not uri. played_at is an ISO string with millisecond resolution, and
 * two plays can land in the same millisecond — a held Enter key does exactly that. Ordering on
 * the timestamp alone then leaves SQLite free to return either, so the shelf reshuffles on
 * reload for no reason the child can see. rowid is the order they actually happened in.
 */
export function recentlyPlayed(db: DatabaseSync, profileId: string, limit: number): string[] {
  return (db.prepare(
    `SELECT uri, MAX(played_at) AS last, MAX(rowid) AS seq FROM play WHERE profile_id = ?
      GROUP BY uri ORDER BY last DESC, seq DESC LIMIT ?`,
  ).all(profileId, limit) as { uri: string }[]).map((r) => r.uri);
}

/**
 * Most played first. Feeds the *most-played* shelf.
 *
 * A tie breaks on the more recent play, not on uri: two albums played twice each should put
 * the one he reached for today in front, and alphabetical order would be an arbitrary answer
 * that never changes. rowid breaks a tie in the timestamp itself, for the reason in
 * `recentlyPlayed` — without it a shelf of equally-played albums reshuffles on every reload.
 */
export function mostPlayed(db: DatabaseSync, profileId: string, limit: number): { uri: string; plays: number }[] {
  return (db.prepare(
    `SELECT uri, COUNT(*) AS plays, MAX(played_at) AS last, MAX(seq) AS seq FROM ${CHOICES} WHERE profile_id = ?
      GROUP BY uri ORDER BY plays DESC, last DESC, seq DESC LIMIT ?`,
  ).all(profileId, limit) as Record<string, unknown>[])
    .map((r) => ({ uri: r.uri as string, plays: Number(r.plays) }));
}

/* ── the curation worker's cache ─────────────────────────────────────────
 * A cache and only a cache: every row can be dropped and refetched, and nothing the parent
 * decided or the child sees depends on it. See migration v4.
 */

export interface Cached<T> {
  value: T;
  fetchedAt: string;
}

export function cacheGet<T>(db: DatabaseSync, kind: string, key: string): Cached<T> | null {
  const row = db.prepare(`SELECT value, fetched_at FROM curate_cache WHERE kind = ? AND key = ?`)
    .get(kind, key) as { value: string; fetched_at: string } | undefined;
  if (!row) return null;
  try {
    return { value: JSON.parse(row.value) as T, fetchedAt: row.fetched_at };
  } catch {
    // A corrupt cache row is a row to refetch, never a reason to fail a run.
    return null;
  }
}

export function cachePut(db: DatabaseSync, kind: string, key: string, value: unknown): void {
  db.prepare(
    `INSERT INTO curate_cache (kind, key, value, fetched_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(kind, key) DO UPDATE SET value = excluded.value, fetched_at = excluded.fetched_at`,
  ).run(kind, key, JSON.stringify(value), now());
}

/** True when there is no row, or the row is older than `maxAgeDays`. */
export function cacheStale(db: DatabaseSync, kind: string, key: string, maxAgeDays: number): boolean {
  const row = cacheGet<unknown>(db, kind, key);
  if (!row) return true;
  const age = Date.now() - new Date(row.fetchedAt).getTime();
  return !(age < maxAgeDays * 86_400_000);
}

/** Every artist currently in this profile's crate — the signal the worker starts from. */
export function crateArtists(db: DatabaseSync, profileId: string): string[] {
  const rows = db.prepare(
    `SELECT DISTINCT a.artist FROM approved ap JOIN album a ON a.uri = ap.uri
      WHERE ap.profile_id = ? AND ap.withdrawn_at IS NULL AND a.artist <> ''
      ORDER BY a.artist`,
  ).all(profileId) as { artist: string }[];
  return rows.map((r) => r.artist);
}

/** Album uris already known, so the worker never re-suggests something already decided. */
export function knownUris(db: DatabaseSync): Set<string> {
  const rows = db.prepare(`SELECT uri FROM album`).all() as { uri: string }[];
  return new Set(rows.map((r) => r.uri));
}

/**
 * Every album ever seen, by artist and title, unfolded.
 *
 * `knownUris` only catches a record the worker already wrote down under the SAME uri.
 * Qobuz hands out a different item_id for what is, to a parent looking at a cover, the exact
 * same release — a remaster, a reissue, a territory variant — often enough that two
 * different uris for "Ramones — Ramones" and for "Ozzy Osbourne — No More Tears" both reached
 * the review queue on different days, one of them weeks after the other had already been
 * approved and released. `worker.ts` folds these before comparing.
 */
export function knownReleases(db: DatabaseSync): { artist: string; title: string }[] {
  return db.prepare(`SELECT artist, title FROM album`).all() as { artist: string; title: string }[];
}

/**
 * Every release actually in this profile's crate right now, by artist and title.
 *
 * For a manual request (`server/manualAdd.ts`) to refuse a second uri for something already
 * on the grid — a position is permanent, so that refusal has to compare the way a parent
 * would recognise the record, not the uri a catalogue happens to have assigned it today.
 */
export function approvedReleases(db: DatabaseSync, profileId: string): { artist: string; title: string }[] {
  return db.prepare(
    `SELECT a.artist, a.title FROM approved ap JOIN album a ON a.uri = ap.uri
      WHERE ap.profile_id = ? AND ap.withdrawn_at IS NULL`,
  ).all(profileId) as { artist: string; title: string }[];
}

/** Where a release stands for the parent, from furthest along to least. */
export type ReleaseStatus = "crate" | "approved" | "pending" | "rejected";

/**
 * Every album this store has written down, with where it stands for this profile.
 *
 * For /admin's search (`server/manualAdd.ts`), so a catalogue hit can say "already in the
 * crate" or "already waiting for you" before the parent asks for it a second time. Per uri
 * here; the caller folds uris into releases with `releaseKey`, the same way it already does
 * for `knownReleases`, and keeps the furthest-along status when two uris share one release.
 *
 * The order of the CASE is the order of precedence: an album both approved from one source and
 * rejected from another is approved, because that candidacy is the one that reaches the child.
 * A withdrawn album has no status — it left the crate on purpose, and offering it again is fine.
 */
export function releaseStatuses(db: DatabaseSync, profileId: string): { artist: string; title: string; status: ReleaseStatus | null }[] {
  return db.prepare(
    `SELECT a.artist, a.title, CASE
        WHEN EXISTS (SELECT 1 FROM approved ap WHERE ap.uri = a.uri AND ap.profile_id = ?
                       AND ap.withdrawn_at IS NULL AND ap.position IS NOT NULL) THEN 'crate'
        WHEN EXISTS (SELECT 1 FROM approved ap WHERE ap.uri = a.uri AND ap.profile_id = ?
                       AND ap.withdrawn_at IS NULL AND ap.position IS NULL) THEN 'approved'
        WHEN EXISTS (SELECT 1 FROM candidate c WHERE c.uri = a.uri AND c.decision IS NULL) THEN 'pending'
        WHEN EXISTS (SELECT 1 FROM candidate c WHERE c.uri = a.uri AND c.decision = 'rejected') THEN 'rejected'
        ELSE NULL END AS status
       FROM album a`,
  ).all(profileId, profileId) as { artist: string; title: string; status: ReleaseStatus | null }[];
}
