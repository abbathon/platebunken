/**
 * "Spillelister" on her wall and "Mer fra <artist>" on a record's page, through the real routes
 * (herRoutes.ts, playlists.ts, albumLookup.ts) and a fake Music Assistant.
 *
 *   node --test src/server/
 *
 * The contracts: her brother's kiosk gets nothing and MA is not asked; nothing explicit or
 * blocked leaves the server (the tests read the raw bytes); a row is its albums once each in
 * the playlist's order; she may play and pin exactly what a row showed; MA is asked for an
 * album once, whichever list needs it; a playlist that fails is an empty row beside the others.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Album, Track } from "../ma/types.ts";

const pub = mkdtempSync(join(tmpdir(), "platebunken-playlists-"));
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
const { setChartPlaylist } = await import("../store/chart.ts");
const { setWallPlaylists, setPlaylistLabel } = await import("../store/playlists.ts");
const { createApp } = await import("./app.ts");
const { forgetSearches } = await import("./openSearch.ts");
const { createChartSource, CHART_TTL_MS } = await import("./chart.ts");
const { createPlaylistSource, PLAYLIST_TTL_MS, PLAYLIST_RETRY_MS, ROW_ALBUMS } = await import("./playlists.ts");
const { createAlbumLookup } = await import("./albumLookup.ts");
const { MassCommandError, MaTimeout } = await import("../ma/client.ts");
const { config } = await import("./config.ts");

const KID = config.profile.id;
const SIS = "child_b";

const image = { type: "thumb", path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" };
const maAlbum = (n: number, explicit: boolean | null): Album => ({
  item_id: String(n), provider: "qobuz", uri: `qobuz://album/${n}`, name: `Title${n}x`, version: "",
  artists: [{ item_id: `a${n}`, name: `Artist${n}x`, uri: `qobuz://artist/a${n}` }],
  metadata: { images: [image], explicit, genres: ["Rock"] },
});
const maTrack = (id: string, albumN: number, explicit: boolean | null = false, artists = [`Artist${albumN}x`]): Track => ({
  item_id: id, uri: `qobuz://track/${id}`, name: `Song${id}x`, track_number: 2, duration: 180,
  artists: artists.map((a, i) => ({ item_id: `ta${id}${i}`, name: a })),
  album: { item_id: String(albumN), name: `Title${albumN}x`, uri: `qobuz://album/${albumN}` },
  metadata: { explicit },
});

/**
 * Playlist 101 "Lista Enx": albums 1, 1 again, 2 (explicit album), 3, 5 (blocked artist), 4,
 * a song featuring the blocked artist on album 6, an explicit song on album 7, and album 3 again.
 * Shown: 1, 3, 4. Playlist 202 "Lista Tox": albums 3 and 8. Playlist 303 fails.
 */
const LISTS: Record<string, { name: string; tracks: Track[] }> = {
  "101": { name: "Lista Enx", tracks: [maTrack("1", 1), maTrack("1b", 1), maTrack("2", 2), maTrack("3", 3), maTrack("5", 5), maTrack("4", 4),
    maTrack("6", 6, false, ["Artist6x", "Artist5x"]), maTrack("7", 7, true), maTrack("3b", 3)] },
  "202": { name: "Lista Tox", tracks: [maTrack("3c", 3), maTrack("8", 8)] },
};

interface FakeMa { calls: { cmd: string; args: Record<string, unknown> }[]; away: boolean; broken: Set<string>; hang: boolean; busy: boolean }

async function serve(t: { after: (fn: () => void) => void }) {
  forgetSearches();
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  block(db, { kind: "artist", artist: "Artist5x", title: null, uri: null });
  const ma: FakeMa = { calls: [], away: false, broken: new Set(), hang: false, busy: false };
  const client = {
    async command<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      ma.calls.push({ cmd, args });
      if (ma.hang) throw new MaTimeout(`Timed out: ${cmd}`);
      if (cmd === "music/item_by_uri") {
        const [, kind, id] = /^qobuz:\/\/(\w+)\/(.+)$/.exec(String(args.uri))!;
        if (kind === "playlist") {
          if (!LISTS[id]) throw new Error("not found");
          return { uri: args.uri, name: LISTS[id].name } as T;
        }
        const n = Number(id);
        if (n === 9) throw new MassCommandError("not found", "2");
        if (ma.busy) throw new MassCommandError("Too many requests", "17");
        return maAlbum(n, n === 2 ? true : n === 4 ? null : false) as T;
      }
      if (cmd === "music/playlists/playlist_tracks") {
        const id = String(args.item_id);
        if (ma.broken.has(id) || !LISTS[id]) throw new Error("provider error");
        return LISTS[id].tracks as T;
      }
      if (cmd === "music/artists/artist_albums") return [maAlbum(40, false), maAlbum(41, true)] as T;
      if (cmd === "music/search") return { playlists: [
        { uri: "qobuz--x1y2://playlist/202", name: "Lista Tox", owner: "someone" },
        { uri: "qobuz--x1y2://playlist/101", name: "Lista Enx", owner: "Qobuz Nordic" },
        { uri: "qobuz://playlist/202", name: "Lista Tox", owner: "someone" },
        { uri: "qobuz://album/1", name: "not a playlist" },
      ] } as T;
      throw new Error(`unexpected ${cmd}`);
    },
    queue: () => undefined,
  };
  const clock = { now: 1_000_000 };
  const albums = createAlbumLookup({ clock: () => clock.now });
  const chart = createChartSource(CHART_TTL_MS, () => clock.now, albums);
  const playlists = createPlaylistSource(albums, { clock: () => clock.now });
  const server: Server = createServer(createApp(db, { ma: async () => { if (ma.away) throw new Error("away"); return client; }, chart, playlists, albums } as never));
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
  const asked = (cmd: string, uri?: string) => ma.calls.filter((c) => c.cmd === cmd && (uri === undefined || c.args.uri === uri));
  return { db, ma, call, clock, asked };
}

type Row = { uri: string; name: string; items: { uri: string; title: string; artist: string; pinned: boolean; cover: { sm: string } | null }[] };
const rows = (r: { json: { rows: Row[] } }) => r.json.rows;
/** The list as /admin sends it back: what it was given, however much more came with it. */
const given = (r: { json: { list: { uri: string; label: string | null; group: string | null }[] } }) => r.json.list;
const shape = (r: { json: { rows: Row[] } }) => rows(r).map((x) => [x.name, x.items.map((a) => a.uri.split("/").pop()).join(",")]);

test("her brother's kiosk has no playlists: 403, and Music Assistant is not asked", async (t) => {
  const { db, ma, call } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/101"]);
  for (const profile of [KID, undefined]) {
    const r = await call("/api/playlists", { profile });
    assert.equal(r.status, 403);
    assert.ok(!r.text.includes("album/"));
  }
  assert.equal(ma.calls.length, 0);
});

test("no playlists chosen: no rows, and MA is not asked", async (t) => {
  const { ma, call } = await serve(t);
  const r = await call("/api/playlists", { profile: SIS });
  assert.deepEqual(r.json, { rows: [] });
  assert.equal(ma.calls.length, 0);
});

test("a row per playlist, in the parent's order, named by MA: albums once each, in playlist order, through her gate", async (t) => {
  const { db, call, asked } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/202", "qobuz://playlist/101"]);
  const r = await call("/api/playlists", { profile: SIS });
  assert.equal(r.status, 200);
  assert.deepEqual(shape(r), [["Lista Tox", "3,8"], ["Lista Enx", "1,3,4"]]);
  assert.deepEqual(rows(r).map((x) => x.uri), ["qobuz://playlist/202", "qobuz://playlist/101"]);
  const one = rows(r)[1].items[0];
  assert.deepEqual({ title: one.title, artist: one.artist, pinned: one.pinned }, { title: "Title1x", artist: "Artist1x", pinned: false });
  assert.match(one.cover!.sm, /imageproxy/);
  // Explicit album 2, blocked Artist5x (as the artist, and as a guest on album 6), the explicit song on album 7.
  for (const gone of ["album/2", "Title2x", "album/5", "Artist5x", "album/6", "album/7", "Song", "track/"]) assert.ok(!r.text.includes(gone), `${gone} left the server`);
  assert.deepEqual(asked("music/playlists/playlist_tracks").map((c) => c.args), [
    { item_id: "202", provider_instance_id_or_domain: "qobuz" }, { item_id: "101", provider_instance_id_or_domain: "qobuz" }]);
  // Album 3 is on both playlists and was asked for once.
  assert.equal(asked("music/item_by_uri", "qobuz://album/3").length, 1);
  assert.equal(asked("player_queues/play_media").length, 0, "only read-only commands");
});

test("a row a parent named is headed with that name, the others with MA's, and the uri is unchanged", async (t) => {
  const { db, call } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/202", "qobuz://playlist/101"]);
  setPlaylistLabel(db, SIS, "qobuz://playlist/101", "Rolige sanger");
  const r = await call("/api/playlists", { profile: SIS });
  assert.deepEqual(shape(r), [["Lista Tox", "3,8"], ["Rolige sanger", "1,3,4"]]);
  assert.deepEqual(rows(r).map((x) => x.uri), ["qobuz://playlist/202", "qobuz://playlist/101"]);
  setPlaylistLabel(db, SIS, "qobuz://playlist/101", null);
  assert.deepEqual(shape(await call("/api/playlists", { profile: SIS })).map((x) => x[0]), ["Lista Tox", "Lista Enx"]);
});

test("she may play and pin exactly what a row showed, and nothing else", async (t) => {
  const { db, call } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/101"]);
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "qobuz://album/1", step: 3, steps: 7 } })).status, 403, "not before it was shown");
  await call("/api/playlists", { profile: SIS });
  // No speaker is configured here, so a play that passes the gate is a 503 and a refused one a 403.
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "qobuz://album/1", step: 3, steps: 7 } })).status, 503);
  for (const n of [2, 5, 6, 7]) {
    assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: `qobuz://album/${n}`, step: 3, steps: 7 } })).status, 403, `album ${n}`);
    assert.equal((await call("/api/pin", { profile: SIS, body: { uri: `qobuz://album/${n}` } })).status, 403, `album ${n}`);
  }
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "qobuz://playlist/101", step: 3, steps: 7 } })).status, 403, "the playlist itself is not hers to start");
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/4" } })).status, 200);
  assert.equal(rows(await call("/api/playlists", { profile: SIS }))[0].items[2].pinned, true);
  assert.equal((await call("/api/speaker/play", { profile: KID, body: { uri: "qobuz://album/1", step: 3, steps: 7 } })).status, 403, "his kiosk cannot start it");
});

test("a playlist that fails is an empty row, and the others are whole", async (t) => {
  const { db, ma, call } = await serve(t);
  ma.broken.add("101");
  setWallPlaylists(db, SIS, ["qobuz://playlist/101", "qobuz://playlist/303", "qobuz://playlist/202"]);
  const r = await call("/api/playlists", { profile: SIS });
  assert.equal(r.status, 200);
  assert.deepEqual(shape(r), [["", ""], ["", ""], ["Lista Tox", "3,8"]]);
});

test("kept three hours; an album is asked for once whichever list needs it; the last good row stays when MA cannot say", async (t) => {
  const { db, ma, call, clock, asked } = await serve(t);
  // Topplista and a row from the same playlist: one lookup per album between them.
  setChartPlaylist(db, SIS, "qobuz://playlist/101");
  setWallPlaylists(db, SIS, ["qobuz://playlist/101", "qobuz://playlist/202"]);
  await call("/api/chart", { profile: SIS });
  const afterChart = asked("music/item_by_uri").length;
  await call("/api/playlists", { profile: SIS });
  const albumLookups = () => asked("music/item_by_uri").filter((c) => String(c.args.uri).includes("/album/")).length;
  assert.equal(albumLookups(), 8, "albums 1–8, each once, for the chart and both rows");
  assert.equal(asked("music/item_by_uri").length - afterChart, 2 + 1, "the rows added two names and album 8");

  // A second load asks nothing.
  const before = ma.calls.length;
  await call("/api/playlists", { profile: SIS });
  assert.equal(ma.calls.length, before);

  // A parent blocks an artist: judged again on every request, without MA.
  block(db, { kind: "artist", artist: "Artist3x", title: null, uri: null });
  assert.deepEqual(shape(await call("/api/playlists", { profile: SIS })), [["Lista Enx", "1,4"], ["Lista Tox", "8"]]);
  assert.equal(ma.calls.length, before);

  // Three hours on: the playlists are read again, the albums are not.
  clock.now += PLAYLIST_TTL_MS + 1;
  await call("/api/playlists", { profile: SIS });
  assert.equal(asked("music/playlists/playlist_tracks").length, 1 + 2 + 2);
  assert.equal(albumLookups(), 8);

  // MA hangs: the rows stay as they were, and the refresh stops at the first timeout.
  clock.now += PLAYLIST_TTL_MS + 1;
  ma.hang = true;
  const hungFrom = ma.calls.length;
  assert.deepEqual(shape(await call("/api/playlists", { profile: SIS })), [["Lista Enx", "1,4"], ["Lista Tox", "8"]]);
  assert.equal(ma.calls.length - hungFrom, 1, "one command into a hung MA, not one per playlist");
  // And it is not asked again on every load until the retry.
  await call("/api/playlists", { profile: SIS });
  assert.equal(ma.calls.length - hungFrom, 1);
  ma.hang = false;
  clock.now += PLAYLIST_RETRY_MS + 1;
  await call("/api/playlists", { profile: SIS });
  assert.ok(ma.calls.length - hungFrom > 1, "asked again at the retry");
});

test("a catalogue that answers errors for the records leaves the row as it was, and it is asked again soon", async (t) => {
  const { db, ma, call, clock } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/202"]);
  assert.deepEqual(shape(await call("/api/playlists", { profile: SIS })), [["Lista Tox", "3,8"]]);
  clock.now += 24 * 3600_000 + 1;   // the records are due as well
  ma.busy = true;
  assert.deepEqual(shape(await call("/api/playlists", { profile: SIS })), [["Lista Tox", "3,8"]], "not an empty row");
  ma.busy = false;
  const from = ma.calls.length;
  clock.now += PLAYLIST_RETRY_MS + 1;
  assert.deepEqual(shape(await call("/api/playlists", { profile: SIS })), [["Lista Tox", "3,8"]]);
  assert.ok(ma.calls.length > from, "asked again at the retry, not three hours on");
});

test("at most 24 sleeves on a row", async (t) => {
  const { db, call } = await serve(t);
  LISTS["404"] = { name: "Mange", tracks: Array.from({ length: 40 }, (_, i) => maTrack(`m${i}`, 100 + i)) };
  t.after(() => { delete LISTS["404"]; });
  setWallPlaylists(db, SIS, ["qobuz://playlist/404"]);
  assert.equal(rows(await call("/api/playlists", { profile: SIS }))[0].items.length, ROW_ALBUMS);
});

test("one record a parent blocked (pb block album) leaves every row and Mer fra; the artist's other records stay", async (t) => {
  const { db, call } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/202", "qobuz://playlist/101"]);
  await call("/api/playlists", { profile: SIS });
  block(db, { kind: "album", artist: "Artist3x", title: "Title3x", uri: "qobuz://album/3" });
  const r = await call("/api/playlists", { profile: SIS });
  assert.deepEqual(shape(r), [["Lista Tox", "8"], ["Lista Enx", "1,4"]]);
  assert.ok(!r.text.includes("Title3x"));
  // Mer fra: album 40 is listed for album 1; blocked, it is not listed, and album 1 still is on the row.
  assert.deepEqual((await call("/api/search/artist?album=" + encodeURIComponent("qobuz://album/1"), { profile: SIS })).json.results.map((a: { uri: string }) => a.uri), ["qobuz://album/40"]);
  block(db, { kind: "album", artist: "Artist40x", title: "Title40x", uri: null });
  assert.deepEqual((await call("/api/search/artist?album=" + encodeURIComponent("qobuz://album/1"), { profile: SIS })).json.results, []);
  assert.deepEqual(shape(await call("/api/playlists", { profile: SIS }))[1], ["Lista Enx", "1,4"]);
});

test("Mer fra: the artist of a record she may see, listed through her gate", async (t) => {
  const { db, call, asked } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/101"]);
  // Not shown and not on her wall: nothing, and MA is not asked.
  const none = await call("/api/search/artist?album=" + encodeURIComponent("qobuz://album/1"), { profile: SIS });
  assert.deepEqual(none.json, { artist: null, results: [] });
  assert.equal(asked("music/artists/artist_albums").length, 0);
  await call("/api/playlists", { profile: SIS });
  const before = asked("music/item_by_uri").length;
  const r = await call("/api/search/artist?album=" + encodeURIComponent("qobuz://album/1"), { profile: SIS });
  assert.deepEqual(r.json.artist, { uri: "qobuz://artist/a1", name: "Artist1x" });
  assert.deepEqual(r.json.results.map((a: { uri: string }) => a.uri), ["qobuz://album/40"], "the explicit one is dropped");
  assert.equal(asked("music/item_by_uri").length, before, "the album was kept from the row");
  assert.deepEqual(asked("music/artists/artist_albums")[0].args, { item_id: "a1", provider_instance_id_or_domain: "qobuz" });
  // The artist is now hers to list by uri too, as from a search.
  assert.equal((await call("/api/search/artist?uri=" + encodeURIComponent("qobuz://artist/a1"), { profile: SIS })).json.results.length, 1);
  // A record on her wall works the same; an explicit one in the store does not.
  crateStore.upsertAlbum(db, crateStore.fromMassAlbum(maAlbum(11, false)));
  assert.equal((await call("/api/search/artist?album=" + encodeURIComponent("qobuz://album/11"), { profile: SIS })).json.artist.name, "Artist11x");
  crateStore.upsertAlbum(db, crateStore.fromMassAlbum(maAlbum(2, true)));
  assert.equal((await call("/api/search/artist?album=" + encodeURIComponent("qobuz://album/2"), { profile: SIS })).json.artist, null);
  // A blocked artist is not offered.
  block(db, { kind: "artist", artist: "Artist11x", title: null, uri: null });
  assert.equal((await call("/api/search/artist?album=" + encodeURIComponent("qobuz://album/11"), { profile: SIS })).json.artist, null);
  // His kiosk: 403.
  assert.equal((await call("/api/search/artist?album=" + encodeURIComponent("qobuz://album/1"), { profile: KID })).status, 403);
});

/* ── her playlists in /admin (playlistAdmin.ts, 0.9.43) ─────────────── */

test("/admin lists her playlists with how each stands in her shop, and flags one that went empty or is gone", async (t) => {
  const { db, call } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/101", "qobuz://playlist/303"]);
  setPlaylistLabel(db, SIS, "qobuz://playlist/101", "Enx");
  const r = await call(`/api/review/playlists?profile=${SIS}`);
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.list.map((e: { uri: string; label: string | null; name: string | null; records: number; status: string }) => [e.uri, e.label, e.name, e.records, e.status]), [
    ["qobuz://playlist/101", "Enx", "Lista Enx", 3, "ok"],
    ["qobuz://playlist/303", null, null, 0, "unknown"],
  ]);
  assert.equal((await call(`/api/review/playlists?profile=${KID}`)).status, 409, "his crate has one door");
});

test("/admin searches MA for playlists, Qobuz's own first, each once under its domain uri", async (t) => {
  const { call } = await serve(t);
  const r = await call(`/api/review/playlists/search?profile=${SIS}&q=lista`);
  assert.deepEqual(r.json.results.map((h: { uri: string; owner: string }) => [h.uri, h.owner]), [
    ["qobuz://playlist/101", "Qobuz Nordic"],
    ["qobuz://playlist/202", "someone"],
  ]);
});

test("/admin previews a playlist: its songs, the explicit ones her filter takes out, its records", async (t) => {
  const { call } = await serve(t);
  const p = (await call(`/api/review/playlists/preview?profile=${SIS}&uri=${encodeURIComponent("qobuz://playlist/101")}`)).json;
  assert.deepEqual([p.name, p.songs, p.explicit, p.records], ["Lista Enx", 9, 1, 7]);
  assert.equal((await call(`/api/review/playlists/preview?profile=${SIS}&uri=${encodeURIComponent("qobuz://playlist/303")}`)).status, 404);
});

test("/admin saves the whole list at once: order, row names and headings; a bad list changes nothing", async (t) => {
  const { db, call } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/101"]);
  const base = [{ uri: "qobuz://playlist/101", label: "", group: "" }];
  const ok = await call(`/api/review/playlists?profile=${SIS}`, { method: "PUT", body: { base, list: [
    { uri: "qobuz://playlist/202", label: "Tox", group: "Nytt" }, { uri: "qobuz://playlist/101", label: "", group: "" },
  ] } });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.json.list, [{ uri: "qobuz://playlist/202", label: "Tox", group: "Nytt" }, { uri: "qobuz://playlist/101", label: null, group: null }]);
  const bad = await call(`/api/review/playlists?profile=${SIS}`, { method: "PUT", body: { base: ok.json.list, list: [{ uri: "qobuz://album/1" }] } });
  assert.equal(bad.status, 400);
  const rowsNow = (await call("/api/playlists", { profile: SIS })).json.rows;
  assert.deepEqual(rowsNow.map((r: { name: string; group: string | null }) => [r.name, r.group]), [["Tox", "Nytt"], ["Lista Enx", null]], "her shop gets the headings");
});

test("an old /admin tab cannot undo newer playlists: a save made from another list is refused, and gets the list as it is", async (t) => {
  const { db, call } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/101", "qobuz://playlist/202"]);
  const old = [{ uri: "qobuz://playlist/101", label: "", group: "" }];
  for (const body of [{ base: old, list: [] }, { list: [] }]) {     // from an old list, and from a page older than this rule
    const r = await call(`/api/review/playlists?profile=${SIS}`, { method: "PUT", body });
    assert.equal(r.status, 409);
    assert.equal(r.json.stale, true);
    assert.deepEqual(r.json.list.map((e: { uri: string }) => e.uri), ["qobuz://playlist/101", "qobuz://playlist/202"]);
  }
  const again = await call(`/api/review/playlists?profile=${SIS}`, { method: "PUT", body: { base: given(await call(`/api/review/playlists?profile=${SIS}`)), list: old } });
  assert.equal(again.status, 200, "the same change, made to the list as it is");
});

test("/admin sets the playlist behind her Topplista (one of our own lists), and refuses what is not a playlist", async (t) => {
  const { call } = await serve(t);
  const ok = await call(`/api/review/topplista?profile=${SIS}`, { method: "PUT", body: { uri: "library://playlist/1960" } });
  assert.equal(ok.json.topplista, "library://playlist/1960");
  assert.equal((await call(`/api/review/playlists?profile=${SIS}`)).json.topplista, "library://playlist/1960");
  assert.equal((await call(`/api/review/topplista?profile=${SIS}`, { method: "PUT", body: { uri: "qobuz://album/1" } })).status, 400);
  assert.equal((await call(`/api/review/topplista?profile=${KID}`, { method: "PUT", body: { uri: "library://playlist/1" } })).status, 409);
  assert.deepEqual((await call(`/api/review/charts?profile=${SIS}`)).json, { lists: [], busy: false, worldMin: 10, verden: false }, "no lists running in this test");
});
