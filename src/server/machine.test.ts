import { test } from "node:test";
import assert from "node:assert/strict";
import { forgetMachines, machineNow, machinesNow, parseBattery, parseKiosk, parseMachineReport, parseSystem, recordMachine } from "./machine.ts";

test("a battery, as the shell script sends it (strings from sysfs)", () => {
  assert.deepEqual(
    parseBattery({ level: "60", status: "Not charging", health: "74", cycles: "134", limitStart: "55", limitEnd: "60" }),
    { level: 60, status: "Not charging", health: 74, cycles: 134, limitStart: 55, limitEnd: 60 },
  );
});

test("0–100 is no limit at all", () => {
  const r = parseBattery({ level: 95, status: "Full", limitStart: 0, limitEnd: 100 });
  assert.equal(r?.limitStart, null);
  assert.equal(r?.limitEnd, null);
});

test("battery junk is refused, and unknowns stay unknown rather than zero", () => {
  assert.equal(parseBattery(null), null);
  assert.equal(parseBattery({ level: 140 }), null);
  assert.equal(parseBattery({ level: "" }), null);
  assert.deepEqual(parseBattery({ level: 50, status: "<script>", health: "", cycles: -1 }),
    { level: 50, status: "Unknown", health: null, cycles: null, limitStart: null, limitEnd: null });
});

test("the system half, as the shell script sends it", () => {
  assert.deepEqual(parseSystem({
    lastUpgrade: "2026-11-14T08:12:39+01:00", pending: "3", pendingSecurity: "1", rebootNeeded: "1",
    kernel: "6.12.115+deb13.1-amd64", chromium: "156.0.8078.79-1~deb13u1", uptimeSec: "226174",
    recoveries7d: "0", lastRecovery: "",
  }), {
    lastUpgrade: "2026-11-14T07:12:39.000Z", pending: 3, pendingSecurity: 1,
    rebootNeeded: true, kernel: "6.12.115+deb13.1-amd64", chromium: "156.0.8078.79-1~deb13u1",
    uptimeSec: 226174, recoveries7d: 0, lastRecovery: null,
  });
});

test("versions that are not versions are dropped", () => {
  const s = parseSystem({ kernel: "<img src=x onerror=alert(1)>", chromium: "x".repeat(200) });
  assert.equal(s?.kernel, null);
  assert.equal(s?.chromium, null);
  assert.equal(s?.rebootNeeded, false);
});

test("a report needs at least one half", () => {
  assert.equal(parseMachineReport({}), null);
  assert.equal(parseMachineReport({ battery: { level: 999 } }), null);
  assert.ok(parseMachineReport({ system: { pending: "0" } })?.system);
});

test("the latest report carries its age", () => {
  const t0 = Date.parse("2026-11-14T08:00:00Z");
  recordMachine({ battery: null, system: parseSystem({ pending: 0 }) }, t0);
  const now = machineNow(t0 + 31 * 60_000);
  assert.equal(now?.ageMin, 31);
  assert.equal(now?.at, "2026-11-14T08:00:00.000Z");
});

test("two kiosks keep a report each, and each kiosk's own screen sees itself", () => {
  forgetMachines();
  const t0 = Date.parse("2026-11-30T10:00:00Z");
  const sys = (pending: number) => ({ battery: null, system: parseSystem({ pending }) });
  recordMachine(sys(1), t0, parseKiosk({ kiosk: "kiosk-1" }));
  recordMachine(sys(2), t0 + 60_000, parseKiosk({ kiosk: "kiosk-2", profile: "sis" }));
  const all = machinesNow(t0 + 120_000);
  assert.deepEqual(all.map((m) => [m.kiosk, m.profile, m.system?.pending]), [["kiosk-1", null, 1], ["kiosk-2", "sis", 2]]);
  assert.equal(machineNow(t0 + 120_000, "sis")?.system?.pending, 2, "her kiosk sees itself");
  assert.equal(machineNow(t0 + 120_000, null)?.system?.pending, 1, "his kiosk sees itself");
  assert.equal(machineNow(t0 + 120_000)?.system?.pending, 2, "no profile: the newest");
});

test("a kiosk that does not name itself is filed as unknown, until a named report replaces it", () => {
  forgetMachines();
  recordMachine({ battery: null, system: parseSystem({ pending: 0 }) }, 1, parseKiosk({}));
  assert.deepEqual(machinesNow(2).map((m) => m.kiosk), [""]);
  recordMachine({ battery: null, system: parseSystem({ pending: 0 }) }, 3, parseKiosk({ kiosk: "kiosk-1" }));
  assert.deepEqual(machinesNow(4).map((m) => m.kiosk), ["kiosk-1"]);
  assert.deepEqual(parseKiosk({ kiosk: "<b>x</b>", profile: "../etc" }), { id: "", profile: null }, "junk is no name");
});

test("a kiosk's profile is taken in every form a profile id can have (PROFILE_ID), capitals too", () => {
  // The report took lowercase only, while `pb profile` creates "Kari" happily. Her kiosk's
  // report then named no profile, and it was filed as showing the default profile: his.
  assert.equal(parseKiosk({ kiosk: "kiosk-2", profile: "Kari" }).profile, "Kari");
  assert.equal(parseKiosk({ kiosk: "kiosk-2", profile: "Kid_2-b" }).profile, "Kid_2-b");
  assert.equal(parseKiosk({ kiosk: "kiosk-2", profile: "x".repeat(32) }).profile, "x".repeat(32));
  assert.equal(parseKiosk({ kiosk: "kiosk-2", profile: "x".repeat(33) }).profile, null, "longer than any profile id");
  assert.equal(parseKiosk({ kiosk: "kiosk-2", profile: "" }).profile, null, "none: the default profile's kiosk");
});
