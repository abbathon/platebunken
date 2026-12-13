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
import type { Album, Track } from "../ma/types.ts";
import { fromMassAlbum, getAlbum, upsertAlbum, type AlbumInput } from "../store/crate.ts";
import { blockList } from "../store/blocks.ts";
import { releaseKey } from "../curate/worker.ts";
import { coverPath } from "../ma/images.ts";
import type { GatePolicy } from "./gate.ts";
import { kindOf, type AlbumKind } from "./albumKind.ts";

export interface OpenSearchResult {
  uri: string;
  artist: string;
  title: string;
  year: number | null;
  cover: { sm: string; lg: string } | null;
  /** On her wall already. The page draws "På veggen" instead of the pin action. */
  pinned: boolean;
  /** Singel, EP, LP or Samling (albumKind.ts); null when nothing kept says. */
  kind: AlbumKind | null;
}

/** A palette, not a library browser: enough to find the record she means. */
const MAX_RESULTS = 16;
/** An artist's albums: more than a search shows, still a list she can walk with the arrows. */
const MAX_ARTIST_ALBUMS = 24;
/**
 * Per profile. The oldest are forgotten first; a forgotten result is one more search away.
 * 400 until Verden rundt: her shop's crates alone are some 20 × 24 = 480 records, and the room
 * adds the ten it shows per country (40 × 10 = 400, world.ts `worldFor`), so 1000 holds both
 * with room for her searches, and neither pushes the other's records out of what she may play
 * and pin.
 */
const MEMO_LIMIT = 1000;

const memo = new Map<string, Map<string, AlbumInput>>();

function remember(profileId: string, a: AlbumInput): void {
  let m = memo.get(profileId);
  if (!m) memo.set(profileId, (m = new Map()));
  m.delete(a.uri);
  m.set(a.uri, a);
  while (m.size > MEMO_LIMIT) m.delete(m.keys().next().value!);
}

/**
 * Remember these albums as shown to this profile, so she may play and pin them: for a list
 * whose albums went through `gateTracks` with `remember: false` (world.ts). `albums` is MA's
 * answer they came from; an album not in it is taken from the store.
 */
export function rememberShown(db: DatabaseSync, profileId: string, uris: readonly string[], albums: readonly Album[]): void {
  const here = new Map(albums.map((a) => [a.uri, a] as const));
  for (const uri of uris) {
    const ma = here.get(uri);
    const a = ma ? fromMassAlbum(ma) : getAlbum(db, uri);
    if (a) remember(profileId, { ...a, explicit: a.explicit ?? null });
  }
}

/** For the tests: forget every remembered result. */
export function forgetSearches(): void {
  memo.clear();
  artistMemo.clear();
  trackMemo.clear();
}

type Client = Pick<MassClient, "command">;

/**
 * THE gate for a list of albums from Music Assistant, whatever asked for them (a search, an
 * artist's albums, the chart on her wall): no artwork is not shown, a release any copy in this list marked explicit is
 * dropped in every copy, then her filter and the block list, one copy per release. What comes
 * out is remembered for this profile, so she can play or pin it; what does not is not.
 */
export function gateAlbums(
  db: DatabaseSync, profileId: string, policy: GatePolicy, albums: readonly Album[],
  pinnedUris: ReadonlySet<string>, max: number,
): OpenSearchResult[] {
  const all = albums.map(fromMassAlbum).map((a) => ({ ...a, explicit: a.explicit ?? null }));
  // One provider's "explicit" speaks for every copy of that release (see the header).
  const markedSomewhere = policy.explicitFilter === "off"
    ? new Set<string>()
    : new Set(all.filter((a) => a.explicit === true).map((a) => releaseKey(a.artist, a.title)));
  // A cover-art wall cannot show an album with no artwork, the same rule as everywhere else.
  const withArt = all.filter((a, i) => (albums[i].metadata?.images ?? []).some((im) => im.proxy_id)
    && !markedSomewhere.has(releaseKey(a.artist, a.title)));

  // THE gate. What her filter hides, and anything blocked, stops here.
  const clean = policy.filterSearch(withArt, blockList(db));

  const typeOf = new Map(albums.map((a) => [a.uri, a.album_type] as const));
  const seen = new Set<string>();
  const out: OpenSearchResult[] = [];
  for (const a of clean) {
    const key = releaseKey(a.artist, a.title);
    if (seen.has(key)) continue;
    seen.add(key);
    remember(profileId, a);
    out.push(wireAlbum(a, pinnedUris, typeOf.get(a.uri)));
    if (out.length >= max) break;
  }
  return out;
}

const wireAlbum = (a: AlbumInput, pinnedUris: ReadonlySet<string>, type?: unknown): OpenSearchResult => ({
  uri: a.uri,
  artist: a.artist || "—",
  title: a.title,
  year: a.year ?? null,
  cover: a.coverProxyId ? { sm: coverPath(a.coverProxyId, 256, 2), lg: coverPath(a.coverProxyId, 512, 2) } : null,
  pinned: pinnedUris.has(a.uri),
  kind: kindOf(a.uri, type, undefined, a.title),
});

export async function openSearch(
  db: DatabaseSync,
  client: Client,
  profileId: string,
  policy: GatePolicy,
  query: string,
  pinnedUris: ReadonlySet<string> = new Set(),
): Promise<OpenSearchResult[]> {
  return (await openSearchAll(db, client, profileId, policy, query, pinnedUris)).results;
}

/* ── songs and artists ────────────────────────────────────────────────────
 * The palette's other two groups. Both end in an album she plays or pins, so both go through
 * the same gate as an album result, and the play gate's question never changes: is this album,
 * which this profile was shown, allowed?
 *
 * A song is shown only when the song AND its album pass: her explicit filter and the block
 * list for each (every artist on the song is checked, so a blocked artist does not come in as
 * a guest). The album's own marking is needed for that, and a track in a search answer names
 * its album without it. So the album is taken from this answer's albums, else from the store,
 * else asked of MA by uri (`music/item_by_uri`, as listenShelves.ts does); a song whose album
 * cannot be found is dropped, as it could not be played from anyway.
 *
 * An artist carries no marking; a blocked one is not offered. Its albums are listed by
 * `music/artists/artist_albums` (item_id, provider_instance_id_or_domain; read from MA's
 * source at 2.9.9 and 2.10.15) and gated like any album list. Only an artist this profile was
 * shown can be listed: anything else is an empty list and MA is not asked.
 */

export interface OpenSearchTrack {
  /** The song's own uri: `startUri` when its album is played. */
  uri: string;
  title: string;
  artist: string;
  /** Its number on the album, when MA says. */
  n: number | null;
  album: OpenSearchResult;
}

export interface OpenSearchArtist {
  uri: string;
  name: string;
  cover: { sm: string; lg: string } | null;
}

export interface OpenSearchAnswer {
  results: OpenSearchResult[];
  tracks: OpenSearchTrack[];
  artists: OpenSearchArtist[];
}

interface MaArtist { item_id: string; provider: string; uri: string; name: string; metadata?: Album["metadata"] }

const MAX_TRACKS = 6;
const MAX_ARTISTS = 4;
/** How many songs are looked at, and so how many albums MA may be asked for at most. */
const TRACKS_CONSIDERED = 12;

const artistMemo = new Map<string, Map<string, { itemId: string; provider: string; name: string }>>();
const trackMemo = new Map<string, Map<string, { title: string; artist: string }>>();

function keep<T>(memoOf: Map<string, Map<string, T>>, profileId: string, key: string, value: T): void {
  let m = memoOf.get(profileId);
  if (!m) memoOf.set(profileId, (m = new Map()));
  m.delete(key);
  m.set(key, value);
  while (m.size > MEMO_LIMIT) m.delete(m.keys().next().value!);
}

/** An album this profile was shown through her gate (a search, a row, a card, the shop), or undefined. */
export function shownAlbum(profileId: string, uri: string): AlbumInput | undefined {
  return memo.get(profileId)?.get(uri);
}

/** What this profile was shown under a uri, for Les opp (speech): an album, a song or an artist. */
export function shownTitle(profileId: string, uri: string): string | null {
  const a = memo.get(profileId)?.get(uri);
  if (a) return [a.title, a.artist].filter(Boolean).join(". ");
  const t = trackMemo.get(profileId)?.get(uri);
  if (t) return [t.title, t.artist].filter(Boolean).join(". ");
  return artistMemo.get(profileId)?.get(uri)?.name ?? null;
}

/**
 * THE gate for a list of songs, whatever asked for them (a search, the chart on her wall).
 * `albums` are the albums already in hand; with no client, an album that is neither there nor
 * in the store is not looked up and its song is dropped.
 */
export async function gateTracks(
  db: DatabaseSync, client: Client | null, profileId: string, policy: GatePolicy,
  tracks: readonly Track[], albums: readonly Album[], pinnedUris: ReadonlySet<string>,
  limits: { max: number; considered: number; remember?: boolean } = { max: MAX_TRACKS, considered: TRACKS_CONSIDERED },
): Promise<OpenSearchTrack[]> {
  const blocks = blockList(db);
  const strictish = policy.explicitFilter !== "off";
  const inAnswer = new Map(albums.map((a) => [a.uri, a] as const));
  const markedAlbum = strictish
    ? new Set(albums.filter((a) => a.metadata?.explicit === true).map((a) => releaseKey(a.artists?.[0]?.name ?? "", a.name)))
    : new Set<string>();
  const artistOf = (t: Track) => t.artists?.[0]?.name ?? "";
  // A song any provider in this answer marked explicit is dropped in every copy, like a release.
  const markedSong = strictish
    ? new Set(tracks.filter((t) => t.metadata?.explicit === true).map((t) => releaseKey(artistOf(t), t.name)))
    : new Set<string>();

  // The song's own half of the gate, before MA is asked about any album.
  const mine = tracks.slice(0, limits.considered * 2).filter((t) => {
    if (!t.uri || !t.album?.uri || markedSong.has(releaseKey(artistOf(t), t.name))) return false;
    const as = (t.artists?.length ? t.artists : [{ name: "" }]).map((a) => ({ artist: a.name, title: t.album!.name, explicit: t.metadata?.explicit ?? null }));
    return policy.filterSearch(as, blocks).length === as.length;
  }).slice(0, limits.considered);

  // Each song's album, with its own marking and artwork.
  const found = new Map<string, AlbumInput | null>();
  const typeOf = new Map<string, string | undefined>();
  await Promise.all([...new Set(mine.map((t) => t.album!.uri!))].map(async (uri) => {
    const here = inAnswer.get(uri);
    if (here) { typeOf.set(uri, here.album_type); return void found.set(uri, fromMassAlbum(here)); }
    const stored = getAlbum(db, uri);
    if (stored) return void found.set(uri, stored);
    if (!client) return void found.set(uri, null);
    try {
      const a = await client.command<Album | null>("music/item_by_uri", { uri });
      found.set(uri, a?.uri === uri ? fromMassAlbum(a) : null);
      if (a?.uri === uri) typeOf.set(uri, a.album_type);
    } catch {
      found.set(uri, null);
    }
  }));

  const seen = new Set<string>();
  const out: OpenSearchTrack[] = [];
  for (const t of mine) {
    const album = found.get(t.album!.uri!);
    if (!album || !album.coverProxyId) continue;
    const a = { ...album, explicit: album.explicit ?? null };
    // The album's half: the same question an album result is asked.
    if (markedAlbum.has(releaseKey(a.artist, a.title)) || policy.filterSearch([a], blocks).length !== 1) continue;
    const key = releaseKey(artistOf(t), t.name);
    if (seen.has(key)) continue;
    seen.add(key);
    // remember false: the caller remembers only what it shows (world.ts), or nothing (/admin).
    if (limits.remember !== false) {
      remember(profileId, a);
      keep(trackMemo, profileId, t.uri, { title: t.name, artist: artistOf(t) });
    }
    out.push({ uri: t.uri, title: t.name, artist: artistOf(t) || "—", n: Number.isInteger(t.track_number) ? t.track_number! : null, album: wireAlbum(a, pinnedUris, typeOf.get(t.album!.uri!)) });
    if (out.length >= limits.max) break;
  }
  return out;
}

function gateArtists(db: DatabaseSync, profileId: string, artists: readonly MaArtist[]): OpenSearchArtist[] {
  const blocks = blockList(db);
  const seen = new Set<string>();
  const out: OpenSearchArtist[] = [];
  for (const a of artists) {
    if (!a?.uri || !a.name || !a.item_id || blocks.isBlocked({ artist: a.name, title: "" })) continue;
    const key = releaseKey(a.name, "");
    if (seen.has(key)) continue;
    seen.add(key);
    keep(artistMemo, profileId, a.uri, { itemId: a.item_id, provider: a.provider ?? "library", name: a.name });
    const proxy = (a.metadata?.images ?? []).find((im) => im.proxy_id)?.proxy_id ?? null;
    out.push({ uri: a.uri, name: a.name, cover: proxy ? { sm: coverPath(proxy, 256, 2), lg: coverPath(proxy, 512, 2) } : null });
    if (out.length >= MAX_ARTISTS) break;
  }
  return out;
}

const NOTHING: OpenSearchAnswer = Object.freeze({ results: [], tracks: [], artists: [] }) as unknown as OpenSearchAnswer;

/** Her search, all three groups: albums (`results`, as before), songs and artists. */
export async function openSearchAll(
  db: DatabaseSync,
  client: Client,
  profileId: string,
  policy: GatePolicy,
  query: string,
  pinnedUris: ReadonlySet<string> = new Set(),
): Promise<OpenSearchAnswer> {
  const q = query.trim().slice(0, 120);
  if (!q || policy.gate === "approval") return NOTHING;

  // No `providers` and no `library_only`: MA then searches every configured provider
  // (docs/research/01: `library_only` is deprecated in favour of `providers`).
  const found = await client.command<{ albums?: Album[]; tracks?: Track[]; artists?: MaArtist[] }>("music/search", {
    search_query: q, media_types: ["album", "track", "artist"], limit: 40,
  });
  const albums = found?.albums ?? [];
  return {
    results: gateAlbums(db, profileId, policy, albums, pinnedUris, MAX_RESULTS),
    tracks: await gateTracks(db, client, profileId, policy, found?.tracks ?? [], albums, pinnedUris),
    artists: gateArtists(db, profileId, found?.artists ?? []),
  };
}

/** The albums of an artist this profile was shown, through the gate. Anyone else: nothing, and MA is not asked. */
export async function artistAlbums(
  db: DatabaseSync,
  client: Client,
  profileId: string,
  policy: GatePolicy,
  artistUri: string,
  pinnedUris: ReadonlySet<string> = new Set(),
): Promise<OpenSearchResult[]> {
  const artist = artistMemo.get(profileId)?.get(artistUri);
  if (!artist || policy.gate === "approval") return [];
  // Blocked since she searched: not listed.
  if (blockList(db).isBlocked({ artist: artist.name, title: "" })) return [];
  const albums = await client.command<Album[]>("music/artists/artist_albums", {
    item_id: artist.itemId, provider_instance_id_or_domain: artist.provider,
  });
  return gateAlbums(db, profileId, policy, Array.isArray(albums) ? albums : [], pinnedUris, MAX_ARTIST_ALBUMS);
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

/**
 * "Mer fra <artist>" on a record's page: the artist of an album this profile may see, made
 * known to her like an artist her search showed, so `artistAlbums` will list it. The album is
 * one she was shown (a search, Topplista, a playlist row) or one the store has that her gate
 * lets her play (her wall, what she played); anything else is null and MA is not asked. The
 * album is asked for whole through the shared lookup (albumLookup.ts), which already has it
 * for anything on a row. A blocked artist, or one MA names without an id, is null.
 */
export async function albumArtist(
  db: DatabaseSync,
  client: Client,
  lookup: { get(client: Client, uri: string): Promise<Album | null> },
  profileId: string,
  policy: GatePolicy,
  albumUri: string,
): Promise<{ uri: string; name: string } | null> {
  if (!albumUri || policy.gate === "approval") return null;
  const blocks = blockList(db);
  const shown = memo.get(profileId)?.has(albumUri) ?? false;
  if (!shown && !policy.mayPlay(getAlbum(db, albumUri), blocks)) return null;
  const album = await lookup.get(client, albumUri);
  const a = album?.artists?.[0];
  if (!a?.name || !a.item_id || blocks.isBlocked({ artist: a.name, title: "" })) return null;
  const provider = /^([a-z0-9_-]+):\/\/artist\//.exec(a.uri ?? "")?.[1] ?? album!.provider ?? "library";
  const uri = a.uri || `${provider}://artist/${a.item_id}`;
  keep(artistMemo, profileId, uri, { itemId: a.item_id, provider, name: a.name });
  return { uri, name: a.name };
}
