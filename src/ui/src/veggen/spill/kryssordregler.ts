/**
 * Kryssord: what happens on the board when she taps, writes, rubs out or asks for a letter (note 41 §5). Pure, and no page:
 * each move takes the play as it is and gives it back as it becomes.
 *
 * Children write a word in two ways, the whole of it or only what is missing, and one rule takes both (skriv). A word that is
 * right settles: its letters can no longer be rubbed out. So does a letter the page gave her.
 */
import { rutene, rutenett, type Kryss, type Lagt } from "./kryssordlegg.ts";

/** What does not change while she plays: the answer, and which words a square is in. */
export interface Plan {
  w: number; h: number;
  /** The right letter of each square, "" for a hole. */
  svar: string[];
  /** The words as they are numbered, across before down, each with its squares. */
  ord: { o: Lagt; ruter: number[] }[];
  /** For each square its word across and its word down, as places in `ord`; -1 for none. */
  i: [bort: number, ned: number][];
}
export function plan(k: Kryss): Plan {
  const ord = k.ord.map((o) => ({ o, ruter: rutene(k, o) })), i = Array.from({ length: k.w * k.h }, (): [number, number] => [-1, -1]);
  ord.forEach(({ o, ruter }, n) => { for (const c of ruter) i[c][o.ned ? 1 : 0] = n; });
  return { w: k.w, h: k.h, svar: rutenett(k), ord, i };
}

export interface Spill {
  /** What stands in each square, "" for nothing yet. */
  har: string[];
  /** Settled: in a word that is right. */
  fast: boolean[];
  /** The page gave her this letter. */
  gitt: boolean[];
  /** Marked as wrong, since she asked where. */
  feil: boolean[];
  /** The square she is at, and whether she writes downwards. */
  at: number; ned: boolean;
}

const lukket = (s: Spill, c: number) => s.fast[c] || s.gitt[c];
/** The word she is on. */
export const ordet = (p: Plan, s: Pick<Spill, "at" | "ned">): number => { const [bort, ned] = p.i[s.at]; return s.ned ? (ned >= 0 ? ned : bort) : bort >= 0 ? bort : ned; };
export const ferdig = (p: Plan, s: Spill, n: number): boolean => p.ord[n].ruter.every((c) => s.fast[c]);
export const antallFerdige = (p: Plan, s: Spill): number => p.ord.filter((_, n) => ferdig(p, s, n)).length;
export const altFerdig = (p: Plan, s: Spill): boolean => antallFerdige(p, s) === p.ord.length;
/** A word with a letter in every square that is not right: how many are wrong. 0 for every other word. */
export const gale = (p: Plan, s: Spill, n: number): number => (p.ord[n].ruter.every((c) => s.har[c]) ? p.ord[n].ruter.filter((c) => s.har[c] !== p.svar[c]).length : 0);
/** More than half of the letters were given: then it was not on her own. */
export const mestGitt = (p: Plan, s: Spill): boolean => s.gitt.filter(Boolean).length * 2 > p.svar.filter(Boolean).length;

/** Any word that is right from end to end is settled. Which ones are new. */
function sett(p: Plan, s: Spill): { s: Spill; riktig: number[] } {
  const riktig = p.ord.flatMap((x, n) => (!ferdig(p, s, n) && x.ruter.every((c) => s.har[c] === p.svar[c]) ? [n] : []));
  if (!riktig.length) return { s, riktig };
  const fast = [...s.fast];
  for (const n of riktig) for (const c of p.ord[n].ruter) fast[c] = true;
  return { s: { ...s, fast }, riktig };
}

/**
 * Where she starts in a word: its first square, also when that one is settled, for then both the whole word and only what is
 * missing come right (skriv). In a word she has begun on herself, the first empty square: there she goes on.
 */
function start(p: Plan, s: Spill, n: number): number {
  const { ruter } = p.ord[n];
  return ruter.some((c) => s.har[c] && !lukket(s, c)) ? ruter.find((c) => !s.har[c]) ?? ruter.find((c) => !lukket(s, c))! : ruter[0];
}
const til = (p: Plan, s: Spill, n: number): Spill => ({ ...s, at: start(p, s, n), ned: p.ord[n].o.ned });

export function ny(p: Plan): Spill {
  const tom = () => p.svar.map(() => false), s: Spill = { har: p.svar.map(() => ""), fast: tom(), gitt: tom(), feil: tom(), at: p.ord[0].ruter[0], ned: p.ord[0].o.ned };
  return til(p, s, 0);
}

/** A tap on a square. The one she is at: turn. Another of the same word: go there. Else its word across, or down when that is the only one, or the only one not done. */
export function velg(p: Plan, s: Spill, c: number): Spill {
  if (!p.svar[c]) return s;
  if (c === s.at) return snu(p, s);
  const [bort, ned] = p.i[c], her = ordet(p, s);
  if (bort === her || ned === her) return { ...s, at: c, ned: ned === her };
  return { ...s, at: c, ned: bort < 0 || (ned >= 0 && ferdig(p, s, bort) && !ferdig(p, s, ned)) };
}
/** A tap on a clue. */
export const velgOrd = (p: Plan, s: Spill, n: number): Spill => til(p, s, n);

/** The other word of a square where two cross. */
export const snu = (p: Plan, s: Spill): Spill => (p.i[s.at].every((n) => n >= 0) ? { ...s, ned: ordet(p, s) !== p.i[s.at][1] } : s);

/**
 * A letter. On a square that is settled, the same letter goes past it, since she writes the whole word; another letter goes to
 * the next square that is open, since she writes what is missing. The last letter of a word does not jump away.
 */
export function skriv(p: Plan, s: Spill, bokstav: string): { s: Spill; riktig: number[] } {
  const n = ordet(p, s), { ruter } = p.ord[n], i = ruter.indexOf(s.at), ned = p.ord[n].o.ned, neste = (c: number) => ruter[Math.min(ruter.indexOf(c) + 1, ruter.length - 1)];
  let c = s.at;
  if (lukket(s, c)) {
    if (s.har[c] === bokstav && i < ruter.length - 1) return { s: { ...s, at: neste(c), ned }, riktig: [] };
    const åpen = [...ruter.slice(i + 1), ...ruter.slice(0, i)].find((x) => !lukket(s, x));
    if (åpen === undefined || s.har[c] === bokstav) return { s, riktig: [] };
    c = åpen;
  }
  const har = [...s.har], feil = [...s.feil];
  har[c] = bokstav;
  feil[c] = false;
  const ut = sett(p, { ...s, har, feil, at: c, ned });
  // The word is right: she stays, and reads it. Else on to the next.
  return ut.riktig.includes(n) ? ut : { ...ut, s: { ...ut.s, at: neste(c) } };
}

/** Rubs out the letter she is at; when there is none, or it is settled, the one before it. */
export function visk(p: Plan, s: Spill): Spill {
  const ned = p.ord[ordet(p, s)].o.ned, { ruter } = p.ord[ordet(p, s)], i = ruter.indexOf(s.at), c = s.har[s.at] && !lukket(s, s.at) ? s.at : ruter[Math.max(0, i - 1)];
  if (!s.har[c] || lukket(s, c)) return { ...s, at: c, ned };
  const har = [...s.har], feil = [...s.feil];
  har[c] = "";
  feil[c] = false;
  return { ...s, har, feil, at: c, ned };
}

/** The next word that is not done, or the one before; the same one when it is the only one left. */
export function neste(p: Plan, s: Spill, vei: 1 | -1 = 1): Spill {
  const her = ordet(p, s), n = p.ord.length;
  for (let k = 1; k <= n; k++) { const m = (her + vei * k + n * k) % n; if (!ferdig(p, s, m)) return til(p, s, m); }
  return s;
}

/** Gives her a letter: in the square she is at, else the next one of the word that is empty or wrong, else in the next word. */
export function gi(p: Plan, s: Spill): { s: Spill; riktig: number[] } {
  const mangler = (c: number) => s.har[c] !== p.svar[c], n = ordet(p, s), { ruter } = p.ord[n], i = ruter.indexOf(s.at);
  const c = [...ruter.slice(i), ...ruter.slice(0, i)].find(mangler);
  if (c === undefined) { const t = neste(p, s); return ordet(p, t) === n ? { s, riktig: [] } : gi(p, t); }
  const har = [...s.har], gitt = [...s.gitt], feil = [...s.feil];
  har[c] = p.svar[c];
  gitt[c] = true;
  feil[c] = false;
  return sett(p, { ...s, har, gitt, feil, at: c, ned: p.ord[n].o.ned });
}

/** An arrow: the next square that way, over the holes, and she writes that way when there is a word there. Null: there is none, she goes out of the board. */
export function flytt(p: Plan, s: Spill, dx: number, dy: number): Spill | null {
  for (let x = (s.at % p.w) + dx, y = Math.floor(s.at / p.w) + dy; x >= 0 && y >= 0 && x < p.w && y < p.h; x += dx, y += dy) {
    const c = y * p.w + x;
    if (p.svar[c]) return { ...s, at: c, ned: dy ? p.i[c][1] >= 0 : p.i[c][0] < 0 };
  }
  return null;
}

/** «Vis meg hvor»: the wrong letters of the word she is on are marked, and she stands on the first. */
export function visFeil(p: Plan, s: Spill): Spill {
  const { ruter, o } = p.ord[ordet(p, s)], galt = ruter.filter((c) => s.har[c] && s.har[c] !== p.svar[c]), feil = [...s.feil];
  for (const c of galt) feil[c] = true;
  return galt.length ? { ...s, feil, at: galt[0], ned: o.ned } : s;
}

// ── as text ─────────────────────────────────────────────────────────
/** The board as it stands, row by row: "." for a hole, "_" for an empty square, a small letter for one that was given. */
export const somTekst = (p: Plan, s: Spill): string => p.svar.map((r, c) => (!r ? "." : !s.har[c] ? "_" : s.gitt[c] ? s.har[c].toLocaleLowerCase("nb") : s.har[c])).join("");
/** The answer, row by row, "." for a hole: what a board handed in is held against (engine.ts, check). */
export const fasit = (svar: readonly string[]): string => svar.map((c) => c || ".").join("");
/** A board she left, with her letters in it; null when the text is of another board. */
export function fraTekst(p: Plan, tekst: string): Spill | null {
  const t = [...tekst];
  if (t.length !== p.svar.length || t.some((c, i) => (c === ".") !== !p.svar[i] || !/^[._A-ZÆØÅa-zæøå]$/.test(c))) return null;
  const s = ny(p), stor = t.map((c) => (c === "." || c === "_" ? "" : c.toLocaleUpperCase("nb")));
  const { s: ut } = sett(p, { ...s, har: stor, gitt: t.map((c, i) => /[a-zæøå]/.test(c) && stor[i] === p.svar[i]) });
  const første = p.ord.findIndex((_, n) => !ferdig(p, ut, n));
  return til(p, ut, Math.max(0, første));
}
