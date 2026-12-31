/**
 * Profiles through the real routes (docs/plans/2026-11-29-studio-and-sibling.md §5).
 *
 *   node --test src/server/
 *
 * The first test is the contract with the existing kiosk: a request that names no profile gets
 * byte for byte what it got before profiles existed. Everything after that is the second
 * profile, and the ways it must not reach the first.
 *
 * A real HTTP server on a free port, a store in memory and a page in a temp directory. Music
 * Assistant is not configured, so nothing here can reach a speaker.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

const pub = mkdtempSync(join(tmpdir(), "platebunken-app-"));
writeFileSync(join(pub, "index.html"), "<!doctype html><title>crate</title>");
test.after(() => rmSync(pub, { recursive: true, force: true }));
// config.ts reads the environment once, at import, so this has to be set before it is loaded.
process.env.PUBLIC_DIR = pub;
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;
const PIN = "13572468";
process.env.NOTE_PIN = PIN;

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile, setExplicitFilter } = await import("../store/profiles.ts");
const { createApp } = await import("./app.ts");
const { wireCrate } = await import("./crate.ts");
const { wireSettings } = await import("./settings.ts");
const { config } = await import("./config.ts");
const { forgetMachines } = await import("./machine.ts");
const { MAX_LABEL, MAX_WALL_PLAYLISTS } = await import("../store/playlists.ts");

const KID = config.profile.id;
const SIS = "child_b";

const album = (n: number, explicit: boolean | null) => ({
  uri: `qobuz://album/${n}`, provider: "qobuz", itemId: String(n),
  artist: `Artist ${n}`, title: `Album ${n}`, year: 1990 + n, coverProxyId: `cover-${n}`, explicit,
});

function fixture() {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", search: true });
  // His crate: one record, explicit, approved by a person — explicit is advisory for him.
  for (const [n, explicit] of [[1, true], [2, false], [3, true], [4, null]] as const) {
    crateStore.upsertAlbum(db, album(n, explicit));
    crateStore.setTracks(db, album(n, explicit).uri, [{ n: 1, title: "One" }]);
  }
  crateStore.suggest(db, album(1, true).uri, "seed");
  crateStore.approve(db, KID, album(1, true).uri);
  crateStore.release(db, KID, 1);
  return db;
}

async function serve(t: { after: (fn: () => void) => void }, deps: Record<string, unknown> = {}) {
  const db = fixture();
  const server: Server = createServer(createApp(db, deps as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, opts: { method?: string; body?: unknown; profile?: string; cookie?: string; pin?: string | null } = {}) => {
    const headers: Record<string, string> = {};
    // The parent's routes take the login (adminSession.ts); the header PIN stands in for it
    // unless a test says otherwise (pin: null sends none).
    const parent = path.startsWith("/api/review") || path === "/api/profiles" || path.startsWith("/api/blocks") || path.startsWith("/api/studio/admin")
      // A PUT of settings may carry the parent's switches (settings.ts, PARENT_SETTINGS).
      || (path === "/api/settings" && opts.method === "PUT");
    const pin = opts.pin !== undefined ? opts.pin : parent ? PIN : null;
    if (pin !== null) headers["x-platebunken-pin"] = pin;
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    if (opts.profile) headers["x-platebunken-profile"] = opts.profile;
    if (opts.cookie) headers.cookie = opts.cookie;
    const r = await fetch(base + path, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await r.text();
    return { status: r.status, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })(), headers: r.headers };
  };
  return { db, call, base };
}

/* ── the existing child: nothing he can observe changes ────────────────── */

test("no profile in the request: the crate, settings and stats are exactly the default profile's", async (t) => {
  const { db, call } = await serve(t);
  assert.equal((await call("/api/crate")).text, JSON.stringify(wireCrate(db, KID)));
  assert.equal((await call("/api/settings")).text, JSON.stringify(wireSettings(db)));
  assert.equal((await call("/api/stats?days=30")).status, 200);
  assert.equal((await call("/api/review")).status, 200);
});

test("his progress bar and her now-playing bar have separate routes", async (t) => {
  // Both were once written as GET /api/speaker/now; the first handler swallowed the second, and
  // his playing row lost its bar. With MA not configured, his is a null position, hers is idle.
  const { call } = await serve(t);
  assert.equal((await call("/api/speaker/position")).json.position, null);
  assert.equal((await call("/api/speaker/now")).json.state, "idle");
});

test("his position answer also carries the speaker's level and whether his alarm rings", async (t) => {
  // The page asks one thing every two seconds; the blocks and the alarm ride along with it.
  const { call } = await serve(t);
  assert.deepEqual((await call("/api/speaker/position")).json, { position: null, volume: null, ceiling: config.volume.ceiling, alarm: false });
  const cfg = (await call("/api/speaker/config")).json;
  assert.equal(cfg.level, null, "no Music Assistant: no level known, and the page starts from VOLUME_START");
});

test("the page itself, served without ?profile=, sets no cookie", async (t) => {
  const { call } = await serve(t);
  const r = await call("/");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("set-cookie"), null);
});

test("pinning is refused for the approval profile, and his crate does not change", async (t) => {
  const { db, call } = await serve(t);
  const before = JSON.stringify(wireCrate(db, KID));
  const r = await call("/api/pin", { body: { uri: album(2, false).uri } });
  assert.equal(r.status, 403);
  assert.equal(r.json.ok, false);
  assert.equal(JSON.stringify(wireCrate(db, KID)), before);
});

test("his profile is reported as approval, with text and search off", async (t) => {
  const { call } = await serve(t);
  assert.deepEqual((await call("/api/profile")).json, { id: KID, gate: "approval", text: false, search: false, explicitFilter: "marked" });
});

/* ── the second profile ───────────────────────────────────────────────── */

test("a kiosk bound by ?profile= gets a cookie, and the cookie selects her wall", async (t) => {
  const { call } = await serve(t);
  const page = await call("/?profile=" + SIS);
  const cookie = (page.headers.get("set-cookie") ?? "").split(";")[0]!;
  assert.equal(cookie, `pb_profile=${SIS}`);
  assert.deepEqual((await call("/api/crate", { cookie })).json.slots, [], "her wall starts empty");
  assert.equal((await call("/api/profile", { cookie })).json.gate, "open-with-review");
});

test("her profile carries its label, for her wall's title; his answer is exactly what it was", async (t) => {
  const { call } = await serve(t);
  assert.equal((await call("/api/profile", { profile: SIS })).json.label, "child B");
  assert.equal("label" in (await call("/api/profile")).json, false);
});

test("an unknown profile is a 404, never a fallback to his crate", async (t) => {
  const { call } = await serve(t);
  assert.equal((await call("/api/crate", { profile: "nobody" })).status, 404);
  assert.equal((await call("/api/played", { profile: "nobody", body: { uri: album(1, true).uri } })).status, 404);
});

test("she pins a clean or unmarked record; a marked-explicit one is refused (the default filter)", async (t) => {
  const { db, call } = await serve(t);
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: album(2, false).uri } })).json.ok, true);
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: album(3, true).uri } })).status, 403);
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: album(4, null).uri } })).json.ok, true, "unmarked passes in marked");
  const wall = (await call("/api/crate", { profile: SIS })).json;
  assert.deepEqual(wall.slots.map((s: { album: { uri: string } }) => s.album.uri), [album(2, false).uri, album(4, null).uri]);
  assert.equal((await call("/api/crate")).text, JSON.stringify(wireCrate(db, KID)), "his crate is untouched");
});

test("with the strict filter, an unmarked record is refused too", async (t) => {
  const { db, call } = await serve(t);
  setExplicitFilter(db, SIS, "strict");
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: album(4, null).uri } })).status, 403);
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: album(2, false).uri } })).json.ok, true);
  assert.equal((await call("/api/profile", { profile: SIS })).json.explicitFilter, "strict");
});

test("with the filter off, a marked-explicit record can be pinned", async (t) => {
  const { db, call } = await serve(t);
  setExplicitFilter(db, SIS, "off");
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: album(3, true).uri } })).json.ok, true);
  assert.equal((await call("/api/crate")).text, JSON.stringify(wireCrate(db, KID)), "his crate is untouched");
});

test("her settings are her own", async (t) => {
  const { db, call } = await serve(t);
  const his = JSON.stringify(wireSettings(db));
  const r = await call("/api/settings", { method: "PUT", profile: SIS, body: { theme: "hav" } });
  assert.equal(r.json.theme, "hav");
  assert.equal((await call("/api/settings", { profile: SIS })).json.theme, "hav");
  assert.equal(JSON.stringify(wireSettings(db)), his);
});

test("her plays are logged for a clean record she has not pinned, never for an explicit one", async (t) => {
  const { db, call } = await serve(t);
  assert.equal((await call("/api/played", { profile: SIS, body: { uri: album(2, false).uri, track: 1 } })).json.ok, true);
  assert.equal((await call("/api/played", { profile: SIS, body: { uri: album(3, true).uri, track: 1 } })).json.ok, false);
  const plays = db.prepare(`SELECT profile_id, uri FROM play ORDER BY rowid`).all();
  assert.deepEqual(plays.map((p) => ({ ...p })), [{ profile_id: SIS, uri: album(2, false).uri }]);
});

test("her speaker refuses an explicit record before it would touch a room", async (t) => {
  const { call } = await serve(t);
  const r = await call("/api/speaker/play", { profile: SIS, body: { uri: album(3, true).uri, step: 1, steps: 5 } });
  assert.equal(r.status, 403);
  // A clean one gets as far as "no speaker" — the gate passed, and MA is not configured here.
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: album(2, false).uri, step: 1, steps: 5 } })).status, 503);
});

test("his speaker refuses a record that is not in his crate, withdrawn or blocked, before it would touch a room", async (t) => {
  const { db, call } = await serve(t);
  const play = (uri: string) => call("/api/speaker/play", { body: { uri, step: 1, steps: 7 } });
  // In his crate: the gate passes, and it gets as far as "no speaker" (MA is not configured here).
  assert.equal((await play(album(1, true).uri)).status, 503);
  assert.equal((await play(album(2, false).uri)).status, 403, "never approved for him");
  crateStore.withdraw(db, KID, album(1, true).uri);
  assert.equal((await play(album(1, true).uri)).status, 403, "withdrawn while his page still held it");
  crateStore.restore(db, KID, album(1, true).uri);
  assert.equal((await play(album(1, true).uri)).status, 503);
  await call("/api/blocks", { body: { kind: "artist", artist: "Artist 1" } });
  assert.equal((await play(album(1, true).uri)).status, 403, "blocked while his page still held it");
});

test("his alarm takes only a record from his crate", async (t) => {
  const { call } = await serve(t);
  const put = (source: string) => call("/api/alarm/choice", { method: "PUT", body: { source } });
  assert.equal((await put(album(2, false).uri)).status, 403);
  assert.equal((await put("library://radio/2")).status, 403);
  const ok = await put(album(1, true).uri);
  assert.equal(ok.status, 200);
  assert.equal(ok.json.choice.source, album(1, true).uri);
});

/* ── the block list ───────────────────────────────────────────────────── */

test("a block hides the artist from both children, and an unblock puts everything back", async (t) => {
  const { db, call } = await serve(t);
  const before = JSON.stringify(wireCrate(db, KID));
  await call("/api/pin", { profile: SIS, body: { uri: album(2, false).uri } });

  const b = await call("/api/blocks", { body: { kind: "artist", artist: "Artist 1" } });
  assert.equal(b.json.ok, true);
  assert.deepEqual((await call("/api/crate")).json.slots, [], "gone from his crate");
  await call("/api/blocks", { body: { kind: "album", artist: "Artist 2", title: "Album 2" } });
  assert.deepEqual((await call("/api/crate", { profile: SIS })).json.slots, [], "and from her wall");
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: album(2, false).uri } })).status, 403);
  assert.equal((await call("/api/speaker/play", { profile: SIS, body: { uri: album(2, false).uri, step: 1, steps: 5 } })).status, 403);

  const list = (await call("/api/blocks")).json.blocks as { kind: string; key: string }[];
  assert.equal(list.length, 2);
  for (const x of list) assert.equal((await call("/api/blocks/remove", { body: { kind: x.kind, key: x.key } })).json.ok, true);
  assert.equal((await call("/api/crate")).text, before, "unblocked: his crate is byte for byte what it was");
});

test("a blocked album cannot be approved, and leaves the review queue", async (t) => {
  const { db, call } = await serve(t);
  crateStore.suggest(db, album(3, true).uri, "similar");
  assert.equal((await call("/api/review")).json.pending.length, 1);
  await call("/api/blocks", { body: { kind: "artist", artist: "Artist 3" } });
  assert.equal((await call("/api/review")).json.pending.length, 0);
  const r = await call("/api/review/decide", { body: { uri: album(3, true).uri, decision: "approved" } });
  assert.equal(r.json.ok, false);
});

test("the block list is the parent's: without the login nothing is read, added or removed", async (t) => {
  // Her kiosk has a keyboard and sits on the same LAN as this route. Unblocking was one POST.
  const { call } = await serve(t);
  await call("/api/blocks", { body: { kind: "artist", artist: "Artist 2" } });
  const [b] = (await call("/api/blocks")).json.blocks as { kind: string; key: string }[];
  assert.equal((await call("/api/blocks", { pin: null })).status, 401);
  assert.equal((await call("/api/blocks", { pin: null, profile: SIS })).status, 401, "her kiosk's binding is not a login");
  assert.equal((await call("/api/blocks", { pin: null, body: { kind: "artist", artist: "Artist 1" } })).status, 401);
  assert.equal((await call("/api/blocks/remove", { pin: null, body: { kind: b!.kind, key: b!.key } })).status, 401);
  assert.equal((await call("/api/blocks/remove", { pin: "00000000", body: { kind: b!.kind, key: b!.key } })).status, 401);
  assert.deepEqual((await call("/api/blocks")).json.blocks.map((x: { key: string }) => x.key), [b!.key], "still exactly the one block");
});

test("the kiosks' reports are read with the parent's login; a kiosk still posts its own without one", async (t) => {
  // The answer names each kiosk's child (the profile label), so it is not for the LAN at large.
  const { call } = await serve(t);
  forgetMachines();
  t.after(forgetMachines);
  const post = await call("/api/device/report", { body: { kiosk: "kiosk-2", profile: SIS, system: { uptimeSec: 60 } } });
  assert.deepEqual(post.json, { ok: true }, "the laptop's timer has no login and needs none");
  const open = await call("/api/device/report");
  assert.equal(open.status, 401);
  assert.equal(open.text.includes("child B"), false, "no label leaves without the login");
  const mine = await call("/api/device/report", { pin: PIN });
  assert.equal(mine.json.machines[0].profileLabel, "child B");
});

test("a malformed block is a 400", async (t) => {
  const { call } = await serve(t);
  assert.equal((await call("/api/blocks", { body: { kind: "label", artist: "x" } })).status, 400);
  assert.equal((await call("/api/blocks", { body: { kind: "album", artist: "x" } })).status, 400);
});

/* ── the parent's view of her ─────────────────────────────────────────── */

test("the digest says what she pinned and played this week, and what is blocked", async (t) => {
  const { call } = await serve(t);
  await call("/api/pin", { profile: SIS, body: { uri: album(2, false).uri } });
  await call("/api/played", { profile: SIS, body: { uri: album(2, false).uri, track: 1 } });
  const d = (await call(`/api/review/digest?profile=${SIS}&days=7`)).json;
  assert.deepEqual(d.pinned.map((x: { uri: string }) => x.uri), [album(2, false).uri]);
  assert.deepEqual(d.played.map((x: { uri: string; plays: number }) => [x.uri, x.plays]), [[album(2, false).uri, 1]]);
  assert.equal(d.pinned[0].blocked, false);
  assert.deepEqual(d.pinned[0].blocks, []);
});

test("a block from the digest shows there with the key that undoes it, and the undo works", async (t) => {
  const { call } = await serve(t);
  await call("/api/pin", { profile: SIS, body: { uri: album(2, false).uri } });
  await call("/api/blocks", { body: { kind: "artist", artist: "Artist 2", uri: album(2, false).uri } });
  const d = (await call(`/api/review/digest?profile=${SIS}&days=7`)).json;
  assert.equal(d.pinned[0].blocked, true);
  const [b] = d.pinned[0].blocks;
  assert.equal(b.kind, "artist");
  assert.equal((await call("/api/blocks/remove", { body: b })).json.ok, true);
  assert.equal((await call(`/api/review/digest?profile=${SIS}&days=7`)).json.pinned[0].blocked, false);
});

test("the parent's profile list names both, with their gates", async (t) => {
  const { call } = await serve(t);
  const ps = (await call("/api/profiles")).json.profiles as { id: string; gate: string; default: boolean }[];
  assert.deepEqual(ps.map((p) => [p.id, p.gate, p.default]), [[KID, "approval", true], [SIS, "open-with-review", false]]);
});

/* ── one speaker, one profile (P5) ────────────────────────────────────── */

const { restoreTarget } = await import("./speaker.ts");
const { save } = await import("./settings.ts");

test("she cannot choose his speaker: a 409 that names his profile, and nothing is stored", async (t) => {
  const { db, call } = await serve(t);
  restoreTarget("player-his");
  t.after(() => restoreTarget(null));
  const r = await call("/api/settings", { method: "PUT", profile: SIS, body: { playerId: "player-his" } });
  assert.equal(r.status, 409);
  assert.match(r.json.error, /child A/);
  assert.equal(wireSettings(db, SIS).playerId, null);
  const t2 = await call("/api/speaker/target", { profile: SIS, body: { playerId: "player-his" } });
  assert.equal(t2.status, 409, "the other route refuses it too, before asking Music Assistant");
});

test("he cannot choose her speaker either, by either route", async (t) => {
  const { db, call } = await serve(t);
  save(db, { playerId: "player-hers", playerName: "x" }, SIS);
  const r = await call("/api/speaker/target", { body: { playerId: "player-hers" } });
  assert.equal(r.status, 409);
  assert.match(r.json.error, /child B/);
  assert.equal((await call("/api/settings", { method: "PUT", body: { playerId: "player-hers" } })).status, 409);
  assert.equal(wireSettings(db).playerId, null, "his stored speaker is untouched");
});

test("a speaker nobody else has gets past the check (and on to Music Assistant)", async (t) => {
  const { call } = await serve(t);
  restoreTarget("player-his");
  t.after(() => restoreTarget(null));
  // No MA in these tests: past the check, the next answer is MA's ("unknown player" / 503).
  assert.equal((await call("/api/settings", { method: "PUT", profile: SIS, body: { playerId: "player-free" } })).status, 400);
  assert.equal((await call("/api/speaker/target", { profile: SIS, body: { playerId: "player-free" } })).status, 503);
  // Re-choosing his own speaker is not a clash with himself.
  assert.equal((await call("/api/speaker/target", { body: { playerId: "player-his" } })).status, 503);
});

/* ── her school plan (plan §7) ───────────────────────────────────────── */
import { saveUkeplan } from "../store/ukeplan.ts";

test("a school plan is taken only for a profile with a wall, and something that is not one is a 422", async (t) => {
  const { call } = await serve(t);
  assert.equal((await call("/api/review/ukeplan", { body: "not a pdf" })).status, 409, "his profile has no wall");
  const r = await call(`/api/review/ukeplan?profile=${SIS}`, { body: "not a pdf" });
  assert.equal(r.status, 422);
  assert.equal(r.json.ok, false);
});

test("her wall reads her plan; his crate gets none", async (t) => {
  const { db, call } = await serve(t);
  assert.equal((await call("/api/ukeplan", { profile: SIS })).json, null);
  saveUkeplan(db, SIS, { weeks: [49], days: [{ date: "2026-11-30", week: 49, ends: "13:00", lessons: [] }], homework: [], reading: [], topics: [], goals: [], messages: [] }, new Date("2026-11-30T12:00:00"));
  assert.deepEqual((await call("/api/ukeplan", { profile: SIS })).json.weeks, [49]);
  assert.equal((await call("/api/ukeplan")).json, null);
});

test("the plan from Home Assistant reaches her wall, and its state only the parent", async (t) => {
  const { db, call } = await serve(t);
  const { readSkoleplan, saveSkoleplan } = await import("../store/skoleplan.ts");
  assert.equal((await call(`/api/review/ukeplan?profile=${SIS}`)).json.sent, null);
  saveSkoleplan(db, SIS, readSkoleplan(JSON.stringify({ v: 1, updated: new Date().toISOString(), days: [{ date: "2999-01-04", source: "plan", gym: true, lessons: [{ from: "08:30", to: "09:15", subject: "Norsk" }] }] })));
  assert.equal((await call("/api/ukeplan", { profile: SIS })).json.days[0].gym, true);
  assert.equal((await call("/api/ukeplan")).json, null);
  assert.deepEqual((({ to, old }) => ({ to, old }))((await call(`/api/review/ukeplan?profile=${SIS}`)).json.sent), { to: "2999-01-04", old: false });
});

/* ── her games (plan §8) ─────────────────────────────────────────────── */
test("she records a round and gets her stars; the digest shows the practice; his crate has none", async (t) => {
  const { call } = await serve(t);
  const round = { id: "r-1", game: "regn", subject: "matte", level: 2, right: 9, asked: 10, seconds: 120, missed: [{ seed: 7, i: 3, key: "k3", text: "7 · 8 = 56" }], known: [] };
  const post = (body: object, profile: string | undefined = SIS) => call("/api/spill/round", { profile, body });
  const r = await post(round);
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.stars, { "regn:2": 2 });
  assert.equal(Object.keys(r.json.nine)[0], "regn:2", "and the page is told one day of nine is there");
  assert.deepEqual(r.json.again, {}, "what she missed waits for another day");
  await post(round);
  assert.equal((await post({ ...round, id: "r-2", right: 11 })).status, 400);
  // Yesterday's, delivered now: two days with nine of ten.
  assert.deepEqual((await post({ ...round, id: "r-3", ago: 86_400 })).json.stars, { "regn:2": 3 });
  assert.deepEqual((await call("/api/spill", { profile: SIS })).json.stars, { "regn:2": 3 });
  assert.equal((await call("/api/spill/left", { profile: SIS, body: { game: "klokke", subject: "matte", level: 2, seconds: 60 } })).status, 200);
  assert.equal((await call("/api/spill/left", { profile: SIS, body: { game: "klokke", subject: "gym", level: 2, seconds: 60 } })).status, 400);
  const d = (await call(`/api/review/digest?profile=${SIS}&days=7`)).json;
  assert.deepEqual(d.practice.minutes, { matte: 5 }, "two rounds and the one she left");
  assert.deepEqual(d.practice.games.find((g: { game: string }) => g.game === "regn"), {
    game: "regn", subject: "matte", level: 2, rounds: 2, right: 18, asked: 20, minutes: 4, missed: [{ text: "7 · 8 = 56", times: 2 }], stars: 3, newStars: 3, advice: { way: "up", rounds: 2 },
  });
  for (const path of ["/api/spill/round", "/api/spill/left"]) assert.equal((await call(path, { body: round })).status, 409);
  assert.deepEqual((await call("/api/spill")).json, { stars: {} });
});

test("Ukas øving: the plan proposes to the parent, and her page hears of it when the parent has said yes", async (t) => {
  const { db, call } = await serve(t);
  const now = new Date(), iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  saveUkeplan(db, SIS, { weeks: [7], days: [{ date: iso(now), week: 7, ends: "13:00", lessons: [] }], homework: [{ week: 7, due: null, weekly: true, text: "Øv på 7-gangen. Øveord: hjul, hjem.", optional: null }], reading: [], topics: [], goals: [], messages: [] }, now);
  const ukas = async () => (await call("/api/spill", { profile: SIS })).json.ukas;
  assert.equal(await ukas(), null, "a plan is not a yes");
  const path = `/api/review/ukas?profile=${SIS}`, [week] = (await call(path)).json.weeks;
  assert.deepEqual([week.week, week.planned, week.confirmed, week.proposal.tables, week.proposal.words], [7, true, null, [7], ["hjul", "hjem"]]);
  assert.equal((await call(path, { pin: null })).status, 401, "behind the parent's login");
  assert.equal((await call("/api/review/ukas")).status, 409, "his crate has no games");
  assert.equal((await call(path, { method: "PUT", body: { monday: week.monday, tables: [77], words: [] } })).status, 400);
  assert.equal(await ukas(), null);
  const said = await call(path, { method: "PUT", body: { monday: week.monday, tables: [7], words: ["hjul", "hjem", "hjerte"] } });
  assert.deepEqual([said.status, said.json.weeks[0].confirmed.words], [200, ["hjul", "hjem", "hjerte"]]);
  assert.deepEqual([(await ukas()).tables, (await ukas()).words], [[7], ["hjul", "hjem", "hjerte"]]);
  await call(path, { method: "PUT", body: { monday: week.monday, tables: [], words: [] } });
  assert.equal(await ukas(), null, "and the parent can take it away again");
});


/* ── the studio's chop and tracks (plan §9) ─────────────────────────────── */

const SLICES16 = Array.from({ length: 16 }, (_, i) => ({ start: i * 4, end: i * 4 + 4 }));

test("a chop is sent as raw audio, kept for that child, and served back", async (t) => {
  const { call, base } = await serve(t);
  const pcm = new Uint8Array(128).fill(3);   // 64 samples
  const url = `${base}/api/studio/chop?rate=44100&slices=${encodeURIComponent(JSON.stringify(SLICES16))}`;
  const r = await fetch(url, { method: "POST", body: pcm, headers: { "content-type": "application/octet-stream" } });
  assert.equal(r.status, 200);
  const { chop } = await r.json() as { chop: { id: string } };
  assert.equal((await call("/api/studio/chop")).json.chop.id, chop.id);
  const back = new Uint8Array(await (await fetch(`${base}/api/studio/chop/${chop.id}.pcm`)).arrayBuffer());
  assert.deepEqual([...back], [...pcm]);
  assert.equal((await call("/api/studio/chop", { profile: SIS })).status, 404, "the studio is not on her kiosk");
  assert.equal((await fetch(`${base}/api/studio/chop/${chop.id}.pcm`, { headers: { "x-platebunken-profile": SIS } })).status, 404);
});

test("a clip (the bit he asked to hear again) is kept for him, listed, served back with its rate, and not hers", async (t) => {
  const { call, base } = await serve(t);
  const pcm = new Uint8Array(44100 * 2).fill(5);   // one second of mono s16 at 44.1 kHz
  const post = (q: string, body: Uint8Array<ArrayBuffer>) => fetch(`${base}/api/studio/clips?${q}`, { method: "POST", body, headers: { "content-type": "application/octet-stream" } });
  const r = await post("rate=44100&bpm=118.5&album=qobuz%3A%2F%2Falbum%2F1", pcm);
  assert.equal(r.status, 200);
  const { clip } = await r.json() as { clip: { id: string; bpm: number; albumUri: string } };
  assert.equal(clip.bpm, 118.5);
  assert.equal(clip.albumUri, "qobuz://album/1");
  assert.deepEqual((await call("/api/studio/clips")).json.clips.map((c: { id: string }) => c.id), [clip.id]);
  const back = await fetch(`${base}/api/studio/clips/${clip.id}.pcm`);
  assert.equal(back.headers.get("x-rate"), "44100");
  assert.equal((await back.arrayBuffer()).byteLength, pcm.length);
  // Too short, a bad tempo, a bad rate: refused.
  assert.equal((await post("rate=44100", new Uint8Array(100))).status, 400);
  assert.equal((await post("rate=44100&bpm=999", pcm)).status, 400);
  assert.equal((await post("rate=7", pcm)).status, 400);
  // Hers it is not; and the parent's clear takes them too.
  assert.equal((await call("/api/studio/clips", { profile: SIS })).status, 404);
  assert.equal((await fetch(`${base}/api/studio/clips/${clip.id}.pcm`, { headers: { "x-platebunken-profile": SIS } })).status, 404);
  assert.equal((await call("/api/studio/admin")).json.clips, 1);
  assert.equal((await call("/api/studio/admin", { method: "DELETE" })).json.cleared.clips, 1);
  assert.deepEqual((await call("/api/studio/clips")).json.clips, []);
});

test("his songs and voice takes are kept for him, listed by kind, served back with their rate, and not hers", async (t) => {
  const { call, base } = await serve(t);
  const pcm = new Uint8Array(24000 * 2).fill(4);   // one second of mono s16 at 24 kHz
  const post = (q: string, body: Uint8Array<ArrayBuffer>, profile?: string) => fetch(`${base}/api/studio/songs?${q}`, {
    method: "POST", body, headers: { "content-type": "application/octet-stream", ...(profile ? { "x-platebunken-profile": profile } : {}) },
  });
  const meta = encodeURIComponent(JSON.stringify({ cover: "/c.jpg", effect: "robot" }));
  const r = await post(`kind=syng&rate=24000&meta=${meta}`, pcm);
  assert.equal(r.status, 200);
  const { song } = await r.json() as { song: { id: string; meta: unknown } };
  assert.deepEqual(song.meta, { cover: "/c.jpg", effect: "robot" });
  assert.equal((await post("kind=voice&rate=24000&meta=%7B%22bpm%22%3A100%7D", pcm)).status, 200);
  assert.deepEqual((await call("/api/studio/songs?kind=syng")).json.songs.map((x: { id: string }) => x.id), [song.id]);
  assert.equal((await call("/api/studio/songs?kind=voice")).json.songs.length, 1);
  const before = (await call("/api/studio/songs?kind=syng")).json.songs.length;
  assert.equal((await call("/api/studio/songs")).status, 400, "a kind is needed");
  const back = await fetch(`${base}/api/studio/songs/${song.id}.pcm`);
  assert.equal(back.headers.get("x-rate"), "24000");
  assert.equal((await back.arrayBuffer()).byteLength, pcm.length);
  // A bad kind, rate, meta, or too little or too much audio: refused.
  assert.equal((await post("kind=rap&rate=24000", pcm)).status, 400);
  assert.equal((await post("kind=syng&rate=7", pcm)).status, 400);
  assert.equal((await post("kind=syng&rate=24000&meta=%5B%5D", pcm)).status, 400);
  assert.equal((await post("kind=syng&rate=24000", new Uint8Array(100))).status, 400);
  // Past the cap the upload is cut off (http.ts rawBody): refused either way, nothing kept.
  assert.notEqual(await post("kind=syng&rate=24000", new Uint8Array(1_700_000)).then((x) => x.status, () => "cut off"), 200);
  assert.equal((await call("/api/studio/songs?kind=syng")).json.songs.length, before, "nothing refused was kept");
  // Hers they are not; the parent sees them and clears them.
  assert.equal((await post("kind=syng&rate=24000", pcm, SIS)).status, 404);
  assert.equal((await call("/api/studio/songs?kind=syng", { profile: SIS })).status, 404);
  assert.equal((await fetch(`${base}/api/studio/songs/${song.id}.pcm`, { headers: { "x-platebunken-profile": SIS } })).status, 404);
  const counts = (await call("/api/studio/admin")).json;
  assert.equal(counts.songs, 1);
  assert.equal(counts.voices, 1);
  const cleared = (await call("/api/studio/admin", { method: "DELETE" })).json.cleared;
  assert.equal(cleared.songs, 1);
  assert.equal(cleared.voices, 1);
  assert.deepEqual((await call("/api/studio/songs?kind=syng")).json.songs, []);
});

test("his own sounds: one for each pad, back after a reload, his alone, and the parent hears and deletes them", async (t) => {
  const { call, base } = await serve(t);
  const pcm = (n: number, secs = 0.5) => new Uint8Array(secs * 48000).fill(n);
  const post = (slot: unknown, body: Uint8Array<ArrayBuffer>, o: { profile?: string; rate?: number } = {}) =>
    fetch(`${base}/api/studio/songs?kind=pad&rate=${o.rate ?? 24000}&meta=${encodeURIComponent(JSON.stringify({ slot }))}`, {
      method: "POST", body, headers: { "content-type": "application/octet-stream", ...(o.profile ? { "x-platebunken-profile": o.profile } : {}) },
    });
  // Off until the parent has the studio on: nothing is kept.
  assert.equal((await post(3, pcm(1))).status, 404);
  assert.equal((await call("/api/studio/songs?kind=pad")).status, 404);
  assert.equal((await call("/api/settings", { method: "PUT", body: { studioEnabled: true } })).status, 200);
  assert.deepEqual((await call("/api/studio/songs?kind=pad")).json, { songs: [] });

  for (let i = 0; i < 16; i++) assert.equal((await post(i, pcm(i + 1))).status, 200);
  const first = (await call("/api/studio/songs?kind=pad")).json.songs as { id: string; kind: string; rate: number; meta: { slot: number } }[];
  assert.deepEqual(first.map((x) => x.meta.slot), Array.from({ length: 16 }, (_, i) => i));
  assert.ok(first.every((x) => x.kind === "pad" && x.rate === 24000));
  const audio = await fetch(`${base}/api/studio/songs/${first[3].id}.pcm`);
  assert.equal(audio.headers.get("x-rate"), "24000");
  assert.match(audio.headers.get("cache-control") ?? "", /no-store/, "a deleted sound must not live on in the kiosk's cache");
  assert.equal(new Uint8Array(await audio.arrayBuffer())[0], 4);

  // Another on the same pad replaces it; the old one is gone, the other fifteen are not.
  await new Promise((r) => setTimeout(r, 3));
  assert.equal((await post(3, pcm(77, 1))).status, 200);
  assert.equal((await fetch(`${base}/api/studio/songs/${first[3].id}.pcm`)).status, 404);
  const now = (await call("/api/studio/songs?kind=pad")).json.songs as typeof first;
  assert.equal(now.length, 16);
  assert.equal(new Uint8Array(await (await fetch(`${base}/api/studio/songs/${now[3].id}.pcm`)).arrayBuffer())[0], 77);

  // Not a pad, too long, half a sample, no rate: refused.
  for (const [slot, body, rate] of [[16, pcm(1), 24000], [-1, pcm(1), 24000], ["3", pcm(1), 24000], [undefined, pcm(1), 24000],
    [3, pcm(1, 3.1), 24000], [3, new Uint8Array(24001), 24000], [3, new Uint8Array(4), 24000], [3, pcm(1), 7]] as const) {
    assert.notEqual(await post(slot, body, { rate }).then((x) => x.status, () => "cut off"), 200, JSON.stringify([slot, body.length, rate]));
  }
  // Not hers: not to keep, not to list, not to hear.
  assert.equal((await post(3, pcm(5), { profile: SIS })).status, 404);
  assert.equal((await call("/api/studio/songs?kind=pad", { profile: SIS })).status, 404);
  assert.equal((await fetch(`${base}/api/studio/songs/${now[3].id}.pcm`, { headers: { "x-platebunken-profile": SIS } })).status, 404);
  assert.deepEqual((await call(`/api/studio/admin/pads?profile=${SIS}`)).json.pads, []);
  // Nor by way of the parent's letters, whose table they lie in.
  assert.equal((await call("/api/studio/admin/letters/3")).status, 404);
  assert.deepEqual((await call("/api/studio/admin/letters")).json.letters, []);

  // The parent: which pads, each heard as a file, each deleted by itself.
  const pads = (await call("/api/studio/admin/pads")).json.pads as { slot: number; seconds: number }[];
  assert.equal(pads.length, 16);
  assert.deepEqual([pads[2].seconds, pads[3].seconds], [0.5, 1]);
  const file = await fetch(`${base}/api/studio/admin/pads/3`, { headers: { "x-platebunken-pin": PIN } });
  assert.equal(file.headers.get("content-type"), "audio/wav");
  assert.match(file.headers.get("cache-control") ?? "", /no-store/);
  const w = Buffer.from(await file.arrayBuffer());
  assert.deepEqual([w.toString("latin1", 0, 4), w.toString("latin1", 8, 16), w.readUInt32LE(24), w.readUInt32LE(40), w.length, w[44]], ["RIFF", "WAVEfmt ", 24000, 48000, 48044, 77]);
  assert.equal((await fetch(`${base}/api/studio/admin/pads/3`)).status, 401, "only with the parent's login");
  assert.equal((await fetch(`${base}/api/studio/admin/pads/3`, { method: "DELETE" })).status, 401);
  assert.deepEqual((await call("/api/studio/admin/pads/3", { method: "DELETE" })).json, { ok: true, deleted: true });
  assert.equal((await call("/api/studio/admin/pads/3")).status, 404);
  assert.equal((await call("/api/studio/songs?kind=pad")).json.songs.length, 15);
  // Songs and voice takes are another list, and neither prunes the other.
  assert.deepEqual((await call("/api/studio/songs?kind=voice")).json.songs, []);
  assert.equal((await call("/api/studio/admin")).json.pads, 15);
  assert.equal((await call("/api/studio/admin", { method: "DELETE" })).json.cleared.pads, 15);
  assert.deepEqual((await call("/api/studio/songs?kind=pad")).json.songs, []);
});

test("the studio remembers his band and kits by name: a small JSON object, two names only, his alone", async (t) => {
  const { call, base } = await serve(t);
  const put = (key: string, body: string, method = "PUT", profile?: string) => fetch(`${base}/api/studio/state?key=${key}`, {
    method, body, headers: { "content-type": "application/json", ...(profile ? { "x-platebunken-profile": profile } : {}) },
  });
  assert.deepEqual((await call("/api/studio/state?key=band")).json, { key: "band", value: null });
  assert.equal((await put("band", JSON.stringify({ v: 1, style: "punk" }))).status, 200);
  assert.equal((await put("kits", JSON.stringify({ banks: ["808", null, "piano"] }), "POST")).status, 200, "POST too, for a page closing");
  assert.deepEqual((await call("/api/studio/state?key=band")).json.value, { v: 1, style: "punk" });
  assert.deepEqual((await call("/api/studio/state?key=kits")).json.value, { banks: ["808", null, "piano"] });
  // Only his two names; only an object; not too big; not hers.
  assert.equal((await put("name-letters", "{}")).status, 400);
  assert.equal((await call("/api/studio/state?key=name-letters")).status, 400);
  assert.equal((await put("band", "not json")).status, 400);
  assert.equal((await put("band", "[1,2]")).status, 400);
  assert.notEqual(await put("band", JSON.stringify({ x: "y".repeat(40_000) })).then((x) => x.status, () => "cut off"), 200, "too big");
  assert.deepEqual((await call("/api/studio/state?key=band")).json.value, { v: 1, style: "punk" }, "and the band is as it was");
  assert.equal((await put("band", "{}", "PUT", SIS)).status, 404);
  assert.equal((await call("/api/studio/state?key=band", { profile: SIS })).status, 404);
  assert.equal((await call("/api/studio/admin")).json.band, true);
  assert.equal((await call("/api/studio/admin", { method: "DELETE" })).json.cleared.state, 2);
  assert.equal((await call("/api/studio/state?key=band")).json.value, null);
});

test("the studio's routes are his: her kiosk gets 404 for every one, and the parent's stay the parent's", async (t) => {
  const { call } = await serve(t);
  for (const [path, body] of [
    ["/api/studio/activity", { playing: true, game: "record", run: "r1" }],
    ["/api/studio/chop", undefined],
    ["/api/studio/tracks", undefined],
    ["/api/studio/tracks", { bpm: 100, lengthS: 2, events: [{ t: 0, k: "pad", b: 0, i: 0, v: 1 }] }],
    ["/api/studio/light", { level: 1 }],
    ["/api/studio/premiere", {}],
    ["/api/studio/monitor", { devices: [], mics: [], mic: null, audio: null, messages: [] }],
  ] as const) {
    assert.equal((await call(path, { profile: SIS, body })).status, 404, `${path} is not hers`);
  }
  assert.equal((await call("/api/studio/activity", { body: { playing: false } })).status, 200, "his still answers");
  assert.equal((await call("/api/studio/admin", { profile: SIS })).status, 200, "the parent's view is not a child's route");
});

test("a chop with slices outside its audio, or no rate, is refused", async (t) => {
  const { base } = await serve(t);
  const pcm = new Uint8Array(16);
  const bad = await fetch(`${base}/api/studio/chop?rate=44100&slices=${encodeURIComponent(JSON.stringify(SLICES16))}`, { method: "POST", body: pcm });
  assert.equal(bad.status, 400);
  const noRate = await fetch(`${base}/api/studio/chop?slices=[]`, { method: "POST", body: pcm });
  assert.equal(noRate.status, 400);
});

test("a track is saved and listed; the parent sees counts and clears it", async (t) => {
  const { call } = await serve(t);
  const events = [{ t: 0, k: "pad", b: 0, i: 0, v: 1 }, { t: 0.5, k: "pad", b: 0, i: 1, v: 0.5 }];
  const saved = await call("/api/studio/tracks", { body: { bpm: 100, lengthS: 2, events, chopId: null } });
  assert.equal(saved.status, 200);
  const id = saved.json.track.id;
  assert.equal((await call("/api/studio/tracks")).json.tracks.length, 1);
  assert.deepEqual((await call(`/api/studio/tracks/${id}`)).json.track.events, events);
  assert.equal((await call("/api/studio/tracks", { body: { bpm: 100, lengthS: 2, events: [] } })).status, 400, "an empty track is nothing");
  assert.deepEqual((await call("/api/studio/admin")).json, { chop: false, tracks: 1, clips: 0, songs: 0, voices: 0, band: false, pads: 0, locked: false });
  assert.equal((await call("/api/studio/admin", { method: "DELETE" })).status, 200);
  assert.equal((await call("/api/studio/tracks")).json.tracks.length, 0);
});

test("clearing the studio is the parent's: no login, no clear", async (t) => {
  const { base } = await serve(t);
  assert.equal((await fetch(`${base}/api/studio/admin`, { method: "DELETE" })).status, 401);
});

/* ── the studio's monitor, microphone and knobs ──────────────────────────── */

test("the kiosk reports what its studio hears; only a logged-in parent reads it, and reading arms it", async (t) => {
  const { call, base } = await serve(t);
  const facts = { devices: [{ id: "JP1-0-0", name: "JP-1", port: "", role: "pads" }], mics: ["A mic"], mic: "A mic", audio: null };
  const one = { at: 1, port: "JP1-0-0", bytes: [0x99, 36, 100] };
  assert.equal((await fetch(`${base}/api/studio/admin/monitor`)).status, 401, "not without the login");
  assert.equal((await call("/api/studio/monitor", { body: facts })).json.monitor, false, "the studio is off");
  await call("/api/settings", { method: "PUT", body: { studioEnabled: true } });
  assert.equal((await call("/api/studio/monitor", { body: { ...facts, messages: [one] } })).json.monitor, false, "nobody is looking yet");
  const first = (await call("/api/studio/admin/monitor")).json;
  assert.deepEqual(first.kiosk.mics, ["A mic"]);
  assert.deepEqual(first.messages, [], "what came before the parent looked was not kept");
  assert.equal((await call("/api/studio/monitor", { body: { ...facts, messages: [one] } })).json.monitor, true);
  assert.deepEqual((await call("/api/studio/admin/monitor")).json.messages, [one]);
});

test("the microphone and the knobs are settings like the rest", async (t) => {
  const { call } = await serve(t);
  const r = (await call("/api/settings", { method: "PUT", body: { studioMic: "MIC VOX", studioKnobs: ["twos", "wild"] } })).json;
  assert.equal(r.studioMic, "MIC VOX");
  assert.deepEqual(r.studioKnobs, ["twos", ...Array(7).fill("absolute")]);
});

test("the lights under his pads: off until the parent says so, and three steps", async (t) => {
  const { call } = await serve(t);
  const now = (await call("/api/settings")).json;
  assert.deepEqual([now.studioPadLights, now.studioPadLightLevel], [false, 2]);
  assert.deepEqual(now.studioSets, [], "a sound set nobody has listened to is off");
  assert.deepEqual((await call("/api/settings", { method: "PUT", body: { studioSets: ["forest", "x", "vehicles"] } })).json.studioSets, ["vehicles", "forest"]);
  assert.deepEqual((await call("/api/settings", { method: "PUT", body: { studioSets: "forest" } })).json.studioSets, []);
  const put = async (body: object) => { const r = (await call("/api/settings", { method: "PUT", body })).json; return [r.studioPadLights, r.studioPadLightLevel]; };
  assert.deepEqual(await put({ studioPadLights: "yes", studioPadLightLevel: 9 }), [false, 2]);
  assert.deepEqual(await put({ studioPadLights: true, studioPadLightLevel: 1 }), [true, 1]);
});

/* ── the studio games' switches (plan §9b) ───────────────────────────────── */

test("the games are the parent's: only known games are stored, a light must be a light", async (t) => {
  const { call } = await serve(t);
  const r = await call("/api/settings", { method: "PUT", body: { studioGames: ["band", "konsert", "nonsense", "ekko", "remiks", "remiks"], studioLight: "switch.kettle" } });
  assert.deepEqual(r.json.studioGames, ["remiks", "konsert", "band"], "known ones, once, in a fixed order; the first round's are gone");
  assert.equal(r.json.studioLight, null);
  assert.equal((await call("/api/settings", { method: "PUT", body: { studioLight: "light.room_1" } })).json.studioLight, "light.room_1");
  assert.deepEqual((await call("/api/settings")).json.studioHa, { light: false, voice: false }, "no HA in this test");
});

test("the parent's switches take the login; the kiosk's own settings do not", async (t) => {
  const { call } = await serve(t);
  for (const body of [{ videosEnabled: true }, { videoHours: null }, { studioGames: ["premiere"] }, { studioLight: "light.room_1" }, { ttsVoice: "x" }, { theme: "hav", studioMic: "MIC" }, { studioPadLights: true }, { studioPadLightLevel: 3 }]) {
    assert.equal((await call("/api/settings", { method: "PUT", pin: null, body })).status, 401, JSON.stringify(body));
  }
  const now = (await call("/api/settings")).json;
  assert.equal(now.videosEnabled, false);
  assert.deepEqual(now.studioGames, ["refreng", "synge"]);
  assert.equal(now.studioLight, null);
  assert.notEqual(now.theme, "hav", "a refused PUT stores none of it");
  const kiosk = await call("/api/settings", { method: "PUT", pin: null, body: { theme: "hav", studioMix: 1, studioEnabled: true } });
  assert.equal(kiosk.status, 200);
  assert.equal(kiosk.json.theme, "hav");
});

test("Syng med is the parent's too: off until switched on, stored in its place, and it listens", async (t) => {
  const { call } = await serve(t);
  assert.deepEqual((await call("/api/settings")).json.studioGames, ["refreng", "synge"], "off by default, as every game but the karaoke");
  const r = await call("/api/settings", { method: "PUT", body: { studioGames: ["premiere", "syng", "remiks"] } });
  assert.deepEqual(r.json.studioGames, ["remiks", "syng", "premiere"]);
  const { STUDIO_MIC_GAMES } = await import("./settings.ts");
  assert.ok(STUDIO_MIC_GAMES.includes("syng"), "while he sings, the record on the speaker waits");
});

test("the karaoke is on until the parent turns it off, also under a list from before it existed", async (t) => {
  const { db, call } = await serve(t);
  const games = async () => (await call("/api/settings")).json.studioGames;
  crateStore.setSettings(db, { studioGames: ["dunk"] });
  assert.deepEqual(await games(), ["dunk", "refreng", "synge"]);
  await call("/api/settings", { method: "PUT", body: { studioGames: ["dunk", "refreng"] } });
  assert.deepEqual(await games(), ["dunk", "refreng"], "turned off");
  await call("/api/settings", { method: "PUT", body: { theme: "hav" } });
  assert.deepEqual(await games(), ["dunk", "refreng"], "and it stays off");
  assert.equal((await call("/api/settings")).json.refrengReady, false, "no song is ticked: his page shows no tile");
});

test("the learning games and Bokstavbandet's call are switches of their own, in the shelf's order", async (t) => {
  const { call } = await serve(t);
  const r = await call("/api/settings", { method: "PUT", body: { studioGames: ["premiere", "loype", "snurr", "bokstavrop", "telle", "bokstav", "kjempe"] } });
  assert.deepEqual(r.json.studioGames, ["kjempe", "telle", "bokstav", "bokstavrop", "snurr", "loype", "premiere"]);
});

test("Dunk is the parent's to switch on, and listens to nobody", async (t) => {
  const { call } = await serve(t);
  assert.deepEqual((await call("/api/settings")).json.studioGames, ["refreng", "synge"], "off by default");
  const r = await call("/api/settings", { method: "PUT", body: { studioGames: ["premiere", "dunk", "kjempe"] } });
  assert.deepEqual(r.json.studioGames, ["kjempe", "dunk", "premiere"]);
  const { STUDIO_MIC_GAMES } = await import("./settings.ts");
  assert.ok(!STUDIO_MIC_GAMES.includes("dunk"));
});

test("the learning games' words: Piper's audio for the listed words only, made once, and only with a game on", async (t) => {
  const asked: string[] = [];
  const speech = {
    configured: true, standard: { voice: "no_NO-talesyntese-medium", speaker: null },
    audioUrl: async () => null,
    audio: async (text: string) => { asked.push(text); return text === "ti" ? null : { type: "audio/mpeg", bytes: new Uint8Array([1, 2, 3, 4]) }; },
  };
  const { call, base } = await serve(t, { speech });
  const word = (w: string) => `/api/studio/word?text=${encodeURIComponent(w)}`;
  assert.equal((await call(word("tre"))).status, 404, "the studio is off");
  await call("/api/settings", { method: "PUT", body: { studioEnabled: true, studioGames: ["kjempe"] } });
  assert.equal((await call(word("tre"))).status, 404, "neither learning game is on");
  await call("/api/settings", { method: "PUT", body: { studioGames: ["telle"] } });
  const r = await fetch(base + word("tre"));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "audio/mpeg");
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [1, 2, 3, 4]);
  assert.equal((await call(word("tre"))).status, 200);
  assert.equal((await call(word("Sammen ble det tre slag."))).status, 200, "the praise too");
  assert.equal((await call(word("ess"))).status, 200, "and the letter names");
  assert.deepEqual(asked, ["tre", "Sammen ble det tre slag.", "ess"], "each word made once");
  assert.equal((await call(word("Hei, alle sammen"))).status, 400, "nothing else: Piper is not an open mouth");
  assert.equal((await call(word("ti"))).status, 502, "HA failed this time");
  assert.equal((await call(word("tre"), { profile: SIS })).status, 404, "only on his kiosk, not his sister's");
});

test("the learning games' words: no voice on the server is a 404, and the page counts in chimes", async (t) => {
  const { call } = await serve(t);
  await call("/api/settings", { method: "PUT", body: { studioEnabled: true, studioGames: ["bokstav"] } });
  assert.equal((await call("/api/studio/word?text=ess")).status, 404);
});

test("Bokstavbandet's letter sounds: the parent records them, his kiosk plays them, only with the game on", async (t) => {
  const { call, base } = await serve(t);
  const S = "/api/studio/admin/letters/S", AE = `/api/studio/admin/letters/${encodeURIComponent("Æ")}`;
  const put = (path: string, bytes: number[], type = "audio/webm;codecs=opus", pin: string | null = PIN) => fetch(base + path, {
    method: "PUT", body: new Uint8Array(bytes), headers: { "content-type": type, ...(pin ? { "x-platebunken-pin": pin } : {}) },
  });
  assert.equal((await put(S, [1, 2, 3], "audio/webm", null)).status, 401, "the parent's, behind the login");
  assert.equal((await put(S, [1, 2, 3])).status, 200);
  assert.equal((await put(AE, [4, 5], "audio/ogg")).status, 200, "Æ, Ø and Å too");
  assert.equal((await put("/api/studio/admin/letters/s", [1])).status, 400, "one of the 29, as capitals");
  assert.equal((await put("/api/studio/admin/letters/%C3%9C", [1])).status, 400, "Ü is not a Norwegian letter");
  assert.equal((await put(S, [1], "video/webm")).status, 400, "audio only");
  assert.equal((await put(S, [])).status, 400, "something recorded");
  // Too long is refused before it is read; the server may close the socket on the rest of it.
  const big = await put(S, Array(200 * 1024 + 1).fill(0)).then((r) => r.status, () => "closed");
  assert.ok(big === 413 || big === "closed", "short: a letter, not a song");
  const list = (await call("/api/studio/admin/letters")).json;
  assert.deepEqual(list.letters.map((l: { letter: string }) => l.letter), ["S", "Æ"]);
  assert.deepEqual(list.nameLetters, []);
  const heard = await fetch(base + S, { headers: { "x-platebunken-pin": PIN } });
  assert.equal(heard.headers.get("content-type"), "audio/webm;codecs=opus", "the parent hears the saved one");
  assert.deepEqual([...new Uint8Array(await heard.arrayBuffer())], [1, 2, 3]);

  // His kiosk: nothing until the studio and the game are on.
  assert.equal((await call("/api/studio/letters")).status, 404);
  assert.equal((await call("/api/studio/letter/S")).status, 404);
  await call("/api/settings", { method: "PUT", body: { studioEnabled: true, studioGames: ["telle"] } });
  assert.equal((await call("/api/studio/letters")).status, 404, "Telletromma alone needs no letters");
  await call("/api/settings", { method: "PUT", body: { studioGames: ["bokstav"] } });
  assert.deepEqual((await call("/api/studio/letters")).json.letters.map((l: { letter: string }) => l.letter), ["S", "Æ"]);
  const r = await fetch(`${base}/api/studio/letter/${encodeURIComponent("Æ")}`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "audio/ogg");
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [4, 5]);
  assert.equal((await call("/api/studio/letter/B")).status, 404, "no recording yet");
  assert.equal((await call("/api/studio/letter/%E0%A4%A")).status, 404, "nonsense is not a letter");
  assert.equal((await call("/api/studio/letters", { profile: SIS })).status, 404, "only on his kiosk");
  assert.equal((await call("/api/studio/letter/S", { profile: SIS })).status, 404);

  // The parent's clear of his things leaves the letters; a delete is one letter.
  await call("/api/studio/admin", { method: "DELETE" });
  assert.equal((await call("/api/studio/letters")).json.letters.length, 2);
  assert.deepEqual((await call(S, { method: "DELETE" })).json, { ok: true, deleted: true });
  assert.equal((await call("/api/studio/letter/S")).status, 404);
  assert.deepEqual((await call("/api/studio/letters")).json.letters.map((l: { letter: string }) => l.letter), ["Æ"]);
});

test("his name's letters: the parent types the name, only its letters are kept, his kiosk gets them first", async (t) => {
  const { call } = await serve(t);
  const name = (n: unknown) => call("/api/studio/admin/name-letters", { method: "PUT", body: { name: n } });
  assert.equal((await name(42)).status, 400);
  assert.deepEqual((await name("abc cab")).json, { ok: true, letters: ["A", "B", "C"] });
  assert.deepEqual((await call("/api/studio/admin/letters")).json.nameLetters, ["A", "B", "C"]);
  assert.equal((await call("/api/studio/name-letters")).status, 404, "the game is off");
  await call("/api/settings", { method: "PUT", body: { studioEnabled: true, studioGames: ["bokstav"] } });
  assert.deepEqual((await call("/api/studio/name-letters")).json, { letters: ["A", "B", "C"] });
  assert.equal((await call("/api/studio/name-letters", { profile: SIS })).status, 404);
  assert.deepEqual((await name("")).json.letters, []);
  assert.deepEqual((await call("/api/studio/name-letters")).json, { letters: [] });
  assert.equal((await call("/api/studio/admin/name-letters", { method: "PUT", body: { name: "abc" }, pin: null })).status, 401);
});

test("the light and premiere do nothing unless premiere is on", async (t) => {
  const { call } = await serve(t);
  await call("/api/settings", { method: "PUT", body: { studioEnabled: true, studioLight: "light.room_1", studioGames: [] } });
  assert.deepEqual((await call("/api/studio/light", { body: { level: 1 } })).json, { ok: false });
  assert.deepEqual((await call("/api/studio/premiere", { body: {} })).json, { ok: false });
  await call("/api/settings", { method: "PUT", body: { studioGames: ["kjempe"] } });
  assert.deepEqual((await call("/api/studio/light", { body: { level: 1 } })).json, { ok: false }, "Kjempe og mus no longer lights the room");
  await call("/api/settings", { method: "PUT", body: { studioGames: ["premiere"] } });
  assert.deepEqual((await call("/api/studio/light", { body: { level: 1 } })).json, { ok: true });
});

/* ── /admin's first lines, and requests too large for a route ───────────── */

test("what needs the parent is behind the parent's login, and read only", async (t) => {
  const { call } = await serve(t, { contract: () => ({ at: 7, maVersion: null, ok: false, problems: [`${SIS}: no speaker chosen`], off: [], checked: { players: 2, albums: 0 } }) });
  assert.equal((await call("/api/review/needs", { pin: null })).status, 401);
  assert.equal((await call("/api/review/needs", { pin: "00000000" })).status, 401);
  const n = (await call("/api/review/needs")).json;
  assert.deepEqual(n.music, { at: 7, troubles: [{ kind: "speaker", profile: SIS, gone: false }] });
  assert.deepEqual([n.queue.waiting, n.videos, n.bedtime.length], [0, 0, 2]);
  assert.equal((await call("/api/review/needs", { body: {} })).status, 404, "there is nothing to send it");
});

test("a request too large for its route is answered in words, and saves nothing", async (t) => {
  const { call } = await serve(t);
  const before = (await call("/api/settings")).text;
  const r = await call("/api/settings", { method: "PUT", body: { theme: "natt", note: "x".repeat(2_000_000) } });
  assert.equal(r.status, 413);
  assert.match(r.json.error, /for stort/);
  assert.equal((await call("/api/settings")).text, before);
  const plan = await call("/api/review/ukeplan?profile=" + SIS, { method: "POST", body: "x".repeat(8.5 * 1024 * 1024) });
  assert.equal(plan.status, 413, "a plan over 8 MB is answered too");
});

test("her fifty playlists, each with the longest name and heading, can be moved about", async (t) => {
  const { call } = await serve(t);
  const list = Array.from({ length: MAX_WALL_PLAYLISTS }, (_, i) => ({ uri: `qobuz://playlist/${10_000_000 + i}`, label: `${i} `.padEnd(MAX_LABEL, "ø"), group: "Å".repeat(MAX_LABEL) }));
  assert.equal((await call(`/api/review/playlists?profile=${SIS}`, { method: "PUT", body: { base: [], list } })).status, 200);
  const moved = [...list.slice(1), list[0]!];
  const r = await call(`/api/review/playlists?profile=${SIS}`, { method: "PUT", body: { base: list, list: moved } });
  assert.equal(r.status, 200);
  assert.equal(r.json.list.at(-1).uri, list[0]!.uri);
});
