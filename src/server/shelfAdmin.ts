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
/** MA's own library list for each kind. */
const LIBRARY_CMD: Record<ShelfKind, string> = {
  radio: "music/radios/library_items", podcast: "music/podcasts/library_items", audiobook: "music/audiobooks/library_items",
};
const LIBRARY_MAX = 500;

/** Lower case, accents off, so "nrk super" finds "NRK Super" and "mp3" finds "NRK mP3". */
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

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

/**
 * MA's stations or podcasts for a search, the shelf's own kind only: the parent's own library
 * first, then MA's providers (at most 20 from those).
 *
 * The library is read as a list and matched here, word by word, because MA's search does not
 * return a station added by URL (the Builtin provider) — found live with NRK Super, 2026-11-30.
 * Each half fails on its own: MA's search away still leaves the library, and the other way round.
 */
export async function searchForShelf(client: Client | null, kind: ShelfKind, query: string, log = (m: string) => console.warn(`[shelves] ${m}`)): Promise<ShelfEntry[]> {
  const q = query.trim();
  if (!client || !q) return [];
  const words = fold(q).split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const out: ShelfEntry[] = [];
  const take = (it: MaItem) => {
    const e = entryOf(it);
    if (!e || seen.has(e.uri) || !e.uri.includes(`://${kind}/`)) return;
    seen.add(e.uri);
    out.push(e);
  };
  try {
    const mine = await client.command<MaItem[] | null>(LIBRARY_CMD[kind], { limit: LIBRARY_MAX });
    for (const it of mine ?? []) if (it?.name && words.every((w) => fold(it.name!).includes(w))) take(it);
  } catch (e) {
    log(`library ${kind}: ${(e as Error).message}`);
  }
  try {
    const found = await client.command<Record<string, MaItem[] | undefined>>("music/search", {
      search_query: q, media_types: [kind], limit: 20, library_only: false,
    });
    for (const it of found?.[RESULT_KEY[kind]] ?? []) take(it);
  } catch (e) {
    log(`search ${kind} "${q}": ${(e as Error).message}`);
  }
  return out;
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
