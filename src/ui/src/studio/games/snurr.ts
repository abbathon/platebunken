/**
 * Snurr: his record as a disc the size of the screen, and sixteen pads that bend it for as long as
 * he holds them (punch.ts has the rules, bend.ts the sound, hands.ts the two together).
 *
 * **The picture is the sound.** The disc is turned to where the needle is in the record (`headAt`,
 * at the moment he hears it), a bar to a turn. So a repeated beat jerks back a quarter turn, and
 * the plug pulled runs down as the music does. The rings on it are the record's own: drawn from its
 * samples, and what passes under the beak is what sounds. The needle is a flamingo's beak.
 *
 * Everything moves, nothing blinks: what a hit changes is place, size and angle, and the few large
 * changes of light (the water) swell over a quarter of a second.
 */
import type { Scene, World } from "./scenes.ts";
import { bendRecord, ctx, duck, recordT0, type Song } from "./sound.ts";
import { PadHolds } from "../holds.ts";
import { Bend, gateAt, wahAt } from "./bend.ts";
import { Hands, type Shot } from "./hands.ts";
import { DYKK, colOf, headAt, mod, wrap, type Deck } from "./punch.ts";

const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const deg = (r: number): number => (r * 180) / Math.PI;

// ── what is on his pads ────────────────────────────────────────────

const C = `fill="currentColor"`, L = `fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"`;
const bars = (n: number) => { const w = (52 - (n - 1) * (n > 4 ? 2.6 : 5)) / n; return Array.from({ length: n }, (_, k) => `<rect x="${6 + k * (w + (n > 4 ? 2.6 : 5))}" y="14" width="${w}" height="36" rx="${Math.min(6, w / 2)}" ${C}/>`).join(""); };
const plate = (x: number, y: number, r: number, o = 1) => `<g opacity="${o}"><circle cx="${x}" cy="${y}" r="${r}" ${C}/><circle class="hole" cx="${x}" cy="${y}" r="${r * 0.3}"/></g>`;
const PLUG = `<path d="M20 26h24v10a12 12 0 0 1-24 0z" ${C}/><path d="M26 26V12M38 26V12M32 48c0 8 12 4 12 12" ${L} stroke-width="6"/>`;
const SNAIL = `<path d="M6 52h44c6 0 9-6 8-14l-2-10" ${L} stroke-width="9"/><circle cx="26" cy="32" r="18" ${C}/><path d="M26 32a5 5 0 1 1 5 5 10 10 0 1 1 8-12" class="holeline" fill="none" stroke-width="4" stroke-linecap="round"/><path d="M55 26l-5-11M58 26l4-11" ${L} stroke-width="4"/>`;
/** By pad: the row nearest him first, as the pads count. */
const FACES: readonly string[] = [
  bars(1),
  `<path d="M11 38a21 21 0 0 1 42 0" ${L} stroke-width="9"/><path d="M0 34h22L11 52zM42 34h22L53 52z" ${C}/><circle cx="32" cy="48" r="9" ${C}/>`,
  `<path d="M5 20q9-10 18 0t18 0 18 0M5 35q9-10 18 0t18 0 18 0M5 50q9-10 18 0t18 0 18 0" ${L} stroke-width="7"/>`,
  plate(44, 40, 14, 0.5) + plate(23, 27, 19),
  bars(2),
  SNAIL,
  `<path d="M4 48V18h16v30h12V18h16v30h12" ${L} stroke-width="8"/>`,
  plate(54, 48, 7, 0.4) + plate(42, 40, 11, 0.65) + plate(22, 26, 18),
  bars(4),
  PLUG,
  `<ellipse cx="32" cy="32" rx="26" ry="22" ${C}/><ellipse class="hole" cx="32" cy="33" rx="17" ry="13"/><path d="M20 40q12-10 24 0-12 9-24 0z" ${C}/>`,
  `<path d="M8 56V32a24 24 0 0 1 48 0v24" ${L} stroke-width="7"/><path d="M21 56V34a11 11 0 0 1 22 0v22" ${L} stroke-width="6" opacity=".7"/>`,
  bars(8),
  `<path d="M14 44A21 21 0 1 0 16 18" ${L} stroke-width="9"/><path d="M5 4v26h26z" ${C}/>`,
  `<path d="M8 30c0-22 48-22 48 0l-1 6-13 2-2-10c-6-3-10-3-16 0l-2 10-13-2z" ${C}/><circle cx="32" cy="44" r="13" ${C}/><circle class="hole" cx="32" cy="44" r="5"/>`,
  plate(20, 22, 15) + plate(38, 34, 10.5, 0.8) + plate(50, 46, 7, 0.6) + plate(58, 56, 4.5, 0.45),
];

/** The chooser's key: the disc, a bit of it out, and the beak in it. */
export const SNURR_ICON = `<circle cx="28" cy="36" r="25" fill="var(--k1)"/><path d="M28 36L28 11A25 25 0 0 1 53 36z" class="ft"/><path d="M32 32V10a22 22 0 0 1 22 22z" fill="var(--k3)"/><circle cx="28" cy="36" r="9" fill="var(--k2)"/><circle cx="28" cy="36" r="2.5" class="ft"/>`
  + `<path d="M61 2c2 14-4 16-10 24" fill="none" stroke="var(--k2)" stroke-width="6" stroke-linecap="round"/><circle cx="50" cy="27" r="7" fill="var(--k2)"/><path d="M43 29l-5 13 12-8z" fill="var(--paper, #f5eee3)"/><circle cx="51" cy="26" r="2.2" class="ft"/>`;

// ── the disc, drawn once for each record ───────────────────────────

/** Its size on the canvas, and in the same measure where the rings begin and end. */
const WAX = 1100, RIM = 0.482, MIDDLE = 0.222, LABEL = 0.2;
/** How far from the middle the ring is that holds a moment of the record, `at` turns in, of `turns`. */
const ringAt = (at: number, turns: number): number => RIM - ((RIM - MIDDLE) * (at + 0.5)) / (turns + 1);

interface Colours { wax: string; groove: string; low: string; high: string; label: string; label2: string; ink: string; paper: string }

/** The record's own sound as a spiral, a bar to a turn: how far out it swells is how loud it is, the bright line its treble. */
function drawWax(song: Song, k: Colours): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = WAX;
  const g = c.getContext("2d")!, M = WAX / 2;
  const disc = (r: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.arc(M, M, r * WAX, 0, Math.PI * 2); g.fill(); };
  disc(0.498, k.groove); disc(0.493, k.wax);
  g.strokeStyle = k.groove; g.lineWidth = 1; g.globalAlpha = 0.35;
  for (let r = MIDDLE * WAX; r < RIM * WAX + 6; r += 5) { g.beginPath(); g.arc(M, M, r, 0, Math.PI * 2); g.stroke(); }
  g.globalAlpha = 1;

  const { buffer: b, bpm } = song, rate = b.sampleRate, turn = 240 / bpm, turns = b.duration / turn, STEP = 300;
  const n = Math.max(2, Math.round(turns * STEP)), low = new Float32Array(n), high = new Float32Array(n), d = b.getChannelData(0);
  // A plain one-pole split at about 300 Hz: the kick and the bass, and the rest.
  let y = 0, topL = 1e-6, topH = 1e-6;
  const a = 1 - Math.exp((-2 * Math.PI * 300) / rate);
  for (let i = 0, j = 0, l = 0, h = 0, m = 0; i < d.length; i++) {
    y += (d[i] - y) * a;
    l += y * y; h += (d[i] - y) ** 2; m++;
    if (i + 1 >= ((j + 1) * d.length) / n) {
      low[j] = Math.sqrt(l / m); high[j] = Math.sqrt(h / m);
      topL = Math.max(topL, low[j]); topH = Math.max(topH, high[j]);
      j++; l = h = m = 0;
    }
  }
  const track = ((RIM - MIDDLE) * WAX) / (turns + 1);
  const band = (e: Float32Array, top: number, wide: number, fill: string, bend: number) => {
    g.fillStyle = fill;
    // A turn at a time, so that a path never crosses itself.
    for (let t = 0; t < turns; t++) {
      const from = t * STEP, to = Math.min(n - 1, from + STEP);
      g.beginPath();
      const at = (i: number, side: number) => {
        const r = ringAt(i / STEP, turns) * WAX + side * Math.max(0.8, (e[Math.min(n - 1, i)] / top) ** bend * track * wide * 0.5);
        const th = (-2 * Math.PI * i) / STEP;
        g.lineTo(M + r * Math.cos(th), M + r * Math.sin(th));
      };
      for (let i = from; i <= to; i++) at(i, 1);
      for (let i = to; i >= from; i--) at(i, -1);
      g.fill();
    }
  };
  band(low, topL, 0.98, k.low, 0.6);
  band(high, topH, 0.6, k.high, 0.7);
  return c;
}

/** What is on the label: his cover, or a pattern that shows it turning. */
function drawLabel(img: HTMLImageElement | null, k: Colours): HTMLCanvasElement {
  const c = document.createElement("canvas"), S = 460, M = S / 2;
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = k.paper; g.beginPath(); g.arc(M, M, M, 0, 7); g.fill();
  g.save();
  g.beginPath(); g.arc(M, M, M - 7, 0, 7); g.clip();
  if (img?.naturalWidth) {
    const s = Math.max(S / img.naturalWidth, S / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
    g.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
  } else {
    g.fillStyle = k.label; g.fillRect(0, 0, S, S);
    g.fillStyle = k.label2; g.beginPath(); g.moveTo(M, M); g.arc(M, M, M, -0.6, 1.5); g.fill();
    g.fillStyle = k.paper; g.beginPath(); g.arc(M * 0.62, M * 0.62, 34, 0, 7); g.fill();
  }
  g.restore();
  g.fillStyle = k.paper; g.beginPath(); g.arc(M, M, 17, 0, 7); g.fill();
  g.fillStyle = k.ink; g.beginPath(); g.arc(M, M, 10, 0, 7); g.fill();
  return c;
}

// ── the scene ──────────────────────────────────────────────────────

const GHOSTS = 4;
/** The one pad that goes deeper the harder he bears down: Dykk, the row nearest him. */
const WATER = DYKK;

export function snurr(w: World): Scene {
  const el = html(`<div class="stage snurr">
    <div class="sky">${w.cover ? `<img src="${w.cover}" alt="">` : ""}</div>
    <i class="room"></i><div class="hallway">${"<i></i>".repeat(5)}</div>
    <div class="cord"><svg viewBox="0 0 520 300" aria-hidden="true"><path class="line" d=""/>
      <rect class="socket" x="16" y="96" width="124" height="124" rx="26"/><circle class="pin" cx="60" cy="158" r="9"/><circle class="pin" cx="98" cy="158" r="9"/>
      <g class="plug"><g class="pins"><rect x="2" y="132" width="44" height="13" rx="4"/><rect x="2" y="171" width="44" height="13" rx="4"/></g><rect class="grip" x="38" y="112" width="84" height="92" rx="28"/><path class="line" d="M62 136v44M82 136v44"/></g></svg></div>
    <div class="telephone"><svg viewBox="0 0 900 860" aria-hidden="true">
      <path class="base" d="M210 250h480c60 0 90 40 104 100l92 400c12 56-22 94-78 94H92c-56 0-90-38-78-94l92-400c14-60 44-100 104-100z"/>
      <path class="fork" d="M250 190h70v90h-70zM580 190h70v90h-70z"/>
      <path class="set" d="M40 150C40-10 860-10 860 150l-8 62c-4 26-20 38-46 34l-116-18c-24-4-36-20-34-44l4-44c-130-44-290-44-420 0l4 44c2 24-10 40-34 44L94 246c-26 4-42-8-46-34z"/></svg></div>
    <div class="ghosts">${"<canvas></canvas>".repeat(GHOSTS)}</div>
    <div class="disc"><div class="platter"><i class="waxes"></i><i class="cut"></i>
        <svg class="back" viewBox="0 0 100 100" aria-hidden="true">${[0, 120, 240].map((a) => `<g transform="rotate(${a} 50 50)"><path d="M50 15A35 35 0 0 1 80.3 32.5" /><path class="tip" d="M53 6v18L38 15z"/></g>`).join("")}</svg>
        <i class="label"></i></div>
      <i class="shine"></i>
      <svg class="eyes" viewBox="0 0 200 90" aria-hidden="true"><circle cx="52" cy="45" r="42"/><circle cx="148" cy="45" r="42"/><circle class="pu" cx="58" cy="52" r="19"/><circle class="pu" cx="142" cy="52" r="19"/></svg>
      <svg class="snail" viewBox="0 0 190 130" aria-hidden="true"><path class="foot" d="M10 118h132c26 0 38-20 34-48l-4-30"/><circle class="shell" cx="78" cy="66" r="52"/><path class="whorl" d="M78 66a14 14 0 1 1 14 14 30 30 0 1 1 24-36"/><path class="horn" d="M168 42l-14-32M176 42l12-32"/><circle class="tipp" cx="154" cy="10" r="7"/><circle class="tipp" cx="187" cy="10" r="7"/></svg></div>
    <div class="kick"><i></i><svg viewBox="0 0 130 100" aria-hidden="true"><path d="M58 4c8-6 18-2 20 8l46 70c4 10-6 16-14 10L96 82 82 96c-5 5-12 5-17 0L51 82 36 92c-8 6-18 0-14-10z"/></svg></div>
    <div class="bird"><svg class="legs" viewBox="0 0 420 1080" aria-hidden="true">
      <g class="stand"><path class="leg" d="M130 200V1040"/><path class="toe" d="M88 1062q42-46 84 0z"/></g><g class="stand"><path class="leg" d="M186 206V1040"/><path class="toe" d="M144 1062q42-46 84 0z"/></g></svg>
      <svg class="body" viewBox="0 0 420 1080" aria-hidden="true"><path class="tail" d="M330 96c44-54 78-50 74-6 28 8 14 46-24 62l-62 26z"/><ellipse class="egg" cx="196" cy="140" rx="156" ry="104"/><path class="wing" d="M150 120c60-46 160-34 214 30-44 66-150 82-206 30-18-18-22-44-8-60z"/></svg></div>
    <div class="neck"><svg viewBox="-120 -40 240 860" aria-hidden="true">
      <path class="throat" d="M0 0C96 150-92 420-4 640"/>
      <g class="head"><path class="billL" d="M-30 690L2 800l6-104z"/><path class="billU" d="M-46 668c0 60 20 104 48 132 24-32 40-76 38-132z"/><path class="tip" d="M-20 762c6 16 14 28 22 38 8-10 16-22 22-38z"/>
        <circle class="egg" cx="-3" cy="640" r="54"/><circle class="ey" cx="14" cy="632" r="21"/><circle class="pu" cx="19" cy="638" r="10"/><rect class="lid" x="-10" y="608" width="48" height="46" rx="20"/></g></svg></div>
    <div class="sea"><svg class="water" viewBox="0 0 3000 1400" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="snurr-sea" x1="0" y1="0" x2="0" y2="1"><stop class="near"/><stop class="far" offset="1"/></linearGradient></defs>
      <path fill="url(#snurr-sea)" d="M0 1400V22Q40-12 80 22${"t80 0".repeat(36)}V1400z"/></svg>${"<i></i>".repeat(9)}</div>
  </div>`);
  const $ = <T extends Element = HTMLElement>(s: string): T => el.querySelector<T>(s)!;
  const disc = $(".disc"), platter = $(".platter"), waxes = $(".waxes"), cutEl = $(".cut"), backEl = $<SVGElement>(".back"), label = $(".label"), eyes = $<SVGElement>(".eyes"), snail = $<SVGElement>(".snail");
  const ghosts = Array.from(el.querySelectorAll<HTMLCanvasElement>(".ghosts canvas")), ringEls = Array.from(el.querySelectorAll<HTMLElement>(".hallway i"));
  const neck = $(".neck"), bird = $(".bird"), leg2 = $<SVGElement>(".bird .stand:nth-child(2)"), birdBody = $<SVGElement>(".bird .body"), billL = $<SVGElement>(".billL"), lid = $<SVGElement>(".neck .lid");
  const kick = $(".kick"), shin = $(".kick i"), foot = $<SVGElement>(".kick svg"), sea = $(".sea"), wave = $<SVGElement>(".sea .water"), bubbles = Array.from(el.querySelectorAll<HTMLElement>(".sea > i"));
  const phoneEl = $(".telephone"), handset = $<SVGElement>(".telephone .set"), plug = $<SVGElement>(".plug"), pins = $<SVGElement>(".plug .pins"), line = $<SVGPathElement>(".cord > svg > .line");

  // ── the sound ──
  duck(1, 0.1);
  const { chain, undo } = bendRecord((c, record, out) => new Bend(c, record, out)), hands = new Hands(chain), holds = new PadHolds();
  /** One buffer of the sound card ahead: later than that and a fade would begin in its middle. */
  const LEAD = clamp((ctx.baseLatency || 0) + 0.002, 0.005, 0.025), soon = () => ctx.currentTime + LEAD;
  let song: Song | null = null, stopped = false;
  const songs = new Map<Deck, Song>(), covers = new Map<Deck, HTMLCanvasElement>();
  let labelPic: HTMLCanvasElement | null = null, colours: Colours | null = null;

  /** His own record can come in while he plays the demo beat (games.ts): from its own bar line. */
  const newSong = () => {
    if (w.record === song) return;
    const t0 = recordT0(), first = !song;
    song = w.record;
    const deck: Deck = { t0, len: song.buffer.duration, beat: 60 / song.bpm };
    hands.song(deck, song.buffer, first ? 0 : t0);
    if (colours) covers.set(deck, drawWax(song, colours));
    songs.set(deck, song);
  };
  newSong();

  // ── the picture ──
  /** Where everything is, in px: the disc fills the height of what his pads leave free. */
  const at = { W: 0, H: 0, D: 0, x: 0, y: 0, px: 0, py: 0, arm: 0 };
  const layout = () => {
    at.W = innerWidth - $(".room").offsetWidth; at.H = innerHeight;
    at.D = Math.min(at.H * 1.005, at.W * 0.75);
    at.x = at.W * 0.475; at.y = at.H * 0.5;
    at.px = at.x + at.D * 0.655; at.py = at.y - at.D * 0.36;
    at.arm = at.D * 0.725;
    const u = at.D / 1080;
    el.style.setProperty("--D", `${at.D}px`); el.style.setProperty("--u", String(u));
    bird.style.transform = `translate(${at.px - 128 * u}px, ${at.py - 128 * u}px) scale(${u})`;
  };
  const pickColours = () => {
    // The canvas knows no custom properties: the browser works them out.
    const p = document.createElement("i");
    el.append(p);
    const get = (v: string) => { p.style.color = v; return getComputedStyle(p).color; };
    colours = {
      wax: get("oklch(from var(--c3) 0.46 0.10 h)"), groove: get("oklch(from var(--c3) 0.35 0.09 h)"), low: get("var(--c1)"), high: get("oklch(from var(--c1) 0.96 0.035 h)"),
      label: get("var(--c2)"), label2: get("var(--c3)"), ink: get("var(--ink)"), paper: get("var(--paper)"),
    };
    p.remove();
  };
  let shown: HTMLCanvasElement | null = null;
  const showWax = (deck: Deck) => {
    const c = covers.get(deck);
    if (!c || c === shown || !labelPic) return;
    shown = c;
    waxes.replaceChildren(c);
    for (const [k, g] of ghosts.entries()) {
      const s = Math.round(WAX * 0.5 * 0.86 ** k);
      g.width = g.height = s;
      const p = g.getContext("2d")!, r = LABEL * s;
      p.drawImage(c, 0, 0, s, s); p.drawImage(labelPic, s / 2 - r, s / 2 - r, 2 * r, 2 * r);
    }
  };

  /** How much of each thing there is on the screen, 0..1, moving to where the sound is. */
  const has = { water: 0, gate: 0, wah: 0, phone: 0, one: 0, half: 0, hall: 0, on: 0, scratch: 0, slow: 0, stop: 0, back: 0, cut: 0 };
  let deepness = 0, pressed = 0, armR = RIM, thump = 0, cutShown: unknown = null, cordNow = "";
  /** Where the needle has been, for the echoes: each is the disc as it was that long ago. */
  const was: { t: number; p: number }[] = [];
  const wasAt = (t: number): number => { let k = was.length - 1; while (k > 0 && was[k].t > t) k--; return was[k]?.p ?? 0; };

  /** Only what changed is written: what stands still must not be painted again on an old laptop. */
  const now = new Map<Element, Record<string, string>>();
  const put = (e: HTMLElement | SVGElement, k: "transform" | "opacity" | "visibility", v: string): void => {
    let was = now.get(e);
    if (!was) now.set(e, (was = {}));
    if (was[k] !== v) { was[k] = v; e.style[k] = v; }
  };
  const n1 = (x: number): string => x.toFixed(2), px = (x: number): string => `${x.toFixed(1)}px`, op = (x: number): string => x.toFixed(3);
  /**
   * Not over three changes of light a second (WCAG 2.3.1), whatever his fists do: what is large and
   * light, or goes and comes, waits a fifth of a second before it turns round again.
   */
  const calmed = new Map<string, { v: unknown; t: number }>();
  const calm = <T>(key: string, v: T, t: number): T => {
    const c = calmed.get(key);
    if (!c || (c.v !== v && Math.abs(t - c.t) >= 0.2)) { calmed.set(key, { v, t }); return v; }
    return c.v as T;
  };

  let clock = 0, lastFrame = performance.now(), raf = 0;
  /** The audio clock as he hears it, smooth between the sound card's steps. */
  const heard = (dt: number): number => {
    const now = ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0);
    if (ctx.state !== "running") return clock;
    clock += dt;
    if (Math.abs(now - clock) > 0.06) clock = now; else clock += (now - clock) * 0.06;
    return clock;
  };

  const draw = (shot: Shot, t: number, dt: number) => {
    const { deck } = shot.head.cut ?? shot.head.turn ?? shot.head, pos = headAt(shot.head, t), turn = 4 * deck.beat, beat = (t - deck.t0) / deck.beat, u = at.D / 1080;
    showWax(deck);
    const to = (k: keyof typeof has, on: boolean, s = 0.08) => { const v = on ? 1 : 0; has[k] += (v - has[k]) * (1 - Math.exp(-dt / s)); if (Math.abs(has[k] - v) < 0.003) has[k] = v; return has[k]; };
    const kind = shot.head.turn?.kind, dykk = calm("dykk", shot.dykk, t), rom = calm("rom", shot.rom, t);
    for (const k of ["scratch", "slow", "stop", "back"] as const) to(k, calm("turn", kind, t) === k, 0.06);
    const water = to("water", dykk === "water", 0.12), phone = to("phone", dykk === "phone", 0.07), wah = to("wah", dykk === "wah", 0.05);
    to("gate", dykk === "gate", 0.04);
    const one = to("one", rom === "one"), half = to("half", rom === "half"), hall = to("hall", rom === "hall", 0.1), on = to("on", rom === "on");
    deepness += (pressed - deepness) * (1 - Math.exp(-dt / 0.1));
    thump *= Math.exp(-dt / 0.07);

    // Open and shut as the gate and the wah are, by the same curves.
    const shut = dykk === "gate" ? 1 - gateAt(mod(t - deck.t0, deck.beat / 2), deck.beat / 2) : 0, gate = shut * has.gate;
    const mouth = dykk === "wah" ? wahAt(mod(beat, 1)) * wah : 0;

    // The disc: where, how large, and turned to where the needle is.
    const echo = Math.max(one, half, on), sway = Math.sin(t * 1.1) * water;
    const s = (1 - 0.56 * phone) * (1 - 0.3 * hall) * (1 - 0.17 * echo) * (1 - 0.11 * gate) * (0.96 + 0.04 * (1 - wah) + 0.07 * mouth) * (1 - 0.02 * thump) * (1 - 0.1 * water * deepness);
    const x = at.x + at.D * (0.05 * echo + 0.012 * sway), y = at.y + at.D * (0.03 * echo + 0.1 * phone + water * (0.035 + 0.055 * deepness) + 0.006 * Math.sin(t * 1.7) * water);
    put(disc, "transform", `translate(${px(x)}, ${px(y)}) scale(${op(s * (1 + 0.02 * has.slow))}, ${op(s * (1 - 0.035 * has.slow))}) rotate(${n1(sway * 1.6)}deg)`);

    // The needle: as far in as the song has come, on the disc wherever that is now.
    const inwards = ringAt(wrap(deck, pos) / turn, deck.len / turn);
    armR += (inwards - armR) * (1 - Math.exp(-dt / 0.09));
    const dx = x - at.px, dy = y - at.py, d = Math.hypot(dx, dy), r = armR * at.D * s, len = at.arm;
    const swing = Math.acos(clamp((d * d + len * len - r * r) / (2 * d * len), -1, 1)), aim = Math.atan2(dy, dx) - swing;
    const nx = at.px + len * Math.cos(aim), ny = at.py + len * Math.sin(aim), under = deg(Math.atan2(ny - y, nx - x));
    put(neck, "transform", `translate(${px(at.px)}, ${px(at.py)}) rotate(${n1(deg(aim) - 90)}deg) scale(${op((len / 800) * (1 - 0.075 * gate))})`);
    put(platter, "transform", `rotate(${n1(under + (360 * pos) / turn)}deg)`);
    put(label, "transform", `scale(${op(1 + 0.34 * mouth)})`);

    // Hakk: the bit he repeats is lit on the disc, and the beak goes over it again and again.
    const c = calm("cut", shot.head.cut, t);
    if (c && c !== cutShown) { cutShown = c; cutEl.style.setProperty("--from", `${90 - (360 * (c.start + c.len)) / turn}deg`); cutEl.style.setProperty("--wide", `${(360 * c.len) / turn}deg`); }
    put(cutEl, "opacity", op(to("cut", c !== null, 0.03)));
    put(backEl, "opacity", op(has.back * 0.85));

    // The echoes: the disc as it was, further and further off.
    const gap = rom === "half" ? 0.5 : 0.75;
    was.push({ t, p: pos });
    if (was.length > 400) was.shift();
    for (const [k, g] of ghosts.entries()) {
      const a = (k ? Math.max(half, on) : echo) * (0.74 - 0.13 * k);
      put(g, "opacity", op(a));
      put(g, "visibility", a < 0.01 ? "hidden" : "visible");
      if (a < 0.01) continue;
      const away = (k + 1) * at.D, by = 0.5 + on * 0.35 * Math.sin(t * 1.3 - k * 0.7);
      put(g, "transform", `translate(${px(x - away * (0.135 + 0.02 * one) * Math.cos(by))}, ${px(y - away * 0.17 * Math.sin(by))}) scale(${op(s * 0.88 ** (k + 1))}) rotate(${n1(under + (360 * wasAt(t - (k + 1) * gap * deck.beat)) / turn)}deg)`);
    }
    for (const [k, i] of ringEls.entries()) {
      const f = mod(t / 2.4 + k / ringEls.length, 1);
      put(i, "opacity", op(hall * Math.sin(Math.PI * Math.min(1, f * 1.15)) * 0.75));
      if (hall) put(i, "transform", `translate(${px(x)}, ${px(y)}) scale(${op(0.62 + 1.5 * f * f)})`);
    }

    // The sea, to over the disc's upper edge, and deeper when he bears down.
    put(sea, "visibility", water ? "visible" : "hidden");
    if (water) {
      put(sea, "transform", `translateY(${px(at.H * (1.08 - water * (0.87 + 0.17 * deepness)) + 7 * Math.sin(t * 1.4) * water)})`);
      put(wave, "transform", `translateX(${px(-mod(t * 90, 320))})`);
      put(wave, "opacity", op(0.56 + 0.22 * deepness));
      for (const [k, b] of bubbles.entries()) {
        const f = mod(t * (0.24 + 0.05 * (k % 3)) + k * 0.37, 1), from = k % 3 === 0 ? nx : x + at.D * 0.42 * Math.sin(k * 2.4);
        put(b, "transform", `translate(${px(from + 14 * Math.sin(t * 3 + k * 2))}, ${px(at.H * 0.86 * (1 - f))}) scale(${op(0.5 + 0.7 * f)})`);
        put(b, "opacity", op(water * Math.min(1, (1 - f) * 5)));
      }
    }

    // The telephone, with the disc for a dial.
    put(phoneEl, "visibility", phone ? "visible" : "hidden");
    if (phone) {
      put(phoneEl, "opacity", op(Math.min(1, phone * 1.6)));
      put(phoneEl, "transform", `translate(${px(x)}, ${px(y)}) scale(${op(u * (0.6 + 0.5 * phone))})`);
      put(handset, "transform", `translateY(${px(-10 - 16 * Math.abs(Math.sin(Math.PI * beat)))}) rotate(${n1(3 * Math.sin(Math.PI * beat))}deg)`);
    }

    // The plug, out of the wall; the snail that sits on a slow record; the eyes of one that sings.
    const out = has.stop, ox = out * 150, oy = out * (34 + 6 * Math.sin(t * 9) * (1 - clamp((t - (shot.head.turn?.at ?? 0)) / 0.9)));
    put(plug, "transform", `translate(${px(ox)}, ${px(oy)}) rotate(${n1(out * 34)}deg)`);
    put(pins, "transform", `scaleX(${op(out)})`);
    const cord = `M${Math.round(118 + ox - 3 * out)} ${Math.round(158 + oy + 22 * out)}C${Math.round(260 + ox)} ${Math.round(170 + oy)} 420 380 690 -140`;
    if (cord !== cordNow) line.setAttribute("d", (cordNow = cord));
    put(snail, "opacity", op(Math.min(1, has.slow * 1.5)));
    if (has.slow) put(snail, "transform", `translate(-50%, -50%) translate(calc(var(--D) * ${op(-0.345 - 0.1 * (1 - has.slow))}), calc(var(--D) * ${op(-0.12 - 0.012 * Math.sin(beat * Math.PI))})) rotate(-70deg) scaleX(${op(1 + 0.05 * Math.sin(beat * Math.PI))})`);
    put(eyes, "opacity", op(Math.min(1, wah * 1.4)));
    if (wah) put(eyes, "transform", `translate(-50%, ${n1(40 * (1 - wah) - 14 * mouth)}%) scale(${op(0.7 + 0.3 * wah)})`);

    // Scratching, the bird has a foot on the disc: it pushes, the disc goes.
    const push = has.scratch;
    put(kick, "visibility", push ? "visible" : "hidden");
    put(leg2, "opacity", op(1 - Math.min(1, push * 2)));
    if (push) {
      const hx = at.px - at.D * 0.012, hy = at.py + at.D * 0.07, a = ((-8 + (0.9 * 360 * (pos - (shot.head.cut?.start ?? shot.head.turn?.from ?? pos))) / turn) * Math.PI) / 180, fr = at.D * 0.31 * s;
      const fx = x + fr * Math.cos(a), fy = y + fr * Math.sin(a) - (1 - push) * 160, dir = deg(Math.atan2(fy - hy, fx - hx)) - 90;
      put(kick, "opacity", op(Math.min(1, push * 2)));
      put(shin, "transform", `translate(${px(hx)}, ${px(hy)}) rotate(${n1(dir)}deg) scaleY(${op(Math.hypot(fx - hx, fy - hy) / 100)})`);
      put(foot, "transform", `translate(${px(fx)}, ${px(fy)}) translate(-50%, -20%) rotate(${n1(dir)}deg)`);
    }
    put(birdBody, "transform", `translateY(${px(-7 * Math.abs(Math.sin(Math.PI * beat)) * (1 - out))})`);
    put(billL, "transform", `rotate(${n1(26 * mouth + 7 * gate)}deg)`);
    // It sleeps on a record that has stopped, nearly on a slow one, and blinks now and then.
    const sleepy = kind === "stop" ? clamp((t - shot.head.turn!.at) / 0.7) : 0.55 * has.slow;
    put(lid, "transform", `scaleY(${op(Math.max(sleepy, mod(beat, 16) < 0.22 ? 1 : 0))})`);
  };

  const frame = () => {
    if (stopped) return;
    const ms = performance.now(), dt = Math.min(0.1, (ms - lastFrame) / 1000);
    lastFrame = ms;
    newSong();
    const t = heard(dt);
    // Paused, everything stands where it was.
    if (labelPic) draw(hands.shotAt(t), t, ctx.state === "running" ? dt : 0);
    raf = requestAnimationFrame(frame);
  };
  // Once it is on the page: the colours are the layer's, and the sizes the screen's.
  raf = requestAnimationFrame(() => {
    if (stopped) return;
    layout(); pickColours();
    const ready = (img: HTMLImageElement | null) => { if (stopped) return; labelPic = drawLabel(img, colours!); label.replaceChildren(labelPic); for (const [d, s] of songs) covers.set(d, drawWax(s, colours!)); };
    const img = el.querySelector<HTMLImageElement>(".sky img");
    if (img && !img.complete) { img.onload = () => ready(img); img.onerror = () => ready(null); } else ready(img?.naturalWidth ? img : null);
    frame();
  });
  addEventListener("resize", layout);

  // ── his hands ──
  let guests = 0;
  const lights = () => { for (let i = 0; i < 16; i++) w.hold(i, hands.sounding(i)); };
  const tick = setInterval(() => {
    for (const i of holds.tick(performance.now())) hands.letGo(i, soon());
    hands.settle(soon());
    lights();
  }, 20);
  /** Nothing he started goes on by itself: the page hidden, another window in front. */
  const allUp = () => { holds.clear(); hands.clear(soon()); lights(); };
  const hidden = () => { if (document.hidden) allUp(); };
  document.addEventListener("visibilitychange", hidden);
  addEventListener("blur", allUp);

  let shown2 = 0;
  /** The game's own move: two pads, one after the other, a beat each. His first hit ends it. */
  const showMove = (pads: readonly number[]) => {
    const mine = ++guests, beat = 60 / w.record.bpm;
    pads.forEach((i, k) => setTimeout(() => {
      if (mine !== guests || stopped || ctx.state !== "running") return;
      hands.press(i, soon()); hands.letGo(i, soon());
      lights();
    }, k * beat * 1500));
    for (const i of pads) w.call(i, true);
    setTimeout(() => { for (const i of pads) w.call(i, false); }, 2400);
  };

  return {
    el,
    board: { pad: (i) => ({ tone: (colOf(i) + 1) as 1 | 2 | 3 | 4, face: FACES[i] }), first: 8 },
    pad(i) {
      guests++;
      if (!holds.down(i, performance.now())) return;   // the same hold, going on
      if (i === WATER) pressed = 0;
      hands.press(i, soon());
      thump = 1;
      lights();
    },
    up(i) { holds.up(i, performance.now()); },
    press(i, v) {
      holds.press(i, performance.now());
      if (i !== WATER || !holds.has(i)) return;
      pressed = v;
      hands.press01(v, soon());
    },
    stop() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf); clearInterval(tick);
      document.removeEventListener("visibilitychange", hidden);
      removeEventListener("blur", allUp); removeEventListener("resize", layout);
      holds.clear();
      // Silent, then out of the way: by the audio clock, which stands still if he left a paused game.
      // The next game's record starts later than this (sound.ts `startRecord`).
      const c = ctx, over = c.currentTime + 0.05;
      chain.close(c.currentTime + 0.003);
      const off = () => { if (c.state === "closed") return; if (c.currentTime < over) setTimeout(off, 15); else { undo(); chain.free(); } };
      setTimeout(off, 50);
    },
    nudge() { if (!holds.held.length) showMove(shown2++ % 2 ? [2, 7] : [8, 13]); },
  };
}
