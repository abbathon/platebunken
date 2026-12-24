/**
 * Lesedetektiven: she reads a short text and answers what is asked about it, with the text in
 * front of her all the time. After a wrong answer the sentences that hold the right one turn
 * yellow in the text: that is the teaching. The texts are in lesetekster.ts, the drawings in
 * lesebilder.ts; this makes the questions, and is as pure as the other games but for
 * remembering which texts the last round had.
 *
 * KV1107 (lese med sammenheng og forståelse), KV1108 (lese tekster med flyt og forståelse; finne
 * informasjon i tekster), and on the way to KV1109.
 */
import { mix, rng, ROUND, shuffle, type Game, type Question, type Rng } from "./engine.ts";
import { TEKSTER, type Ask, type Block, type Tekst } from "./lesetekster.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

/** The parts a mark is looked for in: a paragraph, a step, a note, or a row of a table. */
export const parts = (t: Tekst): string[] => t.body.flatMap((b) => (typeof b === "string" ? [b] : "steps" in b ? b.steps : "notes" in b ? b.notes : b.rows));

/** A part with its marked sentences wrapped. They look like the rest until the answer is wrong (style.css, .sp-mark). */
function lit(part: string, marks: readonly string[]): string {
  let html = esc(part);
  for (const m of marks) html = html.replace(esc(m), (s) => `<span class="sp-mark">${s}</span>`);
  return html;
}

function block(b: Block, marks: readonly string[]): string {
  if (typeof b === "string") return `<p>${lit(b, marks)}</p>`;
  if ("steps" in b) return `<ol>${b.steps.map((s) => `<li>${lit(s, marks)}</li>`).join("")}</ol>`;
  if ("notes" in b) return `<ul>${b.notes.map((s) => `<li>${lit(s, marks)}</li>`).join("")}</ul>`;
  return `<table>${b.rows.map((row, i) => `<tr${marks.includes(row) ? ` class="sp-mark"` : ""}>${row.split(" | ").map((c) => (i ? `<td>${esc(c)}</td>` : `<th scope="col">${esc(c)}</th>`)).join("")}</tr>`).join("")}</table>`;
}

/** The page she reads: what sort of text it is, its title, and the text. */
const page = (t: Tekst, marks: readonly string[]): string =>
  `<article class="sp-read${t.level < 4 ? " sp-read--kort" : ""}"><p class="sp-read__sort">${esc(t.sort)}</p><h3>${esc(t.title)}</h3>${t.body.map((b) => block(b, marks)).join("")}</article>`;

/** One question about a text. `at` is the place the right answer gets among the four. */
function ask(t: Tekst, a: Ask, r: Rng, at: number): Question {
  const about = `${t.id}:${t.asks.indexOf(a)}`, visual = page(t, a.mark), why = a.why ?? "Se på det som er gult i teksten.";
  if ("order" in a) return { kind: "order", prompt: a.q, items: mix(a.order, r), answer: [...a.order], about, visual, why };
  const lie = shuffle([1, 2, 3], r);
  lie.splice(at, 0, 0); // 0 is the right one
  const all = [a.right, ...a.wrong], pics = a.pics;
  return { kind: "choose", prompt: a.q, choices: lie.map((i) => all[i]), answer: at, about, visual, why, ...(pics ? { pics: Object.fromEntries(all.map((c, i) => [c, pics[i]])) } : {}) };
}

/** Ten answers: four short texts, or three of the longer ones (4. and 5. trinn). */
const SHARE: Record<number, readonly number[]> = { 2: [3, 3, 2, 2], 3: [3, 3, 2, 2], 4: [4, 3, 3], 5: [4, 3, 3] };

const pick = (level: number, r: Rng): Tekst[] => shuffle(TEKSTER.filter((t) => t.level === level), r).slice(0, SHARE[level].length);

/** `n` of a text's questions, in the order they were written, and never only the kind whose answer simply stands there. */
function some(t: Tekst, n: number, r: Rng): Ask[] {
  const keep = shuffle(t.asks, r).slice(0, n);
  if (keep.every((a) => a.type === "finn")) keep[0] = t.asks.find((a) => a.type !== "finn")!;
  return t.asks.filter((a) => keep.includes(a));
}

const READ_KEY = "veggen.spill.lest.";

export const les: Game = {
  id: "les", subject: "norsk", name: "Lesedetektiven", about: "Les teksten, og finn svaret i den",
  levels: [2, 3, 4, 5],
  make(level, r) {
    const t = pick(level, r)[0];
    return ask(t, r.pick(t.asks), r, r.int(0, 3));
  },
  /** A text, all its questions, and then the next text. The right answers are dealt out over the four keys. */
  round(level, r) {
    const texts = pick(level, r), share = shuffle(SHARE[level], r), keys = shuffle(Array.from({ length: ROUND }, (_, i) => i % 4), r);
    return texts.flatMap((t, i) => some(t, share[i], r).map((a) => ask(t, a, r, keys.pop()!)));
  },
  /** A seed whose round has none of the texts she read in the last one (each level has two rounds of them). */
  seed(level, first) {
    let last: string[] = [];
    try { last = JSON.parse(localStorage.getItem(READ_KEY + level) ?? "[]"); } catch { /* nothing read yet */ }
    let s = first, now = pick(level, rng(s));
    for (let k = 0; k < 2000 && now.some((t) => last.includes(t.id)); k++) { s = (s + 1) >>> 0; now = pick(level, rng(s)); }
    try { localStorage.setItem(READ_KEY + level, JSON.stringify(now.map((t) => t.id))); } catch { /* this visit only */ }
    return s;
  },
};
