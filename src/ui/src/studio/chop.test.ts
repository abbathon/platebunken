/**
 * The chop: sixteen pad sounds cut from the record where the beats hit.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHOP_SECONDS, MAX_SLICE_S, SLICES, chop, decodeTape, render } from "./chop.ts";

const RATE = 22050;

/** A quiet hum with a sharp click every `every` seconds: a metronome on a record. */
function beats(seconds: number, every: number): { x: Float32Array; at: number[] } {
  const x = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < x.length; i++) x[i] = 0.01 * Math.sin((2 * Math.PI * 110 * i) / RATE);
  const at: number[] = [];
  for (let t = 0.25; t < seconds; t += every) {
    const s = Math.round(t * RATE);
    at.push(s);
    for (let i = 0; i < 600 && s + i < x.length; i++) x[s + i] += 0.8 * Math.exp(-i / 120) * (i % 2 ? 1 : -1);
  }
  return { x, at };
}

test("always sixteen slices, in time order, within the tape", () => {
  const { x } = beats(10, 0.5);
  const s = chop(x, RATE);
  assert.equal(s.length, SLICES);
  for (let i = 0; i < s.length; i++) {
    assert.ok(s[i].start < s[i].end, `slice ${i} has length`);
    assert.ok(s[i].end <= x.length);
    if (i) assert.ok(s[i].start >= s[i - 1].start, "time order: pad 0 is the oldest");
  }
});

test("only the newest few seconds are chopped", () => {
  const { x } = beats(12, 0.5);
  const s = chop(x, RATE);
  assert.ok(s[0].start >= x.length - CHOP_SECONDS * RATE - 1);
});

test("slices start just before the hits", () => {
  const { x, at } = beats(8, 0.5);
  const hits = new Set(at);
  const near = chop(x, RATE).filter((s) => [...hits].some((h) => h - s.start >= 0 && h - s.start < RATE * 0.02));
  // 16 clicks in 8 s, but the first slice is forced to start at 0: most must sit on a click.
  assert.ok(near.length >= 12, `${near.length} of 16 slices start on a hit`);
});

test("no slice is longer than a hittable sound", () => {
  const { x } = beats(8, 4);   // two hits: the halving fills the rest
  for (const s of chop(x, RATE)) assert.ok(s.end - s.start <= MAX_SLICE_S * RATE + 1);
});

test("a silent or too-short tape still fills or gives nothing, never throws", () => {
  assert.equal(chop(new Float32Array(RATE / 2), RATE).length, 0);
  assert.equal(chop(new Float32Array(RATE * 4), RATE).length, SLICES);
});

test("render fades both ends to silence", () => {
  const x = new Float32Array(RATE).fill(0.5);
  const r = render(x, { start: 100, end: 5000 }, RATE);
  assert.equal(r.length, 4900);
  assert.equal(r[0], 0);
  assert.ok(Math.abs(r[r.length - 1]) < 0.01);
  assert.equal(r[2000], 0.5);
});

test("decodeTape reads the helper's frame and refuses anything else", () => {
  const b = new ArrayBuffer(5 + 8);
  const v = new DataView(b);
  v.setUint8(0, 0x54);
  v.setUint32(1, 44100, true);
  v.setInt16(5, 16384, true); v.setInt16(7, 16384, true);    // frame 0: both channels half
  v.setInt16(9, -32768, true); v.setInt16(11, 0, true);      // frame 1
  const t = decodeTape(b)!;
  assert.equal(t.rate, 44100);
  assert.deepEqual([...t.mono], [0.5, -0.5]);
  assert.equal(decodeTape(new Uint8Array([1, 2, 3]).buffer), null);
});
