/**
 * The listening numbers — the parent's metrics and the child's billboard.
 *
 * Same rule as the other store tests: each test names the product rule it defends.
 *
 *   node --test src/store/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import {
  approve, ensureProfile, release, setManualFavourite, setTracks, suggest, upsertAlbum, withdraw,
  type AlbumInput,
} from "./crate.ts";
import { localDay, recordListen, stats, topAlbums, topTracks } from "./stats.ts";

const KID = "child_a";
const AT = new Date(2026, 10, 8, 12, 0, 0); // a fixed local noon, so "today" never straddles a run

function store() {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  return db;
}

const album = (n: number): AlbumInput => ({
  uri: `qobuz://album/${n}`, provider: "qobuz", itemId: String(n),
  artist: `Artist ${n}`, title: `Album ${n}`, year: 1990 + n, coverProxyId: `cover-${n}`,
});

function inCrate(db: ReturnType<typeof store>, n: number, source: "seed" | "similar" | "request" = "seed") {
  const a = album(n);
  upsertAlbum(db, a);
  setTracks(db, a.uri, [{ n: 1, title: "One" }, { n: 2, title: "Two" }, { n: 3, title: "Three" }]);
  suggest(db, a.uri, source, "test");
  approve(db, KID, a.uri);
  release(db, KID, 1);
  return a;
}

/** A play at a given local time, written directly: recordPlay() always stamps "now". */
function playAt(db: ReturnType<typeof store>, uri: string, when: Date, n: number | null = 1) {
  db.prepare(`INSERT INTO play (profile_id, uri, played_at, track_n) VALUES (?, ?, ?, ?)`)
    .run(KID, uri, when.toISOString(), n);
}

const daysBefore = (d: number, hour = 12) => new Date(AT.getFullYear(), AT.getMonth(), AT.getDate() - d, hour);

test("rankings count only the window, so the billboard moves when his taste does", () => {
  const db = store();
  const old = inCrate(db, 1);
  const fresh = inCrate(db, 2);
  // Hours apart, so each is its own choice rather than one held key (see CHOICES).
  for (let i = 0; i < 9; i++) playAt(db, old.uri, daysBefore(60, 8 + i));
  for (let i = 0; i < 2; i++) playAt(db, fresh.uri, daysBefore(1, 8 + i));

  const s = stats(db, KID, 30, AT);
  assert.deepEqual(s.topAlbums.map((a) => a.uri), [fresh.uri]);
  // All time, the old favourite still leads.
  assert.deepEqual(stats(db, KID, 0, AT).topAlbums.map((a) => a.uri), [old.uri, fresh.uri]);
});

test("a withdrawn record leaves the rankings, though its plays stay in the log", () => {
  const db = store();
  const a = inCrate(db, 1);
  const b = inCrate(db, 2);
  playAt(db, a.uri, daysBefore(1));
  playAt(db, b.uri, daysBefore(1));
  withdraw(db, KID, a.uri);

  const s = stats(db, KID, 30, AT);
  assert.deepEqual(s.topAlbums.map((x) => x.uri), [b.uri]);
  assert.equal(s.plays.all, 2);
});

test("a play with no track number is never ranked as track 1", () => {
  const db = store();
  const a = inCrate(db, 1);
  playAt(db, a.uri, daysBefore(1), null);
  playAt(db, a.uri, daysBefore(1), null);
  playAt(db, a.uri, daysBefore(1), 3);

  const t = topTracks(db, KID, null, 10);
  assert.deepEqual(t.map((x) => [x.n, x.plays]), [[3, 1]]);
  assert.equal(t[0]!.title, "Three");
});

test("ties break on the more recent play, so equal records do not reshuffle on reload", () => {
  const db = store();
  const a = inCrate(db, 1);
  const b = inCrate(db, 2);
  playAt(db, a.uri, daysBefore(3));
  playAt(db, b.uri, daysBefore(1));
  assert.deepEqual(topAlbums(db, KID, null, 10).map((x) => x.uri), [b.uri, a.uri]);
});

test("the daily strip is thirty local days, oldest first, with silent days as zero", () => {
  const db = store();
  const a = inCrate(db, 1);
  playAt(db, a.uri, daysBefore(0, 7));
  playAt(db, a.uri, daysBefore(0, 19));
  playAt(db, a.uri, daysBefore(29));
  playAt(db, a.uri, daysBefore(30)); // just outside

  const s = stats(db, KID, 30, AT);
  assert.equal(s.daily.length, 30);
  assert.equal(s.daily[29]!.day, localDay(AT));
  assert.equal(s.daily[29]!.plays, 2);
  assert.equal(s.daily[0]!.plays, 1);
  assert.equal(s.daily.reduce((n, d) => n + d.plays, 0), 3);
  assert.deepEqual([s.plays.today, s.plays.month, s.plays.all], [2, 3, 4]);
  assert.equal(s.hours[7], 1);
  assert.equal(s.hours[19], 1);
});

test("discovery counts first plays of records the parent did not hand him", () => {
  const db = store();
  const seeded = inCrate(db, 1, "seed");
  const asked = inCrate(db, 2, "request");
  const found = inCrate(db, 3, "similar");
  const before = inCrate(db, 4, "similar");
  playAt(db, before.uri, daysBefore(45)); // first heard long ago: not this month's discovery
  playAt(db, before.uri, daysBefore(2));
  for (const a of [seeded, asked, found]) playAt(db, a.uri, daysBefore(2));

  const s = stats(db, KID, 30, AT);
  assert.deepEqual(new Set(s.firstPlays.map((f) => f.uri)), new Set([seeded.uri, asked.uri, found.uri]));
  assert.equal(s.discovered, 1);
});

test("crate coverage says how much of the grid he has actually reached", () => {
  const db = store();
  const a = inCrate(db, 1);
  inCrate(db, 2);
  inCrate(db, 3);
  playAt(db, a.uri, daysBefore(100));
  setManualFavourite(db, KID, a.uri, 2, true);

  assert.deepEqual(stats(db, KID, 30, AT).crate, { size: 3, played: 1, likes: 1 });
});

const listen = (at: Date, heardSec: number, deliberate: boolean, completed = true) => ({
  albumUri: "qobuz://album/1", trackUri: null, trackNumber: 1, startedAt: at,
  heardSec, durationSec: 240, completed, deliberate,
});

test("listening time is what he heard, split by whether he chose it", () => {
  const db = store();
  inCrate(db, 1);
  recordListen(db, KID, listen(daysBefore(0, 9), 200, true));
  recordListen(db, KID, listen(daysBefore(0, 10), 100, false, false));
  recordListen(db, KID, listen(daysBefore(10), 300, true));
  recordListen(db, KID, listen(daysBefore(40), 999, true)); // outside the month

  const l = stats(db, KID, 30, AT).listening;
  assert.deepEqual([l.todaySec, l.weekSec, l.monthSec, l.windowSec], [300, 300, 600, 600]);
  assert.deepEqual([l.chosenSec, l.autoSec], [500, 100]);
  assert.deepEqual([l.completed, l.listens], [2, 3]);
  assert.equal(l.dailySec[29], 300);
  assert.equal(l.since, daysBefore(40).toISOString());
});

test("a skip on the way past is not a listen, and a bad listen never throws", () => {
  const db = store();
  recordListen(db, KID, listen(daysBefore(0), 0.4, true));
  assert.equal(stats(db, KID, 30, AT).listening.listens, 0);
  // An unknown profile violates the foreign key; the speaker's event path must survive it.
  assert.doesNotThrow(() => recordListen(db, "nobody", listen(daysBefore(0), 50, true)));
});

test("a held key is one choice: presses of the same track within a minute count once", () => {
  const db = store();
  const a = inCrate(db, 1);
  const t0 = daysBefore(1, 7);
  // Enter held for three seconds at key-repeat speed: ninety rows in the log.
  for (let i = 0; i < 90; i++) playAt(db, a.uri, new Date(t0.getTime() + i * 33), 2);
  // Pressed again two minutes later: genuinely chosen again.
  playAt(db, a.uri, new Date(t0.getTime() + 120_000), 2);
  // A different track in the same burst is a different choice.
  playAt(db, a.uri, new Date(t0.getTime() + 500), 3);

  const s = stats(db, KID, 30, AT);
  assert.deepEqual(s.topTracks.map((t) => [t.n, t.plays]), [[2, 2], [3, 1]]);
  assert.equal(s.topAlbums[0]!.plays, 3);
  assert.equal(s.plays.all, 3);
  assert.equal(s.daily[28]!.plays, 3);
  // The log itself keeps every row: it is a record, and the counting is what changed.
  assert.equal(Number((db.prepare(`SELECT COUNT(*) AS n FROM play`).get() as { n: number }).n), 92);
});
