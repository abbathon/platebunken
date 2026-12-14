/**
 * Which record a video belongs to (videoRecords.ts), and its frames' moments (videoAssets.ts).
 *
 *   node --test src/server/videoRecords.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchRecord, norm, recordFor, songTitle } from "./videoRecords.ts";
import { frameTimes, previewArgs } from "./videoAssets.ts";
import { videoHours, videosOpen } from "./settings.ts";

const rec = (uri: string, artist: string, title: string, tracks: string[] = []) => ({ uri, artist, title, tracks: tracks.map((t) => ({ title: t })) });
const CRATE = [
  rec("a1", "AC/DC", "Back In Black", ["Hells Bells", "Back In Black"]),
  rec("a2", "AC/DC", "The Razors Edge", ["Thunderstruck", "Fire Your Guns"]),
  rec("m1", "Motörhead", "Ace of Spades", ["Ace of Spades"]),
  rec("h1", "The Hives", "Veni Vidi Vicious", ["Hate to Say I Told You So"]),
  rec("k1", "Kaizers Orchestra", "Ompa til du dør", ["Kontroll på kontinentet"]),
];

test("names compare without case, accents, punctuation or a leading 'The'", () => {
  assert.equal(norm("AC/DC"), norm("ac dc"));
  assert.equal(norm("Motörhead"), "motorhead");
  assert.equal(norm("The Hives"), "hives");
  assert.equal(songTitle("Thunderstruck (Official Video)"), "thunderstruck");
  assert.equal(songTitle("Ace of Spades - Remastered 2005"), "ace of spades");
});

test("the record with the song, else the artist's first, else none", () => {
  assert.equal(matchRecord({ artist: "AC/DC", title: "Thunderstruck" }, CRATE)?.uri, "a2");
  assert.equal(matchRecord({ artist: "ACDC", title: "Highway to Hell" }, CRATE)?.uri, "a1", "the artist's first record");
  assert.equal(matchRecord({ artist: "Motorhead", title: "Ace Of Spades (Official Video)" }, CRATE)?.uri, "m1");
  assert.equal(matchRecord({ artist: "Hives", title: "Hate To Say I Told You So" }, CRATE)?.uri, "h1");
  assert.equal(matchRecord({ artist: "Kaizers Orchestra", title: "Kontroll på kontinentet" }, CRATE)?.uri, "k1");
  assert.equal(matchRecord({ artist: "Queen", title: "Don't Stop Me Now" }, CRATE), null, "never a stranger's sleeve");
  assert.equal(matchRecord({ artist: "", title: "x" }, CRATE), null);
});

test("the parent's choice wins while the record is his; '' is none; a withdrawn choice falls back to the match", () => {
  const v = { artist: "AC/DC", title: "Thunderstruck" };
  assert.deepEqual(recordFor(v, null, CRATE), { record: CRATE[1], auto: true });
  assert.deepEqual(recordFor(v, "a1", CRATE), { record: CRATE[0], auto: false });
  assert.deepEqual(recordFor(v, "", CRATE), { record: null, auto: false });
  assert.deepEqual(recordFor(v, "gone", CRATE), { record: CRATE[1], auto: true });
});

test("ten frames from 5 % to 95 % in; the clip starts past the intro and has no sound", () => {
  const t = frameTimes(200);
  assert.equal(t.length, 10);
  assert.equal(t[0], 10);
  assert.equal(t[9], 190);
  const a = previewArgs("/in.mp4", 70, "/out.mp4");
  assert.ok(a.includes("-an"));
  assert.equal(a[a.indexOf("-ss") + 1], "70");
  assert.equal(a[a.indexOf("-t") + 1], "3");
  assert.ok(a.indexOf("-ss") < a.indexOf("-i"), "a fast seek, before the input");
});

test("video hours: null is always; a window may run past midnight; nonsense is null", () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 24, h, m);
  assert.equal(videosOpen(null, at(3)), true);
  const day = { from: "07:00", to: "19:30" };
  assert.equal(videosOpen(day, at(7)), true);
  assert.equal(videosOpen(day, at(19, 29)), true);
  assert.equal(videosOpen(day, at(19, 30)), false);
  assert.equal(videosOpen(day, at(6, 59)), false);
  const late = { from: "18:00", to: "01:00" };
  assert.equal(videosOpen(late, at(23)), true);
  assert.equal(videosOpen(late, at(0, 30)), true);
  assert.equal(videosOpen(late, at(12)), false);
  assert.equal(videoHours({ from: "7:00", to: "19:00" }), null);
  assert.equal(videoHours({ from: "07:00", to: "07:00" }), null);
  assert.deepEqual(videoHours({ from: "07:00", to: "19:00", x: 1 }), { from: "07:00", to: "19:00" });
});
