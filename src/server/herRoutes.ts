/**
 * What she can do on her wall (Veggen) beyond playing and pinning: take a record down, step
 * back in a story, the sleep timer, her own shelves, sending a record to her brother's review
 * queue, the pop chart ("Topplista", chart.ts) and the playlists a
 * parent chose ("Spillelister", playlists.ts).
 *
 * Their own file, called from one line in app.ts, so the routes that defend the approval gate
 * stay where they were. The rule for every route here: **her home only**. A profile that does
 * not get Veggen (home.ts) is answered 403 before anything is read or changed, so none of this
 * is a new door on her brother's kiosk.
 *
 * As everywhere on her wall, a refusal is quiet: the page shows her nothing it was not asked
 * to say, and the device never asks her a question.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import { blockList } from "../store/blocks.ts";
import { crateAlphabetical, getAlbum, tracks, withdraw } from "../store/crate.ts";
import { getProfile, profileSettings, setProfileSettings, type Profile } from "../store/profiles.ts";
import { localDay } from "../store/stats.ts";
import { MAX_WALL_SHELVES, createWallShelf, placeOnShelf, removeWallShelf, renameWallShelf, shelfName, wallShelves } from "../store/wallShelves.ts";
import { config } from "./config.ts";
import { policyFor } from "./gate.ts";
import { requestAlbum } from "./manualAdd.ts";
import { albumArtist, artistAlbums, shownAlbum } from "./openSearch.ts";
import { chartPlaylist } from "../store/chart.ts";
import { chartFor, type ChartSource } from "./chart.ts";
import { wallPlaylists } from "../store/playlists.ts";
import { playlistRowsFor, type PlaylistSource } from "./playlists.ts";
import type { AlbumLookup } from "./albumLookup.ts";
import { CHART_LISTS, chartStates, chartUri } from "./chartLists.ts";
import { verdenEnabled, worldFor } from "./world.ts";
import { horLandetOn, lookUp, songsFor } from "./horLandet.ts";
import { handleSynge, isSyngeRoute } from "./synge.ts";
import { synthenEnabled } from "./synthen.ts";
import { cardsFor, type CardSets } from "./cards.ts";
import type { AlbumTracks } from "./albumTracks.ts";
import { kindOf } from "./albumKind.ts";
import { forgetFound, foundOnWall } from "../store/found.ts";
import { dropFromTop10, setTop10, top10 } from "../store/top10.ts";
import { newGamesOn } from "../store/newGames.ts";
import { pass, stamp } from "../store/pass.ts";
import { playedAt } from "../store/practice.ts";
import type { ListenShelves } from "./listenShelves.ts";
import { homeFor } from "./home.ts";
import { body, json } from "./http.ts";
import {
  FROM_STARTER, STARTER_PICK, dismissStarter, giftWaiting, markGiftOpened, markShopSeen, markStarterDone, onboarding, starterOffered,
} from "../store/onboarding.ts";
import { starterItems } from "./starter.ts";
import type { SleepRunner } from "./sleepRunner.ts";
import { handlePerler, isPerlerRoute } from "./perler.ts";
import { handleSongLists, isListRoute } from "./songLists.ts";

/** The routes of this file that are not already under a child prefix app.ts knows (`surfaceOf`). */
export const isHerRoute = (route: string): boolean =>
  route === "/api/unpin" || route === "/api/cards" || route === "/api/found" || route === "/api/top10" || route === "/api/chart" || route === "/api/playlists" || route === "/api/search/artist" || route === "/api/album-tracks" || route === "/api/send-to-brother" || route === "/api/wall-shelves" || route.startsWith("/api/wall-shelves/")
    || route === "/api/onboarding" || route === "/api/starter" || route === "/api/world" || route === "/api/kloden" || route === "/api/horlandet" || route === "/api/synthen" || isSyngeRoute(route) || isPerlerRoute(route) || isListRoute(route);

/** How many records she may send to her brother's review queue in a day. */
export const SENDS_PER_DAY = 3;
const SENT_KEY = "sentToBrother";

export interface HerCtx {
  db: DatabaseSync;
  req: IncomingMessage;
  res: ServerResponse;
  route: string;
  method: string;
  profile: Profile;
  /** Her speaker's id, or "" when none is chosen. */
  player: () => string;
  /** Her room's volume ceiling (ceiling.ts). */
  ceiling: () => number;
  /** Music Assistant, or null when it is not configured or will not answer. Never throws. */
  ma: () => Promise<(Pick<MassClient, "command" | "queue"> & Partial<Pick<MassClient, "player">>) | null>;
  /** The sleep timer's loop (sleepRunner.ts). */
  sleep: SleepRunner;
  /** The pop chart as Music Assistant last gave it (chart.ts): one list, kept for everyone. */
  chart: ChartSource;
  /** Her playlists as Music Assistant last gave them (playlists.ts), kept per playlist. */
  playlists: PlaylistSource;
  /** Verden rundt's chart lists as MA last gave them (world.ts): a source of their own, so a cold read of forty lists never holds up her shop. */
  world: PlaylistSource;
  /** Albums asked of MA by uri, kept and asked one at a time (albumLookup.ts). */
  albums: AlbumLookup;
  /** Samlekort's sets, kept per artist and asked through the albums' lane (cards.ts). */
  cards: CardSets;
  /** A shown record's songs for its page, kept a day and asked through the albums' lane (albumTracks.ts). */
  albumTracks: AlbumTracks;
  /** `/api/pin` for this profile (app.ts `pinRecord`): the starter pack pins through it. */
  pin: (uri: string, from: unknown) => { status: number; body: Record<string, unknown> };
}

const MINE = new Set([
  "POST /api/unpin", "GET /api/speaker/sleep", "POST /api/speaker/sleep", "POST /api/send-to-brother",
  "GET /api/wall-shelves", "POST /api/wall-shelves", "POST /api/wall-shelves/rename", "POST /api/wall-shelves/remove",
  "POST /api/wall-shelves/place", "GET /api/search/artist",
  "GET /api/chart", "GET /api/playlists", "GET /api/cards", "GET /api/found", "GET /api/top10", "POST /api/top10", "GET /api/album-tracks",
  "GET /api/onboarding", "POST /api/onboarding", "GET /api/starter", "POST /api/starter",
  "GET /api/world", "GET /api/kloden", "POST /api/kloden", "GET /api/horlandet", "GET /api/synthen",
]);

/** How long /api/world waits for lists being read before it answers with what it has. */
export const WORLD_WAIT_MS = 4000;
/** Each chart list's last make (chartLists.ts `at`) as /api/world last saw it, by playlist uri. */
const worldMade = new Map<string, string | null>();

/** true when the request was one of these routes and has been answered. */
export async function handleHer(c: HerCtx): Promise<boolean> {
  const { db, req, res, route, method, profile } = c;
  if (!MINE.has(`${method} ${route}`) && !isSyngeRoute(route) && !isPerlerRoute(route) && !isListRoute(route)) return false;
  /** Synge, the karaoke of both kiosks (synge.ts): its switch, the song's place, the recordings. */
  if (isSyngeRoute(route)) {
    await handleSynge({ db, req, res, route, method, profileId: profile.id, player: c.player, ma: c.ma });
    return true;
  }
  if (homeFor(profile) !== "veggen") { json(res, 403, { ok: false, error: "only on a wall" }); return true; }

  /** Perlekoden's shelf (perler.ts): the bead patterns she kept. */
  if (isPerlerRoute(route)) {
    await handlePerler({ db, req, res, route, method, profileId: profile.id });
    return true;
  }

  /** Her own lists of songs (songLists.ts). */
  if (isListRoute(route)) {
    await handleSongLists({ db, req, res, route, method, profileId: profile.id });
    return true;
  }

  /** Synthen, her instrument room (synthen.ts): whether a parent has it on. The rest is the page's. */
  if (route === "/api/synthen") {
    const on = synthenEnabled(db, profile.id);
    json(res, on ? 200 : 404, on ? { ok: true } : { ok: false, error: "Synthen is off" });
    return true;
  }

  /**
   * "Ta ned fra veggen": the store's withdraw, which the parent's /admin already uses for his
   * crate. Her position stays hers and her hearts stay on the songs, so hanging it up again
   * (`/api/pin`, which restores a withdrawn pin) gives back exactly the record she had. It
   * stays in "Hva spilte jeg?" and stays playable: taking a sleeve down is not a block.
   */
  if (route === "/api/unpin") {
    const uri = String((await body(req)).uri ?? "");
    if (!uri) { json(res, 400, { ok: false, error: "no album uri" }); return true; }
    const ok = withdraw(db, profile.id, uri);
    // Its story and its place in her top 10 go with it; hanging it up again starts afresh.
    if (ok) { forgetFound(db, profile.id, uri); dropFromTop10(db, profile.id, uri); }
    json(res, 200, { ok });
    return true;
  }

  /**
   * Samlekort (cards.ts): her cards from her wall and the kept sets, judged now. Never waits
   * for Music Assistant: what is not kept yet is started in the background (a few artists per
   * request, one command at a time) and counted in `pending`, and the page asks again.
   */
  if (route === "/api/cards") {
    const { cards, want } = cardsFor(db, profile, c.cards);
    const client = want.length && profile.search ? await c.ma() : null;
    if (client) c.cards.warm(client, want);
    json(res, 200, { cards, pending: client ? want.length : 0 });
    return true;
  }

  /** Where and when each record on her wall was found (store/found.ts): "Ny!" and its story. */
  if (route === "/api/found") {
    json(res, 200, { items: foundOnWall(db, profile.id) });
    return true;
  }

  /**
   * "Min topp 10" (store/top10.ts): her own chart. The page sends the list whole; it is kept
   * only if every record on it hangs on her wall, at most ten, each once.
   */
  if (route === "/api/top10") {
    if (method === "GET") { json(res, 200, { uris: top10(db, profile.id) }); return true; }
    const out = setTop10(db, profile.id, (await body(req)).uris);
    if (!out.ok) { json(res, 400, { ok: false, error: out.error, uris: top10(db, profile.id) }); return true; }
    json(res, 200, { ok: true, uris: out.uris });
    return true;
  }

  /**
   * Her first visit to Platebutikken (store/onboarding.ts): whether the shop's round is still
   * to be shown and whether the starter pack is on offer. From the store alone, never MA, so
   * the wall can ask on every load. `{ shop: "seen" }` marks the round shown (or skipped),
   * `{ starter: "later" }` is "Ikke nå" on the pack, `{ gift: "opened" }` is the present the
   * parent wrapped (`pb profile <id> --gift arm`) opened by her, once.
   */
  if (route === "/api/onboarding") {
    if (method === "POST") {
      const p = await body(req);
      if (p.shop === "seen") markShopSeen(db, profile.id);
      else if (p.starter === "later") dismissStarter(db, profile.id);
      else if (p.gift === "opened") markGiftOpened(db, profile.id);
      else { json(res, 400, { ok: false, error: "shop: seen, starter: later or gift: opened" }); return true; }
    }
    const o = onboarding(db, profile.id);
    json(res, 200, { ok: true, shopSeen: !!o.shopSeen, starter: starterOffered(o, crateAlphabetical(db, profile.id).length), gift: giftWaiting(o) });
    return true;
  }

  /**
   * The starter pack (starter.ts): GET is what it shows her and how many she picks; POST takes
   * them home, each through `/api/pin`'s own gate with the story "Startpakken". Only while it is
   * offered (409 after), only records it shows her now (403 for anything else), and exactly
   * `pick` of them, each once (400). Taken once, it is never offered again.
   */
  if (route === "/api/starter") {
    const deps = { ma: c.ma, albums: c.albums, chart: c.chart, playlists: c.playlists };
    const offered = () => starterOffered(onboarding(db, profile.id), crateAlphabetical(db, profile.id).length);
    if (method === "GET") {
      if (!offered()) { json(res, 200, { offer: false, pick: STARTER_PICK, items: [] }); return true; }
      const items = await starterItems(db, profile, deps);
      json(res, 200, { offer: items.length > 0, pick: Math.min(STARTER_PICK, items.length), items });
      return true;
    }
    const uris = (await body(req)).uris;
    if (!offered()) { json(res, 409, { ok: false, reason: "done" }); return true; }
    if (!Array.isArray(uris) || !uris.every((u) => typeof u === "string" && u) || new Set(uris).size !== uris.length) {
      json(res, 400, { ok: false, error: "uris: distinct album uris" });
      return true;
    }
    const items = await starterItems(db, profile, deps);
    const need = Math.min(STARTER_PICK, items.length);
    if (!need || uris.length !== need) { json(res, 400, { ok: false, error: `choose ${need}` }); return true; }
    const shown = new Set(items.map((a) => a.uri));
    if (!uris.every((u) => shown.has(u))) { json(res, 403, { ok: false, error: "not in the starter pack" }); return true; }
    const pinned: string[] = [];
    for (const u of uris as string[]) if (c.pin(u, FROM_STARTER).status === 200) pinned.push(u);
    if (pinned.length) markStarterDone(db, profile.id);
    json(res, 200, { ok: pinned.length === need, pinned });
    return true;
  }

  /**
   * "Send til lillebror": a record she thinks he would like, put in front of a parent. It is
   * the parent's own request (manualAdd.ts `requestAlbum`, which only ever calls `suggest()`)
   * made for the approval profile, so it lands in his review queue undecided and `approve()`
   * is still the only door into his crate. Only a record she may play herself can be sent,
   * and three a day: the queue is a person's ten seconds, not a mailbox.
   *
   * The count is kept in her settings under a key no route writes. The same record twice in a
   * day is one. Her brother is the default profile, and only while its gate is the approval
   * gate: with any other set-up there is nobody to send to.
   */
  if (route === "/api/send-to-brother") {
    const uri = String((await body(req)).uri ?? "");
    if (!uri) { json(res, 400, { ok: false, error: "no album uri" }); return true; }
    const brother = getProfile(db, config.profile.id);
    if (!brother || brother.gate !== "approval" || brother.id === profile.id) { json(res, 409, { ok: false, reason: "nobody" }); return true; }
    const album = getAlbum(db, uri);
    if (!policyFor(profile.gate, profile.explicitFilter).mayPlay(album, blockList(db))) {
      json(res, 403, { ok: false, error: "not allowed on this wall" });
      return true;
    }
    const today = localDay(new Date());
    const kept = profileSettings(db, profile.id)[SENT_KEY] as { day?: unknown; uris?: unknown } | undefined;
    const sent = kept?.day === today && Array.isArray(kept.uris) ? kept.uris.filter((u): u is string => typeof u === "string") : [];
    if (sent.includes(uri)) { json(res, 200, { ok: true }); return true; }
    if (sent.length >= SENDS_PER_DAY) { json(res, 429, { ok: false, reason: "cap" }); return true; }
    // requestAlbum asks MA for the number line and carries on without it; with MA away it gets none.
    const client = ((await c.ma()) ?? { albumTracks: async () => { throw new Error("Music Assistant is not reachable"); } }) as unknown as MassClient;
    const out = await requestAlbum(db, client, brother.id, album!, `Sendt fra ${profile.label}`);
    // "Already in his crate" is the one refusal left: she is told he has it, and it costs nothing.
    if (!out.ok) { json(res, 200, { ok: false, reason: "has" }); return true; }
    setProfileSettings(db, profile.id, { [SENT_KEY]: { day: today, uris: [...sent, uri] } });
    json(res, 200, { ok: true });
    return true;
  }

  /**
   * Enter on an artist in her search: that artist's albums, through the same gate as any
   * search result (openSearch.ts `artistAlbums`). Only for an artist this profile was shown;
   * empty, never an error, for anything else or when MA cannot say.
   */
  if (route === "/api/search/artist") {
    const q = new URL(req.url ?? "/", "http://localhost").searchParams;
    /*
     * `album=<uri>` instead: "Mer fra <artist>" on a record's page (any record she may see:
     * her wall, Topplista, a playlist row). The artist is taken from the album (openSearch.ts
     * `albumArtist`) and named in the answer, and then listed exactly as above.
     */
    const albumUri = q.get("album") ?? "";
    let uri = q.get("uri") ?? "";
    const client = profile.search && (uri || albumUri) ? await c.ma() : null;
    if (!client) { json(res, 200, { results: [] }); return true; }
    try {
      const policy = policyFor(profile.gate, profile.explicitFilter);
      let artist: { uri: string; name: string } | null = null;
      if (albumUri) {
        artist = await albumArtist(db, client, c.albums, profile.id, policy, albumUri);
        if (!artist) { json(res, 200, { artist: null, results: [] }); return true; }
        uri = artist.uri;
      }
      const pinned = new Set(crateAlphabetical(db, profile.id).map((a) => a.uri));
      const results = await artistAlbums(db, client, profile.id, policy, uri, pinned);
      json(res, 200, artist ? { artist, results } : { results });
    } catch (e) {
      console.error(`[search] artist: ${(e as Error).message}`);
      json(res, 200, { results: [] });
    }
    return true;
  }

  /**
   * A record's songs, for its page (albumTracks.ts): one on her wall from the store, one she was
   * shown through her gate (the shop, Topplista, a playlist row, a card, "Mer fra") from Music
   * Assistant, once a day. Anything else, or MA away: `tracks: null`, never an error. `kind`
   * is its label (albumKind.ts) with the number line known.
   */
  if (route === "/api/album-tracks") {
    const uri = new URL(req.url ?? "/", "http://localhost").searchParams.get("uri") ?? "";
    const stored = uri ? tracks(db, uri) : [];
    const pinned = uri && crateAlphabetical(db, profile.id).some((a) => a.uri === uri);
    if (pinned && stored.length) {
      json(res, 200, { tracks: stored.map((t) => ({ n: t.n, title: t.title, uri: t.uri ?? null })), kind: kindOf(uri, undefined, stored.length, getAlbum(db, uri)?.title) });
      return true;
    }
    const shown = uri && profile.search ? shownAlbum(profile.id, uri) : undefined;
    const client = shown && !blockList(db).isBlocked({ artist: shown.artist, title: shown.title }) ? await c.ma() : null;
    const list = client && shown ? await c.albumTracks.get(client, shown, profile.explicitFilter === "off") : null;
    json(res, 200, { tracks: list, kind: kindOf(uri, undefined, list?.length ?? null, shown?.title ?? getAlbum(db, uri)?.title) });
    return true;
  }

  /**
   * "Topplista · Pop" (chart.ts): the list as MA last gave it, and of it only what her explicit
   * filter and the block list let through, judged now. Each entry is remembered for her like
   * a search result, so she may play and pin what she was shown. Empty, never an error, when
   * there is no list or MA cannot say: the page then draws no row.
   */
  if (route === "/api/chart") {
    try {
      const list = await c.chart.list(c.ma, chartPlaylist(db, profile.id));
      const pinned = new Set(crateAlphabetical(db, profile.id).map((a) => a.uri));
      json(res, 200, { items: await chartFor(db, profile.id, policyFor(profile.gate, profile.explicitFilter), list, pinned) });
    } catch (e) {
      console.error(`[chart] ${(e as Error).message}`);
      json(res, 200, { items: [] });
    }
    return true;
  }

  /**
   * "Spillelister" (playlists.ts): each playlist a parent chose, as MA last gave it, and of it
   * only what her explicit filter and the block list let through, judged now. A row is its
   * albums, once each, in the playlist's order; what she is shown is remembered for her, so
   * she may play and pin exactly that. A playlist that failed is an empty row and the page
   * does not draw it; empty, never an error, when MA cannot say.
   */
  if (route === "/api/playlists") {
    try {
      const uris = wallPlaylists(db, profile.id);
      const lists = uris.length ? await c.playlists.lists(c.ma, uris) : [];
      const pinned = new Set(crateAlphabetical(db, profile.id).map((a) => a.uri));
      json(res, 200, { rows: await playlistRowsFor(db, profile.id, policyFor(profile.gate, profile.explicitFilter), uris, lists, pinned) });
    } catch (e) {
      console.error(`[playlists] ${(e as Error).message}`);
      json(res, 200, { rows: [] });
    }
    return true;
  }

  /**
   * Verden rundt (world.ts): per country, its records this week after her gate, the first ten,
   * west to east as CHART_LISTS has them (the page sorts by longitude). Countries under ten
   * records are left out. The lists are read in the background: the answer waits a few seconds
   * at most and then gives what is kept, and the page asks again later. A list made again since
   * it was read is read again. Empty, never an error.
   */
  if (route === "/api/world") {
    // Off until a parent turns it on (world.ts): her page then draws no door.
    if (!verdenEnabled(db, profile.id)) { json(res, 404, { ok: false, error: "Verden rundt is off" }); return true; }
    try {
      const states = chartStates(db);
      const made = CHART_LISTS.map((l) => ({ cc: l.cc, uri: chartUri(states[l.cc]), at: states[l.cc].at })).filter((x): x is { cc: string; uri: string; at: string | null } => !!x.uri);
      const again = made.filter((m) => worldMade.has(m.uri) && worldMade.get(m.uri) !== m.at).map((m) => m.uri);
      if (again.length) c.world.stale?.(again);
      for (const m of made) worldMade.set(m.uri, m.at);
      const uris = made.map((m) => m.uri);
      if (uris.length) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          c.world.lists(c.ma, uris).catch(() => []),
          new Promise((r) => { timer = setTimeout(r, WORLD_WAIT_MS); }),
        ]);
        clearTimeout(timer);
      }
      const kept = c.world.peek(uris);
      const pinned = new Set(crateAlphabetical(db, profile.id).map((a) => a.uri));
      const countries = await worldFor(db, profile.id, policyFor(profile.gate, profile.explicitFilter), made.map((m, i) => ({ cc: m.cc, list: kept[i] })), pinned);
      json(res, 200, { countries });
    } catch (e) {
      console.error(`[world] ${(e as Error).message}`);
      json(res, 200, { countries: [] });
    }
    return true;
  }

  /**
   * Her passport on the globe (store/pass.ts): the stamps she has, and some more. Stamps are only added.
   * 404 unless a parent has both Verden rundt and the countries on: the page then has the room as it was.
   */
  if (route === "/api/kloden") {
    if (!verdenEnabled(db, profile.id) || !newGamesOn(db, profile.id).includes("kloden")) { json(res, 404, { ok: false, error: "the countries are off" }); return true; }
    if (method === "GET") { json(res, 200, { stamps: pass(db, profile.id) }); return true; }
    const more = (await body(req)).stamps;
    const list = Array.isArray(more) ? (more as ({ id?: unknown; found?: unknown; ago?: unknown } | null)[]).filter((m) => !!m && typeof m === "object") : [];
    json(res, 200, { ok: true, stamps: stamp(db, profile.id, list.map((m) => ({ id: m!.id, found: m!.found, at: playedAt(m!.ago) }))) });
    return true;
  }

  /**
   * «Hør landet» (horLandet.ts): the songs she may hear. Their records are looked up in the background the first time: the answer waits a
   * few seconds at most and then gives those that are known, and the page asks again later. 404 unless a parent has it on.
   */
  if (route === "/api/horlandet") {
    if (!horLandetOn(db, profile.id)) { json(res, 404, { ok: false, error: "Hør landet is off" }); return true; }
    try {
      const client = await c.ma();
      if (client) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([lookUp(client, c.albums), new Promise((r) => { timer = setTimeout(r, WORLD_WAIT_MS); })]);
        clearTimeout(timer);
      }
      const pinned = new Set(crateAlphabetical(db, profile.id).map((a) => a.uri));
      json(res, 200, { songs: await songsFor(db, profile.id, policyFor(profile.gate, profile.explicitFilter), c.albums, pinned) });
    } catch (e) {
      console.error(`[hør landet] ${(e as Error).message}`);
      json(res, 200, { songs: [] });
    }
    return true;
  }

  /**
   * Her own shelves (store/wallShelves.ts): rows she names under her wall. Every answer carries
   * the shelves as they now are, so the page draws from one place. A name she typed is
   * validated here (`shelfName`) and escaped on the page; a record goes on a shelf only while
   * it hangs on her wall, so a shelf is never a second way to pin.
   */
  if (route.startsWith("/api/wall-shelves")) {
    const now = () => ({ shelves: wallShelves(db, profile.id), max: MAX_WALL_SHELVES });
    if (method === "GET") { json(res, 200, now()); return true; }
    const p = await body(req);
    if (route === "/api/wall-shelves") {
      const made = createWallShelf(db, profile.id, p.name);
      if (!made.ok) json(res, made.error === "full" ? 409 : 400, { ok: false, reason: made.error, ...now() });
      else json(res, 200, { ok: true, id: made.id, ...now() });
      return true;
    }
    const id = Number(p.id);
    if (route === "/api/wall-shelves/rename") {
      if (!shelfName(p.name)) { json(res, 400, { ok: false, reason: "name", ...now() }); return true; }
      json(res, 200, { ok: renameWallShelf(db, profile.id, id, p.name), ...now() });
      return true;
    }
    if (route === "/api/wall-shelves/remove") {
      json(res, 200, { ok: removeWallShelf(db, profile.id, id), ...now() });
      return true;
    }
    const shelf = p.shelf === null ? null : Number(p.shelf);
    json(res, 200, { ok: placeOnShelf(db, profile.id, String(p.uri ?? ""), shelf), ...now() });
    return true;
  }

  /**
   * The sleep timer, "Siste plate" (sleepRunner.ts): the moon on her now sheet, and M. The
   * page reads where the moon is and whether the wall should be dark; `on: true` makes what
   * plays the last record, `on: false` takes that back or wakes a sleeping wall.
   */
  if (route === "/api/speaker/sleep" && method === "GET") {
    json(res, 200, c.sleep.view(profile.id));
    return true;
  }
  if (route === "/api/speaker/sleep") {
    const on = (await body(req)).on;
    if (typeof on !== "boolean") { json(res, 400, { ok: false, error: "on must be a boolean" }); return true; }
    if (on) await c.sleep.start(profile.id); else await c.sleep.cancel(profile.id);
    json(res, 200, c.sleep.view(profile.id));
    return true;
  }
  return false;
}
