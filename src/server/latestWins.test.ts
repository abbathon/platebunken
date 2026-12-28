/**
 * The latest tap wins (latestWins.ts).
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SKIPPED, latestWins } from "./latestWins.ts";

const later = () => { let done!: () => void; const p = new Promise<void>((r) => (done = r)); return { p, done }; };

test("one at a time per player; taps while it runs collapse to the newest", async () => {
  const run = latestWins();
  const ran: string[] = [];
  const gate = later();
  const a = run("p1", async () => { ran.push("a"); await gate.p; return "a"; });
  const b = run("p1", async () => { ran.push("b"); return "b"; });
  const c = run("p1", async () => { ran.push("c"); return "c"; });
  await Promise.resolve();
  assert.deepEqual(ran, ["a"], "nothing else is sent while the first is waiting on MA");
  gate.done();
  assert.equal(await a, "a");
  assert.equal(await b, SKIPPED);
  assert.equal(await c, "c");
  assert.deepEqual(ran, ["a", "c"]);
});

test("a failure does not block the next tap", async () => {
  const run = latestWins();
  const a = run("p1", async () => { throw new Error("Timed out"); });
  const b = run("p1", async () => "b");
  await assert.rejects(a);
  assert.equal(await b, "b");
});

test("players are independent", async () => {
  const run = latestWins();
  const gate = later();
  const a = run("p1", async () => { await gate.p; return "a"; });
  const other = await run("p2", async () => "x");
  assert.equal(other, "x", "her speaker is not held up by his");
  gate.done();
  assert.equal(await a, "a");
});

test("what goes behind waits for every tap, one between each, and takes no tap's place", async () => {
  const run = latestWins();
  const ran: string[] = [];
  const gate = later();
  const first = run.behind("p1", async () => { ran.push("songs 4-15"); await gate.p; });
  const second = run.behind("p1", async () => { ran.push("songs 16-27"); throw new Error("not found"); });
  const third = run.behind("p1", async () => { ran.push("songs 28-39"); });
  const next = run("p1", async () => { ran.push("next"); return "next"; });
  await Promise.resolve();
  assert.deepEqual(ran, ["songs 4-15"]);
  gate.done();
  await first;
  assert.equal(await next, "next", "her tap was not skipped for them");
  await assert.rejects(second);
  await third;
  assert.deepEqual(ran, ["songs 4-15", "next", "songs 16-27", "songs 28-39"]);
});
