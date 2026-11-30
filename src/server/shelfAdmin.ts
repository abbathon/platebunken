/**
 * Her listening shelves, chosen in /admin → Uke (store/shelves.ts holds the uris).
 *
 * Until now only `pb profile <id> --shelf`, inside the container, could fill a shelf. This is
 * the same choice from the parent's phone: search Music Assistant for a station or a podcast,
 * add it, take it off again. MA's providers do the finding (Radio Browser for NRK's live
 * stations, Podcast RSS / podcast_index for feeds); nothing is stored here but the uri.
 *
 * The same rule as the CLI: only an open-with-review profile has shelves. His crate has one
 * door, the review queue, and a station would be a second one.
 *
 * Nothing here throws at the page: MA away is an empty answer and a log line.
 */
import type { MassClient } from "../ma/client.ts";
import type { MediaMetadata } from "../ma/types.ts";
import { coverPath, coverProxyId } from "../ma/images.ts";
import type { Profile } from "../store/profiles.ts";
import type { ShelfKind } from "../store/shelves.ts";

type Client = Pick<MassClient, "command">;

interface MaItem { item_id?: string; provider?: string; uri?: string; name?: string; metadata?: MediaMetadata }

export interface ShelfEntry {
  uri: string;
  /** MA's name for it; null when MA cannot say (then the uri is shown, so it can be removed). */
  title: string | null;
  cover: { sm: string; lg: string } | null;
}

/** The key MA's SearchResults uses for each media type. */
const RESULT_KEY: Record<ShelfKind, string> = { radio: "radio", podcast: "podcasts", audiobook: "audiobooks" };

/** Why this profile cannot have shelves, or null when it can. */
export function shelvesRefused(profile: Profile, defaultProfileId: string): string | null {
  return profile.id === defaultProfileId || profile.gate !== "open-with-review"
    ? "this profile has the approval gate; listening shelves are for an open-with-review profile"
    : null;
}

const entryOf = (it: MaItem): ShelfEntry | null => {
  if (!it?.uri || !it.name) return null;
  const id = coverProxyId(it as never);
  return { uri: it.uri, title: it.name, cover: id ? { sm: coverPath(id, 160, 2), lg: coverPath(id, 256, 2) } : null };
};

/** MA's stations or podcasts for a search, the shelf's own kind only, at most 20. */
export async function searchForShelf(client: Client | null, kind: ShelfKind, query: string, log = (m: string) => console.warn(`[shelves] ${m}`)): Promise<ShelfEntry[]> {
  const q = query.trim();
  if (!client || !q) return [];
  try {
    const found = await client.command<Record<string, MaItem[] | undefined>>("music/search", {
      search_query: q, media_types: [kind], limit: 20, library_only: false,
    });
    const seen = new Set<string>();
    const out: ShelfEntry[] = [];
    for (const it of found?.[RESULT_KEY[kind]] ?? []) {
      const e = entryOf(it);
      if (!e || seen.has(e.uri) || !e.uri.includes(`://${kind}/`)) continue;
      seen.add(e.uri);
      out.push(e);
    }
    return out;
  } catch (e) {
    log(`search ${kind} "${q}": ${(e as Error).message}`);
    return [];
  }
}

/** What is on each shelf now, named by MA, in the parent's order. A uri MA cannot name stays, nameless. */
export async function describeShelf(client: Client | null, uris: readonly string[]): Promise<ShelfEntry[]> {
  const out: ShelfEntry[] = [];
  for (const uri of uris) {
    let e: ShelfEntry | null = null;
    if (client) {
      try { e = entryOf((await client.command<MaItem | null>("music/item_by_uri", { uri })) ?? {}); } catch { e = null; }
    }
    out.push(e ? { ...e, uri } : { uri, title: null, cover: null });
  }
  return out;
}
