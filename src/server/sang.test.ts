/** "Sangstjerner" (sang.ts, sangShelf.ts) through the real routes, with a fake Music Assistant. Every song here is invented. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.NOTE_PIN = "246810";
const root = mkdtempSync(join(tmpdir(), "sang-")), DIR = join(root, "sanger");
process.env.DATABASE_PATH = join(root, "x.sqlite");
const { openStore } = await import("../store/db.ts");
const crate = await import("../store/crate.ts");
const { createProfile, setProfileSettings } = await import("../store/profiles.ts");
const { createApp } = await import("./app.ts");
const { config } = await import("./config.ts");
const { save } = await import("./settings.ts");
const { restoreTarget } = await import("./speaker.ts");
const { preparedSongs, sangFolder } = await import("./sangShelf.ts");
const { handleSang } = await import("./sang.ts");

const KID = config.profile.id, SIS = "child_b";
const note = (t: number) => ({ t, d: 0.4, midi: 62, text: "la", gold: false, tone: true });
const song = (id: string, whose = "both", rank = 1) => ({ id, title: `Sang ${id}`, artist: "Ingen", uri: `qobuz://track/${id}`, duration: 100, cover: "c1", for: whose, rank, lines: [{ t: 5, text: "la", notes: [note(5)] }, { t: 60, text: "la", notes: [note(60)] }] });
const put = (...songs: ReturnType<typeof song>[]) => { rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR); for (const s of songs) writeFileSync(join(DIR, `${s.id}.json`), JSON.stringify(s)); };
test.after(() => rmSync(root, { recursive: true, force: true }));

async function serve(t: { after: (fn: () => void) => void }) {
  const db = openStore(":memory:");
  crate.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  restoreTarget("p1");
  const ma = { command: async () => ({}), queue: () => ({ state: "playing", elapsed_time: 13.25, elapsed_time_last_updated: Date.now() / 1000, items: 1, current_index: 0, current_item: { duration: 100, media_item: { uri: "qobuz--x://track/a", duration: 100 } } }) };
  const server = createServer(createApp(db, { ma: async () => ma } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, o: { profile?: string; method?: string; json?: unknown } = {}) => {
    const r = await fetch(base + path, { method: o.method ?? (o.json === undefined ? "GET" : "PUT"), body: o.json === undefined ? undefined : JSON.stringify(o.json),
      headers: { "content-type": "application/json", ...(o.profile ? { "x-platebunken-profile": o.profile } : {}), ...(path.startsWith("/api/review") ? { "x-platebunken-pin": "246810" } : {}) } });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  return { db, call };
}
const ids = (r: { json: { songs: { id: string }[] } }) => r.json.songs.map((s) => s.id);

test("the folder is beside the database, and a file that is not a song is left out", () => {
  assert.equal(sangFolder(), DIR);
  rmSync(DIR, { recursive: true, force: true });
  assert.deepEqual(preparedSongs(), [], "no folder: no songs, and no error");
  put(song("b", "his", 2), song("a", "his", 1));
  writeFileSync(join(DIR, "broken.json"), "{");
  writeFileSync(join(DIR, "half.json"), JSON.stringify({ ...song("half"), lines: [{ t: 1, notes: [] }] }));
  writeFileSync(join(DIR, "group.json"), JSON.stringify({ ...song("group"), group: "polka" }));
  writeFileSync(join(DIR, "note.txt"), "x");
  assert.deepEqual(preparedSongs().map((s) => s.id), ["a", "b"]);
  writeFileSync(join(DIR, "a.json"), JSON.stringify({ ...song("a", "his", 1), title: "En ny tittel" }));
  assert.equal(preparedSongs()[0].title, "En ny tittel", "a changed file is read again");
});

test("off with the studio, off without songs, and hers behind Synge", async (t) => {
  put(song("a"));
  const { db, call } = await serve(t);
  assert.equal((await call("/api/sang")).status, 404);
  save(db, { studioEnabled: true });
  assert.deepEqual(ids(await call("/api/sang")), ["a"], "on by default, as the game it took the place of");
  assert.equal((await call("/api/settings")).json.refrengReady, true);
  assert.equal((await call("/api/sang", { profile: SIS })).status, 404);
  setProfileSettings(db, SIS, { syngeEnabled: true });
  assert.deepEqual(ids(await call("/api/sang", { profile: SIS })), ["a"]);
  assert.equal((await call("/api/synge", { profile: SIS })).json.refreng, true);
  put();
  assert.equal((await call("/api/settings")).json.refrengReady, false);
  assert.equal((await call("/api/synge", { profile: SIS })).json.refreng, false);
});

test("both children have every song, their own kind first, until a parent takes one away", async (t) => {
  put(song("a", "his", 1), song("b", "hers", 2), song("c", "both", 3), ...Array.from({ length: 14 }, (_, i) => song(`m${i}`, "his", 10 + i)));
  const { db, call } = await serve(t);
  save(db, { studioEnabled: true }); setProfileSettings(db, SIS, { syngeEnabled: true });
  const his = ids(await call("/api/sang")), hers = ids(await call("/api/sang", { profile: SIS }));
  assert.deepEqual([his.length, his.slice(0, 2), his.at(-1)], [17, ["a", "c"], "b"]);
  assert.deepEqual([hers.length, hers.slice(0, 3)], [17, ["b", "c", "a"]]);
  const set = (id: string, on: unknown) => call("/api/review/sang", { json: { id, on } });
  assert.equal((await set("a", false)).json.songs.filter((s: { on: boolean }) => s.on).length, 16);
  assert.equal(ids(await call("/api/sang")).includes("a"), false);
  assert.equal(ids(await call("/api/sang", { profile: SIS })).length, 17, "hers are her own");
  assert.equal((await set("a", true)).status, 200);
  assert.equal(ids(await call("/api/sang"))[0], "a", "back where it stood");
  assert.equal((await set("zz", true)).status, 400);
  assert.equal((await set("a", "ja")).status, 400);
});

test("a heart is the child's own, and is kept", async (t) => {
  put(song("a"), song("b"));
  const { db, call } = await serve(t);
  save(db, { studioEnabled: true }); setProfileSettings(db, SIS, { syngeEnabled: true });
  const heart = (id: string, on: unknown, profile?: string) => call("/api/sang/heart", { method: "POST", json: { id, on }, profile });
  const hearts = async (profile?: string) => (await call("/api/sang", { profile })).json.songs.filter((s: { heart: boolean }) => s.heart).map((s: { id: string }) => s.id);
  assert.equal((await heart("b", true)).status, 200);
  assert.deepEqual([await hearts(), await hearts(SIS)], [["b"], []]);
  await heart("b", true); await heart("a", true); await heart("b", false);
  assert.deepEqual(await hearts(), ["a"]);
  assert.deepEqual([(await heart("zz", true)).status, (await heart("a", "ja")).status], [404, 400]);
});

test("a song's tones, where the record is, and only songs on the shelf", async (t) => {
  put(song("a", "his"), song("b", "hers"));
  const { db, call } = await serve(t);
  save(db, { studioEnabled: true });
  assert.equal((await call("/api/sang/song?id=a")).json.lines.length, 2);
  assert.equal((await call("/api/review/sang", { json: { id: "b", on: false } })).status, 200);
  assert.equal((await call("/api/sang/song?id=b")).status, 404);
  const { now } = (await call("/api/sang/now")).json;
  assert.deepEqual([now.id, now.playing, Math.round(now.elapsed)], ["a", true, 13]);
  assert.equal((await call("/api/sang/play", { method: "POST", json: { id: "b" } })).status, 404);
});

test("one song alone is played, and a long rest is jumped over, but never a line", async () => {
  put(song("a", "his"));
  const db = openStore(":memory:"); crate.ensureProfile(db, KID, "child A"); save(db, { studioEnabled: true });
  const sent: unknown[] = []; let at = 13;
  const ask = async (route: string) => {
    let out = ""; const { Readable } = await import("node:stream");
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ id: "a" }))]), { url: route, headers: {}, method: "POST" });
    const res = { writeHead: () => res, setHeader() {}, end: (s: string) => { out = s; } };
    await handleSang({ db, req, res, route, method: "POST", profileId: KID, player: () => "p1", play: async (uri: string) => { sent.push(uri); },
      ma: async () => ({ command: async (n: string, a: unknown) => { sent.push([n, a]); }, queue: () => ({ state: "playing", elapsed_time: at, elapsed_time_last_updated: Date.now() / 1000, current_item: { duration: 100, media_item: { uri: "qobuz://track/a" } } }) }) } as never);
    return JSON.parse(out);
  };
  assert.equal((await ask("/api/sang/play")).ok, true);
  assert.deepEqual(await ask("/api/sang/skip"), { ok: true, to: 56 });
  at = 55; assert.equal((await ask("/api/sang/skip")).ok, false, "it is there already");
  at = 70; assert.equal((await ask("/api/sang/skip")).ok, false, "nothing more to sing");
  assert.deepEqual(sent, ["qobuz://track/a", ["player_queues/seek", { queue_id: "p1", position: 56 }]]);
});
