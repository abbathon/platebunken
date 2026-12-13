/**
 * A volume ceiling per room, through the real routes (config.ts `roomCeilings`).
 *
 *   node --test src/server/
 *
 * Two children, two rooms, two speakers: one VOLUME_CEILING served both. Here her room is
 * measured lower than the shared number (30 under 50), and every way the server sets a level on
 * her speaker has to stop at hers while his stays at the shared one. Its own file because the
 * environment is read once, at import.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

const pub = mkdtempSync(join(tmpdir(), "platebunken-ceiling-"));
writeFileSync(join(pub, "index.html"), "<!doctype html><title>crate</title>");
writeFileSync(join(pub, "her.html"), "<!doctype html><title>veggen</title>");
test.after(() => rmSync(pub, { recursive: true, force: true }));
process.env.PUBLIC_DIR = pub;
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;
const PIN = "246810";
process.env.NOTE_PIN = PIN;
process.env.VOLUME_CEILING = "50";
process.env.VOLUME_START = "40";
process.env.VOLUME_CEILING__CHILD_B = "30";

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile, setProfileSettings } = await import("../store/profiles.ts");
const { ensureChat, parentContact, receive, setChatEnabled } = await import("../store/chat.ts");
const { newDeviceSecret } = await import("./device.ts");
const { createApp } = await import("./app.ts");
const { config } = await import("./config.ts");
const { ceilingFor } = await import("./ceiling.ts");
const { restoreTarget } = await import("./speaker.ts");

const KID = config.profile.id;
const SIS = "child_b";

async function serve(t: { after: (fn: () => void) => void }) {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  setProfileSettings(db, SIS, { playerId: "her-speaker" });
  restoreTarget("his-speaker");
  t.after(() => restoreTarget(null));
  const sent: Record<string, unknown>[] = [];
  const ma = async () => ({
    async command<T>(_cmd: string, args: Record<string, unknown> = {}): Promise<T> { sent.push(args); return null as T; },
    queue: () => undefined,
    player: () => undefined,
  });
  const speech = { configured: true, audioUrl: async () => "http://ha/x.mp3" };
  const server: Server = createServer(createApp(db, { ma, speech } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, opts: { body?: unknown; profile?: string; cookie?: string } = {}) => {
    const headers: Record<string, string> = { "x-platebunken-pin": PIN };
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    if (opts.profile) headers["x-platebunken-profile"] = opts.profile;
    if (opts.cookie) headers.cookie = opts.cookie;
    const r = await fetch(base + path, { method: opts.body !== undefined ? "POST" : "GET", headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
    return { status: r.status, json: await r.json() };
  };
  return { db, sent, call };
}

test("each room's ceiling is its own: hers from VOLUME_CEILING__<ID>, his the shared one", async (t) => {
  const { db } = await serve(t);
  assert.equal(ceilingFor(db, SIS), 30);
  assert.equal(ceilingFor(db, KID), 50);
  assert.equal(ceilingFor(db), 50, "no profile named: the default one");
});

test("her page and her settings are told her room's ceiling, and a start level under it", async (t) => {
  const { call } = await serve(t);
  assert.deepEqual((await call("/api/speaker/config", { profile: SIS })).json, { configured: false, ceiling: 30, start: 30, level: null });
  assert.deepEqual((await call("/api/speaker/config")).json, { configured: false, ceiling: 50, start: 40, level: null });
  const hers = (await call(`/api/settings?profile=${SIS}`)).json, his = (await call("/api/settings")).json;
  assert.deepEqual([hers.volumeCeiling, hers.volumeStart], [30, 30]);
  assert.deepEqual([his.volumeCeiling, his.volumeStart], [50, 40]);
});

test("the parent's volume from the phone tops out at each room's own ceiling", async (t) => {
  const { sent, call } = await serve(t);
  const hers = (await call(`/api/review/now?profile=${SIS}`, { body: { action: "volume", step: 99, steps: 7 } })).json;
  assert.equal(hers.level, 30);
  assert.deepEqual(sent.at(-1), { player_id: "her-speaker", volume_level: 30 });
  assert.equal((await call(`/api/review/now?profile=${SIS}`)).json.ceiling, 30);
  const his = (await call("/api/review/now", { body: { action: "volume", step: 99, steps: 7 } })).json;
  assert.equal(his.level, 50);
  assert.deepEqual(sent.at(-1), { player_id: "his-speaker", volume_level: 50 });
});

test("a message read aloud, and Prøv, are levelled under her room's ceiling", async (t) => {
  const { db, sent, call } = await serve(t);
  ensureChat(db, SIS);
  // Her kiosk, with chat on: reading aloud then keeps no hours, so this runs at any time of day.
  const secret = newDeviceSecret(db, SIS);
  setChatEnabled(db, SIS, true);
  const m = receive(db, SIS, parentContact(db, SIS)!.id, "Hei", "admin");
  assert.ok(m.ok);
  assert.equal((await call("/api/chat/speak", { cookie: `pb_profile=${SIS}; pb_device=${secret}`, body: { id: m.message.id, step: 7, steps: 7 } })).json.ok, true);
  assert.equal(sent.at(-1)!.volume_level, 30, "her top block is her ceiling");
  assert.equal((await call(`/api/review/voice/try?profile=${SIS}`, { body: {} })).json.ok, true);
  assert.equal(sent.at(-1)!.volume_level, Math.round((2 / 7) * 30));
});
