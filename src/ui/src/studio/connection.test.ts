/**
 * The page's link to the kiosk's MIDI helper, and what it tells the server.
 *
 * Both run with a fake socket and a fake clock, so the timing rules can be checked exactly:
 * the reconnect backoff that keeps a dev laptop with no helper quiet, and the activity reports
 * the server uses to duck or pause the record — which must always end in an "idle", or the
 * record stays quiet.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { backoffMs, decodeBank, studioConnection, type SocketLike } from "./connection.ts";
import { ActivityReporter, IDLE_MS, REPORT_MS } from "./activity.ts";
import type { StudioEvent } from "./midi.ts";

function clock() {
  let now = 0, seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    now: () => now,
    setTimeout: (fn: () => void, ms: number) => { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id; },
    clearTimeout: (id: number) => { timers.delete(id); },
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
    pending: () => timers.size,
  };
}

class FakeSocket implements SocketLike {
  static all: FakeSocket[] = [];
  binaryType = "";
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  readonly url: string;
  constructor(url: string) { this.url = url; FakeSocket.all.push(this); }
  close() { this.closed = true; }
  open() { this.onopen?.(); }
  drop() { this.onclose?.(); }
  send(data: unknown) { this.onmessage?.({ data }); }
}

function setup() {
  FakeSocket.all = [];
  const c = clock();
  const events: StudioEvent[] = [];
  const conn = studioConnection({
    onEvent: (e) => events.push(e),
    socket: (url) => new FakeSocket(url),
    setTimeout: c.setTimeout, clearTimeout: c.clearTimeout,
  });
  return { c, events, conn, last: () => FakeSocket.all[FakeSocket.all.length - 1] };
}

test("the backoff doubles from one second and stops at five", () => {
  // The helper is on loopback and restarts in three seconds (its unit's RestartSec): a pad that
  // stays dead for half a minute after that is a long time for a five-year-old.
  assert.deepEqual([1, 2, 3, 4, 5, 10, 50].map(backoffMs), [1000, 2000, 4000, 5000, 5000, 5000, 5000]);
});

test("the synth on his kiosk is a keyboard: the piano comes up, and goes with the cable", () => {
  // What the studio is told (index.ts, setDevices) is what draws the piano (screen.ts, keyboard).
  FakeSocket.all = [];
  const told: unknown[] = [], events: StudioEvent[] = [], c = clock();
  const conn = studioConnection({ onEvent: (e) => events.push(e), onDevices: (d) => told.push(d), socket: (url) => new FakeSocket(url), setTimeout: c.setTimeout, clearTimeout: c.clearTimeout });
  conn.start();
  const s = FakeSocket.all[0];
  s.open();
  const pad = { index: 0, id: "Pad-0-0", card: "Pad", name: "JP-1 Pad", usb: "574b:4450" };
  s.send(JSON.stringify({ devices: [pad] }));
  for (const name of ["FM-1", "USB Composite Device"]) {
    s.send(JSON.stringify({ devices: [pad, { index: 1, id: "FM1-0-0", card: "FM1", name, usb: "4c4a:c755" }] }));
    s.send(new Uint8Array([1, 0x90, 60, 100]).buffer);
    s.send(JSON.stringify({ devices: [pad] }));
  }
  const alone = { pads: true, keys: false }, both = { pads: true, keys: true };
  assert.deepEqual(told, [alone, both, alone, both, alone]);
  assert.deepEqual(events.map((e) => e.kind === "key" && [e.note, e.on]), [[60, true], [60, false], [60, true], [60, false]], "pulled out with a key down, it lets go");
  conn.stop();
});

test("nothing connects until it is started, and nothing after it is stopped", () => {
  const { c, conn } = setup();
  assert.equal(FakeSocket.all.length, 0);
  conn.start();
  assert.equal(FakeSocket.all.length, 1);
  assert.equal(FakeSocket.all[0].url, "ws://127.0.0.1:8787");
  conn.stop();
  assert.equal(FakeSocket.all[0].closed, true);
  c.advance(120_000);
  assert.equal(FakeSocket.all.length, 1, "a stopped connection never comes back by itself");
});

test("a missing helper is retried with backoff, and a success resets it", () => {
  const { c, conn, last } = setup();
  conn.start();
  last().drop();
  c.advance(999);
  assert.equal(FakeSocket.all.length, 1);
  c.advance(1);
  assert.equal(FakeSocket.all.length, 2);
  last().drop();
  c.advance(2000);
  assert.equal(FakeSocket.all.length, 3);
  last().open();
  last().drop();
  c.advance(1000);
  assert.equal(FakeSocket.all.length, 4, "after an open, the next retry is the short one again");
  conn.stop();
});

test("a helper that stays away is asked again every five seconds, never more seldom", () => {
  const { c, conn, last } = setup();
  conn.start();
  for (let i = 0; i < 8; i++) { last().drop(); c.advance(5000); }
  const n = FakeSocket.all.length;
  last().drop();
  c.advance(5000);
  assert.equal(FakeSocket.all.length, n + 1);
  conn.stop();
});

test("every raw message is handed on with its cable, for the parent's monitor", () => {
  FakeSocket.all = [];
  const raw: string[] = [];
  const conn = studioConnection({
    onEvent: () => {},
    onRaw: (m, d) => raw.push(`${d?.id ?? "?"} ${m.status.toString(16)} ${m.data1} ${m.data2}`),
    socket: (url) => new FakeSocket(url),
    setTimeout: () => 0, clearTimeout: () => {},
  });
  conn.start();
  const s = FakeSocket.all[0];
  s.open();
  s.send('{"devices":[{"index":0,"id":"JP1-0-1","card":"JP1","name":"JP-1"}]}');
  s.send(new Uint8Array([0, 0xb0, 99, 3]).buffer);    // no knob, no button: still shown
  s.send(new Uint8Array([4, 0x90, 60, 1]).buffer);    // a cable not in the list
  assert.deepEqual(raw, ["JP1-0-1 b0 99 3", "? 90 60 1"]);
  conn.stop();
});

test("frames become studio events; the device list decides who is the pads", () => {
  const { conn, events, last } = setup();
  conn.start();
  last().open();
  last().send('{"devices":[{"index":0,"id":"JP1","name":"JAMJUM JP-1"},{"index":1,"id":"A50","name":"PSS-A50"}]}');
  last().send(new Uint8Array([0, 0x90, 36, 127]).buffer);
  last().send(new Uint8Array([1, 0x90, 60, 127]).buffer);
  assert.deepEqual(events, [
    { kind: "pad", bank: 0, index: 0, velocity: 1 },
    { kind: "key", note: 60, velocity: 1, on: true },
  ]);
  conn.stop();
});

test("losing the helper lets go of held keys", () => {
  const { conn, events, last } = setup();
  conn.start();
  last().open();
  last().send('{"devices":[{"index":1,"id":"A50","name":"PSS-A50"}]}');
  last().send(new Uint8Array([1, 0x90, 60, 127]).buffer);
  last().drop();
  assert.deepEqual(events.at(-1), { kind: "key", note: 60, velocity: 0, on: false });
  conn.stop();
});

test("stopping lets go of held keys too", () => {
  const { conn, events, last } = setup();
  conn.start();
  last().open();
  last().send(new Uint8Array([3, 0x90, 64, 100]).buffer);
  conn.stop();
  assert.deepEqual(events.at(-1), { kind: "key", note: 64, velocity: 0, on: false });
});

function reporter(held = () => false) {
  const c = clock();
  const sent: { at: number; playing: boolean }[] = [];
  const r = new ActivityReporter({
    send: (playing) => sent.push({ at: c.now(), playing }),
    held, now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout,
  });
  return { c, r, sent };
}

test("the first hit is reported at once", () => {
  const { r, sent } = reporter();
  r.played();
  assert.deepEqual(sent, [{ at: 0, playing: true }]);
});

test("a flurry of hits is reported at most every half second", () => {
  const { c, r, sent } = reporter();
  for (let t = 0; t < 2000; t += 50) { r.played(); c.advance(50); }
  const playing = sent.filter((s) => s.playing);
  assert.ok(playing.length >= 4 && playing.length <= 5, `${playing.length} reports`);
  for (let i = 1; i < playing.length; i++) assert.ok(playing[i].at - playing[i - 1].at >= REPORT_MS);
});

test("idle is reported once, after 2.5 s with nothing played", () => {
  const { c, r, sent } = reporter();
  r.played();
  c.advance(IDLE_MS - 1);
  assert.equal(sent.filter((s) => !s.playing).length, 0);
  c.advance(600);
  assert.deepEqual(sent.filter((s) => !s.playing).length, 1);
  c.advance(60_000);
  assert.equal(sent.filter((s) => !s.playing).length, 1, "and only once");
  assert.equal(c.pending(), 0, "with no timer left running");
});

test("a held key keeps him playing, with a heartbeat so the server does not time out", () => {
  let held = true;
  const { c, r, sent } = reporter(() => held);
  r.played();
  c.advance(10_000);
  assert.equal(sent.filter((s) => !s.playing).length, 0);
  assert.ok(sent.filter((s) => s.playing).length >= 4, "heartbeats while held");
  held = false;
  c.advance(IDLE_MS + 600);
  assert.equal(sent.at(-1)!.playing, false);
});

test("stop sends idle if he was playing, so turning the studio off never leaves the record ducked", () => {
  const { c, r, sent } = reporter();
  r.played();
  r.stop();
  assert.deepEqual(sent.at(-1), { at: 0, playing: false });
  assert.equal(c.pending(), 0);
  r.stop();
  assert.equal(sent.length, 2, "a second stop says nothing");
});

// ── the lights under his pads ──

/** A helper's socket that writes down what the page says. */
function lit(send?: (text: string) => void) {
  const said: string[] = [], banks: number[] = [], lists: number[] = [], c = clock(), sockets: SocketLike[] = [];
  const conn = studioConnection({
    onEvent: () => {}, onBank: (b) => banks.push(b), onDeviceList: (l) => lists.push(l.length),
    socket: () => { const s: SocketLike = { binaryType: "", onopen: null, onmessage: null, onclose: null, onerror: null, close() {}, send: send ?? ((t) => { said.push(t); }) }; sockets.push(s); return s; },
    setTimeout: c.setTimeout, clearTimeout: c.clearTimeout,
  });
  return { said, banks, lists, c, conn, last: () => sockets[sockets.length - 1] };
}
const SIXTEEN = Array<string>(16).fill("ff6a00");

test("with the lights off the page never says a word to the helper", () => {
  const r = lit();
  r.conn.start(); r.last().onopen!();
  r.conn.pads(null);
  assert.deepEqual(r.said, []);
});

test("the pads' colours go as one frame, and again to a helper that comes back", () => {
  const r = lit();
  r.conn.pads(SIXTEEN);   // nobody there yet: silence, not an error
  r.conn.start();
  assert.deepEqual(r.said, []);
  r.last().onopen!();
  assert.deepEqual(r.said.map((t) => JSON.parse(t)), [{ pads: SIXTEEN }]);
  r.last().onclose!();
  r.conn.pads(["000000", ...SIXTEEN.slice(1)]);
  assert.equal(r.said.length, 1);
  r.c.advance(1000); r.last().onopen!();
  assert.equal(JSON.parse(r.said[1]).pads[0], "000000", "the newest");
  r.conn.pads(null);
  assert.equal(r.said[2], '{"pads":null}');
  r.last().onclose!(); r.c.advance(1000); r.last().onopen!();
  assert.equal(r.said.length, 3, "given back once, they are the pad's own");
});

test("a socket that will not take it is no error", () => {
  const r = lit(() => { throw new Error("closing"); });
  r.conn.start(); r.last().onopen!();
  assert.doesNotThrow(() => r.conn.pads(SIXTEEN));
});

test("the pad's own bank is not taken for a device list, nor the other way", () => {
  assert.deepEqual(['{"bank":2}', '{"bank":3}', '{"devices":[]}', "x", "null"].map(decodeBank), [2, null, null, null, null]);
  const r = lit();
  r.conn.start(); r.last().onopen!();
  r.last().onmessage!({ data: '{"devices": [{"index": 0, "id": "a-0-0", "name": "JP-1 Pad"}]}' });
  r.last().onmessage!({ data: '{"bank": 1}' });
  assert.deepEqual([r.lists, r.banks], [[1], [1]], "the pad is still plugged in");
});
