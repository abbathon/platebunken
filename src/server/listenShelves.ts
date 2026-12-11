/**
 * The radio, hørespill/podcast and audiobook shelves on the older child's wall
 * (docs/plans/2026-11-29-studio-and-sibling.md §2), resolved against Music Assistant.
 *
 * The parent chooses the uris (`pb profile <id> --shelf`, store/shelves.ts). This asks MA what
 * each one is now — its name, its artwork, a podcast's episode to play next, a book's resume
 * position — and nothing else. MA providers do the real work: Radio Browser for NRK's live
 * stations, Podcast RSS for NRK's feeds, Audiobookshelf for the books on the NAS. Setting those
 * up is the parent's job in MA (deploy/RELEASE.md), and until then every shelf is simply empty.
 *
 * **Empty is the only failure the page ever sees.** MA unconfigured, unreachable, a provider
 * missing, a uri MA no longer knows: each costs at most that one item, and a whole shelf with
 * nothing in it is hidden on the page. The parent finds out from the log, never the child.
 *
 * MA command names are from docs/research/01 §"Browsing / library" (`music/item_by_uri`, and
 * the `<media>/<listing>` shape), read off MA's dev branch. `music/podcasts/podcast_episodes`
 * follows that shape but was not read off the household's running server: if it is wrong,
 * podcasts play from the feed's own start rather than the next episode, and the log says so.
 */
import type { MassClient } from "../ma/client.ts";
import type { MediaMetadata } from "../ma/types.ts";
import { coverProxyId } from "../ma/images.ts";
import { coverPath } from "../ma/images.ts";
import type { ShelfKind } from "../store/shelves.ts";
import type { Brand } from "./nrkArt.ts";

/** The fields this file reads from MA's Radio, Podcast, PodcastEpisode and Audiobook models. */
interface MaItem {
  item_id: string;
  provider: string;
  uri: string;
  name: string;
  metadata?: MediaMetadata;
  /** Seconds, like a Track's. */
  duration?: number | null;
  resume_position_ms?: number | null;
  fully_played?: boolean | null;
  authors?: (string | { name: string })[] | null;
  publisher?: string | null;
}

export interface ListenItem {
  /** What `/api/speaker/play` is sent: the station, the episode, or the book. */
  uri: string;
  kind: ShelfKind;
  /** The station, the podcast or the book. */
  title: string;
  /** An author, a publisher, the episode's own name. Empty when MA has none. */
  sub: string;
  /** A podcast's episode, by name. null for anything else. */
  episode: string | null;
  /** Seconds heard, for a resume bar. 0 when not started or not known. */
  position: number;
  /** Seconds. null when MA does not know, or for a live station. */
  duration: number | null;
  cover: { sm: string; lg: string } | null;
  /** NRK's own picture and the station's short name, for an NRK station (nrkArt.ts). Added by the route. */
  brand?: Brand;
}

export interface ListenShelves {
  radio: ListenItem[];
  podcast: ListenItem[];
  audiobook: ListenItem[];
}

export const EMPTY_SHELVES: ListenShelves = Object.freeze({ radio: [], podcast: [], audiobook: [] }) as ListenShelves;

type Client = Pick<MassClient, "command">;

const cover = (it: MaItem) => {
  const id = coverProxyId(it);
  return id ? { sm: coverPath(id, 160, 2), lg: coverPath(id, 256, 2) } : null;
};

const heard = (it: MaItem): number => {
  if (it.fully_played) return 0;
  const ms = Number(it.resume_position_ms);
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
};

const seconds = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

const authorOf = (it: MaItem): string => {
  const a = it.authors?.[0];
  return (typeof a === "string" ? a : a?.name) ?? it.publisher ?? "";
};

/**
 * The episode to put in front of her: the one she is part-way through, else the first in
 * MA's order she has not finished, else none (the podcast itself is played).
 */
export function nextEpisode(episodes: readonly MaItem[]): MaItem | null {
  return episodes.find((e) => heard(e) > 0)
    ?? episodes.find((e) => !e.fully_played)
    ?? null;
}

async function resolveOne(client: Client, kind: ShelfKind, uri: string): Promise<ListenItem | null> {
  const it = await client.command<MaItem | null>("music/item_by_uri", { uri });
  if (!it?.uri) return null;
  if (kind === "radio") {
    return { uri: it.uri, kind, title: it.name, sub: "", episode: null, position: 0, duration: null, cover: cover(it) };
  }
  if (kind === "audiobook") {
    return {
      uri: it.uri, kind, title: it.name, sub: authorOf(it), episode: null,
      position: heard(it), duration: seconds(it.duration), cover: cover(it),
    };
  }
  let ep: MaItem | null = null;
  try {
    const episodes = await client.command<MaItem[]>("music/podcasts/podcast_episodes", {
      item_id: it.item_id, provider_instance_id_or_domain: it.provider,
    });
    ep = nextEpisode(Array.isArray(episodes) ? episodes : []);
  } catch (e) {
    console.warn(`[shelves] episodes of ${uri}: ${(e as Error).message}`);
  }
  return {
    uri: ep?.uri ?? it.uri, kind, title: it.name, sub: it.publisher ?? "", episode: ep?.name ?? null,
    position: ep ? heard(ep) : 0, duration: ep ? seconds(ep.duration) : null, cover: cover(ep?.metadata?.images?.length ? ep : it),
  };
}

/**
 * Every chosen uri, asked of MA in the parent's order. One that fails is left out and logged;
 * nothing here throws.
 */
export async function resolveShelves(client: Client | null, chosen: Record<ShelfKind, string[]>): Promise<ListenShelves> {
  if (!client) return EMPTY_SHELVES;
  const out: ListenShelves = { radio: [], podcast: [], audiobook: [] };
  for (const kind of ["radio", "podcast", "audiobook"] as const) {
    for (const uri of chosen[kind]) {
      try {
        const item = await resolveOne(client, kind, uri);
        if (item) out[kind].push(item);
        else console.warn(`[shelves] Music Assistant does not know ${uri}`);
      } catch (e) {
        console.warn(`[shelves] ${uri}: ${(e as Error).message}`);
      }
    }
  }
  return out;
}

/**
 * What a profile may play from its shelves: every chosen uri, and every episode the shelves
 * last put in front of it. Her play path asks this for anything that is not an album, so a
 * page can only start what the parent chose.
 */
export function shelfUris(chosen: Record<ShelfKind, string[]>, resolved: ListenShelves | null): Set<string> {
  const s = new Set<string>([...chosen.radio, ...chosen.podcast, ...chosen.audiobook]);
  for (const it of resolved?.podcast ?? []) s.add(it.uri);
  return s;
}

/**
 * Resolved shelves per profile, for a minute. The page asks on load and every few minutes;
 * a resume bar a minute stale is fine, an MA round trip per item per load is not.
 */
export function createShelfCache(ttlMs = 60_000, clock: () => number = Date.now) {
  const cache = new Map<string, { at: number; key: string; value: ListenShelves }>();
  return {
    async get(profileId: string, client: Client | null, chosen: Record<ShelfKind, string[]>): Promise<ListenShelves> {
      const key = JSON.stringify(chosen);
      const hit = cache.get(profileId);
      if (hit && hit.key === key && clock() - hit.at < ttlMs) return hit.value;
      const value = await resolveShelves(client, chosen);
      if (client) cache.set(profileId, { at: clock(), key, value });
      return value;
    },
    /** The last resolution for this profile, or null. */
    last(profileId: string): ListenShelves | null {
      return cache.get(profileId)?.value ?? null;
    },
    /** Whether the last resolution is of exactly these choices (however old). */
    isOf(profileId: string, chosen: Record<ShelfKind, string[]>): boolean {
      return cache.get(profileId)?.key === JSON.stringify(chosen);
    },
  };
}
