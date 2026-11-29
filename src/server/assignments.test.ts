/**
 * Which profile owns which speaker (assignments.ts, P5).
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store/db.ts";
import { ensureProfile } from "../store/crate.ts";
import { createProfile } from "../store/profiles.ts";
import { save } from "./settings.ts";
import { assignments, ownerOf, profileOfQueue } from "./assignments.ts";

const KID = "child_a", SIS = "child_b";

function store() {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review" });
  return db;
}

test("the default profile's speaker is the one passed in, never its stored copy", () => {
  const db = store();
  save(db, { playerId: "stale" });
  save(db, { playerId: "p-b" }, SIS);
  assert.deepEqual(assignments(db, KID, "p-a").map((a) => [a.profileId, a.playerId]), [[KID, "p-a"], [SIS, "p-b"]]);
});

test("a profile with no speaker is not in the list", () => {
  const db = store();
  assert.deepEqual(assignments(db, KID, ""), []);
});

test("an owner is found for anyone but the asker", () => {
  const db = store();
  save(db, { playerId: "p-b" }, SIS);
  const list = assignments(db, KID, "p-a");
  assert.equal(ownerOf(list, "p-b", KID)?.profileId, SIS);
  assert.equal(ownerOf(list, "p-b", SIS), null, "her own speaker is not taken from her");
  assert.equal(ownerOf(list, "p-free", KID), null);
});

test("on a clash already in the store, the default profile is the one a queue belongs to", () => {
  const db = store();
  save(db, { playerId: "p-a" }, SIS);
  const list = assignments(db, KID, "p-a");
  assert.equal(profileOfQueue(list, "p-a"), KID);
  assert.equal(profileOfQueue(list, "p-unowned"), null);
});
