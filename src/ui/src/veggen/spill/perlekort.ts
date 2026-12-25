/**
 * The three cards in Perlekoden, and the one line that stands over the program (note 29 §3.1,
 * "First five minutes"). Pure: the line is worked out from the program as it is, so she can do
 * things in any order, and nothing counts how far she has come.
 */
import { PERLEORD, type Line } from "../../../../store/perleprogram.ts";
import { run } from "./perlespraak.ts";
import { editor, endOf, same } from "./programliste.ts";

const legg = (d: number, n: number, c: string): Line => ({ w: "legg", d, n, c });
const gjenta = (d: number, n: number): Line => ({ w: "gjenta", d, n });
const rad = (d: number): Line => ({ w: "rad", d });

const ED = editor(PERLEORD);

export interface Card { id: string; name: string; about: string; lines: readonly Line[] }

/** A chessboard. In «Noe er galt» the last two `legg` have changed places, and every row comes out alike. */
export const CHESS: readonly Line[] = [
  gjenta(0, 7), gjenta(1, 7), legg(2, 1, "bla"), legg(2, 1, "hvit"), rad(1), gjenta(1, 7), legg(2, 1, "hvit"), legg(2, 1, "bla"), rad(1),
];
export const CARDS: readonly Card[] = [
  { id: "stripete", name: "Stripete", about: "En rad med striper. Hva skjer når du endrer den?", lines: [gjenta(0, 7), legg(1, 1, "rosa"), legg(1, 1, "hvit")] },
  { id: "galt", name: "Noe er galt", about: "Det skulle bli et sjakkbrett. Finn feilen.", lines: [...CHESS.slice(0, 6), CHESS[7], CHESS[6], CHESS[8]] },
  { id: "tom", name: "Tom plate", about: "Her lager du ditt eget mønster.", lines: [] },
];

export const CHESS_CELLS = run(CHESS).cells;
export const isChess = (lines: readonly Line[]): boolean => run(lines).cells.every((c, i) => c === CHESS_CELLS[i]);

/** What has a soft light round it: Kjør, a part of a line, the free line at the end, a word on the shelf, or «Ta med». */
export type Glow = { on: "kjor" | "end" | "take" } | { on: "slot"; line: number; slot: "n" | "c" } | { on: "word"; id: string } | null;
export interface Hint { text: string; glow: Glow }
const NONE: Hint = { text: "", glow: null };

/** `at`: the lit line. `fresh`: the board shows this very program. */
export function hint(card: string, lines: readonly Line[], at: number, fresh: boolean): Hint {
  if (card === "tom") return lines.length ? NONE : { text: "Trykk på et ord nederst for å skrive den første linja.", glow: null };
  if (card === "galt") {
    if (isChess(lines)) return { text: fresh ? "Nå er det et sjakkbrett. Du fant feilen." : "Trykk på Kjør og se.", glow: fresh ? null : { on: "kjor" } };
    return { text: "Det skulle bli et sjakkbrett. To linjer har byttet plass.", glow: null };
  }
  if (card !== "stripete") return NONE;
  const start = CARDS[0].lines, g = lines.findIndex((l) => l.w === "gjenta"), c = lines.findIndex((l) => l.w === "legg");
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
