import { test } from "node:test";
import assert from "node:assert/strict";
import { CHART_LISTS } from "../../../server/chartLists.ts";
import { HOME_CC, PLACES, countryName, parseLast, roomCountries, startIndex, stepCountry, stepRecord, worldFrom, type WorldCountry } from "./verdenData.ts";

const album = (n: number) => ({ uri: `qobuz://album/${n}`, artist: "A", title: `T${n}`, year: null, cover: null, pinned: false });
const country = (cc: string): WorldCountry => ({ cc, records: 10, albums: [album(1)] });

test("every chart list has a place on the globe, and nothing else does", () => {
  assert.deepEqual(Object.keys(PLACES).sort(), CHART_LISTS.map((l) => l.cc).sort());
  for (const [cc, p] of Object.entries(PLACES)) {
    assert.match(p.id, /^\d{3}$/, cc);
    assert.ok(Math.abs(p.at[0]) <= 180 && Math.abs(p.at[1]) <= 90, cc);
  }
});

test("countries have their Norwegian names", () => {
  assert.equal(countryName("kr"), "Sør-Korea");
  assert.equal(countryName("no"), "Norge");
  assert.equal(countryName("ch"), "Sveits");
  assert.equal(countryName("at"), "Østerrike");
});

test("the room runs west to east, so → always turns the globe the same way; unknown countries are left out", () => {
  const room = roomCountries([country("jp"), country("no"), country("mx"), country("xx"), { cc: "br", records: 10, albums: [] }]);
  assert.deepEqual(room.map((c) => c.cc), ["mx", "no", "jp"]);
  assert.equal(room[1].name, "Norge");
});

test("the page draws no records for a country that has no chart list, whatever it is sent", () => {
  assert.deepEqual(roomCountries(["ru", "by", "eh", "gl", "Krym", "xx"].map(country)), []);
});

test("it opens on the last country she visited, else Norway, else the first", () => {
  const room = [{ cc: "mx" }, { cc: "no" }, { cc: "jp" }];
  assert.equal(startIndex(room, "jp"), 2);
  assert.equal(startIndex(room, null), 1);
  assert.equal(startIndex(room, "de"), 1, "a country hidden this week opens on Norway");
  assert.equal(startIndex([{ cc: "mx" }], null), 0);
  assert.equal(HOME_CC, "no");
  assert.equal(parseLast("jp"), "jp");
  for (const bad of [null, "", "JP", "zz", "jpn", "<b>"]) assert.equal(parseLast(bad), null);
});

test("countries go round; records stop at the ends", () => {
  assert.equal(stepCountry(0, -1, 40), 39);
  assert.equal(stepCountry(39, 1, 40), 0);
  assert.equal(stepCountry(0, 1, 0), 0);
  assert.equal(stepRecord(0, -1, 10), 0);
  assert.equal(stepRecord(9, 1, 10), 9);
  assert.equal(stepRecord(3, 1, 10), 4);
});

test("a record taken home remembers it came from Verden rundt, within the server's 40 characters", () => {
  assert.equal(worldFrom("Japan"), "Verden rundt · Japan");
  assert.ok(worldFrom("Et svært langt navn på et land langt borte").length <= 40);
});

test("the globe sways a few seconds after it arrives, then is still (and is not redrawn)", async () => {
  const { SWAY_S, swayAt } = await import("./verdenData.ts");
  assert.equal(swayAt(0), 0);
  assert.ok(Math.abs(swayAt(3)) > 0.5, "it sways");
  for (const t of [SWAY_S, SWAY_S + 0.01, 60, 3600]) assert.equal(swayAt(t), 0, `still at ${t} s`);
  assert.ok(Math.abs(swayAt(SWAY_S - 0.05)) < 0.2, "and fades out, rather than jumping");
  assert.equal(swayAt(3, 0), 0, "SWAY_DEG 0: no sway at all");
});
