import { test } from "node:test";
import assert from "node:assert/strict";
import { refrainOf, wordsOf } from "./refrain.ts";

// Every song here is invented: no words of a real record belong in the repo.
const song = (...l: [number, string][]) => l.map(([t, text]) => ({ t, text }));

test("the words, small, and what is said over and over is said once", () => {
  assert.deepEqual(wordsOf("Hopp, hopp, HOPP over bekken!"), ["hopp", "over", "bekken"]);
  assert.deepEqual(wordsOf("Kom igjen, kom igjen"), ["kom", "igjen"]);
  assert.deepEqual(wordsOf("Vi hopper (hopp!)"), ["vi", "hopper"]);
  assert.deepEqual(wordsOf("(Hopp!)"), ["hopp"], "a shout from the choir alone is a line too");
  assert.deepEqual(wordsOf("♪"), []);
});

test("the line that comes back most, and when", () => {
  const r = refrainOf(song([5, "Det var en gang en traktor"], [12, "Traktoren er rød!"], [20, "Den kjørte over jordet"], [30, "Traktoren er rød"], [40, "Bonden lo og bonden sang"], [55, "Traktoren er rød"]))!;
  assert.equal(r.phrase, "traktoren er rød");
  assert.deepEqual(r.calls.map((c) => c.t), [12, 30, 55]);
  assert.ok(r.calls.every((c) => c.end > c.t && c.end - c.t <= 6));
});

test("whole words only: a line inside another counts, a word inside another does not", () => {
  const s = refrainOf(song([1, "Mer is"], [10, "Mer is"], [20, "Mer isbjørn"], [30, "Mer is"]))!;
  assert.deepEqual(s.calls.map((c) => c.t), [1, 10, 30]);
});

test("a refrain that only ever stands inside longer lines is found", () => {
  const r = refrainOf(song([1, "Når sola går ned, da roper vi høyt"], [10, "Over fjell og over fjord, da roper vi høyt"], [20, "Alle sammen nå så da roper vi høyt"]))!;
  assert.match(r.phrase, /roper vi/);
  assert.equal(r.calls.length, 3);
});

test("a refrain of two lines is one call, and so are lines in one breath", () => {
  const two = refrainOf(song([0, "Se på månen"], [3, "Den er av ost og smør"], [20, "Et vers om natta"], [30, "Se på månen"], [33, "Den er av ost og smør"], [50, "Et vers om stjerner"], [60, "Se på månen"], [63, "Den er av ost og smør"]))!;
  assert.equal(two.calls.length, 3);
  assert.ok(two.calls.every((c) => c.at.length === 2));
});

test("a long refrain is cut in calls, so that the show can grow", () => {
  const r = refrainOf(song(...Array.from({ length: 12 }, (_, i) => [i * 3, "Alle sammen hopp"] as [number, string])))!;
  assert.ok(r.calls.length >= 3, String(r.calls.length));
  assert.ok(r.calls.every((c) => c.end - c.t <= 10));
  assert.deepEqual(r.calls.flatMap((c) => c.at), Array.from({ length: 12 }, (_, i) => i * 3), "no line is lost or shouted twice");
  for (let i = 1; i < r.calls.length; i++) assert.ok(r.calls[i].t >= r.calls[i - 1].end);
});

test("no refrain: no timing, nothing that comes back, or only a sound of two letters", () => {
  assert.equal(refrainOf([{ t: null, text: "Hopp nå" }, { t: null, text: "Hopp nå" }, { t: null, text: "Hopp nå" }]), null);
  assert.equal(refrainOf(song([1, "En"], [5, "To små griser"], [9, "Tre bukkene bruse"])), null);
  assert.equal(refrainOf(song([1, "Å å"], [5, "Å"], [9, "Å å å"])), null);
  assert.equal(refrainOf([]), null);
});
