/**
 * The layer anything on the games shelf takes the screen with (games.ts, band/band.ts): a
 * `.takeover` over the page whose scene opens out of the record's window on the studio screen
 * and grows to the edges (games.css), in his cover's colours, with the way back to the games.
 */
import { gameColours } from "./colours.ts";
import { paletteFrom } from "./sound.ts";

const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };
/** The JP-1's own sign for its first key, which does the same thing: one step back. */
export const BACK = `<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 4 7.5 12l8 8" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/** Where ‹ leads from a game: the chooser, his pads with the games on the two rows nearest him. */
export const TO_GAMES = `<svg viewBox="0 0 24 24" aria-hidden="true">${[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) =>
  `<rect x="${1.5 + c * 5.5}" y="${1.5 + r * 5.5}" width="4.5" height="4.5" rx="1.3" fill="currentColor"${r < 2 ? ` opacity=".35"` : ""}/>`)).join("")}</svg>`;

/**
 * A layer, not yet on the page. Its scene's clip starts at `from` (the cover's rectangle) until
 * the caller sets `data-open` on the layer. The cover's three colours become --c1..--c3, or the
 * theme's own if the canvas may not read it.
 */
export function takeoverLayer(from: DOMRect | null | undefined, img: HTMLImageElement | null): { layer: HTMLElement; scene: HTMLElement } {
  const layer = html(`<div class="takeover"><div class="scene"></div></div>`);
  const scene = layer.firstElementChild as HTMLElement;
  if (from) {
    scene.style.setProperty("--from-t", `${from.top}px`); scene.style.setProperty("--from-l", `${from.left}px`);
    scene.style.setProperty("--from-r", `${innerWidth - from.right}px`); scene.style.setProperty("--from-b", `${innerHeight - from.bottom}px`);
  }
  if (img) {
    let pal: string[] = [];
    try { pal = paletteFrom(img); } catch { /* a cover the canvas may not read: the theme's colours */ }
    gameColours(pal).forEach((c, i) => layer.style.setProperty(`--c${i + 1}`, c ?? `var(--k${i + 1})`));
  }
  return { layer, scene };
}

/** The way back, top left in every game and in the studio: ‹, and a picture of where it leads. */
export function homeButton(leave: () => void): HTMLElement {
  const home = html(`<button class="home" aria-label="Tilbake til spillene">${BACK}${TO_GAMES}</button>`);
  home.addEventListener("click", () => leave());
  return home;
}

/** A game's own key: on the way down for a finger, and for Enter on the lit one (keynav.ts). */
export function onTap(e: HTMLElement, fn: () => void): void {
  e.addEventListener("pointerdown", (ev) => { ev.preventDefault(); fn(); });
  e.addEventListener("click", (ev) => { if (ev.detail === 0) fn(); });
}
