/**
 * Her listening shelves against a fake Music Assistant (listenShelves.ts), which home a profile
 * gets (home.ts), and what her now-playing bar reads from a queue (nowPlaying.ts).
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createShelfCache, nextEpisode, resolveShelves, shelfUris } from "./listenShelves.ts";
import { homeFor } from "./home.ts";
import { PARKED_SEC, nowFrom } from "./nowPlaying.ts";
import type { PlayerQueue } from "../ma/types.ts";

const ep = (id: string, extra: Record<string, unknown> = {}) =>
  ({ item_id: id, provider: "podcastfeed", uri: `podcastfeed://podcast_episode/${id}`, name: id, ...extra });

test("the next episode is the one in progress, else the first unfinished, else none", () => {
  assert.equal(nextEpisode([ep("a"), ep("b", { resume_position_ms: 5000 })])?.item_id, "b");
  assert.equal(nextEpisode([ep("a", { fully_played: true }), ep("b")])?.item_id, "b");
  assert.equal(nextEpisode([ep("a", { fully_played: true, resume_position_ms: 9000 })]), null, "finished beats a stale resume");
  assert.equal(nextEpisode([]), null);
});

test("no MA: every shelf is empty and nothing throws", async () => {
  assert.deepEqual(await resolveShelves(null, { radio: ["library://radio/1"], podcast: [], audiobook: [] }),
    { radio: [], podcast: [], audiobook: [] });
});

test("an MA that fails every call costs the items, never the shelf call", async () => {
  const broken = { command: async () => { throw new Error("down"); } };
  const out = await resolveShelves(broken, { radio: ["library://radio/1"], podcast: ["library://podcast/2"], audiobook: [] });
  assert.deepEqual(out, { radio: [], podcast: [], audiobook: [] });
});

test("a podcast whose episodes cannot be listed is still on the shelf, played from the feed", async () => {
  const ma = {
    async command(cmd: string) {
      if (cmd === "music/item_by_uri") return { item_id: "2", provider: "podcastfeed", uri: "library://podcast/2", name: "Pod" };
      throw new Error("no such command");
    },
  };
  const out = await resolveShelves(ma as never, { radio: [], podcast: ["library://podcast/2"], audiobook: [] });
  assert.equal(out.podcast[0].uri, "library://podcast/2");
  assert.equal(out.podcast[0].episode, null);
});

test("shelf uris: what was chosen, plus the episodes last offered", () => {
  const s = shelfUris({ radio: ["library://radio/1"], podcast: ["library://podcast/2"], audiobook: [] }, {
    radio: [], audiobook: [],
    podcast: [{ uri: "x://podcast_episode/9", kind: "podcast", title: "", sub: "", episode: "", position: 0, duration: null, cover: null }],
  });
  assert.deepEqual([...s].sort(), ["library://podcast/2", "library://radio/1", "x://podcast_episode/9"]);
});

test("the cache asks MA once a minute per profile, and again when the choice changes", async () => {
  let calls = 0, now = 0;
  const ma = { command: async () => { calls++; return { item_id: "1", provider: "p", uri: "library://radio/1", name: "R" }; } };
  const cache = createShelfCache(60_000, () => now);
  const chosen = { radio: ["library://radio/1"], podcast: [], audiobook: [] };
  await cache.get("p", ma as never, chosen);
  await cache.get("p", ma as never, chosen);
  assert.equal(calls, 1);
  now = 61_000;
  await cache.get("p", ma as never, chosen);
  assert.equal(calls, 2);
  await cache.get("p", ma as never, { ...chosen, radio: [] });
  assert.equal(calls, 2, "an empty choice asks nothing");
});

test("Veggen only for the open gate with both switches on", () => {
  assert.equal(homeFor({ gate: "open-with-review", text: true, search: true }), "veggen");
  assert.equal(homeFor({ gate: "open-with-review", text: true, search: false }), "crate");
  assert.equal(homeFor({ gate: "open-with-review", text: false, search: true }), "crate");
  assert.equal(homeFor({ gate: "approval", text: true, search: true }), "crate");
  assert.equal(homeFor(null), "crate");
});

const queue = (over: Partial<PlayerQueue>): PlayerQueue => ({
  queue_id: "q", display_name: "", active: true, available: true, items: 1, state: "playing",
  current_index: 0, index_in_buffer: 0, elapsed_time: 10, elapsed_time_last_updated: 1000,
  current_item: { queue_item_id: "i", name: "Live", media_item: null },
  next_item: null, flow_mode: false, shuffle_enabled: false, repeat_mode: "off", ...over,
});

test("now playing: a playing snapshot advances with the clock; nothing on is idle", () => {
  const n = nowFrom(queue({}), 1005);
  assert.equal(n.state, "playing");
  assert.equal(n.elapsed, 15);
  assert.equal(n.title, "Live");
  assert.equal(n.duration, null, "a station has no length");
  assert.equal(nowFrom(queue({ current_item: null }), 1005).state, "idle");
  assert.equal(nowFrom(null, 0).state, "idle");
});

test("now playing: a song Music Assistant stopped after a long pause is still paused, until it is old or it ended", () => {
  const parked = nowFrom(queue({ state: "idle" }), 1000 + 3600);
  assert.equal(parked.state, "paused", "play carries it on, so the page must offer it");
  assert.equal(parked.title, "Live");
  assert.equal(parked.elapsed, 10, "and its clock stands");
  assert.equal(nowFrom(queue({ state: "idle", ended: true }), 1005).state, "idle", "played to its end is over");
  assert.equal(nowFrom(queue({ state: "idle" }), 1000 + PARKED_SEC + 1).state, "idle", "yesterday's is not a pause");
});
