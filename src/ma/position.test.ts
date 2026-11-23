/**
 * The playing row's progress bar.
 *
 *   node --test src/ma/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { positionOf } from "./position.ts";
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
