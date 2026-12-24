import { test } from "node:test";
import assert from "node:assert/strict";
import { GROOVES, HANDS_REST_S, PLAYERS_PAD, accent, beatsPerBeat, hitsAt, isDrumNow, memberOf, padDoes, partsOf, sideOf, type Drum } from "./grooves.ts";

test("every groove: sixteen steps a part, at most two hits at one moment, a first part to play", () => {
  assert.equal(GROOVES.length, 8);
  assert.equal(new Set(GROOVES.map((g) => g.id)).size, 8);
  for (const g of GROOVES) for (const players of [1, 2] as const) {
    const parts = partsOf(g, players);
    for (const [drum, steps] of parts) {
      assert.match(steps, /^[x.]{16}$/, `${g.id} ${drum}`);
      assert.ok(steps.includes("x"), `${g.id} ${drum} is not empty`);
    }
    for (let s = 0; s < 16; s++) assert.ok(parts.filter((p) => hitsAt(p, s)).length <= 2, `${g.id} step ${s}`);
    assert.equal(new Set(parts.map((p) => p[0])).size, parts.length, `${g.id}: a drum has one player`);
    assert.ok(g.bpm >= 84 && g.bpm <= 126);
  }
});

test("steps go round: the seventeenth is the first, and the beats are the strong ones", () => {
  const kick = GROOVES[0].parts[0];
  assert.deepEqual([0, 1, 4, 16, 20, -16].map((s) => hitsAt(kick, s)), [true, false, true, true, true, true]);
  assert.ok(accent(0) > accent(2));
  assert.equal(accent(16), accent(0));
});

test("two players: both have something to do in every groove", () => {
  for (const g of GROOVES) for (const side of [0, 1] as const) {
    assert.ok(partsOf(g, 2).some(([d]) => sideOf(d) === side), `${g.id}, player ${side}`);
  }
});

test("his pads, one player: the drums nearest him as on bank 1, the eight grooves above, no pad with nothing", () => {
  const g = GROOVES[4];
  const drums = Array.from({ length: 16 }, (_, i) => padDoes(i, g, 1));
  assert.deepEqual(drums.slice(0, 4).map((d) => (d.does === "drum" ? d.drum : null)), ["kick", "snare", "hat", "open"]);
  assert.deepEqual(drums.slice(8).map((d) => (d.does === "groove" ? d.k : null)), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(drums[PLAYERS_PAD].does, "players");
  // Every part of every groove can be played.
  for (const q of GROOVES) for (const [d] of partsOf(q, 1)) {
    assert.ok(Array.from({ length: 8 }, (_, i) => padDoes(i, q, 1)).some((x) => x.does === "drum" && x.drum === d), `${q.id} ${d}`);
  }
});

test("his pads, two players: the left half is the foot, the right half the hands, the rest stays put", () => {
  for (const g of GROOVES) {
    for (const i of [0, 1, 4, 5]) assert.deepEqual(padDoes(i, g, 2), { does: "drum", drum: "kick", side: 0 });
    const right = [2, 3, 6].map((i) => padDoes(i, g, 2));
    assert.ok(right.every((d) => d.does === "drum" && d.side === 1));
    // Every one of the hands' parts has a pad, and no pad has a drum the groove does not.
    const has = new Set(right.map((d) => (d.does === "drum" ? d.drum : "kick"))), wants = partsOf(g, 2).map((p) => p[0]).filter((d) => sideOf(d) === 1);
    assert.deepEqual([...has].sort(), [...wants].sort(), g.id);
    for (let i = 7; i < 16; i++) assert.deepEqual(padDoes(i, g, 2), padDoes(i, g, 1));
  }
  // Klappen's drum to the left of Tikken's, as they stand on the stage.
  assert.deepEqual([2, 6, 3].map((i) => (padDoes(i, GROOVES[5], 2) as { drum: Drum }).drum), ["snare", "snare", "open"]);
});

test("the pad for one or two is a drum while the hands beside it are drumming", () => {
  assert.equal(isDrumNow(2, 0.3), true);
  assert.equal(isDrumNow(2, HANDS_REST_S + 0.1), false);
  assert.equal(isDrumNow(1, 0.1), false, "alone it always answers");
});

test("the record decides the speed, halved or doubled into what he can stamp to", () => {
  assert.deepEqual([84, 100, 126].map(beatsPerBeat), [1, 1, 1]);
  assert.equal(beatsPerBeat(60), 2);
  assert.equal(beatsPerBeat(180), 0.5);
  assert.equal(beatsPerBeat(140), 1, "fits neither way: 140 is nearer than 70");
  assert.equal(beatsPerBeat(158), 0.5);
  for (let bpm = 80; bpm <= 160; bpm++) { const b = bpm * beatsPerBeat(bpm); assert.ok(b >= 70 && b <= 146, `${bpm} → ${b}`); }
});

test("three in the band, and every drum is one of theirs", () => {
  assert.deepEqual((["kick", "tom", "tomHi", "snare", "clap", "floor", "hat", "open"] as Drum[]).map(memberOf), [0, 0, 0, 1, 1, 1, 2, 2]);
});
