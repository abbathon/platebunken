import { test } from "node:test";
import assert from "node:assert/strict";
import { comingUp, faceFor, readPlace, spaceHere, HOWL_FLOOR, HOWL_FORGIVE_S, HOWL_REST_S, SongClock, TAKE_RATE, howlBin, howlDown, howlForgive, lineView, mixTake, pickMics, resample, songEnding, takeClock } from "./syngeLogic.ts";

const L = [{ t: 10, text: "One two three" }, { t: 14, text: "Four five six" }, { t: 18, text: "" }, { t: 30, text: "Seven" }, { t: 60, text: "Eight" }];

test("the words: the line being sung with two under it, and in a pause the line that is coming", () => {
  assert.deepEqual(lineView(L, 0), { now: "One two three", next: "Four five six", after: "Seven", resting: true, count: 0, wait: 10, rest: 10, at: 0 });
  assert.equal(lineView(L, 7.5).count, 3);
  assert.equal(lineView(L, 9.5).count, 1);
  assert.deepEqual(lineView(L, 11), { now: "One two three", next: "Four five six", after: "Seven", resting: false, count: 0, wait: 0, rest: 0, at: 0 });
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

test("her synth is never a microphone, and with it or without it Synge finds the same ones", () => {
  const d = (label: string) => ({ kind: "audioinput", label, deviceId: label });
  const synth = ["FM-1 Analog Stereo", "FM-1 Mono", "FM1", "USB Composite Device Analog Stereo"].map(d);
  assert.deepEqual(pickMics(synth), []);
  // The microphones of today, one or two, whichever way they are named and wherever the synth is in the list.
  for (const mics of [[], [d("MIC VOX Mono")], [d("MIC VOX Mono"), d("MIC VOX Mono (2)")], [d("streamplify MIC VOX Analog Stereo")], [d("USB Audio Device Mono"), d("USB PnP Sound Device Mono")]]) {
    const own = d("Built-in Audio Analog Stereo");
    assert.deepEqual(pickMics([own, ...mics]), mics);
    assert.deepEqual(pickMics([own, ...synth, ...mics]), mics);
    assert.deepEqual(pickMics([...mics, ...synth, own]), mics);
  }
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

test("a long intro says how long is left, and a short rest only counts her in", () => {
  const long = [{ t: 37.6, text: "First line" }, { t: 41, text: "Second" }];
  const at = (e: number) => comingUp(lineView(long, e));
  assert.deepEqual(at(0), { text: "Du synger om 38", left: 1 });
  assert.equal(at(18.8)!.left, 0.5);
  assert.equal(at(33.7)!.text, "Du synger om 4");
  assert.equal(at(35), null, "the three dots take over");
  assert.equal(at(38), null, "she sings");
  assert.equal(comingUp(lineView([{ t: 5, text: "Soon" }], 0)), null, "five seconds is no wait");
  // A solo in the middle: the bar starts full where the last line ended.
  const solo = lineView([{ t: 0, text: "One" }, { t: 5, text: "" }, { t: 25, text: "Two" }], 5);
  assert.deepEqual([solo.wait, solo.rest], [20, 20]);
  assert.equal(comingUp(lineView([], 3)), null);
  assert.equal(comingUp(lineView([{ t: 0, text: "Only" }, { t: 4, text: "" }], 9)), null, "nothing more is coming");
});

test("a text without timing drifts with the song, from the top to the end", () => {
  assert.equal(readPlace(0, 200), 0);
  assert.equal(readPlace(12, 200), 0);
  assert.ok(Math.abs(readPlace(98, 200) - 0.5) < 0.001);
  assert.equal(readPlace(190, 200), 1);
  assert.equal(readPlace(50, null), 0);
  for (let e = 0, was = 0; e <= 200; e += 5) { const p = readPlace(e, 200); assert.ok(p >= was); was = p; }
});

test("a song on: the words; no song, or one that has stood still for ten seconds: the voices", () => {
  const f = (state: "playing" | "paused" | "idle", stillS = 0, kept = true, asked = false) => faceFor({ state, kept, stillS, asked });
  assert.equal(f("playing", 99, true, true), "words", "a song is never talked over");
  assert.equal(f("paused", 3), "words", "a short pause changes nothing");
  assert.equal(f("paused", 10), "voices");
  assert.equal(f("paused", 1, true, true), "voices", "she pressed a voice: she is playing with them already");
  assert.equal(f("idle", 1), "words", "between two songs");
  assert.equal(f("idle", 3), "voices");
  assert.equal(f("idle", 0, false), "voices", "opened with no song");
});

test("Space: what plays is paused, what is paused plays on, and only with no song does the creature speak", () => {
  const s = { state: "idle" as const, kept: false, take: false };
  assert.equal(spaceHere(s), "say");
  assert.equal(spaceHere({ ...s, state: "playing", kept: true }), "pause");
  assert.equal(spaceHere({ ...s, state: "paused", kept: true }), "resume");
  assert.equal(spaceHere({ ...s, kept: true }), "resume", "Music Assistant let go of the song: it plays again");
  assert.equal(spaceHere({ ...s, take: true }), "stop", "one of her recordings");
});
