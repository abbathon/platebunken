import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store/db.ts";
import { createProfile } from "../store/profiles.ts";
import { DEFAULT_MOODS, lightParent, setLightParent } from "../store/light.ts";
import { applyEntityEvent, lightFrom, type HaLights, type LightState } from "./haLights.ts";
import {
  FEST_COLOURS, FEST_MAX_PCT, FEST_QUIET_MS, FEST_STEP_MS, LEVELS, callsFor, createRoomLight, festCalls, isSaturatedRed,
  levelNow, parseAction, restoreCalls, stepLevel, viewFrom, type Call,
} from "./roomLight.ts";

// Her room, as HA described it on 2026-12-05 (made-up ids): two dimmers, three colour strips.
const L = (id: string, modes: string[], over: Partial<LightState> = {}): LightState =>
  ({ id, on: false, available: true, brightness: null, modes, rgb: null, kelvin: null, colorMode: null, ...over });
const room = (over: Record<string, Partial<LightState>> = {}): LightState[] => [
  L("light.ceiling", ["brightness"], over["light.ceiling"]),
  L("light.cabinet", ["brightness"], over["light.cabinet"]),
  L("light.strip_a", ["color_temp", "xy"], over["light.strip_a"]),
  L("light.strip_b", ["color_temp", "xy"], over["light.strip_b"]),
  L("light.strip_c", ["color_temp", "rgb"], over["light.strip_c"]),
];
const STRIPS = ["light.strip_a", "light.strip_b", "light.strip_c"];
const ALL = ["light.ceiling", "light.cabinet", ...STRIPS];

test("levels: up from off is the night light, down never turns off, the top holds", () => {
  assert.equal(stepLevel(0, 1), LEVELS[0]);
  assert.equal(stepLevel(LEVELS[0], -1), LEVELS[0]);
  assert.equal(stepLevel(100, 1), 100);
  assert.equal(stepLevel(40, 1), 50);
  assert.equal(stepLevel(40, -1), 30);
  assert.equal(levelNow(room({ "light.ceiling": { on: true, brightness: 128 } })), 50);
  assert.equal(levelNow(room()), 0);
});

test("on and off go to every light one by one, never a group", () => {
  assert.deepEqual(callsFor({ do: "on" }, room()), [{ service: "turn_on", data: { entity_id: ALL, transition: 1 } }]);
  assert.deepEqual(callsFor({ do: "off" }, room()), [{ service: "turn_off", data: { entity_id: ALL, transition: 1 } }]);
});

test("an unavailable light is left out, and with none left nothing is sent", () => {
  const r = room({ "light.cabinet": { available: false } });
  assert.deepEqual((callsFor({ do: "on" }, r)[0].data.entity_id as string[]), ALL.filter((x) => x !== "light.cabinet"));
  assert.deepEqual(callsFor({ do: "off" }, room().map((l) => ({ ...l, available: false }))), []);
});

test("brighter changes only the lit lights; from dark it lights them all at the night light", () => {
  const lit = room({ "light.ceiling": { on: true, brightness: 77 } }); // 30 %
  assert.deepEqual(callsFor({ do: "brighter" }, lit), [{ service: "turn_on", data: { entity_id: ["light.ceiling"], brightness_pct: 50, transition: 0.4 } }]);
  assert.deepEqual(callsFor({ do: "brighter" }, room())[0].data, { entity_id: ALL, brightness_pct: LEVELS[0], transition: 0.4 });
  assert.deepEqual(callsFor({ do: "darker" }, room()), []);
});

test("a colour goes to the strips only, at her level; the dimmers are not touched", () => {
  const r = room({ "light.ceiling": { on: true, brightness: 191 } }); // 75 %
  assert.deepEqual(callsFor({ do: "colour", rgb: [10, 20, 30] }, r), [
    { service: "turn_on", data: { entity_id: STRIPS, rgb_color: [10, 20, 30], brightness_pct: 75, transition: 1 } },
  ]);
  // From dark, a middle level.
  assert.equal(callsFor({ do: "colour", rgb: [1, 2, 3] }, room())[0].data.brightness_pct, 50);
});

test("a mood: its colour or white to the lights that take it, its level to the dimmers", () => {
  const hav = DEFAULT_MOODS.find((m) => m.rgb)!;
  assert.deepEqual(callsFor({ do: "mood", i: 0 }, room(), hav), [
    { service: "turn_on", data: { entity_id: STRIPS, rgb_color: [...hav.rgb!], brightness_pct: hav.level, transition: 1 } },
    { service: "turn_on", data: { entity_id: ["light.ceiling", "light.cabinet"], brightness_pct: hav.level, transition: 1 } },
  ]);
  const lese = DEFAULT_MOODS.find((m) => m.kelvin)!;
  assert.equal(callsFor({ do: "mood", i: 0 }, room(), lese)[0].data.color_temp_kelvin, lese.kelvin);
});

test("Fest stays inside the caps: no saturated red, at most half brightness, slow, a light at a time", () => {
  for (const c of FEST_COLOURS) assert.equal(isSaturatedRed(c), false, `${c}`);
  assert.ok(FEST_STEP_MS >= 1000);
  for (let n = 0; n < 12; n++) {
    const calls = festCalls(n, room(), 100);
    assert.deepEqual(calls.map((c) => (c.data.entity_id as string[])[0]), STRIPS);
    for (const c of calls) {
      assert.ok((c.data.brightness_pct as number) <= FEST_MAX_PCT);
      assert.ok((c.data.transition as number) >= 1);
      assert.equal(c.data.effect, undefined);
    }
    // Neighbouring strips are never the same colour.
    assert.notDeepEqual(calls[0].data.rgb_color, calls[1].data.rgb_color);
  }
  // A dim evening stays dim.
  assert.equal(festCalls(0, room(), 15)[0].data.brightness_pct, 15);
});

test("restore puts each light back as it was: off ones off, white as white, colour as colour", () => {
  const before = room({
    "light.ceiling": { on: true, brightness: 100, colorMode: "brightness" },
    "light.strip_a": { on: true, brightness: 50, colorMode: "color_temp", kelvin: 2700, rgb: [255, 170, 90] },
    "light.strip_b": { on: true, brightness: 60, colorMode: "xy", rgb: [0, 0, 255] },
  });
  assert.deepEqual(restoreCalls(before), [
    { service: "turn_off", data: { entity_id: ["light.cabinet", "light.strip_c"], transition: 2 } },
    { service: "turn_on", data: { entity_id: ["light.ceiling"], transition: 2, brightness: 100 } },
    { service: "turn_on", data: { entity_id: ["light.strip_a"], transition: 2, brightness: 50, color_temp_kelvin: 2700 } },
    { service: "turn_on", data: { entity_id: ["light.strip_b"], transition: 2, brightness: 60, rgb_color: [0, 0, 255] } },
  ]);
});

test("the wall is told no entity ids", () => {
  const v = viewFrom({ lights: ALL, moods: [...DEFAULT_MOODS], control: true, fest: true }, room({ "light.strip_c": { on: true, rgb: [1, 2, 3], brightness: 255 } }), null);
  assert.equal(JSON.stringify(v).includes("light."), false);
  assert.equal(v.colour, "rgb(1 2 3)");
  assert.equal(v.level, 100);
  assert.equal(v.colourable, true);
});

test("parseAction takes only what it knows", () => {
  assert.deepEqual(parseAction({ do: "colour", rgb: [1, 2, 3] }), { do: "colour", rgb: [1, 2, 3] });
  assert.equal(parseAction({ do: "colour", rgb: [1, 2, 300] }), null);
  assert.equal(parseAction({ do: "white", kelvin: 9000 }), null);
  assert.equal(parseAction({ do: "mood", i: -1 }), null);
  assert.equal(parseAction({ do: "effect", name: "strobe" }), null);
  assert.deepEqual(parseAction({ do: "plate", rgb: [9, 9, 9], follow: true }), { do: "plate", rgb: [9, 9, 9], follow: true });
});

test("the socket's diffs keep the state: add, change (+ and -), remove", () => {
  const known = new Map();
  applyEntityEvent(known, { a: { "light.x": { s: "off", a: { supported_color_modes: ["rgb"], brightness: null } } } });
  applyEntityEvent(known, { c: { "light.x": { "+": { s: "on", a: { brightness: 255, rgb_color: [1, 2, 3], color_mode: "rgb" } } } } });
  let k = known.get("light.x");
  assert.deepEqual(lightFrom("light.x", k.s, k.a), { id: "light.x", on: true, available: true, brightness: 255, modes: ["rgb"], rgb: [1, 2, 3], kelvin: null, colorMode: "rgb" });
  applyEntityEvent(known, { c: { "light.x": { "+": { s: "off" }, "-": { a: ["rgb_color", "brightness"] } } } });
  k = known.get("light.x");
  assert.equal(lightFrom("light.x", k.s, k.a).rgb, null);
  applyEntityEvent(known, { r: ["light.x"] });
  assert.equal(known.has("light.x"), false);
});

// ── The controller, with a fake HA ────────────────────────────────────────────────────────────

function fakeHa(states: LightState[]): HaLights & { sent: Call[] } {
  const sent: Call[] = [];
  return {
    sent,
    async call(service, data, domain) { sent.push(domain ? { service, data, domain: domain as "scene" } : { service, data }); return true; },
    async states(ids) { return ids.map((id) => states.find((s) => s.id === id) ?? L(id, [], { available: false })); },
    watch() {}, onChange() {}, all: async () => null, scenes: async () => [{ id: "scene.chill", name: "Chill" }], live: true, close() {},
  };
}

function setup(playing = true) {
  const db = openStore(":memory:");
  createProfile(db, { id: "p2", label: "child B", gate: "open-with-review", text: true, search: true });
  const ha = fakeHa(room());
  const state = { playing };
  const light = createRoomLight(db, ha, { playing: () => state.playing, log: () => {} });
  return { db, ha, light, state };
}

test("the parent's part: no lights by default, bad ids and moods dropped, and nothing for her without lights", async () => {
  const { db, light, ha } = setup();
  assert.deepEqual(lightParent(db, "p2").lights, []);
  assert.equal((await light.act("p2", { do: "on" })).refused, "no light");
  const p = setLightParent(db, "p2", { lights: ["light.strip_a", "switch.nope", "light.strip_a", "Light.Bad"], moods: [{ label: "Blå", level: 40, rgb: [0, 0, 255] }, { label: "Both", level: 40, rgb: [0, 0, 255], kelvin: 3000 }] });
  assert.deepEqual(p.lights, ["light.strip_a"]);
  assert.deepEqual(p.moods.map((m) => m.label), ["Blå"]);
  assert.equal(ha.sent.length, 0);
});

test("Lysstyring off: her presses change nothing, but she still sees the lights", async () => {
  const { db, light, ha } = setup();
  setLightParent(db, "p2", { lights: ALL, control: false });
  const r = await light.act("p2", { do: "on" });
  assert.equal(r.ok, false);
  assert.equal(ha.sent.length, 0);
  assert.equal(r.view.lights, 5);
  assert.equal(r.view.control, false);
});

test("Fest: steps while music plays, ends after the music stops and puts the lights back; Fest tillatt off stops it", async () => {
  const { db, light, ha, state } = setup();
  setLightParent(db, "p2", { lights: ALL });
  await light.act("p2", { do: "fest" });
  assert.equal((await light.view("p2")).mode, "fest");
  await light.tick(1_000_000);
  assert.equal(ha.sent.length, 3); // one per strip
  await light.tick(1_000_000 + FEST_STEP_MS - 1);
  assert.equal(ha.sent.length, 3); // not faster than a step
  state.playing = false;
  await light.tick(1_010_000);
  await light.tick(1_010_000 + FEST_QUIET_MS);
  assert.equal((await light.view("p2")).mode, null);
  assert.equal(ha.sent.at(-1)!.service, "turn_off"); // all were off before Fest

  state.playing = true;
  await light.act("p2", { do: "fest" });
  setLightParent(db, "p2", { fest: false });
  await light.tick(2_000_000);
  assert.equal((await light.view("p2")).mode, null);
  assert.equal((await light.act("p2", { do: "fest" })).refused, "Fest is not allowed");
});

test("Plate: a cover colour that arrives after she chose something else is ignored", async () => {
  const { db, light, ha } = setup();
  setLightParent(db, "p2", { lights: ALL });
  await light.act("p2", { do: "plate", rgb: [200, 100, 50], follow: false });
  assert.equal((await light.view("p2")).mode, "plate");
  await light.act("p2", { do: "plate", rgb: [10, 10, 10], follow: true });
  assert.deepEqual(ha.sent.at(-1)!.data.rgb_color, [10, 10, 10]);
  await light.act("p2", { do: "on" });
  const n = ha.sent.length;
  assert.equal((await light.act("p2", { do: "plate", rgb: [99, 99, 99], follow: true })).refused, "not following the record");
  assert.equal(ha.sent.length, n);
});

test("an event per press for HA, but not for each record Plate follows", async () => {
  const { db, light } = setup();
  setLightParent(db, "p2", { lights: ALL });
  const seen: string[] = [];
  light.onEvent((_p, n) => seen.push(n));
  await light.act("p2", { do: "plate", rgb: [1, 1, 1], follow: false });
  await light.act("p2", { do: "plate", rgb: [2, 2, 2], follow: true });
  await light.act("p2", { do: "darker" });
  assert.deepEqual(seen, ["plate", "darker"]);
});

test("a scene mood: HA's scene sets her lights, its tile has the parent's colour, and a bad scene id is dropped", async () => {
  const { db, light, ha } = setup();
  const p = setLightParent(db, "p2", { lights: ALL, moods: [
    { label: "Chill", scene: "scene.chill", rgb: [120, 80, 200] },
    { label: "Plain", scene: "scene.plain" },
    { label: "Bad", scene: "scene.Nope!" },
    { label: "Light", scene: "light.strip_a" },
  ] });
  assert.deepEqual(p.moods.map((m) => m.label), ["Chill", "Plain"]);
  const r = await light.act("p2", { do: "mood", i: 0 });
  assert.equal(r.ok, true);
  assert.deepEqual(ha.sent, [{ domain: "scene", service: "turn_on", data: { entity_id: "scene.chill" } }]);
  assert.deepEqual(r.view.moods.map((m) => m.swatch), ["rgb(120 80 200)", "rgb(170 140 255)"]);
  assert.equal(JSON.stringify(r.view).includes("scene."), false, "her page is never told the scene id");
  assert.deepEqual(await light.scenes(), [{ id: "scene.chill", name: "Chill" }]);
});
