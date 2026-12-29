// "Treff tonen", in Synge: the notes of a tune come towards her as bars, and her voice is a creature
// that rises and falls with it. What she hits is painted in light. SingStar's idea, drawn and written
// here: no code or picture of any such game is in it (docs/research/45-singstar-karaoke.md §2).
//
// The page plays the band itself (tonerBand.ts), as one sound that is made before it starts, so the
// bars and the music cannot drift apart. The rules are in tonerLogic.ts: any octave, near enough,
// nothing lost, and no judgement. The tunes are in tonerSanger.ts: only those that are free, and the
// bars say do, re, mi, because the words are not ours.
//
//   her microphones ─► synge.ts (Voice, pitch) ─► BandEar, which knows what the band plays ─► Take
//   band + tune ─► level ─► synge.ts `out`: her speaker's volume, and her room's ceiling
//
// Drawing: one canvas, and only while a tune runs. The chooser, a pause and the last card stand still.
//
// Keys: arrows and Enter choose · Space pause · G the tune in the band on and off · N easier or not ·
// Esc one step back.
import { hzToMidi } from "../studio/games/voicefx.ts";
import { whoSings } from "./syngeLys.ts";
import { GUIDE, makeBand, type Band } from "./tonerBand.ts";
import { BandEar, partsOf } from "./tonerEar.ts";
import { LAG_S, LETT, LINE_LIT, Lag, NAVN, Take, VANLIG, offBy, ros, sagt, toneAt, tuneOf, type Tune } from "./tonerLogic.ts";
import { SANGER } from "./tonerSanger.ts";

export interface TonerHost {
  sound(): Promise<AudioContext>;
  /** Under her speaker's volume and her room's ceiling. */
  out(): AudioNode;
  mics(): { rms: number; hz: number | null; spectrum(db: Float32Array<ArrayBuffer>): void }[];
  /** Opened, closed, or one step on: the way-back button says where Esc goes. */
  changed(open: boolean): void;
  /** She sang just now: the wall stays awake. */
  sang(): void;
}

const W = 1707, H = 700, PAD = 84;
/** Where "now" is on the stage, and how fast the bars come (a second is this many pixels). */
const NOW = 430, V = 250;
const BAR = 46, BALL = 38, SIDE = 128;
const GOLD = "oklch(.87 .17 88)", INK = "#14121c", PAPER = "#fff7ea";
const LEVEL_KEY = "veggen.toner.vanlig", GUIDE_KEY = "veggen.toner.stille", LAG_KEY = "veggen.toner.sent";

let host: TonerHost, root: HTMLElement;
let shown: "" | "velg" | "spill" | "ferdig" = "";
let at = 0;
let vanlig = false, stille = false;
/** The tune that is on. `from`: the context's time when it began; `held`: where it stands while paused. */
let run: {
  tune: Tune; take: Take; band: Band; ctx: AudioContext; srcs: AudioBufferSourceNode[]; bus: GainNode; guide: GainNode;
  from: number; held: number | null; off: number | null; ears: BandEar[]; an: AnalyserNode; db: Float32Array<ArrayBuffer>; two: boolean; line: number; litLines: string[];
  voices: Voice[]; sparks: Spark[]; raf: number; last: number;
} | null = null;
interface Voice { /** Where the creature is drawn, and where it wants to be, in MIDI. */ y: number; want: number; loud: number; mouth: number; sings: boolean; quietS: number; offS: number; dir: number; trail: { t: number; m: number; w: number }[] }
interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; colour: string }
let lag: Lag;
/** Grows with every start and stop: a band that is ready too late is not played. */
let turn = 0;

const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const rm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* this visit only */ } };
const light = (hue: number, l = 0.82, c = 0.14) => `oklch(${l} ${c} ${hue})`;

export const tonerOpen = () => shown !== "";
/** Where Esc goes from here, for the button at the top left. */
export const tonerBack = (): string => (shown === "velg" ? "Synge" : "Sangene");

export function initToner(h: TonerHost, el: HTMLElement): void {
  host = h; root = el;
  vanlig = read(LEVEL_KEY) === "1"; stille = read(GUIDE_KEY) === "1";
  lag = new Lag(Number(read(LAG_KEY) ?? LAG_S) || LAG_S);
  root.addEventListener("click", onClick);
}

// ── the chooser ───────────────────────────────────────────────────────
/** The tune drawn as its own bars: what the card shows is what comes. */
function picture(i: number): string {
  const s = SANGER[i].song, midis = s.notes.map((n) => n.midi), lo = Math.min(...midis), hi = Math.max(...midis), k = 300 / s.length, y = (m: number) => 92 - ((m - lo) / Math.max(1, hi - lo)) * 78;
  return `<svg viewBox="0 0 300 104" aria-hidden="true">${s.notes.map((n) => `<rect x="${(n.pos * k).toFixed(1)}" y="${y(n.midi).toFixed(1)}" width="${Math.max(3, n.len * k - 1.6).toFixed(1)}" height="9" rx="4.5"/>`).join("")}</svg>`;
}
function choose(focus = at): void {
  stop();
  shown = "velg"; at = focus;
  root.hidden = false; root.dataset.at = "velg";
  root.innerHTML = `<header class="tn-hode"><h1>Treff tonen</h1><p>Syng «la» eller do, re, mi. Hver strek er en tone.</p></header>
    <div class="tn-sanger">${SANGER.map((s, i) => `<button type="button" data-tn-sang="${i}" style="--h1:${s.hue[0]};--h2:${s.hue[1]}">${picture(i)}<b>${esc(s.song.title)}</b><span>${esc(s.ord)}</span></button>`).join("")}</div>`;
  root.querySelector<HTMLElement>(`[data-tn-sang="${at}"]`)?.focus({ preventScroll: true });
  host.changed(true);
}
export const openToner = (): void => choose();
export function closeToner(): void {
  if (!shown) return;
  stop();
  shown = ""; root.hidden = true; root.innerHTML = "";
  host.changed(false);
}

// ── one tune ──────────────────────────────────────────────────────────
async function play(i: number): Promise<void> {
  stop();
  const mine = ++turn, sang = SANGER[i], tune = tuneOf(sang);
  shown = "spill"; at = i;
  root.dataset.at = "spill";
  root.style.setProperty("--h1", String(sang.hue[0])); root.style.setProperty("--h2", String(sang.hue[1]));
  root.innerHTML = `<div class="tn-scene" aria-hidden="true"><i></i><i></i></div>
    <header class="tn-hode"><h1>${esc(sang.song.title)}</h1><p data-tn-status role="status">Bandet stemmer …</p></header>
    <div class="tn-valg"><button type="button" data-tn="lett">${levelText()}</button><button type="button" data-tn="guide" aria-pressed="${!stille}">Melodi<kbd>G</kbd></button><button type="button" data-tn="pause" data-tn-pause>Pause<kbd>Mellomrom</kbd></button></div>
    <div class="tn-linjer" data-tn-linjer>${tune.lines.map((l) => `<i${tune.tones[l.from].gold ? " data-gold" : ""} style="flex:${(l.t1 - l.t0).toFixed(2)}"><b></b></i>`).join("")}</div>
    <canvas data-tn-canvas aria-hidden="true"></canvas>
    <p class="tn-ros" data-tn-ros aria-live="polite"></p>
    <div class="tn-pause" data-tn-stopp hidden><p>Pause</p><button type="button" data-tn="pause">Syng videre</button></div>`;
  $<HTMLElement>("[data-tn-pause]").focus({ preventScroll: true });
  host.changed(true);
  fitToner();
  let ctx: AudioContext, band: Band;
  try { ctx = await host.sound(); band = await makeBand(ctx, tune); }
  catch (e) {
    console.info(`[toner] band: ${(e as Error).message}`);
    if (mine === turn) $("[data-tn-status]").textContent = "Bandet kom ikke. Prøv en gang til.";
    return;
  }
  if (mine !== turn) return;
  const bus = ctx.createGain(), guide = ctx.createGain();
  guide.gain.value = stille ? 0 : GUIDE;
  guide.connect(bus); bus.connect(host.out());
  // The same look at the band as at the microphones (voice.ts), so that the two can be compared.
  const an = ctx.createAnalyser();
  an.fftSize = 2048; an.smoothingTimeConstant = 0; bus.connect(an);
  const first = tune.tones[0].midi, voice = (): Voice => ({ y: first, want: first, loud: 0, mouth: 0, sings: false, quietS: 9, offS: 0, dir: 0, trail: [] });
  run = { tune, take: new Take(tune, vanlig ? VANLIG : LETT), band, ctx, srcs: [], bus, guide, from: 0, held: 0, off: null, ears: [new BandEar(), new BandEar()], an, db: new Float32Array(an.frequencyBinCount), two: false, line: 0, litLines: [], voices: [voice(), voice()], sparks: [], raf: 0, last: 0 };
  status(); go();
}
const levelText = () => `<span${vanlig ? "" : " data-on"}>Lett</span><span${vanlig ? " data-on" : ""}>Vanlig</span><kbd>N</kbd>`;

/** Play on from where it stands. */
function go(): void {
  const r = run;
  if (!r || r.held === null) return;
  const at = r.held;
  r.held = null; r.off = null;
  r.from = r.ctx.currentTime + 0.12 - at;
  r.srcs = [[r.band.band, r.bus], [r.band.guide, r.guide]].map(([b, to]) => {
    const s = r.ctx.createBufferSource();
    s.buffer = b as AudioBuffer; s.connect(to as AudioNode); s.start(r.ctx.currentTime + 0.12, at);
    return s;
  });
  r.bus.gain.cancelScheduledValues(0); r.bus.gain.setValueAtTime(0, r.ctx.currentTime); r.bus.gain.setTargetAtTime(1, r.ctx.currentTime + 0.1, 0.02);
  r.last = performance.now();
  $<HTMLElement>("[data-tn-stopp]").hidden = true;
  r.raf = requestAnimationFrame(frame);
}
function halt(): void {
  const r = run;
  if (!r || r.held !== null) return;
  // It goes on a little before where it stopped: she needs a breath and a run-up.
  r.held = Math.max(0, now(r) - 1.4);
  silence(r);
  cancelAnimationFrame(r.raf);
}
function silence(r: NonNullable<typeof run>): void {
  r.bus.gain.setTargetAtTime(0, r.ctx.currentTime, 0.03);
  for (const s of r.srcs) { try { s.stop(r.ctx.currentTime + 0.2); } catch { /* ended */ } }
  r.srcs = [];
}
function stop(): void {
  turn++;
  const r = run;
  if (!r) return;
  run = null;
  cancelAnimationFrame(r.raf); silence(r);
  setTimeout(() => { r.guide.disconnect(); r.bus.disconnect(); }, 400);
}
export function tonerPause(want?: boolean): void {
  if (shown !== "spill" || !run) return;
  const halted = run.held !== null;
  if (want === halted) return;
  if (halted) { go(); $<HTMLElement>("[data-tn-pause]").focus({ preventScroll: true }); return; }
  halt();
  const c = $<HTMLElement>("[data-tn-stopp]");
  c.hidden = false; c.querySelector("button")!.focus({ preventScroll: true });
}
/** The tune's time that is heard now. The sound's clock moves in steps, the screen's does not: one leads, the other is held to it. */
function now(r: NonNullable<typeof run>): number {
  if (r.held !== null) return r.held;
  const real = r.ctx.currentTime - r.from - (r.ctx.outputLatency || 0), p = performance.now() / 1000;
  if (r.off === null || Math.abs(real - p - r.off) > 0.08) r.off = real - p;
  else r.off += (real - p - r.off) * 0.04;
  return p + r.off;
}
function status(): void {
  const el = root.querySelector("[data-tn-status]");
  if (!el || !run) return;
  const n = host.mics().length, text = n ? run.tune.sang.ord : "Venter på mikrofonen …";
  if (el.textContent !== text) el.textContent = text;
}

/** Thirty times a second (synge.ts, guard): what the microphones hear, held against the tune. */
export function tonerHear(dt: number): void {
  const r = run;
  if (!r || r.held !== null || !dt) return;
  const e = now(r), mics = host.mics().slice(0, 2);
  status();
  r.an.getFloatFrequencyData(r.db);
  const band = partsOf(r.db, r.ctx.sampleRate);
  const heard = mics.map((m, k) => { m.spectrum(r.db); return { sings: r.ears[k].hear(partsOf(r.db, r.ctx.sampleRate), band, dt), rms: m.rms, hz: m.hz }; });
  const who = whoSings(heard), midis = heard.map((h, k) => (who[k] && h.hz ? hzToMidi(h.hz) : null)), t = e - lag.value, tones = r.tune.tones;
  if (midis.some((m) => m !== null)) host.sang();
  if (midis[1] != null && e > r.tune.start) r.two = true;
  // One voice is enough to learn how late the microphone is: the first that sings.
  lag.hear(e, midis.find((m) => m !== null) ?? null);
  const lit = r.take.hear(t, dt, midis);
  if (lit >= 0) burst(r, lit, midis);
  const i = toneAt(tones, t), n = tones[i < 0 ? tones.length - 1 : i];
  r.voices.forEach((v, k) => {
    const m = midis[k] ?? null;
    v.sings = m !== null; v.loud = v.sings ? Math.min(1, mics[k].rms * 6) : 0;
    if (m === null) {
      v.quietS += dt; v.offS = 0;
      // Quiet, it waits at the height of the tone that comes.
      if (v.quietS > 0.5) v.want = n.midi;
      return;
    }
    v.quietS = 0;
    const off = offBy(m, n.midi), on = Math.abs(off) <= r.take.tol;
    // On the tone it is drawn to the bar; beside it, it hangs as far off as she is.
    v.want = n.midi + (on ? off * 0.2 : off);
    v.offS = on || t < n.t ? 0 : v.offS + dt; v.dir = off < 0 ? 1 : -1;
  });
  const l = r.tune.lines[r.line];
  if (l && t > l.t1 + 0.15) { over(r, r.line); r.line++; }
  if (e > r.tune.end + 1.3) finish(r);
}
/** A line is over: its lamp, a word when it went well, and what it said of the delay. */
function over(r: NonNullable<typeof run>, k: number): void {
  const part = r.take.line(k), i = $("[data-tn-linjer]").children[k] as HTMLElement;
  i.querySelector<HTMLElement>("b")!.style.transform = `scaleX(${part.toFixed(2)})`;
  i.toggleAttribute("data-lit", part >= LINE_LIT);
  store(LAG_KEY, lag.learn(r.tune.tones).toFixed(3));
  const word = ros(part, k), el = $("[data-tn-ros]");
  if (!word) return;
  el.textContent = word;
  el.getAnimations().forEach((a) => a.cancel());
  el.animate(rm() ? [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }] : [{ opacity: 0, transform: "translateY(26px) scale(.86)" }, { opacity: 1, transform: "none", offset: 0.16 }, { opacity: 1, transform: "none", offset: 0.76 }, { opacity: 0, transform: "translateY(-14px)" }], { duration: 1500, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" });
}
function finish(r: NonNullable<typeof run>): void {
  const said = sagt(r.take, r.two ? 2 : 1), next = (at + 1) % SANGER.length;
  stop();
  shown = "ferdig"; root.dataset.at = "ferdig";
  root.innerHTML = `<section class="tn-kort" role="dialog" aria-label="Sangen er ferdig"><h1>${esc(said.head)}</h1><canvas data-tn-kart aria-hidden="true"></canvas><p>${esc(said.more) || "&nbsp;"}</p>
    <div class="tn-videre"><button type="button" data-tn-sang="${next}" data-first><small>Neste sang</small>${esc(SANGER[next].song.title)}</button><button type="button" data-tn="igjen">Syng den igjen</button><button type="button" data-tn="alle">Alle sangene</button></div></section>`;
  map($<HTMLCanvasElement>("[data-tn-kart]"), r.take, r.tune);
  root.querySelector<HTMLElement>("[data-first]")!.focus({ preventScroll: true });
  if (!rm()) $(".tn-kort").animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], { duration: 340, easing: "cubic-bezier(.16,1,.3,1)" });
  host.changed(true);
}
/** The whole tune, and what she lit in it. */
function map(cv: HTMLCanvasElement, take: Take, tune: Tune): void {
  const w = 1240, h = 230, s = 1.5, g = cv.getContext("2d")!;
  cv.width = w * s; cv.height = h * s; g.scale(s, s);
  const [h1, h2] = tune.sang.hue, k = w / (tune.end - tune.start), y = (m: number) => h - 22 - ((m - tune.low) / Math.max(1, tune.high - tune.low)) * (h - 44);
  tune.tones.forEach((n, i) => {
    const lit = take.lit(i), both = new Set(take.stripes[i].map((x) => x.who)).size > 1, second = !both && take.stripes[i][0]?.who === 1;
    g.fillStyle = lit ? (n.gold ? GOLD : light(second ? h2 : h1)) : "rgb(255 247 234 / .2)";
    pill(g, (n.t - tune.start) * k, y(n.midi) - 7, Math.max(5, n.d * k - 2), 14); g.fill();
    if (lit && both) { g.fillStyle = light(h2); g.fillRect((n.t - tune.start) * k + 4, y(n.midi), Math.max(1, n.d * k - 10), 5); }
  });
}

// ── the picture ───────────────────────────────────────────────────────
let scale = 1;
/** As sharp as the screen is, up to one and a half: more is work for nothing. */
export function fitToner(): void {
  const cv = root.querySelector<HTMLCanvasElement>("[data-tn-canvas]");
  if (!cv) return;
  scale = Math.min(1.5, Math.max(0.75, (cv.getBoundingClientRect().width / W) * devicePixelRatio));
  cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
}
function pill(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void { g.beginPath(); g.roundRect(x, y, Math.max(1, w), h, Math.min(h, Math.max(1, w)) / 2); }

function burst(r: NonNullable<typeof run>, i: number, midis: readonly (number | null)[]): void {
  if (rm()) return;
  const n = r.tune.tones[i], [h1, h2] = r.tune.sang.hue, colour = n.gold ? GOLD : light(midis[0] != null ? h1 : h2, 0.88), many = n.gold ? 16 : 9;
  for (let k = 0; k < many && r.sparks.length < 70; k++) {
    const a = (k / many) * 2 * Math.PI + i, v = 130 + ((k * 73) % 170);
    r.sparks.push({ x: NOW, y: yOf(r.tune, n.midi), vx: Math.cos(a) * v - 60, vy: Math.sin(a) * v - 40, age: 0, life: 0.55 + ((k * 37) % 30) / 100, size: n.gold ? 9 : 6, colour });
  }
}
const yOf = (t: Tune, midi: number) => H - PAD - ((midi - t.low + 1) / (t.high - t.low + 2)) * (H - 2 * PAD);

function frame(): void {
  const r = run;
  if (!r || r.held !== null) return;
  r.raf = requestAnimationFrame(frame);
  const cv = root.querySelector<HTMLCanvasElement>("[data-tn-canvas]"), g = cv?.getContext("2d");
  if (!cv || !g) return;
  const p = performance.now(), dt = Math.min(0.05, (p - r.last) / 1000), e = now(r), { tune, take } = r, [h1, h2] = tune.sang.hue;
  r.last = p;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, W, H);
  // How far into a beat we are, 1 on it and 0 just before the next.
  const beat = Math.max(0, 1 - (((e % tune.beatS) + tune.beatS) % tune.beatS) / tune.beatS) ** 2, still = rm();

  // The rows of the scale, and where do is now: it climbs with the key.
  let up = 0;
  tune.keys.forEach((k, i) => { up = i ? up + (k.up - up) * Math.max(0, Math.min(1, (e - k.t) / 0.9)) : k.up; });
  const steps = [0, 2, 4, 5, 7, 9, 11], rows: { y: number; step: number; midi: number }[] = [];
  for (let oct = 48; oct <= 72; oct += 12) steps.forEach((s, step) => { const midi = oct + s; if (midi >= tune.low - 0.5 && midi <= tune.high - tune.keys.at(-1)!.up + 0.5) rows.push({ y: yOf(tune, midi + up), step, midi: midi + up }); });
  g.lineWidth = 2;
  for (const o of rows) { g.strokeStyle = o.step === 0 ? "rgb(255 247 234 / .2)" : "rgb(255 247 234 / .075)"; g.beginPath(); g.moveTo(SIDE, o.y); g.lineTo(W, o.y); g.stroke(); }

  // Now: a column of light that breathes with the band.
  const col = g.createLinearGradient(NOW - 70, 0, NOW + 70, 0);
  col.addColorStop(0, "transparent"); col.addColorStop(0.5, light(h1, 0.85, 0.1)); col.addColorStop(1, "transparent");
  g.globalAlpha = 0.13 + (still ? 0 : 0.15 * beat); g.fillStyle = col; g.fillRect(NOW - 70, 0, 140, H); g.globalAlpha = 1;

  // The bars.
  const t = e - lag.value, cur = toneAt(tune.tones, t), first = toneAt(tune.tones, e - NOW / V), last = e + (W - NOW) / V;
  g.font = "700 25px Lexend, sans-serif"; g.textBaseline = "middle"; g.textAlign = "center";
  for (let i = Math.max(0, first - 1); first >= 0 && i < tune.tones.length && tune.tones[i].t < last; i++) {
    const n = tune.tones[i], x = NOW + (n.t - e) * V, w = n.d * V - 5, y = yOf(tune, n.midi), lit = take.lit(i), colour = n.gold ? GOLD : light(h1), soon = i === cur;
    const nx = tune.tones[i + 1];
    if (nx && nx.phrase === n.phrase) { g.strokeStyle = "rgb(255 247 234 / .16)"; g.lineWidth = 3; g.beginPath(); g.moveTo(x + w - 6, y); g.lineTo(NOW + (nx.t - e) * V + 6, yOf(tune, nx.midi)); g.stroke(); }
    if (lit) { g.globalAlpha = 0.2; g.fillStyle = colour; pill(g, x - 9, y - BAR / 2 - 9, w + 18, BAR + 18); g.fill(); g.globalAlpha = 1; }
    pill(g, x, y - BAR / 2, w, BAR);
    g.fillStyle = n.gold ? "oklch(.36 .07 88)" : light(h1, 0.33, 0.06); g.fill();
    if (take.stripes[i].length) {
      const both = new Set(take.stripes[i].map((s) => s.who)).size > 1;
      g.save(); g.clip();
      for (const s of take.stripes[i]) {
        // The delay is taken off where it is judged, so the paint lies where the tone was.
        const a = NOW + (s.from - e) * V, b = NOW + (s.to - e) * V, half = both ? BAR / 2 : BAR;
        g.fillStyle = s.who ? light(h2) : colour;
        g.fillRect(a, y - BAR / 2 + (both && s.who ? half : 0), b - a, half);
      }
      g.fillStyle = "rgb(255 255 255 / .22)"; g.fillRect(x, y - BAR / 2, w, BAR * 0.36);
      g.restore();
      pill(g, x, y - BAR / 2, w, BAR);
    }
    g.lineWidth = soon ? 5 : 3; g.strokeStyle = soon ? PAPER : lit ? colour : n.gold ? "oklch(.72 .13 88)" : light(h1, 0.62, 0.1); g.stroke();
    if (w > 40) { g.fillStyle = take.stripes[i].some((s) => s.from <= n.t + 0.12) ? INK : PAPER; g.fillText(NAVN[n.step], x + Math.min(w / 2, 34), y + 2); }
  }

  // Sparks.
  for (const s of r.sparks) {
    s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 420 * dt;
    g.globalAlpha = Math.max(0, 1 - s.age / s.life); g.fillStyle = s.colour;
    g.beginPath(); g.arc(s.x, s.y, s.size * (1 - 0.6 * s.age / s.life), 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  r.sparks = r.sparks.filter((s) => s.age < s.life);

  // Her voice.
  const n = host.mics().length;
  r.voices.forEach((v, k) => {
    if (k && !r.two && !v.sings) return;
    v.y += (v.want - v.y) * (1 - Math.exp(-dt * (v.sings ? 20 : 5)));
    v.mouth += ((v.sings ? 0.35 + v.loud * 0.65 : 0) - v.mouth) * (1 - Math.exp(-dt * 22));
    if (v.sings) v.trail.push({ t: e, m: v.y, w: 7 + v.loud * 15 });
    while (v.trail.length && v.trail[0].t < e - (NOW - SIDE) / V) v.trail.shift();
    // Two who sing the same tone stand one behind the other, not one on top of the other.
    const colour = light(k ? h2 : h1, 0.86), at = NOW - (k ? BALL * 1.9 : 0);
    g.strokeStyle = colour; g.lineCap = "round";
    for (let i = 1; i < v.trail.length; i++) {
      const a = v.trail[i - 1], b = v.trail[i];
      if (b.t - a.t > 0.09) continue;
      const age = (e - b.t) * V / (NOW - SIDE);
      g.globalAlpha = 0.75 * (1 - age); g.lineWidth = b.w * (1 - 0.6 * age);
      g.beginPath(); g.moveTo(at + (a.t - e) * V, yOf(tune, a.m)); g.lineTo(at + (b.t - e) * V + 1, yOf(tune, b.m)); g.stroke();
    }
    g.globalAlpha = 1;
    creature(g, at, Math.max(BALL, Math.min(H - BALL, yOf(tune, v.y))), colour, v, n > 0, still ? 0 : beat);
  });

  // Every edge fades into the room: nothing is cut off.
  g.globalCompositeOperation = "destination-out";
  for (const [x0, y0, x1, y1] of [[SIDE - 40, 0, SIDE + 70, 0], [W, 0, W - 170, 0], [0, 0, 0, 70], [0, H, 0, H - 70]]) {
    const f = g.createLinearGradient(x0, y0, x1, y1);
    f.addColorStop(0, "#000"); f.addColorStop(1, "transparent");
    g.fillStyle = f; g.fillRect(Math.min(x0, x1 === x0 ? 0 : x1) - (x0 === SIDE - 40 ? SIDE : 0), Math.min(y0, y1), x1 === x0 ? W : Math.abs(x1 - x0) + (x0 === SIDE - 40 ? SIDE : 0), y1 === y0 ? H : 70);
  }
  g.globalCompositeOperation = "source-over";

  // What the rows are called.
  const target = cur >= 0 ? tune.tones[cur] : null;
  for (const o of rows) {
    const on = !!target && Math.abs(target.midi - o.midi) < 0.6;
    g.font = `${on ? 700 : 500} ${on ? 32 : 24}px Lexend, sans-serif`; g.fillStyle = on ? (target.gold ? GOLD : light(h1, 0.88)) : "rgb(255 247 234 / .5)";
    g.fillText(NAVN[o.step], 80, o.y + 2);
  }
  // Counted in.
  const left = Math.ceil((tune.start - e) / tune.beatS - 1e-6);
  if (left >= 1 && left <= 4 && e > 0) {
    const into = 1 - ((tune.start - e) / tune.beatS - (left - 1));
    g.font = "700 150px Lexend, sans-serif"; g.fillStyle = PAPER; g.globalAlpha = 1 - into * 0.75;
    g.save(); g.translate(NOW + 190, H / 2); g.scale(1.15 - 0.2 * into, 1.15 - 0.2 * into); g.fillText(String(left), 0, 0); g.restore(); g.globalAlpha = 1;
  }
}
/** Her voice's own face: the mouth is as open as she is loud, and an arrow says which way when she is beside the tone. */
function creature(g: CanvasRenderingContext2D, x: number, y: number, colour: string, v: Voice, here: boolean, beat: number): void {
  g.save(); g.translate(x, y);
  const s = v.sings ? 1 + v.loud * 0.12 : 0.94 + beat * 0.03;
  g.save(); g.scale(s, s);
  g.globalAlpha = v.sings ? 0.28 : 0; g.fillStyle = colour; g.beginPath(); g.arc(0, 0, BALL + 13, 0, 7); g.fill();
  g.globalAlpha = here ? 1 : 0.4;
  g.beginPath(); g.arc(0, 0, BALL, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
  g.fillStyle = PAPER; for (const e of [-13, 13]) { g.beginPath(); g.arc(e, -9, 9.5, 0, 7); g.fill(); }
  // It looks ahead, where the tones come from.
  g.fillStyle = INK; for (const e of [-13, 13]) { g.beginPath(); g.arc(e + 4, -8, 4.8, 0, 7); g.fill(); }
  g.beginPath();
  if (v.mouth > 0.06) { g.ellipse(2, 15, 11 + v.mouth * 3, 3 + v.mouth * 11, 0, 0, 7); g.fill(); }
  else { g.lineWidth = 4.5; g.lineCap = "round"; g.arc(2, 8, 10, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke(); }
  g.restore();
  if (v.offS > 0.4) {
    // Up or down, in shape and in word: never "wrong".
    const d = v.dir, top = -d * (BALL + 30);
    g.strokeStyle = PAPER; g.lineWidth = 8; g.lineCap = g.lineJoin = "round";
    g.beginPath(); g.moveTo(-17, top + d * 8); g.lineTo(0, top - d * 8); g.lineTo(17, top + d * 8); g.stroke();
    g.fillStyle = PAPER; g.font = "700 24px Lexend, sans-serif"; g.textAlign = "center"; g.fillText(d > 0 ? "høyere" : "lavere", 0, top - d * 32);
  }
  g.restore();
}

// ── input ─────────────────────────────────────────────────────────────
function onClick(ev: MouseEvent): void {
  const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-tn-sang],[data-tn]");
  if (!b || !shown) return;
  ev.stopPropagation();
  if (b.dataset.tnSang) { void play(Number(b.dataset.tnSang)); return; }
  const what = b.dataset.tn;
  if (what === "pause") tonerPause();
  else if (what === "guide") setGuide();
  else if (what === "lett") setLevel();
  else if (what === "igjen") void play(at);
  else if (what === "alle") choose();
}
function setGuide(): void {
  stille = !stille; store(GUIDE_KEY, stille ? "1" : "0");
  root.querySelector('[data-tn="guide"]')?.setAttribute("aria-pressed", String(!stille));
  if (run) run.guide.gain.setTargetAtTime(stille ? 0 : GUIDE, run.ctx.currentTime, 0.04);
}
/** Easier or not. In the middle of a tune it counts from here on. */
function setLevel(): void {
  vanlig = !vanlig; store(LEVEL_KEY, vanlig ? "1" : "0");
  const b = root.querySelector('[data-tn="lett"]');
  if (b) b.innerHTML = levelText();
  if (run) run.take.tol = vanlig ? VANLIG : LETT;
}
/** Every key while this is up, but the speaker's volume (synge.ts). */
export function tonerKey(k: string): void {
  if (k === "Escape" || k === "Backspace" || k === "h") { if (shown === "velg") closeToner(); else choose(); return; }
  if (shown === "spill") { if (k === "g") setGuide(); else if (k === "n") setLevel(); }
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[k];
  if (!step) return;
  const all = Array.from(root.querySelectorAll<HTMLElement>(shown === "velg" ? "[data-tn-sang]" : shown === "ferdig" ? ".tn-videre button" : ".tn-valg button")), was = all.indexOf(document.activeElement as HTMLElement);
  if (was < 0) { all[0]?.focus(); return; }
  if (shown !== "velg" && Math.abs(step) > 1) return;
  all[was + step]?.focus({ preventScroll: true });
}
