/**
 * The starter pack (0.9.25): "Velg 3 plater å starte med", offered on her first visit to
 * Platebutikken and on her wall while it is nearly empty (store/onboarding.ts says when).
 *
 * What she is shown is the parent's shortlist (`pb profile <id> --starter`), or with none,
 * the first LPs on Topplista and then on her playlist rows. Either way every record goes
 * through exactly the gate the shop's crates go through (`gateAlbums`, `chartFor`,
 * `playlistRowsFor`): her explicit filter, the block list, artwork. What is shown is
 * remembered for her like a search result, so `/api/pin` takes exactly that and nothing else,
 * and what already hangs on her wall is left out.
 *
 * Never throws: Music Assistant away, or nothing to show, is an empty list, and the page then
 * offers nothing.
 */
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import type { Album } from "../ma/types.ts";
import { chartPlaylist } from "../store/chart.ts";
import { crateAlphabetical } from "../store/crate.ts";
import { STARTER_MAX, starterList } from "../store/onboarding.ts";
import { wallPlaylists } from "../store/playlists.ts";
import type { Profile } from "../store/profiles.ts";
import { MaTrouble, type AlbumLookup } from "./albumLookup.ts";
import { chartFor, type ChartSource } from "./chart.ts";
import { policyFor } from "./gate.ts";
import { gateAlbums, type OpenSearchResult } from "./openSearch.ts";
import { playlistRowsFor, type PlaylistSource } from "./playlists.ts";

/** How many records the pack shows her at most: big sleeves, two rows. */
export const STARTER_SHOWN = 12;

type Client = Pick<MassClient, "command">;

export interface StarterDeps {
  ma: () => Promise<Client | null>;
  albums: AlbumLookup;
  chart: ChartSource;
  playlists: PlaylistSource;
}

const key = (a: { artist: string; title: string }) => `${a.artist.toLowerCase()}\u0000${a.title.toLowerCase()}`;

/**
 * The default list's order: LPs first (Topplista, then each row), and only when there are too
 * few of those, the rest that is not a single.
 */
export function pickDefault(lists: readonly (readonly OpenSearchResult[])[], max = STARTER_SHOWN): OpenSearchResult[] {
  const all = lists.flat();
  const out: OpenSearchResult[] = [];
  const seen = new Set<string>();
  const take = (ok: (a: OpenSearchResult) => boolean) => {
    for (const a of all) {
      if (out.length >= max) return;
      if (a.pinned || !ok(a) || seen.has(a.uri) || seen.has(key(a))) continue;
      seen.add(a.uri); seen.add(key(a));
      out.push(a);
    }
  };
  take((a) => a.kind === "lp");
  take((a) => a.kind !== "single");
  return out;
}

/** What the starter pack shows this profile now, in order, through her gate. */
export async function starterItems(db: DatabaseSync, profile: Profile, deps: StarterDeps): Promise<OpenSearchResult[]> {
  const policy = policyFor(profile.gate, profile.explicitFilter);
  if (policy.gate === "approval") return [];
  const pinned = new Set(crateAlphabetical(db, profile.id).map((a) => a.uri));
  try {
    const chosen = starterList(db, profile.id);
    if (chosen.length) {
      const client = await deps.ma();
      if (!client) return [];
      const found: Album[] = [];
      for (const u of chosen) {
        try {
          const a = await deps.albums.get(client, u);
          if (a) found.push(a);
        } catch (e) {
          if (e instanceof MaTrouble) break;
        }
      }
      return gateAlbums(db, profile.id, policy, found, pinned, STARTER_MAX).filter((a) => !a.pinned).slice(0, STARTER_SHOWN);
    }
    const chart = await chartFor(db, profile.id, policy, await deps.chart.list(deps.ma, chartPlaylist(db, profile.id)), pinned);
    const uris = wallPlaylists(db, profile.id);
    const rows = uris.length ? await playlistRowsFor(db, profile.id, policy, uris, await deps.playlists.lists(deps.ma, uris), pinned) : [];
    return pickDefault([chart.map((c) => c.album), ...rows.map((r) => r.items)]);
  } catch (e) {
    console.error(`[starter] ${(e as Error).message}`);
    return [];
  }
}
