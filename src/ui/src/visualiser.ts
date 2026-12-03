/**
 * The visualiser: a spectrum analyser drawn full-screen behind the now-playing view.
 *
 * ARCHITECTURE §4.3 said "no visualiser". This reverses that on the parent's say-so, and it
 * stays the parent's choice: a setting (Utseende → Visualiser) picks one of three styles or
 * turns it off. It draws only on the now-playing view, only while the laptop itself is playing.
 *
 * Where the numbers come from: squeezelite on the kiosk runs with -v and copies its samples
 * into shared memory, and platebunken-vis.py (ansible/roles/kiosk) turns them into 48 bands
 * and a waveform, sent over ws://127.0.0.1:8786 about 30 times a second. Loopback only, so
 * on any other machine, or while Music Assistant plays to Sonos, there is nothing to draw and
 * this draws nothing. It never shows an error: no data is just no visualiser.
 *
 * Built to be cheap on the kiosk's old i915: about 50 fillRects and one polyline per frame, and
 * gradients built once per window size. No shadowBlur and no filters, which are what actually
 * cost frames on that GPU.
 *
 * And it rests. The frame loop used to run for as long as the crate or a sleeve was on screen,
 * clearing a full-screen canvas sixty times a second through every silent hour. Now it stops
 * once nothing sounds and the bars have fallen, and starts again with the first frame that
 * carries sound (`onFrame`) or the first studio hit (`wakeVisualiser`).
 */

export const VIS_MODES = ["off", "regnbue", "signal", "puls"] as const;
export type VisMode = (typeof VIS_MODES)[number];

const URL = "ws://127.0.0.1:8786";
const BANDS = 48;
const WAVE = 64;
/** Without a frame for this long, the music has stopped (or the feed has): fall quiet. */
const SILENT_MS = 1500;

const target = new Float32Array(BANDS);   // the latest frame
const spec = new Float32Array(BANDS);     // what is drawn: fast attack, slower release
const wave = new Float32Array(WAVE);
const peak = new Float32Array(BANDS), peakHold = new Float32Array(BANDS), peakVel = new Float32Array(BANDS);

let mode: VisMode = "off";
let active = false;
let ws: WebSocket | null = null;
let retry = 0, retryTimer = 0;
let lastAudioAt = 0;
let raf = 0;
/** The frame loop is going. False while resting: active, but nothing to draw. */
let running = false;
let canvas: HTMLCanvasElement | null = null;

// Beats, found in the data rather than known: a jump in the bass well above its recent average.
let bassAvg = 0, lastBeatAt = 0, beatCount = 0, seenBeat = -1;
let hueShift = 0, hueTarget = 0;

/**
 * A second source of bars: the studio's instruments (studio/engine.ts), which play in this page
 * and never reach squeezelite's feed. Drawn on top of the record's bars, band by band, so a pad
 * hit shows over a playing record and on its own. Null when the studio is off.
 */
type ExtraSource = (bands: Float32Array, wave: Float32Array) => boolean;
let extra: ExtraSource | null = null;
const extraBands = new Float32Array(BANDS);
const extraWave = new Float32Array(WAVE);
export function setExtraSource(src: ExtraSource | null): void {
  extra = src;
}

const bass = () => (spec[0] + spec[1] + spec[2] + spec[3]) / 4;
const playing = () => performance.now() - lastAudioAt < SILENT_MS;

function onFrame(buf: ArrayBuffer): void {
  const b = new Uint8Array(buf);
  if (b.length < 1 + BANDS + WAVE) return;
  const now = performance.now();
  if (b[0] === 1) { lastAudioAt = now; start(); }
  for (let i = 0; i < BANDS; i++) target[i] = b[0] ? b[1 + i] / 255 : 0;
  for (let i = 0; i < WAVE; i++) wave[i] = b[0] ? (b[1 + BANDS + i] - 128) / 128 : 0;
  const low = (target[0] + target[1] + target[2] + target[3]) / 4;
  if (low > bassAvg * 1.35 && low > 0.35 && now - lastBeatAt > 280) { beatCount++; lastBeatAt = now; }
  bassAvg = bassAvg * 0.9 + low * 0.1;
}

function connect(): void {
  if (ws || !active) return;
  try {
    ws = new WebSocket(URL);
  } catch {
    ws = null;
    return schedule();
  }
  ws.binaryType = "arraybuffer";
  ws.onopen = () => { retry = 0; };
  ws.onmessage = (e) => onFrame(e.data as ArrayBuffer);
  ws.onclose = () => { ws = null; schedule(); };
}

/** Back off to every 30 s on a machine with no feed (a dev laptop): quiet, never an error. */
function schedule(): void {
  clearTimeout(retryTimer);
  if (!active) return;
  retry = Math.min(retry + 1, 10);
  retryTimer = window.setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry));
}

function disconnect(): void {
  clearTimeout(retryTimer);
  if (ws) { ws.onclose = null; ws.close(); ws = null; }
}

/**
 * Called after every render. `nowPlaying` is true while the now-playing view is on screen.
 * The canvas, the socket and the animation loop all exist only while both hold.
 */
export function syncVisualiser(next: VisMode, nowPlaying: boolean): void {
  mode = next;
  const want = mode !== "off" && nowPlaying;
  if (want === active) return;
  active = want;
  if (active) {
    canvas = Object.assign(document.createElement("canvas"), { className: "vis", ariaHidden: "true" });
    sized = "";
    document.body.insertBefore(canvas, document.getElementById("app"));
    connect();
    start();
  } else {
    cancelAnimationFrame(raf);
    running = false;
    disconnect();
    canvas?.remove();
    canvas = null;
    delete document.body.dataset.vis;
  }
}

/** Start the frame loop if it is wanted and resting. Cheap to call on every audio frame. */
function start(): void {
  if (!active || running) return;
  running = true;
  lastT = performance.now();
  raf = requestAnimationFrame(tick);
}

/**
 * Something outside the record's feed is about to sound: a studio hit (main.ts). The studio's
 * bars are read in the frame loop itself, so a resting loop would never see them start.
 */
export function wakeVisualiser(): void {
  start();
}

/** Should the loop keep going? Only while something sounds or the bars are still falling. */
export const keepDrawing = (sounding: boolean, energy: number): boolean => sounding || energy >= 0.01;

let lastT = 0;
function tick(now: number): void {
  if (!active || !canvas) { running = false; return; }
  const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  const record = playing();
  const studio = extra?.(extraBands, extraWave) ?? false;
  const on = record || studio;
  if (studio && !record) wave.set(extraWave);
  // Text gets its scrim only while bars are actually behind it.
  if (on) document.body.dataset.vis = mode; else delete document.body.dataset.vis;

  const decay = Math.pow(0.86, dt * 60);
  let energy = 0;
  for (let i = 0; i < BANDS; i++) {
    const v = Math.max(record ? target[i] : 0, studio ? extraBands[i] : 0);
    spec[i] = Math.max(v, spec[i] * decay);
    if (spec[i] >= peak[i]) { peak[i] = spec[i]; peakHold[i] = now + 380; peakVel[i] = 0; }
    else if (now > peakHold[i]) { peakVel[i] += 2.2 * dt; peak[i] = Math.max(spec[i], peak[i] - peakVel[i] * dt); }
    energy += spec[i] + peak[i];
  }
  const g = canvas.getContext("2d")!;
  size(g, canvas);
  g.clearRect(0, 0, canvas.width, canvas.height);
  // Silent and settled: the canvas is clear, and the loop rests until there is sound again.
  if (!keepDrawing(on, energy)) { running = false; return; }
  raf = requestAnimationFrame(tick);
  if (energy < 0.01) return;   // sound has begun but the bars have not risen yet
  if (beatCount !== seenBeat) { seenBeat = beatCount; hueTarget += mode === "puls" ? 47 : 18; }
  hueShift += (hueTarget - hueShift) * Math.min(1, 0.08 * dt * 60);
  if (mode === "regnbue") regnbue(g, canvas.width, canvas.height);
  else if (mode === "signal") signal(g, canvas.width, canvas.height);
  else if (mode === "puls") puls(g, canvas.width, canvas.height);
}

let sized = "";
let heat: CanvasGradient | null = null;
let gaps: CanvasPattern | null = null;
function size(g: CanvasRenderingContext2D, c: HTMLCanvasElement): void {
  const key = `${innerWidth}x${innerHeight}`;
  if (key === sized) return;
  sized = key;
  c.width = innerWidth;
  c.height = innerHeight;
  const h = innerHeight;
  // Signal: one vertical gradient for every bar, so colour says height: green, yellow, red.
  heat = g.createLinearGradient(0, h, 0, h * 0.2);
  heat.addColorStop(0, "#19e65a"); heat.addColorStop(0.5, "#c8f019"); heat.addColorStop(0.72, "#ffd400");
  heat.addColorStop(0.88, "#ff7a00"); heat.addColorStop(1, "#ff1e3c");
  // Signal: horizontal gaps cut through the bars make LED segments.
  const p = Object.assign(document.createElement("canvas"), { width: 4, height: 10 });
  const pg = p.getContext("2d")!;
  pg.fillStyle = "#000";
  pg.fillRect(0, 7, 4, 3);
  gaps = g.createPattern(p, "repeat");
}

/** The real waveform, drawn as an oscilloscope trace. */
function scope(g: CanvasRenderingContext2D, x0: number, x1: number, y: number, amp: number): void {
  g.beginPath();
  for (let k = 0; k < WAVE; k++) {
    const px = x0 + (x1 - x0) * (k / (WAVE - 1)), py = y + wave[k] * amp;
    k ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.stroke();
}

/** Regnbue: full-width bars, hue sweeping across the range and drifting on the beat. */
function regnbue(g: CanvasRenderingContext2D, w: number, h: number): void {
  const colW = w / BANDS, maxH = h * 0.72;
  for (let i = 0; i < BANDS; i++) {
    const hue = (i / BANDS * 300 + hueShift) % 360;
    const bh = spec[i] * maxH;
    g.fillStyle = `hsl(${hue} 95% ${42 + spec[i] * 18}%)`;
    g.fillRect(i * colW + 2, h - bh, colW - 4, bh);
    g.fillStyle = `hsl(${hue} 100% 82%)`;
    g.fillRect(i * colW + 2, h - peak[i] * maxH - 10, colW - 4, 5);
  }
}

/** Signal: LED segments coloured by height, white caps, a green scope across the top. */
function signal(g: CanvasRenderingContext2D, w: number, h: number): void {
  const m = 40, colW = w / m, maxH = h * 0.72;
  g.fillStyle = heat!;
  for (let i = 0; i < m; i++) {
    const v = spec[Math.floor(i * BANDS / m)];
    g.fillRect(i * colW + 3, h - v * maxH, colW - 6, v * maxH);
  }
  g.globalCompositeOperation = "destination-out";
  g.fillStyle = gaps!;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "source-over";
  g.fillStyle = "#f4f4f4";
  for (let i = 0; i < m; i++) g.fillRect(i * colW + 3, h - peak[Math.floor(i * BANDS / m)] * maxH - 9, colW - 6, 4);
  g.strokeStyle = "#3dff7a";
  g.lineWidth = 2;
  g.globalAlpha = 0.8;
  scope(g, 0, w, h * 0.12, h * 0.07);
  g.globalAlpha = 1;
}

/** Puls: mirrored from the centre, floor and ceiling, palette turning hard on every beat. */
function puls(g: CanvasRenderingContext2D, w: number, h: number): void {
  const colW = w / (BANDS * 2), hh = h * 0.42;
  g.globalAlpha = bass() * 0.16;
  g.fillStyle = `hsl(${hueShift % 360} 90% 50%)`;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
  for (let i = 0; i < BANDS; i++) {
    const v = spec[i], hue = (hueShift + i * 6) % 360;
    const xs = [w / 2 + i * colW, w / 2 - (i + 1) * colW];
    g.fillStyle = `hsl(${hue} 100% ${45 + v * 15}%)`;
    for (const x of xs) {
      g.fillRect(x + 2, h - v * hh, colW - 4, v * hh);
      g.fillRect(x + 2, 0, colW - 4, v * hh * 0.6);
    }
    g.fillStyle = `hsl(${(hue + 180) % 360} 100% 80%)`;
    for (const x of xs) g.fillRect(x + 2, h - peak[i] * hh - 8, colW - 4, 4);
  }
  g.strokeStyle = `hsl(${(hueShift + 120) % 360} 100% 70%)`;
  g.lineWidth = 3;
  g.globalAlpha = 0.7;
  scope(g, 0, w, h * 0.5, h * 0.12);
  g.globalAlpha = 1;
}
