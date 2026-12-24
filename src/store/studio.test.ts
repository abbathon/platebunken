/**
 * What the studio keeps: his chop and his tracks (studio.ts, plan §9).
 *
 *   node --test src/store/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { ensureProfile } from "./crate.ts";
import {
  CHOPS_KEPT, CLIPS_KEPT, clipAudio, clips, saveClip, TRACKS_KEPT, chopAudio, chopById, clearStudio, currentChop, deleteTrack, saveChop, saveTrack, studioCounts, track, tracks,
  validEvents, validSlices,
  LETTER_MAX_BYTES, STUDIO_LETTERS, deleteLetter, letterAudio, letterSounds, lettersOfName, nameLetters, saveLetter, setNameLetters,
  PAD_SLOTS, deletePad, padAudio, padSounds, savePad,
  SONGS_KEPT, saveSong, songs, songAudio, setStudioState, studioState, validSongMeta, validState, STATE_MAX_BYTES,
} from "./studio.ts";
import { LETTER_NAMES } from "../ui/src/studio/games/learn/words.ts";

const HIM = "child_a", OTHER = "child_b";
function store() {
  const db = openStore(":memory:");
  ensureProfile(db, HIM, "child A");
  ensureProfile(db, OTHER, "child B");
  return db;
}
const SLICES = Array.from({ length: 16 }, (_, i) => ({ start: i * 10, end: i * 10 + 10 }));
const pcm = (n = 320) => new Uint8Array(n).fill(7);
const later = () => new Promise((r) => setTimeout(r, 2));

test("a chop is saved, and the newest is the one on bank 2", async () => {
  const db = store();
  const a = saveChop(db, HIM, 44100, SLICES, pcm());
  await later();
  const b = saveChop(db, HIM, 48000, SLICES, pcm());
  assert.equal(currentChop(db, HIM)!.id, b.id);
  assert.equal(currentChop(db, HIM)!.rate, 48000);
  assert.deepEqual(currentChop(db, HIM)!.slices, SLICES);
  assert.ok(chopById(db, HIM, a.id), "the one before is kept: a chop by accident loses nothing");
  assert.deepEqual([...chopAudio(db, HIM, b.id)!.slice(0, 2)], [7, 7]);
});

test("his newest few chops are kept; older ones, played by no track, go", async () => {
  const db = store();
  const made: string[] = [];
  for (let i = 0; i < CHOPS_KEPT + 2; i++) { made.push(saveChop(db, HIM, 44100, SLICES, pcm()).id); await later(); }
  assert.deepEqual(made.map((id) => chopById(db, HIM, id) !== null),
    made.map((_, i) => i >= 2), `the newest ${CHOPS_KEPT} are kept`);
  assert.ok(CHOPS_KEPT >= 2 && CHOPS_KEPT <= 6, "a handful: each is most of a megabyte in every backup");
  saveChop(db, OTHER, 44100, SLICES, pcm());
  assert.equal(made.filter((id) => chopById(db, HIM, id)).length, CHOPS_KEPT, "another child's chop takes none of his");
});

test("chops belong to one child", () => {
  const db = store();
  const a = saveChop(db, HIM, 44100, SLICES, pcm());
  assert.equal(currentChop(db, OTHER), null);
  assert.equal(chopAudio(db, OTHER, a.id), null);
});

test("an old chop stays while a track plays it, and goes with the track", async () => {
  const db = store();
  const a = saveChop(db, HIM, 44100, SLICES, pcm());
  const t = saveTrack(db, HIM, { chopId: a.id, bpm: 100, lengthS: 5, events: [] });
  for (let i = 0; i < CHOPS_KEPT; i++) { await later(); saveChop(db, HIM, 44100, SLICES, pcm()); }
  assert.ok(chopById(db, HIM, a.id), "kept for the track, past the newest few");
  assert.ok(deleteTrack(db, HIM, t.id));
  assert.equal(chopById(db, HIM, a.id), null);
});

test("a track keeps its events and a chop id only if the chop is his", () => {
  const db = store();
  const theirs = saveChop(db, OTHER, 44100, SLICES, pcm());
  const events = [{ t: 0, k: "pad" as const, b: 0 as const, i: 3, v: 0.8 }, { t: 0.5, k: "key" as const, n: 60, v: 1, on: true }];
  const m = saveTrack(db, HIM, { chopId: theirs.id, bpm: 96, lengthS: 4, events });
  assert.equal(m.chopId, null);
  assert.deepEqual(track(db, HIM, m.id)!.events, events);
  assert.equal(track(db, OTHER, m.id), null);
});

test("only the newest tracks are kept", async () => {
  const db = store();
  for (let i = 0; i < TRACKS_KEPT + 3; i++) saveTrack(db, HIM, { chopId: null, bpm: 100, lengthS: i + 1, events: [] });
  const list = tracks(db, HIM);
  assert.equal(list.length, TRACKS_KEPT);
  assert.equal(list[0].lengthS, TRACKS_KEPT + 3, "newest first");
});

test("the parent clears everything for one child", () => {
  const db = store();
  const a = saveChop(db, HIM, 44100, SLICES, pcm());
  saveTrack(db, HIM, { chopId: a.id, bpm: 100, lengthS: 3, events: [] });
  saveChop(db, OTHER, 44100, SLICES, pcm());
  saveClip(db, HIM, { rate: 44100, bpm: null, albumUri: null }, pcm());
  saveSong(db, HIM, { kind: "syng", rate: 24000, meta: {} }, pcm());
  saveSong(db, HIM, { kind: "voice", rate: 24000, meta: { bpm: 100 } }, pcm());
  savePad(db, HIM, 4, 24000, new Uint8Array(24000));
  saveLetter(db, HIM, "S", "audio/webm", new Uint8Array(9));
  setStudioState(db, HIM, "band", { style: "pop" });
  setStudioState(db, HIM, "kits", { banks: ["drums", null, null] });
  // Not his work and not the studio page's: a key another part keeps for the parent stays.
  db.prepare("INSERT INTO studio_state (profile_id, key, value, updated_at) VALUES (?, 'name-letters', '[]', '')").run(HIM);
  assert.deepEqual(studioCounts(db, HIM), { chop: true, tracks: 1, clips: 1, songs: 1, voices: 1, band: true, pads: 1 });
  assert.deepEqual(clearStudio(db, HIM), { chops: 1, tracks: 1, clips: 1, songs: 1, voices: 1, pads: 1, state: 2 });
  assert.deepEqual(studioCounts(db, HIM), { chop: false, tracks: 0, clips: 0, songs: 0, voices: 0, band: false, pads: 0 });
  assert.equal(studioState(db, HIM, "kits"), null);
  assert.deepEqual(letterSounds(db, HIM).map((l) => l.letter), ["S"], "the parent's letters stay");
  assert.ok(db.prepare("SELECT 1 FROM studio_state WHERE profile_id = ? AND key = 'name-letters'").get(HIM));
  assert.ok(currentChop(db, OTHER));
});

test("slices are checked: sixteen, ordered, inside the audio", () => {
  assert.deepEqual(validSlices(SLICES, 160), SLICES);
  assert.equal(validSlices(SLICES, 100), null);
  assert.equal(validSlices(SLICES.slice(1), 160), null);
  assert.equal(validSlices([...SLICES.slice(1), { start: 5, end: 5 }], 160), null);
  assert.equal(validSlices("nope", 160), null);
});

test("events are checked one by one", () => {
  assert.deepEqual(validEvents([{ t: 1, k: "pad", b: 1, i: 15, v: 1 }], 2), [{ t: 1, k: "pad", b: 1, i: 15, v: 1 }]);
  assert.equal(validEvents([{ t: 3, k: "pad", b: 1, i: 1, v: 1 }], 2), null, "after the end");
  assert.equal(validEvents([{ t: 1, k: "pad", b: 3, i: 1, v: 1 }], 2), null, "no bank 4");
  assert.equal(validEvents([{ t: 1, k: "key", n: 60, v: 1 }], 2), null, "a key needs on/off");
  assert.equal(validEvents([{ t: 1, k: "boom" }], 2), null);
});

test("his newest clips are kept, newest first, each with its own audio, and only his", () => {
  const db = store();
  for (let i = 0; i < CLIPS_KEPT + 3; i++) saveClip(db, HIM, { rate: 44100 + i, bpm: 100 + i, albumUri: `a${i}` }, pcm());
  saveClip(db, OTHER, { rate: 48000, bpm: null, albumUri: null }, pcm());
  const list = clips(db, HIM);
  assert.equal(list.length, CLIPS_KEPT);
  assert.equal(list[0].albumUri, `a${CLIPS_KEPT + 2}`, "newest first");
  assert.equal(clipAudio(db, HIM, list[0].id)?.rate, 44100 + CLIPS_KEPT + 2);
  assert.equal(clipAudio(db, OTHER, list[0].id), null, "not hers to read");
  assert.equal(clips(db, OTHER).length, 1);
});

/* ── Bokstavbandet: the letter sounds and his name's letters ───────────── */

test("the 29 letters are the game's own", () => {
  assert.deepEqual([...STUDIO_LETTERS].sort(), Object.keys(LETTER_NAMES).sort());
});

test("a letter's sound is kept with its type, replaced by a new one, listed in the alphabet's order, and only his", async () => {
  const db = store();
  saveLetter(db, HIM, "S", "audio/webm;codecs=opus", pcm(100));
  saveLetter(db, HIM, "Æ", "audio/ogg", pcm(50));
  saveLetter(db, HIM, "A", "audio/mp4", pcm(60));
  assert.deepEqual(letterSounds(db, HIM).map((l) => l.letter), ["A", "S", "Æ"]);
  const first = letterAudio(db, HIM, "S")!;
  assert.equal(first.type, "audio/webm;codecs=opus");
  assert.equal(first.audio.length, 100);
  await later();
  saveLetter(db, HIM, "S", "audio/ogg", pcm(30));
  const again = letterAudio(db, HIM, "S")!;
  assert.equal(again.type, "audio/ogg");
  assert.equal(again.audio.length, 30);
  assert.notEqual(again.madeAt, first.madeAt, "a new recording, a new time (the page fetches it afresh)");
  assert.equal(letterSounds(db, HIM).length, 3, "one per letter");
  assert.equal(letterAudio(db, OTHER, "S"), null);
  assert.deepEqual(letterSounds(db, OTHER), []);
  assert.ok(deleteLetter(db, HIM, "S"));
  assert.equal(deleteLetter(db, HIM, "S"), false);
  assert.deepEqual(letterSounds(db, HIM).map((l) => l.letter), ["A", "Æ"]);
});

test("a letter's sound is checked: one of the 29, audio, and short", () => {
  const db = store();
  assert.throws(() => saveLetter(db, HIM, "s", "audio/ogg", pcm()), /letter/);
  assert.throws(() => saveLetter(db, HIM, "SS", "audio/ogg", pcm()), /letter/);
  assert.throws(() => saveLetter(db, HIM, "Ü", "audio/ogg", pcm()), /letter/);
  assert.throws(() => saveLetter(db, HIM, "S", "video/webm", pcm()), /audio/);
  assert.throws(() => saveLetter(db, HIM, "S", "audio/ogg\r\nx: y", pcm()), /audio/);
  assert.throws(() => saveLetter(db, HIM, "S", "audio/ogg", pcm(0)), /size/);
  assert.throws(() => saveLetter(db, HIM, "S", "audio/ogg", pcm(LETTER_MAX_BYTES + 1)), /size/);
  assert.deepEqual(letterSounds(db, HIM), []);
});

test("the parent's clear leaves the letter sounds and his name's letters (they have their own section)", () => {
  const db = store();
  saveLetter(db, HIM, "S", "audio/ogg", pcm());
  setNameLetters(db, HIM, "Abc");
  clearStudio(db, HIM);
  assert.equal(letterSounds(db, HIM).length, 1);
  assert.deepEqual(nameLetters(db, HIM), ["A", "B", "C"]);
});

test("his name: only its distinct letters are kept, uppercased, in its order; an empty name forgets them", () => {
  assert.deepEqual(lettersOfName("abba-øya 2"), ["A", "B", "Ø", "Y"]);
  assert.deepEqual(lettersOfName("Éxü"), ["X"], "letters outside the 29 are left out");
  const db = store();
  assert.deepEqual(nameLetters(db, HIM), []);
  assert.deepEqual(setNameLetters(db, HIM, "abc cab"), ["A", "B", "C"]);
  assert.deepEqual(nameLetters(db, HIM), ["A", "B", "C"]);
  assert.deepEqual(nameLetters(db, OTHER), []);
  const row = db.prepare("SELECT value FROM studio_state WHERE profile_id = ?").get(HIM) as { value: string };
  assert.equal(row.value, JSON.stringify(["A", "B", "C"]), "the letters, never the name");
  assert.deepEqual(setNameLetters(db, HIM, "  "), []);
  assert.deepEqual(nameLetters(db, HIM), []);
});

test("his songs: newest first, each kind kept to its own number, each with its audio, and only his", () => {
  const db = store();
  for (let i = 0; i < SONGS_KEPT.syng + 2; i++) saveSong(db, HIM, { kind: "syng", rate: 24000, meta: { n: i } }, pcm());
  for (let i = 0; i < 3; i++) saveSong(db, HIM, { kind: "voice", rate: 22050, meta: { bpm: 100 + i } }, pcm(64));
  saveSong(db, OTHER, { kind: "syng", rate: 24000, meta: {} }, pcm());
  const sung = songs(db, HIM, "syng");
  assert.equal(sung.length, SONGS_KEPT.syng);
  assert.deepEqual(sung[0].meta, { n: SONGS_KEPT.syng + 1 }, "newest first");
  const voices = songs(db, HIM, "voice");
  assert.equal(voices.length, 3, "the voice takes are not pruned by the songs");
  assert.equal(songAudio(db, HIM, voices[0].id)?.rate, 22050);
  assert.equal(songAudio(db, HIM, voices[0].id)?.pcm.length, 64);
  assert.equal(songAudio(db, OTHER, voices[0].id), null, "not hers to read");
});

test("a song's meta is a small JSON object or nothing", () => {
  assert.deepEqual(validSongMeta(null), {});
  assert.deepEqual(validSongMeta('{"bpm":100}'), { bpm: 100 });
  assert.equal(validSongMeta("[1]"), null);
  assert.equal(validSongMeta("nope"), null);
  assert.equal(validSongMeta(JSON.stringify({ x: "y".repeat(3000) })), null);
});

test("studio state is one JSON object per key and child, replaced on each save", () => {
  const db = store();
  assert.equal(studioState(db, HIM, "band"), null);
  setStudioState(db, HIM, "band", { style: "pop" });
  setStudioState(db, HIM, "band", { style: "punk" });
  assert.deepEqual(studioState(db, HIM, "band"), { style: "punk" });
  assert.equal(studioState(db, OTHER, "band"), null);
  assert.deepEqual(validState('{"a":1}'), { a: 1 });
  assert.equal(validState("null"), null);
  assert.equal(validState("[]"), null);
  assert.equal(validState(JSON.stringify({ x: "y".repeat(STATE_MAX_BYTES) })), null, "too big");
});

test("his own sounds: one for each pad, replaced by pad and never pruned, and only his", async () => {
  const db = store();
  const pcm = (n: number) => new Uint8Array(24000).fill(n);   // half a second at 24 kHz
  for (let i = 0; i < PAD_SLOTS; i++) savePad(db, HIM, i, 24000, pcm(i));
  assert.deepEqual(padSounds(db, HIM).map((p) => p.slot), Array.from({ length: PAD_SLOTS }, (_, i) => i), "all sixteen, none pushed out by another");
  const old = padAudio(db, HIM, 11)!;
  assert.equal(old.pcm[0], 11);
  assert.equal(old.rate, 24000);
  assert.equal(old.seconds, 0.5);
  await later();
  const again = savePad(db, HIM, 11, 22050, new Uint8Array(44100).fill(99));
  assert.equal(padSounds(db, HIM).length, PAD_SLOTS, "still sixteen");
  assert.notEqual(again.id, old.id, "another recording, another id");
  assert.deepEqual([padAudio(db, HIM, 11)!.pcm[0], padAudio(db, HIM, 11)!.seconds, padAudio(db, HIM, 10)!.pcm[0]], [99, 1, 10]);
  assert.deepEqual(padSounds(db, OTHER), []);
  assert.equal(padAudio(db, OTHER, 11), null);
  assert.ok(deletePad(db, HIM, 11));
  assert.equal(deletePad(db, HIM, 11), false);
  assert.equal(padAudio(db, HIM, 11), null);
  assert.equal(padSounds(db, HIM).length, PAD_SLOTS - 1);
});

test("a pad's sound is a pad, whole samples, and at most three seconds", () => {
  const db = store(), s = (secs: number, rate = 24000) => new Uint8Array(secs * rate * 2);
  assert.throws(() => savePad(db, HIM, 16, 24000, s(1)));
  assert.throws(() => savePad(db, HIM, -1, 24000, s(1)));
  assert.throws(() => savePad(db, HIM, 1.5, 24000, s(1)));
  assert.throws(() => savePad(db, HIM, 1, 24000, new Uint8Array(24001)));
  assert.throws(() => savePad(db, HIM, 1, 24000, new Uint8Array(10)));
  assert.throws(() => savePad(db, HIM, 1, 24000, new Uint8Array(3 * 48000 + 2)));
  assert.throws(() => savePad(db, HIM, 1, 96000, s(1, 96000)));
  assert.ok(savePad(db, HIM, 15, 24000, s(3)));
  assert.deepEqual(padSounds(db, HIM).map((p) => p.slot), [15]);
});

test("his sounds and the parent's letters lie side by side and never meet", () => {
  const db = store();
  saveLetter(db, HIM, "A", "audio/webm", new Uint8Array(3));
  savePad(db, HIM, 10, 24000, new Uint8Array(24000));   // key "a"
  assert.deepEqual(letterSounds(db, HIM).map((l) => l.letter), ["A"]);
  assert.deepEqual(padSounds(db, HIM).map((p) => p.slot), [10]);
  assert.ok(deletePad(db, HIM, 10));
  assert.deepEqual(letterSounds(db, HIM).map((l) => l.letter), ["A"]);
});
