/**
 * How loud a video plays on his kiosk (videoRoom.ts, playerVolume): as his records do at the same
 * step, and never above what his ceiling allows.
 *
 *   node --test src/ui/src/videoRoom.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { volumeGain } from "./studio/engine.ts";
import { playerVolume } from "./videoRoom.ts";

const TOP = 0.5;                                              // a ceiling of 50
const at = (share: number) => volumeGain(share * TOP, 0, TOP);
const loudest = at(1);

test("a loud video is turned down by all of its gain, at every step", () => {
  assert.equal(playerVolume(at(1), 0.5, loudest), at(1) * 0.5);
  assert.equal(playerVolume(at(3 / 7), 0.5, loudest), at(3 / 7) * 0.5);
  assert.equal(playerVolume(0, 0.5, loudest), 0, "volume 0 is silent");
});

test("a quiet video is raised where there is room, and never past his ceiling", () => {
  assert.equal(playerVolume(at(2 / 7), 1.5, loudest), at(2 / 7) * 1.5);
  assert.equal(playerVolume(at(1), 1.5, loudest), loudest, "at his top step it stays as it is");
  for (let step = 0; step <= 7; step++) assert.ok(playerVolume(at(step / 7), 2, loudest) <= loudest);
  assert.equal(playerVolume(1, 2, 1), 1, "and never above what the element takes");
});

test("a video without a gain plays as a loud one, not at full level, and does not throw", () => {
  for (const gain of [undefined as unknown as number, NaN, 0]) {
    const v = playerVolume(at(1), gain, loudest);
    assert.ok(v > 0 && v < at(1) * 0.6);
  }
});
