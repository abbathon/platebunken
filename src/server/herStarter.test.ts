/**
 * Her first visit to Platebutikken and the starter pack (0.9.25), through the real routes
 * (herRoutes.ts `/api/onboarding` and `/api/starter`, app.ts `pinRecord`) and a fake Music
 * Assistant. Nothing here plays: the fake answers lookups and lists only.
 *
 * The contracts: her brother's kiosk gets 403 and MA is not asked; the round and the pack are
 * remembered per profile in the store; the pack shows the parent's shortlist or else the first
 * LPs on Topplista and her rows, through her gate, never what she owns; taking it pins exactly
 * `pick` records it showed, each with the story "Startpakken", and only once; "Ikke nå" twice
 * and it is gone; `pb profile --starter` validates its uris.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Album, Track } from "../ma/types.ts";

const pub = mkdtempSync(join(tmpdir(), "platebunken-starter-"));
writeFileSync(join(pub, "index.html"), "<!doctype html><title>crate</title>");
writeFileSync(join(pub, "her.html"), "<!doctype html><title>veggen</title>");
test.after(() => rmSync(pub, { recursive: true, force: true }));
process.env.PUBLIC_DIR = pub;
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile, pin, profileSettings } = await import("../store/profiles.ts");
const { block } = await import("../store/blocks.ts");
const { setWallPlaylists } = await import("../store/playlists.ts");
const { createApp } = await import("./app.ts");
const { forgetSearches } = await import("./openSearch.ts");
const { createAlbumLookup } = await import("./albumLookup.ts");
const { createChartSource } = await import("./chart.ts");
const { createPlaylistSource } = await import("./playlists.ts");
const { foundOnWall } = await import("../store/found.ts");
const { ONBOARDING_KEY, STARTER_KEY, STARTER_MAX, giftCommand, giftWaiting, onboarding, starterCommand, starterOffered } = await import("../store/onboarding.ts");
const { pickDefault } = await import("./starter.ts");
const { config } = await import("./config.ts");

const KID = config.profile.id;
const SIS = "child_b";

const image = { type: "thumb", path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" };
const alb = (n: string, o: { type?: string; explicit?: boolean; art?: boolean; genre?: string; artist?: string } = {}): Album & { media_type: string } => ({
  media_type: "album", item_id: n, provider: "qobuz", uri: `qobuz://album/${n}`, name: `Title ${n}`, version: "", album_type: o.type ?? "album",
  artists: [{ item_id: `ar-${n}`, name: o.artist ?? `Artist ${n}`, uri: `qobuz://artist/ar-${n}` }],
  metadata: { images: o.art === false ? [] : [image], explicit: o.explicit ?? false, genres: [o.genre ?? "Pop"] },
});

/** Topplista (Qobuz's most streamed): LPs, one explicit, one single, one with no art, one blocked, one she will own. */
const CHART = [alb("c1"), alb("c2", { explicit: true }), alb("c3", { type: "single" }), alb("c4", { art: false }), alb("c5", { artist: "Blocked" }), alb("c6"), alb("c7")];
/** Her playlist row: an LP already on the chart, an EP, and LPs of its own. */
const ROW = [alb("c1"), alb("p1", { type: "ep" }), alb("p2"), alb("p3")];
/** The parent's shortlist: two LPs, an explicit one, one MA does not know. */
const PARENT = [alb("s1"), alb("s2"), alb("s3", { explicit: true })];
const track = (a: Album, i: number): Track => ({ item_id: `${a.item_id}-${i}`, uri: `qobuz://track/${a.item_id}-${i}`, name: `Song ${i}`, track_number: i, duration: 180, artists: a.artists, album: { item_id: a.item_id, name: a.name, uri: a.uri }, metadata: { explicit: false } });

async function serve(t: { after: (fn: () => void) => void }) {
  forgetSearches();
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  block(db, { kind: "artist", artist: "Blocked", title: null, uri: null });
  const calls: string[] = [];
  const byUri = new Map([...CHART, ...ROW, ...PARENT].map((a) => [a.uri, a]));
  const client = {
    async command<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      calls.push(cmd);
      if (cmd === "music/recommendations/items") return CHART as T;
      if (cmd === "music/item_by_uri") {
        if (args.uri === "qobuz://playlist/9") return { name: "Row" } as T;
        return (byUri.get(String(args.uri)) ?? null) as T;
      }
      if (cmd === "music/playlists/playlist_tracks") return ROW.map((a, i) => track(a, i + 1)) as T;
      throw new Error(`unexpected ${cmd}`);
    },
    queue: () => undefined,
  };
  const albums = createAlbumLookup();
  const chart = createChartSource(undefined, undefined, albums);
  const playlists = createPlaylistSource(albums);
  const server: Server = createServer(createApp(db, { ma: async () => client, albums, chart, playlists } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, opts: { body?: unknown; profile?: string } = {}) => {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    if (opts.profile) headers["x-platebunken-profile"] = opts.profile;
    const r = await fetch(base + path, { method: opts.body !== undefined ? "POST" : "GET", headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
    const text = await r.text();
    return { status: r.status, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
  };
  const hang = (a: Album) => {
    crateStore.upsertAlbum(db, crateStore.fromMassAlbum(a));
    crateStore.setTracks(db, a.uri, Array.from({ length: 10 }, (_, i) => ({ n: i + 1, title: `Song ${i + 1}` })));
    assert.equal(pin(db, SIS, a.uri).ok, true);
  };
  return { db, calls, call, hang };
}

const uris = (r: { json: { items: { uri: string }[] } }) => r.json.items.map((a) => a.uri.replace("qobuz://album/", ""));

test("her brother's kiosk has no round and no starter pack: 403, and Music Assistant is not asked", async (t) => {
  const { calls, call } = await serve(t);
  for (const profile of [KID, undefined]) {
    for (const path of ["/api/onboarding", "/api/starter"]) assert.equal((await call(path, { profile })).status, 403, path);
    assert.equal((await call("/api/onboarding", { profile, body: { shop: "seen" } })).status, 403);
    assert.equal((await call("/api/starter", { profile, body: { uris: ["qobuz://album/c1"] } })).status, 403);
  }
  assert.equal(calls.length, 0);
});

test("the round: offered until seen, once per profile, kept in the store; nonsense is a 400", async (t) => {
  const { db, call, calls } = await serve(t);
  assert.deepEqual((await call("/api/onboarding", { profile: SIS })).json, { ok: true, shopSeen: false, starter: true, gift: false });
  assert.equal(calls.length, 0, "the store alone answers");
  assert.equal((await call("/api/onboarding", { profile: SIS, body: { shop: "maybe" } })).status, 400);
  const seen = await call("/api/onboarding", { profile: SIS, body: { shop: "seen" } });
  assert.deepEqual(seen.json, { ok: true, shopSeen: true, starter: true, gift: false });
  const kept = profileSettings(db, SIS)[ONBOARDING_KEY] as { shopSeen: string };
  assert.ok(Date.parse(kept.shopSeen) > 0);
  // Seen twice keeps the first time.
  await call("/api/onboarding", { profile: SIS, body: { shop: "seen" } });
  assert.equal((profileSettings(db, SIS)[ONBOARDING_KEY] as { shopSeen: string }).shopSeen, kept.shopSeen);
});

test("when the pack is offered: first visit, or fewer than five records; never after it is taken or put away twice", () => {
  const fresh = { shopSeen: null, starter: null, dismissed: 0, gift: null, giftOpened: null } as const;
  const seen = { ...fresh, shopSeen: "2026-12-01T10:00:00Z" };
  assert.equal(starterOffered(fresh, 0), true);
  assert.equal(starterOffered(fresh, 12), true, "the first visit offers it whatever she owns");
  assert.equal(starterOffered(seen, 4), true);
  assert.equal(starterOffered(seen, 5), false);
  assert.equal(starterOffered({ ...seen, dismissed: 1 }, 2), true);
  assert.equal(starterOffered({ ...seen, dismissed: 2 }, 2), false);
  assert.equal(starterOffered({ ...fresh, starter: "done" }, 0), false);
});

test("the default pack: Topplista's LPs, then her row's, through her gate, once each, never what she owns", async (t) => {
  const { call, hang } = await serve(t);
  hang(alb("c6"));
  const r = await call("/api/starter", { profile: SIS });
  assert.equal(r.status, 200);
  assert.equal(r.json.offer, true);
  assert.equal(r.json.pick, 2, "two on offer: she picks two");
  // c2 explicit, c3 a single, c4 no art, c5 blocked, c6 hers: none of them.
  assert.deepEqual(uris(r), ["c1", "c7"]);
  assert.ok(!r.text.includes("Blocked") && !r.text.includes("Title c2"), "nothing explicit or blocked leaves the server");
});

test("the default pack reads her playlist rows after Topplista, LPs first, an EP only to fill", async (t) => {
  const { db, call } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/9"]);
  const r = await call("/api/starter", { profile: SIS });
  assert.deepEqual(uris(r), ["c1", "c6", "c7", "p2", "p3", "p1"]);
  assert.deepEqual(pickDefault([[{ uri: "a", artist: "x", title: "y", year: null, cover: null, pinned: false, kind: "single" }]]), [], "never a single");
});

test("the parent's shortlist replaces the default, through her gate", async (t) => {
  const { db, call } = await serve(t);
  for (const a of ["qobuz://album/s1", "qobuz://album/s2", "qobuz://album/s3", "qobuz://album/unknown"]) {
    assert.equal(starterCommand(db, (await import("../store/profiles.ts")).getProfile(db, SIS), KID, ["add", a]).ok, true);
  }
  const r = await call("/api/starter", { profile: SIS });
  assert.deepEqual(uris(r), ["s1", "s2"]);
  assert.equal(r.json.pick, 2, "fewer than three on offer: she picks what there is");
});

test("taking the pack: exactly three it showed, each pinned with the story Startpakken, and never again", async (t) => {
  const { db, call } = await serve(t);
  setWallPlaylists(db, SIS, ["qobuz://playlist/9"]);
  const shown = (await call("/api/starter", { profile: SIS })).json.items.map((a: { uri: string }) => a.uri) as string[];
  const post = (u: unknown) => call("/api/starter", { profile: SIS, body: { uris: u } });
  assert.equal((await post(shown.slice(0, 2))).status, 400, "two is not three");
  assert.equal((await post([shown[0], shown[0], shown[1]])).status, 400, "a record once");
  assert.equal((await post("qobuz://album/c1")).status, 400);
  assert.equal((await post([shown[0], shown[1], "qobuz://album/c2"])).status, 403, "only what the pack shows");
  assert.equal(foundOnWall(db, SIS)["qobuz://album/c1"], undefined, "a refusal pins nothing");
  const ok = await post(shown.slice(0, 3));
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.json, { ok: true, pinned: shown.slice(0, 3) });
  const found = foundOnWall(db, SIS);
  for (const u of shown.slice(0, 3)) assert.equal(found[u]?.from, "Startpakken", u);
  assert.equal(crateStore.crateAlphabetical(db, SIS).length, 3);
  assert.equal((profileSettings(db, SIS)[ONBOARDING_KEY] as { starter: string }).starter, "done");
  // Done: not offered, and a second take is refused before anything is pinned.
  assert.deepEqual((await call("/api/starter", { profile: SIS })).json, { offer: false, pick: 3, items: [] });
  assert.equal((await call("/api/onboarding", { profile: SIS })).json.starter, false);
  assert.equal((await post(shown.slice(3, 6))).status, 409);
  assert.equal(crateStore.crateAlphabetical(db, SIS).length, 3);
});

test("Ikke nå twice and the pack is not offered again", async (t) => {
  const { call } = await serve(t);
  await call("/api/onboarding", { profile: SIS, body: { shop: "seen" } });
  assert.equal((await call("/api/onboarding", { profile: SIS, body: { starter: "later" } })).json.starter, true);
  assert.equal((await call("/api/onboarding", { profile: SIS, body: { starter: "later" } })).json.starter, false);
  assert.equal((await call("/api/starter", { profile: SIS })).json.offer, false);
});

test("pb profile --starter: list, add, remove, clear; album uris only, at most 16, never for his profile", async () => {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  const { getProfile } = await import("../store/profiles.ts");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  const sis = getProfile(db, SIS);
  const run = (...a: string[]) => starterCommand(db, sis, KID, a);
  assert.match(run().message, /empty/);
  assert.equal(run("add", "qobuz://album/1").ok, true);
  assert.equal(run("add", "qobuz://album/1").ok, true, "twice is once");
  assert.deepEqual(profileSettings(db, SIS)[STARTER_KEY], ["qobuz://album/1"]);
  for (const bad of ["qobuz://playlist/1", "nonsense", "qobuz://track/2"]) assert.equal(run("add", bad).ok, false, bad);
  assert.equal(run("add").ok, false);
  assert.equal(run("shuffle").ok, false);
  for (let i = 2; i <= STARTER_MAX; i++) assert.equal(run("add", `qobuz://album/${i}`).ok, true);
  assert.equal(run("add", "qobuz://album/99").ok, false, "at most 16");
  assert.equal(run("remove", "qobuz://album/1").ok, true);
  assert.equal((profileSettings(db, SIS)[STARTER_KEY] as string[]).length, STARTER_MAX - 1);
  assert.match(run("list").message, /qobuz:\/\/album\/2/);
  assert.equal(run("clear").ok, true);
  assert.deepEqual(profileSettings(db, SIS)[STARTER_KEY], []);
  assert.equal(starterCommand(db, getProfile(db, KID), KID, ["add", "qobuz://album/1"]).ok, false, "his crate has one door");
  assert.equal(starterCommand(db, null, KID, ["list"]).ok, false);
});

test("the gift: wrapped by the parent from a moment, on her wall until she opens it, once; never for his profile", async (t) => {
  const { db, call } = await serve(t);
  const { getProfile } = await import("../store/profiles.ts");
  const sis = getProfile(db, SIS);
  const now = new Date("2026-12-01T10:00:00Z");
  const run = (...a: string[]) => giftCommand(db, sis, KID, a, now);
  assert.match(run().message, /gift: none/);
  assert.equal((await call("/api/onboarding", { profile: SIS })).json.gift, false);
  // Opening a present that is not there changes nothing.
  assert.equal((await call("/api/onboarding", { profile: SIS, body: { gift: "opened" } })).json.gift, false);
  assert.equal(onboarding(db, SIS).giftOpened, null);

  assert.equal(run("arm", "soon").ok, false);
  assert.match(run("arm", "2099-12-24T00:00:00+01:00").message, /wrapped, shows from 2099-12-23T23:00/);
  assert.equal((await call("/api/onboarding", { profile: SIS })).json.gift, false, "not before its moment");
  assert.equal(giftWaiting(onboarding(db, SIS), new Date("2099-12-24T08:00:00Z")), true);
  await call("/api/onboarding", { profile: SIS, body: { gift: "opened" } });
  assert.ok(onboarding(db, SIS).gift, "a present still wrapped cannot be opened early");

  assert.match(run("arm").message, /waiting on her wall/);
  assert.equal((await call("/api/onboarding", { profile: SIS })).json.gift, true);
  // The shop's round and the pack do not open it.
  await call("/api/onboarding", { profile: SIS, body: { shop: "seen" } });
  assert.equal((await call("/api/onboarding", { profile: SIS })).json.gift, true);
  assert.equal((await call("/api/onboarding", { profile: SIS, body: { gift: "opened" } })).json.gift, false);
  assert.ok(onboarding(db, SIS).giftOpened);
  assert.match(run().message, /gift: opened/);

  run("arm");
  assert.match(run("off").message, /gift: (none|opened)/);
  assert.equal((await call("/api/onboarding", { profile: SIS })).json.gift, false);
  assert.equal(giftCommand(db, getProfile(db, KID), KID, ["arm"]).ok, false, "his crate is not a present");
  assert.equal(giftCommand(db, null, KID, ["status"]).ok, false);
  assert.equal(run("wrap").ok, false);
});

test("a fresh start: her records come down and can be taken home again, plays and hearts are forgotten, the round and the pack are new, the parent's setup stays", async (t) => {
  const { db, call, hang } = await serve(t);
  const { getProfile, setProfileSettings } = await import("../store/profiles.ts");
  const sis = getProfile(db, SIS);
  for (const a of [CHART[0], CHART[5]]) hang(a);
  const uri = CHART[0].uri;
  db.prepare(`INSERT INTO play (profile_id, uri, played_at) VALUES (?, ?, ?)`).run(SIS, uri, "2026-12-01T10:00:00Z");
  db.prepare(`INSERT INTO manual_favourite (profile_id, album_uri, track_n, set_at) VALUES (?, ?, 1, ?)`).run(SIS, uri, "2026-12-01T10:00:00Z");
  setProfileSettings(db, SIS, { "wall.top10": [uri], "wall.found": { [uri]: { at: "2026-12-01T10:00:00Z", from: "Topplista" } }, "wall.playlists": ["qobuz://playlist/9"], [STARTER_KEY]: [uri] });
  await call("/api/onboarding", { profile: SIS, body: { shop: "seen" } });
  await call("/api/onboarding", { profile: SIS, body: { starter: "later" } });
  await call("/api/onboarding", { profile: SIS, body: { starter: "later" } });
  giftCommand(db, sis, KID, ["arm", "2099-12-24T00:00:00Z"]);
  const hisBefore = crateStore.crateAlphabetical(db, KID).length;

  assert.equal(giftCommand(db, sis, KID, ["fresh-start"]).ok, false, "it wants the word");
  assert.equal(crateStore.crateAlphabetical(db, SIS).length, 2);
  const out = giftCommand(db, sis, KID, ["fresh-start", "yes"]);
  assert.match(out.message, /2 records taken down, 1 plays/);

  assert.equal(crateStore.crateAlphabetical(db, SIS).length, 0);
  assert.equal((db.prepare(`SELECT count(*) AS n FROM play WHERE profile_id = ?`).get(SIS) as { n: number }).n, 0);
  assert.equal((db.prepare(`SELECT count(*) AS n FROM manual_favourite WHERE profile_id = ?`).get(SIS) as { n: number }).n, 0);
  const kept = profileSettings(db, SIS);
  assert.equal(kept["wall.top10"], undefined);
  assert.equal(kept["wall.found"], undefined);
  assert.deepEqual(kept["wall.playlists"], ["qobuz://playlist/9"]);
  assert.deepEqual(kept[STARTER_KEY], [uri]);
  assert.deepEqual((await call("/api/onboarding", { profile: SIS })).json, { ok: true, shopSeen: false, starter: true, gift: false });
  assert.ok(onboarding(db, SIS).gift, "the present stays wrapped");
  assert.equal(crateStore.crateAlphabetical(db, KID).length, hisBefore);
  // A record taken down returns to its own slot when she takes it home again.
  assert.equal(pin(db, SIS, uri).ok, true);
  assert.equal(crateStore.crateAlphabetical(db, SIS).length, 1);
});
