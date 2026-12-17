/**
 * The chop: sixteen pad sounds cut from the record where the beats hit.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHOP_MAX_GAIN, CHOP_PEAK, CHOP_SECONDS, MAX_SLICE_S, SLICES, chop, decodeTape, normalise, render, tooQuiet } from "./chop.ts";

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

test("again: the last two bars at the tempo, ending at the tape's end, starting on a hit", async () => {
  const { loopSpan, loopSamples, AGAIN_FALLBACK_S } = await import("./chop.ts");
  const rate = 8000;
  // Ten seconds of quiet noise with a click every half second (120 bpm), clicks a little off the grid.
  const mono = new Float32Array(rate * 10).map(() => (Math.random() - 0.5) * 0.001);
  for (let t = 0.03; t < 10; t += 0.5) { const i = Math.round(t * rate); for (let k = 0; k < 40; k++) mono[i + k] = 0.8 * (1 - k / 40); }
  const s = loopSpan(mono, rate, 120)!;
  assert.equal(s.end - s.start, 4 * rate, "two bars of four at 120 bpm is four seconds");
  // On a click: its start sample is within a few ms of one.
  const t0 = s.start / rate;
  const off = ((t0 - 0.03) % 0.5 + 0.5) % 0.5;
  assert.ok(off < 0.01 || off > 0.49, `starts on a hit (${t0.toFixed(3)} s)`);
  assert.ok(s.end <= mono.length);
  // No tempo: the fallback length. Slow: one bar, not more than ten seconds.
  assert.equal(loopSpan(mono, rate, null)!.end - loopSpan(mono, rate, null)!.start, AGAIN_FALLBACK_S * rate);
  const slow = loopSpan(mono, rate, 45)!;
  assert.ok((slow.end - slow.start) / rate <= 10);
  // Silent or too short: nothing to take.
  assert.equal(loopSpan(new Float32Array(rate * 10), rate, 120), null);
  assert.equal(loopSpan(mono.subarray(0, rate), rate, 120), null);
  // The samples fade in and out at the seam.
  const x = loopSamples(mono, s, rate);
  assert.equal(x.length, s.end - s.start);
  assert.equal(Math.abs(x[0]), 0);
  assert.equal(Math.abs(x[x.length - 1]), 0);
});

test("a gap between two songs is too quiet to chop; a quiet record is not", () => {
  assert.equal(tooQuiet(new Float32Array(RATE * 8)), true, "digital silence");
  const hiss = Float32Array.from({ length: RATE * 8 }, () => (Math.random() * 2 - 1) * 0.0005);
  assert.equal(tooQuiet(hiss), true, "a hiss under −60 dBFS");
  assert.equal(tooQuiet(beats(8, 0.5).x), false);
  const soft = beats(8, 0.5).x.map((v) => v * 0.05);
  assert.equal(tooQuiet(soft), false, "a soft passage is still music");
});

test("a chop is brought to one peak with one gain, and never by more than the cap", () => {
  const { x } = beats(8, 0.5);
  const quiet = x.map((v) => v * 0.1);
  const ratio = quiet[RATE] / quiet[RATE * 2 + 7];
  const g = normalise(quiet);
  let peak = 0;
  for (const v of quiet) peak = Math.max(peak, Math.abs(v));
  assert.ok(Math.abs(peak - CHOP_PEAK) < 1e-6, "the loudest sample is at the peak");
  assert.ok(g > 1);
  assert.ok(Math.abs(quiet[RATE] / quiet[RATE * 2 + 7] - ratio) < 1e-6, "one gain: the pads keep their levels");
  const faint = new Float32Array(1000).fill(1e-4);
  assert.equal(normalise(faint), CHOP_MAX_GAIN, "near-silence is not blown up past the cap");
  const loud = new Float32Array(10).fill(0.99);
  assert.ok(normalise(loud) < 1, "a record mastered hot comes down to the peak");
  assert.equal(normalise(new Float32Array(10)), 1, "silence stays silence");
});
