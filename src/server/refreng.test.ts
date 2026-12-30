/**
 * "Rop refrenget" (refreng.ts) through the real routes, with a fake Music Assistant: off until a
 * parent ticks it, his kiosk only, the refrain found once, and never a word of a song in the store
 * or on his page. The song is invented.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
process.env.NOTE_PIN = "246810";
const { openStore } = await import("../store/db.ts");
const crate = await import("../store/crate.ts");
const { createProfile, profileSettings, setProfileSettings } = await import("../store/profiles.ts");
const { createApp } = await import("./app.ts");
const { createLyrics } = await import("./lyrics.ts");
const { config } = await import("./config.ts");
const { save } = await import("./settings.ts");
const { restoreTarget } = await import("./speaker.ts");
const { REFRENG_MAX, refrengSongs } = await import("./refreng.ts");

const KID = config.profile.id, SIS = "child_b", ALBUM = "qobuz://album/1";
const LRC = "[00:05.00]Det var en gang en traktor\n[00:12.50]Traktoren er rød\n[00:20.00]Den kjørte over jordet\n[00:30.00]Traktoren er rød\n[00:55.00]Traktoren er rød";
const track = (n: number) => `qobuz://track/${n}`;

async function serve(t: { after: (fn: () => void) => void }, deps: Record<string, unknown> = {}) {
  const db = openStore(":memory:");
  crate.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  crate.upsertAlbum(db, { uri: ALBUM, provider: "qobuz", itemId: "1", artist: "Artist", title: "Album", year: 2000, coverProxyId: "c1", explicit: false });
  crate.setTracks(db, ALBUM, Array.from({ length: 12 }, (_, i) => ({ n: i + 1, title: `Sang ${i + 1}`, uri: track(i + 1) })));
  crate.suggest(db, ALBUM, "seed"); crate.approve(db, KID, ALBUM); crate.release(db, KID, 1);
  for (const n of [2, 1, 2]) crate.recordPlay(db, KID, ALBUM, n);
  restoreTarget("p1");
  const said = { lrc: LRC as string | null, fails: false, on: track(1), asked: 0, held: null as Promise<void> | null };
  const ma = {
    command: async (name: string, args: { uri?: string }) => {
      if (said.fails) throw new Error("away");
      if (name === "music/item_by_uri") return { uri: args.uri, name: "x", metadata: {} };
      if (name === "metadata/get_track_lyrics") { said.asked++; await said.held; return [null, said.lrc]; }
      throw new Error(name);
    },
    queue: () => ({ state: "playing", elapsed_time: 13.25, elapsed_time_last_updated: Date.now() / 1000, items: 1, current_index: 0, current_item: { duration: 200, media_item: { uri: said.on, duration: 200, track_number: 1, album: { uri: ALBUM } } } }),
  };
  const server = createServer(createApp(db, { ma: async () => ma, ...deps } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, o: { profile?: string; json?: unknown } = {}) => {
    const r = await fetch(base + path, {
      method: o.json === undefined ? "GET" : "PUT", body: o.json === undefined ? undefined : JSON.stringify(o.json),
      headers: { "content-type": "application/json", ...(o.profile ? { "x-platebunken-profile": o.profile } : {}), ...(path.startsWith("/api/review") ? { "x-platebunken-pin": "246810" } : {}) },
    });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  return { db, call, said };
}
const tick = (n: number, on = true) => ({ json: { uri: ALBUM, n, on } });

test("off until the studio and the game are on, and hers by a tick of her own", async (t) => {
  const { db, call } = await serve(t);
  assert.equal((await call("/api/refreng")).status, 404);
  save(db, { studioEnabled: true, studioGames: [] });
  assert.equal((await call("/api/refreng/now")).status, 404);
  save(db, { studioGames: ["refreng"] });
  assert.deepEqual((await call("/api/refreng")).json, { songs: [] });
  assert.equal((await call("/api/refreng", { profile: SIS })).status, 404);
  assert.equal((await call("/api/refreng", { profile: SIS })).status, 404, "her tick is worth nothing without Synge");
  setProfileSettings(db, SIS, { syngeEnabled: true });
  assert.deepEqual((await call("/api/refreng", { profile: SIS })).json, { songs: [] }, "and her songs are her own");
});

test("a tick finds the refrain; its times are kept, and never its words", async (t) => {
  const { db, call } = await serve(t);
  save(db, { studioEnabled: true, studioGames: ["refreng"] });
  const list = (await call("/api/review/refreng")).json;
  assert.deepEqual(list.songs.map((s: { n: number; on: boolean }) => [s.n, s.on]).sort(), [[1, false], [2, false]], "what he has played");
  const r = await call("/api/review/refreng", tick(1));
  assert.equal(r.status, 200);
  assert.equal(r.json.phrase, "traktoren er rød", "the parent is told the line");
  assert.equal(r.json.calls, 3);
  const child = await call("/api/refreng");
  assert.deepEqual(child.json.songs.map((s: { n: number; title: string; calls: { t: number }[] }) => [s.n, s.title, s.calls.map((c) => c.t)]), [[1, "Sang 1", [12.5, 30, 55]]]);
  assert.doesNotMatch(JSON.stringify([child.json, profileSettings(db, KID)]).toLowerCase(), /traktor/);
  assert.equal((await call("/api/review/refreng", tick(1, false))).json.songs.some((s: { on: boolean }) => s.on), false);
  assert.deepEqual(refrengSongs(db, KID), []);
});

test("where the song is, and whether it is his", async (t) => {
  const { db, call, said } = await serve(t);
  save(db, { studioEnabled: true, studioGames: ["refreng"] });
  await call("/api/review/refreng", tick(1));
  const { now } = (await call("/api/refreng/now")).json;
  assert.ok(now.playing && now.elapsed >= 13.25 && now.elapsed < 15, String(now.elapsed));
  assert.equal(now.duration, 200);
  assert.deepEqual(now.song, { uri: ALBUM, n: 1 });
  said.on = track(2);
  assert.equal((await call("/api/refreng/now")).json.now.song, null, "the next one on the record is not in the game");
});

test("a song that cannot be in it says why, and nothing is kept", async (t) => {
  const { db, call, said } = await serve(t);
  said.lrc = "En sang uten tider";
  assert.equal((await call("/api/review/refreng", tick(1))).status, 422);
  said.lrc = "[00:01.00]En\n[00:09.00]To små griser\n[00:19.00]Tre bukker";
  assert.equal((await call("/api/review/refreng", tick(2))).status, 422);
  said.fails = true;
  assert.equal((await call("/api/review/refreng", tick(3))).status, 502);
  assert.equal((await call("/api/review/refreng", tick(99))).status, 404);
  assert.equal((await call("/api/review/refreng", { json: { uri: ALBUM, n: 1 } })).status, 400);
  assert.deepEqual(refrengSongs(db, KID), []);
});

test("no more than he can tell apart, and a broken row is left out", async (t) => {
  const { db, call } = await serve(t);
  for (let n = 1; n <= REFRENG_MAX; n++) assert.equal((await call("/api/review/refreng", tick(n))).status, 200);
  assert.equal((await call("/api/review/refreng", tick(REFRENG_MAX + 1))).status, 409);
  setProfileSettings(db, KID, { refreng: [{ uri: ALBUM, n: 1, calls: [{ t: 5, end: 2, at: [5] }] }, null, { uri: ALBUM, n: 2, calls: [{ t: 1, end: 2, at: [1] }] }] });
  assert.deepEqual(refrengSongs(db, KID).map((s) => s.n), [2]);
});

test("a hit on a pad in the game says nothing to the record: it is not one of those that pause it", async () => {
  const { STUDIO_MIC_GAMES, STUDIO_GAMES } = await import("./settings.ts");
  assert.ok((STUDIO_GAMES as readonly string[]).includes("refreng") && !(STUDIO_MIC_GAMES as readonly string[]).includes("refreng"));
});

test("words that are slow to come are waited for, not called missing (2026-12-30)", async (t) => {
  const { db, call, said } = await serve(t, { lyrics: createLyrics({ waitMs: 5 }) });
  let come!: () => void;
  said.held = new Promise<void>((r) => { come = r; });
  const first = await call("/api/review/refreng", tick(1));
  assert.deepEqual([first.status, first.json], [202, { ok: true, waiting: true }]);
  assert.deepEqual(refrengSongs(db, KID), []);
  come();
  const then = await call("/api/review/refreng", tick(1));
  assert.deepEqual([then.status, then.json.calls, said.asked], [200, 3, 1]);
});
