/** Note files (notes.ts). The song is invented: no real song's words or tune may be in this repository. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fitTo, laid, readNotes, type NoteFile } from "./notes.ts";

const LINES = ["Traktoren star i regnet", "Hele natta lang og vat", "Kjor meg hjem du rode", "Ingen vet hvor veien gar", "Kjor meg hjem du rode", "Manen henger over laven", "Kjor meg hjem du rode", "Snart er det morgen igjen"];
/** One beat in the file is 0.125 s (BPM 120, counted in quarters); a line every 40 beats, 5 s. */
const RAW = ["\uFEFF#TITLE:Traktoren", "#ARTIST:Ingen", "#BPM:120,0", "#GAP:2000", ...LINES.flatMap((l, i) => [
  ...l.split(" ").map((w, k) => `${i === 2 && k === 0 ? "*" : ":"} ${i * 40 + k * 4} 3 ${k - 2} ${k ? " " : ""}${w}`), `- ${i * 40 + 30}`]), "E"].join("\r\n");
const file = (raw = RAW): NoteFile => { const r = readNotes(raw); assert.ok(r.ok); return r.file; };
const lrc = (at: (i: number) => number, lines = LINES) => lines.map((text, i) => ({ t: at(i), text }));

test("beats become seconds, and tones become notes on the piano", () => {
  const f = file();
  assert.deepEqual([f.title, f.artist, f.lines.length, f.lines[1].text], ["Traktoren", "Ingen", 8, LINES[1]]);
  assert.deepEqual(f.lines[1].notes[1], { t: 2 + 44 * 0.125, d: 0.375, midi: 59, text: " natta", gold: false, tone: true });
  assert.equal(f.lines[2].notes[0].gold, true);
});

test("a file that cannot be used says why", () => {
  const why = (raw: string) => { const r = readNotes(raw); return r.ok ? "ok" : r.why; };
  assert.equal(why("#BPM:120\nP1\n: 0 4 0 Hei\nE"), "duet");
  assert.equal(why("#TITLE:x\n: 0 4 0 Hei\nE"), "no-tempo");
  assert.equal(why("#BPM:120\nF 0 4 0 Hei\nE"), "no-notes");
  assert.equal(why("<html>Please login"), "no-notes");
});

test("it is laid over the record by the words, however far apart, and refrains do not fool it", () => {
  for (const off of [0, 7.3, -1.4]) {
    // Whoever timed the words was up to a fifth of a second off, line by line.
    const r = fitTo(file(), lrc((i) => 2 + i * 5 + off + [0.1, -0.2, 0.05, 0, 0.15, -0.1, 0.2, 0][i]));
    assert.ok(r.ok && Math.abs(r.offset - off) < 0.12, JSON.stringify(r));
    assert.deepEqual([r.lines, r.of], [8, 8]);
    assert.equal(laid(file(), r.offset + 5).lines[0].notes[0].t, Math.round((7 + r.offset) * 1000) / 1000);
  }
});

test("another cut and another song are refused", () => {
  const cut = fitTo(file(), lrc((i) => 2 + i * 5 + i * 3));
  assert.equal(cut.ok, false);
  assert.equal(!cut.ok && cut.why, "other-cut", "a live version, slower all the way");
  const other = fitTo(file(), lrc((i) => i * 5, LINES.map((_, i) => `Noe helt annet nummer ${i}`)));
  assert.equal(!other.ok && other.why, "other-words");
});

test("a word cut in syllables, and one that is held, are still that word", () => {
  const f = file("#BPM:120\n: 0 2 0 Trak\n: 2 2 0 to\n: 4 2 1 ren\n: 6 4 2 ~\n: 12 4 0  star\nE");
  assert.equal(f.lines[0].text, "Traktoren star");
});

test("what the record does not have is left out, at both ends", () => {
  const f = laid(file(), -4, 30);
  assert.equal(f.lines[0].text, LINES[1], "it began before the record did");
  assert.ok(f.lines.flatMap((l) => l.notes).every((n) => n.t >= 0 && n.t + n.d <= 29.5));
  assert.equal(laid(file(), 0, 20).lines.length, 4);
});

test("a file from a film tape runs a twenty-fifth too fast, and is stretched", () => {
  const long = [0, 1, 2].flatMap((k) => LINES.map((l, i) => ({ l, at: (k * 8 + i) * 40 })));
  const f = file(["#TITLE:x", "#ARTIST:y", "#BPM:120", "#GAP:0", ...long.flatMap(({ l, at }) => [...l.split(" ").map((w, k) => `: ${at + k * 4} 3 0 ${k ? " " : ""}${w}`), `- ${at + 30}`]), "E"].join("\n"));
  const r = fitTo(f, long.map(({ l, at }, i) => ({ t: at * 0.125 * 25 / 24 + 3 + [0.1, -0.1, 0][i % 3], text: l })));
  assert.ok(r.ok && r.speed === 25 / 24 && Math.abs(r.offset - 3) < 0.12, JSON.stringify(r));
  assert.ok(Math.abs(laid(f, r.offset, 200, r.speed).lines[23].t - (115 * 25 / 24 + 3)) < 0.12);
  assert.equal((fitTo(f, long.map(({ l, at }) => ({ t: at * 0.125 + 3, text: l }))) as { speed: number }).speed, 1);
});

test("the old way of writing it, where every line counts from its own start", () => {
  const old = file("#BPM:120\n#GAP:1000\n#RELATIVE:yes\n: 0 4 0 Hei\n- 6 16\n: 0 4 0 hopp\n: 8 4 2 og\n- 14 40\n: 2 4 0 sprett\nE");
  assert.deepEqual(old.lines.flatMap((l) => l.notes.map((n) => n.t)), [1, 3, 4, 1 + 58 * 0.125]);
});
