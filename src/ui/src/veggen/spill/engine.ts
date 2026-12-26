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
 * `help` is a hint she asks for (the button «Hint», ui.ts): unlike `hint`, which is always there.
 */
export type Question = { about?: string; why?: string; help?: string } & (
  // `look`: shown first, for as long as she likes, and hidden before she writes it (ukas.ts: se, skjul, skriv).
  | { kind: "type"; prompt: string; answer: string; accept?: string[]; visual?: string; hint?: string; unit?: string; look?: string }
  | { kind: "choose"; prompt: string; choices: string[]; answer: number; visual?: string; hint?: string; pics?: Record<string, string> }
  | { kind: "order"; prompt: string; items: string[]; answer: string[]; visual?: string; hint?: string }
  // One she works out on a drawing of its own (a bead board, a grid of clues): the game draws it and knows its moves
  // (Game.board). `answer` is the finished board as text, `data` what the game needs to draw it.
  | { kind: "board"; prompt: string; answer: string; data: unknown; hint?: string; visual?: undefined }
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
  if (q.kind === "choose" || q.kind === "board") return given === q.answer;
  if (q.kind === "order") return Array.isArray(given) && given.length === q.answer.length && given.every((g, i) => seen(g) === seen(q.answer[i]));
  // "90 min" is as right as "90" when the unit stands beside the box.
  const typed = String(given).trim(), g = q.unit && typed.toLowerCase().endsWith(q.unit) ? typed.slice(0, -q.unit.length) : typed;
  const want = asNumber(q.answer);
  if (want !== null) { const n = asNumber(g); return n !== null && Math.abs(n - want) < 1e-9; }
  return [q.answer, ...(q.accept ?? [])].some((a) => norm(a) === norm(g));
}

/** What a board may do with the room it is in. */
export interface BoardHost {
  /** Null while she works. Afterwards: was it right, and what she handed in. The board is drawn anew then, and takes no more moves. */
  answered: null | { ok: boolean; given: string };
  /** She is done, or has asked for the answer: hands in the board as text (engine.ts, check). */
  answer(given: string): void;
}
/** A making room has nothing to answer; it only asks to be closed. */
export interface RoomHost { close(): void }

/**
 * A drawing that is being worked on. It owns everything inside `el`: its clicks and pointers it listens to
 * itself, on `el`; the keys come from the room, which keeps Esc and the arrows only when `key` says false.
 * Space is never seen here: it pauses the music everywhere.
 */
export interface Board {
  /** True: the key was used. Esc too, for one step back inside the board. */
  key(e: KeyboardEvent): boolean;
  /** Where Esc leads inside it, for the way back at the top left (logic.ts, wayBack); null or absent: out of it. */
  way?(): string | null;
  /** The room is about to clear `el`: timers stop, listeners on anything outside `el` go. */
  close?(): void;
}

/** One game on the wall: a subject, the levels it has, and a question at a level. */
export interface Game {
  id: string;
  subject: "matte" | "norsk" | "engelsk" | "naturfag" | "samfunnsfag" | "kroppsøving";
  name: string;
  /** One line, what she practises. */
  about: string;
  levels: readonly number[];
  /** Made from her school plan (ukas.ts): it goes with its week, so it has no trinn and no stars. */
  week?: true;
  /** `seed` is the round's own, for a game that deals from a deck: it says which one, and the place in it (kryssordlegg.ts). */
  make(level: number, r: Rng, seed?: number): Question;
  /** Lesedetektiven: a round made whole, where the questions belong together (several about one text). */
  round?(level: number, r: Rng, seed?: number): Question[];
  /** Kind "board": draws the question in `el` and works it. */
  board?(el: HTMLElement, q: Question & { kind: "board" }, h: BoardHost): Board;
  /** A making room instead of rounds (Perlekoden): no questions, no levels, no stars. `make` is then never called. */
  room?(el: HTMLElement, h: RoomHost): Board;
  /** How many questions a round has, when it is not ten: a board takes longer than a sum, and a big one longer than a small one. */
  size?: number | ((level: number) => number);
  /** The levels are the game's own steps and not school grades: "Nivå 1". */
  steps?: true;
  /** For a board: what one of them is called, «en historie». */
  thing?: string;
  /** For a board: what she is told of help and stars, where it is not only «Vis svaret» that counts (store/stars.ts, counts). */
  help?: string;
  /** What she missed does not come once more the same day: she has just been shown it. It still comes another day. */
  once?: true;
  /** Under a heading of its own in the room, and not under its subject. */
  group?: "nøtter" | "kropp";
  /** Lesedetektiven: the seed to play, from the one drawn: a round of texts she did not just read. */
  seed?(level: number, first: number): number;
}

export const ROUND = 10;
export const sizeOf = (g: Game, level: number): number => (typeof g.size === "function" ? g.size(level) : g.size ?? ROUND);

/** What a question is to her: the same words, picture and answer are the same question, however the choices lie. */
export const gist = (q: Question): string =>
  q.about ?? [q.prompt, q.visual ?? "", q.kind === "choose" ? q.choices[q.answer] : q.kind === "order" ? q.answer.join(" ") : q.kind === "board" ? q.answer : ""].join("\n");

/** Of a round's ten, how many may have the same choice right, or the same key: pressing one thing all the way gives no star. */
const SAME = 4;

/**
 * A round's questions, made from its seed: ten, none the same as one before it (a small game
 * can make fewer). The same seed gives the same round.
 */
export function roundQuestions(game: Game, level: number, seed: number): Question[] {
  const r = rng(seed);
  if (game.round) return game.round(level, r, seed); // Lesedetektiven
  const qs: Question[] = [], had = new Set<string>(), right = new Map<string | number, number>();
  const size = sizeOf(game, level);
  for (let k = 0; qs.length < size && k < size * 50; k++) {
    const q = game.make(level, r, seed);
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

/** One of the three on the list that explains them: as many stars as it is worth, lit when she has them. */
export const rungStars = (n: number, got: boolean) => `<span class="sp-stars" role="img" aria-label="${n === 1 ? "Én stjerne" : n === 2 ? "To stjerner" : "Tre stjerner"}, ${got ? "du har" : "ikke ennå"}">${`<i${got ? " class=on" : ""}></i>`.repeat(n)}</span>`;
/** "7 av 10 riktige på første forsøk". `asked` is the round as it was, which a small game can make short. Never how long it took. */
export function roundLine(right: number, asked: number): string {
  if (asked === 1) return right ? "Du klarte det på egen hånd." : "Denne gangen fikk du hjelp med svaret."; // Perlesudoku, Kryssord: a round is one board
  return `${right} av ${asked} riktige på første forsøk`;
}

/**
 * The room is drawn for 1800 x 1020 (its tallest question, answered wrong, just fits) and grows
 * with the screen: her 4K panel is 2560 x 1440 to the page, where the plain sizes left a small
 * card in an empty room. Never smaller than drawn; a small screen scrolls.
 */
export const roomScale = (w: number, h: number): number => Math.min(2, Math.max(1, Math.min(w / 1800, h / 1020)));
