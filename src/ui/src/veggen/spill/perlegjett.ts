/**
 * «Hva skjer nå?» in Perlekoden (note 37 §7): before Kjør she may lay row 1 as she thinks it will be. Her row
 * stays over the board, bead for bead above the real one. Nothing is counted, nothing is right or wrong, and
 * Kjør works just as well without it. Pure: the page is perlekoden.ts.
 */
import { COLOURS, SIZE, type Line } from "../../../../store/perleprogram.ts";
import { colourWord, type Cells } from "./perlespraak.ts";

/** What she has laid so far, from the left; null is a pin she leaves empty. */
export type Gjett = readonly (string | null)[];

/** The beads to guess with: the colours of the program, in the box's order. */
export const gjettFarger = (lines: readonly Line[]): string[] => COLOURS.filter((c) => lines.some((l) => l.c === c));
export const legg = (g: Gjett, c: string | null): Gjett => (g.length < SIZE ? [...g, c] : g);
/** The one line after a run: that it went as she thought, or a question that sends her back to the program. */
export function gjettLinje(g: Gjett, cells: Cells): string {
  const lik = Array.from({ length: SIZE }, (_, i) => cells[i] === (g[i] ?? null)).every(Boolean);
  return lik ? "Rad 1 ble slik du trodde." : "Øverst ligger det du trodde. Hvor ble rad 1 annerledes?";
}
/** For a reader: "Du tror: rosa, hvit, tom". */
export const gjettOrd = (g: Gjett, etter: boolean): string => `${etter ? "Du trodde" : "Du tror"}: ${g.length ? g.map((c) => (c ? colourWord(c, 1) : "tom")).join(", ") : "ingen perler ennå"}`;
