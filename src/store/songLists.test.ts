/** Her own lists of songs (songLists.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { ensureProfile, setTracks, upsertAlbum, withdraw } from "./crate.ts";
import { block } from "./blocks.ts";
import { createProfile, pin } from "./profiles.ts";
import { MAX_LISTS, MAX_SONGS, createList, listUris, putSong, removeList, renameList, songLists, songUp } from "./songLists.ts";

const KID = "child_a", SIS = "child_b", uri = (n: number) => `qobuz://album/${n}`;
/** Her wall with records 1..n, five songs on each; the fifth has no name in Music Assistant. */
function wall(n = 3, songs = 5) {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  for (let i = 1; i <= n; i++) {
    upsertAlbum(db, { uri: uri(i), provider: "qobuz", itemId: String(i), artist: `Artist ${i}`, title: `Album ${i}`, explicit: false, coverProxyId: "c" });
    setTracks(db, uri(i), Array.from({ length: songs }, (_, k) => ({ n: k + 1, title: `Song ${i}.${k + 1}`, ...(k === 4 ? {} : { uri: `qobuz://track/${i}0${k + 1}` }) })));
    assert.equal(pin(db, SIS, uri(i)).ok, true);
  }
  return db;
}
const make = (db: ReturnType<typeof wall>, name = "Dans") => { const r = createList(db, SIS, name); assert.ok(r.ok); return (r as { id: number }).id; };
const names = (db: ReturnType<typeof wall>, i = 0) => songLists(db, SIS)[i]!.songs.map((s) => s.title);

test("a song goes in last, once, and out again; the lists are hers alone", () => {
  const db = wall(), id = make(db);
  for (const [a, n] of [[2, 1], [1, 3], [2, 1]] as const) assert.equal(putSong(db, SIS, id, { album: uri(a), n }, true), true);
  assert.deepEqual(names(db), ["Song 2.1", "Song 1.3"]);
  assert.deepEqual(songLists(db, SIS)[0]!.songs[1], { album: uri(1), n: 3, title: "Song 1.3", artist: "Artist 1" });
  assert.equal(putSong(db, SIS, id, { album: uri(2), n: 1 }, false), true);
  assert.deepEqual(names(db), ["Song 1.3"]);
  assert.deepEqual(songLists(db, KID), []);
});

test("only songs of records on her wall; a record taken down takes its songs out of sight, and brings them back", () => {
  const db = wall(), id = make(db);
  for (const bad of [{ album: uri(9), n: 1 }, { album: uri(1), n: 99 }, { album: uri(1) }, null, "x"]) assert.equal(putSong(db, SIS, id, bad, true), false);
  for (const a of [1, 2, 3]) putSong(db, SIS, id, { album: uri(a), n: 1 }, true);
  withdraw(db, SIS, uri(2));
  assert.deepEqual(names(db), ["Song 1.1", "Song 3.1"]);
  assert.deepEqual(listUris(db, SIS, id), ["qobuz://track/101", "qobuz://track/301"]);
  assert.equal(songUp(db, SIS, id, { album: uri(3), n: 1 }), true, "up past the one out of sight");
  assert.deepEqual(names(db), ["Song 3.1", "Song 1.1"]);
  pin(db, SIS, uri(2));
  assert.deepEqual(names(db), ["Song 3.1", "Song 1.1", "Song 2.1"]);
  block(db, { kind: "artist", artist: "Artist 1", title: null, uri: null });
  assert.deepEqual(names(db), ["Song 3.1", "Song 2.1"], "a blocked record's songs are gone from it");
});

test("it plays from the song she pressed, and passes over one Music Assistant has no name for", () => {
  const db = wall(), id = make(db);
  for (const n of [1, 5, 2, 3]) putSong(db, SIS, id, { album: uri(1), n }, true);
  assert.deepEqual(listUris(db, SIS, id), ["qobuz://track/101", "qobuz://track/102", "qobuz://track/103"]);
  assert.deepEqual(listUris(db, SIS, id, { album: uri(1), n: 2 }), ["qobuz://track/102", "qobuz://track/103"]);
  assert.deepEqual(listUris(db, SIS, 99), []);
  assert.deepEqual(listUris(db, KID, id), []);
});

test("names as on her shelves, and room for so many lists and songs", () => {
  const db = wall(2, 40), id = make(db);
  assert.deepEqual(createList(db, SIS, "<b>"), { ok: false, error: "name" });
  assert.equal(renameList(db, SIS, id, "Til bilturen"), true);
  assert.equal(renameList(db, SIS, id, " "), false);
  assert.equal(songLists(db, SIS)[0]!.name, "Til bilturen");
  for (let k = 0; k < 80; k++) putSong(db, SIS, id, { album: uri(1 + (k % 2)), n: 1 + (k >> 1) }, true);
  assert.equal(names(db).length, MAX_SONGS);
  assert.equal(putSong(db, SIS, id, { album: uri(1), n: 40 }, true), false);
  for (let k = 1; k < MAX_LISTS; k++) make(db, `Liste ${k}`);
  assert.deepEqual(createList(db, SIS, "En til"), { ok: false, error: "full" });
  assert.equal(removeList(db, SIS, id), true);
  assert.equal(removeList(db, SIS, id), false);
  assert.equal(songLists(db, SIS).length, MAX_LISTS - 1);
});
