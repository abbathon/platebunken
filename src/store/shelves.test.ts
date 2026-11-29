/**
 * The parent's listening shelves (store/shelves.ts) and `pb profile <id> --shelf`.
 *
 *   node --test src/store/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { ensureProfile } from "./crate.ts";
import { createProfile, getProfile } from "./profiles.ts";
import { addToShelf, removeFromShelf, shelf, shelfCommand, shelfUriError, shelves } from "./shelves.ts";
import { save, load } from "../server/settings.ts";

const KID = "child_a";
const SIS = "child_b";

function store() {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
}

test("a shelf keeps the parent's order, and adding twice changes nothing", () => {
  const db = store();
  addToShelf(db, SIS, "radio", "radiobrowser://radio/b");
  addToShelf(db, SIS, "radio", "radiobrowser://radio/a");
  addToShelf(db, SIS, "radio", "radiobrowser://radio/b");
  assert.deepEqual(shelf(db, SIS, "radio"), ["radiobrowser://radio/b", "radiobrowser://radio/a"]);
  removeFromShelf(db, SIS, "radio", "radiobrowser://radio/b");
  assert.deepEqual(shelves(db, SIS), { radio: ["radiobrowser://radio/a"], podcast: [], audiobook: [] });
});

test("a uri must be a Music Assistant uri of the shelf's own media type", () => {
  assert.equal(shelfUriError("radio", "library://radio/12"), null);
  assert.equal(shelfUriError("audiobook", "audiobookshelf://audiobook/abc-1"), null);
  assert.match(shelfUriError("radio", "https://example.org/stream")!, /not a Music Assistant uri/);
  assert.match(shelfUriError("audiobook", "podcastfeed://podcast/1")!, /is a podcast, not a audiobook/);
  assert.throws(() => addToShelf(store(), SIS, "podcast", "library://radio/1"));
});

test("PUT /api/settings cannot write a shelf: the keys are not settings", () => {
  const db = store();
  save(db, { "listenShelf.radio": ["radiobrowser://radio/x"] }, SIS);
  assert.deepEqual(shelf(db, SIS, "radio"), []);
  assert.ok(!("listenShelf.radio" in load(db, SIS)));
});

test("pb profile --shelf: list, add and remove for her", () => {
  const db = store();
  const her = getProfile(db, SIS);
  assert.match(shelfCommand(db, her, KID, ["radio"]).message, /\(empty\)/);
  const add = shelfCommand(db, her, KID, ["podcast", "add", "podcastfeed://podcast/sn"]);
  assert.equal(add.ok, true);
  assert.match(add.message, /1\. podcastfeed:\/\/podcast\/sn/);
  assert.equal(shelfCommand(db, her, KID, ["podcast", "remove", "podcastfeed://podcast/sn"]).ok, true);
  assert.deepEqual(shelf(db, SIS, "podcast"), []);
});

test("pb profile --shelf refuses his profile, an approval profile, an unknown one and bad input", () => {
  const db = store();
  createProfile(db, { id: "other", label: "other", gate: "approval" });
  assert.equal(shelfCommand(db, getProfile(db, KID), KID, ["radio", "add", "library://radio/1"]).ok, false);
  assert.equal(shelfCommand(db, getProfile(db, "other"), "x", ["radio", "add", "library://radio/1"]).ok, false);
  assert.equal(shelfCommand(db, null, KID, ["radio"]).ok, false);
  const her = getProfile(db, SIS);
  assert.equal(shelfCommand(db, her, KID, ["tv"]).ok, false);
  assert.equal(shelfCommand(db, her, KID, ["radio", "add"]).ok, false);
  assert.equal(shelfCommand(db, her, KID, ["radio", "add", "nope"]).ok, false);
  assert.equal(shelfCommand(db, her, KID, ["radio", "wipe"]).ok, false);
  assert.deepEqual(shelf(db, KID, "radio"), []);
});
