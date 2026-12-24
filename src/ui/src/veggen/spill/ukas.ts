/**
 * "Ukas øving" (2026-12-24): the week her parent confirmed (store/ukas.ts) as games of its own at
 * the top of the room: the times table, and the week's words as se, skjul, skriv. Pure; made
 * anew from the week each time, so nothing of it is left when the week is over.
 */
import { shuffle, type Game, type Question } from "./engine.ts";

export interface Ukas { week: number; tables: number[]; words: string[] }

/** "7-gangen", "2- og 5-gangen", "2-, 5- og 10-gangen". */
export function tableName(tables: readonly number[]): string {
  const last = tables.at(-1)!, rest = tables.slice(0, -1).map((t) => `${t}-`);
  return rest.length ? `${rest.join(", ")} og ${last}-gangen` : `${last}-gangen`;
}

/** The games for a week, the times table first; none for a week nobody confirmed. */
export function weekGames(u: Ukas | null | undefined): Game[] {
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
        const word = shuffle(words, r)[0];
        return { kind: "type", prompt: "Skriv ordet", answer: word, look: word, about: `ord ${word}` };
      },
    });
  }
  return out;
}
