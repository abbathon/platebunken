/** Perlekoden's shelf (perler.ts): what is kept, how many, and that the page is never believed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { freshStart } from "./onboarding.ts";
import { createProfile, profileSettings, setProfileSettings } from "./profiles.ts";
import { beadColours, keepPattern, MAX_PATTERNS, patterns, PERLER_KEY, putBack, removePattern, setBeadColours } from "./perler.ts";
import { START_COLOURS } from "./perleprogram.ts";

const SIS = "child_b";
const LINES = [{ w: "gjenta", d: 0, n: 7 }, { w: "legg", d: 1, n: 1, c: "rosa" }, { w: "legg", d: 1, n: 1, c: "hvit" }];
const fresh = () => {
  const db = openStore(":memory:");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
};

test("a program is kept with a number for a name, changed in its place, and given a name", () => {
  const db = fresh();
  assert.deepEqual(patterns(db, SIS), []);
  assert.deepEqual(keepPattern(db, SIS, { lines: LINES }), { ok: true, id: 1 });
  assert.deepEqual(keepPattern(db, SIS, { lines: [{ w: "rad", d: 0 }] }), { ok: true, id: 2 });
  assert.deepEqual(patterns(db, SIS), [{ id: 1, name: "Mønster 1", lines: LINES }, { id: 2, name: "Mønster 2", lines: [{ w: "rad", d: 0 }] }]);
  assert.deepEqual(keepPattern(db, SIS, { id: 1, lines: LINES.slice(0, 2) }), { ok: true, id: 1 });
  assert.deepEqual(keepPattern(db, SIS, { id: 1, name: " Stripete  kjole " }), { ok: true, id: 1 });
  assert.deepEqual(patterns(db, SIS)[0], { id: 1, name: "Stripete kjole", lines: LINES.slice(0, 2) });
});

test("what is not a program, a name or one of hers changes nothing", () => {
  const db = fresh();
  keepPattern(db, SIS, { lines: LINES });
  const was = profileSettings(db, SIS)[PERLER_KEY];
  for (const [p, error] of [
    [{}, "program"], [{ lines: [] }, "program"], [{ lines: "x" }, "program"], [{ lines: [{ w: "legg", d: 0, n: 99, c: "rosa" }] }, "program"],
    [{ lines: Array.from({ length: 41 }, () => ({ w: "rad", d: 0 })) }, "program"],
    [{ lines: LINES, name: "<img>" }, "name"], [{ id: 1, name: "" }, "name"], [{ id: 9, lines: LINES }, "unknown"], [{ id: "1", lines: LINES }, "unknown"], [{ id: null, lines: LINES }, "unknown"],
  ] as const) assert.deepEqual(keepPattern(db, SIS, p), { ok: false, error }, JSON.stringify(p).slice(0, 60));
  assert.equal(removePattern(db, SIS, 9), false);
  assert.equal(removePattern(db, SIS, "1"), false);
  assert.equal(putBack(db, SIS), null);
  assert.deepEqual(profileSettings(db, SIS)[PERLER_KEY], was);
});

test("one taken off comes back to its own place, once, and its number is never used again", () => {
  const db = fresh();
  for (let k = 0; k < 3; k++) keepPattern(db, SIS, { lines: LINES });
  assert.ok(removePattern(db, SIS, 2));
  assert.deepEqual(patterns(db, SIS).map((p) => p.id), [1, 3]);
  assert.equal(putBack(db, SIS), 2);
  assert.deepEqual(patterns(db, SIS).map((p) => p.id), [1, 2, 3]);
  assert.equal(putBack(db, SIS), null);
  removePattern(db, SIS, 3);
  assert.deepEqual(keepPattern(db, SIS, { lines: LINES }), { ok: true, id: 4 });
});

test("the shelf has room for so many, and one that is there can still be changed", () => {
  const db = fresh();
  for (let k = 0; k < MAX_PATTERNS; k++) assert.ok(keepPattern(db, SIS, { lines: LINES }).ok);
  assert.deepEqual(keepPattern(db, SIS, { lines: LINES }), { ok: false, error: "full" });
  assert.ok(keepPattern(db, SIS, { id: 7, name: "Sjakk" }).ok);
  removePattern(db, SIS, 1);
  assert.ok(keepPattern(db, SIS, { lines: LINES }).ok);
  assert.equal(putBack(db, SIS), null, "its place was taken");
  assert.equal(patterns(db, SIS).length, MAX_PATTERNS);
});

test("what is stored is judged when it is read, and what this version cannot read is not thrown away", () => {
  const db = fresh(), newer = { id: 5, name: "Mønster 5", lines: [{ w: "hjerte", d: 0 }] };
  setProfileSettings(db, SIS, { [PERLER_KEY]: { next: 6, items: [{ id: 1, name: "Mønster 1", lines: LINES }, newer], gone: "x" } });
  assert.deepEqual(patterns(db, SIS).map((p) => p.id), [1]);
  assert.deepEqual(keepPattern(db, SIS, { lines: LINES }), { ok: true, id: 6 });
  assert.ok((profileSettings(db, SIS)[PERLER_KEY] as { items: unknown[] }).items.some((x) => JSON.stringify(x) === JSON.stringify(newer)));
  setProfileSettings(db, SIS, { [PERLER_KEY]: 7 });
  assert.deepEqual(patterns(db, SIS), []);
});

test("her colours: eight until she has chosen, then hers, and neither the shelf nor the choice touches the other", () => {
  const db = fresh();
  assert.deepEqual(beadColours(db, SIS), START_COLOURS);
  keepPattern(db, SIS, { lines: LINES });
  assert.ok(setBeadColours(db, SIS, ["lilla", "gra", "gull"]));
  assert.deepEqual(beadColours(db, SIS), ["lilla", "gra"]);
  assert.deepEqual(patterns(db, SIS)[0].lines, LINES, "a pattern with colours she has no more is still hers");
  for (const bad of [undefined, null, "lilla", [], ["lilla"]]) assert.equal(setBeadColours(db, SIS, bad), false);
  assert.deepEqual(keepPattern(db, SIS, { lines: LINES }), { ok: true, id: 2 });
  removePattern(db, SIS, 1);
  putBack(db, SIS);
  assert.deepEqual(beadColours(db, SIS), ["lilla", "gra"]);
});

test("a wall that starts anew has an empty shelf", () => {
  const db = fresh();
  keepPattern(db, SIS, { lines: LINES });
  setBeadColours(db, SIS, ["lilla", "gra"]);
  freshStart(db, SIS, new Date(2026, 11, 25));
  assert.deepEqual(patterns(db, SIS), []);
  assert.deepEqual(beadColours(db, SIS), START_COLOURS);
});
