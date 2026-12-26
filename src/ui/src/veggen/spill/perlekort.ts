/**
 * The three cards in Perlekoden, and the one line that stands over the program (note 29 §3.1,
 * "First five minutes"). Pure: the line is worked out from the program as it is, so she can do
 * things in any order, and nothing counts how far she has come.
 */
import { PERLEORD, SIZE, type Line } from "../../../../store/perleprogram.ts";
import { run, type Cells } from "./perlespraak.ts";
import { editor, endOf, same } from "./programliste.ts";

const legg = (d: number, n: number, c: string): Line => ({ w: "legg", d, n, c });
const gjenta = (d: number, n: number): Line => ({ w: "gjenta", d, n });
const rad = (d: number): Line => ({ w: "rad", d });

const ED = editor(PERLEORD);

/** From light to dark: a colour she does not have gives its place to one that is about as light. */
const LIGHT = ["hvit", "beige", "gul", "lysebla", "lysegronn", "rosa", "oransje", "gra", "turkis", "lysebrun", "rod", "gronn", "lilla", "bla", "brun", "svart"];
/** The same program in the colours she has. Two colours never become one, so stripes are still stripes. */
export function inColours(lines: readonly Line[], have: readonly string[]): readonly Line[] {
  const used = [...new Set(lines.flatMap((l) => l.c ?? []))], free = have.filter((c) => !used.includes(c)), to = new Map<string, string>();
  for (const c of used) {
    if (have.includes(c)) continue;
    const far = (x: string) => Math.abs(LIGHT.indexOf(x) - LIGHT.indexOf(c));
    const next = [...free].sort((a, b) => far(a) - far(b))[0];
    if (next) { to.set(c, next); free.splice(free.indexOf(next), 1); }
  }
  return to.size ? lines.map((l) => (l.c && to.has(l.c) ? { ...l, c: to.get(l.c)! } : l)) : lines;
}

export interface Card { id: string; name: string; about: string; lines: readonly Line[] }

/** A chessboard. In «Noe er galt» the last two `legg` have changed places, and every row comes out alike. */
export const CHESS: readonly Line[] = [
  gjenta(0, 7), gjenta(1, 7), legg(2, 1, "bla"), legg(2, 1, "hvit"), rad(1), gjenta(1, 7), legg(2, 1, "hvit"), legg(2, 1, "bla"), rad(1),
];
export const CARDS: readonly Card[] = [
  { id: "stripete", name: "Stripete", about: "En rad med striper. Hva skjer når du endrer den?", lines: [gjenta(0, 7), legg(1, 1, "rosa"), legg(1, 1, "hvit")] },
  { id: "galt", name: "Noe er galt", about: "Fire programmer som ikke gjør det de skulle. Finn feilen.", lines: [...CHESS.slice(0, 6), CHESS[7], CHESS[6], CHESS[8]] },
  { id: "tom", name: "Tom plate", about: "Her lager du ditt eget mønster.", lines: [] },
];

/**
 * The programs in «Noe er galt», behind the one card. Each has one fault, of a kind of its own, and one press mends
 * it: two lines changed about, a line outside its repeat, a number, a line that comes too early.
 */
export interface Fault { id: string; lines: readonly Line[]; mended: readonly Line[]; /** What it should have been, and what kind of fault. */ says: string; done: string }
const STRIPES = (last: number): readonly Line[] => [gjenta(0, 7), legg(1, 14, "rod"), rad(1), legg(1, 14, "hvit"), rad(last)];
const SQUARES = (n: number): readonly Line[] => [gjenta(0, 7), legg(1, 7, "gul"), legg(1, n, "gronn"), rad(1), gjenta(0, 7), legg(1, 7, "gronn"), legg(1, 7, "gul"), rad(1)];
const speil = (d: number): Line => ({ w: "speil", d });
export const FAULTS: readonly Fault[] = [
  { id: "galt", lines: CARDS[1].lines, mended: CHESS, says: "Det skulle bli et sjakkbrett. To linjer har byttet plass.", done: "Nå er det et sjakkbrett. Du fant feilen." },
  { id: "galtinn", lines: STRIPES(0), mended: STRIPES(1), says: "Det skulle bli striper på hele plata. En linje står utenfor gjenta.", done: "Nå er det striper på hele plata. Du fant feilen." },
  { id: "galttall", lines: SQUARES(5), mended: SQUARES(7), says: "Det skulle bli fire store ruter. Ett tall er feil.", done: "Nå er det fire store ruter. Du fant feilen." },
  { id: "galtspeil", lines: [gjenta(0, 14), legg(1, 2, "svart"), legg(1, 3, "gul"), speil(1), legg(1, 2, "svart"), rad(1)], mended: [gjenta(0, 14), legg(1, 2, "svart"), legg(1, 3, "gul"), legg(1, 2, "svart"), speil(1), rad(1)],
    says: "Det skulle bli likt på begge sider, uten hull. En linje kommer for tidlig.", done: "Nå er det likt på begge sider. Du fant feilen." },
];
export const faultOf = (id: string): Fault | null => FAULTS.find((f) => f.id === id) ?? null;
const used = (lines: readonly Line[]): string[] => [...new Set(lines.flatMap((l) => l.c ?? []))];
/** The board a program was meant to be, in the colours of the program as she has it. */
export function meantCells(f: Fault, lines: readonly Line[], have: readonly string[]): Cells {
  const from = used(f.lines), hers = used(lines), to = hers.length === from.length ? hers : used(inColours(f.lines, have));
  return run(f.mended).cells.map((c) => (c === null ? null : to[from.indexOf(c)]));
}
/** The pattern alone, whatever its colours are: each by the order it comes in. */
const pattern = (cells: Cells): string => { const seen: string[] = []; return cells.map((c) => { if (c === null) return "-"; if (!seen.includes(c)) seen.push(c); return seen.indexOf(c); }).join(); };
/** It lays the pattern it was meant to, in any colours and by any way that leads there. */
export const isMended = (f: Fault, lines: readonly Line[]): boolean => pattern(run(lines).cells) === pattern(run(f.mended).cells);
/** The chessboard it was meant to be, in the two colours of the program she has. */
export const chessCells = (lines: readonly Line[], have: readonly string[]): Cells => meantCells(FAULTS[0], lines, have);
/** A chessboard in any two colours, whichever of them is in the corner. */
export function isChess(lines: readonly Line[]): boolean {
  const { cells } = run(lines), [a, b] = cells;
  return !!a && !!b && a !== b && cells.every((c, i) => c === ((i + Math.floor(i / SIZE)) % 2 ? b : a));
}

/** What has a soft light round it: Kjør, a part of a line, the free line at the end, a word on the shelf, or «Ta med». */
export type Glow = { on: "kjor" | "end" | "take" } | { on: "slot"; line: number; slot: "n" | "c" } | { on: "word"; id: string } | null;
export interface Hint { text: string; glow: Glow }
const NONE: Hint = { text: "", glow: null };

/** `at`: the lit line. `fresh`: the board shows this very program. `start`: Stripete as it was dealt, in the colours she has. */
export function hint(card: string, lines: readonly Line[], at: number, fresh: boolean, start: readonly Line[] = CARDS[0].lines): Hint {
  if (card === "tom") return lines.length ? NONE : { text: "Trykk på et ord nederst for å skrive den første linja.", glow: null };
  const f = faultOf(card);
  if (f) return isMended(f, lines) ? { text: fresh ? f.done : "Trykk på Kjør og se.", glow: fresh ? null : { on: "kjor" } } : { text: f.says, glow: null };
  if (card !== "stripete") return NONE;
  const g = lines.findIndex((l) => l.w === "gjenta"), c = lines.findIndex((l) => l.w === "legg");
  if (g < 0 || c < 0) return NONE;
  if (!fresh) return { text: same(lines, start) ? "Trykk på Kjør og se hva programmet gjør." : "Trykk på Kjør og se hva som skjer nå.", glow: { on: "kjor" } };
  if (lines.length === start.length) {
    if (lines[g].n === start[0].n) return { text: `Trykk på tallet ${lines[g].n}, og bytt det med et annet.`, glow: { on: "slot", line: g, slot: "n" } };
    if (lines.every((l, i) => l.c === start[i]?.c)) return { text: "Trykk på en farge, og bytt den også.", glow: { on: "slot", line: c, slot: "c" } };
  }
  const rows = lines.findIndex((l) => l.w === "rad");
  if (rows < 0) return at < lines.length ? { text: "Vil du ha flere rader? Trykk på den tomme linja nederst.", glow: { on: "end" } } : { text: "Trykk på «ny rad», så går neste perle ned på en ny rad.", glow: { on: "word", id: "rad" } };
  const round = lines.findIndex((l, i) => { const inside = lines.slice(i + 1, endOf(lines, i)); return l.w === "gjenta" && inside.some((x) => x.w === "rad") && inside.some((x) => x.w === "legg"); });
  if (round >= 0) return lines[round].n === 2
    ? { text: "Hvor mange rader vil du ha? Trykk på tallet 2, og bytt det.", glow: { on: "slot", line: round, slot: "n" } }
    : { text: "Trykk på Behold hvis du vil ta vare på mønsteret.", glow: null };
  const lit = lines[at];
  if (lit?.w === "gjenta" && ED.take({ lines, at, past: [] }).lines !== lines) return { text: "Trykk på «Ta med», så gjentar den linjene over også.", glow: { on: "take" } };
  return at < lines.length ? { text: "Trykk på den tomme linja nederst. Så kan du gjenta alt sammen.", glow: { on: "end" } } : { text: "Trykk på «gjenta», så kan du lage mange rader.", glow: { on: "word", id: "gjenta" } };
}
