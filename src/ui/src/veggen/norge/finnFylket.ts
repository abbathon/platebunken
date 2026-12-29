/**
 * «Finn fylket» (note 43, §2.1): which county she is to find, level by level, and how the help comes in steps. A
 * Game as the others are (spill/engine.ts), so its rounds, stars and what comes back another day are the same.
 * Pure (finnFylket.test.ts); norgeRom.ts plays it.
 */
import type { Game, Question } from "../spill/engine.ts";
import { kmText } from "../klodeOrd.ts";
import { FYLKER, fylke, navn } from "./norgeData.ts";

/** The seven that are easy to hit on the whole map. */
export const STORE = ["56", "55", "18", "50", "34", "46", "42"] as const;
export const FYLKE_LEVELS = ["Sju store fylker", "Alle fylkene kan komme", "Alle kan komme, og kartet er uten grenser"] as const;
/** From here on the map has no borders until she has answered. */
export const UTEN_GRENSER = 3;

export const finnFylket: Game = {
  id: "finnfylket", subject: "samfunnsfag", name: "Finn fylket", about: "Finn fylkene på kartet over Norge", levels: [1, 2, 3], steps: true, size: (level) => (level === 1 ? STORE.length : 8),
  make(level, r): Question {
    const nr = r.pick(level === 1 ? STORE : FYLKER.map((f) => f.nr));
    return { kind: "type", prompt: `Finn ${navn(nr)}`, answer: nr, about: `fylke ${nr}` };
  },
};
/** The county that is asked for. */
export const målet = (q: Question): string => (q.about ?? "").split(" ")[1] ?? "";

/** What a miss teaches: which one it was, and where the other lies from there. `vei` is from the one she tapped. */
export function bomOrd(traff: string, mål: string, vei: string, km: number): { is: string; far: string } {
  return { is: `Det er ${navn(traff)}.`, far: fylke(traff)?.next.includes(mål) ? `${navn(mål)} ligger rett ved siden av, mot ${vei}.` : `${navn(mål)} ligger mot ${vei}, ${km < 25 ? "mindre enn" : "omtrent"} ${kmText(km)} unna.` };
}

/**
 * The help, a step at a time: 0 none; 1 which way, in words; 2 an arrow on the map; 3 a part of the country glows;
 * 4 the county itself. The second time in a round it starts a step later, for then she has seen it once.
 */
export type Hjelp = 0 | 1 | 2 | 3 | 4;
export const hjelpEtter = (bom: number, igjen: boolean): Hjelp => Math.min(4, Math.max(bom ? 1 : 0, bom - (igjen ? 1 : 0))) as Hjelp;

/** What glows at the third step: its part of the country, and where that is one county alone, its neighbours too. Those she has tried do not glow, so in the end it may be one alone (norgeRom.ts says so). */
export function lyser(mål: string): string[] {
  const f = fylke(mål)!, del = FYLKER.filter((x) => x.del === f.del).map((x) => x.nr);
  return del.length > 1 ? del : [mål, ...f.next];
}
/** Where the arrow starts: the last one she tapped, or Oslo, which stays the same on every map she has. */
export const pilFra = (sist: string | null, mål: string): string => sist ?? (mål === "03" ? "34" : "03");
