/**
 * The playing row's progress bar.
 *
 *   node --test src/ma/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { atQueueEnd, positionOf, queueHolds, sameUri } from "./position.ts";
import type { PlayerQueue } from "./types.ts";

const queue = (over: Partial<PlayerQueue> = {}): PlayerQueue => ({
  queue_id: "p1", display_name: "p1", active: true, available: true, items: 10,
  state: "playing", current_index: 2, index_in_buffer: 2,
  elapsed_time: 30, elapsed_time_last_updated: 1000,
  current_item: {
    queue_item_id: "q3", name: "A - B", duration: 200,
    media_item: {
      item_id: "t3", uri: "qobuz://track/3", name: "B", track_number: 3, duration: 199,
      album: { item_id: "a1", name: "Album", uri: "qobuz://album/a1" }, metadata: {},
    },
  },
  next_item: null, flow_mode: false, shuffle_enabled: false, repeat_mode: "off",
  ...over,
} as PlayerQueue);

test("while playing, the snapshot is projected forward to now", () => {
  const p = positionOf(queue(), 1012)!;
  assert.equal(p.elapsedSec, 42);
  assert.equal(p.durationSec, 200);
  assert.equal(p.trackNumber, 3);
  assert.equal(p.albumUri, "qobuz://album/a1");
  assert.equal(p.playing, true);
});

test("paused holds still, however long ago the stamp was", () => {
  const p = positionOf(queue({ state: "paused" }), 5000)!;
  assert.equal(p.elapsedSec, 30);
  assert.equal(p.playing, false);
});

test("never past the end, never before the start", () => {
  assert.equal(positionOf(queue(), 99_999)!.elapsedSec, 200);
  assert.equal(positionOf(queue({ elapsed_time: -5 }), 1000)!.elapsedSec, 0);
});

test("the queue's duration wins over the catalogue's, which is only the fallback", () => {
  const q = queue();
  q.current_item!.duration = null;
  assert.equal(positionOf(q, 1000)!.durationSec, 199);
});

test("nothing honest to draw is null: idle, empty, or no length to fill towards", () => {
  assert.equal(positionOf(queue({ state: "idle" }), 1000), null);
  assert.equal(positionOf(queue({ current_item: null }), 1000), null);
  assert.equal(positionOf(null, 1000), null);
  const q = queue();
  q.current_item!.duration = 0;
  q.current_item!.media_item!.duration = undefined;
  assert.equal(positionOf(q, 1000), null);
});

/* ── what the page needs to stop guessing (2026-12-03 review) ─────────── */

test("the position says where in MA's queue it is, and which disc the track is on", () => {
  const q = queue({ current_index: 9, items: 10 });
  q.current_item!.media_item!.disc_number = 2;
  const p = positionOf(q, 1000)!;
  assert.equal(p.queueIndex, 9);
  assert.equal(p.queueItems, 10);
  assert.equal(p.discNumber, 2);
  // MA writes 0 for "no disc known": that is not disc zero.
  q.current_item!.media_item!.disc_number = 0;
  assert.equal(positionOf(q, 1000)!.discNumber, null);
});

test("a queue MA marks as ended is nothing, even if a state lingers", () => {
  assert.equal(positionOf(queue({ state: "paused", ended: true }), 1000), null);
});

test("the end of the queue: the last item, with no repeat, is where next does nothing", () => {
  assert.equal(atQueueEnd(queue({ current_index: 9, items: 10 })), true);
  assert.equal(atQueueEnd(queue({ current_index: 8, items: 10 })), false);
  assert.equal(atQueueEnd(queue({ current_index: 9, items: 10, repeat_mode: "all" })), false);
  assert.equal(atQueueEnd(queue({ current_index: 9, items: 10, repeat_mode: "one" })), false);
  // Nothing known is not "the end": the command is then sent as before.
  assert.equal(atQueueEnd(queue({ current_index: null })), false);
  assert.equal(atQueueEnd(undefined), false);
});

test("uris are the same item whether MA names the provider or its instance (2.10)", () => {
  assert.equal(sameUri("qobuz://track/7", "qobuz--abc123://track/7"), true);
  assert.equal(sameUri("qobuz--abc123://album/7", "qobuz://album/7"), true);
  assert.equal(sameUri("qobuz://track/7", "qobuz://track/8"), false);
  assert.equal(sameUri("qobuz://track/7", "qobuz://album/7"), false);
  assert.equal(sameUri("qobuz://track/7", "library://track/7"), false);
  assert.equal(sameUri(null, "qobuz://track/7"), false);
  assert.equal(sameUri(null, null), false);
});

test("a queue holds a record when it is parked on it: paused, or stopped by MA after a long pause", () => {
  const album = "qobuz://album/a1";
  assert.equal(queueHolds(queue({ state: "paused" }), album, []), true);
  // MA stops a queue that has been paused for 30 s; the item stays, and play resumes it.
  assert.equal(queueHolds(queue({ state: "idle" }), album, []), true);
  assert.equal(queueHolds(queue({ state: "playing" }), album, []), true);
  assert.equal(queueHolds(queue({ state: "paused" }), "qobuz://album/other", []), false);
  // Played to its end: MA would start it over from the first track, which is not a resume.
  assert.equal(queueHolds(queue({ state: "idle", ended: true }), album, []), false);
  assert.equal(queueHolds(queue({ state: "idle", current_item: null }), album, []), false);
  assert.equal(queueHolds(undefined, album, []), false);
});

test("a queue holds a record by one of its tracks when the album uri is of another kind", () => {
  const q = queue({ state: "paused" });
  q.current_item!.media_item!.album = { item_id: "9", name: "Album", uri: "library://album/9" };
  assert.equal(queueHolds(q, "qobuz://album/a1", ["qobuz://track/1", "qobuz://track/3"]), true);
  assert.equal(queueHolds(q, "qobuz://album/a1", ["qobuz://track/1"]), false);
});
