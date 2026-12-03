/**
 * Playing one of his tracks back. The rule under test: **the newest tap wins, and nothing an
 * older tap started can touch it.** Two quick taps used to leave the first track's timer
 * running with nobody holding it, and it stopped every later track 50 ms after it started.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { TICK_MS, createTrackPlayer, type LoadedTrack } from "./playback.ts";
import type { TakeEvent } from "./pattern.ts";

const hit = (t: number, i: number): TakeEvent => ({ t, k: "pad", b: 0, i, v: 1 });

function rig() {
  let now = 10, seq = 0;
  const timers = new Map<number, () => void>();
  const loads = new Map<string, (t: LoadedTrack | null) => void>();
  const sounded: string[] = [];
  let allOff = 0, changes = 0;
  const player = createTrackPlayer<LoadedTrack>({
    now: () => now,
    load: (id) => new Promise((res) => { loads.set(id, res); }),
    sound: (_t, e, when) => { if (e.k === "pad") sounded.push(`${e.i}@${when.toFixed(2)}`); },
    allOff: () => { allOff++; },
    changed: () => { changes++; },
    setInterval: (fn) => { timers.set(++seq, fn); return seq; },
    clearInterval: (id) => { timers.delete(id as number); },
  });
  /** Let `s` seconds pass, every timer ticking on the way. */
  const run = (s: number) => {
    for (const end = now + s; now < end;) {
      now = Math.min(end, now + TICK_MS / 1000);
      for (const fn of [...timers.values()]) fn();
    }
  };
  const settle = () => new Promise<void>((r) => setImmediate(r));
  const loaded = async (id: string, t: LoadedTrack | null) => { loads.get(id)!(t); await settle(); };
  return { player, timers, sounded, run, loaded, counts: () => ({ allOff, changes }) };
}

const A: LoadedTrack = { lengthS: 1, events: [hit(0, 1), hit(0.5, 2)] };
const B: LoadedTrack = { lengthS: 4, events: [hit(0, 11), hit(3, 12)] };

test("a track plays its events at their own times and stops at its end", async () => {
  const r = rig();
  void r.player.toggle("a");
  await r.loaded("a", A);
  assert.equal(r.player.playing, "a");
  r.run(2);
  assert.deepEqual(r.sounded, ["1@10.10", "2@10.60"]);
  assert.equal(r.player.playing, null);
  assert.equal(r.timers.size, 0);
});

test("two quick taps: only the second track plays, on one timer", async () => {
  const r = rig();
  void r.player.toggle("a");
  void r.player.toggle("b");
  await r.loaded("a", A);          // the first answer arrives, too late to matter
  assert.equal(r.player.playing, null);
  assert.equal(r.timers.size, 0);
  await r.loaded("b", B);
  assert.equal(r.player.playing, "b");
  assert.equal(r.timers.size, 1);
  r.run(3.5);
  assert.deepEqual(r.sounded, ["11@10.10", "12@13.10"], "nothing of the first track, and the second is not cut short");
  assert.equal(r.player.playing, "b");
});

test("answers that arrive the wrong way round still play the newest tap", async () => {
  const r = rig();
  void r.player.toggle("a");
  void r.player.toggle("b");
  await r.loaded("b", B);
  await r.loaded("a", A);
  assert.equal(r.player.playing, "b");
  assert.equal(r.timers.size, 1);
  r.run(2);
  assert.equal(r.player.playing, "b", "the first track's end (1 s) does not stop the second");
});

test("a track that ends cannot stop the one started after it", async () => {
  const r = rig();
  void r.player.toggle("a");
  await r.loaded("a", A);
  r.run(0.5);
  void r.player.toggle("b");
  await r.loaded("b", B);
  assert.equal(r.timers.size, 1, "the first track's timer is gone, not orphaned");
  r.run(2);
  assert.equal(r.player.playing, "b");
});

test("stopped while it was still loading, it never starts", async () => {
  const r = rig();
  void r.player.toggle("a");
  r.player.stop();
  await r.loaded("a", A);
  assert.equal(r.player.playing, null);
  assert.equal(r.timers.size, 0);
  r.run(1);
  assert.deepEqual(r.sounded, []);
});

test("a tap on the track that is playing stops it and lets go of its notes", async () => {
  const r = rig();
  void r.player.toggle("a");
  await r.loaded("a", A);
  const before = r.counts().allOff;
  void r.player.toggle("a");
  assert.equal(r.player.playing, null);
  assert.equal(r.timers.size, 0);
  assert.equal(r.counts().allOff, before + 1);
});

test("a track that cannot be fetched plays nothing and says nothing", async () => {
  const r = rig();
  void r.player.toggle("a");
  await r.loaded("a", null);
  assert.equal(r.player.playing, null);
  assert.equal(r.timers.size, 0);
});
