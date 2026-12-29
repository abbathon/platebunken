/**
 * Synge (synge.ts) through the real routes, with a fake Music Assistant: off until a parent turns
 * it on, her home only, the song's place to the fraction of a second, and her recordings, which
 * are hers alone and which the parent can delete.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
process.env.NOTE_PIN = "246810";
const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { SONGS_KEPT } = await import("../store/studio.ts");
const { createApp } = await import("./app.ts");
const { config } = await import("./config.ts");
const { SYNGE_MAX_BYTES, songAt } = await import("./synge.ts");

const KID = config.profile.id, SIS = "child_b";

const serve = async (t: { after: (fn: () => void) => void }) => (await both(t)).call;
async function both(t: { after: (fn: () => void) => void }) {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  const server = createServer(createApp(db, { ma: async () => null } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, o: { profile?: string; method?: string; json?: unknown; raw?: Uint8Array<ArrayBuffer> } = {}) => {
    const headers: Record<string, string> = {};
    if (o.profile) headers["x-platebunken-profile"] = o.profile;
    if (o.json !== undefined) headers["content-type"] = "application/json";
    if (path.startsWith("/api/review")) headers["x-platebunken-pin"] = "246810";
    const r = await fetch(base + path, { method: o.method ?? "GET", headers, body: o.raw ?? (o.json !== undefined ? JSON.stringify(o.json) : undefined) });
    const bytes = new Uint8Array(await r.arrayBuffer());
    return { status: r.status, bytes, rate: r.headers.get("x-rate"), json: (() => { try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { return null; } })() };
  };
  return { db, call };
}

test("where the song is: ticking while it plays, still while paused, nothing without a length", () => {
  const q = (o: object) => ({ state: "playing", elapsed_time: 10.25, elapsed_time_last_updated: 100, current_item: { duration: 200 }, ...o });
  assert.deepEqual(songAt(q({}), 101.5), { playing: true, elapsed: 11.75 });
  assert.deepEqual(songAt(q({ state: "paused" }), 150), { playing: false, elapsed: 10.25 });
  assert.equal(songAt(q({}), 9999)!.elapsed, 200);
  assert.equal(songAt(q({ current_item: { duration: null } }), 101), null, "a radio station");
  assert.equal(songAt(q({ state: "idle" }), 101), null);
  assert.equal(songAt(undefined, 101), null);
});

test("off until a parent turns it on", async (t) => {
  const call = await serve(t);
  assert.equal((await call("/api/synge", { profile: SIS })).status, 404);
  assert.equal((await call("/api/synge/songs", { profile: SIS })).status, 404);
  assert.equal((await call(`/api/review/synge?profile=${SIS}`, { method: "PUT", json: { enabled: "yes" } })).status, 400);
  assert.deepEqual((await call(`/api/review/synge?profile=${SIS}`, { method: "PUT", json: { enabled: true } })).json, { ok: true, enabled: true, lamps: true, tones: true, refreng: true, songs: 0, locked: false });
  assert.equal((await call("/api/synge", { profile: SIS })).status, 200);
  assert.equal((await call("/api/synge", { profile: SIS })).json.lamps, true, "the lamps are on until they are turned off");
  assert.equal((await call(`/api/review/synge?profile=${SIS}`, { method: "PUT", json: { lamps: 1 } })).status, 400);
  assert.equal((await call(`/api/review/synge?profile=${SIS}`, { method: "PUT", json: {} })).status, 400);
  assert.equal((await call(`/api/review/synge?profile=${SIS}`, { method: "PUT", json: { lamps: true } })).json.enabled, true, "and leave the room as it is");
  assert.deepEqual((await call("/api/synge", { profile: SIS })).json, { ok: true, lamps: true, tones: true, refreng: false });
  assert.equal((await call(`/api/review/synge?profile=${SIS}`, { method: "PUT", json: { tones: true, lamps: false } })).status, 200);
  assert.deepEqual((await call("/api/synge", { profile: SIS })).json, { ok: true, lamps: false, tones: true, refreng: false });
  assert.equal((await call("/api/synge", { profile: KID })).status, 404);
  assert.deepEqual((await call("/api/synge/now", { profile: SIS })).json, { now: null });
  assert.deepEqual((await call("/api/synge/restart", { profile: SIS, method: "POST" })).json, { ok: false });
});

test("her recordings: kept, the newest few, hers alone, and gone when the parent deletes them", async (t) => {
  const call = await serve(t);
  await call(`/api/review/synge?profile=${SIS}`, { method: "PUT", json: { enabled: true } });
  const keep = (raw: Uint8Array<ArrayBuffer>, q = "rate=24000&meta=%7B%22title%22%3A%22A%22%7D") => call(`/api/synge/songs?${q}`, { profile: SIS, method: "POST", raw });
  assert.equal((await keep(new Uint8Array(3))).status, 400);
  assert.equal((await keep(new Uint8Array(4), "rate=1")).status, 400);
  assert.equal((await keep(new Uint8Array(4), "rate=24000&meta=[")).status, 400);
  assert.ok(SYNGE_MAX_BYTES > 90 * 24_000 * 2);
  let id = "";
  for (let i = 0; i < SONGS_KEPT.syng + 2; i++) id = (await keep(new Uint8Array([i, 0, 1, 0]))).json.song.id;
  const list = (await call("/api/synge/songs", { profile: SIS })).json.songs;
  assert.equal(list.length, SONGS_KEPT.syng);
  assert.equal(list[0].id, id);
  assert.equal(list[0].meta.title, "A");
  const one = await call(`/api/synge/songs/${id}.pcm`, { profile: SIS });
  assert.deepEqual([...one.bytes], [SONGS_KEPT.syng + 1, 0, 1, 0]);
  assert.equal(one.rate, "24000");
  assert.equal((await call(`/api/synge/songs/${id}.pcm`, { profile: KID })).status, 404);
  assert.equal((await call(`/api/review/synge?profile=${SIS}`, { method: "DELETE" })).json.songs, 0);
  assert.equal((await call(`/api/synge/songs/${id}.pcm`, { profile: SIS })).status, 404);
});

test("his kiosk has it too: one of the studio's games, on only while the studio is, and apart from hers", async (t) => {
  const { db, call } = await both(t);
  const { load, save } = await import("./settings.ts");
  assert.equal((await call("/api/synge")).status, 404);
  assert.equal((await call("/api/lyrics")).json, null);
  save(db, { studioGames: [] });
  assert.equal((await call("/api/review/synge", { method: "PUT", json: { enabled: true, lamps: true } })).json.enabled, true, "the parent's tick");
  assert.deepEqual(load(db).studioGames, ["synge"], "is the game's own");
  assert.equal((await call("/api/synge")).status, 404, "with the studio off there is no way in");
  save(db, { studioEnabled: true });
  assert.deepEqual((await call("/api/synge")).json, { ok: true, lamps: true, tones: true, refreng: false });
  assert.equal((await call("/api/synge", { profile: SIS })).status, 404, "hers is a switch of its own");
  assert.equal((await call("/api/synge/songs", { method: "POST" })).status, 400);
  await call("/api/review/synge", { method: "PUT", json: { enabled: false } });
  assert.equal((await call("/api/synge")).status, 404);
  assert.deepEqual(load(db).studioGames, []);
});

test("six new recordings of his do not push out the ones from before", async (t) => {
  const { db, call } = await both(t);
  const { save } = await import("./settings.ts"), { saveSong } = await import("../store/studio.ts");
  save(db, { studioEnabled: true, studioGames: ["synge"] });
  const pcm = new Uint8Array([1, 0, 2, 0]), old = Array.from({ length: 6 }, () => saveSong(db, KID, { kind: "syng", rate: 24000, meta: {} }, pcm).id);
  for (let i = 0; i < 6; i++) assert.equal((await call("/api/synge/songs?rate=24000&meta=%7B%7D", { method: "POST", raw: pcm })).status, 200);
  const ids = (await call("/api/synge/songs")).json.songs.map((s: { id: string }) => s.id);
  assert.equal(ids.length, 12);
  assert.ok(old.every((id) => ids.includes(id)));
});
