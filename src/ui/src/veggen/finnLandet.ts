/**
 * «Finn landet» (note 30, §2.1, §4.2, §4.3): which country she is to find, level by level, what a
 * tap was, and how the help comes in steps. It is a Game as those in Øv og lek are (spill/engine.ts),
 * so a round is made from its seed, what she missed comes back another day, and the stars are the same
 * (spill/round.ts, store/practice.ts). Pure (finnLandet.test.ts); klodenFinn.ts plays it.
 *
 * Only the forty are asked for. What the map draws and no two agree about (verdenLand.ts, AREAS, and a
 * row with area_note) is never asked for, and a tap there is never a miss.
 */
import { check, type Game, type Question } from "./spill/engine.ts";
import { veiMellom } from "./naboveien.ts";
import type { Land } from "./verdenLand.ts";

/** By how large they lie on her globe, and how near home (measured, §4.2). */
export const FINN_LEVELS: Readonly<Record<1 | 2 | 3, readonly string[]>> = {
  1: ["ca", "us", "cn", "br", "au", "in", "se", "no", "fi", "it", "gb", "is"],
  2: ["mx", "za", "eg", "tr", "fr", "ke", "es", "jp", "de", "pl", "nz", "dk"],
  3: ["co", "ng", "ma", "ua", "th", "vn", "ph", "kr", "pt", "hu", "at", "cz", "ie", "ch", "nl", "be"],
};
const ALL = [...FINN_LEVELS[1], ...FINN_LEVELS[2], ...FINN_LEVELS[3]];
/**
 * Whose neighbours are asked for on the fourth level: those a child's map and a grown-up's agree on. Not
 * France (the map has it next to Brazil, for a part of it is), nor those with a border in dispute.
 */
export const BORDERS_OF = ["no", "se", "fi", "de", "it", "es", "pt", "pl", "ch", "at", "cz", "hu", "nl", "be", "us", "mx", "br", "co", "ke", "th", "za"] as const;

/** Each level in a few words, for the button. */
export const LEVEL_WORDS = ["Store land, og land nær oss", "Land med tydelig form", "Små land, så du må nærmere", "Bare flagget, og naboland", "Hovedsteder"] as const;
/** Not asked by their capital: two or three cities share the work there (note 31, §4), or its name says the country's (Mexico by). */
export const NO_CAPITAL = ["za", "nl", "mx"] as const;

/** What the page needs of the countries: their names and neighbours. */
export interface Atlas { name(cc: string): string; neighbours(cc: string): readonly string[]; capital(cc: string): string | null }

/** The game, for the countries as verdenLand.ts has them. Its answers are alpha-2 codes. */
export function finnLandet(a: Atlas): Game {
  const find = (cc: string): Question => ({ kind: "type", prompt: `Finn ${a.name(cc)}`, answer: cc, about: `finn ${cc}` });
  const flag = (cc: string): Question => ({ kind: "type", prompt: "Hvilket land har dette flagget?", answer: cc, about: `flagg ${cc}` });
  const next = (cc: string): Question => { const [one, ...more] = a.neighbours(cc); return { kind: "type", prompt: `Finn et land som grenser til ${a.name(cc)}`, answer: one!, accept: more, about: `nabo ${cc}` }; };
  return {
    id: "kloden", subject: "samfunnsfag", name: "Finn landet", about: "Finn landene på kloden", levels: [1, 2, 3, 4, 5], steps: true, size: 8,
    make(level, r) {
      if (level === 5) { const cc = r.pick(ALL.filter((c) => a.capital(c) && !(NO_CAPITAL as readonly string[]).includes(c))); return { kind: "type", prompt: `Hvilket land har ${a.capital(cc)} som hovedstad?`, answer: cc, about: `hovedstad ${cc}` }; }
      if (level < 4) return find(r.pick(FINN_LEVELS[level as 1 | 2 | 3]));
      const known = BORDERS_OF.filter((c) => a.neighbours(c).length);
      return known.length && r.next() < 0.3 ? next(r.pick(known)) : flag(r.pick(ALL));
    },
  };
}

/** The three last are games of their own on the same globe: landgaata.ts, naboveien.ts and horLandet.ts. */
export type Kind = "finn" | "flagg" | "nabo" | "hovedstad" | "gåte" | "reise" | "hør";
/** What is asked: the country it is about (its name or flag is on the screen), and the countries that are right. */
export function asked(q: Question): { kind: Kind; about: string; right: readonly string[] } {
  const [kind, about] = (q.about ?? "").split(" ") as [Kind, string];
  return { kind, about, right: q.kind === "type" ? [q.answer, ...(q.accept ?? [])] : [] };
}

/** For the parent's week: what she had to find, without the page around it. */
export function askedText(q: Question, a: Atlas): string {
  const { kind, about } = asked(q);
  return kind === "flagg" ? `Flagget til ${a.name(about)}` : kind === "gåte" ? `Gåten om ${a.name(about)}` : kind === "hør" ? `Musikk fra ${a.name(about)}` : q.prompt;
}

/**
 * What a tap on a country is. "rolig": a place whose status is not agreed: its own words are read, and it costs
 * nothing. Never "feil" for the country that is asked about when it is its neighbours she is to find, nor for one with a road over
 * or under the sea to it: «Naboveien» goes there.
 */
export function judge(q: Question, land: Pick<Land, "cc" | "area_note">): "riktig" | "feil" | "rolig" {
  if (land.cc && check(q, land.cc)) return "riktig";
  if (land.area_note || (asked(q).kind === "nabo" && (land.cc === asked(q).about || (land.cc && veiMellom(land.cc, asked(q).about))))) return "rolig";
  return "feil";
}

/**
 * The help after so many misses, a step at a time (note 25: help that fades). 0 none yet; 1 how far and
 * how warm; 2 an arrow on the rim; 3 the globe turns half way; 4 the part of the world glows; 5 the country
 * does. The second time in a round it starts a step later, for then she has seen it once.
 */
export type Help = 0 | 1 | 2 | 3 | 4 | 5;
export const helpAfter = (misses: number, second: boolean): Help => Math.min(5, Math.max(misses ? 1 : 0, misses - (second ? 1 : 0))) as Help;
