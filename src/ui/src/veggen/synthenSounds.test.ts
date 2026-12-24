import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { LEVEL, catCents, slideOut, smoothLoop, strike, voiceStart } from "./synthenSounds.ts";
import { GLOCK_ROOTS, MARIMBA_ROOTS, PIANO_ROOTS } from "../studio/samples.ts";
import { PICTURES, WORLDS, W, keyX } from "./synthenArt.ts";
import { KEYS, SOUNDS } from "./synthenLogic.ts";

test("the cat: the silence before its voice is skipped", () => {
  const rate = 1000, x = new Float32Array(1000);
  for (let i = 0; i < 180; i++) x[i] = 0.01 * Math.sin(i);
  for (let i = 180; i < 1000; i++) x[i] = 0.5 * Math.sin(i * 0.6);
  assert.ok(Math.abs(voiceStart(x, rate) - 0.18) < 0.005);
  assert.ok(voiceStart(x, rate, 0.015) < 0.02);
  assert.equal(voiceStart(new Float32Array(100), rate), 0);
});

test("the cat's long note goes round without a jump in the wave", () => {
  const rate = 48_000, hz = 595.4, x = Float32Array.from({ length: rate }, (_, i) => Math.sin(2 * Math.PI * hz * i / rate) + 0.4 * Math.sin(4 * Math.PI * hz * i / rate + 1));
  const [a, b] = smoothLoop(x, rate, 0.45, 0.64, 595);
  assert.equal(a, 0.45);
  assert.ok(b <= 0.64 && b > 0.63);
  const i = Math.round(a * rate), j = Math.round(b * rate), step = 2 * Math.PI * hz / rate * 1.8;
  assert.ok(Math.abs(x[i] - x[j]) < step, "no more than the wave moves in one sample");
  assert.ok(Math.sign(x[i + 3] - x[i]) === Math.sign(x[j + 3] - x[j]), "and on its way the same way");
});

test("the cat is in tune from its first moment, but for a little slide of its own", () => {
  // Its recording begins 174 cents over the note it is played as.
  assert.ok(Math.abs(174 + catCents(658)) < 25 && Math.abs(174 + catCents(658)) > 5);
  assert.equal(Math.abs(catCents(595)), 0);
  // Played slowly it takes longer to come to rest, and ends where every note of it is in tune.
  const slow = slideOut(0.44, 0.21), fast = slideOut(1.3, 0.21);
  assert.equal(slow[0].t, 0);
  assert.equal(Math.abs(slow.at(-1)!.cents), 0);
  assert.ok(slow.at(-1)!.t > 2.8 * fast.at(-1)!.t);
  for (const l of [slow, fast]) for (let i = 1; i < l.length; i++) assert.ok(l[i].t > l[i - 1].t);
});

test("a recording's loudness is that of its strike, not of the silence round it", () => {
  const rate = 48_000, tone = (hz: number, from: number, s: number, a = 0.5) => { const x = new Float32Array(rate); for (let i = from; i < from + s * rate; i++) x[i] = a * Math.sin(2 * Math.PI * hz * i / rate); return x; };
  const full = strike(tone(1000, 12_000, 0.5), rate);
  assert.ok(Math.abs(20 * Math.log10(full / (0.5 / Math.SQRT2)) - 0.69) < 0.15, "BS.1770: a 1 kHz tone reads 0.69 dB up");
  assert.ok(Math.abs(strike(tone(1000, 12_000, 0.1), rate) / full - 0.5) < 0.02, "a quarter as long as it listens: half");
  assert.ok(strike(tone(25, 0, 1), rate) < 0.3 * full, "the rumble of the room it was recorded in does not count");
  assert.equal(strike(new Float32Array(10), rate), 0);
});

test("every recording she can play is in the repository and credited: nothing is fetched from anywhere else", () => {
  const dir = new URL("../../public/studio/samples/", import.meta.url), credits = readFileSync(new URL("CREDITS.md", dir), "utf8");
  const files = [...PIANO_ROOTS.map((r) => `piano/${r}.ogg`), ...MARIMBA_ROOTS.map((r) => `marimba/${r}.ogg`), ...GLOCK_ROOTS.map((r) => `glockenspiel/${r}.ogg`), "fun/cat.mp3"];
  for (const f of files) assert.ok(existsSync(new URL(f, dir)) && credits.includes(`\`${f}\``), f);
});

test("each of the eight sounds has a level, a picture and a world, and every key brings something up in it", () => {
  for (const { id } of SOUNDS) {
    assert.ok(LEVEL[id] > 0 && PICTURES[id].length > 100 && WORLDS[id].scene().length > 200, id);
    KEYS.forEach((note, n) => {
      const p = WORLDS[id].piece({ note, n, x: keyX(note) });
      assert.ok(p.w > 0 && p.h > 0 && p.h < 690, `${id} ${note}`);
      assert.doesNotMatch(p.svg, /NaN|undefined|Infinity/, `${id} ${note}`);
    });
    assert.doesNotMatch(WORLDS[id].scene() + PICTURES[id], /NaN|undefined|Infinity|https?:/);
  }
  assert.ok(keyX(53) > 0 && keyX(79) < W);
});

test("no world uses another's colours by name: two of them are on the stage while she changes sound", () => {
  const seen = new Map<string, string>();
  for (const { id } of SOUNDS) for (const [, name] of (WORLDS[id].scene() + WORLDS[id].piece({ note: 60, n: 1, x: 0 }).svg).matchAll(/ id="([^"]+)"/g)) {
    assert.ok(!seen.has(name) || seen.get(name) === id, `${name} is in ${seen.get(name)} and in ${id}`);
    seen.set(name, id);
  }
});
