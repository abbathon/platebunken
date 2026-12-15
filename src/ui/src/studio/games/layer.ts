/**
 * The layer anything on the games shelf takes the screen with (games.ts, band/band.ts): a
 * `.takeover` over the page whose scene opens out of the record's window on the studio screen
 * and grows to the edges (games.css), in his cover's colours, with the house to leave by.
 */
import { paletteFrom } from "./sound.ts";

const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };
const HOME = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" fill="currentColor"/></svg>`;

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
    for (let i = 0; i < 3; i++) layer.style.setProperty(`--c${i + 1}`, pal[i] ?? `var(--k${i + 1})`);
  }
  return { layer, scene };
}

/** The house, top left: the way out, where it is in every game. */
export function homeButton(leave: () => void): HTMLElement {
  const home = html(`<button class="home" aria-label="Hjem">${HOME}</button>`);
  home.addEventListener("click", () => leave());
  return home;
}
