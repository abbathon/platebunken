/**
 * The studio games' room light (studioLight.ts).
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { brightnessPct, createStudioLight, haLightConfig, MIN_GAP_MS } from "./studioLight.ts";

const CFG = { url: "http://ha.local:8123", token: "t" };

function fake() {
  const calls: { service: string; body: Record<string, unknown> }[] = [];
  return {
    calls,
    fetch: async (url: string, init: RequestInit) => {
      calls.push({ service: url.split("/api/services/")[1], body: JSON.parse(String(init.body)) });
      return { ok: true };
    },
  };
}
const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("config needs HA_URL and the token, nothing else", () => {
  assert.deepEqual(haLightConfig({ HA_URL: "http://ha.local:8123/", PLATEBUNKEN_HA_TOKEN: "t" }), CFG);
  assert.equal(haLightConfig({ HA_URL: "http://ha.local:8123" }), null);
});

test("brightness is never dark and never above full", () => {
  assert.equal(brightnessPct(0), 25);
  assert.equal(brightnessPct(1), 100);
  assert.equal(brightnessPct(7), 100);
  assert.equal(brightnessPct(NaN), 25);
});

test("the first change snapshots the light; changes are spaced, keeping the latest", async () => {
  const f = fake();
  const l = createStudioLight(CFG, { fetch: f.fetch });
  l.level("light.room", 0.2);
  l.level("light.room", 1);   // replaces the pending one
  await tick(20);
  assert.deepEqual(f.calls.map((c) => c.service), ["scene/create", "light/turn_on"]);
  assert.equal(f.calls[1].body.brightness_pct, 100);
  l.level("light.room", 0);
  await tick(20);
  assert.equal(f.calls.length, 2, `nothing within ${MIN_GAP_MS} ms of the last change`);
  await tick(MIN_GAP_MS);
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls[2].body.brightness_pct, 25);
});

test("restore puts the snapshot back once", async () => {
  const f = fake();
  const l = createStudioLight(CFG, { fetch: f.fetch });
  l.level("light.room", 0.5);
  await tick(20);
  await l.restore("light.room");
  await l.restore("light.room");
  assert.deepEqual(f.calls.map((c) => c.service), ["scene/create", "light/turn_on", "scene/turn_on"]);
});

test("a party is three colours and then the room as it was", async () => {
  const f = fake();
  const l = createStudioLight(CFG, { fetch: f.fetch, sleep: async () => {} });
  await l.party("light.room");
  assert.deepEqual(f.calls.map((c) => c.service), ["scene/create", "light/turn_on", "light/turn_on", "light/turn_on", "scene/turn_on"]);
});

test("with no HA, nothing is sent and nothing throws", async () => {
  const f = fake();
  const l = createStudioLight(null, { fetch: f.fetch });
  l.level("light.room", 1);
  await l.party("light.room");
  await l.restore("light.room");
  assert.equal(f.calls.length, 0);
});
