/** His own sounds on the pads, the rules (mine.ts): node --test src/ui/src/studio/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AFTER_MS, MAX_S, MineHands, OVER_MS, SaveQueue, TAP_MS, cut, type Piece } from "./mine.ts";
import { BRIDGE_MS, LONGEST_MS } from "./holds.ts";
import { CHOP_PEAK } from "./chop.ts";

// ── which pad records ───────────────────────────────────────────────

/** A table with sixteen pads: which are full, the microphone, whether he said something, and what happened. */
function table(o: { full?: number[]; mic?: boolean; says?: boolean } = {}) {
  const w = { full: new Set(o.full ?? []), mic: o.mic ?? true, says: o.says ?? true, speaking: false, log: [] as string[], now: 0 };
  const hands = new MineHands({
    full: (i) => w.full.has(i), mic: () => w.mic, speaking: () => w.speaking,
    play: (i) => w.log.push(`play ${i}`), pip: (i) => w.log.push(`pip ${i}`), ask: () => w.log.push("ask"),
    listen: (i) => w.log.push(`listen ${i}`), enough: (i) => w.log.push(`enough ${i}`), forget: (i) => w.log.push(`forget ${i}`),
    keep: (i) => { w.log.push(`keep ${i}`); if (w.says) w.full.add(i); return w.says; },
    answer: (pads) => w.log.push(`answer ${pads.join(" ")}`),
  });
  const go = (ms: number) => { for (const end = w.now + ms; w.now < end;) { w.now = Math.min(end, w.now + 30); hands.tick(w.now); } };
  return {
    w, hands, go,
    down: (i: number) => hands.down(i, w.now), up: (i: number) => hands.up(i, w.now),
    /** Pad i held for `ms`, and a moment after. */
    hold(i: number, ms: number) { const hit = hands.down(i, w.now); go(ms); hands.up(i, w.now); go(300); return hit; },
    said() { const l = w.log.splice(0); return l; },
  };
}

test("empty, microphone off: its own pip, and the microphone asks for itself; held or not, nothing is recorded", () => {
  const t = table({ mic: false });
  assert.equal(t.hold(3, 100), true, "it was heard as a hit");
  t.hold(3, 2000);
  assert.deepEqual(t.said(), ["pip 3", "ask", "pip 3", "ask"]);
});

test("empty, microphone on: held it records, and says it as he lets go", () => {
  const t = table();
  assert.equal(t.down(5), false, "a recording is not a hit");
  assert.deepEqual(t.said(), ["listen 5"], "from the first moment");
  t.go(900); t.up(5);
  assert.deepEqual(t.said(), []);
  t.go(BRIDGE_MS + 30);
  assert.deepEqual(t.said(), ["keep 5", "answer 5"]);
  assert.equal(t.hold(5, 100), true);
  assert.deepEqual(t.said(), ["play 5"], "from now on the pad says it");
});

test("empty, microphone on: a tap records nothing and still answers", () => {
  const t = table();
  t.hold(5, TAP_MS - 60);
  assert.deepEqual(t.said(), ["listen 5", "forget 5", "answer 5"]);
  assert.equal(t.w.full.has(5), false);
});

test("held without a word: nothing is kept, and it still answers", () => {
  const t = table({ says: false });
  t.hold(5, 1500);
  assert.deepEqual(t.said(), ["listen 5", "keep 5", "answer 5"]);
});

test("full: a hit plays it, and with the microphone off so does a long one", () => {
  const t = table({ full: [2], mic: false });
  t.hold(2, 3000);
  assert.deepEqual(t.said(), ["play 2"]);
});

test("full, microphone on: recorded over only after 0.4 s", () => {
  const t = table({ full: [2] });
  t.hold(2, OVER_MS - 40);
  assert.deepEqual(t.said(), ["play 2"], "let go just before, though its hold is counted a little longer");
  t.down(2); t.go(OVER_MS - 30);
  assert.deepEqual(t.said(), ["play 2"]);
  t.go(60);
  assert.deepEqual(t.said(), ["listen 2"]);
  t.go(700); t.up(2); t.go(200);
  assert.deepEqual(t.said(), ["keep 2", "answer 2"]);
});

test("at most three seconds; what he has is said when he lets go", () => {
  const t = table();
  t.down(1); t.go(MAX_S * 1000 + 60);
  assert.deepEqual(t.said(), ["listen 1", "enough 1"]);
  t.go(2000);
  assert.deepEqual(t.said(), []);
  t.up(1); t.go(200);
  assert.deepEqual(t.said(), ["keep 1", "answer 1"]);
});

test("he let go in the middle of the word: the word is finished first, but not for long", () => {
  const t = table();
  t.down(1); t.go(600); t.w.speaking = true; t.up(1); t.go(BRIDGE_MS + 60);
  assert.deepEqual(t.said(), ["listen 1"]);
  t.w.speaking = false; t.go(30);
  assert.deepEqual(t.said(), ["keep 1", "answer 1"]);
  t.down(4); t.go(600); t.w.speaking = true; t.up(4); t.go(AFTER_MS + 30);
  assert.deepEqual(t.said(), ["listen 4", "keep 4", "answer 4"]);
});

test("a held pad that drums (NOTE REPEAT) is one recording", () => {
  const t = table();
  t.down(6);
  for (let k = 0; k < 10; k++) { t.go(60); t.up(6); t.go(60); t.down(6); }
  assert.deepEqual(t.said(), ["listen 6"]);
  t.up(6); t.go(200);
  assert.deepEqual(t.said(), ["keep 6", "answer 6"]);
});

test("both fists: each pad has its own recording, and they answer one after the other when none listens", () => {
  const t = table();
  t.down(1); t.go(30); t.down(2); t.go(800); t.up(1); t.go(200);
  assert.deepEqual(t.said(), ["listen 1", "listen 2", "keep 1"], "quiet while the other one listens");
  t.up(2); t.go(200);
  assert.deepEqual(t.said(), ["keep 2", "answer 1 2"]);
});

test("a full pad he hits while another listens is heard at once", () => {
  const t = table({ full: [9] });
  t.down(1); t.go(300); assert.equal(t.down(9), true); t.go(60); t.up(9); t.go(200);
  assert.deepEqual(t.said(), ["listen 1", "play 9"]);
});

test("the microphone goes in the middle: it ends quietly and nothing is kept", () => {
  const t = table({ full: [2] });
  t.down(1); t.down(2); t.go(700); t.said();
  t.w.mic = false; t.go(60);
  assert.deepEqual(t.said(), ["forget 1", "forget 2"]);
  t.go(500); t.up(1); t.up(2); t.go(300);
  assert.deepEqual(t.said(), []);
  assert.equal(t.hands.busy, false);
});

test("the microphone comes on while he holds: it listens from then", () => {
  const t = table({ mic: false });
  t.down(1); t.go(500);
  assert.deepEqual(t.said(), ["pip 1", "ask"]);
  t.w.mic = true; t.go(30);
  assert.deepEqual(t.said(), ["listen 1"]);
  t.go(600); t.up(1); t.go(200);
  assert.deepEqual(t.said(), ["keep 1", "answer 1"]);
});

test("a lost note-off ends the hold by itself", () => {
  const t = table();
  t.down(1); t.go(LONGEST_MS + 60);
  assert.deepEqual(t.said(), ["listen 1", "enough 1", "keep 1", "answer 1"]);
  assert.equal(t.hands.busy, false);
});

test("everything dropped at once: a game starts, the page goes", () => {
  const t = table();
  t.down(1); t.down(2); t.go(500); t.said();
  t.hands.drop();
  assert.deepEqual(t.said(), ["forget 1", "forget 2"]);
  t.up(1); t.up(2); t.go(500);
  assert.deepEqual(t.said(), []);
});

// ── what is kept of it ──────────────────────────────────────────────

const RATE = 48_000;
/** A recording: [seconds, peak level, hz] after each other, in the pieces the tape has, all under one bar. */
function tape(parts: [number, number, number?][], bar = 0.018): Piece[] {
  const all: number[] = [];
  for (const [secs, level, hz = 300] of parts) {
    const n = Math.round(secs * RATE);
    for (let i = 0; i < n; i++) all.push(level * Math.sin((2 * Math.PI * hz * i) / RATE));
  }
  const out: Piece[] = [];
  for (let i = 0; i < all.length; i += 1024) out.push({ x: Float32Array.from(all.slice(i, i + 1024)), bar });
  return out;
}
const ROOM = 0.002;
const secs = (x: Float32Array | null) => (x ? x.length / RATE : -1);
const peak = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const near = (a: number, b: number, d = 0.03) => assert.ok(Math.abs(a - b) <= d, `${a} is not near ${b}`);

test("the quiet at both ends goes, but for 30 ms", () => {
  const x = cut(tape([[0.8, ROOM], [0.5, 0.3], [0.9, ROOM]]), RATE, { press: 0.3, up: 2 });
  near(secs(x), 0.56);
});

test("it is evened: a whisper and a shout come out as loud", () => {
  for (const level of [0.06, 0.3, 0.98]) near(peak(cut(tape([[0.4, ROOM], [0.5, level], [0.3, ROOM]]), RATE, { press: 0.1, up: 1 })!), CHOP_PEAK, 0.02);
});

test("a weak first consonant is kept: the s before the word", () => {
  const x = cut(tape([[0.5, ROOM], [0.15, 0.014, 5000], [0.4, 0.3], [0.12, 0.014, 5000], [0.5, ROOM]]), RATE, { press: 0.3, up: 1.5 });
  near(secs(x), 0.73, 0.04);
  // A record is on, softly: the bar is higher, the room is not.
  near(secs(cut(tape([[0.5, ROOM], [0.15, 0.012, 5000], [0.4, 0.3], [0.5, ROOM]], 0.05), RATE, { press: 0.3, up: 1.3 })), 0.61, 0.04);
});

test("nothing over the room, or a click, is nothing", () => {
  assert.equal(cut(tape([[1.5, ROOM]]), RATE, { press: 0.3, up: 1.2 }), null);
  assert.equal(cut(tape([[0.7, ROOM], [0.01, 0.4], [0.7, ROOM]]), RATE, { press: 0.1, up: 1.3 }), null);
  assert.equal(cut([], RATE, { press: 0, up: 0 }), null);
});

test("his hand on the pad is not his voice, going down or coming up", () => {
  const thump: [number, number, number] = [0.05, 0.2, 90];
  assert.equal(cut(tape([[0.32, ROOM], thump, [1, ROOM]]), RATE, { press: 0.3, up: 1.2 }), null, "only the thump: he said nothing");
  const x = cut(tape([[0.32, ROOM], thump, [0.4, ROOM], [0.5, 0.3], [0.3, ROOM], [0.04, 0.2, 90], [0.2, ROOM]]), RATE, { press: 0.3, up: 1.55 });
  near(secs(x), 0.56);
});

test("a word that begins as he presses is a word", () => {
  near(secs(cut(tape([[0.3, ROOM], [0.4, 0.3], [0.4, ROOM]]), RATE, { press: 0.3, up: 0.9 })), 0.46);
  near(secs(cut(tape([[0.3, ROOM], [0.14, 0.3], [0.4, ROOM]]), RATE, { press: 0.3, up: 0.7 })), 0.2);
});

test("over a record the bar is higher, and the record is not a sound of his", () => {
  assert.equal(cut(tape([[2, 0.08]], 0.1), RATE, { press: 0.3, up: 1.8 }), null);
  near(secs(cut(tape([[0.6, 0.08], [0.5, 0.4], [0.6, 0.08]], 0.1), RATE, { press: 0.3, up: 1.4 })), 0.56);
});

test("the microphone was only just turned on: the room is what comes after, or what the recording says", () => {
  const known = (p: Piece[], from: number) => p.map((x, i) => ({ ...x, bar: i < from ? Infinity : 0.1 }));
  assert.equal(cut(known(tape([[2, 0.08]]), 30), RATE, { press: 0.3, up: 1.8 }), null, "the record alone");
  near(secs(cut(tape([[0.4, ROOM], [0.4, 0.3], [0.3, ROOM]], Infinity), RATE, { press: 0.1, up: 1 })), 0.46);
  near(secs(cut(tape([[0.6, 0.08], [0.4, 0.5], [0.4, 0.08]], Infinity), RATE, { press: 0.1, up: 1.3 })), 0.46);
});

test("never more than three seconds, and it ends without a click", () => {
  const x = cut(tape([[5, 0.3]]), RATE, { press: 0.3, up: 4.9 })!;
  assert.ok(secs(x) <= MAX_S);
  assert.ok(Math.abs(x[x.length - 1]) < 0.01 && Math.abs(x[0]) < 0.01);
});

// ── kept on the server, now or later ────────────────────────────────

function server() {
  const s = { up: true, sent: [] as string[], waits: [] as { fn: () => void; ms: number }[], open: [] as (() => void)[], slow: false };
  const q = new SaveQueue<string>(
    (slot, x) => { s.sent.push(`${slot}${x}`); const ok = s.up; return s.slow ? new Promise((r) => s.open.push(() => r(ok))) : Promise.resolve(ok); },
    (fn, ms) => { s.waits.push({ fn, ms }); });
  const settle = () => new Promise((r) => setImmediate(r));
  return { s, q, settle };
}

test("a sound is sent once, and tried again until it is kept", async () => {
  const { s, q, settle } = server();
  s.up = false;
  q.put(3, "a"); await settle();
  assert.deepEqual(s.sent, ["3a"]);
  assert.equal(q.waiting(3), true);
  const first = s.waits.shift()!; first.fn(); await settle();
  const second = s.waits.shift()!;
  assert.ok(second.ms > first.ms, "less and less often");
  s.up = true; second.fn(); await settle();
  assert.deepEqual(s.sent, ["3a", "3a", "3a"]);
  assert.equal(q.waiting(3), false);
  assert.equal(s.waits.length, 0, "and then not again");
});

test("recorded over before it was kept: the newest is the one that stays", async () => {
  const { s, q, settle } = server();
  s.slow = true;
  q.put(3, "a"); q.put(3, "b"); q.put(4, "c"); await settle();
  assert.deepEqual(s.sent, ["3a"], "one at a time, so the order is his");
  s.open.shift()!(); await settle();
  s.open.shift()!(); await settle();
  s.open.shift()!(); await settle();
  assert.deepEqual([...s.sent].sort(), ["3a", "3b", "4c"]);
  assert.ok(!q.waiting(3) && !q.waiting(4));
});

test("the mouth follows the sound: shut in the quiet, widest where it is loudest", async () => {
  const { mouth } = await import("./mineKit.ts");
  const x = Float32Array.from({ length: RATE }, (_, i) => (i < RATE / 3 ? 0 : i < (2 * RATE) / 3 ? 0.7 : 0.1) * Math.sin(i / 10));
  const m = mouth(x, RATE);
  assert.equal(m.length, 60);
  assert.equal(m[10], 0);
  assert.ok(m[35] > 0.9 && m[55] < 0.5 && m.every((v) => v >= 0 && v <= 1));
});
