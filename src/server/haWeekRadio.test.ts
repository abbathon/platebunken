/**
 * "Ukens musikk" (weekly.ts) and "Radio" (haRadio.ts), the two HA entities of 0.9.25, and both
 * on the wire through the bridge (haBridge.ts) against a broker made of a socket.
 *
 *   node --test src/server/haWeekRadio.test.ts
 *
 * Nothing plays: the radio's room is a recorder, and Music Assistant is never configured.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Socket } from "node:net";
import type { AddressInfo } from "node:net";

delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile, getProfile, pin, profileSettings } = await import("../store/profiles.ts");
const { recordFound } = await import("../store/found.ts");
const { setTop10 } = await import("../store/top10.ts");
const { recordListen } = await import("../store/stats.ts");
const { addToShelf, removeFromShelf } = await import("../store/shelves.ts");
const { isoWeek, weekState, weekHaState, summarize, WEEK_KEY } = await import("./weekly.ts");
const { RADIO_OFF, chooseRadio, parseRadioCommand, radioOptions, radioState } = await import("./haRadio.ts");
const { createAlarmRunner } = await import("./alarmRunner.ts");
const { createPlayGate } = await import("./playGate.ts");
const { startHaBridge } = await import("./haBridge.ts");
const { forgetMachines } = await import("./machine.ts");
const { encodePublish, parsePublish, readPackets } = await import("./mqtt.ts");
const { config } = await import("./config.ts");

const KID = config.profile.id;
const SIS = "kid_b";
const iso = (s: string) => Date.parse(s);

// ── the week ─────────────────────────────────────────────────────────

test("the ISO week in Oslo: Monday 00:00 Oslo to Monday 00:00, whatever the clock change", () => {
  // Friday 4 December 2026: week 49, from Monday 30 November (CET, UTC+1).
  assert.deepEqual(isoWeek(iso("2026-12-04T12:00:00Z")), { week: "2026-W49", start: iso("2026-11-29T23:00:00Z"), end: iso("2026-12-06T23:00:00Z") });
  // Sunday 23:30 in Oslo is still that week; Monday 00:00 in Oslo is the next.
  assert.equal(isoWeek(iso("2026-12-06T22:30:00Z")).week, "2026-W49");
  assert.equal(isoWeek(iso("2026-12-06T23:00:00Z")).week, "2026-W50");
  // Monday 00:30 Oslo is 23:30 UTC on Sunday: already the new week.
  assert.equal(isoWeek(iso("2026-12-06T23:30:00Z")).week, "2026-W50");
  // Spring forward (Sunday 29 March 2026): the week starts at CET midnight and ends at CEST midnight.
  assert.deepEqual(isoWeek(iso("2026-03-29T12:00:00Z")), { week: "2026-W13", start: iso("2026-03-22T23:00:00Z"), end: iso("2026-03-29T22:00:00Z") });
  // Fall back (Sunday 25 October 2026): from CEST midnight to CET midnight, a week of 169 hours.
  const fall = isoWeek(iso("2026-10-25T12:00:00Z"));
  assert.deepEqual(fall, { week: "2026-W43", start: iso("2026-10-18T22:00:00Z"), end: iso("2026-10-25T23:00:00Z") });
  assert.equal((fall.end - fall.start) / 3600_000, 169);
  // The year's end: 2026 has 53 weeks; Sunday 3 January 2027 is in its last, Monday the 4th starts 2027.
  assert.equal(isoWeek(iso("2026-12-31T12:00:00Z")).week, "2026-W53");
  assert.equal(isoWeek(iso("2027-01-03T12:00:00Z")).week, "2026-W53");
  assert.equal(isoWeek(iso("2027-01-04T12:00:00Z")).week, "2027-W01");
  assert.equal(isoWeek(iso("2027-12-31T12:00:00Z")).week, "2027-W52");
});

function weekStore() {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "Kid A");
  createProfile(db, { id: SIS, label: "Kid B", gate: "open-with-review", text: true, search: true });
  const album = (n: number, artist = `Artist ${n}`) => {
    const uri = `qobuz://album/${n}`;
    crateStore.upsertAlbum(db, { uri, provider: "qobuz", itemId: String(n), artist, title: `Title ${n}`, year: 2000, coverProxyId: `c${n}`, explicit: false });
    crateStore.setTracks(db, uri, Array.from({ length: 10 }, (_, i) => ({ n: i + 1, title: `Song ${i + 1}` })));
    return uri;
  };
  const play = (pid: string, uri: string, at: string) => db.prepare(`INSERT INTO play (profile_id, uri, played_at, track_n) VALUES (?, ?, ?, 1)`).run(pid, uri, at);
  /** Hang on her wall, pinned at `at` (the card's time) with a story from `from`. */
  const hang = (uri: string, at: string, from: string | null = "Topplista") => {
    assert.equal(pin(db, SIS, uri).ok, true);
    db.prepare(`UPDATE approved SET approved_at = ? WHERE profile_id = ? AND uri = ?`).run(at, SIS, uri);
    recordFound(db, SIS, uri, from, new Date(at));
  };
  return { db, album, play, hang, sis: () => getProfile(db, SIS)!, kid: () => getProfile(db, KID)! };
}

test("Ukens musikk: this week's records and plays, most played, minutes heard, what she took home and her new cards", () => {
  const { db, album, play, hang, sis } = weekStore();
  const [a, b, c, d] = [album(1), album(2), album(3), album(4, "Artist 1")];
  // Last week's: Sunday 23:59 Oslo. This week's: from Monday 00:00 Oslo.
  play(SIS, a, "2026-11-29T22:59:00.000Z");
  play(SIS, b, "2026-11-29T23:00:00.000Z");
  for (let i = 0; i < 3; i++) play(SIS, c, `2026-12-0${i + 1}T10:00:00.000Z`);
  play(SIS, b, "2026-12-02T10:00:00.000Z");
  play(SIS, a, "2026-12-07T00:00:00.000Z"); // next week
  recordListen(db, SIS, { albumUri: c, trackUri: null, trackNumber: 1, startedAt: new Date("2026-12-01T10:00:00Z"), heardSec: 30 * 60, durationSec: null, completed: true, deliberate: true });
  recordListen(db, SIS, { albumUri: c, trackUri: null, trackNumber: 2, startedAt: new Date("2026-11-25T10:00:00Z"), heardSec: 600, durationSec: null, completed: true, deliberate: true });
  hang(a, "2026-11-20T10:00:00.000Z", null);
  hang(c, "2026-12-01T09:00:00.000Z", "Startpakken");
  hang(d, "2026-12-02T09:00:00.000Z", "søk"); // a second record by Artist 1: no new card
  setTop10(db, SIS, [c, a]);
  const s = weekState(db, sis(), iso("2026-12-04T12:00:00Z"), true);
  assert.equal(s.week, "2026-W49");
  assert.equal(s.count, 2, "two records, each once");
  assert.equal(s.plays, 5, "Monday 00:00 in Oslo is this week's");
  assert.deepEqual(s.most_played, [{ title: "Title 3", artist: "Artist 3", minutes: 30, plays: 3 }, { title: "Title 2", artist: "Artist 2", minutes: 0, plays: 2 }]);
  assert.equal(s.listening_minutes, 30);
  assert.deepEqual(s.taken_home!.map((x) => [x.title, x.from, x.kind]), [["Title 3", "Startpakken", "lp"], ["Title 4", "søk", "lp"]]);
  assert.deepEqual(s.new_cards, ["Artist 3"]);
  assert.equal(s.top10_number_1, "Title 3 — Artist 3");
  assert.equal(s.top10_changed, false, "the first week seen: its number 1 is where it started");
  // Last week, finished: the Sunday-night play, and nothing of this week.
  assert.equal(s.last_week!.week, "2026-W48");
  assert.equal(s.last_week!.count, 1);
  assert.equal(s.last_week!.listening_minutes, 10);
  assert.deepEqual(s.last_week!.taken_home, [], "a record pinned before the stories (no from) is not counted");
});

test("Ukens musikk rolls over on Monday: last week's summary kept, and whether her number 1 changed", () => {
  const { db, album, play, hang, sis } = weekStore();
  const [a, b] = [album(1), album(2)];
  hang(a, "2026-11-20T10:00:00.000Z");
  hang(b, "2026-11-21T10:00:00.000Z");
  setTop10(db, SIS, [a, b]);
  play(SIS, a, "2026-12-01T10:00:00.000Z");
  weekState(db, sis(), iso("2026-12-01T12:00:00Z"), true);
  setTop10(db, SIS, [b, a]);
  const mid = weekState(db, sis(), iso("2026-12-03T12:00:00Z"), true);
  assert.equal(mid.top10_changed, true);
  assert.equal((profileSettings(db, SIS)[WEEK_KEY] as { week: string }).week, "2026-W49");
  // Monday morning in Oslo (Monday 06:00 = 05:00 UTC): the finished week is last_week.
  const monday = weekState(db, sis(), iso("2026-12-07T05:00:00Z"), true);
  assert.equal(monday.week, "2026-W50");
  assert.equal(monday.count, 0);
  assert.equal(monday.last_week!.week, "2026-W49");
  assert.equal(monday.last_week!.count, 1);
  assert.equal(monday.last_week!.top10_number_1, "Title 2 — Artist 2");
  assert.equal(monday.last_week!.top10_changed, true);
  assert.equal(monday.top10_changed, false);
  // A week nobody saw: whether it changed is not known.
  const later = weekState(db, sis(), iso("2026-12-23T12:00:00Z"), true);
  assert.equal(later.last_week!.week, "2026-W51");
  assert.equal(later.last_week!.top10_changed, null);
});

test("Ukens musikk on his device: plays and minutes, none of her wall's parts", () => {
  const { album, play, kid, db } = weekStore();
  const a = album(1);
  play(KID, a, "2026-12-02T10:00:00.000Z");
  const s = weekState(db, kid(), iso("2026-12-04T12:00:00Z"), false);
  assert.equal(s.count, 1);
  for (const k of ["taken_home", "new_cards", "top10_number_1", "top10_changed"]) assert.ok(!(k in s), k);
});

test("Ukens musikk stays well under HA's 16 KB with a week of long titles, both weeks full", () => {
  const { db, album, play, hang, sis } = weekStore();
  const long = (n: number) => {
    const uri = album(n, `${"A very long artist name indeed ".repeat(4)}${n}`);
    db.prepare(`UPDATE album SET title = ? WHERE uri = ?`).run(`${"An extremely long record title ".repeat(6)}${n}`, uri);
    return uri;
  };
  for (let i = 1; i <= 40; i++) {
    const u = long(i);
    hang(u, `2026-12-0${1 + (i % 5)}T10:00:00.000Z`, "En veldig lang kassenavn-tekst her 40 t");
    play(SIS, u, "2026-12-02T10:00:00.000Z");
    play(SIS, u, "2026-11-25T10:00:00.000Z");
  }
  const text = weekHaState(weekState(db, sis(), iso("2026-12-04T12:00:00Z"), true));
  assert.ok(text.length < 8_000, `${text.length} bytes`);
  assert.equal(JSON.parse(text).taken_home.length, 20);
  assert.ok(summarize(db, sis(), isoWeek(iso("2026-12-04T12:00:00Z")), true).most_played.length === 5);
});

// ── the radio ────────────────────────────────────────────────────────

const P3 = { uri: "radiobrowser://radio/p3", title: "NRK P3", kind: "radio" as const };
const MP3 = { uri: "radiobrowser://radio/mp3", title: "NRK mP3", kind: "radio" as const };
const P3B = { uri: "radiobrowser://radio/p3b", title: "NRK P3", kind: "radio" as const };

test("Radio's options: her shelf's stations in order, a name twice numbered, and Av last", () => {
  const { options, byOption } = radioOptions([P3, MP3, P3B, { uri: "x://radio/av", title: "Av" }]);
  assert.deepEqual(options, ["NRK P3", "NRK mP3", "NRK P3 (2)", "Av (2)", RADIO_OFF]);
  assert.equal(byOption.get("NRK P3 (2)")!.uri, P3B.uri);
  assert.deepEqual(radioOptions([]).options, [RADIO_OFF]);
});

test("Radio's state: the station playing on her speaker, else Av", () => {
  const { byOption } = radioOptions([P3, MP3]);
  assert.equal(radioState(byOption, { state: "playing", uri: MP3.uri }), "NRK mP3");
  assert.equal(radioState(byOption, { state: "paused", uri: MP3.uri }), RADIO_OFF);
  assert.equal(radioState(byOption, { state: "playing", uri: "qobuz://album/1" }), RADIO_OFF, "a record is not the radio");
  assert.equal(radioState(byOption, null), RADIO_OFF);
});

test("Radio's commands: only its own topic, a trimmed option", () => {
  assert.deepEqual(parseRadioCommand("platebunken/kid_b/radio/set", " NRK P3 "), { profileId: "kid_b", option: "NRK P3" });
  assert.equal(parseRadioCommand("platebunken/kid_b/radio/set", ""), null);
  assert.equal(parseRadioCommand("platebunken/kid_b/radio/play", "NRK P3"), null);
  assert.equal(parseRadioCommand("platebunken/kid_b/radio/set", "x".repeat(81)), null);
});

function recorder(opts: { player?: string; allow?: boolean; now?: { state: string; uri: string | null } | null } = {}) {
  const did: string[] = [];
  const room = {
    playerOf: (pid: string) => (pid === SIS ? opts.player ?? "her-speaker" : ""),
    mayStart: async (_pid: string, uri: string) => { did.push(`gate ${uri}`); return opts.allow ?? true; },
    playable: (player: string) => !!player,
    play: async (pid: string, player: string, uri: string) => { did.push(`play ${pid} ${player} ${uri}`); },
    pause: async (player: string) => { did.push(`pause ${player}`); },
    now: () => opts.now ?? null,
  };
  return { room, did };
}

test("choosing a station plays it on her speaker through the gate; an unknown option, a refusal or no speaker plays nothing", async () => {
  const { byOption } = radioOptions([P3, MP3]);
  const r1 = recorder();
  assert.equal(await chooseRadio(r1.room, SIS, byOption, "NRK mP3"), "played");
  assert.deepEqual(r1.did, [`gate ${MP3.uri}`, `play ${SIS} her-speaker ${MP3.uri}`]);
  const r2 = recorder();
  assert.equal(await chooseRadio(r2.room, SIS, byOption, "Radio Rock"), "refused");
  assert.deepEqual(r2.did, []);
  const r3 = recorder({ allow: false });
  assert.equal(await chooseRadio(r3.room, SIS, byOption, "NRK P3"), "refused");
  assert.deepEqual(r3.did, [`gate ${P3.uri}`], "the gate said no: nothing played");
  const r4 = recorder({ player: "" });
  assert.equal(await chooseRadio(r4.room, SIS, byOption, "NRK P3"), "refused");
  assert.ok(!r4.did.some((d) => d.startsWith("play")));
});

test("Av pauses her speaker only while one of her stations plays: never a record she chose", async () => {
  const { byOption } = radioOptions([P3]);
  const on = recorder({ now: { state: "playing", uri: P3.uri } });
  assert.equal(await chooseRadio(on.room, SIS, byOption, RADIO_OFF), "paused");
  assert.deepEqual(on.did, ["pause her-speaker"]);
  const record = recorder({ now: { state: "playing", uri: "qobuz://album/1" } });
  assert.equal(await chooseRadio(record.room, SIS, byOption, RADIO_OFF), "nothing");
  assert.deepEqual(record.did, []);
});

// ── on the wire ─────────────────────────────────────────────────────

type Msg = { topic: string; payload: string; retain: boolean };

async function broker(t: { after: (fn: () => void) => void }) {
  const got: Msg[] = [];
  let client: Socket | null = null;
  const server = createServer((s) => {
    client = s;
    let buf = Buffer.alloc(0);
    s.on("data", (chunk) => {
      const r = readPackets(Buffer.concat([buf, chunk]));
      buf = Buffer.from(r.rest);
      for (const p of r.packets) {
        if (p.type === 1) s.write(Buffer.from([0x20, 2, 0, 0]));
        else if (p.type === 8) s.write(Buffer.from([0x90, 5, p.body[0], p.body[1], 0, 0, 0]));
        else if (p.type === 3) got.push({ ...parsePublish(p), retain: (p.flags & 1) === 1 });
      }
    });
    s.on("error", () => {});
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => { client?.destroy(); server.close(); });
  return { port: (server.address() as AddressInfo).port, got, say: (topic: string, payload: string) => client!.write(encodePublish(topic, payload, false)) };
}
const until = async (what: string, ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ok(), what);
};
const settle = () => new Promise((r) => setTimeout(r, 60));

async function wire(t: { after: (fn: () => void) => void }) {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "Kid A");
  createProfile(db, { id: SIS, label: "Kid B", gate: "open-with-review", text: true, search: true });
  addToShelf(db, SIS, "radio", P3.uri);
  addToShelf(db, SIS, "radio", MP3.uri);
  const known = new Map([P3, MP3].map((s) => [s.uri, { ...s, sub: "", episode: null, position: 0, duration: null, cover: null }]));
  const playing = { now: null as { state: string; uri: string | null } | null };
  const rec = recorder();
  rec.room.now = () => playing.now;
  const alarmRoom = { ready: () => true, playerNow: async () => ({ state: "idle", volume: 20 }), setVolume: async () => {}, play: async () => {}, pause: async () => {}, announce: async () => true };
  const alarm = createAlarmRunner(db, { url: async () => null, asked: async () => false }, createPlayGate(db, async () => null), { room: alarmRoom as never });
  const sleep = { start: async () => false, cancel: async () => {}, view: () => ({ on: false, mode: null, progress: 0, fading: false, asleep: false }), endsAt: () => null, tick: async () => {} };
  forgetMachines();
  const b = await broker(t);
  const ha = startHaBridge(db, alarm, { host: "127.0.0.1", port: b.port, username: "", password: "", prefix: "homeassistant" }, "0.9.25", {
    sleep: sleep as never, coverBase: null,
    radio: { room: rec.room, stations: (_pid, uris) => uris.map((u) => known.get(u)).filter((x) => !!x) as never },
  });
  t.after(() => ha.close());
  await until("announced", () => b.got.some((m) => m.topic === "platebunken/server/review"));
  await settle();
  const config = (pid: string) => JSON.parse(b.got.filter((m) => m.topic === `homeassistant/device/platebunken_${pid}/config`).at(-1)!.payload);
  return { db, ha, did: rec.did, playing, config, known, ...b };
}

test("on the wire: her device has Radio with her shelf's stations and Av, his has none; both have Ukens musikk", async (t) => {
  const { config, got } = await wire(t);
  const radio = config(SIS).cmps[`platebunken_${SIS}_radio`];
  assert.deepEqual([radio.p, radio.name, radio.command_topic, radio.state_topic], ["select", "Radio", `platebunken/${SIS}/radio/set`, `platebunken/${SIS}/radio/state`]);
  assert.deepEqual(radio.options, ["NRK P3", "NRK mP3", "Av"]);
  assert.ok(!Object.keys(config(KID).cmps).some((k) => k.endsWith("_radio")));
  for (const pid of [KID, SIS]) {
    const w = config(pid).cmps[`platebunken_${pid}_ukens_musikk`];
    assert.deepEqual([w.p, w.name, w.state_topic], ["sensor", "Ukens musikk", `platebunken/${pid}/week/state`]);
  }
  const state = got.filter((m) => m.topic === `platebunken/${SIS}/radio/state`);
  assert.deepEqual(state.map((m) => [m.payload, m.retain]), [["Av", true]]);
  const week = JSON.parse(got.find((m) => m.topic === `platebunken/${SIS}/week/state`)!.payload);
  assert.equal(week.count, 0);
  assert.ok("last_week" in week);
});

test("on the wire: a station chosen in HA plays on her speaker; nonsense, his profile and a station not on the list play nothing", async (t) => {
  const { did, say, playing, got, ha } = await wire(t);
  say(`platebunken/${SIS}/radio/set`, "NRK mP3");
  await until("the station is played", () => did.some((d) => d.startsWith("play")));
  assert.deepEqual(did, [`gate ${MP3.uri}`, `play ${SIS} her-speaker ${MP3.uri}`]);
  say(`platebunken/${SIS}/radio/set`, "Radio Rock");
  say(`platebunken/${KID}/radio/set`, "NRK P3");
  say(`platebunken/nobody/radio/set`, "NRK P3");
  say(`platebunken/${SIS}/radio/set`, "Av"); // nothing of hers is on: nothing to pause
  await settle();
  assert.equal(did.length, 2);
  // Her speaker now plays the station: the state follows.
  playing.now = { state: "playing", uri: MP3.uri };
  ha.sync();
  await until("state is the station", () => got.at(-1)?.topic === `platebunken/${SIS}/radio/state` && got.at(-1)?.payload === "NRK mP3");
  say(`platebunken/${SIS}/radio/set`, "Av");
  await until("paused", () => did.includes("pause her-speaker"));
});

test("on the wire: the parent changes her shelf and Radio's options are announced again", async (t) => {
  const { db, ha, config, known, say, did } = await wire(t);
  known.set("radiobrowser://radio/klassisk", { uri: "radiobrowser://radio/klassisk", title: "NRK Klassisk", kind: "radio", sub: "", episode: null, position: 0, duration: null, cover: null });
  addToShelf(db, SIS, "radio", "radiobrowser://radio/klassisk");
  removeFromShelf(db, SIS, "radio", P3.uri);
  ha.sync();
  await until("announced again", () => config(SIS).cmps[`platebunken_${SIS}_radio`].options.length === 3 && config(SIS).cmps[`platebunken_${SIS}_radio`].options[1] === "NRK Klassisk");
  assert.deepEqual(config(SIS).cmps[`platebunken_${SIS}_radio`].options, ["NRK mP3", "NRK Klassisk", "Av"]);
  // The station that left the shelf is no longer an option.
  say(`platebunken/${SIS}/radio/set`, "NRK P3");
  await settle();
  assert.deepEqual(did, []);
});

test("Ukens musikk ranks by minutes heard, not presses: a record pressed twenty times in a minute is not the week's most played", () => {
  const { db, album, play, sis } = weekStore();
  const [mashed, heard] = [album(1), album(2)];
  for (let i = 0; i < 20; i++) play(SIS, mashed, `2026-12-01T10:00:${String(i).padStart(2, "0")}.000Z`);
  play(SIS, heard, "2026-12-02T10:00:00.000Z");
  play(SIS, heard, "2026-12-03T10:00:00.000Z");
  const listen = (albumUri: string, at: string, heardSec: number) =>
    recordListen(db, SIS, { albumUri, trackUri: null, trackNumber: 1, startedAt: new Date(at), heardSec, durationSec: null, completed: false, deliberate: true });
  listen(mashed, "2026-12-01T10:00:20Z", 60);
  // Music Assistant names the instance; the store keeps the domain: the same record.
  listen("qobuz--abc123://album/2", "2026-12-02T10:00:00Z", 25 * 60);
  listen(heard, "2026-12-03T10:00:00Z", 15 * 60);
  const s = weekState(db, sis(), iso("2026-12-04T12:00:00Z"), true);
  assert.deepEqual(s.most_played, [
    { title: "Title 2", artist: "Artist 2", minutes: 40, plays: 2 },
    { title: "Title 1", artist: "Artist 1", minutes: 1, plays: 20 },
  ]);
  assert.equal(s.plays, 22, "presses, every one");
  assert.equal(s.listening_minutes, 41);
});
