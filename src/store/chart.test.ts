/**
 * The playlist a parent chose as her chart (store/chart.ts) and `pb profile <id> --chart`.
 *
 *   node --test src/store/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { ensureProfile } from "./crate.ts";
import { createProfile, getProfile } from "./profiles.ts";
import { chartCommand, chartPlaylist, playlistRef, setChartPlaylist } from "./chart.ts";
import { load, save } from "../server/settings.ts";

const KID = "child_a";
const SIS = "child_b";

function store() {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
}

test("a chart is a Music Assistant playlist uri, and nothing else is kept", () => {
  assert.deepEqual(playlistRef("qobuz://playlist/1234"), { provider: "qobuz", itemId: "1234" });
  assert.deepEqual(playlistRef("library://playlist/7"), { provider: "library", itemId: "7" });
  for (const bad of ["qobuz://album/1", "https://open.qobuz.com/playlist/1234", "playlist/1", ""]) assert.equal(playlistRef(bad), null, bad);
  const db = store();
  assert.equal(chartPlaylist(db, SIS), null);
  setChartPlaylist(db, SIS, "qobuz://playlist/1234");
  assert.equal(chartPlaylist(db, SIS), "qobuz://playlist/1234");
  assert.throws(() => setChartPlaylist(db, SIS, "qobuz://album/1"));
  setChartPlaylist(db, SIS, null);
  assert.equal(chartPlaylist(db, SIS), null);
});

test("pb profile --chart: show, set and clear; refused for the approval profile and an unknown one", () => {
  const db = store();
  const sis = () => getProfile(db, SIS);
  assert.match(chartCommand(db, sis(), KID, []).message, /no playlist/);
  const set = chartCommand(db, sis(), KID, ["set", "qobuz://playlist/1234"]);
  assert.equal(set.ok, true);
  assert.match(chartCommand(db, sis(), KID, ["show"]).message, /qobuz:\/\/playlist\/1234/);
  assert.equal(chartCommand(db, sis(), KID, ["set", "qobuz://album/1"]).ok, false);
  assert.equal(chartCommand(db, sis(), KID, ["set"]).ok, false);
  assert.equal(chartPlaylist(db, SIS), "qobuz://playlist/1234", "a refused set changed nothing");
  assert.equal(chartCommand(db, sis(), KID, ["clear"]).ok, true);
  assert.equal(chartPlaylist(db, SIS), null);
  assert.equal(chartCommand(db, getProfile(db, KID), KID, ["set", "qobuz://playlist/1"]).ok, false);
  assert.equal(chartPlaylist(db, KID), null);
  assert.equal(chartCommand(db, null, KID, ["show"]).ok, false);
});

test("the settings route cannot write the chart", () => {
  const db = store();
  setChartPlaylist(db, SIS, "qobuz://playlist/1234");
  save(db, { ...load(db, SIS), "chart.pop": "qobuz://playlist/666" } as never, SIS);
  assert.equal(chartPlaylist(db, SIS), "qobuz://playlist/1234");
});
