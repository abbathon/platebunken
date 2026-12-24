/**
 * The parent asking for one specific album by name (`server/manualAdd.ts`).
 *
 *   node --test src/server/
 *
 * Two rules this defends:
 *   - a request never bypasses the gate: it only ever calls `suggest()`
 *   - a request for something already in the crate is refused, even under a different uri —
 *     the exact live bug ("Ramones — Ramones" and "Ozzy Osbourne — No More Tears" each
 *     reaching the review queue a second time, under a new Qobuz uri, after the parent had
 *     already approved and released the first one) that `curate/worker.ts`'s `releaseKey`
 *     exists to catch, here on the manual path instead of the automatic one.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store/db.ts";
import {
  approve, ensureProfile, reject, release, reviewQueue, setTracks, suggest, upsertAlbum, withdraw, type AlbumInput,
} from "../store/crate.ts";
import type { MassClient } from "../ma/client.ts";
import type { Album, Track } from "../ma/types.ts";
import { requestAlbum, searchCatalogue, statusByRelease } from "./manualAdd.ts";
import { albumKey, artistKey, block, unblock } from "../store/blocks.ts";

const KID = "child_a";

function store() {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  return db;
}

const album = (n: number, overrides: Partial<AlbumInput> = {}): AlbumInput => ({
  uri: `qobuz://album/${n}`, provider: "qobuz", itemId: String(n),
  artist: `Artist ${n}`, title: `Album ${n}`, year: 1990 + n, coverProxyId: `cover-${n}`,
  ...overrides,
});

const image = { type: "thumb" as const, path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" };

const searchResult = (n: number, overrides: Partial<Album> = {}): Album => ({
  item_id: String(n), provider: "qobuz", uri: `qobuz://album/${n}`, name: `Album ${n}`, version: "",
  artists: [{ item_id: `a${n}`, name: `Artist ${n}` }],
  metadata: { images: [image] },
  ...overrides,
});

/** A Music Assistant that answers `music/search` from a fixed list and `albumTracks` from a map. */
function fakeMa(albums: Album[], trackAnswers: Record<string, Track[]> = {}) {
  return {
    async command(cmd: string) {
      assert.equal(cmd, "music/search");
      return { albums };
    },
    async albumTracks(itemId: string) {
      return trackAnswers[itemId] ?? [];
    },
  } as unknown as MassClient;
}

/* ── searchCatalogue ──────────────────────────────────────────────── */

test("an album with no artwork does not appear in search results", () => {
  const db = store();
  const client = fakeMa([searchResult(1, { metadata: {} }), searchResult(2)]);
  return searchCatalogue(db, client, KID, "test").then((out) => {
    assert.deepEqual(out.map((r) => r.title), ["Album 2"]);
  });
});

test("the same release from two catalogue listings is shown once", () => {
  const db = store();
  const client = fakeMa([
    searchResult(1),
    { ...searchResult(1), uri: "qobuz://album/1-remaster", item_id: "1-remaster" },
  ]);
  return searchCatalogue(db, client, KID, "test").then((out) => {
    assert.equal(out.length, 1);
  });
});

test("a release already known under a different uri is flagged, not hidden", () => {
  const db = store();
  upsertAlbum(db, album(1));
  const client = fakeMa([{ ...searchResult(1), uri: "qobuz://album/1-different-pressing" }]);
  return searchCatalogue(db, client, KID, "test").then((out) => {
    assert.equal(out.length, 1);
    assert.equal(out[0].known, true);
  });
});

test("a blocked record is shown, not hidden, with the block that hides it (P6)", async () => {
  const db = store();
  block(db, { kind: "album", artist: "Artist 1", title: "Album 1" });
  block(db, { kind: "artist", artist: "artist 2" });
  const out = await searchCatalogue(db, fakeMa([searchResult(1), searchResult(2), searchResult(3)]), KID, "x");
  assert.deepEqual(out.map((r) => r.title), ["Album 1", "Album 2", "Album 3"], "all three still there");
  assert.deepEqual(out.map((r) => r.blocked), [
    [{ kind: "album", key: albumKey("Artist 1", "Album 1") }],
    [{ kind: "artist", key: artistKey("Artist 2") }],
    [],
  ]);
});

test("the unblock the search offers is the one that actually lifts the block", async () => {
  const db = store();
  block(db, { kind: "artist", artist: "Artist 1" });
  block(db, { kind: "album", artist: "Artist 1", title: "Album 1" });
  const [hit] = await searchCatalogue(db, fakeMa([searchResult(1)]), KID, "x");
  assert.deepEqual(hit!.blocked.map((b) => b.kind), ["artist", "album"], "the artist's first");
  for (const b of hit!.blocked) unblock(db, b.kind, b.key);
  const [again] = await searchCatalogue(db, fakeMa([searchResult(1)]), KID, "x");
  assert.deepEqual(again!.blocked, []);
});

/* ── search status ────────────────────────────────────────────────── */
/*
 * What the button on each search hit says. Every case is matched by release, not uri, because
 * the uri the catalogue hands back today is routinely not the one the store wrote down.
 */

/** Search for one release whose catalogue uri is NOT the one in the store. */
const searchStatus = (db: ReturnType<typeof store>, n: number) =>
  searchCatalogue(db, fakeMa([{ ...searchResult(n), uri: `qobuz://album/${n}-other`, item_id: `${n}-other` }]), KID, "x")
    .then((out) => out[0]?.status);

test("a release never seen before has no status", async () => {
  assert.equal(await searchStatus(store(), 1), null);
});

test("a release still undecided in the queue is 'pending'", async () => {
  const db = store();
  upsertAlbum(db, album(1));
  suggest(db, album(1).uri, "similar", "test");
  assert.equal(await searchStatus(db, 1), "pending");
});

test("a release turned down is 'rejected', so the page can offer it again rather than hide it", async () => {
  const db = store();
  upsertAlbum(db, album(1));
  suggest(db, album(1).uri, "similar", "test");
  reject(db, album(1).uri);
  assert.equal(await searchStatus(db, 1), "rejected");
});

test("approved but not yet released is 'approved', and on the grid is 'crate'", async () => {
  const db = store();
  upsertAlbum(db, album(1));
  suggest(db, album(1).uri, "similar", "test");
  approve(db, KID, album(1).uri);
  assert.equal(await searchStatus(db, 1), "approved");

  setTracks(db, album(1).uri, [{ n: 1, title: "Track 1", uri: null }]);
  release(db, KID, 1);
  assert.equal(await searchStatus(db, 1), "crate");
});

test("an album the store saw but never queued is known, with no status", async () => {
  const db = store();
  upsertAlbum(db, album(1));
  const out = await searchCatalogue(db, fakeMa([{ ...searchResult(1), uri: "qobuz://album/1-other" }]), KID, "x");
  assert.equal(out[0].known, true);
  assert.equal(out[0].status, null);
});

test("two uris for one release: the furthest-along status wins", () => {
  // Rejected under one pressing, approved under another: the approval is what reaches him.
  const s = statusByRelease([
    { artist: "Ramones", title: "Ramones", status: "rejected" },
    { artist: "RAMONES", title: "ramones", status: "crate" },
    { artist: "Ramones", title: "Ramones", status: "pending" },
    { artist: "Other", title: "Thing", status: null },
  ]);
  assert.equal(s.size, 1, "null statuses are not entered, and the three Ramones rows fold into one release");
  assert.equal([...s.values()][0], "crate");
});

/* ── requestAlbum ─────────────────────────────────────────────────── */

test("a request lands in the review queue as source 'request', undecided", () => {
  const db = store();
  const client = fakeMa([], { "1": [{ item_id: "t1", uri: "qobuz://track/1", name: "Track 1", track_number: 1, metadata: {} } as Track] });
  return requestAlbum(db, client, KID, album(1)).then((out) => {
    assert.equal(out.ok, true);
    const q = reviewQueue(db);
    assert.equal(q.length, 1);
    assert.equal(q[0].source, "request");
    assert.equal(q[0].album.uri, "qobuz://album/1");
  });
});

test("a request is refused for a release already in the crate, even under a different uri", () => {
  const db = store();
  const inCrate = album(1);
  upsertAlbum(db, inCrate);
  suggest(db, inCrate.uri, "similar", "test");
  approve(db, KID, inCrate.uri);

  const client = fakeMa([]);
  const differentPressing = album(1, { uri: "qobuz://album/1-different-pressing", itemId: "1b" });
  return requestAlbum(db, client, KID, differentPressing).then((out) => {
    assert.equal(out.ok, false);
    assert.match(out.error ?? "", /allerede/);
    assert.equal(reviewQueue(db).length, 0, "must not have queued a second copy of it");
  });
});

test("\"Legg til igjen\" on a record turned down puts it in the queue again", async () => {
  const db = store(), client = fakeMa([]);
  await requestAlbum(db, client, KID, album(1), undefined, true);
  reject(db, album(1).uri);
  assert.equal(reviewQueue(db).length, 0);
  assert.equal((await requestAlbum(db, client, KID, album(1), undefined, true)).ok, true);
  assert.deepEqual(reviewQueue(db).map((q) => q.album.uri), [album(1).uri]);
  approve(db, KID, album(1).uri);                                   // and it can be said yes to
});

test("a record a child sends again after a parent said no stays turned down", async () => {
  const db = store(), client = fakeMa([]);
  await requestAlbum(db, client, KID, album(1), "Sendt fra B");
  reject(db, album(1).uri);
  assert.equal((await requestAlbum(db, client, KID, album(1), "Sendt fra B")).ok, true, "and nobody tells the child so");
  assert.equal(reviewQueue(db).length, 0);
});

test("a record taken out of the crate is not said to be queued: its place is kept, and it goes back from there", async () => {
  const db = store(), client = fakeMa([]);
  await requestAlbum(db, client, KID, album(1), undefined, true);
  approve(db, KID, album(1).uri);
  setTracks(db, album(1).uri, [{ n: 1, title: "One", uri: null }]);
  release(db, KID, 1);
  withdraw(db, KID, album(1).uri);
  const out = await requestAlbum(db, client, KID, album(1), undefined, true);
  assert.equal(out.ok, false);
  assert.match(out.error ?? "", /Bunken/);
  assert.equal(reviewQueue(db).length, 0);
});

test("a request for a blocked record is refused, and says to unblock it first", async () => {
  const db = store();
  block(db, { kind: "artist", artist: "Artist 1" });
  const out = await requestAlbum(db, fakeMa([]), KID, album(1));
  assert.equal(out.ok, false);
  assert.match(out.error ?? "", /blokkert/);
  assert.equal(reviewQueue(db).length, 0);
});
