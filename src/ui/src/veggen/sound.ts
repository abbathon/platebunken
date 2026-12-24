/**
 * Silke: the record, drawn as light on her wall.
 *
 * The crate's visualiser (src/ui/src/visualiser.ts) is a spectrum analyser — bars, caps, a
 * scope — and it is right for a four-year-old's dark room. Her wall is a lit room with paint on
 * it, so this draws what light does on paint instead: three silk ribbons flowing sideways, their
 * thickness the spectrum mirrored out from the bass in the middle, a fine thread on the first
 * one that is the real waveform, and on each beat a ring that leaves the record that is playing.
 * Colour is the theme's own (--aura-2, --aura-3) and the playing cover's (--tint); the page
 * blends the canvas in with multiply by day and screen at dusk, so the ribbons read as stain
 * in plaster rather than as a picture laid on top.
 *
 * Same feed as the crate: squeezelite -v → platebunken-vis.py → ws://127.0.0.1:8786, loopback
 * only. The two pages share no module (plan §5.10), so this is its own small client. No feed
 * (a dev laptop, a record playing on another speaker) is no ribbons, never an error.
 *
 * Budget, on the XPS's UHD 630 at 4K: one canvas at CSS pixels (1920×1080 at scale 2, upscaled
 * by the compositor — the ribbons are soft and lose nothing), six filled paths, one stroke, a
 * few rings. No shadowBlur, no filters. Nothing is drawn while silent and settled.
 */

// Not named URL: Vite's asset links (verden.ts flags) are `new URL(…)` in the same bundle scope.
const VIS_URL = "ws://127.0.0.1:8786";
const BANDS = 48;
const WAVE = 64;
const SILENT_MS = 1500;
/** Points across the screen for each ribbon edge. Smooth enough with quadratic joins. */
const N = 72;

const target = new Float32Array(BANDS);
const spec = new Float32Array(BANDS);
const wave = new Float32Array(WAVE);
const prof = new Float32Array(N + 1);

let ws: WebSocket | null = null;
let retry = 0, retryTimer = 0;
let lastAudioAt = 0;
let bassAvg = 0, lastBeatAt = 0;

type Ring = { born: number; x: number; y: number };
const rings: Ring[] = [];

export type Stage = "wall" | "lytt";
export interface SilkOptions {
  canvas: HTMLCanvasElement;
  /** Where the playing record hangs right now, in CSS px, or null if it is not on screen. */
  origin: () => { x: number; y: number } | null;
  stage: () => Stage;
  /** On the wall: the line the silk runs along — through the middle of her covers, so it
   *  glows in the gaps between sleeves and never crosses a heading. */
  wallLine: () => number;
  /** The element whose custom properties carry the colours (#vg: --tint lives there). */
  palette: HTMLElement;
  /** True while something opaque covers the whole wall (Platebutikken): nothing is drawn under it (0.9.27). */
  covered?: () => boolean;
}

/** True while the laptop itself is playing and the feed says so. */
export const hearing = () => performance.now() - lastAudioAt < SILENT_MS;

function onFrame(buf: ArrayBuffer, origin: SilkOptions["origin"]): void {
  const b = new Uint8Array(buf);
  if (b.length < 1 + BANDS + WAVE) return;
  const now = performance.now();
  if (b[0] === 1) { lastAudioAt = now; wakeSilk(); }
  for (let i = 0; i < BANDS; i++) target[i] = b[0] ? b[1 + i] / 255 : 0;
  for (let i = 0; i < WAVE; i++) wave[i] = b[0] ? (b[1 + BANDS + i] - 128) / 128 : 0;
  // A beat is found in the data: the bass jumping well above its own recent average.
  const low = (target[0] + target[1] + target[2] + target[3]) / 4;
  if (low > bassAvg * 1.35 && low > 0.35 && now - lastBeatAt > 320) {
    lastBeatAt = now;
    const o = origin();
    if (o && rings.length < 5) rings.push({ born: now, ...o });
  }
  bassAvg = bassAvg * 0.9 + low * 0.1;
}

/** Starts the drawing if it has stopped (startSilk). */
let wakeSilk = (): void => { /* not started yet */ };

function connect(opts: SilkOptions): void {
  if (ws) return;
  try { ws = new WebSocket(VIS_URL); } catch { ws = null; return schedule(opts); }
  ws.binaryType = "arraybuffer";
  ws.onopen = () => { retry = 0; };
  ws.onmessage = (e) => onFrame(e.data as ArrayBuffer, opts.origin);
  ws.onclose = () => { ws = null; schedule(opts); };
}

/** Quiet back-off to every 30 s where there is no feed. */
function schedule(opts: SilkOptions): void {
  clearTimeout(retryTimer);
  retry = Math.min(retry + 1, 10);
  retryTimer = window.setTimeout(() => connect(opts), Math.min(30_000, 1000 * 2 ** retry));
}

// ── colours, read from the theme rather than restated here ──────────
let colours = { a: "#a9b8c4", b: "#c9bfb2", tint: "#9aa6ad", thread: "#14223b" };
let coloursAt = 0;
function readColours(el: HTMLElement): void {
  const cs = getComputedStyle(el);
  const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
  colours = { a: v("--aura-2", colours.a), b: v("--aura-3", colours.b), tint: v("--tint", colours.tint), thread: v("--thread", colours.thread) };
}

/** Band level at a point across the screen: bass in the middle, treble at both edges. */
function profile(): void {
  for (let k = 0; k <= N; k++) {
    const d = Math.abs(k / N - 0.5) * 2;           // 0 at the centre, 1 at an edge
    const f = Math.pow(d, 0.8) * (BANDS - 1);      // a little more room for the low end
    const i = Math.floor(f), t = f - i;
    prof[k] = spec[i] * (1 - t) + spec[Math.min(BANDS - 1, i + 1)] * t;
  }
}

/** A ribbon: a centre line that flows, and a thickness that is the music. */
function ribbon(g: CanvasRenderingContext2D, w: number, base: number, amp: number, thick: number, gain: number,
  phase: number, freq: number, fill: CanvasGradient, alpha: number): void {
  const top: number[] = [], bot: number[] = [];
  for (let k = 0; k <= N; k++) {
    const x = k / N;
    const y = base + amp * Math.sin(x * freq + phase) + amp * 0.35 * Math.sin(x * freq * 2.3 - phase * 1.7);
    // The ends taper to nothing, so a ribbon arrives from off-screen rather than being cut.
    const taper = Math.sin(Math.PI * x);
    const t = (thick + prof[k] * gain) * (0.25 + 0.75 * taper);
    top.push(y - t / 2); bot.push(y + t / 2);
  }
  const dx = w / N;
  g.beginPath();
  g.moveTo(0, top[0]);
  for (let k = 1; k < N; k++) g.quadraticCurveTo(k * dx, top[k], (k + 0.5) * dx, (top[k] + top[k + 1]) / 2);
  g.lineTo(w, top[N]);
  g.lineTo(w, bot[N]);
  for (let k = N - 1; k > 0; k--) g.quadraticCurveTo(k * dx, bot[k], (k - 0.5) * dx, (bot[k] + bot[k - 1]) / 2);
  g.lineTo(0, bot[0]);
  g.closePath();
  g.globalAlpha = alpha;
  g.fillStyle = fill;
  g.fill();
}

/** The waveform as a thread laid along the first ribbon's centre. */
function thread(g: CanvasRenderingContext2D, w: number, base: number, amp: number, phase: number, freq: number, lift: number, alpha: number): void {
  g.beginPath();
  for (let k = 0; k <= WAVE - 1; k++) {
    const x = k / (WAVE - 1);
    const taper = Math.sin(Math.PI * x);
    const y = base + amp * Math.sin(x * freq + phase) + amp * 0.35 * Math.sin(x * freq * 2.3 - phase * 1.7) + wave[k] * lift * taper;
    k ? g.lineTo(x * w, y) : g.moveTo(x * w, y);
  }
  g.globalAlpha = alpha;
  g.strokeStyle = colours.thread;
  g.lineWidth = 1.5;
  g.stroke();
}

/**
 * Start listening. It draws only while there is something to draw: the first sound starts the
 * frames, and once the last ribbon has faded they stop until the next sound. (They ran for the life
 * of the page, and cleared a 4K canvas 60 times a second in a silent room.) Nothing at all under
 * reduced motion (the dock's own playing mark still says it plays).
 */
export function startSilk(opts: SilkOptions): void {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  connect(opts);
  const g = opts.canvas.getContext("2d")!;
  let sized = "", fillA: CanvasGradient | null = null, fillB: CanvasGradient | null = null, fillC: CanvasGradient | null = null;
  let fillKey = "";
  let lastT = performance.now(), flow = 0, level = 0, stageMix = 0;

  let raf = 0, drawn = false;
  const again = () => { raf ||= requestAnimationFrame(frame); };
  wakeSilk = () => { if (!raf) lastT = performance.now(); again(); };
  const wipe = () => { rings.length = 0; if (drawn) { drawn = false; g.clearRect(0, 0, opts.canvas.width, opts.canvas.height); opts.canvas.style.opacity = "0"; } };

  const frame = (now: number) => {
    raf = 0;
    if (document.hidden) return; // the next sound tries again
    const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
    lastT = now;

    // Covered by the shop: stop at once rather than fade, so the GPU is not drawing what no one sees.
    if (opts.covered?.()) { level = 0; wipe(); return; }
    const on = hearing() && !reduce.matches;
    // The whole layer fades in and out, rather than ribbons popping on the first frame.
    level += ((on ? 1 : 0) - level) * Math.min(1, dt * (on ? 1.2 : 0.8));
    const lytt = opts.stage() === "lytt";
    stageMix += ((lytt ? 1 : 0) - stageMix) * Math.min(1, dt * 0.9);
    if (level < 0.004) { wipe(); if (on) again(); return; }
    again();
    drawn = true;
    opts.canvas.style.opacity = level.toFixed(3);

    const key = `${innerWidth}x${innerHeight}`;
    if (key !== sized) {
      sized = key;
      opts.canvas.width = innerWidth;
      opts.canvas.height = innerHeight;
      fillKey = "";
    }
    if (now - coloursAt > 1000) { coloursAt = now; readColours(opts.palette); }
    const w = opts.canvas.width, h = opts.canvas.height;
    const ck = `${w}|${colours.a}|${colours.b}|${colours.tint}`;
    if (ck !== fillKey) {
      fillKey = ck;
      const mk = (stops: string[]) => {
        const gr = g.createLinearGradient(0, 0, w, 0);
        stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
        return gr;
      };
      fillA = mk([colours.a, colours.tint, colours.b, colours.tint, colours.a]);
      fillB = mk([colours.b, colours.a, colours.tint, colours.a, colours.b]);
      fillC = mk([colours.tint, colours.b, colours.a, colours.b, colours.tint]);
    }

    const decay = Math.pow(0.9, dt * 60);
    let energy = 0;
    for (let i = 0; i < BANDS; i++) { spec[i] = Math.max(target[i] * (on ? 1 : 0), spec[i] * decay); energy += spec[i]; }
    profile();
    // Flow speeds up a little with the music, never much: silk, not a strobe.
    flow += dt * (0.22 + Math.min(1, energy / BANDS) * 0.5);

    g.clearRect(0, 0, w, h);
    // On the wall the ribbons run low, behind the shelves; in the listening scene they rise to
    // run behind the record itself, and grow.
    const base = opts.wallLine() * (1 - stageMix) + h * 0.44 * stageMix;
    const s = 1 + stageMix * 0.3;
    const u = Math.min(w, h);
    ribbon(g, w, base, u * 0.05 * s, u * 0.012, u * 0.16 * s, flow, 5.2, fillA!, 0.55);
    ribbon(g, w, base + u * 0.03, u * 0.07 * s, u * 0.006, u * 0.1 * s, -flow * 0.8 + 1.7, 3.9, fillB!, 0.45);
    ribbon(g, w, base - u * 0.025, u * 0.04 * s, u * 0.003, u * 0.06 * s, flow * 1.3 + 3.1, 7.1, fillC!, 0.4);
    thread(g, w, base, u * 0.05 * s, flow, 5.2, u * 0.05 * s, 0.35 + stageMix * 0.2);

    // Rings from the playing record on each beat: wide, thin, gone in under two seconds.
    g.strokeStyle = colours.tint;
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i], age = (now - r.born) / 1700;
      if (age >= 1) { rings.splice(i, 1); continue; }
      const e = 1 - Math.pow(1 - age, 3);
      g.globalAlpha = (1 - age) * 0.5;
      g.lineWidth = 2 + (1 - age) * 3;
      g.beginPath();
      g.arc(r.x, r.y, u * (0.08 + stageMix * 0.02 + e * (0.14 + stageMix * 0.36)), 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
}
