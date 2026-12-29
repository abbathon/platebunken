/**
 * The first lines of /admin (needs.ts): what waits for the parent, and what is wrong, now.
 *
 * The music check says its problems as text (maContract.ts, alarmRunner.ts, disk.ts), and this reads
 * them back. So the lines here are made by the real ones: new words there fail here, and do not end
 * as English on the parent's phone.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const k of ["MA_HOST", "MA_TOKEN", "PLAYER_ID_PRIMARY"]) delete process.env[k];
const { openStore } = await import("../store/db.ts");
const crate = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const chat = await import("../store/chat.ts");
const { block } = await import("../store/blocks.ts");
const { checkMaContract, contractInput } = await import("./maContract.ts");
const { createAlarmRunner } = await import("./alarmRunner.ts");
const { setAlarmParent } = await import("../alarm/store.ts");
const { diskProblems } = await import("./disk.ts");
const { forgetMachines, recordMachine } = await import("./machine.ts");
const { LAPTOP_QUIET_MS, forgetSeen, noteLaptop } = await import("./pageSeen.ts");
const { press } = await import("../store/bedtime.ts");
const { needsNow, tonightOf, troubleOf } = await import("./needs.ts");
const { save } = await import("./settings.ts");
const { config } = await import("./config.ts");

const KID = config.profile.id, SIS = "child_b";

function home() {
  const db = openStore(":memory:");
  crate.ensureProfile(db, KID, "child A");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  for (const n of [1, 2, 3, 4]) {
    crate.upsertAlbum(db, { uri: `qobuz://album/${n}`, provider: "qobuz", itemId: String(n), artist: `Artist ${n}`, title: `Album ${n}`, year: 2000, coverProxyId: null, explicit: false });
    crate.setTracks(db, `qobuz://album/${n}`, [{ n: 1, title: "One", uri: `qobuz://track/${n}` }]);
    crate.suggest(db, `qobuz://album/${n}`, "seed");
  }
  crate.approve(db, KID, "qobuz://album/1");
  crate.release(db, KID, 1);
  return db;
}
const quiet = { contract: null, disk: null, videos: 0 };

test("a quiet home has nothing in it but what waits in the queue, and no blocked record", () => {
  const db = home();
  crate.addFlag(db, "qobuz://album/2", "words", "test");
  block(db, { kind: "album", artist: "Artist 3", title: "Album 3" });
  const n = needsNow(db, quiet);
  assert.deepEqual([n.queue, n.videos, n.asked, n.music, n.disk], [{ waiting: 2, flagged: 1 }, 0, [], null, null]);
  assert.match(n.version, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(n.bedtime.map((b) => [b.profile, b.tonight]), [[KID, "none"], [SIS, "none"]]);
});

test("what she has asked for is there until it is ticked off", () => {
  const db = home();
  chat.ensureChat(db, SIS);
  const ask = chat.presets(db, SIS).find((p) => p.request)!, dad = chat.parentContact(db, SIS)!;
  assert.ok(chat.sendFromWall(db, SIS, { contactId: dad.id, presetId: ask.id }).ok);
  const [a] = needsNow(db, quiet).asked;
  assert.deepEqual([a!.profile, a!.n], [SIS, 1]);
  chat.tickTodo(db, SIS, chat.todos(db, SIS)[0]!.id, true);
  assert.deepEqual(needsNow(db, quiet).asked, []);
});

test("the disk is named only while it is almost full", () => {
  const db = home();
  assert.equal(needsNow(db, { ...quiet, disk: { freeBytes: 9e10, sizeBytes: 1e11, low: false } }).disk, null);
  assert.deepEqual(needsNow(db, { ...quiet, disk: { freeBytes: 1e9, sizeBytes: 1e11, low: true } }).disk, { freeBytes: 1e9 });
  assert.equal(troubleOf(db, diskProblems({ freeBytes: 1e9, sizeBytes: 1e11, low: true })[0]!), null, "and not once more by the music check");
});

test("bedtime tonight: asleep, this evening, from a later day, or none", () => {
  const b = { from: "19:00", until: "07:00", starts: "2027-01-04" };
  const at = (s: string) => new Date(`${s}:00`);
  assert.equal(tonightOf(null, at("2027-01-04T12:00")), "none");
  assert.equal(tonightOf(b, at("2027-01-03T20:00")), "later");
  assert.equal(tonightOf(b, at("2027-01-04T02:00")), "tonight", "the night to its first day is still free");
  assert.equal(tonightOf(b, at("2027-01-04T20:00")), "asleep");
  assert.equal(tonightOf({ ...b, starts: null }, at("2027-01-05T12:00")), "tonight");
  const now = at("2027-01-03T18:00"), e = press("now", b, null, now);
  assert.deepEqual([tonightOf(b, now, e), tonightOf(null, now, e)], ["asleep", "asleep"], "a press goes before the hours");
});

const contract = (db: ReturnType<typeof home>, ma: object) => checkMaContract(ma as never, contractInput(db));
const kinds = (db: ReturnType<typeof home>, r: { problems: string[] }) => needsNow(db, { ...quiet, contract: { at: 5, maVersion: null, ok: false, off: [], checked: { players: 0, albums: 0 }, ...r } }).music!.troubles;

test("every line of the music check is read back, for the child it is about", async () => {
  const db = home();
  save(db, { playerId: "gone" }, KID);
  const deaf = { info: null, command: async () => [{ player_id: "here" }], albumTracks: async () => [] };
  assert.deepEqual(kinds(db, await contract(db, deaf)), [
    { kind: "speaker", profile: KID, gone: true, unheard: true }, { kind: "speaker", profile: SIS, gone: false },
    { kind: "record", profile: KID, uri: "qobuz://album/1", title: "Album 1" },
  ]);
  const other = { ...deaf, albumTracks: async () => [{ item_id: "9", uri: "qobuz://track/9" }] };
  const broken = { ...deaf, albumTracks: async () => { throw new Error("no: such thing"); } };
  for (const ma of [other, broken]) assert.deepEqual(kinds(db, await contract(db, ma)).at(-1), { kind: "record", profile: KID, uri: "qobuz://album/1", title: "Album 1" });
  const silent = { ...deaf, command: async () => { throw new Error("closed"); } };
  assert.deepEqual(kinds(db, await contract(db, silent))[0], { kind: "ma" });
  assert.deepEqual(kinds(db, { problems: ["MA unreachable: connect ECONNREFUSED", "something: new altogether"] }), [{ kind: "ma" }, { kind: "other", text: "something: new altogether" }]);
});

test("what the parent has put right since the check is not said again", async () => {
  const db = home();
  save(db, { playerId: "gone" }, KID);
  const r = await contract(db, { info: null, command: async () => [], albumTracks: async () => [] });
  assert.equal(kinds(db, r).length, 3);
  save(db, { playerId: "here" }, KID);
  save(db, { playerId: "hers" }, SIS);
  crate.withdraw(db, KID, "qobuz://album/1");
  assert.deepEqual(kinds(db, r), []);
});

test("a speaker that is gone asks for another one only while its kiosk is on (2026-12-28)", async () => {
  const db = home();
  save(db, { playerId: "gone" }, KID); save(db, { playerId: "here" }, SIS);
  const said = async () => kinds(db, r).filter((x) => x.kind === "speaker");
  const hear = (agoMs: number) => {
    forgetMachines(); forgetSeen();
    recordMachine({ battery: { level: 58, status: "Not charging", health: null, cycles: null, limitStart: null, limitEnd: null }, system: null }, Date.now(), { id: "kiosk-1", profile: null });
    noteLaptop("kiosk-1", "192.0.2.1", Date.now() - agoMs);
  };
  hear(20_000);
  const r = await contract(db, { info: null, command: async () => [{ player_id: "here" }], albumTracks: async () => [] });
  assert.deepEqual(await said(), [{ kind: "speaker", profile: KID, gone: true }]);
  hear(LAPTOP_QUIET_MS + 5000);
  assert.deepEqual(await said(), [], "switched off since the check: the page says that the kiosk is silent, and that is all");
  forgetMachines(); forgetSeen();
  assert.deepEqual(await said(), [{ kind: "speaker", profile: KID, gone: true, unheard: true }], "a server that has just started cannot tell");
});

test("an alarm whose chime cannot be played is read back too", async () => {
  const db = home();
  setAlarmParent(db, SIS, { enabled: true, time: "07:00", days: "alle" });
  const runner = createAlarmRunner(db, { url: async () => null, served() {} } as never, {} as never);
  assert.deepEqual(kinds(db, { problems: await runner.problems() }), [{ kind: "chime", profile: SIS }]);
  // A ring that went wrong takes a speaker and a night to make; its words are held against the source.
  const source = readFileSync(new URL("./alarmRunner.ts", import.meta.url), "utf8");
  for (const said of ["at the last ring", "a station played instead", "the music went on", "NOTHING was heard"]) assert.ok(source.includes(said), said);
  const ring = (heard: string) => `${SIS}: at the last ring the chime could not be played; ${heard}`;
  assert.deepEqual(kinds(db, { problems: [ring("a station played instead"), ring("the music went on"), ring("NOTHING was heard"),
    "kid_a: at the last ring nothing could be played in time; it sounded, 45 s late", ring("NOTHING was heard so far, and it is still trying"), ring("a station played instead, 45 s late")] })
    .map((x) => x.kind === "ring" && x.heard), ["station", "music", null, "late", "trying", "station"]);
});
