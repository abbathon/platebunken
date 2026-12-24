/**
 * The sound of the full-screen games (games.ts), in plain Web Audio on the studio's own context.
 *
 *   notes, crowd, his mic ─► master ─► analyser (Konsert's lights) ─► engine.gameIn
 *   the record's loop ─► recordBus ─┘
 *
 * `bindSound` hangs this graph on the studio engine when a game starts (engine.ts `gameIn`), so a
 * game is held to the studio's limiter and ceiling and follows the speaker's volume like the pads.
 * The bindings below are live: everything that imports `ctx` sees the engine's context.
 *
 * "The record" is his record from the kiosk's tape (deck.ts), or until the tape has enough of it,
 * a demo groove rendered here from the CC0 samples in one of three styles.
 */
import { chop, render, type Slice } from "../chop.ts";

export let ctx: AudioContext;
export let master: GainNode;
export let analyser: AnalyserNode;
/** The record's own bus, so a game can duck it under what he plays. */
export let recordBus: GainNode;

/** Build the games' graph on `context`, into `out`; again on another context (the studio turned off and on). */
export function bindSound(context: AudioContext, out: AudioNode): void {
  if (ctx === context) return;
  ctx = context;
  cache.clear();
  noiseBuf = null;
  master = ctx.createGain();
  master.gain.value = 0.9;
  analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.7;
  master.connect(analyser).connect(out);
  recordBus = ctx.createGain();
  recordBus.connect(master);
  recordSource = null;
  sources.clear();
}

const BASE = "/studio/samples/";
const cache = new Map<string, AudioBuffer>();
export async function sample(path: string): Promise<AudioBuffer> {
  const hit = cache.get(path);
  if (hit) return hit;
  const r = await fetch(BASE + path);
  const b = await ctx.decodeAudioData(await r.arrayBuffer());
  cache.set(path, b);
  return b;
}

export interface PlayOpts { when?: number; gain?: number; rate?: number; dest?: AudioNode; offset?: number; duration?: number }
export function play(buf: AudioBuffer, o: PlayOpts = {}): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = o.rate ?? 1;
  const g = ctx.createGain();
  g.gain.value = o.gain ?? 1;
  s.connect(g).connect(o.dest ?? master);
  const t = Math.max(ctx.currentTime, o.when ?? 0);
  if (o.duration !== undefined) s.start(t, o.offset ?? 0, o.duration);
  else s.start(t, o.offset ?? 0);
  return s;
}

/** A pitched note from the piano or marimba recordings (nearest root, by rate). */
export const ROOTS: Record<string, [string, number][]> = {
  piano: [["C2", 36], ["G2", 43], ["C3", 48], ["G3", 55], ["C4", 60], ["G4", 67], ["C5", 72], ["G5", 79], ["C6", 84]],
  marimba: [["G2", 43], ["B2", 47], ["F3", 53], ["C4", 60], ["G4", 67], ["B4", 71], ["F5", 77], ["C6", 84]],
};
export async function note(inst: "piano" | "marimba", n: number, o: PlayOpts = {}): Promise<void> {
  const roots = ROOTS[inst];
  let best = roots[0];
  for (const r of roots) if (Math.abs(r[1] - n) < Math.abs(best[1] - n)) best = r;
  const buf = await sample(`${inst}/${best[0]}.ogg`);
  const s = play(buf, { ...o, rate: 2 ** ((n - best[1]) / 12) });
  if (inst === "piano") s.stop(Math.max(ctx.currentTime, o.when ?? 0) + 1.6);
}

// ── the record ─────────────────────────────────────────────────────

export interface Song {
  buffer: AudioBuffer;
  bpm: number;
  /** Where in the buffer the first beat is, in seconds. */
  downbeat: number;
  name: string;
}

/** How a demo record goes: its tempo, its chords and bass (by bar), and how busy the drums are. */
export interface Style { bpm: number; chords: number[][]; bass: number[]; feel: "slow" | "mid" | "fast" }
export const STYLES: Record<"sol" | "hav" | "skog", Style> = {
  // C Am F G, laid back.
  sol: { bpm: 84, chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], bass: [36, 45, 41, 43], feel: "slow" },
  // Am F C G, the first demo.
  hav: { bpm: 100, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], bass: [45, 41, 36, 43], feel: "mid" },
  // Dm Bb F C, quick.
  skog: { bpm: 124, chords: [[62, 65, 69], [58, 62, 65], [53, 57, 60], [60, 64, 67]], bass: [38, 46, 41, 48], feel: "fast" },
};

/**
 * A demo record: eight bars of drums, a bass line and piano chords from the CC0 set, rendered
 * once offline. Stand-ins for the Qobuz record playing on the kiosk, at three tempos.
 */
export async function demoRecord(st: Style = STYLES.hav, name = "demo"): Promise<Song> {
  const { bpm } = st, beat = 60 / bpm, bars = 8, sr = 44100;
  const off = new OfflineAudioContext(2, Math.ceil(bars * 4 * beat * sr), sr);
  const load = async (p: string) => off.decodeAudioData(await (await fetch(BASE + p)).arrayBuffer());
  const [kick, snare, hat, clap, shaker, pianoC3, pianoG3, pianoC4] = await Promise.all([
    "drums/kick.flac", "drums/snare.flac", "drums/hat-closed.flac", "drums/clap.ogg", "drums/shaker.ogg",
    "piano/C3.ogg", "piano/G3.ogg", "piano/C4.ogg",
  ].map(load));
  const at = (b: AudioBuffer, t: number, gain: number, rate = 1, dur?: number) => {
    const s = off.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = off.createGain(); g.gain.value = gain; s.connect(g).connect(off.destination);
    s.start(t); if (dur) s.stop(t + dur);
  };
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 4 * beat;
    for (let b = 0; b < 4; b++) {
      const t = t0 + b * beat;
      if (b === 0 || (b === 2 && st.feel !== "slow")) at(kick, t, 0.9);
      if (st.feel === "slow" && b === 2) at(kick, t + beat / 2, 0.7);
      if (b === 2 && bar % 2 === 1 && st.feel === "mid") at(kick, t + beat / 2, 0.6);
      if (st.feel === "fast" && b === 3) at(kick, t + beat / 2, 0.55);
      if (b === 1 || b === 3) at(bar >= 4 ? clap : snare, t, 0.7);
      if (st.feel === "fast") for (let q = 0; q < 4; q++) at(hat, t + (q * beat) / 4, q % 2 ? 0.14 : 0.26);
      else { at(hat, t, 0.35); at(hat, t + beat / 2, st.feel === "slow" ? 0.12 : 0.22); }
      if (bar >= 2 && st.feel !== "fast") at(shaker, t + beat / 4, 0.18);
    }
    const ch = st.chords[bar % 4];
    const pick = (n: number) => (n < 55 ? [pianoC3, 48] : n < 60 ? [pianoG3, 55] : [pianoC4, 60]) as [AudioBuffer, number];
    const stabs = st.feel === "slow" ? [0, 2] : st.feel === "fast" ? [0, 0.5, 1.5, 2.5, 3] : [0, 1.5, 2.5];
    for (const hitBeat of stabs) for (const n of ch) {
      const [b, root] = pick(n);
      at(b, t0 + hitBeat * beat, 0.22, 2 ** ((n - root) / 12), beat * (st.feel === "slow" ? 1.8 : 0.9));
    }
    // Bass: a sawtooth line, root on 1 and 3, octave on the and of 4.
    const bn = st.bass[bar % 4];
    for (const [bt, n] of [[0, bn], [2, bn], [3.5, bn + 12]] as const) {
      const o = off.createOscillator(); o.type = "sawtooth"; o.frequency.value = 440 * 2 ** ((n - 69) / 12);
      const f = off.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 520;
      const g = off.createGain(); const t = t0 + bt * beat;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + beat * 1.4);
      o.connect(f).connect(g).connect(off.destination); o.start(t); o.stop(t + beat * 1.5);
    }
  }
  return { buffer: await off.startRendering(), bpm, downbeat: 0, name };
}

export function monoOf(b: AudioBuffer, seconds = b.duration, from = 0): Float32Array {
  const start = Math.floor(from * b.sampleRate);
  const n = Math.min(b.length - start, Math.floor(seconds * b.sampleRate));
  const out = new Float32Array(Math.max(0, n));
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < out.length; i++) out[i] += d[start + i] / b.numberOfChannels;
  }
  return out;
}

/** Sixteen chop slices of the record, as buffers, from a stretch of a few bars at `from`. */
export function chopRecord(r: Song, from: number): AudioBuffer[] {
  const beat = 60 / r.bpm;
  const mono = monoOf(r.buffer, Math.min(8 * beat * 1.0001 * 2, r.buffer.duration - from), from);
  const slices: Slice[] = chop(mono, r.buffer.sampleRate);
  return slices.map((s) => {
    const data = render(mono, s, r.buffer.sampleRate);
    const b = ctx.createBuffer(1, data.length, r.buffer.sampleRate);
    b.copyToChannel(data, 0);
    return b;
  });
}

let recordSource: AudioBufferSourceNode | null = null;
let recordStart = 0;
/** Every source of the record there is, each with a gain of its own: stopping one and handing over never clicks. */
const sources = new Set<{ s: AudioBufferSourceNode; g: GainNode }>();
function recordFrom(r: Song, at: number): void {
  const s = ctx.createBufferSource(), g = ctx.createGain(), v = { s, g };
  s.buffer = r.buffer;
  s.loop = true;
  s.loopStart = r.downbeat;
  s.loopEnd = r.buffer.duration;
  s.connect(g).connect(recordBus);
  s.onended = () => { sources.delete(v); g.disconnect(); };
  s.start(at, r.downbeat);
  sources.add(v);
  recordSource = s;
  recordStart = at;
}
/** Silent at `at`, after `fade` seconds down, whatever was planned for it before. */
function endSource(v: { s: AudioBufferSourceNode; g: GainNode }, at: number, fade: number): void {
  v.g.gain.cancelScheduledValues(0);
  v.g.gain.setValueAtTime(1, at - fade);
  v.g.gain.linearRampToValueAtTime(0, at);
  v.s.stop(at + 0.005);
}
/** Start the record looping from its downbeat; returns the context time beat 0 lands on. */
export function startRecord(r: Song): number {
  stopRecord();
  recordFrom(r, ctx.currentTime + 0.08);
  return recordStart;
}
/**
 * Hand the record over at a context time (a bar line): the new one starts there from its
 * downbeat, the old one stops there, so the beat never drops. Returns the time.
 */
export function swapRecordAt(r: Song, at: number): number {
  const when = Math.max(ctx.currentTime + 0.02, at), old = [...sources];
  recordFrom(r, when);
  for (const v of old) endSource(v, when, 0.004);
  return when;
}

/**
 * Give a running clock its new tempo just before the bar line `at` (after it has handed out the
 * last beat before it, before it hands out the one on it), so every beat lands where it sounds.
 */
export function retimeAt(clock: { bpm: number; t0: number }, at: number, bpm: number, t0: number): void {
  window.setTimeout(() => { clock.bpm = bpm; clock.t0 = t0; }, Math.max(0, (at - 0.25 - ctx.currentTime) * 1000));
}

export function stopRecord(): void {
  for (const v of sources) endSource(v, ctx.currentTime + 0.025, 0.012);
  recordSource = null;
}
export const recordPlaying = () => recordSource !== null;
export const recordT0 = () => recordStart;

/**
 * Put a game's own chain between the record and the master (Snurr, bend.ts). Returns how to take
 * it out again; after the game has faded, for the record goes straight through from then on.
 */
export function bendRecord<T>(make: (c: AudioContext, record: AudioNode, out: AudioNode) => T): { chain: T; undo(): void } {
  const bus = recordBus, to = master;
  bus.disconnect();
  const chain = make(ctx, bus, to);
  return { chain, undo() { bus.disconnect(); bus.connect(to); } };
}

export function duck(level: number, over = 0.3): void {
  recordBus.gain.setTargetAtTime(level, ctx.currentTime, over / 3);
}

// ── synthesised bits the samples do not have ───────────────────────

export function boom(when = ctx.currentTime, size = 1): void {
  const o = ctx.createOscillator(); o.type = "sine";
  o.frequency.setValueAtTime(70 * size + 20, when); o.frequency.exponentialRampToValueAtTime(28, when + 0.5);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(1, when + 0.005);
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.9);
  o.connect(g).connect(master); o.start(when); o.stop(when + 1);
  // the thud on top
  const n = ctx.createBufferSource(); n.buffer = noise(); const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 400;
  const ng = ctx.createGain(); ng.gain.setValueAtTime(0.6, when); ng.gain.exponentialRampToValueAtTime(0.001, when + 0.25);
  n.connect(f).connect(ng).connect(master); n.start(when); n.stop(when + 0.3);
}

export function squeak(when = ctx.currentTime, pitch = 1): void {
  const o = ctx.createOscillator(); o.type = "triangle";
  const f0 = 1800 * pitch;
  o.frequency.setValueAtTime(f0, when); o.frequency.linearRampToValueAtTime(f0 * 1.35, when + 0.06); o.frequency.linearRampToValueAtTime(f0 * 0.9, when + 0.12);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.18, when + 0.01); g.gain.exponentialRampToValueAtTime(0.001, when + 0.16);
  o.connect(g).connect(master); o.start(when); o.stop(when + 0.2);
}

/** A crowd: band-passed noise swelling in, with claps scattered through it. */
export function cheer(when = ctx.currentTime, seconds = 3, level = 1): void {
  const n = ctx.createBufferSource(); n.buffer = noise(); n.loop = true;
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1400; f.Q.value = 0.6;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.32 * level, when + 0.6);
  g.gain.setTargetAtTime(0, when + seconds - 0.8, 0.4);
  n.connect(f).connect(g).connect(master); n.start(when); n.stop(when + seconds + 1);
  void sample("drums/clap.ogg").then((clap) => {
    for (let i = 0; i < seconds * 14; i++) play(clap, { when: when + 0.3 + Math.random() * (seconds - 0.8), gain: (0.08 + Math.random() * 0.12) * level, rate: 0.9 + Math.random() * 0.3 });
  });
}

/** A short "whoo" from part of the crowd: a quick rising swell. */
export function whoo(when = ctx.currentTime, level = 0.5): void {
  const n = ctx.createBufferSource(); n.buffer = noise(); n.loop = true;
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.4;
  f.frequency.setValueAtTime(700, when); f.frequency.exponentialRampToValueAtTime(1700, when + 0.4);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.3 * level, when + 0.1);
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.75);
  n.connect(f).connect(g).connect(master); n.start(when); n.stop(when + 0.8);
}

/** The crowd clapping as one: a handful of claps a hair apart. */
export function crowdClap(when: number, level = 1): void {
  void sample("drums/clap.ogg").then((clap) => {
    for (let k = 0; k < 5; k++) play(clap, { when: when + Math.random() * 0.018, gain: (0.12 + Math.random() * 0.08) * level, rate: 0.88 + Math.random() * 0.3 });
  });
}

let noiseBuf: AudioBuffer | null = null;
function noise(): AudioBuffer {
  if (noiseBuf) return noiseBuf;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

// ── the clock: beats of the record ─────────────────────────────────

export class Clock {
  bpm: number;
  t0: number;
  #timer = 0;
  #next = 0;
  #fns = new Set<(beat: number, when: number) => void>();
  constructor(bpm: number, t0: number) { this.bpm = bpm; this.t0 = t0; }
  get beat(): number { return 60 / this.bpm; }
  /** The beat number at a context time (fractional). */
  at(t: number): number { return (t - this.t0) / this.beat; }
  onBeat(fn: (beat: number, when: number) => void): () => void { this.#fns.add(fn); return () => this.#fns.delete(fn); }
  start(): void {
    this.#next = Math.max(0, Math.ceil(this.at(ctx.currentTime)));
    this.#timer = window.setInterval(() => {
      while (this.t0 + this.#next * this.beat < ctx.currentTime + 0.12) {
        const n = this.#next++, when = this.t0 + n * this.beat;
        for (const f of this.#fns) f(n, when);
      }
    }, 25);
  }
  stop(): void { clearInterval(this.#timer); }
}

// ── colours from a cover ───────────────────────────────────────────

/** Three bold colours from an image: the most present saturated hues, far enough apart. */
export function paletteFrom(img: HTMLImageElement): string[] {
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, 48, 48);
  const px = g.getImageData(0, 0, 48, 48).data;
  const bins = new Map<number, { w: number; r: number; g: number; b: number }>();
  for (let i = 0; i < px.length; i += 4) {
    const [r, gg, b] = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255];
    const max = Math.max(r, gg, b), min = Math.min(r, gg, b), l = (max + min) / 2, d = max - min;
    if (d < 0.15 || l < 0.12 || l > 0.92) continue;
    let h = max === r ? ((gg - b) / d) % 6 : max === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    h = (h * 60 + 360) % 360;
    const k = Math.floor(h / 24);
    const e = bins.get(k) ?? { w: 0, r: 0, g: 0, b: 0 };
    e.w += d; e.r += r * d; e.g += gg * d; e.b += b * d;
    bins.set(k, e);
  }
  const top = [...bins.entries()].sort((a, b) => b[1].w - a[1].w);
  const out: string[] = [];
  for (const [k, e] of top) {
    if (out.length && [...out.keys()].some((_, i) => Math.abs(Number(out[i].split("|")[1]) - k) < 2)) continue;
    const css = `rgb(${Math.round((e.r / e.w) * 255)} ${Math.round((e.g / e.w) * 255)} ${Math.round((e.b / e.w) * 255)})`;
    out.push(`${css}|${k}`);
    if (out.length === 3) break;
  }
  return out.map((x) => x.split("|")[0]);
}

const demos = new Map<string, Promise<Song>>();
/** A style's demo beat, rendered once per page (on its own offline context, so before any game). A failed render is tried again next time. */
export function demoSong(style: keyof typeof STYLES): Promise<Song> {
  let p = demos.get(style);
  if (!p) {
    p = demoRecord(STYLES[style], style);
    demos.set(style, p);
    p.catch(() => demos.delete(style));
  }
  return p;
}
