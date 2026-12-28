/** The children's own lights and rooms over HTTP (lightRoutes.ts): what each kiosk may see and press. */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

for (const k of ["MA_HOST", "MA_TOKEN", "HA_URL"]) delete process.env[k];
process.env.NOTE_PIN = "24681024";
const { openStore } = await import("../store/db.ts");
const crate = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { setLightParent } = await import("../store/light.ts");
const { createApp } = await import("./app.ts");
const { createRoomLight } = await import("./roomLight.ts");
const { lampsIn } = await import("./rooms.ts");
const { config } = await import("./config.ts");

const KID = config.profile.id, SIS = "child_b";
const drawn = (who: string, ...ks: string[]) => { const svg = `<svg><title>${who}</title>${ks.map((k) => `<g data-lamp="${k}" aria-label="${k}"/>`).join("")}</svg>`; return { svg, v: `v-${who}`, lamps: lampsIn(svg) }; };
const DRAWINGS: Record<string, ReturnType<typeof drawn>> = { [KID]: drawn("his", "roof", "shelf", "star"), [SIS]: drawn("hers", "roof", "bed") };

async function serve(t: TestContext) {
  const db = openStore(":memory:");
  crate.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  const on = new Set(["light.his_shelf"]), away = new Set<string>(), calls: [string, string[]][] = [], heard: string[] = [];
  const state = (id: string) => ({ id, on: on.has(id), available: !away.has(id), brightness: on.has(id) ? 128 : null, modes: ["color_temp", "xy"], rgb: on.has(id) ? [255, 137, 14] : null, kelvin: null, colorMode: on.has(id) ? "color_temp" : null });
  const ha = {
    async call(service: string, d: { entity_id: string[] }) { calls.push([service, d.entity_id]); for (const id of d.entity_id) if (service === "turn_on") on.add(id); else on.delete(id); return true; },
    states: async (ids: string[]) => ids.map(state), watch() {}, onChange() {}, all: async () => [], scenes: async () => [], live: true, close() {},
  };
  const rooms = { of: (id: string) => DRAWINGS[id] ?? null };
  const light = createRoomLight(db, ha as never, { playing: () => true, log: () => {}, rooms });
  light.onEvent((pid, name) => heard.push(`${pid === KID ? "his" : "hers"} ${name}`));
  const server = createServer(createApp(db, { light, rooms } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const ask = async (path: string, who: string, body?: unknown, pin?: string) => {
    const r = await fetch(base + path, { method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined,
      headers: { "x-platebunken-profile": who, ...(body ? { "content-type": "application/json" } : {}), ...(pin ? { "x-platebunken-pin": pin } : {}) } });
    const text = await r.text();
    return { status: r.status, text, headers: r.headers, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
  };
  return { db, ask, calls, heard, away, on };
}
const HIS = { lights: ["light.his_roof", "light.his_shelf"], lamps: { roof: "light.his_roof", shelf: "light.his_shelf", star: "light.somewhere_else" } };

test("his kiosk has no light at all until the parent has turned his room on", async (t) => {
  const { db, ask, calls } = await serve(t);
  const shut = async (why: string) => {
    for (const r of [await ask("/api/light", KID), await ask("/api/room", KID), await ask("/api/light", KID, { do: "on" }), await ask("/api/light", KID, { do: "lamp", k: "roof", on: true })]) assert.equal(r.status, 404, why);
  };
  await shut("nothing chosen");
  setLightParent(db, KID, HIS);
  await shut("the lights are chosen, the room is not on");
  setLightParent(db, KID, { room: true, lamps: {} });
  await shut("on, and no lamp in it is a light");
  assert.deepEqual(calls, []);
});

test("his room: one lamp, or all of them, and nothing else", async (t) => {
  const { db, ask, calls, heard, away } = await serve(t);
  setLightParent(db, KID, { ...HIS, room: true });
  const now = (await ask("/api/light", KID)).json;
  assert.deepEqual(now.room, { v: "v-his", lamps: [{ k: "roof", on: false, level: 0, colour: null, ok: true }, { k: "shelf", on: true, level: 50, colour: "rgb(255 190 122)", ok: true }] },
    "the star is no light of his: a part of the picture");
  const room = await ask("/api/room?v=v-his", KID);
  assert.equal(room.text, DRAWINGS[KID]!.svg);
  assert.equal(room.headers.get("content-type"), "image/svg+xml; charset=utf-8");
  assert.match(room.headers.get("content-security-policy")!, /default-src 'none'.*sandbox/);

  const pressed = await ask("/api/light", KID, { do: "lamp", k: "roof", on: true });
  assert.deepEqual([pressed.json.ok, pressed.json.room.lamps[0].on], [true, true]);
  await ask("/api/light", KID, { do: "off" });
  assert.deepEqual(calls, [["turn_on", ["light.his_roof"]], ["turn_off", ["light.his_roof", "light.his_shelf"]]]);
  assert.deepEqual(heard, ["his lamp", "his off"]);
  assert.ok(!pressed.text.includes("light."), "no entity id reaches a page");

  for (const body of [{ do: "fest" }, { do: "mood", i: 0 }, { do: "brighter" }, { do: "lamp", k: "roof" }, { do: "lamp", k: "../x", on: true }]) assert.equal((await ask("/api/light", KID, body)).status, 400, JSON.stringify(body));
  assert.equal((await ask("/api/light", KID, { do: "lamp", k: "star", on: true })).json.refused, "no such lamp");
  away.add("light.his_roof");
  assert.equal((await ask("/api/light", KID)).json.room.lamps[0].ok, false);
  await ask("/api/light", KID, { do: "lamp", k: "roof", on: true });
  setLightParent(db, KID, { control: false });
  assert.equal((await ask("/api/light", KID, { do: "lamp", k: "shelf", on: true })).json.refused, "Lysstyring is off");
  assert.equal(calls.length, 2, "none of these reached a lamp");
});

test("her room is hers: a kiosk sees and presses only its own", async (t) => {
  const { db, ask, calls } = await serve(t);
  setLightParent(db, KID, { ...HIS, room: true });
  assert.equal((await ask("/api/light", SIS)).json.lights, 0, "his lights say nothing about hers");
  setLightParent(db, SIS, { lights: ["light.her_roof", "light.her_bed"], lamps: { roof: "light.her_roof", bed: "light.her_bed" } });
  const before = (await ask("/api/light", SIS)).json;
  assert.deepEqual([before.lights, before.room], [2, null], "her light sheet is as it was until the room is on");
  assert.equal((await ask("/api/room", SIS)).status, 404);
  assert.equal((await ask("/api/light", SIS, { do: "lamp", k: "roof", on: true })).json.refused, "no such lamp");
  setLightParent(db, SIS, { room: true });
  assert.equal((await ask("/api/room", SIS)).text, DRAWINGS[SIS]!.svg);
  await ask("/api/light", SIS, { do: "plate", rgb: [10, 20, 30] });
  const roof = (await ask("/api/light", SIS, { do: "lamp", k: "roof", on: false })).json;
  assert.equal(roof.mode, null, "a press on a lamp ends Plate, as the other buttons do");
  assert.deepEqual(calls.at(-1), ["turn_off", ["light.her_roof"]]);
  assert.equal((await ask("/api/light", SIS, { do: "lamp", k: "shelf", on: true })).json.refused, "no such lamp", "his shelf is not in her drawing");
});

test("a light the parent takes away takes its lamp with it, and the drawing is the parent's before it is the child's", async (t) => {
  const { db, ask } = await serve(t);
  assert.deepEqual(setLightParent(db, KID, HIS).lamps, { roof: "light.his_roof", shelf: "light.his_shelf" }, "only a light that is chosen can be a lamp");
  assert.deepEqual(setLightParent(db, KID, { lights: ["light.his_shelf"] }).lamps, { shelf: "light.his_shelf" });
  assert.equal(setLightParent(db, KID, { room: "yes" }).room, false, "strictly true");
  for (const path of ["/api/review/room", "/api/review/light"]) assert.equal((await ask(`${path}?profile=${KID}`, KID)).status, 401);
  assert.equal((await ask(`/api/review/room?profile=${KID}`, KID, undefined, "24681024")).text, DRAWINGS[KID]!.svg);
  const parent = (await ask(`/api/review/light?profile=${KID}`, KID, undefined, "24681024")).json;
  assert.deepEqual([parent.room, parent.drawing.lamps.map((l: { k: string }) => l.k)], [false, ["roof", "shelf", "star"]]);
});
