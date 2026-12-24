/**
 * The games' engine (plan §8): what a question is, how an answer is checked, and a seeded
 * generator so every question can be made again in a test. No DOM here (ui.ts draws).
 */

/**
 * Type the answer (digits or a word); choose one of a few; or put items in order. `about` is what
 * it asks about, when that says it better than the words on the screen do: the same clock drawn or
 * in digits, the same riddle with its letters mixed anew (see gist).
 * For Lesedetektiven (les.ts): `why` is a line under the right answer when hers was wrong, and
 * `pics` has a drawing for each choice, shown in its place; the words then say what it shows.
 */
export type Question = { about?: string; why?: string } & (
  | { kind: "type"; prompt: string; answer: string; accept?: string[]; visual?: string; hint?: string; unit?: string }
  | { kind: "choose"; prompt: string; choices: string[]; answer: number; visual?: string; hint?: string; pics?: Record<string, string> }
  | { kind: "order"; prompt: string; items: string[]; answer: string[]; visual?: string; hint?: string }
);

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
  const t = s.trim().replace(/\s+/g, "").replace(",", ".").replace(/^\+/, "").replace(/^−/, "-");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};

/** An item as she sees it: a word that repeats carries a mark that does not show (games.ts, setning). */
const seen = (s: string) => s.replace(/\u200b/g, "");

export function check(q: Question, given: string | number | string[]): boolean {
  if (q.kind === "choose") return given === q.answer;
  if (q.kind === "order") return Array.isArray(given) && given.length === q.answer.length && given.every((g, i) => seen(g) === seen(q.answer[i]));
  // "90 min" is as right as "90" when the unit stands beside the box.
  const typed = String(given).trim(), g = q.unit && typed.toLowerCase().endsWith(q.unit) ? typed.slice(0, -q.unit.length) : typed;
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
  /** Lesedetektiven: a round made whole, where the questions belong together (several about one text). */
  round?(level: number, r: Rng): Question[];
  /** Lesedetektiven: the seed to play, from the one drawn: a round of texts she did not just read. */
  seed?(level: number, first: number): number;
}

export const ROUND = 10;

/** What a question is to her: the same words, picture and answer are the same question, however the choices lie. */
export const gist = (q: Question): string =>
  q.about ?? [q.prompt, q.visual ?? "", q.kind === "choose" ? q.choices[q.answer] : q.kind === "order" ? q.answer.join(" ") : ""].join("\n");

/** Of a round's ten, how many may have the same choice right, or the same key: pressing one thing all the way gives no star. */
const SAME = 4;

/**
 * A round's questions, made from its seed: ten, none the same as one before it (a small game
 * can make fewer). The same seed gives the same round.
 */
export function roundQuestions(game: Game, level: number, seed: number): Question[] {
  const r = rng(seed);
  if (game.round) return game.round(level, r); // Lesedetektiven
  const qs: Question[] = [], had = new Set<string>(), right = new Map<string | number, number>();
  for (let k = 0; qs.length < ROUND && k < ROUND * 50; k++) {
    const q = game.make(level, r);
    if (had.has(gist(q))) continue;
    if (q.kind === "choose") {
      const both = [q.answer, q.choices[q.answer]];
      if (both.some((x) => (right.get(x) ?? 0) >= SAME)) continue;
      for (const x of both) right.set(x, (right.get(x) ?? 0) + 1);
    }
    had.add(gist(q));
    qs.push(q);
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

/**
 * The room is drawn for 1800 x 1020 (its tallest question, answered wrong, just fits) and grows
 * with the screen: her 4K panel is 2560 x 1440 to the page, where the plain sizes left a small
 * card in an empty room. Never smaller than drawn; a small screen scrolls.
 */
export const roomScale = (w: number, h: number): number => Math.min(2, Math.max(1, Math.min(w / 1800, h / 1020)));
