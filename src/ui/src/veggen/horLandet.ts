/**
 * «Hør landet»: a song plays on her speaker, and she finds the country it comes from. The songs, and what is said of them, are the
 * server's (server/horLandet.ts); without enough of them there is no game. On the first two levels there are some countries to
 * choose among, on the third there is the whole globe.
 *
 * The question is the country, never the song: which song she gets is drawn when it is asked, so one that comes back another day may
 * sound different. Pure (horLandet.test.ts); klodenFinn.ts plays it.
 */
import type { SearchAlbum } from "./api.ts";
import { rng, shuffle, type Game, type Question } from "./spill/engine.ts";

export interface Sang { cc: string; uri: string; title: string; artist: string; slekt: string; spor: string; om: string; album: SearchAlbum }

export const HØR_LEVELS = ["Fire land å velge mellom", "Seks land å velge mellom", "Hele kloden"] as const;
/** So many different countries there must be before the game is offered: fewer, and a round is the same one again. */
export const MINST = 12;
const VALG: Readonly<Record<number, number>> = { 1: 4, 2: 6 };

export const landene = (sanger: readonly Sang[]): string[] => [...new Set(sanger.map((x) => x.cc))];
export const nokSanger = (sanger: readonly Sang[]): boolean => landene(sanger).length >= MINST;

export function hørLandet(sanger: readonly Sang[]): Game {
  const spørsmål = (cc: string): Question => ({ kind: "type", prompt: "Hvor kommer musikken fra?", answer: cc, about: `hør ${cc}` });
  return {
    id: "horlandet", subject: "samfunnsfag", name: "Hør landet", about: "Hør en sang, og finn landet den kommer fra", levels: [1, 2, 3], steps: true, size: 5,
    make: (_level, r) => spørsmål(r.pick(landene(sanger))),
  };
}

/**
 * The countries to choose among, the right one with them, in the order of the alphabet so that its place says nothing. Null: the whole
 * globe. No two of them sound alike (`slekt`): from Mexico and Cuba a child cannot be asked to tell which.
 */
export function valgene(sanger: readonly Sang[], cc: string, level: number, seed: number, navn: (cc: string) => string): string[] | null {
  const n = VALG[level];
  if (!n) return null;
  const slekt = new Map(sanger.map((x) => [x.cc, x.slekt])), brukt = new Set([slekt.get(cc)]), ut = [cc];
  for (const x of shuffle(landene(sanger).filter((c) => c !== cc), rng(seed))) {
    if (ut.length >= n) break;
    if (brukt.has(slekt.get(x))) continue;
    brukt.add(slekt.get(x)); ut.push(x);
  }
  return ut.sort((a, b) => navn(a).localeCompare(navn(b), "nb"));
}

/** The songs of a country, the first one drawn from the seed. */
export const sangene = (sanger: readonly Sang[], cc: string, seed: number): Sang[] => shuffle(sanger.filter((x) => x.cc === cc), rng(seed));
