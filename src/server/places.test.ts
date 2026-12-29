/** The family's own places (places.ts). Every place here is invented. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

process.env.NOTE_PIN = "246810";
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;
const { openStore } = await import("../store/db.ts");
const { ensureProfile } = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { setNewGame } = await import("../store/newGames.ts");
const { config } = await import("./config.ts");
const { createApp } = await import("./app.ts");
const { setVerdenEnabled } = await import("./world.ts");
const { LINE_MAX, MAX_PLACES, placesOf } = await import("./places.ts");

const KID = config.profile.id, SIS = "child_b", VIK = { n: "Solvik", p: [10.55, 59.75], eget: "Her fant du krabben." };

test("a list is whole and right, or it is nothing", () => {
  assert.deepEqual(placesOf([{ ...VIK, n: "  Solvik ", land: " ", ukjent: 1 }]), [VIK]);
  assert.deepEqual(placesOf([]), []);
  for (const v of [null, {}, [null], [{ n: "", p: [10, 60] }], [{ n: "A", p: [59.75, 10.55] }], [{ n: "A", p: ["10", 60] }], [{ n: "A", p: [NaN, 60] }], [{ n: "A", p: [15.6, 78.2] }], [VIK, { ...VIK, n: "SOLVIK" }],
    [{ ...VIK, eget: "x".repeat(LINE_MAX.eget + 1) }], [{ ...VIK, land: 3 }], Array.from({ length: MAX_PLACES + 1 }, (_, i) => ({ ...VIK, n: `A${i}` }))]) assert.equal(placesOf(v), null, JSON.stringify(v));
});

test("a parent sets them for each child, a kiosk only reads its own, and the settings never carry them", async (t) => {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "his"); createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  const server = createServer(createApp(db, {}));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r)); t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, pin = { "x-platebunken-pin": "246810" };
  const put = (places: unknown, h: Record<string, string> = pin) => fetch(`${base}/api/review/steder?profile=${SIS}`, { method: "PUT", headers: { "content-type": "application/json", ...h }, body: JSON.stringify({ places }) });
  const her = (who = SIS) => fetch(`${base}/api/steder?profile=${who}`);

  assert.equal((await put([VIK], {})).status, 401); assert.equal((await fetch(`${base}/api/review/steder?profile=${SIS}`)).status, 401);
  assert.equal((await put([VIK])).status, 200);
  assert.equal((await put([{ n: "Feil" }])).status, 400);
  assert.equal((await her()).status, 404, "the map is off");
  setVerdenEnabled(db, SIS, true); setNewGame(db, SIS, "kloden", true); setNewGame(db, SIS, "norge", true);
  assert.deepEqual(await (await her()).json(), { places: [VIK] }, "and what was wrong changed nothing");
  assert.equal((await her(KID)).status, 404);
  assert.deepEqual(((await (await fetch(`${base}/api/review/steder?profile=${KID}`, { headers: pin })).json()) as { places: unknown }).places, [], "one child's are not the other's");
  assert.equal((await fetch(`${base}/api/steder?profile=${SIS}`, { method: "PUT", body: "{}" })).status === 200, false);
  assert.ok(!(await (await fetch(`${base}/api/settings?profile=${SIS}`)).text()).includes("Solvik"));
});
