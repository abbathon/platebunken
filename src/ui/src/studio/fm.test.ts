import { test } from "node:test";
import assert from "node:assert/strict";
import { ELPIANO, KLOKKE, NORDLYS, ORGEL, ROMSKIP, Ringing, clap } from "./fm.ts";
import type { VoiceKit } from "./synth.ts";

/** A seeded noise, so the numbers are the same every time. */
const noise = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const rms = (d: Float32Array, a: number, b: number) => Math.sqrt(d.slice(a, b).reduce((s, v) => s + v * v, 0) / (b - a));

test("a room's echo dies away to nothing, is different on each side, and is darker the softer the room", () => {
  const rate = 8000, [l, r] = clap(rate, 2, 0.5, noise());
  assert.equal(l.length, 16000);
  assert.ok(rms(l, 0, 800) > 100 * rms(l, 14000, 14800), "over 40 dB down near the end");
  assert.equal(l[l.length - 1] === 0 || Math.abs(l[l.length - 1]) < 1e-4, true, "no click at the end");
  assert.notDeepEqual([...l.slice(0, 20)], [...r.slice(0, 20)]);
  const rough = (d: Float32Array) => { let s = 0; for (let i = 1; i < 2000; i++) s += Math.abs(d[i] - d[i - 1]); return s / rms(d, 0, 2000); };
  assert.ok(rough(clap(rate, 2, 0.1, noise())[0]) > 1.3 * rough(clap(rate, 2, 0.7, noise())[0]));
});

/** Web Audio with nothing in it: every node says what was started and stopped, and when. */
function fake() {
  const sources: { start?: number; stop?: number }[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelAndHoldAtTime() {} });
  const node = () => ({ connect: (x: unknown) => x, gain: param(), frequency: param(), detune: param(), Q: param(), pan: param(), setPeriodicWave() {} });
  const source = () => { const s: { start?: number; stop?: number } = {}; sources.push(s); return { ...node(), start: (t: number) => { s.start = t; }, stop: (t: number) => { s.stop = Math.min(s.stop ?? Infinity, t); } }; };
  const ctx = { createGain: node, createBiquadFilter: node, createStereoPanner: node, createOscillator: source, createBufferSource: source, createPeriodicWave: () => ({}) };
  let counted = 0;
  return { sources, counted: () => counted, kit: { ctx, noise: {}, detune: 0, started: () => { counted++; } } as unknown as VoiceKit };
}

test("every voice starts at the time it is given, never later, and all of it ends when the key is let go", () => {
  for (const inst of [ELPIANO, ORGEL, KLOKKE, NORDLYS, ROMSKIP]) {
    for (const note of [53, 66, 79]) {
      const f = fake(), v = inst.start(f.kit, {} as AudioNode, note, 0.7, 5);
      assert.ok(f.sources.length > 0 && f.sources.length <= 9, `${inst.name}: ${f.sources.length} oscillators`);
      assert.equal(f.counted(), f.sources.length, `${inst.name}: each is counted, so the engine lets go of it`);
      for (const s of f.sources) assert.equal(s.start, 5, `${inst.name} answers at once`);
      v.stop(8);
      for (const s of f.sources) assert.ok(s.stop !== undefined && s.stop <= 8 + 6, `${inst.name} ends`);
    }
  }
});

test("a cut voice is gone at once, however slowly it would have left", () => {
  for (const inst of [ELPIANO, ORGEL, KLOKKE, NORDLYS, ROMSKIP]) {
    const f = fake(), v = inst.start(f.kit, {} as AudioNode, 60, 0.7, 0) as { stop(t: number): void; cut(t: number): void };
    v.stop(1); v.cut(1.2);
    for (const s of f.sources) assert.ok(s.stop! <= 1.2 + 0.1, inst.name);
  }
});

test("voices never pile up: the one let go of longest ago makes room, and a held one only when all are held", () => {
  const v = (id: string) => ({ id, tail: 4 });
  const r = new Ringing<{ id: string; tail: number }>(3), [a, b, c, d, e] = ["a", "b", "c", "d", "e"].map(v);
  assert.deepEqual([r.add(a, 0), r.add(b, 0), r.add(c, 0)], [null, null, null]);
  r.letGo(b, 1);
  assert.equal(r.add(d, 2), b, "b rings, the others are held");
  assert.equal(r.add(e, 2), a, "all held: the oldest");
  r.letGo(c, 3);
  assert.equal(r.add(a, 8), null, "c has rung out by itself");
  // The arpeggiator on the slowest sound: sixteen notes a second, each let go at once.
  const fast = new Ringing<{ id: string; tail: number }>(20);
  for (let i = 0; i < 1000; i++) { const x = v(String(i)); fast.add(x, i / 16); fast.letGo(x, i / 16 + 0.03); assert.ok(fast.size <= 20); }
});
