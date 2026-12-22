/**
 * An answer nobody reads is let go of (drop.ts). Unread, each one keeps a file open in Chromium,
 * and the once-a-minute polls of a feature that is switched off killed the page in hours.
 *
 *   node --test src/ui/src/drop.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { drop } from "./drop.ts";
import { refreshArcade } from "./games/room.ts";
import { stateSaver } from "./studio/keep.ts";
import { markWatched, refreshVideos } from "./videoRoom.ts";

/** Answers every fetch with `status`, and says how many of the bodies were cancelled. */
async function cancelled(status: number, run: () => unknown): Promise<{ asked: number; cancelled: number }> {
  const was = globalThis.fetch, n = { asked: 0, cancelled: 0 };
  globalThis.fetch = async () => {
    n.asked++;
    return new Response(new ReadableStream({ cancel() { n.cancelled++; } }), { status });
  };
  try {
    await run();
    await new Promise((r) => setTimeout(r, 20));
  } finally { globalThis.fetch = was; }
  return n;
}

for (const status of [404, 502]) {
  test(`the polls let go of a ${status}`, async () => {
    assert.deepEqual(await cancelled(status, refreshVideos), { asked: 1, cancelled: 1 });
    assert.deepEqual(await cancelled(status, refreshArcade), { asked: 1, cancelled: 1 });
  });
}

test("a report whose answer is not read lets go of a 200 too", async () => {
  assert.deepEqual(await cancelled(200, () => markWatched("x")), { asked: 1, cancelled: 1 });
  assert.deepEqual(await cancelled(200, () => { const s = stateSaver("band", 0); s.save({}); s.flush(); }), { asked: 1, cancelled: 1 });
});

test("an empty answer, or one already read, is no error", async () => {
  drop(new Response(null, { status: 204 }));
  const r = new Response("{}");
  const reading = r.text();
  drop(r);
  assert.equal(await reading, "{}");
});
