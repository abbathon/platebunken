/**
 * The games room through the real app (app.ts → gamesRoutes.ts → romm.ts), PROTOTYPE: nothing
 * answers while it is off or RomM is not configured, the switch is the parent's, the token never
 * reaches a page, covers are piped, and only the play page is cross-origin isolated.
 *
 *   node --test src/server/games.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

const pub = mkdtempSync(join(tmpdir(), "platebunken-games-"));
writeFileSync(join(pub, "index.html"), "<!doctype html><title>crate</title>");
writeFileSync(join(pub, "games.html"), "<!doctype html><title>play</title>");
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
const { save, load, DEFAULTS, PARENT_SETTINGS } = await import("./settings.ts");
const { createRomm, rommConfig, coverPathOf } = await import("./romm.ts");

const KID = config.profile.id;
const SIS = "child_b";
const TOKEN = "rmm_secret_test_token";
const ROMM = "http://romm.example";

/** A RomM that answers like 5.5.2, and remembers what it was asked. */
function fakeRomm() {
  const asked: { url: string; auth: string | null }[] = [];
  const items = Array.from({ length: 3 }, (_, i) => ({
    id: 11 + i, name: `Game ${i}`, fs_name: `g${i}.zip`, platform_slug: "nes", platform_display_name: "Nintendo Entertainment System",
    path_cover_small: `/assets/romm/resources/roms/1/${11 + i}/cover/small.png?ts=123`,
    path_cover_large: i === 2 ? "" : `/assets/romm/resources/roms/1/${11 + i}/cover/big.png?ts=123`,
  }));
  items.push({ ...items[0]!, id: 99, name: "Sneaky", path_cover_large: "/etc/passwd", path_cover_small: "/assets/romm/resources/../../x" });
  const fetcher = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    asked.push({ url: u, auth: new Headers(init?.headers).get("authorization") });
    if (u.startsWith(`${ROMM}/api/roms?`)) return Response.json({ items, total: items.length, limit: 200, offset: 0 });
    if (u.startsWith(`${ROMM}/assets/romm/resources/`)) return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } });
    return new Response("no", { status: 404 });
  }) as typeof fetch;
  return { asked, romm: createRomm({ url: ROMM, publicUrl: "https://romm.example", token: TOKEN, collectionId: 1 }, fetcher) };
}

async function serve(t: import("node:test").TestContext, opts: { configured?: boolean; enabled?: boolean } = {}) {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "his");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  if (opts.enabled ?? true) { save(db, { gamesEnabled: true }, KID); save(db, { gamesEnabled: true }, SIS); }
  const f = fakeRomm();
  const server = createServer(createApp(db, { romm: opts.configured === false ? null : f.romm }));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { db, base, asked: f.asked };
}

test("gamesEnabled is off by default, strictly true, and the parent's", () => {
  assert.equal(DEFAULTS.gamesEnabled, false);
  assert.ok(PARENT_SETTINGS.includes("gamesEnabled"));
  const db = openStore(":memory:");
  ensureProfile(db, KID, "his");
  save(db, { gamesEnabled: "yes" });
  assert.equal(load(db).gamesEnabled, false);
  save(db, { gamesEnabled: true });
  assert.equal(load(db).gamesEnabled, true);
});

test("a kiosk cannot switch the games on through /api/settings", async (t) => {
  const { base, db } = await serve(t, { enabled: false });
  const r = await fetch(`${base}/api/settings`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ gamesEnabled: true }) });
  assert.equal(r.status, 401);
  assert.equal(load(db).gamesEnabled, false);
  const ok = await fetch(`${base}/api/settings`, { method: "PUT", headers: { "content-type": "application/json", "x-platebunken-pin": "246810" }, body: JSON.stringify({ gamesEnabled: true }) });
  assert.equal(ok.status, 200);
  assert.equal(load(db).gamesEnabled, true);
});

test("off, every game route is 404 and RomM is never asked", async (t) => {
  const { base, asked } = await serve(t, { enabled: false });
  for (const path of ["/api/games", "/games/cover/11", "/games/play?rom=11", "/games.html"]) {
    assert.equal((await fetch(`${base}${path}`)).status, 404, path);
  }
  assert.equal(asked.length, 0);
});

test("unconfigured (no ROMM_URL/ROMM_TOKEN), on or not, every game route is 404", async (t) => {
  const { base } = await serve(t, { configured: false, enabled: true });
  for (const path of ["/api/games", "/games/cover/11", "/games/play?rom=11"]) {
    assert.equal((await fetch(`${base}${path}`)).status, 404, path);
  }
  assert.equal(rommConfig({}), null);
  assert.equal(rommConfig({ ROMM_URL: "http://romm.example" }), null);
  assert.equal(rommConfig({ ROMM_URL: "romm.example", ROMM_TOKEN: "rmm_x" }), null);
  assert.deepEqual(rommConfig({ ROMM_URL: "http://romm.example/", ROMM_TOKEN: "rmm_x" }), { url: "http://romm.example", publicUrl: "http://romm.example", token: "rmm_x", collectionId: 1 });
});

test("on: the collection's games, our own cover paths, and never the token", async (t) => {
  const { base, asked } = await serve(t);
  const r = await fetch(`${base}/api/games`);
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.ok(!text.includes(TOKEN), "the token is not in the page's answer");
  assert.ok(!text.includes("/assets/romm"), "RomM's own paths are not handed out");
  const d = JSON.parse(text) as { games: { id: number; cover: string | null; platform: string }[]; player: string };
  assert.deepEqual(d.games.map((g) => g.id), [11, 12, 13, 99]);
  assert.equal(d.games[0]!.cover, "/games/cover/11?v=123");
  assert.equal(d.games[2]!.cover, "/games/cover/13?v=123", "the small cover when there is no large one");
  assert.equal(d.games[3]!.cover, null, "a path outside RomM's resources is dropped");
  assert.equal(d.games[0]!.platform, "nes");
  assert.equal(d.player, "https://romm.example/rom/{id}/ejs");
  assert.ok(asked.every((a) => a.auth === `Bearer ${TOKEN}`));
  assert.ok(asked[0]!.url.includes("collection_id=1"));
  // Kept for a minute: a second ask does not go to RomM.
  await fetch(`${base}/api/games`);
  assert.equal(asked.length, 1);
});

test("the cover proxy pipes RomM's picture, and only for a game in the collection", async (t) => {
  const { base, asked } = await serve(t);
  const r = await fetch(`${base}/games/cover/11?v=123`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/png");
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [1, 2, 3]);
  assert.ok(asked.some((a) => a.url === `${ROMM}/assets/romm/resources/roms/1/11/cover/small.png?ts=123`));
  assert.equal((await fetch(`${base}/games/cover/99`)).status, 404);
  assert.equal((await fetch(`${base}/games/cover/12345`)).status, 404);
  assert.equal((await fetch(`${base}/games/cover/..%2F..%2Fetc`)).status, 404);
});

test("only the play page is cross-origin isolated, and only for a game in the collection", async (t) => {
  const { base } = await serve(t);
  const play = await fetch(`${base}/games/play?rom=11`);
  assert.equal(play.status, 200);
  assert.equal(play.headers.get("cross-origin-opener-policy"), "same-origin");
  assert.equal(play.headers.get("cross-origin-embedder-policy"), "require-corp");
  assert.match(play.headers.get("content-security-policy") ?? "", /frame-src https:\/\/romm\.example/);
  assert.match(await play.text(), /<title>play<\/title>/);
  assert.equal((await fetch(`${base}/games/play?rom=12345`)).status, 404);
  assert.equal((await fetch(`${base}/games.html`)).status, 404);
  const crate = await fetch(`${base}/`);
  assert.equal(crate.status, 200);
  assert.equal(crate.headers.get("cross-origin-embedder-policy"), null, "the crate never gets COEP");
});

test("the switch per profile in /admin takes the login", async (t) => {
  const { base, db } = await serve(t, { enabled: false });
  const put = (h: Record<string, string>) => fetch(`${base}/api/review/games`, { method: "PUT", headers: { "content-type": "application/json", ...h }, body: JSON.stringify({ profile: SIS, enabled: true }) });
  assert.equal((await put({})).status, 401);
  const r = await put({ "x-platebunken-pin": "246810" });
  assert.equal(r.status, 200);
  const d = await r.json() as { configured: boolean; profiles: { id: string; enabled: boolean; home: string }[] };
  assert.equal(d.configured, true);
  assert.deepEqual(d.profiles.find((p) => p.id === SIS), { id: SIS, label: "child B", home: "veggen", enabled: true });
  assert.equal(load(db, SIS).gamesEnabled, true);
  assert.equal(load(db, KID).gamesEnabled, false, "one profile's switch is not the other's");
});

test("coverPathOf keeps RomM's resources and nothing else", () => {
  assert.equal(coverPathOf("/assets/romm/resources/roms/1/2/cover/big.png?ts=1"), "/assets/romm/resources/roms/1/2/cover/big.png?ts=1");
  assert.equal(coverPathOf("https://images.example/x.png"), null);
  assert.equal(coverPathOf("/assets/romm/resources/../../../etc/passwd"), null);
  assert.equal(coverPathOf(""), null);
  assert.equal(coverPathOf(null), null);
});
