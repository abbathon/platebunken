/**
 * Reading an ukeplan by position (parse.ts), on a made-up plan laid out the way the real ones
 * are: weekdays across, times down, a break row with two times, Skoleslutt, a homework table,
 * the topics and the messages. No real plan is committed (one names a school and a class).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { TextItem } from "./pdftext.ts";
import { eventIn, parseUkeplan } from "./parse.ts";

/** One run of text, its width as a font of half-em glyphs would give it. */
const t = (page: number, x: number, y: number, text: string, size = 12, bold = true): TextItem =>
  ({ page, x, y, w: text.length * size * 0.5, size, bold, text });

const COLS = [140, 220, 300];
function weekPage(page: number, week: number, dates: string[], cells: string[][][], ends: string[], lekser: [string, string][]): TextItem[] {
  const it: TextItem[] = [t(page, 260, 90, `Uke ${week}`, 24), t(page, 80, 116, "Tid:", 14)];
  ["Mandag", "Tirsdag", "Onsdag"].forEach((d, i) => { it.push(t(page, COLS[i], 118, d, 16)); it.push(t(page, COLS[i] + 8, 139, dates[i], 16)); });
  // Rows: 08.30 · 09:30/09:45 (a break, two times) · 10.00 · 12.30.
  const rows: [string[], number][] = [[["08.30"], 160], [["09:30", "09:45"], 206], [["10.00"], 245], [["12.30"], 290]];
  rows.forEach(([labels, y], r) => {
    labels.forEach((l, k) => it.push(t(page, 76, y + k * 18, l, 14)));
    cells[r].forEach((cell, c) => cell.forEach((line, k) => it.push(t(page, COLS[c], y - 2 + k * 15, line))));
  });
  it.push(t(page, 69, 340, "Skoleslutt", 10));
  ends.forEach((e, c) => it.push(t(page, COLS[c] + 6, 341, e, 11)));
  it.push(t(page, 250, 420, `Lekser uke ${week}`, 18));
  it.push(t(page, 100, 440, "Les litt hver dag.", 13));
  lekser.forEach(([label, text], i) => {
    it.push(t(page, 87, 470 + i * 32, label, 14));
    it.push(t(page, 190, 468 + i * 32, text, 12, false));
  });
  return it;
}

const PLAN: TextItem[] = [
  t(0, 270, 157, "Temaer", 20),
  t(0, 77, 180, "Norsk", 16), t(0, 246, 180, "Tema: Vinter", 16, false),
  t(0, 77, 202, "Matematikk", 16), t(0, 246, 202, "Dobling og halvering", 16, false), t(0, 246, 222, "Tid", 16, false),
  t(0, 267, 300, "Beskjeder", 18),
  t(0, 95, 322, "•", 14, false), t(0, 113, 322, "Husk innesko på skolen.", 14, false),
  t(0, 95, 342, "•", 14, false), t(0, 113, 342, "Turdag mandag 7. desember. Husk mat og", 14, false), t(0, 113, 360, "sitteunderlag.", 14, false),
  t(0, 95, 380, "•", 14, false), t(0, 113, 380, "Husk juleavslutning tirsdag 15. desember klokken 17.00", 14, false),
  ...weekPage(1, 49, ["30.11", "01.12", "02.12"], [
    [["Lesekvart", "Norsk"], ["Lesekvart", "Norsk"], ["Lesekvart", "Matematikk"]],
    [["Lillefri", "Frukt"], ["Lillefri", "Frukt"], ["Lillefii", "Frukt"]],
    [["Kunst og", "håndverk"], ["Engelsk"], ["Lucia-", "forestilling"]],
    [["Kunst og", "håndverk"], ["Tema"], ["God helg"]],
  ], ["13.00", "13.00", "12.55"], [["Til tirsdag", "Les side 120 tre ganger. Valgfritt: Les side 121."], ["Ukelekse", "Gjør mattearket."]]),
];

const NOW = new Date(2026, 10, 30);

test("the timetable: a lesson per cell, both halves of a break row, and the day's end", () => {
  const p = parseUkeplan(PLAN, NOW)!;
  assert.deepEqual(p.weeks, [49]);
  assert.deepEqual(p.days.map((d) => [d.date, d.ends]), [["2026-11-30", "13:00"], ["2026-12-01", "13:00"], ["2026-12-02", "12:55"]]);
  const mon = p.days[0].lessons.map((l) => [l.start, l.end, l.title, l.pause]);
  assert.deepEqual(mon, [
    ["08:30", "09:30", "Lesekvart · Norsk", false],
    ["09:30", "09:45", "Lillefri", true],
    ["09:45", "10:00", "Frukt", true],
    // Two rows of the same subject are one lesson, and it runs to Skoleslutt.
    ["10:00", "13:00", "Kunst og håndverk", false],
  ]);
  const wed = p.days[2].lessons;
  assert.equal(wed[1].title, "Lillefii", "the plan's own spelling is kept");
  assert.equal(wed[1].pause, true, "and it is still a break");
  assert.equal(wed[3].title, "Luciaforestilling", "a word broken over two lines is joined");
  assert.deepEqual([wed.at(-1)!.start, wed.at(-1)!.end, wed.at(-1)!.title], ["12:30", "12:55", "God helg"]);
});

test("homework is due on the day its row names, with the optional part apart", () => {
  const p = parseUkeplan(PLAN, NOW)!;
  assert.deepEqual(p.homework, [
    { week: 49, due: "2026-12-01", weekly: false, text: "Les side 120 tre ganger.", optional: "Les side 121." },
    { week: 49, due: null, weekly: true, text: "Gjør mattearket.", optional: null },
  ]);
  assert.deepEqual(p.reading, ["Les litt hver dag."]);
});

test("topics keep a wrapped line with its subject; messages become events where they name a day", () => {
  const p = parseUkeplan(PLAN, NOW)!;
  assert.deepEqual(p.topics, [{ subject: "Norsk", text: "Tema: Vinter" }, { subject: "Matematikk", text: "Dobling og halvering · Tid" }]);
  assert.deepEqual(p.messages.map((m) => m.text), [
    "Husk innesko på skolen.",
    "Turdag mandag 7. desember. Husk mat og sitteunderlag.",
    "Husk juleavslutning tirsdag 15. desember klokken 17.00",
  ]);
  assert.deepEqual(p.messages.map((m) => m.event), [
    null,
    { date: "2026-12-07", time: null, title: "Turdag" },
    { date: "2026-12-15", time: "17:00", title: "Juleavslutning" },
  ]);
});

test("a date is read in the year nearest now, across New Year", () => {
  assert.equal(eventIn("Skolestart mandag 4. januar", new Date(2026, 11, 20))!.date, "2027-01-04");
  assert.equal(eventIn("Kl. 9 tirsdag 15. desember kl 9.30", new Date(2027, 0, 2))!.date, "2026-12-15");
});

test("a document with no timetable is no plan", () => {
  assert.equal(parseUkeplan([t(0, 50, 50, "Bare tekst")], NOW), null);
  assert.equal(parseUkeplan([], NOW), null);
});
