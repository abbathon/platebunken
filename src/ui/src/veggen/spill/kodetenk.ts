/**
 * Kodeknekkeren, the thinking (note 30 §2.3): what a guess is answered, what her notebook says, and what one clue can
 * tell her now. No page here (kode.ts draws).
 *
 * The notebook is the whole of what she knows: for each colour whether it is in the code, and for each place which colours
 * it can still be. Every stored code can be found by looking at ONE clue at a time with the notebook beside it, and writing
 * down what it says: never two clues in the head at once, never "try it and see" (kode.test.ts proves it). «Vis meg hvor»
 * takes the same steps, so what it shows is always something she could have seen herself.
 */

import { PERLER } from "./perlesudoku.ts";

/** n places, k colours. `twice`: a colour may come more than once in the code. */
export interface Rules { n: number; k: number; twice: boolean }
/** A finished guess: its beads, how many are in the right place, and how many are in the code but in the wrong one. No colour stands twice in a guess. */
export interface Clue { g: readonly number[]; right: number; wrong: number }
export interface Answer { right: number; wrong: number }

/** The beads are those of Perlesudoku, with the same numbers: 1 is red in both games. */
export const navn = (c: number): string => PERLER[c - 1].name;

export const listed = (xs: readonly string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} og ${xs.at(-1)}` : xs[0]);
export const big = (s: string): string => s[0].toUpperCase() + s.slice(1);
export const TALL = ["ingen", "én", "to", "tre", "fire"] as const;

/** The answer a guess gets. Every bead in it has one of three: right place, in the code but wrong place, not in the code. */
export function answerTo(code: readonly number[], g: readonly number[]): Answer {
  let right = 0, wrong = 0;
  g.forEach((c, i) => { if (code[i] === c) right++; else if (code.includes(c)) wrong++; });
  return { right, wrong };
}
export const fits = (code: readonly number[], q: Clue): boolean => { const a = answerTo(code, q.g); return a.right === q.right && a.wrong === q.wrong; };

/**
 * The answer in words, one sentence for each count, always in the same order. Never marks: children tie the first mark to
 * the first bead (note 30 §6.3). The first word of each is the count.
 */
export function words(n: number, a: Answer): string[] {
  const out = n - a.right - a.wrong, all = n === 2 ? "Begge" : "Alle";
  if (out === n) return ["Ingen er med."];
  if (a.right === n) return [`${all} er på riktig plass.`];
  if (a.wrong === n) return [`${all} er med, men ${all.toLowerCase()} står feil.`];
  return [`${big(TALL[a.right])} på riktig plass.`, ...(a.wrong ? [`${big(TALL[a.wrong])} er med, men står feil.`] : []), ...(out ? [`${big(TALL[out])} er ikke med.`] : [])];
}
/** What that means, for a guess she taps: said another way, and that the words are not in the order of the beads. */
export function meaning(n: number, a: Answer): string {
  const out = n - a.right - a.wrong, one = (k: number, en: string, flere: string) => `${TALL[k]} ${k === 1 ? en : flere}`;
  if (out === n) return "Ingen av disse fargene er i koden.";
  if (a.wrong === n) return `${n === 2 ? "Begge fargene" : "Alle fargene"} er i koden, men hver av dem skal til en annen plass.`;
  const parts = [...(a.right ? [one(a.right, "står der den skal", "står der de skal")] : []), ...(a.wrong ? [one(a.wrong, "skal til en annen plass", "skal til andre plasser")] : []), ...(out ? [one(out, "er ikke i koden", "er ikke i koden")] : [])];
  return `${big(parts.length > 1 ? `${parts.slice(0, -1).join(", ")}, og ${parts.at(-1)}` : parts[0])}. Svaret sier ikke ${parts.length > 2 || a.right + a.wrong + out > 2 ? "hvilke" : "hvilken som er hvilken"}.`;
}

// ── the notebook ────────────────────────────────────────────────────
/** What she has written: about a colour (index c - 1), and about a colour in a place (row by row, one row for each colour). */
export interface Notes { colour: ("" | "med" | "ut")[]; cell: ("" | "her" | "nei")[] }
export const blank = (r: Rules): Notes => ({ colour: Array<"">(r.k).fill(""), cell: Array<"">(r.k * r.n).fill("") });
export const cellOf = (r: Rules, c: number, i: number): number => (c - 1) * r.n + i;

/** What follows from her notes with no thinking: a colour that is out is out everywhere; a place that is found is taken. */
export interface Know { can: boolean[]; in: boolean[]; out: boolean[]; here: boolean[] }
export function know(r: Rules, m: Notes): Know {
  const can = m.cell.map((x, i) => x !== "nei" && m.colour[Math.floor(i / r.n)] !== "ut"), here = m.cell.map((x) => x === "her"), inn = m.colour.map((x) => x === "med");
  here.forEach((h, at) => {
    if (!h) return;
    const c = Math.floor(at / r.n), i = at % r.n;
    inn[c] = true;
    for (let x = 0; x < r.k; x++) if (x !== c) can[x * r.n + i] = false;
    if (!r.twice) for (let y = 0; y < r.n; y++) if (y !== i) can[c * r.n + y] = false;
  });
  const out = inn.map((_, c) => !can.slice(c * r.n, (c + 1) * r.n).some(Boolean));
  return { can, in: inn, out, here };
}

export type Fact = { c: number; is: "med" | "ut" } | { c: number; i: number; is: "her" | "nei" };
/** Is it in the notebook already, written or following from it? */
export function known(r: Rules, k: Know, f: Fact): boolean {
  if ("i" in f) { const at = cellOf(r, f.c, f.i); return f.is === "her" ? k.here[at] : !k.can[at]; }
  return f.is === "med" ? k.in[f.c - 1] : k.out[f.c - 1];
}
export function write(r: Rules, m: Notes, facts: readonly Fact[]): Notes {
  const to: Notes = { colour: [...m.colour], cell: [...m.cell] };
  for (const f of facts) if ("i" in f) to.cell[cellOf(r, f.c, f.i)] = f.is; else to.colour[f.c - 1] = f.is;
  return to;
}
/** Those of her notes the code says otherwise about. */
export function mistakes(r: Rules, m: Notes, code: readonly number[]): Fact[] {
  const bad: Fact[] = [];
  m.colour.forEach((x, k) => { if (x && (x === "med") !== code.includes(k + 1)) bad.push({ c: k + 1, is: x }); });
  m.cell.forEach((x, at) => { const c = Math.floor(at / r.n) + 1, i = at % r.n; if (x && (x === "her") !== (code[i] === c)) bad.push({ c, i, is: x }); });
  return bad;
}

// ── one thing to find out now ───────────────────────────────────────
/** What a bead in a guess can be: in the right place, in the code but not there, or not in the code. */
type Is = "right" | "wrong" | "out";
/**
 * One thing she can find out now. `clue`: from this guess; null: from the notebook alone. `how` is the kind of thought, and
 * `why` says it in words.
 */
export interface Step { clue: number | null; how: string; facts: Fact[]; why: string; /** In the notebook: where to look, before she asks why. */ look?: { c?: number; i?: number; say: string } }

/** What the notebook itself gives: the last colour in a place, the last place for a colour, and counting the colours. */
export function fromNotes(r: Rules, m: Notes): Step[] {
  const k = know(r, m), steps: Step[] = [], fresh = (fs: Fact[]) => fs.filter((f) => !known(r, k, f));
  const all = Array.from({ length: r.k }, (_, c) => c + 1), places = Array.from({ length: r.n }, (_, i) => i), at = (c: number, i: number) => cellOf(r, c, i);
  const add = (how: string, facts: Fact[], why: string, look: Step["look"]) => { const f = fresh(facts); if (f.length) steps.push({ clue: null, how, facts: f, why, look }); };
  for (const i of places) {
    const left = all.filter((c) => k.can[at(c, i)]);
    if (left.length === 1) add("plass", [{ c: left[0], i, is: "her" }], `På plass ${i + 1} er det bare ${navn(left[0])} igjen.`, { i, say: `Se i blokka på plass ${i + 1}.` });
  }
  for (const c of all) {
    const left = places.filter((i) => k.can[at(c, i)]);
    if (k.in[c - 1] && left.length === 1) add("farge", [{ c, i: left[0], is: "her" }], `${big(navn(c))} er med, og det er bare plass ${left[0] + 1} igjen til den.`, { c, say: `Se i blokka på raden til ${navn(c)}.` });
  }
  // As many colours still to be placed as there are free places: nothing else can have them.
  const free = places.filter((i) => !all.some((c) => k.here[at(c, i)])), wait = all.filter((c) => k.in[c - 1] && !places.some((i) => k.here[at(c, i)]));
  if (free.length && wait.length === free.length) {
    const rest = all.filter((c) => !wait.includes(c) && free.some((i) => k.can[at(c, i)]));
    const facts = rest.flatMap((c): Fact[] => (k.in[c - 1] ? free.map((i): Fact => ({ c, i, is: "nei" })) : [{ c, is: "ut" }]));
    if (rest.length) add("fullt", facts, free.length === r.n
      ? `Du har funnet ${r.n === 2 ? "begge" : `alle ${TALL[r.n]}`} fargene: ${listed(wait.map(navn))}. Stryk ${listed(rest.map(navn))}.`
      : `${big(listed(wait.map(navn)))} skal ha ${free.length === 1 ? "den siste plassen" : `de ${TALL[free.length]} siste plassene`}. Da er det ikke plass til flere.`, { say: free.length === r.n ? "Tell fargene du har funnet." : "Tell plassene som er igjen i blokka." });
  }
  // Only as many colours left as the code has places: all of them are in it. Not when a colour may come twice.
  const maybe = all.filter((c) => !k.out[c - 1]);
  if (!r.twice && maybe.length === r.n) {
    const sure = maybe.filter((c) => !k.in[c - 1]);
    add("resten", sure.map((c): Fact => ({ c, is: "med" })), `Det er bare ${TALL[r.n]} farger igjen, og koden har ${TALL[r.n]} perler. Da er ${sure.length < r.n ? listed(sure.map(navn)) : r.n === 2 ? "begge" : `alle ${TALL[r.n]}`} med.`, { say: "Tell fargene som er igjen i blokka." });
  }
  return steps;
}

/** What a bead in a guess can still be, as the notebook has it. */
function can(r: Rules, k: Know, c: number, i: number): Set<Is> {
  const is = new Set<Is>(), here = cellOf(r, c, i), row = cellOf(r, c, 0);
  if (k.can[here]) is.add("right");
  if (!k.here[here] && k.can.slice(row, row + r.n).some((x, y) => x && y !== i)) is.add("wrong");
  if (!k.in[c - 1]) is.add("out");
  return is;
}

/**
 * What one guess says now. Its answer is three counts, and a count can say two things: when those that are SURE of being it
 * are as many as the count, no other is it; when those that CAN be it are as many as the count, all of them are it.
 */
export function fromClue(r: Rules, m: Notes, q: Clue, j: number): Step[] {
  const k = know(r, m), steps: Step[] = [], count: Record<Is, number> = { right: q.right, wrong: q.wrong, out: r.n - q.right - q.wrong };
  interface B { c: number; i: number; is: Set<Is> }
  const beads: B[] = q.g.map((c, i) => ({ c, i, is: can(r, k, c, i) }));
  const names = (bs: readonly B[]) => listed(bs.map((b) => navn(b.c))), only = (b: B, s: Is) => b.is.size === 1 && b.is.has(s);
  const spots = (bs: readonly B[]) => listed(bs.map((b) => `${navn(b.c)} på plass ${b.i + 1}`));
  /** Not twice the same news: what a simpler thought gives already is not told by a longer one. */
  const add = (how: string, facts: Fact[], why: string) => {
    const f = facts.filter((x) => !known(r, k, x) && !steps.some((s) => s.facts.some((y) => same(x, y))));
    if (f.length) steps.push({ clue: j, how, facts: f, why });
  };
  const her = (b: B): Fact => ({ c: b.c, i: b.i, is: "her" }), nei = (b: B): Fact => ({ c: b.c, i: b.i, is: "nei" });
  const med = (b: B): Fact => ({ c: b.c, is: "med" }), ut = (b: B): Fact => ({ c: b.c, is: "ut" });

  // ── in its place ──
  const sure = beads.filter((b) => only(b, "right")), may = beads.filter((b) => b.is.has("right"));
  if (sure.length === count.right) {
    const rest = may.filter((b) => !only(b, "right"));
    if (rest.length && count.out < r.n) add(count.right ? "riktig-funnet" : "ingen-riktig", rest.map(nei), count.right
      ? `${count.right === 1 ? "Den som er på riktig plass, er" : `De ${TALL[count.right]} som er på riktig plass, er`} ${names(sure)}. Stryk ${spots(rest)}.`
      : `Ingen er på riktig plass her. Stryk ${spots(rest)}.`);
  } else if (may.length === count.right) {
    const fresh = may.filter((b) => !only(b, "right"));
    add("riktig-må", fresh.map(her), `${big(TALL[count.right])} er på riktig plass. Det kan bare være ${names(may)}. Da er ${spots(fresh)}.`);
  }
  // ── in the code, but not there ──
  const mayWrong = beads.filter((b) => b.is.has("wrong"));
  if (count.wrong && mayWrong.length === count.wrong) {
    const fresh = mayWrong.filter((b) => !only(b, "wrong"));
    if (fresh.length) add("feil-må", fresh.flatMap((b) => [med(b), nei(b)]), count.wrong === r.n
      ? `Alle er med, men ingen står riktig. Sett hake ved ${names(fresh)}, og stryk ${fresh.length === 1 ? "plassen den" : "plassene de"} har her.`
      : `${big(TALL[count.wrong])} er med, men står feil. Det kan bare være ${names(mayWrong)}. Da er ${names(fresh)} med, men ikke ${fresh.length === 1 ? `på plass ${fresh[0].i + 1}` : "på plassene de har her"}.`);
  }
  // ── not in the code ──
  const outs = beads.filter((b) => only(b, "out")), mayOut = beads.filter((b) => b.is.has("out"));
  if (outs.length === count.out) {
    const rest = mayOut.filter((b) => !only(b, "out"));
    if (rest.length) add(count.out ? "ute-funnet" : "alle-med", rest.map(med), count.out
      ? `${count.out === 1 ? "Den som ikke er med, er" : `De ${TALL[count.out]} som ikke er med, er`} ${names(outs)}. Da er ${names(rest)} med.`
      : `Her er alle med. Sett hake ved ${names(rest)}.`);
  } else if (mayOut.length === count.out) {
    const fresh = mayOut.filter((b) => !only(b, "out"));
    add(count.out === r.n ? "ingen-med" : "ute-må", fresh.map(ut), count.out === r.n
      ? `Ingen er med her. Stryk ${names(fresh)}.`
      : `${big(TALL[count.out])} er ikke med. ${big(names(beads.filter((b) => !b.is.has("out"))))} er med, så det må være ${names(mayOut)}.`);
  }

  // Those that are in the code but stand wrong are all found, or there are none: each of the others is in its place or out.
  const found = beads.filter((b) => only(b, "wrong")), rest = beads.filter((b) => b.is.has("wrong") && b.is.size > 1);
  if (found.length === count.wrong && rest.length && count.out && count.out < r.n) {
    const start = !count.wrong ? "Svaret sier ikke at noen står feil." : `${count.wrong === 1 ? "Den som er med, men står feil, er" : `De ${TALL[count.wrong]} som er med, men står feil, er`} ${names(found)}.`;
    if (!r.twice) {
      const others = (b: B): Fact[] => Array.from({ length: r.n }, (_, i) => i).filter((i) => i !== b.i).map((i) => ({ c: b.c, i, is: "nei" as const }));
      add("ellers", rest.flatMap(others), `${start} ${rest.length === 1 ? `Da er ${names(rest)} enten på plass ${rest[0].i + 1} eller ikke med.` : `Da er ${names(rest)} enten der de står her, eller ikke med.`} Stryk de andre plassene.`);
    } else {
      // A colour that is in its place here can stand in another one too, so there is nothing to cross out yet; but it may settle a bead.
      const now = beads.map((b) => (rest.includes(b) ? { ...b, is: new Set([...b.is].filter((s) => s !== "wrong")) } : b));
      for (const b of now.filter((x) => rest.some((y) => y.i === x.i))) {
        if (only(b, "right")) add("ellers-her", [her(b)], `${start} ${big(navn(b.c))} er med, så da må ${navn(b.c)} være på plass ${b.i + 1}.`);
        else if (only(b, "out")) add("ellers-ut", [ut(b)], `${start} ${big(navn(b.c))} er strøket på plass ${b.i + 1}, og da kan ikke ${navn(b.c)} være med.`);
      }
    }
  }
  return steps;
}
const same = (a: Fact, b: Fact): boolean => a.c === b.c && a.is === b.is && ("i" in a ? a.i : -1) === ("i" in b ? b.i : -1);

/** How much a step tells: a new cross counts one, a colour that is in counts one, a bead that is found counts two. */
const weight = (r: Rules, k: Know, s: Step): number => s.facts.reduce((n, f) => n + ("i" in f ? (f.is === "her" ? 2 : 1) : f.is === "med" ? 1 : k.can.slice((f.c - 1) * r.n, f.c * r.n).filter(Boolean).length), 0);

/** The step to show: what the notebook already gives, else the clue that says most now, and in it the thought that says most. */
export function nextStep(r: Rules, clues: readonly Clue[], m: Notes): Step | null {
  const own = fromNotes(r, m)[0];
  if (own) return own;
  const k = know(r, m), each = clues.map((q, j) => fromClue(r, m, q, j)).filter((s) => s.length);
  if (!each.length) return null;
  const sum = (ss: Step[]) => ss.reduce((n, s) => n + weight(r, k, s), 0);
  return each.sort((a, b) => sum(b) - sum(a))[0].sort((a, b) => weight(r, k, b) - weight(r, k, a))[0];
}

/** The code as the notebook has it, 0 where a place is not found. */
export const written = (r: Rules, m: Notes): number[] => { const k = know(r, m); return Array.from({ length: r.n }, (_, i) => Array.from({ length: r.k }, (_, c) => c + 1).find((c) => k.here[cellOf(r, c, i)]) ?? 0); };
