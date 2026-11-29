/**
 * Whose listen it was, and which ListenBrainz account it goes to (listenRouter.ts, plan §5.8).
 *
 * The thing being defended: her listens are never submitted with his token or counted as his,
 * and the other way round. Two queues, two tokens, a fake fetch that records the Authorization
 * header of every call, and a sink that records which profile each listen was stored under.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createListenRouter } from "./listenRouter.ts";
import type { Listen } from "../ma/listens.ts";
import type { PlayerQueue, QueueItem } from "../ma/types.ts";

const HIS_Q = "player-his", HER_Q = "player-hers";
const KID = "child_a", SIS = "child_b";

function item(n: number): QueueItem {
  return {
    queue_item_id: `item-${n}`,
    name: `Artist - Track ${n}`,
    duration: 200,
    index: n - 1,
    media_item: {
      item_id: `t${n}`, uri: `qobuz://track/${n}`, name: `Track ${n}`, track_number: n,
      album: { item_id: "a1", name: "Album", uri: "qobuz://album/a1" },
      artists: [{ item_id: "ar1", name: "Artist" }],
      metadata: {},
    },
  };
}

function queue(queueId: string, current: QueueItem | null): PlayerQueue {
  return {
    queue_id: queueId, display_name: "ROOM", active: true, available: true, items: 10,
    state: current ? "playing" : "idle", current_index: current?.index ?? null, index_in_buffer: null,
    elapsed_time: 0, elapsed_time_last_updated: 0, current_item: current, next_item: null,
    flow_mode: false, shuffle_enabled: false, repeat_mode: "off",
  };
}

function harness(owners: Record<string, string | null>, tokens: Record<string, string>) {
  let clock = 1_000_000;
  const calls: { auth: string; url: string }[] = [];
  const stored: [string, Listen][] = [];
  const fetchImpl = (async (url: unknown, init: { headers: Record<string, string> }) => {
    calls.push({ auth: init.headers.Authorization!, url: String(url) });
    return { ok: true, status: 200, headers: { get: () => null } } as unknown as Response;
  }) as unknown as typeof fetch;
  const router = createListenRouter({
    profileOf: (q) => owners[q] ?? null,
    tokenFor: (p) => tokens[p] ?? "",
    onListen: (p, l) => stored.push([p, l]),
    scrobble: { fetchImpl, sleep: async () => {}, now: () => clock, onLog: () => {} },
    now: () => clock,
  });
  /** Play track n on a queue for `sec` seconds, then stop it. */
  const playOn = (q: string, n: number, sec = 150) => {
    router.observe(queue(q, item(n)));
    clock += sec * 1000;
    router.observe(queue(q, null));
  };
  return { router, calls, stored, playOn, owners, tick: (ms: number) => { clock += ms; } };
}

test("his listen goes to his store row and his token; hers to hers; never crossed", async () => {
  const h = harness({ [HIS_Q]: KID, [HER_Q]: SIS }, { [KID]: "his-token", [SIS]: "her-token" });
  h.playOn(HIS_Q, 1);
  h.playOn(HER_Q, 2);
  h.playOn(HIS_Q, 3);
  await h.router.settle();

  assert.deepEqual(h.stored.map(([p, l]) => [p, l.trackNumber]), [[KID, 1], [SIS, 2], [KID, 3]]);
  assert.deepEqual(h.calls.map((c) => c.auth), ["Token his-token", "Token her-token", "Token his-token"]);
  // Nothing anywhere else: one submit-listens call per completed listen, no feedback endpoint.
  assert.ok(h.calls.every((c) => c.url.endsWith("/1/submit-listens")), "no loved feedback, for either");
});

test("interleaved in time, the two rooms still keep their own listens", async () => {
  const h = harness({ [HIS_Q]: KID, [HER_Q]: SIS }, { [KID]: "his-token", [SIS]: "her-token" });
  h.router.observe(queue(HIS_Q, item(1)));
  h.router.observe(queue(HER_Q, item(2)));
  h.tick(150_000);
  h.router.observe(queue(HER_Q, item(4)));   // her track 2 ends, 4 starts
  h.router.observe(queue(HIS_Q, null));      // his track 1 ends
  h.tick(150_000);
  h.router.flush();                          // her track 4, at shutdown
  await h.router.settle();
  assert.deepEqual(h.stored.map(([p, l]) => [p, l.trackNumber]).sort(), [[KID, 1], [SIS, 2], [SIS, 4]]);
  const auths = h.calls.map((c) => c.auth);
  assert.equal(auths.filter((a) => a === "Token his-token").length, 1);
  assert.equal(auths.filter((a) => a === "Token her-token").length, 2);
});

test("an empty token means nothing is submitted for her, silently, and she is still counted as hers", async () => {
  const h = harness({ [HIS_Q]: KID, [HER_Q]: SIS }, { [KID]: "his-token" });
  h.playOn(HER_Q, 2);
  h.playOn(HIS_Q, 1);
  await h.router.settle();
  assert.deepEqual(h.calls.map((c) => c.auth), ["Token his-token"], "her listen did NOT fall back to his token");
  assert.deepEqual(h.stored.map(([p]) => p), [SIS, KID]);
  assert.equal(h.router.status(SIS).enabled, false);
  assert.equal(h.router.status(KID).enabled, true);
});

test("and the other way: with no token of his, his listens never go out on hers", async () => {
  const h = harness({ [HIS_Q]: KID, [HER_Q]: SIS }, { [SIS]: "her-token" });
  h.playOn(HIS_Q, 1);
  await h.router.settle();
  assert.deepEqual(h.calls, []);
  assert.deepEqual(h.stored.map(([p]) => p), [KID]);
});

test("a queue nobody owns is not tracked at all", async () => {
  const h = harness({ [HIS_Q]: KID }, { [KID]: "his-token" });
  h.playOn("player-living-room", 1);
  h.router.expectDeliberate("player-living-room");
  await h.router.settle();
  assert.deepEqual(h.stored, []);
  assert.deepEqual(h.calls, []);
});

test("a speaker that changes hands closes the open listen as the old owner's, and the next is the new owner's", async () => {
  const h = harness({ [HIS_Q]: KID }, { [KID]: "his-token", [SIS]: "her-token" });
  h.router.observe(queue(HIS_Q, item(1)));
  h.tick(150_000);
  // The parent moves him to another speaker and gives this one to her.
  h.owners[HIS_Q] = SIS;
  h.router.reassign();
  assert.deepEqual(h.stored.map(([p, l]) => [p, l.trackNumber]), [[KID, 1]], "closed at once, as his");
  // The same queue event arriving again is her first track now, not a continuation of his.
  h.router.observe(queue(HIS_Q, item(1)));
  h.tick(150_000);
  h.router.observe(queue(HIS_Q, null));
  await h.router.settle();
  assert.deepEqual(h.stored.map(([p]) => p), [KID, SIS]);
  assert.deepEqual(h.calls.map((c) => c.auth), ["Token his-token", "Token her-token"]);
});

test("a deliberate play is armed on the queue it was issued to, not on the other room's", () => {
  const h = harness({ [HIS_Q]: KID, [HER_Q]: SIS }, {});
  h.router.expectDeliberate(HER_Q);
  h.playOn(HIS_Q, 1);
  h.playOn(HER_Q, 2);
  assert.deepEqual(h.stored.map(([p, l]) => [p, l.deliberate]), [[KID, false], [SIS, true]]);
});
