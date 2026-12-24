/**
 * The parent asking for one specific album, by name.
 *
 * `candidate.source` has allowed `'request'` since schema v1, but nothing ever produced one —
 * every album a parent has seen at /admin came from the seed playlist or from
 * `curate/worker.ts` guessing at what the child's crate implies. This is the third way in,
 * and it still goes through the same gate: `requestAlbum` only ever calls `suggest()`, so the
 * album lands in the review queue undecided and `approve()` is still the only door into the
 * crate. §5's boundary does not move for this.
 *
 * Search-then-request rather than one round trip, because a name alone is ambiguous and the
 * parent needs to see the cover before confirming this is the release they meant — a lesson
 * paid for directly: two different Qobuz uris for "Ramones — Ramones" and for "Ozzy Osbourne —
 * No More Tears" each reached the review queue as if new, one of them weeks after the parent
 * had already approved a different uri for the same record. `releaseKey` (`curate/worker.ts`)
 * is what recognises that here too, so a manual request cannot recreate the bug the automatic
 * worker was just fixed for.
 */
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import type { Album } from "../ma/types.ts";
import {
  approvedReleases, askAgain, crateEntries, fromMassAlbum, knownReleases, releaseStatuses, setTracks, suggest, upsertAlbum,
  type AlbumInput, type ReleaseStatus,
} from "../store/crate.ts";
import { releaseKey } from "../curate/worker.ts";
import { blockList, type BlockMatch } from "../store/blocks.ts";
import { coverPath } from "../ma/images.ts";

export interface WireSearchResult {
  uri: string;
  provider: string;
  itemId: string;
  artist: string;
  title: string;
  year: number | null;
  explicit: boolean | null;
  coverProxyId: string | null;
  cover: { sm: string; lg: string } | null;
  /**
   * A different uri for a release this store has already written down — approved, pending or
   * rejected. Advisory only: the parent has seen the cover and may still mean this exact one.
   */
  known: boolean;
  /**
   * Where this release already stands, matched by `releaseKey` across every uri the store
   * holds for it: on the grid, approved and waiting for a morning, undecided in the queue, or
   * turned down. null is genuinely new. The page draws one honest button from this — "I bunken"
   * rather than a "Legg til" that `requestAlbum` would refuse, "I køen" rather than a second
   * request for a card the parent can already see. `known` stays for older pages; it is
   * `status !== null` plus any album the store saw but never queued.
   */
  status: ReleaseStatus | null;
  /**
   * The blocks that hide this record from both children (store/blocks.ts), artist first. Empty
   * when it is not blocked. **Shown, not filtered** (plan §5.8, P6): this is the parent's
   * search, and a record blocked by a mis-tap must be findable to be unblocked. The page
   * draws "blokkert" and an unblock button instead of "Legg til".
   */
  blocked: BlockMatch[];
}

/** Furthest along wins when two uris fold into one release: the crate beats the queue. */
const STATUS_RANK: Record<ReleaseStatus, number> = { crate: 4, approved: 3, pending: 2, rejected: 1 };

/**
 * One status per release key. Exported for the tests, which pin the precedence: a release
 * the parent rejected under one uri and approved under another is approved, because that is
 * the candidacy that reaches the child.
 */
export function statusByRelease(
  rows: readonly { artist: string; title: string; status: ReleaseStatus | null }[],
): Map<string, ReleaseStatus> {
  const out = new Map<string, ReleaseStatus>();
  for (const r of rows) {
    if (!r.status) continue;
    const key = releaseKey(r.artist, r.title);
    const had = out.get(key);
    if (!had || STATUS_RANK[r.status] > STATUS_RANK[had]) out.set(key, r.status);
  }
  return out;
}

/** A phone screen, not a library browser. Enough to recognise the right cover, no more. */
const MAX_RESULTS = 12;

/**
 * What Qobuz has for a name the parent typed.
 *
 * Same call and the same artwork rule as `curate/worker.ts` (an album with no cover is
 * invisible in a cover-art interface) — but no artist filter, because here the parent chose
 * the query on purpose and is about to choose the album on purpose too.
 */
export async function searchCatalogue(
  db: DatabaseSync,
  client: MassClient,
  profileId: string,
  query: string,
): Promise<WireSearchResult[]> {
  const q = query.trim();
  if (!q) return [];

  const found = await client.command<{ albums?: Album[] }>("music/search", {
    search_query: q, media_types: ["album"], limit: 20, library_only: false,
  });

  const known = new Set(knownReleases(db).map((r) => releaseKey(r.artist, r.title)));
  const status = statusByRelease(releaseStatuses(db, profileId));
  const blocks = blockList(db);
  const seen = new Set<string>();
  const out: WireSearchResult[] = [];

  for (const a of found?.albums ?? []) {
    if (!a.metadata?.images?.some((i) => i.proxy_id)) continue;
    const input = fromMassAlbum(a);
    const key = releaseKey(input.artist, input.title);
    if (seen.has(key)) continue; // the same release from two catalogue listings in one search
    seen.add(key);
    out.push({
      uri: input.uri,
      provider: input.provider,
      itemId: input.itemId,
      artist: input.artist,
      title: input.title,
      year: input.year ?? null,
      explicit: input.explicit ?? null,
      coverProxyId: input.coverProxyId ?? null,
      cover: input.coverProxyId
        ? { sm: coverPath(input.coverProxyId, 256, 2), lg: coverPath(input.coverProxyId, 512, 2) }
        : null,
      known: known.has(key),
      status: status.get(key) ?? null,
      blocked: blocks.matching(input),
    });
    if (out.length >= MAX_RESULTS) break;
  }
  return out;
}

export interface RequestResult {
  ok: boolean;
  error?: string;
}

/**
 * Put the album the parent picked into the review queue, cached with its track list rather
 * than after it — the same fix, and the same reason, as `curate/worker.ts`: an album that
 * reaches the crate with no cached number line opens onto nothing for a pre-reader.
 *
 * Refuses only when this exact release is already in the crate, under any uri — a position is
 * permanent, so spending a second one on the same record is never the parent's actual intent.
 * Anything short of that (pending, rejected, or genuinely new) is let through: `suggest()` is
 * idempotent and a person is about to look at this card regardless.
 *
 * `again`: a parent asked, so a request they once turned down is opened again; `suggest()` alone
 * does nothing then. A child's request never does that. A record that was taken out of the crate
 * keeps its place there, and approving it anew would not bring it back: that is Bunken's button.
 */
export async function requestAlbum(
  db: DatabaseSync,
  client: MassClient,
  profileId: string,
  input: AlbumInput,
  /** What the queue says about where the card came from. */
  reason = "Lagt til manuelt fra /admin",
  again = false,
): Promise<RequestResult> {
  const key = releaseKey(input.artist, input.title);
  if (approvedReleases(db, profileId).some((r) => releaseKey(r.artist, r.title) === key)) {
    return { ok: false, error: "Albumet er allerede i bunken." };
  }
  // A blocked record would sit in the queue invisibly: the queue filters blocks out. Say so
  // instead, and let the parent unblock it on purpose first.
  if (blockList(db).isBlocked(input)) {
    return { ok: false, error: "Albumet er blokkert. Opphev blokkeringen først." };
  }

  if (again && crateEntries(db, profileId).some((e) => e.uri === input.uri && e.withdrawnAt)) {
    return { ok: false, error: "Plata er tatt ut av bunken. Trykk «Sett tilbake» på den under Bunken." };
  }

  upsertAlbum(db, input);
  try {
    const tracks = await client.albumTracks(input.itemId, input.provider);
    if (tracks.length) {
      setTracks(db, input.uri, tracks.map((t, i) => ({ n: t.track_number ?? i + 1, title: t.name, uri: t.uri ?? null })));
    }
  } catch (e) {
    // Not fatal: `tracks.ts`'s half-hourly sweep retries, same as a worker suggestion would.
    console.warn(`[request] no track list for ${input.artist} — ${input.title}: ${(e as Error).message}`);
  }
  suggest(db, input.uri, "request", reason);
  if (again) askAgain(db, input.uri, reason);
  return { ok: true };
}
