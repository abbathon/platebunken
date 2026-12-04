/**
 * The crate, as the page receives it.
 *
 * This is the wiring the project waited on. Before it, `prototypes/crate` (now `src/ui`) fetched a snapshot
 * of the **whole library** and filtered it on a boolean, and `src/store/`'s approval gate —
 * tested, and correct — was never called by anything. Worse, the page's error path fell back
 * to a hardcoded mock set, so a briefly-unreachable store put twenty albums nobody had
 * approved in front of the child. Both are gone: the only source of albums is the store, and
 * the store's only way in is `approve()`, which refuses anything that was not reviewed.
 *
 * Music Assistant is not consulted here at all. The crate must render with MA switched off —
 * that is §10's "MA unreachable: sleepy crate, covers from cache", and it is only possible
 * because everything the page needs to *draw* an album lives in SQLite. MA is asked for the
 * cover bytes and for playback, and for nothing else.
 */
import type { DatabaseSync } from "node:sqlite";
import {
  allTracks, counts, crateAlphabetical, favouriteTracks, getAlbum, manualFavourites, mostPlayed,
  newlyReleased, recentlyPlayed, type StoredAlbum,
} from "../store/crate.ts";
import { blockList } from "../store/blocks.ts";
import { coverPath } from "../ma/images.ts";
import { wireBillboard } from "./stats.ts";
import { kindOf, type AlbumKind } from "./albumKind.ts";

/**
 * One page of the crate is nine sleeves, and both shelves show at most one page. A shelf you
 * can get lost in is just a second crate (§4.1).
 */
const SHELF_SIZE = 9;

/** The crate tile at 2x. `sm` is what the grid loads, `lg` what a HiDPI screen needs. */
export const cover = (proxyId: string | null) =>
  proxyId ? { sm: coverPath(proxyId, 160, 2), lg: coverPath(proxyId, 512, 2) } : null;

export interface WireTrack {
  n: number;
  title: string;
  uri: string | null;
  /**
   * A track he keeps choosing. Derived from the play log, never declared — the ALGORITHMIC
   * mark. The page draws a mark beside it; the mark never reorders anything.
   */
  favourite: boolean;
  /**
   * A track he was told is a favourite — the MANUAL mark, set through a tap on the kiosk's own
   * trackpad or by a parent. A deliberate, later override of the "never declared" rule above;
   * kept as a second field rather than folded into `favourite` so the page can draw the two
   * differently and neither can be mistaken for the other.
   */
  favouriteManual: boolean;
}

export interface WireAlbum {
  /** The MA handle. It is the album's identity here and the only thing ever sent to play. */
  uri: string;
  artist: string;
  title: string;
  year: number | null;
  /** null means unknown, and unknown is never clean (docs/research/03). */
  explicit: boolean | null;
  /** null means MA knows of no artwork: the page draws a procedural sleeve, not a hole. */
  cover: { sm: string; lg: string } | null;
  tracks: WireTrack[];
  /** Singel, EP, LP or Samling (albumKind.ts): MA's kept type, else the number line's length. */
  kind: AlbumKind | null;
}

export interface WireSlot {
  /**
   * A plain sequential index into `slots` — the grid's display order, alphabetical by artist
   * (docs/ARCHITECTURE.md §4.1). No longer the database `position`: that value is still
   * assigned append-only and still permanent (§5.1), it has just stopped being what the child
   * sees. Nothing on the page reads this as anything but an array index.
   */
  position: number;
  album: WireAlbum;
}

export interface WireCrate {
  slots: WireSlot[];
  /**
   * The *new*, *recent* and *most-played* shelves, as uris into `slots`. Sent as order rather
   * than as albums so an album cannot arrive on a shelf without being in the crate first — the
   * gate holds on the way out as well as on the way in. `new` is server-computed from the
   * permanent internal release position (`newlyReleased`), not from the crate's own now-
   * alphabetical array order — see §4.1.
   */
  shelves: { new: string[]; recent: string[]; played: string[] };
  /**
   * The billboard, which took the most-played shelf's place on the rail: his top records and
   * top tracks over the last thirty days, as uris into `slots` with their play counts. See
   * `wireBillboard` in stats.ts.
   */
  billboard: ReturnType<typeof wireBillboard>;
  /** For the parent's settings screen. The child's interface never shows a number. */
  counts: ReturnType<typeof counts>;
}

const wire = (a: StoredAlbum, tracks: WireTrack[]): WireAlbum => ({
  uri: a.uri,
  // "[unknown]" — brackets included — is how a tag-less rip arrives. An em dash is a better
  // thing for the caption to say, and the caption is not for the child anyway.
  artist: a.artist || "—",
  title: a.title,
  year: a.year,
  explicit: a.explicit,
  cover: cover(a.coverProxyId),
  tracks,
  kind: kindOf(a.uri, undefined, tracks.length, a.title),
});

export function wireCrate(db: DatabaseSync, profileId: string): WireCrate {
  const tracksByUri = allTracks(db, profileId);
  const favourites = favouriteTracks(db, profileId);
  const manual = manualFavourites(db, profileId);

  /**
   * An album with no number line is not shown at all.
   *
   * Until `src/server/tracks.ts` existed, only the seed cached tracks — so every album
   * approved at /admin landed here with none, and opening one told a four-year-old in
   * English that Music Assistant had returned no tracks. `release()` now refuses to place a
   * trackless album in the first place, so this only ever covers the ones released before
   * that rule existed — and it heals itself, because the moment the sweep caches the tracks
   * the album simply appears in its alphabetical place. Under alphabetical order there is no
   * fixed slot to leave empty for it, so it is filtered out rather than drawn as a gap.
   */
  const slots: WireSlot[] = crateAlphabetical(db, profileId)
    .map((a): WireSlot | null => {
      const stored = tracksByUri.get(a.uri) ?? [];
      if (stored.length === 0) return null;
      const fav = favourites.get(a.uri);
      const man = manual.get(a.uri);
      const tracks = stored.map((t) => ({
        ...t, favourite: fav?.has(t.n) ?? false, favouriteManual: man?.has(t.n) ?? false,
      }));
      return { position: 0, album: wire(a, tracks) };
    })
    .filter((s): s is WireSlot => !!s)
    .map((s, i) => ({ ...s, position: i }));

  const out: WireCrate = {
    slots,
    shelves: {
      new: newlyReleased(db, profileId, SHELF_SIZE),
      recent: recentlyPlayed(db, profileId, SHELF_SIZE),
      played: mostPlayed(db, profileId, SHELF_SIZE).map((p) => p.uri),
    },
    billboard: wireBillboard(db, profileId),
    counts: counts(db, profileId),
  };
  return withoutBlocked(db, out);
}

/**
 * The block list, applied on the way out (src/store/blocks.ts), for both children.
 *
 * A filter and not a withdrawal: positions and the play log are untouched, so an unblock puts
 * every record back exactly where it was. With an empty list this returns its input unchanged,
 * which is what keeps the existing crate byte for byte what it was before blocks existed.
 * `counts` is left alone on purpose: it is the parent's view of the store, not the child's.
 */
function withoutBlocked(db: DatabaseSync, c: WireCrate): WireCrate {
  const blocks = blockList(db);
  if (blocks.size === 0) return c;
  const blocked = new Set<string>();
  const check = (uri: string) => {
    const a = getAlbum(db, uri);
    if (a && blocks.isBlocked(a)) blocked.add(uri);
  };
  for (const s of c.slots) check(s.album.uri);
  for (const uri of [...c.shelves.new, ...c.shelves.recent, ...c.shelves.played, ...c.billboard.albums.map((a) => a.uri),
    ...c.billboard.tracks.map((t) => t.uri)]) check(uri);
  if (blocked.size === 0) return c;
  const keep = (uri: string) => !blocked.has(uri);
  return {
    ...c,
    slots: c.slots.filter((s) => keep(s.album.uri)).map((s, i) => ({ ...s, position: i })),
    shelves: {
      new: c.shelves.new.filter(keep),
      recent: c.shelves.recent.filter(keep),
      played: c.shelves.played.filter(keep),
    },
    billboard: {
      albums: c.billboard.albums.filter((a) => keep(a.uri)),
      tracks: c.billboard.tracks.filter((t) => keep(t.uri)),
    },
  };
}
