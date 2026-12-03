/**
 * Ducking and pausing the record while he plays the studio.
 *
 * The rule every test here circles: **the record must never be left quiet or paused.** A page
 * that crashes mid-duck, a lost "idle", a server restart, a parent switching modes — each of
 * them ends with the record back where it was. The second rule: never undo something a person
 * did in the meantime. A volume he changed, or a record somebody restarted, is left alone.
 *
 * Music Assistant is a fake here and the clock is injected; nothing makes a sound.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { GAME_HOLD_MS, IDLE_TIMEOUT_MS, createGameHold, createRecordGuard, duckedLevel, type GuardDeps, type Pending } from "./studio.ts";
import type { StudioRecordMode } from "./settings.ts";

function clock() {
  let now = 0, seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    setTimeout: (fn: () => void, ms: number) => { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id; },
    clearTimeout: (id: unknown) => { timers.delete(id as number); },
    async advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
        await settle();
      }
      now = end;
    },
  };
}
const settle = () => new Promise((r) => setImmediate(r));

function rig(opts: { mode?: StudioRecordMode; enabled?: boolean; state?: "playing" | "paused" | "idle"; volume?: number; pending?: Pending | null } = {}) {
  const c = clock();
  const player = { id: "laptop", state: opts.state ?? "playing", volume: opts.volume ?? 40 };
  const calls: string[] = [];
  let stored: Pending | null = opts.pending ?? null;
  let fail = false;
  const settings = { enabled: opts.enabled ?? true, mode: opts.mode ?? "duck", duckPercent: 50 };
  const deps: GuardDeps = {
    settings: () => settings,
    player: async (id) => {
      if (fail) throw new Error("MA is down");
      return id === player.id ? { ...player } : null;
    },
    target: () => player.id,
    setVolume: async (_id, level) => { if (fail) throw new Error("MA is down"); calls.push(`volume ${level}`); player.volume = level; },
    pause: async () => { if (fail) throw new Error("MA is down"); calls.push("pause"); player.state = "paused"; },
    resume: async () => { if (fail) throw new Error("MA is down"); calls.push("resume"); player.state = "playing"; },
    ceiling: 50,
    persist: (p) => { stored = p; },
    setTimeout: c.setTimeout,
    clearTimeout: c.clearTimeout,
    log: () => {},
  };
  const guard = createRecordGuard(deps);
  return {
    c, guard, calls, player, settings,
    stored: () => stored,
    failMa: (v: boolean) => { fail = v; },
    async report(playing: boolean) { guard.activity(playing); await guard.idle(); },
  };
}

test("the duck level is a share of the volume, and never negative", () => {
  assert.equal(duckedLevel(40, 50), 20);
  assert.equal(duckedLevel(40, 25), 30);
  assert.equal(duckedLevel(40, 75), 10);
  assert.equal(duckedLevel(1, 75), 0);
  assert.equal(duckedLevel(0, 50), 0);
});

test("mix does nothing at all to the record", async () => {
  const r = rig({ mode: "mix" });
  await r.report(true);
  await r.report(false);
  assert.deepEqual(r.calls, []);
  assert.equal(r.stored(), null);
});

test("the studio switched off does nothing, whatever the mode", async () => {
  const r = rig({ mode: "pause", enabled: false });
  await r.report(true);
  assert.deepEqual(r.calls, []);
});

test("duck lowers the record once, and idle puts it back", async () => {
  const r = rig({ mode: "duck", volume: 40 });
  await r.report(true);
  await r.report(true);
  await r.report(true);
  assert.deepEqual(r.calls, ["volume 20"], "one command, not one per report");
  await r.report(false);
  assert.deepEqual(r.calls, ["volume 20", "volume 40"]);
  assert.equal(r.stored(), null);
});

test("pause pauses a playing record, and idle carries it on", async () => {
  const r = rig({ mode: "pause" });
  await r.report(true);
  assert.deepEqual(r.calls, ["pause"]);
  await r.report(false);
  assert.deepEqual(r.calls, ["pause", "resume"]);
});

test("nothing playing means nothing to duck or pause, and nothing to undo", async () => {
  for (const mode of ["duck", "pause"] as const) {
    const r = rig({ mode, state: "idle" });
    await r.report(true);
    await r.report(false);
    assert.deepEqual(r.calls, [], mode);
  }
});

test("a page that goes silent without saying idle is timed out, and the record comes back", async () => {
  const r = rig({ mode: "duck", volume: 40 });
  await r.report(true);
  await r.c.advance(IDLE_TIMEOUT_MS - 1);
  assert.deepEqual(r.calls, ["volume 20"]);
  await r.c.advance(1);
  await r.guard.idle();
  assert.deepEqual(r.calls, ["volume 20", "volume 40"]);
});

test("reports keep pushing the timeout back", async () => {
  const r = rig({ mode: "pause" });
  await r.report(true);
  for (let i = 0; i < 10; i++) { await r.c.advance(IDLE_TIMEOUT_MS / 2); await r.report(true); }
  assert.deepEqual(r.calls, ["pause"]);
});

test("a volume someone changed while ducked is theirs: it is not put back", async () => {
  // He pressed the volume blocks mid-song. Restoring the old level would undo his choice and,
  // if he went quieter, make it louder than he asked.
  const r = rig({ mode: "duck", volume: 40 });
  await r.report(true);
  r.player.volume = 14;
  await r.report(false);
  assert.deepEqual(r.calls, ["volume 20"]);
  assert.equal(r.stored(), null);
});

test("a record someone restarted while paused is not toggled back off", async () => {
  const r = rig({ mode: "pause" });
  await r.report(true);
  r.player.state = "playing";
  await r.report(false);
  assert.deepEqual(r.calls, ["pause"], "resume would have been a play/pause — and paused it");
});

test("the restored volume never exceeds the ceiling", async () => {
  const r = rig({ mode: "duck", volume: 80 });   // set above the ceiling by something else
  await r.report(true);
  await r.report(false);
  assert.deepEqual(r.calls, ["volume 40", "volume 50"]);
});

test("what must be undone is written down before it is done, and cleared after", async () => {
  const r = rig({ mode: "duck", volume: 40 });
  await r.report(true);
  assert.deepEqual(r.stored(), { player: "laptop", volume: 40, duckedTo: 20, paused: false });
  await r.report(false);
  assert.equal(r.stored(), null);
});

test("after a restart, a duck left behind by the last run is undone", async () => {
  const r = rig({ mode: "duck", volume: 20, pending: { player: "laptop", volume: 40, duckedTo: 20, paused: false } });
  r.guard.recover({ player: "laptop", volume: 40, duckedTo: 20, paused: false });
  await r.guard.idle();
  assert.deepEqual(r.calls, ["volume 40"]);
  assert.equal(r.stored(), null);
});

test("after a restart, a pause left behind by the last run is undone", async () => {
  const r = rig({ mode: "pause", state: "paused" });
  r.guard.recover({ player: "laptop", volume: null, duckedTo: null, paused: true });
  await r.guard.idle();
  assert.deepEqual(r.calls, ["resume"]);
});

test("if Music Assistant cannot be reached to undo it, it is tried again", async () => {
  const r = rig({ mode: "duck", volume: 40 });
  await r.report(true);
  r.failMa(true);
  await r.report(false);
  assert.ok(r.stored(), "still written down");
  r.failMa(false);
  await r.c.advance(30_000);
  await r.guard.idle();
  assert.deepEqual(r.calls, ["volume 20", "volume 40"]);
  assert.equal(r.stored(), null);
});

test("a speaker that no longer exists is given up on, not retried forever", async () => {
  const r = rig({ mode: "duck" });
  r.guard.recover({ player: "gone", volume: 40, duckedTo: 20, paused: false });
  await r.guard.idle();
  assert.equal(r.stored(), null);
  assert.deepEqual(r.calls, []);
});

test("a settings change puts the record back at once", async () => {
  const r = rig({ mode: "pause" });
  await r.report(true);
  r.settings.mode = "mix";
  r.guard.reset();
  await r.guard.idle();
  assert.deepEqual(r.calls, ["pause", "resume"]);
});

test("a report while the last command is still on its way does not duck twice", async () => {
  const r = rig({ mode: "duck", volume: 40 });
  r.guard.activity(true);
  r.guard.activity(true);
  r.guard.activity(false);
  r.guard.activity(true);
  await r.guard.idle();
  assert.equal(r.calls.filter((c) => c === "volume 20").length, 2, "down, up, down — in order");
  assert.deepEqual(r.calls, ["volume 20", "volume 40", "volume 20"]);
});

test("a game that needs the record quiet pauses it whatever the parent's mode, for as long as it says so", () => {
  // "Plata venter", and any game that listens through the microphone: Chromium's echo
  // cancellation does not hear the record, so to the microphone a playing record is singing.
  const hold = createGameHold();
  assert.equal(hold.mode("mix", 0), "mix");
  hold.claim(1000);
  for (const m of ["mix", "duck", "pause"] as const) assert.equal(hold.mode(m, 1000), "pause");
  assert.equal(hold.mode("mix", 1000 + GAME_HOLD_MS - 1), "pause");
  assert.equal(hold.mode("duck", 1000 + GAME_HOLD_MS), "duck", "a page that stopped saying so no longer holds it");
  hold.claim(50_000);
  hold.release();
  assert.equal(hold.mode("mix", 50_001), "mix");
  assert.ok(GAME_HOLD_MS > IDLE_TIMEOUT_MS, "the hold outlasts the guard's own timeout, so the release finds the right mode");
});
