// Værvinduet: the drift's picture is today's weather, seen through a window. A sky for
// the time of day and the weather's mood, two hills, and the weather itself (sun, moon and
// stars, clouds, haze, rain, snow, a rare soft flash) as a few large layers moving slowly.
//
// Kiosk 2 pays for every repaint (0.9.27). Every soft shape here is a gradient or an SVG drawn
// once into its layer; a layer only slides or fades (transform, opacity), and rain and snow are
// one tiled layer per depth, not a drop each. No filter, blur or blend. The sky behind it all is
// the saver's own background, painted once.

import type { WeatherKind } from "./api.ts";
import type { Light } from "./logic.ts";

/* ── the time of day ─────────────────────────────────────────────── */

export type Phase = "morgen" | "dag" | "skumring" | "natt";
export const PHASES: readonly Phase[] = ["morgen", "dag", "skumring", "natt"];

/**
 * Night is the wall's own dusk (logic.ts, lightAt: 19–07, or a morning the alarm lit), so the
 * window goes dark exactly when the wall does. Before ten is morning; the light goes earlier in
 * the dark half of the year, as it does outside.
 */
export function phaseAt(d: Date, light: Light): Phase {
  if (light === "kveld") return "natt";
  const h = d.getHours(), m = d.getMonth();
  if (h < 10) return "morgen";
  const dusk = m >= 9 || m <= 2 ? 15 : 17;
  return h < dusk ? "dag" : "skumring";
}

/** `?himmel=morgen|dag|skumring|natt` holds the window's time of day, for screenshots and for the parent to look. */
export function phaseFor(search: string, d: Date, light: Light): Phase {
  const p = new URLSearchParams(search).get("himmel");
  return PHASES.includes(p as Phase) ? (p as Phase) : phaseAt(d, light);
}

/* ── the weather's mood ──────────────────────────────────────────── */

export type Mood = "klar" | "lett" | "grå" | "tåke" | "storm";

/** No weather (HA away) is a clear sky: the window is never empty, and never a made-up storm. */
export function moodOf(kind: WeatherKind | null): Mood {
  switch (kind) {
    case null: case "sol": case "natt": return "klar";
    case "delvis": return "lett";
    case "tåke": return "tåke";
    case "torden": return "storm";
    default: return "grå";
  }
}

/* ── colour ──────────────────────────────────────────────────────── */

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const hex = (c: RGB) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
/** `a` moved toward `b` by `t` (0–1). */
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t) as RGB); };
const lin = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = (c: string) => { const [r, g, b] = rgb(c).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** WCAG contrast ratio of two colours, 1–21. */
export function contrast(a: string, b: string): number {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const rgba = (c: string, a: number) => { const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${a})`; };

export interface Palette {
  /** The sky, top to horizon. */
  top: string; bottom: string;
  /** The far hills, the middle ones and the near ones; the clock stands on the near ones. */
  far: string; mid: string; near: string;
  /** The near ridge where it catches the sky's light. */
  rim: string;
  /** The sun's or the moon's light. */
  glow: string;
  cloud: string;
  /** Haze, rain and snow. */
  air: string;
  /** The time and the day's words; the quieter words. */
  ink: string; ink2: string;
  /** What is behind the words at its lightest (the near hills, under the low haze). */
  textBg: string;
}

interface Base { top: string; bottom: string; far: string; near: string; glow: string; cloud: string }
const CLEAR: Record<Phase, Base> = {
  morgen: { top: "#47639a", bottom: "#e8b493", far: "#6f6f93", near: "#272b47", glow: "#ffd6a0", cloud: "#f6e3da" },
  dag: { top: "#3b74bb", bottom: "#b6d6ec", far: "#6a8ea3", near: "#203a46", glow: "#fff4d4", cloud: "#ffffff" },
  skumring: { top: "#1c2650", bottom: "#d4846a", far: "#4b4062", near: "#19182c", glow: "#ffae74", cloud: "#e7b2a2" },
  natt: { top: "#050913", bottom: "#17223c", far: "#121a2f", near: "#090d19", glow: "#e2e8f5", cloud: "#38425c" },
};
// The sky the weather pulls toward: grey cloud cover, fog, a thunder sky.
const GREY: Record<Phase, [string, string]> = {
  morgen: ["#69707f", "#a3a3aa"], dag: ["#7a8693", "#b4bbc3"], skumring: ["#363849", "#655d69"], natt: ["#0d1119", "#1c212d"],
};
const FOG: Record<Phase, [string, string]> = {
  morgen: ["#9da2ab", "#c6c1bd"], dag: ["#a9b0b8", "#cfd3d6"], skumring: ["#4f5061", "#79717b"], natt: ["#191d27", "#282e39"],
};
const STORM: Record<Phase, [string, string]> = {
  morgen: ["#363a49", "#5d5f6e"], dag: ["#384050", "#646c78"], skumring: ["#1f2130", "#3e3946"], natt: ["#07090f", "#131722"],
};

const INK = "#f6f3ed";
const INK2 = "#cfccc6";

/**
 * Every line of words the window writes, and the ink it is written in (style.css, .vg-saver__*).
 * Large words (the time, the degrees, the day's heading and its lines) take `ink`; the small,
 * quieter ones `ink2`. The contrast test holds each to its bar on every sky.
 */
export const SAVER_TEXT: Readonly<Record<string, { ink: "ink" | "ink2"; large: boolean }>> = {
  time: { ink: "ink", large: true }, date: { ink: "ink2", large: false },
  degrees: { ink: "ink", large: true }, word: { ink: "ink", large: false }, range: { ink: "ink2", large: false },
  dayHead: { ink: "ink", large: true }, dayLine: { ink: "ink", large: false }, dayEnd: { ink: "ink2", large: false },
};

export function palette(phase: Phase, mood: Mood): Palette {
  const b = CLEAR[phase];
  const toward = mood === "tåke" ? FOG[phase] : mood === "storm" ? STORM[phase] : GREY[phase];
  const t = mood === "klar" ? 0 : mood === "lett" ? 0.22 : 0.92;
  const hillT = mood === "klar" || mood === "lett" ? 0 : mood === "tåke" ? 0.1 : 0.22;
  const near = mix(b.near, toward[0], hillT * 0.6);
  const air = mood === "tåke" ? toward[1] : phase === "natt" ? "#c9d3e8" : "#eef2f6";
  const cloud = mood === "klar" || mood === "lett" ? b.cloud : mix(toward[1], b.cloud, phase === "natt" ? 0.35 : 0.25);
  const far = mix(b.far, toward[1], hillT);
  const mid = mix(far, near, 0.55);
  const rim = mix(near, mid, 0.5);
  // The words stand low on the near hill, where its light has nearly gone (at most a sixth of
  // the rim's), and the lowest haze reaches them at 10 %.
  const under = mix(near, rim, 1 / 6);
  return {
    top: mix(b.top, toward[0], t), bottom: mix(b.bottom, toward[1], t),
    far, mid, near, rim, glow: b.glow, cloud, air,
    ink: INK, ink2: INK2,
    textBg: mood === "tåke" ? mix(under, air, 0.1) : under,
  };
}

/* ── shapes, drawn once ──────────────────────────────────────────── */

/** A small seeded random, so a scene is the same every time it is drawn (and testable). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
export const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** `draw(dx, dy)` at its place and wrapped across the tile's edges, so the tile repeats with no seam. */
const wrapped = (w: number, h: number, draw: (dx: number, dy: number) => string, wrapY = true) =>
  [0, -w, w].flatMap((dx) => (wrapY ? [0, -h, h] : [0]).map((dy) => draw(dx, dy))).join("");

/**
 * Rain: fine strokes leaning `slant` (pixels left per pixel down), in a `tw` × `th` tile. The
 * layer falls along the strokes by a whole number of tiles each way (fall), so it is never
 * turned: a turned layer must be far bigger than the screen.
 */
export function rainTile(seed: number, tw: number, th: number, n: number, len: number, width: number, color: string, slant: number): string {
  const rnd = seeded(seed);
  const lines = Array.from({ length: n }, () => {
    const x = rnd() * tw, y = rnd() * th, l = len * (0.6 + rnd() * 0.8), a = 0.35 + rnd() * 0.65;
    return wrapped(tw, th, (dx, dy) => `<line x1="${r1(x + dx)}" y1="${r1(y + dy)}" x2="${r1(x + dx - l * slant)}" y2="${r1(y + dy + l)}" stroke-opacity="${a.toFixed(2)}"/>`);
  }).join("");
  return svg(tw, th, `<g stroke="${color}" stroke-width="${width}" stroke-linecap="round">${lines}</g>`);
}

/** Snow: soft round flakes (a radial gradient, so the edge is soft with no blur). */
export function snowTile(seed: number, size: number, n: number, rMin: number, rMax: number, color: string): string {
  const rnd = seeded(seed);
  const flakes = Array.from({ length: n }, () => {
    const x = rnd() * size, y = rnd() * size, r = rMin + rnd() * (rMax - rMin);
    return wrapped(size, size, (dx, dy) => `<circle cx="${r1(x + dx)}" cy="${r1(y + dy)}" r="${r1(r)}"/>`);
  }).join("");
  return svg(size, size, `<defs><radialGradient id="f"><stop offset="0" stop-color="${color}"/><stop offset=".55" stop-color="${color}" stop-opacity=".85"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><g fill="url(#f)">${flakes}</g>`);
}

/** Stars: points of light of a few sizes, thinning toward the horizon. */
export function starTile(seed: number, w: number, h: number, n: number): string {
  const rnd = seeded(seed);
  const dots = Array.from({ length: n }, () => {
    const x = rnd() * w, y = (rnd() ** 1.6) * h, r = 0.5 + rnd() ** 3 * 1.3, a = 0.35 + rnd() * 0.65;
    return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill-opacity="${a.toFixed(2)}"/>`;
  }).join("");
  return svg(w, h, `<g fill="#f4f6ff">${dots}</g>`);
}

/**
 * Clouds, `w` wide and wrapped at the sides, so the strip can slide for ever; every shape stays
 * inside the strip's height, so no edge is cut. Fair-weather clouds are a soft base with a few
 * round puffs; a grey sky is long flat banks, layered. All radial gradients that fade to nothing.
 */
export function cloudStrip(seed: number, w: number, h: number, count: number, kind: "puffs" | "banks", color: string, alpha: number): string {
  const rnd = seeded(seed);
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const cx = (i + 0.2 + rnd() * 0.6) * (w / count);
    if (kind === "banks") {
      const cy = h * (0.4 + rnd() * 0.2), ry = h * (0.2 + rnd() * 0.12), rx = (w / count) * (0.7 + rnd() * 0.5);
      parts.push(`<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}"/>`);
      parts.push(`<ellipse cx="${r1(cx + rx * (rnd() - 0.5) * 0.8)}" cy="${r1(cy - ry * 0.35)}" rx="${r1(rx * 0.55)}" ry="${r1(ry * 0.7)}"/>`);
      continue;
    }
    const s = h * (0.2 + rnd() * 0.08), cy = h * (0.48 + rnd() * 0.1);
    parts.push(`<ellipse cx="${r1(cx)}" cy="${r1(cy + s * 0.18)}" rx="${r1(s * 1.6)}" ry="${r1(s * 0.42)}"/>`);
    const puffs = 3 + Math.floor(rnd() * 3);
    for (let p = 0; p < puffs; p++) {
      const px = cx + (p / (puffs - 1) - 0.5) * s * 1.7 + (rnd() - 0.5) * s * 0.3;
      const pr = s * (0.42 + rnd() * 0.3) * (1 - Math.abs(p / (puffs - 1) - 0.5) * 0.7);
      parts.push(`<circle cx="${r1(px)}" cy="${r1(cy - pr * 0.25)}" r="${r1(pr)}"/>`);
    }
  }
  const body = parts.join("");
  return svg(w, h, `<defs><radialGradient id="c"><stop offset="0" stop-color="${color}" stop-opacity="${alpha}"/><stop offset=".5" stop-color="${color}" stop-opacity="${(alpha * 0.7).toFixed(2)}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><g fill="url(#c)"><g>${body}</g><g transform="translate(${-w} 0)">${body}</g><g transform="translate(${w} 0)">${body}</g></g>`);
}

/** Haze: long thin soft bands, wrapped at the sides. */
export function hazeStrip(seed: number, w: number, h: number, count: number, color: string, alpha: number): string {
  const rnd = seeded(seed);
  const body = Array.from({ length: count }, (_, i) => {
    const cx = (i + rnd()) * (w / count), cy = h * (0.2 + rnd() * 0.6);
    return `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(w * (0.35 + rnd() * 0.25))}" ry="${r1(h * (0.12 + rnd() * 0.12))}"/>`;
  }).join("");
  return svg(w, h, `<defs><radialGradient id="h"><stop offset="0" stop-color="${color}" stop-opacity="${alpha}"/><stop offset=".6" stop-color="${color}" stop-opacity="${(alpha * 0.45).toFixed(2)}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><g fill="url(#h)"><g>${body}</g><g transform="translate(${-w} 0)">${body}</g><g transform="translate(${w} 0)">${body}</g></g>`);
}

/**
 * A line of hills: a sum of slow waves whose ridge stays between `lo` and `hi` (shares of the
 * strip's own height, from its top), filled to the bottom.
 */
export function ridge(seed: number, w: number, h: number, lo: number, hi: number, color: string, light = "", shade = 0.3): string {
  const rnd = seeded(seed);
  const waves = [1, 2.3, 4.1].map((f, i) => ({ f: f * (0.8 + rnd() * 0.4), p: rnd() * Math.PI * 2, a: [1, 0.45, 0.18][i] }));
  const sum = waves.reduce((s, v) => s + v.a, 0);
  const pts: string[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * w;
    const v = waves.reduce((s, wv) => s + wv.a * Math.sin((x / w) * Math.PI * 2 * wv.f + wv.p), 0) / sum; // −1..1
    pts.push(`${r1(x)},${r1(h * (lo + (hi - lo) * (v + 1) / 2))}`);
  }
  // The ridge catches a little of the sky's light; the hill darkens toward its foot.
  const fill = light ? `<defs><linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="${shade}" stop-color="${color}"/></linearGradient></defs>` : "";
  return svg(w, h, `${fill}<polygon fill="${light ? "url(#r)" : color}" points="0,${h} ${pts.join(" ")} ${w},${h}"/>`);
}

/** The moon: a quiet crescent with a faint halo. */
function moonSvg(size: number, glow: string): string {
  const c = size / 2, r = size * 0.12;
  return svg(size, size, `<defs><radialGradient id="g"><stop offset="0" stop-color="${glow}" stop-opacity=".22"/><stop offset=".35" stop-color="${glow}" stop-opacity=".07"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient><mask id="m"><rect width="${size}" height="${size}" fill="#fff"/><circle cx="${r1(c + r * 0.55)}" cy="${r1(c - r * 0.3)}" r="${r1(r * 0.92)}" fill="#000"/></mask></defs><circle cx="${c}" cy="${c}" r="${c}" fill="url(#g)"/><circle cx="${c}" cy="${c}" r="${r1(r)}" fill="${glow}" mask="url(#m)"/>`);
}

/* ── the plan ────────────────────────────────────────────────────── */

/** A keyframe: transform and opacity only; `easing` runs from this frame to the next. */
export interface Frame { transform?: string; opacity?: number; offset?: number; easing?: string }

/** One layer of the window: a box on the screen, what is painted in it once, and how it moves. */
export interface SkyLayer {
  /** `veil` is a grey sky's slow band behind; `cloud` one cloud that crosses the window. */
  name: "stars" | "sun" | "moon" | "veil" | "cloud" | "hills" | "haze" | "rain" | "snow" | "flash" | "birds" | "meteor";
  z: number;
  left: number; top: number; width: number; height: number;
  /** CSS `background`, painted once. */
  background: string;
  opacity: number;
  /** Transform and opacity keyframes only, played for ever by the compositor. */
  frames?: Frame[];
  duration?: number;
  delay?: number;
  easing?: string;
  alternate?: boolean;
  /** A second, slower animation on the same layer (the sun's breath under its drift). */
  also?: { frames: Frame[]; duration: number; easing: string; alternate: boolean };
}

export interface Scene { phase: Phase; mood: Mood; kind: WeatherKind | null; palette: Palette; sky: string; layers: SkyLayer[] }

const t3 = (x: number, y: number) => `translate3d(${r1(x)}px, ${r1(y)}px, 0)`;

/** Slides a strip `w` wide to the left by exactly its tile, for ever: a seamless crossing. */
function pan(name: "veil" | "haze", z: number, top: number, w: number, h: number, art: string, seconds: number, opacity: number, phaseShare: number): SkyLayer {
  const duration = seconds * 1000;
  return {
    name, z, left: 0, top, width: w * 2, height: h, opacity,
    background: `${svgUrl(art)} 0 0 / ${w}px ${h}px repeat-x`,
    frames: [{ transform: t3(0, 0) }, { transform: t3(-w, 0) }],
    duration, delay: -Math.round(phaseShare * duration), easing: "linear",
  };
}

/**
 * Falling: one square tiled layer moved by a whole number of tiles, for ever, so the loop has no
 * seam: straight down by one tile, or (leaning) one tile left for every `steps` tiles down, which
 * is a lean of 1/steps. The box is the screen plus that move, never turned.
 */
function fall(name: "rain" | "snow", z: number, w: number, h: number, tile: number, steps: number, art: string, pxPerSec: number, opacity: number): SkyLayer {
  const dx = steps ? -tile : 0, dy = steps ? tile * steps : tile;
  const duration = Math.round((Math.hypot(dx, dy) / pxPerSec) * 1000);
  return {
    name, z, left: 0, top: -dy, width: w - dx, height: h + dy, opacity,
    background: `${svgUrl(art)} 0 0 / ${tile}px ${tile}px repeat`,
    frames: [{ transform: t3(0, 0) }, { transform: t3(dx, dy) }],
    duration, delay: 0, easing: "linear",
  };
}

/**
 * One cloud: a long soft base with round puffs heaped on it, the largest a little off centre.
 * Each shape is a radial gradient, solid in its middle and fading only at its rim, and the whole
 * cloud takes one group opacity, so where shapes overlap the cloud stays even and only its outer
 * edge is soft: one billowy shape with no blur. Everything sits inside its box. A grey sky's
 * clouds are flatter and wider.
 */
export function cloudShape(seed: number, cw: number, ch: number, heavy: boolean, color: string, alpha: number): string {
  const rnd = seeded(seed);
  const parts = [`<ellipse cx="${r1(cw / 2)}" cy="${r1(ch * 0.72)}" rx="${r1(cw * 0.48)}" ry="${r1(ch * (heavy ? 0.26 : 0.22))}"/>`];
  const puffs = heavy ? 5 : 4 + Math.floor(rnd() * 2);
  const peak = 0.35 + rnd() * 0.3;
  for (let i = 0; i < puffs; i++) {
    const t = (i + 0.5) / puffs;
    const near = 1 - Math.min(1, Math.abs(t - peak) * (heavy ? 1.3 : 1.9));
    const r = ch * (heavy ? 0.27 + near * 0.15 : 0.22 + near * 0.27) * (0.9 + rnd() * 0.2);
    const cx = cw * (0.18 + t * 0.64) + (rnd() - 0.5) * cw * 0.03;
    const cy = Math.max(r, ch * 0.68 - r * 0.5);
    parts.push(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}"/>`);
  }
  return svg(cw, ch, `<defs><radialGradient id="c"><stop offset="0" stop-color="${color}"/><stop offset=".72" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><g fill="url(#c)" opacity="${alpha}">${parts.join("")}</g>`);
}

/** How long one cloud takes to cross the window, by depth: near, middle, far (seconds). */
export const CROSSING = { near: 80, mid: 140, far: 220 } as const;
/** Wind hurries every cloud by this much. */
const WINDY = 0.45;
/** Cloud boxes by depth: width as a share of the screen's width, height of its height. */
const CLOUD_SIZE = { near: [0.4, 0.2], mid: [0.3, 0.15], far: [0.2, 0.1] } as const;

/**
 * One cloud crossing the window right to left, entering and leaving at the edges, for ever.
 * `phase` (0–1) is how far across it is when the window opens, so a few are always in view.
 */
function drifter(seed: number, depth: keyof typeof CROSSING, top: number, phase: number, w: number, h: number, heavy: boolean, color: string, alpha: number, windy: boolean): SkyLayer {
  const [sw, sh] = CLOUD_SIZE[depth];
  const cw = Math.round(w * sw), ch = Math.round(h * sh);
  const duration = Math.round(CROSSING[depth] * (windy ? WINDY : 1) * 1000);
  return {
    name: "cloud", z: 3, left: 0, top: Math.round(h * top), width: cw, height: ch, opacity: 1,
    background: `${svgUrl(cloudShape(seed, cw, ch, heavy, color, alpha))} 0 0 / 100% 100% no-repeat`,
    frames: [{ transform: t3(w, 0) }, { transform: t3(-cw, 0) }],
    duration, delay: -Math.round(phase * duration), easing: "linear",
  };
}

/** A few birds as simple chevrons, gliding. */
function birdsSvg(bw: number, bh: number, color: string): string {
  const birds = [[0.12, 0.55, 1], [0.42, 0.3, 0.8], [0.7, 0.6, 0.9], [0.9, 0.38, 0.7]];
  const body = birds.map(([x, y, s]) => {
    const cx = bw * x, cy = bh * y, r = bh * 0.22 * s;
    return `<path d="M${r1(cx - r)} ${r1(cy - r * 0.35)} Q${r1(cx - r * 0.45)} ${r1(cy - r * 0.55)} ${r1(cx)} ${r1(cy + r * 0.1)} Q${r1(cx + r * 0.45)} ${r1(cy - r * 0.55)} ${r1(cx + r)} ${r1(cy - r * 0.35)}"/>`;
  }).join("");
  return svg(bw, bh, `<g fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</g>`);
}

/** Birds cross once every this many seconds, and take this long about it. */
export const BIRDS = { every: 95, crossing: 38 } as const;
/** A shooting star at night: once every this many seconds, gone in under a second. */
export const METEOR = { every: 130, peak: 0.6 } as const;

/** Rain leans one tile across for every four down: about fourteen degrees. */
const RAIN_STEPS = 4;

/** Where the sun stands: low in the east in the morning, higher by day, low in the west at dusk. */
const SUN: Record<Exclude<Phase, "natt">, [number, number]> = { morgen: [0.24, 0.36], dag: [0.68, 0.2], skumring: [0.76, 0.42] };

/**
 * The window for this weather at this time of day, on a `w` × `h` screen. Never more than
 * thirteen layers; the clock and its second hand make it fifteen at most.
 */
export function skyScene(kind: WeatherKind | null, phase: Phase, w: number, h: number): Scene {
  const mood = moodOf(kind);
  const p = palette(phase, mood);
  const L: SkyLayer[] = [];
  const night = phase === "natt";
  const u = Math.min(w, h);

  // Stars: clear or broken sky at night only. Two layers that barely breathe, out of step.
  if (night && (mood === "klar" || mood === "lett")) {
    for (const [i, n, dur] of [[0, 70, 9000], [1, 40, 13000]] as const) {
      L.push({
        name: "stars", z: 1, left: 0, top: 0, width: w, height: h * 0.55, opacity: i ? 0.75 : 0.9,
        background: `${svgUrl(starTile(11 + i * 7, w, Math.round(h * 0.55), n))} 0 0 / 100% 100% no-repeat`,
        frames: [{ opacity: i ? 0.45 : 0.6 }, { opacity: i ? 0.85 : 1 }], duration: dur, delay: -i * 4000, easing: "ease-in-out", alternate: true,
      });
    }
  }

  // The sun, or the moon. A pale disc through fog by day; none behind cloud or a storm.
  const showLight = mood === "klar" || mood === "lett" || (mood === "tåke" && !night);
  if (showLight && !night) {
    const [fx, fy] = SUN[phase as Exclude<Phase, "natt">];
    const s = Math.round(u * (phase === "dag" ? 0.9 : 1.1));
    const core = mood === "tåke" ? rgba("#ffffff", 0.55) : p.glow;
    const disc = phase === "dag" ? 0.05 : 0.06;
    L.push({
      name: "sun", z: 2, left: fx * w - s / 2, top: fy * h - s / 2, width: s, height: s, opacity: mood === "tåke" ? 0.7 : 1,
      background: `radial-gradient(closest-side, ${core} ${disc * 100 * 2}%, ${rgba(p.glow, mood === "tåke" ? 0.18 : 0.42)} ${disc * 100 * 2 + 3}%, ${rgba(p.glow, 0.12)} 30%, ${rgba(p.glow, 0)} 100%)`,
      frames: [{ transform: t3(0, 0) }, { transform: t3(-w * 0.015, h * 0.012) }], duration: 600_000, easing: "ease-in-out", alternate: true,
      // Its light breathes, slowly.
      also: { frames: [{ opacity: mood === "tåke" ? 0.7 : 1 }, { opacity: mood === "tåke" ? 0.55 : 0.82 }], duration: 7000, easing: "ease-in-out", alternate: true },
    });
  }
  if (showLight && night) {
    const s = Math.round(u * 0.5);
    L.push({
      name: "moon", z: 2, left: w * 0.74 - s / 2, top: h * 0.2 - s / 2, width: s, height: s, opacity: 1,
      background: `${svgUrl(moonSvg(s, p.glow))} 0 0 / 100% 100% no-repeat`,
      frames: [{ transform: t3(0, 0) }, { transform: t3(-w * 0.012, h * 0.01) }], duration: 600_000, easing: "ease-in-out", alternate: true,
      also: { frames: [{ opacity: 1 }, { opacity: 0.85 }], duration: 9000, easing: "ease-in-out", alternate: true },
    });
  }

  // Clouds. A grey sky keeps one slow soft band far behind; in front of it, single clouds cross
  // the window at three depths (near in about 80 s, far in nearly four minutes), started at
  // different points so a few are always in view. Wind hurries them.
  const windy = kind === "vind";
  const heavy = mood !== "lett";
  if (heavy && mood !== "klar" && mood !== "tåke") {
    const ch = Math.round(h * 0.3);
    L.push(pan("veil", 3, Math.round(h * -0.03), w, ch, cloudStrip(3, w, ch, 2, "banks", p.cloud, 0.4), windy ? 260 : 600, 0.7, 0));
  }
  // [seed, depth, top share, phase]
  const crossing: [number, keyof typeof CROSSING, number, number][] =
    mood === "lett" ? [[71, "far", 0.05, 0.15], [73, "far", 0.13, 0.65], [75, "near", 0.18, 0.35], [77, "near", 0.08, 0.85]]
    : mood === "grå" && (kind === "sky" || windy) ? [[71, "far", 0.04, 0.1], [73, "far", 0.12, 0.6], [79, "mid", 0.08, 0.35], [75, "near", 0.17, 0.2], [77, "near", 0.1, 0.72]]
    : mood === "grå" || mood === "storm" ? [[71, "far", 0.05, 0.3], [79, "mid", 0.1, 0.75], [75, "near", 0.16, 0.1]]
    : [];
  const cloudInk = heavy ? mix(p.cloud, p.bottom, 0.15) : p.cloud;
  for (const [seed, depth, top, phase] of crossing) {
    L.push(drifter(seed, depth, top, phase, w, h, heavy, cloudInk, heavy ? (depth === "near" ? 0.75 : 0.6) : (depth === "near" ? 0.95 : 0.8), windy));
  }

  // Small life, now and then. By day in fair or grey weather a few birds glide across, lifting
  // and dipping a little; on a clear night a faint shooting star, rarely.
  const calm = mood === "klar" || mood === "lett" || (mood === "grå" && (kind === "sky" || windy));
  if (!night && calm) {
    const bw = Math.round(u * 0.16), bh = Math.round(u * 0.07), y = h * 0.2;
    const ink = rgba(mix(p.near, p.top, 0.2), 0.75);
    const c = BIRDS.crossing / BIRDS.every;
    L.push({
      name: "birds", z: 3, left: 0, top: Math.round(y), width: bw, height: bh, opacity: 1,
      background: `${svgUrl(birdsSvg(bw, bh, ink))} 0 0 / 100% 100% no-repeat`,
      frames: [
        { transform: t3(w + 20, 0), offset: 0 }, { transform: t3(w * 0.66, -h * 0.03), offset: c * 0.33 },
        { transform: t3(w * 0.33, h * 0.01), offset: c * 0.66 }, { transform: t3(-bw - 20, -h * 0.04), offset: c },
        { transform: t3(-bw - 20, -h * 0.04), offset: 1 },
      ],
      duration: BIRDS.every * 1000, delay: -Math.round(BIRDS.every * 1000 * 0.8), easing: "linear",
    });
  }
  if (night && (mood === "klar" || mood === "lett")) {
    const len = Math.round(u * 0.22), x = w * 0.3, y = h * 0.12, run = u * 0.18, rot = "rotate(24deg) ";
    const at = 0.6;
    L.push({
      name: "meteor", z: 2, left: Math.round(x), top: Math.round(y), width: len, height: 2, opacity: 0,
      background: `linear-gradient(90deg, rgba(255,255,255,0), rgba(240,244,255,.9))`,
      frames: [
        { transform: rot + t3(0, 0), opacity: 0, offset: 0 }, { transform: rot + t3(0, 0), opacity: 0, offset: at },
        { transform: rot + t3(run * 0.3, 0), opacity: METEOR.peak, offset: at + 0.0015 },
        { transform: rot + t3(run, 0), opacity: 0, offset: at + 0.006 }, { transform: rot + t3(run, 0), opacity: 0, offset: 1 },
      ],
      duration: METEOR.every * 1000, delay: 0, easing: "linear",
    });
  }

  // The hills, three lines of them. They lean a few pixels over many minutes, so no ridge stands
  // on the same pixels all night. Fog lies in the valleys between them.
  const hill = (z: number, seed: number, top: number, lo: number, hi: number, color: string, drift: number, seconds: number, light = "", shade = 0.3): SkyLayer => {
    const hw = Math.round(w * (1 + drift + 0.01)), hh = h - Math.round(h * top);
    return {
      name: "hills", z, left: 0, top: Math.round(h * top), width: hw, height: hh, opacity: 1,
      background: `${svgUrl(ridge(seed, hw, hh, lo, hi, color, light, shade))} 0 0 / 100% 100% no-repeat`,
      frames: [{ transform: t3(0, 0) }, { transform: t3(-w * drift, 0) }], duration: seconds * 1000, easing: "ease-in-out", alternate: true,
    };
  };
  // Ridges (shares of the screen): far 0.40–0.50, middle 0.47–0.54, near 0.55–0.60. The clock
  // stands below the near ridge (it starts lower than 0.6 of the screen).
  L.push(hill(4, 21, 0.38, 0.03, 0.2, p.far, 0.02, 1100));
  if (mood === "tåke") {
    L.push(pan("haze", 5, Math.round(h * 0.22), w, Math.round(h * 0.3), hazeStrip(31, w, Math.round(h * 0.3), 3, p.air, 0.75), 520, 0.9, 0));
  }
  L.push(hill(5, 24, 0.44, 0.05, 0.18, p.mid, 0.03, 900));
  if (mood === "tåke") {
    L.push(pan("haze", 5, Math.round(h * 0.38), w, Math.round(h * 0.22), hazeStrip(37, w, Math.round(h * 0.22), 4, p.air, 0.85), 360, 1, 0.5));
  }
  L.push(hill(6, 27, 0.5, 0.1, 0.2, p.near, 0.05, 700, p.rim, 0.22));
  if (mood === "tåke") {
    L.push(pan("haze", 8, Math.round(h * 0.46), w, Math.round(h * 0.2), hazeStrip(41, w, Math.round(h * 0.2), 3, p.air, 0.1), 640, 1, 0.25));
  }

  // What falls. Rain fine and slanted; snow slow and soft; sleet one of each.
  const rainy = kind === "regn" || kind === "torden" || kind === "sludd";
  const snowy = kind === "snø" || kind === "sludd";
  if (rainy) {
    const c = night ? "#b9c4dc" : p.air;
    const slant = 1 / RAIN_STEPS;
    L.push(fall("rain", 7, w, h, 440, RAIN_STEPS, rainTile(51, 440, 440, 22, 28, 1.3, c, slant), 560, night ? 0.42 : 0.48));
    if (kind !== "sludd") L.push(fall("rain", 7, w, h, 380, RAIN_STEPS, rainTile(57, 380, 380, 10, 46, 1.8, c, slant), 900, night ? 0.5 : 0.58));
  }
  if (snowy) {
    L.push(fall("snow", 7, w, h, 380, 0, snowTile(61, 380, 34, 1.6, 2.8, p.air), 30, 0.8));
    if (kind !== "sludd") L.push(fall("snow", 7, w, h, 460, 0, snowTile(67, 460, 14, 3.2, 5.6, p.air), 55, 0.95));
  }

  // Thunder: a soft paling of the whole sky, twice in quick succession, once in a long while.
  if (kind === "torden") {
    L.push({
      name: "flash", z: 9, left: 0, top: 0, width: w, height: h, opacity: 0,
      background: `radial-gradient(120% 90% at 40% 0%, ${rgba("#e6ecff", 1)}, ${rgba("#e6ecff", 0.35)} 60%, ${rgba("#e6ecff", 0)})`,
      frames: [{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 0.13, offset: 0.604, easing: "ease-out" }, { opacity: 0, offset: 0.618 },
        { opacity: 0.07, offset: 0.624, easing: "ease-out" }, { opacity: 0, offset: 0.645 }, { opacity: 0, offset: 1 }],
      duration: 83_000, delay: 0, easing: "linear",
    });
  }

  return { phase, mood, kind, palette: p, sky: `linear-gradient(${p.top}, ${mix(p.top, p.bottom, 0.55)} 30%, ${p.bottom} 55%)`, layers: L };
}
