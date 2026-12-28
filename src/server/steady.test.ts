/**
 * What the server does by itself must not end it (steady.ts, review B2 and B3), and silence is what
 * the speaker says (silence.ts).
 *
 *   node --test src/server/steady.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { silence } from "./silence.ts";
import { sayOnce, steady } from "./steady.ts";

const HOUR = 3_600_000;

test("a timer's job that throws or rejects is a line in the log, once, and the timer goes on", async () => {
  for (const how of [() => { throw new Error("disk I/O error"); }, async () => { throw new Error("disk I/O error"); }]) {
    const lines: string[] = [];
    let ran = 0, broken = true;
    const tick = steady("light", () => { ran++; return broken ? how() : undefined; }, (m) => lines.push(m));
    for (let i = 0; i < 1000; i++) await tick();
    assert.deepEqual(lines, ["[light] ! disk I/O error"], "a second's timer must not fill the log");
    broken = false;
    await tick(); await tick();
    assert.deepEqual(lines.slice(1), ["[light] ! works again"]);
    assert.equal(ran, 1002);
  }
});

test("another fault is said, the same one again after an hour, and not at every change between two", () => {
  let now = 0;
  const lines: string[] = [];
  const say = sayOnce((m) => lines.push(m), () => now);
  say.fine();
  for (let i = 0; i < 100; i++) { say.fault("locked"); say.fault("full"); say.fine(); }
  assert.deepEqual(lines, ["locked", "full", "works again"]);
  now = HOUR;
  say.fault("full");
  assert.deepEqual(lines.slice(3), ["full"]);
});

test("a fault with a number in it is not new every time", () => {
  const lines: string[] = [];
  const say = sayOnce((m) => lines.push(m), () => 0);
  for (let i = 0; i < 1000; i++) say.fault(`row ${i} failed`);
  assert.ok(lines.length <= 10, `${lines.length} lines`);
});

test("index.ts starts no timer of its own: each is a steady one", () => {
  const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
  // The one that ends a slow shutdown is meant to end the process.
  const bare = source.split("\n").filter((l) => /\bset(Interval|Timeout)\(/.test(l) && !l.includes("process.exit(0)"));
  assert.deepEqual(bare, []);
});

test("silence: the level first, then the pause, and true only when the speaker is quiet", async () => {
  const did: string[] = [];
  const looks = [true, true, false];
  const quiet = await silence({
    low: async () => { did.push("low"); }, stop: async () => { did.push("stop"); }, playing: async () => { did.push("look"); return looks.shift()!; }, wait: async () => {},
  }, () => did.push("log"));
  assert.equal(quiet, true);
  assert.deepEqual(did, ["low", "stop", "look", "look", "look"]);
});

test("silence that did not come is a false with its reason, whatever failed", async () => {
  const no = async () => { throw new Error("Not connected"); };
  for (const [how, why] of [
    [{ low: async () => {}, stop: no, playing: async () => true }, "Not connected"],
    [{ low: no, stop: async () => {}, playing: async () => true }, "Not connected"],
    [{ low: async () => {}, stop: async () => {}, playing: no }, "Not connected"],
    [{ low: async () => {}, stop: async () => {}, playing: async () => true }, "the speaker still plays"],
  ] as const) {
    const lines: string[] = [];
    assert.equal(await silence({ ...how, wait: async () => {} }, (m) => lines.push(m)), false);
    assert.deepEqual(lines, [why]);
  }
});
