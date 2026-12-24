import { test } from "node:test";
import assert from "node:assert/strict";
import { Hands, KEYS, KEY_HI, KEY_LO, MACHINE_MS, Playing, REST_MS, SOUNDS, WHITES, chordOf, codeNote, drawnKey, isBlack, keyBox, keyMiddle, keyNames, letterFor, noteName, roomLine, soundFor, soundKey } from "./synthenLogic.ts";

test("the drawn keys are the synth's: 27 from F to G, sixteen white, side by side with the black between them", () => {
  assert.equal(KEYS.length, 27);
  assert.equal(WHITES, 16);
  assert.deepEqual([noteName(KEY_LO), noteName(KEY_HI)], ["F", "G"]);
  const whites = KEYS.filter((n) => !isBlack(n)).map(keyBox);
  assert.deepEqual(whites.map((b) => b.x), Array.from({ length: 16 }, (_, i) => i));
  for (const n of KEYS.filter(isBlack)) {
    const b = keyBox(n), left = keyBox(n - 1), right = keyBox(n + 1);
    assert.ok(b.x > left.x + 0.4 && b.x + b.w < right.x + 0.6, `${n} lies over the crack between its neighbours`);
  }
  const mids = KEYS.map(keyMiddle);
  assert.deepEqual([...mids].sort((a, b) => a - b), mids, "higher is always further right");
  assert.ok(mids[0] > 0 && mids[26] < 1);
});

test("a note outside the drawing is the same note inside it, however far OCT has moved it", () => {
  assert.deepEqual([53, 79, 60].map(drawnKey), [53, 79, 60]);
  for (let n = 0; n <= 127; n++) {
    const k = drawnKey(n);
    assert.ok(k >= KEY_LO && k <= KEY_HI);
    assert.equal(noteName(k), noteName(n));
  }
});

test("the names are the ones in a Norwegian songbook: H, and B under it", () => {
  assert.deepEqual([60, 62, 64, 65, 67, 69, 71].map(noteName), ["C", "D", "E", "F", "G", "A", "H"]);
  assert.deepEqual([61, 63, 66, 68, 70].map(noteName), ["Ciss", "Diss", "Fiss", "Giss", "B"]);
  assert.deepEqual([keyNames(60), keyNames(63), keyNames(70)], [["C"], ["Diss", "Ess"], ["B", "Aiss"]], "a black key has both its names");
});

test("a chord is named while she holds it, in any order and any octave", () => {
  const name = (...n: number[]) => chordOf(n)?.name ?? null;
  assert.equal(name(60, 64, 67), "C-dur");
  assert.equal(name(64, 67, 72), "C-dur", "with E at the bottom");
  assert.equal(name(67, 60, 76, 72), "C-dur", "spread out, with C twice");
  assert.equal(name(57, 60, 64), "A-moll");
  assert.equal(name(65, 69, 72), "F-dur");
  assert.equal(name(55, 59, 62), "G-dur");
  assert.equal(name(62, 65, 69), "D-moll");
  assert.equal(name(58, 62, 65), "B-dur");
  assert.equal(name(59, 62, 66), "H-moll");
  assert.equal(name(63, 67, 70), "Ess-dur");
  assert.equal(name(61, 64, 68), "Ciss-moll");
  assert.deepEqual([name(55, 59, 62, 65), name(57, 60, 64, 67), name(60, 64, 67, 71)], ["G7", "Am7", "Cmaj7"]);
  assert.deepEqual([name(60, 65, 67), name(65, 67, 72), name(59, 62, 65), name(60, 64, 68)], ["Csus4", "Fsus2", "Hdim", "Caug"], "the lowest note is the root when two names fit");
  assert.deepEqual(chordOf([64, 67, 72]), { name: "C-dur", notes: ["E", "G", "C"] }, "its notes as she holds them, from the left");
});

test("all 24 plain chords have a name of their own, each in all three positions", () => {
  const seen = new Set<string>();
  for (let r = 0; r < 12; r++) {
    for (const third of [4, 3]) {
      const at = [[0, third, 7], [third, 7, 12], [7, 12, 12 + third]].map((c) => chordOf(c.map((s) => 53 + r + s))?.name);
      assert.equal(new Set(at).size, 1, String(at));
      assert.match(at[0]!, third === 4 ? /^[A-H][a-z]*-dur$/ : /^[A-H][a-z]*-moll$/);
      seen.add(at[0]!);
    }
  }
  assert.equal(seen.size, 24);
});

test("a chord's notes are spelled as in the songbook, and each is printed on a key", () => {
  const notes = (...n: number[]) => chordOf(n)!.notes.join(" ");
  assert.equal(notes(63, 67, 70), "Ess G B");
  assert.equal(notes(64, 68, 71), "E Giss H");
  assert.equal(notes(65, 68, 72), "F Ass C", "never F Giss C");
  assert.equal(notes(56, 60, 63), "Ass C Ess");
  assert.equal(notes(66, 70, 73), "Fiss Aiss Ciss");
  assert.equal(notes(70, 73, 77), "B Dess F");
  assert.equal(notes(63, 66, 70), "Ess Gess B");
  assert.equal(notes(55, 59, 62, 65), "G H D F");
  const printed = new Set(KEYS.flatMap(keyNames));
  for (let r = 0; r < 12; r++) for (const third of [4, 3]) for (const n of chordOf([53 + r, 53 + r + third, 60 + r])!.notes) assert.ok(printed.has(n), n);
});

test("what has no name is met with silence, never with a word about it", () => {
  for (const n of [[], [60], [60, 64], [60, 72, 84], [60, 61, 62], [60, 61, 62, 63, 64, 65]]) assert.equal(chordOf(n), null);
});

test("the sound: digits pick, arrows go round, everything else is left alone, and an unknown one is the piano", () => {
  assert.equal(SOUNDS.length, 8);
  assert.deepEqual(["1", "4", "8"].map((k) => soundKey(k, "piano")), ["piano", "spilledase", "katt"]);
  for (const k of ["9", "0", " ", "a", "Enter", "ArrowUp", "12"]) assert.equal(soundKey(k, "piano"), null, k);
  assert.equal(soundKey("ArrowLeft", "piano"), "katt");
  assert.equal(soundKey("ArrowRight", "katt"), "piano");
  let s = soundFor(null), n = 0;
  do { s = soundKey("ArrowRight", s)!; n++; } while (s !== "piano");
  assert.equal(n, 8);
  assert.deepEqual([soundFor("orgel"), soundFor("tuba"), soundFor(undefined)], ["orgel", "piano", "piano"]);
});

test("the computer's keyboard is a piano: A is C, the middle row is white and the row over it black", () => {
  assert.deepEqual(["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK"].map((c) => noteName(codeNote(c)!)), ["C", "D", "E", "F", "G", "A", "H", "C"]);
  for (const c of ["KeyW", "KeyE", "KeyT", "KeyY", "KeyU", "KeyO", "KeyP", "BracketLeft"]) assert.ok(isBlack(codeNote(c)!), c);
  // No key of the room's own is a note: Esc, Space, the arrows, the digits, + and −, and N for the names.
  for (const c of ["Escape", "Space", "ArrowLeft", "ArrowRight", "Digit1", "Digit8", "Minus", "Slash", "Equal", "KeyN", "Enter", "Tab"]) assert.equal(codeNote(c), null, c);
  const drawn = KEYS.map(letterFor);
  assert.equal(drawn.filter(Boolean).length, 19, "every letter that plays is printed on a drawn key");
  assert.deepEqual([letterFor(60), letterFor(76), letterFor(77), letterFor(78), letterFor(53)], ["A", "Ø", "Æ", "Å", null]);
});

test("a note held by two hands sounds once and ends with the last of them", () => {
  const h = new Hands();
  assert.deepEqual([h.down("synth", 60), h.down("tastatur", 60), h.down("synth", 60)], [true, false, false]);
  assert.deepEqual([h.up("synth", 60), h.up("synth", 60), h.up("tastatur", 60), h.up("tastatur", 60)], [false, false, true, false]);
  assert.deepEqual(h.notes, []);
});

test("the cable pulled out mid-chord ends what the synth held, and only that", () => {
  const h = new Hands();
  for (const n of [60, 64, 67]) h.down("synth", n);
  h.down("tastatur", 67); h.down("tastatur", 72);
  assert.deepEqual(h.clear("synth").sort(), [60, 64]);
  assert.deepEqual(h.notes.sort(), [67, 72]);
  assert.deepEqual(h.clear().sort(), [67, 72]);
  assert.deepEqual(h.clear(), []);
});

test("the room says one thing, kindly, and nothing while she plays", () => {
  for (const synth of [true, false]) for (const was of [true, false]) assert.equal(roomLine({ synth, was, played: true }), null);
  assert.equal(roomLine({ synth: true, was: true, played: false })!.head, "Spill på synthen");
  assert.equal(roomLine({ synth: false, was: false, played: false })!.head, "Spill på tastaturet");
  assert.match(roomLine({ synth: false, was: true, played: false })!.sub, /kabelen/);
  for (const synth of [true, false]) for (const was of [true, false]) { const l = roomLine({ synth, was, played: false })!; assert.doesNotMatch(l.head + l.sub, /feil|error|galt/i); }
});

test("playing keeps the room awake; an arpeggio left on by itself does not, for ever", () => {
  const p = new Playing();
  assert.equal(p.last, 0);
  // She plays for an hour, with a breath now and then.
  let t = 1000;
  for (let i = 0; i < 1200; i++) { for (let k = 0; k < 6; k++) p.note((t += 90)); t += REST_MS + 400; }
  assert.equal(p.last, t - REST_MS - 400);
  // The arpeggiator: a note every 125 ms and never a pause. It counts for ten minutes, and then no more.
  const from = (t += 5000);
  for (let i = 0; i < 40_000; i++) p.note((t += 125));
  assert.ok(p.last - from <= MACHINE_MS && p.last - from > MACHINE_MS - 200);
  p.note((t += REST_MS + 1));
  assert.equal(p.last, t, "a hand again");
});
