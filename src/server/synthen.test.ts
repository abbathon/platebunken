/**
 * Synthen's switch (synthen.ts) through the real routes: off until a parent turns it on, on her wall only,
 * and off again when the parent says so.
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

const KID = config.profile.id, SIS = "child_b";

async function serve(t: { after: (fn: () => void) => void }) {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  const server = createServer(createApp(db, { ma: async () => null } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return async (path: string, o: { profile?: string; method?: string; json?: unknown; pin?: boolean } = {}) => {
    const headers: Record<string, string> = {};
    if (o.profile) headers["x-platebunken-profile"] = o.profile;
    if (o.json !== undefined) headers["content-type"] = "application/json";
    if (o.pin !== false && path.startsWith("/api/review")) headers["x-platebunken-pin"] = "246810";
    const r = await fetch(base + path, { method: o.method ?? "GET", headers, body: o.json !== undefined ? JSON.stringify(o.json) : undefined });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
}

test("off until a parent turns it on, only on her wall, and off again", async (t) => {
  const call = await serve(t), hers = `/api/review/synthen?profile=${SIS}`;
  assert.equal((await call("/api/synthen", { profile: SIS })).status, 404);
  assert.deepEqual((await call(hers)).json, { ok: true, enabled: false });
  assert.equal((await call(hers, { method: "PUT", json: { enabled: "yes" } })).status, 400);
  assert.equal((await call("/api/synthen", { profile: SIS })).status, 404, "a bad request switches nothing");
  assert.deepEqual((await call(hers, { method: "PUT", json: { enabled: true } })).json, { ok: true, enabled: true });
  assert.deepEqual(await call("/api/synthen", { profile: SIS }), { status: 200, json: { ok: true } });
  assert.equal((await call("/api/synthen", { profile: KID })).status, 403, "never on her brother's kiosk");
  assert.equal((await call("/api/review/synthen", { method: "PUT", json: { enabled: true } })).status, 409);
  assert.deepEqual((await call(hers, { method: "PUT", json: { enabled: false } })).json, { ok: true, enabled: false });
  assert.equal((await call("/api/synthen", { profile: SIS })).status, 404);
});

test("the switch is the parent's: without the PIN it cannot be moved", async (t) => {
  const call = await serve(t), hers = `/api/review/synthen?profile=${SIS}`;
  assert.ok([401, 403].includes((await call(hers, { method: "PUT", json: { enabled: true }, pin: false })).status));
  assert.equal((await call("/api/synthen", { profile: SIS })).status, 404);
});
