/**
 * «Naboveien»: from one country to another, one border at a time. Any way that gets there is right; the shortest is told afterwards. She
 * may go back, and round about, as much as she likes. Two crossings that are not borders are roads all the same, and stand for good:
 * Øresundsbrua and the tunnel under Den engelske kanal. Without them the only way out of Norge by land goes through Russland.
 *
 * Pure (naboveien.test.ts); klodenFinn.ts plays it. The borders are verdenGrenser.ts.
 */
import type { Game, Question } from "./spill/engine.ts";
import { NEIGHBOURS } from "./verdenGrenser.ts";

/** By flag, in both directions. */
const VEIER: readonly { a: string; b: string; over: string }[] = [
  { a: "dk", b: "se", over: "Mellom Danmark og Sverige går Øresundsbrua." },
  { a: "fr", b: "gb", over: "Mellom Frankrike og Storbritannia går det en tunnel under havet." },
];
/** What joins two countries that do not share a border; null when nothing does, or they do. */
export const veiMellom = (a: string, b: string): string | null => VEIER.find((v) => (v.a === a && v.b === b) || (v.a === b && v.b === a))?.over ?? null;
/** Where she can go from a country. */
export const videre = (cc: string): string[] => [...(NEIGHBOURS[cc] ?? []), ...VEIER.flatMap((v) => (v.a === cc ? [v.b] : v.b === cc ? [v.a] : []))];

/** She may go through these if she likes, but is never sent there. */
const UTENOM: ReadonlySet<string> = new Set(["ru", "by", "ua", "il", "ps", "sy", "lb", "ye", "sd", "ss", "so", "cd", "cf", "ly", "ml", "af", "mm", "ht", "kp", "xk"]);

/** How many borders it is from everywhere to `til`, at the least. */
export function avstander(til: string, uten: ReadonlySet<string> = new Set()): Map<string, number> {
  const d = new Map([[til, 0]]), kø = [til];
  for (const cc of kø) for (const n of videre(cc)) if (!d.has(n) && !uten.has(n)) { d.set(n, d.get(cc)! + 1); kø.push(n); }
  return d;
}
/** One of the shortest ways, both ends with it. Of several the one that keeps away from UTENOM, and then the one through the better known. */
export function korteste(fra: string, til: string, kjent: ReadonlySet<string> = new Set()): string[] | null {
  const full = avstander(til), rolig = avstander(til, UTENOM), d = rolig.get(fra) === full.get(fra) ? rolig : full;
  if (!d.has(fra)) return null;
  const vei = [fra];
  while (vei.at(-1) !== til) { const her = vei.at(-1)!, neste = videre(her).filter((n) => d.get(n) === d.get(her)! - 1); vei.push(neste.find((n) => kjent.has(n)) ?? neste[0]!); }
  return vei;
}

const EUROPA = ["no", "se", "fi", "dk", "de", "nl", "be", "fr", "es", "pt", "it", "ch", "at", "cz", "pl", "sk", "hu", "si", "hr", "ro", "bg", "gr", "lt", "lv", "ee", "gb", "ie", "lu", "rs"] as const;
const VIDERE_UT: readonly (readonly string[])[] = [
  ["za", "na", "bw", "zm", "tz", "ke", "ug", "et", "eg", "ao", "mz", "rw"], ["ng", "gh", "sn", "ci", "cm", "ma", "ne", "ga"],
  ["br", "ar", "cl", "pe", "co", "bo", "ec", "uy", "py", "ve"], ["ca", "us", "mx", "gt", "cr", "pa", "co", "hn"], ["in", "np", "bt", "bd", "cn", "vn", "la", "th", "kh", "my", "mn"],
];
export interface Tur { fra: string; til: string }
/** All the journeys of a level: from `minst` borders to `mest`, and with a shortest way that is not through UTENOM. */
function turer(steder: readonly string[], minst: number, mest: number): Tur[] {
  return steder.flatMap((til) => { const d = avstander(til), rolig = avstander(til, UTENOM); return steder.flatMap((fra) => { const n = d.get(fra) ?? 0; return n >= minst && n <= mest && rolig.get(fra) === n ? [{ fra, til }] : []; }); });
}
let laget: readonly (readonly Tur[])[] | null = null;
export const TURER = (level: number): readonly Tur[] => (laget ??= [turer(EUROPA, 2, 3), turer(EUROPA, 4, 7), VIDERE_UT.flatMap((s) => turer(s, 3, 6))])[level - 1]!;
export const VEI_LEVELS = ["Korte turer i Europa", "Lange turer i Europa", "Turer langt borte"] as const;

export function naboveien(navn: (cc: string) => string): Game {
  return {
    id: "naboveien", subject: "samfunnsfag", name: "Naboveien", about: "Reis fra land til land, over én grense om gangen", levels: [1, 2, 3], steps: true, size: 3,
    make(level, r): Question {
      // Half of the long ones begin at home.
      const alle = TURER(level), hjemme = alle.filter((t) => t.fra === "no"), t = r.pick(level === 2 && r.next() < 0.5 ? hjemme : alle);
      return { kind: "type", prompt: `Reis fra ${navn(t.fra)} til ${navn(t.til)}`, answer: t.til, about: `reise ${t.fra} ${t.til}` };
    },
  };
}
/** From where to where a question goes. */
export function turen(q: Question): Tur { const [, fra, til] = (q.about ?? "").split(" ") as [string, string, string]; return { fra, til }; }

/** What a tap on a country does with the way she has gone: a border over, one step back, or nothing. */
export function gå(vei: readonly string[], cc: string): { vei: readonly string[]; hva: "fram" | "tilbake" | "her" | "ikke" } {
  const her = vei.at(-1)!;
  if (cc === her) return { vei, hva: "her" };
  if (vei.length > 1 && cc === vei.at(-2)) return { vei: vei.slice(0, -1), hva: "tilbake" };
  return videre(her).includes(cc) ? { vei: [...vei, cc], hva: "fram" } : { vei, hva: "ikke" };
}
