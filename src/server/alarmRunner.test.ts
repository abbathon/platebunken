/**
 * The alarm loop, ringing in a fake room (alarmRunner.ts).
 *
 *   node --test src/server/
 *
 * What the alarm decides is src/alarm/alarm.test.ts's. This file is about what it then does to
 * a child's speaker at seven in the morning with nobody watching: that it plays only what her
 * play button would, on her own speaker, and never above her room's ceiling.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

delete process.env.MA_HOST;
delete process.env.MA_TOKEN;
process.env.VOLUME_CEILING = "50";
// Her room is measured lower than the shared number (config.ts `roomCeilings`).
process.env.VOLUME_CEILING__CHILD_B = "30";

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { block } = await import("../store/blocks.ts");
const { addToShelf, removeFromShelf } = await import("../store/shelves.ts");
const { nextRing } = await import("../alarm/alarm.ts");
const { alarmConfig, setAlarmChoice, setAlarmParent } = await import("../alarm/store.ts");
const { createAlarmRunner } = await import("./alarmRunner.ts");
const { createPlayGate } = await import("./playGate.ts");
const { save } = await import("./settings.ts");
const { config } = await import("./config.ts");
const { restoreTarget } = await import("./speaker.ts");

const KID = config.profile.id;
const SIS = "child_b";
const HERS = "her-speaker";
const CLEAN = "qobuz://album/2", EXPLICIT = "qobuz://album/3", RADIO = "radiobrowser://radio/r1";
const GREETING_URL = "http://ha/greeting.mp3";
const START = Date.UTC(2026, 11, 3, 5, 0);   // a Thursday, 06:00 in Oslo

type Did = ["volume", string, number] | ["play", string, string] | ["pause", string] | ["announce", string, string, number];

function fixture(opts: { volume?: number | null; ready?: boolean; state?: string } = {}) {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review" });
  for (const [uri, explicit] of [[CLEAN, false], [EXPLICIT, true]] as const) {
    const n = uri.split("/").pop()!;
    crateStore.upsertAlbum(db, { uri, provider: "qobuz", itemId: n, artist: `Artist ${n}`, title: `Album ${n}`, year: 2000, coverProxyId: null, explicit });
  }
  save(db, { playerId: HERS, playerName: "x" }, SIS);
  setAlarmParent(db, SIS, { enabled: true, time: "06:01", days: "alle" });
  setAlarmChoice(db, SIS, { wake: "lyd" });

  const did: Did[] = [];
  const room = {
    ready: () => opts.ready ?? true,
    playerNow: async () => ({ state: opts.state ?? "idle", volume: opts.volume === undefined ? 20 : opts.volume }),
    setVolume: async (p: string, level: number) => { did.push(["volume", p, level]); },
    play: async (p: string, uri: string) => { did.push(["play", p, uri]); },
    pause: async (p: string) => { did.push(["pause", p]); },
    announce: async (p: string, url: string, level: number) => { did.push(["announce", p, url, level]); return true; },
  };
  const gate = createPlayGate(db, async () => null);
  const runner = createAlarmRunner(db, { audioUrl: async () => GREETING_URL }, gate, { started: START, room });
  const ringAt = nextRing(alarmConfig(db, SIS), START)!;
  return { db, did, runner, ringAt };
}

/** What she chose, written straight to the store: as a row from before the gate, or a page that lied. */
const stored = (db: Parameters<typeof setAlarmChoice>[0], source: string) => setAlarmChoice(db, SIS, { source });

test("her alarm plays the record she chose, on her speaker, from almost nothing", async () => {
  const { db, did, runner, ringAt } = fixture();
  stored(db, CLEAN);
  await runner.tick(ringAt);
  assert.deepEqual(did.slice(0, 2), [["volume", HERS, 1], ["play", HERS, CLEAN]], "volume before audio");
  assert.equal(runner.view(SIS).phase, "ringer");
});

test("a source her play button would refuse is never played: she gets the greeting", async () => {
  for (const [source, why] of [[EXPLICIT, "marked explicit"], ["qobuz://album/999", "a uri the store has never seen"], [RADIO, "a station on no shelf"]] as const) {
    const { db, did, runner, ringAt } = fixture();
    stored(db, source);
    await runner.tick(ringAt);
    assert.deepEqual(did.filter((d) => d[0] === "play"), [], why);
    assert.deepEqual(did.map((d) => d.slice(0, 3)), [["announce", HERS, GREETING_URL]], `${why}: the greeting, and nothing else touched`);
  }
});

test("blocked, or taken off her shelf, after she chose: the greeting that morning", async () => {
  const a = fixture();
  stored(a.db, CLEAN);
  block(a.db, { kind: "artist", artist: "Artist 2", title: null, uri: null });
  await a.runner.tick(a.ringAt);
  assert.deepEqual(a.did.map((d) => d[0]), ["announce"]);

  const b = fixture();
  addToShelf(b.db, SIS, "radio", RADIO);
  stored(b.db, RADIO);
  removeFromShelf(b.db, SIS, "radio", RADIO);
  await b.runner.tick(b.ringAt);
  assert.deepEqual(b.did.map((d) => d[0]), ["announce"]);
});

test("a station on her shelf rings", async () => {
  const { db, did, runner, ringAt } = fixture();
  addToShelf(db, SIS, "radio", RADIO);
  stored(db, RADIO);
  await runner.tick(ringAt);
  assert.deepEqual(did[1], ["play", HERS, RADIO]);
});

test("her alarm rings on her own speaker when the default profile has none", async () => {
  // It asked speaker.canPlay(), which is about HIS speaker: unset there, silence here.
  restoreTarget(null);
  const { db, did, runner, ringAt } = fixture();
  stored(db, CLEAN);
  await runner.tick(ringAt);
  assert.deepEqual(did[1], ["play", HERS, CLEAN]);
});

test("the greeting over a record that already plays goes to her speaker too", async () => {
  restoreTarget(null);
  const { db, did, runner, ringAt } = fixture({ state: "playing" });
  stored(db, CLEAN);
  await runner.tick(ringAt);
  assert.deepEqual(did.map((d) => d.slice(0, 3)), [["announce", HERS, GREETING_URL]], "a chime over it, no new record");
});

test("no speaker of her own, or no Music Assistant: silent, and nothing is sent anywhere", async () => {
  const a = fixture();
  save(a.db, { playerId: null, playerName: null }, SIS);
  restoreTarget("his-speaker");
  await a.runner.tick(a.ringAt);
  restoreTarget(null);
  assert.deepEqual(a.did, [], "never his speaker instead");

  const b = fixture({ ready: false });
  await b.runner.tick(b.ringAt);
  assert.deepEqual(b.did, []);
});

test("the wake-up sound and the greeting stop at her room's ceiling, not the shared one", async () => {
  // Her speaker was left at 80 by something else: the fade goes to her ceiling and no further.
  const { db, did, runner, ringAt } = fixture({ volume: 80 });
  stored(db, CLEAN);
  await runner.tick(ringAt);
  for (let ms = 5_000; ms <= 90_000; ms += 5_000) await runner.tick(ringAt + ms);
  const levels = did.filter((d) => d[0] === "volume").map((d) => d[2] as number);
  assert.equal(Math.max(...levels), 30, "30 for her room, under the shared 50");
  assert.equal(levels.at(-1), 30);

  const g = fixture();
  await g.runner.tick(g.ringAt);   // no source: the greeting
  assert.deepEqual(g.did, [["announce", HERS, GREETING_URL, Math.round((2 / 7) * 30)]]);
});

/* ── the fade and the child's own volume (2026-12-03 review) ──────────── */

test("the fade climbs each tick while it rings, and says that it is ringing", async () => {
  const { db, did, runner, ringAt } = fixture({ volume: 30 });
  stored(db, CLEAN);
  assert.equal(runner.ringing(SIS), false);
  await runner.tick(ringAt);
  assert.equal(runner.ringing(SIS), true);
  await runner.tick(ringAt + 30_000);
  await runner.tick(ringAt + 60_000);
  const levels = did.filter((d) => d[0] === "volume").map((d) => d[2]);
  assert.deepEqual(levels, [1, 1, 16, 30]);
});

test("a press on the volume while it rings ends the fade at that level: no tick turns it back", async () => {
  const { db, did, runner, ringAt } = fixture({ volume: 30 });
  stored(db, CLEAN);
  await runner.tick(ringAt);
  await runner.tick(ringAt + 10_000);
  const before = did.length;
  assert.equal(runner.volumePressed(SIS), true, "it was fading");
  await runner.tick(ringAt + 15_000);
  await runner.tick(ringAt + 60_000);
  assert.deepEqual(did.slice(before), [], "the alarm leaves the volume where the child put it");
  assert.equal(runner.ringing(SIS), true, "turning it down is not turning it off");
});

test("an alarm that only greeted is not something to stop: his first press must not be spent on it", async () => {
  // No record chosen: "God morgen!" is said once and the room is quiet, though the machine
  // stays in its ringing phase for the length of a ring.
  const { did, runner, ringAt } = fixture();
  await runner.tick(ringAt);
  assert.deepEqual(did.map((d) => d[0]), ["announce"]);
  assert.equal(runner.view(SIS).phase, "ringer");
  assert.equal(runner.ringing(SIS), false);
});

test("a press on the volume when nothing rings is nothing to the alarm", () => {
  const { runner } = fixture();
  assert.equal(runner.volumePressed(SIS), false);
  assert.equal(runner.ringing(SIS), false);
});

/* ── the parent turns it off during the light-up (2026-12-17 review) ──────────────────────── */

test("turned off during the light-up: the wall's sunrise ends, HA hears it stopped, and nothing plays", async () => {
  const { db, did, runner, ringAt } = fixture();
  stored(db, CLEAN);
  setAlarmChoice(db, SIS, { wake: "begge" });
  const heard: string[] = [];
  runner.onEvent((pid, name) => { if (pid === SIS) heard.push(name); });
  await runner.tick(ringAt - 30_000);
  assert.equal(runner.view(SIS).phase, "lyser");
  assert.equal(runner.view(SIS).lightFullAt, ringAt);
  setAlarmParent(db, SIS, { enabled: false });
  await runner.tick(ringAt - 25_000);
  assert.equal(runner.view(SIS).phase, "av");
  assert.equal(runner.view(SIS).lightFullAt, null, "no sunrise left on her wall");
  assert.deepEqual(heard, ["stopped"], "HA's room light goes back too");
  await runner.tick(ringAt);
  await runner.tick(ringAt + 5_000);
  assert.deepEqual(did, [], "an alarm the parent turned off never rings");
});
