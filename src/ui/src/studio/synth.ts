/**
 * The studio's instruments, synthesised: no sample files yet.
 *
 * Everything here is behind two small interfaces, `PadKit` and `KeyInstrument`, so that a kit
 * made of samples (MIT/CC0 — MuseScore_General or FluidR3_GM, plus CC0 drum kits, plan §1) can
 * replace any bank without engine.ts changing. `samplePads` below is that replacement's whole
 * shape: a kit is sixteen functions that each start a sound at a time and a gain.
 *
 * The timbres were tuned by ear in the throwaway prototype (prototype-studio.ts) and rewritten
 * here against these interfaces rather than imported, because the prototype is not merged.
 *
 * Every sound starts at the time it is given, which the engine sets to "now": no lookahead,
 * because the gap between the pad and the sound is the thing a child notices.
 */
import { PENTATONIC, mtof } from "./voices.ts";

/** What an instrument may use. One per engine, handed to every voice. */
export interface VoiceKit {
  readonly ctx: BaseAudioContext;
  /** One second of white noise, looped by noisy voices from a random offset. */
  readonly noise: AudioBuffer;
  /** Counts a source as sounding until it ends, and disconnects it then. Call once per source. */
  started(src: AudioScheduledSourceNode): void;
  /** The pitch knob, in cents, for every voice that starts from now on. */
  readonly detune: number;
}

/** One pad: start its sound into `dest` at `when`, at peak gain `gain` (already curved). */
export type OneShot = (k: VoiceKit, dest: AudioNode, when: number, gain: number) => void;

export interface PadKit {
  readonly name: string;
  /** Sixteen, indexed as midi.ts numbers pads: 0 is the bottom-left. */
  readonly pads: readonly OneShot[];
}

export interface HeldVoice { stop(when: number): void }

export interface KeyInstrument {
  readonly name: string;
  start(k: VoiceKit, dest: AudioNode, note: number, gain: number, when: number): HeldVoice;
}

// ── building blocks ────────────────────────────────────────────────

function env(k: VoiceKit, dest: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  // Exponential to near-zero, never to zero: exponentialRamp cannot reach 0.
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest);
  return g;
}

/** An enveloped oscillator, optionally sweeping f0 → f1 over `sweep` seconds. */
function tone(k: VoiceKit, dest: AudioNode, t: number, type: OscillatorType, f0: number, f1: number,
  sweep: number, peak: number, decay: number, attack = 0.002): OscillatorNode {
  const o = k.ctx.createOscillator();
  o.type = type;
  o.detune.value = k.detune;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + sweep);
  o.connect(env(k, dest, t, peak, attack, decay));
  k.started(o);
  o.start(t);
  o.stop(t + attack + decay + 0.05);
  return o;
}

/** Enveloped, filtered noise. */
function hiss(k: VoiceKit, dest: AudioNode, t: number, type: BiquadFilterType, freq: number, q: number,
  peak: number, decay: number, attack = 0.001): void {
  const s = k.ctx.createBufferSource();
  s.buffer = k.noise;
  s.loop = true;
  s.detune.value = k.detune;
  const f = k.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  s.connect(f).connect(env(k, dest, t, peak, attack, decay));
  k.started(s);
  s.start(t, Math.random() * 0.9);
  s.stop(t + attack + decay + 0.05);
}

function filter(k: VoiceKit, dest: AudioNode, type: BiquadFilterType, freq: number, q = 1): BiquadFilterNode {
  const f = k.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  f.connect(dest);
  return f;
}

/** Wobble an AudioParam for `dur` seconds. */
function lfo(k: VoiceKit, target: AudioParam, t: number, rate: number, depth: number, dur: number): void {
  const o = k.ctx.createOscillator();
  o.frequency.value = rate;
  const g = k.ctx.createGain();
  g.gain.value = depth;
  o.connect(g).connect(target);
  k.started(o);
  o.start(t);
  o.stop(t + dur);
}

// ── bank 1: drums ──────────────────────────────────────────────────

/** Ordered from the bottom-left pad, where a drummer's hand expects the kick. */
export const DRUMS: PadKit = {
  name: "drums",
  pads: [
    (k, d, t, v) => { tone(k, d, t, "sine", 160, 42, 0.12, v, 0.42); hiss(k, d, t, "highpass", 3000, 0.7, v * 0.3, 0.012); }, // kick
    (k, d, t, v) => { hiss(k, d, t, "bandpass", 1900, 0.6, v * 0.9, 0.2); tone(k, d, t, "triangle", 210, 160, 0.08, v * 0.6, 0.11); }, // snare
    (k, d, t, v) => { hiss(k, d, t, "highpass", 7500, 0.8, v * 0.55, 0.05); }, // closed hat
    (k, d, t, v) => { hiss(k, d, t, "highpass", 7000, 0.8, v * 0.45, 0.42); }, // open hat
    (k, d, t, v) => { // clap: three quick bursts and a tail
      for (const o of [0, 0.011, 0.022]) hiss(k, d, t + o, "bandpass", 1300, 1.4, v * 0.8, 0.03);
      hiss(k, d, t + 0.03, "bandpass", 1300, 1.2, v * 0.7, 0.18);
    },
    (k, d, t, v) => { tone(k, d, t, "sine", 110, 70, 0.3, v, 0.38); }, // low tom
    (k, d, t, v) => { tone(k, d, t, "sine", 165, 105, 0.28, v, 0.32); }, // mid tom
    (k, d, t, v) => { tone(k, d, t, "sine", 240, 150, 0.25, v, 0.28); }, // high tom
    (k, d, t, v) => { tone(k, d, t, "triangle", 1700, 1700, 0, v * 0.6, 0.035); hiss(k, d, t, "highpass", 4000, 1, v * 0.3, 0.015); }, // rim
    (k, d, t, v) => { // cowbell: two squares a fifth-ish apart through a band-pass
      const f = filter(k, d, "bandpass", 800, 2);
      tone(k, f, t, "square", 587, 587, 0, v * 0.5, 0.35);
      tone(k, f, t, "square", 845, 845, 0, v * 0.5, 0.35);
    },
    (k, d, t, v) => { hiss(k, d, t, "highpass", 4500, 0.5, v * 0.5, 1.6); hiss(k, d, t, "bandpass", 9000, 1, v * 0.3, 1.0); }, // crash
    (k, d, t, v) => { hiss(k, d, t, "highpass", 6000, 1, v * 0.5, 0.07, 0.025); }, // shaker
    (k, d, t, v) => { tone(k, d, t, "sine", 70, 40, 0.5, v, 1.3); }, // 808 boom
    (k, d, t, v) => { hiss(k, d, t, "bandpass", 2600, 5, v, 0.05); tone(k, d, t, "sine", 1800, 1800, 0, v * 0.2, 0.02); }, // snap
    (k, d, t, v) => { tone(k, d, t, "sine", 330, 250, 0.1, v * 0.9, 0.22); }, // conga
    (k, d, t, v) => { // tambourine
      hiss(k, d, t, "highpass", 9000, 0.7, v * 0.4, 0.22);
      for (let i = 0; i < 3; i++) hiss(k, d, t + i * 0.03, "bandpass", 7000, 8, v * 0.5, 0.04);
    },
  ],
};

// ── bank 2: fun sounds ─────────────────────────────────────────────

/** Cartoon sounds: stand-ins for the animal and vehicle clips the parent will record. */
export const FUN: PadKit = {
  name: "fun",
  pads: [
    (k, d, t, v) => { const o = tone(k, d, t, "sine", 330, 110, 0.6, v, 0.7); lfo(k, o.frequency, t, 14, 60, 0.75); }, // boing
    (k, d, t, v) => { tone(k, filter(k, d, "lowpass", 3000), t, "square", 2200, 110, 0.28, v * 0.35, 0.3); }, // laser
    (k, d, t, v) => { // honk
      const f = filter(k, d, "bandpass", 1000, 3);
      tone(k, f, t, "sawtooth", 233, 220, 0.4, v, 0.45, 0.02);
      tone(k, f, t, "sawtooth", 311, 294, 0.4, v, 0.45, 0.02);
    },
    (k, d, t, v) => { tone(k, d, t, "sine", 380, 1500, 0.05, v, 0.07); }, // pop
    (k, d, t, v) => { const o = tone(k, d, t, "sine", 450, 1600, 0.55, v * 0.6, 0.6, 0.03); lfo(k, o.frequency, t, 6, 25, 0.65); }, // whistle up
    (k, d, t, v) => { const o = tone(k, d, t, "sine", 1600, 350, 0.55, v * 0.6, 0.6, 0.03); lfo(k, o.frequency, t, 6, 25, 0.65); }, // whistle down
    (k, d, t, v) => { // bubbles
      for (let i = 0; i < 5; i++) { const f = 600 + Math.random() * 700; tone(k, d, t + i * 0.07, "sine", f, f * 1.8, 0.04, v * 0.7, 0.06); }
    },
    (k, d, t, v) => { const o = tone(k, d, t, "triangle", 700, 700, 0, v * 0.5, 1.25, 0.05); lfo(k, o.frequency, t, 2.6, 180, 1.35); }, // siren
    (k, d, t, v) => { tone(k, d, t, "sine", 1400, 120, 0.9, v * 0.6, 1.0, 0.01); }, // falling
    (k, d, t, v) => { tone(k, filter(k, d, "highpass", 300), t, "sawtooth", 80, 2400, 0.14, v * 0.35, 0.18); }, // zap
    (k, d, t, v) => { // quack, twice
      for (const o of [0, 0.22]) {
        const f = filter(k, d, "bandpass", 1400, 5);
        f.frequency.setValueAtTime(1400, t + o);
        f.frequency.exponentialRampToValueAtTime(700, t + o + 0.15);
        tone(k, f, t + o, "sawtooth", 320, 240, 0.18, v, 0.2, 0.01);
      }
    },
    (k, d, t, v) => { // moo
      const f = filter(k, d, "lowpass", 400, 3);
      f.frequency.setValueAtTime(400, t);
      f.frequency.linearRampToValueAtTime(1100, t + 0.4);
      f.frequency.linearRampToValueAtTime(400, t + 1.1);
      tone(k, f, t, "sawtooth", 150, 118, 1.1, v * 0.7, 1.1, 0.08);
    },
    (k, d, t, v) => { const o = tone(k, d, t, "triangle", 420, 300, 0.8, v * 0.7, 0.8); lfo(k, o.frequency, t, 28, 120, 0.85); }, // spring
    (k, d, t, v) => { tone(k, d, t, "sine", 700, 2600, 0.06, v * 0.8, 0.09); }, // drip
    (k, d, t, v) => { for (let i = 0; i < 3; i++) tone(k, d, t + i * 0.08, "sine", 2400, 4200, 0.05, v * 0.4, 0.06); }, // bird
    (k, d, t, v) => { // ufo
      const o = tone(k, d, t, "sine", 650, 650, 0, v * 0.5, 1.4, 0.1);
      lfo(k, o.frequency, t, 7, 220, 1.5);
      lfo(k, o.frequency, t, 0.7, 300, 1.5);
    },
  ],
};

// ── bank 3: notes ──────────────────────────────────────────────────

/** A mallet: a sine with a short bright partial on top. Higher notes ring a little shorter. */
function mallet(k: VoiceKit, d: AudioNode, t: number, v: number, note: number, rank: number): void {
  const f = mtof(note);
  tone(k, d, t, "sine", f, f, 0, v * 0.8, 0.9 - rank * 0.03);
  tone(k, d, t, "sine", f * 4, f * 4, 0, v * 0.2, 0.08);
  tone(k, d, t, "triangle", f, f, 0, v * 0.25, 0.3);
}

/** The pentatonic scale, lowest note on pad 0. */
export const NOTES: PadKit = {
  name: "notes",
  pads: PENTATONIC.map((note, rank): OneShot => (k, d, t, v) => mallet(k, d, t, v, note, rank)),
};

// ── the keyboard ───────────────────────────────────────────────────

/**
 * A warm polysynth: two detuned saws and a square an octave down, through a low-pass whose
 * opening follows velocity. Sustains while held; releases in about a quarter of a second.
 */
export const POLYSYNTH: KeyInstrument = {
  name: "polysynth",
  start(k, dest, note, gain, t) {
    const ctx = k.ctx, f = mtof(note), peak = gain * 0.35;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.setTargetAtTime(peak * 0.55, t + 0.008, 0.15);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 4;
    lp.frequency.setValueAtTime(400 + gain * 5000, t);
    lp.frequency.setTargetAtTime(600 + gain * 1500, t, 0.25);
    lp.connect(g).connect(dest);
    const oscs: OscillatorNode[] = [];
    for (const [type, mul, cents, level] of [["sawtooth", 1, -8, 1], ["sawtooth", 1, 8, 1], ["square", 0.5, 0, 0.3]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mul;
      o.detune.value = cents + k.detune;
      const og = ctx.createGain();
      og.gain.value = level;
      o.connect(og).connect(lp);
      k.started(o);
      o.start(t);
      oscs.push(o);
    }
    return {
      stop(at) {
        // cancelAndHoldAtTime keeps a release from jumping when it lands mid-attack.
        g.gain.cancelAndHoldAtTime(at);
        g.gain.setTargetAtTime(0, at, 0.08);
        for (const o of oscs) o.stop(at + 0.6);
      },
    };
  },
};

// ── later: samples ─────────────────────────────────────────────────

/**
 * A kit from decoded samples, one per pad. Not used yet; here so the interface is proven to
 * fit samples, and so swapping a bank is `new StudioEngine({ kits: [samplePads(...), FUN, NOTES] })`.
 * Missing pads are silent.
 */
export function samplePads(name: string, buffers: readonly (AudioBuffer | null)[]): PadKit {
  return {
    name,
    pads: Array.from({ length: 16 }, (_, i): OneShot => (k, dest, t, gain) => {
      const buf = buffers[i];
      if (!buf) return;
      const s = k.ctx.createBufferSource();
      s.buffer = buf;
      s.detune.value = k.detune;
      const g = k.ctx.createGain();
      g.gain.value = gain;
      s.connect(g).connect(dest);
      k.started(s);
      s.start(t);
    }),
  };
}
