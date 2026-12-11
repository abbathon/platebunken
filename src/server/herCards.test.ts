/**
 * Samlekort, "Ny!" and its story, and "Min topp 10", through the real routes (herRoutes.ts,
 * cards.ts, store/found.ts, store/top10.ts, app.ts `/api/pin`) and a fake Music Assistant.
 *
 *   node --test src/server/
 *
 * The contracts: her brother's kiosk gets 403 and MA is not asked; a set is the artist's
 * albums only, through her gate (explicit, blocked artist, blocked album), once per title, at
 * most twelve; a request never waits on MA and starts only a few artists, one command in MA at
 * a time, and a kept set is not asked for again within the day; a pin's `from` is checked
 * before anything is pinned and its story is pruned with the record.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { Album } from "../ma/types.ts";

const pub = mkdtempSync(join(tmpdir(), "platebunken-cards-"));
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
const { createApp } = await import("./app.ts");
const { forgetSearches } = await import("./openSearch.ts");
const { createAlbumLookup } = await import("./albumLookup.ts");
const { createCardSets, CARD_CLASSIFY_MAX, CARD_SET_MAX, CARD_TTL_MS, CARDS_COLD_PER_REQUEST, cardKind, isAlbumType, titleKey } = await import("./cards.ts");
const { FOUND_KEY, FOUND_MAX, fromLabel, recordFound, foundOnWall } = await import("../store/found.ts");
const { TOP_KEY } = await import("../store/top10.ts");
const { config } = await import("./config.ts");

const KID = config.profile.id;
const SIS = "child_b";

const image = { type: "thumb", path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" };
const alb = (id: string, artist: string, title: string, o: { type?: string; explicit?: boolean | null; art?: boolean } = {}): Album => ({
  item_id: id, provider: "qobuz", uri: `qobuz://album/${id}`, name: title, version: "",
  ...(o.type === undefined ? {} : { album_type: o.type }),
  artists: [{ item_id: `ar-${artist}`, name: artist, uri: `qobuz://artist/ar-${artist}` }],
  metadata: { images: o.art === false ? [] : [image], explicit: o.explicit ?? false },
});

/** Artist A's catalogue: every kind MA can say, and more albums than a set holds. */
const CATALOGUE: Record<string, Album[]> = {
  "ar-Artist A": [
    alb("a1", "Artist A", "First", { type: "album" }),
    alb("a1d", "Artist A", "First (Deluxe Edition)", { type: "album" }),
    alb("s1", "Artist A", "A Single", { type: "single" }),
    alb("e1", "Artist A", "An EP", { type: "ep" }),
    alb("c1", "Artist A", "Greatest Hits", { type: "compilation" }),
    alb("l1", "Artist A", "Live at Home", { type: "live" }),
    alb("x1", "Artist A", "Rude", { type: "album", explicit: true }),
    alb("b1", "Artist A", "Blocked One", { type: "album" }),
    alb("n1", "Artist A", "No Art", { type: "album", art: false }),
    alb("u1", "Artist A", "Untyped", {}),
    ...Array.from({ length: 14 }, (_, i) => alb(`m${i}`, "Artist A", `More ${i}`, { type: "album" })),
  ],
  "ar-Artist B": [alb("b2", "Artist B", "Bee", { type: "album" }), alb("b3", "Artist B", "Bee Two", { type: "album" })],
  "ar-Artist C": [alb("c2", "Artist C", "Sea", { type: "album" })],
  "ar-Artist D": [alb("d2", "Artist D", "Dee", { type: "album" })],
  "ar-Artist E": [alb("e2", "Artist E", "Eee", { type: "album" })],
  // The live set that showed the problem (2026-12-04): compilations and editions MA calls "album".
  "ar-Michael Jackson": [
    alb("mj1", "Michael Jackson", "Thriller", { type: "album" }),
    alb("mj2", "Michael Jackson", "Thriller 25 Super Deluxe Edition", { type: "album" }),
    alb("mj3", "Michael Jackson", "Bad 25th Anniversary", { type: "album" }),
    alb("mj4", "Michael Jackson", "Bad", { type: "album" }),
    alb("mj5", "Michael Jackson", "The Essential Michael Jackson", { type: "album" }),
    alb("mj6", "Michael Jackson", "Number Ones", { type: "album" }),
    alb("mj7", "Michael Jackson", "Thriller 40", { type: "album" }),
    alb("mj8", "Michael Jackson", "Michael: Songs From The Motion Picture", { type: "album" }),
    alb("mj9", "Michael Jackson", "Ben", { type: "album" }),
  ],
};
/** Her copy of Thriller 25, the one on her wall in the Michael Jackson test. */
const MJ_OWNED = alb("mjw", "Michael Jackson", "Thriller 25", { type: "album" });
/** Her wall, in the order she pinned it: two by A (one the catalogue lists, one a single), one each by B..E. */
const WALL = [alb("w1", "Artist A", "First", { type: "album" }), alb("w2", "Artist B", "Bee", { type: "album" }), alb("w3", "Artist A", "Her Single", { type: "single" }),
  alb("w4", "Artist C", "Sea"), alb("w5", "Artist D", "Dee"), alb("w6", "Artist E", "Eee")];

async function serve(t: { after: (fn: () => void) => void }) {
  forgetSearches();
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  block(db, { kind: "album", artist: "Artist A", title: "Blocked One", uri: null });
  const ma = { calls: [] as { cmd: string; args: Record<string, unknown> }[], busy: 0, most: 0 };
  const byUri = new Map([...WALL, MJ_OWNED, ...Object.values(CATALOGUE).flat()].map((a) => [a.uri, a]));
  const client = {
    async command<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      ma.calls.push({ cmd, args });
      ma.busy++; ma.most = Math.max(ma.most, ma.busy);
      try {
        await new Promise((r) => setTimeout(r, 5));
        if (cmd === "music/item_by_uri") return (byUri.get(String(args.uri)) ?? null) as T;
        if (cmd === "music/artists/artist_albums") return (CATALOGUE[String(args.item_id)] ?? []) as T;
        if (cmd === "music/albums/album_tracks") return Array.from({ length: 9 }, (_, i) => ({ item_id: `t${i}`, uri: `qobuz://track/${args.item_id}-${i + 1}`, name: i === 4 ? "Rude Song" : `Song ${i + 1}`, track_number: i + 1, metadata: { explicit: i === 4 } })) as T;
        throw new Error(`unexpected ${cmd}`);
      } finally { ma.busy--; }
    },
    queue: () => undefined,
  };
  const clock = { now: 1_000_000 };
  const albums = createAlbumLookup({ clock: () => clock.now });
  const cards = createCardSets(albums, { clock: () => clock.now });
  const server: Server = createServer(createApp(db, { ma: async () => client, albums, cards } as never));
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
  // A record on her wall carries its number line: ten songs, or one for a single (its label, albumKind.ts).
  const hang = (a: Album) => {
    crateStore.upsertAlbum(db, crateStore.fromMassAlbum(a));
    const n = a.album_type === "single" ? 1 : 10;
    crateStore.setTracks(db, a.uri, Array.from({ length: n }, (_, i) => ({ n: i + 1, title: `Song ${i + 1}` })));
    assert.equal(pin(db, SIS, a.uri).ok, true);
  };
  return { db, ma, call, clock, cards, hang };
}

type CardJ = { nr: number; artist: string; set: { uri: string; title: string; owned: boolean; kind: string | null }[]; extras: { uri: string; owned: boolean; kind: string | null }[]; total: number | null; have: number; full: boolean };

test("her brother's kiosk has no cards, no stories and no top 10: 403, and Music Assistant is not asked", async (t) => {
  const { ma, call, hang } = await serve(t);
  hang(WALL[0]);
  for (const profile of [KID, undefined]) {
    for (const path of ["/api/cards", "/api/found", "/api/top10"]) assert.equal((await call(path, { profile })).status, 403, path);
    assert.equal((await call("/api/top10", { profile, body: { uris: [] } })).status, 403);
  }
  assert.equal(ma.calls.length, 0);
});

test("a set is the artist's LPs only, through her gate, once per title, hers first, at most twelve; her single apart", async (t) => {
  const { call, cards, hang, ma } = await serve(t);
  for (const a of WALL) hang(a);
  await call("/api/cards", { profile: SIS });
  await cards.idle();
  const r = await call("/api/cards", { profile: SIS });
  const a = (r.json.cards as CardJ[]).find((c) => c.artist === "Artist A")!;
  const titles = a.set.map((s) => s.title);
  assert.equal(a.set.length, CARD_SET_MAX);
  assert.equal(a.total, CARD_SET_MAX);
  // Hers first: the album (her own copy, w1, standing in for the catalogue's a1). Her single is
  // not in the set and not counted: it is an extra, "Også i samlingen din".
  assert.deepEqual(a.set.slice(0, 1).map((s) => [s.uri, s.owned]), [["qobuz://album/w1", true]]);
  assert.ok(!a.set.some((s) => s.uri === "qobuz://album/w3"));
  assert.deepEqual(a.extras.map((s) => [s.uri, s.owned, s.kind]), [["qobuz://album/w3", true, "single"]]);
  assert.equal(a.have, 1);
  assert.ok(a.set.every((s) => s.kind === "lp"), "every record in a set is labelled LP");
  for (const gone of ["A Single", "An EP", "Greatest Hits", "Live at Home", "Rude", "Blocked One", "No Art", "First (Deluxe Edition)", "Untyped"]) {
    assert.ok(!titles.includes(gone), gone);
  }
  assert.ok(!r.text.includes("Rude") && !r.text.includes("Blocked One"), "nothing explicit or blocked leaves the server");
  // Each release asked for whole at most once, and never more than CARD_CLASSIFY_MAX per artist.
  const asked = ma.calls.filter((c) => c.cmd === "music/item_by_uri").map((c) => String(c.args.uri));
  assert.equal(new Set(asked).size, asked.length, "one lookup per release");
  assert.ok(asked.filter((u) => /album\/(a1|a1d|x1|b1|n1|u1|m\d+)$/.test(u)).length <= CARD_CLASSIFY_MAX);
  assert.ok(!asked.some((u) => /album\/(s1|e1|c1|l1)$/.test(u)), "what the list already marks is not asked about");
  assert.equal(new Set(a.set.map((s) => titleKey(s.title))).size, a.set.length);
  // The order she got them: A, B, C, D, E.
  assert.deepEqual((r.json.cards as CardJ[]).map((c) => [c.nr, c.artist]), [[1, "Artist A"], [2, "Artist B"], [3, "Artist C"], [4, "Artist D"], [5, "Artist E"]]);
  const c = (r.json.cards as CardJ[]).find((x) => x.artist === "Artist C")!;
  assert.deepEqual([c.have, c.total, c.full], [1, 1, true]);
  const b = (r.json.cards as CardJ[]).find((x) => x.artist === "Artist B")!;
  assert.deepEqual([b.have, b.total, b.full], [1, 2, false]);
});

test("a cold wall: answered at once with what is kept, a few artists started, one MA command at a time, kept a day", async (t) => {
  const { ma, call, cards, clock, hang } = await serve(t);
  for (const a of WALL) hang(a);
  const first = await call("/api/cards", { profile: SIS });
  assert.equal(first.status, 200);
  assert.equal(first.json.pending, 5);
  assert.ok((first.json.cards as CardJ[]).every((c) => c.total === null && c.have >= 1), "unknown sets: her own records, total null");
  await cards.idle();
  assert.equal(ma.calls.filter((c) => c.cmd === "music/artists/artist_albums").length, CARDS_COLD_PER_REQUEST);
  assert.equal(ma.most, 1, "never two commands in MA at once");
  const second = await call("/api/cards", { profile: SIS });
  assert.equal(second.json.pending, 5 - CARDS_COLD_PER_REQUEST);
  await cards.idle();
  const third = await call("/api/cards", { profile: SIS });
  assert.equal(third.json.pending, 0);
  assert.ok((third.json.cards as CardJ[]).every((c) => c.total !== null));
  const asked = ma.calls.length;
  await call("/api/cards", { profile: SIS });
  await cards.idle();
  assert.equal(ma.calls.length, asked, "kept: not asked again within the day");
  clock.now += CARD_TTL_MS + 1;
  await call("/api/cards", { profile: SIS });
  await cards.idle();
  assert.ok(ma.calls.length > asked && ma.calls.length - asked <= (2 + CARD_CLASSIFY_MAX) * CARDS_COLD_PER_REQUEST, "after a day, a few artists again");
  assert.equal(ma.most, 1);
});

test("album types: an album or one MA could not classify, never a single, EP, compilation or live record", () => {
  for (const t of ["album", "Album", undefined, null, "", "unknown"]) assert.equal(isAlbumType(t), true, String(t));
  for (const t of ["single", "ep", "compilation", "live", "soundtrack"]) assert.equal(isAlbumType(t), false, t);
  assert.equal(cardKind("album"), "lp");
  for (const t of ["single", "ep", "compilation", "live", "soundtrack", "unknown", undefined]) assert.equal(cardKind(t), null, String(t));
  assert.equal(titleKey("Abbey Road (Remastered 2019)"), titleKey("Abbey Road"));
  assert.equal(titleKey("1989 - Deluxe"), titleKey("1989"));
  assert.notEqual(titleKey("Red"), titleKey("Blue"));
});

test("a pin's from: checked before anything is pinned, kept as its story, and pruned when the record comes down", async (t) => {
  const { db, call } = await serve(t);
  const a = alb("p1", "Artist P", "Pinned");
  crateStore.upsertAlbum(db, crateStore.fromMassAlbum(a));
  crateStore.setTracks(db, a.uri, [{ n: 1, title: "One" }]);
  for (const from of ["x".repeat(41), 7, "bad\nline", { a: 1 }]) {
    const r = await call("/api/pin", { profile: SIS, body: { uri: a.uri, from } });
    assert.equal(r.status, 400, JSON.stringify(from));
  }
  assert.deepEqual(crateStore.crateAlphabetical(db, SIS), [], "nothing pinned on a bad label");
  assert.equal((await call("/api/pin", { profile: SIS, body: { uri: a.uri, from: "  Bubblegum Pop  " } })).status, 200);
  let found = (await call("/api/found", { profile: SIS })).json.items;
  assert.equal(found[a.uri].from, "Bubblegum Pop");
  assert.equal(found[a.uri].known, true);
  const at = found[a.uri].at;
  // Pinned again while it hangs there: the story stays the one it has.
  await call("/api/pin", { profile: SIS, body: { uri: a.uri, from: "Topplista" } });
  found = (await call("/api/found", { profile: SIS })).json.items;
  assert.deepEqual([found[a.uri].from, found[a.uri].at], ["Bubblegum Pop", at]);
  await call("/api/unpin", { profile: SIS, body: { uri: a.uri } });
  assert.deepEqual(profileSettings(db, SIS)[FOUND_KEY], {});
  assert.deepEqual((await call("/api/found", { profile: SIS })).json.items, {});
  // Up again, from search, and no label at all from an older page.
  await call("/api/pin", { profile: SIS, body: { uri: a.uri, from: "søk" } });
  assert.equal((await call("/api/found", { profile: SIS })).json.items[a.uri].from, "søk");
});

test("a record with no story: the pin's own time, from nowhere, and not known", async (t) => {
  const { db, hang } = await serve(t);
  hang(WALL[0]);
  const f = foundOnWall(db, SIS)[WALL[0].uri];
  assert.equal(f.known, false);
  assert.equal(f.from, null);
  assert.ok(Number.isFinite(Date.parse(f.at)));
});

test("the stories are capped, oldest first, and only for records on her wall", async (t) => {
  const { db, hang } = await serve(t);
  const many = Array.from({ length: FOUND_MAX + 5 }, (_, i) => alb(`f${i}`, "Artist F", `F${i}`));
  for (const a of many) hang(a);
  many.forEach((a, i) => recordFound(db, SIS, a.uri, "Kasse", new Date(Date.UTC(2026, 0, 1, 0, i))));
  recordFound(db, SIS, "qobuz://album/not-on-wall", "Kasse");
  const kept = profileSettings(db, SIS)[FOUND_KEY] as Record<string, unknown>;
  assert.equal(Object.keys(kept).length, FOUND_MAX);
  assert.ok(!("qobuz://album/f0" in kept) && "qobuz://album/f404" in kept);
  assert.ok(!("qobuz://album/not-on-wall" in kept));
});

test("from labels: trimmed, forty characters at most, no control characters, empty is none", () => {
  assert.deepEqual(fromLabel(undefined), { ok: true, from: null });
  assert.deepEqual(fromLabel("  "), { ok: true, from: null });
  assert.deepEqual(fromLabel(" Topplista "), { ok: true, from: "Topplista" });
  assert.deepEqual(fromLabel("ø".repeat(40)), { ok: true, from: "ø".repeat(40) });
  assert.deepEqual(fromLabel("ø".repeat(41)), { ok: false });
  assert.deepEqual(fromLabel("a\tb"), { ok: false });
  assert.deepEqual(fromLabel(3), { ok: false });
});

test("Min topp 10: her wall's records only, ten at most, each once; a record taken down leaves it", async (t) => {
  const { db, call, hang } = await serve(t);
  for (const a of WALL) hang(a);
  const u = WALL.map((a) => a.uri);
  assert.deepEqual((await call("/api/top10", { profile: SIS })).json.uris, []);
  const ok = await call("/api/top10", { profile: SIS, body: { uris: [u[2], u[0], u[4]] } });
  assert.deepEqual(ok.json, { ok: true, uris: [u[2], u[0], u[4]] });
  for (const bad of [[u[0], u[0]], [u[0], "qobuz://album/nope"], "x", [1], Array.from({ length: 11 }, () => u[0])]) {
    const r = await call("/api/top10", { profile: SIS, body: { uris: bad } });
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.deepEqual(r.json.uris, [u[2], u[0], u[4]], "nothing changed");
  }
  await call("/api/unpin", { profile: SIS, body: { uri: u[0] } });
  assert.deepEqual((await call("/api/top10", { profile: SIS })).json.uris, [u[2], u[4]]);
  assert.deepEqual(profileSettings(db, SIS)[TOP_KEY], [u[2], u[4]]);
});

test("a record's songs for its page: hers from the store, one she was shown from MA once a day, anything else nothing", async (t) => {
  const { ma, call, cards, hang } = await serve(t);
  for (const a of WALL) hang(a);
  await call("/api/cards", { profile: SIS });
  await cards.idle();
  await call("/api/cards", { profile: SIS });
  await cards.idle();
  // Hers: the stored number line, and MA is not asked.
  const before = ma.calls.length;
  const mine = await call(`/api/album-tracks?uri=${encodeURIComponent("qobuz://album/w1")}`, { profile: SIS });
  assert.equal(mine.json.tracks.length, 10);
  assert.equal(mine.json.kind, "lp");
  assert.equal(ma.calls.length, before);
  // Shown in a card's set: asked once, the explicit song not listed, kept.
  const uri = encodeURIComponent("qobuz://album/m0");
  const shown = await call(`/api/album-tracks?uri=${uri}`, { profile: SIS });
  assert.deepEqual(shown.json.tracks.map((x: { n: number }) => x.n), [1, 2, 3, 4, 6, 7, 8, 9]);
  assert.ok(!shown.text.includes("Rude Song"));
  assert.equal(shown.json.kind, "lp");
  await call(`/api/album-tracks?uri=${uri}`, { profile: SIS });
  assert.equal(ma.calls.filter((c) => c.cmd === "music/albums/album_tracks").length, 1, "kept");
  // Never shown, or blocked: nothing, and MA is not asked.
  const n = ma.calls.length;
  for (const u of ["qobuz://album/zzz", "qobuz://album/b1", "qobuz://album/x1"]) {
    const r = await call(`/api/album-tracks?uri=${encodeURIComponent(u)}`, { profile: SIS });
    assert.equal(r.json.tracks, null, u);
  }
  assert.equal(ma.calls.length, n);
  // Her brother's kiosk: 403.
  assert.equal((await call(`/api/album-tracks?uri=${uri}`, { profile: KID })).status, 403);
});

test("a set holds no compilation MA calls an album, and one copy of each edition: hers, else the original", async (t) => {
  const { call, cards, hang } = await serve(t);
  hang(MJ_OWNED);
  await call("/api/cards", { profile: SIS });
  await cards.idle();
  const mj = ((await call("/api/cards", { profile: SIS })).json.cards as CardJ[]).find((c) => c.artist === "Michael Jackson")!;
  // Thriller 25 is hers (the Super Deluxe Edition is the same record); Bad is the original, not
  // the 25th Anniversary; Thriller and Thriller 40 are the same record again under an
  // anniversary number, so hers stands in. No Essential, no Number Ones, no soundtrack.
  assert.deepEqual(mj.set.map((s) => [s.title, s.owned]), [["Thriller 25", true], ["Bad", false], ["Ben", false]]);
  assert.deepEqual([mj.have, mj.total], [1, 3]);
});
