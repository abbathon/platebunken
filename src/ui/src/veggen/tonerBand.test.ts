import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { SAMPLES, mix, type Mix } from "./tonerBand.ts";
import { tuneOf } from "./tonerLogic.ts";
import { SANGER } from "./tonerSanger.ts";

const SR = 8000;
/** Every sample as a short knock: enough to see where things fall. */
const got = new Map(SAMPLES.map((n) => [n, Float32Array.from({ length: SR / 4 }, (_, i) => Math.exp(-i / 300) * Math.sin(i * 1.1))]));
const all = (i: number, from: Parameters<typeof mix>[2] = got): Mix => { const w = mix(tuneOf(SANGER[i]), SR, from); let s = w.next(); while (!s.done) s = w.next(); return s.value; };

test("every sound the band plays is one we ship", () => {
  for (const n of SAMPLES) assert.ok(existsSync(new URL(`../../public/studio/samples/${n}`, import.meta.url)), n);
});

test("every tune is mixed: never over full, no gap in it, and the tune only in its own sound", () => {
  SANGER.forEach((s, i) => {
    const u = tuneOf(s), m = all(i), id = s.song.id;
    let top = 0;
    for (const x of [m.left, m.right, m.guide]) for (const v of x) { assert.ok(Number.isFinite(v)); top = Math.max(top, Math.abs(v)); }
    assert.ok(top > 0.15 && top < 0.87, `${id}: ${top}`);
    for (let t = u.start; t + 1.2 < u.end; t += 1.2) assert.ok(m.left.subarray(Math.round(t * SR), Math.round((t + 1.2) * SR)).some((v) => Math.abs(v) > 0.02), `${id}: silent at ${t}`);
    const mid = Math.round((u.tones[3].t + 0.05) * SR);
    assert.ok(m.guide.subarray(mid, mid + 200).some((v) => Math.abs(v) > 0.05), `${id}: the tune sounds`);
  });
});

test("a sample that did not come is left out, and the band plays on", () => {
  const m = all(3, new Map(SAMPLES.map((n) => [n, null])));
  assert.ok(m.left.some((v) => Math.abs(v) > 0.05)); assert.ok(m.guide.some((v) => Math.abs(v) > 0.05));
});
