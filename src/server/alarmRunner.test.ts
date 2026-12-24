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
const CHIME_URL = "http://platebunken.example:8080/alarm/chime.wav";
const START = Date.UTC(2026, 11, 3, 5, 0);   // a Thursday, 06:00 in Oslo

type Did = ["volume", string, number] | ["play", string, string] | ["pause", string] | ["announce", string, string, number] | ["hush", string];

/** The chime as it should be: there, and fetched. */
const CHIME = { url: async (): Promise<string | null> => CHIME_URL, asked: async () => true };
/** Three ways it can fail: no file at the address, Music Assistant says no, and it never comes for the file. */
const BROKEN = {
  "no file": { chime: { url: async () => null, asked: async () => true } },
  "refused": { chime: { url: CHIME.url, asked: () => new Promise<boolean>(() => {}) }, announced: false },
  "never fetched": { chime: { url: CHIME.url, asked: async () => false } },
};

function fixture(opts: { volume?: number | null; ready?: boolean; state?: string; chime?: typeof CHIME; announced?: boolean; broken?: string[] } = {}) {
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
    play: async (p: string, uri: string) => { did.push(["play", p, uri]); if (opts.broken?.includes(uri)) throw new Error("no such station"); },
    pause: async (p: string) => { did.push(["pause", p]); },
    announce: async (p: string, url: string, level: number) => { did.push(["announce", p, url, level]); return opts.announced ?? true; },
    hush: async (p: string) => { did.push(["hush", p]); },
  };
  const gate = createPlayGate(db, async () => null);
  const runner = createAlarmRunner(db, opts.chime ?? CHIME, gate, { started: START, room });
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

test("a source her play button would refuse is never played: she gets the chime", async () => {
  for (const [source, why] of [[EXPLICIT, "marked explicit"], ["qobuz://album/999", "a uri the store has never seen"], [RADIO, "a station on no shelf"]] as const) {
    const { db, did, runner, ringAt } = fixture();
    stored(db, source);
    await runner.tick(ringAt);
    assert.deepEqual(did.filter((d) => d[0] === "play"), [], why);
    assert.deepEqual(did.map((d) => d.slice(0, 3)), [["announce", HERS, CHIME_URL]], `${why}: the chime, and nothing else touched`);
  }
});

test("blocked, or taken off her shelf, after she chose: the chime that morning", async () => {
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

test("the chime over a record that already plays goes to her speaker too", async () => {
  restoreTarget(null);
  const { db, did, runner, ringAt } = fixture({ state: "playing" });
  stored(db, CLEAN);
  await runner.tick(ringAt);
  assert.deepEqual(did.map((d) => d.slice(0, 3)), [["announce", HERS, CHIME_URL]], "a chime over it, no new record");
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

test("the wake-up sound and the chime stop at her room's ceiling, not the shared one", async () => {
  // Her speaker was left at 80 by something else: the fade goes to her ceiling and no further.
  const { db, did, runner, ringAt } = fixture({ volume: 80 });
  stored(db, CLEAN);
  await runner.tick(ringAt);
  for (let ms = 5_000; ms <= 90_000; ms += 5_000) await runner.tick(ringAt + ms);
  const levels = did.filter((d) => d[0] === "volume").map((d) => d[2] as number);
  assert.equal(Math.max(...levels), 30, "30 for her room, under the shared 50");
  assert.equal(levels.at(-1), 30);

  const g = fixture();
  await g.runner.tick(g.ringAt);   // no source: the chime
  assert.deepEqual(g.did, [["announce", HERS, CHIME_URL, Math.round((2 / 7) * 30)]]);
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

/* ── the chime: what rings when nothing is chosen, and never a voice (2026-12-24) ──────────── */

const MIN = 60_000;

test("no choice made: the chime, once, at the alarm's lowest level; there to stop only while it sounds", async () => {
  const { did, runner, ringAt } = fixture();
  await runner.tick(ringAt);
  assert.deepEqual(did, [["announce", HERS, CHIME_URL, Math.round((2 / 7) * 30)]]);
  assert.equal(runner.view(SIS).phase, "ringer");
  assert.equal(runner.view(SIS).fault, null);
  assert.equal(runner.ringing(SIS), true);
  // It ends by itself, and the machine stays "ringer": his first press then must not be spent on it.
  await runner.tick(ringAt + 30_000);
  assert.equal(runner.ringing(SIS), false);
  assert.equal(runner.view(SIS).phase, "ringer");
  assert.equal(did.length, 1, "the volume was left alone");
});

test("snooze and stop end the chime, put her volume back, and it rings again after a snooze", async () => {
  for (const button of ["snooze", "stop"] as const) {
    const { did, runner, ringAt } = fixture({ volume: 12 });
    await runner.tick(ringAt);
    assert.equal(await runner.press(SIS, button, ringAt + 5_000), true);
    assert.deepEqual(did.slice(-3), [["volume", HERS, 0], ["hush", HERS], ["volume", HERS, 12]], button);
    assert.equal(did.filter((d) => d[0] === "pause").length, 0, "a paused chime would go on at her next Play");
    assert.equal(runner.ringing(SIS), false);
    const before = did.length;
    await runner.tick(ringAt + 5_000 + 9 * MIN);
    assert.deepEqual(did.slice(before).map((d) => d[0]), button === "snooze" ? ["announce"] : [], button);
  }
});

test("a chime that cannot be played is a station that cannot be played: the next thing rings, and the parent is told", async () => {
  for (const [why, how] of Object.entries(BROKEN)) {
    const { db, did, runner, ringAt } = fixture(how);
    addToShelf(db, SIS, "radio", RADIO);
    await runner.tick(ringAt);
    const at = did.findIndex((d) => d[0] === "play");
    assert.deepEqual(did.slice(at - 1, at + 1), [["volume", HERS, 1], ["play", HERS, RADIO]], `${why}: a station from her shelf, from almost nothing`);
    assert.deepEqual(runner.view(SIS).fault, { at: ringAt, heard: "station" }, why);
    assert.equal(runner.ringing(SIS), true, why);
    assert.match((await runner.problems(ringAt)).join("\n"), /child_b: .*a station played instead/, why);
  }
});

test("her station fails and so does the chime: another station, never the same one again; with none left, the parent is told", async () => {
  const OTHER = "radiobrowser://radio/r2";
  const a = fixture({ ...BROKEN["no file"], broken: [RADIO] });
  addToShelf(a.db, SIS, "radio", RADIO);
  addToShelf(a.db, SIS, "radio", OTHER);
  stored(a.db, RADIO);
  await a.runner.tick(a.ringAt);
  assert.deepEqual(a.did.filter((d) => d[0] === "play").map((d) => d[2]), [RADIO, OTHER]);

  const b = fixture(BROKEN["no file"]);
  await b.runner.tick(b.ringAt);
  assert.deepEqual(b.did, []);
  assert.deepEqual(b.runner.view(SIS).fault, { at: b.ringAt, heard: null });
  assert.match((await b.runner.problems(b.ringAt)).join("\n"), /NOTHING was heard/);
  assert.equal((await b.runner.problems(b.ringAt + 25 * 60 * MIN)).filter((p) => /last ring/.test(p)).length, 0, "not for ever");
});

test("a station that fails gives the chime, and nothing to tell", async () => {
  const { db, did, runner, ringAt } = fixture({ broken: [RADIO] });
  addToShelf(db, SIS, "radio", RADIO);
  stored(db, RADIO);
  await runner.tick(ringAt);
  assert.deepEqual(did.at(-1)!.slice(0, 3), ["announce", HERS, CHIME_URL]);
  assert.equal(runner.view(SIS).fault, null);
  assert.deepEqual(await runner.problems(ringAt), []);
});

test("a chime that fails over her music never stops the music", async () => {
  const { did, runner, ringAt } = fixture({ ...BROKEN["never fetched"], state: "playing" });
  await runner.tick(ringAt);
  assert.deepEqual(did.map((d) => d[0]), ["announce"]);
  assert.deepEqual(runner.view(SIS).fault, { at: ringAt, heard: "music" });
});

test("a chime with no address is told before a morning is lost, but only while an alarm may need it", async () => {
  const { db, runner } = fixture(BROKEN["no file"]);
  assert.match((await runner.problems()).join("\n"), /SERVER_URL/);
  setAlarmChoice(db, SIS, { wake: "lys" });
  assert.deepEqual(await runner.problems(), [], "light only: nothing to play");
  setAlarmChoice(db, SIS, { wake: "lyd" });
  setAlarmParent(db, SIS, { enabled: false });
  assert.deepEqual(await runner.problems(), []);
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
