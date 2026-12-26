import { test } from "node:test";
import assert from "node:assert/strict";
import { STALE_MS, backWord, closesAt, inRound, qobuzLink, stale, tripLine, whenWord, type At } from "./tabletLogic.ts";

const ALL: At[] = ["wall", "hub", "levels", "play", "week", "step", "done", "room"];

test("the two tabs stand on the covers and the games' first page, and everywhere else there is a way back", () => {
  assert.deepEqual(ALL.filter((a) => backWord(a) === null), ["wall", "hub"]);
  assert.equal(backWord("levels"), "Alle spillene");
  assert.equal(backWord("play"), "Slutt");
});

test("a page that has slept for an hour is loaded anew, but never from under a round or a drawing", () => {
  assert.equal(stale(STALE_MS - 1, "wall"), false);
  assert.deepEqual(ALL.filter((a) => stale(STALE_MS, a)), ["wall", "hub", "levels", "done"]);
});

test("at bedtime the games close; a round has a quarter of an hour to end, and the covers stay", () => {
  assert.deepEqual(ALL.filter((a) => !closesAt(a, 0)), ["wall", "play", "week", "step"]);
  assert.deepEqual(ALL.filter((a) => !closesAt(a, 15)), ["wall"]);
  assert.ok(ALL.filter(inRound).every((a) => !closesAt(a, null)));
});

test("the line for a trip says ready only when everything is stored", () => {
  const now = new Date(2026, 11, 26, 14, 5), at = new Date(2026, 11, 26, 12, 40).getTime(), all = { lacks: 0, coversLack: 0, safe: true, at };
  const line = (o: object) => tripLine({ away: false, heard: at, waiting: 0, stored: all, ...o }, now);
  assert.equal(line({}), "Klar for tur: spillene virker uten nett. Sjekket i dag kl. 12.40.");
  assert.match(line({ stored: { ...all, safe: false } }), /Blir nettbrettet fullt, kan de forsvinne\.$/);
  for (const o of [{ lacks: 1 }, { coversLack: 1 }]) assert.match(line({ stored: { ...all, ...o } }), /^Ikke klar for tur ennå/);
  assert.equal(line({ stored: null }), "", "not known: nothing is said");
  assert.equal(line({ away: true }), "Uten nett. Sist hjemme i dag kl. 12.40.");
  assert.match(line({ away: true, waiting: 1 }), /Én runde sendes når du er hjemme igjen\.$/);
  assert.match(line({ away: true, waiting: 12, heard: null }), /^Uten nett\. 12 runder sendes/);
});

test("a time is said by its day", () => {
  const now = new Date(2027, 0, 1, 9, 0);
  assert.equal(whenWord(new Date(2027, 0, 1, 8, 5), now), "i dag kl. 8.05");
  assert.equal(whenWord(new Date(2026, 11, 31, 23, 0), now), "i går kl. 23.00");
  assert.equal(whenWord(new Date(2026, 11, 26, 12, 40), now), "26. desember kl. 12.40");
});

test("only a Qobuz record has a place in Qobuz's app", () => {
  assert.equal(qobuzLink("qobuz://album/abc123"), "https://open.qobuz.com/album/abc123");
  assert.equal(qobuzLink("qobuz--x1Y2://album/0001"), "https://open.qobuz.com/album/0001");
  for (const uri of ["library://album/7", "qobuz://playlist/7", "qobuz://album/a/../b"]) assert.equal(qobuzLink(uri), null, uri);
});
