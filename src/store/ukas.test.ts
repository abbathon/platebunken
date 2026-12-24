/** The week's practice (ukas.ts): the plan proposes, the parent confirms, and only then is there anything. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { createProfile } from "./profiles.ts";
import { saveUkeplan } from "./ukeplan.ts";
import { confirmWeek, mondayOf, ukasNow, weekNumber, weeksToConfirm } from "./ukas.ts";
import type { Ukeplan } from "../ukeplan/parse.ts";

const SIS = "child_b";
const fresh = () => {
  const db = openStore(":memory:");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
};
/** Two weeks of school, from Monday 4 January 2027 (week 1). */
const PLAN: Ukeplan = {
  weeks: [1, 2],
  days: [["2027-01-04", 1], ["2027-01-08", 1], ["2027-01-11", 2]].map(([date, week]) => ({ date: date as string, week: week as number, ends: "13:00", lessons: [] })),
  homework: [
    { week: 1, due: null, weekly: true, text: "Øv på 7-gangen. Øveord: hjul, hjem, hjerte.", optional: null },
    { week: 2, due: null, weekly: true, text: "Øv på 8-gangen", optional: null },
  ],
  reading: [], topics: [], goals: [], messages: [],
};
const wed = new Date(2027, 0, 6, 15);

test("a plan alone puts nothing on her wall; the parent's word does, for that week only", () => {
  const db = fresh();
  saveUkeplan(db, SIS, PLAN, new Date(2027, 0, 3));
  assert.equal(ukasNow(db, SIS, wed), null, "proposed, not confirmed");
  const [first, second, ...more] = weeksToConfirm(db, SIS, wed);
  assert.equal(more.length, 0);
  assert.deepEqual([first.monday, first.week, first.planned, first.confirmed], ["2027-01-04", 1, true, null]);
  assert.deepEqual(first.proposal, { tables: [7], words: ["hjul", "hjem", "hjerte"], lines: ["Øv på 7-gangen. Øveord: hjul, hjem, hjerte."] });
  assert.deepEqual(second.proposal.tables, [8]);

  assert.deepEqual(confirmWeek(db, SIS, { monday: first.monday, tables: [7, 2, 7], words: ["hjul", " hjem ", "Hjul", "hjerte", ""] }, wed), { ok: true });
  assert.deepEqual(ukasNow(db, SIS, wed), { week: 1, tables: [2, 7], words: ["hjul", "hjem", "hjerte"] });
  assert.deepEqual(ukasNow(db, SIS, new Date(2027, 0, 10, 23)), { week: 1, tables: [2, 7], words: ["hjul", "hjem", "hjerte"] }, "to the end of Sunday");
  assert.equal(ukasNow(db, SIS, new Date(2027, 0, 11, 0, 1)), null, "the next week waits for its own yes");
  assert.equal(weeksToConfirm(db, SIS, wed)[0].confirmed?.words.length, 3);
});

test("a new plan does not touch what the parent confirmed, and an empty week is taken away", () => {
  const db = fresh();
  confirmWeek(db, SIS, { monday: "2027-01-04", tables: [5], words: [] }, wed);
  saveUkeplan(db, SIS, PLAN, wed);
  assert.deepEqual(ukasNow(db, SIS, wed)?.tables, [5]);
  assert.deepEqual(confirmWeek(db, SIS, { monday: "2027-01-04", tables: [], words: [" "] }, wed), { ok: true });
  assert.equal(ukasNow(db, SIS, wed), null);
  assert.equal(weeksToConfirm(db, SIS, wed)[0].confirmed, null);
});

test("no plan: the parent can still write the week in; the next one is offered from Friday", () => {
  const db = fresh();
  assert.deepEqual(weeksToConfirm(db, SIS, wed).map((w) => [w.monday, w.planned, w.proposal.lines.length]), [["2027-01-04", false, 0]]);
  assert.deepEqual(weeksToConfirm(db, SIS, new Date(2027, 0, 8, 17)).map((w) => w.week), [1, 2]);
  assert.deepEqual(weeksToConfirm(db, SIS, new Date(2027, 0, 10, 17)).map((w) => w.week), [1, 2], "Sunday is still the old week");
});

test("what is not a table or a word is refused with a reason, and nothing is saved", () => {
  const db = fresh();
  const no = (w: object) => {
    const r = confirmWeek(db, SIS, { monday: "2027-01-04", tables: [], words: [], ...w }, wed);
    assert.equal(r.ok, false);
    return r.ok ? "" : r.error;
  };
  assert.match(no({ monday: "2026-12-28" }), /denne uka/);
  assert.match(no({ tables: [11] }), /1 til 10/);
  assert.match(no({ tables: "7" }), /1 til 10/);
  assert.match(no({ words: ["katt hatt natt matt"] }), /ikke ett ord/);
  assert.match(no({ words: ["<b>katt</b>"] }), /ikke ett ord/);
  assert.match(no({ words: Array.from({ length: 21 }, (_, i) => `ord${"abcdefghijklmnopqrstuvwxyz"[i]}`) }), /Høyst 20/);
  assert.equal(ukasNow(db, SIS, wed), null);
});

test("weeks over New Year keep their own numbers", () => {
  assert.equal(mondayOf(new Date(2027, 0, 3)), "2026-12-28");
  assert.deepEqual(["2026-12-21", "2026-12-28", "2027-01-04", "2027-12-27", "2028-01-03"].map(weekNumber), [52, 53, 1, 52, 1]);
});
