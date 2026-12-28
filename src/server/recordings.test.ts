/**
 * The children's voice recordings, through the real routes: once a child's kiosk has its own key
 * (device.ts), nothing else on the Wi-Fi can list them, fetch them, or push them out with new ones.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
process.env.NOTE_PIN = "246810";
const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { createApp } = await import("./app.ts");
const { config } = await import("./config.ts");
const { DEVICE_COOKIE, newDeviceSecret } = await import("./device.ts");
const { save: saveSettings } = await import("./settings.ts");

const KID = config.profile.id, SIS = "child_b", PIN = { "x-platebunken-pin": "246810" };
const PCM = new Uint8Array(24000 * 2).fill(4);

async function serve(t: { after: (fn: () => void) => void }) {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  const server = createServer(createApp(db, { ma: async () => null } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, o: { profile: string; key?: string; method?: string; raw?: Uint8Array<ArrayBuffer>; json?: unknown; pin?: boolean }) => {
    const r = await fetch(base + path, {
      method: o.method ?? "GET", body: o.raw ?? (o.json === undefined ? undefined : JSON.stringify(o.json)),
      headers: { "x-platebunken-profile": o.profile, ...(o.key ? { cookie: `${DEVICE_COOKIE}=${o.key}` } : {}), ...(o.pin ? PIN : {}), ...(o.json === undefined ? {} : { "content-type": "application/json" }) },
    });
    const text = await r.text();
    return { status: r.status, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
  };
  return { db, call };
}

test("hers: only her own kiosk lists, plays or adds a recording, and /admin still counts and deletes them", async (t) => {
  const { db, call } = await serve(t);
  await call(`/api/review/synge?profile=${SIS}`, { profile: SIS, method: "PUT", json: { enabled: true }, pin: true });
  const post = (key?: string) => call("/api/synge/songs?rate=24000&meta=%7B%7D", { profile: SIS, key, method: "POST", raw: PCM });
  const parent = (method = "GET") => call(`/api/review/synge?profile=${SIS}`, { profile: SIS, method, pin: true });

  // Before the kiosk has a key: as it was, and /admin says that it is open.
  assert.equal((await post()).status, 200);
  assert.equal((await parent()).json.locked, false);

  const key = newDeviceSecret(db, SIS);
  assert.equal((await parent()).json.locked, true);
  const { json: { song: { id } } } = await post(key);
  assert.equal((await call("/api/synge/songs", { profile: SIS, key })).json.songs.length, 2);
  assert.equal((await call(`/api/synge/songs/${id}.pcm`, { profile: SIS, key })).status, 200);
  for (const wrong of [undefined, "not-the-key"]) {
    assert.equal((await call("/api/synge/songs", { profile: SIS, key: wrong })).status, 403);
    assert.equal((await call(`/api/synge/songs/${id}.pcm`, { profile: SIS, key: wrong })).status, 403);
    assert.equal((await post(wrong)).status, 403);
  }
  assert.equal((await parent()).json.songs, 2, "nothing was pushed out");
  // The song's place has no voice in it: the page may ask as before.
  assert.equal((await call("/api/synge/now", { profile: SIS })).status, 200);
  assert.equal((await parent("DELETE")).json.songs, 0);
});

test("his: the same for his songs, his voice takes and his own sounds, from the day his kiosk has a key", async (t) => {
  const { db, call } = await serve(t);
  saveSettings(db, { studioEnabled: true });
  const kinds = ["syng", "voice", "pad"];
  const post = (kind: string, key?: string) => call(`/api/studio/songs?kind=${kind}&rate=24000&meta=%7B%22slot%22%3A3%7D`, { profile: KID, key, method: "POST", raw: PCM });
  const parent = () => call("/api/studio/admin", { profile: KID, pin: true });

  for (const k of kinds) assert.equal((await post(k)).status, 200, k);
  assert.equal((await parent()).json.locked, false);

  const key = newDeviceSecret(db, KID);
  assert.equal((await parent()).json.locked, true);
  for (const k of kinds) {
    const list = (await call(`/api/studio/songs?kind=${k}`, { profile: KID, key })).json.songs;
    assert.equal(list.length, 1, k);
    assert.equal((await call(`/api/studio/songs/${list[0].id}.pcm`, { profile: KID, key })).status, 200, k);
    assert.equal((await call(`/api/studio/songs?kind=${k}`, { profile: KID })).status, 403, k);
    assert.equal((await call(`/api/studio/songs/${list[0].id}.pcm`, { profile: KID })).status, 403, k);
    assert.equal((await post(k)).status, 403, k);
    assert.equal((await post(k, key)).status, 200, k);
  }
  // Her key does not open his.
  const hers = newDeviceSecret(db, SIS);
  assert.equal((await call("/api/studio/songs?kind=syng", { profile: KID, key: hers })).status, 403);
  // What is no voice, and the parent's own list, are as before.
  assert.equal((await call("/api/studio/clips", { profile: KID })).status, 200);
  assert.equal((await call("/api/studio/admin/pads", { profile: KID, pin: true })).json.pads.length, 1);
});
