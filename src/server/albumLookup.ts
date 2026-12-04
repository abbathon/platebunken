/**
 * Albums asked of Music Assistant by uri (`music/item_by_uri`), kept, and asked one at a time.
 *
 * The rows on her wall (Topplista and Spillelister, chart.ts and playlists.ts) and "Mer fra"
 * on a record's page all need an album whole: its explicit marking, its artwork, its artist.
 * A playlist answer names each song's album without those, so each is asked for. Eight
 * playlists of forty songs would be hundreds of requests every three hours if every list
 * asked for itself; through here an album is asked for once a day, whichever list needs it.
 *
 * **One request at a time, never beside another of its own.** These are background reads.
 * The play lane (latestWins.ts, playGate.ts) sends one command per player and must never
 * find MA busy with a burst of lookups, so this lane holds at most one command in MA. When
 * MA times out, the lane waits until MA has really answered (MaTimeout.answered) before the
 * next lookup goes, and the caller is told, so a list being refreshed stops there.
 *
 * Read-only: `music/item_by_uri`, and through `ask` the read-only commands its callers name
 * (Samlekort: `music/artists/artist_albums`).
 */
import type { MassClient } from "../ma/client.ts";
import { MaTimeout } from "../ma/client.ts";
import { sameUri } from "../ma/position.ts";
import type { Album } from "../ma/types.ts";

type Client = Pick<MassClient, "command">;

/** How long a found album is kept. Its marking and artwork change rarely, if ever. */
export const ALBUM_TTL_MS = 24 * 3600_000;
/** How long "MA does not know this album" is kept. */
export const ALBUM_MISS_MS = 3 * 3600_000;
/** Albums kept at most; the oldest go first. */
const KEPT_MAX = 2000;

/** Music Assistant could not be asked (away, hung). Not "no such album": nothing is kept for it. */
export class MaTrouble extends Error {}

const trouble = (e: unknown): boolean =>
  e instanceof MaTimeout || /not connected|connection closed|timed out/i.test((e as Error)?.message ?? "");

export interface AlbumLookup {
  /**
   * The album, or null when MA does not know it. Throws MaTrouble when MA could not be asked;
   * the caller then stops asking for more.
   */
  get(client: Client, uri: string): Promise<Album | null>;
  /** What is kept for this uri, without asking: undefined when nothing is. */
  peek(uri: string): Album | null | undefined;
  /**
   * Another read-only command, sent through the same lane, so it never sits in MA beside a
   * lookup (Samlekort's `music/artists/artist_albums`, cards.ts). Nothing is kept here: the
   * caller keeps the answer. Throws MaTrouble when MA could not be asked, else MA's own error.
   */
  ask<T>(client: Client, command: string, args: Record<string, unknown>): Promise<T>;
  /** For the tests and /metrics: how many lookups went to MA. */
  readonly asked: number;
}

export function createAlbumLookup(opts: { ttlMs?: number; missMs?: number; clock?: () => number } = {}): AlbumLookup {
  const ttl = opts.ttlMs ?? ALBUM_TTL_MS, miss = opts.missMs ?? ALBUM_MISS_MS, clock = opts.clock ?? Date.now;
  const kept = new Map<string, { album: Album | null; at: number }>();
  const asking = new Map<string, Promise<Album | null>>();
  let lane: Promise<unknown> = Promise.resolve();
  let asked = 0;

  const fresh = (uri: string) => {
    const k = kept.get(uri);
    return k && clock() - k.at < (k.album ? ttl : miss) ? k : undefined;
  };

  return {
    get asked() { return asked; },
    peek: (uri) => fresh(uri)?.album,
    ask<T>(client: Client, command: string, args: Record<string, unknown>) {
      return new Promise<T>((resolve, reject) => {
        lane = lane.then(async () => {
          asked++;
          try {
            resolve(await client.command<T>(command, args));
          } catch (e) {
            reject(trouble(e) ? new MaTrouble((e as Error).message) : e);
            if (e instanceof MaTimeout) await e.answered;
          }
        });
      });
    },
    get(client, uri) {
      const k = fresh(uri);
      if (k) return Promise.resolve(k.album);
      let p = asking.get(uri);
      if (p) return p;
      p = new Promise<Album | null>((resolve, reject) => {
        lane = lane.then(async () => {
          // Asked and answered while it waited in the lane.
          const now = fresh(uri);
          if (now) return resolve(now.album);
          asked++;
          try {
            const a = await client.command<Album | null>("music/item_by_uri", { uri });
            // MA answers with its instance in the uri (qobuz--x://album/1) for a uri the store keeps
            // by domain (qobuz://album/1, pinned before 0.9.x): the same record, not a miss.
            const album = a && sameUri(a.uri, uri) ? a : null;
            kept.delete(uri);
            kept.set(uri, { album, at: clock() });
            while (kept.size > KEPT_MAX) kept.delete(kept.keys().next().value!);
            resolve(album);
          } catch (e) {
            if (!trouble(e)) {
              kept.set(uri, { album: null, at: clock() });
              return resolve(null);
            }
            reject(new MaTrouble((e as Error).message));
            // A hung MA holds at most this one lookup: the next waits for its answer.
            if (e instanceof MaTimeout) await e.answered;
          }
        }).finally(() => asking.delete(uri));
      });
      asking.set(uri, p);
      return p;
    },
  };
}
