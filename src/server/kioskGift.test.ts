/**
 * His kiosk's present (kioskGift.ts) through the real app: the parent wraps it (and what is
 * inside goes off), his kiosk sees it waiting, opening switches everything inside on at once
 * and only once, the kiosk cannot wrap it or open it through /api/settings, and her kiosk has
 * none of it.
 *
 *   node --test src/server/kioskGift.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

const pub = mkdtempSync(join(tmpdir(), "platebunken-gift-"));
writeFileSync(join(pub, "index.html"), "<!doctype html><title>crate</title>");
test.after(() => rmSync(pub, { recursive: true, force: true }));
process.env.PUBLIC_DIR = pub;
process.env.NOTE_PIN = "246810";
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const { createProfile } = await import("../store/profiles.ts");
const { ensureProfile } = await import("../store/crate.ts");
const { createApp } = await import("./app.ts");
const { config } = await import("./config.ts");
const { save, load } = await import("./settings.ts");
const { kioskGift, openGift, wrapGift } = await import("./kioskGift.ts");

const KID = config.profile.id;
const SIS = "child_b";
const PIN = { "x-platebunken-pin": "246810" };

async function serve(t: import("node:test").TestContext) {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "his");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  const server = createServer(createApp(db, {}));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, o: { body?: unknown; headers?: Record<string, string>; method?: string } = {}) => {
    const r = await fetch(base + path, {
      method: o.method ?? (o.body !== undefined ? "POST" : "GET"),
      headers: { ...(o.body !== undefined ? { "content-type": "application/json" } : {}), ...o.headers },
      body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
    });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  return { db, call };
}

test("wrapping switches off what is inside; opening switches it all on, once", () => {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "his");
  save(db, { studioEnabled: true, videosEnabled: true, studioGames: ["remiks", "syng"] });
  assert.equal(kioskGift(db).wrapped, null);
  assert.equal(wrapGift(db, []).ok, false);
  assert.equal(wrapGift(db, ["nonsense"]).ok, false);
  assert.equal(wrapGift(db, ["videos", "studio", "studio", "x"]).ok, true);
  assert.deepEqual(kioskGift(db).items, ["studio", "videos"]);
  let s = load(db);
  assert.equal(s.studioEnabled, false);
  assert.equal(s.videosEnabled, false);
  // The games he will find in the studio are left as the parent ticked them.
  assert.deepEqual(s.studioGames, ["remiks", "syng"]);
  assert.equal(openGift(db).opened, true);
  s = load(db);
  assert.equal(s.studioEnabled, true);
  assert.equal(s.videosEnabled, true);
  assert.equal(kioskGift(db).wrapped, null);
  assert.ok(kioskGift(db).opened);
  // Told twice (the page retries): nothing changes the second time.
  save(db, { videosEnabled: false });
  assert.equal(openGift(db).opened, false);
  assert.equal(load(db).videosEnabled, false);
});

test("only what was wrapped is switched on", () => {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "his");
  wrapGift(db, ["studio"]);
  openGift(db);
  assert.equal(load(db).studioEnabled, true);
  assert.equal(load(db).videosEnabled, false);
});

test("the routes: the parent wraps, his kiosk sees it and opens it", async (t) => {
  const { db, call } = await serve(t);
  assert.deepEqual((await call("/api/gift")).json, { ok: true, gift: false, items: [] });
  // The parent's route takes the login.
  assert.equal((await call("/api/gift/admin")).status, 401);
  assert.equal((await call("/api/gift/admin", { body: { wrap: ["studio"] } })).status, 401);
  assert.equal(kioskGift(db).wrapped, null);
  assert.equal((await call("/api/gift/admin", { body: { wrap: [] }, headers: PIN })).status, 400);
  const w = await call("/api/gift/admin", { body: { wrap: ["studio", "videos"] }, headers: PIN });
  assert.equal(w.status, 200);
  assert.deepEqual(w.json.items, ["studio", "videos"]);
  assert.deepEqual((await call("/api/gift")).json, { ok: true, gift: true, items: ["studio", "videos"] });
  assert.equal((await call("/api/gift", { body: { opened: "yes" } })).status, 400);
  const o = await call("/api/gift", { body: { opened: true } });
  assert.equal(o.status, 200);
  assert.equal(o.json.opened, true);
  assert.equal(o.json.settings.studioEnabled, true);
  assert.equal(o.json.settings.videosEnabled, true);
  assert.equal((await call("/api/gift")).json.gift, false);
  assert.equal((await call("/api/gift", { body: { opened: true } })).json.opened, false);
});

test("the parent can take it away unopened, and nothing is switched on", async (t) => {
  const { db, call } = await serve(t);
  await call("/api/gift/admin", { body: { wrap: ["studio", "videos"] }, headers: PIN });
  const off = await call("/api/gift/admin", { body: { wrap: false }, headers: PIN });
  assert.equal(off.json.wrapped, null);
  assert.equal((await call("/api/gift")).json.gift, false);
  assert.equal((await call("/api/gift", { body: { opened: true } })).json.opened, false);
  assert.equal(load(db).studioEnabled, false);
});

test("the kiosk's own settings cannot wrap or open it", async (t) => {
  const { db, call } = await serve(t);
  await call("/api/gift/admin", { body: { wrap: ["studio"] }, headers: PIN });
  const r = await call("/api/settings", { method: "PUT", body: { "kiosk.gift": { wrapped: null, items: [] } } });
  assert.equal(r.status, 200);
  assert.ok(kioskGift(db).wrapped);
  assert.equal((await call("/api/settings")).json["kiosk.gift"], undefined);
});

test("her kiosk has no present of this kind", async (t) => {
  const { call } = await serve(t);
  const her = { "x-platebunken-profile": SIS };
  assert.equal((await call("/api/gift", { headers: her })).status, 404);
  assert.equal((await call("/api/gift", { body: { opened: true }, headers: her })).status, 404);
  assert.equal((await call(`/api/gift/admin?profile=${SIS}`, { headers: PIN })).status, 404);
});
