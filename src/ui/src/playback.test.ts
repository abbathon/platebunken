/**
 * What his page believes is playing, against what Music Assistant says (playback.ts).
 *
 *   node --test src/ui/src/playback.test.ts
 *
 * Each test is a thing that went wrong on the kiosk, from the review of 2026-12-03: the page
 * only knew what had been pressed on it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { levelFor } from "../../server/speaker.ts";
import {
  albumOf, blocksFor, clampCursor, nextRow, playIntent, previousRow, reconcile, trackOf,
  type Belief, type PosLike,
} from "./playback.ts";

const album = (id: string, n = 3) => ({
  uri: `qobuz://album/${id}`,
  tracks: Array.from({ length: n }, (_, i) => ({ n: i + 1, uri: `qobuz://track/${id}${i + 1}` })),
});
const A = album("a"), B = album("b");
const CRATE = [A, null, B];
const pos = (over: Partial<PosLike> = {}): PosLike => ({
  albumUri: A.uri, trackUri: "qobuz://track/a2", trackNumber: 2, discNumber: 1,
  elapsedSec: 10, durationSec: 200, playing: true, queueIndex: 1, queueItems: 3, ...over,
});
const idle: Belief<typeof A> = { now: null, playing: false, misses: 0 };
const on = (a = A, track = 1, playing = true): Belief<typeof A> => ({ now: { album: a, track }, playing, misses: 0 });

/* ── 1. the page knows what is on, whoever started it ─────────────────── */

test("sound it did not start is adopted when the record is in his crate", () => {
  // After a Chromium restart, an /admin reload, his alarm, or a parent starting a record.
  const v = reconcile(idle, pos(), CRATE, true);
  assert.deepEqual(v.now, { album: A, track: 2 });
  assert.equal(v.playing, true);
  assert.equal(v.ended, false);
});

test("a paused record is adopted as paused", () => {
  const v = reconcile(idle, pos({ playing: false }), CRATE, true);
  assert.equal(v.now?.album, A);
  assert.equal(v.playing, false);
});

test("something that is not in his crate is never shown, and what he saw before goes", () => {
  const foreign = pos({ albumUri: "qobuz://album/zzz", trackUri: "qobuz://track/zzz1" });
  assert.equal(reconcile(idle, foreign, CRATE, true).now, null);
  // Two polls before his own record is taken down: one odd answer is not the truth yet.
  const first = reconcile(on(A, 1), foreign, CRATE, true);
  assert.deepEqual(first.now, { album: A, track: 1 });
  const second = reconcile(first, foreign, CRATE, true);
  assert.equal(second.now, null);
  assert.equal(second.playing, false);
  assert.equal(second.ended, false, "not the end of his record: the screen stays where it is");
});

test("another record from his crate takes over from the one he pressed", () => {
  const v = reconcile(on(A, 1), pos({ albumUri: B.uri, trackUri: "qobuz://track/b3", trackNumber: 3 }), CRATE, true);
  assert.deepEqual(v.now, { album: B, track: 3 });
});

test("MA 2.10 names the provider instance in its uris; it is still his record", () => {
  const v = reconcile(idle, pos({ albumUri: "qobuz--x1y2://album/a", trackUri: "qobuz--x1y2://track/a3", trackNumber: 3 }), CRATE, true);
  assert.deepEqual(v.now, { album: A, track: 3 });
});

test("a record is found by one of its tracks when the album uri is of another kind", () => {
  assert.equal(albumOf(CRATE, pos({ albumUri: "library://album/12", trackUri: "qobuz://track/b2" })), B);
  assert.equal(albumOf(CRATE, pos({ albumUri: null, trackUri: null })), null);
});

test("an item MA has not resolved yet (no uris) changes nothing", () => {
  const v = reconcile(on(A, 2), pos({ albumUri: null, trackUri: null, trackNumber: null }), CRATE, true);
  assert.deepEqual(v.now, { album: A, track: 2 });
  assert.equal(v.misses, 0);
});

test("right after his own press, a poll that may be older than the press overrules nothing", () => {
  const b = on(B, 1);
  assert.deepEqual(reconcile(b, pos(), CRATE, false), { ...b, ended: false });
  assert.deepEqual(reconcile(b, null, CRATE, false), { ...b, ended: false });
});

/* ── 2. a record that ends by itself ends on screen ───────────────────── */

test("nothing playing for two polls, while the page thinks it sounds, is the end of the record", () => {
  const first = reconcile(on(A, 3), null, CRATE, true);
  assert.equal(first.ended, false, "one empty answer is not the end");
  assert.deepEqual(first.now, { album: A, track: 3 });
  const second = reconcile(first, null, CRATE, true);
  assert.equal(second.ended, true);
  assert.equal(second.now, null);
  assert.equal(second.playing, false);
});

test("an answer in between starts the count again", () => {
  let b = reconcile(on(A, 3), null, CRATE, true);
  b = reconcile(b, pos({ trackUri: "qobuz://track/a3", trackNumber: 3 }), CRATE, true);
  b = reconcile(b, null, CRATE, true);
  assert.equal(b.ended, false);
});

test("a record he paused stays paused on screen when MA lets go of it", () => {
  // MA stops a queue that has been paused for 30 s; the position is then null for good.
  let b: Belief<typeof A> = on(A, 2, false);
  for (let i = 0; i < 5; i++) {
    const v = reconcile(b, null, CRATE, true);
    assert.equal(v.ended, false);
    b = v;
  }
  assert.deepEqual(b.now, { album: A, track: 2 });
});

test("nothing believed and nothing playing stays nothing", () => {
  assert.deepEqual(reconcile(idle, null, CRATE, true), { ...idle, ended: false });
});

/* ── 4. which row is playing: by uri, and aware of discs ──────────────── */

test("the playing row is found by the track's uri", () => {
  assert.equal(trackOf(A, pos({ trackUri: "qobuz://track/a3", trackNumber: 1 })), 3);
});

test("disc 2's first track is not row 1: a track that is not on his list lights no row", () => {
  // The list keeps the first of each track number, so it is disc 1; MA's queue has both discs.
  assert.equal(trackOf(A, pos({ trackUri: "qobuz://track/a17", trackNumber: 1, discNumber: 2 })), 0);
  const v = reconcile(on(A, 3), pos({ trackUri: "qobuz://track/a17", trackNumber: 1, discNumber: 2 }), CRATE, true);
  assert.deepEqual(v.now, { album: A, track: 0 }, "still his record, still playing, no row lit");
  assert.equal(v.playing, true);
});

test("a list with no uris falls back to the number, on the first disc only", () => {
  const bare = { uri: A.uri, tracks: [{ n: 1, uri: null }, { n: 2, uri: null }] };
  assert.equal(trackOf(bare, pos({ trackUri: "qobuz://track/x", trackNumber: 2, discNumber: 1 })), 2);
  assert.equal(trackOf(bare, pos({ trackUri: "qobuz://track/x", trackNumber: 2, discNumber: null })), 2);
  assert.equal(trackOf(bare, pos({ trackUri: "qobuz://track/x", trackNumber: 2, discNumber: 2 })), 0);
  assert.equal(trackOf(bare, pos({ trackUri: "qobuz://track/x", trackNumber: 9 })), 0);
});

test("a queue of library tracks against a list of provider uris falls back to the number too", () => {
  assert.equal(trackOf(A, pos({ trackUri: "library://track/501", trackNumber: 2, discNumber: 1 })), 2);
});

test("forward moves the light to the next row on his list, and guesses nothing at its end", () => {
  assert.equal(nextRow(A, 1), 2);
  assert.equal(nextRow(A, 3), null, "the last listed row: only MA's queue knows if there is more");
  assert.equal(nextRow(A, 0), null, "a track that is not on the list");
  const gaps = { uri: "x", tracks: [{ n: 1, uri: null }, { n: 2, uri: null }, { n: 4, uri: null }] };
  assert.equal(nextRow(gaps, 2), 4);
});

test("back restarts the track once it is five seconds in, as MA does, and steps back before that", () => {
  // player_queues `previous`: "restart current track if elapsed > 5s, otherwise go to previous".
  assert.equal(previousRow(A, 2, 3), 1);
  assert.equal(previousRow(A, 2, 30), 2);
  assert.equal(previousRow(A, 1, 1), 1, "back at track 1 is a non-event");
  assert.equal(previousRow(A, 2, null), 2, "elapsed unknown: no guess, the next poll says");
  assert.equal(previousRow(A, 0, 1), 0);
});

/* ── 3. Play in a sleeve ──────────────────────────────────────────────── */

test("Play resumes only the record he paused, and only if that is what the speaker last had", () => {
  const paused = on(A, 2, false);
  assert.equal(playIntent(A, paused, pos({ playing: false })), "resume");
  assert.equal(playIntent(B, paused, pos({ playing: false })), "start", "another sleeve: start that one");
  assert.equal(playIntent(A, paused, pos({ albumUri: B.uri, trackUri: "qobuz://track/b1" })), "start", "the speaker moved on");
  assert.equal(playIntent(A, paused, null), "start", "never seen on the speaker");
  assert.equal(playIntent(A, idle, pos()), "start");
  assert.equal(playIntent(A, on(A, 2, true), pos()), "start");
});

/* ── 6. the volume blocks show what the room does ─────────────────────── */

test("blocks are the inverse of the level the server sets, at every ceiling a room can have", () => {
  for (let ceiling = 7; ceiling <= 100; ceiling++) {
    for (let step = 0; step <= 7; step++) {
      assert.equal(blocksFor(levelFor(step, 7, ceiling)!, ceiling, 7), step, `ceiling ${ceiling}, step ${step}`);
    }
  }
});

test("a level above the ceiling is full blocks, never more; nonsense is no blocks at all", () => {
  assert.equal(blocksFor(80, 40, 7), 7);
  assert.equal(blocksFor(-3, 40, 7), 0);
  assert.equal(blocksFor(20, 0, 7), 0);
  assert.equal(blocksFor(Number.NaN, 40, 7), 0);
});

/* ── 9. the cursor and a crate that shrank ────────────────────────────── */

test("the cursor never sits past the end of the crate", () => {
  assert.equal(clampCursor(12, 10), 9);
  assert.equal(clampCursor(3, 10), 3);
  assert.equal(clampCursor(-1, 10), 0);
  assert.equal(clampCursor(4, 0), 0);
});
