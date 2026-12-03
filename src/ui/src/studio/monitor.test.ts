/**
 * The kiosk's side of the parent's studio monitor (monitor.ts): what is plugged in goes to the
 * server every few seconds, and raw MIDI only while a parent is looking.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FACTS_MS, RING, WATCH_MS, createMonitorClient, type MonitorFacts } from "./monitor.ts";

const FACTS: MonitorFacts = { devices: [], mics: [], mic: null, audio: null };

function rig() {
  let now = 0, seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const posts: Record<string, unknown>[] = [];
  let answer: { monitor?: boolean } | null = { monitor: false };
  const client = createMonitorClient({
    post: async (b) => { posts.push(b as unknown as Record<string, unknown>); return answer; },
    facts: () => FACTS,
    now: () => 1000 + now,
    setTimeout: (fn, ms) => { timers.set(++seq, { at: now + ms, fn }); return seq; },
    clearTimeout: (id) => { timers.delete(id as number); },
  });
  const advance = async (ms: number) => {
    const end = now + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      now = due[1].at;
      due[1].fn();
      await new Promise<void>((r) => setImmediate(r));
    }
    now = end;
  };
  const hit = (note: number, id = "JP1-0-0") =>
    client.raw({ device: 0, status: 0x99, data1: note, data2: 100 }, { index: 0, id, name: "JP-1" });
  return { client, posts, advance, hit, say: (a: typeof answer) => { answer = a; }, messages: (i: number) => posts[i].messages as { port: string; bytes: number[] }[] };
}
const settle = () => new Promise<void>((r) => setImmediate(r));

test("with nobody looking it says what is plugged in, seldom, and sends no MIDI", async () => {
  const r = rig();
  r.client.start();
  await settle();
  r.hit(36);
  assert.equal(r.posts.length, 1);
  assert.deepEqual(r.posts[0], { ...FACTS, messages: [] });
  await r.advance(FACTS_MS - 1);
  assert.equal(r.posts.length, 1);
  await r.advance(1);
  assert.equal(r.posts.length, 2);
  assert.deepEqual(r.messages(1), []);
  r.client.stop();
});

test("when a parent looks, the last messages go at once and then each new one, once", async () => {
  const r = rig();
  r.client.start();
  await settle();
  r.hit(36); r.hit(37, "JP1-0-1");
  r.say({ monitor: true });
  await r.advance(FACTS_MS);            // this report learns that someone is looking
  await r.advance(WATCH_MS);
  assert.deepEqual(r.messages(2).map((m) => [m.port, ...m.bytes]), [["JP1-0-0", 0x99, 36, 100], ["JP1-0-1", 0x99, 37, 100]]);
  r.hit(38);
  await r.advance(WATCH_MS);
  assert.deepEqual(r.messages(3).map((m) => m.bytes[1]), [38], "not the ones already sent");
  r.say({ monitor: false });
  await r.advance(WATCH_MS);
  const n = r.posts.length;
  r.hit(39);
  await r.advance(WATCH_MS * 3);
  assert.equal(r.posts.length, n, "back to the slow report once the parent has gone");
  r.client.stop();
});

test("only the newest messages are remembered", async () => {
  const r = rig();
  r.client.start();
  await settle();
  for (let i = 0; i < RING + 30; i++) r.hit(i % 128);
  r.say({ monitor: true });
  await r.advance(FACTS_MS + WATCH_MS);
  const sent = r.messages(2);
  assert.equal(sent.length, RING);
  assert.equal(sent[sent.length - 1].bytes[1], (RING + 29) % 128);
  r.client.stop();
});

test("a change in what is plugged in is reported soon, not at the next slow report", async () => {
  const r = rig();
  r.client.start();
  await settle();
  r.client.soon();
  await r.advance(WATCH_MS);
  assert.equal(r.posts.length, 2);
  r.client.stop();
});

test("a server that does not answer is asked again slowly, and a stopped monitor says nothing more", async () => {
  const r = rig();
  r.say(null);
  r.client.start();
  await settle();
  await r.advance(FACTS_MS);
  assert.equal(r.posts.length, 2);
  r.client.stop();
  await r.advance(FACTS_MS * 5);
  assert.equal(r.posts.length, 2);
});
