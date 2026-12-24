/**
 * "Topplista · Pop" on her wall, through the real route (herRoutes.ts, chart.ts) and a fake
 * Music Assistant (docs/research/20-qobuz-charts.md).
 *
 *   node --test src/server/
 *
 * The contracts: her brother's kiosk gets nothing and MA is not asked; nothing explicit or
 * blocked leaves the server (the tests read the raw bytes); she may play and pin exactly what
 * the list showed her; and the list is kept across an MA that is away.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Album, Track } from "../ma/types.ts";

const pub = mkdtempSync(join(tmpdir(), "platebunken-chart-"));
writeFileSync(join(pub, "index.html"), "<!doctype html><title>crate</title>");
writeFileSync(join(pub, "her.html"), "<!doctype html><title>veggen</title>");
test.after(() => rmSync(pub, { recursive: true, force: true }));
process.env.PUBLIC_DIR = pub;
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { block } = await import("../store/blocks.ts");
const { setChartPlaylist } = await import("../store/chart.ts");
const { createApp } = await import("./app.ts");
const { forgetSearches, shownTitle } = await import("./openSearch.ts");
const { createChartSource, CHART_TTL_MS, CHART_RETRY_MS } = await import("./chart.ts");
const { MassCommandError } = await import("../ma/client.ts");
const { config } = await import("./config.ts");

const KID = config.profile.id;
const SIS = "child_b";

const image = { type: "thumb", path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" };
const maAlbum = (n: number, explicit: boolean | null, genre = "Pop", extra: Partial<Album> = {}): Album & { media_type: string } => ({
  media_type: "album", item_id: String(n), provider: "qobuz", uri: `qobuz://album/${n}`, name: `Title${n}x`, version: "",
  artists: [{ item_id: `a${n}`, name: `Artist${n}x`, uri: `qobuz://artist/a${n}` }],
  metadata: { images: [image], explicit, genres: [genre] },
  ...extra,
});
const maTrack = (id: string, name: string, albumN: number | null, explicit: boolean | null, artists = [`Artist${albumN}x`]): Track => ({
  item_id: id, uri: `qobuz://track/${id}`, name, track_number: 4, duration: 180,
  artists: artists.map((a, i) => ({ item_id: `ta${id}${i}`, name: a })),
  album: albumN === null ? null : { item_id: String(albumN), name: `Title${albumN}x`, uri: `qobuz://album/${albumN}` },
  metadata: { explicit },
});

/**
 * Qobuz's most-streamed albums as MA 2.11 hands them over, in Qobuz's order:
 * 1 pop clean · 2 pop explicit · 3 jazz · 4 pop unmarked · 5 pop, blocked artist · 6 "Pop/Rock".
 */
const MOST_STREAMED = [maAlbum(1, false), maAlbum(2, true), maAlbum(3, false, "Jazz"), maAlbum(4, null), maAlbum(5, false), maAlbum(6, false, "Pop/Rock")];

interface FakeMa { calls: { cmd: string; args: Record<string, unknown> }[]; answers: Record<string, unknown>; away: boolean }

async function serve(t: { after: (fn: () => void) => void }) {
  forgetSearches();
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  block(db, { kind: "artist", artist: "Artist5x", title: null, uri: null });
  const ma: FakeMa = { calls: [], answers: {}, away: false };
  const client = {
    async command<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      ma.calls.push({ cmd, args });
      const a = ma.answers[cmd];
      if (typeof a === "function") return (a as (x: Record<string, unknown>) => T)(args);
      if (a !== undefined) return a as T;
      throw new Error(`unexpected ${cmd}`);
    },
    queue: () => undefined,
  };
  const clock = { now: 1_000_000 };
  const chart = createChartSource(CHART_TTL_MS, () => clock.now);
  const server: Server = createServer(createApp(db, { ma: async () => { if (ma.away) throw new Error("away"); return client; }, chart } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, opts: { body?: unknown; profile?: string } = {}) => {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    if (opts.profile) headers["x-platebunken-profile"] = opts.profile;
    const r = await fetch(base + path, { method: opts.body !== undefined ? "POST" : "GET", headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
    const text = await r.text();
    return { status: r.status, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
  };
  const asked = (cmd: string) => ma.calls.filter((c) => c.cmd === cmd);
  return { db, ma, call, clock, asked };
}

type Item = { place: number; album: { uri: string; title: string; artist: string; pinned: boolean; cover: { sm: string } | null }; track: { uri: string; title: string; artist: string; n: number | null } | null };
const items = (r: { json: { items: Item[] } }) => r.json.items;

test("her brother's kiosk has no chart: 403, and Music Assistant is not asked", async (t) => {
  const { ma, call } = await serve(t);
  ma.answers["music/recommendations/items"] = MOST_STREAMED;
  for (const profile of [KID, undefined]) {
    const r = await call("/api/chart", { profile });
    assert.equal(r.status, 403);
    assert.ok(!r.text.includes("album/"), "nothing of the list in the refusal");
  }
  assert.equal(ma.calls.length, 0);
});

test("MA 2.10: Qobuz has no rows, the answer is an empty list and never an error", async (t) => {
  const { ma, call, asked } = await serve(t);
  ma.answers["music/recommendations/items"] = [];
  const r = await call("/api/chart", { profile: SIS });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { items: [] });
  assert.deepEqual(asked("music/recommendations/items")[0].args, { provider: "qobuz", item_id: "most_streamed" });
});

test("Music Assistant away with nothing kept, or a command it does not know: an empty list", async (t) => {
  const { ma, call, clock } = await serve(t);
  ma.away = true;
  assert.deepEqual((await call("/api/chart", { profile: SIS })).json, { items: [] });
  ma.away = false; // no answer registered: the fake throws, as MA does for an unknown command
  clock.now += CHART_RETRY_MS + 1;
  const r = await call("/api/chart", { profile: SIS });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { items: [] });
});

test("most streamed on Qobuz, the pop ones, in Qobuz's order; explicit and blocked never leave the server", async (t) => {
  const { ma, call } = await serve(t);
  ma.answers["music/recommendations/items"] = MOST_STREAMED;
  const r = await call("/api/chart", { profile: SIS });
  assert.equal(r.status, 200);
  assert.deepEqual(items(r).map((x) => [x.place, x.album.uri]), [[1, "qobuz://album/1"], [2, "qobuz://album/4"], [3, "qobuz://album/6"]]);
  assert.deepEqual({ title: items(r)[0].album.title, artist: items(r)[0].album.artist, track: items(r)[0].track, pinned: items(r)[0].album.pinned },
    { title: "Title1x", artist: "Artist1x", track: null, pinned: false });
  assert.match(items(r)[0].album.cover!.sm, /imageproxy/);
  for (const gone of ["album/2", "Title2x", "album/3", "Title3x", "album/5", "Artist5x"]) assert.ok(!r.text.includes(gone), `${gone} left the server`);
});

test("she may play and pin exactly what the list showed, and nothing else", async (t) => {
  const { db, ma, call } = await serve(t);
  ma.answers["music/recommendations/items"] = MOST_STREAMED;
  // Before the list was shown, nothing on it is known to her.
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "qobuz://album/1", step: 3, steps: 7 } })).status, 403);
  await call("/api/chart", { profile: SIS });
  assert.equal(crateStore.getAlbum(db, "qobuz://album/1"), null, "showing the list wrote nothing down");
  // No speaker is configured here, so a play that passes the gate is a 503 and a refused one a 403.
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "qobuz://album/1", step: 3, steps: 7 } })).status, 503);
  for (const n of [2, 3, 5]) {
    assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: `qobuz://album/${n}`, step: 3, steps: 7 } })).status, 403, `album ${n}`);
    assert.equal((await call("/api/pin", { profile: SIS, body: { uri: `qobuz://album/${n}` } })).status, 403, `album ${n}`);
  }
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/4" } })).status, 200);
  assert.equal(items(await call("/api/chart", { profile: SIS }))[1].album.pinned, true, "drawn as on her wall");
  assert.equal(shownTitle(SIS, "qobuz://album/6"), "Title6x. Artist6x", "Les opp has its words");
  // His kiosk still cannot start what her list showed.
  assert.equal((await call("/api/speaker/play", { profile: KID, body: { uri: "qobuz://album/1", step: 3, steps: 7 } })).status, 403);
});

test("the list is asked for once, kept three hours, and kept longer when MA cannot say", async (t) => {
  const { db, ma, call, clock, asked } = await serve(t);
  ma.answers["music/recommendations/items"] = MOST_STREAMED;
  await call("/api/chart", { profile: SIS });
  await call("/api/chart", { profile: SIS });
  assert.equal(asked("music/recommendations/items").length, 1);

  // A parent blocks an artist: the kept list is judged again on every request, without MA.
  block(db, { kind: "artist", artist: "Artist6x", title: null, uri: null });
  assert.deepEqual(items(await call("/api/chart", { profile: SIS })).map((x) => x.album.uri), ["qobuz://album/1", "qobuz://album/4"]);
  assert.equal(asked("music/recommendations/items").length, 1);

  // Stale and MA fails, or answers with nothing: the last good list stays.
  clock.now += CHART_TTL_MS + 1;
  ma.answers["music/recommendations/items"] = () => { throw new Error("timeout"); };
  assert.equal(items(await call("/api/chart", { profile: SIS })).length, 2);
  assert.equal(asked("music/recommendations/items").length, 2);
  // And MA is not asked again on every load while it is down.
  await call("/api/chart", { profile: SIS });
  assert.equal(asked("music/recommendations/items").length, 2);
  clock.now += CHART_RETRY_MS + 1;
  ma.answers["music/recommendations/items"] = [];
  assert.equal(items(await call("/api/chart", { profile: SIS })).length, 2);
  ma.away = true;
  clock.now += CHART_TTL_MS;
  assert.equal(items(await call("/api/chart", { profile: SIS })).length, 2, "MA away: the kept list");
  // MA back with a new list: that one, at the next retry.
  ma.away = false;
  clock.now += CHART_RETRY_MS + 1;
  ma.answers["music/recommendations/items"] = [maAlbum(7, false), maAlbum(1, false)];
  assert.deepEqual(items(await call("/api/chart", { profile: SIS })).map((x) => x.album.uri), ["qobuz://album/7", "qobuz://album/1"]);
});

/**
 * A playlist the parent chose (`pb profile <id> --chart set <uri>`), in its own order:
 * shown: Song1 (album 1) · Song4 (album 4, unmarked) · Song6 (album 6).
 * dropped: Song2 explicit itself · Song3 on explicit album 2 · Song5 by blocked Artist5x ·
 * Song7 with no album · Song8 whose album MA no longer finds · Song9 featuring Artist5x.
 */
const PLAYLIST = [
  maTrack("t1", "Song1x", 1, false), maTrack("t2", "Song2x", 6, true), maTrack("t3", "Song3x", 2, false),
  maTrack("t4", "Song4x", 4, null), maTrack("t5", "Song5x", 5, false), maTrack("t7", "Song7x", null, false),
  maTrack("t8", "Song8x", 8, false), maTrack("t9", "Song9x", 6, false, ["Artist6x", "Artist5x"]), maTrack("t6", "Song6x", 6, false),
];
function withPlaylist(ma: FakeMa): void {
  ma.answers["music/playlists/playlist_tracks"] = PLAYLIST;
  ma.answers["music/item_by_uri"] = (a: Record<string, unknown>) => {
    const n = Number(String(a.uri).split("/").pop());
    if (n === 8) throw new MassCommandError("not found", "2");
    return maAlbum(n, n === 2 ? true : n === 4 ? null : false, "Rock"); // a chosen playlist is not sorted by genre
  };
}

test("a playlist the parent chose is the list: its songs in its order, each through the gate with its album", async (t) => {
  const { db, ma, call, asked } = await serve(t);
  setChartPlaylist(db, SIS, "qobuz://playlist/777");
  withPlaylist(ma);
  const r = await call("/api/chart", { profile: SIS });
  assert.deepEqual(asked("music/playlists/playlist_tracks")[0].args, { item_id: "777", provider_instance_id_or_domain: "qobuz" });
  assert.equal(asked("music/recommendations/items").length, 0, "the parent's choice is the only source asked");
  assert.deepEqual(items(r).map((x) => [x.place, x.track?.title, x.album.uri]), [[1, "Song1x", "qobuz://album/1"], [2, "Song4x", "qobuz://album/4"], [3, "Song6x", "qobuz://album/6"]]);
  assert.deepEqual(items(r)[0].track, { uri: "qobuz://track/t1", title: "Song1x", artist: "Artist1x", n: 4 });
  for (const gone of ["Song2x", "Song3x", "Song5x", "Song7x", "Song8x", "Song9x", "track/t2", "track/t3", "track/t5", "track/t8", "track/t9", "album/2", "album/5", "album/8", "Artist5x", "playlist/777"]) {
    assert.ok(!r.text.includes(gone), `${gone} left the server`);
  }
  // Enter plays the song's album from that song: the gate takes what was shown, and only that.
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "qobuz://album/6", startUri: "qobuz://track/t6", step: 3, steps: 7 } })).status, 503);
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "qobuz://album/2", startUri: "qobuz://track/t3", step: 3, steps: 7 } })).status, 403);
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: "qobuz://playlist/777", step: 3, steps: 7 } })).status, 403, "the playlist itself is not hers to start");
  assert.equal(shownTitle(SIS, "qobuz://track/t4"), "Song4x. Artist4x");
  // Kept: a second load asks MA nothing more.
  const before = ma.calls.length;
  await call("/api/chart", { profile: SIS });
  assert.equal(ma.calls.length, before);
  // One record blocked by a parent (pb block album): gone from the kept list on the next load, the artist's others stay.
  block(db, { kind: "album", artist: "Artist4x", title: "Title4x", uri: "qobuz://album/4" });
  assert.deepEqual(items(await call("/api/chart", { profile: SIS })).map((x) => x.album.uri), ["qobuz://album/1", "qobuz://album/6"]);
});

test("at most ten places, and a release or a song is listed once", async (t) => {
  const { ma, call } = await serve(t);
  ma.answers["music/recommendations/items"] = [...Array.from({ length: 14 }, (_, i) => maAlbum(20 + i, false)), maAlbum(20, false)];
  const r = await call("/api/chart", { profile: SIS });
  assert.deepEqual(items(r).map((x) => x.place), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});
