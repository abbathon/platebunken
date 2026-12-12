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
import {
  MAX_LABEL, MAX_WALL_PLAYLISTS, cleanLabel, playlistCommand, playlistLabels, replaceWallPlaylists, setPlaylistLabel, setWallPlaylists, wallPlaylistEntries, wallPlaylists,
} from "./playlists.ts";
import { profileSettings } from "./profiles.ts";
import { load, save } from "../server/settings.ts";

const KID = "child_a";
const SIS = "child_b";

function store() {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
}

test("an ordered list of playlist uris, at most MAX_WALL_PLAYLISTS, and nothing else is kept", () => {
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

test("a row name: trimmed, 1-40 characters, no control characters", () => {
  assert.deepEqual(cleanLabel("  Rolige sanger "), { ok: true, label: "Rolige sanger" });
  assert.deepEqual(cleanLabel("Æøå 🎵"), { ok: true, label: "Æøå 🎵" });
  assert.equal(cleanLabel("x".repeat(MAX_LABEL)).ok, true);
  assert.equal(cleanLabel("😀".repeat(MAX_LABEL)).ok, true, "counted in characters, not UTF-16 units");
  for (const bad of ["", "   ", "x".repeat(MAX_LABEL + 1), "Rolige\nsanger", "Rolige\tsanger", "a\u0000b", "a\u007fb"]) {
    assert.equal(cleanLabel(bad).ok, false, JSON.stringify(bad));
  }
});

test("the 0.9.20 format (a plain list of uris) still loads, and a list with no names is still written that way", () => {
  const db = store();
  setProfileSettings(db, SIS, { "wall.playlists": ["qobuz://playlist/1", "qobuz://playlist/2"] });
  assert.deepEqual(wallPlaylistEntries(db, SIS), [{ uri: "qobuz://playlist/1", label: null, group: null }, { uri: "qobuz://playlist/2", label: null, group: null }]);
  setWallPlaylists(db, SIS, ["qobuz://playlist/2", "qobuz://playlist/1"]);
  assert.deepEqual(profileSettings(db, SIS)["wall.playlists"], ["qobuz://playlist/2", "qobuz://playlist/1"]);
});

test("a named row is kept as {uri, name}, keeps its name through a move, and loses it when removed", () => {
  const db = store();
  setWallPlaylists(db, SIS, ["qobuz://playlist/1", "qobuz://playlist/2"]);
  setPlaylistLabel(db, SIS, "qobuz://playlist/2", "  Rolige sanger ");
  assert.deepEqual(profileSettings(db, SIS)["wall.playlists"], ["qobuz://playlist/1", { uri: "qobuz://playlist/2", name: "Rolige sanger" }]);
  assert.deepEqual(wallPlaylists(db, SIS), ["qobuz://playlist/1", "qobuz://playlist/2"]);
  assert.deepEqual([...playlistLabels(db, SIS)], [["qobuz://playlist/2", "Rolige sanger"]]);
  setWallPlaylists(db, SIS, ["qobuz://playlist/2", "qobuz://playlist/1"]);
  assert.equal(playlistLabels(db, SIS).get("qobuz://playlist/2"), "Rolige sanger");
  setWallPlaylists(db, SIS, ["qobuz://playlist/1"]);
  setWallPlaylists(db, SIS, ["qobuz://playlist/1", "qobuz://playlist/2"]);
  assert.equal(playlistLabels(db, SIS).size, 0, "removed and added again: Qobuz's name");
  assert.throws(() => setPlaylistLabel(db, SIS, "qobuz://playlist/9", "x"), /not on/);
  assert.throws(() => setPlaylistLabel(db, SIS, "qobuz://playlist/1", "x".repeat(41)), /at most/);
  // A name stored by hand that would not pass is not shown: the row falls back to Qobuz's name.
  setProfileSettings(db, SIS, { "wall.playlists": [{ uri: "qobuz://playlist/1", name: "a\nb" }, { uri: "qobuz://album/1", name: "x" }, { name: "x" }, null] });
  assert.deepEqual(wallPlaylistEntries(db, SIS), [{ uri: "qobuz://playlist/1", label: null, group: null }]);
});

test("pb profile --playlist name: set, list, clear, and refused with a reason", () => {
  const db = store();
  const run = (...a: string[]) => playlistCommand(db, getProfile(db, SIS), KID, a);
  run("add", "qobuz://playlist/1");
  run("add", "qobuz://playlist/2");
  const named = run("name", "qobuz://playlist/2", "Rolige sanger");
  assert.equal(named.ok, true);
  assert.match(named.message, /1\. qobuz:\/\/playlist\/1\n {2}2\. "Rolige sanger" {2}qobuz:\/\/playlist\/2/);
  assert.match(run("list").message, /"Rolige sanger" {2}qobuz:\/\/playlist\/2/);
  // Without quotes the rest of the line is still the whole name.
  assert.equal(run("name", "qobuz://playlist/1", "Dans", "i", "stua").ok, true);
  assert.equal(playlistLabels(db, SIS).get("qobuz://playlist/1"), "Dans i stua");
  assert.equal(run("name", "qobuz://playlist/2", "--clear").ok, true);
  assert.equal(playlistLabels(db, SIS).has("qobuz://playlist/2"), false);
  for (const bad of [["name", "qobuz://playlist/1"], ["name", "qobuz://playlist/9", "x"], ["name"], ["name", "qobuz://album/1", "x"],
    ["name", "qobuz://playlist/1", "x".repeat(41)], ["name", "qobuz://playlist/1", "   "]]) {
    assert.equal(run(...bad).ok, false, bad.join(" "));
  }
  assert.equal(playlistLabels(db, SIS).get("qobuz://playlist/1"), "Dans i stua", "a refused name changed nothing");
});

test("a heading shelves a playlist in her shop, survives a move and a rename, and /admin can replace the whole list", () => {
  const db = store();
  const run = (...a: string[]) => playlistCommand(db, getProfile(db, SIS), KID, a);
  run("add", "qobuz://playlist/1"); run("add", "qobuz://playlist/2");
  assert.equal(run("group", "qobuz://playlist/1", "Norsk").ok, true);
  run("name", "qobuz://playlist/1", "MGPjr");
  run("move", "qobuz://playlist/1", "2");
  assert.deepEqual(wallPlaylistEntries(db, SIS), [
    { uri: "qobuz://playlist/2", label: null, group: null },
    { uri: "qobuz://playlist/1", label: "MGPjr", group: "Norsk" },
  ]);
  assert.match(run("list").message, /\[Norsk\]/);
  assert.equal(run("group", "qobuz://playlist/1", "--clear").ok, true);
  assert.equal(wallPlaylistEntries(db, SIS)[1].group, null);
  const got = replaceWallPlaylists(db, SIS, [{ uri: "qobuz://playlist/3", label: " Ny pop ", group: "Nytt" }, { uri: "qobuz://playlist/1", label: "", group: null }]);
  assert.deepEqual(got, [{ uri: "qobuz://playlist/3", label: "Ny pop", group: "Nytt" }, { uri: "qobuz://playlist/1", label: null, group: null }]);
  assert.throws(() => replaceWallPlaylists(db, SIS, [{ uri: "qobuz://album/1" }]));
  assert.throws(() => replaceWallPlaylists(db, SIS, [{ uri: "qobuz://playlist/1" }, { uri: "qobuz://playlist/1" }]));
  assert.throws(() => replaceWallPlaylists(db, SIS, [{ uri: "qobuz://playlist/1", group: "x".repeat(41) }]));
  assert.equal(wallPlaylists(db, SIS).length, 2, "a refused list changed nothing");
});
