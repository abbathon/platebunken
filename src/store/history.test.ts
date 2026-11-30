/**
 * "Hva spilte jeg?": what she heard, newest first (history.ts).
 *
 *   node --test src/store/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { ensureProfile, setTracks, upsertAlbum } from "./crate.ts";
import { recordListen } from "./stats.ts";
import { block } from "./blocks.ts";
import { listenHistory } from "./history.ts";

const HER = "child_b";
const HIM = "child_a";

function store() {
  const db = openStore(":memory:");
  ensureProfile(db, HIM, "child A");
  ensureProfile(db, HER, "child B");
  for (const n of [1, 2]) {
    const uri = `qobuz://album/${n}`;
    upsertAlbum(db, { uri, provider: "qobuz", itemId: String(n), artist: `Artist ${n}`, title: `Album ${n}`, year: 2000, coverProxyId: `c${n}` });
    setTracks(db, uri, [{ n: 1, title: `Song ${n}.1`, uri: `qobuz://track/${n}1` }, { n: 2, title: `Song ${n}.2` }]);
  }
  return db;
}

const at = (min: number) => new Date(Date.UTC(2026, 10, 30, 8, min));
function heard(db: ReturnType<typeof store>, who: string, album: number | null, track: number | null, min: number, sec = 180) {
  recordListen(db, who, {
    albumUri: album === null ? null : `qobuz://album/${album}`, trackUri: null, trackNumber: track,
    startedAt: at(min), heardSec: sec, durationSec: 200, completed: sec >= 180, deliberate: true,
  });
}

test("newest first, with the record, the song's name and when", () => {
  const db = store();
  heard(db, HER, 1, 1, 0);
  heard(db, HER, 2, 2, 5);
  assert.deepEqual(listenHistory(db, HER, 10), [
    { album: "qobuz://album/2", artist: "Artist 2", albumTitle: "Album 2", coverProxyId: "c2", n: 2, title: "Song 2.2", uri: null, at: at(5).toISOString() },
    { album: "qobuz://album/1", artist: "Artist 1", albumTitle: "Album 1", coverProxyId: "c1", n: 1, title: "Song 1.1", uri: "qobuz://track/11", at: at(0).toISOString() },
  ]);
});

test("only her own listening, never her brother's", () => {
  const db = store();
  heard(db, HIM, 1, 1, 0);
  assert.deepEqual(listenHistory(db, HER, 10), []);
});

test("a song skipped past in under twenty seconds is not something she played", () => {
  const db = store();
  heard(db, HER, 1, 1, 0, 19);
  heard(db, HER, 1, 2, 1, 20);
  assert.deepEqual(listenHistory(db, HER, 10).map((h) => h.n), [2]);
});

test("the same song twice in a row is one line", () => {
  const db = store();
  heard(db, HER, 1, 1, 0);
  heard(db, HER, 1, 1, 4);
  heard(db, HER, 2, 1, 8);
  heard(db, HER, 1, 1, 12);
  assert.deepEqual(listenHistory(db, HER, 10).map((h) => h.album.slice(-1) + h.n), ["11", "21", "11"]);
});

test("a listen with no record or no track number shows the record alone; an unknown record not at all", () => {
  const db = store();
  heard(db, HER, 1, null, 0);
  heard(db, HER, null, 3, 1);
  recordListen(db, HER, { albumUri: "qobuz://album/99", trackUri: null, trackNumber: 1, startedAt: at(2), heardSec: 100, durationSec: null, completed: false, deliberate: true });
  const h = listenHistory(db, HER, 10);
  assert.equal(h.length, 1);
  assert.equal(h[0].n, null);
  assert.equal(h[0].title, "Album 1");
});

test("a record the parent blocked afterwards leaves her history too", () => {
  const db = store();
  heard(db, HER, 1, 1, 0);
  heard(db, HER, 2, 1, 1);
  block(db, { kind: "artist", artist: "Artist 2", title: null, uri: null });
  assert.deepEqual(listenHistory(db, HER, 10).map((h) => h.album), ["qobuz://album/1"]);
});

test("the limit counts lines shown, not rows read", () => {
  const db = store();
  for (let i = 0; i < 30; i++) heard(db, HER, 1 + (i % 2), 1, i);
  assert.equal(listenHistory(db, HER, 12).length, 12);
});
