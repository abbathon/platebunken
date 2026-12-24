import { test } from "node:test";
import assert from "node:assert/strict";
import { SONGS, padOfMidi } from "../../../songs.ts";
import {
  FASTEST, HUM_AFTER, LIGHT_AFTER, Pace, SLOWEST, Walk, bandBetween, freeChord, memoryFrom, nextTurn, patienceAfter, patienceOf, pieceId, stepsFor,
  type Memory, type Patience, type Tally,
} from "./trail.ts";

const song = (id: string) => SONGS.find((s) => s.id === id)!;
const bear = song("bjornen"), lisa = song("lisa");
/** Every piece of a song at one patience. */
const all = (id: string, p: Patience): Memory => Object.fromEntries(song(id).pieces.map((_, k) => [pieceId(song(id), k), p]));
const turn = (id = "bjornen", m: Memory = {}, now = 0) => { const w = new Walk(song(id), m); w.turn(0, w.song.notes.length, now); return w; };
/** Plays the notes from..to right, each `late` seconds after the light would have come (negative: before it). Returns the time after. */
function play(w: Walk, count: number, late: number, t: number): number {
  for (let k = 0; k < count; k++) { t = Math.max(t + 0.1, w.lightAt + late); w.hit(w.due!.pad, t); }
  return t;
}

test("the right pad moves on, another stands still and still sounds its own note", () => {
  const w = turn();
  assert.equal(w.hit(4, 0).kind, "right");
  assert.equal(w.hit(4, 0.4).kind, "right");
  assert.equal(w.hit(4, 0.8).kind, "right");
  assert.equal(w.at, 3);   // 1 1 1, and now 3
  const again = w.hit(4, 1.2);
  assert.deepEqual([again.kind, again.loud, w.at], ["other", 1, 3]);
  const far = w.hit(15, 1.6);   // a pad the song does not use: softer, never silent
  assert.deepEqual([far.kind, far.loud, w.at], ["outside", 0.6, 3]);
  assert.deepEqual([w.hit(6, 2).kind, w.at], ["right", 4]);
});

test("a repeated note needs its own hit; two within a bounce are one", () => {
  const w = turn();
  assert.equal(w.hit(4, 1).kind, "right");
  assert.deepEqual([w.hit(4, 1.05).kind, w.at], ["bounce", 1]);
  assert.deepEqual([w.hit(4, 1.2).kind, w.at], ["right", 2]);
});

test("two pads at once, one of them right: on it goes, and the other is turned down", () => {
  const w = turn();
  assert.equal(w.hit(4, 1).kind, "right");
  assert.deepEqual([w.hit(5, 1.03).kind, w.hit(5, 1.2).kind], ["near", "other"]);
  // The other one first: it is softened when the right one lands.
  const v = turn();
  assert.equal(v.hit(5, 1).kind, "other");
  const r = v.hit(4, 1.04);
  assert.deepEqual([r.kind, r.soften], ["right", true]);
  // A whole hand never runs along the trail: the next note, down with this one, was not played.
  const x = turn("lisa");
  assert.equal(x.hit(4, 1).kind, "right");
  assert.deepEqual([x.hit(5, 1.02).kind, x.hit(6, 1.04).kind, x.at], ["near", "near", 1]);
});

test("the help comes when the note before is over, and later the better he knows the piece", () => {
  for (const p of [1, 2, 3] as Patience[]) {
    const w = turn("bjornen", all("bjornen", p), 10);
    assert.equal(w.hint(10 + LIGHT_AFTER[p] - 0.01).light, false, `${p}`);
    assert.equal(w.hint(10 + LIGHT_AFTER[p] + 0.01).light, true, `${p}`);
  }
  assert.equal(turn("bjornen", {}, 10).hint(10).light, true);   // the first time: at once
  // Patience 2, a quarter note at 90 beats a minute: hum 1.0 s and light 1.8 s after its end.
  const w = turn("lisa", all("lisa", 2));
  const beat = 60 / 90, five = lisa.notes.findIndex((n) => n.len === 2);
  let t = 0;
  for (let k = 0; k < five; k++) { w.hit(w.due!.pad, t); t += beat / 2; }
  w.hit(w.due!.pad, t);   // the first quarter
  assert.ok(Math.abs(w.pace.bpm - 90) < 1e-6);
  const over = t + beat;
  assert.deepEqual(w.hint(over + 0.99), { light: false, hum: false });
  assert.deepEqual(w.hint(over + 1.01), { light: false, hum: true });
  assert.deepEqual(w.hint(over + 1.02), { light: false, hum: false });   // hummed once
  assert.equal(w.hint(over + 1.79).light, false);
  assert.equal(w.hint(over + 1.81).light, true);
});

test("sound leads: where there is a hum, it comes well before the light", () => {
  HUM_AFTER.forEach((h, p) => { if (h !== null) assert.ok(LIGHT_AFTER[p] - h >= 0.8); });
  assert.deepEqual([...LIGHT_AFTER].sort((a, b) => a - b), LIGHT_AFTER);
});

test("patience: one step at a time, up when he found most himself, down when under half", () => {
  const t = (x: Partial<Tally>): Tally => ({ fresh: 4, found: 0, right: 8, wrong: 0, ...x });
  assert.equal(patienceAfter(1, t({ found: 3 })), 2);
  assert.equal(patienceAfter(1, t({ found: 2 })), 1);
  assert.equal(patienceAfter(2, t({ found: 1 })), 1);
  assert.equal(patienceAfter(3, t({ found: 4 })), 3);              // never over 3
  assert.equal(patienceAfter(1, t({ found: 0 })), 1);              // full light never comes back
  for (const found of [0, 4]) assert.equal(patienceAfter(0, t({ found })), 1);   // the first time is one time
  assert.equal(patienceAfter(1, t({ found: 4, wrong: 9 })), 1);    // drumming is not knowing
  assert.equal(patienceAfter(2, t({ fresh: 0 })), 2);              // nothing to go by
});

test("repeats of the same pad do not count: they are free", () => {
  // Bjørnen's first piece asks for three pads (1, 3, 2, 4 with repeats between): he waits for the light on those, and knows the rest.
  const w = turn("bjornen", all("bjornen", 2));
  let t = 0;
  while (w.at < bear.pieces[0].to) { t = w.due!.fresh ? w.lightAt + 0.1 : t + 0.3; w.hit(w.due!.pad, t); }
  assert.equal(patienceOf(w.memory, bear, 0), 1);
});

test("what he learns in the first line he has in the last: the same piece", () => {
  const w = turn("bjornen", all("bjornen", 1));
  const n = bear.pieces[0].to;
  play(w, n, -0.2, 0);
  assert.equal(patienceOf(w.memory, bear, 0), 2);
  assert.equal(patienceOf(w.memory, bear, 4), 2);
  assert.equal(patienceOf(w.memory, bear, 1), 1);
});

test("a finished piece says so once, with its new patience", () => {
  const w = turn(), said: string[] = [];
  let t = 0;
  while (w.due) { const a = w.hit(w.due.pad, (t += 0.4)); if (a.done) said.push(a.done.id); }
  assert.deepEqual(said, bear.pieces.map((_, k) => pieceId(bear, k)));
});

test("Enter always finds the next note, so it neither teaches the light to wait nor to hurry", () => {
  const w = turn("lisa", all("lisa", 2));
  let t = 0, end = false;
  while (w.due) end = w.hit(w.due.pad, (t += 0.3), false).end;
  assert.ok(end);
  assert.deepEqual(w.memory, all("lisa", 2));
});

test("his speed: the middle one of his last four gaps", () => {
  const p = new Pace(bear);
  assert.equal(p.bpm, bear.bpm * 0.85);   // before he has played: a little slower than the song
  for (let k = 0; k < 4; k++) p.gap(0.7, 2);
  assert.equal(Math.round(p.bpm), 86);
  p.gap(8, 2); p.gap(4.5, 2);   // a stop changes nothing, one long wait neither
  assert.equal(Math.round(p.bpm), 86);
  for (let k = 0; k < 4; k++) p.gap(4, 1);
  assert.equal(p.bpm, SLOWEST);
  for (let k = 0; k < 4; k++) p.gap(0.1, 4);
  assert.equal(p.bpm, FASTEST);
});

test("the creature's own playing is not his speed", () => {
  const w = turn("lisa");
  let t = 0;
  for (let k = 0; k < 4; k++) w.hit(w.due!.pad, (t += 0.35));
  const his = w.pace.bpm;
  w.turn(4, lisa.notes.length, t + 4);
  w.hit(w.due!.pad, t + 4.1);
  assert.equal(w.pace.bpm, his);
});

test("the band never plays his next note: nothing at it, nothing after it", () => {
  for (const s of SONGS) for (const [k, n] of s.notes.entries()) {
    const to = s.notes[k + 1]?.pos ?? s.length;
    for (const b of bandBetween(s, n.pos, to)) assert.ok(b.pos >= n.pos && b.pos < to, `${s.id} ${k}`);
  }
  // A quarter from the start of a bar: the low note with him, and a brush between.
  assert.deepEqual(bandBetween(lisa, 16, 18).map((b) => [b.pos, b.bass !== undefined, b.chord !== undefined]), [[16, true, false], [17, false, false]]);
  // Nothing falls out when he comes in on the half: 1.5 and 0.5.
  const bell = song("bjelleklang"), k = bell.notes.findIndex((n) => n.len === 1.5);
  const [a, b] = [bell.notes[k], bell.notes[k + 1]];
  assert.equal([...bandBetween(bell, a.pos, b.pos), ...bandBetween(bell, b.pos, b.pos + b.len)].length, 2);
});

test("a chord that changes inside the bar is heard where it changes", () => {
  const b = bandBetween(bear, 8, 12);   // bar 3: 1/5
  assert.deepEqual(b.filter((x) => x.bass !== undefined).map((x) => x.pos), [8, 10]);
  const free = bandBetween(bear, 0, 8, freeChord(bear)).filter((x) => x.bass !== undefined).map((x) => x.bass);
  assert.equal(new Set(free).size, 2);   // two chords, round and round
});

test("the first visit is the whole song, then piece by piece, then all of it, then free", () => {
  const s = stepsFor(bear, {}), kinds = s.map((x) => x.do);
  assert.deepEqual(s[0], { do: "hear", from: 0, to: bear.notes.length });
  assert.deepEqual(kinds.slice(1, 6), ["show", "turn", "show", "turn", "answer"]);
  assert.equal(kinds.filter((k) => k === "answer").length, 3);
  assert.deepEqual(kinds.slice(-4), ["intro", "walk", "free", "rest"]);
});

test("a line that is sung twice in a row is played to him once, and then it is his twice", () => {
  const kinds = stepsFor(song("fader"), {}).map((x) => x.do);
  assert.deepEqual(kinds.slice(0, 5), ["hear", "show", "turn", "turn", "answer"]);
  assert.deepEqual(["show", "turn", "answer"].map((k) => kinds.filter((x) => x === k).length), [4, 8, 4]);
});

test("the next visit is one line to listen to, and only the pieces he still needs", () => {
  const s = stepsFor(bear, { ...all("bjornen", 2), [pieceId(bear, 2)]: 1 });
  assert.deepEqual(s[0], { do: "hear", ...bear.phrases[0] });
  assert.deepEqual(s.filter((x) => x.do === "show"), [{ do: "show", from: bear.pieces[2].from, to: bear.pieces[2].to }]);
  assert.deepEqual(stepsFor(bear, all("bjornen", 3)).map((x) => x.do), ["hear", "intro", "walk", "free", "rest"]);
});

test("a hit while the creature plays: his turn at once, from the start of that piece", () => {
  const s = stepsFor(bear, {});
  assert.deepEqual(s[nextTurn(s, 0)], { do: "turn", from: 0, to: bear.pieces[0].to });
  const show = s.findIndex((x, i) => i > 2 && x.do === "show");
  assert.deepEqual(s[nextTurn(s, show)], { do: "turn", from: bear.pieces[1].from, to: bear.pieces[1].to });
  assert.equal(s[nextTurn(s, s.findIndex((x) => x.do === "intro"))].do, "walk");
});

test("what was kept: rubbish in, a fresh start out", () => {
  for (const bad of [null, 7, "x", [], [1, 2], { a: 1 }, { [pieceId(bear, 0)]: 9 }, { [pieceId(bear, 0)]: "2" }]) assert.deepEqual(memoryFrom(bad, SONGS), {});
  const good = { ...all("bjornen", 2), ...all("fader", 3) };
  assert.deepEqual(memoryFrom(JSON.parse(JSON.stringify({ ...good, "bjornen: a line that was changed": 3 })), SONGS), good);
});

test("both fists for a minute: nothing breaks, and he may even get somewhere", () => {
  const w = turn("fader");
  let t = 0, r = 7;
  for (let k = 0; k < 1200; k++) {
    r = (r * 1103515245 + 12345) % 2147483648;
    const a = w.hit(r % 16, (t += 0.05));
    assert.ok(a.kind === "bounce" ? a.loud === 0 : a.loud >= 0.4);
    if (!w.due) w.turn(0, w.song.notes.length, t);
  }
  // Drumming never makes the light wait longer than after a first time.
  for (let k = 0; k < w.song.pieces.length; k++) assert.ok(patienceOf(w.memory, w.song, k) <= 1);
});

test("a key of the real keyboard an octave up is the same note to him", () => {
  assert.equal(padOfMidi(84) , 11);
  assert.equal(padOfMidi(60), 4);
});
