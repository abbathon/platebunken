import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { createProfile } from "./profiles.ts";
import { saveUkeplan } from "./ukeplan.ts";
import { planFor, readSkoleplan, saveSkoleplan, skoleplan, skoleplanStatus } from "./skoleplan.ts";

const SIS = "kid_b";
const store = () => { const db = openStore(":memory:"); createProfile(db, { id: SIS, label: "Kid B", gate: "open-with-review", text: true, search: true }); return db; };
const at = (d: number, h = 7) => new Date(2027, 0, d, h);
const L = (from: string, to: string, subject: string) => ({ from, to, subject });
const DAY = (date: string, more: object = {}) => ({ date, from: "08:30", to: "13:10", lessons: [L("08:30", "09:30", "Norsk"), L("09:45", "13:10", "Matematikk")], source: "timetable", ...more });
const send = (days: unknown[], updated = "2027-01-03T05:00:00+00:00") => JSON.stringify({ v: 1, updated, days });
const read = (days: unknown[], updated?: string) => readSkoleplan(send(days, updated))!;

test("a day is read: a gap is a break, two of the same in a row are one, the long name is short, the week is ISO's", () => {
  const p = read([DAY("2027-01-04", { lessons: [
    L("10:00", "10:45", "Kristendom, religion, livssyn og etikk (KRLE)"), L("08:30", "09:15", "Norsk"), L("09:15", "10:00", "Norsk"), L("11:15", "13:10", "Norsk/Matematikk"),
  ] })]);
  const [d] = p.days;
  assert.deepEqual(d.lessons.map((l) => [l.start, l.end, l.title, l.pause]), [
    ["08:30", "10:00", "Norsk", false], ["10:00", "10:45", "KRLE", false], ["10:45", "11:15", "Pause", true], ["11:15", "13:10", "Norsk/Matematikk", false],
  ]);
  assert.deepEqual([d.week, d.ends, d.source], [1, "13:10", "timetable"]);
  assert.equal(p.updatedAt, "2027-01-03T05:00:00.000Z");
  assert.deepEqual(read([DAY("2027-01-01"), DAY("2026-12-31"), DAY("2027-12-31")]).days.map((x) => x.week), [53, 53, 52]);
});

test("not known is left out: an empty day, and gym, trip and a day off that only the timetable says", () => {
  assert.deepEqual(read([DAY("2027-01-04", { lessons: [] }), DAY("2027-01-05", { source: "plan", lessons: [] })]).days, []);
  const [t] = read([DAY("2027-01-04", { gym: true, trip: true, off: "Plandag" })]).days;
  assert.ok(!("gym" in t) && !("trip" in t) && !("off" in t) && t.lessons.length === 3);
  const [p, off] = read([DAY("2027-01-04", { source: "plan", gym: true, trip: false }), { date: "2027-01-05", source: "plan", off: "Plandag", lessons: [] }]).days;
  assert.deepEqual([p.gym, p.trip], [true, false]);
  assert.deepEqual([off.off, off.lessons, off.ends], ["Plandag", [], null]);
});

test("what is not a plan is refused, and a broken day does not cost the others", () => {
  for (const bad of ["", "{", "null", "[]", '{"v":2,"updated":"2027-01-03T05:00:00Z","days":[]}', '{"v":1,"days":[]}', '{"v":1,"updated":"2027-01-03T05:00:00","days":[]}', send([], "i går"), " ".repeat(70_000)]) assert.equal(readSkoleplan(bad), null, bad.slice(0, 40));
  const p = read([null, 7, DAY("2027-02-31"), DAY("mandag"), DAY("2027-01-05", { lessons: "x" }), DAY("2027-01-06", { lessons: [null, L("9", "10:00", "X"), L("10:00", "09:00", "Y"), L("08:30", "09:15", "Norsk")] }), DAY("2027-01-04")]);
  assert.deepEqual(p.days.map((d) => [d.date, d.lessons.length]), [["2027-01-04", 3], ["2027-01-06", 1]]);
});

test("the list replaces the old one; days that have been stay for the week view, for a week", () => {
  const db = store();
  saveSkoleplan(db, SIS, read([DAY("2027-01-04"), DAY("2027-01-05"), DAY("2027-01-06")]), at(4));
  saveSkoleplan(db, SIS, read([DAY("2027-01-06", { source: "plan", gym: true })]), at(6));
  assert.deepEqual(skoleplan(db, SIS)!.days.map((d) => [d.date, d.source]), [["2027-01-04", "timetable"], ["2027-01-05", "timetable"], ["2027-01-06", "plan"]]);
  saveSkoleplan(db, SIS, read([DAY("2027-01-13")]), at(12));
  assert.deepEqual(skoleplan(db, SIS)!.days.map((d) => d.date), ["2027-01-05", "2027-01-06", "2027-01-13"]);
  saveSkoleplan(db, SIS, read([DAY("2027-01-14")]), at(12));
  assert.ok(!skoleplan(db, SIS)!.days.some((d) => d.date === "2027-01-13"), "a coming day no longer sent is gone");
  saveSkoleplan(db, SIS, null, at(12));
  assert.equal(skoleplan(db, SIS), null);
  assert.equal(planFor(db, SIS, at(12)), null);
});

test("a plan nobody has read anew for two weeks is not shown, and the parent is told", () => {
  const db = store();
  saveSkoleplan(db, SIS, read([DAY("2027-01-04"), DAY("2027-01-25", { source: "plan" })]), at(4));
  assert.deepEqual(skoleplanStatus(db, SIS, at(16)), { updatedAt: "2027-01-03T05:00:00.000Z", to: "2027-01-25", planTo: "2027-01-25", old: false });
  assert.equal(planFor(db, SIS, at(16))!.days.length, 2);
  assert.equal(skoleplanStatus(db, SIS, at(18))!.old, true);
  assert.equal(planFor(db, SIS, at(18)), null);
});

test("beside an uploaded PDF: its lessons and homework stand, the school's plan adds gym and days off, the timetable nothing", () => {
  const db = store();
  const mine = (date: string, title: string) => ({ date, week: 1, ends: "13:00", lessons: [{ start: "08:30", end: "13:00", title, parts: [title], pause: false }] });
  saveUkeplan(db, SIS, { weeks: [1], days: [mine("2027-01-04", "Tema"), mine("2027-01-05", "Plandag")], homework: [{ week: 1, due: null, weekly: true, text: "Les", optional: null }], reading: [], topics: [], goals: [], messages: [] }, at(3));
  saveSkoleplan(db, SIS, read([DAY("2027-01-04", { source: "plan", gym: true }), { date: "2027-01-05", source: "plan", off: "Plandag", lessons: [] }, DAY("2027-01-06"), DAY("2027-01-11")]), at(3));
  const p = planFor(db, SIS, at(4))!;
  assert.deepEqual(p.days.map((d) => [d.date, d.lessons[0]?.title, d.gym, d.off]), [
    ["2027-01-04", "Tema", true, undefined], ["2027-01-05", undefined, undefined, "Plandag"], ["2027-01-11", "Norsk", undefined, undefined],
  ]);
  assert.deepEqual([p.weeks, p.homework.length], [[1, 2], 1]);
});
