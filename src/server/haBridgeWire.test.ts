/**
 * The bridge on the wire, against a broker made of a socket (haBridge.ts, mqtt.ts): what is
 * published and when, and that the sleep timer's buttons reach the timer only for a profile
 * whose own kiosk has one. No Music Assistant and no speaker: the timer here is a recorder.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Socket } from "node:net";
import type { AddressInfo } from "node:net";

delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const crateStore = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { createAlarmRunner } = await import("./alarmRunner.ts");
const { createPlayGate } = await import("./playGate.ts");
const { config } = await import("./config.ts");
const { startHaBridge } = await import("./haBridge.ts");
const { forgetMachines, recordMachine } = await import("./machine.ts");
const { commandState, forgetCommands, queueCommand } = await import("./kioskCommands.ts");
const { encodePublish, parsePublish, readPackets } = await import("./mqtt.ts");

const { load, save } = await import("./settings.ts");
const { asleepNow } = await import("./bedtime.ts");

const KID = config.profile.id;
const SIS = "kid_b";
type Msg = { topic: string; payload: string; retain: boolean };

/** Just enough broker: it accepts the login, keeps what is published, and can say something back. */
async function broker(t: { after: (fn: () => void) => void }) {
  const got: Msg[] = [];
  let client: Socket | null = null;
  const server = createServer((s) => {
    client = s;
    let buf = Buffer.alloc(0);
    s.on("data", (chunk) => {
      const r = readPackets(Buffer.concat([buf, chunk]));
      buf = Buffer.from(r.rest);
      for (const p of r.packets) {
        if (p.type === 1) s.write(Buffer.from([0x20, 2, 0, 0]));                 // CONNACK, accepted
        else if (p.type === 8) s.write(Buffer.from([0x90, 5, p.body[0], p.body[1], 0, 0, 0])); // SUBACK
        else if (p.type === 3) got.push({ ...parsePublish(p), retain: (p.flags & 1) === 1 });
      }
    });
    s.on("error", () => {});
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => { client?.destroy(); server.close(); });
  return {
    port: (server.address() as AddressInfo).port,
    got,
    say: (topic: string, payload: string, retained = false) => client!.write(encodePublish(topic, payload, retained)),
  };
}

const until = async (what: string, ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ok(), what);
};
const settle = () => new Promise((r) => setTimeout(r, 60));

async function fixture(t: { after: (fn: () => void) => void }, playing?: string[]) {
  const db = openStore(":memory:");
  crateStore.ensureProfile(db, KID, "Kid A");
  createProfile(db, { id: SIS, label: "Kid B", gate: "open-with-review", text: true, search: true });
  crateStore.upsertAlbum(db, { uri: "qobuz://album/1", provider: "qobuz", itemId: "1", artist: "Artist", title: "Album", year: 2000, coverProxyId: "cover1", explicit: false });
  const did: string[] = [];
  const room = {
    ready: () => true, playerNow: async () => ({ state: "idle", volume: 20 }),
    setVolume: async () => { did.push("volume"); }, play: async () => { did.push("play"); },
    pause: async () => { did.push("pause"); }, announce: async () => { did.push("announce"); return true; },
  };
  const alarm = createAlarmRunner(db, { url: async () => null, asked: async () => false }, createPlayGate(db, async () => null), { room: room as never });
  const pressed: string[] = [];
  const sleep = {
    start: async (pid: string) => { pressed.push(`start ${pid}`); return false; },
    cancel: async (pid: string) => { pressed.push(`cancel ${pid}`); },
    view: () => ({ on: false, mode: null, progress: 0, fading: false, asleep: false }),
    endsAt: () => null,
    tick: async () => {},
  };
  forgetMachines();
  const b = await broker(t);
  const ha = startHaBridge(db, alarm, { host: "127.0.0.1", port: b.port, username: "", password: "", prefix: "homeassistant" }, "0.9.19",
    { sleep, coverBase: "http://ma.example:8095", disk: () => ({ freeBytes: 14e9, sizeBytes: 50e9, low: false }),
      ...(playing && { radio: { stations: () => null, room: { playerOf: (p: string) => p, now: (p: string) => ({ state: playing.includes(p) ? "playing" : "paused", uri: null }) } as never } }) });
  t.after(() => ha.close());
  await until("the bridge announces itself", () => b.got.some((m) => m.topic === "platebunken/server/disk"));
  await settle();
  return { db, ha, did, pressed, ...b };
}

const topicsOf = (got: Msg[]) => got.map((m) => m.topic);

test("on connect: discovery before any state, everything retained, and one of each", async (t) => {
  const { got } = await fixture(t);
  const all = topicsOf(got);
  assert.deepEqual(all.filter((x) => x !== "platebunken/status").sort(), [
    "homeassistant/device/platebunken_server/config",
    `homeassistant/device/platebunken_${KID}/config`,
    `homeassistant/device/platebunken_${SIS}/config`,
    "platebunken/server/disk",
    "platebunken/server/review",
    ...[KID, SIS].flatMap((p) => [`platebunken/${p}/alarm/state`, `platebunken/${p}/kiosk/order`, `platebunken/${p}/kiosk/state`, `platebunken/${p}/played/state`, `platebunken/${p}/room/state`, `platebunken/${p}/week/state`]),
  ].sort());
  assert.ok(got.every((m) => m.retain));
  const firstState = all.findIndex((x) => x.endsWith("/state"));
  assert.ok(all.slice(firstState).every((x) => !x.endsWith("/config")), "HA knows the entities before their states arrive");
  // The wall has the sleep timer; the crate's device does not.
  const cmps = (pid: string) => Object.keys(JSON.parse(got.find((m) => m.topic === `homeassistant/device/platebunken_${pid}/config`)!.payload).cmps);
  assert.ok(cmps(SIS).includes(`platebunken_${SIS}_sleep_start`));
  assert.ok(!cmps(KID).some((k) => k.includes("sleep")));
  // Nobody has played anything: no cover address is published, so HA fetches nothing.
  assert.ok(!all.some((x) => x.endsWith("/played/cover")));
});

test("a tick with nothing new publishes nothing; a play, a kiosk report and a longer queue publish only their own topic", async (t) => {
  const { db, ha, got } = await fixture(t);
  const from = () => got.length;
  let n = from();
  ha.sync(); ha.sync();
  await settle();
  assert.deepEqual(topicsOf(got.slice(n)), []);

  n = from();
  crateStore.appendPlay(db, KID, "qobuz://album/1", 1);
  ha.sync();
  await until("the play is told", () => got.length >= n + 2);
  assert.deepEqual(topicsOf(got.slice(n)), [`platebunken/${KID}/played/state`, `platebunken/${KID}/played/cover`]);
  assert.equal(got.at(-1)!.payload, "http://ma.example:8095/imageproxy/cover1?size=512");
  assert.equal(JSON.parse(got.at(-2)!.payload).last, "Album — Artist");

  n = from();
  recordMachine({ battery: { level: 57, status: "Charging", health: 74, cycles: 1, limitStart: 55, limitEnd: 60 }, system: null }, Date.now(), { id: "kiosk-2", profile: SIS });
  ha.sync(); ha.sync();
  await until("the report is told", () => got.length >= n + 1);
  await settle();
  assert.deepEqual(topicsOf(got.slice(n)), [`platebunken/${SIS}/kiosk/state`]);
  assert.deepEqual([JSON.parse(got.at(-1)!.payload).battery, JSON.parse(got.at(-1)!.payload).charging], [57, "ON"]);

  n = from();
  crateStore.suggest(db, "qobuz://album/1", "similar");
  ha.sync();
  await until("the queue is told", () => got.length >= n + 1);
  assert.deepEqual(got.slice(n).map((m) => [m.topic, m.payload]), [["platebunken/server/review", '{"waiting":1,"flagged":0}']]);
});

test("HA restarting gets everything again", async (t) => {
  const { got, say } = await fixture(t);
  const n = got.length;
  // The bridge waits a random moment, as HA's docs ask; here, none.
  const random = Math.random;
  Math.random = () => 0;
  t.after(() => { Math.random = random; });
  say("homeassistant/status", "online");
  await until("announced again", () => got.slice(n).some((m) => m.topic === "platebunken/server/review"));
  assert.equal(got.slice(n).filter((m) => m.topic.endsWith("/config")).length, 3);
});

test("the moon from HA: her wall's timer is pressed; his kiosk has none, so his is refused; and nothing is ever played", async (t) => {
  const { pressed, did, say } = await fixture(t);
  say(`platebunken/${SIS}/sleep/set/start`, "PRESS");
  await until("start reaches the timer", () => pressed.length === 1);
  say(`platebunken/${SIS}/sleep/set/cancel`, "PRESS");
  await until("cancel reaches the timer", () => pressed.length === 2);
  say(`platebunken/${KID}/sleep/set/start`, "PRESS");       // an approval profile: 403 on its kiosk too
  say(`platebunken/nobody/sleep/set/start`, "PRESS");
  say(`platebunken/${SIS}/sleep/set/start`, "30");          // not a press
  say(`platebunken/${SIS}/sleep/set/play`, "PRESS");
  say(`platebunken/${SIS}/room/set/ceiling`, "100");        // there is no such door
  await settle();
  assert.deepEqual(pressed, [`start ${SIS}`, `cancel ${SIS}`]);
  assert.deepEqual(did, [], "no command went to a speaker");
});

test("a kiosk's buttons from HA: queued for the laptop that shows the child, and never over a command that waits", async (t) => {
  const { say } = await fixture(t);
  forgetCommands();
  t.after(forgetCommands);
  const report = { battery: { level: 57, status: "Full", health: 74, cycles: 1, limitStart: null, limitEnd: null }, system: null };
  recordMachine(report, Date.now(), { id: "kiosk-1", profile: null });
  recordMachine(report, Date.now(), { id: "kiosk-2", profile: SIS });
  say(`platebunken/${SIS}/kiosk/set/reload`, "PRESS");
  await until("the reload waits for her laptop", () => commandState("kiosk-2")?.command === "reload");
  assert.equal(commandState("kiosk-1"), null);
  queueCommand("kiosk-1", "restart");
  say(`platebunken/${KID}/kiosk/set/wake`, "PRESS");
  say(`platebunken/${SIS}/kiosk/set/restart`, "PRESS");
  say("platebunken/nobody/kiosk/set/reload", "PRESS");
  await settle();
  assert.equal(commandState("kiosk-1")?.command, "restart", "what the parent asked for in /admin stands");
  assert.equal(commandState("kiosk-2")?.command, "reload");
});

test("a restart from HA is queued and told; one the broker has kept is nobody's press, so a reconnect restarts nothing", async (t) => {
  const { say, got } = await fixture(t);
  forgetCommands();
  t.after(forgetCommands);
  recordMachine({ battery: null, system: { lastUpgrade: null, pending: 0, pendingSecurity: 0, rebootNeeded: false } } as never, Date.now(), { id: "kiosk-2", profile: SIS });
  const order = () => JSON.parse(got.findLast((m) => m.topic === `platebunken/${SIS}/kiosk/order`)!.payload).text as string | null;
  assert.equal(order(), null);
  say(`platebunken/${SIS}/kiosk/set/restart`, "PRESS", true);
  say(`platebunken/${SIS}/bedtime/set/now`, "PRESS", true);
  await settle();
  assert.equal(commandState("kiosk-2"), null);
  say(`platebunken/${SIS}/kiosk/set/restart`, "PRESS");
  await until("it is told", () => /start nettleseren på nytt: sendt$/.test(order() ?? ""));
  assert.equal(commandState("kiosk-2")?.command, "restart");
  say(`platebunken/${SIS}/kiosk/set/reload`, "PRESS");
  await until("the refusal too", () => /ikke sendt, en annen ordre venter$/.test(order() ?? ""));
  say(`platebunken/${KID}/kiosk/set/reload`, "PRESS");
  await until("and a laptop that is not there", () => got.some((m) => m.topic === `platebunken/${KID}/kiosk/order` && /har ikke meldt seg/.test(m.payload)));
});

test("Sov nå and Vanlig leggetid from HA: that child's things sleep and wake again, and the hours are never touched", async (t) => {
  const { db, say, got } = await fixture(t);
  const hours = { from: "20:00", until: "07:00", starts: "2999-01-04" };
  save(db, { bedtime: hours }, SIS);
  const told = (p: string) => JSON.parse(got.findLast((m) => m.topic === `platebunken/${p}/room/state`)!.payload).bedtime;
  say(`platebunken/${SIS}/bedtime/set/now`, "PRESS");
  await until("she sleeps", () => told(SIS).state === "sover" && told(SIS).tonight === "sov nå");
  assert.deepEqual([asleepNow(db, SIS), asleepNow(db, KID), load(db, SIS).bedtime], [true, false, hours]);
  say(`platebunken/${SIS}/bedtime/set/normal`, "PRESS");
  await until("and wakes", () => told(SIS).tonight === null);
  assert.deepEqual([asleepNow(db, SIS), load(db, SIS).bedtime], [false, hours]);
});

test("a reboot from HA is refused while that child's music plays; the browser may be restarted all the same", async (t) => {
  const { say, got } = await fixture(t, [SIS]);
  forgetCommands();
  t.after(forgetCommands);
  recordMachine({ battery: null, system: null }, Date.now(), { id: "kiosk-2", profile: SIS });
  say(`platebunken/${SIS}/kiosk/set/reboot`, "PRESS");
  await until("the reason is told", () => got.some((m) => m.topic === `platebunken/${SIS}/kiosk/order` && /maskinen på nytt: ikke sendt, det spilles musikk/.test(m.payload)));
  assert.equal(commandState("kiosk-2"), null);
  say(`platebunken/${SIS}/kiosk/set/restart`, "PRESS");
  await until("restarted", () => commandState("kiosk-2")?.command === "restart");
});

test("the school plan: the retained message counts, an empty one takes it away, and only a wall has one", async (t) => {
  const { db, say } = await fixture(t);
  const { skoleplan } = await import("../store/skoleplan.ts");
  const plan = JSON.stringify({ v: 1, updated: new Date().toISOString(), days: [{ date: "2999-01-04", source: "plan", gym: true, lessons: [{ from: "08:30", to: "09:15", subject: "Norsk" }] }] });
  say(`platebunken/${KID}/school/plan`, plan, true);
  say("platebunken/nobody/school/plan", plan, true);
  say(`platebunken/${SIS}/school/plan`, plan, true);
  await until("the plan is kept", () => skoleplan(db, SIS)?.days.length === 1);
  assert.equal(skoleplan(db, KID), null);
  say(`platebunken/${SIS}/school/plan`, "not json");
  await settle();
  assert.equal(skoleplan(db, SIS)?.days[0].gym, true, "the one we have stands");
  say(`platebunken/${SIS}/school/plan`, "");
  await until("taken away", () => skoleplan(db, SIS) === null);
});
