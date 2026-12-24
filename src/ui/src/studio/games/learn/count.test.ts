// Telletromma's counting rules (count.ts). The QC of 2026-12-04 found the count raced once the giant helped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Counting } from "./count.ts";

const beats = (c: Counting, n: number) => Array.from({ length: n }, () => c.beat());

test("his hits count one by one, and none past the number", () => {
  const c = new Counting(3);
  assert.deepEqual([c.hit(), c.hit(), c.hit(), c.hit()], [true, true, true, false]);
  assert.equal(c.k, 3);
  assert.ok(c.done);
  assert.equal(c.beat(), null);
});

test("he stops early: after two bars the giant taps the rest, counting on", () => {
  const c = new Counting(5);
  c.hit(); c.hit();
  assert.deepEqual(beats(c, 8), [null, null, null, null, null, null, null, null]);
  assert.ok(c.helping);
  assert.deepEqual(beats(c, 3), ["tap", "tap", "tap"]);
  assert.equal(c.k, 5);
  assert.ok(c.done);
  assert.equal(c.beat(), null);
});

test("once the giant helps, his hits are drumming along and do not count: the count never races", () => {
  const c = new Counting(6);
  c.hit();
  beats(c, 8);
  assert.ok(c.helping);
  assert.equal(c.beat(), "tap");                 // 2
  assert.deepEqual([c.hit(), c.hit(), c.hit()], [false, false, false]);
  assert.equal(c.k, 2);
  assert.equal(c.beat(), "tap");                 // 3: the giant goes on, one per beat
  assert.equal(c.k, 3);
});

test("never started: the number again after two bars, the giant after four", () => {
  const c = new Counting(2);
  const b = beats(c, 16);
  assert.equal(b[7], "remind");
  assert.equal(b.filter((x) => x === "remind").length, 1);
  assert.ok(c.helping);
  assert.equal(c.k, 0);
  assert.deepEqual(beats(c, 3), ["tap", "tap", null]);
});

test("a hit resets the wait, so steady slow drumming is never taken over", () => {
  const c = new Counting(4);
  for (let i = 0; i < 3; i++) { c.hit(); beats(c, 7); }
  assert.equal(c.helping, false);
  assert.equal(c.k, 3);
});

test("drumming wildly counts at the pace a number is said", () => {
  const c = new Counting(5);
  const counted = Array.from({ length: 20 }, (_, i) => c.hit(i * 0.05)).filter(Boolean).length;
  assert.ok(counted >= 4 && counted <= 5, String(counted));
  const slow = new Counting(3);
  assert.deepEqual([slow.hit(0), slow.hit(0.4), slow.hit(0.8)], [true, true, true]);
});
