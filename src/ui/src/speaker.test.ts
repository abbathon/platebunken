import { test } from "node:test";
import assert from "node:assert/strict";
import { speakerNow } from "./speaker.ts";

const answer = async (body: unknown) => {
  const was = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify(body))) as typeof fetch;
  try { return await speakerNow(); } finally { globalThis.fetch = was; }
};

test("the page hears of a new volume limit with the position, and an older server's silence changes nothing", async () => {
  assert.deepEqual(await answer({ position: null, volume: 21, ceiling: 70, alarm: false }), { position: null, volume: 21, ceiling: 70, alarm: false });
  assert.deepEqual(await answer({ position: null, volume: 21, alarm: true }), { position: null, volume: 21, alarm: true });
  assert.equal((await answer({ volume: null, ceiling: 0 }))?.ceiling, undefined, "never a limit of nothing");
});
