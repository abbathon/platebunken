// PROTOTYPE — throwaway. Branch prototype/studio; never merge into main.
//
// Questions:
//   1. What should studio mode look like for a four-year-old who cannot read?
//   2. Does Web Audio in Chromium feel responsive enough for pads and keys?
//
//   ?variant=A  Scene   — the record's cover stays big; instruments glow around it
//   ?variant=B  Mirror  — a 4×4 grid that mirrors the JP-1's pads, three bank tabs, a key strip
//   ?variant=C  Stage   — the whole screen is a particle stage driven by what he plays
//
// Everything is in memory. Every sound is synthesised here (no sample files), so the timbres are
// stand-ins; the latency, the layout and the feel are what is being tested. Nothing talks to the
// server, Music Assistant or a speaker; the "record" is a procedural loop in this page.
//
// Keys (layout-independent, by physical position — e.code):
//   1234 / QWER / ASDF / ZXCV   the 16 pads, top row to bottom row, as on screen
//   7 8 9                       bank: drums / fun sounds / notes
//   G Y H U J K O L Ø Å Æ '     a chromatic octave from middle C (G#, on P, is skipped: P is the record)
//   P  record on/off    M  mode mix → duck → pause    Shift+D  debug panel    ← →  variant
// ("d" alone is a pad, so the debug toggle needs Shift.)
//
// MIDI: Web MIDI if the browser offers it, and a stub client for the planned kiosk helper on
// ws://127.0.0.1:8787 (binary frames of raw MIDI bytes). Both are optional and quiet.
import { coverSvg } from "./cover";
import { applyTheme, themeFromUrl } from "./theme";
import type { Album } from "./store";

// ── constants worth changing ────────────────────────────────────────

/**
 * ASSUMPTION — the JP-1's note map is unknown until it arrives. Change it here, only here.
 * Notes padBase … padBase+15 are pads. bottomUp: the MPC habit, where padBase is the bottom-left
 * pad and rows count upwards. A MIDI input whose name matches namePattern is treated as the pad
 * controller and every other input as a keyboard; if none matches (or the bytes came over the
 * helper WebSocket, which carries no port name) the note range alone decides.
 */
const JP1 = { padBase: 36, bottomUp: true, namePattern: /jp-?1|jamjum/i };
const HELPER_URL = "ws://127.0.0.1:8787";
const BPM = 96;
/** Gain of the fake record when it plays normally, and the fraction it ducks to. */
const RECORD_LEVEL = 0.5, DUCK_TO = 0.22;
/** How long after the last hit he counts as still playing, per mode. */
const DUCK_HOLD_MS = 900, PAUSE_HOLD_MS = 2500;

type Bank = 0 | 1 | 2;
type Mode = "mix" | "duck" | "pause";
type RecordState = "off" | "playing" | "ducked" | "paused";
type Inst = "drums" | "fun" | "notes" | "keys" | "guitar";
type Ev =
  | { kind: "pad"; bank: Bank; pad: number; vel: number }
  | { kind: "key"; note: number; vel: number; on: boolean };

const BANK_INST: Inst[] = ["drums", "fun", "notes"];
const MODES: Mode[] = ["mix", "duck", "pause"];
/** C major pentatonic from C3. It cannot play a wrong note, and it agrees with the record (C). */
const PENTA = [48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];

/** Pads are numbered in screen order (0 = top-left). Their sound is ranked from the bottom-left, MPC-style. */
const rank = (pad: number) => (3 - Math.floor(pad / 4)) * 4 + (pad % 4);
const mtof = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** Velocity 0..1 → peak gain. A curve, so soft hits are soft but never silent. */
const velGain = (v: number) => 0.08 + 0.92 * v ** 1.6;

function midiToPad(note: number): number | null {
  const i = note - JP1.padBase;
  if (i < 0 || i > 15) return null;
  const row = JP1.bottomUp ? 3 - Math.floor(i / 4) : Math.floor(i / 4);
  return row * 4 + (i % 4);
}

// ── the audio engine ────────────────────────────────────────────────
//
//   instruments → inst gain → LIMITER → instAnalyser ─┐
//   record loop → recordBus → record gain (mix/duck/pause) ─┴→ mix → master compressor → mixAnalyser → out
//
// Sounds start at ctx.currentTime, never with lookahead: the delay between the key and the sound
// is the whole of question 2, so nothing here adds any.

interface Engine {
  ctx: AudioContext; inst: GainNode; recordBus: GainNode; record: GainNode;
  instAn: AnalyserNode; mixAn: AnalyserNode; noise: AudioBuffer;
}
let E: Engine | null = null;
let voices = 0;

function engine(): Engine {
  if (E) return E;
  const ctx = new AudioContext({ latencyHint: "interactive" });
  const inst = ctx.createGain(); inst.gain.value = 0.8;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8; limiter.knee.value = 0; limiter.ratio.value = 20;
  limiter.attack.value = 0.002; limiter.release.value = 0.12;
  const instAn = ctx.createAnalyser(); instAn.fftSize = 1024; instAn.smoothingTimeConstant = 0.55;
  const recordBus = ctx.createGain();
  const record = ctx.createGain(); record.gain.value = 0;
  const mix = ctx.createGain();
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -4; master.knee.value = 2; master.ratio.value = 12;
  master.attack.value = 0.003; master.release.value = 0.2;
  const mixAn = ctx.createAnalyser(); mixAn.fftSize = 1024; mixAn.smoothingTimeConstant = 0.6;
  inst.connect(limiter).connect(instAn).connect(mix);
  recordBus.connect(record).connect(mix);
  mix.connect(master).connect(mixAn).connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const ch = noise.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  E = { ctx, inst, recordBus, record, instAn, mixAn, noise };
  return E;
}

/** Autoplay policy: a context made before a gesture starts suspended. Every input calls this. */
function wake(): void {
  const e = engine();
  if (e.ctx.state === "suspended") void e.ctx.resume();
}

function track(src: AudioScheduledSourceNode): void {
  voices++;
  src.onended = () => { voices--; src.disconnect(); };
}

function envGain(e: Engine, dest: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = e.ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest);
  return g;
}

function tone(e: Engine, dest: AudioNode, t: number, type: OscillatorType, f0: number, f1: number,
  sweep: number, peak: number, decay: number, attack = 0.002): OscillatorNode {
  const o = e.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + sweep);
  o.connect(envGain(e, dest, t, peak, attack, decay));
  track(o);
  o.start(t); o.stop(t + attack + decay + 0.05);
  return o;
}

function noise(e: Engine, dest: AudioNode, t: number, type: BiquadFilterType, freq: number, q: number,
  peak: number, decay: number, attack = 0.001): BiquadFilterNode {
  const s = e.ctx.createBufferSource();
  s.buffer = e.noise; s.loop = true;
  const f = e.ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  s.connect(f).connect(envGain(e, dest, t, peak, attack, decay));
  track(s);
  s.start(t, Math.random() * 0.9); s.stop(t + attack + decay + 0.05);
  return f;
}

function filter(e: Engine, dest: AudioNode, type: BiquadFilterType, freq: number, q = 1): BiquadFilterNode {
  const f = e.ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  f.connect(dest);
  return f;
}

function lfo(e: Engine, target: AudioParam, t: number, rate: number, depth: number, dur: number): void {
  const o = e.ctx.createOscillator(); o.frequency.value = rate;
  const g = e.ctx.createGain(); g.gain.value = depth;
  o.connect(g).connect(target);
  track(o);
  o.start(t); o.stop(t + dur);
}

type Hit = (e: Engine, d: AudioNode, t: number, v: number) => void;

/** Bank 1. Index = rank: 0 is the bottom-left pad, where a drummer's hand expects the kick. */
const DRUMS: Hit[] = [
  (e, d, t, v) => { tone(e, d, t, "sine", 160, 42, 0.12, v, 0.42); noise(e, d, t, "highpass", 3000, 0.7, v * 0.3, 0.012); }, // kick
  (e, d, t, v) => { noise(e, d, t, "bandpass", 1900, 0.6, v * 0.9, 0.2); tone(e, d, t, "triangle", 210, 160, 0.08, v * 0.6, 0.11); }, // snare
  (e, d, t, v) => { noise(e, d, t, "highpass", 7500, 0.8, v * 0.55, 0.05); }, // closed hat
  (e, d, t, v) => { noise(e, d, t, "highpass", 7000, 0.8, v * 0.45, 0.42); }, // open hat
  (e, d, t, v) => { // clap
    for (const k of [0, 0.011, 0.022]) noise(e, d, t + k, "bandpass", 1300, 1.4, v * 0.8, 0.03);
    noise(e, d, t + 0.03, "bandpass", 1300, 1.2, v * 0.7, 0.18);
  },
  (e, d, t, v) => { tone(e, d, t, "sine", 110, 70, 0.3, v, 0.38); }, // low tom
  (e, d, t, v) => { tone(e, d, t, "sine", 165, 105, 0.28, v, 0.32); }, // mid tom
  (e, d, t, v) => { tone(e, d, t, "sine", 240, 150, 0.25, v, 0.28); }, // high tom
  (e, d, t, v) => { tone(e, d, t, "triangle", 1700, 1700, 0, v * 0.6, 0.035); noise(e, d, t, "highpass", 4000, 1, v * 0.3, 0.015); }, // rim
  (e, d, t, v) => { const f = filter(e, d, "bandpass", 800, 2); tone(e, f, t, "square", 587, 587, 0, v * 0.5, 0.35); tone(e, f, t, "square", 845, 845, 0, v * 0.5, 0.35); }, // cowbell
  (e, d, t, v) => { noise(e, d, t, "highpass", 4500, 0.5, v * 0.5, 1.6); noise(e, d, t, "bandpass", 9000, 1, v * 0.3, 1.0); }, // crash
  (e, d, t, v) => { noise(e, d, t, "highpass", 6000, 1, v * 0.5, 0.07, 0.025); }, // shaker
  (e, d, t, v) => { tone(e, d, t, "sine", 70, 40, 0.5, v, 1.3); }, // 808 boom
  (e, d, t, v) => { noise(e, d, t, "bandpass", 2600, 5, v, 0.05); tone(e, d, t, "sine", 1800, 1800, 0, v * 0.2, 0.02); }, // snap
  (e, d, t, v) => { tone(e, d, t, "sine", 330, 250, 0.1, v * 0.9, 0.22); }, // conga
  (e, d, t, v) => { noise(e, d, t, "highpass", 9000, 0.7, v * 0.4, 0.22); for (let k = 0; k < 3; k++) noise(e, d, t + k * 0.03, "bandpass", 7000, 8, v * 0.5, 0.04); }, // tambourine
];

/** Bank 2. Cartoon sounds, stand-ins for the animal and vehicle clips the parent will record. */
const FUN: Hit[] = [
  (e, d, t, v) => { const o = tone(e, d, t, "sine", 330, 110, 0.6, v, 0.7); lfo(e, o.frequency, t, 14, 60, 0.75); }, // boing
  (e, d, t, v) => { tone(e, filter(e, d, "lowpass", 3000), t, "square", 2200, 110, 0.28, v * 0.35, 0.3); }, // laser
  (e, d, t, v) => { const f = filter(e, d, "bandpass", 1000, 3); tone(e, f, t, "sawtooth", 233, 220, 0.4, v, 0.45, 0.02); tone(e, f, t, "sawtooth", 311, 294, 0.4, v, 0.45, 0.02); }, // honk
  (e, d, t, v) => { tone(e, d, t, "sine", 380, 1500, 0.05, v, 0.07); }, // pop
  (e, d, t, v) => { const o = tone(e, d, t, "sine", 450, 1600, 0.55, v * 0.6, 0.6, 0.03); lfo(e, o.frequency, t, 6, 25, 0.65); }, // whistle up
  (e, d, t, v) => { const o = tone(e, d, t, "sine", 1600, 350, 0.55, v * 0.6, 0.6, 0.03); lfo(e, o.frequency, t, 6, 25, 0.65); }, // whistle down
  (e, d, t, v) => { for (let k = 0; k < 5; k++) { const f = 600 + Math.random() * 700; tone(e, d, t + k * 0.07, "sine", f, f * 1.8, 0.04, v * 0.7, 0.06); } }, // bubbles
  (e, d, t, v) => { const o = tone(e, d, t, "triangle", 700, 700, 0, v * 0.5, 1.25, 0.05); lfo(e, o.frequency, t, 2.6, 180, 1.35); }, // siren
  (e, d, t, v) => { tone(e, d, t, "sine", 1400, 120, 0.9, v * 0.6, 1.0, 0.01); }, // falling
  (e, d, t, v) => { tone(e, filter(e, d, "highpass", 300), t, "sawtooth", 80, 2400, 0.14, v * 0.35, 0.18); }, // zap
  (e, d, t, v) => { // quack, twice
    for (const k of [0, 0.22]) {
      const f = filter(e, d, "bandpass", 1400, 5);
      f.frequency.setValueAtTime(1400, t + k); f.frequency.exponentialRampToValueAtTime(700, t + k + 0.15);
      tone(e, f, t + k, "sawtooth", 320, 240, 0.18, v, 0.2, 0.01);
    }
  },
  (e, d, t, v) => { // moo
    const f = filter(e, d, "lowpass", 400, 3);
    f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(1100, t + 0.4); f.frequency.linearRampToValueAtTime(400, t + 1.1);
    tone(e, f, t, "sawtooth", 150, 118, 1.1, v * 0.7, 1.1, 0.08);
  },
  (e, d, t, v) => { const o = tone(e, d, t, "triangle", 420, 300, 0.8, v * 0.7, 0.8); lfo(e, o.frequency, t, 28, 120, 0.85); }, // spring
  (e, d, t, v) => { tone(e, d, t, "sine", 700, 2600, 0.06, v * 0.8, 0.09); }, // drip
  (e, d, t, v) => { for (let k = 0; k < 3; k++) tone(e, d, t + k * 0.08, "sine", 2400, 4200, 0.05, v * 0.4, 0.06); }, // bird
  (e, d, t, v) => { const o = tone(e, d, t, "sine", 650, 650, 0, v * 0.5, 1.4, 0.1); lfo(e, o.frequency, t, 7, 220, 1.5); lfo(e, o.frequency, t, 0.7, 300, 1.5); }, // ufo
];

/** Bank 3: a mallet, in the pentatonic scale. */
function mallet(e: Engine, d: AudioNode, t: number, v: number, note: number): void {
  const f = mtof(note), r = PENTA.indexOf(note);
  tone(e, d, t, "sine", f, f, 0, v * 0.8, 0.9 - Math.max(0, r) * 0.03);
  tone(e, d, t, "sine", f * 4, f * 4, 0, v * 0.2, 0.08);
  tone(e, d, t, "triangle", f, f, 0, v * 0.25, 0.3);
}

// The keyboard's polysynth: two detuned saws and a square sub through an enveloped low-pass.
interface Held { stop(t: number): void }
const held = new Map<number, Held>();
const MAX_POLY = 10;

function synthOn(note: number, vel: number): void {
  const e = engine(), ctx = e.ctx, t = ctx.currentTime;
  synthOff(note);
  if (held.size >= MAX_POLY) synthOff(held.keys().next().value!);
  const peak = velGain(vel) * 0.35, f = mtof(note);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.008);
  g.gain.setTargetAtTime(peak * 0.55, t + 0.008, 0.15);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass"; lp.Q.value = 4;
  lp.frequency.setValueAtTime(400 + vel * 5000, t);
  lp.frequency.setTargetAtTime(600 + vel * 1500, t, 0.25);
  lp.connect(g).connect(e.inst);
  const oscs: OscillatorNode[] = [];
  for (const [type, mul, det, lvl] of [["sawtooth", 1, -8, 1], ["sawtooth", 1, 8, 1], ["square", 0.5, 0, 0.3]] as const) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = f * mul; o.detune.value = det;
    const og = ctx.createGain(); og.gain.value = lvl;
    o.connect(og).connect(lp);
    track(o); o.start(t);
    oscs.push(o);
  }
  held.set(note, {
    stop(at) {
      g.gain.cancelAndHoldAtTime(at);
      g.gain.setTargetAtTime(0, at, 0.08);
      for (const o of oscs) o.stop(at + 0.6);
    },
  });
}

function synthOff(note: number): void {
  const h = held.get(note);
  if (!h || !E) return;
  h.stop(E.ctx.currentTime);
  held.delete(note);
}

// ── the fake record ─────────────────────────────────────────────────
// A two-bar loop in C on its own bus, so mix/duck/pause can be heard exactly as the server would
// do them to squeezelite's stream: duck lowers it, pause stops time.

let backingOn = false, mode: Mode = "mix", recState: RecordState = "off";
let step = 0, nextAt = 0, lastPlayAt = -1e9;
let drone: OscillatorNode[] = [];
const STEP = 60 / BPM / 4;

function scheduleStep(e: Engine, s: number, t: number): void {
  const d = e.recordBus;
  if (s % 8 === 0 || s === 14 || s === 30) DRUMS[0](e, d, t, 0.8);
  if (s === 8 || s === 24) DRUMS[8](e, d, t, 0.5);
  if (s % 2 === 0) DRUMS[2](e, d, t, s % 4 === 0 ? 0.35 : 0.2);
  const root = s < 16 ? 36 : 33; // C, then A
  if (s % 16 === 0 || s % 16 === 6) tone(e, d, t, "triangle", mtof(root), mtof(root), 0, 0.6, 0.5);
  if (s % 8 === 4) mallet(e, d, t, 0.25, PENTA[5 + ((s >> 3) % 4)]);
}

function startDrone(e: Engine): void {
  const t = e.ctx.currentTime, lp = filter(e, e.recordBus, "lowpass", 700);
  const g = e.ctx.createGain(); g.gain.value = 0.06; g.connect(lp);
  drone = [48, 55].map((n) => {
    const o = e.ctx.createOscillator(); o.type = "triangle"; o.frequency.value = mtof(n);
    o.connect(g); track(o); o.start(t);
    return o;
  });
}

function setBacking(on: boolean): void {
  const e = engine();
  wake();
  backingOn = on;
  if (on) { startDrone(e); nextAt = e.ctx.currentTime + 0.05; step = 0; }
  else { const t = e.ctx.currentTime; for (const o of drone) o.stop(t + 0.6); drone = []; }
  updateRecord();
}

function updateRecord(): void {
  if (!E) return;
  const now = performance.now(), t = E.ctx.currentTime;
  const hold = mode === "pause" ? PAUSE_HOLD_MS : DUCK_HOLD_MS;
  const playing = held.size > 0 || now - lastPlayAt < hold;
  const s: RecordState = !backingOn ? "off"
    : mode === "duck" && playing ? "ducked"
    : mode === "pause" && playing ? "paused"
    : "playing";
  if (s === recState) return;
  const prev = recState;
  recState = s;
  const target = s === "playing" ? RECORD_LEVEL : s === "ducked" ? RECORD_LEVEL * DUCK_TO : 0;
  // Down fast (he hit something), back up slowly (he stopped): the record breathes, never jumps.
  E.record.gain.cancelScheduledValues(t);
  E.record.gain.setTargetAtTime(target, t, target < E.record.gain.value ? 0.03 : 0.3);
  if (prev === "paused" && s === "playing") nextAt = t + 0.05;
}

function recordTick(): void {
  updateRecord();
  if (!E || !backingOn || recState === "paused") return;
  while (nextAt < E.ctx.currentTime + 0.12) {
    scheduleStep(E, step, nextAt);
    nextAt += STEP;
    step = (step + 1) % 32;
  }
}
setInterval(recordTick, 25);

// ── playing: every input ends up here ───────────────────────────────

let bank: Bank = 0;
let lastDispatchMs: number | null = null;

function hitPad(pad: number, vel: number, stamp?: number): void {
  const e = engine();
  wake();
  const t = e.ctx.currentTime, r = rank(pad), g = velGain(vel);
  if (bank === 0) DRUMS[r](e, e.inst, t, g);
  else if (bank === 1) FUN[r](e, e.inst, t, g);
  else mallet(e, e.inst, t, g, PENTA[r]);
  if (stamp !== undefined) lastDispatchMs = performance.now() - stamp;
  lastPlayAt = performance.now();
  updateRecord();
  view?.hit({ kind: "pad", bank, pad, vel });
}

function keyOn(note: number, vel: number, stamp?: number): void {
  wake();
  synthOn(note, vel);
  if (stamp !== undefined) lastDispatchMs = performance.now() - stamp;
  lastPlayAt = performance.now();
  updateRecord();
  view?.hit({ kind: "key", note, vel, on: true });
}

function keyOff(note: number): void {
  if (!held.has(note)) return;
  synthOff(note);
  lastPlayAt = performance.now();
  view?.hit({ kind: "key", note, vel: 0, on: false });
}

function setBank(b: Bank): void {
  bank = b;
  view?.onBank?.(b);
}

// ── MIDI: Web MIDI, and the stub helper client ──────────────────────

let midiStatus = "not requested";
let lastMidi = "—", lastCC = "—";
let padPortSeen = false;

function midiMessage(status: number, d1: number, d2: number, src: string, isPadPort: boolean | null, stamp?: number): void {
  const type = status & 0xf0, ch = (status & 0x0f) + 1;
  const hex = [status, d1, d2].map((b) => b.toString(16).padStart(2, "0")).join(" ");
  let what = "";
  // A named pad port decides; without one (helper frames, unknown names) the note range does.
  const asPad = (note: number) => (isPadPort === null ? true : isPadPort) ? midiToPad(note) : null;
  if (type === 0x90 && d2 > 0) {
    const pad = asPad(d1);
    if (pad !== null) { hitPad(pad, d2 / 127, stamp); what = `note on ch${ch} n${d1} v${d2} → pad ${pad + 1} (bank ${bank + 1})`; }
    else { keyOn(d1, d2 / 127, stamp); what = `note on ch${ch} n${d1} v${d2} → keys`; }
  } else if (type === 0x80 || type === 0x90) {
    if (asPad(d1) === null) keyOff(d1);
    what = `note off ch${ch} n${d1}`;
  } else if (type === 0xb0) {
    what = `cc ch${ch} #${d1} = ${d2}`; lastCC = what; // the JP-1's knobs: shown, not yet mapped
  } else if (type === 0xc0) {
    what = `program ch${ch} ${d1}`;
  } else {
    what = `status ${status.toString(16)}`;
  }
  lastMidi = `[${src}] ${hex}  ${what}`;
}

/** Raw bytes → messages, with running status; SysEx and realtime bytes are skipped. */
function midiBytes(b: Uint8Array, src: string, isPadPort: boolean | null, stamp?: number): void {
  let i = 0, status = 0;
  while (i < b.length) {
    const x = b[i];
    if (x >= 0xf8) { i++; continue; }
    if (x >= 0x80) {
      i++;
      if (x >= 0xf0) {
        if (x === 0xf0) { while (i < b.length && b[i] !== 0xf7) i++; i++; }
        status = 0;
        continue;
      }
      status = x;
    }
    if (!status) { i++; continue; }
    const len = (status & 0xf0) === 0xc0 || (status & 0xf0) === 0xd0 ? 1 : 2;
    if (i + len > b.length) break;
    midiMessage(status, b[i], len === 2 ? b[i + 1] : 0, src, isPadPort, stamp);
    i += len;
  }
}

async function startWebMidi(): Promise<void> {
  if (!("requestMIDIAccess" in navigator)) { midiStatus = "Web MIDI unavailable"; return; }
  try {
    const access = await navigator.requestMIDIAccess({ sysex: false });
    const attach = () => {
      const names: string[] = [], inputs: MIDIInput[] = [];
      access.inputs.forEach((p) => inputs.push(p));
      padPortSeen = inputs.some((p) => JP1.namePattern.test(p.name ?? ""));
      for (const input of inputs) {
        const name = input.name ?? input.id;
        names.push(name);
        input.onmidimessage = (ev: MIDIMessageEvent) => {
          if (!ev.data) return;
          const isPad = padPortSeen ? JP1.namePattern.test(name) : null;
          midiBytes(ev.data, `midi:${name}`, isPad, ev.timeStamp);
        };
      }
      midiStatus = `Web MIDI: ${names.length} input(s)${names.length ? " — " + names.join(", ") : ""}`;
    };
    attach();
    access.onstatechange = attach;
  } catch (err) {
    midiStatus = `Web MIDI refused (${(err as Error).name})`;
  }
}

// The planned kiosk helper. Off-kiosk it is simply not there: back off to 30 s and say nothing
// (Chromium itself still logs each failed attempt to the console; a page cannot stop that).
let ws: WebSocket | null = null, wsStatus = "connecting", wsRetry = 0;
function helperConnect(): void {
  try { ws = new WebSocket(HELPER_URL); } catch { ws = null; return helperRetry(); }
  ws.binaryType = "arraybuffer";
  ws.onopen = () => { wsRetry = 0; wsStatus = "open"; };
  ws.onmessage = (ev) => { if (ev.data instanceof ArrayBuffer) midiBytes(new Uint8Array(ev.data), "helper", null); };
  ws.onclose = () => { ws = null; helperRetry(); };
}
function helperRetry(): void {
  wsRetry = Math.min(wsRetry + 1, 10);
  const ms = Math.min(30_000, 1000 * 2 ** wsRetry);
  wsStatus = `not there, retry in ${Math.round(ms / 1000)} s`;
  setTimeout(helperConnect, ms);
}

// ── shared drawing bits ─────────────────────────────────────────────

const ICON: Record<Inst, string> = {
  drums: `<svg viewBox="0 0 64 64"><path d="M14 4 L28 20 M50 4 L36 20" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M8 26c0-5 11-9 24-9s24 4 24 9v18c0 5-11 9-24 9S8 49 8 44z"/></svg>`,
  fun: `<svg viewBox="0 0 64 64"><path fill-rule="evenodd" d="M8 10 L22 21 A22 22 0 0 1 42 21 L56 10 V38 A24 22 0 0 1 8 38 Z M19 36 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z M35 36 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z"/></svg>`,
  notes: `<svg viewBox="0 0 64 64"><rect x="22" y="14" width="5" height="33"/><rect x="48" y="9" width="5" height="33"/><path d="M22 13 L53 7 L53 16 L22 22 Z"/><ellipse cx="17" cy="48" rx="10" ry="7.5"/><ellipse cx="43" cy="43" rx="10" ry="7.5"/></svg>`,
  keys: `<svg viewBox="0 0 64 64"><path fill-rule="evenodd" d="M4 16 H60 V50 H4 Z M14 16 h5 v18 h-5 Z M26 16 h5 v18 h-5 Z M40 16 h5 v18 h-5 Z M12 36 h1.5 v14 h-1.5 Z M20 36 h1.5 v14 h-1.5 Z M28 36 h1.5 v14 h-1.5 Z M36 36 h1.5 v14 h-1.5 Z M44 36 h1.5 v14 h-1.5 Z M52 36 h1.5 v14 h-1.5 Z"/></svg>`,
  guitar: `<svg viewBox="0 0 64 64"><circle cx="20" cy="46" r="14"/><circle cx="30" cy="34" r="10"/><path d="M30 31 L50 11 L54 15 L34 35 Z"/><path d="M48 6 L58 16 L54 20 L44 10 Z"/></svg>`,
};
const STATE_ICON: Record<RecordState, string> = {
  playing: `<svg viewBox="0 0 64 64"><path d="M18 10 L54 32 L18 54 Z"/></svg>`,
  ducked: `<svg viewBox="0 0 64 64"><path d="M8 24 H20 L34 12 V52 L20 40 H8 Z"/><path d="M44 26 L52 38 L60 26 Z"/></svg>`,
  paused: `<svg viewBox="0 0 64 64"><rect x="14" y="10" width="13" height="44" rx="2"/><rect x="37" y="10" width="13" height="44" rx="2"/></svg>`,
  off: `<svg viewBox="0 0 64 64"><rect x="14" y="14" width="36" height="36" rx="4"/></svg>`,
};
const MODE_ICON: Record<Mode, string> = {
  mix: `<svg viewBox="0 0 64 64"><rect x="28" y="8" width="8" height="48" rx="2"/><rect x="8" y="28" width="48" height="8" rx="2"/></svg>`,
  duck: `<svg viewBox="0 0 64 64"><path d="M8 18 H56 L32 50 Z"/></svg>`,
  pause: STATE_ICON.paused,
};

const FAKE_ALBUM = { id: "proto-studio", uri: "fake://studio", artist: "Fjellbekk", title: "Steinras", year: 2024,
  explicit: false, cover: null, hue: 200, mark: 3, tracks: [] } as unknown as Album;

const COLOR = {} as Record<Inst, string>;
function readColors(): void {
  const cs = getComputedStyle(document.documentElement);
  for (const k of ["drums", "fun", "notes", "keys", "guitar"] as Inst[]) COLOR[k] = cs.getPropertyValue(`--${k}`).trim() || "#fff";
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", html = ""): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html) el.innerHTML = html;
  return el;
}
const icon = (inst: Inst, cls = "icon") => h("span", cls, ICON[inst]);
const coverEl = (cls = "cover") => h("div", cls, coverSvg(FAKE_ALBUM));

function onPress(el: HTMLElement, fn: () => void): void {
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); fn(); });
}

/** The record chip: mini cover, what the record is doing, and which mode the parent chose. */
function recordChip(): { el: HTMLElement; update(): void } {
  const el = h("div", "chip");
  const st = h("span", "icon state"), md = h("span", "icon mode");
  el.append(coverEl("cover mini"), st, md);
  let seen = "";
  return {
    el,
    update() {
      const key = `${recState}/${mode}`;
      if (key === seen) return;
      seen = key;
      el.dataset.state = recState;
      st.innerHTML = STATE_ICON[recState];
      md.innerHTML = MODE_ICON[mode];
    },
  };
}

function fitCanvas(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = Math.round(c.clientWidth * dpr);
  c.height = Math.round(c.clientHeight * dpr);
  const g = c.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

/** 48 log-spaced bands from an analyser, fast attack and slower release, like visualiser.ts. */
function spectrum(): { update(an: AnalyserNode): Float32Array; low(): number } {
  const NB = 48, out = new Float32Array(NB);
  let raw: Uint8Array<ArrayBuffer> | null = null, edges: number[] = [];
  return {
    update(an) {
      if (!raw) {
        raw = new Uint8Array(an.frequencyBinCount);
        const hz = an.context.sampleRate / an.fftSize;
        edges = Array.from({ length: NB + 1 }, (_, i) => Math.max(1, Math.round((40 * (12000 / 40) ** (i / NB)) / hz)));
      }
      an.getByteFrequencyData(raw);
      for (let i = 0; i < NB; i++) {
        let m = 0;
        for (let k = edges[i]; k <= Math.max(edges[i], edges[i + 1] - 1); k++) m = Math.max(m, raw[k]);
        const v = m / 255;
        out[i] = v > out[i] ? v : out[i] * 0.9 + v * 0.1;
      }
      return out;
    },
    low: () => (out[0] + out[1] + out[2] + out[3] + out[4]) / 5,
  };
}

type Shape = "circle" | "star" | "diamond" | "bar";
const BANK_SHAPE: Shape[] = ["circle", "star", "diamond"];

function drawShape(g: CanvasRenderingContext2D, s: Shape, x: number, y: number, r: number): void {
  g.beginPath();
  if (s === "circle") g.arc(x, y, r, 0, Math.PI * 2);
  else if (s === "diamond") { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); }
  else if (s === "bar") g.rect(x - r * 0.35, y - r, r * 0.7, r * 2);
  else for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

// ── the views ───────────────────────────────────────────────────────

interface View {
  el: HTMLElement;
  hit(ev: Ev): void;
  frame(dt: number): void;
  resize(): void;
  onBank?(b: Bank): void;
}

/** A · Scene — the record stays the picture; the instruments are guests around it. */
function viewScene(): View {
  const el = h("div", "view v-scene");
  const canvas = h("canvas", "fill-canvas");
  let g = canvas.getContext("2d")!;
  const left = h("div", "col"), right = h("div", "col"), mid = h("div", "scene-cover");
  const chip = recordChip();
  mid.append(coverEl(), chip.el);
  const st = {} as Record<Inst, { el: HTMLElement; lit: number; x: number; y: number }>;
  for (const inst of ["drums", "fun", "notes", "keys", "guitar"] as Inst[]) {
    const b = h("button", `station${inst === "guitar" ? " dim" : ""}`);
    b.style.setProperty("--c", `var(--${inst})`);
    b.append(icon(inst));
    (inst === "keys" || inst === "guitar" ? right : left).append(b);
    st[inst] = { el: b, lit: 0, x: 0, y: 0 };
    const bi = BANK_INST.indexOf(inst);
    if (bi >= 0) onPress(b, () => { setBank(bi as Bank); hitPad(12, 0.85); });
    else if (inst === "keys") onPress(b, () => { keyOn(60, 0.8); setTimeout(() => keyOff(60), 350); });
    // The guitar plays natively through PipeWire, not in this page: shown, dim, inert.
  }
  el.append(canvas, left, mid, right);

  const spec = spectrum();
  let cx = 0, cy = 0, coverR = 0, hue = COLOR.drums;
  const bursts: { x: number; y: number; tx: number; ty: number; age: number; shape: Shape; color: string; r: number }[] = [];

  const setActive = () => BANK_INST.forEach((i, k) => st[i].el.classList.toggle("active", k === bank));
  setActive();

  return {
    el,
    onBank: setActive,
    resize() {
      g = fitCanvas(canvas);
      const box = el.getBoundingClientRect(), c = mid.getBoundingClientRect();
      cx = c.left - box.left + c.width / 2; cy = c.top - box.top + c.height / 2; coverR = c.width / 2;
      for (const s of Object.values(st)) {
        const r = s.el.getBoundingClientRect();
        s.x = r.left - box.left + r.width / 2; s.y = r.top - box.top + r.height / 2;
      }
    },
    hit(ev) {
      const inst: Inst = ev.kind === "pad" ? BANK_INST[ev.bank] : "keys";
      if (ev.kind === "key" && !ev.on) return;
      const s = st[inst];
      s.lit = Math.max(s.lit, 0.4 + ev.vel * 0.6);
      hue = COLOR[inst];
      const shape: Shape = ev.kind === "pad" ? BANK_SHAPE[ev.bank] : "bar";
      const n = ev.kind === "pad" ? 1 + Math.round(ev.vel * 2) : 1;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        bursts.push({ x: s.x, y: s.y, tx: cx + Math.cos(a) * coverR * 0.9, ty: cy + Math.sin(a) * coverR * 0.9,
          age: 0, shape, color: COLOR[inst], r: 14 + ev.vel * 26 + (ev.kind === "pad" ? rank(ev.pad) : 0) });
      }
      if (bursts.length > 60) bursts.splice(0, bursts.length - 60);
    },
    frame(dt) {
      for (const s of Object.values(st)) {
        s.lit = Math.max(0, s.lit - dt * 2.4);
        s.el.style.setProperty("--lit", s.lit.toFixed(3));
      }
      chip.update();
      const w = canvas.clientWidth, hh = canvas.clientHeight;
      g.clearRect(0, 0, w, hh);
      if (E) {
        // The spectrum fans out from behind the cover, so the sleeve itself is never painted on.
        const sp = spec.update(E.mixAn), r0 = coverR * 1.02, len = Math.min(w, hh) * 0.24;
        g.strokeStyle = hue; g.globalAlpha = 0.55; g.lineWidth = Math.max(3, coverR * 0.035); g.lineCap = "round";
        g.beginPath();
        for (let i = 0; i < 96; i++) {
          const v = sp[i < 48 ? i : 95 - i] ** 1.6, a = -Math.PI / 2 + (i / 96) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          g.moveTo(cx + ca * r0, cy + sa * r0);
          g.lineTo(cx + ca * (r0 + 6 + v * len), cy + sa * (r0 + 6 + v * len));
        }
        g.stroke();
        g.globalAlpha = 1;
      }
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt / 0.7;
        if (b.age >= 1) { bursts.splice(i, 1); continue; }
        const k = 1 - (1 - b.age) ** 3;
        g.fillStyle = b.color; g.globalAlpha = 1 - b.age;
        drawShape(g, b.shape, b.x + (b.tx - b.x) * k, b.y + (b.ty - b.y) * k, b.r * (0.6 + b.age));
      }
      g.globalAlpha = 1;
    },
  };
}

/** B · Mirror of the pad — the screen is the controller he is holding. */
function viewMirror(): View {
  const el = h("div", "view v-mirror");
  const tabs = h("div", "tabs"), main = h("div", "mirror-main"), grid = h("div", "pads"), bed = h("div", "keybed");
  const chip = recordChip();
  const tabEls = BANK_INST.map((inst, b) => {
    const t = h("button", "tab");
    t.style.setProperty("--c", `var(--${inst})`);
    t.append(icon(inst));
    onPress(t, () => setBank(b as Bank));
    tabs.append(t);
    return t;
  });
  const pads = Array.from({ length: 16 }, (_, p) => {
    const b = h("button", "pad");
    onPress(b, () => hitPad(p, 0.85));
    grid.append(b);
    return { el: b, lit: 0 };
  });
  // C3–C6, the PSS-A50's 37 keys.
  const LO = 48, HI = 84, keys = new Map<number, HTMLElement>();
  const whites = [...Array(HI - LO + 1).keys()].map((i) => LO + i).filter((n) => ![1, 3, 6, 8, 10].includes(n % 12));
  for (const n of whites) { const k = h("div", "wk"); bed.append(k); keys.set(n, k); }
  for (let n = LO; n <= HI; n++) {
    if (![1, 3, 6, 8, 10].includes(n % 12)) continue;
    const k = h("div", "bk");
    k.style.left = `${(whites.indexOf(n - 1) + 1) / whites.length * 100}%`;
    bed.append(k); keys.set(n, k);
  }
  main.append(grid, chip.el);
  el.append(tabs, main, bed);

  const paint = (b: Bank) => {
    tabEls.forEach((t, i) => t.classList.toggle("active", i === b));
    pads.forEach((p, i) => {
      const r = rank(i);
      // drums red, fun blue, notes green climbing in lightness with pitch
      const c = b === 0 ? `hsl(${4 + (r % 4) * 6} 90% ${50 + Math.floor(r / 4) * 4}%)`
        : b === 1 ? `hsl(${205 + (r % 4) * 8} 90% ${52 + Math.floor(r / 4) * 4}%)`
        : `hsl(${140 + r * 2} 70% ${34 + r * 2.4}%)`;
      p.el.style.setProperty("--c", c);
    });
  };
  paint(bank);

  return {
    el,
    onBank: paint,
    resize() {},
    hit(ev) {
      if (ev.kind === "pad") { const p = pads[ev.pad]; p.lit = Math.max(p.lit, 0.35 + ev.vel * 0.65); return; }
      const n = Math.min(HI, Math.max(LO, ev.note));
      keys.get(n)?.classList.toggle("on", ev.on);
    },
    frame(dt) {
      for (const p of pads) {
        if (!p.lit) continue;
        p.lit = Math.max(0, p.lit - dt * 3);
        p.el.style.setProperty("--lit", p.lit.toFixed(3));
      }
      chip.update();
    },
  };
}

/** C · Stage — no furniture: what he plays is the picture. */
function viewStage(): View {
  const el = h("div", "view v-stage");
  const canvas = h("canvas", "fill-canvas");
  let g = canvas.getContext("2d")!;
  const row = h("div", "stage-icons"), chip = recordChip();
  const act = {} as Record<Inst, { el: HTMLElement; a: number }>;
  // Every instrument keeps its own slot, visible or not, so nothing ever moves.
  for (const inst of ["drums", "fun", "notes", "keys", "guitar"] as Inst[]) {
    const s = icon(inst, "icon stage-icon");
    s.style.setProperty("--c", `var(--${inst})`);
    row.append(s);
    act[inst] = { el: s, a: 0 };
  }
  el.append(canvas, row, chip.el);
  const spec = spectrum();
  let wave: Uint8Array<ArrayBuffer> | null = null;
  const P: { x: number; y: number; vx: number; vy: number; life: number; r: number; color: string; shape: Shape }[] = [];
  let w = 0, hh = 0;

  return {
    el,
    resize() { g = fitCanvas(canvas); w = canvas.clientWidth; hh = canvas.clientHeight; g.fillStyle = "#0a0a0c"; g.fillRect(0, 0, w, hh); },
    hit(ev) {
      if (ev.kind === "key" && !ev.on) return;
      const inst: Inst = ev.kind === "pad" ? BANK_INST[ev.bank] : "keys";
      act[inst].a = 1;
      const n = 10 + Math.round(ev.vel * 34);
      let x: number, y: number, up: number, spread: number;
      let color = COLOR[inst];
      if (ev.kind === "key") { x = ((ev.note - 36) / 60) * w; y = hh * 0.92; up = 1; spread = 0.35; }
      else if (ev.bank === 0) { x = w * (0.2 + (ev.pad % 4) * 0.2); y = hh * 0.95; up = 1; spread = 0.6; }
      else if (ev.bank === 1) { x = w * (0.15 + Math.random() * 0.7); y = hh * (0.2 + Math.random() * 0.55); up = 0; spread = 1; }
      else { const r = rank(ev.pad); x = w * (0.08 + (r / 15) * 0.84); y = hh * 0.85; up = 1; spread = 0.3; color = `hsl(${140 + r * 9} 80% 58%)`; }
      const shape: Shape = ev.kind === "pad" ? BANK_SHAPE[ev.bank] : "bar";
      for (let i = 0; i < n; i++) {
        const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * spread : Math.random() * Math.PI * 2;
        const sp = (120 + Math.random() * 380) * (0.5 + ev.vel);
        P.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, r: 3 + Math.random() * 7 * (0.5 + ev.vel), color, shape });
      }
      if (P.length > 700) P.splice(0, P.length - 700);
    },
    frame(dt) {
      if (held.size) act.keys.a = 1;
      for (const k of Object.values(act)) {
        k.a = Math.max(0, k.a - dt / 2.5);
        k.el.style.setProperty("--a", k.a.toFixed(3));
      }
      chip.update();
      // Trails instead of a clear: one translucent fill, the cheapest motion blur there is.
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 0.22; g.fillStyle = "#0a0a0c"; g.fillRect(0, 0, w, hh); g.globalAlpha = 1;
      if (E) {
        const sp = spec.update(E.instAn), low = spec.low();
        if (low > 0.02) {
          const r = Math.min(w, hh) * (0.18 + low * 0.35);
          const grad = g.createRadialGradient(w / 2, hh / 2, 0, w / 2, hh / 2, r);
          grad.addColorStop(0, `rgb(255 184 77 / ${0.10 + low * 0.25})`); grad.addColorStop(1, "rgb(255 184 77 / 0)");
          g.fillStyle = grad; g.fillRect(w / 2 - r, hh / 2 - r, r * 2, r * 2);
        }
        // the instruments' waveform as a ring
        wave ??= new Uint8Array(E.instAn.fftSize);
        E.instAn.getByteTimeDomainData(wave);
        const R = Math.min(w, hh) * 0.3;
        g.strokeStyle = "rgb(244 241 234 / 0.35)"; g.lineWidth = 2; g.beginPath();
        for (let i = 0; i < 128; i++) {
          const v = (wave[i * 4] - 128) / 128, a = (i / 128) * Math.PI * 2, rr = R * (1 + v * 0.6) + sp[i % 48] * 20;
          g.lineTo(w / 2 + Math.cos(a) * rr, hh / 2 + Math.sin(a) * rr);
        }
        g.closePath(); g.stroke();
      }
      g.globalCompositeOperation = "lighter";
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i];
        p.life -= dt / 1.6;
        if (p.life <= 0) { P.splice(i, 1); continue; }
        p.vy += 160 * dt; p.vx *= 1 - dt * 0.8; p.vy *= 1 - dt * 0.8;
        p.x += p.vx * dt; p.y += p.vy * dt;
        g.globalAlpha = p.life; g.fillStyle = p.color;
        drawShape(g, p.shape, p.x, p.y, p.r);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    },
  };
}

// ── the page ────────────────────────────────────────────────────────

const VARIANTS: { key: string; name: string; make: () => View }[] = [
  { key: "A", name: "Scene", make: viewScene },
  { key: "B", name: "Mirror", make: viewMirror },
  { key: "C", name: "Stage", make: viewStage },
];

applyTheme(themeFromUrl());
readColors();
const app = document.getElementById("app")!;
let vi = Math.max(0, VARIANTS.findIndex((v) => v.key === new URLSearchParams(location.search).get("variant")));
let view: View | null = null;

const pill = h("div", "proto-pill");
const prev = h("button", "", "←"), next = h("button", "", "→"), lbl = h("span", "lbl");
pill.append(prev, lbl, next);
const debug = h("div", "proto-debug");
debug.hidden = true;
document.body.append(pill, debug);
prev.addEventListener("click", () => mount(vi - 1));
next.addEventListener("click", () => mount(vi + 1));

function mount(i: number): void {
  vi = (i + VARIANTS.length) % VARIANTS.length;
  const v = VARIANTS[vi];
  view = v.make();
  app.replaceChildren(view.el);
  view.resize();
  lbl.textContent = `${v.key} · ${v.name}`;
  const q = new URLSearchParams(location.search);
  q.set("variant", v.key);
  history.replaceState(null, "", `${location.pathname}?${q}`);
}
mount(vi);
addEventListener("resize", () => view?.resize());

// Computer keyboard, by physical key so the Norwegian layout works unchanged.
const PAD_KEYS = ["Digit1", "Digit2", "Digit3", "Digit4", "KeyQ", "KeyW", "KeyE", "KeyR",
  "KeyA", "KeyS", "KeyD", "KeyF", "KeyZ", "KeyX", "KeyC", "KeyV"];
const BANK_KEYS: Record<string, Bank> = { Digit7: 0, Digit8: 1, Digit9: 2 };
const PIANO_KEYS: Record<string, number> = {
  KeyG: 60, KeyY: 61, KeyH: 62, KeyU: 63, KeyJ: 64, KeyK: 65, KeyO: 66, KeyL: 67,
  Semicolon: 69, BracketLeft: 70, Quote: 71, Backslash: 72,
};

addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const c = e.code;
  let handled = true;
  if (c === "ArrowLeft") mount(vi - 1);
  else if (c === "ArrowRight") mount(vi + 1);
  else if (c === "KeyD" && e.shiftKey) debug.hidden = !debug.hidden;
  else if (e.repeat) handled = PAD_KEYS.includes(c) || c in PIANO_KEYS;
  else if (c === "KeyP") setBacking(!backingOn);
  else if (c === "KeyM") { mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length]; wake(); updateRecord(); }
  else if (c in BANK_KEYS) setBank(BANK_KEYS[c]);
  else if (PAD_KEYS.includes(c)) hitPad(PAD_KEYS.indexOf(c), 100 / 127, e.timeStamp);
  else if (c in PIANO_KEYS) keyOn(PIANO_KEYS[c], 100 / 127, e.timeStamp);
  else handled = false;
  if (handled) e.preventDefault();
});
addEventListener("keyup", (e) => { if (e.code in PIANO_KEYS) keyOff(PIANO_KEYS[e.code]); });
addEventListener("blur", () => { for (const n of [...held.keys()]) keyOff(n); });
addEventListener("pointerdown", () => wake(), { capture: true });

// ── surface the state ───────────────────────────────────────────────

const ms = (s: number | undefined) => (s === undefined ? "n/a" : `${(s * 1000).toFixed(1)} ms`);
function renderDebug(): void {
  if (debug.hidden) return;
  const ctx = E?.ctx;
  const out = ctx ? (ctx.baseLatency ?? 0) + (ctx.outputLatency ?? 0) : 0;
  debug.textContent = [
    `PROTOTYPE · studio · ${VARIANTS[vi].key} ${VARIANTS[vi].name}`,
    `audio    ${ctx ? `${ctx.state} · ${ctx.sampleRate} Hz` : "not started (press a pad)"}`,
    `latency  base ${ms(ctx?.baseLatency)} · output ${ms(ctx?.outputLatency)} · sum ${ctx ? ms(out) : "n/a"}`,
    `input    event→sound start ${lastDispatchMs === null ? "n/a" : `${lastDispatchMs.toFixed(1)} ms`} (page side only)`,
    `voices   ${voices} sources · ${held.size} keys held`,
    `bank     ${bank + 1} ${BANK_INST[bank]}`,
    `record   ${recState} · mode ${mode} · loop ${backingOn ? "on" : "off"}`,
    `midi     ${midiStatus}${padPortSeen ? " · pad port by name" : " · pads by note range"}`,
    `         pads = notes ${JP1.padBase}–${JP1.padBase + 15}${JP1.bottomUp ? ", bottom-up" : ""}`,
    `helper   ${HELPER_URL} ${ws && wsStatus === "open" ? "open" : wsStatus}`,
    `last     ${lastMidi}`,
    `knob     ${lastCC}`,
    ``,
    `1234 qwer asdf zxcv pads · 7 8 9 bank · G Y H U J K O L Ø Å Æ ' keys`,
    `P record · M mode · Shift+D debug · ← → variant`,
  ].join("\n");
}

let last = performance.now(), lastDebug = 0;
function loop(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  view?.frame(dt);
  if (now - lastDebug > 100) { lastDebug = now; renderDebug(); }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
void startWebMidi();
helperConnect();
