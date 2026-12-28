/**
 * The games room through the real app (app.ts → gamesRoutes.ts → romm.ts), PROTOTYPE: nothing
 * answers while it is off or RomM is not configured, the switch is the parent's, the token never
 * reaches a page, covers, games and the emulator are piped, only what will start is on the shelf,
 * and each child has a place of their own in each game.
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

/** A RomM that answers like 5.5.2, and remembers what it was asked. `gone`: listed, but without a file. `state.mode`: "down" or "hang". */
function fakeRomm() {
  const asked: { url: string; auth: string | null; method: string }[] = [];
  const state = { mode: "ok", gone: new Set([14]) };
  const one = (id: number, slug: string, file: string) => ({
    id, name: `Game ${id}`, fs_name: file, fs_extension: file.split(".").pop(), platform_slug: slug, platform_display_name: slug, has_file_on_disk: true,
    path_cover_small: `/assets/romm/resources/roms/1/${id}/cover/small.png?ts=123`,
    path_cover_large: id === 13 ? "" : `/assets/romm/resources/roms/1/${id}/cover/big.png?ts=123`,
  });
  const items = [
    one(11, "nes", "g & 1 [!].nes"), one(12, "genesis", "g.bin"), one(13, "gbc", "g.gbc"), one(14, "nes", "gone.nes"),
    one(15, "n64", "big.z64"), one(16, "psx", "folder"), one(17, "nes", "packed.zip"),
    { ...one(99, "nes", "s.nes"), name: "Sneaky", path_cover_large: "/etc/passwd", path_cover_small: "/assets/romm/resources/../../x" },
  ];
  const fetcher = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    asked.push({ url: u, auth: new Headers(init?.headers).get("authorization"), method: init?.method ?? "GET" });
    if (state.mode === "down") throw new Error("connect ECONNREFUSED");
    if (state.mode === "hang") return new Promise<Response>(() => {});
    if (u.startsWith(`${ROMM}/api/roms?`)) return Response.json({ items, total: items.length, limit: 200, offset: 0 });
    if (u.startsWith(`${ROMM}/assets/romm/resources/`)) return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } });
    const file = /\/api\/roms\/(\d+)\/content\//.exec(u);
    if (file && !state.gone.has(Number(file[1]))) return new Response(init?.method === "HEAD" ? null : new Uint8Array([78, 69, 83]), { headers: { "content-type": "application/octet-stream", "content-length": "3" } });
    if (u.startsWith(`${ROMM}/assets/emulatorjs/data/`)) return new Response(new Uint8Array([55, 122]), { headers: { "content-type": "application/octet-stream" } });
    return new Response("no", { status: 404 });
  }) as typeof fetch;
  return { asked, state, romm: createRomm({ url: ROMM, token: TOKEN, collectionId: 1 }, fetcher) };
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
  return { db, base, asked: f.asked, state: f.state };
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
  for (const path of ["/api/games", "/api/games/11", "/api/games/11/save", "/games/cover/11", "/games/rom/11", "/games/emu/fceumm.data", "/games.html"]) {
    assert.equal((await fetch(`${base}${path}`)).status, 404, path);
  }
  // A child can be on the way in when it is switched off: the way back, not code on a white page.
  const play = await fetch(`${base}/games/play?rom=11&back=${encodeURIComponent("/?profile=x")}`, { redirect: "manual" });
  assert.equal(play.status, 302);
  assert.equal(play.headers.get("location"), "/?profile=x#spill");
  assert.equal((await fetch(`${base}/games/play?rom=11&back=${encodeURIComponent("//evil.example")}`, { redirect: "manual" })).headers.get("location"), "/#spill");
  assert.equal(asked.length, 0);
});

test("unconfigured (no ROMM_URL/ROMM_TOKEN), on or not, every game route is 404", async (t) => {
  const { base } = await serve(t, { configured: false, enabled: true });
  for (const path of ["/api/games", "/games/cover/11", "/games/rom/11", "/games/emu/unpack.js"]) {
    assert.equal((await fetch(`${base}${path}`)).status, 404, path);
  }
  assert.equal(rommConfig({}), null);
  assert.equal(rommConfig({ ROMM_URL: "http://romm.example" }), null);
  assert.equal(rommConfig({ ROMM_URL: "romm.example", ROMM_TOKEN: "rmm_x" }), null);
  assert.deepEqual(rommConfig({ ROMM_URL: "http://romm.example/", ROMM_TOKEN: "rmm_x" }), { url: "http://romm.example", token: "rmm_x", collectionId: 1 });
});

test("on: the collection's games, our own cover paths, and never the token", async (t) => {
  const { base, asked } = await serve(t);
  const r = await fetch(`${base}/api/games`);
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.ok(!text.includes(TOKEN), "the token is not in the page's answer");
  assert.ok(!text.includes("/assets/romm"), "RomM's own paths are not handed out");
  const d = JSON.parse(text) as { games: { id: number; cover: string | null; platform: string }[] };
  assert.deepEqual(d.games.map((g) => g.id), [11, 12, 13, 99], "not the one without a file, nor a console or a file we cannot play");
  assert.equal(d.games[0]!.cover, "/games/cover/11?v=123");
  assert.equal(d.games[2]!.cover, "/games/cover/13?v=123", "the small cover when there is no large one");
  assert.equal(d.games[3]!.cover, null, "a path outside RomM's resources is dropped");
  assert.equal(d.games[0]!.platform, "nes");
  assert.ok(asked.every((a) => a.auth === `Bearer ${TOKEN}`));
  assert.ok(asked[0]!.url.includes("collection_id=1"));
  // Kept for a minute: a second ask does not go to RomM.
  const before = asked.length;
  await fetch(`${base}/api/games`);
  assert.equal(asked.length, before);
  assert.deepEqual(asked.filter((a) => a.method === "HEAD").length, 5, "each playable game's file is asked for, once");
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

test("the play page reaches this server and nothing else, and is always a page", async (t) => {
  const { base, state } = await serve(t);
  const play = await fetch(`${base}/games/play?rom=11`);
  assert.equal(play.status, 200);
  const policy = play.headers.get("content-security-policy") ?? "";
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.ok(!/unsafe-inline|unsafe-eval'(?<!wasm-unsafe-eval')|https?:/.test(policy), policy);
  assert.match(await play.text(), /<title>play<\/title>/);
  state.mode = "down";
  assert.equal((await fetch(`${base}/games/play?rom=12345`)).status, 200, "an unknown game, RomM away: the page says so itself");
  assert.equal((await fetch(`${base}/games.html`)).status, 404);
  assert.equal((await fetch(`${base}/`)).headers.get("content-security-policy"), null, "the crate has no such policy");
});

test("the game and the emulator are piped, by a short list of names", async (t) => {
  const { base, asked } = await serve(t);
  const d = await (await fetch(`${base}/api/games/11`)).json() as Record<string, unknown>;
  assert.deepEqual({ core: d.core, ext: d.ext, saved: d.saved, words: d.words }, { core: "fceumm", ext: "nes", saved: null, words: false });
  assert.ok(!JSON.stringify(d).includes("[!]"), "the file's own name stays here");
  const rom = await fetch(`${base}/games/rom/11`);
  assert.deepEqual([...new Uint8Array(await rom.arrayBuffer())], [78, 69, 83]);
  assert.equal(rom.headers.get("content-type"), "application/octet-stream");
  assert.ok(asked.some((a) => a.method === "GET" && a.url === `${ROMM}/api/roms/11/content/g%20%26%201%20%5B!%5D.nes?purpose=play`));
  for (const id of [14, 15, 16, 17, 12345]) {
    assert.equal((await fetch(`${base}/games/rom/${id}`)).status, 404, String(id));
    assert.equal((await fetch(`${base}/api/games/${id}`)).status, 404, String(id));
  }
  const core = await fetch(`${base}/games/emu/fceumm.data`);
  assert.equal(core.status, 200); await core.arrayBuffer();
  const js = await fetch(`${base}/games/emu/unpack.js`);
  assert.match(js.headers.get("content-type") ?? "", /javascript/); await js.arrayBuffer();
  assert.ok(asked.some((a) => a.url === `${ROMM}/assets/emulatorjs/data/cores/fceumm-wasm.data`));
  const n = asked.length;
  for (const name of ["emulator.min.js", "loader.js", "ppsspp.data", "__proto__.data", "..%2Fx.data"]) assert.equal((await fetch(`${base}/games/emu/${name}`)).status, 404, name);
  assert.equal(asked.length, n, "RomM is not asked for anything else");
});

test("a press never waits for RomM, and a slow RomM takes nothing off the shelf", async (t) => {
  const { base, state } = await serve(t);
  await (await fetch(`${base}/api/games`)).json();
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 3_600_000 });
  state.mode = "hang";
  const r = await fetch(`${base}/api/games/11`, { signal: AbortSignal.timeout(2000) });
  assert.equal(r.status, 200);
});

test("each child has a place of their own in a game", async (t) => {
  const { base } = await serve(t);
  const url = (who: string, id = 11) => `${base}/api/games/${id}/save?profile=${who}`;
  const put = (u: string, bytes: Uint8Array, core = "fceumm-0123abcd") => fetch(u, { method: "PUT", headers: { "content-type": "application/octet-stream", "x-core": core }, body: bytes as Uint8Array<ArrayBuffer> });
  assert.equal((await fetch(url(KID))).status, 204);
  assert.equal((await put(url(KID), new Uint8Array([1, 2, 3]))).status, 200);
  assert.equal((await put(url(KID), new Uint8Array([4, 5]), "fceumm-89abcdef")).status, 200);
  const mine = await fetch(url(KID));
  assert.equal(mine.headers.get("x-core"), "fceumm-89abcdef");
  assert.deepEqual([...new Uint8Array(await mine.arrayBuffer())], [4, 5], "the newest, and only that");
  assert.equal((await fetch(url(SIS))).status, 204, "not the other child's");
  assert.equal((await fetch(url(KID, 12))).status, 204, "nor another game's");
  assert.ok(((await (await fetch(`${base}/api/games/11?profile=${KID}`)).json()) as { saved: string | null }).saved);
  assert.equal((await put(url(KID), new Uint8Array([1]), "x; drop")).status, 400);
  assert.equal((await put(url(KID), new Uint8Array())).status, 400);
  assert.equal((await put(url(KID, 12345), new Uint8Array([1]))).status, 404);
  assert.equal((await fetch(`${base}/api/games/11`, { method: "PUT", body: "x" })).status, 405);
});

test("a picture of where they were goes with the place, to this child's shelf alone", async (t) => {
  const { base } = await serve(t);
  const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.from([9, 0, 0, 0]), Buffer.from("WEBPVP8 x")]);
  const put = (pic: Uint8Array, n = String(pic.length)) => fetch(`${base}/api/games/11/save?profile=${SIS}`, { method: "PUT", headers: { "x-core": "fceumm-0123abcd", "x-picture": n }, body: Buffer.concat([pic, Buffer.from([7, 8])]) });
  assert.equal((await put(webp)).status, 200);
  const shelf = async (who: string) => ((await (await fetch(`${base}/api/games?profile=${who}`)).json()) as { games: { id: number; picture: string | null; played: string | null }[] }).games.find((g) => g.id === 11)!;
  const g = await shelf(SIS);
  assert.match(g.picture ?? "", /^\/games\/picture\/11\?v=\d+$/); assert.ok(g.played);
  const pic = await fetch(`${base}/games/picture/11?profile=${SIS}`);
  assert.equal(pic.headers.get("content-type"), "image/webp");
  assert.deepEqual(Buffer.from(await pic.arrayBuffer()), webp);
  assert.deepEqual([...new Uint8Array(await (await fetch(`${base}/api/games/11/save?profile=${SIS}`)).arrayBuffer())], [7, 8], "the place without the picture");
  assert.deepEqual([(await shelf(KID)).picture, (await shelf(KID)).played], [null, null]);
  assert.equal((await fetch(`${base}/games/picture/11?profile=${KID}`)).status, 404);
  assert.equal((await put(Buffer.from("<svg onload=x>"))).status, 200);
  assert.equal((await shelf(SIS)).picture, null, "what is no picture is not kept as one");
  for (const n of ["-1", "x", "999999", String(webp.length + 2)]) assert.equal((await put(webp, n)).status, 400, n);
});

/** What /admin sends for one tick, and what the store keeps before it. */
const tick = (base: string, x: object) => fetch(`${base}/api/review/games`, { method: "PUT", headers: { "content-type": "application/json", "x-platebunken-pin": "246810" }, body: JSON.stringify({ profile: SIS, ...x }) });

test("each child has the games the parent ticked, and nothing else answers", async (t) => {
  const { base, db } = await serve(t);
  assert.equal(load(db, SIS).gamesShown, null, "all of them until a parent chooses");
  const r = await tick(base, { game: 11, shown: false });
  assert.equal(r.status, 200);
  assert.equal((await tick(base, { game: 99, shown: false })).status, 200);
  assert.equal((await tick(base, { game: 12, two: true })).status, 200);
  const d = await r.json() as { games: { id: number }[]; profiles: { id: string; shown: number[] | null; two: number[] }[] };
  assert.deepEqual(d.games.map((g) => g.id), [11, 12, 13, 99], "the parent sees them all");
  assert.deepEqual(d.profiles.find((p) => p.id === SIS)!.shown, [12, 13, 99]);
  assert.deepEqual([load(db, SIS).gamesShown, load(db, SIS).gamesForTwo], [[12, 13], [12]]);
  assert.equal(load(db, SIS).gamesEnabled, true, "a choice of games does not touch the switch");
  const shelf = async (who: string) => ((await (await fetch(`${base}/api/games?profile=${who}`)).json()) as { games: { id: number; two: boolean }[] }).games.map((g) => `${g.id}${g.two ? "*" : ""}`);
  assert.deepEqual(await shelf(SIS), ["12*", "13"]);
  assert.deepEqual(await shelf(KID), ["11", "12", "13", "99"]);
  for (const path of ["/api/games/11", "/games/rom/11"]) assert.equal((await fetch(`${base}${path}?profile=${SIS}`)).status, 404, path);
  assert.equal((await fetch(`${base}/api/games/11/save?profile=${SIS}`, { method: "PUT", headers: { "x-core": "fceumm-0123abcd" }, body: "x" })).status, 404);
  for (const id of [11, 99]) assert.equal((await tick(base, { game: id, shown: true })).status, 200);
  assert.equal((await shelf(SIS)).length, 4, "ticked again, they are back");
  for (const bad of [{}, { shown: true }, { game: 11 }, { game: "11", shown: true }, { game: 11, shown: null }, { game: 11, two: 1 }, { game: 0, two: true }, { enabled: 1 }]) assert.equal((await tick(base, bad)).status, 400, JSON.stringify(bad));
  assert.equal((await tick(base, { profile: "nobody", game: 11, shown: true })).status, 404);
  assert.equal((await fetch(`${base}/api/settings?profile=${SIS}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ gamesShown: null }) })).status, 401);
});

test("a tick changes that game alone: one hidden while its file is away stays hidden", async (t) => {
  // Game 14 has no file RomM can hand out, so /admin does not draw it (review N5, 2026-12-27).
  const { base, db } = await serve(t);
  save(db, { gamesShown: [11, 12, 13], gamesForTwo: [14] }, SIS);
  assert.equal((await tick(base, { game: 11, two: true })).status, 200);
  assert.deepEqual([load(db, SIS).gamesShown, load(db, SIS).gamesForTwo], [[11, 12, 13], [14, 11]], "«For to» says nothing about who is shown");
  assert.equal((await tick(base, { game: 99, shown: true })).status, 200);
  assert.deepEqual(load(db, SIS).gamesShown, [11, 12, 13, 99], "every box on screen is ticked, and it is still not all of them");
  assert.equal((await tick(base, { game: 11, shown: true })).status, 200, "ticked twice is ticked");
  assert.deepEqual(load(db, SIS).gamesShown, [11, 12, 13, 99]);
});

test("a tab from before the last release cannot put its own list of games back", async (t) => {
  const { base, db } = await serve(t);
  save(db, { gamesShown: [11, 13] }, SIS);
  for (const old of [{ shown: null, two: [] }, { shown: [11, 12, 13], two: [] }]) {
    const r = await tick(base, old);
    assert.equal(r.status, 409);
    assert.match(((await r.json()) as { error: string }).error, /på nytt/, "and the parent is told what to do");
  }
  assert.deepEqual(load(db, SIS).gamesShown, [11, 13]);
});

test("the switch per profile in /admin takes the login", async (t) => {
  const { base, db } = await serve(t, { enabled: false });
  const put = (h: Record<string, string>) => fetch(`${base}/api/review/games`, { method: "PUT", headers: { "content-type": "application/json", ...h }, body: JSON.stringify({ profile: SIS, enabled: true }) });
  assert.equal((await put({})).status, 401);
  const r = await put({ "x-platebunken-pin": "246810" });
  assert.equal(r.status, 200);
  const d = await r.json() as { configured: boolean; profiles: { id: string; enabled: boolean; home: string }[] };
  assert.equal(d.configured, true);
  const st = await (await fetch(`${base}/api/review/games`, { headers: { "x-platebunken-pin": "246810" } })).json() as { romm: { count: number; missing: string[]; other: number } };
  assert.deepEqual([st.romm.count, st.romm.missing, st.romm.other], [4, ["Game 14"], 3], "the parent sees what is not on the shelf, and why");
  assert.deepEqual(d.profiles.find((p) => p.id === SIS), { id: SIS, label: "child B", home: "veggen", enabled: true, shown: null, two: [] });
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
