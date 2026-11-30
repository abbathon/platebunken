/**
 * The parent's note on her wall (note.ts, plan §7b).
 *
 *   node --test src/store/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { ensureProfile } from "./crate.ts";
import { createProfile } from "./profiles.ts";
import { currentNote, markHeard, NOTE_MAX, recordSpoken, setNote, speechText } from "./note.ts";

const HER = "child_b";
function store() {
  const db = openStore(":memory:");
  ensureProfile(db, "child_a", "child A");
  createProfile(db, { id: HER, label: "child B", gate: "open-with-review", text: true, search: true });
  return db;
}
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);

test("a note is set, read back, and replaced by the next one", () => {
  const db = store();
  const a = setNote(db, HER, { text: "  Husk  gymtøy i dag!  ", from: "pappa" }, at(30, 7))!;
  assert.equal(a.text, "Husk gymtøy i dag!", "trimmed, spaces collapsed");
  assert.equal(a.from, "pappa");
  assert.deepEqual(currentNote(db, HER, at(30, 8)), a);
  const b = setNote(db, HER, { text: "Middag kl. 17", from: null }, at(30, 9))!;
  assert.notEqual(b.id, a.id, "a new note is a new id, so it is new to her again");
  assert.equal(currentNote(db, HER, at(30, 9))!.text, "Middag kl. 17");
  assert.equal(currentNote(db, HER, at(30, 9))!.from, null);
});

test("a note is gone at midnight", () => {
  const db = store();
  setNote(db, HER, { text: "I dag", from: null }, at(30, 23, 50));
  assert.ok(currentNote(db, HER, at(30, 23, 59)));
  assert.equal(currentNote(db, HER, at(31, 0, 0)), null);
});

test("an empty note clears it; one too long, or a strange sender, is refused", () => {
  const db = store();
  setNote(db, HER, { text: "Hei", from: null }, at(30, 7));
  assert.equal(setNote(db, HER, { text: "   ", from: null }, at(30, 8)), null);
  assert.equal(currentNote(db, HER, at(30, 8)), null);
  assert.throws(() => setNote(db, HER, { text: "x".repeat(NOTE_MAX + 1), from: null }, at(30, 8)), /too long/);
  assert.throws(() => setNote(db, HER, { text: "Hei", from: "y".repeat(31) }, at(30, 8)), /sender/);
  assert.equal(setNote(db, HER, { text: "Hei", from: "  " }, at(30, 8))!.from, null, "a blank sender is none");
});

test("heard and spoken are kept on the note they were about, never on a newer one", () => {
  const db = store();
  const a = setNote(db, HER, { text: "En", from: null }, at(30, 7))!;
  assert.equal(markHeard(db, HER, a.id, at(30, 8)), true);
  assert.equal(recordSpoken(db, HER, a.id, false, at(30, 8)), true);
  const n = currentNote(db, HER, at(30, 8))!;
  assert.equal(n.heardAt, at(30, 8).toISOString());
  assert.deepEqual(n.spoken, { at: at(30, 8).toISOString(), ok: false });
  const b = setNote(db, HER, { text: "To", from: null }, at(30, 9))!;
  assert.equal(markHeard(db, HER, a.id, at(30, 10)), false, "the old id does not mark the new note");
  assert.equal(currentNote(db, HER, at(30, 10))!.heardAt, null);
  assert.equal(b.spoken, null);
});

test("what the voice says: the sender first, then the note as written, without emoji", () => {
  assert.equal(speechText({ text: "Husk gymtøy 🎒👟 i dag!", from: "pappa" }), "Melding fra pappa. Husk gymtøy i dag!");
  assert.equal(speechText({ text: "Kos deg ❤️", from: null }), "Kos deg");
  assert.equal(speechText({ text: "🎉🎉", from: null }), "", "only emoji is nothing to say");
});

test("one child's note is not the other's", () => {
  const db = store();
  setNote(db, HER, { text: "Til henne", from: null }, at(30, 7));
  assert.equal(currentNote(db, "child_a", at(30, 8)), null);
});
