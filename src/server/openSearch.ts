/**
 * Search for the open gate: the older child typing a name on her own wall
 * (docs/plans/2026-11-29-studio-and-sibling.md §2, §5.5).
 *
 * Music Assistant's global search — every provider the household has configured (Qobuz, and
 * whatever else is added: Spotify, Tidal, local files on the NAS…) — through
 * `gate.filterSearch`, **before anything leaves this process**. What her explicit filter hides
 * (gate.ts: `strict`, `marked` or `off`) and anything blocked are dropped here and nowhere
 * else. The page receives a list that never contained them, so there is nothing for a page
 * bug, a devtools window or a curious seven-year-old to reveal. Nothing says they were
 * dropped: the device never tells her it is withholding something, and never asks her anything.
 *
 * Providers disagree about the flag. Some say explicit and clean, some say only explicit
 * (Qobuz), some say nothing (SoundCloud, Jellyfin, local files). So one more rule, for every
 * mode but `off`: **a release that any provider in this answer marked explicit is dropped in
 * every copy**, matched the way curation matches releases (`releaseKey`). Without it, `marked`
 * would hide Qobuz's explicit edition and show the same record from a provider that never
 * marks anything.
 *
 * An approval profile gets nothing at all, by the policy (gate.ts), not by a switch.
 *
 * ## Why results are remembered, not stored
 *
 * `/api/pin` and her play path accept only albums the store knows (`getAlbum`). Writing every
 * search result into `album` would make them known — and `album` is also what the curation
 * worker reads as "already seen" (`knownReleases`), so her searching would quietly stop
 * records from ever being suggested for her brother. So a clean result is held here, in
 * memory, for the profile that saw it, and written to the store only when she actually plays
 * or pins it (`admit`). A restart forgets them, which costs one more search.
 */
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import type { Album } from "../ma/types.ts";
import { fromMassAlbum, getAlbum, upsertAlbum, type AlbumInput } from "../store/crate.ts";
import { blockList } from "../store/blocks.ts";
import { releaseKey } from "../curate/worker.ts";
import { coverPath } from "../ma/images.ts";
import type { GatePolicy } from "./gate.ts";

export interface OpenSearchResult {
  uri: string;
  artist: string;
  title: string;
  year: number | null;
  cover: { sm: string; lg: string } | null;
  /** On her wall already. The page draws "På veggen" instead of the pin action. */
  pinned: boolean;
}

/** A palette, not a library browser: enough to find the record she means. */
const MAX_RESULTS = 16;
/** Per profile. The oldest are forgotten first; a forgotten result is one more search away. */
const MEMO_LIMIT = 400;

const memo = new Map<string, Map<string, AlbumInput>>();

function remember(profileId: string, a: AlbumInput): void {
  let m = memo.get(profileId);
  if (!m) memo.set(profileId, (m = new Map()));
  m.delete(a.uri);
  m.set(a.uri, a);
  while (m.size > MEMO_LIMIT) m.delete(m.keys().next().value!);
}

/** For the tests: forget every remembered result. */
export function forgetSearches(): void {
  memo.clear();
}

export async function openSearch(
  db: DatabaseSync,
  client: Pick<MassClient, "command">,
  profileId: string,
  policy: GatePolicy,
  query: string,
  pinnedUris: ReadonlySet<string> = new Set(),
): Promise<OpenSearchResult[]> {
  const q = query.trim().slice(0, 120);
  if (!q || policy.gate === "approval") return [];

  // No `providers` and no `library_only`: MA then searches every configured provider
  // (docs/research/01: `library_only` is deprecated in favour of `providers`).
  const found = await client.command<{ albums?: Album[] }>("music/search", {
    search_query: q, media_types: ["album"], limit: 40,
  });

  const all = (found?.albums ?? []).map(fromMassAlbum).map((a) => ({ ...a, explicit: a.explicit ?? null }));
  // One provider's "explicit" speaks for every copy of that release (see the header).
  const markedSomewhere = policy.explicitFilter === "off"
    ? new Set<string>()
    : new Set(all.filter((a) => a.explicit === true).map((a) => releaseKey(a.artist, a.title)));
  // A cover-art wall cannot show an album with no artwork, the same rule as everywhere else.
  const withArt = all.filter((a, i) => (found!.albums![i].metadata?.images ?? []).some((im) => im.proxy_id)
    && !markedSomewhere.has(releaseKey(a.artist, a.title)));

  // THE gate. What her filter hides, and anything blocked, stops here.
  const clean = policy.filterSearch(withArt, blockList(db));

  const seen = new Set<string>();
  const out: OpenSearchResult[] = [];
  for (const a of clean) {
    const key = releaseKey(a.artist, a.title);
    if (seen.has(key)) continue;
    seen.add(key);
    remember(profileId, a);
    out.push({
      uri: a.uri,
      artist: a.artist || "—",
      title: a.title,
      year: a.year ?? null,
      cover: a.coverProxyId ? { sm: coverPath(a.coverProxyId, 256, 2), lg: coverPath(a.coverProxyId, 512, 2) } : null,
      pinned: pinnedUris.has(a.uri),
    });
    if (out.length >= MAX_RESULTS) break;
  }
  return out;
}

/**
 * Write a remembered result to the store, so the store-backed checks in `/api/pin` and her
 * play path can see it. Does nothing for a uri the store already knows or this profile was
 * never shown. Not a gate: the caller still asks the policy afterwards, against the stored row.
 */
export function admit(db: DatabaseSync, profileId: string, uri: string): void {
  if (getAlbum(db, uri)) return;
  const a = memo.get(profileId)?.get(uri);
  if (a) upsertAlbum(db, a);
}
