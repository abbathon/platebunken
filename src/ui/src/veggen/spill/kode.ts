/**
 * Kodeknekkeren (note 30 §2.3): some guesses with their answers lie on the desk, and one code fits them all. She finds it
 * by reasoning, and the desk is made for that: a notebook with a row for each colour and a column for each place, where
 * she crosses out what cannot be. What she writes there shows on the beads of the guesses too, as small pencil marks.
 *
 * The codes are stored (kodeoppgaver.ts); the seed changes their colours, their places and the order of the guesses.
 * What the notebook and the guesses give together is worked out in kodetenk.ts.
 *
 * What counts (store/stars.ts), as in Perlesudoku: a code she finds is right, however many she tried on the way and
 * however often she asked where to look. Only «Vis svaret» is a miss.
 */
import { shuffle, type Board, type BoardHost, type Game, type Question, type Rng } from "./engine.ts";
import { answerTo, big, blank, cellOf, fits, know, listed, meaning, mistakes, navn, nextStep, TALL, words, write, written, type Clue, type Fact, type Notes, type Rules, type Step } from "./kodetenk.ts";
import { OPPGAVER } from "./kodeoppgaver.ts";
import { PERLER } from "./perlesudoku.ts";

export interface Data extends Rules { level: number; clues: Clue[]; /** How the picture in the box is laid from the code (rosette). */ pattern: number }

/**
 * One new thing at each level. 1: two beads, and only "in its place" and "not in it". 2: "in it, but in the wrong place".
 * 3: four beads, one colour left out. 4: six colours, so two are left out. 5: a colour may come twice.
 */
export const LEVELS: Record<number, Rules> = {
  1: { n: 2, k: 5, twice: false }, 2: { n: 3, k: 4, twice: false }, 3: { n: 4, k: 5, twice: false }, 4: { n: 4, k: 6, twice: false }, 5: { n: 4, k: 6, twice: true },
};
/** Levels where a round is one code: minutes of work, so one she leaves waits for her. */
const LONG = 3;

/** A stored code as this seed has it. The thoughts it takes stay the same. */
export function dealt(line: string, level: number, r: Rng): Data & { code: number[] } {
  const rules = LEVELS[level], [code, ...clues] = line.split(" ");
  const colour = shuffle(Array.from({ length: rules.k }, (_, i) => i + 1), r), place = shuffle(Array.from({ length: rules.n }, (_, i) => i), r);
  const turn = (s: string) => place.map((p) => colour[Number(s[p]) - 1]);
  return { level, ...rules, code: turn(code), pattern: r.int(0, 2), clues: shuffle(clues, r).map((c) => { const [g, a] = c.split(":"); return { g: turn(g), right: Number(a[0]), wrong: Number(a[1]) }; }) };
}

/** Which colour of the code a bead in the picture has: `ring` from the middle, `step` along one of the ring's six sides. */
export function rosette(pattern: number, n: number, ring: number, step: number): number {
  const m = Math.min(step, ring - step);
  return (pattern === 0 ? ring : pattern === 1 ? ring + m : m ? ring + 1 : ring) % n;
}

// ── a code she left ─────────────────────────────────────────────────
interface Kept { seed: number; answer: string; row: number[]; notes: Notes }
const KEPT_KEY = "veggen.spill.kode.";
const seeds = new Map<number, number>();
function kept(level: number): Kept | null {
  try {
    const k = JSON.parse(localStorage.getItem(KEPT_KEY + level) ?? "null") as Kept | null, r = LEVELS[level];
    return k && typeof k.seed === "number" && k.row?.length === r.n && k.notes?.colour?.length === r.k && k.notes?.cell?.length === r.k * r.n ? k : null;
  } catch { return null; }
}
function keep(level: number, k: Kept | null): void {
  try { if (k) localStorage.setItem(KEPT_KEY + level, JSON.stringify(k)); else localStorage.removeItem(KEPT_KEY + level); } catch { /* this visit only */ }
}

export const rule = (r: Rules): string => `Finn koden: ${TALL[r.n]} perler på rad. ${r.twice ? "En farge kan komme to ganger." : "Ingen farge kommer to ganger."}`;

export const kode: Game = {
  id: "kode", subject: "matte", name: "Kodeknekkeren", about: "Les svarene og finn den hemmelige koden",
  levels: [1, 2, 3, 4, 5], size: (level) => (level === 1 ? 4 : level === 2 ? 3 : 1), steps: true, group: "nøtter", once: true, thing: "en kode",
  make(level, r) {
    const { code, ...data } = dealt(r.pick(OPPGAVER[level]), level, r);
    return { kind: "board", prompt: rule(data), answer: code.join(""), data: data satisfies Data };
  },
  seed(level, first) {
    const s = kept(level)?.seed ?? first;
    seeds.set(level, s);
    return s;
  },
  board: draw,
};

// ── what the page says ──────────────────────────────────────────────
const forsøk = (js: readonly number[]) => `forsøk ${listed(js.map((j) => String(j + 1)))}`;
/** She tried a code that breaks these clues; the first of them is the one that lies open. */
export function brokenLine(code: readonly number[], broken: readonly number[], of: number, open: number): string {
  const all = broken.length === of ? "Koden passer ikke med noen av forsøkene." : `Koden passer ikke med ${forsøk(broken)}.`;
  return `${all} Hvis koden er ${listed(code.map(navn))}, ville forsøk ${open + 1} fått et annet svar.`;
}
/** What a mark she has just made says. */
export function noteLine(c: number, i: number, is: Notes["colour"][number] | Notes["cell"][number]): string {
  const x = big(navn(c));
  if (is === "ut") return `Kryss: ${navn(c)} er ikke med.`;
  if (is === "med") return `Hake: ${navn(c)} er med, et eller annet sted.`;
  if (is === "nei") return `Kryss: ${navn(c)} er ikke på plass ${i + 1}.`;
  if (is === "her") return `Ring: ${navn(c)} er på plass ${i + 1}.`;
  return i < 0 ? `${x} kan være med, eller ikke.` : `${x} kan være på plass ${i + 1}, eller ikke.`;
}
/** Why a square in the notebook is crossed out already, and cannot be written in. */
export function takenLine(r: Rules, m: Notes, c: number, i: number): string {
  if (m.colour[c - 1] === "ut") return `${big(navn(c))} er ikke med, så hele raden er strøket.`;
  const other = Array.from({ length: r.k }, (_, x) => x + 1).find((x) => m.cell[cellOf(r, x, i)] === "her");
  if (other) return `Du har satt ring ved ${navn(other)} på plass ${i + 1}, så den plassen er tatt.`;
  const y = Array.from({ length: r.n }, (_, x) => x).find((x) => m.cell[cellOf(r, c, x)] === "her")!;
  return `${big(navn(c))} har fått plass ${y + 1}, og ingen farge kommer to ganger.`;
}
/** Her notes cannot all be right: a place or a colour that is in the code has nothing left. */
export function trouble(r: Rules, m: Notes): string | null {
  const k = know(r, m);
  for (let i = 0; i < r.n; i++) if (!Array.from({ length: r.k }, (_, c) => k.can[c * r.n + i]).some(Boolean)) return `På plass ${i + 1} er alle fargene strøket. Da er et av kryssene feil.`;
  const c = k.in.findIndex((x, y) => x && k.out[y]);
  return c >= 0 ? `${big(navn(c + 1))} er med, men har ingen plass igjen. Da er et av merkene feil.` : null;
}

const paint = (c: number) => `style="--b:${PERLER[c - 1].b};--bi:${PERLER[c - 1].ink}"`;
/** Her beads are the ones from Perlesudoku, drawn by its style. */
const bead = (c: number, more = "") => `<span class="ps-bead${more}" ${paint(c)}><b>${c}</b></span>`;
/** The pencil's marks: a cross for "no", a ring for "here", a tick for "in the code". `ute` is the cross over a whole bead: it leaves the number free. */
const mark = {
  ute: `<svg class="kk-mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M4.5 5.5 12.5 13M35 4.5 27.5 12.5M4 35.5 12 27.5M28 28 35.5 35"/></svg>`,
  nei: `<svg class="kk-mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M9 9.5c7 6 15 14.5 22.5 22M31 8.500C23.5 16 16 23.5 8.5 32"/></svg>`,
  her: `<svg class="kk-mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M23 5.500C12 3.5 4.5 11 5 20.5 5.5 30 13 35.5 21 35c9-.5 14.5-7.5 14-16C34.5 10.5 28 5 17.5 6.5"/></svg>`,
  med: `<svg class="kk-mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M7.5 21c3.5 3 6 6.5 8.5 11C19.5 22.5 25 14 33.5 7.5"/></svg>` };
const LENS = `<svg class="kk-lens" viewBox="0 0 64 64" aria-hidden="true"><path class="grip" d="M40.5 40.5 57 57"/><circle class="glass" cx="26" cy="26" r="18"/><path class="shine" d="M15 24c1-5 4.5-8.5 9.5-9.5"/></svg>`;
const counted = (a: { right: number; wrong: number }, n: number) => words(n, a).map((s) => { const [first, ...rest] = s.split(" "); return `<span><b>${first}</b> ${rest.join(" ")}</span>`; }).join(" ");

interface Line { text: string; sign?: "!" | "?" }
type Help = { why: boolean; step: Step } | { bad: Fact } | { done: true };

function draw(el: HTMLElement, q: Question & { kind: "board" }, h: BoardHost): Board {
  const d = q.data as Data, { level, n, k, clues } = d, answer = Array.from(q.answer, Number), colours = Array.from({ length: k }, (_, c) => c + 1), places = Array.from({ length: n }, (_, i) => i);
  if (h.answered) { finished(); return { key: () => false }; }

  // ── what she does ─────────────────────────────────────────────────
  let row: number[] = Array<number>(n).fill(0), at = 0, notes = blank(d), undo: { row: number[]; notes: Notes; at: number }[] = [];
  const old = level >= LONG ? kept(level) : null, back = old?.answer === q.answer;
  // Taken out of its place, and put back with the next thing she does: one she opens and leaves untouched is let go.
  if (old) keep(level, null);
  if (back) { row = [...old!.row]; notes = old!.notes; at = Math.max(0, row.indexOf(0)); }

  /** `open`: the guess she has tapped, or the first that her code breaks. `tried`: the code she handed in, until she changes it. */
  let open = -1, tried: number[] | null = null, help: Help | null = null, asking = false, over = false, said: Line | null = back ? { text: "Her er koden du holdt på med." } : null, last = -1, timer = 0;

  el.innerHTML = `<div class="kk" data-n="${n}" data-many="${clues.length}">
    <div class="kk-left">
      <div class="kk-case" role="group" aria-label="Forsøkene">${clues.map((c, j) => `<button class="kk-slip" type="button" data-sp-nav data-kk-clue="${j}">
        <span class="kk-row">${c.g.map((x) => `<span class="kk-at">${bead(x)}<i class="kk-notes"></i></span>`).join("")}</span><span class="kk-side"></span>
        <span class="kk-words">${counted(c, n)}</span><span class="kk-would"></span></button>`).join("")}</div>
      <div class="kk-box" role="group" aria-label="Koden din">
        <span class="kk-row">${places.map((i) => `<button class="kk-slot" type="button" data-sp-nav data-kk-slot="${i}"><span class="kk-hole"></span><small>${i + 1}</small></button>`).join("")}</span>
        <button class="kk-back" type="button" data-sp-nav data-kk-do="bort" aria-label="Ta bort den siste perla"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.500h11a1.5 1.5 0 0 1 1.5 1.500v10a1.5 1.5 0 0 1-1.5 1.500h-11L3 12zM11.5 9.500l5 5m0-5-5 5"/></svg><small>Ta bort</small></button>
        <button class="kk-try" type="button" data-sp-nav data-kk-do="prov"><span>Prøv koden</span><kbd>Enter</kbd></button>
      </div>
      <div class="kk-tray" role="group" aria-label="Perlene">${colours.map((c) => `<button class="kk-pick" type="button" data-sp-nav data-kk-bead="${c}" aria-label="${c}, ${navn(c)} perle">${bead(c)}<small>${navn(c)}</small></button>`).join("")}</div>
    </div>
    <div class="kk-right">
      <div class="kk-book" role="group" aria-label="Notatblokka">
        <div class="kk-book__head"><b>Notatblokk</b><kbd>N</kbd><button class="kk-undo" type="button" data-sp-nav data-kk-do="angre"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 4.5 4 9l4.5 4.500M4.5 9h9.200a5.300 5.300 0 0 1 0 10.600H9"/></svg>Angre <kbd>Z</kbd></button></div>
        <div class="kk-grid"><span></span><span class="kk-th">med?</span>${places.map((i) => `<span class="kk-th" data-kk-col="${i}">plass ${i + 1}</span>`).join("")}
        ${colours.map((c) => `<span class="kk-tag" ${paint(c)} aria-hidden="true">${c}</span><button class="kk-cell kk-cell--med" type="button" data-sp-nav data-kk-c="${c}" data-kk-i="-1"></button>${places.map((i) => `<button class="kk-cell" type="button" data-sp-nav data-kk-c="${c}" data-kk-i="${i}"></button>`).join("")}`).join("")}</div>
      </div>
      <p class="kk-say" aria-live="polite"><i class="ps-sign" aria-hidden="true"></i><span></span></p>
      <div class="kk-help"></div>
    </div></div>`;
  const all = <T extends HTMLElement>(s: string) => Array.from(el.querySelectorAll<T>(s)), one = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const slips = all<HTMLButtonElement>("[data-kk-clue]"), slots = all<HTMLButtonElement>("[data-kk-slot]"), cells = all<HTMLButtonElement>("[data-kk-c]"), say = one(".kk-say"), helpBox = one(".kk-help"), tryBtn = one<HTMLButtonElement>(".kk-try");
  const cell = (c: number, i: number) => cells[(c - 1) * (n + 1) + i + 1];
  /** Only what changed is drawn again: a bead that lies there does not land once more. */
  const put = (e: HTMLElement, html: string) => { if (e.dataset.has !== html) { e.innerHTML = html; e.dataset.has = html; } };

  function show(): void {
    const w = know(d, notes), full = !row.includes(0), step = help && "step" in help ? help.step : null, bad = help && "bad" in help ? help.bad : null;
    const told = step && (help as { why: boolean }).why ? step.facts : [], look = step?.look, isTold = (c: number, i: number) => told.some((f) => f.c === c && ("i" in f ? f.i === i : i < 0 || f.is === "ut"));
    // ── the guesses, with her pencil marks on the beads ──
    slips.forEach((s, j) => {
      const c = clues[j], asked = step?.clue === j, ok = tried && fits(tried, c), mine = tried && open === j && !ok;
      Array.from(s.querySelectorAll<HTMLElement>(".kk-at")).forEach((b, i) => {
        const x = c.g[i], here = w.here[cellOf(d, x, i)], out = w.out[x - 1], no = !out && !w.can[cellOf(d, x, i)];
        b.className = `kk-at${out ? " is-out" : here ? " is-here" : ""}`;
        put(b.querySelector<HTMLElement>(".kk-notes")!, out ? mark.ute : here ? mark.her : `${w.in[x - 1] ? `<em class="is-med">${mark.med}</em>` : ""}${no ? `<em class="is-nei">${mark.nei}</em>` : ""}`);
      });
      s.classList.toggle("is-open", open === j);
      s.classList.toggle("is-asked", !!asked);
      s.classList.toggle("is-broken", !!mine);
      put(s.querySelector<HTMLElement>(".kk-side")!, `<span class="kk-nr">Forsøk ${j + 1}</span>${asked ? LENS : ""}${tried ? `<span class="kk-fit${ok ? "" : " is-not"}"><i class="ps-sign">${ok ? "" : "!"}</i>${ok ? "passer" : mine ? "Koden din ville gitt dette:" : "passer ikke"}</span>` : ""}`);
      // Under the guess's own answer, word below word: what it would have been with her code.
      put(s.querySelector<HTMLElement>(".kk-would")!, mine ? counted(answerTo(tried!, c.g), n) : "");
      s.setAttribute("aria-label", `Forsøk ${j + 1}: ${listed(c.g.map(navn))}. ${words(n, c).join(" ")}${tried ? ` ${ok ? "Passer med koden din." : `Passer ikke. Med koden din: ${words(n, answerTo(tried, c.g)).join(" ")}`}` : ""}`);
    });
    // ── her code ──
    slots.forEach((s, i) => {
      put(s.querySelector<HTMLElement>(".kk-hole")!, row[i] ? bead(row[i], last === i ? " is-new" : "") : "");
      s.classList.toggle("is-next", i === at && !over);
      s.setAttribute("aria-label", `Plass ${i + 1}: ${row[i] ? `${navn(row[i])} perle` : "tom"}`);
    });
    tryBtn.classList.toggle("is-ready", full && !tried);
    // ── the notebook ──
    for (const c of colours) for (let i = -1; i < n; i++) {
      const e = cell(c, i), own = i < 0 ? notes.colour[c - 1] : notes.cell[cellOf(d, c, i)], a = i < 0 ? 0 : cellOf(d, c, i);
      const is = own || (i < 0 ? (w.out[c - 1] ? "ut" : w.in[c - 1] ? "med" : "") : w.can[a] ? "" : "nei"), wrong = !!bad && bad.c === c && ("i" in bad ? bad.i === i : i < 0);
      put(e, `${is === "ut" || is === "nei" ? mark.nei : is === "her" ? mark.her : is === "med" ? mark.med : ""}${wrong ? `<i class="ps-sign">?</i>` : ""}`);
      e.className = `kk-cell${i < 0 ? " kk-cell--med" : ""}${is && !own ? " is-auto" : ""}${isTold(c, i) || wrong ? " is-told" : ""}${look && !told.length && (look.i === undefined && look.c === undefined || look.i === i || look.c === c) ? " is-look" : ""}${open >= 0 && i >= 0 && clues[open].g[i] === c ? " is-of" : ""}`;
      e.setAttribute("aria-label", i < 0 ? `${big(navn(c))}: ${is === "ut" ? "ikke med" : is === "med" ? "er med" : "vet ikke"}` : `${big(navn(c))} på plass ${i + 1}: ${is === "nei" ? "nei" : is === "her" ? "ja" : "kanskje"}`);
    }
    // ── the words ──
    const line = lineNow(full);
    say.querySelector("span")!.textContent = line.text.replace(/(plass|forsøk) (?=\d)/g, "$1\u00a0");
    say.querySelector("i")!.textContent = line.sign ?? "";
    const can = help && "step" in help ? (help.why ? "Skriv det i blokka" : "Hvorfor?") : bad ? "Visk det ut" : "Vis meg hvor";
    put(helpBox, asking
      ? `<button class="sp-go" type="button" data-sp-nav data-kk-do="nei">Nei, jeg prøver mer</button><button class="kk-quiet" type="button" data-sp-nav data-kk-do="ja">Ja, vis svaret</button>`
      : `<button class="sp-go" type="button" data-sp-nav data-kk-do="hvor">${LENS}<span></span><kbd>V</kbd></button><button class="kk-quiet" type="button" data-sp-nav data-kk-do="svaret">Vis svaret</button>`);
    if (!asking) helpBox.querySelector("span")!.textContent = can;
  }
  function lineNow(full: boolean): Line {
    if (asking) return { text: "Vil du se hele koden? Da er denne oppgaven ferdig." };
    if (said) return said;
    if (help) return { sign: "?", text: "done" in help ? DONE : "bad" in help ? BAD : help.why ? help.step.why : whereLine(help.step, know(d, notes).can.every(Boolean)) };
    if (tried) {
      const broken = clues.flatMap((c, j) => (fits(tried!, c) ? [] : [j]));
      return broken.includes(open) ? { sign: "!", text: brokenLine(tried, broken, clues.length, open) } : { text: open >= 0 ? `Koden din passer med forsøk ${open + 1}.` : `Koden passer ikke med ${forsøk(broken)}.` };
    }
    const wrong = trouble(d, notes);
    if (wrong) return { sign: "!", text: wrong };
    if (open >= 0) return { text: meaning(n, clues[open]) };
    return { text: full ? "Passer koden med alle forsøkene? Prøv den." : notes.colour.some(Boolean) || notes.cell.some(Boolean) ? "Hva kan du finne ut nå?" : START };
  }

  /** Before she changes anything: what «Angre» goes back to. */
  const remember = () => { undo.push({ row: [...row], notes, at }); if (undo.length > 200) undo = undo.slice(-200); };
  const save = () => { if (level >= LONG) keep(level, row.some(Boolean) || notes.colour.some(Boolean) || notes.cell.some(Boolean) ? { seed: seeds.get(level)!, answer: q.answer, row, notes } : null); };
  function changed(): void { said = null; help = null; asking = false; }

  // ── the beads ──
  function lay(c: number): void {
    remember();
    changed();
    const from = d.twice ? -1 : row.indexOf(c);
    row = row.map((x, i) => (i === at ? c : i === from ? 0 : x));
    if (from >= 0 && from !== at) said = { text: `Den ${navn(c) === "blå" || navn(c) === "lilla" || navn(c) === "oransje" ? navn(c) : { rød: "røde", grønn: "grønne", gul: "gule" }[navn(c)]} perla flyttet seg. Ingen farge kommer to ganger.` };
    last = at;
    tried = null;
    const next = places.map((i) => (at + 1 + i) % n).find((i) => !row[i]);
    if (next !== undefined) at = next;
    save();
    show();
  }
  function takeOut(i: number): void {
    remember();
    changed();
    row = row.map((x, y) => (y === i ? 0 : x));
    at = i;
    last = -1;
    tried = null;
    save();
    show();
  }
  /** Backspace: the bead where she is, else the one before it, else the last there is. */
  function takeBack(): void {
    const i = row[at] ? at : Math.max(row.slice(0, at).findLastIndex(Boolean), -1), j = i >= 0 ? i : row.findLastIndex(Boolean);
    if (j < 0) { changed(); said = { text: "Det ligger ingen perler i koden ennå." }; return show(); }
    takeOut(j);
    // All gone: she starts from the first place again.
    if (!row.some(Boolean)) { at = 0; show(); }
  }
  function handIn(): void {
    changed();
    const gap = row.indexOf(0);
    if (gap >= 0) { at = gap; said = { text: `Legg en perle på hver plass først. Plass ${gap + 1} er tom.` }; return show(); }
    tried = [...row];
    open = clues.findIndex((c) => !fits(row, c));
    if (open < 0) {
      // It fits them all, and only one does. She sees every guess say so before the box opens.
      over = true;
      said = { text: "Koden passer med alle forsøkene." };
      keep(level, null);
      timer = window.setTimeout(() => h.answer(q.answer), 1100);
    }
    show();
  }

  // ── the notebook ──
  function note(c: number, i: number): void {
    const w = know(d, notes), a = i < 0 ? 0 : cellOf(d, c, i);
    const locked = i < 0 ? !notes.colour[c - 1] && (w.in[c - 1] || w.out[c - 1]) : !notes.cell[a] && !w.can[a];
    if (locked) {
      changed();
      said = { text: i >= 0 ? takenLine(d, notes, c, i) : w.in[c - 1] ? `Du har satt ring på raden til ${navn(c)}, så den er med.` : `Alle plassene til ${navn(c)} er strøket, så ${navn(c)} er ikke med.` };
      return show();
    }
    remember();
    changed();
    notes = { colour: [...notes.colour], cell: [...notes.cell] };
    // A cross first: that is what she writes most. Then the good news, then empty again.
    if (i < 0) notes.colour[c - 1] = ({ "": "ut", ut: "med", med: "" } as const)[notes.colour[c - 1]];
    else notes.cell[a] = ({ "": "nei", nei: "her", her: "" } as const)[notes.cell[a]];
    // The mark read out in words: so she learns what they mean by using them.
    if (!trouble(d, notes)) said = { text: noteLine(c, i, i < 0 ? notes.colour[c - 1] : notes.cell[a]) };
    save();
    show();
  }
  function takeUndo(): void {
    changed();
    const u = undo.pop();
    if (!u) said = { text: "Det er ingenting å angre." };
    else { if (u.row.join() !== row.join()) tried = null; ({ row, notes, at } = u); last = -1; save(); }
    show();
  }

  /** First where, then why, then it is written for her if she likes (note 30 §6.5). A note that is wrong comes before anything new. */
  function where(): void {
    said = null;
    if (help && "bad" in help) {
      const { bad } = help;
      remember();
      notes = { colour: notes.colour.map((x, c) => (!("i" in bad) && bad.c === c + 1 ? "" : x)), cell: notes.cell.map((x, a) => ("i" in bad && a === cellOf(d, bad.c, bad.i) ? "" : x)) };
      help = null;
      said = { text: "Nå er det visket ut." };
      save();
      return;
    }
    if (help && "step" in help) {
      if (!help.why) { help = { ...help, why: true }; return; }
      remember();
      notes = write(d, notes, help.step.facts);
      help = null;
      said = { text: "Nå står det i blokka. Hva kan du finne ut av det?" };
      save();
      return;
    }
    open = -1;
    tried = null;
    const [bad] = mistakes(d, notes, answer), step = bad ? null : nextStep(d, clues, notes);
    help = bad ? { bad } : step && written(d, notes).includes(0) ? { why: false, step } : { done: true };
  }

  const light = (e: HTMLElement | undefined | null) => e?.focus({ preventScroll: true });
  const slot = () => light(slots[at]);
  function act(what: string): void {
    if (what === "bort") takeBack();
    else if (what === "prov") handIn();
    else if (what === "angre") takeUndo();
    else if (what === "hvor") { where(); show(); }
    else if (what === "svaret") { said = null; asking = true; show(); light(helpBox.querySelector("button")); }
    else if (what === "nei") { asking = false; show(); light(helpBox.querySelector("button")); }
    else if (what === "ja") { over = true; keep(level, null); h.answer(row.join("")); }
  }

  // ── finger and trackpad ───────────────────────────────────────────
  let tapped: { on: HTMLElement; at: number } | null = null;
  el.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("button");
    if (!t || over) return;
    if (t.dataset.kkBead) {
      // Two taps where she meant one would lay two beads.
      const twice = tapped?.on === t && e.timeStamp - tapped.at < 350;
      tapped = { on: t, at: e.timeStamp };
      if (!twice) lay(Number(t.dataset.kkBead));
    } else if (t.dataset.kkSlot) {
      const i = Number(t.dataset.kkSlot);
      // A bead she taps goes back to the others, and the next one lands there.
      if (row[i]) takeOut(i); else { changed(); at = i; show(); }
    } else if (t.dataset.kkClue) {
      const j = Number(t.dataset.kkClue);
      changed();
      open = open === j ? -1 : j;
      show();
    } else if (t.dataset.kkC) note(Number(t.dataset.kkC), Number(t.dataset.kkI));
    else if (t.dataset.kkDo) act(t.dataset.kkDo);
  });
  // The arrows came to a place in the code: the next bead lands there.
  el.addEventListener("focusin", (e) => {
    const i = (e.target as HTMLElement).dataset.kkSlot;
    if (i === undefined || Number(i) === at) return;
    at = Number(i);
    show();
  });
  // A tap on the desk takes the light from everything: it goes back to her code.
  el.addEventListener("focusout", (e) => {
    if (e.relatedTarget) return;
    requestAnimationFrame(() => { if (el.isConnected && !over && document.activeElement === document.body) slot(); });
  });

  // ── keys ──────────────────────────────────────────────────────────
  /** Where in the notebook she was: N takes her back there. */
  let noted: HTMLElement | null = null;
  function key(e: KeyboardEvent): boolean {
    if (over) return true;
    if (e.altKey || e.metaKey || (e.ctrlKey && e.key.toLowerCase() !== "z")) return false;
    const on = document.activeElement as HTMLElement | null, x = e.key.length === 1 ? e.key.toLowerCase() : e.key, inBook = on?.dataset.kkC !== undefined;
    if (asking) {
      const [no, yes] = Array.from(helpBox.querySelectorAll<HTMLButtonElement>("button"));
      if (x === "Escape" || x === "Backspace") act("nei");
      else if (x.startsWith("Arrow")) light(on === no ? yes : no);
      else if (x === "Enter" && (on === no || on === yes)) return false;
      return true;
    }
    if (/^\d$/.test(x)) {
      const c = Number(x);
      if (c >= 1 && c <= k) lay(c); else { changed(); said = { text: `Her er det bare perler fra 1 til ${k}.` }; show(); }
      slot();
      return true;
    }
    if (x === "Backspace" || x === "Delete") { takeBack(); slot(); return true; }
    if (x === "z") { takeUndo(); return true; }
    if (x === "v") { act("hvor"); return true; }
    if (x === "n") { if (inBook) { noted = on; slot(); } else light(noted ?? cell(1, 0)); return true; }
    if (x === "Escape") {
      if (help) { help = null; said = null; show(); return true; }
      if (open >= 0 || tried) { open = -1; tried = null; said = null; show(); return true; }
      return false;
    }
    if (x === "Enter" && !e.repeat && (on?.dataset.kkSlot !== undefined || !on || !el.contains(on))) { handIn(); return true; }
    const step = ({ ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] } as Record<string, [number, number]>)[x];
    if (step && inBook) {
      const c = Number(on!.dataset.kkC) + step[0], i = Number(on!.dataset.kkI) + step[1];
      if (c >= 1 && c <= k && i >= -1 && i < n) { light(cell(c, i)); return true; }
      // Off its left edge: back to the code, and not to whatever happens to lie there.
      if (step[1] < 0) { noted = on; slot(); return true; }
      return false;
    }
    if (step && on?.dataset.kkClue !== undefined && step[0]) {
      const j = Number(on.dataset.kkClue) + step[0];
      if (j >= 0) light(j < slips.length ? slips[j] : slots[at]);
      return j >= 0;
    }
    // From the code and up to the last guess; from the beads and up to the place she is at.
    if (x === "ArrowUp" && on?.dataset.kkSlot !== undefined) { light(slips.at(-1)); return true; }
    if (x === "ArrowUp" && on?.dataset.kkBead !== undefined) { slot(); return true; }
    return false;
  }

  show();
  slot();
  return { key, close() { clearTimeout(timer); } };

  // ── afterwards ────────────────────────────────────────────────────
  function finished(): void {
    const { ok, given } = h.answered!, hers = Array.from(given, Number);
    const lock = `<div class="kk-lock">${answer.map((c, i) => `<span class="kk-slot" role="img" aria-label="Plass ${i + 1}: ${navn(c)} perle"><span class="kk-hole">${bead(c)}</span><small>${i + 1}</small></span>`).join("")}</div>`;
    if (ok) {
      const beads = [0, 1, 2, 3, 4].map((ring) => {
        // Along the six sides of a ring: from one corner towards the next.
        const at = Array.from({ length: Math.max(1, ring * 6) }, (_, x) => {
          const side = Math.floor(x / Math.max(1, ring)), step = ring ? x % ring : 0, a = (side * Math.PI) / 3, b = a + (2 * Math.PI) / 3;
          return { x: ring * Math.cos(a) + step * Math.cos(b), y: ring * Math.sin(a) + step * Math.sin(b), c: answer[rosette(d.pattern, n, ring, step)] };
        });
        return `<div class="kk-ring" style="--r:${ring}">${at.map((p) => `<i style="--at-x:${p.x.toFixed(3)};--at-y:${p.y.toFixed(3)};--b:${PERLER[p.c - 1].b}"></i>`).join("")}</div>`;
      }).join("");
      el.innerHTML = `<div class="kk is-over is-done" data-n="${n}"><div class="kk-left"><div class="kk-chest"><div class="kk-velvet" role="img" aria-label="Et mønster av perler i fargene fra koden">${beads}</div><div class="kk-lid" aria-hidden="true"><i></i></div></div>${lock}</div>
        <div class="kk-right"><p class="kk-end">Koden er ${listed(answer.map(navn))}.</p><p class="kk-after">Skrinet gikk opp. Mønsteret inni er laget av koden din.</p></div></div>`;
      return;
    }
    // She asked for the answer: the code, and each guess with what every bead in it was, so the words can be checked.
    const is = (g: readonly number[], i: number) => (answer[i] === g[i] ? "her" : answer.includes(g[i]) ? "med" : "nei");
    el.innerHTML = `<div class="kk is-over" data-n="${n}" data-many="${clues.length}"><div class="kk-left"><div class="kk-case">${clues.map((c, j) => `<div class="kk-slip">
        <span class="kk-row">${c.g.map((x, i) => { const s = is(c.g, i); return `<span class="kk-at${s === "nei" ? " is-out" : s === "her" ? " is-here" : ""}">${bead(x)}<i class="kk-notes">${s === "med" ? `<em class="is-med">${mark.med}</em>` : s === "her" ? mark.her : mark.ute}</i></span>`; }).join("")}</span><span class="kk-side"><span class="kk-nr">Forsøk ${j + 1}</span></span>
        <span class="kk-words">${counted(c, n)}</span></div>`).join("")}</div>${lock}</div>
      <div class="kk-right"><p class="kk-end">Her er koden.</p>${hers.every(Boolean) ? `<p class="kk-after">Du hadde lagt ${listed(hers.map(navn))}.</p>` : ""}
        <p class="kk-after">Se på forsøkene en gang til. Merkene viser hva hver perle var:</p>
        <ul class="kk-legend"><li><i>${mark.her}</i>på riktig plass</li><li><i>${mark.med}</i>med, men står feil</li><li><i>${mark.nei}</i>ikke med</li></ul></div></div>`;
  }
}

const START = "Én kode passer med alle forsøkene. Stryk i blokka det som ikke kan stemme.", DONE = "Blokka viser hele koden. Legg den i skrinet, og prøv den.", BAD = "Ett merke i blokka stemmer ikke. Det er det med spørsmålstegnet.";
/** Where to look, and nothing about what she will find there. */
export function whereLine(s: Step, untouched: boolean): string {
  if (s.look) return s.look.say;
  return untouched ? `Begynn med forsøk ${s.clue! + 1}. Det sier mest nå.` : `Se på forsøk ${s.clue! + 1}, og på det som står i blokka. Det sier mest nå.`;
}
