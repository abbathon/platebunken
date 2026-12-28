/**
 * The alarm when Music Assistant is away, slow or restarted (alarmRunner.ts; review C1, C2, N13 and
 * N14, 2026-12-27). The happy mornings are alarmRunner.test.ts's.
 *
 *   node --test src/server/alarmHold.test.ts
 *
 * The room here has a speaker that plays, a level, and a Music Assistant that can fail in the ways
 * the real one has. What is asked every time is what is heard in her room, not what was sent.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

delete process.env.MA_HOST;
delete process.env.MA_TOKEN;
process.env.VOLUME_CEILING = "50";

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { SNOOZE_MS, nextRing } = await import("../alarm/alarm.ts");
const { alarmConfig, setAlarmChoice, setAlarmParent } = await import("../alarm/store.ts");
const { MaLost, MaTimeout } = await import("../ma/client.ts");
const { createAlarmRunner } = await import("./alarmRunner.ts");
const { createPlayGate } = await import("./playGate.ts");
const { save } = await import("./settings.ts");
const { config } = await import("./config.ts");
const { restoreTarget } = await import("./speaker.ts");

const KID = config.profile.id, SIS = "child_b";
const HERS = "her-speaker", HIS = "his-speaker";
const RECORD = "qobuz://album/2", STATION = "radiobrowser://radio/r1";
const START = Date.UTC(2027, 0, 5, 5, 0); // a Tuesday, 06:00 in Oslo
const TICK = 5_000, MIN = 60_000, RING = 3 * MIN;
const HER_LEVEL = 40;

const soon = () => new Promise<void>((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 20; i++) await soon(); };
const later = () => { let done!: () => void; const p = new Promise<void>((r) => { done = r; }); return { p, done }; };

function fixture(opts: { chime?: "works" | "never" } = {}) {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review" });
  crateStore.upsertAlbum(db, { uri: RECORD, provider: "qobuz", itemId: "2", artist: "Artist", title: "Album", year: 2000, coverProxyId: null, explicit: false });
  save(db, { playerId: HERS, playerName: "x" }, SIS);
  setAlarmParent(db, SIS, { enabled: true, time: "06:01", days: "alle", maxRingMinutes: 3 });
  setAlarmChoice(db, SIS, { wake: "lyd", source: RECORD });

  const s = {
    state: "idle", what: "", volume: HER_LEVEL, plays: 0,
    /** What became of her press, when it did not simply play (speaker.ts putOnSince). */
    press: "hers" as "hers" | "asking" | null,
    /** Not connected: every command fails at once, and what is known of the speaker is what it was. */
    away: false,
    /** Instead of the record starting at once. */
    onPlay: null as null | (() => Promise<void> | void),
    pause: "works" as "works" | "fails" | "ignored",
    /** The speaker takes this long to say how it is. */
    asked: null as null | Promise<void>,
    /** Between the steps of the fade out. */
    onWait: null as null | (() => void),
    sent: [] as string[],
    /** The loudest the alarm's own sound has been, since this was last set to 0. */
    loudest: 0,
  };
  const heard = () => { if (s.state === "playing" && s.what !== "hers") s.loudest = Math.max(s.loudest, s.volume); };
  const begin = (what: string) => { s.what = what; s.state = "playing"; heard(); };
  const there = (cmd: string) => { if (s.away) throw new Error("Not connected"); s.sent.push(cmd); };
  const room = {
    ready: () => true,
    playerNow: async (p: string) => { await s.asked; return p === HERS ? { state: s.state, volume: s.volume } : { state: "idle", volume: 20 }; },
    setVolume: async (p: string, level: number) => { there(`volume ${level}`); if (p === HERS) { s.volume = level; heard(); } },
    play: async (p: string, uri: string) => { there(`play ${p} ${uri}`); if (p !== HERS) return; if (s.onPlay) await s.onPlay(); else begin(uri); },
    pause: async () => {
      there("pause");
      if (s.pause === "fails") throw new Error("Timed out: players/cmd/pause");
      if (s.pause === "works") s.state = "paused";
    },
    announce: async () => { there("chime"); return true; },
    hush: async () => { there("hush"); s.state = "idle"; },
    plays: (p: string) => (p === HERS ? s.plays : 0),
    putOn: (p: string, since: number) => (p === HERS && s.plays !== since ? s.press : null),
  };
  const chime = { url: async () => "http://platebunken.example:8080/alarm/chime.wav", asked: async () => opts.chime === "works" && !s.away };
  const make = (started = START) =>
    createAlarmRunner(db, chime, createPlayGate(db, async () => null), { started, room, wait: async () => { s.onWait?.(); } });
  const ringAt = nextRing(alarmConfig(db, SIS), START)!;
  /** She puts on a record, as speaker.play does it: counted, her level, then the music. */
  const putOn = (level: number) => { s.plays++; s.volume = level; s.what = "hers"; s.state = "playing"; };
  const count = (cmd: string) => s.sent.filter((c) => c.startsWith(cmd)).length;
  return { db, s, make, ringAt, begin, putOn, count };
}
type Runner = ReturnType<ReturnType<typeof fixture>["make"]>;
/** The ticks from `from` (not itself) up to and with `to`, after the ring. */
async function ticks(r: Runner, ringAt: number, from: number, to: number): Promise<void> {
  for (let t = from + TICK; t <= to; t += TICK) await r.tick(ringAt + t);
}
const stored = (db: ReturnType<typeof openStore>) =>
  JSON.parse((db.prepare("SELECT value FROM profile_setting WHERE key = 'alarm.ring'").get() as { value: string } | undefined)?.value ?? "null");

/* ── C1: Music Assistant is away at the second it rings ──────────────────────────────────────── */

test("away for the first 20 seconds: it sounds when it is back, from almost nothing, and the parent is told it was late", async () => {
  const { s, make, ringAt, count } = fixture();
  const r = make(), told: string[] = [];
  r.onFault(() => { void r.problems(ringAt).then((p) => told.push(p.at(-1) ?? "")); });
  s.away = true;
  await r.tick(ringAt);
  assert.deepEqual(r.view(SIS).fault, { at: ringAt, heard: null });
  assert.equal(r.ringing(SIS), false);
  await ticks(r, ringAt, 0, 15_000);
  s.away = false;
  await ticks(r, ringAt, 15_000, 20_000);
  assert.deepEqual([s.state, s.what, s.volume], ["playing", RECORD, 1]);
  assert.equal(r.ringing(SIS), true);
  assert.deepEqual(r.view(SIS).fault, { at: ringAt, heard: "late", lateMs: 20_000 });
  await ticks(r, ringAt, 20_000, 50_000);
  assert.ok(s.volume > 15 && s.volume < 25, `half way up after half a minute of sound, got ${s.volume}`);
  await ticks(r, ringAt, 50_000, 90_000);
  assert.equal(s.volume, HER_LEVEL);
  assert.equal(count("play"), 1);
  assert.deepEqual(told, [
    "child_b: at the last ring the chime could not be played; NOTHING was heard so far, and it is still trying",
    "child_b: at the last ring nothing could be played in time; it sounded, 20 s late",
  ]);
  // It rings as long as the parent set, from when it was heard.
  await ticks(r, ringAt, 90_000, RING + 15_000);
  assert.equal(s.state, "playing");
  await ticks(r, ringAt, RING + 15_000, RING + 20_000);
  assert.deepEqual([s.state, s.volume, r.view(SIS).phase], ["paused", HER_LEVEL, "venter"]);
});

test("away for the whole ring: tried to the end of it and not after, and the parent is told that nothing was heard", async () => {
  const { s, make, ringAt } = fixture();
  const r = make();
  let told = 0;
  r.onFault(() => { told++; });
  s.away = true;
  await r.tick(ringAt);
  await ticks(r, ringAt, 0, RING);
  assert.equal(r.view(SIS).phase, "venter");
  s.away = false;
  await ticks(r, ringAt, RING, RING + MIN);
  assert.deepEqual([s.state, s.volume], ["idle", HER_LEVEL], "a ring that is over never starts");
  assert.deepEqual(r.view(SIS).fault, { at: ringAt, heard: null });
  assert.match((await r.problems(ringAt + RING)).join(), /NOTHING was heard$/);
  assert.equal(told, 2, "when it went wrong, and when it was over");
});

test("away, and she presses Stop: it is not tried again when Music Assistant is back", async () => {
  for (const button of ["stop", "snooze"] as const) {
    const { s, make, ringAt } = fixture();
    const r = make();
    s.away = true;
    await r.tick(ringAt);
    assert.equal(await r.press(SIS, button, ringAt + 7_000), true);
    s.away = false;
    await ticks(r, ringAt, 5_000, MIN);
    assert.deepEqual([s.state, s.volume, s.sent.length], ["idle", HER_LEVEL, 0], button);
  }
});

test("a start Music Assistant has not answered is never joined by another, and is taken as the ring when it comes", async () => {
  const { s, make, ringAt, begin, count } = fixture({ chime: "works" });
  const r = make(), wakes = later();
  s.onPlay = () => { throw new MaTimeout("Timed out: player_queues/play_media", Promise.resolve(), wakes.p); };
  await r.tick(ringAt);
  await ticks(r, ringAt, 0, MIN);
  assert.equal(count("play"), 1, "one, for as long as Music Assistant holds it");
  assert.equal(count("chime"), 1);
  begin(RECORD);
  wakes.done();
  await settle();
  assert.equal(s.volume, 1, "it could still come, so the level stayed at almost nothing");
  await ticks(r, ringAt, MIN, MIN + 35_000);
  assert.ok(s.volume > 15 && s.volume < 25, `the late record is the ring now, and fades up: ${s.volume}`);
  assert.equal(count("play"), 1);
  await r.press(SIS, "stop", ringAt + 100_000);
  assert.deepEqual([s.state, s.volume], ["paused", HER_LEVEL]);
});

test("a start that was given up without a sound is asked for again", async () => {
  const { s, make, ringAt, count } = fixture();
  const r = make(), wakes = later();
  s.onPlay = () => { s.onPlay = null; throw new MaTimeout("Timed out: player_queues/play_media", Promise.resolve(), wakes.p); };
  await r.tick(ringAt);
  await ticks(r, ringAt, 0, 30_000);
  assert.equal(count("play"), 1);
  wakes.done();
  await settle();
  await ticks(r, ringAt, 30_000, 35_000);
  assert.deepEqual([count("play"), s.state, s.volume], [2, "playing", 1]);
});

test("a new record of hers while the alarm still tries: the alarm is done", async () => {
  const { s, make, ringAt, putOn } = fixture();
  const r = make();
  s.away = true;
  await r.tick(ringAt);
  s.away = false;
  putOn(30);
  await ticks(r, ringAt, 0, RING + MIN);
  assert.deepEqual([s.state, s.what, s.volume], ["playing", "hers", 30]);
});

test("her ring that waits for a slow Music Assistant does not hold up his", async () => {
  const { db, s, make, ringAt } = fixture();
  restoreTarget(HIS);
  setAlarmParent(db, KID, { enabled: true, time: "06:01", days: "alle" });
  setAlarmChoice(db, KID, { wake: "lyd", source: STATION });
  const r = make(), slow = later();
  s.onPlay = () => slow.p;
  const first = r.tick(ringAt);
  await settle();
  assert.equal(r.view(KID).phase, "ringer");
  await r.press(KID, "stop", ringAt + 1_000);
  assert.equal(r.view(KID).phase, "venter", "his is his, whatever hers waits for");
  let his = false;
  void r.tick(ringAt + TICK).then(() => { his = true; });
  await settle();
  assert.equal(his, true, "a tick goes on without her");
  slow.done();
  await first;
  restoreTarget(null);
});

/* ── C2: Stop, before the record has started and when Music Assistant is slow ────────────────── */

test("Stop before the record has started: it is silenced as it comes, and her level is back", async () => {
  for (const button of ["stop", "snooze"] as const) {
    const { s, make, ringAt, begin } = fixture();
    const r = make(), started = later(), heard: string[] = [];
    r.onEvent((_, name) => heard.push(name));
    s.onPlay = async () => { await started.p; begin(RECORD); };
    const ring = r.tick(ringAt);
    await settle();
    assert.equal(await r.press(SIS, button, ringAt + 100), true);
    assert.equal(s.state, "idle");
    started.done();
    await ring;
    assert.deepEqual([s.state, s.volume], ["paused", HER_LEVEL], button);
    assert.ok(s.loudest <= 1, `heard at ${s.loudest}`);
    await ticks(r, ringAt, 0, RING);
    assert.equal(s.state, "paused");
    assert.deepEqual(heard, [button === "stop" ? "stopped" : "snoozed"], "Home Assistant is not told of a ring after it is over");
  }
});

test("a record that comes after Stop, from a Music Assistant that woke up late, is paused at almost nothing", async () => {
  const { s, make, ringAt, begin } = fixture();
  const r = make(), wakes = later();
  s.onPlay = () => { throw new MaTimeout("Timed out: player_queues/play_media", Promise.resolve(), wakes.p); };
  await r.tick(ringAt);
  await r.press(SIS, "stop", ringAt + 20_000);
  assert.equal(r.view(SIS).phase, "venter");
  await ticks(r, ringAt, 20_000, 3 * MIN);
  assert.equal(s.volume, 1, "her level would be loud: it waits until nothing more can come");
  begin(RECORD);
  wakes.done();
  await ticks(r, ringAt, 3 * MIN, 3 * MIN + TICK);
  assert.deepEqual([s.state, s.volume, s.loudest], ["paused", HER_LEVEL, 1]);
});

test("a Music Assistant that never answers does not keep her level for ever", async () => {
  const { s, make, ringAt, begin } = fixture();
  const r = make();
  s.onPlay = () => { throw new MaTimeout("Timed out: player_queues/play_media", Promise.resolve(), new Promise(() => {})); };
  await r.tick(ringAt);
  await r.press(SIS, "stop", ringAt + 20_000);
  await ticks(r, ringAt, 20_000, 11 * MIN);
  assert.equal(s.volume, HER_LEVEL);
  begin(RECORD);
  await ticks(r, ringAt, 11 * MIN, 11 * MIN + TICK);
  assert.deepEqual([s.state, s.volume], ["paused", HER_LEVEL], "and it is still not wanted");
});

test("the connection goes while the record is asked for: taken as the ring if it came, and quiet after Stop if it comes later", async () => {
  const { s, make, ringAt, begin, count } = fixture();
  const r = make();
  s.onPlay = () => { s.onPlay = null; throw new MaLost(); };
  await r.tick(ringAt);
  begin(RECORD);
  await ticks(r, ringAt, 0, TICK);
  assert.equal(count("play"), 1);
  assert.equal(r.ringing(SIS), true);

  const b = fixture(), q = b.make();
  b.s.onPlay = () => { throw new MaLost(); };
  await q.tick(b.ringAt);
  await q.press(SIS, "stop", b.ringAt + 3_000);
  b.begin(RECORD);
  await ticks(q, b.ringAt, 0, TICK);
  assert.deepEqual([b.s.state, b.s.volume, b.s.loudest], ["paused", HER_LEVEL, 1]);
});

for (const how of ["fails", "ignored"] as const) {
  test(`a pause that ${how === "fails" ? "fails" : "is answered and not obeyed"}: every tick tries again, at almost nothing, and so does a second Stop`, async () => {
    const { s, make, ringAt, count } = fixture();
    const r = make();
    await r.tick(ringAt);
    await ticks(r, ringAt, 0, MIN);
    s.pause = how;
    await r.press(SIS, "stop", ringAt + 62_000);
    s.loudest = 0;
    await ticks(r, ringAt, MIN, 5 * MIN);
    assert.equal(s.state, "playing");
    assert.ok(count("pause") > 40, `${count("pause")} tries`);
    assert.equal(s.loudest, 0);
    s.pause = "works";
    assert.equal(await r.press(SIS, "stop", ringAt + 5 * MIN + 1_000), true, "a second Stop does something");
    assert.deepEqual([s.state, s.volume], ["paused", HER_LEVEL]);
    assert.equal(await r.press(SIS, "stop", ringAt + 5 * MIN + 2_000), false);
  });
}

test("Stop while the speaker is asked whether something plays: it does not ring after all", async () => {
  const { db, s, make, ringAt } = fixture();
  setAlarmChoice(db, SIS, { wake: "begge" });
  const r = make();
  await r.tick(ringAt - 30_000);
  assert.equal(r.view(SIS).phase, "lyser");
  const answer = later();
  s.asked = answer.p;
  const ring = r.tick(ringAt);
  await settle();
  await r.press(SIS, "stop", ringAt);
  answer.done();
  await ring;
  await ticks(r, ringAt, 0, MIN);
  assert.deepEqual([r.view(SIS).phase, s.state, s.sent], ["venter", "idle", []]);
});

/* ── N13: a record of her own, right after Stop ──────────────────────────────────────────────── */

test("a record she chooses while the alarm goes quiet is not paused, and its level is not touched", async () => {
  for (let step = 1; step <= 6; step++) {
    const { s, make, ringAt, putOn } = fixture();
    const r = make();
    await r.tick(ringAt);
    await ticks(r, ringAt, 0, MIN);
    let n = 0;
    s.onWait = () => { if (++n === step) putOn(33); };
    await r.press(SIS, "stop", ringAt + 62_000);
    await ticks(r, ringAt, MIN, 2 * MIN);
    assert.deepEqual([s.what, s.state, s.volume], ["hers", "playing", 33], `half a second ${step}`);
  }
});

test("a record she puts on while it rings is hers too: the end of the ring does not pause it", async () => {
  const { s, make, ringAt, putOn } = fixture();
  const r = make();
  await r.tick(ringAt);
  await ticks(r, ringAt, 0, 20_000);
  putOn(25);
  await ticks(r, ringAt, 20_000, RING + MIN);
  assert.deepEqual([s.what, s.state, s.volume], ["hers", "playing", 25]);
});

test("a record of her own right after Stop, and Music Assistant refuses it: the alarm still goes quiet", async () => {
  for (let step = 1; step <= 6; step++) {
    for (const wait of [0, 2]) { // the no comes at once, or two half seconds later, in the middle of the fade out
      const { s, make, ringAt } = fixture();
      const r = make();
      await r.tick(ringAt);
      await ticks(r, ringAt, 0, MIN);
      let n = 0;
      s.onWait = () => {
        if (++n === step) { s.plays++; s.volume = 33; s.press = "asking"; } // speaker.play sets her level first
        if (n === step + wait) s.press = null;
      };
      await r.press(SIS, "stop", ringAt + 62_000);
      s.press = null;
      await ticks(r, ringAt, MIN, MIN + 10_000);
      assert.deepEqual([s.state, s.volume], ["paused", HER_LEVEL], `half a second ${step}, the no after ${wait}`);
    }
  }
});

test("while Music Assistant has not answered her press nothing is touched; when it plays, it is hers", async () => {
  const { s, make, ringAt } = fixture();
  const r = make();
  await r.tick(ringAt);
  await ticks(r, ringAt, 0, 20_000);
  s.plays++; s.volume = 33; s.press = "asking";
  const sent = s.sent.length;
  await r.press(SIS, "stop", ringAt + 21_000);
  await ticks(r, ringAt, 20_000, 40_000);
  assert.equal(s.sent.length, sent);
  s.what = "hers"; s.press = "hers";
  await ticks(r, ringAt, 40_000, MIN);
  assert.deepEqual([s.what, s.state, s.volume, s.sent.length], ["hers", "playing", 33, sent]);
});

/* ── N14: the server is restarted in the middle of a ring ────────────────────────────────────── */

test("after a restart in the middle of the ring: Stop works, and her level comes back", async () => {
  const { db, s, make, ringAt } = fixture();
  const first = make();
  await first.tick(ringAt);
  await ticks(first, ringAt, 0, 20_000);
  assert.ok(s.volume < HER_LEVEL);

  const r = make(ringAt + 25_000);
  assert.equal(r.view(SIS).phase, "ringer", "her wall shows the ring at once");
  assert.equal(r.ringing(SIS), true);
  await r.tick(ringAt + 30_000);
  assert.ok(s.volume > 15 && s.volume < 25, `the fade goes on where it was: ${s.volume}`);
  assert.equal(await r.press(SIS, "stop", ringAt + 32_000), true);
  assert.deepEqual([s.state, s.volume], ["paused", HER_LEVEL]);
  assert.equal(stored(db), null, "nothing left for the next server");
  assert.equal(make(ringAt + MIN).view(SIS).phase, "av");
});

test("after a restart, and nobody presses: the ring ends when its time is out", async () => {
  const { s, make, ringAt, count } = fixture();
  await make().tick(ringAt);
  const r = make(ringAt + 25_000);
  await ticks(r, ringAt, 25_000, RING);
  assert.deepEqual([s.state, s.volume, count("play")], ["paused", HER_LEVEL, 1]);
});

test("a restart before anything was heard, one while the speaker will not be quiet, and one in the snooze", async () => {
  const a = fixture();
  a.s.away = true;
  await a.make().tick(a.ringAt);
  a.s.away = false;
  const r = a.make(a.ringAt + 8_000);
  await ticks(r, a.ringAt, 5_000, 10_000);
  assert.deepEqual([a.s.state, a.s.volume], ["playing", 1], "it still wakes her");

  const b = fixture(), first = b.make();
  await first.tick(b.ringAt);
  await ticks(first, b.ringAt, 0, MIN);
  b.s.pause = "fails";
  await first.press(SIS, "stop", b.ringAt + 62_000);
  b.s.pause = "works";
  const q = b.make(b.ringAt + 70_000);
  assert.equal(q.view(SIS).phase, "av");
  await q.tick(b.ringAt + 75_000);
  assert.deepEqual([b.s.state, b.s.volume], ["paused", HER_LEVEL]);

  const c = fixture(), before = c.make();
  await before.tick(c.ringAt);
  await before.press(SIS, "snooze", c.ringAt + 10_000);
  const after = c.make(c.ringAt + MIN);
  assert.equal(after.view(SIS).phase, "slumrer");
  await after.tick(c.ringAt + 10_000 + SNOOZE_MS);
  assert.deepEqual([c.count("play"), c.s.state], [2, "playing"], "she asked for nine minutes, not for the day");
});

test("a server that was away for hours: what plays by then is left alone, and in a quiet room her level is put back", async () => {
  for (const [state, volume] of [["playing", 7], ["idle", HER_LEVEL]] as const) {
    const { db, s, make, ringAt } = fixture();
    await make().tick(ringAt);
    s.state = state;
    s.volume = 7;
    const r = make(ringAt + 5 * 60 * MIN);
    const heard: string[] = [];
    r.onEvent((_, name) => heard.push(name));
    await r.tick(ringAt + 5 * 60 * MIN + TICK);
    assert.deepEqual([s.state, s.volume, heard, stored(db)], [state, volume, [], null]);
  }
});

test("a store that cannot be written: the ring is as good, only not over a restart", async () => {
  const { db, s, make, ringAt } = fixture();
  const r = make();
  db.exec("PRAGMA query_only = ON"); // as a full disk: every write is refused
  await r.tick(ringAt);
  await ticks(r, ringAt, 0, MIN);
  assert.deepEqual([s.state, s.volume], ["playing", HER_LEVEL]);
  await r.press(SIS, "stop", ringAt + 62_000);
  assert.deepEqual([s.state, s.volume], ["paused", HER_LEVEL]);
});
