/** Who decides what his real pads wear, and when (lights.ts):  node --test src/ui/src/studio/lights.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Lights, REST_MS, type Face } from "./lights.ts";
import { STEP_MS, type Look, type Rgb } from "./padLights.ts";

const COLOURS: Record<string, Rgb> = { "var(--k1)": [255, 184, 77], "var(--k2)": [60, 220, 200], "var(--k3)": [190, 160, 255], "var(--c1)": [80, 120, 255], "var(--c2)": [90, 220, 90] };
const all = (look: Look, colour = "var(--k1)"): Face[] => Array.from({ length: 16 }, () => ({ colour, look }));
const bright = (hex: string) => Math.max(...[0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16)));
const el = () => ({}) as Element;

function rig(on = true) {
  let now = 0, seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>(), sent: (string[] | null)[] = [], at: number[] = [];
  let soon: (() => void)[] = [];
  const lights = new Lights({
    resolve: (c) => COLOURS[c] ?? [255, 255, 255], now: () => now, hour: () => 12,
    setTimeout: (fn, ms) => { timers.set(++seq, { at: now + ms, fn }); return seq; },
    clearTimeout: (id) => { timers.delete(id); }, soon: (fn) => { soon.push(fn); },
  });
  const settle = () => { while (soon.length) { const s = soon; soon = []; for (const fn of s) fn(); } };
  const out = (c: string[] | null) => { sent.push(c); at.push(now); };
  lights.connect(out);
  if (on) lights.set(true, 3);
  settle();
  return {
    lights, sent, at, out, settle,
    last: () => sent[sent.length - 1]!,
    pending: () => timers.size,
    pass(ms: number) {
      const end = now + ms;
      settle();
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]); now = due[1].at; due[1].fn(); settle();
      }
      now = end;
    },
  };
}

test("off, which is the default, nothing is ever sent and no timer runs", () => {
  const r = rig(false);
  r.lights.place(true, 1); r.lights.studio(all("here")); r.lights.hit(3); r.lights.game(el(), all("try", "var(--c1)")); r.lights.pause(true); r.lights.voice(1);
  r.pass(60_000);
  assert.deepEqual(r.sent, []);
  assert.equal(r.pending(), 0);
});

test("switched off, or the studio going, the pad gets its own colours back, once", () => {
  const r = rig();
  assert.equal(r.sent.length, 1);
  r.lights.set(false, 3); r.settle();
  assert.deepEqual(r.sent.slice(1), [null]);
  r.lights.hit(1); r.pass(5000);
  r.lights.connect(null);
  assert.equal(r.sent.length, 2);
  const s = rig();
  s.lights.connect(null);
  assert.equal(s.last(), null);
});

test("a game's pads come before the studio's, and the studio's come back when it is over", () => {
  const r = rig(), board = el();
  r.lights.place(true, 0);
  const chooser = [...all("here", "var(--k2)").slice(0, 8), ...all("dark").slice(0, 8)];
  r.lights.studio(chooser); r.pass(1000);
  const before = r.last();
  assert.ok(before.slice(0, 8).every((c) => bright(c) > 0) && before.slice(8).every((c) => c === "000000"));
  r.lights.game(board, all("here", "var(--c1)")); r.settle();
  assert.notDeepEqual(r.last(), before);
  r.lights.light(board, 12, true); r.settle();
  assert.equal(bright(r.last()[12]), 255);
  r.lights.game(null); r.pass(2000);
  assert.deepEqual(r.last(), before);
  // The scene's last timers: its board may not take the pads back.
  r.lights.game(board, all("try", "var(--c1)")); r.lights.light(board, 3, true); r.pass(2000);
  assert.deepEqual(r.last(), before);
});

test("paused, every pad breathes in the game's own colours, whatever it showed", () => {
  const r = rig(), board = el();
  r.lights.game(board, [...all("dark", "var(--c1)").slice(0, 8), ...all("on", "var(--c2)").slice(0, 8)]); r.settle();
  r.lights.pause(true);
  r.pass(1200);
  assert.ok(r.last().every((c) => bright(c) > 150), "all of them, in the middle of a breath");
  r.lights.pause(false); r.pass(2000);
  assert.ok(r.last().slice(0, 8).every((c) => c === "000000"));
});

test("a hit is sent before anything it sets going, and many changes at once are one picture", () => {
  const r = rig(), board = el();
  const n = r.sent.length;
  r.lights.hit(4);
  assert.equal(r.sent.length, n + 1, "not after the screen has been built");
  assert.equal(bright(r.last()[4]), 255);
  for (let k = 0; k < 16; k++) r.lights.game(board, all(k % 2 ? "try" : "here", "var(--c1)"));
  r.settle();
  assert.equal(r.sent.length, n + 2);
});

test("still pads send nothing, and moving ones five pictures a second", () => {
  const r = rig(), board = el();
  r.lights.game(board, all("here", "var(--c1)")); r.pass(1000);
  const n = r.sent.length;
  r.pass(60_000);
  assert.equal(r.sent.length, n);
  r.lights.game(board, all("try", "var(--c1)"));
  r.pass(10_000);
  const a = r.at.slice(n);
  assert.ok(a.length > 30 && a.length <= 10_000 / STEP_MS + 2, String(a.length));
});

test("away from the studio the pads are dim in the bank's colour, and dark when nobody has been there for a while", () => {
  const r = rig();
  r.lights.place(true, 1); r.lights.studio(all("on", "var(--k2)")); r.settle();
  r.lights.place(false, 1); r.pass(1000);
  assert.equal(new Set(r.last()).size, 1);
  const dim = bright(r.last()[0]);
  assert.ok(dim > 20 && dim < 80);
  r.pass(REST_MS + 1000);
  assert.deepEqual(r.last(), Array(16).fill("000000"));
  assert.equal(r.pending(), 0, "and the kiosk rests too");
  r.lights.touch(); r.settle();
  assert.equal(bright(r.last()[0]), dim, "somebody is here");
  r.pass(REST_MS + 1000);
  r.lights.hit(2); r.settle();
  assert.equal(bright(r.last()[2]), 255, "and a hit is answered from the dark");
});

test("the pad's own bank decides the colour, for that is what a hit will play", () => {
  const r = rig();
  r.lights.place(false, 0); r.pass(1000);
  const one = r.last();
  r.lights.padBank = 1; r.lights.touch(); r.lights.place(false, 2); r.pass(1000);
  assert.notDeepEqual(r.last(), one);
  const two = r.last();
  r.lights.place(false, 1); r.pass(1000);
  assert.deepEqual(r.last(), two);
});

test("the microphone covers nothing a game says; outside one the dim pads rise with his voice", () => {
  const r = rig(), board = el();
  r.lights.place(true, 0); r.lights.studio(all("here")); r.settle();
  const quiet = bright(r.last()[0]);
  r.lights.voice(1); r.settle();
  assert.ok(bright(r.last()[0]) > quiet);
  r.lights.game(board, all("here", "var(--c1)")); r.pass(3000);
  const game = r.last();
  r.lights.voice(0); r.settle(); r.lights.voice(0.7); r.settle();
  assert.deepEqual(r.last(), game);
});

test("a new way to the helper gets the picture again", () => {
  const r = rig();
  const n = r.sent.length, was = r.last();
  r.lights.connect(null); r.lights.connect(r.out); r.settle();
  assert.deepEqual(r.sent.slice(n), [null, was]);
});
