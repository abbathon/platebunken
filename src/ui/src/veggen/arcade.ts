/**
 * Spillrommet on her wall (PROTOTYPE; data and the play page in ../games/). A room over her wall
 * like Synge and Verden rundt, laid out at 1707×960 and scaled as one to the screen.
 *
 * Left: the consoles, each drawn, with its name and how many games it has. Right: that console's
 * boxes standing on lit shelves. The box she stands on lifts and gets its name under it. Enter, a
 * tap, or A on a gamepad plays it (the play page; its way back brings her here again). Esc, Select or
 * "Hjem" goes back to the wall. Arrows or the d-pad move; Tab is not needed.
 */
import { PAD_ICON, arcade, boxMarks, consoleArt, consoleName, playHref, type ArcadeGame } from "../games/room.ts";
import { roomHeight } from "./nowbar.ts";

export interface ArcadeHost {
  setInert(on: boolean): void;
  backToWall(): void;
  /** Before she leaves for a game: her record pauses (one sound at a time). */
  beforePlay(): Promise<void>;
}

const W = 1707, H = 960;
const COLS = 5;
const PLAY = `<svg viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 0 0 1.53.85l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5Z"/></svg>`;
const CURSOR_KEY = "veggen.arcade.game", CONSOLE_KEY = "veggen.arcade.console";
/** Her own shelf, first: the games she has a place in, the newest first. */
const LAST = "last", LAST_MOST = 5;
const LAST_ART = { color: "#e0a81c", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><rect x="7" y="4" width="34" height="24" rx="4" fill="#14121c" stroke="#ffd23f" stroke-width="2.500"/><path d="M20 10v12l10-6z" fill="#ffd23f"/></svg>` };
const artOf = (slug: string) => slug === LAST ? LAST_ART : consoleArt(slug);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

let host: ArcadeHost;
let root: HTMLElement;
let open = false;
let consoleAt = 0, consoleIs = "";
let leaving = false;

export const arcadeOpen = () => open;
/** The door shows while a parent has it on and there is something in it. */
export const arcadeReady = () => arcade.on && arcade.list.length > 0;

const consoles = (): { slug: string; name: string; games: ArcadeGame[] }[] => {
  const out: { slug: string; name: string; games: ArcadeGame[] }[] = [];
  for (const g of arcade.list) {
    let c = out.find((x) => x.slug === g.platform);
    if (!c) out.push(c = { slug: g.platform, name: g.platformName || g.platform, games: [] });
    c.games.push(g);
  }
  const last = arcade.list.filter((g) => g.played).sort((a, b) => b.played!.localeCompare(a.played!)).slice(0, LAST_MOST);
  return last.length ? [{ slug: LAST, name: "Sist spilt", games: last }, ...out] : out;
};

export function initArcade(h: ArcadeHost, el: HTMLElement): void {
  host = h; root = el;
  root.innerHTML = `<section class="ar" hidden aria-label="Spillrommet">
    <div class="ar-stage">
      <header class="ar-top">
        <i class="vg-way-room" aria-hidden="true"></i>
        <h1 class="ar-title"><span class="ar-title__mark" aria-hidden="true">${PAD_ICON}</span>Spillrommet</h1>
        <p class="ar-hint">Velg et spill og trykk <b class="ar-a">A</b> &nbsp;·&nbsp; Ut av spillet: <b class="ar-pill">Esc</b>, eller hold <b class="ar-pill">Select</b>+<b class="ar-pill">Start</b></p>
      </header>
      <nav class="ar-consoles" data-ar-consoles aria-label="Konsoller"></nav>
      <main class="ar-shelves" data-ar-shelves></main>
    </div>
  </section>`;
  root.addEventListener("click", onClick);
  addEventListener("resize", () => { if (open) fit(); });
}

function fit(): void {
  const z = Math.min(innerWidth / W, roomHeight() / H), st = root.querySelector<HTMLElement>(".ar-stage")!;
  st.style.transform = `translate(${(innerWidth - W * z) / 2}px, ${(roomHeight() - H * z) / 2}px) scale(${z})`;
}

function paintConsoles(): void {
  const list = consoles();
  consoleIs = list[consoleAt]?.slug ?? "";
  root.querySelector("[data-ar-consoles]")!.innerHTML = list.map((c, i) => {
    const art = artOf(c.slug);
    return `<button class="ar-console" type="button" data-ar-console="${i}" aria-pressed="${i === consoleAt}" style="--console:${art.color}">
      <span class="ar-console__art">${art.svg}</span><span class="ar-console__txt"><b>${esc(consoleName(c.slug, c.name))}</b><small>${c.games.length} spill</small></span></button>`;
  }).join("");
}

function paintShelves(focusId?: number): void {
  const c = consoles()[consoleAt];
  const box = root.querySelector<HTMLElement>("[data-ar-shelves]")!;
  if (!c) { box.innerHTML = ""; return; }
  const art = artOf(c.slug);
  root.querySelector<HTMLElement>(".ar")!.style.setProperty("--console", art.color);
  const rows: ArcadeGame[][] = [];
  for (let i = 0; i < c.games.length; i += COLS) rows.push(c.games.slice(i, i + COLS));
  box.innerHTML = rows.map((row) => `<div class="ar-shelf">${row.map((g) => `
    <button class="ar-game" type="button" data-ar-game="${g.id}" aria-label="${esc(g.name)}">
      <span class="ar-game__box">${g.cover ? `<img src="${esc(g.cover)}" alt="" decoding="async" draggable="false">` : `<i class="ar-game__none">${PAD_ICON}</i>`}${boxMarks(g)}</span>
      <span class="ar-game__name">${esc(g.name)}</span>
      <span class="ar-game__go" aria-hidden="true">${PLAY}</span>
    </button>`).join("")}</div>`).join("");
  box.querySelectorAll("img").forEach((img) => img.addEventListener("error", () => img.matches(".game-was") ? img.remove() : img.replaceWith(Object.assign(document.createElement("i"), { className: "ar-game__none", innerHTML: PAD_ICON })), { once: true }));
  if (focusId !== undefined) box.querySelector<HTMLElement>(`[data-ar-game="${focusId}"]`)?.focus({ preventScroll: false });
}

/** Open the room; `gameId` puts her back on the game she just played. */
export function openArcade(gameId?: number): void {
  if (open || !arcadeReady()) return;
  open = true; leaving = false;
  const id = gameId ?? Number(sessionStorage.getItem(CURSOR_KEY));
  // Back from a game: the console she chose it from, where it still stands. Else her own shelf, if she has one.
  const from = sessionStorage.getItem(CONSOLE_KEY), withIt = (c: { slug: string; games: ArcadeGame[] }) => c.games.some((g) => g.id === id);
  const there = consoles().findIndex((c) => c.slug === from && withIt(c)), at = there >= 0 ? there : consoles().findIndex(withIt);
  consoleAt = at >= 0 ? at : Math.min(consoleAt, consoles().length - 1);
  const room = root.querySelector<HTMLElement>(".ar")!;
  room.hidden = false;
  room.classList.remove("is-leaving");
  host.setInert(true);
  fit(); paintConsoles();
  const first = consoles()[consoleAt]!.games[0]!.id;
  paintShelves(at >= 0 ? id : first);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) room.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: "ease-out" });
}

export function closeArcade(quiet = false): void {
  if (!open) return;
  open = false;
  root.querySelector<HTMLElement>(".ar")!.hidden = true;
  host.setInert(false);
  if (!quiet) host.backToWall();
}

/** The list changed (the parent's switch, or RomM): redraw, or close if there is nothing left. */
export function arcadeChanged(): void {
  if (!open) return;
  if (!arcadeReady()) return closeArcade();
  const same = consoles().findIndex((c) => c.slug === consoleIs);      // her own shelf may have come in front
  consoleAt = same >= 0 ? same : Math.min(consoleAt, consoles().length - 1);
  const f = (document.activeElement as HTMLElement | null)?.dataset.arGame;
  paintConsoles(); paintShelves(f ? Number(f) : undefined);
}

async function play(id: number): Promise<void> {
  if (leaving) return;
  leaving = true;
  sessionStorage.setItem(CURSOR_KEY, String(id)); sessionStorage.setItem(CONSOLE_KEY, consoleIs);
  root.querySelector(`[data-ar-game="${id}"]`)?.classList.add("is-launching");
  root.querySelector(".ar")!.classList.add("is-leaving");
  await Promise.race([host.beforePlay(), new Promise((r) => setTimeout(r, 400))]);
  location.assign(playHref(id));
}

function pickConsole(i: number, focus: "console" | "game"): void {
  const list = consoles();
  if (i < 0 || i >= list.length) return;
  consoleAt = i;
  paintConsoles();
  paintShelves(focus === "game" ? list[i]!.games[0]!.id : undefined);
  if (focus === "console") root.querySelector<HTMLElement>(`[data-ar-console="${i}"]`)?.focus();
}

function onClick(e: MouseEvent): void {
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-ar-console],[data-ar-game]");
  if (!t) return;
  if (t.dataset.arConsole) return pickConsole(Number(t.dataset.arConsole), "game");
  if (t.dataset.arGame) void play(Number(t.dataset.arGame));
}

/** Her keys (and the gamepad's, as keys: gamepad.ts) while the room is open. */
export function arcadeKey(e: KeyboardEvent): void {
  const a = document.activeElement as HTMLElement | null;
  const onGame = a?.dataset.arGame, onConsole = a?.dataset.arConsole;
  if (e.key === "Escape" || e.key === "Backspace") { e.preventDefault(); closeArcade(); return; }
  if (e.key === "Enter") {
    e.preventDefault();
    if (e.repeat) return;
    if (onGame) void play(Number(onGame));
    else if (onConsole) pickConsole(Number(onConsole), "game");
    else a?.click();
    return;
  }
  if (!e.key.startsWith("Arrow")) return;
  e.preventDefault();
  if (onConsole !== undefined) {
    const i = Number(onConsole);
    if (e.key === "ArrowUp") pickConsole(i - 1, "console");
    else if (e.key === "ArrowDown") pickConsole(i + 1, "console");
    else if (e.key === "ArrowRight") pickConsole(i, "game");
    return;
  }
  const games = Array.from(root.querySelectorAll<HTMLElement>("[data-ar-game]"));
  const i = games.findIndex((g) => g === a);
  if (i < 0) { (games[0] ?? root.querySelector<HTMLElement>("[data-ar-console]"))?.focus(); return; }
  const col = i % COLS;
  if (e.key === "ArrowLeft") { if (col === 0) root.querySelector<HTMLElement>(`[data-ar-console="${consoleAt}"]`)?.focus(); else games[i - 1]?.focus(); }
  else if (e.key === "ArrowRight") games[i + 1]?.focus();
  else if (e.key === "ArrowUp") { if (i >= COLS) games[i - COLS]?.focus(); else pickConsole(consoleAt - 1, "game"); }
  else if (e.key === "ArrowDown") { if (games[i + COLS]) games[i + COLS]!.focus(); else if (i + COLS < Math.ceil(games.length / COLS) * COLS && games.length > COLS) games[games.length - 1]!.focus(); else pickConsole(consoleAt + 1, "game"); }
}
