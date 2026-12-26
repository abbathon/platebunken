/**
 * "Ukas øving" (2026-12-24): the week her parent confirmed (store/ukas.ts) as games of its own at
 * the top of the room: the times table, and the week's words as se, skjul, skriv. Pure; made
 * anew from the week each time, so nothing of it is left when the week is over.
 */
import { shuffle, type Game, type Question } from "./engine.ts";

import { sideSpill, type Side } from "./hylle.ts";
import { ukasKryss } from "./kryssord.ts";
import { gaateFor } from "../../../../ukeplan/gaater.ts";

export interface Ukas { week: number; tables: number[]; words: string[]; articles?: readonly Side[]; games?: readonly string[]; meanings?: Readonly<Record<string, string>> }

/** What the word means, for a hint while she writes it; not when the word itself stands in it. */
export function meaningFor(u: Ukas, word: string): string | undefined {
  const m = u.meanings?.[word];
  return m && !m.toLocaleLowerCase("nb").includes(word.toLocaleLowerCase("nb").slice(0, Math.max(4, word.length - 2))) ? m : undefined;
}

/** "7-gangen", "2- og 5-gangen", "2-, 5- og 10-gangen". */
export function tableName(tables: readonly number[]): string {
  const last = tables.at(-1)!, rest = tables.slice(0, -1).map((t) => `${t}-`);
  return rest.length ? `${rest.join(", ")} og ${last}-gangen` : `${last}-gangen`;
}

/** The week's words with a clue, for the crossword: what the parent wrote, else our riddle. A word with neither is not in it. */
const medSpor = (u: Ukas) => u.words.flatMap((ord) => { const hint = meaningFor(u, ord) ?? gaateFor(ord); return hint ? [{ ord, hint }] : []; });

/** The games for a week, the times table first; none for a week nobody confirmed. `on`: the new games a parent has turned on. */
export function weekGames(u: Ukas | null | undefined, on: readonly string[] = []): Game[] {
  const out: Game[] = [];
  if (u?.tables?.length) {
    const tables = u.tables;
    out.push({
      id: "ukas-gange", subject: "matte", name: tableName(tables), about: "Gangestykkene fra 1 til 10", levels: [1], week: true,
      make(_, r): Question {
        const t = r.pick(tables), n = r.int(1, 10);
        // Both ways round, and asked once: 3 · 7 and 7 · 3 are one thing to know.
        const [a, b] = r.next() < 0.7 ? [n, t] : [t, n];
        return { kind: "type", prompt: `${a} · ${b} =`, answer: String(n * t), about: `gange ${Math.min(n, t)} ${Math.max(n, t)}` };
      },
    });
  }
  if (u?.words?.length) {
    const words = u.words;
    out.push({
      id: "ukas-ord", subject: "norsk", name: "Øveord", about: `Se ordet, skjul det og skriv det. ${words.length} ord`, levels: [1], week: true,
      make: (_, r): Question => {
        const word = shuffle(words, r)[0], hint = meaningFor(u, word);
        return { kind: "type", prompt: "Skriv ordet", answer: word, look: word, about: `ord ${word}`, ...(hint ? { hint } : {}) };
      },
    });
  }
  // The words again, another way: only for her who has Kryssord.
  const kryss = u?.words?.length && on.includes("kryssord") ? ukasKryss(medSpor(u)) : null;
  if (kryss) out.push(kryss);
  // Pages to read come after what she practises.
  for (const a of u?.articles ?? []) out.push(sideSpill(a));
  return out;
}
