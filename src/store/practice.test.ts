/**
 * Her practice (practice.ts): each finished round of a game, her stars per game and level, what
 * comes back another day, and the week's summary for the parent. The rule itself: stars.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { createProfile, profileSettings, setProfileSettings } from "./profiles.ts";
import { freshStart } from "./onboarding.ts";
import { playedAt, practiceState, practiceSummary, recordLeft, recordRound, type Round } from "./practice.ts";

const SIS = "child_b";
const fresh = () => {
  const db = openStore(":memory:");
  createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
};
type Db = ReturnType<typeof fresh>;
const day = (d: number, h = 16) => new Date(2026, 11, d, h);
const round = (over: Partial<Round> = {}): Round => ({ game: "regn", subject: "matte", level: 2, right: 7, asked: 10, seconds: 200, ...over });
const stars = (db: Db, at = day(24)) => practiceState(db, SIS, at).stars;

/** Rounds as every version up to 0.9.62 stored them: [game, level, right, day]. */
const before = (db: Db, rows: [string, number, number, number][]) => setProfileSettings(db, SIS, {
  "practice.rounds": rows.map(([game, level, right, d]) => ({ game, subject: game === "ord" ? "engelsk" : "matte", level, right, asked: 10, seconds: 120, at: day(d).toISOString() })),
});
/** What that version showed her. */
const showed = (rows: [string, number, number, number][]) => {
  const out: Record<string, number> = {};
  for (const [g, l, r] of rows) out[`${g}:${l}`] = Math.max(out[`${g}:${l}`] ?? 0, r === 10 ? 3 : r >= 8 ? 2 : r >= 6 ? 1 : 0);
  return out;
};

test("a round is kept, and her stars per game and level go up and never down", () => {
  const db = fresh();
  assert.equal(recordRound(db, SIS, round({ right: 3 }), day(1)), true);
  assert.deepEqual(stars(db), { "regn:2": 1 }, "a finished round is a star");
  recordRound(db, SIS, round({ right: 9 }), day(2));
  recordRound(db, SIS, round({ right: 10 }), day(2, 18));
  assert.deepEqual(stars(db), { "regn:2": 2 }, "nine of ten twice the same day");
  assert.deepEqual(practiceState(db, SIS, day(2, 19)).nine, { "regn:2": "2026-12-02" }, "one more day gives the third");
  recordRound(db, SIS, round({ right: 9 }), day(5));
  recordRound(db, SIS, round({ right: 0 }), day(6));
  recordRound(db, SIS, round({ game: "ord", subject: "engelsk", level: 3, right: 8 }), day(6));
  assert.deepEqual(stars(db), { "regn:2": 3, "ord:3": 2 });
  assert.deepEqual(practiceState(db, SIS, day(7)).nine, {}, "nothing left to say at three");
});

test("nonsense is refused: an unknown subject, a level outside 1–10, more right than asked", () => {
  const db = fresh();
  for (const bad of [{ subject: "gym" }, { level: 12 }, { right: 11 }, { game: "../x" }, { asked: 0, right: 0 }, { seconds: -1 }]) assert.equal(recordRound(db, SIS, round(bad)), false, JSON.stringify(bad));
  assert.deepEqual(stars(db), {});
  assert.equal(recordLeft(db, SIS, { game: "regn", subject: "gym", level: 2, seconds: 5 }), false);
});

// ── the stars she had before the new rule (2026-12-24) ──────────────
test("the stars she had: the greater of the old rule and the new, for every kind of history", () => {
  const histories: [string, [string, number, number, number][], Record<string, number>][] = [
    ["nothing played", [], {}],
    ["one perfect round keeps its three", [["regn", 2, 10, 1]], { "regn:2": 3 }],
    ["perfect once, poor since", [["regn", 2, 10, 1], ["regn", 2, 2, 5]], { "regn:2": 3 }],
    ["eight keeps two", [["regn", 2, 8, 1]], { "regn:2": 2 }],
    ["six keeps one", [["regn", 2, 6, 1]], { "regn:2": 1 }],
    ["a round that gave nothing now gives one", [["klokke", 3, 4, 1]], { "klokke:3": 1 }],
    ["nine on two days was two and is three", [["ord", 2, 9, 1], ["ord", 2, 9, 4]], { "ord:2": 3 }],
    ["nine twice on one day stays two", [["ord", 2, 9, 1], ["ord", 2, 9, 1]], { "ord:2": 2 }],
    ["levels apart", [["regn", 2, 9, 1], ["regn", 3, 9, 2], ["regn", 4, 0, 3]], { "regn:2": 2, "regn:3": 2, "regn:4": 1 }],
  ];
  for (const [name, rows, want] of histories) {
    const db = fresh();
    if (rows.length) before(db, rows);
    const kept = JSON.stringify(profileSettings(db, SIS)["practice.rounds"]);
    assert.deepEqual(stars(db), want, name);
    for (const [k, n] of Object.entries(showed(rows))) assert.ok(want[k] >= n, `${name}: ${k} went down`);
    assert.deepEqual(profileSettings(db, SIS)["practice.stars"] ?? {}, want, `${name}: stored as their own value`);
    assert.deepEqual(stars(db), want, `${name}: run again, the same`);
    assert.equal(JSON.stringify(profileSettings(db, SIS)["practice.rounds"]), kept, `${name}: the rounds are not touched`);
  }
});

test("any history at all: no star lost, and running it twice is running it once", () => {
  let n = 7;
  const next = (m: number) => (n = (n * 48271) % 2147483647) % m;
  for (let k = 0; k < 60; k++) {
    const rows = Array.from({ length: 1 + next(25) }, (): [string, number, number, number] => [["regn", "klokke", "ord"][next(3)], 2 + next(3), next(11), 1 + next(20)]).sort((a, b) => a[3] - b[3]);
    const db = fresh();
    before(db, rows);
    const got = stars(db);
    for (const [key, had] of Object.entries(showed(rows))) assert.ok(got[key] >= Math.max(1, had), `${key} ${JSON.stringify(rows)}`);
    assert.deepEqual(stars(db), got);
  }
});

test("a perfect round now is not the old rule's three stars; one from before still is", () => {
  const db = fresh();
  before(db, [["regn", 2, 10, 1]]);
  recordRound(db, SIS, round({ level: 3, right: 10 }), day(24));
  assert.deepEqual(stars(db), { "regn:2": 3, "regn:3": 2 });
});

test("a night back on the version before: what she played there counts, and nothing is lost", () => {
  const db = fresh();
  before(db, [["regn", 2, 9, 1]]);
  recordRound(db, SIS, round({ level: 4, right: 9 }), day(2));
  recordRound(db, SIS, round({ level: 4, right: 9 }), day(3));
  assert.equal(stars(db)["regn:4"], 3);
  // The old version appends to the rounds, and knows nothing of the stars.
  const old = profileSettings(db, SIS)["practice.rounds"] as object[];
  setProfileSettings(db, SIS, { "practice.rounds": [...old, { game: "klokke", subject: "matte", level: 2, right: 10, asked: 10, seconds: 60, at: day(4).toISOString() }] });
  assert.deepEqual(stars(db), { "regn:2": 2, "regn:4": 3, "klokke:2": 3 });
});

test("her stars outlive the rounds that gave them", () => {
  const db = fresh();
  recordRound(db, SIS, round({ right: 9 }), day(1));
  recordRound(db, SIS, round({ right: 9 }), day(2));
  setProfileSettings(db, SIS, { "practice.rounds": [] });
  assert.deepEqual(stars(db), { "regn:2": 3 });
  recordRound(db, SIS, round({ right: 1 }), day(3));
  assert.deepEqual(stars(db), { "regn:2": 3 });
});

test("a wall that starts anew has no stars left over", () => {
  const db = fresh();
  recordRound(db, SIS, round({ right: 10, missed: [{ seed: 1, i: 2, key: "abc", text: "x" }] }), day(1));
  recordLeft(db, SIS, { game: "regn", subject: "matte", level: 2, seconds: 60 }, day(1));
  freshStart(db, SIS, day(2));
  assert.deepEqual(practiceState(db, SIS, day(3)), { stars: {}, nine: {}, fits: {}, again: {} });
  assert.deepEqual(practiceSummary(db, SIS, 30, day(3)).games, []);
});

// ── what comes back, and when ───────────────────────────────────────
const m = (key: string, i = 0) => ({ seed: 42, i, key, text: `fact ${key}` });

test("what she missed comes back another day, the oldest first, until it is right at the first try", () => {
  const db = fresh(), again = (d: number, h = 16) => (practiceState(db, SIS, day(d, h)).again["regn:2"] ?? []).map((x) => x.key);
  recordRound(db, SIS, round({ missed: [m("a", 1), m("b", 4)] }), day(1));
  assert.deepEqual(again(1, 23), [], "not the same day");
  assert.deepEqual(practiceState(db, SIS, day(2, 7)).again, { "regn:2": [{ seed: 42, i: 1, key: "a" }, { seed: 42, i: 4, key: "b" }] });
  recordRound(db, SIS, round({ missed: [m("c")], known: ["a"] }), day(2));
  assert.deepEqual(again(2, 20), ["b"], "a was right; c waits for tomorrow");
  recordRound(db, SIS, round({ missed: [m("b", 4)] }), day(3));
  assert.deepEqual(again(3, 20), ["c"], "b was missed anew, and rests until tomorrow");
  assert.deepEqual(again(4), ["c", "b"]);
  recordRound(db, SIS, round({ known: ["b", "c"] }), day(5));
  assert.deepEqual(practiceState(db, SIS, day(9)).again, {});
});

test("right later the same day does not settle it: it has to be another day", () => {
  const db = fresh();
  recordRound(db, SIS, round({ missed: [m("a")] }), day(1, 10));
  recordRound(db, SIS, round({ known: ["a"] }), day(1, 11));
  assert.deepEqual(practiceState(db, SIS, day(2)).again["regn:2"]?.map((x) => x.key), ["a"]);
});

test("missed questions are kept per game and level, thirty at most, and nonsense is left out", () => {
  const db = fresh();
  for (let k = 0; k < 5; k++) recordRound(db, SIS, round({ missed: Array.from({ length: 10 }, (_, i) => m(`k${k}x${i}`, i)) }), day(1 + k));
  recordRound(db, SIS, round({ level: 3, missed: [m("z"), { seed: -1, i: 0, key: "q", text: "" }, { seed: 1, i: 0, key: "../", text: "" }, null as never] }), day(6));
  const got = practiceState(db, SIS, day(9)).again;
  assert.equal(got["regn:2"].length, 30);
  assert.equal(got["regn:2"][0].key, "k2x0", "the newest thirty");
  assert.deepEqual(got["regn:3"].map((x) => x.key), ["z"]);
});

// ── delivery ────────────────────────────────────────────────────────
test("a round sent twice is kept once, and one that comes late counts on its own day", () => {
  const db = fresh(), now = day(10, 9);
  assert.equal(recordRound(db, SIS, round({ id: "a-1", right: 9 }), playedAt(20 * 3600, now)), true);
  assert.equal(recordRound(db, SIS, round({ id: "a-1", right: 9 }), now), true, "the answer that was lost is given again");
  assert.equal(practiceSummary(db, SIS, 7, now).games[0].rounds, 1);
  assert.deepEqual(practiceState(db, SIS, now).nine, { "regn:2": "2026-12-09" });
  assert.equal(playedAt(40 * 86_400, now).getTime(), now.getTime() - 40 * 86_400_000, "a round from a long holiday keeps its day");
  for (const nonsense of [-5, 100 * 86_400, "x", undefined, null]) assert.equal(playedAt(nonsense, now), now);
});

test("the level that fits comes with her stars, for the games she has played", () => {
  const db = fresh();
  recordRound(db, SIS, round({ right: 9 }), day(1));
  recordRound(db, SIS, round({ right: 10 }), day(1, 17));
  recordRound(db, SIS, round({ game: "stav", subject: "norsk", level: 3, right: 2 }), day(1));
  recordRound(db, SIS, round({ game: "ukas-gange", level: 1, right: 10 }), day(1));
  assert.deepEqual(practiceState(db, SIS, day(2)).fits, { regn: 3, stav: 3 });
});

test("Ukas øving gives no stars: it goes with its week", () => {
  const db = fresh();
  recordRound(db, SIS, round({ game: "ukas-ord", subject: "norsk", level: 1, right: 5, asked: 5 }), day(1));
  assert.deepEqual(stars(db), {});
  const [row] = practiceSummary(db, SIS, 7, day(2)).games;
  assert.deepEqual([row.game, row.rounds, row.right, row.stars, row.advice], ["ukas-ord", 1, 5, 0, null]);
});

// ── the parent's week (4.4) ─────────────────────────────────────────
test("the week for the parent: per game and level, the rounds, the minutes, right at the first try and the new stars", () => {
  const db = fresh();
  recordRound(db, SIS, round({ right: 6, seconds: 100 }), new Date(2026, 10, 1));
  recordRound(db, SIS, round({ right: 9, seconds: 240 }), day(1));
  recordRound(db, SIS, round({ right: 9, seconds: 100 }), day(3));
  recordRound(db, SIS, round({ level: 3, right: 5, seconds: 360 }), day(5));
  recordRound(db, SIS, round({ game: "ord", subject: "engelsk", right: 10, seconds: 120 }), day(6));
  recordLeft(db, SIS, { game: "ord", subject: "engelsk", level: 2, seconds: 180 }, day(6));
  recordLeft(db, SIS, { game: "klokke", subject: "matte", level: 4, seconds: 60 }, day(6));
  const s = practiceSummary(db, SIS, 7, day(7));
  assert.deepEqual(s.minutes, { matte: 13, engelsk: 5 });
  assert.deepEqual(s.games.map((g) => [g.game, g.level, g.rounds, g.right, g.asked, g.minutes, g.stars, g.newStars]), [
    ["klokke", 4, 0, 0, 0, 1, 0, 0],
    ["regn", 2, 2, 18, 20, 6, 3, 2],
    ["regn", 3, 1, 5, 10, 6, 1, 1],
    ["ord", 2, 1, 10, 10, 5, 2, 2],
  ]);
});

test("the week says what she missed most, at most three, and one line of advice when there is one", () => {
  const db = fresh(), miss = (...keys: string[]) => keys.map((k) => m(k));
  recordRound(db, SIS, round({ right: 6, missed: miss("a", "b", "c", "d") }), day(1));
  recordRound(db, SIS, round({ right: 9, missed: miss("b") }), day(2));
  recordRound(db, SIS, round({ right: 9, missed: miss("d") }), day(3));
  recordRound(db, SIS, round({ level: 4, right: 3 }), day(3));
  recordRound(db, SIS, round({ level: 4, right: 1 }), day(4));
  recordRound(db, SIS, round({ level: 7, right: 10, top: true }), day(4));
  recordRound(db, SIS, round({ level: 7, right: 10, top: true }), day(5));
  const rows = practiceSummary(db, SIS, 7, day(6)).games;
  assert.deepEqual(rows[0].missed, [{ text: "fact d", times: 2 }, { text: "fact b", times: 2 }, { text: "fact a", times: 1 }]);
  assert.deepEqual(rows.map((r) => [r.level, r.advice]), [[2, { way: "up", rounds: 2 }], [4, { way: "down", rounds: 2 }], [7, null]], "nothing above the highest level");
});

test("the words of what she missed go after a month; the round stays", () => {
  const db = fresh();
  recordRound(db, SIS, round({ missed: [m("a")] }), new Date(2026, 9, 1));
  recordRound(db, SIS, round(), day(1));
  const kept = profileSettings(db, SIS)["practice.rounds"] as { missed?: string[] }[];
  assert.deepEqual(kept.map((r) => r.missed), [undefined, undefined]);
  assert.equal(kept.length, 2);
});
