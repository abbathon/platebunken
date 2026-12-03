/**
 * His four buttons, as commands (transport.ts).
 *
 *   node --test src/server/transport.test.ts
 *
 * A fake Music Assistant that records what it is sent. What MA does with each command was
 * read from its source (2.9.9, 2.10.0 and 2.10.15, controllers/player_queues): `next` on the
 * last item returns without doing anything, so the sound carries on.
 */
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { MaTimeout } from "../ma/client.ts";
import type { PlayerQueue } from "../ma/types.ts";
import { SKIPPED } from "./latestWins.ts";
import { createTransport, type TransportMa } from "./transport.ts";

const queue = (over: Partial<PlayerQueue> = {}) => ({
  queue_id: "p1", items: 3, current_index: 0, state: "playing", repeat_mode: "off", current_item: null, ...over,
} as PlayerQueue);

function fake(q: PlayerQueue | undefined = queue()) {
  const sent: string[] = [];
  const answer = new Map<string, () => Promise<unknown>>();
  const cmd = (name: string) => async (id: string) => { sent.push(`${name} ${id}`); return answer.get(name)?.(); };
  const ma: TransportMa = {
    queue: () => q,
    pause: cmd("pause"), play: cmd("play"), stop: cmd("stop"), next: cmd("next"), previous: cmd("previous"),
  };
  return { sent, answer, transport: createTransport(async () => ma) };
}

test("pause and play are their own commands, never a toggle", async () => {
  const f = fake();
  await f.transport.pause("p1");
  await f.transport.pause("p1");
  await f.transport.resume("p1");
  assert.deepEqual(f.sent, ["pause p1", "pause p1", "play p1"]);
});

test("next in the middle of the record is next, and says the record goes on", async () => {
  const f = fake(queue({ current_index: 1, items: 3 }));
  assert.deepEqual(await f.transport.next("p1", { stopAtEnd: true }), { ended: false });
  assert.deepEqual(f.sent, ["next p1"]);
});

test("next on the last track stops the speaker: MA's own next would do nothing there", async () => {
  const f = fake(queue({ current_index: 2, items: 3 }));
  assert.deepEqual(await f.transport.next("p1", { stopAtEnd: true }), { ended: true });
  assert.deepEqual(f.sent, ["stop p1"]);
});

test("a caller that did not ask for the stop gets MA's next as before (her wall on a station)", async () => {
  const f = fake(queue({ current_index: 0, items: 1 }));
  assert.deepEqual(await f.transport.next("p1"), { ended: false });
  assert.deepEqual(f.sent, ["next p1"]);
});

test("next with no queue known is sent as it was", async () => {
  const f = fake(undefined);
  assert.deepEqual(await f.transport.next("p1", { stopAtEnd: true }), { ended: false });
  assert.deepEqual(f.sent, ["next p1"]);
});

test("previous is asked of MA", async () => {
  const f = fake();
  await f.transport.previous("p1");
  assert.deepEqual(f.sent, ["previous p1"]);
});

test("taps while MA hangs do not pile up: one in MA, and only the newest of the rest", async () => {
  const f = fake(queue({ current_index: 0, items: 9 }));
  let release!: () => void;
  f.answer.set("pause", () => new Promise<void>((r) => { release = r; }));
  const first = f.transport.pause("p1");
  await new Promise((r) => setImmediate(r));
  const taps = [f.transport.next("p1"), f.transport.next("p1"), f.transport.previous("p1"), f.transport.next("p1")];
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(f.sent, ["pause p1"], "nothing is sent on top of the command MA is holding");
  release();
  await first;
  const results = await Promise.all(taps);
  assert.deepEqual(results.slice(0, 3), [SKIPPED, SKIPPED, SKIPPED]);
  assert.deepEqual(results[3], { ended: false });
  assert.deepEqual(f.sent, ["pause p1", "next p1"]);
});

test("a command MA did not answer in time holds the lane until MA is done with it", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const f = fake();
    f.answer.set("pause", () => Promise.reject(new MaTimeout("Timed out: pause", new Promise((r) => setTimeout(r, 30_000)))));
    const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };
    const paused = f.transport.pause("p1").catch((e: unknown) => e);
    await settle();
    const next = f.transport.next("p1");
    await settle();
    assert.deepEqual(f.sent, ["pause p1"], "MA still has the pause");
    mock.timers.tick(30_000);
    await settle();
    assert.ok((await paused) instanceof MaTimeout, "the tap itself still fails as a timeout");
    await next;
    assert.deepEqual(f.sent, ["pause p1", "next p1"]);
  } finally {
    mock.timers.reset();
  }
});
