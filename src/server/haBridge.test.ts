import { test } from "node:test";
import assert from "node:assert/strict";
import { discoveryPayload, discoveryTopic, parseCommand, statePayload } from "./haBridge.ts";

const PARENT = { enabled: true, time: "06:45", days: "alle" as const, maxRingMinutes: 3 };
const VIEW = { phase: "venter" as const, nextRing: Date.parse("2026-12-07T05:45:00Z"), lightFullAt: null, chimedAt: null };

test("HA sees one retained state per profile: the switch as ON/OFF, the time with seconds, the days as HA's labels", () => {
  assert.deepEqual(JSON.parse(statePayload(PARENT, VIEW)), {
    enabled: "ON", time: "06:45:00", days: "alle dager", minutes: 3, phase: "venter", next: "2026-12-07T05:45:00.000Z",
  });
  assert.equal(JSON.parse(statePayload({ ...PARENT, enabled: false }, { ...VIEW, phase: "av", nextRing: null })).next, null);
});

test("commands from HA become the same patches /admin makes, and nonsense is ignored", () => {
  const t = (what: string) => `platebunken/kid_b/alarm/set/${what}`;
  assert.deepEqual(parseCommand(t("enabled"), "OFF"), { profileId: "kid_b", kind: "patch", patch: { enabled: false } });
  assert.deepEqual(parseCommand(t("time"), "07:15:00"), { profileId: "kid_b", kind: "patch", patch: { time: "07:15" } });
  assert.deepEqual(parseCommand(t("time"), "07:15"), { profileId: "kid_b", kind: "patch", patch: { time: "07:15" } });
  assert.deepEqual(parseCommand(t("days"), "alle dager"), { profileId: "kid_b", kind: "patch", patch: { days: "alle" } });
  assert.deepEqual(parseCommand(t("minutes"), "5.0"), { profileId: "kid_b", kind: "patch", patch: { maxRingMinutes: 5 } });
  assert.deepEqual(parseCommand(t("snooze"), "PRESS"), { profileId: "kid_b", kind: "press", button: "snooze" });
  assert.equal(parseCommand(t("enabled"), "on"), null);
  assert.equal(parseCommand(t("time"), "7:15 PM"), null);
  assert.equal(parseCommand(t("days"), "mandag"), null);
  assert.equal(parseCommand(t("volume"), "50"), null);
  assert.equal(parseCommand("platebunken/kid_b/alarm/state", "{}"), null);
});

test("discovery: one device per profile, named by its label, every entity unique and under it", () => {
  assert.equal(discoveryTopic("homeassistant", "kid.b"), "homeassistant/device/platebunken_kid_b/config");
  const d = discoveryPayload({ id: "kid_b", label: "Kid B" }, "0.9.12") as {
    dev: { ids: string[]; name: string }; o: { name: string }; availability_topic: string;
    cmps: Record<string, { p: string; unique_id: string; command_topic?: string; state_topic?: string; options?: string[]; event_types?: string[] }>;
  };
  assert.deepEqual(d.dev.ids, ["platebunken_kid_b"]);
  assert.equal(d.dev.name, "Kid B");
  assert.equal(d.o.name, "Platebunken");
  assert.equal(d.availability_topic, "platebunken/status");
  // The alarm clock's nine; the rest of the device is haEntities.ts's (haEntities.test.ts).
  const platforms = Object.entries(d.cmps).filter(([, c]) => c.command_topic?.includes("/alarm/") || c.state_topic?.includes("/alarm/")).map(([, c]) => c.p).sort();
  assert.deepEqual(platforms, ["button", "button", "event", "number", "select", "sensor", "sensor", "switch", "time"]);
  for (const [key, c] of Object.entries(d.cmps)) assert.equal(c.unique_id, key);
  assert.deepEqual(d.cmps.platebunken_kid_b_days.options, ["hverdager", "alle dager", "helg"]);
  assert.deepEqual(d.cmps.platebunken_kid_b_event.event_types, ["ringing", "snoozed", "stopped"]);
  // Every command topic is one the bridge understands.
  for (const c of Object.values(d.cmps)) {
    if (c.command_topic) assert.ok(/^platebunken\/kid_b\/alarm\/set\/[a-z]+$/.test(c.command_topic), c.command_topic);
  }
});
