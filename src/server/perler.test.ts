/** Perlekoden's shelf through the real routes (perler.ts): hers alone, and only while a parent has the game on. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { ensureProfile } from "../store/crate.ts";
import { openStore } from "../store/db.ts";
import { setNewGame } from "../store/newGames.ts";
import { createProfile } from "../store/profiles.ts";
import { createApp } from "./app.ts";
import { config } from "./config.ts";

const SIS = "child_b";
const EIGHT = ["rosa", "hvit", "rod", "gul", "gronn", "bla", "brun", "svart"];
const LINES = [{ w: "legg", d: 0, n: 6, c: "hvit" }, { w: "speil", d: 0 }];

async function serve(t: { after: (fn: () => void) => void }) {
  const db = openStore(":memory:");
  ensureProfile(db, config.profile.id, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  const server = createServer(createApp(db, { ma: async () => null } as never));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const call = async (path: string, body?: unknown, profile = SIS) => {
    const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, {
      method: body === undefined ? "GET" : "POST", headers: { "x-platebunken-profile": profile, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, json: (await r.json()) as Record<string, any> };
  };
  return { db, call };
}

test("off until a parent ticks it, and never on the other kiosk", async (t) => {
  const { db, call } = await serve(t);
  assert.equal((await call("/api/perler")).status, 404);
  assert.equal((await call("/api/perler", { lines: LINES })).status, 404);
  setNewGame(db, SIS, "maal", true);
  assert.equal((await call("/api/perler")).status, 404, "another game is not this one");
  setNewGame(db, SIS, "perlekoden", true);
  assert.deepEqual((await call("/api/perler")).json, { items: [], max: 40, colours: EIGHT });
  setNewGame(db, config.profile.id, "perlekoden", true);
  assert.equal((await call("/api/perler", undefined, config.profile.id)).status, 403);
  assert.equal((await call("/api/perler", { lines: LINES }, config.profile.id)).status, 403);
});

test("kept, renamed, taken off and put back, and every answer has the shelf", async (t) => {
  const { db, call } = await serve(t);
  setNewGame(db, SIS, "perlekoden", true);
  const made = await call("/api/perler", { lines: LINES });
  assert.deepEqual(made.json, { ok: true, id: 1, items: [{ id: 1, name: "Mønster 1", lines: LINES }], max: 40, colours: EIGHT });
  assert.equal((await call("/api/perler", { id: 1, name: "Snø" })).json.items[0].name, "Snø");
  assert.deepEqual((await call("/api/perler/remove", { id: 1 })).json, { ok: true, items: [], max: 40, colours: EIGHT });
  assert.equal((await call("/api/perler/remove", { id: 1 })).json.ok, false);
  const back = await call("/api/perler/back", {});
  assert.equal(back.json.id, 1);
  assert.equal(back.json.items[0].name, "Snø");
});

test("the colours of beads she has are kept with the shelf, and never on the other kiosk", async (t) => {
  const { db, call } = await serve(t);
  assert.equal((await call("/api/perler/colours", { colours: ["lilla", "gra"] })).status, 404, "the game is off");
  setNewGame(db, SIS, "perlekoden", true);
  assert.deepEqual((await call("/api/perler/colours", { colours: ["gra", "lilla", "<b>"] })).json, { ok: true, items: [], max: 40, colours: ["lilla", "gra"] });
  for (const colours of [undefined, "lilla", [], ["lilla"], ["<b>", "x"]]) {
    const r = await call("/api/perler/colours", { colours });
    assert.deepEqual([r.status, r.json.ok, r.json.reason, r.json.colours], [400, false, "colours", ["lilla", "gra"]]);
  }
  assert.equal((await call("/api/perler", { lines: LINES })).json.ok, true, "a pattern in other colours is still taken");
  assert.deepEqual((await call("/api/perler")).json.colours, ["lilla", "gra"]);
  assert.equal((await call("/api/perler/colours", { colours: EIGHT }, config.profile.id)).status, 403);
});

test("what is not a program is refused, whatever it is", async (t) => {
  const { db, call } = await serve(t);
  setNewGame(db, SIS, "perlekoden", true);
  for (const [body, status] of [[{}, 400], [{ lines: [{ w: "legg", d: 0, n: 1, c: "<b>" }] }, 400], [{ lines: LINES, name: "<b>" }, 400], [{ id: 4, lines: LINES }, 404], [[], 400], ["x", 400], [null, 400]] as const) {
    assert.equal((await call("/api/perler", body)).status, status, JSON.stringify(body));
  }
  assert.equal((await call("/api/perler/other", {})).status, 404);
  assert.deepEqual((await call("/api/perler")).json.items, []);
});
