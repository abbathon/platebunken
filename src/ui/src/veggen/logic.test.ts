/**
 * Veggen's pure parts (logic.ts).
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { clock, duration, elapsedNow, lightAt, lightFor, lineFor, listeningOrder, matchesShelf, progressOf } from "./logic.ts";
import type { ListenItem } from "./api.ts";

const at = (h: number, m = 0) => new Date(2026, 10, 29, h, m);

test("the wall is dusk from 19:00 to 07:00, and daylight in between", () => {
  assert.equal(lightAt(at(18, 59)), "dag");
  assert.equal(lightAt(at(19)), "kveld");
  assert.equal(lightAt(at(2)), "kveld");
  assert.equal(lightAt(at(6, 59)), "kveld");
  assert.equal(lightAt(at(7)), "dag");
  assert.equal(lightFor("?lys=kveld", at(12)), "kveld");
  assert.equal(lightFor("?lys=blah", at(12)), "dag");
});

test("times read the way a person says them", () => {
  assert.equal(clock(187), "3:07");
  assert.equal(clock(3729), "1:02:09");
  assert.equal(duration(80 * 60), "1 t 20 min");
  assert.equal(duration(2 * 3600), "2 t");
  assert.equal(duration(20), "1 min");
});

const item = (over: Partial<ListenItem>): ListenItem => ({
  uri: "x://a/1", kind: "audiobook", title: "T", sub: "", episode: null, position: 0, duration: null, cover: null, ...over,
});

test("the line under each kind of thing, and its resume bar", () => {
  assert.equal(lineFor(item({ kind: "radio" })), "Direkte");
  assert.equal(lineFor(item({ kind: "podcast", episode: "Del 3" })), "Del 3");
  assert.equal(lineFor(item({ kind: "podcast", episode: "Del 3", position: 30 })), "Fortsett · Del 3");
  assert.equal(lineFor(item({ sub: "Forfatter", duration: 5400 })), "Forfatter · 1 t 30 min");
  assert.equal(lineFor(item({ sub: "Forfatter", duration: 5400, position: 3600 })), "Fortsett · 30 min igjen");
  assert.equal(progressOf(item({ duration: 100, position: 25 })), 0.25);
  assert.equal(progressOf(item({ duration: 100 })), null);
});

test("what she is in the middle of comes first, the parent's order otherwise", () => {
  const a = item({ uri: "a" }), b = item({ uri: "b", position: 9 }), p = item({ uri: "p", kind: "podcast" });
  assert.deepEqual(listeningOrder([p], [a, b]).map((i) => i.uri), ["b", "a", "p"]);
});

test("the palette matches her shelves on every word, ignoring case and accents", () => {
  const it = item({ title: "Månetyven", sub: "NRK Super" });
  assert.equal(matchesShelf("manetyven", it), true);
  assert.equal(matchesShelf("super måne", it), true);
  assert.equal(matchesShelf("super sol", it), false);
  assert.equal(matchesShelf("  ", it), false);
});

test("the bar moves between polls only while playing, and stops at the end", () => {
  const np = { state: "playing" as const, uri: null, title: "", sub: "", track: null, elapsed: 10, duration: 12, cover: null };
  assert.equal(elapsedNow(np, 0, 1000), 11);
  assert.equal(elapsedNow(np, 0, 5000), 12);
  assert.equal(elapsedNow({ ...np, state: "paused" }, 0, 5000), 10);
});

// ── themes and rest (2026-11-29) ─────────────────────────────────────
import { IDLE_MS, TEMA, restFor, temaFor } from "./logic.ts";

test("her saved theme wins over the parent's default, and nonsense falls back to Puss", () => {
  assert.equal(temaFor(null, ""), "puss");
  assert.equal(temaFor(null, "?tema=salvie"), "salvie");
  assert.equal(temaFor("papir", "?tema=salvie"), "papir");
  assert.equal(temaFor("neon", "?tema=salvie"), "salvie");
  assert.equal(temaFor("neon", "?tema=disco"), "puss");
  // The parent's choice from /admin beats the URL, never her own; his crate's theme ids are ignored.
  assert.equal(temaFor(null, "?tema=salvie", "indigo"), "indigo");
  assert.equal(temaFor("papir", "?tema=salvie", "indigo"), "papir");
  assert.equal(temaFor(null, "?tema=salvie", "natt"), "salvie");
  assert.ok(TEMA.every((t) => t.id === t.id.toLowerCase() && t.name.length > 0));
  assert.equal(new Set(TEMA.map((t) => t.id)).size, TEMA.length);
});

test("the wall rests after a quiet minute: it drifts, or listens if something is playing", () => {
  assert.equal(restFor(IDLE_MS - 1, true, false), "awake");
  assert.equal(restFor(IDLE_MS, false, false), "drift");
  assert.equal(restFor(IDLE_MS, true, false), "lytt");
  // Never while she is in the middle of something: the palette or the theme picker.
  assert.equal(restFor(IDLE_MS * 5, true, true), "awake");
});

// ── her name, the clock, the seasons, the volume (2026-11-30) ────────
import { SEASONS, clockHands, dateLine, digital, isoWeek, seasonAt, seasonTema, stepAt, wallTitle, weekOf } from "./logic.ts";

test("the wall is titled with her name, in Norwegian genitive, and falls back to Veggen min", () => {
  assert.equal(wallTitle("Kari"), "Karis vegg");
  assert.equal(wallTitle("Ola Nordmann"), "Ola Nordmanns vegg");
  assert.equal(wallTitle("Kari S"), "Kari S' vegg");
  assert.equal(wallTitle("Ola X"), "Ola X' vegg");
  assert.equal(wallTitle("  Kari  "), "Karis vegg");
  assert.equal(wallTitle(""), "Veggen min");
  assert.equal(wallTitle(null), "Veggen min");
  // An opaque id or a placeholder label is not a name.
  assert.equal(wallTitle("child B"), "Veggen min");
});

test("the clock reads like a Norwegian wall clock: 24 hours, weekday and date in words", () => {
  const d = new Date(2026, 10, 30, 7, 5, 30);
  assert.equal(digital(d), "07:05");
  assert.equal(dateLine(d), "Mandag 30. november");
  assert.equal(dateLine(new Date(2026, 11, 24)), "Torsdag 24. desember");
  const h = clockHands(d);
  assert.equal(h.m, (5 + 30 / 60) * 6);
  assert.equal(h.h, (7 + 5.5 / 60) * 30);
  assert.equal(h.s, 180);
});

test("the week starts on Monday and carries its ISO number", () => {
  const days = weekOf(new Date(2026, 11, 3)); // a Thursday
  assert.equal(days.length, 7);
  assert.equal(days[0].getDay(), 1);
  assert.equal(days[0].getDate(), 30);
  assert.equal(days[6].getDate(), 6);
  assert.equal(weekOf(new Date(2026, 10, 29))[0].getDate(), 23, "a Sunday belongs to the week before");
  assert.equal(isoWeek(new Date(2026, 10, 30)), 49);
  assert.equal(isoWeek(new Date(2027, 0, 1)), 53);
  assert.equal(isoWeek(new Date(2027, 0, 4)), 1);
});

test("the seasons follow the Norwegian year, and jul is all of December to Epiphany", () => {
  assert.equal(seasonAt(new Date(2026, 10, 30)), "host");
  assert.equal(seasonAt(new Date(2026, 11, 1)), "jul");
  assert.equal(seasonAt(new Date(2027, 0, 6)), "jul");
  assert.equal(seasonAt(new Date(2027, 0, 7)), "vinter");
  assert.equal(seasonAt(new Date(2027, 2, 1)), "var");
  assert.equal(seasonAt(new Date(2027, 5, 1)), "sommer");
  assert.equal(seasonAt(new Date(2027, 8, 1)), "host");
  assert.ok(SEASONS.every((s) => TEMA.some((t) => t.id === seasonTema(s))), "every season has a theme to offer");
  assert.equal(temaFor("jul", ""), "jul", "a seasonal theme she picked is kept like any other");
});

test("a press along the volume bar lands on the nearest step, never past the ends", () => {
  assert.equal(stepAt(0, 7), 0);
  assert.equal(stepAt(1, 7), 7);
  assert.equal(stepAt(0.5, 7), 4);
  assert.equal(stepAt(0.07, 7), 0);
  assert.equal(stepAt(0.08, 7), 1);
  assert.equal(stepAt(-2, 7), 0);
  assert.equal(stepAt(9, 7), 7);
});

// ── clock faces and the time in words (2026-11-30) ───────────────────
import { KLOKKE, klokkeFor, timeInWords } from "./logic.ts";

test("her clock face is hers to choose, with the parent's ?klokke= as the default", () => {
  assert.equal(klokkeFor(null, ""), "klassisk");
  assert.equal(klokkeFor(null, "?klokke=laer"), "laer");
  assert.equal(klokkeFor("romersk", "?klokke=laer"), "romersk");
  assert.equal(klokkeFor("sbb", ""), "klassisk");
  assert.equal(new Set(KLOKKE.map((k) => k.id)).size, KLOKKE.length);
});

test("the time in words, the way a Norwegian second-grader learns it", () => {
  const t = (h: number, m: number) => timeInWords(new Date(2026, 10, 30, h, m));
  assert.equal(t(7, 0), "Klokka er sju");
  assert.equal(t(13, 0), "Klokka er ett");
  assert.equal(t(0, 0), "Klokka er tolv");
  assert.equal(t(7, 5), "Klokka er fem over sju");
  assert.equal(t(7, 10), "Klokka er ti over sju");
  assert.equal(t(7, 15), "Klokka er kvart over sju");
  assert.equal(t(7, 20), "Klokka er ti på halv åtte");
  assert.equal(t(7, 25), "Klokka er fem på halv åtte");
  assert.equal(t(7, 30), "Klokka er halv åtte");
  assert.equal(t(7, 35), "Klokka er fem over halv åtte");
  assert.equal(t(7, 40), "Klokka er ti over halv åtte");
  assert.equal(t(7, 45), "Klokka er kvart på åtte");
  assert.equal(t(7, 50), "Klokka er ti på åtte");
  assert.equal(t(7, 55), "Klokka er fem på åtte");
  assert.equal(t(12, 45), "Klokka er kvart på ett");
  assert.equal(t(7, 2), "Klokka er litt over sju");
  assert.equal(t(7, 13), "Klokka er snart kvart over sju");
  assert.equal(t(7, 58), "Klokka er snart åtte");
});

// ── her day and week from the school plan (2026-11-30) ───────────────
import { countdown, dayHeadline, focusDay, homeworkFor, lessonNow, upcoming } from "./logic.ts";
import type { Ukeplan } from "./api.ts";

const L = (start: string, end: string, title: string, pause = false) => ({ start, end, title, parts: [title], pause });
const PLAN: Ukeplan = {
  weeks: [49], updatedAt: "", reading: [], topics: [], goals: [], messages: [],
  days: [
    { date: "2026-11-30", week: 49, ends: "13:00", lessons: [L("08:30", "09:30", "Norsk"), L("09:30", "09:45", "Lillefri", true), L("09:45", "13:00", "Tema")] },
    { date: "2026-12-01", week: 49, ends: "13:00", lessons: [L("08:30", "13:00", "Engelsk")] },
    { date: "2026-12-04", week: 49, ends: "12:55", lessons: [L("08:30", "12:55", "Gym")] },
  ],
  homework: [
    { week: 49, due: "2026-12-01", weekly: false, text: "Les side 120", optional: null },
    { week: 49, due: null, weekly: true, text: "Mattearket", optional: null },
  ],
  events: [{ date: "2026-12-01", time: null, title: "Turdag" }, { date: "2026-12-15", time: "17:00", title: "Juleavslutning" }],
};
const at2 = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);

test("the day to show: today until an hour after school, then the next school day", () => {
  assert.deepEqual(focusDay(PLAN, at2(30, 7)), { date: "2026-11-30", label: "I dag" });
  assert.deepEqual(focusDay(PLAN, at2(30, 13, 59)), { date: "2026-11-30", label: "I dag" });
  assert.deepEqual(focusDay(PLAN, at2(30, 14, 1)), { date: "2026-12-01", label: "I morgen" });
  // Tuesday afternoon: Wednesday has no plan, so Friday, by name.
  assert.deepEqual(focusDay(PLAN, new Date(2026, 11, 1, 15)), { date: "2026-12-04", label: "Fredag" });
  assert.equal(focusDay(PLAN, new Date(2026, 11, 4, 16)), null, "nothing after the last day in the plan");
  assert.equal(focusDay(null, at2(30, 7)), null);
});

test("the lesson on now, or the next one; a break counts as now but never as next", () => {
  const day = PLAN.days[0];
  assert.deepEqual(lessonNow(day, "08:00"), { now: null, next: 0 });
  assert.deepEqual(lessonNow(day, "09:00"), { now: 0, next: 2 });
  assert.deepEqual(lessonNow(day, "09:35"), { now: 1, next: 2 });
  assert.deepEqual(lessonNow(day, "13:30"), { now: null, next: null });
});

test("homework due on the day shown, and the week's own", () => {
  assert.deepEqual(homeworkFor(PLAN, "2026-12-01").map((h) => h.text), ["Les side 120", "Mattearket"]);
  assert.deepEqual(homeworkFor(PLAN, "2026-11-30").map((h) => h.text), ["Mattearket"]);
});

test("coming up: the plan's events and julaften, soonest first, with a countdown", () => {
  const u = upcoming(PLAN, at2(30, 18), 30);
  assert.deepEqual(u.map((e) => [e.title, countdown(e.date, at2(30, 18))]), [
    ["Turdag", "i morgen"], ["Juleavslutning", "om 15 dager"], ["Julaften", "om 24 dager"],
  ]);
  assert.equal(countdown("2026-11-30", at2(30, 18)), "i dag");
});

test("the headline on the wall says the one thing worth knowing now", () => {
  assert.equal(dayHeadline(PLAN, at2(30, 7)), "I dag: Norsk først");
  assert.equal(dayHeadline(PLAN, at2(30, 9)), "Nå: Norsk · så Tema");
  assert.equal(dayHeadline(PLAN, at2(30, 15)), "I morgen: Turdag");
  assert.equal(dayHeadline(null, at2(30, 15)), null);
});

/* ── her weather, in words (weatherWords) ────────────────────────────── */
import { degrees, weatherWords } from "./logic.ts";
import type { Weather } from "./api.ts";

const wx = (w: Partial<Weather> = {}): Weather => ({
  kind: "delvis", word: "Litt sol og skyer", temp: -2, high: 1, low: -4, precip: 3.1, wind: 5, later: { kind: "snø", word: "Snø" }, ...w,
});

test("degrees are written with a real minus sign, and zero has none", () => {
  assert.equal(degrees(-2), "−2°");
  assert.equal(degrees(0), "0°");
  assert.equal(degrees(12), "12°");
});

test("the weather in words: now, the day's span, what is coming, and rain in mm", () => {
  assert.deepEqual(weatherWords(wx()), {
    now: "−2°", word: "Litt sol og skyer",
    lines: ["Fra −4° til 1° i dag", "Snø senere i dag, 3 mm", "Vind 5 m/s"],
  });
});

test("only what is known is said; calm wind and a dry day are left out", () => {
  assert.deepEqual(weatherWords(wx({ high: null, low: null, precip: 0, later: null, wind: 2 })).lines, []);
  assert.deepEqual(weatherWords(wx({ high: 4, low: null, later: null, precip: 0.4 })).lines, ["Opptil 4° i dag", "Vind 5 m/s"]);
  assert.deepEqual(weatherWords(wx({ later: null, precip: 6 })).lines, ["Fra −4° til 1° i dag", "6 mm nedbør i dag", "Vind 5 m/s"]);
  assert.equal(weatherWords(wx({ temp: null })).now, "");
});

/* ── her songs and her history ───────────────────────────────────────── */
import { favouriteSongs, historyDays, isHearted } from "./logic.ts";
import type { HistoryItem, WallAlbum } from "./api.ts";

const rec = (n: number, favs: number[]): WallAlbum => ({
  uri: `q://album/${n}`, artist: `A${n}`, title: `R${n}`, year: null, cover: null,
  tracks: [1, 2, 3].map((t) => ({ n: t, title: `S${n}.${t}`, uri: null, favouriteManual: favs.includes(t) })),
});

test("her songs: every hearted track on her wall, in wall order, with its record", () => {
  const songs = favouriteSongs([rec(1, [3]), rec(2, []), rec(3, [1, 2])]);
  assert.deepEqual(songs.map((s) => `${s.album.title}:${s.track.title}`), ["R1:S1.3", "R3:S3.1", "R3:S3.2"]);
  assert.deepEqual(favouriteSongs([]), []);
  assert.deepEqual(favouriteSongs([{ ...rec(4, []), tracks: undefined }]), []);
});

test("the heart knows the playing song: on her wall, with a track number, or not at all", () => {
  const wall = [rec(1, [2])];
  assert.equal(isHearted(wall, "q://album/1", 2), true);
  assert.equal(isHearted(wall, "q://album/1", 1), false);
  assert.equal(isHearted(wall, "q://album/9", 1), null, "not on her wall: no heart to show");
  assert.equal(isHearted(wall, "q://album/1", null), null, "no track number: no heart");
  assert.equal(isHearted(wall, "q://album/1", 7), null, "a number the record does not have");
});

test("her history in days: I dag, I går, then the weekday and date", () => {
  const now = new Date(2026, 10, 30, 18, 0);
  const h = (d: number, hh: number): HistoryItem => ({
    album: "q://album/1", artist: "A", albumTitle: "R", cover: null, n: 1, title: "S", uri: null,
    at: new Date(2026, 10, d, hh, 5).toISOString(),
  });
  const days = historyDays([h(30, 17), h(30, 9), h(29, 20), h(26, 8)], now);
  assert.deepEqual(days.map((d) => [d.label, d.items.length]), [["I dag", 2], ["I går", 1], ["Torsdag 26. november", 1]]);
  assert.deepEqual(days[0].items.map((i) => i.time), ["17:05", "09:05"]);
  assert.deepEqual(historyDays([], now), []);
});

/* ── lyrics: which line is being sung ─────────────────────────────────── */
import { lyricAt } from "./logic.ts";

test("the line being sung is the last one whose time has come; before the first, none", () => {
  const lines = [{ t: 5, text: "a" }, { t: 9.5, text: "b" }, { t: 20, text: "c" }];
  assert.equal(lyricAt(lines, 0), -1);
  assert.equal(lyricAt(lines, 5), 0);
  assert.equal(lyricAt(lines, 9.4), 0);
  assert.equal(lyricAt(lines, 9.5), 1);
  assert.equal(lyricAt(lines, 300), 2);
  assert.equal(lyricAt([{ t: null, text: "plain" }], 50), -1, "plain lyrics have no now");
  assert.equal(lyricAt([], 3), -1);
});

/* ── the parent's note: when it reads itself ─────────────────────────── */
import { shouldAutoRead } from "./logic.ts";

test("a new note reads itself once, the first time she touches the wall, 07 to 19, never in a game or under the alarm", () => {
  const n = { id: "a", text: "Hei", from: null, heard: false };
  const day = new Date(2026, 10, 30, 15, 0);
  assert.equal(shouldAutoRead(n, null, day, false), true);
  assert.equal(shouldAutoRead(n, "a", day, false), false, "already read on this kiosk");
  assert.equal(shouldAutoRead({ ...n, heard: true }, null, day, false), false, "she opened it already");
  assert.equal(shouldAutoRead(n, null, day, true), false, "not in the middle of a game, nor while the alarm rings");
  assert.equal(shouldAutoRead(n, null, new Date(2026, 10, 30, 6, 59), false), false);
  assert.equal(shouldAutoRead(n, null, new Date(2026, 10, 30, 7, 0), false), true);
  assert.equal(shouldAutoRead(n, null, new Date(2026, 10, 30, 19, 0), false), false, "dusk on the wall: no voice");
  assert.equal(shouldAutoRead(null, null, day, false), false);
});

/* ── the alarm chip (alarmWhen) ─────────────────────────────────────── */
import { alarmWhen } from "./logic.ts";

test("the alarm chip: just the time for the next 24 hours, the day's short name before it after that", () => {
  const now = new Date(2026, 11, 7, 20, 0); // Monday evening
  assert.equal(alarmWhen(new Date(2026, 11, 8, 6, 45).getTime(), now), "06:45");
  assert.equal(alarmWhen(new Date(2026, 11, 12, 8, 0).getTime(), now), "lør 08:00");
});

/* ── a record's page keeps its track list ─────────────────────────────── */
import { albumOnWall, wallShape } from "./logic.ts";

test("a search result for a record on her wall is the wall's record, track list and all", () => {
  const wall = [rec(1, [2])];
  const hit: WallAlbum = { uri: "q://album/1", artist: "A1", title: "R1", year: 2020, cover: null };
  assert.equal(albumOnWall(wall, hit), wall[0], "the wall's own object, which carries the tracks");
  const other: WallAlbum = { uri: "q://album/9", artist: "A9", title: "R9", year: null, cover: null };
  assert.equal(albumOnWall(wall, other), other, "not on her wall: the search result is all there is");
  const bare = { ...rec(2, []), tracks: undefined };
  const full = { ...rec(2, []) };
  assert.equal(albumOnWall([bare], full), full, "a pin still waiting for its number line does not hide tracks we have");
});

test("the wall's shape changes when a track list arrives or a heart moves, and not otherwise", () => {
  const bare = { ...rec(1, []), tracks: undefined };
  assert.notEqual(wallShape([bare]), wallShape([rec(1, [])]), "the number line arrived");
  assert.notEqual(wallShape([rec(1, [])]), wallShape([rec(1, [2])]), "a heart");
  assert.equal(wallShape([rec(1, [2]), rec(2, [])]), wallShape([rec(1, [2]), rec(2, [])]));
  assert.notEqual(wallShape([rec(1, []), rec(2, [])]), wallShape([rec(2, []), rec(1, [])]), "the order");
});

/* ── a pin waits on the wall until the store has it ───────────────────── */
import { stillPending, PENDING_MS } from "./logic.ts";

test("a pin with no number line yet stays on her wall past two minutes, until the sweep hangs it", () => {
  const t0 = 1_000_000;
  const pending = [{ album: rec(7, []), at: t0 }];
  assert.equal(stillPending(pending, [rec(1, [])], t0 + 121_000).length, 1, "two minutes on: still hers");
  assert.equal(stillPending(pending, [rec(1, [])], t0 + 45 * 60_000).length, 1, "after the first half-hourly sweep too");
  assert.equal(stillPending(pending, [rec(1, []), rec(7, [])], t0 + 5000).length, 0, "the store has it: no longer pending");
  assert.equal(stillPending(pending, [], t0 + PENDING_MS + 1).length, 0, "several sweeps later it is not coming");
  assert.ok(PENDING_MS >= 2 * 30 * 60_000, "longer than two sweeps");
});

/* ── one failed poll does not silence the dock ────────────────────────── */
import { nowAfterPoll, NOW_HOLD_MS } from "./logic.ts";
import { IDLE, type NowPlaying } from "./api.ts";

test("a failed poll keeps what was playing; only a long silence from the server turns the dock idle", () => {
  const on: NowPlaying = { ...IDLE, state: "playing", uri: "q://album/1", title: "S", track: 1 };
  const next: NowPlaying = { ...on, track: 2 };
  assert.equal(nowAfterPoll(on, next, 0, 1000), next, "an answer is the answer");
  assert.equal(nowAfterPoll(on, IDLE, 0, 1000), IDLE, "the server saying idle is believed at once");
  assert.equal(nowAfterPoll(on, null, 0, 2500), on, "one failed fetch: nothing changes");
  assert.equal(nowAfterPoll(on, null, 0, NOW_HOLD_MS - 1), on);
  assert.equal(nowAfterPoll(on, null, 0, NOW_HOLD_MS + 1).state, "idle", "gone for a long while: stop pretending");
  assert.ok(NOW_HOLD_MS >= 20_000, "a server restart fits inside it");
});

/* ── held keys ────────────────────────────────────────────────────────── */
import { repeatAllowed, zoomCombo } from "./logic.ts";

test("a held key repeats only where holding means something: arrows, volume, and typing", () => {
  for (const k of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "-", "AudioVolumeUp", "AudioVolumeDown"]) {
    assert.equal(repeatAllowed(k, false), true, k);
  }
  for (const k of [" ", "Enter", "j", "J", "l", "n", "Escape", "1"]) assert.equal(repeatAllowed(k, false), false, JSON.stringify(k));
  assert.equal(repeatAllowed("a", true), true, "holding a letter in a text field types it");
  assert.equal(repeatAllowed("Backspace", true), true);
  assert.equal(repeatAllowed(" ", true), true);
  assert.equal(repeatAllowed("Enter", true), false, "a held Enter never answers twice");
  assert.equal(repeatAllowed("Escape", true), false);
});

test("Ctrl with plus or minus would zoom the page; Ctrl+0 only puts it back and is let through", () => {
  const k = (key: string, over: Partial<{ ctrlKey: boolean; metaKey: boolean }> = { ctrlKey: true }) => ({ key, ctrlKey: false, metaKey: false, ...over });
  for (const key of ["+", "-", "=", "_"]) assert.equal(zoomCombo(k(key)), true, key);
  assert.equal(zoomCombo(k("+", { metaKey: true })), true);
  assert.equal(zoomCombo(k("0")), false, "back to 100 % is where the wall should be");
  assert.equal(zoomCombo(k("+", {})), false, "plain + is her volume");
  assert.equal(zoomCombo(k("r")), false);
});

/* ── a toast stays long enough to be read ─────────────────────────────── */
import { toastMs } from "./logic.ts";

test("a toast stays six seconds at least, and longer the more words she has to read", () => {
  assert.equal(toastMs("God morgen!"), 6000);
  assert.equal(toastMs(""), 6000);
  const games = toastMs("Spillene sover nå. De våkner klokka 7.");
  assert.ok(games > 6000 && games <= 10_000, String(games));
  assert.ok(toastMs("En veldig lang sangtittel som ikke får plass er tatt ut av Mine sanger") > games);
  assert.ok(toastMs(Array(80).fill("ord").join(" ")) <= 15_000, "but never sits there for minutes");
});
