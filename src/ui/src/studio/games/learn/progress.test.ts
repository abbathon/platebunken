// What comes next in the learning games (progress.ts), the words they may say (words.ts) and the
// count's scale (stage.ts countScale). None of it is ever shown to him.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ORDER, TELLE0, WINDOWS, afterCall, afterRound, easyCalls, isKnown, letterQueue, letters0, lettersFrom, pickNumber,
  showsWhere, store, swapOne, telleFrom,
} from "./progress.ts";
import { BOKSTAV_WORDS, LEARN_WORDS, LETTER_NAMES, NUMBER_WORDS, TELLE_WORDS, praise } from "./words.ts";
import { chordsOf, countScale } from "./scale.ts";

test("numbers: five rounds stopped on the number move the window up; a run of misses moves it down", () => {
  let s = TELLE0;
  for (let i = 0; i < 4; i++) s = afterRound(s, true);
  assert.equal(s.level, 0, "not on four rounds");
  s = afterRound(s, true);
  assert.deepEqual(s, { level: 1, hist: [] });
  for (let i = 0; i < 5; i++) s = afterRound(s, false);
  assert.deepEqual(s, { level: 0, hist: [] });
  for (let i = 0; i < 5; i++) s = afterRound(s, false);
  assert.equal(s.level, 0, "never below 1–3");
  assert.equal(s.hist.length, 5);
});

test("numbers: about three in four keeps the window where it is (the 75–80% band)", () => {
  let s = { level: 1, hist: [] as boolean[] };
  for (const x of [true, true, false, true, true, true, false, true, true, false, true, true]) s = afterRound(s, x);
  assert.equal(s.level, 1);
  assert.equal(s.hist.length, 8, "the last eight decide");
});

test("numbers: the top window is the top", () => {
  let s = { level: WINDOWS.length - 1, hist: [] as boolean[] };
  for (let i = 0; i < 6; i++) s = afterRound(s, true);
  assert.equal(s.level, WINDOWS.length - 1);
});

test("numbers: never the same number twice in a row", () => {
  for (let i = 0; i < 50; i++) {
    const n = pickNumber([1, 2, 3], 2);
    assert.notEqual(n, 2);
  }
  assert.equal(pickNumber([1, 2, 3], 3, () => 0), 1);
  assert.equal(pickNumber([4], 4), 4, "a window of one is that one");
});

test("letters: Språkløyper's order, with a name's letters first when there is one", () => {
  assert.deepEqual(letterQueue().slice(0, 8), ["I", "S", "O", "L", "E", "V", "A", "T"]);
  assert.equal(letterQueue().length, 29);
  const q = letterQueue("abba");
  assert.deepEqual(q.slice(0, 3), ["A", "B", "I"]);
  assert.equal(q.length, 29, "every letter once");
  assert.deepEqual(letters0().set, ["I", "S", "O", "L"]);
});

test("letters: after a round one creature gets the next letter, in turn, never one on stage", () => {
  let s = letters0();
  s = swapOne(s);
  assert.deepEqual(s.set, ["E", "S", "O", "L"]);
  s = swapOne(s);
  assert.deepEqual(s.set, ["E", "V", "O", "L"]);
  // Round the whole queue: always four different letters.
  for (let i = 0; i < 60; i++) { s = swapOne(s); assert.equal(new Set(s.set).size, 4); }
});

test("letters: his name's letters come first, on stage from the start and then in the name's order", () => {
  const q = letterQueue("Bøtte");   // a placeholder, not a child's name
  let s = letters0(q);
  assert.deepEqual(s.set, ["B", "Ø", "T", "E"]);
  s = swapOne(s, q);
  assert.deepEqual(s.set, ["I", "Ø", "T", "E"], "then Språkløyper's order");
  s = swapOne(s, q);
  assert.deepEqual(s.set, ["I", "S", "T", "E"]);
  const longer = letterQueue("Abcdefg");
  let t = letters0(longer);
  t = swapOne(t, longer);
  assert.deepEqual(t.set, ["E", "B", "C", "D"], "the fifth letter of the name is next");
  t = swapOne(t, longer);
  assert.deepEqual(t.set, ["E", "F", "C", "D"]);
});

test("letters: a name typed after he has played brings its new letters next, and what he knows stays known", () => {
  // Played before: I S O L, then E and V, with I known.
  let s = afterCall(afterCall(afterCall(swapOne(swapOne(letters0())), "I", true), "I", true), "I", true);
  assert.deepEqual(s.set, ["E", "V", "O", "L"]);
  assert.ok(isKnown(s, "I"));
  const q = letterQueue("Limvir");   // a placeholder: L, I, V had, M and R new
  s = lettersFrom(JSON.parse(JSON.stringify(s)), q);
  assert.deepEqual(s.set, ["E", "V", "O", "L"], "the stage he left");
  assert.ok(isKnown(s, "I"), "known stays known");
  s = swapOne(s, q);
  assert.equal(s.set[2], "M", "his name's first new letter");
  s = swapOne(s, q);
  assert.equal(s.set[3], "R");
  s = swapOne(s, q);
  assert.equal(s.set[0], "A", "then the rest, in Språkløyper's order, skipping what he has had");
  for (let i = 0; i < 60; i++) { s = swapOne(s, q); assert.equal(new Set(s.set).size, 4); }
  assert.equal(new Set(s.seen).size, 29, "every letter once before any comes round again");
});

test("letters: progress kept before letters were tracked as seen reads as Språkløyper's order so far", () => {
  const old = { set: ["E", "V", "O", "L"], next: 6, swaps: 2, hits: { I: 3 }, calls: [true] };
  const s = lettersFrom(old, letterQueue("Abc"));
  assert.deepEqual(s.seen, ["I", "S", "O", "L", "E", "V"]);
  assert.equal(swapOne(s, letterQueue("Abc")).set[2], "A", "his name's letters he has not had come next");
  assert.deepEqual(swapOne(lettersFrom(old)).set, ["E", "V", "A", "L"], "with no name, exactly as before");
});

test("letters: a known letter is called without a hint the first time; new ones always show where", () => {
  let s = letters0();
  assert.ok(showsWhere(s, "I", 1), "new: the creature waves");
  for (let i = 0; i < 3; i++) s = afterCall(s, "I", true);
  assert.ok(isKnown(s, "I"));
  assert.equal(showsWhere(s, "I", 1), false, "known: he listens");
  assert.ok(showsWhere(s, "I", 2), "the second call shows where");
  s = afterCall(s, "S", false);
  assert.equal(s.hits.S, undefined, "a late answer is not a first-call hit");
});

test("letters: when first calls go badly, every call shows where", () => {
  let s = letters0();
  for (let i = 0; i < 3; i++) s = afterCall(s, "I", true);
  for (let i = 0; i < 4; i++) s = afterCall(s, "S", false);
  assert.ok(easyCalls(s));
  assert.ok(showsWhere(s, "I", 1));
});

test("localStorage: what comes back is checked, and anything odd starts over", () => {
  assert.deepEqual(telleFrom(null), TELLE0);
  assert.deepEqual(telleFrom({ level: 9, hist: [true, "x", false] }), { level: WINDOWS.length - 1, hist: [true, false] });
  assert.deepEqual(telleFrom({ level: "2" }), TELLE0);
  assert.deepEqual(lettersFrom({ set: ["I", "I", "O", "L"] }), letters0());
  assert.deepEqual(lettersFrom({ set: ["I", "S", "O", "!"] }), letters0());
  const s = afterCall(swapOne(letters0()), "E", true);
  assert.deepEqual(lettersFrom(JSON.parse(JSON.stringify(s))), s);
});

test("localStorage: a store under its own key; a broken or missing storage only forgets", () => {
  const m = new Map<string, string>();
  const ls = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  const st = store("telle", telleFrom, ls);
  assert.deepEqual(st.load(), TELLE0);
  st.save({ level: 2, hist: [true] });
  assert.ok(m.has("studio-learn:telle"));
  assert.deepEqual(st.load(), { level: 2, hist: [true] });
  m.set("studio-learn:telle", "{not json");
  assert.deepEqual(st.load(), TELLE0);
  const broken = store("telle", telleFrom, { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("full"); } });
  assert.deepEqual(broken.load(), TELLE0);
  assert.doesNotThrow(() => broken.save(TELLE0));
  assert.deepEqual(store("telle", telleFrom, null).load(), TELLE0);
});

test("words: the numbers, the praise and the 29 letter names, and nothing else", () => {
  assert.equal(NUMBER_WORDS[3], "tre");
  assert.equal(praise(1, true), "Ett slag!");
  assert.equal(praise(3, true), "Tre slag!");
  assert.equal(praise(3, false), "Sammen ble det tre slag.");
  assert.equal(TELLE_WORDS.length, 30);
  assert.deepEqual(TELLE_WORDS.slice(0, 3), ["én", "to", "tre"], "the numbers first: they are needed at once");
  assert.equal(BOKSTAV_WORDS.length, 29);
  assert.deepEqual(Object.keys(LETTER_NAMES).sort(), [...ORDER].sort(), "a name for every letter in the queue");
  assert.equal(LEARN_WORDS.size, 59);
  assert.ok(LEARN_WORDS.has("ess") && LEARN_WORDS.has("ti"));
  assert.ok(!LEARN_WORDS.has("hei"));
});

test("the count climbs the record's major pentatonic, in its key", () => {
  assert.deepEqual(countScale([[60, 64, 67]]), [60, 62, 64, 67, 69, 72, 74, 76, 79, 81], "C major");
  assert.equal(countScale([[57, 60, 64]])[0], 60, "A minor counts in its relative major, C");
  assert.equal(countScale([[62, 65, 69]])[0], 65, "D minor: F");
  assert.deepEqual(chordsOf({ name: "tape" }), [[60, 64, 67]], "his record's own sound: no chords known, C");
  assert.deepEqual(chordsOf({ name: "hav" })[0], [57, 60, 64], "a demo beat: its own chords");
});
