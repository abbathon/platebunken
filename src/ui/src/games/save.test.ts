import { test } from "node:test";
import assert from "node:assert/strict";
import { coreId, openPlace, packPlace, placeOf } from "./save.ts";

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

/** A server that gives these answers, one for each request; the last one again after that. */
function server(...answers: (() => Response)[]) {
  let asked = 0, slept = 0;
  const deps = { get: async () => answers[Math.min(asked++, answers.length - 1)]!(), wait: async () => { slept++; } };
  return { deps, asked: () => asked, slept: () => slept };
}
const down = (): never => { throw new TypeError("Failed to fetch"); };
const bytesOf = async (p: Parameters<typeof packPlace>[0], core: string) => {
  const d = await packPlace(p) as Uint8Array<ArrayBuffer>;
  return () => new Response(d, { headers: { "x-core": core } });
};

test("his place is asked for again when a request fails: the game must not begin without it", async () => {
  const there = await bytesOf({ state: new Uint8Array([1, 2]), battery: null }, "snes9x-0a");
  for (const bad of [down, () => new Response("oops", { status: 500 }), () => new Response("Bad Gateway", { status: 502 })]) {
    const s = server(bad, bad, there);
    assert.deepEqual([...(await placeOf("/save", "snes9x-0a", s.deps))!.state!], [1, 2]);
    assert.equal(s.asked(), 3);
    assert.equal(s.slept(), 2);
  }
});

test("a place that cannot be fetched stops the start: a game from the beginning would be kept over it", async () => {
  const s = server(down);
  await assert.rejects(placeOf("/save", "snes9x-0a", s.deps));
  assert.equal(s.asked(), 3);
  await assert.rejects(placeOf("/save", "snes9x-0a", server(() => new Response("{}", { status: 404 })).deps));
});

test("nowhere yet, and a place from another emulator: the game begins, with the battery if there is one", async () => {
  assert.equal(await placeOf("/save", "snes9x-0a", server(() => new Response(null, { status: 204 })).deps), null);
  const other = server(await bytesOf({ state: new Uint8Array([1]), battery: new Uint8Array([7]) }, "snes9x-0b"));
  const p = await placeOf("/save", "snes9x-0a", other.deps);
  assert.equal(p!.state, null);
  assert.deepEqual([...p!.battery!], [7]);
  const broken = server(() => new Response("not a place", { headers: { "x-core": "snes9x-0a" } }));
  assert.equal(await placeOf("/save", "snes9x-0a", broken.deps), null, "nobody can open it: nothing to lose");
});
