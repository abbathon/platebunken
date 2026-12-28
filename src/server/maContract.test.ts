/**
 * The silent check of what a tap needs from Music Assistant (maContract.ts), against a fake MA.
 * Both failures of the 2.10 upgrade (2026-12-01/02) are cases here: a profile's speaker id that
 * MA no longer has, and a stored start track MA no longer recognises.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store/db.ts";
import { ensureProfile } from "../store/crate.ts";
import { createProfile } from "../store/profiles.ts";
import { config } from "./config.ts";
import { forgetMachines, recordMachine } from "./machine.ts";
import { checkMaContract, contractInput, type ContractInput } from "./maContract.ts";
import { LAPTOP_QUIET_MS, forgetSeen, noteLaptop } from "./pageSeen.ts";
import { save } from "./settings.ts";

/** MA 2.10 as it answered on 2026-12-02: instance uris on tracks, raw squeezelite players. */
function fakeMa(opts: { players?: string[]; tracks?: Record<string, { item_id: string; uri: string }[]>; version?: string } = {}) {
  const players = opts.players ?? ["aa:bb:cc:00:00:01"];
  const tracks = opts.tracks ?? {
    "qobuz:a1": [{ item_id: "101", uri: "qobuz--abc://track/101" }, { item_id: "102", uri: "qobuz--abc://track/102" }],
    "library:175": [{ item_id: "603", uri: "library://track/603" }],
  };
  return {
    info: { server_version: opts.version ?? "2.10.14" },
    async command<T>(cmd: string): Promise<T> {
      if (cmd === "players/all") return players.map((player_id) => ({ player_id })) as T;
      throw new Error(`unexpected ${cmd}`);
    },
    async albumTracks(itemId: string, provider: string) {
      const t = tracks[`${provider}:${itemId}`];
      if (!t) throw new Error("Album not found");
      return t;
    },
  };
}

const input = (over: Partial<ContractInput> = {}): ContractInput => ({
  players: [{ profile: "p1", id: "aa:bb:cc:00:00:01" }],
  albums: [
    { profile: "p1", uri: "qobuz://album/a1", provider: "qobuz", itemId: "a1", tracks: [{ n: 1, title: "x", uri: "qobuz://track/101" }, { n: 2, title: "y", uri: "qobuz://track/102" }] },
    { profile: "p1", uri: "library://album/175", provider: "library", itemId: "175", tracks: [{ n: 1, title: "z", uri: "library://track/603" }] },
  ],
  ...over,
});

test("all is well: the speakers exist and every sampled record starts at its stored track", async () => {
  const r = await checkMaContract(fakeMa(), input());
  assert.deepEqual(r.problems, []);
  assert.equal(r.ok, true);
  assert.equal(r.maVersion, "2.10.14");
  assert.deepEqual(r.checked, { players: 1, albums: 2 });
});

test("a profile's speaker that MA no longer has is a problem (the universal players, 2.10)", async () => {
  const r = await checkMaContract(fakeMa({ players: ["something-else"] }), input({ players: [{ profile: "p1", id: "up-gone-player" }] }));
  assert.equal(r.ok, false);
  assert.match(r.problems[0], /p1.*up-gone-player/);
  assert.match(r.problems[0], /if its kiosk is on, choose it again/, "and never only 'choose it again': it may be switched off");
  assert.deepEqual(r.off, []);
});

test("a kiosk that is off takes its speaker with it: no problem of the music's, and the rest is still checked (2026-12-28)", async () => {
  const players = [{ profile: "p1", id: "his", off: "kiosk-1" }, { profile: "p2", id: "hers" }];
  const r = await checkMaContract(fakeMa({ players: ["hers"] }), input({ players }));
  assert.deepEqual([r.ok, r.problems, r.off, r.checked], [true, [], ["kiosk-1"], { players: 1, albums: 2 }]);
  const both = await checkMaContract(fakeMa({ players: [], tracks: {} }), input({ players }));
  assert.equal(both.ok, false);
  assert.equal(both.problems.length, 3, "her speaker is gone while her kiosk is on, and neither record is found");
  assert.match(both.problems[0], /^p2: speaker hers/);
  assert.deepEqual((await checkMaContract(fakeMa({ players: ["his", "hers"] }), input({ players }))).off, [], "a speaker that is there is checked, whatever the kiosk says");
  const none = await checkMaContract(fakeMa(), input({ players: [{ profile: "p1", id: "", off: "kiosk-1" }] }));
  assert.match(none.problems[0], /no speaker chosen/, "that needs the parent also while the kiosk is off");
});

test("which kiosks are off is what the server has heard of them itself", () => {
  forgetMachines(); forgetSeen();
  const db = openStore(":memory:"), his = config.profile.id, now = Date.now();
  ensureProfile(db, his, "child A");
  createProfile(db, { id: "child_b", label: "child B", gate: "open-with-review", text: true, search: true });
  save(db, { playerId: "his" }, his); save(db, { playerId: "hers" }, "child_b");
  const players = () => contractInput(db).players;
  const battery = { level: 58, status: "Not charging", health: null, cycles: null, limitStart: null, limitEnd: null };
  assert.deepEqual(players(), [{ profile: his, id: "his" }, { profile: "child_b", id: "hers" }], "nothing heard since the start: not known");
  recordMachine({ battery, system: null }, now, { id: "kiosk-1", profile: null });
  recordMachine({ battery, system: null }, now, { id: "kiosk-2", profile: "child_b" });
  assert.ok(players().every((p) => !("off" in p)), "a report just now: on");
  noteLaptop("kiosk-1", "192.0.2.1", now - LAPTOP_QUIET_MS - 5000);
  noteLaptop("kiosk-2", "192.0.2.2", now - 30_000);
  assert.deepEqual(players(), [{ profile: his, id: "his", off: "kiosk-1" }, { profile: "child_b", id: "hers" }]);
  forgetMachines(); forgetSeen();
});

test("a profile with no speaker chosen is a problem", async () => {
  const r = await checkMaContract(fakeMa(), input({ players: [{ profile: "p2", id: "" }] }));
  assert.equal(r.ok, false);
  assert.match(r.problems[0], /p2/);
});

test("a stored start track MA does not recognise is a problem (start_item, 2.10)", async () => {
  const ma = fakeMa({ tracks: { "qobuz:a1": [{ item_id: "9101", uri: "qobuz--abc://track/9101" }], "library:175": [{ item_id: "603", uri: "library://track/603" }] } });
  const r = await checkMaContract(ma, input());
  assert.equal(r.ok, false);
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /qobuz:\/\/album\/a1/);
});

test("a record MA cannot find is a problem, and the others are still checked", async () => {
  const ma = fakeMa({ tracks: { "library:175": [{ item_id: "603", uri: "library://track/603" }] } });
  const r = await checkMaContract(ma, input());
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /qobuz:\/\/album\/a1/);
  assert.equal(r.checked.albums, 2);
});

test("MA not answering at all is one problem, not a throw", async () => {
  const ma = { ...fakeMa(), command: async () => { throw new Error("not connected"); }, albumTracks: async () => { throw new Error("not connected"); } };
  const r = await checkMaContract(ma, input());
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /not connected/.test(p)));
});

// ── where the answer goes ────────────────────────────────────────────────────────────────

import { metricsText } from "./metrics.ts";
import { healthDiscoveryPayload, healthState } from "./haBridge.ts";

const report = (problems: string[]) => ({ at: 0, maVersion: "2.10.14", ok: problems.length === 0, problems, off: [], checked: { players: 2, albums: 4 } });

test("/metrics says whether the MA check passed, and how many problems it found", () => {
  const good = metricsText({ review: { waiting: 0, flagged: 0 }, contract: report([]) });
  assert.match(good, /^platebunken_ma_contract_ok 1$/m);
  assert.match(good, /^platebunken_ma_contract_problems 0$/m);
  const bad = metricsText({ review: { waiting: 0, flagged: 0 }, contract: report(["a", "b"]) });
  assert.match(bad, /^platebunken_ma_contract_ok 0$/m);
  assert.match(bad, /^platebunken_ma_contract_problems 2$/m);
});

test("/metrics leaves the MA lines out until the first check has run", () => {
  assert.doesNotMatch(metricsText({ review: { waiting: 0, flagged: 0 } }), /ma_contract/);
});

test("/metrics has the disk, and each kiosk's page by the laptop's name", () => {
  const base = { review: { waiting: 0, flagged: 0 } };
  const m = metricsText({ ...base, disk: { freeBytes: 5, sizeBytes: 9 }, pages: [{ kiosk: "kiosk-1", answers: true, old: true, version: null }, { kiosk: "kiosk-2", answers: false, old: false, version: "1.2.3" }] });
  assert.match(m, /^platebunken_disk_free_bytes 5$/m);
  assert.match(m, /^platebunken_kiosk_page_answers{kiosk="kiosk-1"} 1$/m);
  assert.match(m, /^platebunken_kiosk_page_old{kiosk="kiosk-1",version="older"} 1$/m);
  assert.match(m, /^platebunken_kiosk_page_answers{kiosk="kiosk-2"} 0$/m);
  assert.doesNotMatch(m, /page_old{kiosk="kiosk-2"/, "a page that does not answer has no release");
  assert.doesNotMatch(metricsText({ ...base, disk: null }), /disk|page/);
});

test("HA gets one problem sensor for the server, ON with the reasons when the check fails", () => {
  const d = healthDiscoveryPayload("0.9.15") as { dev: { ids: string[] }; cmps: Record<string, Record<string, unknown>> };
  const [id, sensor] = Object.entries(d.cmps)[0];
  assert.equal(sensor.p, "binary_sensor");
  assert.equal(sensor.device_class, "problem");
  assert.equal(sensor.unique_id, id);
  assert.ok(sensor.json_attributes_topic);
  assert.deepEqual(JSON.parse(healthState(report([]))), { problem: "OFF", problems: [], ma_version: "2.10.14" });
  assert.equal(JSON.parse(healthState(report(["speaker gone"]))).problem, "ON");
});
