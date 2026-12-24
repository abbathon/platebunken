import test from "node:test";
import assert from "node:assert/strict";
import { Hands } from "./hands.ts";
import { gateAt, wahAt, type Bend } from "./bend.ts";
import { headAt, type Deck, type Head } from "./punch.ts";

/** A sound that only writes down what it was told. */
function set() {
  const told: string[] = [], bent: boolean[] = [];
  let head: Head | null = null;
  const bend = {
    song: () => {}, loud: () => 1,
    head: (h: Head, at: number) => { head = h; told.push(`head ${h.cut ? "cut" : "-"} ${h.turn?.kind ?? "-"} ${at.toFixed(2)}`); },
    dykk: (k: string | null, _d: Deck, at: number) => told.push(`dykk ${k} ${at.toFixed(2)}`),
    rom: (k: string | null, at: number) => told.push(`rom ${k} ${at.toFixed(2)}`),
    press: (v: number) => told.push(`press ${v}`), bent: (on: boolean) => { bent.push(on); },
  } as unknown as Bend;
  const hands = new Hands(bend), deck: Deck = { t0: 0, len: 4, beat: 0.5 };
  hands.song(deck, null as unknown as AudioBuffer, 0);
  return { hands, told, bent, deck, head: () => head! };
}

test("the sound hears of a column only when that column changes", () => {
  const { hands, told } = set();
  hands.press(1, 1); hands.press(2, 2); hands.press(3, 3); hands.settle(3.5);
  assert.deepEqual(told, ["head - scratch 1.00", "dykk water 2.00", "rom one 3.00"]);
  hands.letGo(2, 4);
  assert.deepEqual(told.slice(3), ["dykk null 4.00"]);
});

test("the newest in a column, and the earlier back as it was", () => {
  const { hands, told, head } = set();
  hands.press(0, 1); const first = head().cut;
  hands.press(8, 2); hands.letGo(8, 3);
  assert.equal(head().cut, first);
  hands.letGo(0, 4);
  assert.equal(told.at(-1), "head - - 4.00");
});

test("a tap ends by itself a beat after it", () => {
  const { hands, told } = set();
  hands.press(13, 1); hands.letGo(13, 1.08); hands.settle(1.3);
  assert.equal(hands.sounding(13), true);
  hands.settle(1.51);
  assert.equal(hands.sounding(13), false);
  assert.deepEqual(told, ["head - back 1.00", "head - - 1.51"]);
});

test("everything let go at once: the song, dry", () => {
  const { hands, told, bent } = set();
  for (let i = 0; i < 16; i++) hands.press(i, 1 + i / 100);
  told.length = 0;
  hands.clear(2);
  assert.deepEqual(told, ["head - - 2.00", "dykk null 2.00", "rom null 2.00"]);
  assert.deepEqual(bent, [true, false], "held, and then the record untouched");
});

test("the picture is told what is heard, when it is heard", () => {
  const { hands, deck } = set();
  hands.press(13, 2); hands.letGo(13, 3);
  assert.equal(hands.shotAt(1.9).head.turn, null, "pressed, and not yet in the loudspeaker");
  const shot = hands.shotAt(2.5);
  assert.equal(shot.head.turn?.kind, "back");
  assert.ok(Math.abs(headAt(shot.head, 2.5) - 1.5) < 1e-9);
  assert.ok(Math.abs(headAt(hands.shotAt(3.5).head, 3.5) - (3.5 - deck.t0)) < 1e-9, "back where the song is");
});

test("his own record coming in: what he holds is still the old one's, and letting go is the new one", () => {
  const { hands } = set();
  hands.press(13, 5);
  const next: Deck = { t0: 6, len: 8, beat: 0.6 };
  hands.song(next, null as unknown as AudioBuffer, 6);
  assert.equal(hands.deckAt(5.9).beat, 0.5);
  assert.equal(hands.deckAt(6).beat, 0.6);
  assert.equal(hands.shotAt(6.5).head.turn?.deck.beat, 0.5);
  hands.letGo(13, 7);
  assert.equal(headAt(hands.shotAt(7.5).head, 7.5), 1.5);
});

test("times never run backwards, whatever order the hits come in", () => {
  const { hands, told } = set();
  hands.press(2, 2); hands.press(3, 1.99);
  assert.deepEqual(told, ["dykk water 2.00", "rom one 2.00"]);
});

test("the gate is open for half its round and shut for half, with no step; the wah opens and shuts", () => {
  const at = Array.from({ length: 1001 }, (_, i) => gateAt((i / 1000) * 0.25, 0.25));
  assert.ok(at[200] === 1 && at[800] === 0 && at[0] === 0);
  for (let i = 1; i < at.length; i++) assert.ok(Math.abs(at[i] - at[i - 1]) <= 0.051);
  assert.ok(wahAt(0) < 1e-9 && wahAt(0.3) > 0.999 && wahAt(0.9999) < 0.001);
});
