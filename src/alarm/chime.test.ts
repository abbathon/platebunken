/**
 * The wake-up chime (chime.ts): the same file every time, and never a fright.
 *
 * The limits, in dB below full scale: the loudest sample −6; the first two seconds under −30;
 * no second more than 8 louder than the one before; the loudest three seconds between −20 and
 * −14 on average (a spoken word is about there, so it wakes her at the level the greeting did);
 * and silence at the end.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RATE, SECONDS, chimeSamples, chimeWav, levelOf } from "./chime.ts";
import { CHIME_PATH } from "../server/chime.ts";

const samples = chimeSamples();

test("the generator gives the same bytes each time, and they are the file the server serves", () => {
  const wav = Buffer.from(chimeWav(samples));
  assert.ok(wav.equals(Buffer.from(chimeWav())));
  const file = readFileSync(new URL(`../ui/public${CHIME_PATH}`, import.meta.url));
  assert.ok(file.equals(wav), "run `node scripts/alarm-chime.ts` after changing the chime");
  assert.ok(file.length < 1_000_000, `${file.length} bytes`);
  assert.equal(file.toString("latin1", 0, 4) + file.toString("latin1", 8, 12), "RIFFWAVE");
  assert.equal((file.length - 44) / 2 / RATE, SECONDS);
  assert.ok(SECONDS >= 20 && SECONDS <= 30);
});

test("it starts very quietly, grows gently, and ends in silence", () => {
  const all = levelOf(samples, 0, SECONDS);
  assert.ok(all.peak > -6.1 && all.peak < -5.9, `peak ${all.peak}`);
  assert.ok(levelOf(samples, 0, 2).peak < -30);
  for (let s = 1; s < SECONDS; s++) {
    const up = levelOf(samples, s, s + 1).peak - levelOf(samples, s - 1, s).peak;
    assert.ok(up < 8, `second ${s} is ${up.toFixed(1)} dB above the one before`);
  }
  let loudest = -Infinity;
  for (let s = 0; s + 3 <= SECONDS; s++) loudest = Math.max(loudest, levelOf(samples, s, s + 3).rms);
  assert.ok(loudest > -20 && loudest < -14, `loudest three seconds ${loudest.toFixed(1)}`);
  assert.ok(levelOf(samples, SECONDS - 0.5, SECONDS).peak < -45);
  assert.equal(Math.abs(samples.at(-1)!), 0);
});

test("a soft attack: no jump from one sample to the next, anywhere", () => {
  let jump = 0;
  for (let i = 1; i < samples.length; i++) jump = Math.max(jump, Math.abs(samples[i] - samples[i - 1]));
  assert.ok(jump < 0.25, `largest step ${jump.toFixed(3)}`);
  assert.equal(samples[0], 0);
});
