import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { createProfile, profileSettings, setProfileSettings } from "./profiles.ts";
import { PASS_KEY, pass, stamp } from "./pass.ts";
import { AREAS, LAND } from "../ui/src/veggen/verdenLand.ts";

const store = () => { const db = openStore(":memory:"); createProfile(db, { id: "b", label: "child B", gate: "open-with-review", text: true, search: true }); return db; };
const at = (d: number) => new Date(Date.UTC(2026, 11, d, 12));

test("a stamp keeps its first day, and finding a country is added to having seen it", () => {
  const db = store();
  assert.deepEqual(pass(db, "b"), {});
  stamp(db, "b", [{ id: "392", at: at(25) }]);
  stamp(db, "b", [{ id: "392", at: at(28) }, { id: "392", found: true, at: at(27) }]);
  assert.deepEqual(stamp(db, "b", [{ id: "392", found: true, at: at(30) }]), { 392: { seen: at(25).toISOString(), found: at(27).toISOString() } });
  assert.deepEqual(stamp(db, "b", [{ id: "Krim", found: true, at: at(26) }]).Krim, { seen: at(26).toISOString(), found: at(26).toISOString() });
});

test("nothing takes a stamp away: whatever comes, what was there is there", () => {
  const db = store();
  stamp(db, "b", [{ id: "578", found: true, at: at(25) }]);
  for (const more of [[], [{ id: "578", at: at(31) }], [{ id: "578", found: false, at: at(31) }], [{ id: 7, at: at(1) }], [{ id: "<b>", at: at(1) }], [{ id: "__proto__", at: at(1) }], [{ id: "x".repeat(80), at: at(1) }]])
    assert.deepEqual(stamp(db, "b", more), { 578: { seen: at(25).toISOString(), found: at(25).toISOString() } });
  assert.equal(stamp(db, "b", [{ id: "578", at: at(20) }])["578"]!.seen, at(20).toISOString(), "one that waited has its own day");
});

test("every country and area on the globe can have its stamp", () => {
  const db = store(), ids = [...LAND, ...AREAS.map((a) => a.land)].map((l) => l.id);
  assert.deepEqual(Object.keys(stamp(db, "b", ids.map((id) => ({ id, at: at(25) })))).sort(), [...new Set(ids)].sort());
});

test("a page gone wrong cannot fill the store, and a damaged row is an empty passport", () => {
  const db = store();
  for (let k = 0; k < 4; k++) stamp(db, "b", Array.from({ length: 250 }, (_, i) => ({ id: String((k * 250 + i) % 1000).padStart(3, "0"), at: at(25) })));
  assert.equal(Object.keys(pass(db, "b")).length, 320);
  for (const bad of ["x", [1], { 578: null, 752: { seen: "nonsense" }, 208: { seen: at(25).toISOString(), found: 4 } }]) {
    setProfileSettings(db, "b", { [PASS_KEY]: bad });
    assert.deepEqual(Object.keys(pass(db, "b")), typeof bad === "object" && !Array.isArray(bad) ? ["208"] : []);
  }
  assert.ok(PASS_KEY in profileSettings(db, "b"));
});
