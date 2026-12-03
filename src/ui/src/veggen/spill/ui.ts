/**
 * Øv og lek: the games on her wall (plan §8), drawn and driven. The engine and the questions are
 * pure (engine.ts, games.ts); this is the room they are played in.
 *
 * She picks the game and the level herself (2.–7. trinn, remembered per game). A round is ten
 * questions. A right answer moves on with a small tick; a wrong one shows the right answer,
 * kindly, and waits for her. Nothing is lost for a wrong answer — the stars only ever go up.
 * The round is sent to the server for her stars and the parent's week (store/practice.ts).
 *
 * Keys: arrows move · Enter chooses or answers · 1–4 pick a choice · Backspace undoes in an
 * order question · Esc goes back. The trackpad works for all of it.
 */
import { check, roundLine, roundQuestions, starsFor, type Game, type Question } from "./engine.ts";
import { GAMES, SUBJECT_NAME } from "./games.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const LEVEL_KEY = "veggen.spill.level.";

type Screen =
  | { at: "hub" }
  | { at: "levels"; game: Game }
  | { at: "play"; game: Game; level: number; seed: number; qs: Question[]; i: number; right: number; started: number; picked: string[]; answered: null | { ok: boolean } }
  | { at: "done"; game: Game; level: number; right: number; asked: number; seconds: number; stars: number };

export interface SpillHost {
  root: HTMLElement;
  stars: () => Record<string, number>;
  /** Report a finished round; resolves to her stars afterwards. */
  report: (r: { game: string; subject: string; level: number; right: number; asked: number; seconds: number }) => Promise<Record<string, number> | null>;
  close: () => void;
  /** Les opp: have the question read aloud. The server makes it again from these; no words are sent. */
  say?: (q: { game: string; level: number; seed: number; i: number }) => void;
  /** Moves focus the way the wall does: to the nearest control that way. */
  nearest: (dir: "left" | "right" | "up" | "down", scope: ParentNode, from: HTMLElement) => HTMLElement | null;
}

let host: SpillHost | null = null;
let screen: Screen = { at: "hub" };
let lastGame: string | null = null;

const starRow = (n: number) => `<span class="sp-stars" aria-label="${n} av 3 stjerner">${[0, 1, 2].map((i) => `<i${i < n ? " class=on" : ""}></i>`).join("")}</span>`;
const levelOf = (g: Game) => {
  try { const v = Number(localStorage.getItem(LEVEL_KEY + g.id)); return g.levels.includes(v) ? v : g.levels[0]; } catch { return g.levels[0]; }
};

export function openSpill(h: SpillHost): void {
  host = h;
  screen = { at: "hub" };
  draw();
}

export function closeSpill(): void {
  host = null;
}

/**
 * Her stars came from the server, or changed, while a screen that shows them is up: draw them,
 * and leave her on the card she was on. Never in a round, where a redraw would empty her answer.
 */
export function spillStarsChanged(): void {
  if (!host || (screen.at !== "hub" && screen.at !== "levels")) return;
  const on = (document.activeElement as HTMLElement | null)?.dataset;
  const where = on?.spGame ? `[data-sp-game="${CSS.escape(on.spGame)}"]` : on?.spLevel ? `[data-sp-level="${CSS.escape(on.spLevel)}"]` : null;
  draw();
  if (where) host.root.querySelector<HTMLElement>(where)?.focus();
}

function seed(): number { return (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0; }

function start(game: Game, level: number): void {
  try { localStorage.setItem(LEVEL_KEY + game.id, String(level)); } catch { /* remembered for this visit */ }
  // Ten questions, none the same as the one before it, from one seed (engine.ts).
  const sd = seed();
  const qs = roundQuestions(game, level, sd);
  screen = { at: "play", game, level, seed: sd, qs, i: 0, right: 0, started: Date.now(), picked: [], answered: null };
  draw();
}

function answer(given: string | number | string[]): void {
  if (screen.at !== "play" || screen.answered) return;
  const q = screen.qs[screen.i];
  const ok = check(q, given);
  if (ok) screen.right++;
  screen.answered = { ok };
  draw();
  if (ok) setTimeout(() => { if (screen.at === "play" && screen.answered?.ok) next(); }, 750);
}

function next(): void {
  if (screen.at !== "play") return;
  if (screen.i + 1 < screen.qs.length) {
    screen = { ...screen, i: screen.i + 1, picked: [], answered: null };
    draw();
    return;
  }
  const s = screen;
  const seconds = Math.round((Date.now() - s.started) / 1000);
  screen = { at: "done", game: s.game, level: s.level, right: s.right, asked: s.qs.length, seconds, stars: starsFor(s.right, s.qs.length) };
  draw();
  void host?.report({ game: s.game.id, subject: s.game.subject, level: s.level, right: s.right, asked: s.qs.length, seconds });
}

// ── drawing ─────────────────────────────────────────────────────────
function draw(): void {
  if (!host) return;
  const root = host.root;
  const stars = host.stars();
  let html = "";
  if (screen.at === "hub") {
    const subjects = [...new Set(GAMES.map((g) => g.subject))];
    html = `<header class="sp-head"><h2 class="sp-h">Øv og lek</h2><p class="sp-sub">Velg et spill. Du bestemmer selv hvilket trinn.</p></header>
      <div class="sp-hub">${subjects.map((sub) => `<section class="sp-subject sp-subject--${sub}">
        <h3 class="sp-subject__h">${esc(SUBJECT_NAME[sub])}</h3>
        <div class="sp-cards">${GAMES.filter((g) => g.subject === sub).map((g) => {
          const best = Math.max(0, ...g.levels.map((l) => stars[`${g.id}:${l}`] ?? 0));
          return `<button class="sp-card" type="button" data-sp-nav data-sp-game="${g.id}"${g.id === lastGame ? " data-sp-first" : ""}>
            <b>${esc(g.name)}</b><small>${esc(g.about)}</small>${best ? starRow(best) : ""}</button>`;
        }).join("")}</div></section>`).join("")}</div>`;
  } else if (screen.at === "levels") {
    const g = screen.game, cur = levelOf(g);
    html = `<header class="sp-head"><p class="sp-kicker">${esc(SUBJECT_NAME[g.subject])}</p><h2 class="sp-h">${esc(g.name)}</h2><p class="sp-sub">${esc(g.about)}</p></header>
      <p class="sp-ask">Velg trinnet du vil øve på.</p>
      <div class="sp-levels">${g.levels.map((l) => `<button class="sp-level" type="button" data-sp-nav data-sp-level="${l}"${l === cur ? " data-sp-first" : ""}>
        <b>${l}.</b><small>trinn</small>${starRow(stars[`${g.id}:${l}`] ?? 0)}</button>`).join("")}</div>`;
  } else if (screen.at === "play") {
    const sc = screen;
    const q = sc.qs[sc.i];
    const a = screen.answered;
    const shown = (q.kind === "type" ? q.answer : q.kind === "choose" ? q.choices[q.answer] : q.answer.join(" ").replace(/\u200b/g, ""));
    html = `<header class="sp-head sp-head--play"><p class="sp-kicker">${esc(sc.game.name)} · ${sc.level}. trinn</p>
        <div class="sp-progress" aria-label="Spørsmål ${sc.i + 1} av ${sc.qs.length}">${sc.qs.map((_, k) => `<i class="${k < sc.i ? "done" : k === sc.i ? "now" : ""}"></i>`).join("")}</div></header>
      <div class="sp-q${a ? (a.ok ? " is-right" : " is-wrong") : ""}">
        ${q.visual ? `<div class="sp-visual">${q.visual}</div>` : ""}
        <p class="sp-prompt">${esc(q.prompt)}</p>
        ${host.say ? `<button class="sp-say" type="button" data-sp-nav data-sp-say aria-label="Les opp spørsmålet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5h3.2L11 5.6v12.8l-4.8-3.9H3zM14.2 8.4a5 5 0 0 1 0 7.2l-1.4-1.4a3 3 0 0 0 0-4.4zM17 5.6a9 9 0 0 1 0 12.8l-1.4-1.4a7 7 0 0 0 0-10z"/></svg>Les opp<kbd>${q.kind === "type" ? "↑" : "O"}</kbd></button>` : ""}
        ${q.kind === "type" ? `<form class="sp-type" data-sp-form><input class="sp-input" id="sp-input" autocomplete="off" spellcheck="false" inputmode="${/^-?[\d.,]+$/.test(q.answer) ? "decimal" : "text"}"${a ? " disabled" : ""} aria-label="Svar">${q.unit ? `<span class="sp-unit">${esc(q.unit)}</span>` : ""}<button class="sp-go" type="submit"${a ? " disabled" : ""}>Svar</button></form>` : ""}
        ${q.kind === "choose" ? `<div class="sp-choices">${q.choices.map((c, k) => `<button class="sp-choice${a && k === q.answer ? " is-answer" : ""}" type="button" data-sp-nav data-sp-choice="${k}"${k === 0 ? " data-sp-first" : ""}${a ? " disabled" : ""}><kbd>${k + 1}</kbd>${esc(c)}</button>`).join("")}</div>` : ""}
        ${q.kind === "order" ? `<div class="sp-order"><div class="sp-picked" aria-live="polite">${sc.picked.map((p) => `<span>${esc(p.replace(/\u200b/g, ""))}</span>`).join("") || `<span class="sp-picked__empty">Trykk i riktig rekkefølge</span>`}</div>
          <div class="sp-items">${q.items.map((it, k) => `<button class="sp-item" type="button" data-sp-nav data-sp-item="${k}"${k === 0 ? " data-sp-first" : ""}${sc.picked.includes(it) || a ? " disabled" : ""}><kbd>${k + 1}</kbd>${esc(it.replace(/\u200b/g, ""))}</button>`).join("")}</div></div>` : ""}
        ${q.hint && !a ? `<p class="sp-hint">${esc(q.hint)}</p>` : ""}
        ${a ? (a.ok ? `<p class="sp-said sp-said--right">Riktig!</p>` : `<div class="sp-said sp-said--wrong"><p>Riktig svar er <b>${esc(shown)}</b>${q.kind === "type" && q.unit ? ` ${esc(q.unit)}` : ""}.</p>
          <button class="sp-go" type="button" data-sp-nav data-sp-next data-sp-first>Neste <kbd>Enter</kbd></button></div>`) : ""}
      </div>`;
  } else {
    const s = screen;
    const words = s.stars === 3 ? "Alle riktige!" : s.stars === 2 ? "Så bra!" : s.stars === 1 ? "Godt øvd!" : "Du øvde. Prøv igjen når du vil.";
    html = `<div class="sp-done">${starRow(s.stars)}<h2 class="sp-h">${esc(words)}</h2>
      <p class="sp-sub">${esc(roundLine(s.right, s.asked, s.seconds))}</p>
      <div class="sp-done__btns">
        <button class="sp-go" type="button" data-sp-nav data-sp-again data-sp-first>Spill igjen</button>
        <button class="sp-go sp-go--quiet" type="button" data-sp-nav data-sp-levels>Bytt trinn</button>
        <button class="sp-go sp-go--quiet" type="button" data-sp-nav data-sp-hub>Andre spill</button>
      </div></div>`;
  }
  // The room is made once and kept; only what is in it changes, so it never fades in again.
  let room = root.querySelector<HTMLElement>(".sp");
  if (!room) {
    root.innerHTML = `<div class="sp" role="dialog" aria-modal="true" aria-label="Øv og lek"></div>`;
    room = root.querySelector<HTMLElement>(".sp")!;
  }
  room.innerHTML = `<button class="sp-x" type="button" data-sp-back aria-label="${screen.at === "hub" ? "Lukk" : "Tilbake"}">${screen.at === "hub" ? "Lukk" : "Tilbake"}<kbd>Esc</kbd></button>
      ${html}`;
  const input = root.querySelector<HTMLInputElement>("#sp-input");
  if (input && !input.disabled) input.focus();
  else root.querySelector<HTMLElement>("[data-sp-first]:not([disabled])")?.focus() ?? root.querySelector<HTMLElement>("[data-sp-nav]:not([disabled])")?.focus();
}

// ── input ───────────────────────────────────────────────────────────
export function spillClick(e: MouseEvent): boolean {
  if (!host) return false;
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-sp-game],[data-sp-level],[data-sp-choice],[data-sp-item],[data-sp-next],[data-sp-again],[data-sp-levels],[data-sp-hub],[data-sp-back],[data-sp-say]");
  if (!t) return true;
  if (t.dataset.spSay !== undefined) { spillSay(); return true; }
  if (t.dataset.spBack !== undefined) { back(); return true; }
  if (t.dataset.spGame) { const g = GAMES.find((x) => x.id === t.dataset.spGame)!; lastGame = g.id; screen = { at: "levels", game: g }; draw(); return true; }
  if (t.dataset.spLevel && screen.at === "levels") { start(screen.game, Number(t.dataset.spLevel)); return true; }
  if (t.dataset.spChoice) { answer(Number(t.dataset.spChoice)); return true; }
  if (t.dataset.spItem && screen.at === "play") { pickItem(Number(t.dataset.spItem)); return true; }
  if (t.dataset.spNext !== undefined) { next(); return true; }
  if (t.dataset.spAgain !== undefined && screen.at === "done") { start(screen.game, screen.level); return true; }
  if (t.dataset.spLevels !== undefined && screen.at === "done") { screen = { at: "levels", game: screen.game }; draw(); return true; }
  if (t.dataset.spHub !== undefined) { screen = { at: "hub" }; draw(); return true; }
  return true;
}

export function spillSubmit(e: Event): void {
  e.preventDefault();
  const input = host?.root.querySelector<HTMLInputElement>("#sp-input");
  if (input && input.value.trim()) answer(input.value);
}

/** O, or the Les opp button: the question that is up, read aloud. Nothing outside a round. */
export function spillSay(): void {
  if (screen.at !== "play" || !host?.say) return;
  host.say({ game: screen.game.id, level: screen.level, seed: screen.seed, i: screen.i });
}

function pickItem(k: number): void {
  if (screen.at !== "play" || screen.answered) return;
  const q = screen.qs[screen.i];
  if (q.kind !== "order") return;
  const it = q.items[k];
  if (it === undefined || screen.picked.includes(it)) return;
  screen.picked = [...screen.picked, it];
  if (screen.picked.length === q.items.length) answer(screen.picked);
  else draw();
}

function back(): void {
  if (screen.at === "hub") { host?.close(); return; }
  if (screen.at === "levels" || screen.at === "done") { screen = { at: "hub" }; draw(); return; }
  // Leaving in the middle of a round: back to the levels, nothing recorded.
  screen = { at: "levels", game: screen.game };
  draw();
}

/** The keys while the games are open. Returns nothing; the wall's own keys are not reached. */
export function spillKey(e: KeyboardEvent): void {
  if (!host) return;
  const root = host.root;
  const act = document.activeElement as HTMLElement | null;
  if (e.key === "Escape") { e.preventDefault(); back(); return; }
  if (screen.at === "play") {
    const q = screen.qs[screen.i];
    // The right answer stays until she presses Enter anew: the Enter still held from answering is not that.
    if (screen.answered && !screen.answered.ok && e.key === "Enter") { e.preventDefault(); if (!e.repeat) next(); return; }
    // Typing: Enter submits the form. ↑ steps up to Les opp, since O is a letter here.
    if (act?.id === "sp-input") {
      if (e.key === "ArrowUp") { e.preventDefault(); root.querySelector<HTMLElement>("[data-sp-say]")?.focus(); }
      return;
    }
    if (act?.dataset.spSay !== undefined && e.key === "ArrowDown" && q.kind === "type") { e.preventDefault(); root.querySelector<HTMLElement>("#sp-input")?.focus(); return; }
    if ((e.key === "o" || e.key === "O") && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); spillSay(); return; }
    if (!screen.answered && /^[1-9]$/.test(e.key)) {
      const k = Number(e.key) - 1;
      if (q.kind === "choose" && k < q.choices.length) { e.preventDefault(); answer(k); return; }
      if (q.kind === "order") { e.preventDefault(); pickItem(k); return; }
    }
    if (q.kind === "order" && e.key === "Backspace" && !screen.answered) { e.preventDefault(); screen.picked = screen.picked.slice(0, -1); draw(); return; }
  }
  const dirs: Record<string, "left" | "right" | "up" | "down"> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
  const d = dirs[e.key];
  if (d) {
    e.preventDefault();
    const scope = root.querySelector<HTMLElement>(".sp")!;
    if (!act || !scope.contains(act) || act.dataset.spNav === undefined) { scope.querySelector<HTMLElement>("[data-sp-nav]:not([disabled])")?.focus(); return; }
    const n = host.nearest(d, scope, act);
    if (n && !(n as HTMLButtonElement).disabled) n.focus();
  }
}

export const spillOpen = () => host !== null;
