/**
 * Samlekort: every artist with a record on her wall is a card, numbered in the order she got
 * them, with a set to collect: that artist's albums as Music Assistant lists them.
 *
 * ## What a set is
 *
 * The artist's LPs only (0.9.24). MA 2.10 lists every album of an artist as "unknown", so
 * each release in the list (one per title) is asked for whole (`music/item_by_uri`, through
 * the lookup, kept a day) and only what that answer calls an "album" stays. Singles, EPs,
 * compilations ("Number Ones", "The Essential …"), live records and soundtracks are left out,
 * and so is a release MA cannot classify: better one missing than a single counted as an LP.
 * Then THE gate, the same as a search result (openSearch.ts `gateAlbums`: her explicit filter
 * in every copy, the block list with its album blocks, no artwork, one copy per release), then
 * one per title ("Abbey Road" and "Abbey Road (Remastered)" are one record), at most
 * CARD_SET_MAX. A record of hers by that artist that the list does not have is in her set too,
 * unless its label (albumKind.ts) says Singel, EP or Samling: those are `extras`, shown on the
 * card apart ("Også i samlingen din") and never counted in "x av y LP".
 * Through the gate, what a set shows is remembered for her like a search result: she may play
 * and pin exactly that from the shop.
 *
 * ## How Music Assistant is spared
 *
 * Read-only, and through the album lookup's one lane (albumLookup.ts): the artist is found from
 * a record of hers (`music/item_by_uri`, usually already kept for the wall's rows) and listed
 * with `music/artists/artist_albums`, then at most CARD_CLASSIFY_MAX releases are asked for
 * whole to tell the LPs apart. One command in MA at a time, never beside a lookup.
 * A set is kept a day (CARD_TTL_MS), "MA does not know" a few hours, "MA could not be asked"
 * a few minutes. A request never waits for MA: it answers with what is kept and starts at most
 * CARDS_COLD_PER_REQUEST artists it lacks, in the background, one after the other. A cold wall
 * of 40 artists therefore takes about 14 page polls to fill, at most 2 + CARD_CLASSIFY_MAX
 * commands per artist (26; fewer when the lookup already keeps a release from a row), so at
 * most 40 × 26 = 1040 one-at-a-time reads once a day for such a wall, and a card shows
 * "pending" longer on a cold start. Home Assistant only ever peeks.
 */
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import type { Album } from "../ma/types.ts";
import { foldName } from "../curate/sources.ts";
import type { Profile } from "../store/profiles.ts";
import { MaTrouble, type AlbumLookup } from "./albumLookup.ts";
import { wireCrate } from "./crate.ts";
import { policyFor } from "./gate.ts";
import { gateAlbums, type OpenSearchResult } from "./openSearch.ts";
import { isCompilationTitle } from "./albumKind.ts";

type Client = Pick<MassClient, "command">;

export const CARD_SET_MAX = 12;
export const CARD_TTL_MS = 24 * 3600_000;
export const CARD_MISS_MS = 3 * 3600_000;
export const CARD_TROUBLE_MS = 5 * 60_000;
export const CARDS_COLD_PER_REQUEST = 3;
/** Releases (one per title) asked for whole per artist to tell an LP from the rest. */
export const CARD_CLASSIFY_MAX = 24;
/** Artists kept at most; the oldest go first. */
const KEPT_MAX = 300;
/** An artist's list as kept: more than a set, so the gate has something to choose from. */
const LIST_MAX = 80;

/**
 * In a card's set: an album by the FULL lookup's word ("album"). Live records and soundtracks
 * are labelled LP on her sleeves (albumKind.ts) but stay out of a set, as before 0.9.24.
 */
export function cardKind(t: unknown): "lp" | null {
  return typeof t === "string" && t.toLowerCase() === "album" ? "lp" : null;
}

/** A list entry worth asking about: MA's list type is "unknown" (or album). Never one it already marks a single, EP, compilation or live record. */
export function isAlbumType(t: unknown): boolean {
  if (t === undefined || t === null || t === "" || t === "unknown") return true;
  return String(t).toLowerCase() === "album";
}

/**
 * Edition words (0.9.25): "Super Deluxe Edition", "Expanded", "25th Anniversary Edition",
 * "Remastered 2009", "Special Edition" and the like, wherever they stand in the title. A
 * number goes with them only when it is the edition's own ("25th Anniversary", "2009
 * Remaster"); a bare number is part of the title. So "Thriller 25 Super Deluxe Edition" is
 * "Thriller 25", and "Thriller 25" stays apart from "Thriller": it is its own release under
 * its own title (the 2008 reissue with new tracks), and a rule that dropped bare numbers
 * would also fold "21" and "25" into nothing and "1989" into any other "1989".
 */
const EDITION = new RegExp([
  String.raw`\b\d+(st|nd|rd|th)\s+anniversary(\s+(super\s+)?(deluxe\s+)?edition)?\b`,
  String.raw`\banniversary(\s+(super\s+)?(deluxe\s+)?edition)?\b`,
  String.raw`\b(super\s+)?deluxe(\s+(edition|version))?\b`,
  String.raw`\bexpanded(\s+(edition|version))?\b`,
  String.raw`\b(\d{4}\s+)?(digital(ly)?\s+)?remaster(ed)?(\s+(edition|version))?(\s+\d{4})?\b`,
  String.raw`\b(special|collector'?s|legacy|bonus\s+track|limited|tour)\s+(edition|version)\b`,
].join("|"), "gi");

/** One record, whatever the edition: brackets and " - Deluxe…" tails go, then edition words, then the curation fold. */
export function titleKey(title: string): string {
  const bare = title.replace(/\s*[([{].*?[)\]}]\s*/g, " ").replace(/\s+[-–—]\s+.*$/, "").replace(EDITION, " ");
  return foldName(bare) || foldName(title.replace(/\s*[([{].*?[)\]}]\s*/g, " ")) || foldName(title);
}

/**
 * An anniversary reissue under a round number (0.9.26): "Thriller 25" and "Thriller 40" are
 * Thriller again. Folded only when the same set has the bare title, and only for 10, 15, 20 …
 * so a sequel ("Frozen 2"), a title that is a number ("25", "1989") or a record whose bare
 * title the artist never released stays apart. `key` and `keys` are titleKeys.
 */
export function anniversaryBase(key: string, keys: ReadonlySet<string>): string {
  const m = /^(.+) (\d{2})$/.exec(key);
  if (!m) return key;
  const n = Number(m[2]);
  return n >= 10 && n % 5 === 0 && keys.has(m[1]) ? m[1] : key;
}

/** A film's or a show's music: labelled LP on her sleeves, but not one of an artist's albums for a card. */
const SOUNDTRACK: readonly RegExp[] = [
  /\bsoundtrack\b/i,
  /\b(songs|music)\s+(from|inspired\s+by)\s+(the\s+)?(original\s+)?(motion\s+picture|film|movie|series|musical)\b/i,
  /\bmotion\s+picture\b/i,
  /\bOST\b/,
];
export function isSoundtrackTitle(title: unknown): boolean {
  return typeof title === "string" && SOUNDTRACK.some((re) => re.test(title));
}

/** The card an artist name belongs to. */
export const artistKey = (name: string): string => foldName(name) || name.trim().toLowerCase();

export interface CardSets {
  /** The artist's albums as kept (album type only); null when MA could not say; undefined when not kept. */
  peek(key: string): Album[] | null | undefined;
  /** Start finding the sets wanted, at most CARDS_COLD_PER_REQUEST new ones; never awaited. Returns how many started. */
  warm(client: Client, wanted: readonly { key: string; albumUri: string }[]): number;
  /** Resolves when everything started so far has been asked (tests). */
  idle(): Promise<void>;
  readonly inFlight: number;
}

export function createCardSets(lookup: AlbumLookup, opts: { ttlMs?: number; missMs?: number; troubleMs?: number; clock?: () => number; perRequest?: number; classifyMax?: number } = {}): CardSets {
  const ttl = opts.ttlMs ?? CARD_TTL_MS, miss = opts.missMs ?? CARD_MISS_MS, troubled = opts.troubleMs ?? CARD_TROUBLE_MS;
  const clock = opts.clock ?? Date.now, per = opts.perRequest ?? CARDS_COLD_PER_REQUEST, classifyMax = opts.classifyMax ?? CARD_CLASSIFY_MAX;
  const kept = new Map<string, { albums: Album[] | null; at: number; ttl: number }>();
  const flying = new Map<string, Promise<void>>();

  const fresh = (key: string) => {
    const k = kept.get(key);
    return k && clock() - k.at < k.ttl ? k : undefined;
  };
  const keep = (key: string, albums: Album[] | null, life: number) => {
    kept.delete(key);
    kept.set(key, { albums, at: clock(), ttl: life });
    while (kept.size > KEPT_MAX) kept.delete(kept.keys().next().value!);
  };

  async function find(client: Client, key: string, albumUri: string): Promise<void> {
    try {
      const album = await lookup.get(client, albumUri);
      const a = album?.artists?.[0];
      if (!album || !a?.item_id) { keep(key, null, miss); return; }
      const provider = /^([a-z0-9_-]+):\/\/artist\//.exec(a.uri ?? "")?.[1] ?? album.provider ?? "library";
      const list = await lookup.ask<Album[]>(client, "music/artists/artist_albums", { item_id: a.item_id, provider_instance_id_or_domain: provider });
      keep(key, await classify(client, Array.isArray(list) ? list : []), ttl);
    } catch (e) {
      if (e instanceof MaTrouble) keep(key, null, troubled);
      else { console.error(`[cards] ${key}: ${(e as Error).message}`); keep(key, null, miss); }
    }
  }

  /**
   * The LPs of an artist's list. MA lists every album as "unknown", so each release (one per
   * title, its copies together) is asked for whole, one at a time, through the lookup's lane
   * and kept a day there: at most CARD_CLASSIFY_MAX per artist. Only what the full answer
   * calls an album stays; a single, EP, compilation, live record or soundtrack goes, and so
   * does one MA cannot classify (excluded rather than guessed). MaTrouble stops it.
   */
  async function classify(client: Client, list: Album[]): Promise<Album[]> {
    const groups = new Map<string, Album[]>();
    for (const x of list) {
      if (!x?.uri || !x.name || !isAlbumType(x.album_type)) continue;
      const k = titleKey(x.name);
      const g = groups.get(k);
      if (g) g.push(x); else if (groups.size < classifyMax) groups.set(k, [x]);
    }
    const out: Album[] = [];
    for (const copies of groups.values()) {
      const rep = copies.find((c) => (c.metadata?.images ?? []).some((im) => im.proxy_id)) ?? copies[0];
      const full = await lookup.get(client, rep.uri);
      // A compilation MA calls an album ("The Essential …", "Number Ones") is not one (albumKind.ts).
      if (!full || cardKind(full.album_type) !== "lp" || isCompilationTitle(full.name) || isSoundtrackTitle(full.name)) continue;
      for (const c of copies) out.push(c === rep ? full : { ...c, album_type: full.album_type });
      if (out.length >= LIST_MAX) break;
    }
    return out.slice(0, LIST_MAX);
  }

  return {
    get inFlight() { return flying.size; },
    peek: (key) => fresh(key)?.albums,
    warm(client, wanted) {
      let started = 0;
      for (const w of wanted) {
        if (started >= per) break;
        if (fresh(w.key) || flying.has(w.key)) continue;
        const p = find(client, w.key, w.albumUri).finally(() => flying.delete(w.key));
        flying.set(w.key, p);
        started++;
      }
      return started;
    },
    async idle() { while (flying.size) await Promise.all([...flying.values()]); },
  };
}

export interface CardAlbum extends OpenSearchResult { owned: boolean }
const NOT_LP: ReadonlySet<string> = new Set(["single", "ep", "samling"]);
export interface Card {
  nr: number;
  artist: string;
  /** When the first of her records by this artist went up. */
  at: string;
  /** Her records by this artist, wall order. */
  owned: string[];
  /** The set, hers first: catalogue order otherwise. Her own records only, while the catalogue is unknown. */
  set: CardAlbum[];
  /** Hers by this artist that are not LPs (Singel, EP, Samling): shown apart, never counted. */
  extras: CardAlbum[];
  /** null: the set is not known yet (or MA could not say). LPs only. */
  total: number | null;
  have: number;
  full: boolean;
}

/**
 * Her cards, from her wall and the kept sets, through her gate, judged now. Reads the store
 * and memory only. `want` is what is not kept yet, first card first, for `warm`.
 */
export function cardsFor(db: DatabaseSync, profile: Profile, sets: Pick<CardSets, "peek">): { cards: Card[]; want: { key: string; albumUri: string }[] } {
  const policy = policyFor(profile.gate, profile.explicitFilter);
  // What her wall draws (a number line, nothing blocked), in the order she pinned it.
  const shown = new Map(wireCrate(db, profile.id).slots.map((s) => [s.album.uri, s.album]));
  const rows = db.prepare(
    `SELECT uri, approved_at FROM approved WHERE profile_id = ? AND position IS NOT NULL AND withdrawn_at IS NULL ORDER BY position ASC`,
  ).all(profile.id) as { uri: string; approved_at: string }[];
  const pinned = new Set(shown.keys());

  const byKey = new Map<string, { artist: string; at: string; owned: OpenSearchResult[] }>();
  for (const r of rows) {
    const a = shown.get(r.uri);
    if (!a || !a.artist || a.artist === "—") continue;
    const key = artistKey(a.artist);
    const mine: OpenSearchResult = { uri: a.uri, artist: a.artist, title: a.title, year: a.year, cover: a.cover, pinned: true, kind: a.kind };
    const c = byKey.get(key);
    if (c) c.owned.push(mine); else byKey.set(key, { artist: a.artist, at: r.approved_at, owned: [mine] });
  }

  const cards: Card[] = [];
  const want: { key: string; albumUri: string }[] = [];
  let nr = 0;
  for (const [key, c] of byKey) {
    nr++;
    const list = sets.peek(key);
    if (list === undefined) want.push({ key, albumUri: c.owned[0].uri });
    // A set kept before 0.9.26 may still hold a soundtrack: it goes here too.
    const albums = list ? gateAlbums(db, profile.id, policy, list, pinned, LIST_MAX).filter((a) => !isSoundtrackTitle(a.title)) : [];
    const listKeys = new Set(albums.map((a) => titleKey(a.title)));
    const keyOf = (title: string) => anniversaryBase(titleKey(title), listKeys);
    const ownedKeys = new Map(c.owned.map((o) => [keyOf(o.title), o]));
    const ownedUris = new Set(c.owned.map((o) => o.uri));
    let set: CardAlbum[] = [];
    if (list) {
      // One per title, editions together (titleKey, and an anniversary number folded into the
      // bare title): her own copy stands in, it is the one on her wall; else the shortest
      // title, the original rather than a deluxe reissue.
      const byTitle = new Map<string, OpenSearchResult>();
      for (const a of albums) {
        const k = keyOf(a.title);
        const had = byTitle.get(k);
        if (!had || a.title.length < had.title.length) byTitle.set(k, a);
      }
      for (const [k, a] of byTitle) {
        const own = ownedUris.has(a.uri) ? c.owned.find((o) => o.uri === a.uri)! : ownedKeys.get(k);
        set.push(own ? { ...own, owned: true } : { ...a, owned: false });
      }
      set = set.slice(0, CARD_SET_MAX);
    }
    // Hers that are not LPs (a single, an EP, a compilation by their label) are not part of
    // the set: the card shows them apart, "Også i samlingen din", and they do not count.
    const extras: CardAlbum[] = c.owned.filter((o) => NOT_LP.has(o.kind!)).map((o) => ({ ...o, owned: true }));
    set = set.filter((s) => !(s.owned && NOT_LP.has(s.kind!)));
    // Hers that the list does not have (or that fell past the cap) are in her set all the same.
    for (const o of c.owned) {
      if (NOT_LP.has(o.kind!)) continue;
      if (set.some((s) => s.uri === o.uri || (s.owned && keyOf(s.title) === keyOf(o.title)))) continue;
      if (set.length >= CARD_SET_MAX) {
        const drop = set.map((s) => s.owned).lastIndexOf(false);
        if (drop < 0) continue;
        set.splice(drop, 1);
      }
      set.push({ ...o, owned: true });
    }
    set.sort((a, b) => Number(b.owned) - Number(a.owned));
    const have = set.filter((s) => s.owned).length;
    const total = list ? set.length : null;
    cards.push({ nr, artist: c.artist, at: c.at, owned: c.owned.map((o) => o.uri), set, extras, total, have, full: total !== null && total > 0 && have === total });
  }
  return { cards, want };
}
