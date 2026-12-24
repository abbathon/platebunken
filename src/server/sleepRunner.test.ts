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
const { createSleepRunner, maSleepRoom, RADIO_MS } = await import("./sleepRunner.ts");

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
  const s = { reachable: true, queue: undefined as PlayerQueue | undefined, volume: 40, calls: [] as string[] };
  const client = {
    async command<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      s.calls.push(cmd);
      if (cmd === "players/cmd/volume_set") s.volume = Number(args.volume_level);
      if (cmd === "players/cmd/pause" && s.queue) s.queue = { ...s.queue, state: "paused" };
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
  const make = () => createSleepRunner(db, maSleepRoom(r.ma), { playerOf: () => SPEAKER });
  return { ...r, make };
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
