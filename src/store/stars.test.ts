/** The star rule and the level that fits (stars.ts), over many histories. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { advice, after, fitting, nextStar, NONE, standing, STAR_NAME, type Result } from "./stars.ts";

/** "9/1 10/3" is nine right on day 1 and ten on day 3; an "o" after it, a round under the old rule. */
const days = (s: string): Result[] => s.split(" ").filter(Boolean).map((x) => {
  const [, right, day, old] = /^(\d+)\/(\d+)(o?)$/.exec(x)!;
  return { right: Number(right), asked: 10, day: `2026-12-${day.padStart(2, "0")}`, ...(old ? { old: true } : {}) };
});
const stars = (s: string) => standing(days(s)).stars;

test("★ for a finished round, ★★ for eight of ten, ★★★ for nine of ten on two different days", () => {
  const says: [string, number][] = [
    ["", 0], ["0/1", 1], ["7/1", 1], ["8/1", 2], ["9/1", 2], ["10/1", 2],
    ["10/1 10/1 10/1", 2], // the same day over and over is one day
    ["9/1 9/2", 3], ["9/1 10/9", 3], ["9/1 3/2 9/3", 3], ["8/1 8/2 8/3", 2], ["9/1 8/2", 2], ["7/1 7/2 7/3 7/4", 1],
  ];
  for (const [history, want] of says) assert.equal(stars(history), want, history || "nothing played");
});

test("a round under the old rule keeps what it gave, and counts for the new one too", () => {
  const says: [string, number][] = [
    ["10/1o", 3], ["8/1o", 2], ["6/1o", 1], ["5/1o", 1], ["9/1o 9/2o", 3], ["9/1o 9/2", 3], ["9/1o", 2], ["9/1o 9/1", 2], ["10/1o 0/2", 3],
  ];
  for (const [history, want] of says) assert.equal(stars(history), want, history);
});

test("no round ever takes a star away, whatever came before it", () => {
  let n = 1;
  const next = () => (n = (n * 48271) % 2147483647);
  for (let k = 0; k < 400; k++) {
    let s = NONE;
    for (let i = 0; i < 12; i++) {
      const b = after(s, { right: next() % 11, asked: 10, day: `2026-12-${10 + (next() % 5)}`, ...(next() % 3 ? {} : { old: true }) });
      assert.ok(b.stars >= s.stars && b.stars >= 1 && b.stars <= 3);
      s = b;
    }
  }
  assert.deepEqual(after({ stars: 3, nine: null }, { right: 0, asked: 0, day: "2026-12-24" }), { stars: 3, nine: null }, "nothing asked is no round");
});

test("the order the rounds come in does not matter: a late one from yesterday counts as yesterday's", () => {
  assert.equal(stars("9/2 9/1"), 3);
  assert.equal(stars("9/1 4/3 9/2"), 3);
});

test("a round shorter than ten is judged by its share", () => {
  assert.equal(standing([{ right: 4, asked: 5, day: "a" }]).stars, 2);
  assert.equal(standing([{ right: 4, asked: 5, day: "a" }]).nine, null, "four of five is not nine of ten");
});

test("what the next star takes, in one line at every step", () => {
  assert.equal(nextStar(NONE), "Første stjerne: spill en hel runde.");
  assert.match(nextStar(standing(days("4/1"))), /8 av 10/);
  assert.match(nextStar(standing(days("8/1"))), /9 av 10 riktige, på to forskjellige dager/);
  assert.match(nextStar(standing(days("9/1"))), /9 av 10 riktige en annen dag også/);
  assert.equal(nextStar(standing(days("9/1 9/2"))), "Du har alle tre stjernene.");
  assert.deepEqual([...STAR_NAME], ["", "Øvd", "Kan det", "Kan det godt"]);
});

test("the level that fits: norsk starts at 3., the rest at 2., and two rounds at a level say otherwise", () => {
  /** "2:9 2:10" is nine right at 2. trinn, then ten. */
  const r = (s: string) => s.split(" ").filter(Boolean).map((x) => { const [level, right] = x.split(":").map(Number); return { level, right, asked: 10, day: "d" }; });
  const says: [string, string, number][] = [
    ["matte", "", 2], ["norsk", "", 3], ["engelsk", "", 2],
    ["matte", "2:10", 2], ["matte", "2:9 2:10", 3], ["matte", "2:9 2:10 3:1", 3], ["matte", "2:9 2:10 3:1 3:3", 2],
    ["norsk", "2:10 2:10", 3], ["norsk", "2:10 2:10 3:9 3:9", 4], ["norsk", "3:2 3:3", 2],
    ["norsk", "2:10 2:5", 2], // not all there yet at 2.: that is where she is
    ["matte", "7:2 7:1", 2], ["matte", "7:5 7:4", 2], // trying the biggest is no reason to be sent there
    ["matte", "5:7 5:8", 5], ["matte", "5:7 5:8 2:10 2:10", 5], // an easy one for fun does not pull her down
    ["matte", "4:9 3:9", 2], // one round at each says nothing
  ];
  for (const [subject, rounds, want] of says) assert.equal(fitting(subject, r(rounds)), want, `${subject} ${rounds}`);
});

test("the parent's line of advice needs two rounds in a row, and says how many", () => {
  assert.equal(advice(days("9/1")), null);
  assert.deepEqual(advice(days("4/1 9/2 10/3 9/4")), { way: "up", rounds: 3 });
  assert.deepEqual(advice(days("9/1 3/2 0/3")), { way: "down", rounds: 2 });
  assert.equal(advice(days("9/1 9/2 5/3")), null, "the last round counts");
  assert.equal(advice([]), null);
});
