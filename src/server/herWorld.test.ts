/**
 * Verden rundt (world.ts) through the real route (herRoutes.ts /api/world), our chart lists'
 * state (chartLists.ts) and a fake Music Assistant.
 *
 *   node --test src/server/herWorld.test.ts
 *
 * The contracts: her brother's kiosk gets nothing and MA is not asked; per country its albums
 * once each, in chart order, through her gate; ten at most; a country under ten records is
 * left out; she may play and pin what the room showed; a list made again is read again;
 * names in another script give way to MA's Latin name where it has one.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Album, Track } from "../ma/types.ts";

const pub = mkdtempSync(join(tmpdir(), "platebunken-world-"));
writeFileSync(join(pub, "index.html"), "<!doctype html><title>crate</title>");
writeFileSync(join(pub, "her.html"), "<!doctype html><title>veggen</title>");
test.after(() => rmSync(pub, { recursive: true, force: true }));
process.env.PUBLIC_DIR = pub;
process.env.NOTE_PIN = "246810";
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { block } = await import("../store/blocks.ts");
const { setSettings } = await import("../store/crate.ts");
const { createApp } = await import("./app.ts");
const { forgetSearches } = await import("./openSearch.ts");
const { createPlaylistSource } = await import("./playlists.ts");
const { createAlbumLookup } = await import("./albumLookup.ts");
const { emptyState, createChartLists } = await import("./chartLists.ts");
const { latinFirst, setVerdenEnabled } = await import("./world.ts");
const { config } = await import("./config.ts");

const KID = config.profile.id;
const SIS = "child_b";

const image = { type: "thumb", path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" };
const NAMES: Record<number, [string, string]> = { 77: ["체포하겠어", "아일릿"], 78: ["夜に駆ける", "ヨアソビ"] };
const maAlbum = (n: number): Album => ({
  item_id: String(n), provider: "qobuz", uri: `qobuz://album/${n}`, name: NAMES[n]?.[0] ?? `Title${n}x`, version: "",
  artists: [{ item_id: `a${n}`, name: NAMES[n]?.[1] ?? `Artist${n}x`, uri: `qobuz://artist/a${n}` }],
  metadata: { images: [image], explicit: n === 2, genres: ["Pop"] },
});
const maTrack = (id: string, albumN: number, explicit = false, name = `Song${id}x`, artist = NAMES[albumN]?.[1] ?? `Artist${albumN}x`): Track => ({
  item_id: id, uri: `qobuz://track/${id}`, name, track_number: 1, duration: 180,
  artists: [{ item_id: `ta${id}`, name: artist }],
  album: { item_id: String(albumN), name: NAMES[albumN]?.[0] ?? `Title${albumN}x`, uri: `qobuz://album/${albumN}` },
  metadata: { explicit },
});

/**
 * Norway (playlist 11): album 1 three times (one album, three songs), album 2 (explicit), album 5
 * (blocked), then albums 10–21: eleven records after her gate besides 1, so 12 in all; ten shown.
 * USA (playlist 12): only nine records. Korea (playlist 13): album 77 named in Hangul, whose song
 * MA names in Latin letters, then ten more.
 */
const LISTS: Record<string, Track[]> = {
  "11": [maTrack("1a", 1), maTrack("1b", 1), maTrack("2", 2), maTrack("5", 5), maTrack("1c", 1), maTrack("x", 30, true),
    ...Array.from({ length: 11 }, (_, i) => maTrack(`n${i}`, 10 + i))],
  "12": Array.from({ length: 9 }, (_, i) => maTrack(`u${i}`, 40 + i)),
  "13": [maTrack("k", 77, false, "You're Under Arrest", "ILLIT"), maTrack("j", 78, false, "夜に駆ける", "ヨアソビ"), ...Array.from({ length: 10 }, (_, i) => maTrack(`k${i}`, 50 + i))],
};

async function serve(t: { after: (fn: () => void) => void }) {
  forgetSearches();
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  block(db, { kind: "artist", artist: "Artist5x", title: null, uri: null });
  const made = (id: string, at = "2026-12-12T04:00:00.000Z") => ({ ...emptyState(), playlistId: id, at, found: 40, songs: 50 });
  setSettings(db, { chartLists: { no: made("11"), us: made("12"), kr: made("13") } });
  setVerdenEnabled(db, SIS, true);
  const calls: { cmd: string; args: Record<string, unknown> }[] = [];
  const client = {
    async command<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      calls.push({ cmd, args });
      if (cmd === "music/item_by_uri") {
        const u = String(args.uri);
        const pl = /^library:\/\/playlist\/(\d+)$/.exec(u);
        if (pl) return { uri: u, name: `Topp 50 ${pl[1]}` } as T;
        return maAlbum(Number(u.split("/").pop())) as T;
      }
      if (cmd === "music/playlists/playlist_tracks") return (LISTS[String(args.item_id)] ?? []) as T;
      throw new Error(`unexpected ${cmd}`);
    },
    queue: () => undefined,
  };
  const albums = createAlbumLookup();
  const world = createPlaylistSource(albums);
  const server: Server = createServer(createApp(db, { ma: async () => client, albums, world, playlists: createPlaylistSource(albums), charts: createChartLists(db, { ma: async () => null, log: () => {} }) } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, opts: { body?: unknown; profile?: string; method?: string } = {}) => {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    if (opts.profile) headers["x-platebunken-profile"] = opts.profile;
    if (path.startsWith("/api/review")) headers["x-platebunken-pin"] = "246810";
    const r = await fetch(base + path, { method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"), headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
    const text = await r.text();
    return { status: r.status, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
  };
  return { db, calls, call, made };
}

type Call = (path: string, opts?: { body?: unknown; profile?: string; method?: string }) => Promise<{ status: number; text: string; json: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any
const fetchPut = (call: Call, path: string, body: unknown) => call(path, { body, method: "PUT" });

type Country = { cc: string; records: number; albums: { uri: string; title: string; artist: string; pinned: boolean }[] };
const ids = (c: Country) => c.albums.map((a) => a.uri.split("/").pop()).join(",");

test("her brother's kiosk has no globe: 403, and Music Assistant is not asked", async (t) => {
  const { calls, call } = await serve(t);
  for (const profile of [KID, undefined]) {
    const r = await call("/api/world", { profile });
    assert.equal(r.status, 403);
    assert.ok(!r.text.includes("album/"));
  }
  assert.equal(calls.length, 0);
});

test("off until a parent turns it on: 404 for her, and MA is not asked; /admin turns it on and off", async (t) => {
  const { db, calls, call } = await serve(t);
  setVerdenEnabled(db, SIS, false);
  assert.equal((await call("/api/world", { profile: SIS })).status, 404);
  assert.equal(calls.length, 0);
  assert.equal((await call(`/api/review/charts?profile=${SIS}`)).json.verden, false);
  const put = (enabled: unknown, profile = SIS) => fetchPut(call, `/api/review/verden?profile=${profile}`, { enabled });
  assert.equal((await put("yes")).status, 400);
  assert.equal((await put(true, KID)).status, 409, "not on her brother's crate");
  assert.deepEqual((await put(true)).json, { ok: true, enabled: true });
  assert.equal((await call("/api/world", { profile: SIS })).status, 200);
  assert.equal((await call(`/api/review/charts?profile=${SIS}`)).json.verden, true);
  assert.equal((await call(`/api/review/charts?profile=${KID}`)).json.verden, null);
});

test("per country: its records once each, in chart order, through her gate, ten at most; under ten records is left out", async (t) => {
  const { call } = await serve(t);
  const r = await call("/api/world", { profile: SIS });
  assert.equal(r.status, 200);
  const countries = r.json.countries as Country[];
  assert.deepEqual(countries.map((c) => c.cc), ["no", "kr"], "the USA's nine records are not enough");
  const no = countries[0];
  assert.equal(no.records, 12);
  assert.equal(ids(no), "1,10,11,12,13,14,15,16,17,18", "album 1 once, then down the chart");
  for (const gone of ["album/2\"", "album/5\"", "album/30\"", "Artist5x\"", "Song", "track/"]) assert.ok(!r.text.includes(gone), `${gone} left the server`);
});

test("a record named in another script is shown by MA's Latin name for its song; one with no Latin name at all is left out", async (t) => {
  const { call } = await serve(t);
  const r = await call("/api/world", { profile: SIS });
  const kr = (r.json.countries as Country[]).find((c) => c.cc === "kr")!;
  assert.deepEqual({ title: kr.albums[0].title, artist: kr.albums[0].artist }, { title: "You're Under Arrest", artist: "ILLIT" });
  assert.equal(ids(kr), "77,50,51,52,53,54,55,56,57,58", "the next record down takes its place");
  assert.equal(kr.records, 11, "and it is not counted");
  assert.ok(!r.text.includes("album/78\"") && !r.text.includes("ヨアソビ"));
  assert.equal(latinFirst("体", "Tai"), "Tai");
  assert.equal(latinFirst("Beyoncé", "x"), "Beyoncé");
  assert.equal(latinFirst("体", "体2"), "体");
});

test("she may play and pin what the room showed, and nothing it did not", async (t) => {
  const { call } = await serve(t);
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/10" } })).status, 403, "not before it was shown");
  await call("/api/world", { profile: SIS });
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/2" } })).status, 403, "explicit");
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/10" } })).status, 200);
  const no = ((await call("/api/world", { profile: SIS })).json.countries as Country[])[0];
  assert.equal(no.albums.find((a) => a.uri === "qobuz://album/10")!.pinned, true);
});

test("a list is read once, and read again when it has been made again", async (t) => {
  const { db, calls, call, made } = await serve(t);
  await call("/api/world", { profile: SIS });
  await call("/api/world", { profile: SIS });
  const reads = () => calls.filter((c) => c.cmd === "music/playlists/playlist_tracks" && c.args.item_id === "11").length;
  assert.equal(reads(), 1);
  setSettings(db, { chartLists: { no: made("11", "2026-12-19T04:00:00.000Z"), us: made("12"), kr: made("13") } });
  await call("/api/world", { profile: SIS });
  assert.equal(reads(), 2);
  assert.equal(calls.filter((c) => c.cmd === "music/playlists/playlist_tracks" && c.args.item_id === "12").length, 1);
});

test("the globe shows every country, but music only from the chart lists: never Russia, and never an area no two agree about", async (t) => {
  const { db, calls, call, made } = await serve(t);
  // Even with a list of that name in the store, as if someone had made one by hand.
  setSettings(db, { chartLists: { no: made("11"), ru: made("13"), by: made("13"), eh: made("13"), Krym: made("13") } });
  const { countries } = (await call("/api/world", { profile: SIS })).json as { countries: Country[] };
  assert.deepEqual(countries.map((c) => c.cc), ["no"]);
  assert.ok(!calls.some((c) => c.args.item_id === "13"), "nor is such a list read");
  const { CHART_LISTS } = await import("./chartLists.ts");
  const { AREAS, LAND } = await import("../ui/src/veggen/verdenLand.ts");
  const sung = new Set<string | null>(CHART_LISTS.map((l) => l.cc));
  assert.ok(!sung.has("ru") && !sung.has("by"));
  for (const l of [...AREAS.map((a) => a.land), ...LAND.filter((x) => x.area_note)]) assert.ok(!sung.has(l.cc), l.name);
});

test("her passport: only with both switches on, only for her, and stamps are only added", async (t) => {
  const { db, call } = await serve(t);
  const { setNewGame } = await import("../store/newGames.ts");
  assert.equal((await call("/api/kloden", { profile: SIS })).status, 404, "the countries are off");
  setNewGame(db, SIS, "kloden", true);
  assert.deepEqual((await call("/api/kloden", { profile: SIS })).json, { stamps: {} });
  assert.equal((await call("/api/kloden", { profile: KID })).status, 403, "her brother has no globe");
  const day = 86_400, seen = (r: { json: { stamps: Record<string, { seen: string; found?: string }> } }) => r.json.stamps["392"]!;
  const one = await call("/api/kloden", { profile: SIS, body: { stamps: [{ id: "392", ago: 2 * day }] } });
  assert.ok(Math.abs(Date.now() - 2 * day * 1000 - Date.parse(seen(one).seen)) < 5000, "one that waited keeps its own day");
  const two = await call("/api/kloden", { profile: SIS, body: { stamps: [{ id: "392", found: true }] } });
  assert.equal(seen(two).seen, seen(one).seen); assert.ok(seen(two).found);
  for (const body of [{}, { stamps: "all" }, { stamps: [null, 3, { id: "<b>" }] }, { stamps: [] }]) assert.deepEqual((await call("/api/kloden", { profile: SIS, body })).json.stamps, two.json.stamps);
  setVerdenEnabled(db, SIS, false);
  assert.equal((await call("/api/kloden", { profile: SIS, body: { stamps: [{ id: "578" }] } })).status, 404);
  setVerdenEnabled(db, SIS, true);
  assert.deepEqual((await call("/api/kloden", { profile: SIS })).json.stamps, two.json.stamps, "turned off and on, it is all there");
});

test("«Hør landet» has a switch of its own: 404 until it is on, and never on her brother's kiosk", async (t) => {
  const { db, calls, call } = await serve(t);
  const { setNewGame } = await import("../store/newGames.ts");
  setNewGame(db, SIS, "kloden", true);
  assert.equal((await call("/api/horlandet", { profile: SIS })).status, 404);
  assert.equal((await call("/api/horlandet", { profile: KID })).status, 403);
  assert.equal(calls.length, 0, "Music Assistant is not asked");
  setNewGame(db, SIS, "horlandet", true);
  const r = await call("/api/horlandet", { profile: SIS });
  assert.equal(r.status, 200); assert.ok(Array.isArray(r.json.songs));
});

test("/admin: each list's records after her filter, and whether the globe shows it", async (t) => {
  const { call } = await serve(t);
  const before = (await call(`/api/review/charts?profile=${SIS}`)).json;
  assert.equal(before.lists.find((l: { cc: string }) => l.cc === "no").records, null, "not read yet");
  await call("/api/world", { profile: SIS });
  const out = (await call(`/api/review/charts?profile=${SIS}`)).json;
  const of = (cc: string) => out.lists.find((l: { cc: string }) => l.cc === cc);
  assert.deepEqual([of("no").records, of("no").shown], [12, true]);
  assert.deepEqual([of("us").records, of("us").shown], [9, false]);
  assert.deepEqual([of("de").records, of("de").shown], [null, false], "never made");
  assert.equal(out.worldMin, 10);
});

test("/admin's buttons: the lists that are due, or one list by hand; never all forty in one go", async (t) => {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  const asked: string[] = [];
  const charts = {
    status: () => [], busy: () => false,
    tick: async () => { asked.push("tick"); },
    now: async (only: readonly string[]) => { asked.push(`now:${only.join(",")}`); },
  };
  const server: Server = createServer(createApp(db, { charts } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (body: unknown) => fetch(`${base}/api/review/charts`, { method: "POST", headers: { "content-type": "application/json", "x-platebunken-pin": "246810" }, body: JSON.stringify(body) });
  assert.equal((await post({})).status, 202);
  assert.equal((await post({ only: ["de", "fr", "zz"] })).status, 202);
  assert.equal((await post({ only: ["zz"] })).status, 202);
  assert.deepEqual(asked, ["tick", "now:de", "tick"]);
});

test("she may pin only the ten the room showed: not a record further down, and not what /admin counted", async (t) => {
  const { db, call } = await serve(t);
  // /admin reads the lists after the room has (so they are kept), for a profile whose room is off.
  setVerdenEnabled(db, SIS, true);
  await call("/api/world", { profile: SIS });
  forgetSearches();
  assert.equal((await call(`/api/review/charts?profile=${SIS}`)).json.lists.find((l: { cc: string }) => l.cc === "us").records, 9);
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/40" } })).status, 403, "the USA's records were only counted");
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/10" } })).status, 403, "/admin remembers nothing for her");
  await call("/api/world", { profile: SIS });
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/20" } })).status, 403, "Norway's 12th record was not shown");
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/18" } })).status, 200, "its 10th was");
});
