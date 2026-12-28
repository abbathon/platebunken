/**
 * Øv og lek: the games on her wall (plan §8), drawn and driven. The engine and the questions are
 * pure (engine.ts, games.ts, round.ts); this is the room they are played in.
 *
 * She picks the game and the level herself (2.–7. trinn, remembered per game). One level says
 * "Passer nå" and has the light the first time; it is advice and nothing more. A round is ten
 * questions. A right answer shows the finished fact and moves on; a wrong one shows hers beside
 * the right one and waits for her. What she missed comes once more at the end of the round,
 * uncounted, and among the questions of another day. Nothing is lost for a wrong answer: the
 * stars only ever go up, and what they mean is one rule (store/stars.ts). The round is sent to the
 * server for her stars and the parent's week (store/practice.ts).
 *
 * "Neste" is what comes first when something is over: the next question, her stars after the last one, and there the
 * next round. Her stars say why: what each of the three takes, how this round was, and what is missing (stars.ts, ladder).
 *
 * "Ukas øving" is at the top while there is a week a parent has confirmed (ukas.ts), and is
 * otherwise not there.
 *
 * Keys: arrows move · Enter chooses or answers · 1–4 pick a choice · Backspace undoes in an
 * order question · H (↓ where she writes) shows the hint, where there is one · Esc goes back. The
 * trackpad and a finger work for all of it: a tap on what she has set in an order question takes it back.
 */
import { check, roomScale, roundLine, rungStars, sizeOf, type Board, type Game } from "./engine.ts";
import { GAMES, SUBJECT_NAME } from "./games.ts";
import { NYE } from "./nye.ts";
import { fact, factText } from "./fact.ts";
import { buildRound, onceMore, ukensNeste, type Asked } from "./round.ts";
import { weekGames } from "./ukas.ts";
import { ukebilde } from "./ukebilder.ts";
import { after, counts, ladder, NONE, STAR_NAME, startLevel, type Standing } from "../../../../store/stars.ts";
import type { Practice, SpillRound } from "../api.ts";
import { lightLive, shownFor } from "./digital.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const LEVEL_KEY = "veggen.spill.level.";

type Screen =
  | { at: "hub" }
  | { at: "levels"; game: Game }
  /** A making room (Game.room): it has the whole page, and no rounds. */
  | { at: "room"; game: Game }
  | Play
  | { at: "done"; game: Game; level: number; right: number; asked: number; /** Her stars before the round. */ had: number; drawn: string };

interface Play {
  at: "play"; game: Game; level: number;
  /** What is being asked: the round, and after it what she missed (`second`), once more. */
  qs: Asked[]; i: number; second: boolean;
  /** Of the round's own questions; the second time is not counted. */
  asked: number; right: number; missed: Asked[]; known: string[];
  /** Seconds of practice, a minute at most for each question, and when this one was shown. */
  spent: number; since: number;
  picked: string[];
  /** A word is shown and not yet hidden (se, skjul, skriv). */
  looking: boolean;
  /** She has asked for the hint (Question.help). */
  helped: boolean;
  answered: null | { ok: boolean; given: string | number | string[] };
}

export interface SpillHost {
  root: HTMLElement;
  /** Her stars, what fits her, what comes back, and the week (server: store/practice.ts, store/ukas.ts). */
  practice: () => Practice;
  /** A finished round, and where she stands after it by the same rule the server uses. */
  report: (r: SpillRound, now: Standing) => void;
  /** The minutes of a round she left. */
  left: (r: { game: string; subject: string; level: number; seconds: number }) => void;
  close: () => void;
  /** Moves focus the way the wall does: to the nearest control that way. */
  nearest: (dir: "left" | "right" | "up" | "down", scope: ParentNode, from: HTMLElement) => HTMLElement | null;
}

let host: SpillHost | null = null;
let screen: Screen = { at: "hub" };
let lastGame: string | null = null;
/** The drawing she is working on (Game.board or Game.room), while there is one. */
let board: Board | null = null;
/** What was drawn last: a new place fades in, the same one drawn anew does not. */
let drawnAt: string | null = null;

/** The games she has: those that are always there, and the new ones a parent has turned on. */
const games = (): Game[] => { const on = host?.practice().on ?? []; return [...GAMES, ...NYE.filter((g) => on.includes(g.id))]; };
/** "3. trinn", or "Nivå 3" where the levels are the game's own steps. */
const levelName = (g: Game, level: number) => (g.steps ? `Nivå ${level}` : `${level}. trinn`);

const starRow = (n: number) => `<span class="sp-stars" aria-label="${n} av 3 stjerner">${[0, 1, 2].map((i) => `<i${i < n ? " class=on" : ""}></i>`).join("")}</span>`;
/** The level that fits her now, among those the game has. Before her rounds say: norsk 3., the others 2. */
const fits = (g: Game) => Math.min(g.levels.at(-1)!, Math.max(g.levels[0], host?.practice().fits[g.id] ?? startLevel(g.subject)));
/** Where the light is: what she chose last, else what fits. */
const levelOf = (g: Game) => {
  const first = g.steps ? g.levels[0] : fits(g);
  try { const v = Number(localStorage.getItem(LEVEL_KEY + g.id)); return g.levels.includes(v) ? v : first; } catch { return first; }
};
const standingAt = (g: Game, level: number): Standing => {
  const p = host!.practice(), k = `${g.id}:${level}`;
  return { stars: p.stars[k] ?? 0, nine: p.nine[k] ?? null };
};
/** Her most stars in a game, and the highest level that has them: a card says which trinn its stars are from. */
function bestOf(g: Game): { stars: number; level: number } {
  let best = { stars: 0, level: g.levels[0] };
  for (const level of g.levels) { const { stars } = standingAt(g, level); if (stars && stars >= best.stars) best = { stars, level }; }
  return best;
}
const theWeek = () => weekGames(host?.practice().ukas, host?.practice().on);
/** The games a parent has put on the week's shelf: they are hers anyway, and stand there this week instead of below. */
const shelfGames = () => { const ids = host?.practice().ukas?.games ?? []; return games().filter((g) => ids.includes(g.id)); };
const findGame = (id: string) => [...games(), ...theWeek()].find((g) => g.id === id);
/** Today where she is, "2026-12-24": the server says the same (store/practice.ts, day). */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export function openSpill(h: SpillHost): void {
  host = h;
  screen = { at: "hub" };
  draw();
  addEventListener("resize", fit);
}

export function closeSpill(): void {
  // Bedtime closes it in the middle of a round. What she has done counts as if she had pressed Esc: ten answered
  // is a finished round, and it was thrown away at "Vi tar disse en gang til" (2026-12-27).
  if (host && screen.at === "play") leave(screen, { at: "hub" });
  board?.close?.();
  board = null;
  drawnAt = null;
  host = null;
  removeEventListener("resize", fit);
}

function fit(): void {
  const room = host?.root.querySelector<HTMLElement>(".sp");
  if (room) room.style.zoom = roomScale(innerWidth, innerHeight).toFixed(3);
}

/**
 * Her stars or her week came from the server, or changed, while a screen that shows them is up:
 * draw them, and leave her on the card she was on. Never in a round, where a redraw would empty
 * her answer; at the end of one only when the server knew better.
 */
export function spillStarsChanged(): void {
  if (!host || screen.at === "play" || screen.at === "room") return;
  if (screen.at === "done") { if (screen.drawn !== JSON.stringify(standingAt(screen.game, screen.level))) draw(); return; }
  const on = (document.activeElement as HTMLElement | null)?.dataset;
  const where = on?.spGame ? `[data-sp-game="${CSS.escape(on.spGame)}"]` : on?.spLevel ? `[data-sp-level="${CSS.escape(on.spLevel)}"]` : null;
  draw();
  if (where) host.root.querySelector<HTMLElement>(where)?.focus();
}

function seed(): number { return (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0; }

function start(game: Game, level: number): void {
  if (!game.week) try { localStorage.setItem(LEVEL_KEY + game.id, String(level)); } catch { /* remembered for this visit */ }
  // Ten questions, none the same as the one before it, from one seed; up to three are from another day (round.ts).
  // Lesedetektiven picks its own seed: texts she did not just read.
  const first = seed();
  const { qs, gone } = buildRound(game, level, game.seed?.(level, first) ?? first, host?.practice().again[`${game.id}:${level}`]);
  screen = { at: "play", game, level, qs, i: 0, second: false, asked: qs.length, right: 0, missed: [], known: gone, spent: 0, since: Date.now(), picked: [], looking: looks(qs[0]), helped: false, answered: null };
  draw();
}

const looks = (a: Asked | undefined) => a?.q.kind === "type" && a.q.look !== undefined;

function answer(given: string | number | string[]): void {
  if (screen.at !== "play" || screen.answered) return;
  const a = screen.qs[screen.i], ok = check(a.q, given);
  // Only the first answer counts, and only the first time round.
  if (!screen.second) { if (ok) { screen.right++; screen.known.push(a.key); } else screen.missed.push(a); }
  screen.answered = { ok, given };
  draw();
  const here = screen;
  // A finished board stays until she has looked her fill.
  if (ok && a.q.kind !== "board") setTimeout(() => { if (screen === here) next(); }, RIGHT_MS);
}
/** How long a finished fact stands before the next question. */
const RIGHT_MS = 1100;

/**
 * A minute at most for each question: a round left open over dinner is not an hour of practice.
 * Three where there is a text to read first (Lesedetektiven), ten for a board.
 */
function count(s: Play): void {
  s.spent += Math.min(s.game.board ? 600 : s.game.round ? 180 : 60, Math.max(0, (Date.now() - s.since) / 1000));
  s.since = Date.now();
}

function next(): void {
  if (screen.at !== "play") return;
  count(screen);
  const to = (over: Partial<Play>) => { const s = { ...(screen as Play), picked: [], helped: false, answered: null, ...over }; screen = { ...s, looking: looks(s.qs[s.i]) }; draw(); };
  if (screen.i + 1 < screen.qs.length) return to({ i: screen.i + 1 });
  if (!screen.second && screen.missed.length && !screen.game.once) return to({ second: true, qs: onceMore(screen.missed, seed()), i: 0 });
  finish(screen);
}

/** The round's own questions are answered: it counts, also when she leaves before the second time round is over. */
function finish(s: Play): void { tally(s); draw(); }
function tally(s: Play, to: Screen | null = null): void {
  const { game, level, right, asked } = s, before = standingAt(game, level);
  const now = game.week ? NONE : after(before, { right, asked, day: today() });
  screen = to ?? { at: "done", game, level, right, asked, had: before.stars, drawn: "" };
  host?.report({
    game: game.id, subject: game.subject, level, right, asked, seconds: Math.round(s.spent), top: level === game.levels.at(-1),
    missed: s.missed.map(({ seed, i, key, q }) => ({ seed, i, key, text: factText(q).slice(0, 120) })), known: s.known,
  }, now);
}

// ── drawing ─────────────────────────────────────────────────────────
function draw(): void {
  if (!host) return;
  const root = host.root;
  let html = "";
  if (screen.at === "hub") {
    // What stands on the week's shelf does not stand below as well: two cards for one game is one too many.
    const week = theWeek(), shelf = shelfGames(), all = games().filter((g) => !shelf.includes(g)), nuts = all.filter((g) => g.group === "nøtter"), kropp = all.filter((g) => g.group === "kropp"), subjects = [...new Set(all.filter((g) => !g.group).map((g) => g.subject))], row = [...week, ...shelf], full = shelf.length > 0 || week.some((g) => g.room);
    const card = (g: Game, pic = "") => {
      const best = g.week || g.room ? { stars: 0, level: 0 } : bestOf(g);
      return `<button class="sp-card" type="button" data-sp-nav data-sp-game="${g.id}"${g.id === lastGame ? " data-sp-first" : ""}>
            ${pic}<b>${esc(g.name)}</b><small>${esc(g.about)}</small>${best.stars ? `<span class="sp-card__stars">${starRow(best.stars)}<span>${levelName(g, best.level)}</span></span>` : ""}</button>`;
    };
    // One or two puzzles stand under the shortest column; more than that have a column of their own.
    const own = nuts.length > 2, nutty = nuts.length ? `<section class="sp-subject sp-subject--nuts"><h3 class="sp-subject__h">Nøtter og koding</h3><div class="sp-cards">${nuts.map((g) => card(g)).join("")}</div></section>` : "";
    // What is for the body stands under the last subject, which is the shortest column.
    const kroppen = kropp.length ? `<section class="sp-subject sp-subject--kropp"><h3 class="sp-subject__h">Kropp</h3><div class="sp-cards">${kropp.map((g) => card(g)).join("")}</div></section>` : "";
    html = `<header class="sp-head"><h2 class="sp-h">Øv og lek</h2><p class="sp-sub">Velg et spill. Du bestemmer selv hvilket trinn.</p></header>
      ${row.length ? `<section class="sp-ukas" aria-label="${full ? "Ukas hylle" : "Ukas øving"}"><h3 class="sp-subject__h">${full ? "Ukas hylle" : "Ukas øving"} · uke ${host.practice().ukas!.week}</h3>
        <div class="sp-ukas__cards">${row.map((g) => card(g, ukebilde(g.id))).join("")}</div></section>` : ""}
      <div class="sp-hub${own ? " sp-hub--four" : ""}">${subjects.map((sub, k) => `<div class="sp-col"><section class="sp-subject sp-subject--${sub}">
        <h3 class="sp-subject__h">${esc(SUBJECT_NAME[sub])}</h3>
        <div class="sp-cards">${all.filter((g) => g.subject === sub && !g.group).map((g) => card(g)).join("")}</div></section>${
        k === subjects.length - 1 ? `${own ? "" : nutty}${kroppen}` : ""}</div>`).join("")}${own ? `<div class="sp-col">${nutty}</div>` : ""}</div>`;
  } else if (screen.at === "levels") {
    const g = screen.game, cur = levelOf(g), fit = fits(g);
    html = `<header class="sp-head"><p class="sp-kicker">${esc(SUBJECT_NAME[g.subject])}</p><h2 class="sp-h">${esc(g.name)}</h2><p class="sp-sub">${esc(g.about)}</p></header>
      <p class="sp-ask">${g.steps ? "Velg nivået du vil prøve." : "Velg trinnet du vil øve på."}</p>
      <div class="sp-levels">${g.levels.map((l) => `<button class="sp-level" type="button" data-sp-nav data-sp-level="${l}"${l === cur ? " data-sp-first" : ""}>
        ${l === fit && !g.steps ? `<em class="sp-fits">Passer nå</em>` : ""}${g.steps ? `<small>nivå</small><b>${l}</b>` : `<b>${l}.</b><small>trinn</small>`}${starRow(standingAt(g, l).stars)}</button>`).join("")}</div>
      <div class="sp-stige" data-sp-stige aria-live="polite">${stige(g, cur)}</div>`;
  } else if (screen.at === "room") {
    html = `<div class="sp-room" data-sp-board></div>`;
  } else if (screen.at === "play") {
    const sc = screen, q = sc.qs[sc.i].q, a = screen.answered;
    // The answer moment: what she answered stays, beside the right one, and the finished fact stands under it.
    const looking = sc.looking && q.kind === "type";
    html = `<header class="sp-head sp-head--play"><p class="sp-kicker">${sc.game.week ? `Ukas øving · ${esc(sc.game.name)}` : `${esc(sc.game.name)} · ${levelName(sc.game, sc.level)}`}</p>
        ${sc.second ? `<p class="sp-ask sp-ask--second">${sc.qs.length === 1 ? "Vi tar denne en gang til" : "Vi tar disse en gang til"}</p>` : ""}
        <div class="sp-progress" aria-label="Spørsmål ${sc.i + 1} av ${sc.qs.length}">${sc.qs.map((_, k) => `<i class="${k < sc.i ? "done" : k === sc.i ? "now" : ""}"></i>`).join("")}</div></header>
      <div class="sp-q${a ? (a.ok ? " is-right" : " is-wrong") : ""}">
        ${q.visual ? `<div class="sp-visual">${q.visual}</div>` : ""}
        <p class="sp-prompt">${esc(looking ? "Se godt på ordet" : q.prompt)}</p>
        ${q.kind === "board" ? `<div class="sp-board" data-sp-board></div>` : ""}
        ${q.kind === "type" && looking ? `<p class="sp-look" style="--n:${Math.max(8, q.look!.length)}">${esc(q.look!)}</p>` : ""}
        ${q.kind === "type" && !looking && !a ? `<form class="sp-type" data-sp-form><input class="sp-input" id="sp-input" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="${/^-?[\d.,]+$/.test(q.answer) ? "decimal" : "text"}" aria-label="Svar">${q.unit ? `<span class="sp-unit">${esc(q.unit)}</span>` : ""}<button class="sp-go" type="submit">Svar</button></form>` : ""}
        ${q.kind === "type" && a ? `<div class="sp-type">${box(a.ok ? "right" : "mine", "Du skrev", String(a.given).trim(), q.unit)}${a.ok ? "" : box("right", "Riktig", q.answer, q.unit)}</div>` : ""}
        ${q.kind === "choose" ? `<div class="sp-choices">${q.choices.map((c, k) => {
          const right = !!a && k === q.answer, mine = !!a && !a.ok && k === a.given;
          return `<button class="sp-choice${right ? " is-answer" : ""}${mine ? " is-mine" : ""}" type="button" data-sp-nav data-sp-choice="${k}"${k === 0 ? " data-sp-first" : ""}${a ? " disabled" : ""}>${mine ? `<em>Du valgte</em>` : right && !a!.ok ? `<em>Riktig</em>` : ""}<kbd>${k + 1}</kbd>${q.pics ? `<span class="sp-pic" role="img" aria-label="${esc(c)}">${q.pics[c]}</span>` : esc(c)}</button>`;
        }).join("")}</div>` : ""}
        ${q.kind === "order" ? `<div class="sp-order"><div class="sp-picked${a ? (a.ok ? " is-right" : " is-mine") : ""}" aria-live="polite">${a && !a.ok ? `<em>Du satte</em>` : ""}${sc.picked.map((p, k) => `<span${a ? "" : ` data-sp-picked="${k}"`}>${esc(p.replace(/\u200b/g, ""))}</span>`).join("") || `<span class="sp-picked__empty">Trykk i riktig rekkefølge</span>`}</div>
          ${a && !a.ok ? `<div class="sp-picked is-right"><em>Riktig</em>${q.answer.map((p) => `<span>${esc(p.replace(/\u200b/g, ""))}</span>`).join("")}</div>`
            : `<div class="sp-items">${q.items.map((it, k) => `<button class="sp-item" type="button" data-sp-nav data-sp-item="${k}"${k === 0 ? " data-sp-first" : ""}${sc.picked.includes(it) || a ? " disabled" : ""}><kbd>${k + 1}</kbd>${esc(it.replace(/\u200b/g, ""))}</button>`).join("")}</div>`}</div>` : ""}
        <div class="sp-fb">${looking ? `<button class="sp-go" type="button" data-sp-nav data-sp-hide data-sp-first>Skjul ordet <kbd>Enter</kbd></button>` : q.hint && !a ? `<p class="sp-hint">${esc(q.hint)}</p>` : ""}${q.help && !a && !looking ? helpLine(q.help, sc.helped, q.kind === "type") : ""}${a ? `<div class="sp-said">
          ${a.ok ? `<p class="sp-said--right">Riktig!</p>` : ""}${factLine(q, a)}${!a.ok && q.why ? `<p class="sp-why">${esc(q.why)}</p>` : ""}
          ${a.ok && q.kind !== "board" ? "" : `<button class="sp-go" type="button" data-sp-nav data-sp-next data-sp-first>Neste <kbd>Enter</kbd></button>`}</div>` : ""}</div>
      </div>`;
  } else {
    // ── the end of a round: her stars here, what they are called, and what the next one takes ──
    const s = screen, now = standingAt(s.game, s.level), more = now.stars - s.had;
    s.drawn = JSON.stringify(now);
    // The next round of the same. In the week's practice that would be the same words over again, so there it is the next of the week.
    const week = s.game.week ? ukensNeste(theWeek(), s.game.id) : null, again = s.game.week ? `<button class="sp-go${week ? " sp-go--quiet" : ""}" type="button" data-sp-nav data-sp-again${week ? "" : " data-sp-first"}>Øv igjen</button>` : "";
    const words = s.right === s.asked ? (s.asked === 1 ? "Riktig!" : "Alle riktige!") : s.right * 10 >= s.asked * 8 ? "Så bra!" : "Godt øvd!";
    html = `<div class="sp-done">${s.game.week ? "" : `${starRow(now.stars)}<p class="sp-starname">${STAR_NAME[now.stars]}</p>`}<h2 class="sp-h">${esc(words)}</h2>
      <p class="sp-sub">${esc(roundLine(s.right, s.asked))}</p>
      ${s.game.week ? "" : `${more > 0 ? `<p class="sp-nystjerne">${more === 1 ? "Du fikk en ny stjerne." : `Du fikk ${more === 2 ? "to" : "tre"} nye stjerner.`}</p>` : ""}<div class="sp-stige">${stige(s.game, s.level, s)}</div>`}
      <div class="sp-done__btns">
        ${s.game.week ? `${week ? `<button class="sp-go" type="button" data-sp-nav data-sp-game="${week.id}" data-sp-first>Neste: ${esc(week.name)} <kbd>Enter</kbd></button>` : ""}${again}` : `<button class="sp-go" type="button" data-sp-nav data-sp-again data-sp-first>Neste <kbd>Enter</kbd></button>`}
        ${s.game.week ? "" : `<button class="sp-go sp-go--quiet" type="button" data-sp-nav data-sp-levels>${s.game.steps ? "Bytt nivå" : "Bytt trinn"}</button>`}
        <button class="sp-go sp-go--quiet" type="button" data-sp-nav data-sp-hub>Andre spill</button>
      </div></div>`;
  }
  // The room is made once and kept; only what is in it changes, so it never fades in again.
  let room = root.querySelector<HTMLElement>(".sp");
  if (!room) {
    root.innerHTML = `<div class="sp" role="dialog" aria-modal="true" aria-label="Øv og lek"></div>`;
    room = root.querySelector<HTMLElement>(".sp")!;
    // What the stars take, for the level the light is on.
    room.addEventListener("focusin", (e) => {
      const level = Number((e.target as HTMLElement).dataset.spLevel), line = room!.querySelector("[data-sp-stige]");
      if (line && level && screen.at === "levels") line.innerHTML = stige(screen.game, level);
    });
    fit();
  }
  board?.close?.();
  board = null;
  room.innerHTML = html;
  // From one place to another it comes up softly; the room round it stands. Not between two questions, and not on opening, when all of it fades (style.css, .sp).
  const at = screen.at === "room" || screen.at === "levels" ? `${screen.at}:${screen.game.id}` : screen.at, moved = drawnAt !== null && drawnAt !== at;
  drawnAt = at;
  if (moved && !matchMedia("(prefers-reduced-motion: reduce)").matches) for (const c of Array.from(room.children)) c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
  const own = room.querySelector<HTMLElement>("[data-sp-board]");
  if (own && screen.at === "room") board = screen.game.room!(own, { close: () => { screen = { at: "hub" }; draw(); } });
  else if (own && screen.at === "play") {
    const { q } = screen.qs[screen.i], a = screen.answered;
    if (q.kind === "board") board = screen.game.board!(own, q, { answered: a && { ok: a.ok, given: String(a.given) }, answer });
  }
  const input = root.querySelector<HTMLInputElement>("#sp-input");
  // The clock she fills in (digital.ts): it follows her keys, and shows the right time once she has answered.
  if (input) input.addEventListener("input", () => lightLive(root, shownFor(input.value)));
  else if (screen.at === "play" && screen.answered) { const q = screen.qs[screen.i].q; if (q.kind === "type") requestAnimationFrame(() => lightLive(root, q.answer)); }
  if (input && !input.disabled) input.focus();
  // A board has put the light where it wants it.
  else if (own && own.contains(document.activeElement)) return;
  // (focus() answers nothing, so a `??` after it always ran, and the first control won over the marked one.)
  else (root.querySelector<HTMLElement>("[data-sp-first]:not([disabled])") ?? root.querySelector<HTMLElement>("[data-sp-nav]:not([disabled])"))?.focus();
}

/** The three stars at a level: what each of them takes, and how she stands. After a round, `round` says what it was. */
function stige(g: Game, level: number, round?: { right: number; asked: number }): string {
  const rungs = ladder(standingAt(g, level), round?.asked ?? sizeOf(g, level), { board: g.board && (g.thing ?? "et brett"), today: today(), round }), next = rungs.findIndex((x) => !x.got);
  return `<h3 class="sp-stige__h">Stjernene på ${esc(levelName(g, level).toLocaleLowerCase("nb"))}</h3>
    <ol>${rungs.map((x, k) => `<li class="${x.got ? "is-got" : k === next ? "is-next" : ""}">${rungStars(k + 1, x.got)}<b>${esc(x.name)}</b><span class="sp-stige__krav">${esc(x.takes)}.${x.now ? ` <em>${esc(x.now)}</em>` : ""}</span></li>`).join("")}</ol>
    <p>${esc(counts(!!g.board, g.help))}</p>`;
}

/** The hint, or the way to it. Where she writes, H is a letter, so there the key is the arrow down. */
const helpLine = (help: string, shown: boolean, writes: boolean) =>
  shown ? `<p class="sp-help" role="status">${esc(help)}</p>` : `<button class="sp-helpbtn" type="button" data-sp-nav data-sp-help>Hint <kbd>${writes ? "↓" : "H"}</kbd></button>`;
/** Shows it in the button's place, and leaves what she has written alone. False: there is nothing to show. */
function showHelp(): boolean {
  const btn = host?.root.querySelector<HTMLElement>("[data-sp-help]");
  if (!btn || screen.at !== "play") return false;
  const had = document.activeElement === btn || document.activeElement === document.body;
  screen.helped = true;
  btn.outerHTML = helpLine(screen.qs[screen.i].q.help!, true, false);
  const to = host!.root.querySelector<HTMLElement>("#sp-input") ?? (had ? host!.root.querySelector<HTMLElement>("[data-sp-nav]:not([disabled])") : null);
  to?.focus();
  return true;
}

/** What she wrote, or what is right, in a box of its own where the field was. */
const box = (which: "mine" | "right", label: string, value: string, unit?: string) =>
  `<p class="sp-box sp-box--${which}"><em>${label}</em><b>${esc(value)}</b>${unit && !value.toLowerCase().endsWith(unit) ? `<span class="sp-unit">${esc(unit)}</span>` : ""}</p>`;

/** The finished fact, when it says more than the right answer already standing there. */
function factLine(q: Asked["q"], a: { ok: boolean; given: string | number | string[] }): string {
  const [before, ans, rest] = fact(q, a.ok && typeof a.given === "string" ? a.given : undefined), whole = before + ans + rest;
  const says = q.kind === "choose" ? whole !== q.choices[q.answer] : q.kind === "order" ? /\([?.]\)$/.test(q.prompt) : !!(before || rest);
  return says ? `<p class="sp-fact">${esc(before)}<b>${esc(ans)}</b>${esc(rest)}</p>` : "";
}

// ── input ───────────────────────────────────────────────────────────
export function spillClick(e: MouseEvent): boolean {
  if (!host) return false;
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-sp-game],[data-sp-level],[data-sp-choice],[data-sp-item],[data-sp-picked],[data-sp-next],[data-sp-hide],[data-sp-help],[data-sp-again],[data-sp-levels],[data-sp-hub]");
  if (!t) return true;
  if (t.dataset.spGame) {
    const g = findGame(t.dataset.spGame);
    if (!g) return true;
    lastGame = g.id;
    // The week's own have no trinn to choose: straight to it.
    if (g.week) start(g, g.levels[0]); else if (g.room) { screen = { at: "room", game: g }; draw(); } else { screen = { at: "levels", game: g }; draw(); }
    return true;
  }
  if (t.dataset.spHide !== undefined && screen.at === "play") { screen.looking = false; draw(); return true; }
  if (t.dataset.spHelp !== undefined) { showHelp(); return true; }
  if (t.dataset.spLevel && screen.at === "levels") { start(screen.game, Number(t.dataset.spLevel)); return true; }
  if (t.dataset.spChoice) { answer(Number(t.dataset.spChoice)); return true; }
  if (t.dataset.spItem && screen.at === "play") { pickItem(Number(t.dataset.spItem)); return true; }
  // One she has set goes back when she taps it (Backspace takes the last).
  if (t.dataset.spPicked && screen.at === "play" && !screen.answered) { screen.picked = screen.picked.filter((_, k) => k !== Number(t.dataset.spPicked)); draw(); return true; }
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

function pickItem(k: number): void {
  if (screen.at !== "play" || screen.answered) return;
  const { q } = screen.qs[screen.i];
  if (q.kind !== "order") return;
  const it = q.items[k];
  if (it === undefined || screen.picked.includes(it)) return;
  screen.picked = [...screen.picked, it];
  if (screen.picked.length === q.items.length) answer(screen.picked);
  else draw();
}

function back(): void {
  if (screen.at === "hub") { host?.close(); return; }
  if (screen.at === "levels" || screen.at === "done" || screen.at === "room") { screen = { at: "hub" }; draw(); return; }
  leave(screen, screen.game.week ? { at: "hub" } : { at: "levels", game: screen.game });
  draw();
}

/**
 * Out in the middle of a round. It counts for nothing, and the parent sees its minutes. With the ten
 * answered it is a finished round, whatever is left of the second time.
 */
function leave(s: Play, to: Screen): void {
  count(s);
  if (s.second || (s.answered && s.i + 1 === s.qs.length)) return tally(s, to);
  // A board is minutes of work before the first answer.
  if (s.i > 0 || s.answered || (s.game.board && s.spent >= 30)) host?.left({ game: s.game.id, subject: s.game.subject, level: s.level, seconds: Math.round(s.spent) });
  screen = to;
}

/** The keys while the games are open. Returns nothing; the wall's own keys are not reached. */
export function spillKey(e: KeyboardEvent): void {
  if (!host) return;
  const root = host.root;
  const act = document.activeElement as HTMLElement | null;
  // A board has the keys first, unless she stands on a button outside it (Neste).
  if (board && !(act?.dataset.spNext !== undefined) && board.key(e)) { e.preventDefault(); return; }
  if (e.key === "Escape") { e.preventDefault(); back(); return; }
  if (screen.at === "play") {
    const { q } = screen.qs[screen.i];
    // The right answer stays until she presses Enter anew: the Enter still held from answering is not that.
    if (screen.answered && (!screen.answered.ok || q.kind === "board") && e.key === "Enter") { e.preventDefault(); if (!e.repeat) next(); return; }
    if ((q.kind === "type" ? e.key === "ArrowDown" : e.key.toLowerCase() === "h" && !e.ctrlKey && !e.metaKey && !e.altKey) && showHelp()) { e.preventDefault(); return; }
    // Typing: Enter submits the form.
    if (act?.id === "sp-input") return;
    // A tap beside the field took the keys from it: what she writes still goes there, and Enter answers.
    const field = root.querySelector<HTMLInputElement>("#sp-input");
    if (field && e.key === "Enter") { e.preventDefault(); field.form?.requestSubmit(); return; }
    if (field && !e.ctrlKey && !e.metaKey && !e.altKey && ((e.key.length === 1 && e.key !== " ") || e.key === "Backspace")) { field.focus(); return; }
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
/** One step back, as Esc: for a page with a button for it (tablet.ts). A board that is inside something goes out of that first. */
export function spillBack(): void { if (host && !(board && board.key(new KeyboardEvent("keydown", { key: "Escape" })))) back(); }
/** Where Esc leads inside a room of its own (engine.ts, Board.way). */
export const spillWay = () => board?.way?.() ?? null;
/** Which of its screens is up: what the way back says (logic.ts, wayBack). */
export const spillAt = () => (!host ? null : screen.at === "play" ? (screen.game.week ? "week" : screen.game.steps ? "step" : "play") : screen.at);
