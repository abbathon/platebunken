/**
 * The playlists a parent chose for her wall (store/playlists.ts) and `pb profile <id> --playlist`.
 *
 *   node --test src/store/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { ensureProfile } from "./crate.ts";
import { createProfile, getProfile, setProfileSettings } from "./profiles.ts";
import { MAX_WALL_PLAYLISTS, playlistCommand, setWallPlaylists, wallPlaylists } from "./playlists.ts";
import { load, save } from "../server/settings.ts";

const KID = "child_a";
const SIS = "child_b";

function store() {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
}

test("an ordered list of playlist uris, at most eight, and nothing else is kept", () => {
  const db = store();
  assert.deepEqual(wallPlaylists(db, SIS), []);
  setWallPlaylists(db, SIS, ["qobuz://playlist/1", "library://playlist/2"]);
  assert.deepEqual(wallPlaylists(db, SIS), ["qobuz://playlist/1", "library://playlist/2"]);
  assert.throws(() => setWallPlaylists(db, SIS, ["qobuz://album/1"]));
  assert.throws(() => setWallPlaylists(db, SIS, ["qobuz://playlist/1", "qobuz://playlist/1"]));
  assert.throws(() => setWallPlaylists(db, SIS, Array.from({ length: MAX_WALL_PLAYLISTS + 1 }, (_, i) => `qobuz://playlist/${i}`)));
  assert.deepEqual(wallPlaylists(db, SIS), ["qobuz://playlist/1", "library://playlist/2"], "a refused set changed nothing");
  // A row written by hand is read carefully: junk is skipped, a repeat counted once.
  setProfileSettings(db, SIS, { "wall.playlists": ["qobuz://playlist/3", 7, "nope", "qobuz://playlist/3"] });
  assert.deepEqual(wallPlaylists(db, SIS), ["qobuz://playlist/3"]);
  setProfileSettings(db, SIS, { "wall.playlists": "qobuz://playlist/3" });
  assert.deepEqual(wallPlaylists(db, SIS), []);
});

test("pb profile --playlist: add, list, move, remove and clear", () => {
  const db = store();
  const run = (...a: string[]) => playlistCommand(db, getProfile(db, SIS), KID, a);
  assert.match(run().message, /none/);
  assert.equal(run("add", "qobuz://playlist/1").ok, true);
  assert.equal(run("add", "qobuz://playlist/2").ok, true);
  assert.equal(run("add", "qobuz://playlist/3").ok, true);
  assert.equal(run("add", "qobuz://playlist/2").ok, true, "adding one it has is a no-op");
  assert.deepEqual(wallPlaylists(db, SIS), ["qobuz://playlist/1", "qobuz://playlist/2", "qobuz://playlist/3"]);
  assert.match(run("list").message, /1\. qobuz:\/\/playlist\/1\n {2}2\. qobuz:\/\/playlist\/2/);
  assert.equal(run("move", "qobuz://playlist/3", "1").ok, true);
  assert.deepEqual(wallPlaylists(db, SIS), ["qobuz://playlist/3", "qobuz://playlist/1", "qobuz://playlist/2"]);
  assert.equal(run("move", "qobuz://playlist/3", "99").ok, true, "past the end is the end");
  assert.deepEqual(wallPlaylists(db, SIS), ["qobuz://playlist/1", "qobuz://playlist/2", "qobuz://playlist/3"]);
  for (const bad of [["move", "qobuz://playlist/3", "0"], ["move", "qobuz://playlist/3"], ["move", "qobuz://playlist/9", "1"],
    ["remove", "qobuz://playlist/9"], ["add", "qobuz://album/1"], ["add", "https://open.qobuz.com/playlist/1"], ["add"], ["frob"]]) {
    assert.equal(run(...bad).ok, false, bad.join(" "));
  }
  assert.equal(run("remove", "qobuz://playlist/2").ok, true);
  assert.deepEqual(wallPlaylists(db, SIS), ["qobuz://playlist/1", "qobuz://playlist/3"]);
  assert.equal(run("clear").ok, true);
  assert.deepEqual(wallPlaylists(db, SIS), []);
});

test("pb profile --playlist: the ninth is refused with a reason", () => {
  const db = store();
  const run = (...a: string[]) => playlistCommand(db, getProfile(db, SIS), KID, a);
  for (let i = 1; i <= MAX_WALL_PLAYLISTS; i++) assert.equal(run("add", `qobuz://playlist/${i}`).ok, true);
  const ninth = run("add", "qobuz://playlist/99");
  assert.equal(ninth.ok, false);
  assert.match(ninth.message, /remove one first/);
  assert.equal(wallPlaylists(db, SIS).length, MAX_WALL_PLAYLISTS);
});

test("pb profile --playlist: refused for the approval profile and an unknown one", () => {
  const db = store();
  const his = playlistCommand(db, getProfile(db, KID), KID, ["add", "qobuz://playlist/1"]);
  assert.equal(his.ok, false);
  assert.match(his.message, /approval gate/);
  assert.deepEqual(wallPlaylists(db, KID), []);
  // Another approval profile than the default is refused too.
  createProfile(db, { id: "child_c", label: "child C", gate: "approval", text: false, search: false });
  assert.equal(playlistCommand(db, getProfile(db, "child_c"), KID, ["add", "qobuz://playlist/1"]).ok, false);
  assert.equal(playlistCommand(db, null, KID, ["list"]).ok, false);
});

test("the settings route cannot write the playlists", () => {
  const db = store();
  setWallPlaylists(db, SIS, ["qobuz://playlist/1"]);
  save(db, { ...load(db, SIS), "wall.playlists": ["qobuz://playlist/666"] } as never, SIS);
  assert.deepEqual(wallPlaylists(db, SIS), ["qobuz://playlist/1"]);
});
