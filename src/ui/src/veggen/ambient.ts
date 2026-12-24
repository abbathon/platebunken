/**
 * The wall's own slow movement: the sun that turns the sleeves' shadows, three pools of light and,
 * in the seasonal themes, the snow, the leaves or the petals (style.css .vg, .vg-aura, .vg-weather).
 *
 * As plain CSS animations they made a new 4K picture 60 times a second for as long as the wall was
 * lit, touched or not, and kiosk 2's fans were heard (2026-12-24). So the CSS only says where each
 * thing is at a given time, paused, and one slow clock here moves them: the weather in WEATHER_FPS
 * steps a second, all in the same step; the pools once a second, which nobody can see on something
 * that soft; and the sun every SUN_EVERY_MS, less than a pixel of shadow at a time. When she has not touched anything for STILL_MS the light stands still and
 * the weather fades out; a touch brings both back. In the listening scene they go on.
 */
export const WEATHER_FPS = 20;
export const LIGHT_EVERY_MS = 1000;
export const SUN_EVERY_MS = 4000;
export const STILL_MS = 45_000;
/** The weather keeps falling while it fades (style.css, [data-still]). */
export const FADE_MS = 2500;

export type Ambient = "moving" | "fading" | "still";

/** What the light and the weather do now. `covered`: an opaque room, or the saver, lies over them. */
export function ambientFor(s: { idleMs: number; rest: "awake" | "lytt" | "drift"; covered: boolean }): Ambient {
  if (s.covered || s.rest === "drift") return "still";
  if (s.rest === "lytt") return "moving";
  return s.idleMs < STILL_MS ? "moving" : s.idleMs < STILL_MS + FADE_MS ? "fading" : "still";
}

let anims: { sun: Animation[]; light: Animation[]; weather: Animation[] } = { sun: [], light: [], weather: [] };
let clock = 0, last = 0, lit = -LIGHT_EVERY_MS, sunAt = -SUN_EVERY_MS, timer = 0, every = 0;

function tick(): void {
  const now = performance.now();
  // A page that was held up goes on from where it stood, rather than leap.
  clock += Math.min(LIGHT_EVERY_MS * 1.5, now - last);
  last = now;
  if (document.hidden) return;
  for (const a of anims.weather) a.currentTime = clock;
  if (clock - lit >= LIGHT_EVERY_MS - 1) { lit = clock; for (const a of anims.light) a.currentTime = clock; }
  if (clock - sunAt >= SUN_EVERY_MS - 1) { sunAt = clock; for (const a of anims.sun) a.currentTime = clock; }
}

/** Find what there is to move: at boot, and when the theme's weather changes. */
export function ambientLayers(root: HTMLElement): void {
  const of = (sel: string) => root.querySelector(sel)?.getAnimations?.({ subtree: true }) ?? [];
  const sun = (root.getAnimations?.() ?? []).filter((a) => (a as CSSAnimation).animationName === "sun");
  anims = { sun, light: of(".vg-aura"), weather: of(".vg-weather") };
  for (const a of anims.weather) a.currentTime = clock;
  every = -1; // the next setAmbient picks the clock's speed anew
}

/** Told once a second, and at once when she touches something (main.ts). */
export function setAmbient(root: HTMLElement, to: Ambient): void {
  root.toggleAttribute("data-still", to !== "moving");
  const want = to === "still" ? 0 : anims.weather.length ? 1000 / WEATHER_FPS : LIGHT_EVERY_MS;
  if (want === every) return;
  every = want;
  clearInterval(timer);
  last = performance.now();
  if (want) timer = window.setInterval(tick, want);
}
