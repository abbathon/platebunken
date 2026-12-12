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

test("played often: records she came back to on three days of the last month, not on her wall, most days first", async () => {
  const { playedOften } = await import("./history.ts");
  const { createProfile, pin } = await import("./profiles.ts");
  const db = openStore(":memory:");
  ensureProfile(db, HIM, "child A");
  createProfile(db, { id: HER, label: "child B", gate: "open-with-review", text: true, search: true });
  for (const n of [1, 2, 3]) upsertAlbum(db, { uri: `qobuz://album/${n}`, provider: "qobuz", itemId: String(n), artist: `Artist ${n}`, title: `Album ${n}`, year: 2000, coverProxyId: `c${n}` });
  const day = (d: number, h = 8) => new Date(Date.UTC(2026, 11, d, h));
  const play = (album: number, d: number, h = 8, sec = 180) => recordListen(db, HER, { albumUri: `qobuz://album/${album}`, trackUri: null, trackNumber: 1, startedAt: day(d, h), heardSec: sec, durationSec: 200, completed: true, deliberate: true });
  // Album 1: four days. Album 2: three days. Album 3: one day, twelve songs.
  for (const d of [1, 3, 5, 9]) play(1, d);
  for (const d of [2, 4, 8]) play(2, d);
  for (let h = 0; h < 12; h++) play(3, 7, h);
  play(2, 10, 8, 5); // skipped past: not a day
  const now = day(11);
  assert.deepEqual(playedOften(db, HER, now).map((r) => [r.album, r.days]), [["qobuz://album/1", 4], ["qobuz://album/2", 3]]);
  assert.deepEqual(playedOften(db, HIM, now), [], "only hers");
  assert.equal(pin(db, HER, "qobuz://album/1").ok, true);
  assert.deepEqual(playedOften(db, HER, now).map((r) => r.album), ["qobuz://album/2"], "not what is on her wall");
  assert.deepEqual(playedOften(db, HER, new Date(Date.UTC(2027, 1, 1))), [], "only the last month");
  block(db, { kind: "artist", artist: "Artist 2", title: null, uri: null });
  assert.deepEqual(playedOften(db, HER, now), [], "the block list holds");
});
