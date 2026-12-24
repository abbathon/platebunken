/**
 * Keyboard sounds made in the page: no files. Most are two-operator FM, one wave shaking another,
 * which is how the FM-1 synth on her desk makes its own (docs/research/26-fm1-synth.md): the start
 * of the sound workshop there (§7.5, step 7).
 *
 * Each is a `KeyInstrument` (synth.ts), so StudioEngine plays it through its limiter, its ceiling and
 * the speaker's volume, and nothing here can be louder than that. Every voice answers at the time it
 * is given: a sound that swells begins with something at once, or the key would feel late.
 *
 * `inRoom` puts an instrument in a room of its own (a church, a music box): the dry sound goes straight
 * through, and the echo is added beside it, so a room adds nothing to the time from key to sound. The
 * room is built when it is asked for, never on a note: building the long ones takes some milliseconds.
 */
import { mtof } from "./voices.ts";
import type { HeldVoice, KeyInstrument, VoiceKit } from "./synth.ts";


/** A gain that rises to `peak` in `attack` seconds, falls towards `peak × sustain` and is let go in `release` (time constants). */
function shape(k: VoiceKit, dest: AudioNode, t: number, o: { peak: number; attack: number; decay: number; sustain: number }): GainNode {
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.peak, t + o.attack);
  g.gain.setTargetAtTime(o.peak * o.sustain, t + o.attack, o.decay);
  g.connect(dest);
  return g;
}

/** A voice that rings on for `tail` seconds after the key is let go, and can be cut short. */
export interface RingingVoice extends HeldVoice { readonly tail: number; cut(when: number): void }

/** Let go, every gain falls with `tau`, and the sources end when nothing is heard. */
export function ringing(gains: readonly GainNode[], sources: readonly AudioScheduledSourceNode[], tau: number): RingingVoice {
  const fall = (at: number, t: number) => {
    for (const g of gains) {
      // cancelAndHoldAtTime keeps a release from jumping when it lands in the attack.
      g.gain.cancelAndHoldAtTime(at);
      g.gain.setTargetAtTime(0, at, t);
    }
    for (const s of sources) s.stop(at + t * 8);
  };
  return { tail: tau * 8, stop: (at) => fall(at, tau), cut: (at) => fall(at, 0.012) };
}

function osc(k: VoiceKit, dest: AudioNode | AudioParam, t: number, freq: number, o: { type?: OscillatorType; wave?: PeriodicWave; cents?: number } = {}): OscillatorNode {
  const s = k.ctx.createOscillator();
  if (o.wave) s.setPeriodicWave(o.wave); else s.type = o.type ?? "sine";
  s.frequency.value = freq;
  s.detune.value = k.detune + (o.cents ?? 0);
  s.connect(dest as AudioNode);
  k.started(s);
  s.start(t);
  return s;
}

/**
 * One wave shaking another. `index` is how hard at the start and `rest` how hard later: bright, then
 * smooth, which is what a struck thing does. `ratio` is how fast: whole numbers ring true, the others
 * ring like a bell.
 */
function pair(k: VoiceKit, dest: AudioNode, t: number, f: number, o: { carrier?: number; ratio: number; index: number; rest: number; fade: number; cents?: number }): OscillatorNode[] {
  const c = osc(k, dest, t, f * (o.carrier ?? 1), { cents: o.cents });
  const depth = k.ctx.createGain(), hz = f * o.ratio;
  depth.gain.setValueAtTime(o.index * hz, t);
  depth.gain.setTargetAtTime(o.rest * hz, t, o.fade);
  depth.connect(c.frequency);
  return [c, osc(k, depth, t, hz, { cents: o.cents })];
}

/** Low notes ring longer than high ones: 1 at middle C, twice that two octaves down. */
const ring = (note: number): number => 2 ** ((60 - note) / 24);

/** An electric piano: a warm body and a short bright tine on top, as in the most played FM sound there is. */
export const ELPIANO: KeyInstrument = {
  name: "elpiano",
  start(k, dest, note, gain, t) {
    const f = mtof(note), long = ring(note);
    const body = shape(k, dest, t, { peak: gain * 0.42, attack: 0.003, decay: 0.9 * long, sustain: 0.03 });
    const tine = shape(k, dest, t, { peak: gain * 0.13, attack: 0.001, decay: 0.16 * long, sustain: 0.001 });
    const s = [
      ...pair(k, body, t, f, { ratio: 1, index: 0.6 + gain * 1.3, rest: 0.22, fade: 0.5 * long, cents: -4 }),
      ...pair(k, body, t, f, { ratio: 1, index: 0.9, rest: 0.1, fade: 0.3 * long, cents: 5 }),
      ...pair(k, tine, t, f, { ratio: 14, index: 0.16 + gain * 0.2, rest: 0, fade: 0.08 }),
    ];
    return ringing([body, tine], s, 0.09);
  },
};

const waves = new WeakMap<BaseAudioContext, PeriodicWave>();
/** A rank of organ pipes: the note, its octaves and its fifths, each stop as loud as it is drawn here. */
function pipes(ctx: BaseAudioContext): PeriodicWave {
  let w = waves.get(ctx);
  if (!w) {
    const stops = [0, 1, 0.62, 0.3, 0.42, 0.1, 0.2, 0, 0.22, 0, 0.05, 0, 0.09, 0, 0, 0, 0.06];
    waves.set(ctx, (w = ctx.createPeriodicWave(new Float32Array(stops.length), new Float32Array(stops))));
  }
  return w;
}
/** A church organ: two ranks a hair apart, a deep one under them, and the breath of air before the pipe speaks. */
export const ORGEL: KeyInstrument = {
  name: "orgel",
  start(k, dest, note, gain, t) {
    const f = mtof(note), wave = pipes(k.ctx);
    // An organ does not feel how hard a key is struck.
    const peak = 0.19 + gain * 0.05;
    const g = shape(k, dest, t, { peak, attack: 0.028, decay: 0.3, sustain: 0.92 });
    const deep = shape(k, dest, t, { peak: peak * 0.55, attack: 0.05, decay: 1, sustain: 1 });
    const air = shape(k, dest, t, { peak: peak * 0.5, attack: 0.004, decay: 0.022, sustain: 0 });
    const s = [osc(k, g, t, f, { wave, cents: -3 }), osc(k, g, t, f, { wave, cents: 4 }), osc(k, deep, t, f / 2)];
    const noise = k.ctx.createBufferSource(), band = k.ctx.createBiquadFilter();
    noise.buffer = k.noise; noise.loop = true;
    band.type = "bandpass"; band.frequency.value = Math.min(7000, f * 3); band.Q.value = 3;
    noise.connect(band).connect(air);
    k.started(noise);
    noise.start(t, Math.random() * 0.9);
    noise.stop(t + 0.2);
    return ringing([g, deep], s, 0.05);
  },
};

/** A small bell. Stands in for the music box and the marimba until their recordings are here. */
export const KLOKKE: KeyInstrument = {
  name: "klokke",
  start(k, dest, note, gain, t) {
    const f = mtof(note), long = ring(note);
    const g = shape(k, dest, t, { peak: gain * 0.4, attack: 0.001, decay: 0.5 * long, sustain: 0 });
    const s = pair(k, g, t, f, { ratio: 3.5, index: 0.7 * gain + 0.2, rest: 0.02, fade: 0.2 });
    return ringing([g], s, 0.35);
  },
};

/**
 * Northern lights: a wide, slow chord of air. A soft bell answers the key at once and the light swells
 * up behind it, one octave of it shimmering; let go, it takes its time to leave.
 */
export const NORDLYS: KeyInstrument = {
  name: "nordlys",
  start(k, dest, note, gain, t) {
    const f = mtof(note), ctx = k.ctx, peak = 0.12 + gain * 0.1;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(Math.min(1400, f * 2), t);
    lp.frequency.setTargetAtTime(Math.min(4200, f * 6), t, 1.1);
    const air = ctx.createGain();
    air.gain.setValueAtTime(0, t);
    air.gain.linearRampToValueAtTime(peak * 0.42, t + 0.03);
    air.gain.setTargetAtTime(peak, t + 0.03, 0.45);
    lp.connect(air).connect(dest);
    const s: OscillatorNode[] = [];
    // Three voices, left, middle and right, each a little out of step with the others.
    for (const [cents, pan] of [[-9, -0.7], [1, 0], [10, 0.7]] as const) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      p.connect(lp);
      s.push(osc(k, p, t, f, { type: "sawtooth", cents }));
    }
    const shimmer = ctx.createGain();
    shimmer.gain.setValueAtTime(0, t);
    shimmer.gain.setTargetAtTime(peak * 0.34, t + 0.1, 0.9);
    shimmer.connect(dest);
    s.push(osc(k, shimmer, t, f * 2, { cents: 6 }));
    const slow = ctx.createGain();
    slow.gain.value = peak * 0.14;
    slow.connect(shimmer.gain);
    s.push(osc(k, slow, t, 3.1 + (note % 5) * 0.23));
    const bell = shape(k, dest, t, { peak: gain * 0.13, attack: 0.002, decay: 0.4, sustain: 0 });
    s.push(...pair(k, bell, t, f * 2, { ratio: 3, index: 0.5, rest: 0, fade: 0.2 }));
    // Its wobble goes too, or the shimmer would sound on by it after the light is out.
    return ringing([air, shimmer, slow, bell], s, 0.55);
  },
};

/** A spaceship: it drops in from above, hums and wavers while she holds it, and dives when she lets go. */
export const ROMSKIP: KeyInstrument = {
  name: "romskip",
  start(k, dest, note, gain, t) {
    const f = mtof(note), ctx = k.ctx;
    const g = shape(k, dest, t, { peak: gain * 0.3, attack: 0.004, decay: 0.35, sustain: 0.62 });
    const s = [
      ...pair(k, g, t, f, { ratio: 2, index: 2.6 * gain + 0.6, rest: 0.85, fade: 0.22, cents: -5 }),
      ...pair(k, g, t, f, { ratio: 1, index: 1.1, rest: 0.7, fade: 0.4, cents: 6 }),
    ];
    const waver = ctx.createGain();
    waver.gain.setValueAtTime(0, t);
    waver.gain.setTargetAtTime(17, t + 0.22, 0.25);
    const lfo = osc(k, waver, t, 5.6);
    for (const o of s) {
      const to = o.detune.value;
      // In tune after a twentieth of a second: a tune can still be played on it.
      o.detune.setValueAtTime(to + 1200, t);
      o.detune.setTargetAtTime(to, t, 0.018);
      waver.connect(o.detune);
    }
    const v = ringing([g], [...s, lfo], 0.09);
    return {
      ...v,
      stop(at) {
        for (const o of s) { o.detune.cancelAndHoldAtTime(at); o.detune.setTargetAtTime(k.detune - 2400, at, 0.16); }
        v.stop(at);
      },
    } as RingingVoice;
  },
};

// ── a room for an instrument ──────────────────────────────────────────

export interface Room {
  /** Seconds until the echo is gone, and how much of it there is beside the dry sound. */
  seconds: number; wet: number;
  /** 0..1: how soon the high notes die in it. Stone is low, velvet is high. */
  soft?: number;
  /** A single repeat after this many seconds, coming back quieter each time. */
  again?: number;
  /** The sound wanders between left and right, this many times a second. */
  sway?: number;
}

/** The room's answer to a clap: noise that dies away, a different one on each side, and duller as it goes. */
export function clap(rate: number, seconds: number, soft: number, random: () => number = Math.random): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.max(1, Math.round(rate * seconds));
  const side = () => {
    const d = new Float32Array(n);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n, open = (1 - soft) ** (0.5 + 1.5 * x);
      low += (random() * 2 - 1 - low) * open;
      // Exponential to −60 dB, with the last tenth taken down to nothing, so it ends without a click.
      d[i] = low * 10 ** (-3 * x) * Math.min(1, (1 - x) * 10);
    }
    return d;
  };
  return [side(), side()];
}

/**
 * How many voices of one instrument sound at once, held and ringing together. A slow release and a fast
 * hand (or the synth's arpeggiator) would otherwise pile up hundreds, and an old laptop would crackle.
 */
export const MOST_RINGING = 20;
/**
 * The voices sounding now, oldest first. `add` hands back the one that must go to make room: the one let
 * go of longest ago, or the oldest when all are held. Pure, so fm.test.ts drives it.
 */
export class Ringing<V extends { tail?: number }> {
  readonly #most: number;
  #all: { v: V; until: number }[] = [];
  constructor(most: number) { this.#most = most; }
  get size(): number { return this.#all.length; }
  add(v: V, now: number): V | null {
    this.#all = this.#all.filter((x) => x.until > now);
    const go = this.#all.length < this.#most ? undefined : this.#all.reduce((a, b) => (b.until < a.until ? b : a));
    if (go) this.#all = this.#all.filter((x) => x !== go);
    this.#all.push({ v, until: Infinity });
    return go?.v ?? null;
  }
  letGo(v: V, at: number): void { const x = this.#all.find((y) => y.v === v); if (x) x.until = at + (v.tail ?? 1); }
}

/** The instrument, heard in a room that plays into `out`, at `level`. */
export function inRoom(ctx: BaseAudioContext, out: AudioNode, inst: KeyInstrument, room: Room, level = 1): KeyInstrument {
  const into = ctx.createGain(), wet = ctx.createGain(), hall = ctx.createConvolver();
  into.gain.value = level;
  let dry: AudioNode = out;
  if (room.sway) {
    const pan = ctx.createStereoPanner(), slow = ctx.createOscillator(), deep = ctx.createGain();
    slow.frequency.value = room.sway; deep.gain.value = 0.45;
    slow.connect(deep).connect(pan.pan);
    slow.start();
    pan.connect(out);
    dry = pan;
  }
  into.connect(dry);
  const [l, r] = clap(ctx.sampleRate, room.seconds, room.soft ?? 0.5);
  const answer = ctx.createBuffer(2, l.length, ctx.sampleRate);
  answer.copyToChannel(l, 0); answer.copyToChannel(r, 1);
  hall.buffer = answer;
  wet.gain.value = room.wet;
  into.connect(hall).connect(wet).connect(out);
  if (room.again) {
    const d = ctx.createDelay(1), back = ctx.createGain(), much = ctx.createGain();
    // Well under one, so it always dies away and never runs into a howl.
    d.delayTime.value = room.again; back.gain.value = 0.38; much.gain.value = 0.3;
    into.connect(d).connect(back).connect(d);
    d.connect(much).connect(out);
  }
  const sounding = new Ringing<HeldVoice & Partial<RingingVoice>>(MOST_RINGING);
  return {
    name: inst.name,
    start(k, _dest, note, gain, t) {
      const v: HeldVoice & Partial<RingingVoice> = inst.start(k, into, note, gain, t);
      sounding.add(v, t)?.cut?.(t);
      return { stop(at) { sounding.letGo(v, at); v.stop(at); } };
    },
  };
}
