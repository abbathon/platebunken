/**
 * Her school plan in the store (ukeplan.ts): a new plan replaces the days it covers, keeps the
 * rest, and forgets what is long past.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { createProfile } from "./profiles.ts";
import { saveUkeplan, storedUkeplan } from "./ukeplan.ts";
import type { Ukeplan } from "../ukeplan/parse.ts";

const SIS = "child_b";
const fresh = () => {
  const db = openStore(":memory:");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
};
const day = (date: string, week: number, title = "Norsk") => ({ date, week, ends: "13:00", lessons: [{ start: "08:30", end: "13:00", title, parts: [title], pause: false }] });
const plan = (weeks: number[], days: ReturnType<typeof day>[], extra: Partial<Ukeplan> = {}): Ukeplan => ({
  weeks, days, homework: [], reading: [], topics: [], goals: [], messages: [], ...extra,
});

test("nothing stored is null, and a saved plan comes back", () => {
  const db = fresh();
  assert.equal(storedUkeplan(db, SIS), null);
  saveUkeplan(db, SIS, plan([49], [day("2026-11-30", 49)]), new Date(2026, 10, 30));
  assert.deepEqual(storedUkeplan(db, SIS)!.days.map((d) => d.date), ["2026-11-30"]);
});

test("a new plan replaces the weeks it covers and keeps the others; long-past days are dropped", () => {
  const db = fresh();
  saveUkeplan(db, SIS, plan([45, 46], [day("2026-11-02", 45), day("2026-11-09", 46)], {
    homework: [{ week: 46, due: "2026-11-10", weekly: false, text: "Gammel lekse", optional: null }],
    messages: [{ text: "Turdag", event: { date: "2026-11-11", time: null, title: "Turdag" } }],
  }), new Date(2026, 10, 2));
  saveUkeplan(db, SIS, plan([46, 47], [day("2026-11-09", 46, "Engelsk"), day("2026-11-16", 47)], {
    homework: [{ week: 47, due: "2026-11-17", weekly: false, text: "Ny lekse", optional: null }],
    messages: [{ text: "Juleavslutning", event: { date: "2026-12-15", time: "17:00", title: "Juleavslutning" } }],
  }), new Date(2026, 10, 30));
  const s = storedUkeplan(db, SIS)!;
  // 45 is more than three weeks before the upload, so it is gone; 46 is the new plan's.
  assert.deepEqual(s.days.map((d) => [d.date, d.lessons[0].title]), [["2026-11-09", "Engelsk"], ["2026-11-16", "Norsk"]]);
  assert.deepEqual(s.homework.map((h) => h.text), ["Ny lekse"], "week 46's homework went with week 46");
  // Events are kept from both plans until they have happened.
  assert.deepEqual(s.events.map((e) => e.title), ["Juleavslutning"]);
  assert.deepEqual(s.weeks, [46, 47]);
});
