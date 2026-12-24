/**
 * The older child's home through the real routes: which page a kiosk gets, her search, her
 * listening shelves and her now-playing bar (docs/plans/2026-11-29-studio-and-sibling.md §2).
 *
 *   node --test src/server/
 *
 * The contract this file defends above all: **what her explicit filter hides, and anything
 * blocked, never leaves the server**. The fake Music Assistant below answers every search with
 * records from several providers — marked clean, marked explicit, marked null, and from a
 * provider with no explicit field at all — and the tests look at the raw response body, not at
 * a parsed and filtered view of it: a dropped record's title or uri anywhere in the bytes is a
 * failure. The filter is the parent's per profile (strict, marked — the default — or off).
 *
 * And the other side: the default profile (his) gets the crate page byte for byte, and a 403
 * with no results from search, before MA is asked anything.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Album, PlayerQueue } from "../ma/types.ts";
import type { NrkArt } from "./nrkArt.ts";

const pub = mkdtempSync(join(tmpdir(), "platebunken-her-"));
writeFileSync(join(pub, "index.html"), "<!doctype html><title>crate</title>");
writeFileSync(join(pub, "her.html"), "<!doctype html><title>veggen</title>");
test.after(() => rmSync(pub, { recursive: true, force: true }));
process.env.PUBLIC_DIR = pub;
delete process.env.MA_HOST;
process.env.NOTE_PIN = "246810";
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile, setExplicitFilter } = await import("../store/profiles.ts");
const { block } = await import("../store/blocks.ts");
const { addToShelf } = await import("../store/shelves.ts");
const { setProfileSettings } = await import("../store/profiles.ts");
const { createApp } = await import("./app.ts");
const { forgetSearches } = await import("./openSearch.ts");
const { config } = await import("./config.ts");
const { recordMachine, forgetMachines } = await import("./machine.ts");
const { forgetCommands } = await import("./kioskCommands.ts");

const KID = config.profile.id;
const SIS = "child_b";
/** Open gate, but without the switches: the crate page, and no search. */
const QUIET = "child_c";

const image = { type: "thumb", path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" };
const result = (n: number, explicit: boolean | null | undefined, extra: Partial<Album> = {}): Album => ({
  item_id: String(n), provider: "qobuz", uri: `qobuz://album/${n}`, name: `Title${n}x`, version: "",
  artists: [{ item_id: `a${n}`, name: `Artist${n}x` }],
  metadata: explicit === undefined ? { images: [image] } : { images: [image], explicit },
  ...extra,
});

/**
 * 1 clean, 2 explicit, 3 marked null, 4 from a provider with no explicit field at all, 5 clean
 * but blocked, 6 clean, 7 the same release as 2 from a provider that never marks anything.
 */
const CATALOGUE: Album[] = [
  result(1, false), result(2, true), result(3, null),
  result(4, undefined, { provider: "soundcloud", uri: "soundcloud://album/4" }),
  result(5, false), result(6, false),
  result(7, undefined, { provider: "ytmusic", uri: "ytmusic://album/7", name: "Title2x", artists: [{ item_id: "a2", name: "Artist2x" }] }),
];
const uriOf = (n: number) => CATALOGUE.find((a) => a.item_id === String(n))!.uri;
/** What leaves the server, per filter, in MA's order. */
const SHOWN = { marked: [1, 3, 4, 6], strict: [1, 6], off: [1, 2, 3, 4, 6] } as const; // 7 is 2 again: one copy per release
const DROPPED = [2, 5, 7];

interface FakeMa {
  calls: string[];
  announced?: Record<string, unknown>[];
  searchArgs: Record<string, unknown>[];
  queue?: PlayerQueue;
  /** Every players/cmd/* sent, with its arguments. */
  playerCmds?: { cmd: string; args: Record<string, unknown> }[];
  volume?: number | null;
}

function fakeMa(state: FakeMa, items: Record<string, unknown> = {}) {
  return async () => ({
    async command<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      state.calls.push(cmd);
      if (cmd === "music/search") {
        state.searchArgs.push(args);
        return (items[`search:${(args.media_types as string[] | undefined)?.[0]}`] ?? { albums: CATALOGUE }) as T;
      }
      if (cmd === "music/item_by_uri") {
        const it = items[String(args.uri)];
        if (!it) throw new Error("not found");
        return it as T;
      }
      if (cmd === "players/cmd/play_announcement") { (state.announced ??= []).push(args); return null as T; }
      if (cmd.startsWith("players/cmd/")) { (state.playerCmds ??= []).push({ cmd, args }); return null as T; }
      if (cmd === "music/podcasts/podcast_episodes") return (items[`episodes:${args.item_id}`] ?? []) as T;
      if (cmd.endsWith("/library_items")) {
        const lib = items[`library:${cmd.split("/")[1]}`];
        if (!lib) throw new Error(`unexpected ${cmd}`);
        return lib as T;
      }
      throw new Error(`unexpected ${cmd}`);
    },
    queue: (id: string) => (state.queue && state.queue.queue_id === id ? state.queue : undefined),
    player: (id: string) => (state.queue && state.queue.queue_id === id && state.volume !== undefined
      ? { player_id: id, volume_level: state.volume } as never : undefined),
  });
}

async function serve(t: { after: (fn: () => void) => void }, items: Record<string, unknown> = {}, deps: { nrk?: NrkArt; weather?: { get(): Promise<unknown> }; speech?: { configured: boolean; audioUrl(t: string, v?: unknown): Promise<string | null>; voices?(): Promise<unknown>; standard?: unknown }; light?: (db: import("node:sqlite").DatabaseSync) => unknown } = {}) {
  forgetSearches();
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  createProfile(db, { id: QUIET, label: "child C", gate: "open-with-review" });
  block(db, { kind: "artist", artist: "Artist5x", title: null, uri: null });
  const ma: FakeMa = { calls: [], searchArgs: [] };
  const server: Server = createServer(createApp(db, { ma: fakeMa(ma, items), ...deps, light: deps.light?.(db) } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, opts: { body?: unknown; profile?: string; cookie?: string; pin?: string | null; method?: string } = {}) => {
    const headers: Record<string, string> = {};
    // The parent's routes take the login (adminSession.ts); the header PIN stands in for it
    // unless a test says otherwise (pin: null sends none).
    const parent = path.startsWith("/api/review") || path === "/api/profiles";
    const pin = opts.pin !== undefined ? opts.pin : parent ? "246810" : null;
    if (pin !== null) headers["x-platebunken-pin"] = pin;
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    if (opts.profile) headers["x-platebunken-profile"] = opts.profile;
    if (opts.cookie) headers.cookie = opts.cookie;
    const r = await fetch(base + path, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await r.text();
    return { status: r.status, text, headers: r.headers, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
  };
  return { db, ma, call };
}

/* ── which page ───────────────────────────────────────────────────────── */

test("the default kiosk gets the crate page; her launch URL and her cookie get Veggen", async (t) => {
  const { call } = await serve(t);
  assert.match((await call("/")).text, /<title>crate<\/title>/);
  assert.match((await call("/index.html")).text, /<title>crate<\/title>/);
  assert.match((await call(`/?profile=${SIS}`)).text, /<title>veggen<\/title>/);
  assert.match((await call("/", { cookie: `pb_profile=${SIS}` })).text, /<title>veggen<\/title>/);
});

test("an open profile without both switches, and an unknown one, get the crate page", async (t) => {
  const { call } = await serve(t);
  assert.match((await call(`/?profile=${QUIET}`)).text, /<title>crate<\/title>/);
  assert.match((await call("/?profile=nobody")).text, /<title>crate<\/title>/);
});

/* ── search ───────────────────────────────────────────────────────────── */

test("her search (marked, the default): only what no provider marked explicit, and nothing blocked", async (t) => {
  const { call } = await serve(t);
  const r = await call("/api/search?q=artist", { profile: SIS });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.results.map((x: { uri: string }) => x.uri), SHOWN.marked.map(uriOf));
  for (const n of DROPPED) {
    assert.ok(!r.text.includes(`${uriOf(n)}"`), `album ${n}'s uri is not in the bytes`);
    assert.ok(!r.text.includes(`Artist${n}x`), `album ${n}'s artist is not in the bytes`);
  }
  assert.ok(!r.text.includes("Title2x"), "an explicit release is dropped in every provider's copy");
  assert.ok(!/explicit/i.test(r.text), "nothing on the wire even mentions it");
});

test("marked: a provider with no explicit field is visible", async (t) => {
  const { call } = await serve(t);
  const r = (await call("/api/search?q=artist", { profile: SIS })).json.results;
  assert.ok(r.some((x: { uri: string }) => x.uri === "soundcloud://album/4"));
});

test("strict: only records marked clean; a provider with no explicit field is invisible", async (t) => {
  const { db, call } = await serve(t);
  setExplicitFilter(db, SIS, "strict");
  const r = await call("/api/search?q=artist", { profile: SIS });
  assert.deepEqual(r.json.results.map((x: { uri: string }) => x.uri), SHOWN.strict.map(uriOf));
  for (const n of [2, 3, 4, 5, 7]) assert.ok(!r.text.includes(`Artist${n}x`), `album ${n} is not in the bytes`);
});

test("off: no explicit filtering, but the block list still applies", async (t) => {
  const { db, call } = await serve(t);
  setExplicitFilter(db, SIS, "off");
  const r = await call("/api/search?q=artist", { profile: SIS });
  assert.deepEqual(r.json.results.map((x: { uri: string }) => x.uri), SHOWN.off.map(uriOf));
  assert.ok(!r.text.includes("Artist5x"), "blocked, in every mode");
});

test("the search asks every provider: no providers list, no library_only", async (t) => {
  const { ma, call } = await serve(t);
  await call("/api/search?q=artist", { profile: SIS });
  assert.deepEqual(ma.searchArgs.map((a) => Object.keys(a).sort()), [["limit", "media_types", "search_query"]]);
});

test("search for the default profile is a 403 with no results, and MA is never asked", async (t) => {
  const { ma, call } = await serve(t);
  const r = await call("/api/search?q=artist");
  assert.equal(r.status, 403);
  assert.deepEqual(r.json, { results: [] });
  assert.equal((await call("/api/search?q=artist", { profile: QUIET })).status, 403, "search switch off");
  assert.deepEqual(ma.calls, []);
});

test("a dropped search result cannot be pinned or played by uri either", async (t) => {
  const { db, call } = await serve(t);
  await call("/api/search?q=artist", { profile: SIS });
  for (const n of DROPPED) {
    const uri = uriOf(n);
    assert.equal((await call("/api/pin", { profile: SIS, body: { uri } })).status, 403);
    assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri } })).status, 403);
    assert.equal(crateStore.getAlbum(db, uri), null, "never even written down");
  }
});

test("a clean result she saw can be pinned with the existing /api/pin, and lands on her wall", async (t) => {
  const { db, call } = await serve(t);
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/1" } })).status, 403, "unseen: unknown");
  await call("/api/search?q=artist", { profile: SIS });
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/1" } })).json.ok, true);
  crateStore.setTracks(db, "qobuz://album/1", [{ n: 1, title: "One" }]);
  const wall = (await call("/api/crate", { profile: SIS })).json;
  assert.deepEqual(wall.slots.map((s: { album: { uri: string } }) => s.album.uri), ["qobuz://album/1"]);
  const again = (await call("/api/search?q=artist", { profile: SIS })).json.results;
  assert.equal(again.find((x: { uri: string }) => x.uri === "qobuz://album/1").pinned, true);
});

test("searching writes nothing to the store, so his curation still sees those records as new", async (t) => {
  const { db, call } = await serve(t);
  await call("/api/search?q=artist", { profile: SIS });
  assert.deepEqual(crateStore.knownReleases(db), []);
});

test("a result remembered for her is not admitted for another profile", async (t) => {
  const { db, call } = await serve(t);
  await call("/api/search?q=artist", { profile: SIS });
  assert.equal((await call("/api/pin", { profile: QUIET, body: { uri: "qobuz://album/1" } })).status, 403);
  assert.equal(crateStore.getAlbum(db, "qobuz://album/1"), null);
});

/* ── listening shelves ────────────────────────────────────────────────── */

const RADIO = "radiobrowser://radio/p1";
const POD = "podcastfeed://podcast/sn";
const BOOK = "audiobookshelf://audiobook/b1";
const ITEMS = {
  [RADIO]: { item_id: "p1", provider: "radiobrowser", uri: RADIO, name: "Station One", metadata: { images: [image] } },
  [POD]: { item_id: "sn", provider: "podcastfeed", uri: POD, name: "A Podcast", publisher: "A Publisher", metadata: {} },
  "episodes:sn": [
    { item_id: "e2", provider: "podcastfeed", uri: "podcastfeed://podcast_episode/e2", name: "Done", fully_played: true, duration: 600 },
    { item_id: "e1", provider: "podcastfeed", uri: "podcastfeed://podcast_episode/e1", name: "Halfway", resume_position_ms: 120_000, duration: 600 },
  ],
  [BOOK]: { item_id: "b1", provider: "audiobookshelf", uri: BOOK, name: "A Book", authors: ["An Author"], resume_position_ms: 3_600_000, duration: 7200 },
};

test("no shelves chosen: empty lists, MA not asked, nothing that looks like an error", async (t) => {
  const { ma, call } = await serve(t, ITEMS);
  const r = await call("/api/listen-shelves", { profile: SIS });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { radio: [], podcast: [], audiobook: [] });
  assert.deepEqual(ma.calls, []);
});

test("chosen shelves come back as MA describes them; a uri MA does not know is left out", async (t) => {
  const { db, call } = await serve(t, ITEMS);
  addToShelf(db, SIS, "radio", RADIO);
  addToShelf(db, SIS, "radio", "radiobrowser://radio/gone");
  addToShelf(db, SIS, "podcast", POD);
  addToShelf(db, SIS, "audiobook", BOOK);
  const r = (await call("/api/listen-shelves", { profile: SIS })).json;
  assert.deepEqual(r.radio.map((x: { title: string }) => x.title), ["Station One"]);
  assert.equal(r.podcast[0].uri, "podcastfeed://podcast_episode/e1", "the episode she is part-way through");
  assert.equal(r.podcast[0].position, 120);
  assert.equal(r.audiobook[0].position, 3600);
  assert.equal(r.audiobook[0].sub, "An Author");
});

test("the default profile never gets shelves, even with uris stored under it", async (t) => {
  const { db, ma, call } = await serve(t, ITEMS);
  setProfileSettings(db, SIS, {});
  // Written past the CLI's refusal, to prove the route does not depend on it.
  db.prepare(`INSERT INTO profile_setting (profile_id, key, value, updated_at) VALUES (?, ?, ?, ?)`)
    .run(KID, "listenShelf.radio", JSON.stringify([RADIO]), new Date().toISOString());
  assert.deepEqual((await call("/api/listen-shelves")).json, { radio: [], podcast: [], audiobook: [] });
  assert.deepEqual(ma.calls, []);
});

test("she can start what a parent put on a shelf, and nothing else that is not an album", async (t) => {
  const { db, call } = await serve(t, ITEMS);
  addToShelf(db, SIS, "radio", RADIO);
  addToShelf(db, SIS, "podcast", POD);
  await call("/api/listen-shelves", { profile: SIS });
  // Past the gate means the speaker check is next: no player is configured, so 503 — not 403.
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: RADIO } })).status, 503);
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "podcastfeed://podcast_episode/e1" } })).status, 503);
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "radiobrowser://radio/other" } })).status, 403);
});

test("after a restart an episode still plays: the shelves are resolved before refusing, not only when her page asks", async (t) => {
  // The episodes are kept in memory. A fresh server has none until /api/listen-shelves is
  // asked, and her page, already open, does not ask again for minutes: every press was a 403.
  const { db, ma, call } = await serve(t, ITEMS);
  addToShelf(db, SIS, "podcast", POD);
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "podcastfeed://podcast_episode/e1" } })).status, 503, "past the gate: no speaker is next");
  assert.ok(ma.calls.includes("music/podcasts/podcast_episodes"), "Music Assistant was asked for the shelf");
  const asked = ma.calls.length;
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "podcastfeed://podcast_episode/other" } })).status, 403, "an episode the shelf never offered");
  assert.equal(ma.calls.length, asked, "and the answer came from what was just resolved");
});

test("with no podcast shelf, a uri that is not hers is refused without asking Music Assistant", async (t) => {
  const { db, ma, call } = await serve(t, ITEMS);
  addToShelf(db, SIS, "radio", RADIO);
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "podcastfeed://podcast_episode/e1" } })).status, 403);
  assert.deepEqual(ma.calls, []);
});

/* ── what wakes her (PUT /api/alarm/choice) goes through the same gate as her play button ── */

test("her alarm takes a record or a station she may play, and refuses anything else, storing nothing", async (t) => {
  const { db, call } = await serve(t, ITEMS);
  addToShelf(db, SIS, "radio", RADIO);
  await call("/api/search?q=x", { profile: SIS });   // she has seen the catalogue: 1 clean, 2 explicit, 5 blocked
  const choose = (source: string | null) => call("/api/alarm/choice", { method: "PUT", profile: SIS, body: { source } });
  const stored = async () => (await call("/api/alarm", { profile: SIS })).json.choice.source;

  assert.equal((await choose(uriOf(1))).json.choice.source, uriOf(1), "a clean record");
  assert.equal((await choose(RADIO)).json.choice.source, RADIO, "a station on her shelf");
  for (const [uri, why] of [[uriOf(2), "marked explicit"], [uriOf(5), "blocked"], ["radiobrowser://radio/other", "not on her shelf"], ["qobuz://album/999", "never seen"]] as const) {
    const r = await choose(uri);
    assert.equal(r.status, 403, why);
    assert.equal(r.json.ok, false);
    assert.equal(await stored(), RADIO, `${why}: what she had chosen is still there`);
  }
  // The other half of a refused patch is not stored either.
  assert.equal((await call("/api/alarm/choice", { method: "PUT", profile: SIS, body: { wake: "lys", source: uriOf(2) } })).status, 403);
  assert.equal((await call("/api/alarm", { profile: SIS })).json.choice.wake, "begge");
  assert.equal((await choose(null)).json.choice.source, null, "back to the greeting");
  assert.equal((await call("/api/alarm/choice", { method: "PUT", profile: SIS, body: { wake: "lyd" } })).json.choice.wake, "lyd", "a patch without a source is not judged");
});

/* ── now playing ──────────────────────────────────────────────────────── */

test("now playing is idle without a speaker, and reads her own speaker's queue", async (t) => {
  const { db, ma, call } = await serve(t);
  assert.equal((await call("/api/speaker/now", { profile: SIS })).json.state, "idle");
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  ma.queue = {
    queue_id: "her-speaker", display_name: "", active: true, available: true, items: 3, state: "paused",
    current_index: 0, index_in_buffer: 0, elapsed_time: 42, elapsed_time_last_updated: 0,
    current_item: { queue_item_id: "q", name: "x", media_item: {
      item_id: "t", uri: "qobuz://track/1", name: "Song", track_number: 2, duration: 200, metadata: {},
      album: { item_id: "1", name: "Record", uri: "qobuz://album/1" }, artists: [{ item_id: "a", name: "Singer" }],
    } },
    next_item: null, flow_mode: false, shuffle_enabled: false, repeat_mode: "off",
  };
  const now = (await call("/api/speaker/now", { profile: SIS })).json;
  assert.equal(now.state, "paused");
  assert.equal(now.title, "Song");
  assert.equal(now.sub, "Singer · Record");
  assert.equal(now.uri, "qobuz://album/1");
  assert.equal(now.elapsed, 42, "paused: the snapshot does not advance");
});

/* ── what plays, for the parent: /api/review/now ─────────────────────── */

const herQueue = (state: "playing" | "paused"): PlayerQueue => ({
  queue_id: "her-speaker", display_name: "", active: true, available: true, items: 3, state,
  current_index: 0, index_in_buffer: 0, elapsed_time: 10, elapsed_time_last_updated: 0,
  current_item: { queue_item_id: "q", name: "x", media_item: {
    item_id: "t", uri: "qobuz://track/1", name: "Song", track_number: 2, duration: 200, metadata: {},
    album: { item_id: "1", name: "Record", uri: "qobuz://album/1" }, artists: [{ item_id: "a", name: "Singer" }],
  } },
  next_item: null, flow_mode: false, shuffle_enabled: false, repeat_mode: "off",
});

/* ── NRK's own pictures for NRK's stations (nrkArt.ts) ───────────────── */

const NRK_P3 = "radiobrowser://radio/nrkp3";
const NRK_ITEMS = {
  ...ITEMS,
  [NRK_P3]: { item_id: "nrkp3", provider: "radiobrowser", uri: NRK_P3, name: "NRK P3", metadata: { images: [{ ...image, proxy_id: "fav" }] } },
};
const PIC = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
/** NRK's pictures without NRK: a kept P3 and nothing else. */
const fakeNrk: NrkArt = {
  brandFor: async (title) => (title === "NRK P3" ? { art: "/nrkart/p3?v=abc", name: "P3" } : null),
  peek: (title) => (title === "NRK P3" ? { art: "/nrkart/p3?v=abc", name: "P3" } : null),
  image: (id) => (id === "p3" ? { bytes: PIC, type: "image/jpeg", v: "abc" } : null),
};

test("an NRK station on her shelf carries NRK's picture beside MA's; any other station is as MA gives it", async (t) => {
  const { db, call } = await serve(t, NRK_ITEMS, { nrk: fakeNrk });
  addToShelf(db, SIS, "radio", NRK_P3);
  addToShelf(db, SIS, "radio", RADIO);
  const r = (await call("/api/listen-shelves", { profile: SIS })).json;
  assert.deepEqual(r.radio[0].brand, { art: "/nrkart/p3?v=abc", name: "P3" });
  assert.match(r.radio[0].cover.sm, /imageproxy\/fav/, "MA's cover is left as it is");
  assert.equal(r.radio[1].brand, undefined);

  const pic = await call("/nrkart/p3?v=abc");
  assert.equal(pic.status, 200);
  assert.equal(pic.headers.get("content-type"), "image/jpeg");
  assert.match(pic.headers.get("cache-control")!, /immutable/);
  assert.equal((await call("/nrkart/p2")).status, 404);
});

test("without NRK's pictures (a server made without them), the shelf is exactly MA's", async (t) => {
  const { db, call } = await serve(t, NRK_ITEMS);
  addToShelf(db, SIS, "radio", NRK_P3);
  const r = (await call("/api/listen-shelves", { profile: SIS })).json;
  assert.equal(r.radio[0].brand, undefined);
  assert.equal((await call("/nrkart/p3")).status, 404);
});

test("now playing: an NRK station carries its kept picture; a track never does", async (t) => {
  const { db, ma, call } = await serve(t, {}, { nrk: fakeNrk });
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  ma.queue = {
    ...herQueue("playing"),
    current_item: { queue_item_id: "q", name: "x", media_item: { item_id: "nrkp3", provider: "radiobrowser", uri: NRK_P3, name: "NRK P3", metadata: {} } as never },
  };
  const now = (await call("/api/speaker/now", { profile: SIS })).json;
  assert.equal(now.uri, NRK_P3);
  assert.deepEqual(now.brand, { art: "/nrkart/p3?v=abc", name: "P3" });
  ma.queue = herQueue("playing");
  assert.equal((await call("/api/speaker/now", { profile: SIS })).json.brand, undefined);
});

test("/api/review/now: idle and untouched without a speaker; her own speaker's track and volume with one", async (t) => {
  const { db, ma, call } = await serve(t);
  const none = (await call(`/api/review/now?profile=${SIS}`)).json;
  assert.equal(none.now.state, "idle");
  assert.equal(none.speaker, null);
  assert.equal(none.volume, null);
  const refused = (await call(`/api/review/now?profile=${SIS}`, { body: { action: "pause" } })).json;
  assert.equal(refused.ok, false);
  assert.equal(ma.playerCmds, undefined, "no speaker: MA is told nothing");

  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  ma.queue = herQueue("playing");
  ma.volume = 12;
  const now = (await call(`/api/review/now?profile=${SIS}`)).json;
  assert.equal(now.now.state, "playing");
  assert.equal(now.now.title, "Song");
  assert.equal(now.speaker, "her-speaker", "no name chosen: the id");
  assert.equal(now.reachable, true);
  assert.equal(now.volume, 12);
  assert.equal(now.ceiling, config.volume.ceiling);
});

test("/api/review/now: pause and resume go to her speaker only, and resume never toggles a playing queue", async (t) => {
  const { db, ma, call } = await serve(t);
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  ma.queue = herQueue("playing");
  assert.equal((await call(`/api/review/now?profile=${SIS}`, { body: { action: "pause" } })).json.ok, true);
  assert.deepEqual(ma.playerCmds, [{ cmd: "players/cmd/pause", args: { player_id: "her-speaker" } }]);

  // Still playing (a stale phone, a second tap): nothing is sent, so the toggle cannot pause it.
  const again = (await call(`/api/review/now?profile=${SIS}`, { body: { action: "resume" } })).json;
  assert.equal(again.ok, true);
  assert.equal(ma.playerCmds!.length, 1);

  ma.queue = herQueue("paused");
  assert.equal((await call(`/api/review/now?profile=${SIS}`, { body: { action: "resume" } })).json.ok, true);
  assert.deepEqual(ma.playerCmds![1], { cmd: "players/cmd/play_pause", args: { player_id: "her-speaker" } });

  // Paused for more than 30 s: Music Assistant has stopped the queue but kept the song.
  ma.queue = { ...herQueue("paused"), state: "idle", elapsed_time_last_updated: Date.now() / 1000 - 60 };
  assert.equal((await call(`/api/review/now?profile=${SIS}`)).json.now.state, "paused", "Fortsett is offered");
  assert.equal((await call(`/api/review/now?profile=${SIS}`, { body: { action: "resume" } })).json.unchanged, undefined);
  assert.equal(ma.playerCmds!.length, 3, "and it is sent");
});

test("/api/review/now: volume is a step out of steps, under the ceiling, and nonsense is refused", async (t) => {
  const { db, ma, call } = await serve(t);
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  ma.queue = herQueue("playing");
  const top = (await call(`/api/review/now?profile=${SIS}`, { body: { action: "volume", step: 99, steps: 7 } })).json;
  assert.equal(top.ok, true);
  assert.equal(top.level, config.volume.ceiling, "past the top is the ceiling, never more");
  assert.deepEqual(ma.playerCmds, [{ cmd: "players/cmd/volume_set", args: { player_id: "her-speaker", volume_level: config.volume.ceiling } }]);
  assert.equal((await call(`/api/review/now?profile=${SIS}`, { body: { action: "volume", step: 3 } })).status, 400);
  assert.equal((await call(`/api/review/now?profile=${SIS}`, { body: { action: "stop" } })).status, 400);
  assert.equal(ma.playerCmds!.length, 1, "refused: nothing sent");
});

test("now playing carries the speaker's own level and her ceiling, which her volume bar is drawn from", async (t) => {
  const { db, ma, call } = await serve(t);
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  ma.queue = herQueue("playing");
  ma.volume = 12;
  const loud = (await call("/api/speaker/now", { profile: SIS })).json;
  assert.deepEqual([loud.state, loud.volume, loud.ceiling], ["playing", 12, config.volume.ceiling]);
  ma.queue = { ...herQueue("playing"), current_item: null };
  const quiet = (await call("/api/speaker/now", { profile: SIS })).json;
  assert.deepEqual([quiet.state, quiet.volume], ["idle", 12], "also with nothing on");
});

/* ── commands for a kiosk laptop: /api/review/kiosk-command → /api/device/command ── */

test("a kiosk command is queued from /admin, taken once by that laptop, and shown as taken", async (t) => {
  const { call } = await serve(t);
  forgetMachines(); forgetCommands();
  t.after(() => { forgetMachines(); forgetCommands(); });
  const pin = "246810";
  assert.equal((await call("/api/review/kiosk-command", { body: { kiosk: "kiosk-9", command: "reboot" }, pin })).status, 400, "never reported: nothing queued");
  recordMachine({ battery: null, system: { uptimeSec: 1 } } as never, Date.now(), { id: "kiosk-1", profile: null });
  // Anything on the LAN can reach this route: without NOTE_PIN, nothing is queued.
  assert.equal((await call("/api/review/kiosk-command", { body: { kiosk: "kiosk-1", command: "reboot" }, pin: null })).status, 401);
  assert.equal((await call("/api/review/kiosk-command", { body: { kiosk: "kiosk-1", command: "reboot" }, pin: "000000" })).status, 401);
  assert.deepEqual((await call("/api/device/command?kiosk=kiosk-1")).json, { command: null }, "refused: nothing to take");
  assert.equal((await call("/api/review/kiosk-command", { body: { kiosk: "kiosk-1", command: "shutdown -h" }, pin })).status, 400);
  const q = (await call("/api/review/kiosk-command", { body: { kiosk: "kiosk-1", command: "restart" }, pin })).json;
  assert.equal(q.ok, true);
  assert.equal((await call("/api/device/report", { pin })).json.machines[0].command.state, "waiting");
  assert.deepEqual((await call("/api/device/command?kiosk=kiosk-2")).json, { command: null });
  assert.deepEqual((await call("/api/device/command?kiosk=kiosk-1")).json, { id: q.id, command: "restart" });
  assert.deepEqual((await call("/api/device/command?kiosk=kiosk-1")).json, { command: null }, "one-shot");
  assert.equal((await call("/api/device/report", { pin })).json.machines[0].command.state, "taken");
  assert.equal((await call("/api/review/kiosk-command", { body: { kiosk: "kiosk-1", cancel: q.id } })).json.ok, false, "too late for Angre");
  assert.equal((await call("/api/device/command?kiosk=../x")).status, 400);
});

/* ── Oppsett from the phone: /api/settings?profile= ────────────────── */

test("/admin's Oppsett: each kiosk gets its own themes and settings; the studio and the ceiling stay his and the server's", async (t) => {
  const { call } = await serve(t);
  const his = (await call("/api/settings")).json, hers = (await call(`/api/settings?profile=${SIS}`)).json;
  assert.equal(his.themes[0].id, "natt");
  assert.equal(hers.themes[0].id, "puss");
  assert.equal(his.studioAvailable, true);
  assert.equal(hers.studioAvailable, false, "the record guard acts on his speaker only");
  const set = (await call(`/api/settings?profile=${SIS}`, { method: "PUT", body: { theme: "indigo", volumeCeiling: 100 } })).json;
  assert.equal(set.theme, "indigo");
  assert.equal(set.volumeCeiling, config.volume.ceiling, "never written from a phone");
  assert.equal((await call("/api/settings")).json.theme, his.theme, "his theme untouched");
});

/* ── the parent's login (adminSession.ts) ───────────────────────────────── */

test("/admin's login: NOTE_PIN once sets a cookie, and every parent route then takes the phone as it is", async (t) => {
  const { call } = await serve(t);
  assert.equal((await call("/api/review", { pin: null })).status, 401, "nothing from /admin without the login");
  assert.equal((await call("/api/profiles", { pin: null })).status, 401);
  assert.equal((await call("/api/review/session", { pin: null })).json.ok, false);
  assert.equal((await call("/api/review/login", { body: { pin: "000000" }, pin: null })).status, 401);
  const login = await call("/api/review/login", { body: { pin: "246810" }, pin: null });
  assert.equal(login.status, 200);
  const set = login.headers.get("set-cookie")!;
  assert.match(set, /^pb_admin=[0-9]+\.[A-Za-z0-9_-]+; Path=\/; Max-Age=\d+; HttpOnly; SameSite=Strict$/, "not Secure over plain http");
  const cookie = set.split(";")[0];
  assert.equal((await call("/api/review/session", { cookie, pin: null })).json.ok, true);
  assert.equal((await call("/api/review", { cookie, pin: null })).status, 200);
  assert.equal((await call(`/api/review/chat/send?profile=${SIS}`, { cookie, pin: null, body: { text: "Hei" } })).status, 200, "a message, no PIN asked");
  const forged = cookie.replace(/.$/, (c) => (c === "A" ? "B" : "A"));
  assert.equal((await call("/api/review", { cookie: forged, pin: null })).status, 401, "a changed cookie is no login");
  const out = await call("/api/review/logout", { body: {}, cookie, pin: null });
  assert.match(out.headers.get("set-cookie")!, /^pb_admin=; .*Max-Age=0/);
});

test("a phone polling without its login never locks the parent out of logging in", async (t) => {
  const { call } = await serve(t);
  for (let i = 0; i < 12; i++) assert.equal((await call("/api/review/now", { pin: null })).status, 401);
  assert.equal((await call("/api/review/login", { body: { pin: "246810" }, pin: null })).status, 200);
});

/* ── /metrics for the infra repo's Prometheus ──────────────────────────── */

test("/metrics: the review queue and its flagged records as counts, and nothing that names a record", async (t) => {
  const { db, call } = await serve(t);
  const before = (await call("/metrics")).text;
  assert.match(before, /^platebunken_up 1$/m);
  assert.match(before, /^platebunken_build_info\{version="[0-9.]+"\} 1$/m);
  assert.match(before, /^platebunken_review_queue 0$/m);
  assert.match(before, /^platebunken_review_flagged 0$/m);
  for (const n of [1, 2, 3]) {
    crateStore.upsertAlbum(db, crateStore.fromMassAlbum(result(n, false)));
    crateStore.suggest(db, uriOf(n), "seed");
  }
  crateStore.addFlag(db, uriOf(2), "explicit", "test");
  crateStore.addFlag(db, uriOf(2), "unknown", "test");
  const after = (await call("/metrics")).text;
  assert.match(after, /^platebunken_review_queue 3$/m);
  assert.match(after, /^platebunken_review_flagged 1$/m, "a record with two flags counts once");
  assert.doesNotMatch(after, /Title|Artist|qobuz/);
});

/* ── her weather (weather.ts) ─────────────────────────────────────────── */

test("her wall gets the weather; his crate never asks HA anything", async (t) => {
  let asked = 0;
  const w = { kind: "sol", word: "Sol", temp: 3, high: 5, low: -1, precip: 0, wind: 2, later: null };
  const { call } = await serve(t, {}, { weather: { get: async () => { asked++; return w; } } });
  assert.deepEqual((await call("/api/weather", { profile: SIS })).json, w);
  assert.equal(asked, 1);
  const his = await call("/api/weather");
  assert.equal(his.status, 200);
  assert.equal(his.json, null);
  assert.equal(asked, 1, "the default profile does not reach HA");
});

test("no weather configured is a quiet null, not an error", async (t) => {
  const { call } = await serve(t, {}, { weather: { get: async () => null } });
  const r = await call("/api/weather", { profile: SIS });
  assert.equal(r.status, 200);
  assert.equal(r.json, null);
});

/* ── her songs and her history (plan §7a) ─────────────────────────────── */

test("a heart on a song from her wall comes back on the wall; a record not on it cannot be hearted", async (t) => {
  const { db, call } = await serve(t);
  await call("/api/search?q=artist", { profile: SIS });
  await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/1" } });
  crateStore.setTracks(db, "qobuz://album/1", [{ n: 1, title: "One" }, { n: 2, title: "Two" }]);
  assert.equal((await call("/api/favourite", { profile: SIS, body: { uri: "qobuz://album/1", track: 2, on: true } })).json.ok, true);
  const tracks = (await call("/api/crate", { profile: SIS })).json.slots[0].album.tracks;
  assert.deepEqual(tracks.map((x: { favouriteManual: boolean }) => x.favouriteManual), [false, true]);
  assert.equal((await call("/api/favourite", { profile: SIS, body: { uri: "qobuz://album/6", track: 1, on: true } })).json.ok, false);
  assert.equal(crateStore.manualFavourites(db, KID).size, 0, "his likes are untouched");
});

test("her history: what she heard, with covers; his crate gets nothing", async (t) => {
  const { db, call } = await serve(t);
  const { recordListen } = await import("../store/stats.ts");
  await call("/api/search?q=artist", { profile: SIS });
  await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/1" } });
  crateStore.setTracks(db, "qobuz://album/1", [{ n: 1, title: "One", uri: "qobuz://track/11" }]);
  const l = { albumUri: "qobuz://album/1", trackUri: null, trackNumber: 1, startedAt: new Date(), heardSec: 90, durationSec: 120, completed: false, deliberate: true };
  recordListen(db, SIS, l);
  recordListen(db, KID, l);
  const her = (await call("/api/history", { profile: SIS })).json;
  assert.equal(her.items.length, 1);
  assert.equal(her.items[0].title, "One");
  assert.equal(her.items[0].uri, "qobuz://track/11");
  assert.match(her.items[0].cover.sm, /imageproxy/);
  assert.equal("coverProxyId" in her.items[0], false);
  assert.deepEqual((await call("/api/history")).json, { items: [] });
});

/* ── lyrics (lyrics.ts) ─────────────────────────────────────────────── */

test("lyrics: what plays on her speaker, from the queue's track; nothing when idle or for his crate", async (t) => {
  const { db, ma, call } = await serve(t);
  assert.equal((await call("/api/lyrics", { profile: SIS })).json, null, "no speaker: none");
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  ma.queue = {
    queue_id: "her-speaker", display_name: "", active: true, available: true, items: 1, state: "playing",
    current_index: 0, index_in_buffer: 0, elapsed_time: 3, elapsed_time_last_updated: 0,
    current_item: { queue_item_id: "q", name: "x", media_item: {
      item_id: "t", uri: "qobuz://track/1", name: "Song", track_number: 1, duration: 200,
      metadata: { lrc_lyrics: "[00:01.00]Første\n[00:04.00]Andre" },
      album: { item_id: "1", name: "Record", uri: "qobuz://album/1" }, artists: [{ item_id: "a", name: "Singer" }],
    } },
    next_item: null, flow_mode: false, shuffle_enabled: false, repeat_mode: "off",
  } as never;
  assert.deepEqual((await call("/api/lyrics", { profile: SIS })).json, {
    uri: "qobuz://track/1", synced: true, lines: [{ t: 1, text: "Første" }, { t: 4, text: "Andre" }],
  });
  assert.equal((await call("/api/lyrics")).json, null, "the default profile's page never asks");
  assert.ok(!ma.calls.includes("metadata/get_track_lyrics"), "stored lyrics cost MA nothing");
});

/* ── chat: Pappa's messages (the note, folded in), her chat behind the switch and the device secret ── */

const speechOk = (said: string[] = []) => ({ configured: true, audioUrl: async (t: string) => { said.push(t); return "http://ha.example/a.mp3"; } });
const { newDeviceSecret } = await import("./device.ts");
const { setChatEnabled, parentContact: dadOf, addContact: addPerson, newEnrolCode: codeFor, redeemEnrol: redeem } = await import("../store/chat.ts");
/** Chat on and her kiosk's cookie: reading aloud then keeps no hours, so these tests run any time of day. */
const herKiosk = (db: import("node:sqlite").DatabaseSync) => { const secret = newDeviceSecret(db, SIS); setChatEnabled(db, SIS, true); return `pb_profile=${SIS}; pb_device=${secret}`; };

test("Pappa writes from /admin: it is on her wall, new until heard; his crate has no chat at all", async (t) => {
  const { call } = await serve(t, {}, { speech: speechOk() });
  const set = await call(`/api/review/chat/send?profile=${SIS}`, { body: { text: "Husk gymtøy!" } });
  assert.equal(set.status, 200);
  const c = (await call("/api/chat", { profile: SIS })).json;
  assert.equal(c.chat, false, "note mode: the switch is off");
  assert.deepEqual(c.contacts.map((x: { label: string }) => x.label), ["Pappa"]);
  assert.deepEqual(c.presets, [], "no presets in note mode");
  assert.deepEqual({ text: c.newest.text, heard: c.newest.heard, mine: c.newest.mine }, { text: "Husk gymtøy!", heard: false, mine: false });
  assert.equal((await call("/api/chat/heard", { profile: SIS, body: { contactId: c.newest.contactId, upTo: c.newest.id } })).json.ok, true);
  assert.equal((await call("/api/chat", { profile: SIS })).json.newest, null);
  assert.equal((await call("/api/chat")).status, 403, "the default profile has no wall for it");
  assert.equal((await call(`/api/review/chat/send?profile=${KID}`, { body: { text: "Hei" } })).status, 409);
});

test("in note mode she can neither send nor read another thread; the switch alone is not enough", async (t) => {
  const { db, call } = await serve(t, {}, { speech: speechOk() });
  await call(`/api/review/chat?profile=${SIS}`);
  const dad = dadOf(db, SIS)!;
  assert.equal((await call("/api/chat/send", { profile: SIS, body: { contactId: dad.id, text: "hei" } })).status, 403);
  assert.equal((await call(`/api/review/chat/enabled?profile=${SIS}`, { method: "PUT", body: { on: true } })).json.enabled, true);
  assert.equal((await call("/api/chat", { profile: SIS })).json.chat, false, "no device secret yet: still note mode");
  assert.equal((await call("/api/chat/send", { profile: SIS, body: { contactId: dad.id, text: "hei" } })).status, 403);
});

test("the device secret: set by her launch URL as an HttpOnly cookie, and chat opens only with it", async (t) => {
  const { db, call } = await serve(t, {}, { speech: speechOk() });
  const secret = newDeviceSecret(db, SIS);
  setChatEnabled(db, SIS, true);
  assert.equal((await call(`/?profile=${SIS}&device=wrong`)).headers.get("set-cookie")!.includes("pb_device"), false, "a wrong secret sets nothing");
  const page = await call(`/?profile=${SIS}&device=${secret}`);
  const set = page.headers.get("set-cookie")!;
  assert.match(set, /pb_profile=child_b/);
  assert.match(set, new RegExp(`pb_device=${secret}; Path=/; HttpOnly; SameSite=Strict`));
  const cookie = `pb_profile=${SIS}; pb_device=${secret}`;
  const c = (await call("/api/chat", { cookie })).json;
  assert.equal(c.chat, true);
  assert.equal(c.presets.length, 6);
  assert.equal((await call("/api/chat", { profile: SIS })).json.chat, false, "her profile header without the cookie: a guest's phone");
  assert.equal((await call("/api/chat", { cookie: `pb_profile=${SIS}; pb_device=guess` })).json.chat, false);
});

test("her chat: she sends a preset (a request makes Pappa's to-do), her words, and reads the thread; no ticks reach her", async (t) => {
  const { db, call } = await serve(t, {}, { speech: speechOk() });
  const secret = newDeviceSecret(db, SIS);
  setChatEnabled(db, SIS, true);
  const cookie = `pb_profile=${SIS}; pb_device=${secret}`;
  const c = (await call("/api/chat", { cookie })).json;
  const dad = c.contacts[0];
  const req = c.presets.find((p: { request: boolean; contactId: string | null }) => p.request && p.contactId === dad.id);
  const r = await call("/api/chat/send", { cookie, body: { contactId: dad.id, presetId: req.id } });
  assert.equal(r.status, 200);
  assert.equal(r.json.request, true);
  const music = c.presets.find((p: { music: boolean }) => p.music);
  const m = await call("/api/chat/send", { cookie, body: { contactId: dad.id, presetId: music.id, playing: { artist: "Stjernekoret", title: "Hemmelig klubb" } } });
  assert.equal(m.json.message.text, "Hør på denne plata! Stjernekoret – Hemmelig klubb");
  const long = "jeg lagde en dans ".repeat(150).trim();
  assert.equal((await call("/api/chat/send", { cookie, body: { contactId: dad.id, text: long } })).json.message.text, long, "no cap she meets");
  const th = await call(`/api/chat/thread?contact=${dad.id}`, { cookie });
  assert.equal(th.json.messages.length, 3);
  assert.ok(!/delivered|heardAt|spoken|via/.test(th.text), "nothing about whether an adult read it");
  const parent = (await call(`/api/review/chat?profile=${SIS}`)).json;
  assert.deepEqual(parent.todos.map((x: { text: string }) => x.text), ["Hun ber deg: oppdatere timeplan"]);
  assert.equal((await call(`/api/review/chat/todo?profile=${SIS}`, { body: { id: parent.todos[0].id, done: true } })).json.ok, true);
  const since = (await call(`/api/chat/since?after=0`, { cookie })).json;
  assert.equal(since.messages.length, 3);
  assert.equal((await call(`/api/chat/since?after=${since.latest}`, { cookie })).json.messages.length, 0);
  const recents = (await call("/api/chat", { cookie })).json.recents;
  assert.deepEqual(recents, [], "a long text is not a quick preset");
  await call("/api/chat/send", { cookie, body: { contactId: dad.id, text: "glad i deg" } });
  assert.equal((await call("/api/chat/star", { cookie, body: { text: "glad i deg", on: true } })).json.ok, true);
  assert.deepEqual((await call("/api/chat", { cookie })).json.recents, [{ text: "glad i deg", starred: true }]);
});

test("/admin: add a contact with a join link, presets with 'be om', and a two-step purge", async (t) => {
  const { db, call } = await serve(t, {}, { speech: speechOk() });
  const added = (await call(`/api/review/chat/contacts?profile=${SIS}`, { body: { label: "Bestemor" } })).json;
  assert.equal(added.ok, true);
  assert.equal(added.link, null, "no bot configured: no link, the code alone");
  assert.equal(added.contact.live, false);
  redeem(db, added.code, "-1009988776655443");
  const all = (await call(`/api/review/chat?profile=${SIS}`)).json;
  assert.deepEqual(all.contacts.map((x: { label: string; live: boolean }) => [x.label, x.live]), [["Pappa", true], ["Bestemor", true]]);
  assert.equal(all.events.added, 1);
  assert.ok(!JSON.stringify(all).includes("9988776655443"), "the Telegram chat id is never on the wire");
  const ps = all.presets;
  const saved = (await call(`/api/review/chat/presets?profile=${SIS}`, { method: "PUT", body: { presets: [{ ...ps[2], request: true }, ps[0]] } })).json;
  assert.deepEqual(saved.presets.map((p: { text: string; request: boolean }) => [p.text, p.request]), [["Når kommer du hjem?", true], ["Be Pappa om å oppdatere timeplan", true]]);
  assert.equal((await call(`/api/review/chat/contacts/remove?profile=${SIS}`, { body: { id: all.contacts[0].id } })).status, 409, "Pappa stays");
  await call(`/api/review/chat/send?profile=${SIS}`, { body: { text: "gammel" } });
  assert.equal((await call(`/api/review/chat/purge?profile=${SIS}`, { body: { before: "2099-01-01" } })).status, 400, "no confirm, nothing deleted");
  const today = new Date(); const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate() + 0).padStart(2, "0")}`;
  const purged = (await call(`/api/review/chat/purge?profile=${SIS}`, { body: { before: iso, confirm: true } })).json;
  assert.equal(purged.ok, true);
});

test("Les opp: Piper's audio, played on her own speaker at her step (never below 2/7), and the parent sees it was read", async (t) => {
  const said: string[] = [];
  const { db, ma, call } = await serve(t, {}, { speech: speechOk(said) });
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  const cookie = herKiosk(db);
  await call(`/api/review/chat/send?profile=${SIS}`, { body: { text: "Middag kl. 17 🍝" } });
  const n = (await call("/api/chat", { cookie })).json.newest;
  const out = await call("/api/chat/speak", { cookie, body: { id: n.id, step: 0, steps: 7 } });
  assert.equal(out.json.ok, true);
  assert.deepEqual(said, ["Melding fra pappa. Middag kl. 17"]);
  assert.equal(ma.announced!.length, 1);
  assert.equal(ma.announced![0].player_id, "her-speaker");
  assert.equal(ma.announced![0].volume_level, Math.round((2 / 7) * config.volume.ceiling));
  const parent = (await call(`/api/review/chat?profile=${SIS}`)).json;
  assert.equal(parent.contacts[0].last.spoken.ok, true);
  assert.ok(parent.contacts[0].last.heardAt, "heard once read aloud");
  assert.equal((await call("/api/chat", { cookie })).json.newest, null);
});

test("speech failing: nothing is played, she gets a quiet no, and the parent sees ikke lest opp", async (t) => {
  const { db, ma, call } = await serve(t, {}, { speech: { configured: true, audioUrl: async () => null } });
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  const cookie = herKiosk(db);
  await call(`/api/review/chat/send?profile=${SIS}`, { body: { text: "Hei" } });
  const n = (await call("/api/chat", { cookie })).json.newest;
  const out = await call("/api/chat/speak", { cookie, body: { id: n.id, step: 4, steps: 7 } });
  assert.equal(out.status, 200);
  assert.equal(out.json.ok, false);
  assert.equal(ma.announced, undefined);
  assert.equal((await call(`/api/review/chat?profile=${SIS}`)).json.contacts[0].last.spoken.ok, false);
});

test("in note mode, a message from anyone but Pappa is never shown or spoken", async (t) => {
  const said: string[] = [];
  const { db, call } = await serve(t, {}, { speech: speechOk(said) });
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  await call(`/api/review/chat?profile=${SIS}`);
  const gran = addPerson(db, SIS, { label: "Bestemor" });
  redeem(db, codeFor(db, SIS, gran.id).code, "555");
  const { receive } = await import("../store/chat.ts");
  const m = receive(db, SIS, gran.id, "Hei vennen", "telegram");
  assert.ok(m.ok);
  assert.equal((await call("/api/chat", { profile: SIS })).json.newest, null);
  assert.deepEqual((await call("/api/chat/since?after=0", { profile: SIS })).json.messages, []);
  assert.equal((await call("/api/chat/speak", { profile: SIS, body: { id: m.message.id } })).json.ok, false);
  assert.deepEqual(said, []);
});

test("a guest's phone (no device cookie) reads only today's from Pappa: no history", async (t) => {
  const { db, call } = await serve(t, {}, { speech: speechOk() });
  await call(`/api/review/chat?profile=${SIS}`);
  const { receive: rcv } = await import("../store/chat.ts");
  const dad = dadOf(db, SIS)!;
  const old = new Date(Date.now() - 3 * 86_400_000);
  assert.ok(rcv(db, SIS, dad.id, "Hemmelig fra forrige uke", "admin", old).ok);
  await call(`/api/review/chat/send?profile=${SIS}`, { body: { text: "I dag" } });
  const th = await call(`/api/chat/thread?contact=${dad.id}`, { profile: SIS });
  assert.deepEqual(th.json.messages.map((m: { text: string }) => m.text), ["I dag"]);
  assert.ok(!th.text.includes("Hemmelig"));
  assert.ok(!(await call("/api/chat/since?after=0", { profile: SIS })).text.includes("Hemmelig"));
  const oldId = (await call(`/api/review/chat/thread?profile=${SIS}&contact=${dad.id}`)).json.messages[0].id;
  assert.equal((await call("/api/chat/heard", { profile: SIS, body: { contactId: dad.id, upTo: oldId } })).json.ok, false);
  assert.equal((await call("/api/chat/speak", { profile: SIS, body: { id: oldId } })).json.ok, false);
});

test("with chat on, heard and Les opp need her kiosk's cookie, even for today's from Pappa", async (t) => {
  const { db, call } = await serve(t, {}, { speech: speechOk() });
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  newDeviceSecret(db, SIS);
  setChatEnabled(db, SIS, true);
  await call(`/api/review/chat/send?profile=${SIS}`, { body: { text: "Hei" } });
  const n = (await call("/api/chat", { profile: SIS })).json.newest;
  assert.equal(n.text, "Hei", "she may still see today's, as the note");
  assert.equal((await call("/api/chat/heard", { profile: SIS, body: { contactId: n.contactId, upTo: n.id } })).json.ok, false);
  assert.equal((await call("/api/chat/speak", { profile: SIS, body: { id: n.id } })).json.ok, false);
  assert.equal((await call(`/api/review/chat?profile=${SIS}`)).json.contacts[0].last.heardAt, null);
});

test("/admin: Koble fra forgets a contact's Telegram, and only then is a new link made", async (t) => {
  const { db, call } = await serve(t, {}, { speech: speechOk() });
  const added = (await call(`/api/review/chat/contacts?profile=${SIS}`, { body: { label: "Bestemor" } })).json;
  redeem(db, added.code, "555");
  assert.equal((await call(`/api/review/chat/enrol?profile=${SIS}`, { body: { id: added.contact.id } })).status, 400, "no new link while linked");
  assert.equal((await call(`/api/review/chat/contacts/unlink?profile=${SIS}`, { body: { id: added.contact.id } })).json.ok, true);
  assert.equal((await call(`/api/review/chat/enrol?profile=${SIS}`, { body: { id: added.contact.id } })).json.ok, true);
});

test("writing to her takes the parent's login (or NOTE_PIN); without it nothing is sent", async (t) => {
  const { call } = await serve(t, {}, { speech: speechOk() });
  const url = `/api/review/chat/send?profile=${SIS}`;
  assert.equal((await call(url, { body: { text: "Hei" }, pin: null })).status, 401, "no PIN");
  assert.equal((await call(url, { body: { text: "Hei" }, pin: "000000" })).status, 401, "a wrong PIN");
  assert.equal((await call("/api/chat", { profile: SIS })).json.newest, null, "nothing was sent");
  assert.equal((await call(url, { body: { text: "Hei" }, pin: "246810" })).status, 200);
});

test("five wrong PINs lock writing, even with the right one", async (t) => {
  const { call } = await serve(t, {}, { speech: speechOk() });
  const url = `/api/review/chat/send?profile=${SIS}`;
  for (let i = 0; i < 5; i++) await call(url, { body: { text: "x" }, pin: "111111" });
  const r = await call(url, { body: { text: "Hei" }, pin: "246810" });
  assert.equal(r.status, 429);
});

/* ── her voice, chosen in /admin (speech.ts, settings ttsVoice) ───────── */

const VOICES = [{ id: "no_NO-nvcc-medium", name: "nvcc", languages: ["no_NO"] }, { id: "no_NO-talesyntese-medium", name: "talesyntese", languages: ["no_NO"] }];
const speechVoices = (heard: { text: string; voice: unknown }[] = []) => ({
  configured: true,
  standard: { voice: "no_NO-talesyntese-medium", speaker: null },
  voices: async () => VOICES,
  audioUrl: async (text: string, voice?: unknown) => { heard.push({ text, voice: voice ?? null }); return "http://ha.example/a.mp3"; },
});

test("/admin lists Piper's voices; a chosen voice and speaker read her notes, and blank goes back to the standard", async (t) => {
  const heard: { text: string; voice: unknown }[] = [];
  const { db, call } = await serve(t, {}, { speech: speechVoices(heard) });
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  const cookie = herKiosk(db);
  const v = (await call(`/api/review/voice?profile=${SIS}`)).json;
  assert.deepEqual(v.voices.map((x: { id: string }) => x.id), ["no_NO-nvcc-medium", "no_NO-talesyntese-medium"]);
  assert.deepEqual(v.standard, { voice: "no_NO-talesyntese-medium", speaker: null });
  assert.equal(v.chosen, null);

  const set = await call(`/api/review/voice?profile=${SIS}`, { body: { voice: "no_NO-nvcc-medium", speaker: 3 } });
  assert.deepEqual(set.json.chosen, { voice: "no_NO-nvcc-medium", speaker: 3 });
  assert.equal((await call(`/api/review/voice?profile=${KID}`)).json.chosen, null, "her brother keeps his own");

  await call(`/api/review/chat/send?profile=${SIS}`, { body: { text: "Hei" }, pin: "246810" });
  const n = (await call("/api/chat", { cookie })).json.newest;
  await call("/api/chat/speak", { cookie, body: { id: n.id, step: 4, steps: 7 } });
  assert.deepEqual(heard.at(-1)!.voice, { voice: "no_NO-nvcc-medium", speaker: 3 });

  await call(`/api/review/voice?profile=${SIS}`, { body: { voice: "", speaker: 3 } });
  assert.equal((await call(`/api/review/voice?profile=${SIS}`)).json.chosen, null);
  await call("/api/chat/speak", { cookie, body: { id: n.id, step: 4, steps: 7 } });
  assert.equal(heard.at(-1)!.voice, null, "the standard voice again");
});

test("a voice that is not a Piper name, or a speaker that is not a number, is refused", async (t) => {
  const { call } = await serve(t, {}, { speech: speechVoices() });
  assert.equal((await call(`/api/review/voice?profile=${SIS}`, { body: { voice: "../../etc" } })).status, 400);
  assert.equal((await call(`/api/review/voice?profile=${SIS}`, { body: { voice: "no_NO-nvcc-medium", speaker: "tre" } })).status, 400);
  assert.equal((await call(`/api/review/voice?profile=${SIS}`, { body: { voice: "no_NO-nvcc-medium", speaker: -1 } })).status, 400);
});

test("Prøv takes NOTE_PIN and reads a sample in that voice on her speaker, quietly", async (t) => {
  const heard: { text: string; voice: unknown }[] = [];
  const { db, ma, call } = await serve(t, {}, { speech: speechVoices(heard) });
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  const url = `/api/review/voice/try?profile=${SIS}`;
  assert.equal((await call(url, { body: { voice: "no_NO-nvcc-medium", speaker: 5 }, pin: null })).status, 401);
  assert.equal(ma.announced, undefined);
  const r = await call(url, { body: { voice: "no_NO-nvcc-medium", speaker: 5 }, pin: "246810" });
  assert.equal(r.json.ok, true);
  assert.deepEqual(heard.at(-1)!.voice, { voice: "no_NO-nvcc-medium", speaker: 5 });
  assert.equal(ma.announced![0].player_id, "her-speaker");
  assert.equal(ma.announced![0].volume_level, Math.round((2 / 7) * config.volume.ceiling));
  assert.equal((await call(`/api/review/voice?profile=${SIS}`)).json.chosen, null, "trying is not choosing");
  assert.equal((await call(`/api/review/voice/try?profile=${KID}`, { body: {}, pin: "246810" })).status, 409);
});

/* ── her shelves, chosen in /admin (shelfAdmin.ts, store/shelves.ts) ──── */

const P1 = { item_id: "p1", provider: "radiobrowser", uri: "radiobrowser://radio/p1", name: "NRK P1", metadata: { images: [{ type: "thumb", proxy_id: "img-p1" }] } };
const SUPER = { item_id: "s", provider: "radiobrowser", uri: "radiobrowser://radio/super", name: "NRK Super" };

test("/admin finds stations in MA, puts them on her radio shelf in order, and takes one off", async (t) => {
  const items = { "search:radio": { radio: [P1, SUPER, P1, { uri: "radiobrowser://track/x", name: "not a station" }], albums: CATALOGUE }, [P1.uri]: P1, [SUPER.uri]: SUPER };
  const { ma, call } = await serve(t, items);
  const found = (await call(`/api/review/shelves/search?profile=${SIS}&kind=radio&q=nrk`)).json.results;
  assert.deepEqual(found.map((r: { title: string }) => r.title), ["NRK P1", "NRK Super"], "stations only, each once");
  assert.ok(found[0].cover.sm.includes("img-p1"));
  assert.deepEqual(ma.searchArgs.at(-1)!.media_types, ["radio"]);

  await call(`/api/review/shelves?profile=${SIS}`, { body: { kind: "radio", action: "add", uri: SUPER.uri } });
  await call(`/api/review/shelves?profile=${SIS}`, { body: { kind: "radio", action: "add", uri: P1.uri } });
  const again = await call(`/api/review/shelves?profile=${SIS}`, { body: { kind: "radio", action: "add", uri: P1.uri } });
  assert.deepEqual(again.json.radio, [SUPER.uri, P1.uri], "the parent's order; adding twice changes nothing");

  const shelf = (await call(`/api/review/shelves?profile=${SIS}`)).json;
  assert.deepEqual(shelf.radio.map((e: { title: string }) => e.title), ["NRK Super", "NRK P1"]);
  const wall = (await call("/api/listen-shelves", { profile: SIS })).json;
  assert.deepEqual(wall.radio.map((e: { title: string }) => e.title), ["NRK Super", "NRK P1"], "her wall shows them");

  await call(`/api/review/shelves?profile=${SIS}`, { body: { kind: "radio", action: "remove", uri: SUPER.uri } });
  assert.deepEqual((await call(`/api/review/shelves?profile=${SIS}`)).json.radio.map((e: { uri: string }) => e.uri), [P1.uri]);
});

test("the shelf search finds the parent's own library stations (added by URL) first, matched word by word", async (t) => {
  const MINE = { item_id: "2", provider: "library", uri: "library://radio/2", name: "NRK Super", metadata: { images: [{ type: "thumb", proxy_id: "img-mine" }] } };
  const OTHER = { item_id: "1", provider: "library", uri: "library://radio/1", name: "Nrk P1 Stor-Oslo" };
  // MA's own search does not return the URL-added station; the library list does.
  const items = { "search:radio": { radio: [P1] }, "library:radios": [OTHER, MINE] };
  const { call } = await serve(t, items);
  const found = (await call(`/api/review/shelves/search?profile=${SIS}&kind=radio&q=nrk%20super`)).json.results;
  assert.deepEqual(found.map((r: { uri: string }) => r.uri), [MINE.uri, P1.uri], "library match first, then MA's search");
  assert.ok(found[0].cover.sm.includes("img-mine"));
  const p1 = (await call(`/api/review/shelves/search?profile=${SIS}&kind=radio&q=P1`)).json.results;
  assert.deepEqual(p1.map((r: { uri: string }) => r.uri), [OTHER.uri, P1.uri], "case does not matter");
});

test("MA's search failing still leaves the library, and the library failing still leaves the search", async (t) => {
  const MINE = { item_id: "2", provider: "library", uri: "library://radio/2", name: "NRK Super" };
  // A search answer MA cannot give: the fake throws on a key it has no data for.
  const broken = { get radio(): never { throw new Error("MA search down"); } };
  const a = await serve(t, { "search:radio": broken, "library:radios": [MINE] });
  assert.deepEqual((await a.call(`/api/review/shelves/search?profile=${SIS}&kind=radio&q=super`)).json.results.map((e: { uri: string }) => e.uri), [MINE.uri]);
  const b = await serve(t, { "search:radio": { radio: [SUPER] } });
  assert.deepEqual((await b.call(`/api/review/shelves/search?profile=${SIS}&kind=radio&q=super`)).json.results.map((e: { uri: string }) => e.uri), [SUPER.uri], "no library list: MA's search alone");
});

test("a station MA no longer knows stays on the list, nameless, so it can be removed", async (t) => {
  const { call } = await serve(t, {});
  await call(`/api/review/shelves?profile=${SIS}`, { body: { kind: "radio", action: "add", uri: "radiobrowser://radio/gone" } });
  assert.deepEqual((await call(`/api/review/shelves?profile=${SIS}`)).json.radio, [{ uri: "radiobrowser://radio/gone", title: null, cover: null }]);
});

test("shelves: a wrong kind, a podcast filed as radio, or his approval crate is refused", async (t) => {
  const { call } = await serve(t, {});
  assert.equal((await call(`/api/review/shelves?profile=${SIS}`, { body: { kind: "tv", action: "add", uri: "x://tv/1" } })).status, 400);
  assert.equal((await call(`/api/review/shelves?profile=${SIS}`, { body: { kind: "radio", action: "add", uri: "podcastfeed://podcast/1" } })).status, 400);
  assert.equal((await call(`/api/review/shelves?profile=${SIS}`, { body: { kind: "radio", action: "wipe", uri: P1.uri } })).status, 400);
  assert.equal((await call(`/api/review/shelves?profile=${KID}`)).status, 409);
  assert.equal((await call(`/api/review/shelves?profile=${KID}`, { body: { kind: "radio", action: "add", uri: P1.uri } })).status, 409);
  assert.equal((await call(`/api/review/shelves/search?profile=${SIS}&kind=tv&q=x`)).status, 400);
});

/* ── her room light (roomLight.ts, plan §10) ─────────────────────────── */

test("her light: nothing until the parent picks lights; then her presses reach HA; his kiosk and a login-less parent call are refused", async (t) => {
  const { createRoomLight } = await import("./roomLight.ts");
  const calls: { service: string; data: Record<string, unknown> }[] = [];
  const lamp = (id: string) => ({ id, on: false, available: true, brightness: null, modes: ["color_temp", "xy"], rgb: null, kelvin: null, colorMode: null });
  const ha = {
    async call(service: string, data: Record<string, unknown>) { calls.push({ service, data }); return true; },
    async states(ids: readonly string[]) { return ids.map(lamp); },
    watch() {}, onChange() {}, all: async () => [{ ...lamp("light.a"), name: "A" }, { ...lamp("light.b"), name: "B" }], scenes: async () => [{ id: "scene.chill", name: "Chill" }], live: true, close() {},
  };
  const { call } = await serve(t, {}, { light: (db) => createRoomLight(db, ha as never, { playing: () => false, log: () => {} }) });

  assert.equal((await call("/api/light", { profile: SIS })).json.lights, 0);
  assert.equal((await call("/api/light", { profile: SIS, body: { do: "on" } })).json.refused, "no light");

  // The parent's part takes the login, and lists HA's lights for the picker.
  assert.equal((await call(`/api/review/light?profile=${SIS}`, { pin: null })).status, 401);
  const parent = (await call(`/api/review/light?profile=${SIS}`)).json;
  assert.deepEqual(parent.candidates.map((c: { id: string }) => c.id), ["light.a", "light.b"]);
  assert.deepEqual(parent.scenes, [{ id: "scene.chill", name: "Chill" }]);
  const put = await call(`/api/review/light?profile=${SIS}`, { method: "PUT", body: { lights: ["light.a", "light.b"] } });
  assert.deepEqual(put.json.lights, ["light.a", "light.b"]);

  const v = await call("/api/light", { profile: SIS });
  assert.equal(v.json.lights, 2);
  assert.equal(v.text.includes("light.a"), false, "her page is never told the entity ids");
  assert.equal((await call("/api/light", { profile: SIS, body: { do: "on" } })).json.ok, true);
  assert.deepEqual(calls.at(-1), { service: "turn_on", data: { entity_id: ["light.a", "light.b"], transition: 1 } });
  assert.equal((await call("/api/light", { profile: SIS, body: { do: "strobe" } })).status, 400);

  // Her brother's kiosk has no light door.
  assert.equal((await call("/api/light", { profile: KID, body: { do: "on" } })).status, 403);

  // Lysstyring is the parent's: the kiosk's own settings route cannot turn it back on.
  await call(`/api/review/light?profile=${SIS}`, { method: "PUT", body: { control: false } });
  await call("/api/settings", { profile: SIS, method: "PUT", body: { "light.parent": { lights: ["light.a"], control: true } } });
  const n = calls.length;
  const r = await call("/api/light", { profile: SIS, body: { do: "off" } });
  assert.equal(r.json.refused, "Lysstyring is off");
  assert.equal(calls.length, n);
});
