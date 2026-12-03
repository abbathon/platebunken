/**
 * What she can do on her wall beyond playing and pinning, through the real routes
 * (herRoutes.ts): take a record down and hang it up again, step back in a story, the sleep
 * timer, her own shelves, sending a record to her brother's review queue, and Les opp.
 *
 *   node --test src/server/
 *
 * Two contracts above the rest. Nothing here gives her brother's kiosk (the approval profile)
 * a new door: every route answers him 403 and changes nothing. And nothing explicit or
 * blocked reaches her by a new path: the tests look at the raw bytes of the answers.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Album, PlayerQueue } from "../ma/types.ts";

const pub = mkdtempSync(join(tmpdir(), "platebunken-wall-"));
writeFileSync(join(pub, "index.html"), "<!doctype html><title>crate</title>");
writeFileSync(join(pub, "her.html"), "<!doctype html><title>veggen</title>");
test.after(() => rmSync(pub, { recursive: true, force: true }));
process.env.PUBLIC_DIR = pub;
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;
process.env.NOTE_PIN = "246810";

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile, setProfileSettings } = await import("../store/profiles.ts");
const { block } = await import("../store/blocks.ts");
const { createApp } = await import("./app.ts");
const { forgetSearches } = await import("./openSearch.ts");
const { config } = await import("./config.ts");
const { createSleepRunner, maSleepRoom, FADE_MS, RADIO_MS } = await import("./sleepRunner.ts");

const KID = config.profile.id;
const SIS = "child_b";
const SPEAKER = "her-speaker";

const image = { type: "thumb", path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" };
const maAlbum = (n: number, explicit: boolean | null | undefined, extra: Partial<Album> = {}): Album => ({
  item_id: String(n), provider: "qobuz", uri: `qobuz://album/${n}`, name: `Title${n}x`, version: "",
  artists: [{ item_id: `a${n}`, name: `Artist${n}x`, uri: `qobuz://artist/a${n}` }],
  metadata: explicit === undefined ? { images: [image] } : { images: [image], explicit },
  ...extra,
});
/** 1 clean, 2 explicit, 3 unmarked, 5 clean but its artist is blocked, 6 clean. */
const CATALOGUE: Album[] = [maAlbum(1, false), maAlbum(2, true), maAlbum(3, null), maAlbum(5, false), maAlbum(6, false)];

interface FakeMa {
  calls: { cmd: string; args: Record<string, unknown> }[];
  queue?: PlayerQueue;
  volume?: number | null;
  /** Answers by command name; a function gets the arguments. */
  answers: Record<string, unknown>;
}

function fakeMa(state: FakeMa) {
  return async () => ({
    async command<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      state.calls.push({ cmd, args });
      const a = state.answers[cmd];
      if (typeof a === "function") return (a as (x: Record<string, unknown>) => T)(args);
      if (a !== undefined) return a as T;
      if (cmd === "music/search") return { albums: CATALOGUE } as T;
      if (cmd === "players/cmd/volume_set") { state.volume = Number(args.volume_level); return null as T; }
      if (cmd.startsWith("players/cmd/") || cmd.startsWith("player_queues/")) return null as T;
      throw new Error(`unexpected ${cmd}`);
    },
    queue: (id: string) => (state.queue && state.queue.queue_id === id ? state.queue : undefined),
    player: (id: string) => (id === SPEAKER && state.volume !== undefined ? { player_id: id, volume_level: state.volume } as never : undefined),
  });
}

type Speech = { configured: boolean; audioUrl(t: string, v?: unknown): Promise<string | null> };

async function serve(t: { after: (fn: () => void) => void }, deps: { speech?: Speech; sleep?: unknown } = {}) {
  forgetSearches();
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  setProfileSettings(db, SIS, { playerId: SPEAKER });
  block(db, { kind: "artist", artist: "Artist5x", title: null, uri: null });
  const ma: FakeMa = { calls: [], answers: {} };
  // The sleep timer's loop (sleepRunner.ts), on the same fake speaker; the tests tick it by hand.
  const sleep = createSleepRunner(db, maSleepRoom(fakeMa(ma)));
  const server: Server = createServer(createApp(db, { ma: fakeMa(ma), sleep, ...deps } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, opts: { body?: unknown; profile?: string; method?: string } = {}) => {
    const headers: Record<string, string> = {};
    if (path.startsWith("/api/review")) headers["x-platebunken-pin"] = "246810";
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    if (opts.profile) headers["x-platebunken-profile"] = opts.profile;
    const r = await fetch(base + path, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await r.text();
    return { status: r.status, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
  };
  /** A record on her wall, the way she puts it there: found in search, then pinned. */
  const hang = async (n: number) => {
    await call("/api/search?q=artist", { profile: SIS });
    const uri = `qobuz://album/${n}`;
    assert.equal((await call("/api/pin", { profile: SIS, body: { uri } })).status, 200);
    crateStore.setTracks(db, uri, [{ n: 1, title: "One", uri: `qobuz://track/${n}1` }, { n: 2, title: "Two", uri: `qobuz://track/${n}2` }]);
    return uri;
  };
  const wall = async () => ((await call("/api/crate", { profile: SIS })).json.slots as { album: { uri: string; tracks: { favouriteManual: boolean }[] } }[]);
  return { db, ma, call, hang, wall, sleep };
}

/** His crate with one approved record, as the page gets it; for "nothing of his changed". */
function hisRecord(db: ReturnType<typeof openStore>): string {
  const a = { uri: "qobuz://album/90", provider: "qobuz", itemId: "90", artist: "His", title: "Record", year: 1990, coverProxyId: "c", explicit: null };
  crateStore.upsertAlbum(db, a);
  crateStore.setTracks(db, a.uri, [{ n: 1, title: "One" }]);
  crateStore.suggest(db, a.uri, "seed");
  crateStore.approve(db, KID, a.uri);
  crateStore.release(db, KID, 1);
  return a.uri;
}

/* ── taking a record down, and hanging it up again ─────────────────────── */

test("she takes a record down and it leaves her wall; pinning it again puts it back with its hearts", async (t) => {
  const { db, call, hang, wall } = await serve(t);
  const uri = await hang(1);
  await hang(6);
  await call("/api/favourite", { profile: SIS, body: { uri, track: 2, on: true } });

  const down = await call("/api/unpin", { profile: SIS, body: { uri } });
  assert.equal(down.status, 200);
  assert.deepEqual(down.json, { ok: true });
  assert.deepEqual((await wall()).map((s) => s.album.uri), ["qobuz://album/6"]);

  // Z on the page is the pin she already has: the record returns to its own place.
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri } })).status, 200);
  const back = await wall();
  assert.deepEqual(back.map((s) => s.album.uri), [uri, "qobuz://album/6"]);
  assert.deepEqual(back[0].album.tracks.map((x) => x.favouriteManual), [false, true], "her heart is still on the song");
  assert.equal(crateStore.crate(db, SIS).length, 2, "and no new position was spent");
});

test("a record she took down stays in Hva spilte jeg?, and can still be played", async (t) => {
  const { db, call, hang } = await serve(t);
  const { recordListen } = await import("../store/stats.ts");
  const uri = await hang(1);
  recordListen(db, SIS, { albumUri: uri, trackUri: null, trackNumber: 1, startedAt: new Date(), heardSec: 90, durationSec: 120, completed: false, deliberate: true });
  await call("/api/unpin", { profile: SIS, body: { uri } });
  const items = (await call("/api/history", { profile: SIS })).json.items;
  assert.equal(items.length, 1);
  assert.equal(items[0].album, uri);
  // No speaker is configured in this file's environment, so a play that passes the gate is a 503.
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri, step: 3, steps: 7 } })).status, 503);
});

test("taking down a record that is not on her wall is a quiet no", async (t) => {
  const { call } = await serve(t);
  const r = await call("/api/unpin", { profile: SIS, body: { uri: "qobuz://album/404" } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: false });
  assert.equal((await call("/api/unpin", { profile: SIS, body: {} })).status, 400);
});

test("his kiosk cannot take a record off his crate: 403, and the crate is byte for byte the same", async (t) => {
  const { db, call } = await serve(t);
  const uri = hisRecord(db);
  const before = (await call("/api/crate")).text;
  const r = await call("/api/unpin", { body: { uri } });
  assert.equal(r.status, 403);
  assert.equal((await call("/api/crate")).text, before);
});

/* ── ten seconds back, for stories only ─────────────────────────────────── */

const storyQueue = (over: Partial<PlayerQueue> = {}, uri = "podcastfeed--Ab1://podcast_episode/5", duration: number | null = 600): PlayerQueue => ({
  queue_id: SPEAKER, display_name: "", active: true, available: true, items: 1, state: "paused",
  current_index: 0, index_in_buffer: 0, elapsed_time: 100, elapsed_time_last_updated: 0,
  current_item: { queue_item_id: "q", name: "x", duration, media_item: { item_id: "5", uri, name: "Episode", duration: duration ?? undefined, metadata: {} } },
  next_item: null, flow_mode: false, shuffle_enabled: false, repeat_mode: "off", ...over,
});
const seeks = (ma: FakeMa) => ma.calls.filter((c) => c.cmd === "player_queues/seek").map((c) => c.args);

test("comma and full stop: ten seconds back and forward in a story, as one seek on her own queue", async (t) => {
  const { ma, call } = await serve(t);
  ma.queue = storyQueue();
  assert.equal((await call("/api/speaker/now", { profile: SIS })).json.seek, true, "the page is told it can step in this one");
  const back = await call("/api/speaker/seek", { profile: SIS, body: { by: -10 } });
  assert.deepEqual(back.json, { ok: true, position: 90 });
  assert.deepEqual((await call("/api/speaker/seek", { profile: SIS, body: { by: 10 } })).json, { ok: true, position: 110 });
  assert.deepEqual(seeks(ma), [{ queue_id: SPEAKER, position: 90 }, { queue_id: SPEAKER, position: 110 }]);
});

test("a step never leaves the story: it stops at the start and just before the end", async (t) => {
  const { ma, call } = await serve(t);
  ma.queue = storyQueue({ elapsed_time: 4 });
  assert.equal((await call("/api/speaker/seek", { profile: SIS, body: { by: -10 } })).json.position, 0);
  ma.queue = storyQueue({ elapsed_time: 596 });
  assert.equal((await call("/api/speaker/seek", { profile: SIS, body: { by: 10 } })).json.position, 598);
  // While it plays, the position is the snapshot plus the time since (the snapshot does not tick).
  ma.queue = storyQueue({ state: "playing", elapsed_time: 100, elapsed_time_last_updated: Date.now() / 1000 - 30 });
  const p = (await call("/api/speaker/seek", { profile: SIS, body: { by: -10 } })).json.position;
  assert.ok(p >= 119 && p <= 122, `about 120, got ${p}`);
});

test("an audiobook steps too; a song, a station and silence do not, and MA is not asked", async (t) => {
  const { ma, call } = await serve(t);
  ma.queue = storyQueue({}, "audiobookshelf://audiobook/9");
  assert.equal((await call("/api/speaker/seek", { profile: SIS, body: { by: -10 } })).json.ok, true);
  const before = seeks(ma).length;
  for (const q of [storyQueue({}, "qobuz://track/1"), storyQueue({}, "radiobrowser://radio/abc", null), undefined]) {
    ma.queue = q;
    const r = await call("/api/speaker/seek", { profile: SIS, body: { by: -10 } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { ok: false });
    if (q) assert.equal("seek" in (await call("/api/speaker/now", { profile: SIS })).json, false);
  }
  assert.equal(seeks(ma).length, before);
});

test("a step is ten seconds, nothing else; and his kiosk has no such key", async (t) => {
  const { ma, call } = await serve(t);
  ma.queue = storyQueue();
  for (const by of [5, 600, "10", null]) assert.equal((await call("/api/speaker/seek", { profile: SIS, body: { by } })).status, 400);
  assert.equal((await call("/api/speaker/seek", { body: { by: -10 } })).status, 403);
  assert.deepEqual(seeks(ma), []);
});

/* ── the sleep timer: Siste plate ───────────────────────────────────────── */

const trackQueue = (index: number, elapsed: number, over: Partial<PlayerQueue> = {}, album = "qobuz://album/1"): PlayerQueue => ({
  queue_id: SPEAKER, display_name: "", active: true, available: true, items: 3, state: "playing",
  current_index: index, index_in_buffer: index, elapsed_time: elapsed, elapsed_time_last_updated: Date.now() / 1000,
  current_item: { queue_item_id: `q${index}`, name: "x", media_item: {
    item_id: `t${index}`, uri: `qobuz://track/${index}`, name: "Song", track_number: index + 1, duration: 200, metadata: {},
    album: { item_id: "1", name: "Record", uri: album }, artists: [{ item_id: "a", name: "Singer" }],
  } },
  next_item: null, flow_mode: false, shuffle_enabled: false, repeat_mode: "off", ...over,
});
const cmds = (ma: FakeMa, cmd: string) => ma.calls.filter((c) => c.cmd === cmd).map((c) => c.args);
const sleepOn = (call: Awaited<ReturnType<typeof serve>>["call"], on: boolean) => call("/api/speaker/sleep", { profile: SIS, body: { on } });

test("Stopp etter denne plata: the moon sets with the record, the last two minutes fade, and the wall is left dark", async (t) => {
  const { ma, call, sleep } = await serve(t);
  ma.volume = 40;
  ma.queue = trackQueue(0, 100);
  const on = (await sleepOn(call, true)).json;
  assert.deepEqual({ on: on.on, mode: on.mode, fading: on.fading, asleep: on.asleep }, { on: true, mode: "record", fading: false, asleep: false });
  assert.equal(on.progress, 0);

  // The second of three songs: the moon is on its way, and nothing touches the volume.
  ma.queue = trackQueue(1, 100);
  await sleep.tick();
  const mid = (await call("/api/speaker/sleep", { profile: SIS })).json;
  assert.ok(mid.progress > 0.3 && mid.progress < 0.7, `half way or so, got ${mid.progress}`);
  assert.deepEqual(cmds(ma, "players/cmd/volume_set"), []);

  // The last song with a minute left: half way down from her level.
  ma.queue = trackQueue(2, 140);
  await sleep.tick();
  const vol = cmds(ma, "players/cmd/volume_set").at(-1)!;
  assert.equal(vol.player_id, SPEAKER);
  assert.ok(Number(vol.volume_level) >= 18 && Number(vol.volume_level) <= 23, `about 20 of her 40, got ${vol.volume_level}`);
  assert.equal((await call("/api/speaker/sleep", { profile: SIS })).json.fading, true);

  // The record ends by itself. Her own level is put back for tomorrow, and the wall sleeps.
  ma.queue = trackQueue(2, 200, { state: "idle" });
  await sleep.tick();
  assert.equal(ma.volume, 40);
  assert.deepEqual(cmds(ma, "players/cmd/pause"), [], "nothing to stop: a record ends when it ends");
  const end = (await call("/api/speaker/sleep", { profile: SIS })).json;
  assert.deepEqual({ on: end.on, asleep: end.asleep }, { on: false, asleep: true });
});

test("radio has no end: it stops after half an hour, fading over the last two minutes", async (t) => {
  const { ma, call, sleep } = await serve(t);
  ma.volume = 40;
  ma.queue = storyQueue({ state: "playing" }, "radiobrowser://radio/p3", null);
  const start = Date.now();
  assert.equal((await sleepOn(call, true)).json.mode, "time");
  await sleep.tick(start + RADIO_MS / 2);
  const half = (await call("/api/speaker/sleep", { profile: SIS })).json;
  assert.ok(half.progress > 0.45 && half.progress < 0.55);
  assert.deepEqual(cmds(ma, "players/cmd/volume_set"), []);

  await sleep.tick(start + RADIO_MS - FADE_MS / 2);
  assert.ok(ma.volume! >= 18 && ma.volume! <= 23, `about 20, got ${ma.volume}`);
  await sleep.tick(start + RADIO_MS + 1000);
  assert.deepEqual(cmds(ma, "players/cmd/pause"), [{ player_id: SPEAKER }]);
  const order = ma.calls.map((c) => c.cmd).filter((c) => c.startsWith("players/cmd/"));
  assert.deepEqual(order.slice(-2), ["players/cmd/pause", "players/cmd/volume_set"], "silence first, then her level back");
  assert.equal(ma.volume, 40);
  assert.equal((await call("/api/speaker/sleep", { profile: SIS })).json.asleep, true);
});

test("M again takes it back, also in the middle of the fade: her volume returns at once", async (t) => {
  const { ma, call, sleep } = await serve(t);
  ma.volume = 40;
  ma.queue = trackQueue(2, 150);
  await sleepOn(call, true);
  await sleep.tick();
  assert.ok(ma.volume! < 40);
  const off = (await sleepOn(call, false)).json;
  assert.deepEqual({ on: off.on, asleep: off.asleep, fading: off.fading }, { on: false, asleep: false, fading: false });
  assert.equal(ma.volume, 40);
  await sleep.tick();
  assert.equal(ma.volume, 40, "and it stays there");
});

test("she puts on another record: this one was not the last, and the timer is gone", async (t) => {
  const { ma, call, sleep } = await serve(t);
  ma.volume = 40;
  ma.queue = trackQueue(2, 150);
  await sleepOn(call, true);
  await sleep.tick();
  ma.queue = trackQueue(0, 5, {}, "qobuz://album/6");
  await sleep.tick();
  assert.equal(ma.volume, 40);
  const v = (await call("/api/speaker/sleep", { profile: SIS })).json;
  assert.deepEqual({ on: v.on, asleep: v.asleep }, { on: false, asleep: false });
});

test("the timer outlives a restart of the server, and a touch wakes a sleeping wall", async (t) => {
  const { db, ma, call, sleep } = await serve(t);
  ma.volume = 40;
  ma.queue = trackQueue(0, 10);
  await sleepOn(call, true);
  const again = createSleepRunner(db, maSleepRoom(fakeMa(ma)));
  assert.equal(again.view(SIS).on, true);
  assert.equal(again.view(SIS).mode, "record");
  // Asleep, then her key: the page posts on:false and the wall is hers again.
  ma.queue = trackQueue(2, 200, { state: "idle" });
  await sleep.tick();
  assert.equal((await call("/api/speaker/sleep", { profile: SIS })).json.asleep, true);
  assert.equal((await sleepOn(call, false)).json.asleep, false);
});

test("with nothing on there is nothing to stop; and his kiosk has no sleep timer", async (t) => {
  const { ma, call } = await serve(t);
  const none = (await sleepOn(call, true)).json;
  assert.deepEqual({ on: none.on, asleep: none.asleep }, { on: false, asleep: false });
  ma.queue = trackQueue(0, 10);
  assert.equal((await call("/api/speaker/sleep", { body: { on: true } })).status, 403);
  assert.equal((await call("/api/speaker/sleep")).status, 403);
  assert.equal((await call("/api/speaker/sleep", { profile: SIS, body: { on: "yes" } })).status, 400);
});

/* ── Send til lillebror ─────────────────────────────────────────────────── */

const send = (call: Awaited<ReturnType<typeof serve>>["call"], uri: string) => call("/api/send-to-brother", { profile: SIS, body: { uri } });
const pendingFor = (db: ReturnType<typeof openStore>) => crateStore.reviewQueue(db).map((q) => q.album.uri);

test("a record she sends lands in the parent's review queue for him, and nowhere near his crate", async (t) => {
  const { db, call, hang } = await serve(t);
  hisRecord(db);
  const uri = await hang(1);
  // What he can see and press. (`counts` is the parent's view of the store, and its pending goes up by one.)
  const his = async () => { const c = (await call("/api/crate")).json; return JSON.stringify([c.slots, c.shelves, c.billboard]); };
  const before = await his();
  const r = await send(call, uri);
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.deepEqual(pendingFor(db), [uri], "undecided, waiting for a grown-up");
  assert.equal(await his(), before, "his crate shows exactly what it did");
  assert.equal((await call("/api/crate")).json.counts.pending, 1);
  assert.equal(crateStore.waitingToRelease(db, KID).length, 0, "and nothing is approved on his behalf");
});

test("three a day, said plainly; the same record twice is one", async (t) => {
  const { db, call } = await serve(t);
  await call("/api/search?q=artist", { profile: SIS });
  for (const n of [1, 3, 6]) await call("/api/pin", { profile: SIS, body: { uri: `qobuz://album/${n}` } });
  crateStore.upsertAlbum(db, { uri: "qobuz://album/7", provider: "qobuz", itemId: "7", artist: "Artist7x", title: "Title7x", explicit: false, coverProxyId: "p" });
  assert.equal((await send(call, "qobuz://album/1")).json.ok, true);
  assert.equal((await send(call, "qobuz://album/1")).json.ok, true, "again: still sent, not counted twice");
  assert.equal((await send(call, "qobuz://album/3")).json.ok, true);
  assert.equal((await send(call, "qobuz://album/6")).json.ok, true);
  const fourth = await send(call, "qobuz://album/7");
  assert.equal(fourth.status, 429);
  assert.deepEqual(fourth.json, { ok: false, reason: "cap" });
  assert.equal(pendingFor(db).includes("qobuz://album/7"), false);
});

test("what she may not play she cannot send: explicit, blocked and unknown records are refused", async (t) => {
  const { db, call } = await serve(t);
  await call("/api/search?q=artist", { profile: SIS });
  for (const a of [maAlbum(2, true), maAlbum(5, false)]) crateStore.upsertAlbum(db, crateStore.fromMassAlbum(a));
  for (const uri of ["qobuz://album/2", "qobuz://album/5", "qobuz://album/404"]) {
    assert.equal((await send(call, uri)).status, 403, uri);
  }
  assert.deepEqual(pendingFor(db), []);
});

test("a record he already has is not sent again; and his kiosk cannot send anything", async (t) => {
  const { db, call } = await serve(t);
  const his = hisRecord(db);
  const r = await send(call, his);
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: false, reason: "has" });
  assert.equal((await call("/api/send-to-brother", { body: { uri: his } })).status, 403);
});

/* ── her own shelves ────────────────────────────────────────────────────── */

const shelfCall = (call: Awaited<ReturnType<typeof serve>>["call"], path: string, body?: unknown) => call(`/api/wall-shelves${path}`, { profile: SIS, body });

test("she makes a shelf, puts a pinned record on it, renames it and takes it away", async (t) => {
  const { call, hang, wall } = await serve(t);
  const uri = await hang(1);
  assert.deepEqual((await shelfCall(call, "")).json, { shelves: [], max: 4 });
  const made = await shelfCall(call, "", { name: "  Dansemusikk " });
  assert.equal(made.status, 200);
  assert.deepEqual(made.json, { ok: true, id: 1, shelves: [{ id: 1, name: "Dansemusikk", albums: [] }], max: 4 });
  assert.deepEqual((await shelfCall(call, "/place", { uri, shelf: 1 })).json.shelves, [{ id: 1, name: "Dansemusikk", albums: [uri] }]);
  assert.equal((await shelfCall(call, "/rename", { id: 1, name: "Disko" })).json.shelves[0].name, "Disko");
  assert.deepEqual((await shelfCall(call, "/place", { uri, shelf: null })).json.shelves[0].albums, []);
  assert.deepEqual((await shelfCall(call, "/remove", { id: 1 })).json, { ok: true, shelves: [], max: 4 });
  assert.equal((await wall()).length, 1, "the record never left her wall");
});

test("a name that cannot be one, a fifth shelf, and a record that is not on her wall are refused", async (t) => {
  const { db, call } = await serve(t);
  for (const name of ["<img src=x onerror=alert(1)>", "", "x".repeat(25), 12]) {
    const r = await shelfCall(call, "", { name });
    assert.equal(r.status, 400);
    assert.equal(r.json.reason, "name");
  }
  for (const name of ["En", "To", "Tre", "Fire"]) assert.equal((await shelfCall(call, "", { name })).status, 200);
  const fifth = await shelfCall(call, "", { name: "Fem" });
  assert.equal(fifth.status, 409);
  assert.equal(fifth.json.reason, "full");
  // Known to the store and clean, but not pinned: a shelf is not a second way onto the wall.
  crateStore.upsertAlbum(db, crateStore.fromMassAlbum(maAlbum(6, false)));
  const r = await shelfCall(call, "/place", { uri: "qobuz://album/6", shelf: 1 });
  assert.equal(r.json.ok, false);
  assert.deepEqual(r.json.shelves.map((s: { albums: string[] }) => s.albums), [[], [], [], []]);
  assert.equal((await shelfCall(call, "/rename", { id: 1, name: "<b>" })).status, 400);
});

test("a record blocked after she shelved it is gone from the shelf's answer, bytes and all", async (t) => {
  const { db, call, hang } = await serve(t);
  const uri = await hang(6);
  await shelfCall(call, "", { name: "Rolig" });
  await shelfCall(call, "/place", { uri, shelf: 1 });
  block(db, { kind: "artist", artist: "Artist6x", title: null, uri: null });
  const r = await shelfCall(call, "");
  assert.deepEqual(r.json.shelves, [{ id: 1, name: "Rolig", albums: [] }]);
  assert.ok(!r.text.includes("album/6"));
});

test("his kiosk has no shelves to make: every shelf route is a 403 and nothing is stored", async (t) => {
  const { db, call } = await serve(t);
  const { wallShelves } = await import("../store/wallShelves.ts");
  assert.equal((await call("/api/wall-shelves")).status, 403);
  for (const [path, body] of [["", { name: "Hans" }], ["/rename", { id: 1, name: "x" }], ["/remove", { id: 1 }], ["/place", { uri: "x", shelf: 1 }]] as const) {
    assert.equal((await call(`/api/wall-shelves${path}`, { body })).status, 403);
  }
  assert.deepEqual(wallShelves(db, KID), []);
});

/* ── search by song and by artist ───────────────────────────────────────── */

const maTrack = (id: string, name: string, albumN: number | null, explicit: boolean | null, artists: string[] = [`Artist${albumN}x`]) => ({
  item_id: id, provider: "qobuz", uri: `qobuz://track/${id}`, name, track_number: 3, duration: 180,
  artists: artists.map((a, i) => ({ item_id: `ta${id}${i}`, name: a })),
  album: albumN === null ? null : { item_id: String(albumN), name: `Title${albumN}x`, uri: `qobuz://album/${albumN}` },
  metadata: { explicit },
});
const maArtist = (n: number) => ({ item_id: `a${n}`, provider: "qobuz", uri: `qobuz://artist/a${n}`, name: `Artist${n}x`, metadata: { images: [image] } });

/**
 * shown: SongA (album 1, clean, in the answer) and SongF (album 9, clean, fetched).
 * dropped: SongB explicit itself · SongC on explicit album 2 · SongD by blocked Artist5x ·
 * SongE on album 8, explicit when fetched · SongG with no album · SongH featuring Artist5x.
 */
const SONGS = [
  maTrack("s1", "SongAx", 1, false), maTrack("s2", "SongBx", 6, true), maTrack("s3", "SongCx", 2, false),
  maTrack("s4", "SongDx", 5, false), maTrack("s5", "SongEx", 8, false), maTrack("s6", "SongFx", 9, null),
  maTrack("s7", "SongGx", null, false), maTrack("s8", "SongHx", 6, false, ["Artist6x", "Artist5x"]),
];
function withSongs(ma: FakeMa): void {
  ma.answers["music/search"] = { albums: CATALOGUE, tracks: SONGS, artists: [maArtist(1), maArtist(5), maArtist(6)] };
  ma.answers["music/item_by_uri"] = (a: Record<string, unknown>) => {
    if (a.uri === "qobuz://album/8") return maAlbum(8, true);
    if (a.uri === "qobuz://album/9") return maAlbum(9, false);
    throw new Error("not found");
  };
  ma.answers["music/artists/artist_albums"] = (a: Record<string, unknown>) =>
    a.item_id === "a1" ? [maAlbum(1, false), maAlbum(2, true, { artists: [{ item_id: "a1", name: "Artist1x" }] }), maAlbum(11, false, { artists: [{ item_id: "a1", name: "Artist1x" }] }), maAlbum(5, false)] : [];
}

test("Sanger: a song is shown only when neither it nor its album is explicit or blocked", async (t) => {
  const { ma, call } = await serve(t);
  withSongs(ma);
  const r = await call("/api/search?q=song", { profile: SIS });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.tracks.map((x: { title: string }) => x.title), ["SongAx", "SongFx"]);
  const a = r.json.tracks[0];
  assert.deepEqual({ uri: a.uri, artist: a.artist, n: a.n, album: a.album.uri, albumTitle: a.album.title }, { uri: "qobuz://track/s1", artist: "Artist1x", n: 3, album: "qobuz://album/1", albumTitle: "Title1x" });
  assert.match(a.album.cover.sm, /imageproxy/);
  // The bytes: no dropped song's name or uri, no explicit album, nothing of the blocked artist.
  for (const gone of ["SongBx", "SongCx", "SongDx", "SongEx", "SongGx", "SongHx", "track/s2", "track/s3", "track/s4", "track/s5", "track/s8", "album/8", "album/2", "Artist5x", "album/5"]) {
    assert.ok(!r.text.includes(gone), `${gone} left the server`);
  }
  assert.deepEqual(r.json.results.map((x: { uri: string }) => x.uri), ["qobuz://album/1", "qobuz://album/3", "qobuz://album/6"], "Album: as before");
});

test("Enter on a song plays its album from that song: the gate accepts what was shown, and nothing else", async (t) => {
  const { db, ma, call } = await serve(t);
  withSongs(ma);
  await call("/api/search?q=song", { profile: SIS });
  assert.equal(crateStore.getAlbum(db, "qobuz://album/9"), null, "searching wrote nothing down");
  // No speaker is configured here, so a play that passes the gate is a 503 and a refused one a 403.
  const shown = await call("/api/speaker/play", { profile: SIS, body: { uri: "qobuz://album/9", startUri: "qobuz://track/s6", step: 3, steps: 7 } });
  assert.equal(shown.status, 503);
  assert.ok(crateStore.getAlbum(db, "qobuz://album/9"), "admitted when she played it");
  const dropped = await call("/api/speaker/play", { profile: SIS, body: { uri: "qobuz://album/8", startUri: "qobuz://track/s5", step: 3, steps: 7 } });
  assert.equal(dropped.status, 403);
  assert.equal(crateStore.getAlbum(db, "qobuz://album/8"), null);
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/8" } })).status, 403);
});

test("Artister: a blocked artist is not offered; an artist's albums pass the same gate; an artist never shown lists nothing", async (t) => {
  const { ma, call } = await serve(t);
  withSongs(ma);
  const r = await call("/api/search?q=artist", { profile: SIS });
  assert.deepEqual(r.json.artists.map((a: { name: string; uri: string }) => [a.name, a.uri]), [["Artist1x", "qobuz://artist/a1"], ["Artist6x", "qobuz://artist/a6"]]);
  assert.match(r.json.artists[0].cover.sm, /imageproxy/);

  const albums = await call(`/api/search/artist?uri=${encodeURIComponent("qobuz://artist/a1")}`, { profile: SIS });
  assert.equal(albums.status, 200);
  assert.deepEqual(albums.json.results.map((x: { uri: string }) => x.uri), ["qobuz://album/1", "qobuz://album/11"]);
  for (const gone of ["album/2", "album/5", "Artist5x"]) assert.ok(!albums.text.includes(gone), `${gone} left the server`);
  const asked = ma.calls.filter((c) => c.cmd === "music/artists/artist_albums");
  assert.deepEqual(asked.map((c) => c.args), [{ item_id: "a1", provider_instance_id_or_domain: "qobuz" }]);
  // What the list showed can be pinned; what it dropped cannot.
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/11" } })).status, 200);
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: "qobuz://album/2" } })).status, 403);

  // The blocked artist's uri, and one made up: empty, and Music Assistant is not asked.
  for (const uri of ["qobuz://artist/a5", "qobuz://artist/zz", ""]) {
    const none = await call(`/api/search/artist?uri=${encodeURIComponent(uri)}`, { profile: SIS });
    assert.deepEqual(none.json, { results: [] });
  }
  assert.equal(ma.calls.filter((c) => c.cmd === "music/artists/artist_albums").length, 1);
});

test("strict hides an unmarked song; his kiosk gets no songs, no artists and no artist list", async (t) => {
  const { db, ma, call } = await serve(t);
  const { setExplicitFilter } = await import("../store/profiles.ts");
  withSongs(ma);
  setExplicitFilter(db, SIS, "strict");
  const r = await call("/api/search?q=song", { profile: SIS });
  assert.deepEqual(r.json.tracks.map((x: { title: string }) => x.title), ["SongAx"], "SongF is unmarked, and unmarked is not clean");
  const before = ma.calls.length;
  const his = await call("/api/search?q=song");
  assert.equal(his.status, 403);
  assert.deepEqual(his.json, { results: [] });
  assert.equal((await call(`/api/search/artist?uri=${encodeURIComponent("qobuz://artist/a1")}`)).status, 403);
  assert.equal(ma.calls.length, before, "and MA is never asked");
});

/* ── Les opp: a title, or a game's question, in her room ───────────────── */

function speaking() {
  const said: string[] = [];
  const speech: Speech = { configured: true, audioUrl: async (text) => { said.push(text); return `http://ha.test/tts/${said.length}.mp3`; } };
  return { said, speech };
}
/** `profile: ""` sends no profile header: his kiosk. */
const say = (call: Awaited<ReturnType<typeof serve>>["call"], body: Record<string, unknown>, profile = SIS) => call("/api/speaker/say", { profile, body: { step: 4, steps: 7, ...body } });
const announced = (ma: FakeMa) => cmds(ma, "players/cmd/play_announcement");

test("O on a record reads its title on her speaker, over the music and without the chime", async (t) => {
  const { said, speech } = speaking();
  const { ma, call, hang } = await serve(t, { speech });
  const uri = await hang(1);
  const r = await say(call, { uri });
  assert.deepEqual(r.json, { ok: true });
  assert.deepEqual(said, ["Title1x. Artist1x"]);
  const a = announced(ma);
  assert.equal(a.length, 1);
  assert.equal(a[0].player_id, SPEAKER);
  assert.equal(a[0].url, "http://ha.test/tts/1.mp3");
  assert.equal(a[0].pre_announce, false, "a title is not a message: no chime before it");
  assert.ok(Number(a[0].volume_level) > 0 && Number(a[0].volume_level) <= config.volume.ceiling);
  // An announcement is laid over what plays (MA ducks and restores); nothing here pauses it.
  assert.deepEqual(cmds(ma, "players/cmd/pause"), []);
  assert.deepEqual(cmds(ma, "players/cmd/play_pause"), []);
});

test("a song, a station and a search result are read from what the server holds for that uri", async (t) => {
  const { said, speech } = speaking();
  const { db, ma, call, hang } = await serve(t, { speech, sayGapMs: 0 } as never);
  const { addToShelf } = await import("../store/shelves.ts");
  const uri = await hang(1);
  assert.equal((await say(call, { uri, track: 2 })).json.ok, true);
  addToShelf(db, SIS, "radio", "library://radio/1");
  ma.answers["music/item_by_uri"] = (a: Record<string, unknown>) => {
    if (a.uri === "library://radio/1") return { item_id: "1", provider: "library", uri: "library://radio/1", name: "NRK Super" };
    throw new Error("not found");
  };
  await call("/api/listen-shelves", { profile: SIS });
  assert.equal((await say(call, { uri: "library://radio/1" })).json.ok, true);
  withSongs(ma);
  await call("/api/search?q=song", { profile: SIS });
  assert.equal((await say(call, { uri: "qobuz://track/s1" })).json.ok, true);
  assert.equal((await say(call, { uri: "qobuz://artist/a1" })).json.ok, true);
  assert.deepEqual(said, ["Two", "NRK Super", "SongAx. Artist1x", "Artist1x"]);
});

test("the page cannot make her speaker say anything else: free text, unknown, explicit and blocked uris are silent", async (t) => {
  const { said, speech } = speaking();
  const { db, ma, call } = await serve(t, { speech, sayGapMs: 0 } as never);
  for (const a of [maAlbum(2, true), maAlbum(5, false)]) crateStore.upsertAlbum(db, crateStore.fromMassAlbum(a));
  for (const body of [
    { text: "Si noe stygt" }, { uri: "qobuz://album/404" }, { uri: "qobuz://album/2" }, { uri: "qobuz://album/5" },
    { uri: "qobuz://album/2", track: 1 }, { uri: "Si noe stygt" }, {},
  ]) {
    const r = await say(call, body);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { ok: false }, JSON.stringify(body));
  }
  assert.deepEqual(said, []);
  assert.deepEqual(announced(ma), []);
});

test("a game's question is made again on the server from its seed, never taken from the page", async (t) => {
  const { said, speech } = speaking();
  const { call } = await serve(t, { speech, sayGapMs: 0 } as never);
  const { roundQuestions } = await import("../ui/src/veggen/spill/engine.ts");
  const { GAMES } = await import("../ui/src/veggen/spill/games.ts");
  const game = GAMES[0], level = game.levels[0];
  const q = roundQuestions(game, level, 4242)[3];
  const want = [q.prompt, q.hint].filter(Boolean).join(". ");
  assert.equal((await say(call, { game: game.id, level, seed: 4242, i: 3, prompt: "Si noe stygt" })).json.ok, true);
  assert.deepEqual(said, [want]);
  for (const bad of [{ game: "nope", level, seed: 1, i: 0 }, { game: game.id, level: 99, seed: 1, i: 0 }, { game: game.id, level, seed: -1, i: 0 },
    { game: game.id, level, seed: 1.5, i: 0 }, { game: game.id, level, seed: 1, i: 10 }, { game: game.id, level, seed: "1", i: 0 }]) {
    assert.deepEqual((await say(call, bad)).json, { ok: false }, JSON.stringify(bad));
  }
  assert.equal(said.length, 1);
});

test("O held down or hammered does not fill the room: one reading at a time", async (t) => {
  const { said, speech } = speaking();
  const { ma, call, hang } = await serve(t, { speech });
  const uri = await hang(1);
  assert.equal((await say(call, { uri })).json.ok, true);
  for (let i = 0; i < 5; i++) assert.deepEqual((await say(call, { uri })).json, { ok: false });
  assert.equal(said.length, 1);
  assert.equal(announced(ma).length, 1);
});

test("no speech, no speaker, or his kiosk: nothing is said", async (t) => {
  const quiet = await serve(t, { speech: { configured: false, audioUrl: async () => null } });
  const uri = await quiet.hang(1);
  assert.deepEqual((await say(quiet.call, { uri })).json, { ok: false });
  assert.deepEqual(announced(quiet.ma), []);

  const { said, speech } = speaking();
  const { db, ma, call } = await serve(t, { speech });
  const his = hisRecord(db);
  assert.equal((await say(call, { uri: his }, "")).status, 403);
  assert.deepEqual(said, []);
  assert.deepEqual(announced(ma), []);
});

test("the page is told whether Les opp can be heard at all, so it draws no button that does nothing", async (t) => {
  const { speech } = speaking();
  const on = await serve(t, { speech });
  assert.deepEqual((await on.call("/api/speaker/say", { profile: SIS })).json, { ok: true });
  const off = await serve(t, { speech: { configured: false, audioUrl: async () => null } });
  assert.deepEqual((await off.call("/api/speaker/say", { profile: SIS })).json, { ok: false });
  assert.equal((await on.call("/api/speaker/say")).status, 403);
});
