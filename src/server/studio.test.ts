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
import { GAME_HOLD_MS, IDLE_TIMEOUT_MS, WAIT_CHECK_MS, createGameHold, createRecordGuard, duckedLevel, studioActivity, type GuardDeps, type GuardMode, type Pending } from "./studio.ts";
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

function rig(opts: { mode?: GuardMode; enabled?: boolean; state?: "playing" | "paused" | "idle"; volume?: number; pending?: Pending | null } = {}) {
  const c = clock();
  const player = { id: "laptop", state: opts.state ?? "playing", volume: opts.volume ?? 40 };
  const calls: string[] = [];
  let stored: Pending | null = opts.pending ?? null;
  let fail = false;
  const settings: { enabled: boolean; mode: GuardMode; duckPercent: number } = { enabled: opts.enabled ?? true, mode: opts.mode ?? "duck", duckPercent: 50 };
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

/* ── games that hold the record ("Plata venter", and the microphone) ─────── */

test("a game's claim on the record lasts only while the page keeps making it", () => {
  const hold = createGameHold();
  assert.equal(hold.mode("mix", 0), "mix");
  // A game that listens through the microphone: the record is paused while it does, whatever
  // the parent's mode. Chromium's echo cancellation does not hear the record.
  hold.claim("quiet", 1000);
  for (const m of ["mix", "duck", "pause"] as const) assert.equal(hold.mode(m, 1000), "pause");
  assert.equal(hold.mode("mix", 1000 + GAME_HOLD_MS - 1), "pause");
  assert.equal(hold.mode("duck", 1000 + GAME_HOLD_MS), "duck", "a page that stopped saying so no longer holds it");
  // "Plata venter": the other way round.
  hold.claim("wait", 50_000);
  for (const m of ["mix", "duck", "pause"] as const) assert.equal(hold.mode(m, 50_001), "wait");
  hold.release();
  assert.equal(hold.mode("mix", 50_002), "mix");
  assert.ok(GAME_HOLD_MS > IDLE_TIMEOUT_MS, "the hold outlasts the guard's own timeout");
});

test("Plata venter: the record plays while he plays, and waits when he stops", async () => {
  const r = rig({ mode: "wait" });
  await r.report(true);
  assert.deepEqual(r.calls, [], "he is playing: the record is left playing");
  await r.report(false);
  assert.deepEqual(r.calls, ["pause"], "he stopped: the record waits");
  assert.equal(r.stored()?.paused, true, "written down, so a restart puts it back");
  await r.report(true);
  await r.report(true);
  assert.deepEqual(r.calls, ["pause", "resume"], "he plays again: it carries on, once");
  assert.equal(r.stored(), null);
});

test("Plata venter: the record waits from the start, until his first hit", async () => {
  const r = rig({ mode: "wait" });
  await r.report(false);              // the game starting, with nothing played yet
  assert.deepEqual(r.calls, ["pause"]);
  await r.report(false);
  assert.deepEqual(r.calls, ["pause"], "and is not paused twice");
  await r.report(true);
  assert.deepEqual(r.calls, ["pause", "resume"]);
});

test("Plata venter: a lost idle still makes the record wait, after the idle timeout", async () => {
  const r = rig({ mode: "wait" });
  await r.report(true);
  await r.c.advance(IDLE_TIMEOUT_MS - 1);
  assert.deepEqual(r.calls, []);
  await r.c.advance(1);
  await r.guard.idle();
  assert.deepEqual(r.calls, ["pause"]);
});

test("Plata venter: when the game is over the waiting record carries on by itself", async () => {
  // The page says the game ended (the route resets the guard) ...
  const r = rig({ mode: "wait" });
  await r.report(false);
  r.settings.mode = "mix";
  r.guard.reset();
  await r.guard.idle();
  assert.deepEqual(r.calls, ["pause", "resume"]);
  // ... or the page died mid-game and its claim ran out: nobody says anything, and the
  // record must still not be left paused.
  const dead = rig({ mode: "wait" });
  await dead.report(false);
  dead.settings.mode = "mix";
  await dead.c.advance(WAIT_CHECK_MS);
  await dead.guard.idle();
  assert.deepEqual(dead.calls, ["pause", "resume"]);
  assert.equal(dead.stored(), null);
});

test("Plata venter: a record somebody started again while it waited is not touched", async () => {
  const r = rig({ mode: "wait" });
  await r.report(false);
  r.player.state = "playing";          // the parent pressed play
  await r.report(true);
  assert.deepEqual(r.calls, ["pause"], "no resume: that toggle would pause it again");
  assert.equal(r.stored(), null);
});

test("Plata venter: nothing playing, nothing to make wait; and the studio off does nothing", async () => {
  const r = rig({ mode: "wait", state: "idle" });
  await r.report(true);
  await r.report(false);
  assert.deepEqual(r.calls, []);
  const off = rig({ mode: "wait", enabled: false });
  await off.report(false);
  assert.deepEqual(off.calls, []);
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
  // He hit a pad (mix: nothing to do), then started Gjøk before the page said he was idle.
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

test("Plata venter started while the parent's pause holds the record lets it play while he plays", async () => {
  const r = rig({ mode: "pause" });
  await r.report(true);
  assert.deepEqual(r.calls, ["pause"]);
  r.settings.mode = "wait";
  r.guard.reevaluate();
  await r.guard.idle();
  assert.deepEqual(r.calls, ["pause", "resume"], "he is playing: the record plays");
  await r.report(false);
  assert.deepEqual(r.calls, ["pause", "resume", "pause"], "he stopped: it waits");
});

test("Plata venter started while the record is ducked and he is idle: it waits at full volume", async () => {
  const r = rig({ mode: "duck", volume: 40 });
  await r.report(true);
  await r.report(false);
  await r.report(true);
  r.calls.length = 0;
  await r.report(false);                // back to full
  await r.report(true);                 // ducked again
  r.guard.activity(false);              // stops ...
  r.settings.mode = "wait";             // ... just as the game's claim arrives
  r.guard.reevaluate();
  await r.guard.idle();
  assert.equal(r.player.state, "paused");
  assert.equal(r.player.volume, 40, "never left ducked under the pause");
});

test("reevaluate with nothing held and nothing playing does nothing", async () => {
  const r = rig({ mode: "mix" });
  r.settings.mode = "pause";
  r.guard.reevaluate();
  await r.guard.idle();
  assert.deepEqual(r.calls, []);
});

/* ── the activity route's decisions (studioActivity) ──────────────────────── */

function routeRig(parents: StudioRecordMode = "mix", games: string[] = ["venter", "gjok"]) {
  const hold = createGameHold();
  const log: string[] = [];
  const guard = {
    activity: (p: boolean) => log.push(`activity ${p}`),
    reset: () => log.push("reset"),
    reevaluate: () => log.push("reevaluate"),
  };
  let now = 1000;
  const send = (p: Record<string, unknown>) => studioActivity(p, { hold, guard, games, micGames: ["gjok"], canPlay: true, parents, now });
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
  r.send({ game: "venter", run: "a" });
  assert.deepEqual(r.log, [], "no claim, and no report that he plays");
  assert.equal(r.mode(), "duck", "the parent's mode is back");
  r.send({ playing: true, game: "mic", run: "b" });       // the next run is heard
  assert.equal(r.mode(), "pause");
});

test("Plata venter's heartbeat renews the claim and is not a report", () => {
  const r = routeRig("mix");
  r.send({ playing: false, game: "venter", run: "v" });
  assert.deepEqual(r.log, ["reevaluate", "activity false"]);
  r.tick(GAME_HOLD_MS - 1);
  r.send({ game: "venter", run: "v" });
  r.tick(GAME_HOLD_MS - 1);
  assert.equal(r.mode(), "wait");
  assert.deepEqual(r.log, ["reevaluate", "activity false"]);
});

test("a game the parent did not switch on claims nothing; a plain report is just a report", () => {
  const r = routeRig("mix", []);
  r.send({ playing: true, game: "mic", run: "a" });
  r.send({ playing: false, game: "venter", run: "b" });
  r.send({ playing: true });
  assert.equal(r.mode(), "mix");
  assert.deepEqual(r.log, ["activity true", "activity false", "activity true"]);
});

test("the finished runs remembered are bounded", () => {
  const hold = createGameHold();
  for (let i = 0; i < 1000; i++) hold.release(`r${i}`);
  assert.equal(hold.finished("r999"), true);
  assert.equal(hold.finished("r0"), false, "the oldest are forgotten");
});

test("a game that plays his record itself (its loop of the tape) pauses the record for the run, and gives it back", () => {
  const r = routeRig("mix", ["ekko"]);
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
