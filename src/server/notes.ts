/**
 * A song's notes, for the bars in the karaoke: a note file in the UltraStar text format (its version 1,
 * https://usdx.eu/format/), read into seconds and laid over the record that plays here.
 *
 * The file was timed against somebody's own copy of the song, and the record may be another cut of it.
 * Both have the words, and ours have times too (lyrics.ts), so the words say how far apart the two are:
 * no sound is listened to. A file that does not fit is refused with a reason, never played crooked.
 *
 * Pure. The files are the family's own and stay on the server: none is in this repository, and the
 * song in notes.test.ts is invented.
 */
import type { LyricLine } from "./lyrics.ts";

export interface SungNote { t: number; d: number; midi: number; text: string; gold: boolean; /** Rap and spoken words have no tone to hit. */ tone: boolean }
export interface SungLine { t: number; text: string; notes: SungNote[] }
export interface NoteFile { title: string; artist: string; lines: SungLine[] }
export type Read = { ok: true; file: NoteFile } | { ok: false; why: "no-tempo" | "no-notes" | "duet" };

const num = (s: string | undefined) => Number((s ?? "").trim().replace(",", "."));

export function readNotes(raw: string): Read {
  const head = new Map<string, string>(), lines: SungLine[] = [];
  let now: SungNote[] = [], beatS = 0, gap = 0, from = 0;
  const relative = () => /^yes$/i.test(head.get("RELATIVE") ?? "");
  const close = () => {
    if (!now.length) return;
    lines.push({ t: now[0].t, text: now.map((n) => n.text).join("").replace(/\s+/g, " ").trim(), notes: now });
    now = [];
  };
  for (const row of raw.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const h = /^#([^:]+):(.*)$/.exec(row);
    if (h) { head.set(h[1].trim().toUpperCase(), h[2].trim()); continue; }
    if (/^P\s*[12]/i.test(row)) return { ok: false, why: "duet" };
    if (/^E\s*$/.test(row)) break;
    if (/^-/.test(row)) {
      close();
      // The old way of writing it: every line counts from its own start, and the break says how far on that is.
      const far = /^-\s*(-?\d+)(?:\s+(-?\d+))?/.exec(row);
      if (far && relative()) from += Number(far[2] ?? far[1]);
      continue;
    }
    const n = /^([:*FRG])\s*(-?\d+)\s+(\d+)\s+(-?\d+)(?: (.*))?$/.exec(row);
    if (!n) continue;
    if (!beatS) {
      const bpm = num(head.get("BPM"));
      if (!(bpm > 0)) return { ok: false, why: "no-tempo" };
      // The format counts in quarters of its own beat.
      beatS = 60 / bpm / 4; gap = (num(head.get("GAP")) || 0) / 1000;
    }
    const text = n[5] ?? "";
    // "~" holds the syllable before it on another tone.
    now.push({ t: gap + (from + Number(n[2])) * beatS, d: Number(n[3]) * beatS, midi: 60 + Number(n[4]), text: text.replace(/~/g, ""), gold: n[1] === "*" || n[1] === "G", tone: n[1] === ":" || n[1] === "*" });
  }
  close();
  if (!lines.some((l) => l.notes.some((n) => n.tone))) return { ok: false, why: "no-notes" };
  return { ok: true, file: { title: head.get("TITLE") ?? "", artist: head.get("ARTIST") ?? "", lines } };
}

/** What a word sounds like on paper: no case, no accents, no signs. */
const bare = (s: string) => s.normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, "").toLowerCase();
/** Lines start within this of each other in two timings of the same cut: people tap a little early or late. */
const NEAR_S = 0.45;
/** This many words in a row are the same place in the song, or its repeat. */
const RUN = 3;
/** Fewer lines than this agreeing, or a smaller share of those that could be found, and it is chance. */
const LINES_MIN = 5, SHARE_MIN = 0.6;
/**
 * A file made from a European film tape runs 25 pictures a second where the film has 24, so it is that
 * much faster than the record; or the other way about. Any other speed is another performance. One of
 * these is believed only when it brings this many times more lines together than the file as it is.
 */
const SPEEDS = [1, 25 / 24, 24 / 25] as const, BETTER = 1.4;

export type Fit = { ok: true; /** The file's times, times `speed`, and `offset` added, are the record's. */ offset: number; speed: number; lines: number; of: number } | { ok: false; why: "other-words" | "other-cut"; lines: number; of: number };

/**
 * How much later the record sings it than the file says, and whether it runs at another speed. Every timed line looks up its first words in
 * the file, and a refrain finds all its places. The true distance is the one most lines share.
 */
export function fitTo(file: NoteFile, words: readonly LyricLine[]): Fit {
  const heard: { w: string; t: number }[] = [];
  for (const l of file.lines) {
    // Syllables become words again: a new one begins where the text has a space.
    let w = "", t = 0;
    const put = () => { const b = bare(w).trim(); if (b) heard.push({ w: b, t }); w = ""; };
    for (const n of l.notes) for (const [i, part] of n.text.split(/(\s+)/).entries()) {
      if (/^\s+$/.test(part)) { put(); continue; }
      if (!part) continue;
      if (!w) t = n.t + (i ? n.d / 2 : 0);
      w += part;
    }
    put();
  }
  const found: { by: number; at: number; t: number }[] = [];
  let of = 0;
  words.forEach((l, by) => {
    const first = bare(l.text).split(/\s+/).filter(Boolean).slice(0, RUN);
    if (l.t === null || first.length < RUN) return;
    let here = false;
    for (let i = 0; i + RUN <= heard.length; i++) if (first.every((w, k) => heard[i + k].w === w)) { found.push({ by, at: l.t, t: heard[i].t }); here = true; }
    if (here) of++;
  });
  let best: number[] = [], lines = 0, speed = 1;
  for (const by of SPEEDS) {
    const votes = found.map((v) => ({ by: v.by, off: v.at - v.t * by })).sort((a, b) => a.off - b.off);
    let some: number[] = [], most = 0;
    for (let i = 0; i < votes.length; i++) {
      const near = votes.slice(i).filter((v) => v.off - votes[i].off <= NEAR_S * 2), n = new Set(near.map((v) => v.by)).size;
      if (n > most) { most = n; some = near.map((v) => v.off); }
    }
    if (by === 1 || most > lines * BETTER) { best = some; lines = most; speed = by; }
  }
  if (of < LINES_MIN) return { ok: false, why: "other-words", lines, of };
  if (lines < LINES_MIN || lines < of * SHARE_MIN) return { ok: false, why: "other-cut", lines, of };
  return { ok: true, offset: Math.round(best[best.length >> 1] * 1000) / 1000, speed, lines, of };
}

const ms = (x: number) => Math.round(x * 1000) / 1000;
/**
 * The song as this record has it: moved, at its speed, and without what this record does not have. A file may go
 * on after the record has faded out, or begin before its first second.
 */
export const laid = (file: NoteFile, by: number, duration = Infinity, speed = 1): NoteFile => ({ ...file, lines: file.lines.flatMap((l) => {
  const notes = l.notes.map((n) => ({ ...n, t: ms(n.t * speed + by), d: ms(n.d * speed) })).filter((n) => n.t >= 0 && n.t + n.d <= duration - 0.5);
  return notes.length ? [{ t: notes[0].t, text: notes.map((n) => n.text).join("").replace(/\s+/g, " ").trim(), notes }] : [];
}) });
