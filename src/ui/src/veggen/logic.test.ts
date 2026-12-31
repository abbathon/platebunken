/**
 * Veggen's pure parts (logic.ts).
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { clock, duration, elapsedNow, ghostAsTile, gridColumns, lightAt, lightFor, lineFor, listeningOrder, matchesShelf, progressOf } from "./logic.ts";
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
import { IDLE_MS, SAVER_MS, TEMA, restFor, temaFor } from "./logic.ts";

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

test("with a record on, the wall listens after a quiet minute", () => {
  assert.equal(IDLE_MS, 60_000);
  assert.equal(restFor(IDLE_MS - 1, true, false), "awake");
  assert.equal(restFor(IDLE_MS, true, false), "lytt");
  assert.equal(restFor(SAVER_MS * 2, true, false), "lytt");
});

test("with nothing on, the wall waits five minutes before the screen saver", () => {
  assert.equal(SAVER_MS, 5 * 60_000);
  assert.equal(restFor(IDLE_MS, false, false), "awake");
  assert.equal(restFor(3 * 60_000, false, false), "awake");
  assert.equal(restFor(SAVER_MS - 1, false, false), "awake");
  assert.equal(restFor(SAVER_MS, false, false), "drift");
  assert.equal(restFor(SAVER_MS * 3, false, false), "drift");
});

test("never at rest while she is in the middle of something: the palette or the theme picker", () => {
  assert.equal(restFor(SAVER_MS * 5, true, true), "awake");
  assert.equal(restFor(SAVER_MS * 5, false, true), "awake");
});

// ── her name, the clock, the seasons, the volume (2026-11-30) ────────
import { stepFromSpeaker } from "./logic.ts";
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

test("the volume bar follows the speaker, but never while her own press is landing", () => {
  const np = (volume: number | null, ceiling = 50) => ({ ...IDLE, volume, ceiling });
  assert.equal(stepFromSpeaker(2, np(43), 7, true), 6, "somebody else turned it up: the bar says so, and − goes down from there");
  assert.equal(stepFromSpeaker(5, np(15), 7, true), 2, "or down, with nothing playing too");
  assert.equal(stepFromSpeaker(5, np(15), 7, false), 5, "her press is on its way: the old level is not the answer");
  assert.equal(stepFromSpeaker(5, np(90), 7, true), 7, "over the ceiling is full");
  assert.equal(stepFromSpeaker(5, np(null), 7, true), 5, "the speaker does not say");
  assert.equal(stepFromSpeaker(5, IDLE, 7, true), 5, "an older server");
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
import { countdown, dayHeadline, dayShort, focusDay, homeworkFor, lessonNow, remember, saverDay, upcoming } from "./logic.ts";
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

test("the drift's day: a school day says its events, subjects, homework and when it ends", () => {
  assert.deepEqual(saverDay(PLAN, at2(30, 7)), { head: "Hva skjer i dag?", lines: ["Norsk · Tema", "Ferdig kl. 13:00"] });
  assert.deepEqual(saverDay(PLAN, new Date(2026, 11, 1, 8)), { head: "Hva skjer i dag?", lines: ["Turdag", "Engelsk", "Lekse: Les side 120", "Ferdig kl. 13:00"] });
});

test("the drift's day after school is the next school day, by the wall's name for it", () => {
  assert.deepEqual(saverDay(PLAN, at2(30, 15)), { head: "I morgen", lines: ["Turdag", "Engelsk", "Lekse: Les side 120", "Ferdig kl. 13:00"] });
  assert.equal(saverDay(PLAN, new Date(2026, 11, 1, 15)).head, "Fredag");
});

test("a weekend says so with joy, and a Sunday afternoon adds tomorrow", () => {
  assert.deepEqual(saverDay(PLAN, new Date(2026, 10, 28, 11)), { head: "Det er lørdag!", lines: [] });
  assert.deepEqual(saverDay(null, new Date(2026, 11, 6, 11)), { head: "Det er søndag!", lines: [] });
  // Sunday 29 November, late: Monday is in the plan.
  assert.deepEqual(saverDay(PLAN, at2(29, 18)), { head: "Det er søndag!", lines: ["I morgen: Norsk først"] });
  assert.deepEqual(saverDay(PLAN, at2(29, 10)), { head: "Det er søndag!", lines: [] }, "a Sunday morning is the weekend's own");
  // A school event on a weekend day is said under the joy.
  const sat: typeof PLAN = { ...PLAN, events: [{ date: "2026-11-28", time: "12:00", title: "Julemarked" }] };
  assert.deepEqual(saverDay(sat, new Date(2026, 10, 28, 9)), { head: "Det er lørdag!", lines: ["Julemarked"] });
});

test("a weekday the plan does not cover is calm about it", () => {
  assert.deepEqual(saverDay(null, at2(30, 9)), { head: "Ingen plan i dag", lines: [] });
  // Wednesday 2 December is not in the plan; Friday is.
  assert.equal(saverDay(PLAN, new Date(2026, 11, 2, 9)).head, "Ingen plan i dag");
  // Julaften, a Thursday with no school, says what the day is.
  assert.deepEqual(saverDay(null, new Date(2026, 11, 24, 10)), { head: "Ingen plan i dag", lines: ["Julaften"] });
});

test("the headline on the wall says the one thing worth knowing now", () => {
  assert.equal(dayHeadline(PLAN, at2(30, 7)), "I dag: Norsk først");
  assert.equal(dayHeadline(PLAN, at2(30, 9)), "Nå: Norsk · så Tema");
  assert.equal(dayHeadline(PLAN, at2(30, 15)), "I morgen: Turdag");
  assert.equal(dayHeadline(null, at2(30, 15)), null);
});

test("gym and trip: said from the afternoon before until school starts, and only when the plan says so", () => {
  const p: Ukeplan = { ...PLAN, events: [], days: PLAN.days.map((d, i) => (i === 1 ? { ...d, gym: true, trip: true } : { ...d, gym: false })) };
  assert.equal(dayHeadline(p, at2(30, 15)), "I morgen: Engelsk først · husk gymtøy · husk tursekk");
  assert.deepEqual(saverDay(p, at2(30, 15)).lines, ["Husk gymtøy", "Husk tursekk", "Engelsk", "Lekse: Les side 120"]);
  assert.equal(dayHeadline(p, new Date(2026, 11, 1, 7)), "I dag: Engelsk først · husk gymtøy · husk tursekk");
  assert.equal(dayHeadline(p, new Date(2026, 11, 1, 9)), "Nå: Engelsk");
  assert.deepEqual(remember(p.days[1], new Date(2026, 11, 1, 8, 30)), []);
  assert.deepEqual(remember(PLAN.days[2], at2(30, 15)), [], "a gym lesson alone is no promise");
});

test("in a narrow bar: what to pack, a day off, or the lesson now", () => {
  const p: Ukeplan = { ...PLAN, events: [], days: [PLAN.days[0], { ...PLAN.days[1], gym: true }, { ...PLAN.days[2], trip: true }] };
  assert.equal(dayShort(p, at2(30, 15)), "Husk gymtøy");
  assert.equal(dayShort(p, at2(30, 9)), "Nå: Norsk");
  assert.equal(dayShort(p, at2(30, 7)), null, "the whole line, cut, still says most");
  assert.equal(dayShort(p, new Date(2026, 11, 1, 15)), null, "Friday's bag is not packed on Tuesday");
  assert.equal(dayShort({ ...p, days: [{ ...PLAN.days[1], lessons: [], ends: null, off: "Plandag" }] }, at2(30, 15)), "Fri i morgen");
  assert.equal(dayShort(null, at2(30, 15)), null);
  const mon: Ukeplan = { ...p, days: [{ ...PLAN.days[0], gym: true }] };
  assert.deepEqual(saverDay(mon, at2(29, 18)), { head: "Det er søndag!", lines: ["I morgen: Norsk først", "Husk gymtøy"] });
});

test("a day off is said with the plan's word, and a school day far off with its date", () => {
  const p: Ukeplan = { ...PLAN, events: [], days: [PLAN.days[0], { date: "2026-12-01", week: 49, ends: null, lessons: [], off: "Plandag" }] };
  assert.equal(dayHeadline(p, at2(30, 15)), "I morgen: Plandag, ingen skole");
  assert.equal(dayHeadline(p, new Date(2026, 11, 1, 9)), "I dag: Plandag, ingen skole");
  assert.deepEqual(saverDay(p, new Date(2026, 11, 1, 9)), { head: "Hva skjer i dag?", lines: ["Plandag: ingen skole"] });
  assert.equal(focusDay(PLAN, new Date(2026, 10, 24, 9))?.label, "Mandag");
  assert.equal(focusDay(PLAN, new Date(2026, 10, 23, 9))?.label, "Mandag 30. november");
});

/* ── her weather, in words (weatherWords) ────────────────────────────── */
import { dayRange, degrees, weatherWords } from "./logic.ts";
import type { Weather } from "./api.ts";

const wx = (w: Partial<Weather> = {}): Weather => ({
  kind: "delvis", word: "Litt sol og skyer", temp: -2, high: 1, low: -4, precip: 3.1, wind: 5, later: { kind: "snø", word: "Snø" }, ...w,
});

test("degrees are Celsius, written with a real minus sign, and zero has none", () => {
  assert.equal(degrees(-2), "−2°C");
  assert.equal(degrees(0), "0°C");
  assert.equal(degrees(12), "12°C");
  assert.equal(dayRange({ high: 3, low: 0 }), "Fra 0°C til 3°C i dag");
  assert.equal(dayRange({ high: 4, low: null }), "Opptil 4°C i dag");
  assert.equal(dayRange({ high: null, low: -1 }), null);
});

test("the weather in words: now, the day's span, what is coming, and rain in mm", () => {
  assert.deepEqual(weatherWords(wx()), {
    now: "−2°C", word: "Litt sol og skyer",
    lines: ["Fra −4°C til 1°C i dag", "Snø senere i dag, 3 mm", "Vind 5 m/s"],
  });
});

test("only what is known is said; calm wind and a dry day are left out", () => {
  assert.deepEqual(weatherWords(wx({ high: null, low: null, precip: 0, later: null, wind: 2 })).lines, []);
  assert.deepEqual(weatherWords(wx({ high: 4, low: null, later: null, precip: 0.4 })).lines, ["Opptil 4°C i dag", "Vind 5 m/s"]);
  assert.deepEqual(weatherWords(wx({ later: null, precip: 6 })).lines, ["Fra −4°C til 1°C i dag", "6 mm nedbør i dag", "Vind 5 m/s"]);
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

/* ── Tab walks the wall's sections ────────────────────────────────────── */
import { sectionJump } from "./logic.ts";

test("Tab goes to the next section that is drawn, Shift+Tab to the one before, round and round", () => {
  const all = ["wall", "door", "songs", "recent", "radio", "listen"];
  assert.equal(sectionJump(all, "wall", false), "door");
  assert.equal(sectionJump(all, "songs", false), "recent");
  assert.equal(sectionJump(all, "listen", false), "wall", "past the last is the first");
  assert.equal(sectionJump(all, "wall", true), "listen", "and before the first is the last");
  assert.equal(sectionJump(all, "radio", true), "recent");
  assert.equal(sectionJump(["wall", "door", "songs"], "songs", false), "wall", "a row the parent left empty is not a stop");
});

test("from the top bar or the dock, Tab lands on her wall and Shift+Tab on the last row", () => {
  const all = ["wall", "door", "songs", "radio"];
  assert.equal(sectionJump(all, null, false), "wall");
  assert.equal(sectionJump(all, null, true), "radio");
  assert.equal(sectionJump(all, "gone", false), "wall", "a section that was redrawn away counts as none");
  assert.equal(sectionJump([], null, false), null);
  assert.equal(sectionJump(["wall"], "wall", false), "wall");
});

/* ── what keeps the wall awake ────────────────────────────────────────── */
import { restBusy } from "./logic.ts";

test("a sheet she only looks at lets the wall rest; one she is working in does not", () => {
  const quiet = { palette: false, tema: false, games: false, alarm: false, sheet: null, readingLyrics: false } as const;
  assert.equal(restBusy(quiet), false);
  for (const sheet of ["now", "clock", "history"] as const) assert.equal(restBusy({ ...quiet, sheet }), false, sheet);
  for (const sheet of ["detail", "day"] as const) assert.equal(restBusy({ ...quiet, sheet }), true, sheet);
  assert.equal(restBusy({ ...quiet, palette: true }), true);
  assert.equal(restBusy({ ...quiet, tema: true }), true);
  assert.equal(restBusy({ ...quiet, games: true }), true);
  assert.equal(restBusy({ ...quiet, alarm: true }), true);
});

test("the words of a song with no timing live only on the now sheet, so it stays while she reads them", () => {
  const s = { palette: false, tema: false, games: false, alarm: false, sheet: "now", readingLyrics: true } as const;
  assert.equal(restBusy(s), true);
  assert.equal(restBusy({ ...s, sheet: "clock" }), false, "only the now sheet shows them");
  // and so an open now sheet with a record on falls to the listening scene after the idle minute
  assert.equal(restFor(IDLE_MS, true, restBusy({ ...s, readingLyrics: false })), "lytt");
  assert.equal(restFor(SAVER_MS, false, restBusy({ ...s, sheet: "clock", readingLyrics: false })), "drift");
});

/* ── "Nylig spilt" and what the alarm offers ──────────────────────────── */
import { recentRecords, wakeSources } from "./logic.ts";

const heard = (album: string, n: number, at = "2026-12-03T15:00:00"): HistoryItem => ({
  album, artist: `Artist ${album}`, albumTitle: `Plate ${album}`, cover: null, n, title: `Sang ${n}`, uri: null, at,
});

test("Nylig spilt is her last six records, each once, newest first", () => {
  const h = [heard("a", 3), heard("a", 2), heard("b", 1), heard("a", 1), heard("c", 1), heard("d", 1), heard("e", 1), heard("f", 1), heard("g", 1)];
  const r = recentRecords(h);
  assert.deepEqual(r.map((x) => x.uri), ["a", "b", "c", "d", "e", "f"]);
  assert.deepEqual(r[0], { uri: "a", artist: "Artist a", title: "Plate a", year: null, cover: null });
  assert.deepEqual(recentRecords(h, 2).map((x) => x.uri), ["a", "b"]);
  assert.deepEqual(recentRecords([]), []);
});

const station = (n: number): ListenItem => item({ uri: `radio://${n}`, kind: "radio", title: `Kanal ${n}` });
const record = (uri: string, hearts: number[] = []): WallAlbum => ({
  uri, artist: "A", title: `Plate ${uri}`, year: null, cover: null,
  tracks: [1, 2, 3].map((n) => ({ n, title: `Sang ${n}`, uri: null, favouriteManual: hearts.includes(n) })),
});

test("Våkne til offers her stations, the records Mine sanger come from and the last six she played", () => {
  const wall = [record("w1"), record("w2", [2]), record("w3"), record("w4", [1, 3])];
  const s = wakeSources([station(1), station(2)], wall, [heard("h1", 1), heard("w2", 1), heard("h2", 1)], null);
  assert.deepEqual(s.map((x) => x.uri), ["radio://1", "radio://2", "w2", "w4", "h1", "h2"], "each once; a pinned record without a heart is not listed");
  assert.deepEqual(s.map((x) => x.round), [true, true, false, false, false, false]);
  assert.equal(s[4].title, "Plate h1");
});

test("Våkne til never lists every pinned album, but what she already chose stays in sight", () => {
  const wall = Array.from({ length: 30 }, (_, i) => record(`w${i}`));
  assert.deepEqual(wakeSources([], wall, [], null), []);
  const s = wakeSources([station(1)], wall, [], "w17");
  assert.deepEqual(s.map((x) => x.uri), ["radio://1", "w17"]);
  assert.deepEqual(wakeSources([station(1)], wall, [], "radio://1").map((x) => x.uri), ["radio://1"], "not twice");
  assert.deepEqual(wakeSources([station(1)], wall, [], "gone://x").map((x) => x.uri), ["radio://1"], "a choice the wall no longer has cannot be drawn");
  const many = Array.from({ length: 9 }, (_, i) => heard(`h${i}`, 1));
  assert.equal(wakeSources([], [], many, null).length, 6);
});

/* ── the search palette helps a weak speller ──────────────────────────── */
import { parseSearches, rememberSearch, wallArtists } from "./logic.ts";

test("her last eight searches are kept, newest first, each once however she typed it", () => {
  let list: string[] = [];
  for (const q of ["frost", "  Egner ", "Vaiana"]) list = rememberSearch(list, q);
  assert.deepEqual(list, ["Vaiana", "Egner", "frost"]);
  assert.deepEqual(rememberSearch(list, "FROST"), ["FROST", "Vaiana", "Egner"], "the same word moves to the front, as she last wrote it");
  assert.deepEqual(rememberSearch(list, " "), list, "nothing typed is nothing to keep");
  assert.deepEqual(rememberSearch(list, "a"), list, "one letter is not a search");
  const ten = Array.from({ length: 10 }, (_, i) => `sang ${i}`).reduce((l, q) => rememberSearch(l, q), [] as string[]);
  assert.equal(ten.length, 8);
  assert.equal(ten[0], "sang 9");
  assert.equal(ten[7], "sang 2");
});

test("what the kiosk kept is read back carefully: anything odd is no list", () => {
  assert.deepEqual(parseSearches(JSON.stringify(["frost", "Egner"])), ["frost", "Egner"]);
  assert.deepEqual(parseSearches(null), []);
  assert.deepEqual(parseSearches("not json"), []);
  assert.deepEqual(parseSearches(JSON.stringify({ a: 1 })), []);
  assert.deepEqual(parseSearches(JSON.stringify(["ok", 3, "", null, "  to  "])), ["ok", "to"]);
  assert.equal(parseSearches(JSON.stringify(Array(20).fill(0).map((_, i) => `s${i}`))).length, 8);
});

test("the artists on her wall are offered once each, with a sleeve to know them by", () => {
  const a = (uri: string, artist: string, cover: WallAlbum["cover"] = null): WallAlbum => ({ uri, artist, title: uri, year: null, cover });
  const c = { sm: "/s", lg: "/l" };
  const out = wallArtists([a("1", "Thorbjørn Egner"), a("2", "Diverse artister"), a("3", "thorbjørn egner", c), a("4", "Lillebjørn Nilsen", c), a("5", "Various Artists"), a("6", "")]);
  assert.deepEqual(out, [{ name: "Thorbjørn Egner", cover: c }, { name: "Lillebjørn Nilsen", cover: c }], "a compilation's 'artist' finds nothing and is left out");
  assert.equal(wallArtists(Array.from({ length: 20 }, (_, i) => a(String(i), `Artist ${i}`))).length, 8);
});

/* ── two lines of the song, by line timing only ───────────────────────── */
import { lyricPair } from "./logic.ts";

test("the line being sung and the one that comes next", () => {
  const lines = [{ t: 5, text: "Første linje" }, { t: 10, text: "Andre linje" }, { t: 15, text: "" }, { t: 20, text: "Tredje linje" }];
  assert.deepEqual(lyricPair(lines, 0), { now: "", next: "Første linje" }, "before the singing starts the first line waits, dimmed");
  assert.deepEqual(lyricPair(lines, 5), { now: "Første linje", next: "Andre linje" });
  assert.deepEqual(lyricPair(lines, 12), { now: "Andre linje", next: "Tredje linje" }, "the next line is the next one with words");
  assert.deepEqual(lyricPair(lines, 16), { now: "", next: "Tredje linje" }, "an instrumental break shows what is coming");
  assert.deepEqual(lyricPair(lines, 99), { now: "Tredje linje", next: "" });
  assert.deepEqual(lyricPair([], 3), { now: "", next: "" });
});

/* ── a heart needs a record on her wall ───────────────────────────────── */
import { heartHint } from "./logic.ts";

test("J on something that cannot take a heart says what to do, and never asks", () => {
  const wall = [record("w1")];
  const np = (over: Partial<NowPlaying>): NowPlaying => ({ ...IDLE, state: "playing", uri: "w1", track: 2, ...over });
  assert.equal(heartHint(wall, np({}), false), null, "a song on her wall takes the heart");
  assert.equal(heartHint(wall, np({ uri: "other" }), false), "Hjerter er for platene som kan henge på veggen din");
  assert.equal(heartHint(wall, np({ uri: "radio://1", track: null }), true), "Hjerter er for sanger fra platene dine");
  assert.equal(heartHint(wall, IDLE, false), null, "nothing plays: nothing to say");
  assert.equal(heartHint(wall, np({ track: null }), false), null, "her own record, a moment before the speaker names the song");
  for (const line of [heartHint(wall, np({ uri: "other" }), false)!, heartHint(wall, np({ uri: "r" }), true)!]) assert.ok(!line.includes("?"));
});

/* ── homework in the week view ────────────────────────────────────────── */
import { homeworkDue, weeklyHomework } from "./logic.ts";

test("the week prints each day's own homework, and the week's homework once", () => {
  const p = { homework: [
    { week: 49, due: "2026-12-02", weekly: false, text: "Les side 12", optional: null },
    { week: 49, due: null, weekly: true, text: "Øv på ukas ord", optional: null },
    { week: 50, due: null, weekly: true, text: "Neste ukes ord", optional: null },
  ] } as unknown as Ukeplan;
  assert.deepEqual(homeworkDue(p, "2026-12-02").map((h) => h.text), ["Les side 12"]);
  assert.deepEqual(homeworkDue(p, "2026-12-03"), []);
  assert.deepEqual(weeklyHomework(p, 49).map((h) => h.text), ["Øv på ukas ord"]);
});

/* ── taking a record down, and hanging it up again ────────────────────── */
import { hangBack, takeDown, UNDO_MS } from "./logic.ts";

test("a record taken down leaves the wall, and focus goes to the sleeve beside it", () => {
  const wall = [record("a"), record("b"), record("c")];
  const mid = takeDown(wall, "b");
  assert.deepEqual(mid.wall.map((a) => a.uri), ["a", "c"]);
  assert.equal(mid.taken?.uri, "b");
  assert.equal(mid.focus, "c", "the one that slides into its place");
  assert.equal(takeDown(wall, "c").focus, "b", "the last one: the sleeve before it");
  assert.equal(takeDown([record("a")], "a").focus, null, "an empty wall: the page falls back to its ghost tile");
  const none = takeDown(wall, "zz");
  assert.equal(none.taken, null);
  assert.equal(none.wall, wall, "not on the wall: nothing changes");
});

test("Z hangs it up where it was: the wall is in artist order, as the server sends it", () => {
  const al = (uri: string, artist: string, title: string) => ({ ...record(uri), artist, title });
  const wall = [al("1", "ABBA", "Arrival"), al("3", "Queen", "Jazz")];
  assert.deepEqual(hangBack(wall, al("2", "kaizers orchestra", "Ompa")).map((a) => a.uri), ["1", "2", "3"]);
  assert.deepEqual(hangBack(wall, al("0", "ABBA", "ABBA")).map((a) => a.uri), ["0", "1", "3"], "same artist: by title");
  assert.deepEqual(hangBack(wall, wall[0]).map((a) => a.uri), ["1", "3"], "already there: not twice");
  assert.equal(UNDO_MS, 8000);
});

/* ── ten seconds back in a story ──────────────────────────────────────── */
import { stepIn } from "./logic.ts";

test("a step in a story moves the clock at once, inside the story; a song does not step", () => {
  const story: NowPlaying = { ...IDLE, state: "playing", uri: "p://podcast_episode/1", duration: 600, seek: true };
  assert.equal(stepIn(story, 100, -10), 90);
  assert.equal(stepIn(story, 4, -10), 0);
  assert.equal(stepIn(story, 595, 10), 598);
  assert.equal(stepIn({ ...story, seek: undefined }, 100, -10), null, "a song");
  assert.equal(stepIn({ ...story, duration: null }, 100, -10), null, "a station");
  assert.equal(stepIn(IDLE, 0, 10), null);
});

/* ── the sleep timer: a moon, never minutes ───────────────────────────── */
import { duskVeil, moonAt, sleepWords } from "./logic.ts";

test("the moon crosses the top edge and sinks at the end; the wall dims with it and is dark when asleep", () => {
  const off = { on: false, mode: null, progress: 0, fading: false, asleep: false } as const;
  assert.equal(moonAt(off), null, "no timer: no moon");
  const a = moonAt({ ...off, on: true, mode: "record", progress: 0 })!;
  const b = moonAt({ ...off, on: true, mode: "record", progress: 0.5 })!;
  const c = moonAt({ ...off, on: true, mode: "record", progress: 1 })!;
  assert.ok(a.x < b.x && b.x < c.x, "left to right");
  assert.ok(b.y < a.y && b.y < c.y, "highest in the middle");
  assert.ok(c.sunk > 0.9 && a.sunk === 0, "and below the edge at the end");
  assert.equal(duskVeil(off), 0);
  assert.ok(duskVeil({ ...off, on: true, mode: "time", progress: 0.5 }) < duskVeil({ ...off, on: true, mode: "time", progress: 0.95, fading: true }));
  assert.ok(duskVeil({ ...off, on: true, mode: "time", progress: 1, fading: true }) < 1, "never dark while music still plays");
  assert.equal(duskVeil({ ...off, asleep: true, progress: 1 }), 1);
});

test("the moon's words say what will happen, plainly, with no numbers of minutes left and no question", () => {
  assert.equal(sleepWords("record").button, "Stopp etter denne plata");
  assert.equal(sleepWords("time").button, "Stopp om en halv time");
  for (const m of ["record", "time"] as const) {
    const w = sleepWords(m);
    for (const line of [w.button, w.on, w.set, w.off]) { assert.ok(!line.includes("?")); assert.ok(!/\d/.test(line)); }
  }
});

/* ── her own shelves ──────────────────────────────────────────────────── */
import { ownRows, shelfOf } from "./logic.ts";

test("her shelves are drawn from records that hang on the wall, in the order the server gave", () => {
  const wall = [record("a"), record("b"), record("c")];
  const shelves = [{ id: 1, name: "Dans", albums: ["c", "gone", "a"] }, { id: 2, name: "Rolig", albums: [] }];
  const rows = ownRows(shelves, wall);
  assert.deepEqual(rows.map((r) => [r.id, r.name, r.albums.map((a) => a.uri)]), [[1, "Dans", ["c", "a"]], [2, "Rolig", []]]);
  assert.equal(rows[0].albums[0], wall[2], "the wall's own copy, which has the track list");
  assert.equal(shelfOf(shelves, "a"), 1);
  assert.equal(shelfOf(shelves, "b"), null);
});

/* ── Topplista · Pop: just the list ───────────────────────────────── */
import { chartShape, chartTiles } from "./logic.ts";
import type { ChartItem } from "./api.ts";

const topAlbum = (n: number, pinned = false): ChartItem => ({
  place: n, track: null,
  album: { uri: `q://album/${n}`, artist: `Artist ${n}`, title: `Plate ${n}`, year: 2026, cover: { sm: `s${n}`, lg: `l${n}` }, pinned },
});
const topSong = (n: number, album = n, trackNo: number | null = 3): ChartItem => ({
  ...topAlbum(album), place: n, track: { uri: `q://track/${n}`, title: `Sang ${n}`, artist: `Sanger ${n}`, n: trackNo },
});

test("Topplista: no list, an empty list or an answer that is not a list draws no row", () => {
  assert.deepEqual(chartTiles(null, []), []);
  assert.deepEqual(chartTiles([], []), []);
  assert.deepEqual(chartTiles({ nope: true } as never, []), []);
});

test("Topplista: an album is shown under its place and plays from the top", () => {
  const t = chartTiles([topAlbum(1), topAlbum(2)], []);
  assert.deepEqual(t.map((x) => [x.place, x.title, x.sub, x.album.uri, x.from]), [
    [1, "Plate 1", "Artist 1", "q://album/1", undefined], [2, "Plate 2", "Artist 2", "q://album/2", undefined],
  ]);
  assert.equal(t[0].key, "top:q://album/1");
});

test("Topplista: a song is shown by its own name, and Enter plays its album from that song", () => {
  const [a, b] = chartTiles([topSong(1), topSong(2, 9, null)], []);
  assert.deepEqual([a.title, a.sub, a.album.uri], ["Sang 1", "Sanger 1", "q://album/1"]);
  assert.deepEqual(a.from, { n: 3, title: "Sang 1", uri: "q://track/1" });
  assert.deepEqual(b.from, { n: 0, title: "Sang 2", uri: "q://track/2" }, "no number from MA: the uri still starts it");
  // Two songs from one album are two places with their own keys.
  const two = chartTiles([topSong(1, 5), topSong(2, 5)], []);
  assert.notEqual(two[0].key, two[1].key);
});

test("Topplista: the places are the server's, in its order, ten at most; a broken entry is left out", () => {
  const many = Array.from({ length: 14 }, (_, i) => topAlbum(i + 1));
  assert.deepEqual(chartTiles(many, []).map((x) => x.place), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const odd = [topAlbum(1), { place: 2 } as never, { ...topAlbum(3), place: 0 }, null as never, topAlbum(4)];
  assert.deepEqual(chartTiles(odd, []).map((x) => x.place), [1, 4]);
});

test("Topplista: a record is marked as on her wall when the server says so or she just pinned it", () => {
  const wall = [{ uri: "q://album/2", artist: "A", title: "T", year: null, cover: null }];
  assert.deepEqual(chartTiles([topAlbum(1), topAlbum(2), topAlbum(3, true)], wall).map((x) => x.pinned), [false, true, true]);
});

test("Topplista: the row is redrawn only when the list itself changed", () => {
  const a = [topAlbum(1), topSong(2)];
  assert.equal(chartShape(chartTiles(a, [])), chartShape(chartTiles([topAlbum(1), topSong(2)], [])));
  assert.notEqual(chartShape(chartTiles(a, [])), chartShape(chartTiles([topSong(2), topAlbum(1)], [])));
  assert.equal(chartShape([]), "");
});

/* ── Spillelister ─────────────────────────────────────────────────── */
import { moreFromName, playlistShape, playlistShelves } from "./logic.ts";
import type { PlaylistRow, SearchAlbum } from "./api.ts";

const plAlbum = (n: number, pinned = false): SearchAlbum => ({ uri: `q://album/${n}`, artist: `Artist ${n}`, title: `Plate ${n}`, year: null, cover: null, pinned });
const plRow = (id: number, name: string, ...albums: SearchAlbum[]): PlaylistRow => ({ uri: `q://playlist/${id}`, name, items: albums });

test("Spillelister: no answer, nothing chosen, or an answer that is not a list draws no row", () => {
  assert.deepEqual(playlistShelves(null, []), []);
  assert.deepEqual(playlistShelves([], []), []);
  assert.deepEqual(playlistShelves({ nope: true } as never, []), []);
});

test("Spillelister: a row per playlist in the server's order, its albums once each; an empty or nameless row is not drawn", () => {
  const s = playlistShelves([
    plRow(1, "Rolig", plAlbum(1), plAlbum(2), plAlbum(1)),
    plRow(2, "", plAlbum(3)),
    plRow(3, "Tom"),
    plRow(4, " Dans ", plAlbum(2), { uri: "", title: "x" } as never, null as never, plAlbum(4)),
    plRow(1, "Rolig igjen", plAlbum(9)),
  ], []);
  assert.deepEqual(s.map((r) => [r.name, r.tiles.map((t) => t.album.uri)]), [
    ["Rolig", ["q://album/1", "q://album/2"]], ["Dans", ["q://album/2", "q://album/4"]],
  ]);
  // The same record on two rows has two keys, so focus finds the one she stood on.
  assert.notEqual(s[0].tiles[1].key, s[1].tiles[0].key);
});

test("Spillelister: at most 24 sleeves, and on her wall by the server's word or a pin a moment ago", () => {
  const many = plRow(1, "Mange", ...Array.from({ length: 30 }, (_, i) => plAlbum(i)));
  assert.equal(playlistShelves([many], [])[0].tiles.length, 24);
  const wall = [{ uri: "q://album/2", artist: "A", title: "T", year: null, cover: null }];
  assert.deepEqual(playlistShelves([plRow(1, "R", plAlbum(1), plAlbum(2), plAlbum(3, true))], wall)[0].tiles.map((t) => t.pinned), [false, true, true]);
});

test("Spillelister: redrawn only when a list changed, not when a pin did", () => {
  const a = playlistShelves([plRow(1, "R", plAlbum(1), plAlbum(2))], []);
  assert.equal(playlistShape(a), playlistShape(playlistShelves([plRow(1, "R", plAlbum(1, true), plAlbum(2))], [])));
  assert.notEqual(playlistShape(a), playlistShape(playlistShelves([plRow(1, "R", plAlbum(2), plAlbum(1))], [])));
  assert.notEqual(playlistShape(a), playlistShape(playlistShelves([plRow(1, "Ny", plAlbum(1), plAlbum(2))], [])));
  assert.equal(playlistShape([]), "");
});

test("Mer fra: offered for a real artist only", () => {
  assert.equal(moreFromName("Artist 1"), "Artist 1");
  for (const no of ["", "  ", "—", "[unknown]", null, undefined]) assert.equal(moreFromName(no), null, String(no));
});

test("the grid's columns are read from its computed template", () => {
  assert.equal(gridColumns("227px 227px 227px 227px 227px 227px 227px"), 7);
  assert.equal(gridColumns(" 226.8px  226.8px "), 2);
  assert.equal(gridColumns("none"), 0);
  assert.equal(gridColumns(""), 0);
});

test("Finn mer å feste is a tile only where the last row has room: never a row of its own", () => {
  assert.equal(ghostAsTile(0, 7), true, "an empty wall: the tile, beside the line that says what to do");
  assert.equal(ghostAsTile(3, 7), true);
  assert.equal(ghostAsTile(13, 7), true, "the last row has one place left");
  assert.equal(ghostAsTile(7, 7), false, "one full row");
  assert.equal(ghostAsTile(14, 7), false, "two full rows: the ghost would sit alone on a third");
  assert.equal(ghostAsTile(12, 6), false);
  assert.equal(ghostAsTile(14, 0), true, "columns unknown: as before");
});

/* ── 0.9.22: Platebutikken, Samlekort, Min topp 10 ─────────────────── */
import { binderSpread, binderTurn, cardColour, cardCount, cardViews, crateFrom, holdProgress, HOLD_MS, isNy, ownedOn, parseShopPlace, rankBack, rankMove, rankOut, rankUp, shopCrates, shopResume, spreadOf, storyLine, TAP_MS } from "./logic.ts";
import type { Card, CardAlbum, SearchAlbum as SA, WallAlbum as WA } from "./api.ts";

const sa = (id: string, artist = "Artist", title = `T${id}`): SA => ({ uri: `q://album/${id}`, artist, title, year: null, cover: null, pinned: false });
const wa = (id: string, artist = "Artist", title = `T${id}`): WA => ({ uri: `q://album/${id}`, artist, title, year: null, cover: null });

test("the shop's crates: Mer av first when open, Topplista with places, then each row by its name; none empty, a record once", () => {
  const chart = chartTiles([
    { place: 1, album: sa("1"), track: { uri: "q://track/s1", title: "Song", artist: "Artist", n: 3 } },
    { place: 2, album: sa("1"), track: { uri: "q://track/s2", title: "Other", artist: "Artist", n: 5 } },
    { place: 3, album: sa("2"), track: null },
  ], []);
  const rows = playlistShelves([{ uri: "q://pl/a", name: "Feel Good", items: [sa("3"), sa("4")] }, { uri: "q://pl/b", name: "Tom", items: [] }], []);
  const c = shopCrates(chart, rows, { name: "Sigrid", albums: [sa("9", "Sigrid")] });
  assert.deepEqual(c.map((x) => [x.id, x.name, x.kind, x.items.length]), [
    ["artist:Sigrid", "Mer av Sigrid", "artist", 1], ["topp", "Topplista", "topp", 2], ["pl:q://pl/a", "Feel Good", "liste", 2]]);
  assert.deepEqual([c[1].items[0].place, c[1].items[0].song, c[1].items[0].from?.n], [1, "Song", 3]);
  assert.equal(c[1].items[1].place, 3);
  assert.deepEqual(shopCrates([], [], null), []);
  assert.deepEqual(shopCrates([], [], { name: "X", albums: [] }), []);
  assert.equal(crateFrom({ name: "x".repeat(60) }).length, 40);
});

test("the shop remembers her crate and her place in each, and forgets what is gone", () => {
  const c = shopCrates([], playlistShelves([{ uri: "q://pl/a", name: "A", items: [sa("1"), sa("2")] }, { uri: "q://pl/b", name: "B", items: [sa("3"), sa("4")] }], []));
  assert.deepEqual(shopResume(c, parseShopPlace(JSON.stringify({ crate: "pl:q://pl/b", at: { "pl:q://pl/b": "q://album/4" } }))), { crate: 1, index: 1 });
  assert.deepEqual(shopResume(c, parseShopPlace(JSON.stringify({ crate: "gone", at: { "pl:q://pl/a": "q://album/nope" } }))), { crate: 0, index: 0 });
  assert.deepEqual(parseShopPlace("{not json"), { crate: null, at: {} });
  assert.deepEqual(shopResume([], parseShopPlace(null)), { crate: 0, index: 0 });
});

test("owning a record: the same uri, or the same artist and title in another edition", () => {
  const wall = [wa("1", "The Beatles", "Abbey Road (Remastered)")];
  assert.ok(ownedOn(wall, sa("1", "x", "y")));
  assert.ok(ownedOn(wall, sa("2", "Beatles", "Abbey Road")));
  assert.equal(ownedOn(wall, sa("3", "Beatles", "Let It Be")), null);
});

test("Ny! is a week: pinned six days ago yes, eight days ago no, nothing known no", () => {
  const now = new Date(2026, 11, 4, 12);
  const ago = (d: number) => ({ at: new Date(now.getTime() - d * 24 * 3600_000).toISOString() });
  assert.equal(isNy(ago(0), now), true);
  assert.equal(isNy(ago(6.9), now), true);
  assert.equal(isNy(ago(7.1), now), false);
  assert.equal(isNy(null, now), false);
  assert.equal(isNy({ at: "nonsense" }, now), false);
});

test("a record's story says where and when, or that it was there before", () => {
  const at = new Date(2026, 11, 4, 12).toISOString();
  assert.equal(storyLine({ at, from: "Bubblegum Pop", known: true }).text, "Funnet 4. desember i Bubblegum Pop");
  assert.equal(storyLine({ at, from: "Topplista", known: true }).text, "Funnet 4. desember på Topplista");
  assert.equal(storyLine({ at, from: "Mer av Sigrid", known: true }).text, "Funnet 4. desember i kassa med Sigrid");
  assert.equal(storyLine({ at, from: "søk", known: true }).text, "Funnet i søk");
  assert.equal(storyLine({ at, from: null, known: true }).text, "På veggen din siden 4. desember");
  // No story kept (pinned before 0.9.22): the pin's own day, so it never says "fra før" beside "Ny!".
  assert.equal(storyLine({ at, from: null, known: false }).text, "På veggen din siden 4. desember");
  assert.equal(storyLine({ at: "nonsense", from: null, known: false }).text, "På veggen din fra før");
  assert.equal(storyLine(undefined).text, "På veggen din fra før");
});

test("cards: true to her wall this second, a new artist a new card at the end, a full set only when the set is known", () => {
  const ca = (id: string, artist: string, owned = false): CardAlbum => ({ ...sa(id, artist), owned });
  const server: Card[] = [
    { nr: 1, artist: "Sigrid", at: "", owned: ["q://album/1"], set: [ca("1", "Sigrid", true), ca("2", "Sigrid"), ca("3", "Sigrid")], total: 3, have: 1, full: false },
    { nr: 2, artist: "Gone", at: "", owned: ["q://album/7"], set: [ca("7", "Gone", true)], total: 1, have: 1, full: true },
  ];
  // She took 2 home a moment ago; Gone was taken down; Astrid is new.
  const v = cardViews(server, [wa("1", "Sigrid"), wa("2", "Sigrid"), wa("5", "Astrid S")]);
  assert.deepEqual(v.map((c) => [c.nr, c.artist, c.have, c.total, c.full]), [[1, "Sigrid", 2, 3, false], [2, "Astrid S", 1, null, false]]);
  assert.deepEqual(v[0].set.map((s) => s.owned), [true, true, false], "hers first");
  assert.equal(cardCount(v[0]), "2 av 3 LP");
  assert.equal(cardCount(v[1]), "1 LP");
  const full = cardViews(server, [wa("1", "Sigrid"), wa("2", "Sigrid"), wa("3", "Sigrid")]);
  assert.equal(full[0].full, true);
  assert.equal(cardCount(full[0]), "Full samling!");
});

test("the binder: six a page, two pages open, the page turns at the edge", () => {
  assert.deepEqual(binderSpread(0, 0), { spread: 0, spreads: 1, left: [0, 0], right: [0, 0] });
  assert.deepEqual(binderSpread(15, 0), { spread: 0, spreads: 2, left: [0, 6], right: [6, 12] });
  assert.deepEqual(binderSpread(15, 1), { spread: 1, spreads: 2, left: [12, 15], right: [15, 15] });
  assert.deepEqual(binderSpread(15, 9).spread, 1);
  assert.equal(spreadOf(11), 0);
  assert.equal(spreadOf(12), 1);
  assert.equal(binderTurn(5, "right", 0, 2), 1);
  assert.equal(binderTurn(4, "right", 0, 2), null);
  assert.equal(binderTurn(5, "right", 1, 2), null);
  assert.equal(binderTurn(0, "left", 1, 2), 0);
  assert.equal(binderTurn(0, "left", 0, 2), null);
});

/** A cover as a 10×10 canvas: `n` pixels of each colour. */
const cover = (...parts: [number, [number, number, number]][]) => {
  const px: number[] = [];
  for (const [n, rgb] of parts) for (let i = 0; i < n; i++) px.push(...rgb, 255);
  return px;
};

test("a card's colour: the saturated hue wins over a larger brown or olive, grey gets the fallback, never muddy", () => {
  const brown: [number, number, number] = [110, 72, 40], olive: [number, number, number] = [110, 110, 50], blue: [number, number, number] = [40, 90, 220];
  const c = cardColour(cover([70, brown], [30, blue]), 0);
  assert.ok(c.h > 200 && c.h < 235, `blue, not brown: ${c.h}`);
  const o = cardColour(cover([80, olive], [20, [220, 30, 60]]), 0);
  assert.ok(o.h > 330 || o.h < 10, `red, not olive: ${o.h}`);
  assert.deepEqual(cardColour(cover([100, [128, 128, 128]]), 200), { h: 200, s: 62, l: 46 });
  const allBrown = cardColour(cover([100, [150, 90, 45]]), 0);
  assert.ok(allBrown.h === 36 || allBrown.h === 48 || allBrown.h < 20, `brown becomes amber: ${allBrown.h}`);
  assert.ok(allBrown.s >= 60);
});

test("Min topp 10: R puts a record in at the bottom and climbs it; ten is full; moves, out and back", () => {
  let l: string[] = [];
  for (const u of ["a", "b", "c"]) l = rankUp(l, u).list;
  assert.deepEqual(l, ["a", "b", "c"]);
  assert.deepEqual(rankUp(l, "c").list, ["a", "c", "b"]);
  assert.deepEqual(rankUp(rankUp(l, "c").list, "c").list, ["c", "a", "b"]);
  assert.deepEqual(rankUp(["c", "a"], "c").list, ["c", "a"], "number 1 stays number 1");
  const ten = "abcdefghij".split("");
  assert.deepEqual(rankUp(ten, "z"), { list: ten, full: true });
  assert.deepEqual(rankMove(["a", "b", "c"], "a", 1), ["b", "a", "c"]);
  assert.deepEqual(rankMove(["a", "b", "c"], "c", 5), ["a", "b", "c"]);
  assert.deepEqual(rankOut(["a", "b", "c"], "b"), ["a", "c"]);
  assert.deepEqual(rankBack(["a", "c"], "b", 1), ["a", "b", "c"]);
});

test("a press in the shop: a tap plays, the ring shows only once it is a hold", () => {
  assert.equal(holdProgress(0), 0);
  assert.equal(holdProgress(TAP_MS), 0);
  assert.equal(holdProgress(HOLD_MS), 1);
  assert.ok(holdProgress((TAP_MS + HOLD_MS) / 2) > 0.4);
});

import { KIND_LABEL, kindLabel, recordKind, recordLine, trackToFocus } from "./logic.ts";

test("record labels: the server's kind, else by the songs (1–3 Singel, 4–6 EP, 7+ LP), else none", () => {
  const t = (n: number) => Array.from({ length: n }, (_, i) => ({ n: i + 1, title: `S${i}`, uri: null }));
  assert.deepEqual(Object.values(KIND_LABEL), ["Singel", "EP", "LP", "Samling"]);
  assert.equal(recordKind({ kind: "samling", tracks: t(19) }), "samling", "the server's word wins");
  assert.deepEqual([1, 3, 4, 6, 7, 19].map((n) => recordKind({ tracks: t(n) })), ["single", "single", "ep", "ep", "lp", "lp"]);
  assert.equal(recordKind({}), null);
  assert.equal(recordKind({ kind: null, tracks: [] }), null);
  assert.equal(kindLabel({ kind: "ep" }), "EP");
  assert.equal(kindLabel({}), null);
  assert.equal(recordLine({ kind: "lp", year: 2016, tracks: t(19) }), "LP · 2016 · 19 sanger");
  assert.equal(recordLine({ year: null, tracks: t(1) }), "Singel · 1 sang");
  assert.equal(recordLine({ year: 2020 }), "Album · 2020", "nothing known: the old word, no guess");
});

test("a record's page opens on the playing song when it is this record's, else on Spill hele platen", () => {
  const np = (uri: string | null, track: number | null, state = "playing") => ({ state, uri, track });
  assert.equal(trackToFocus("q://a", np("q://a", 5), [1, 2, 3, 4, 5]), 5);
  assert.equal(trackToFocus("q://a", np("q://b", 5), [1, 2, 3, 4, 5]), null, "another record plays");
  assert.equal(trackToFocus("q://a", np("q://a", 5, "idle"), [1, 2, 3, 4, 5]), null);
  assert.equal(trackToFocus("q://a", np("q://a", null), [1, 2]), null, "a station or a story has no song number");
  assert.equal(trackToFocus("q://a", np("q://a", 9), [1, 2]), null, "a numeral the page does not have");
});

test("cards: her singles and EPs are extras, apart from the set and not counted", () => {
  const ca = (id: string, artist: string, owned = false): CardAlbum => ({ ...sa(id, artist), owned, kind: "lp" });
  const server: Card[] = [{ nr: 1, artist: "Sigrid", at: "", owned: ["q://album/1"], set: [ca("1", "Sigrid", true), ca("2", "Sigrid")], total: 2, have: 1, full: false }];
  const single = { ...wa("9", "Sigrid", "A Song"), kind: "single" as const };
  const byCount = { ...wa("8", "Sigrid", "Two Songs"), tracks: [{ n: 1, title: "a", uri: null }, { n: 2, title: "b", uri: null }] };
  const v = cardViews(server, [{ ...wa("1", "Sigrid"), kind: "lp" }, single, byCount]);
  assert.deepEqual(v[0].extras.map((x) => [x.uri, x.kind]), [["q://album/9", "single"], ["q://album/8", "single"]]);
  assert.deepEqual(v[0].set.map((x) => x.uri), ["q://album/1", "q://album/2"]);
  assert.equal(v[0].have, 1);
  assert.equal(cardCount(v[0]), "1 av 2 LP");
  // Only a single by an artist: a card all the same, with nothing in its set yet.
  const only = cardViews([], [single]);
  assert.deepEqual([only[0].set.length, only[0].extras.length, cardCount(only[0])], [0, 1, "0 LP"]);
});

test("the starter pack: Enter chooses up to three, again unchooses, a fourth is a gentle no", async () => {
  const { pickToggle } = await import("./logic.ts");
  assert.deepEqual(pickToggle([], "a", 3), ["a"]);
  assert.deepEqual(pickToggle(["a", "b"], "c", 3), ["a", "b", "c"]);
  assert.equal(pickToggle(["a", "b", "c"], "d", 3), null);
  assert.deepEqual(pickToggle(["a", "b", "c"], "b", 3), ["a", "c"], "unchoosing makes room");
});

test("the starter pack's grid: arrows stop at the edges, down from the last row leaves for the buttons", async () => {
  const { starterGridMove } = await import("./logic.ts");
  // 10 sleeves, 6 wide: row 0 is 0..5, row 1 is 6..9.
  assert.equal(starterGridMove(0, 10, 6, "left"), 0);
  assert.equal(starterGridMove(5, 10, 6, "right"), 5);
  assert.equal(starterGridMove(9, 10, 6, "right"), 9);
  assert.equal(starterGridMove(2, 10, 6, "down"), 8);
  assert.equal(starterGridMove(5, 10, 6, "down"), 9, "above the short row's gap: its last sleeve");
  assert.equal(starterGridMove(8, 10, 6, "down"), null);
  assert.equal(starterGridMove(8, 10, 6, "up"), 2);
  assert.equal(starterGridMove(1, 10, 6, "up"), 1);
});

test("the shop's playlists come under their headings, the most used first in each; unshelved last", async () => {
  const { shopCrates, playlistShelves, crateHasNew } = await import("./logic.ts");
  const sa = (id: string) => ({ uri: `q://album/${id}`, title: `T${id}`, artist: "A", cover: null, pinned: false, year: null, kind: null } as never);
  const row = (id: string, group: string | null) => ({ uri: `q://pl/${id}`, name: id, items: [sa(id)], group });
  const shelves = playlistShelves([row("a", null), row("b", "Nytt"), row("c", "Norsk"), row("d", "Nytt"), row("e", "Norsk")], []);
  const ids = (use: Record<string, number> = {}) => shopCrates([], shelves, null, use).map((c) => c.id.slice(-1)).join("");
  assert.equal(ids(), "bdcea", "headings where first used, unshelved last, the parent's order inside");
  assert.equal(ids({ "pl:q://pl/d": 3, "pl:q://pl/e": 1 }), "dbeca", "most used first under each heading");
  const plain = playlistShelves([row("x", null), row("y", null)], []);
  assert.deepEqual(shopCrates([], plain, null, { "pl:q://pl/y": 5 }).map((c) => c.id), ["pl:q://pl/y", "pl:q://pl/x"], "without headings, the most used first");
  const items = shopCrates([], plain, null)[0].items;
  assert.equal(crateHasNew(items, undefined), false, "never looked: nothing is new yet");
  assert.equal(crateHasNew(items, ["q://album/x"]), false);
  assert.equal(crateHasNew(items, []), true, "a record she has not seen");
});

import { oneAtATime } from "./logic.ts";

test("a poller skips its tick while the last request still waits, and asks again once it is answered or failed", async () => {
  let calls = 0;
  let answer!: () => void;
  const tick = oneAtATime(() => { calls++; return new Promise<void>((r) => { answer = r; }); });
  const first = tick();
  await tick();
  await tick();
  assert.equal(calls, 1, "no second request while the first is unanswered");
  answer();
  await first;
  void tick();
  assert.equal(calls, 2);
  const failing = oneAtATime(async () => { calls++; throw new Error("timeout"); });
  await assert.rejects(failing());
  await assert.rejects(failing());
  assert.equal(calls, 4, "a failed request does not leave the poller stuck");
});

/* ── what is playing, onto her wall ───────────────────────────────────── */
import { hangable } from "./logic.ts";

test("the playing record can hang: not on the wall yet, a record, and the server says yes", () => {
  const wall = [{ uri: "r", artist: "A", title: "T", year: null, cover: null }];
  const np = { ...IDLE, state: "playing" as const, uri: "other", title: "Song", track: 3, album: { title: "B", artist: "C" }, mayHang: true as const };
  assert.equal(hangable(wall, np), true);
  assert.equal(hangable(wall, { ...np, uri: "r" }), false, "it hangs there already");
  assert.equal(hangable(wall, { ...np, mayHang: undefined }), false, "the server would refuse it: no button that does nothing");
  assert.equal(hangable(wall, { ...np, album: undefined }), false, "a station");
  assert.equal(hangable(wall, { ...np, state: "idle" }), false);
});

/* ── the way back ─────────────────────────────────────────────────────── */
import { wayBack, type WayState } from "./logic.ts";

test("the way back says where Esc leads, everywhere but on the wall itself", () => {
  const wall: WayState = { none: false, chat: false, spill: null, arcade: false, first: false, sheet: null, shop: null, verden: null, synge: false, search: null, tema: false, resting: false };
  const to = (s: Partial<WayState>) => wayBack({ ...wall, ...s })?.to ?? null;
  assert.equal(to({}), null);
  for (const s of [{ sheet: "page" }, { search: "search" }, { tema: true }, { synge: true }, { synthen: true }, { arcade: true }, { spill: "hub" }, { shop: "shop" }, { shop: "cards" }, { verden: "globe" }, { chat: true }, { first: true }] as Partial<WayState>[]) {
    assert.equal(to(s), "Veggen", JSON.stringify(s));
  }
  assert.equal(to({ sheet: "page", shop: "shop" }), "Butikken");
  assert.equal(to({ sheet: "page", shop: "cards" }), "Kortene");
  assert.equal(to({ shop: "card" }), "Kortene");
  assert.equal(to({ sheet: "page", verden: "records" }), "Verden");
  assert.equal(to({ verden: "records" }), "Kloden");
  assert.deepEqual((["globe", "part", "list", "round"] as const).map((verden) => to({ verden })), ["Veggen", "Kloden", "Platene", "Nivåene"]);
  assert.equal(to({ search: "artist" }), "Søket");
  assert.equal(to({ sheet: "named" }), "Plata");
  assert.deepEqual([to({ spill: "levels" }), to({ spill: "play" }), to({ spill: "week" }), to({ spill: "done" })], ["Spillene", "Trinnene", "Spillene", "Spillene"]);
  assert.deepEqual(wayBack({ ...wall, resting: true }), { to: "Veggen", faint: true });
  assert.equal(to({ none: true, resting: true }), null, "a dark screen, or the morning's own two keys");
});

/* ── Space ────────────────────────────────────────────────────────────── */
import { spaceDoes } from "./logic.ts";

test("Space pauses and plays on everywhere, types in a field, and does nothing with nothing on", () => {
  const s = { typing: false, own: false, resting: false, on: true };
  assert.equal(spaceDoes(s), "toggle");
  assert.equal(spaceDoes({ ...s, typing: true }), "type");
  assert.equal(spaceDoes({ ...s, on: false }), "nothing");
  assert.equal(spaceDoes({ ...s, resting: true }), "quiet", "the listening scene stays");
  assert.equal(spaceDoes({ ...s, resting: true, on: false }), "wake", "nothing to pause: it wakes the wall, as any key");
  assert.equal(spaceDoes({ ...s, own: true }), "own", "the morning scene: Space snoozes");
  assert.equal(repeatAllowed(" ", false), false, "held down it acts once");
  assert.equal(repeatAllowed(" ", true), true, "held in a text field it types");
});

import { isLive } from "./logic.ts";
test("a record that was just started has no length yet, and is not called live", () => {
  assert.equal(isLive({ uri: "library://radio/4", duration: null }), true);
  assert.equal(isLive({ uri: "qobuz://album/1", duration: null }), false);
  assert.equal(isLive({ uri: "qobuz://album/1", duration: 165 }), false);
  assert.equal(isLive({ uri: "library://track/9", duration: null }), false);
  assert.equal(isLive({ uri: null, duration: null }), true);
});
