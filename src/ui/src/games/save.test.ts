import { test } from "node:test";
import assert from "node:assert/strict";
import { coreId, openPlace, packPlace } from "./save.ts";

test("a place comes back as it was, with either half missing", async () => {
  const state = Uint8Array.from({ length: 5000 }, (_, i) => i % 7), battery = Uint8Array.from([165, 3]);
  const packed = await packPlace({ state, battery });
  assert.ok(packed.length < 500);
  assert.deepEqual(await openPlace(packed), { state, battery });
  assert.deepEqual(await openPlace(await packPlace({ state: null, battery })), { state: null, battery });
  assert.deepEqual(await openPlace(await packPlace({ state, battery: null })), { state, battery: null });
});

test("anything else is no place", async () => {
  assert.equal(await openPlace(new Uint8Array([1, 2, 3])), null);
  const lying = new Uint8Array(8); new DataView(lying.buffer).setUint32(0, 9999);
  const gz = new Uint8Array(await new Response(new Blob([lying]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  assert.equal(await openPlace(gz), null);
});

test("another build of the emulator is another emulator", () => {
  const a = coreId("fceumm", new Uint8Array([1, 2, 3]));
  assert.match(a, /^fceumm-[0-9a-f]{8}$/);
  assert.equal(a, coreId("fceumm", new Uint8Array([1, 2, 3])));
  assert.notEqual(a, coreId("fceumm", new Uint8Array([1, 2, 4])));
});
