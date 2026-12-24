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
import { GAME_HOLD_MS, IDLE_TIMEOUT_MS, PARKED_RESUME_MS, RETRY_MS, createGameHold, createRecordGuard, duckedLevel, studioActivity, type GuardDeps, type Pending } from "./studio.ts";
import type { StudioRecordMode } from "./settings.ts";

function clock() {
  let now = 0, seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    now: () => now,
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
  const player: { id: string; state: "playing" | "paused" | "idle"; volume: number; item: string | null } = { id: "laptop", state: opts.state ?? "playing", volume: opts.volume ?? 40, item: "song" };
  const calls: string[] = [];
  let stored: Pending | null = opts.pending ?? null;
  let fail = false;
  const settings: { enabled: boolean; mode: StudioRecordMode; duckPercent: number } = { enabled: opts.enabled ?? true, mode: opts.mode ?? "duck", duckPercent: 50 };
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
    ceiling: () => 50,
    persist: (p) => { stored = p; },
    now: c.now,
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

/* ── games that hold the record (the microphone, his record from the tape) ─────── */

test("a game's claim on the record lasts only while the page keeps making it", () => {
  const hold = createGameHold();
  assert.equal(hold.mode("mix", 0), "mix");
  // A game that listens through the microphone: the record is paused while it does, whatever
  // the parent's mode. Chromium's echo cancellation does not hear the record.
  hold.claim(1000);
  for (const m of ["mix", "duck", "pause"] as const) assert.equal(hold.mode(m, 1000), "pause");
  assert.equal(hold.mode("mix", 1000 + GAME_HOLD_MS - 1), "pause");
  assert.equal(hold.mode("duck", 1000 + GAME_HOLD_MS), "duck", "a page that stopped saying so no longer holds it");
  hold.claim(50_000);
  hold.release();
  assert.equal(hold.mode("mix", 50_002), "mix");
  assert.ok(GAME_HOLD_MS > IDLE_TIMEOUT_MS, "the hold outlasts the guard's own timeout");
});

test("a game that listens through the microphone still pauses the record while it listens", async () => {
  const r = rig({ mode: "pause" });    // what the hold gives the guard for a "quiet" claim
  await r.report(true);                // the page's heartbeat while the game listens
  assert.deepEqual(r.calls, ["pause"]);
  r.guard.reset();                     // the game ended
  await r.guard.idle();
  assert.deepEqual(r.calls, ["pause", "resume"]);
});

/* ── a game's claim changing the mode under a guard that is already acting ─────── */

test("a microphone game started while he is already playing still pauses the record", async () => {
  // He hit a pad (mix: nothing to do), then started Konsert before the page said he was idle.
  const r = rig({ mode: "mix" });
  await r.report(true);
  r.settings.mode = "pause";           // the "quiet" claim
  r.guard.reevaluate();
  await r.report(true);                // the claim's own report: he counts as playing
  assert.deepEqual(r.calls, ["pause"], "the record is not left in the room with the microphone");
});

test("a microphone game started while the record is ducked pauses it, and gives the volume back", async () => {
  const r = rig({ mode: "duck", volume: 40 });
  await r.report(true);
  r.settings.mode = "pause";
  r.guard.reevaluate();
  await r.guard.idle();
  assert.deepEqual(r.calls, ["volume 20", "volume 40", "pause"]);
  r.settings.mode = "duck";
  r.guard.reset();                     // the game ended
  await r.guard.idle();
  assert.deepEqual(r.calls, ["volume 20", "volume 40", "pause", "resume"]);
  assert.equal(r.stored(), null);
});

test("reevaluate with nothing held and nothing playing does nothing", async () => {
  const r = rig({ mode: "mix" });
  r.settings.mode = "pause";
  r.guard.reevaluate();
  await r.guard.idle();
  assert.deepEqual(r.calls, []);
});

/* ── the activity route's decisions (studioActivity) ──────────────────────── */

function routeRig(parents: StudioRecordMode = "mix", games: string[] = ["konsert"]) {
  const hold = createGameHold();
  const log: string[] = [];
  const guard = {
    activity: (p: boolean) => log.push(`activity ${p}`),
    reset: () => log.push("reset"),
    reevaluate: () => log.push("reevaluate"),
  };
  let now = 1000;
  const send = (p: Record<string, unknown>) => studioActivity(p, { hold, guard, games, micGames: ["konsert"], canPlay: true, parents, now });
  return { hold, log, send, mode: () => hold.mode(parents, now), tick: (ms: number) => { now += ms; } };
}

test("a game's claim that changes the mode makes the guard look again, once", () => {
  const r = routeRig("mix");
  r.send({ playing: true, game: "mic", run: "a" });
  assert.deepEqual(r.log, ["reevaluate", "activity true"]);
  assert.equal(r.mode(), "pause");
  r.send({ playing: true, game: "mic", run: "a" });       // the heartbeat: same mode
  assert.deepEqual(r.log, ["reevaluate", "activity true", "activity true"]);
});

test("a late heartbeat from a game that has ended is dropped, whole", () => {
  const r = routeRig("duck");
  r.send({ playing: true, game: "mic", run: "a" });
  r.send({ playing: false, game: "none", run: "a" });
  assert.deepEqual(r.log.slice(-1), ["reset"]);
  r.log.length = 0;
  r.send({ playing: true, game: "mic", run: "a" });       // sent before the end, arrived after
  r.send({ playing: true, game: "record", run: "a" });
  assert.deepEqual(r.log, [], "no claim, and no report that he plays");
  assert.equal(r.mode(), "duck", "the parent's mode is back");
  r.send({ playing: true, game: "mic", run: "b" });       // the next run is heard
  assert.equal(r.mode(), "pause");
});

test("a game the parent did not switch on claims nothing; a plain report is just a report", () => {
  const r = routeRig("mix", []);
  r.send({ playing: true, game: "mic", run: "a" });
  r.send({ playing: true, game: "record", run: "b" });
  r.send({ playing: true });
  assert.equal(r.mode(), "mix");
  assert.deepEqual(r.log, ["activity true", "activity true", "activity true"]);
});

test("the finished runs remembered are bounded", () => {
  const hold = createGameHold();
  for (let i = 0; i < 1000; i++) hold.release(`r${i}`);
  assert.equal(hold.finished("r999"), true);
  assert.equal(hold.finished("r0"), false, "the oldest are forgotten");
});

test("a game that plays his record itself (its loop of the tape) pauses the record for the run, and gives it back", () => {
  const r = routeRig("mix", ["remiks"]);
  r.send({ playing: true, game: "record", run: "g" });
  assert.equal(r.mode(), "pause", "one record at a time: the game's loop, not the speaker as well");
  assert.deepEqual(r.log, ["reevaluate", "activity true"]);
  r.tick(GAME_HOLD_MS - 1);
  r.send({ playing: true, game: "record", run: "g" });   // the heartbeat
  r.tick(GAME_HOLD_MS - 1);
  assert.equal(r.mode(), "pause");
  r.send({ playing: false, game: "none", run: "g" });
  assert.equal(r.mode(), "mix");
  assert.deepEqual(r.log.slice(-1), ["reset"], "the record comes back");
});

test("with no game switched on, a record game claims nothing", () => {
  const r = routeRig("mix", []);
  r.send({ playing: true, game: "record", run: "g" });
  assert.equal(r.mode(), "mix");
});

test("a bit of the record looping (again, his clips) pauses the record for the run, with or without games", () => {
  const r = routeRig("mix", []);
  r.send({ playing: true, game: "again", run: "c" });
  assert.equal(r.mode(), "pause");
  r.send({ playing: false, game: "none", run: "c" });
  assert.equal(r.mode(), "mix");
});

/* ── a pause longer than Music Assistant holds one ─────────────────────── */

test("pause: a record Music Assistant stopped after 30 s comes back when he stops playing", async () => {
  const r = rig({ mode: "pause" });
  await r.report(true);
  assert.equal(r.stored()?.item, "song", "which song it was is remembered");
  r.player.state = "idle";                     // MA's own stop, after 30 s of pause
  await r.report(false);
  assert.deepEqual(r.calls, ["pause", "resume"]);
  assert.equal(r.stored(), null);
});

test("pause: a stopped speaker is left alone when its song is another one, or gone", async () => {
  for (const item of ["other", null]) {
    const r = rig({ mode: "pause" });
    await r.report(true);
    Object.assign(r.player, { state: "idle", item });
    await r.report(false);
    assert.deepEqual(r.calls, ["pause"]);
    assert.equal(r.stored(), null);
  }
});

test("pause: a stopped record never starts by itself long after he left, or after a restart", async () => {
  const r = rig({ mode: "pause" });
  await r.report(true);
  r.player.state = "idle";
  r.failMa(true);
  await r.report(false);
  await r.c.advance(PARKED_RESUME_MS + RETRY_MS);
  r.failMa(false);
  await r.c.advance(RETRY_MS);
  assert.deepEqual(r.calls, ["pause"], "MA was away too long: the room stays quiet");
  assert.equal(r.stored(), null);

  const boot = rig({ mode: "pause", state: "idle" });
  boot.guard.recover({ player: "laptop", volume: null, duckedTo: null, paused: true, item: "song" });
  await boot.guard.idle();
  assert.deepEqual(boot.calls, [], "nobody knows how long ago that was");
});
