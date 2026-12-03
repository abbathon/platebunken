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
  const server: Server = createServer(createApp(db, { ma: fakeMa(ma), ...deps } as never));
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
  return { db, ma, call, hang, wall };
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
