/** The room under his voice (roomLevel.ts): node --test src/ui/src/studio/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROOM_FIRST_S, RoomLevel, VOICE_MIN } from "./roomLevel.ts";

const DT = 0.03;
/** Feed `s` seconds; returns the share of it the gate was open. */
function feed(r: RoomLevel, s: number, mic: (t: number) => number, record?: (t: number) => number): number {
  let open = 0, n = 0;
  for (let t = 0; t < s; t += DT) { if (r.hear(mic(t), DT, record ? record(t) : null, Boolean(record))) open++; n++; }
  return open / n;
}
/** A beat twice a second, 10 dB over the rest. */
const beat = (t: number) => (t % 0.5 < 0.06 ? 1 : 0.32) * (1 + 0.2 * Math.sin(t * 7));

test("a quiet room: a voice opens it, silence shuts it", () => {
  const r = new RoomLevel();
  assert.equal(feed(r, 2, () => 0.004), 0);
  assert.ok(feed(r, 1, () => 0.1) > 0.95);
  feed(r, 0.4, () => 0.004);
  assert.equal(r.open, false);
});

test("music with a beat never opens it, with or without the feed", () => {
  for (const loud of [0.01, 0.04, 0.12]) {
    assert.equal(feed(new RoomLevel(), 20, (t) => loud * beat(t)), 0, `no feed, ${loud}`);
    assert.equal(feed(new RoomLevel(), 20, (t) => loud * beat(t), beat), 0, `feed, ${loud}`);
  }
});

test("a chorus four times as loud as the verse stays out when the feed says it came", () => {
  const r = new RoomLevel(), song = (t: number) => (t < 10 ? 0.2 : 0.8) * beat(t);
  // The microphone hears the record a tenth of a second after the feed has it.
  assert.equal(feed(r, 20, (t) => 0.15 * song(Math.max(0, t - 0.1)), song), 0);
});

test("his voice over the music opens it, and it shuts between the words", () => {
  const r = new RoomLevel(), m = (t: number) => 0.04 * beat(t);
  feed(r, 5, m, beat);
  const share = feed(r, 6, (t) => m(t) + (t % 1 < 0.6 ? 0.25 : 0), beat);
  assert.ok(share > 0.6 && share < 0.95, `open ${share.toFixed(2)} of the time`);
  feed(r, 1, m, beat);
  assert.equal(r.open, false);
});

test("a long note is heard to its end; what never stops becomes the room", () => {
  const r = new RoomLevel();
  feed(r, 3, () => 0.01);
  assert.ok(feed(r, 5, () => 0.2) > 0.95);
  feed(r, 3, () => 0.2);
  assert.equal(feed(r, 2, () => 0.2), 0);
});

test("a shout as he turns it on is not the room: his next words are heard", () => {
  for (const music of [() => 0.004, (t: number) => 0.03 * beat(t)]) {
    const r = new RoomLevel();
    feed(r, 1, (t) => 0.3 + music(t));
    feed(r, 0.9, music);
    assert.ok(feed(r, 0.6, (t) => 0.25 + music(t)) > 0.9);
  }
});

test("nothing goes out before the room has been heard, nor just after the volume changed", () => {
  const r = new RoomLevel();
  assert.equal(feed(r, ROOM_FIRST_S - 0.1, () => 0.3), 0);
  feed(r, 3, () => 0.01);
  r.forget();
  assert.equal(feed(r, 5, (t) => 0.1 * beat(t)), 0);
});

test("the bar a voice has to be over is told: unknown until the room is heard, then 6 dB over it, never under a whisper", () => {
  const r = new RoomLevel();
  assert.equal(r.bar, Infinity);
  feed(r, ROOM_FIRST_S / 2, () => 0.004);
  assert.equal(r.bar, Infinity);
  feed(r, 2, () => 0.004);
  assert.equal(r.bar, VOICE_MIN);
  const music = new RoomLevel();
  feed(music, 4, () => 0.1, () => 0.5);
  assert.ok(Math.abs(music.bar - 0.2) < 1e-9, String(music.bar));
  music.forget();
  feed(music, 0.1, () => 0.1, () => 0.5);
  assert.equal(music.bar, Infinity, "another record: heard afresh");
});

test("a song sung without a pause: remembered long enough, she is not taken for the room", () => {
  const go = (r: RoomLevel) => { let open = 0, n = 0; for (let t = 0; t < 40; t += 0.03) { const beat = 0.1 * (0.6 + 0.4 * Math.exp(-(t % 0.5) * 6)), on = r.hear(t < 3 ? beat : beat + 0.25, 0.03, beat, true); if (t > 4) { n++; if (on) open++; } } return open / n; };
  assert.ok(go(new RoomLevel()) < 0.6, "the short memory loses her");
  assert.ok(go(new RoomLevel(200, 200)) > 0.98);
  const r = new RoomLevel(200, 200);
  for (let t = 0; t < 40; t += 0.03) assert.equal(r.hear(0.1 * (0.6 + 0.4 * Math.exp(-(t % 0.5) * 6)), 0.03, 0.1 * (0.6 + 0.4 * Math.exp(-(t % 0.5) * 6)), true), false, "the record alone");
});

test("a record that begins after a silence stays out, wherever in a half second it begins (2026-12-30)", () => {
  for (const loud of [0.08, 0.2]) for (const late of [0.1, 0.25]) for (const at of [0, 0.1, 0.2, 0.3, 0.4]) {
    const r = new RoomLevel(40, 120), song = (t: number) => (t < 5 + at ? 0 : 0.3 * (0.55 + 0.45 * Math.abs(Math.sin(t * 6.3))));
    let open = 0;
    for (let t = 0; t < 40; t += DT) if (r.hear(Math.max(0.003, song(t - late) * loud / 0.3), DT, song(t), t >= 5 + at) && t > 7) open++;
    assert.equal(open, 0, `${loud}, ${late} s late, begun at ${at}`);
  }
});

test("who sings from the first second is let in after a few breaths, not taken for the record", () => {
  const r = new RoomLevel(40, 120), m = (t: number) => 0.06 * beat(Math.max(0, t - 0.1));
  feed(r, 12, (t) => m(t) + (t % 4 < 3.2 ? 0.3 : 0), beat);
  const share = feed(r, 20, (t) => m(t) + (t % 4 < 3.2 ? 0.3 : 0), beat);
  assert.ok(share > 0.7 && share < 0.95, `open ${share.toFixed(2)} of the time`);
});

test("a whole song with only short breaths is heard to its end, when the song says that he sings (2026-12-30)", () => {
  const r = new RoomLevel(40, 120), rec = (t: number) => 0.4 * (0.55 + 0.45 * Math.abs(Math.sin(t * 6.3))), sings = (t: number) => t > 8 && t % 4 < 3.6;
  let shut = 0, leak = 0;
  for (let t = 0; t < 180; t += DT) {
    const open = r.hear(Math.max(0.03 * rec(t) / 0.4, sings(t) ? (t % 0.37 < 0.29 ? 0.3 : 0.1) : 0), DT, rec(t), true, t > 8);
    if (sings(t) && sings(t - 0.1) && !open) shut++;
    if (t < 8 && open) leak++;
  }
  assert.deepEqual([shut, leak], [0, 0]);
});
