/**
 * Perlesudoku (note 30 §2.2): a bead board where every row, column and box has one bead of each colour.
 * The boards are stored (perlesudokubrett.ts); the seed turns, mirrors and recolours one of them.
 *
 * The beads are the ones she knows from a peg board. Those that lie there from the start are ironed fast: square, flat,
 * with the number on the colour. Hers are loose: round, with the peg through the hole and the number on the peg. When the
 * board is done, hers are ironed too, and all of it is one picture.
 *
 * A round is one board. What counts (store/stars.ts): a board she finishes is right, however many beads she tried on the
 * way and however often she asked where to look. Only «Vis svaret» is a miss.
 */
import type { Board, BoardHost, Game, Question, Rng } from "./engine.ts";
import { BRETT } from "./perlesudokubrett.ts";

/** By number: what a bead is called, its colour, and the ink of its number when it is ironed. Chosen so that no two are alike to a colour-blind eye. */
export const PERLER = [
  { name: "rød", b: "#c4202c", ink: "#ffffff" },
  { name: "blå", b: "#1f459f", ink: "#ffffff" },
  { name: "grønn", b: "#3cb37a", ink: "#0f1a14" },
  { name: "gul", b: "#f8da48", ink: "#2a2205" },
  { name: "lilla", b: "#c09df2", ink: "#20123a" },
  { name: "oransje", b: "#f07c10", ink: "#2a1402" },
] as const;
const colour = (v: number) => PERLER[v - 1].name;

export interface Data { level: number; n: 4 | 6; /** Row by row, 0 for an empty square. */ given: number[] }
export type Kind = "raden" | "kolonnen" | "boksen";
interface Unit { kind: Kind; cells: number[] }
interface Form { n: number; /** A box is this wide, and two high. */ w: number; units: Unit[]; /** The three it is in: its row, its column, its box. */ of: Unit[][]; peers: number[][] }

const FORMS = new Map<number, Form>();
/** Rows, columns and boxes of a board n wide. */
export function form(n: number): Form {
  const have = FORMS.get(n);
  if (have) return have;
  const w = n === 4 ? 2 : 3, all = Array.from({ length: n * n }, (_, c) => c), row = (c: number) => Math.floor(c / n), col = (c: number) => c % n;
  const box = (c: number) => Math.floor(row(c) / 2) * (n / w) + Math.floor(col(c) / w);
  const units = ([["raden", row], ["kolonnen", col], ["boksen", box]] as const).flatMap(([kind, at]) => Array.from({ length: n }, (_, i): Unit => ({ kind, cells: all.filter((c) => at(c) === i) })));
  const of = all.map((c) => units.filter((u) => u.cells.includes(c)));
  const f = { n, w, units, of, peers: all.map((c) => [...new Set(of[c].flatMap((u) => u.cells))].filter((p) => p !== c)) };
  FORMS.set(n, f);
  return f;
}

/** A stored board as this seed has it: turned, mirrored, and with the colours changed about. The rules and the steps stay the same. */
export function dealt(line: string, r: Rng): { given: number[]; answer: number[] } {
  const [given, answer] = line.split(" ").map((s) => Array.from(s, (c) => Number(c) || 0)), n = Math.sqrt(answer.length);
  // The boxes of the big board are wider than they are high, so it is never laid on its side.
  const down = r.next() < 0.5, across = r.next() < 0.5, side = n === 4 && r.next() < 0.5;
  const to = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) { const j = r.int(0, i); [to[i], to[j]] = [to[j], to[i]]; }
  const turn = (b: number[]) => b.map((_, c) => {
    let y = Math.floor(c / n), x = c % n;
    if (side) [y, x] = [x, y];
    const v = b[(down ? n - 1 - y : y) * n + (across ? n - 1 - x : x)];
    return v && to[v - 1];
  });
  return { given: turn(given), answer: turn(answer) };
}

/** Where the bead in this square meets one like it, and which those are. */
export function clash(f: Form, beads: readonly number[], c: number): { kinds: Kind[]; twins: number[] } {
  const same = (x: number) => x !== c && !!beads[c] && beads[x] === beads[c];
  return { kinds: f.of[c].filter((u) => u.cells.some(same)).map((u) => u.kind), twins: f.peers[c].filter(same) };
}
const listed = (xs: readonly string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} og ${xs.at(-1)}` : xs[0]);
/** The rule it breaks: «Det er allerede en rød perle i raden og boksen.» */
export const clashLine = (v: number, kinds: readonly Kind[]) => `Det er allerede en ${colour(v)} perle i ${listed(kinds)}.`;

/** Something she can find out now: this bead in this square, and why. `unit` is where to look, `because` the beads that say so. */
export interface Step { cell: number; bead: number; how: "siste" | "plass" | "perle"; unit: Unit | null; because: number[] }

/** The easiest thing she can find out now, and the nearest to where she is. The order is the one the boards were made by. */
export function nextStep(f: Form, beads: readonly number[], near = 0): Step | null {
  const can = (c: number, v: number) => !beads[c] && !f.peers[c].some((p) => beads[p] === v);
  const all = Array.from({ length: f.n }, (_, i) => i + 1), ranks: Step[][] = [[], [], [], []];
  for (const unit of f.units) {
    const free = unit.cells.filter((c) => !beads[c]);
    for (const bead of all) {
      if (unit.cells.some((c) => beads[c] === bead)) continue;
      const at = free.filter((c) => can(c, bead));
      if (at.length !== 1) continue;
      if (free.length === 1) ranks[0].push({ cell: at[0], bead, how: "siste", unit, because: [] });
      else ranks[unit.kind === "boksen" ? 1 : 2].push({ cell: at[0], bead, how: "plass", unit, because: [...new Set(free.filter((c) => c !== at[0]).map((c) => f.peers[c].find((p) => beads[p] === bead)!))] });
    }
  }
  beads.forEach((b, c) => {
    const left = b ? [] : all.filter((v) => can(c, v));
    if (left.length === 1) ranks[3].push({ cell: c, bead: left[0], how: "perle", unit: null, because: all.filter((v) => v !== left[0]).map((v) => f.peers[c].find((p) => beads[p] === v)!) });
  });
  const far = (c: number) => Math.abs(Math.floor(c / f.n) - Math.floor(near / f.n)) + Math.abs((c % f.n) - (near % f.n));
  return ranks.find((s) => s.length)?.sort((a, b) => far(a.cell) - far(b.cell) || a.cell - b.cell)[0] ?? null;
}
export function whyLine(s: Step): string {
  const c = colour(s.bead);
  if (s.how === "siste") return `I denne ${s.unit!.kind} mangler bare ${c}.`;
  if (s.how === "plass") return `Dette er den eneste ruta i ${s.unit!.kind} som kan ha en ${c} perle.`;
  return `Bare ${c} kan ligge her, for alle de andre fargene er brukt i raden, kolonnen eller boksen.`;
}

/** Where she starts: the first empty square, and on a full board that is not right yet, the first bead she may move. */
export const startAt = (given: readonly number[], beads: readonly number[]): number => (beads.includes(0) ? beads.indexOf(0) : given.indexOf(0));

interface Line { text: string; sign?: "!" | "?" }
const perler = (n: number) => (n === 1 ? "1 perle" : `${n} perler`);

// ── a board she left ────────────────────────────────────────────────
/** A big board is five minutes' work: one she leaves half done waits for her on this machine, with her beads. */
interface Kept { seed: number; answer: string; beads: string }
const KEPT_KEY = "veggen.spill.perlesudoku.";
const seeds = new Map<number, number>();
function kept(level: number): Kept | null {
  try { const k = JSON.parse(localStorage.getItem(KEPT_KEY + level) ?? "null") as Kept | null; return k && typeof k.seed === "number" && /^\d{36}$/.test(k.beads) ? k : null; } catch { return null; }
}
function keep(level: number, k: Kept | null): void {
  try { if (k) localStorage.setItem(KEPT_KEY + level, JSON.stringify(k)); else localStorage.removeItem(KEPT_KEY + level); } catch { /* this visit only */ }
}

export const perlesudoku: Game = {
  id: "perlesudoku", subject: "matte", name: "Perlesudoku", about: "Sudoku med perler i farger og tall",
  levels: [1, 2, 3], size: (level) => (level === 1 ? 3 : 1), steps: true, group: "nøtter", once: true, thing: "et perlebrett",
  make(level, r) {
    const { given, answer } = dealt(r.pick(BRETT[level]), r), data: Data = { level, n: level === 1 ? 4 : 6, given };
    return { kind: "board", prompt: "Hver rad, hver kolonne og hver boks skal ha én perle av hver farge.", answer: answer.join(""), data };
  },
  seed(level, first) {
    const s = kept(level)?.seed ?? first;
    seeds.set(level, s);
    return s;
  },
  board: draw,
};

// ── on the page ─────────────────────────────────────────────────────
const paint = (v: number) => `style="--b:${PERLER[v - 1].b};--bi:${PERLER[v - 1].ink}"`;
const loose = (v: number, extra = "") => `<span class="ps-bead${extra}" ${paint(v)}><b>${v}</b></span>`;
const fast = (v: number, extra = "") => `<span class="ps-tile${extra}" ${paint(v)}><b>${v}</b></span>`;
/** What a row, a column and a box are, drawn as small boards. */
const figure = (f: Form, kind: Kind) => {
  const on = f.units.filter((u) => u.kind === kind)[1].cells;
  return `<figure class="ps-rule" data-ps-rule="${kind}"><svg viewBox="0 0 ${f.n * 10} ${f.n * 10}" aria-hidden="true">${Array.from({ length: f.n * f.n }, (_, c) => `<circle cx="${(c % f.n) * 10 + 5}" cy="${Math.floor(c / f.n) * 10 + 5}" r="${on.includes(c) ? 4.2 : 2}"${on.includes(c) ? ' class="on"' : ""}/>`).join("")}</svg><figcaption>${{ raden: "rad", kolonnen: "kolonne", boksen: "boks" }[kind]}</figcaption></figure>`;
};

function draw(el: HTMLElement, q: Question & { kind: "board" }, h: BoardHost): Board {
  const { level, n, given } = q.data as Data, f = form(n), answer = Array.from(q.answer, Number);
  /** The squares in their boxes: `inside` fills one. */
  const plates = (inside: (c: number) => string) => `<div class="ps-board" role="group" aria-label="Perlebrettet">${f.units.filter((u) => u.kind === "boksen").map((u) => `<div class="ps-plate">${u.cells.map(inside).join("")}</div>`).join("")}</div>`;
  if (h.answered) { finished(); return { key: () => false }; }

  // ── what she does ─────────────────────────────────────────────────
  const beads = [...given], undo: { cell: number; was: number }[] = [];
  const old = level > 1 ? kept(level) : null, back = old?.answer === q.answer;
  // It is taken out of its place and put back with her next bead: a board she opens and leaves untouched is let go, and she gets a new one.
  if (old) keep(level, null);
  if (back) Array.from(old!.beads, Number).forEach((v, c) => { if (!given[c]) beads[c] = v; });

  /** The square she is at. `chosen`: she picked it herself, so a bead goes there; else a bead she taps is taken in the hand. */
  let at = startAt(given, beads), chosen = false, hand = 0, help: null | { cell: number; step: Step | null; why: boolean } = null, asking = false, over = false;
  /** What the last thing she did led to, when that needs a word. */
  let said: Line | null = back ? { text: "Her er brettet du holdt på med." } : null;
  let last = 0, timer = 0;

  el.innerHTML = `<div class="ps" data-n="${n}">
    ${plates((c) => `<button class="ps-sq" type="button" data-sp-nav data-ps-cell="${c}" tabindex="-1"></button>`)}
    <div class="ps-side">
      <div class="ps-rules" aria-hidden="true">${(["raden", "kolonnen", "boksen"] as const).map((k) => figure(f, k)).join("")}</div>
      <p class="ps-say" aria-live="polite"><i class="ps-sign" aria-hidden="true"></i><span></span></p>
      <div class="ps-help"></div>
    </div>
    <div class="ps-tray" role="group" aria-label="Perlene">${Array.from({ length: n }, (_, i) => `<button class="ps-pick" type="button" data-sp-nav data-ps-bead="${i + 1}">${loose(i + 1)}<small></small></button>`).join("")}</div>
    <div class="ps-tools">
      <button class="ps-tool" type="button" data-sp-nav data-ps-do="bort"><span class="ps-peg" aria-hidden="true"></span><span>Ta bort</span><kbd>⌫</kbd></button>
      <button class="ps-tool" type="button" data-sp-nav data-ps-do="angre"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 4.5 4 9l4.5 4.5M4.5 9h9.2a5.3 5.3 0 0 1 0 10.6H9"/></svg><span>Angre</span><kbd>Z</kbd></button>
    </div></div>`;
  const squares = Array.from({ length: n * n }, (_, c) => el.querySelector<HTMLButtonElement>(`[data-ps-cell="${c}"]`)!);
  const picks = Array.from(el.querySelectorAll<HTMLButtonElement>("[data-ps-bead]")), say = el.querySelector<HTMLElement>(".ps-say")!, helpBox = el.querySelector<HTMLElement>(".ps-help")!;
  const shown: string[] = [];

  function show(): void {
    const mine = beads[at], hit = clash(f, beads, at), like = hit.kinds.length ? 0 : hand || (chosen ? mine : 0), step = help?.why ? help.step : null;
    const empty = beads.filter((v) => !v).length;
    squares.forEach((s, c) => {
      const v = beads[c], is = clash(f, beads, c).kinds.length > 0, asked = help?.cell === c;
      // Only what changed is drawn again: a bead that lies there does not land once more.
      const html = v ? `${given[c] ? fast(v) : loose(v, c === last - 1 ? " is-new" : "")}${is && !given[c] ? `<i class="ps-sign">!</i>` : asked ? `<i class="ps-sign">?</i>` : ""}` : `<span class="ps-peg">${asked ? "?" : ""}</span>`;
      if (shown[c] !== html) s.innerHTML = shown[c] = html;
      s.className = `ps-sq${given[c] ? " is-fast" : ""}${is ? " is-clash" : ""}${chosen && c === at ? " is-chosen" : ""}${chosen && f.peers[at].includes(c) ? " is-line" : ""}${like && v === like && c !== at ? " is-like" : ""}${asked ? " is-asked" : ""}${step?.unit?.cells.includes(c) ? " is-unit" : ""}${step?.because.includes(c) ? " is-because" : ""}`;
      s.setAttribute("aria-label", `Rad ${Math.floor(c / n) + 1}, kolonne ${(c % n) + 1}: ${v ? `${v}, ${colour(v)} perle${given[c] ? ", ligger fast" : ""}` : "tom"}`);
      s.tabIndex = c === at ? 0 : -1;
    });
    picks.forEach((p, i) => {
      const there = beads.flatMap((v, c) => (v === i + 1 ? [c] : [])), left = Math.max(0, n - there.length), done = !left && !there.some((c) => clash(f, beads, c).kinds.length);
      p.classList.toggle("is-held", hand === i + 1);
      p.classList.toggle("is-spent", done);
      p.querySelector("small")!.textContent = done ? "ferdig" : `${left} igjen`;
      p.setAttribute("aria-label", `${i + 1}, ${colour(i + 1)} perle${hand === i + 1 ? ", i hånda" : ""}`);
    });
    const line: Line = asking ? { text: "Vil du se hele svaret? Da er dette brettet ferdig." }
      : said ?? helpLine() ?? (hand ? { text: `Du har en ${colour(hand)} perle i hånda. Trykk der den skal ligge.` }
      : chosen && !given[at] && hit.kinds.length ? { text: clashLine(mine, hit.kinds), sign: "!" }
      : !empty ? { text: "Brettet er fullt, men noe stemmer ikke. Se på perlene med utropstegn.", sign: "!" }
      : empty === given.filter((v) => !v).length ? { text: "Velg en rute, og så en perle. Du kan også ta perla først." }
      : { text: `${perler(empty)} igjen.` });
    say.querySelector("span")!.textContent = line.text;
    say.querySelector("i")!.textContent = line.sign ?? "";
    for (const r of Array.from(el.querySelectorAll<HTMLElement>("[data-ps-rule]"))) r.classList.toggle("is-on", line.sign === "!" ? hit.kinds.includes(r.dataset.psRule as Kind) : step?.unit?.kind === r.dataset.psRule);
    const buttons = asking
      ? `<button class="sp-go" type="button" data-sp-nav data-ps-do="nei">Nei, jeg prøver mer</button><button class="sp-go sp-go--quiet" type="button" data-sp-nav data-ps-do="ja">Ja, vis svaret</button>`
      : `<button class="sp-go" type="button" data-sp-nav data-ps-do="hvor">${help && !help.why && help.step ? "Hvorfor?" : "Vis meg hvor"} <kbd>V</kbd></button><button class="ps-quiet" type="button" data-sp-nav data-ps-do="svaret">Vis svaret</button>`;
    if (helpBox.dataset.has !== String(asking)) { helpBox.innerHTML = buttons; helpBox.dataset.has = String(asking); }
    else if (!asking) helpBox.querySelector("button")!.firstChild!.textContent = `${help && !help.why && help.step ? "Hvorfor?" : "Vis meg hvor"} `;
  }

  /** Puts a bead in a square, or takes the one there away (0). */
  function put(c: number, v: number): void {
    said = null;
    at = c;
    if (given[c]) { said = { text: "Denne perla ligger fast. Den er med fra starten." }; return show(); }
    if (beads[c] === v) return show();
    undo.push({ cell: c, was: beads[c] });
    lay(c, v);
  }
  function lay(c: number, v: number): void {
    beads[c] = v;
    at = c;
    last = v ? c + 1 : 0;
    help = null;
    const { kinds } = clash(f, beads, c);
    if (kinds.length) said = { text: clashLine(v, kinds), sign: "!" };
    const done = beads.every((x, i) => x === answer[i]);
    if (level > 1) keep(level, !done && beads.some((x, i) => x !== given[i]) ? { seed: seeds.get(level)!, answer: q.answer, beads: beads.join("") } : null);
    show();
    // The last bead is seen to land before the board is ironed.
    if (done) { over = true; timer = window.setTimeout(() => handIn(q.answer), 420); }
  }
  function handIn(text: string): void {
    keep(level, null);
    h.answer(text);
  }
  function takeBack(): void {
    const u = undo.pop();
    said = null;
    if (!u) { said = { text: "Det er ingenting å angre." }; return show(); }
    lay(u.cell, u.was);
  }
  function takeAway(): void {
    if (!beads[at]) { said = { text: "Velg en perle du har lagt, så kan du ta den bort." }; return show(); }
    put(at, 0);
  }

  /** First where, then why (note 30 §6.5). A bead that lies wrong comes before anything new. */
  function where(): void {
    said = null;
    if (help && !help.why && help.step) { help.why = true; return; }
    const wrong = beads.map((v, c) => (v && v !== answer[c] ? c : -1)).filter((c) => c >= 0);
    const step = wrong.length ? null : nextStep(f, beads, at), cell = wrong.length ? (wrong.includes(at) ? at : wrong[0]) : step!.cell;
    help = { cell, step, why: false };
    at = cell;
    chosen = !hand;
  }
  const helpLine = (): Line | null => help && { sign: "?", text: help.why ? whyLine(help.step!) : help.step ? "Se på ruta med spørsmålstegnet. Den kan du løse nå." : "Perla med spørsmålstegnet ligger feil. Prøv en annen der." };

  const light = (e: HTMLElement | undefined) => e?.focus({ preventScroll: true });
  /** The square she tapped, or pressed Enter on. */
  function square(c: number, again: boolean): void {
    if (hand) return put(c, beads[c] === hand && !given[c] ? 0 : hand);
    // The chosen one tapped again: let go, so the next bead she taps is taken in the hand.
    chosen = !again;
    at = c;
    said = given[c] && chosen ? { text: "Denne perla ligger fast. Den er med fra starten." } : null;
    show();
  }
  function bead(v: number): void {
    said = null;
    if (chosen && !hand && !given[at]) { put(at, v); light(squares[at]); return; }
    hand = hand === v ? 0 : v;
    chosen = false;
    show();
  }
  function act(what: string): void {
    said = null;
    if (what === "bort") { takeAway(); light(squares[at]); }
    else if (what === "angre") { takeBack(); light(squares[at]); }
    else if (what === "hvor") {
      const on = document.activeElement as HTMLElement | null;
      where();
      show();
      // With V from the board the light goes to the square; on the button it stays, for «Hvorfor?».
      if (on?.dataset.psDo !== "hvor") light(squares[at]);
    }
    else if (what === "svaret") { asking = true; show(); light(helpBox.querySelector("button")!); }
    else if (what === "nei") { asking = false; show(); light(squares[at]); }
    else if (what === "ja") { over = true; handIn(beads.join("")); }
  }

  // ── finger and trackpad ───────────────────────────────────────────
  /** Was the square already the chosen one before this tap? The tap moves the light first. */
  let was = -1, tapped: { on: HTMLElement; at: number } | null = null;
  el.addEventListener("pointerdown", () => { was = chosen ? at : -1; });
  el.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-ps-cell],[data-ps-bead],[data-ps-do]");
    if (!t || over) return;
    // Two taps where she meant one: the second would let go of the square, or take the bead away again.
    const twice = !t.dataset.psDo && tapped?.on === t && e.timeStamp - tapped.at < 450;
    tapped = { on: t, at: e.timeStamp };
    if (twice) return;
    if (!t.dataset.psDo) asking = false;
    if (t.dataset.psCell) { const c = Number(t.dataset.psCell); light(t); square(c, was === c); }
    else if (t.dataset.psBead) bead(Number(t.dataset.psBead));
    else act(t.dataset.psDo!);
    was = -1;
  });
  // The arrows came to a square from the beads or the buttons (the room moved the light): that is where she is now.
  el.addEventListener("focusin", (e) => {
    const c = (e.target as HTMLElement).dataset.psCell;
    if (c === undefined || Number(c) === at) return;
    at = Number(c);
    if (was < 0 && !hand) chosen = true;
    said = null;
    show();
  });
  // A tap on the paper takes the light from everything: it goes back to her square.
  el.addEventListener("focusout", (e) => {
    if (e.relatedTarget) return;
    requestAnimationFrame(() => { if (el.isConnected && !over && document.activeElement === document.body) light(squares[at]); });
  });

  // ── keys ──────────────────────────────────────────────────────────
  function key(e: KeyboardEvent): boolean {
    if (over) return true;
    if (e.altKey || e.metaKey || (e.ctrlKey && e.key.toLowerCase() !== "z")) return false;
    const on = document.activeElement as HTMLElement | null, here = on?.dataset.psCell !== undefined, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (asking) {
      const [no, yes] = Array.from(helpBox.querySelectorAll<HTMLButtonElement>("button"));
      if (k === "Escape" || k === "Backspace") act("nei");
      else if (k.startsWith("Arrow")) light(on === no ? yes : no);
      // Enter presses the button the light is on.
      else if (k === "Enter" && (on === no || on === yes)) return false;
      return true;
    }
    if (/^\d$/.test(k)) {
      const v = Number(k);
      if (v < 1 || v > n) { said = { text: `Her er det bare perler fra 1 til ${n}.` }; show(); } else { if (!hand) chosen = true; put(at, v); light(squares[at]); }
      return true;
    }
    if (k === "Backspace" || k === "Delete") { if (!hand) chosen = true; act("bort"); return true; }
    if (k === "z") { act("angre"); return true; }
    if (k === "v") { act("hvor"); return true; }
    if (k === "Escape") {
      if (hand) { hand = 0; said = null; show(); light(squares[at]); return true; }
      if (help) { help = null; said = null; show(); light(squares[at]); return true; }
      return false;
    }
    if (k === "Enter" && here) {
      if (hand || given[at]) square(at, false);
      // No bead yet: down to the beads, and Enter there lays it here.
      else { chosen = true; said = null; show(); light(picks[(beads[at] || 1) - 1]); }
      return true;
    }
    const step = ({ ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] } as Record<string, [number, number]>)[k];
    if (step && here) {
      const y = Math.floor(at / n) + step[0], x = (at % n) + step[1];
      // Over the edge: the room finds what lies that way.
      if (y < 0 || x < 0 || y >= n || x >= n) return false;
      light(squares[y * n + x]);
      return true;
    }
    // From the beads and up: back to her square, not to the one that happens to be above.
    if (k === "ArrowUp" && on?.dataset.psBead) { light(squares[at]); return true; }
    return false;
  }

  show();
  light(squares[at]);
  return { key, close() { clearTimeout(timer); } };

  // ── afterwards ────────────────────────────────────────────────────
  function finished(): void {
    const { ok, given: text } = h.answered!, hers = Array.from(text, Number);
    // The iron starts in one corner and goes down over the board: a calm wave, once.
    const wave = (c: number) => ` style="--d:${(Math.floor(c / n) + (c % n)) * 95}ms"`;
    const right = hers.filter((v, c) => !given[c] && v === answer[c]).length, wrong = hers.filter((v, c) => v && v !== answer[c]).length;
    const inside = (c: number) => {
      const v = answer[c], mine = hers[c];
      const what = given[c] ? "" : ok || mine === v ? ", din" : mine ? `, du hadde lagt ${colour(mine)}` : "";
      const html = given[c] ? fast(v) : ok ? `${loose(v)}${fast(v, " is-ironed")}` : mine === v ? `${loose(v)}<i class="ps-mine" aria-hidden="true"></i>` : `${loose(v, " is-told")}${mine ? `<span class="ps-was">${fast(mine)}</span>` : ""}`;
      return `<span class="ps-sq${given[c] ? " is-fast" : ""}${!ok && !given[c] && mine === v ? " is-mine" : ""}" role="img" aria-label="Rad ${Math.floor(c / n) + 1}, kolonne ${(c % n) + 1}: ${v}, ${colour(v)} perle${what}"${wave(c)}>${html}</span>`;
    };
    el.innerHTML = `<div class="ps is-over${ok ? " is-done" : ""}" data-n="${n}">${plates(inside)}<div class="ps-side">${ok
      ? `<p class="ps-end">Alle perlene er på plass.</p><p class="ps-after">Nå er de strøket med strykejern, så brettet holder sammen.</p>`
      : `<p class="ps-end">Her er hele svaret.</p>
        ${right ? `<p class="ps-key"><span class="ps-sq is-mine">${loose(answer.find((v, c) => !given[c] && hers[c] === v)!)}<i class="ps-mine"></i></span><span>${right === 1 ? "Denne la du" : `Du la ${perler(right)} riktig`}${right === 1 ? " riktig." : ". De har en hake."}</span></p>` : ""}
        ${wrong ? `<p class="ps-key"><span class="ps-sq">${(() => { const c = hers.findIndex((v, i) => v && v !== answer[i]); return `${loose(answer[c], " is-told")}<span class="ps-was">${fast(hers[c])}</span>`; })()}</span><span>${wrong === 1 ? "1 perle lå feil. Den lille er din." : `${wrong} perler lå feil. De små er dine.`}</span></p>` : ""}`}</div></div>`;
  }
}
