/**
 * Perlekoden's language: how its words are said, and what a program does on the board (note 29 §3.1).
 * No DOM here. What a program is, and its limits: store/perleprogram.ts.
 *
 * The rules of the board, chosen so that it does what a child with real beads expects:
 *
 *   - A pin holds one bead. `legg` puts each bead on the first free pin of the row, from the left.
 *   - A row is full at 14. A bead with no pin falls outside, and the program goes on.
 *     It never goes on to the next row by itself: `ny rad` does that.
 *   - The board is full after 14 rows. The first bead laid below it ends the run, for nothing after it
 *     can change the board. `ny rad` after the last row is nothing: a program that ends with it is right.
 *   - `speil raden`: the mirror stands in the middle of the board, and afterwards the row is the same
 *     read from both sides. The left half is what she sees in it: three beads give three on the far
 *     right, with free pins between, and the next `legg` goes on in the gap. With more than half the row
 *     laid, the right half is laid anew. 14 has no middle bead; on a board that has one (29) it is
 *     its own mirror image and stays.
 *
 * Nothing is an error. What did not fit is counted, and said in one line (runLine).
 */
import { MAX_LINES, SIZE, type Line } from "../../../../store/perleprogram.ts";
import { endOf } from "./programliste.ts";

// ── the words ───────────────────────────────────────────────────────
/** One bead, and several: "1 hvit", "6 hvite", "3 rosa", "2 blå". */
const COLOUR_WORD: Record<string, readonly [string, string]> = {
  rosa: ["rosa", "rosa"], hvit: ["hvit", "hvite"], rod: ["rød", "røde"], gul: ["gul", "gule"],
  gronn: ["grønn", "grønne"], bla: ["blå", "blå"], brun: ["brun", "brune"], svart: ["svart", "svarte"],
  oransje: ["oransje", "oransje"], lysegronn: ["lysegrønn", "lysegrønne"], turkis: ["turkis", "turkise"], lysebla: ["lyseblå", "lyseblå"],
  lilla: ["lilla", "lilla"], beige: ["beige", "beige"], lysebrun: ["lysebrun", "lysebrune"], gra: ["grå", "grå"],
};
export const colourWord = (c: string, n: number): string => COLOUR_WORD[c][n === 1 ? 0 : 1];
/** "lilla", "lilla og grå", "lilla, turkis og grå". */
export const colourList = (cs: readonly string[]): string => cs.map((c) => colourWord(c, 1)).join(", ").replace(/, (?=[^,]*$)/, " og ");
export const beads = (n: number): string => (n === 1 ? "1 perle" : `${n} perler`);
export const times = (n: number): string => (n === 1 ? "gang" : "ganger");

/** A line as she would say it: "legg 6 hvite", "gjenta 7 ganger". For a screen reader and the tests; the page draws its parts. */
export function lineWords(l: Line): string {
  if (l.w === "legg") return `legg ${l.n} ${colourWord(l.c!, l.n!)}`;
  if (l.w === "gjenta") return `gjenta ${l.n} ${times(l.n!)}`;
  return l.w === "rad" ? "ny rad" : "speil raden";
}

// ── the runner ──────────────────────────────────────────────────────
/** A colour per pin, row by row; null is an empty pin. */
export type Cells = (string | null)[];
export interface Bead { at: number; c: string }
/** One line carried out once. A `gjenta` is a step each time round. */
export interface Step {
  line: number;
  put: Bead[];
  /** Beads that found no free pin. */
  out: number;
  /** The repeats it is inside, from the outermost: the line, and which time round it is. */
  loops: [line: number, turn: number][];
}
export interface Run {
  steps: Step[];
  cells: Cells;
  /** How many beads found no pin, and the first few of them, to show beside the line about it. */
  out: number;
  fell: string[];
  /** The mirror laid another colour where a bead was: the row was longer than half. */
  swapped: boolean;
  /** `full`: a bead was laid below the last row. `long`: it went round so many times that it was stopped. */
  end: "done" | "full" | "long";
}
const FELL_MAX = 14;
/** A board of 196 single beads with a repeat round each needs under 500. */
const MAX_STEPS = 60 * MAX_LINES;

export const emptyBoard = (size = SIZE): Cells => Array.from({ length: size * size }, () => null);

export function run(lines: readonly Line[], size = SIZE): Run {
  const cells = emptyBoard(size), steps: Step[] = [], loops: [number, number][] = [];
  const fell: string[] = [];
  let row = 0, out = 0, swapped = false, end: Run["end"] = "done";
  const step = (line: number): Step => {
    const s: Step = { line, put: [], out: 0, loops: loops.map(([l, t]) => [l, t]) };
    steps.push(s);
    return s;
  };
  const miss = (s: Step, n: number, c: string) => { s.out += n; out += n; for (let k = 0; k < n && fell.length < FELL_MAX; k++) fell.push(c); };
  const put = (s: Step, col: number, c: string) => { cells[row * size + col] = c; s.put.push({ at: row * size + col, c }); };

  const enough = (): boolean => { if (steps.length >= MAX_STEPS) end = "long"; return end === "long"; };

  /** False: the run is over. */
  const go = (from: number, to: number): boolean => {
    for (let i = from; i < to; i = endOf(lines, i)) {
      if (enough()) return false;
      const l = lines[i], inner = endOf(lines, i);
      if (l.w === "gjenta") {
        if (inner === i + 1) { step(i); continue; } // nothing in it to repeat
        for (let t = 1; t <= l.n!; t++) {
          if (enough()) return false;
          loops.push([i, t]);
          step(i);
          if (!go(i + 1, inner)) return false;
          loops.pop();
        }
      } else if (l.w === "legg") {
        const s = step(i);
        if (row >= size) { miss(s, l.n!, l.c!); end = "full"; return false; }
        for (let k = 0; k < l.n!; k++) {
          let col = 0;
          while (col < size && cells[row * size + col] !== null) col++;
          if (col < size) put(s, col, l.c!); else miss(s, 1, l.c!);
        }
      } else if (l.w === "speil") {
        const s = step(i);
        // From the middle and outwards, as the bead beside the mirror is seen first.
        if (row < size) for (let col = Math.floor(size / 2) - 1; col >= 0; col--) {
          const c = cells[row * size + col], was = cells[row * size + size - 1 - col];
          if (c === null || was === c) continue;
          swapped ||= was !== null;
          put(s, size - 1 - col, c);
        }
      } else { step(i); row++; }
    }
    return true;
  };
  go(0, lines.length);
  return { steps, cells, out, fell, swapped, end };
}

/** The board after the first `n` steps. */
export function boardAt(r: Run, n: number, size = SIZE): Cells {
  const cells = emptyBoard(size);
  for (const s of r.steps.slice(0, n)) for (const b of s.put) cells[b.at] = b.c;
  return cells;
}

/** The one kind line about what she may not have expected, or "" when there is nothing to say. */
export function runLine(r: Run): string {
  if (r.end === "full") return "Plata er full, så resten av perlene fikk ikke plass.";
  if (r.end === "long") return "Programmet er så langt at vi stoppet her.";
  if (r.out) return `${beads(r.out)} fikk ikke plass. En rad har plass til 14.`;
  return r.swapped ? "Speilet står midt på raden, så høyre halvdel ble lagt på nytt." : "";
}

export function countColours(cells: Cells): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of cells) if (c) out[c] = (out[c] ?? 0) + 1;
  return out;
}

// ── the time a run takes on the screen ──────────────────────────────
const BEAD_MS = 110, TURN_MS = 130, LONGEST_MS = 6000;
/** When each step begins, and how long its beads have between them. A long program goes faster, never longer than six seconds. */
export function timing(r: Run): { at: number[]; bead: number; whole: number } {
  const took = r.steps.map((s) => Math.max(s.put.length * BEAD_MS, TURN_MS));
  const sum = took.reduce((a, b) => a + b, 0), k = Math.min(1, LONGEST_MS / Math.max(1, sum));
  let t = 0;
  const at = took.map((ms) => { const now = t; t += ms * k; return now; });
  return { at, bead: BEAD_MS * k, whole: t };
}

// ── «Perle den»: one row at a time ──────────────────────────────────
/** Beads of one colour beside each other; null is free pins to jump over. */
export interface Group { c: string | null; n: number }

/** The rows to lay, down to the last that has beads. Free pins after the last bead of a row are not said. */
export function rowsToLay(cells: Cells, size = SIZE): Group[][] {
  const rows: Group[][] = [];
  for (let r = 0; r < size; r++) {
    const row: Group[] = [];
    for (const c of cells.slice(r * size, (r + 1) * size)) { const last = row.at(-1); if (last?.c === c) last.n++; else row.push({ c, n: 1 }); }
    if (row.at(-1)?.c === null) row.pop();
    rows.push(row);
  }
  while (rows.length && !rows.at(-1)!.length) rows.pop();
  return rows;
}
export const groupWords = (g: Group): string => (g.c === null ? `hopp over ${g.n}` : `${g.n} ${colourWord(g.c, g.n)}`);
/** "Rad 3: 5 hvite, 4 grønne, 5 hvite". */
export const rowWords = (row: readonly Group[], n: number): string => `Rad ${n}: ${row.length ? row.map(groupWords).join(", ") : "ingen perler"}`;
