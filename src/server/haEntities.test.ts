/**
 * What Home Assistant is told beyond the alarm clock (haEntities.ts): the discovery components,
 * the three states per profile, the review queue, and the sleep timer's two buttons.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dayStart } from "../alarm/alarm.ts";
import { ensureProfile, reviewCounts, suggest, upsertAlbum } from "../store/crate.ts";
import { openStore } from "../store/db.ts";
import {
  REVIEW_TOPIC, STALE_MIN, TODAY_MAX, bedtimeState, diskState, kioskFor, kioskState, noReboot, parseBedtimeCommand, parseKioskCommand, parseSleepCommand, playedState, playedToday,
  profileComponents, reviewComponent, reviewState, roomState as room, sleepState, topics,
} from "./haEntities.ts";
import { discoveryPayload, healthDiscoveryPayload } from "./haBridge.ts";
import type { KioskNow } from "./machine.ts";
import { LAPTOP_QUIET_MS } from "./pageSeen.ts";
import { bedtimeOf, nightOf, press } from "../store/bedtime.ts";

type Cmp = { p: string; name: string; unique_id: string; state_topic?: string; command_topic?: string; url_topic?: string; value_template?: string; entity_category?: string; device_class?: string; json_attributes_topic?: string; options?: string[] };
const byKey = (wall: boolean) => Object.fromEntries(profileComponents("platebunken_kid_b", "kid_b", { sleep: wall })) as Record<string, Cmp>;

const OFF = { on: false, mode: null, progress: 0, fading: false, asleep: false } as const;

test("discovery: the room, the kiosk and what was played sit on the profile's device, each entity unique", () => {
  const c = byKey(true);
  for (const [key, v] of Object.entries(c)) assert.equal(v.unique_id, key);
  const names = Object.values(c).map((v) => `${v.p} ${v.name}`);
  assert.equal(new Set(names).size, names.length, "a platform and a name make the entity id: no two alike");
  // Every state comes from one of the profile's topics (the week's since 0.9.25), and nothing else is listened to.
  const t = topics("kid_b");
  for (const v of Object.values(c)) if (v.state_topic) assert.ok([t.room, t.kiosk, t.kioskOrder, t.played, t.week].includes(v.state_topic), v.state_topic);
  assert.deepEqual(Object.values(c).filter((v) => v.command_topic).map((v) => v.command_topic).sort(),
    ["platebunken/kid_b/bedtime/set/longer", "platebunken/kid_b/bedtime/set/normal", "platebunken/kid_b/bedtime/set/now",
      "platebunken/kid_b/kiosk/set/reboot", "platebunken/kid_b/kiosk/set/reload", "platebunken/kid_b/kiosk/set/restart", "platebunken/kid_b/kiosk/set/wake", "platebunken/kid_b/sleep/set/cancel", "platebunken/kid_b/sleep/set/start"]);
  // The image is fetched by HA from an address published alone on its own topic.
  assert.deepEqual({ p: c.platebunken_kid_b_cover.p, url: c.platebunken_kid_b_cover.url_topic }, { p: "image", url: "platebunken/kid_b/played/cover" });
  assert.equal(c.platebunken_kid_b_played.json_attributes_topic, t.played);
  assert.deepEqual(c.platebunken_kid_b_sleep.options, ["av", "siste plate", "tid", "dempes", "sover"]);
});

test("discovery: the volume ceiling and the bedtime's hours are sensors, never something HA can set; only tonight can be another", () => {
  for (const key of ["ceiling", "bedtime"]) {
    const c = byKey(true)[`platebunken_kid_b_${key}`];
    assert.equal(c.p, "sensor");
    assert.equal(c.command_topic, undefined);
  }
});

test("discovery: every kiosk entity is diagnostic, and HA allows a sensor no other category", () => {
  const kiosk = Object.entries(byKey(false)).filter(([k, v]) => k.includes("_kiosk_") && v.p !== "button");
  assert.equal(kiosk.length, 15);
  for (const [, v] of kiosk) assert.equal(v.entity_category, "diagnostic");
  for (const v of Object.values(byKey(true))) if (v.p === "sensor" && v.entity_category) assert.equal(v.entity_category, "diagnostic");
});

test("discovery: a profile whose kiosk has no sleep timer gets no sleep entities and none of its command topics", () => {
  const c = byKey(false);
  assert.deepEqual(Object.keys(c).filter((k) => k.includes("sleep")), []);
  assert.deepEqual(Object.values(c).filter((v) => v.command_topic && !/\/(kiosk|bedtime)\/set\//.test(v.command_topic)), []);
  // Through the bridge's own payload too: the alarm's, the kiosk's and bedtime's commands are the only ones left.
  const d = discoveryPayload({ id: "kid_a", label: "Kid A" }, "0.9.19") as { cmps: Record<string, Cmp> };
  for (const v of Object.values(d.cmps)) if (v.command_topic) assert.match(v.command_topic, /\/(alarm|kiosk|bedtime)\/set\//);
  const wall = discoveryPayload({ id: "kid_b", label: "Kid B" }, "0.9.19", { sleep: true }) as { cmps: Record<string, Cmp> };
  assert.equal(wall.cmps.platebunken_kid_b_sleep_start.p, "button");
});

test("discovery: the review queue is one sensor on the server's device, beside the Music Assistant check", () => {
  const d = healthDiscoveryPayload("0.9.19") as { dev: { ids: string[]; configuration_url?: string }; cmps: Record<string, Cmp> };
  assert.deepEqual(Object.keys(d.cmps), ["platebunken_server_ma", "platebunken_server_review", "platebunken_server_disk"]);
  assert.equal(d.cmps.platebunken_server_ma.p, "binary_sensor", "the existing problem sensor is unchanged");
  assert.equal(d.cmps.platebunken_server_ma.name, "Musikk-sjekk");
  const [key, r] = reviewComponent("platebunken_server") as [string, Cmp];
  assert.equal(key, "platebunken_server_review");
  assert.equal(r.state_topic, REVIEW_TOPIC);
  assert.equal(d.dev.configuration_url, undefined, "the server does not know its own public address");
  assert.deepEqual(JSON.parse(reviewState({ waiting: 364, flagged: 12 })), { waiting: 364, flagged: 12 });
});

test("the room: the ceiling, and the sleep timer as a word and a time, never a countdown", () => {
  const none = { state: "ingen", from: null, until: null, starts: null, tonight: null, tonight_from: null, tonight_until: null, exception_ends: null }, roomState = (c: number, s: Parameters<typeof room>[1], e: number | null) => room(c, s, e, null, nightOf(null));
  assert.deepEqual(JSON.parse(roomState(30, OFF, null)), { ceiling: 30, sleep: "av", sleep_ends: null, bedtime: none });
  const ends = Date.parse("2026-12-04T19:30:00Z");
  const running = { on: true, mode: "time", progress: 0.1, fading: false, asleep: false } as const;
  assert.deepEqual(JSON.parse(roomState(30, running, ends)), { ceiling: 30, sleep: "tid", sleep_ends: "2026-12-04T19:30:00.000Z", bedtime: none });
  // The moon moves every few seconds; what HA is told does not.
  assert.equal(roomState(30, { ...running, progress: 0.6 }, ends), roomState(30, running, ends));
  assert.equal(sleepState({ on: true, mode: "record", progress: 0.5, fading: false, asleep: false }), "siste plate");
  assert.equal(sleepState({ on: true, mode: "record", progress: 0.9, fading: true, asleep: false }), "dempes");
  assert.equal(sleepState({ on: false, mode: "record", progress: 1, fading: false, asleep: true }), "sover");
});

test("the bedtime: a word, its hours, and nothing that is news every minute", () => {
  const b = bedtimeOf({ from: "19:00", until: "07:00", starts: "2027-01-04" }), at = (s: string) => nightOf(b, new Date(s));
  assert.deepEqual(JSON.parse(room(30, OFF, null, b, at("2027-01-04T18:00:00"))).bedtime, { state: "våken", from: "19:00", until: "07:00", starts: "2027-01-04", tonight: null, tonight_from: null, tonight_until: null, exception_ends: null });
  assert.equal(bedtimeState(b, at("2027-01-04T18:57:00")), "snart");
  assert.equal(room(30, OFF, null, b, at("2027-01-04T18:57:00")), room(30, OFF, null, b, at("2027-01-04T18:58:00")));
  assert.equal(bedtimeState(b, at("2027-01-04T19:00:00")), "sover");
  assert.equal(room(30, OFF, null, b, at("2027-01-04T23:00:00")), room(30, OFF, null, b, at("2027-01-05T06:59:00")));
  assert.equal(bedtimeState(b, at("2026-12-28T21:00:00")), "våken", "before the first evening it holds");
  assert.equal(bedtimeState(null, nightOf(null)), "ingen");
});

test("the disk: whole GB while there is plenty, tenths once it is scarce, unknown when it cannot be asked", () => {
  const gb = (freeBytes: number) => JSON.parse(diskState({ freeBytes, sizeBytes: 5e10, low: false })).free_gb;
  assert.deepEqual([gb(13_912_345_678), gb(13_600_000_001), gb(1_840_000_000)], [14, 14, 1.8]);
  assert.equal(JSON.parse(diskState(null)).free_gb, null);
});

test("tonight's exception for HA: which, from when and until when; and it can sleep with no bedtime set", () => {
  const now = new Date("2027-01-05T18:00:00"), b = bedtimeOf({ from: "19:00", until: "07:00" });
  const longer = press("longer", b, null, now)!, told = JSON.parse(room(30, OFF, null, b, nightOf(b, now, longer), longer)).bedtime;
  assert.deepEqual([told.state, told.from, told.tonight, told.tonight_from, told.tonight_until], ["våken", "19:00", "lenger", "19:30", "07:00"], "the hours stand");
  assert.equal(told.exception_ends, new Date("2027-01-06T07:00:00").toISOString());
  const sleep = press("now", null, null, now)!;
  assert.equal(JSON.parse(room(30, OFF, null, null, nightOf(null, now, sleep), sleep)).bedtime.state, "sover");
});

test("tonight's three buttons: a press and nothing else", () => {
  for (const action of ["longer", "now", "normal"] as const) assert.deepEqual(parseBedtimeCommand(`platebunken/kid_b/bedtime/set/${action}`, "PRESS"), { profileId: "kid_b", action });
  for (const [topic, payload] of [["bedtime/set/from", "PRESS"], ["bedtime/set/now", "ON"], ["bedtime/state", "PRESS"]]) assert.equal(parseBedtimeCommand(`platebunken/kid_b/${topic}`, payload), null);
});

test("no reboot while the alarm is on or near, while music plays, or while the laptop updates itself", () => {
  const at = (s: string) => new Date(`2027-01-05T${s}`), quiet = { phase: "venter", nextRing: at("06:30:00").getTime() };
  assert.equal(noReboot(quiet, false, at("06:00:00")), null);
  assert.match(noReboot(quiet, false, at("06:16:00"))!, /snart/);
  for (const phase of ["lyser", "ringer", "slumrer"]) assert.match(noReboot({ phase, nextRing: null }, false, at("12:00:00"))!, /i gang/);
  assert.match(noReboot(quiet, true, at("05:30:00"))!, /musikk/);
  for (const t of ["03:00:00", "04:59:00"]) assert.match(noReboot({ phase: "av", nextRing: null }, false, at(t))!, /oppdaterer/);
  for (const t of ["02:59:00", "05:00:00"]) assert.equal(noReboot({ phase: "av", nextRing: null }, false, at(t)), null);
});

test("discovery: no two entities share an id, where the later would silently take the earlier's place", () => {
  for (const sleep of [true, false]) {
    const ids = profileComponents("platebunken_kid_b", "kid_b", { sleep, lists: sleep }).map(([key]) => key);
    assert.deepEqual(ids.filter((k, i) => ids.indexOf(k) !== i), []);
  }
});

test("the kiosk's four buttons: a press, and nothing else", () => {
  assert.deepEqual(parseKioskCommand("platebunken/kid_b/kiosk/set/reload", "PRESS"), { profileId: "kid_b", command: "reload" });
  assert.deepEqual(parseKioskCommand("platebunken/kid_b/kiosk/set/wake", "PRESS"), { profileId: "kid_b", command: "wake" });
  for (const command of ["restart", "reboot"] as const) assert.deepEqual(parseKioskCommand(`platebunken/kid_b/kiosk/set/${command}`, "PRESS"), { profileId: "kid_b", command });
  for (const [topic, payload] of [["kiosk/set/shutdown", "PRESS"], ["kiosk/set/reboot", "ON"], ["kiosk/set/reload", "ON"], ["kiosk/state", "PRESS"], ["kiosk/set/reload/x", "PRESS"]])
    assert.equal(parseKioskCommand(`platebunken/kid_b/${topic}`, payload), null, topic);
});

test("the sleep timer's buttons: start and cancel, a press and nothing else", () => {
  assert.deepEqual(parseSleepCommand("platebunken/kid_b/sleep/set/start", "PRESS"), { profileId: "kid_b", action: "start" });
  assert.deepEqual(parseSleepCommand("platebunken/kid_b/sleep/set/cancel", "PRESS"), { profileId: "kid_b", action: "cancel" });
  assert.equal(parseSleepCommand("platebunken/kid_b/sleep/set/start", "30"), null, "no minutes: the timer has none to set");
  assert.equal(parseSleepCommand("platebunken/kid_b/sleep/set/play", "PRESS"), null);
  assert.equal(parseSleepCommand("platebunken/kid_b/sleep/set/start/x", "PRESS"), null);
  assert.equal(parseSleepCommand("platebunken/kid_b/room/state", "PRESS"), null);
});

const AT = Date.parse("2026-12-04T10:00:00Z");
const kiosk = (over: Partial<KioskNow> = {}): KioskNow => ({
  heardSec: null, page: null,
  kiosk: "kiosk-1", profile: null, at: new Date(AT).toISOString(), ageMin: 3,
  battery: { level: 58, status: "Not charging", health: 74, cycles: 134, limitStart: 55, limitEnd: 60 },
  system: {
    lastUpgrade: "2026-12-03T02:31:00.000Z", pending: 2, pendingSecurity: 0, rebootNeeded: false, kernel: "6.12.1", chromium: "156.0.1",
    uptimeSec: 1000, recoveries7d: 1, lastRecovery: "2026-12-01T17:05:00.000Z",
  },
  ...over,
});

test("a kiosk that reports: battery, on the charger while it holds its window, patched, its last freeze", () => {
  assert.deepEqual(JSON.parse(kioskState(kiosk())), {
    online: "ON", kiosk: "kiosk-1", at: "2026-12-04T10:00:00.000Z",
    battery: 58, power: "ON", charging: "OFF", battery_status: "Not charging", battery_health: 74, battery_cycles: 134, charge_limit: "55–60",
    last_upgrade: "2026-12-03T02:31:00.000Z", pending: 2, pending_security: 0, reboot_needed: "OFF",
    last_recovery: "2026-12-01T17:05:00.000Z", recoveries_7d: 1, kernel: "6.12.1", chromium: "156.0.1",
    page: null, page_away: null, page_old: null, page_version: null,
  });
  const unplugged = JSON.parse(kioskState(kiosk({ battery: { ...kiosk().battery!, status: "Discharging" } })));
  assert.deepEqual([unplugged.power, unplugged.charging], ["OFF", "OFF"]);
  const unknown = JSON.parse(kioskState(kiosk({ battery: { ...kiosk().battery!, status: "Unknown" } })));
  assert.deepEqual([unknown.power, unknown.charging], [null, null], "unknown stays unknown, never off");
});

test("the same report says the same thing however long ago it was looked at: nothing is republished between reports", () => {
  assert.equal(kioskState(kiosk({ ageMin: 3 })), kioskState(kiosk({ ageMin: 14 })));
  assert.notEqual(kioskState(kiosk({ ageMin: STALE_MIN - 1 })), kioskState(kiosk({ ageMin: STALE_MIN })));
});

test("a kiosk gone quiet does not look fresh: offline, the battery unknown, its history kept", () => {
  const s = JSON.parse(kioskState(kiosk({ ageMin: STALE_MIN })));
  assert.equal(s.online, "OFF");
  assert.deepEqual([s.battery, s.power, s.charging, s.pending, s.reboot_needed, s.recoveries_7d], [null, null, null, null, null, null]);
  assert.equal(s.at, "2026-12-04T10:00:00.000Z");
  assert.equal(s.last_upgrade, "2026-12-03T02:31:00.000Z");
  assert.equal(s.last_recovery, "2026-12-01T17:05:00.000Z");
});

test("a kiosk's page: answers, is of this release or not, and says nothing while the laptop itself is away", () => {
  const said = (over: Partial<KioskNow>) => { const s = JSON.parse(kioskState(kiosk(over))); return [s.online, s.page, s.page_old, s.page_version]; };
  const page = { version: "1.2.3", old: false, ageSec: 5, answers: true, away: null };
  assert.deepEqual(said({ heardSec: 20, page }), ["ON", "ON", "OFF", "1.2.3"]);
  assert.deepEqual(said({ heardSec: 20, page: { ...page, version: null, old: true } }), ["ON", "ON", "ON", "eldre"]);
  assert.deepEqual(said({ heardSec: 20, page: { ...page, ageSec: 900, answers: false, away: null } }), ["ON", "OFF", null, null], "a dead page has no release");
  assert.deepEqual(said({ heardSec: LAPTOP_QUIET_MS / 1000 + 1, page }), ["OFF", null, null, null], "switched off: sooner than three missed reports, and no page to miss");
  assert.deepEqual(said({ heardSec: 20, ageMin: STALE_MIN, page }), ["ON", "ON", "OFF", "1.2.3"], "a late report does not make a laptop that asks every minute look dead");
  assert.equal(kioskState(kiosk({ heardSec: 3, page })), kioskState(kiosk({ heardSec: 58, page: { ...page, ageSec: 19 } })), "the seconds are not news");
});

test("no report at all (a restarted server): everything unknown, so yesterday's retained numbers are replaced", () => {
  const s = JSON.parse(kioskState(null));
  assert.deepEqual(Object.values(s).filter((v) => v !== null), []);
  assert.ok("online" in s && "battery" in s);
});

test("which kiosk is a profile's: the one bound to it, the newest of two, and an unnamed one is nobody's", () => {
  const his = kiosk();                                             // names no profile: the default one's
  const hers = kiosk({ kiosk: "kiosk-2", profile: "kid_b" });
  const hersNewer = kiosk({ kiosk: "kiosk-3", profile: "kid_b", at: new Date(AT + 60_000).toISOString() });
  const nameless = kiosk({ kiosk: "", profile: null });
  const all = [his, hers, hersNewer, nameless];
  assert.equal(kioskFor(all, "kid_a", "kid_a")?.kiosk, "kiosk-1");
  assert.equal(kioskFor(all, "kid_b", "kid_a")?.kiosk, "kiosk-3");
  assert.equal(kioskFor([nameless], "kid_a", "kid_a"), null);
  assert.equal(kioskFor(all, "kid_c", "kid_a"), null);
});

/* ── what was played ─────────────────────────────────────────────────────── */

const MA = "http://ma.example:8095";
function store() {
  const db = openStore(":memory:");
  ensureProfile(db, "kid_a", "Kid A");
  ensureProfile(db, "kid_b", "Kid B");
  for (let n = 1; n <= 20; n++) {
    upsertAlbum(db, { uri: `qobuz://album/${n}`, provider: "qobuz", itemId: String(n), artist: `Artist ${n}`, title: `Album ${n}`, year: 2000, coverProxyId: n === 2 ? null : `cover${n}`, explicit: false });
  }
  const play = (profile: string, n: number, at: string) =>
    db.prepare(`INSERT INTO play (profile_id, uri, played_at, track_n) VALUES (?, ?, ?, 1)`).run(profile, `qobuz://album/${n}`, new Date(at).toISOString());
  return { db, play };
}

test("Oslo's day starts at Oslo's midnight, in winter, in summer and on the days the clock changes", () => {
  const iso = (at: string) => new Date(dayStart(Date.parse(at))).toISOString();
  assert.equal(iso("2026-12-04T10:00:00Z"), "2026-12-03T23:00:00.000Z");
  assert.equal(iso("2026-12-03T23:00:00Z"), "2026-12-03T23:00:00.000Z");
  assert.equal(iso("2026-12-03T22:59:59Z"), "2026-12-02T23:00:00.000Z");
  assert.equal(iso("2026-07-01T10:00:00Z"), "2026-06-30T22:00:00.000Z");
  assert.equal(iso("2026-03-29T10:00:00Z"), "2026-03-28T23:00:00.000Z");   // spring forward that night
  assert.equal(iso("2026-10-25T10:00:00Z"), "2026-10-24T22:00:00.000Z");   // back again
});

test("played today: each record once, newest first, with the cover HA can fetch, and only this profile's", () => {
  const { db, play } = store();
  play("kid_a", 1, "2026-12-03T15:00:00Z");   // yesterday
  play("kid_a", 3, "2026-12-04T06:10:00Z");
  play("kid_a", 2, "2026-12-04T06:40:00Z");
  play("kid_a", 3, "2026-12-04T07:00:00Z");   // again: one line, at its latest time
  play("kid_b", 5, "2026-12-04T07:30:00Z");
  const p = playedToday(db, "kid_a", Date.parse("2026-12-04T10:00:00Z"), MA);
  assert.deepEqual(p.today, [
    { title: "Album 3", artist: "Artist 3", cover: `${MA}/imageproxy/cover3?size=512`, at: "2026-12-04T07:00:00.000Z" },
    { title: "Album 2", artist: "Artist 2", cover: null, at: "2026-12-04T06:40:00.000Z" },
  ]);
  assert.equal(p.count, 2);
  const s = JSON.parse(playedState(p));
  assert.equal(s.last, "Album 3 — Artist 3");
  assert.equal(s.cover, `${MA}/imageproxy/cover3?size=512`);
  assert.equal(s.today.length, 2);
});

test("at midnight in Oslo the list is empty again, and the last record is still the last record", () => {
  const { db, play } = store();
  play("kid_a", 4, "2026-12-04T18:00:00Z");
  const before = playedToday(db, "kid_a", Date.parse("2026-12-04T22:59:00Z"), MA);
  const after = playedToday(db, "kid_a", Date.parse("2026-12-04T23:00:00Z"), MA);
  assert.equal(before.count, 1);
  assert.deepEqual([after.count, after.today.length], [0, 0]);
  assert.equal(after.last?.title, "Album 4");
  assert.equal(JSON.parse(playedState(after)).last, "Album 4 — Artist 4");
});

test("nothing ever played: unknown, not an empty title; and without Music Assistant no cover address", () => {
  const { db, play } = store();
  const none = JSON.parse(playedState(playedToday(db, "kid_a", AT, MA)));
  assert.deepEqual(none, { last: null, title: null, artist: null, cover: null, at: null, count: 0, today: [] });
  play("kid_a", 3, "2026-12-04T07:00:00Z");
  assert.equal(playedToday(db, "kid_a", AT, null).last?.cover, null);
});

test("today's list is capped, the count is not, and a state never outgrows what HA accepts", () => {
  const { db, play } = store();
  for (let n = 1; n <= 20; n++) play("kid_a", n, new Date(Date.parse("2026-12-04T06:00:00Z") + n * 60_000).toISOString());
  const p = playedToday(db, "kid_a", AT, MA);
  assert.equal(p.today.length, TODAY_MAX);
  assert.equal(p.count, 20);
  assert.equal(p.today[0].title, "Album 20");
  upsertAlbum(db, { uri: "qobuz://album/99", provider: "qobuz", itemId: "99", artist: "A".repeat(200), title: "T".repeat(200), year: 2000, coverProxyId: null, explicit: false });
  play("kid_a", 99, "2026-12-04T09:00:00Z");
  assert.equal(JSON.parse(playedState(playedToday(db, "kid_a", AT, MA))).last.length, 255);
});

test("the review queue's sensor says what the boot log and /metrics say: what waits for a parent", () => {
  const { db } = store();
  suggest(db, "qobuz://album/1", "similar");
  suggest(db, "qobuz://album/2", "similar");
  suggest(db, "qobuz://album/2", "chart");   // one record from two sources is two rows in the queue
  assert.deepEqual(JSON.parse(reviewState(reviewCounts(db))), { waiting: 3, flagged: 0 });
});

/* ── Topplista and Spillelister on the wall's device ─────────────────── */
import { HA_CHART_MAX, HA_PLAYLIST_ROWS, HA_ROW_ALBUMS, chartHaState, playlistsHaState } from "./haEntities.ts";
import { MAX_WALL_PLAYLISTS } from "../store/playlists.ts";
import { wallListStates } from "./haBridge.ts";
import { createProfile, getProfile } from "../store/profiles.ts";
import { block } from "../store/blocks.ts";
import { setPlaylistLabel, setWallPlaylists } from "../store/playlists.ts";
import { forgetSearches } from "./openSearch.ts";
import type { Album, Track } from "../ma/types.ts";

test("discovery: Topplista and Spillelister are sensors on a wall's device only, each on its own topic", () => {
  const wall = Object.fromEntries(profileComponents("platebunken_kid_b", "kid_b", { sleep: true, lists: true })) as Record<string, Cmp>;
  const t = topics("kid_b");
  assert.deepEqual([wall.platebunken_kid_b_chart.p, wall.platebunken_kid_b_chart.name, wall.platebunken_kid_b_chart.state_topic, wall.platebunken_kid_b_chart.json_attributes_topic],
    ["sensor", "Topplista", t.chart, t.chart]);
  assert.deepEqual([wall.platebunken_kid_b_playlists.p, wall.platebunken_kid_b_playlists.name, wall.platebunken_kid_b_playlists.state_topic, wall.platebunken_kid_b_playlists.json_attributes_topic],
    ["sensor", "Spillelister", t.playlists, t.playlists]);
  assert.equal(wall.platebunken_kid_b_chart.command_topic, undefined);
  assert.deepEqual(Object.keys(byKey(false)).filter((k) => k.endsWith("_chart") || k.endsWith("_playlists")), []);
  const his = discoveryPayload({ id: "kid_a", label: "Kid A" }, "0.9.20") as { cmps: Record<string, Cmp> };
  assert.equal(his.cmps.platebunken_kid_a_chart, undefined);
  const hers = discoveryPayload({ id: "kid_b", label: "Kid B" }, "0.9.20", { sleep: true, lists: true }) as { cmps: Record<string, Cmp> };
  assert.equal(hers.cmps.platebunken_kid_b_playlists.name, "Spillelister");
});

test("Topplista's state: the first place as Title — Artist, unknown when there is no list, ten places at most", () => {
  assert.deepEqual(JSON.parse(chartHaState([])), { top: null, items: [] });
  const e = (n: number) => ({ place: n, album: { title: `Plate ${n}`, artist: `Artist ${n}`, kind: n === 2 ? "single" : null } });
  const s = JSON.parse(chartHaState(Array.from({ length: 14 }, (_, i) => e(i + 1))));
  assert.equal(s.top, "Plate 1 — Artist 1");
  assert.equal(s.items.length, HA_CHART_MAX);
  assert.deepEqual(s.items[1], { place: 2, title: "Plate 2", artist: "Artist 2", kind: "single" });
  assert.equal(s.items[0].kind, null, "no label is null, never a guess");
});

test("Spillelister's state: the rows drawn, their first albums, and well under HA's 16 KB at the most there can be", () => {
  const a = (n: number) => ({ title: `Plate ${n}`, artist: `Artist ${n}`, kind: n === 1 ? "lp" : null });
  const s = JSON.parse(playlistsHaState([
    { uri: "qobuz://playlist/1", name: "Rolig", items: [a(1), a(2)] },
    { uri: "qobuz://playlist/2", name: "", items: [] },
  ]));
  assert.deepEqual(s, { count: 1, empty: ["qobuz://playlist/2"], rows: [{ name: "Rolig", uri: "qobuz://playlist/1", albums: [a(1), a(2)] }] });
  const long = "x".repeat(400);
  const full = playlistsHaState(Array.from({ length: MAX_WALL_PLAYLISTS }, (_, i) => ({ uri: `qobuz://playlist/${i}`, name: long, items: Array.from({ length: 24 }, () => ({ title: long, artist: long, kind: "samling" })) })));
  assert.equal(JSON.parse(full).rows[0].albums.length, HA_ROW_ALBUMS);
  assert.equal(JSON.parse(full).rows.length, HA_PLAYLIST_ROWS, "the first rows only");
  assert.equal(JSON.parse(full).count, MAX_WALL_PLAYLISTS, "the count is all of them");
  assert.ok(Buffer.byteLength(full) < 12_000, `${Buffer.byteLength(full)} bytes`);
});

test("the wall's lists for HA: what her page is shown, through her gate, from the kept lists, and MA is never asked", async () => {
  forgetSearches();
  const db = openStore(":memory:");
  createProfile(db, { id: "kid_b", label: "Kid B", gate: "open-with-review", text: true, search: true });
  block(db, { kind: "artist", artist: "Artist3x", title: null, uri: null });
  setWallPlaylists(db, "kid_b", ["qobuz://playlist/1", "qobuz://playlist/2"]);
  const image = { type: "thumb", path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" };
  const album = (n: number, explicit: boolean): Album => ({ item_id: `${n}`, provider: "qobuz", uri: `qobuz://album/${n}`, name: `Title${n}x`, version: "",
    artists: [{ item_id: `a${n}`, name: `Artist${n}x` }], metadata: { images: [image], explicit } });
  const track = (n: number): Track => ({ item_id: `t${n}`, uri: `qobuz://track/t${n}`, name: `Song${n}x`, artists: [{ item_id: `a${n}`, name: `Artist${n}x` }],
    album: { item_id: `${n}`, name: `Title${n}x`, uri: `qobuz://album/${n}` }, metadata: { explicit: false } });
  const never = () => { throw new Error("MA must not be asked for HA"); };
  const walls = {
    chart: { list: never, peek: () => ({ kind: "albums" as const, albums: [album(1, false), album(2, true), album(3, false)] }) },
    playlists: { lists: never, peek: (uris: readonly string[]) => uris.map((u) => u.endsWith("/1") ? { name: "Rolig", tracks: [track(1), track(2), track(3), track(4)], albums: [album(1, false), album(2, true), album(3, false), album(4, false)] } : null) },
  };
  const s = await wallListStates(db, getProfile(db, "kid_b")!, walls as never);
  // Labels from the kept answers only: these say no album_type, so none (kind null).
  assert.deepEqual(JSON.parse(s.chart), { top: "Title1x — Artist1x", items: [{ place: 1, title: "Title1x", artist: "Artist1x", kind: null }] });
  assert.deepEqual(JSON.parse(s.playlists), { count: 1, empty: ["qobuz://playlist/2"], rows: [{ name: "Rolig", uri: "qobuz://playlist/1", albums: [{ title: "Title1x", artist: "Artist1x", kind: null }, { title: "Title4x", artist: "Artist4x", kind: null }] }] });
  // A row a parent named is that name in HA too, as on her wall.
  setPlaylistLabel(db, "kid_b", "qobuz://playlist/1", "Kveldsmusikk");
  const named = await wallListStates(db, getProfile(db, "kid_b")!, walls as never);
  assert.equal(JSON.parse(named.playlists).rows[0].name, "Kveldsmusikk");
});

import { HA_CARDS_MAX, cardsHaState, top10HaState } from "./haEntities.ts";
import * as crateStore from "../store/crate.ts";
import { pin } from "../store/profiles.ts";
import { setTop10 } from "../store/top10.ts";

test("discovery: Samlekort and Min topp 10 are sensors on a wall's device only, each on its own topic", () => {
  const wall = Object.fromEntries(profileComponents("platebunken_kid_b", "kid_b", { sleep: true, lists: true })) as Record<string, Cmp>;
  const t = topics("kid_b");
  assert.deepEqual([wall.platebunken_kid_b_cards.p, wall.platebunken_kid_b_cards.name, wall.platebunken_kid_b_cards.state_topic, wall.platebunken_kid_b_cards.json_attributes_topic],
    ["sensor", "Samlekort", t.cards, t.cards]);
  assert.deepEqual([wall.platebunken_kid_b_top10.p, wall.platebunken_kid_b_top10.name, wall.platebunken_kid_b_top10.state_topic],
    ["sensor", "Min topp 10", t.top10]);
  assert.equal(wall.platebunken_kid_b_cards.command_topic, undefined);
  assert.deepEqual(Object.keys(byKey(false)).filter((k) => k.endsWith("_cards") || k.endsWith("_top10")), []);
});

test("Samlekort's state: the cards, owned of each set (null while unknown), full sets, the newest; well under 16 KB at worst", () => {
  assert.deepEqual(JSON.parse(cardsHaState([])), { count: 0, full_sets: 0, newest: null, cards: [] });
  const s = JSON.parse(cardsHaState([
    { nr: 1, artist: "Artist A", at: "2026-11-01T10:00:00.000Z", have: 2, total: 9, full: false },
    { nr: 2, artist: "Artist B", at: "2026-12-03T10:00:00.000Z", have: 1, total: 1, full: true },
    { nr: 3, artist: "Artist C", at: "2026-11-20T10:00:00.000Z", have: 1, total: null, full: false },
  ]));
  assert.equal(s.count, 3);
  assert.equal(s.full_sets, 1);
  assert.deepEqual(s.newest, { artist: "Artist B", at: "2026-12-03T10:00:00.000Z" });
  assert.deepEqual(s.cards[2], { nr: 3, artist: "Artist C", owned: 1, total: null, full: false });
  const long = "y".repeat(500);
  const worst = cardsHaState(Array.from({ length: 400 }, (_, i) => ({ nr: i + 1, artist: long, at: "2026-12-03T10:00:00.000Z", have: 12, total: 12, full: true })));
  const w = JSON.parse(worst);
  assert.equal(w.count, 400);
  assert.equal(w.cards.length, HA_CARDS_MAX);
  assert.ok(w.cards[0].artist.length <= 40);
  assert.ok(Buffer.byteLength(worst) < 8_000, `${Buffer.byteLength(worst)} bytes`);
});

test("Min topp 10's state: her number 1 as Title — Artist, unknown when empty, ten places", () => {
  assert.deepEqual(JSON.parse(top10HaState([])), { top: "Ingen ennå", items: [] }, "a state, not HA's unknown");
  const s = JSON.parse(top10HaState(Array.from({ length: 12 }, (_, i) => ({ title: `Plate ${i + 1}`, artist: `Artist ${i + 1}`, kind: "lp" }))));
  assert.equal(s.top, "Plate 1 — Artist 1");
  assert.equal(s.items.length, 10);
  assert.deepEqual(s.items[9], { place: 10, title: "Plate 10", artist: "Artist 10", kind: "lp" });
});

test("the wall's cards and top 10 for HA: from her wall and the kept sets only, MA never asked", async () => {
  forgetSearches();
  const db = openStore(":memory:");
  createProfile(db, { id: "kid_b", label: "Kid B", gate: "open-with-review", text: true, search: true });
  // Record 1 is an LP (twelve songs), record 2 a single (two): their labels by the number line.
  for (const n of [1, 2]) {
    crateStore.upsertAlbum(db, { uri: `qobuz://album/${n}`, provider: "qobuz", itemId: `${n}`, artist: `Artist${n}x`, title: `Title${n}x`, explicit: false, coverProxyId: "p" });
    crateStore.setTracks(db, `qobuz://album/${n}`, Array.from({ length: n === 1 ? 12 : 2 }, (_, i) => ({ n: i + 1, title: `Song ${i + 1}` })));
    pin(db, "kid_b", `qobuz://album/${n}`);
  }
  setTop10(db, "kid_b", ["qobuz://album/2", "qobuz://album/1"]);
  const never = () => { throw new Error("MA must not be asked for HA"); };
  const walls = { chart: { list: never, peek: () => null }, playlists: { lists: never, peek: () => [] }, cards: { peek: () => undefined } };
  const s = await wallListStates(db, getProfile(db, "kid_b")!, walls as never);
  const c = JSON.parse(s.cards);
  assert.equal(c.count, 2);
  assert.deepEqual(c.cards[0], { nr: 1, artist: "Artist1x", owned: 1, total: null, full: false });
  // A single is not counted on its card: "x av y LP".
  assert.deepEqual(c.cards[1], { nr: 2, artist: "Artist2x", owned: 0, total: null, full: false });
  const t10 = JSON.parse(s.top10);
  assert.equal(t10.top, "Title2x — Artist2x");
  assert.deepEqual(t10.items.map((i: { kind: string | null }) => i.kind), ["single", "lp"]);
});

test("a kiosk on a site it said it was going to is no page that does not answer: it is named", () => {
  const s = JSON.parse(kioskState({ kiosk: "kiosk-2", profile: null, at: new Date().toISOString(), ageMin: 1, battery: null, system: null, heardSec: 10,
    page: { version: "1.0.0", old: false, ageSec: 1800, answers: true, away: "Kor Arti'" } } as never));
  assert.deepEqual([s.page, s.page_away], ["ON", "Kor Arti'"]);
});
