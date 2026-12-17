import { test } from "node:test";
import assert from "node:assert/strict";
import { HOWL_FLOOR, HOWL_FORGIVE_S, HOWL_REST_S, SongClock, TAKE_RATE, howlBin, howlDown, howlForgive, lineView, mixTake, pickMics, resample, songEnding, takeClock } from "./syngeLogic.ts";

const L = [{ t: 10, text: "One two three" }, { t: 14, text: "Four five six" }, { t: 18, text: "" }, { t: 30, text: "Seven" }, { t: 60, text: "Eight" }];

test("the words: the line being sung with two under it, and in a pause the line that is coming", () => {
  assert.deepEqual(lineView(L, 0), { now: "One two three", next: "Four five six", after: "Seven", resting: true, count: 0, at: 0 });
  assert.equal(lineView(L, 7.5).count, 3);
  assert.equal(lineView(L, 9.5).count, 1);
  assert.deepEqual(lineView(L, 11), { now: "One two three", next: "Four five six", after: "Seven", resting: false, count: 0, at: 0 });
  const pause = lineView(L, 19);
  assert.equal(pause.resting, true, "an empty line is a pause");
  assert.equal(pause.now, "Seven");
  assert.equal(lineView(L, 31).resting, false);
  assert.equal(lineView(L, 40).now, "Eight", "a long wait after a short line is a pause too");
  assert.equal(lineView(L, 58).count, 2);
  assert.equal(lineView(L, 61).now, "Eight");
  assert.equal(lineView([], 3).now, "");
});

test("the clock: steady through small errors, at once on a jump, still while paused", () => {
  const c = new SongClock();
  c.hear(20, 1000, true); c.hear(21.3, 2000, true); c.hear(21.9, 3000, true);
  assert.ok(Math.abs(c.at(3000) - 22) < 0.35);
  c.hear(0, 4000, true);
  assert.ok(Math.abs(c.at(4500) - 0.5) < 1e-6, "from the top");
  c.hear(1.5, 5500, false);
  assert.equal(c.at(9000), 1.5);
});

test("the microphones: the plugged-in ones, two at most, never the laptop's own or a camera's", () => {
  const d = (label: string, deviceId = label) => ({ kind: "audioinput", label, deviceId });
  const list = [d("Default", "default"), d("Built-in Audio Analog Stereo"), d("Integrated_Webcam_HD"), d("", "x"), d("USB Mic A"), d("USB Mic A", "second"), d("USB Mic C"), { kind: "audiooutput", label: "USB Out", deviceId: "o" }];
  assert.deepEqual(pickMics(list).map((m) => m.deviceId), ["USB Mic A", "second"]);
});

test("a howl is a pure tone; a sung note with overtones is not, and neither is quiet", () => {
  const flat = () => new Float32Array(512).fill(-90);
  const howl = flat(); howl[100] = -12; howl[101] = -20;
  assert.equal(howlBin(howl), 100);
  const sung = flat(); sung[20] = -15; sung[40] = -22; sung[60] = -30;
  assert.equal(howlBin(sung), -1);
  const quiet = flat(); quiet[100] = -50;
  assert.equal(howlBin(quiet), -1);
});

test("a howl turns the microphone down, lower each time to a floor, and it is forgiven in about half a minute", () => {
  let l = 1;
  for (let i = 0; i < 10; i++) l = howlDown(l);
  assert.equal(l, HOWL_FLOOR, "never under the floor");
  assert.equal(howlForgive(l, HOWL_REST_S - 0.1, 1), l, "not while the howl may still be ringing");
  let t = HOWL_REST_S;
  for (; l < 1 && t < 120; t += 1 / 30) l = howlForgive(l, t, 1 / 30);
  assert.equal(l, 1, "back to full");
  assert.ok(Math.abs(t - HOWL_REST_S - HOWL_FORGIVE_S) < 0.5, `from the floor in ${t - HOWL_REST_S} s`);
  assert.equal(howlForgive(1, 100, 1), 1, "never over full");
});

test("a recording sung to the end stops just before the song does", () => {
  assert.equal(songEnding(100, 200), false);
  assert.equal(songEnding(199.4, 200), false);
  assert.equal(songEnding(199.5, 200), true);
  assert.equal(songEnding(250, 200), true);
  assert.equal(songEnding(9999, null), false, "a stream with no end");
  assert.equal(songEnding(9999, 0), false);
});

test("a recording: as long as she sang, voice moved earlier onto the record, never over full, silence is nothing", () => {
  const rate = 48000, sec = 4;
  const voice = new Float32Array(rate * sec); voice.fill(0.3, rate * 2, rate * 2 + 4800);
  const rec = new Float32Array(44100 * 10);
  const out = mixTake(voice, rate, { mono: rec, rate: 44100 }, 0.1)!;
  assert.equal(out.length, TAKE_RATE * sec);
  assert.ok(Math.abs(out.findIndex((x) => x > 0.1) / TAKE_RATE - 1.9) < 0.01);
  rec.fill(0.9);
  for (const x of mixTake(voice, rate, { mono: rec, rate: 44100 }, 0)!) assert.ok(Math.abs(x) <= 1);
  assert.equal(mixTake(new Float32Array(rate * sec), rate, null, 0), null);
  assert.equal(resample(new Float32Array(44100).fill(0.5), 44100, 24000).length, 24000);
  assert.equal(takeClock(65), "1:05");
});
