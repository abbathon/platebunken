/**
 * Her sleep timer's loop on its own (sleepRunner.ts), with a Music Assistant that can go away.
 *
 *   node --test src/server/sleepRunner.test.ts
 *
 * The routes and the happy evening are herWall.test.ts's. This file is about the night the
 * server restarts while Music Assistant cannot be reached: not knowing what plays is not the
 * same as the record having ended, and must never leave her music on all night.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { PlayerQueue } from "../ma/types.ts";

delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const { createProfile } = await import("../store/profiles.ts");
const { createSleepRunner, FADE_MS, maSleepRoom, RADIO_MS } = await import("./sleepRunner.ts");

const SIS = "child_b";
const SPEAKER = "her-speaker";

const queue = (index: number, elapsed: number, over: Partial<PlayerQueue> = {}, album: string | null = "qobuz://album/1"): PlayerQueue => ({
  queue_id: SPEAKER, display_name: "", active: true, available: true, items: 3, state: "playing",
  current_index: index, index_in_buffer: index, elapsed_time: elapsed, elapsed_time_last_updated: Date.now() / 1000,
  current_item: { queue_item_id: `q${index}`, name: "x", media_item: {
    item_id: `t${index}`, uri: `qobuz://track/${index}`, name: "Song", duration: 200, metadata: {},
    ...(album ? { album: { item_id: "1", name: "Record", uri: album } } : {}),
  } },
  next_item: null, flow_mode: false, shuffle_enabled: false, repeat_mode: "off", ...over,
} as PlayerQueue);

/** A fake Music Assistant; `reachable = false` is the server that cannot connect to it. */
function room() {
  const s = {
    reachable: true, queue: undefined as PlayerQueue | undefined, volume: 40, calls: [] as string[],
    /** What a pause does: it works, it is refused, or it is answered with a yes and the music plays on. */
    pause: "works" as "works" | "fails" | "ignored", volumeFails: false,
    /** The loudest it has been while something played, since it was last set to 0. */
    loudest: 0, plays: 0,
    /** What became of her press, when it did not simply play (speaker.ts putOnSince). */
    press: "hers" as "hers" | "asking" | null,
  };
  const heard = () => { if (s.queue?.state === "playing") s.loudest = Math.max(s.loudest, s.volume); };
  const client = {
    async command<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      s.calls.push(cmd);
      if (cmd === "players/cmd/volume_set") { if (s.volumeFails) throw new Error("Not connected"); s.volume = Number(args.volume_level); heard(); }
      if (cmd === "players/cmd/pause" && s.pause === "fails") throw new Error("Timed out: players/cmd/pause");
      if (cmd === "players/cmd/pause" && s.pause === "works" && s.queue) s.queue = { ...s.queue, state: "paused" };
      return null as T;
    },
    queue: (id: string) => (s.queue?.queue_id === id ? s.queue : undefined),
    player: () => ({ volume_level: s.volume }) as never,
  };
  // As index.ts wires it: a Music Assistant that will not connect answers null.
  const ma = async () => (s.reachable ? client : null);
  return { s, ma };
}

function fixture() {
  const db = openStore(":memory:");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review" });
  const r = room();
  const make = () => createSleepRunner(db, { ...maSleepRoom(r.ma), plays: () => r.s.plays, putOn: (_p: string, since: number) => (r.s.plays > since ? r.s.press : null) }, { playerOf: () => SPEAKER, wait: async () => {} });
  return { ...r, make, db };
}

test("a restart while Music Assistant is away: the record's timer waits, and still ends with the record", async () => {
  const { s, make } = fixture();
  s.queue = queue(1, 100);
  assert.equal(await make().start(SIS), true);

  // The server restarts mid-evening, and Music Assistant cannot be reached for a while.
  const after = make();
  s.reachable = false;
  await after.tick();
  await after.tick();
  assert.deepEqual(after.view(SIS), { on: true, mode: "record", progress: 0, fading: false, asleep: false }, "unknown is not the end of the record");

  // It is back and the record still plays: the timer was not lost along the way.
  s.reachable = true;
  s.queue = queue(2, 50);
  await after.tick();
  assert.equal(after.view(SIS).on, true);

  // Now the record really ends: the wall sleeps.
  s.queue = queue(2, 200, { state: "idle" });
  await after.tick();
  assert.equal(after.view(SIS).asleep, true);
});

test("a station's half hour runs out while Music Assistant is away: it is paused once it can be", async () => {
  const { s, make } = fixture();
  s.queue = queue(0, 10, { items: 1 }, null);
  const start = Date.now();
  await make().start(SIS, start);

  const after = make();
  s.reachable = false;
  await after.tick(start + RADIO_MS + 1000);
  assert.equal(after.view(SIS).on, true, "not asleep with nothing paused");
  assert.deepEqual(s.calls, []);

  s.reachable = true;
  await after.tick(start + RADIO_MS + 6000);
  assert.deepEqual(s.calls.filter((c) => c === "players/cmd/pause"), ["players/cmd/pause"]);
  assert.equal(after.view(SIS).asleep, true);
  await after.tick(start + RADIO_MS + 11_000);
  assert.equal(after.view(SIS).asleep, true, "the music it stopped does not wake the wall");
});

test("Music Assistant answers and the player has no queue at all: that record is over", async () => {
  const { s, make } = fixture();
  s.queue = queue(1, 100);
  const runner = make();
  await runner.start(SIS);
  s.queue = undefined;
  await runner.tick();
  assert.equal(runner.view(SIS).asleep, true);
  assert.deepEqual(s.calls.filter((c) => c === "players/cmd/pause"), [], "nothing plays, so nothing to stop");
});

test("the moon on a record paused so long that Music Assistant stopped it: the wall goes dark, nothing starts", async () => {
  const { s, make } = fixture();
  s.queue = queue(1, 100, { state: "idle" });
  const r = make();
  assert.equal(await r.start(SIS), true, "she is shown a paused song and its moon, so the moon must work");
  await r.tick();
  assert.equal(r.view(SIS).asleep, true);
  assert.equal(s.calls.some((c) => c.startsWith("players/cmd/play")), false);
});

/* ── silence is what the speaker says, not what it was told (review C3, 2026-12-27) ──────────── */

const pauses = (s: { calls: string[] }) => s.calls.filter((c) => c === "players/cmd/pause").length;

for (const how of ["fails", "ignored"] as const) {
  test(`a pause that ${how === "fails" ? "fails" : "is answered, and not obeyed"}: tried again until it is quiet; her level waits, and so does the dark wall`, async () => {
    const { s, make } = fixture();
    s.queue = queue(0, 10, { items: 1 }, null);
    const r = make(), start = Date.now(), end = start + RADIO_MS;
    await r.start(SIS, start);
    await r.tick(end - 5_000);
    s.pause = how;
    s.loudest = 0;
    for (let k = 1; k <= 100; k++) await r.tick(end + k * 5_000);
    assert.equal(r.view(SIS).asleep, false, "the wall does not say asleep over music");
    assert.equal(r.view(SIS).on, true);
    assert.equal(s.queue.state, "playing");
    assert.ok(s.loudest <= 1, `almost nothing for as long as it plays, was ${s.loudest}`);
    assert.equal(pauses(s), 100, "one try for each tick");

    s.pause = "works";
    await r.tick(end + 600_000);
    assert.equal(s.queue.state as string, "paused");
    assert.equal(s.volume, 40, "now hers again");
    assert.equal(r.view(SIS).asleep, true);
    assert.equal(s.loudest, 1);
  });
}

test("a restart while the pause is not obeyed: the next server goes on with it, and knows her level", async () => {
  const { s, make } = fixture();
  s.queue = queue(0, 10, { items: 1 }, null);
  const start = Date.now(), end = start + RADIO_MS;
  s.pause = "fails";
  const first = make();
  await first.start(SIS, start);
  await first.tick(end + 1_000);
  const after = make();
  assert.equal(after.view(SIS).asleep, false);
  s.pause = "works";
  await after.tick(end + 9_000);
  assert.deepEqual([s.queue.state, s.volume, after.view(SIS).asleep], ["paused", 40, true]);
});

test("the moon taken back while the pause is not obeyed: her level, and her music", async () => {
  const { s, make } = fixture();
  s.queue = queue(0, 10, { items: 1 }, null);
  const r = make(), start = Date.now();
  s.pause = "fails";
  await r.start(SIS, start);
  await r.tick(start + RADIO_MS + 1_000);
  assert.ok(s.volume <= 1);
  await r.cancel(SIS);
  assert.equal(s.volume, 40);
  const before = pauses(s);
  await r.tick(start + RADIO_MS + 6_000);
  assert.deepEqual([pauses(s), s.volume, r.view(SIS).on], [before, 40, false]);
});

test("something she puts on while the pause is not obeyed is hers: not paused, and at her level", async () => {
  const { s, make } = fixture();
  s.queue = queue(0, 10, { items: 1 }, null);
  const r = make(), start = Date.now();
  s.pause = "ignored";
  await r.start(SIS, start);
  await r.tick(start + RADIO_MS + 1_000);
  s.plays++;
  s.queue = queue(0, 1, { items: 12 }, "qobuz://album/7");
  s.pause = "works";
  await r.tick(start + RADIO_MS + 6_000);
  await r.tick(start + RADIO_MS + 11_000);
  assert.deepEqual([s.queue.state, s.volume, r.view(SIS).on, r.view(SIS).asleep], ["playing", 40, false, false]);
});

test("silent, but her level could not be put back: it is, as soon as it can be", async () => {
  const { s, make } = fixture();
  s.queue = queue(2, 170);
  const r = make();
  await r.start(SIS);
  await r.tick();
  assert.ok(s.volume < 40, "fading");
  s.queue = queue(2, 200, { state: "idle" });
  s.volumeFails = true;
  await r.tick();
  assert.equal(r.view(SIS).asleep, true);
  s.volumeFails = false;
  await r.tick();
  assert.equal(s.volume, 40);
  assert.equal(r.view(SIS).asleep, true);
});

test("the moon taken back in the middle of a tick is not put on again by it", async () => {
  const { db, s, ma } = fixture();
  s.queue = queue(2, 150);
  let press: (() => Promise<void>) | null = null;
  const room = maSleepRoom(ma);
  const r = createSleepRunner(db, { ...room, setVolume: async (p, v) => { await room.setVolume(p, v); const now = press; press = null; await now?.(); } }, { playerOf: () => SPEAKER });
  await r.start(SIS);
  press = () => r.cancel(SIS);
  await r.tick();
  assert.equal(r.view(SIS).on, false);
  assert.equal(s.volume, 40);
});

test("a store that cannot be written does not leave the music on", async () => {
  const { db, s, make } = fixture();
  db.exec("PRAGMA query_only = ON"); // as a full disk: every write is refused
  s.queue = queue(0, 10, { items: 1 }, null);
  const r = make(), start = Date.now();
  assert.equal(await r.start(SIS, start), true);
  await r.tick(start + RADIO_MS - FADE_MS / 2);
  await r.tick(start + RADIO_MS + 1_000);
  assert.deepEqual([s.queue.state, s.volume, r.view(SIS).asleep], ["paused", 40, true]);
});

/* ── one of her own lists: every song is from another record (review N8) ─────────────────────── */

const song = (i: number, elapsed: number, items: number, over: Partial<PlayerQueue> = {}) =>
  queue(i, elapsed, { items, next_item: i + 1 < items ? { queue_item_id: `q${i + 1}`, name: "x" } : null, ...over }, `qobuz://album/${100 + i}`);

test("the moon on a list: the next song does not turn it off, and it ends with the list", async () => {
  const { s, make } = fixture();
  s.queue = song(1, 50, 5);
  const r = make();
  await r.start(SIS);
  for (const i of [1, 2, 3]) {
    s.queue = song(i, 60, 5);
    await r.tick();
    assert.deepEqual([r.view(SIS).on, r.view(SIS).mode, s.volume], [true, "record", 40], `song ${i + 1}`);
  }
  s.queue = song(4, 140, 5);
  await r.tick();
  assert.equal(r.view(SIS).fading, true, "the list's last song eases down");
  assert.ok(s.volume >= 18 && s.volume <= 23, `about 20, got ${s.volume}`);
  s.queue = song(4, 200, 5, { state: "idle" });
  await r.tick();
  assert.deepEqual([r.view(SIS).asleep, s.volume, pauses(s)], [true, 40, 0]);
});

test("a long list has no end tonight: once the half hour is over the song that plays is the last, and no other is heard", async () => {
  const { s, make } = fixture();
  const start = Date.now();
  s.queue = song(0, 0, 60);
  const r = make();
  await r.start(SIS, start);
  // 200 seconds a song: at half an hour the tenth is on, and ends at 2000 s.
  let at = 0;
  for (; at < 3_000 && !r.view(SIS).asleep; at += 5) {
    const i = Math.floor(at / 200);
    s.queue = song(i, at % 200, 60, { state: s.queue.state, elapsed_time_last_updated: (start + at * 1000) / 1000 });
    if (at === 1_700) assert.deepEqual([s.volume, r.view(SIS).fading], [40, false], "nothing changes before the half hour");
    await r.tick(start + at * 1000);
    assert.ok(s.queue.current_index! <= 9, "the eleventh song never sounds");
  }
  assert.ok(at >= 1_990 && at <= 2_005, `stopped at the end of a song, at ${at} s`);
  assert.deepEqual([s.queue.state, s.volume, pauses(s)], ["paused", 40, 1]);
});

test("she puts on something else while the moon is on a list: it was not the last", async () => {
  const { s, make } = fixture();
  s.queue = song(1, 50, 5);
  const r = make();
  await r.start(SIS);
  await r.tick();
  // A record of five songs, as many as the list had, from its third: only the press tells them apart.
  s.plays++;
  s.queue = queue(2, 1, { items: 5 }, "qobuz://album/7");
  await r.tick();
  assert.deepEqual([r.view(SIS).on, r.view(SIS).asleep, s.volume], [false, false, 40]);
  // And from somewhere else than her wall: another queue.
  s.queue = song(3, 50, 9);
  await r.start(SIS);
  await r.tick();
  s.queue = queue(0, 1, { items: 12, current_item: { ...queue(0, 1, {}, "qobuz://album/8").current_item!, queue_item_id: "z0" } }, "qobuz://album/8");
  await r.tick();
  assert.deepEqual([r.view(SIS).on, r.view(SIS).asleep], [false, false]);
});

test("back a song from the last one, in the middle of the fade: it plays on at her level, and the end is still the end", async () => {
  const { s, make } = fixture();
  s.queue = queue(2, 150);
  const r = make();
  await r.start(SIS);
  await r.tick();
  assert.ok(s.volume < 40);
  s.queue = queue(1, 1);
  await r.tick();
  assert.deepEqual([s.volume, s.queue.state, r.view(SIS).on, r.view(SIS).fading], [40, "playing", true, false]);
  s.queue = queue(2, 200, { state: "idle" });
  await r.tick();
  assert.equal(r.view(SIS).asleep, true);
});

test("a queue set to repeat starts over after its last song: that is the end too", async () => {
  const { s, make } = fixture();
  s.queue = queue(2, 100, { repeat_mode: "all" });
  const r = make();
  await r.start(SIS);
  await r.tick();
  s.queue = queue(0, 1, { repeat_mode: "all" });
  await r.tick();
  assert.deepEqual([s.queue.state, s.volume, r.view(SIS).asleep], ["paused", 40, true]);
});

/** A station whose half hour is over at `end`. */
async function station() {
  const f = fixture(), start = Date.now(), end = start + RADIO_MS + 1000;
  f.s.queue = queue(0, 10, { items: 1 }, null);
  const r = f.make();
  await r.start(SIS, start);
  return { ...f, r, end };
}

test("a record she chooses as the timer ends, and Music Assistant refuses it: the music still stops", async () => {
  const { s, r, end } = await station();
  s.pause = "ignored"; // it is about to stop
  await r.tick(end);
  s.pause = "works";
  s.plays++; s.volume = 33; s.press = "asking"; // speaker.play sets her level first
  await r.tick(end + 5_000);
  assert.deepEqual([s.queue!.state, s.volume, r.view(SIS).on], ["playing", 33, true], "nothing is touched before the answer");
  s.press = null;
  await r.tick(end + 10_000);
  assert.deepEqual([s.queue!.state, s.volume, r.view(SIS).asleep], ["paused", 40, true]);
});

test("a record she chooses just before the timer ends: the end waits for Music Assistant's answer", async () => {
  for (const answer of ["hers", null] as const) {
    const { s, r, end } = await station();
    s.plays++; s.press = "asking";
    await r.tick(end);
    assert.equal(s.calls.includes("players/cmd/pause"), false);
    s.press = answer;
    await r.tick(end + 5_000);
    assert.equal(s.queue!.state, "paused", "the half hour is over, whatever plays, as before");
  }
});

test("a list plays with the moon on, and a record is refused: the timer is not taken off", async () => {
  const { s, make } = fixture(), start = Date.now();
  const r = make();
  s.queue = queue(0, 10);
  await r.start(SIS, start);
  s.queue = queue(1, 10, {}, "qobuz://album/2"); // the next song is from another record: a list
  await r.tick(start + 5_000);
  s.plays++; s.press = "asking";
  await r.tick(start + 10_000);
  s.press = null;
  await r.tick(start + 15_000);
  assert.equal(r.view(SIS).on, true);
  s.plays++; s.press = "hers";
  await r.tick(start + 20_000);
  assert.equal(r.view(SIS).on, false, "a real one takes it off, as before");
});
