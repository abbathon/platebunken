/**
 * Her practice (practice.ts): each finished round of a game, her best stars per game and level,
 * and the week's summary for the parent.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { createProfile } from "./profiles.ts";
import { bestStars, practiceSummary, recordRound, starsFor } from "./practice.ts";

const SIS = "child_b";
const fresh = () => {
  const db = openStore(":memory:");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
};
const day = (d: number, h = 16) => new Date(2026, 11, d, h);

test("stars: three for all right, two for eight of ten, one for six, none below", () => {
  assert.equal(starsFor(10, 10), 3);
  assert.equal(starsFor(8, 10), 2);
  assert.equal(starsFor(6, 10), 1);
  assert.equal(starsFor(5, 10), 0);
  assert.equal(starsFor(0, 0), 0);
});

test("a round is kept with its game, subject and level; her best per game and level is what shows", () => {
  const db = fresh();
  assert.equal(recordRound(db, SIS, { game: "regn", subject: "matte", level: 2, right: 6, asked: 10, seconds: 200 }, day(1)), true);
  recordRound(db, SIS, { game: "regn", subject: "matte", level: 2, right: 10, asked: 10, seconds: 150 }, day(2));
  recordRound(db, SIS, { game: "regn", subject: "matte", level: 2, right: 7, asked: 10, seconds: 150 }, day(3));
  recordRound(db, SIS, { game: "ord", subject: "engelsk", level: 3, right: 8, asked: 10, seconds: 90 }, day(3));
  assert.deepEqual(bestStars(db, SIS), { "regn:2": 3, "ord:3": 2 });
});

test("nonsense is refused: an unknown subject, a level outside 1–10, more right than asked", () => {
  const db = fresh();
  assert.equal(recordRound(db, SIS, { game: "regn", subject: "gym", level: 2, right: 1, asked: 1, seconds: 5 }), false);
  assert.equal(recordRound(db, SIS, { game: "regn", subject: "matte", level: 12, right: 1, asked: 1, seconds: 5 }), false);
  assert.equal(recordRound(db, SIS, { game: "regn", subject: "matte", level: 2, right: 3, asked: 2, seconds: 5 }), false);
  assert.equal(recordRound(db, SIS, { game: "../x", subject: "matte", level: 2, right: 1, asked: 1, seconds: 5 }), false);
  assert.deepEqual(bestStars(db, SIS), {});
});

test("the week for the parent: minutes per subject, and per game how often and how well", () => {
  const db = fresh();
  recordRound(db, SIS, { game: "regn", subject: "matte", level: 2, right: 9, asked: 10, seconds: 240 }, day(1));
  recordRound(db, SIS, { game: "regn", subject: "matte", level: 3, right: 5, asked: 10, seconds: 360 }, day(5));
  recordRound(db, SIS, { game: "ord", subject: "engelsk", level: 2, right: 10, asked: 10, seconds: 120 }, day(6));
  recordRound(db, SIS, { game: "ord", subject: "engelsk", level: 2, right: 10, asked: 10, seconds: 120 }, new Date(2026, 10, 1));
  const s = practiceSummary(db, SIS, 7, day(7));
  assert.deepEqual(s.minutes, { matte: 10, engelsk: 2 });
  assert.deepEqual(s.games, [
    { game: "regn", subject: "matte", rounds: 2, right: 14, asked: 20, levels: [2, 3] },
    { game: "ord", subject: "engelsk", rounds: 1, right: 10, asked: 10, levels: [2] },
  ]);
});
