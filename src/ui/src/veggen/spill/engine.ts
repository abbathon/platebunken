/**
 * The games' engine (plan §8): what a question is, how an answer is checked, and a seeded
 * generator so every question can be made again in a test. No DOM here (ui.ts draws).
 */

/** Type the answer (digits or a word); choose one of a few; or put items in order. */
export type Question =
  | { kind: "type"; prompt: string; answer: string; accept?: string[]; visual?: string; hint?: string; unit?: string }
  | { kind: "choose"; prompt: string; choices: string[]; answer: number; visual?: string; hint?: string }
  | { kind: "order"; prompt: string; items: string[]; answer: string[]; visual?: string; hint?: string };

export interface Rng { next(): number; int(lo: number, hi: number): number; pick<T>(xs: readonly T[]): T }

/** mulberry32: small, fast, and the same everywhere. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: (xs) => xs[Math.floor(next() * xs.length)] };
}

export function shuffle<T>(xs: readonly T[], r: Rng): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Shuffled, and never handed over already in order (which would be no question at all). */
export function mix<T>(xs: readonly T[], r: Rng): T[] {
  let out = shuffle(xs, r);
  for (let k = 0; k < 12 && xs.length > 1 && out.every((x, i) => x === xs[i]); k++) out = shuffle(xs, r);
  if (xs.length > 1 && out.every((x, i) => x === xs[i])) out = [...xs.slice(1), xs[0]];
  return out;
}

const norm = (s: string) => s.trim().toLocaleLowerCase("nb").replace(/\s+/g, " ").replace(/[.!?]$/, "");
const asNumber = (s: string) => {
  const t = s.trim().replace(/\s+/g, "").replace(",", ".").replace(/^\+/, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};

export function check(q: Question, given: string | number | string[]): boolean {
  if (q.kind === "choose") return given === q.answer;
  if (q.kind === "order") return Array.isArray(given) && given.length === q.answer.length && given.every((g, i) => g === q.answer[i]);
  const g = String(given);
  const want = asNumber(q.answer);
  if (want !== null) { const n = asNumber(g); return n !== null && Math.abs(n - want) < 1e-9; }
  return [q.answer, ...(q.accept ?? [])].some((a) => norm(a) === norm(g));
}

/** One game on the wall: a subject, the levels it has, and a question at a level. */
export interface Game {
  id: string;
  subject: "matte" | "norsk" | "engelsk" | "naturfag" | "samfunnsfag";
  name: string;
  /** One line, what she practises. */
  about: string;
  levels: readonly number[];
  make(level: number, r: Rng): Question;
}

export const ROUND = 10;

/**
 * A round's questions, made from its seed: ten, none the same as one before it (a small game
 * can make fewer). The same seed gives the same round, which is how the server reads a
 * question aloud without being sent its words (server/gameQuestion.ts).
 */
export function roundQuestions(game: Game, level: number, seed: number): Question[] {
  const r = rng(seed);
  const qs: Question[] = [];
  for (let k = 0; qs.length < ROUND && k < ROUND * 6; k++) {
    const q = game.make(level, r);
    if (!qs.some((p) => p.prompt === q.prompt && JSON.stringify(p) === JSON.stringify(q))) qs.push(q);
  }
  return qs;
}

/** Three stars for all right, two from 80 %, one from 60 %; of what was asked. */
export function starsFor(right: number, asked: number): number {
  const ratio = asked > 0 ? right / asked : 0;
  return ratio >= 1 ? 3 : ratio >= 0.8 ? 2 : ratio >= 0.6 ? 1 : 0;
}

/** "7 av 10 riktige · 2 min". `asked` is the round as it was, which a small game can make short. */
export function roundLine(right: number, asked: number, seconds: number): string {
  return `${right} av ${asked} riktige · ${Math.max(1, Math.round(seconds / 60))} min`;
}
