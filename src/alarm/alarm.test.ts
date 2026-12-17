import { test } from "node:test";
import assert from "node:assert/strict";
import { fadeLevel, initialAlarm, nextRing, step, type AlarmConfig, type AlarmState, type Effect } from "./alarm.ts";

const at = (iso: string) => Date.parse(iso);
const cfg = (over: Partial<AlarmConfig> = {}): AlarmConfig => ({ enabled: true, time: "06:45", days: "hverdager", wake: "lyd", ...over });

test("on a weekday alarm, a Friday morning after the ring points at Monday, Oslo time", () => {
  // Friday 2026-12-04 07:00 in Oslo (CET, UTC+1) → Monday 06:45 CET = 05:45Z.
  assert.equal(nextRing(cfg(), at("2026-12-04T06:00:00Z")), at("2026-12-07T05:45:00Z"));
});

test("in summer time the same wall time is an hour earlier in UTC; on the spring-forward night it still rings at 06:45", () => {
  // Wednesday 2026-06-17, before the ring: 06:45 CEST = 04:45Z, same day.
  assert.equal(nextRing(cfg({ days: "alle" }), at("2026-06-17T03:00:00Z")), at("2026-06-17T04:45:00Z"));
  // Sunday 2027-03-28 is the change; the night before the alarm is in CET, the ring is in CEST.
  assert.equal(nextRing(cfg({ days: "alle" }), at("2027-03-27T22:00:00Z")), at("2027-03-28T04:45:00Z"));
});

test("a weekend alarm skips the weekdays; an alarm that is off never rings", () => {
  // Monday 2026-12-07 noon → Saturday 2026-12-12 06:45 CET.
  assert.equal(nextRing(cfg({ days: "helg" }), at("2026-12-07T11:00:00Z")), at("2026-12-12T05:45:00Z"));
  assert.equal(nextRing(cfg({ enabled: false }), at("2026-12-07T11:00:00Z")), null);
});

// ── The machine ──────────────────────────────────────────────────────────────────────────────
// Monday 2026-12-07, 06:45 CET is the ring (05:45Z). Ticks carry the time, the config and
// whether her player is already playing something.
const RING = at("2026-12-07T05:45:00Z");
const MIN = 60_000;
const SETTINGS = { maxRingMs: 3 * MIN };

function run(c: AlarmConfig, start: number) {
  let s: AlarmState = initialAlarm(start);
  const tick = (now: number, playing = false): Effect[] => {
    const r = step(s, { type: "tick", now, cfg: c, playing, ...SETTINGS });
    s = r.state;
    return r.effects;
  };
  const press = (type: "snooze" | "stop", now: number): Effect[] => {
    const r = step(s, { type, now, cfg: c, ...SETTINGS });
    s = r.state;
    return r.effects;
  };
  return { tick, press, get state() { return s; } };
}

const kinds = (e: Effect[]) => e.map((x) => (x.kind === "event" ? `event:${x.name}` : x.kind));

test("light first: the screen wakes and the wall starts its sunrise 10 minutes early; the sound comes at the alarm time", () => {
  const a = run(cfg({ wake: "begge" }), at("2026-12-06T20:00:00Z"));
  assert.deepEqual(a.tick(RING - 11 * MIN), []);
  assert.equal(a.state.phase, "venter");
  assert.deepEqual(kinds(a.tick(RING - 10 * MIN)), ["wakeScreen", "light"]);
  assert.equal(a.state.phase, "lyser");
  assert.deepEqual(a.tick(RING - 5 * MIN), [], "nothing new while the light rises");
  assert.deepEqual(kinds(a.tick(RING)), ["sound", "event:ringing"]);
  assert.equal(a.state.phase, "ringer");
});

test("sound only: it rings at the alarm time, even if the tick comes a few seconds late, and stops itself after the parent's limit", () => {
  const a = run(cfg({ wake: "lyd" }), at("2026-12-06T20:00:00Z"));
  assert.deepEqual(a.tick(RING - MIN), []);
  assert.deepEqual(kinds(a.tick(RING + 4_000)), ["sound", "event:ringing"]);
  assert.deepEqual(a.tick(RING + 2 * MIN), []);
  assert.deepEqual(kinds(a.tick(RING + 3 * MIN + 4_000)), ["fadeOut", "event:stopped"]);
  assert.equal(a.state.phase, "venter");
  assert.equal(a.state.ringAt, at("2026-12-08T05:45:00Z"), "tomorrow, a weekday");
});

test("a ring missed while the server was down is skipped, never played late", () => {
  const booted = run(cfg(), RING + 10 * MIN);
  assert.deepEqual(booted.tick(RING + 10 * MIN), []);
  assert.equal(booted.state.ringAt, at("2026-12-08T05:45:00Z"));

  const stalled = run(cfg(), at("2026-12-06T20:00:00Z"));
  stalled.tick(RING - MIN);
  assert.deepEqual(stalled.tick(RING + 5 * MIN), [], "ticks stopped across the ring: too late to ring");
  assert.equal(stalled.state.ringAt, at("2026-12-08T05:45:00Z"));
});

test("snooze quiets it for 9 minutes, then it rings again; stop ends it until the next scheduled ring", () => {
  const a = run(cfg(), at("2026-12-06T20:00:00Z"));
  a.tick(RING);
  assert.deepEqual(kinds(a.press("snooze", RING + MIN)), ["fadeOut", "event:snoozed"]);
  assert.equal(a.state.phase, "slumrer");
  assert.deepEqual(a.tick(RING + 9 * MIN), []);
  assert.deepEqual(kinds(a.tick(RING + 10 * MIN)), ["sound", "event:ringing"]);
  assert.deepEqual(kinds(a.press("stop", RING + 11 * MIN)), ["fadeOut", "event:stopped"]);
  assert.equal(a.state.phase, "venter");
  assert.equal(a.state.ringAt, at("2026-12-08T05:45:00Z"));
  assert.deepEqual(a.press("snooze", RING + 12 * MIN), [], "nothing to snooze while waiting");
});

test("stop during the sunrise means no sound today; it does not come back on the next tick", () => {
  const a = run(cfg({ wake: "begge" }), at("2026-12-06T20:00:00Z"));
  a.tick(RING - 5 * MIN);
  assert.deepEqual(kinds(a.press("stop", RING - 4 * MIN)), ["event:stopped"], "no sound to fade");
  assert.deepEqual(a.tick(RING), []);
  assert.equal(a.state.ringAt, at("2026-12-08T05:45:00Z"));
});

test("when something is already playing, the alarm only chimes over it; HA still hears that it rang", () => {
  const a = run(cfg(), at("2026-12-06T20:00:00Z"));
  assert.deepEqual(kinds(a.tick(RING, true)), ["chime", "event:ringing"]);
  assert.equal(a.state.phase, "venter", "nothing left to snooze or stop");
  assert.equal(a.state.ringAt, at("2026-12-08T05:45:00Z"));
});

test("light only: the sunrise, then HA hears it rang, and no sound at all", () => {
  const a = run(cfg({ wake: "lys" }), at("2026-12-06T20:00:00Z"));
  assert.deepEqual(kinds(a.tick(RING - 10 * MIN)), ["wakeScreen", "light"]);
  assert.deepEqual(kinds(a.tick(RING)), ["event:ringing"]);
  assert.equal(a.state.phase, "venter");
});

test("the sound fades up from almost nothing to her level over a minute, and never above the ceiling", () => {
  assert.equal(fadeLevel(0, 40, 50), 1);
  assert.equal(fadeLevel(30_000, 40, 50), 21, "half way: 1 + (40 - 1) / 2, rounded");
  assert.equal(fadeLevel(60_000, 40, 50), 40);
  assert.equal(fadeLevel(10 * MIN, 40, 50), 40);
  assert.equal(fadeLevel(60_000, 80, 50), 50, "a level above the ceiling is held at the ceiling");
  assert.equal(fadeLevel(-5_000, 40, 50), 1);
});

/* ── the parent changes the alarm during a light-up or a snooze (2026-12-17 review) ──────── */

/** A run whose config can be changed between ticks, as the parent's page does. */
function runLive(start: AlarmConfig, from: number) {
  let c = start;
  let s: AlarmState = initialAlarm(from);
  const tick = (now: number, playing = false): Effect[] => {
    const r = step(s, { type: "tick", now, cfg: c, playing, ...SETTINGS });
    s = r.state;
    return r.effects;
  };
  const press = (type: "snooze" | "stop", now: number): Effect[] => {
    const r = step(s, { type, now, cfg: c, ...SETTINGS });
    s = r.state;
    return r.effects;
  };
  return { tick, press, set: (over: Partial<AlarmConfig>) => { c = { ...c, ...over }; }, get state() { return s; } };
}

test("turned off during the light-up: the light goes out and it never rings", () => {
  const a = runLive(cfg({ wake: "begge" }), at("2026-12-06T20:00:00Z"));
  a.tick(RING - 5 * MIN);
  assert.equal(a.state.phase, "lyser");
  a.set({ enabled: false });
  assert.deepEqual(kinds(a.tick(RING - 4 * MIN)), ["event:stopped"]);
  assert.equal(a.state.phase, "av");
  assert.equal(a.state.ringAt, null);
  assert.deepEqual(a.tick(RING), []);
  assert.deepEqual(a.tick(RING + MIN), []);
});

test("turned off during a snooze: the snooze ends and it never rings again", () => {
  const a = runLive(cfg(), at("2026-12-06T20:00:00Z"));
  a.tick(RING);
  a.press("snooze", RING + MIN);
  a.set({ enabled: false });
  assert.deepEqual(kinds(a.tick(RING + 2 * MIN)), ["event:stopped"]);
  assert.equal(a.state.phase, "av");
  assert.deepEqual(a.tick(RING + 10 * MIN), [], "the snooze's end comes and goes in silence");
  a.set({ enabled: true });
  a.tick(RING + 11 * MIN);
  assert.equal(a.state.ringAt, at("2026-12-08T05:45:00Z"), "switched back on: today's ring is done, tomorrow's is next");
});

test("moved during a snooze: the snooze ends, and the new time rings", () => {
  const a = runLive(cfg(), at("2026-12-06T20:00:00Z"));
  a.tick(RING);
  a.press("snooze", RING + MIN);
  a.set({ time: "07:15" });
  assert.deepEqual(kinds(a.tick(RING + 2 * MIN)), ["event:stopped"]);
  assert.equal(a.state.phase, "venter");
  assert.equal(a.state.ringAt, RING + 30 * MIN, "07:15 today");
  assert.deepEqual(a.tick(RING + 10 * MIN), [], "the old snooze does not ring");
  assert.deepEqual(kinds(a.tick(RING + 30 * MIN)), ["sound", "event:ringing"]);
});

test("moved later during the light-up: the light goes out, and comes back for the new time", () => {
  const a = runLive(cfg({ wake: "begge" }), at("2026-12-06T20:00:00Z"));
  a.tick(RING - 5 * MIN);
  a.set({ time: "07:15" });
  assert.deepEqual(kinds(a.tick(RING - 4 * MIN)), ["event:stopped"]);
  assert.equal(a.state.phase, "venter");
  assert.equal(a.state.ringAt, RING + 30 * MIN);
  assert.deepEqual(a.tick(RING), [], "the old time does not ring");
  assert.deepEqual(kinds(a.tick(RING + 20 * MIN)), ["wakeScreen", "light"]);
  assert.deepEqual(kinds(a.tick(RING + 30 * MIN)), ["sound", "event:ringing"]);
});

test("moved a little during the light-up: still within the lead, the light only moves to the new time", () => {
  const a = runLive(cfg({ wake: "begge" }), at("2026-12-06T20:00:00Z"));
  a.tick(RING - 8 * MIN);
  a.set({ time: "06:48" });
  const e = a.tick(RING - 7 * MIN);
  assert.deepEqual(kinds(e), ["wakeScreen", "light"]);
  assert.deepEqual(e[1], { kind: "light", fullAt: RING + 3 * MIN });
  assert.equal(a.state.phase, "lyser");
  assert.deepEqual(a.tick(RING), [], "not at the old time");
  assert.deepEqual(kinds(a.tick(RING + 3 * MIN)), ["sound", "event:ringing"]);
});

test("only the days or the wake changed during the light-up: the ring it was armed for still comes", () => {
  const a = runLive(cfg({ wake: "begge" }), at("2026-12-06T20:00:00Z"));
  a.tick(RING - 5 * MIN);
  a.set({ days: "alle", wake: "lyd" });
  assert.deepEqual(a.tick(RING - 4 * MIN), []);
  assert.equal(a.state.phase, "lyser");
  assert.deepEqual(kinds(a.tick(RING)), ["sound", "event:ringing"]);
});
