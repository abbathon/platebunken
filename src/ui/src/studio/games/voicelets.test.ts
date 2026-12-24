/** The ghost, the singing robot and the water, the very code the kiosk runs: node --test src/ui/src/studio/games/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHORDS, VOICELETS } from "./voicelets.ts";
import { detectPitch } from "./voicefx.ts";

const SR = 48000;
type Let = { port: { onmessage: (() => void) | null }; process(i: Float32Array[][], o: Float32Array[][]): boolean };
const made: Record<string, new (o: object) => Let> = {};
new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", VOICELETS)(
  class { port = { onmessage: null }; }, (n: string, c: new (o: object) => Let) => { made[n] = c; }, SR);

const lets = (name: string, processorOptions: object = {}) => new made[name]({ processorOptions });
/** Through it, 128 at a time, as the browser does. */
function run(p: Let, x: Float32Array): Float32Array {
  const y = new Float32Array(x.length);
  for (let i = 0; i + 128 <= x.length; i += 128) assert.equal(p.process([[x.subarray(i, i + 128)]], [[y.subarray(i, i + 128)]]), true);
  return y;
}
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const db = (a: number, b: number) => 20 * Math.log10(a / b);
/** A voice at 250 Hz saying "a", and in between, silence. */
const voice = (secs: number, amp = 0.2) => Float32Array.from({ length: Math.floor(secs * SR / 128) * 128 }, (_, i) => {
  const t = i / SR; let v = 0;
  for (let k = 1; k < 14; k++) v += Math.sin(2 * Math.PI * 250 * k * t) * Math.exp(-(((k * 250 - 800) / 700) ** 2));
  return v * amp * 0.5;
});
const quiet = (secs: number) => new Float32Array(Math.floor(secs * SR / 128) * 128);
const join = (...xs: Float32Array[]) => { const y = new Float32Array(xs.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of xs) { y.set(x, o); o += x.length; } return y; };

const ALL: [string, string, object][] = [["ghost", "pb-vocoder", { breath: 0.045, wind: 0.5 }], ["singing robot", "pb-vocoder", { chords: CHORDS }], ["water", "pb-water", {}]];

for (const [name, id, opts] of ALL) {
  test(`${name}: any message stops it for good`, () => {
    const p = lets(id, opts), io = () => [[new Float32Array(128)]];
    assert.equal(p.process(io(), io()), true);
    p.port.onmessage!();
    assert.equal(p.process(io(), io()), false);
  });

  test(`${name}: a quiet voice is as much quieter as it came in, and nothing is nothing`, () => {
    const loudly = rms(run(lets(id, opts), voice(2)).subarray(SR / 2)), softly = rms(run(lets(id, opts), voice(2, 0.02)).subarray(SR / 2));
    assert.ok(Math.abs(db(loudly, softly) - 20) < 1.5, `${db(loudly, softly)} dB for 20`);
    assert.ok(Math.abs(db(loudly, rms(voice(2)))) < 6, `${db(loudly, rms(voice(2)))} dB against the voice`);
    assert.equal(rms(run(lets(id, opts), quiet(0.5))), 0);
  });

  test(`${name}: it ends soon after the voice does, and starts within 35 ms of it`, () => {
    const y = run(lets(id, opts), join(quiet(0.3), voice(0.5), quiet(2.5))), at = Math.floor(0.3 * SR), top = rms(y.subarray(at + SR / 5, at + SR / 2));
    let first = at; while (rms(y.subarray(first, first + 96)) < top * 0.35) first += 48;
    assert.ok((first - at) / SR < 0.035, `${(1000 * (first - at)) / SR} ms`);
    assert.equal(rms(y.subarray(0, at - 128)), 0, "nothing before it");
    assert.ok(db(rms(y.subarray(at + SR * 1.6, at + SR * 1.7)), top) < -40, "the last bubble is up a second after the last word");
    assert.equal(rms(y.subarray(y.length - 1280)), 0, "and then it rests");
  });

  test(`${name}: never a number that is not one, whatever comes in`, () => {
    const wild = join(new Float32Array(1280).fill(1), new Float32Array(1280).fill(-1), Float32Array.from({ length: 12800 }, (_, i) => (i % 2 ? 1 : -1)), voice(0.2, 1));
    const y = run(lets(id, opts), wild);
    assert.ok(y.every((v) => Number.isFinite(v) && Math.abs(v) < 8), String(y.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
    assert.equal(lets(id, opts).process([[]], [[new Float32Array(128)]]), true, "a microphone that is not there");
  });
}

test("the ghost has no note in it, whatever note he sings", () => {
  const y = run(lets("pb-vocoder", { breath: 0.045 }), voice(2));
  let notes = 0;
  for (let i = SR / 2; i + 2048 < y.length; i += 2048) if (detectPitch(y.subarray(i, i + 2048), SR)) notes++;
  assert.ok(notes <= 1, `${notes} windows with a note`);
});

test("the singing robot holds its chord while he speaks, and takes the next after a pause", () => {
  // Something in every band: a hiss, the same in every run.
  let seed = 7;
  const hiss = (secs: number) => quiet(secs).map(() => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4);
  const y = run(lets("pb-vocoder", { chords: CHORDS }), join(hiss(1.2), quiet(0.45), hiss(1.2), quiet(1), hiss(1.2)));
  /** How strong a note is in a piece. */
  const note = (from: number, hz: number) => {
    let a = 0, b = 0;
    for (let i = 0; i < SR * 0.9; i++) { const v = y[Math.floor(from * SR) + i], w = (2 * Math.PI * hz * i) / SR; a += v * Math.cos(w); b += v * Math.sin(w); }
    return Math.hypot(a, b);
  };
  const chordAt = (from: number) => { const s = CHORDS.map((c) => c.filter((hz) => CHORDS.every((d) => d === c || !d.includes(hz))).reduce((m, hz) => Math.max(m, note(from, hz)), 0)); return s.indexOf(Math.max(...s)); };
  assert.deepEqual([chordAt(0.25), chordAt(1.9), chordAt(4.1)], [0, 1, 2]);
});
