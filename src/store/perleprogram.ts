/**
 * What a bead program is (Perlekoden, docs/research/29): a list of lines read from the top, each
 * with a depth. A line one deeper than the `gjenta` above it is inside it. Pure, and it imports
 * nothing: the page bundles it, and the server judges with it what the page sends to her shelf.
 *
 * The words are data. The editor (ui/src/veggen/spill/programliste.ts) and the check below take
 * the list, so another game can have other words in the same editor.
 */
export interface Line {
  w: string;
  /** How many repeats it is inside. */
  d: number;
  /** Its number and its colour, for a word that has them. */
  n?: number;
  c?: string;
}

export interface Word {
  id: string;
  /** Lowest and highest number. */
  n?: readonly [number, number];
  c?: readonly string[];
  /** Other lines go inside it. */
  holds?: true;
}

/**
 * Every colour a bead can have, by id, in the order they lie in her box. A program may use any of
 * them. The first two are what a new program starts with. Their names bend in perlespraak.ts.
 */
export const COLOURS = ["rosa", "hvit", "rod", "oransje", "gul", "lysegronn", "gronn", "turkis", "lysebla", "bla", "lilla", "beige", "lysebrun", "brun", "gra", "svart"] as const;
/** The colours she is offered until she has said which ones she has («Fargene mine»). */
export const START_COLOURS: readonly string[] = ["rosa", "hvit", "rod", "gul", "gronn", "bla", "brun", "svart"];
/** Fewer than this is no pattern. */
export const MIN_COLOURS = 2;
/** The board has 14 rows of 14 pins, so no number is higher. */
export const SIZE = 14;

export const PERLEORD: readonly Word[] = [
  { id: "legg", n: [1, SIZE], c: COLOURS },
  { id: "rad" },
  { id: "speil" },
  { id: "gjenta", n: [1, SIZE], holds: true },
];

export const MAX_LINES = 40;
/** Repeats inside each other. */
export const MAX_DEPTH = 4;

const whole = (n: unknown, lo: number, hi: number): n is number => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;

/**
 * The program, built anew from what was sent or kept, or null when it is not one: an unknown word,
 * a number out of range, a line inside something that holds nothing. Nothing else that came along
 * is kept. An empty list is a program with no lines yet.
 */
export function cleanProgram(raw: unknown, words: readonly Word[] = PERLEORD): Line[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_LINES) return null;
  const out: Line[] = [];
  let deepest = 0;
  for (const x of raw as Partial<Line>[]) {
    const word = x && typeof x === "object" ? words.find((w) => w.id === x.w) : undefined;
    if (!word || !whole(x.d, 0, deepest)) return null;
    if (word.holds && x.d >= MAX_DEPTH) return null;
    if (word.n && !whole(x.n, word.n[0], word.n[1])) return null;
    if (word.c && !word.c.includes(x.c as string)) return null;
    out.push({ w: word.id, d: x.d, ...(word.n ? { n: x.n } : {}), ...(word.c ? { c: x.c } : {}) });
    deepest = x.d + (word.holds ? 1 : 0);
  }
  return out;
}

/** The colours she has, in the order of the box, or null when it is not a choice she can make. One this version does not know is left out. */
export function cleanColours(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const mine = COLOURS.filter((c) => raw.includes(c));
  return mine.length >= MIN_COLOURS ? mine : null;
}

/** A name fits under its drawing on the shelf. */
export const NAME_MAX = 20;
/** The name she typed, tidied, or null when it cannot be one (as a shelf's name, wallShelves.ts). */
export function patternName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim();
  return [...name].length <= NAME_MAX && /^[\p{L}\p{N} .,!&'’-]+$/u.test(name) && /[\p{L}\p{N}]/u.test(name) ? name : null;
}
