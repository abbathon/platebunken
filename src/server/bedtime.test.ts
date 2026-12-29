/** Bedtime (bedtime.ts): the rule by the clock and the calendar, whose it is to set, and what the server itself lets begin. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

process.env.NOTE_PIN = "246810";
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;
const { openStore } = await import("../store/db.ts");
const { createProfile } = await import("../store/profiles.ts");
const { ensureProfile } = await import("../store/crate.ts");
const { createApp } = await import("./app.ts");
const { config } = await import("./config.ts");
const { load, save, PARENT_SETTINGS } = await import("./settings.ts");
const { pressTonight } = await import("./bedtime.ts");
const { createRomm } = await import("./romm.ts");
const { bedtimeOf, clockOf, exceptionOf, nightOf, press } = await import("./bedtime.ts");

const KID = config.profile.id, SIS = "child_b";
/** Local time, as the server reads it. */
const at = (s: string) => new Date(s);
const his = { from: "19:00", until: "07:00", starts: "2027-01-04" }, hers = { ...his, from: "20:00" };

test("a holiday has no limits, and bedtime begins by itself on the evening of its day", () => {
  for (const t of ["2026-12-25T19:00", "2026-12-31T23:59", "2027-01-01T02:00", "2027-01-03T23:30", "2027-01-04T00:30", "2027-01-04T06:59", "2027-01-04T18:59"]) {
    assert.equal(nightOf(his, at(t)).asleep, false, `his ${t}`);
    assert.equal(nightOf(hers, at(t)).asleep, false, `hers ${t}`);
  }
  assert.equal(nightOf(his, at("2027-01-04T19:00")).asleep, true);
  assert.equal(nightOf(hers, at("2027-01-04T19:00")).asleep, false, "an hour later for her");
  assert.equal(nightOf(hers, at("2027-01-04T20:00")).asleep, true);
  for (const t of ["2027-01-04T23:59", "2027-01-05T00:00", "2027-01-05T06:59", "2027-02-01T03:00"]) assert.equal(nightOf(his, at(t)).asleep, true, t);
  assert.equal(nightOf(his, at("2027-01-05T07:00")).asleep, false, "awake at seven");
});

test("it says so five minutes before, and not in a holiday", () => {
  assert.equal(nightOf(his, at("2027-01-04T18:54")).soon, null);
  assert.equal(nightOf(his, at("2027-01-04T18:55")).soon, 5);
  assert.equal(nightOf(his, at("2027-01-04T18:59")).soon, 1);
  assert.equal(nightOf(his, at("2027-01-04T19:00")).soon, null);
  assert.equal(nightOf(his, at("2027-01-03T18:57")).soon, null);
  assert.equal(nightOf(his, at("2027-01-04T19:12")).slept, 12);
  assert.equal(nightOf(his, at("2027-01-05T00:10")).slept, 310);
});

test("none set, or one that makes no sense, is no bedtime", () => {
  assert.deepEqual(nightOf(null, at("2027-01-05T03:00")), { asleep: false, until: null, slept: null, soon: null });
  assert.deepEqual(bedtimeOf({ from: "19:00", until: "07:00" }), { from: "19:00", until: "07:00", starts: null });
  for (const bad of [null, "19", {}, { from: "19:00" }, { from: "25:00", until: "07:00" }, { from: "19:00", until: "19:00" }, { ...his, starts: "2027-02-31" }, { ...his, starts: "" }, { ...his, starts: 4 }]) {
    assert.equal(bedtimeOf(bad), null, JSON.stringify(bad));
  }
});

const t0 = "2027-01-05T";
test("longer tonight: half an hour more at each press, two hours at most, and the next evening is as before", () => {
  let e = press("longer", his, null, at(`${t0}15:00`))!;
  assert.deepEqual([clockOf(e.from), clockOf(e.until)], ["19:30", "07:00"]);
  for (const [t, asleep] of [["19:00", false], ["19:29", false], ["19:30", true], ["23:59", true]] as const) assert.equal(nightOf(his, at(t0 + t), e).asleep, asleep, t);
  assert.equal(nightOf(his, at(`${t0}18:57`), e).soon, null, "not said at the old time");
  assert.equal(nightOf(his, at(`${t0}19:25`), e).soon, 5);
  assert.equal(nightOf(his, at("2027-01-06T06:59"), e).asleep, true);
  assert.equal(nightOf(his, at("2027-01-06T07:00"), e).asleep, false);
  assert.equal(nightOf(his, at("2027-01-06T19:00"), e).asleep, true, "over by itself");
  assert.equal(exceptionOf(e, at("2027-01-06T07:00")), null);
  for (let i = 0; i < 9; i++) e = press("longer", his, e, at(`${t0}15:00`))!;
  assert.equal(clockOf(e.from), "21:00");
});

test("longer when it sleeps already counts from now, past midnight too, and never past the morning", () => {
  assert.equal(clockOf(press("longer", his, null, at(`${t0}20:10`))!.from), "20:40");
  const e = press("longer", his, null, at("2027-01-06T00:30"))!;
  assert.deepEqual([clockOf(e.from), nightOf(his, at("2027-01-06T00:45"), e).asleep, nightOf(his, at("2027-01-06T01:00"), e).asleep], ["01:00", false, true]);
  const late = press("longer", his, null, at("2027-01-06T06:50"))!;
  assert.deepEqual([clockOf(late.from), nightOf(his, at("2027-01-06T06:58"), late).asleep, nightOf(his, at("2027-01-06T06:58"), late).soon], ["07:00", false, null]);
});

test("longer has nothing to move without a bedtime this evening", () => {
  assert.equal(press("longer", null, null, at(`${t0}15:00`)), undefined);
  assert.equal(press("longer", his, null, at("2027-01-03T18:00")), undefined, "a holiday");
  assert.equal(press("longer", null, press("now", null, null, at(`${t0}15:00`))!, at(`${t0}15:05`)), null, "but it wakes what a press put to sleep");
});

test("sleep now: until the morning, in a holiday and with no bedtime too; pressed again changes nothing", () => {
  for (const b of [his, null]) {
    const e = press("now", b, null, at("2026-12-30T17:00"))!;
    assert.deepEqual([nightOf(b, at("2026-12-30T17:00"), e).asleep, nightOf(b, at("2026-12-30T17:20"), e).slept, nightOf(b, at("2026-12-31T06:59"), e).asleep, nightOf(b, at("2026-12-31T07:00"), e).asleep], [true, 20, true, false]);
    assert.equal(press("now", b, e, at("2026-12-30T17:20")), undefined, "a round gets its last minutes once");
    assert.equal(press("normal", b, e, at("2026-12-30T17:20")), null);
  }
  assert.equal(press("now", his, null, at(`${t0}05:00`)), undefined, "it sleeps at five already");
  const e = press("longer", his, press("now", his, null, at(`${t0}18:00`))!, at(`${t0}18:10`))!;
  assert.deepEqual([nightOf(his, at(`${t0}18:10`), e).asleep, clockOf(e.from)], [false, "19:30"], "the last press holds");
  assert.equal(press("normal", his, null, at(`${t0}18:00`)), undefined);
});

test("a stored exception that makes no sense is none", () => {
  const now = at(`${t0}18:00`), n = now.getTime(), h = 3_600_000;
  for (const bad of [null, {}, { kind: "x", from: n, until: n + h }, { kind: "now", from: n, until: n - h }, { kind: "now", from: "1", until: n + h }, { kind: "now", from: n, until: n + 400 * h }, { kind: "longer", from: n + 90 * h, until: n + 99 * h }]) assert.equal(exceptionOf(bad, now), null, JSON.stringify(bad));
  // The day in October with 25 hours, just after it woke.
  const long = press("now", his, null, at("2027-10-30T07:01"))!;
  assert.equal(nightOf(his, at("2027-10-30T07:02"), long).asleep, true);
});

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (min: number) => { const d = new Date(Date.now() + min * 60_000); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

test("the parent sets it for each child, a kiosk cannot, and no game begins while it holds", async (t) => {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "his"); createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  save(db, { gamesEnabled: true }, KID); save(db, { gamesEnabled: true }, SIS);
  const romm = createRomm({ url: "http://romm.example", token: "x", collectionId: 1 }, (async () => Response.json({ items: [], total: 0 })) as unknown as typeof fetch);
  const server = createServer(createApp(db, { romm }));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r)); t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const put = (who: string, bedtime: unknown, pin = true) => fetch(`${base}/api/review/bedtime?profile=${who}`, { method: "PUT", headers: { "content-type": "application/json", ...(pin ? { "x-platebunken-pin": "246810" } : {}) }, body: JSON.stringify({ bedtime }) });
  const night = async (who: string) => (await (await fetch(`${base}/api/bedtime?profile=${who}`)).json()) as { asleep: boolean; until: string | null; hours: unknown; tonight: { kind: string } | null };

  assert.deepEqual([(await night(KID)).asleep, (await night(KID)).hours, load(db, KID).bedtime], [false, null, null], "none from the start");
  assert.equal((await put(KID, his, false)).status, 401);
  assert.ok(PARENT_SETTINGS.includes("bedtime"));
  assert.equal((await fetch(`${base}/api/settings`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ bedtime: null }) })).status, 401);

  const now = { from: clock(-10), until: clock(60), starts: null };
  assert.equal((await put(KID, now)).status, 200);
  assert.equal((await night(KID)).asleep, true);
  assert.equal((await night(SIS)).asleep, false, "one child's is not the other's");
  const play = (who: string) => fetch(`${base}/games/play?rom=1&profile=${who}&back=%2F`, { redirect: "manual" });
  assert.equal((await play(KID)).status, 302, "the way back");
  assert.notEqual((await play(SIS)).status, 302);
  // What was on keeps its place all the same: the page needs its other routes to do so.
  assert.equal((await fetch(`${base}/api/games?profile=${KID}`)).status, 200);

  // Tonight's exception goes before the hours, in the game's door too, and is told to the tablet; new hours end it.
  assert.equal(pressTonight(db, KID, "longer"), true);
  assert.deepEqual([(await night(KID)).asleep, (await night(KID)).tonight?.kind], [false, "longer"]);
  assert.notEqual((await play(KID)).status, 302);
  assert.equal((await fetch(`${base}/api/settings`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ bedtimeTonight: null }) })).status, 401, "a kiosk cannot write it");
  assert.equal((await put(KID, now)).status, 200);
  assert.deepEqual([(await night(KID)).asleep, (await night(KID)).tonight], [true, null]);

  assert.equal((await put(KID, { from: "7", until: "8" })).status, 400);
  assert.equal((await night(KID)).asleep, true, "nonsense changes nothing");
  assert.equal((await put(KID, null)).status, 200);
  assert.equal((await night(KID)).asleep, false);
});
