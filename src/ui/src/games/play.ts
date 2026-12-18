/**
 * The play page (PROTOTYPE, served at /games/play?rom=<id>&back=<path>; src/server/gamesRoutes.ts).
 *
 * RomM's player fills the screen in a frame. This page is cross-origin isolated (COOP + COEP from
 * the server) and hands that on with `allow="cross-origin-isolated"`, so the emulator gets its
 * SharedArrayBuffer. The page keeps the way back for itself, over the frame (hold.ts):
 *
 *   - the house in the top corner, held for a moment (a tap only shows the ring filling);
 *   - Select+Start held on any gamepad, or its Home button, polled here, whatever the game does.
 *
 * Esc is not one of them: while the game has focus, keys go to the game's frame, not to this page.
 */
import { HOLD_PAD_MS, HOLD_TOUCH_MS, backHeld, backTo, createHold } from "./hold.ts";

type Game = { id: number; name: string; platform: string; platformName: string; cover: string | null };

const HOUSE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5 12 3l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>`;
const RING = `<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="ring__bg" cx="50" cy="50" r="44"/><circle class="ring__fg" cx="50" cy="50" r="44" pathLength="1"/></svg>`;
/** Select and Start, drawn: two small pills, the way they sit on every pad. */
const PADKEYS = `<svg viewBox="0 0 120 60" aria-hidden="true"><rect x="10" y="22" width="40" height="16" rx="8"/><path d="M76 20 L104 30 L76 40 Z"/></svg>`;

const q = new URLSearchParams(location.search);
const romId = Number(q.get("rom"));
const back = backTo(q.get("back"));
const root = document.getElementById("play")!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

let leaving = false;
function goBack(): void {
  if (leaving) return;
  leaving = true;
  root.classList.add("is-leaving");
  // replace, not assign: the kiosk has no back button, and history must not lead into the game again.
  setTimeout(() => location.replace(back), 180);
}

async function start(): Promise<void> {
  let game: Game | undefined, player = "";
  try {
    const r = await fetch("/api/games", { cache: "no-store" });
    if (r.ok) {
      const d = await r.json() as { games: Game[]; player: string };
      game = d.games.find((g) => g.id === romId);
      player = d.player;
    }
  } catch { /* below */ }
  if (!game || !player) { location.replace(back); return; }

  root.innerHTML = `
    <div class="splash" data-platform="${esc(game.platform)}">
      ${game.cover ? `<img class="splash__cover" src="${esc(game.cover)}" alt="">` : ""}
      <i class="splash__dots" aria-hidden="true"><b></b><b></b><b></b></i>
    </div>
    <iframe class="game" title="${esc(game.name)}" src="${esc(player.replace("{id}", String(game.id)))}"
      allow="cross-origin-isolated; gamepad; autoplay; fullscreen"></iframe>
    <button class="home" type="button" aria-label="Hjem (hold inne)">${RING}${HOUSE}</button>
    <div class="padhold" aria-hidden="true">${RING}<span class="padhold__house">${HOUSE}</span><span class="padhold__keys">${PADKEYS}</span></div>`;

  const frame = root.querySelector<HTMLIFrameElement>(".game")!;
  frame.addEventListener("load", () => {
    root.classList.add("is-playing");
    // The game gets the keys and the pad's focus from the start; the way back does not need them.
    frame.focus();
  }, { once: true });

  holdHome(root.querySelector<HTMLButtonElement>(".home")!);
  watchPads(root.querySelector<HTMLElement>(".padhold")!);
  keepAwake();
}

/** The house: held, it fills its ring and goes home; let go early and it empties again. */
function holdHome(btn: HTMLButtonElement): void {
  const hold = createHold(HOLD_TOUCH_MS);
  let raf = 0, down = false;
  const tick = () => {
    const { progress, done } = hold.update(down, performance.now());
    btn.style.setProperty("--p", String(progress));
    if (done) return goBack();
    if (down) raf = requestAnimationFrame(tick);
    else btn.style.setProperty("--p", "0");
  };
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    btn.setPointerCapture(e.pointerId);
    down = true; btn.classList.add("is-held");
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  });
  const up = () => { down = false; btn.classList.remove("is-held"); hold.update(false, performance.now()); btn.style.setProperty("--p", "0"); };
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointercancel", up);
  btn.addEventListener("lostpointercapture", up);
  // Enter or Space on the focused house (her keyboard, when the game does not have focus): hold too.
  btn.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { down = true; btn.classList.add("is-held"); raf = requestAnimationFrame(tick); } });
  btn.addEventListener("keyup", up);
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
}

/** Select+Start (or Home) on any pad, held: a big ring in the middle fills, then home. */
function watchPads(ring: HTMLElement): void {
  const hold = createHold(HOLD_PAD_MS);
  const poll = () => {
    if (leaving) return;
    let pads: (Gamepad | null)[] = [];
    try { pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch { /* none */ }
    const { progress, done } = hold.update(backHeld(pads), performance.now());
    ring.style.setProperty("--p", String(progress));
    // Shown only once the hold is clearly meant: a quick Start+Select for a game's own menu stays invisible.
    ring.classList.toggle("is-on", progress > 0.12);
    if (done) return goBack();
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
}

/** The screen stays on while he plays: a gamepad is not input the laptop's idle timer sees. */
function keepAwake(): void {
  const wl = (navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<unknown> } }).wakeLock;
  if (!wl) return;
  const ask = () => { if (document.visibilityState === "visible") void wl.request("screen").catch(() => {}); };
  ask();
  document.addEventListener("visibilitychange", ask);
}

if (!Number.isInteger(romId) || romId <= 0) location.replace(back);
else void start();
