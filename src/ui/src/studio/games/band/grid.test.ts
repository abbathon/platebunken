// The band's grid rules (grid.ts): everything lands on the bar, nothing is lost, undo takes it back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { History, audible, idle, land, lane, press, relane, restore, scene, snap, stopAll, toggleSolo, type Lane } from "./grid.ts";

const filled = (kind: Lane["kind"], slots = [1, 1, 1, 1]): Lane<number> => ({ ...lane<number>(kind), slots: slots.map((x) => (x ? x : null)) });

test("a press waits for the bar; a second press on the playing clip stops it there", () => {
  const t = filled("drums");
  press(t, 0);
  assert.equal(t.playing, -1, "nothing mid-bar");
  assert.equal(t.queued, 0);
  land([t]);
  assert.equal(t.playing, 0);
  assert.equal(t.queued, undefined);
  press(t, 0);
  assert.equal(t.queued, -1);
  land([t]);
  assert.equal(t.playing, -1);
});

test("pressing the waiting clip again stops it waiting; another clip replaces it", () => {
  const t = filled("bass");
  press(t, 1); press(t, 1);
  assert.equal(t.queued, undefined);
  press(t, 1); press(t, 2);
  assert.equal(t.queued, 2);
});

test("an empty slot does nothing (nothing fails, nothing stops)", () => {
  const t = filled("voice", [0, 0, 0, 0]);
  press(t, 0);
  assert.equal(t.queued, undefined);
  assert.equal(t.playing, -1);
});

test("a row starts that row on every track; a track with nothing there stops", () => {
  const a = filled("drums"), v = filled("voice", [1, 0, 0, 0]);
  v.playing = 0;
  scene([a, v], 1);
  land([a, v]);
  assert.equal(a.playing, 1);
  assert.equal(v.playing, -1);
  stopAll([a, v]);
  land([a, v]);
  assert.ok(idle([a, v]));
});

test("a slot that emptied before the bar stops its track instead of playing nothing", () => {
  const t = filled("record");
  press(t, 3);
  t.slots[3] = null;
  land([t]);
  assert.equal(t.playing, -1);
});

test("mute and solo: tap mutes one, hold hears one alone, hold again brings everyone back", () => {
  const ls = [filled("drums"), filled("bass"), filled("chords")];
  ls[1].muted = true;
  assert.deepEqual([0, 1, 2].map((i) => audible(ls, null, i)), [true, false, true]);
  let solo = toggleSolo(null, 2);
  assert.deepEqual([0, 1, 2].map((i) => audible(ls, solo, i)), [false, false, true]);
  solo = toggleSolo(solo, 2);
  assert.equal(solo, null);
  assert.equal(audible(ls, null, 7), false, "no such track");
});

test("undo puts back what played (at the next bar), who was muted, the solo and the style", () => {
  const ls = [filled("drums"), filled("bass")];
  ls[0].playing = 0;
  const h = new History();
  h.push(snap(ls, null, 2));
  press(ls[0], 0); press(ls[1], 3); ls[1].muted = true;
  land(ls);
  assert.deepEqual(ls.map((t) => t.playing), [-1, 3]);
  const back = restore(ls, h.pop()!);
  assert.deepEqual(ls.map((t) => t.queued), [0, -1], "queued, not jumped");
  assert.equal(ls[1].muted, false);
  assert.deepEqual(back, { solo: null, style: 2 });
  land(ls);
  assert.deepEqual(ls.map((t) => t.playing), [0, -1]);
});

test("a snapshot counts a press made a moment ago as done", () => {
  const ls = [filled("drums")];
  press(ls[0], 2);
  assert.deepEqual(snap(ls, null, 0).playing, [2]);
});

test("undo keeps the last twenty steps; a solo on a track that went is dropped", () => {
  const h = new History();
  for (let i = 0; i < 25; i++) h.push({ playing: [i], muted: [false], solo: null, style: 0 });
  assert.equal(h.length, 20);
  assert.deepEqual(h.pop()!.playing, [24]);
  const ls = [filled("drums")];
  assert.equal(restore(ls, { playing: [0], muted: [false], solo: 3, style: 0 }).solo, null);
});

test("relane keeps each track as it was when the microphone comes or goes", () => {
  const d = filled("drums"); d.playing = 2; d.vol = 0.3;
  const r = filled("record");
  const made: string[] = [];
  const next = relane([d, r], ["drums", "voice", "record"], (k) => { made.push(k); return filled(k, [0, 0, 0, 0]); });
  assert.equal(next[0], d);
  assert.equal(next[2], r);
  assert.deepEqual(made, ["voice"]);
  assert.deepEqual(relane(next, ["drums", "record"], () => { throw new Error("no new track"); }), [d, r]);
});
