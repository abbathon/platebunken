import { test } from "node:test";
import assert from "node:assert/strict";
import { machineNow, parseBattery, parseMachineReport, parseSystem, recordMachine } from "./machine.ts";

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
