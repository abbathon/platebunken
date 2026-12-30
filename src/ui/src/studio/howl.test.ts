/** The howl test (howl.ts): node --test src/ui/src/studio/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { HowlTest, LEAVE_S, type Verdict } from "./howl.ts";

const DT = 0.03;
/** Drive it for `s` seconds; `mic(t, down)` is the microphone, `down` while the voice is turned down for a test. */
function run(h: HowlTest, s: number, mic: (t: number, downS: number) => number): Verdict[] {
  const said: Verdict[] = [];
  let down = 0;
  for (let t = 0; t < s; t += DT) {
    down = h.dipping ? down + DT : 0;
    const v = h.hear(mic(t, down), true, DT);
    if (v) said.push(v);
  }
  return said;
}
/** The speaker feeding itself: 80 ms after the voice goes down, so does the microphone. */
const howl = (_t: number, down: number) => (down > 0.08 ? 0.05 : 0.3);

test("a howl is found and turned down; three in twenty seconds is off", () => {
  assert.deepEqual(run(new HowlTest(), 2.2, howl), ["dip", "howl"]);
  assert.deepEqual(run(new HowlTest(), 7, howl).filter((v) => v !== "dip").slice(0, 3), ["howl", "howl", "off"]);
});

test("a long note of his own does not fall with the speaker, and is then left alone", () => {
  const said = run(new HowlTest(), LEAVE_S + 3, () => 0.3);
  assert.deepEqual(said.slice(0, 2), ["dip", "his"]);
  assert.ok(said.filter((v) => v === "dip").length <= 2);
  assert.ok(!said.includes("howl"));
});

test("talking and singing with breaths is never tested", () => {
  assert.deepEqual(run(new HowlTest(), 10, (t) => (t % 1.1 < 0.9 ? 0.3 : 0.02)), []);
});

test("nothing while the gate is shut", () => {
  const h = new HowlTest();
  for (let t = 0; t < 10; t += DT) assert.equal(h.hear(0.3, false, DT), null);
});

/** A song sung without breaths: syllables of a third of a second, and between them the voice falls 9 dB for a moment. */
const legato = (t: number) => (t % 0.37 < 0.29 ? 0.3 : 0.1) * (1 + 0.1 * Math.sin(t * 40));

test("singing a whole song without a pause is not a howl (his kiosk, 2026-12-30)", () => {
  const said = run(new HowlTest(), 120, legato);
  assert.ok(said.includes("dip"), "it is tested");
  assert.deepEqual(said.filter((v) => v === "howl" || v === "off"), []);
});
