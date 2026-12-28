/**
 * The dashboard's two kiosk routes (kioskAdmin.ts): what the token opens, what it does not, and
 * that no child is named. Through the real app, on a free port.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

const PIN = "13572468", TOKEN = "t".repeat(20) + "0123456789abcdefghij";
process.env.NOTE_PIN = PIN;
process.env.KIOSK_ADMIN_TOKEN = TOKEN;
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const { ensureProfile } = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { createApp } = await import("./app.ts");
const { config } = await import("./config.ts");
const { forgetMachines } = await import("./machine.ts");
const { forgetCommands, takeCommand } = await import("./kioskCommands.ts");
const { createKioskAdmin } = await import("./kioskAdmin.ts");

beforeEach(() => { forgetMachines(); forgetCommands(); });

async function serve(t: { after: (fn: () => void) => void }, handler?: (req: never, res: never) => void) {
  const db = openStore(":memory:");
  ensureProfile(db, config.profile.id, "Firstchild");
  createProfile(db, { id: "Kid_Two", label: "Secondchild", gate: "open-with-review", search: true });
  const server: Server = createServer((handler ?? createApp(db)) as never);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return async (path: string, o: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) => {
    const r = await fetch(base + path, {
      method: o.method ?? (o.body ? "POST" : "GET"), headers: { "content-type": "application/json", ...o.headers },
      body: o.body ? JSON.stringify(o.body) : undefined,
    });
    const text = await r.text();
    return { status: r.status, text, json: text.startsWith("{") ? JSON.parse(text) : null };
  };
}
const auth = { "x-platebunken-kiosk-token": TOKEN };
const report = (kiosk: string, profile: string) => ({
  body: { kiosk, profile, battery: { level: 58, status: "Not charging" }, system: { rebootNeeded: true, chromium: "156" } },
});

test("the token gives every kiosk's state, and nobody's name or profile", async (t) => {
  const call = await serve(t);
  await call("/api/device/report", report("kiosk-1", config.profile.id));
  await call("/api/device/report", report("kiosk-2", "Kid_Two"));
  const r = await call("/api/kiosks", { headers: auth });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.kiosks.map((k: { kiosk: string }) => k.kiosk), ["kiosk-1", "kiosk-2"]);
  assert.deepEqual(Object.keys(r.json.kiosks[0]).sort(), ["ageMin", "at", "battery", "command", "heardSec", "kiosk", "page", "system"]);
  assert.equal(r.json.kiosks[0].battery.level, 58);
  assert.equal(r.json.kiosks[0].system.rebootNeeded, true);
  assert.equal(r.json.kiosks[0].command, null);
  for (const word of ["Firstchild", "Secondchild", "Kid_Two", "profile", config.profile.id]) assert.ok(!r.text.includes(word), word);
});

test("a command waits, is taken by the laptop, and can be taken back before that", async (t) => {
  const call = await serve(t);
  await call("/api/device/report", report("kiosk-1", config.profile.id));
  const q = await call("/api/kiosks/command", { headers: auth, body: { kiosk: "kiosk-1", command: "reload" } });
  assert.equal(q.status, 200);
  const state = async () => (await call("/api/kiosks", { headers: auth })).json.kiosks[0].command;
  assert.equal((await state()).state, "waiting");
  assert.deepEqual((await call("/api/kiosks/command", { headers: auth, body: { kiosk: "kiosk-1", cancel: q.json.id } })).json, { ok: true });
  assert.equal(await state(), null);
  const again = await call("/api/kiosks/command", { headers: auth, body: { kiosk: "kiosk-1", command: "wake" } });
  assert.equal(takeCommand("kiosk-1")?.command, "wake");
  assert.equal((await state()).state, "taken");
  const late = await call("/api/kiosks/command", { headers: auth, body: { kiosk: "kiosk-1", cancel: again.json.id } });
  assert.deepEqual([late.status, late.json.ok], [200, false]);
});

test("only the four commands, only a kiosk that has reported", async (t) => {
  const call = await serve(t);
  await call("/api/device/report", report("kiosk-1", config.profile.id));
  for (const body of [{ kiosk: "kiosk-1", command: "play" }, { kiosk: "kiosk-1" }, { kiosk: "kiosk-9", command: "reload" }, { command: "reload" }]) {
    assert.equal((await call("/api/kiosks/command", { headers: auth, body })).status, 400, JSON.stringify(body));
  }
  assert.equal(takeCommand("kiosk-1"), null);
});

test("no token, a wrong one, the PIN or half a token open nothing", async (t) => {
  const call = await serve(t);
  await call("/api/device/report", report("kiosk-1", config.profile.id));
  const login = await call("/api/review/login", { body: { pin: PIN } });
  assert.equal(login.status, 200);
  const tries: Record<string, string>[] = [{}, { "x-platebunken-kiosk-token": "" }, { "x-platebunken-kiosk-token": TOKEN.slice(0, 39) },
    { "x-platebunken-kiosk-token": PIN }, { "x-platebunken-pin": PIN }];
  for (const headers of tries) {
    assert.equal((await call("/api/kiosks", { headers })).status, 401);
    assert.equal((await call("/api/kiosks/command", { headers, body: { kiosk: "kiosk-1", command: "reboot" } })).status, 401);
  }
  assert.equal(takeCommand("kiosk-1"), null, "nothing was queued");
});

test("the token opens no other door, and does not touch the PIN's lockout", async (t) => {
  const call = await serve(t);
  for (const path of ["/api/device/report", "/api/profiles", "/api/review", "/api/blocks", "/api/studio/admin"]) {
    assert.equal((await call(path, { headers: auth })).status, 401, path);
  }
  for (let i = 0; i < 12; i++) await call("/api/kiosks", { headers: { "x-platebunken-kiosk-token": "wrong" } });
  assert.equal((await call("/api/review/login", { body: { pin: PIN } })).status, 200);
  assert.equal((await call("/api/kiosks", { method: "POST", headers: auth, body: {} })).status, 405);
});

test("without a token on the server, or with a short one, the routes do not exist", async (t) => {
  const said: string[] = [];
  const was = console.error; console.error = (...a: unknown[]) => { said.push(a.join(" ")); };
  const off = createKioskAdmin(""), short = createKioskAdmin("hunter2"); console.error = was;
  assert.equal(said.length, 1);
  assert.ok(!said[0]!.includes("hunter2"));
  for (const h of [off, short]) {
    const call = await serve(t, ((req: never, res: never) => void h(req, res, "/api/kiosks", "GET")) as never);
    for (const sent of ["", "hunter2"]) assert.equal((await call("/api/kiosks", { headers: { "x-platebunken-kiosk-token": sent } })).status, 404);
  }
});
