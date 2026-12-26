/**
 * A round, question by question (2026-12-24): ten as the games make them (engine.ts,
 * roundQuestions), among them up to three she missed another day, and at the end the ones she
 * missed today, once more. Pure; ui.ts plays it and the server keeps what was missed
 * (store/practice.ts), as the seed and the place in it that make the question again.
 */
import { gist, ROUND, rng, roundQuestions, shuffle, sizeOf, type Game, type Question } from "./engine.ts";

/** A question that can be made again. */
export interface Ref { seed: number; i: number; key: string }
export interface Asked extends Ref { q: Question }

/** How many a round takes back from other days. Three of ten: the rest is new. */
export const BACK = 3;

/** Which question it is, exactly: gist() says when two are alike, this when two are the same. */
export function keyOf(q: Question): string {
  const right = q.kind === "choose" ? q.choices[q.answer] : Array.isArray(q.answer) ? q.answer.join(" ") : String(q.answer);
  let h = 0x811c9dc5;
  for (const c of `${q.kind}\n${q.prompt}\n${right}\n${gist(q)}`) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0;
  return h.toString(36);
}

const asked = (game: Game, level: number, seed: number): Asked[] => roundQuestions(game, level, seed).map((q, i) => ({ q, seed, i, key: keyOf(q) }));

/** What makes a guesser right: the answer itself, however it lies. */
const rightOf = (q: Question) => (q.kind === "choose" ? q.choices[q.answer] : null);

/**
 * The round. `again` is what she missed another day, the longest ago first. `gone`: those of them
 * that make another question now (the games have changed since); the server forgets them.
 */
export function buildRound(game: Game, level: number, seed: number, again: readonly Ref[] = []): { qs: Asked[]; gone: string[] } {
  const back: Asked[] = [], gone: string[] = [], size = sizeOf(game, level), most = Math.floor((BACK * size) / ROUND);
  for (const m of again) {
    if (back.length >= most) break;
    const a = asked(game, level, m.seed)[m.i];
    if (!a || a.key !== m.key) gone.push(m.key);
    else if (!back.some((b) => gist(b.q) === gist(a.q))) back.push(a);
  }
  const qs = asked(game, level, seed).filter((a) => !back.some((b) => gist(b.q) === gist(a.q)));
  for (const b of back) {
    if (qs.length + back.length <= size) break;
    // One with the same answer makes room first, so no answer is right more often than before.
    const alike = qs.findLastIndex((a) => rightOf(a.q) !== null && rightOf(a.q) === rightOf(b.q));
    qs.splice(alike >= 0 ? alike : qs.length - 1, 1);
  }
  // Among the others and never first: she starts with something new. A game that makes its rounds
  // whole (Lesedetektiven: several questions about one text) keeps them so, and these come last.
  back.forEach((b, k) => qs.splice("round" in game ? qs.length : Math.min(1 + 3 * k, qs.length), 0, b));
  return { qs, gone };
}

/**
 * The missed ones once more. The choices lie anew, so it is the answer she remembers and not its
 * key; numbers stay in rising order (games.ts, count).
 */
export function onceMore(missed: readonly Asked[], seed: number): Asked[] {
  const r = rng(seed);
  return missed.map((a) => {
    if (a.q.kind !== "choose" || a.q.choices.every((c) => /^\d+$/.test(c))) return a;
    const right = a.q.choices[a.q.answer], choices = shuffle(a.q.choices, r);
    return { ...a, q: { ...a.q, choices, answer: choices.indexOf(right) } };
  });
}

/** The next of the week's own practice after this one, round and round; null when there is no other. The pages to read are not practice. */
export function ukensNeste(week: readonly Game[], id: string): Game | null {
  const all = week.filter((g) => !g.room), k = all.findIndex((g) => g.id === id);
  return k >= 0 && all.length > 1 ? all[(k + 1) % all.length] : null;
}
