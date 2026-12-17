/**
 * Syng med's live voice (syng.ts): the studio's microphone through one of ten voice effects and
 * out of his speaker, held to the studio's limiter and ceiling like everything a game plays.
 *
 *   studio mic ─► high-pass ─┬► gate ─► effect ─► voice limiter ─► games' master (sound.ts) ─► engine.gameIn
 *                            └► analyser (how loud, how high: the singer and the ribbon)
 *
 * The microphone is the studio's own (index.ts `gameMic`, asked for as research note 15 says:
 * no automatic gain, which would turn the room up whenever he is quiet and pump the echo into a
 * howl; no noise suppression, which eats a singing voice; Chromium's echo cancellation on, which
 * cancels what the page plays — his voice, its echo, the record's loop in the game — but not
 * squeezelite, which is why the record waits on the speaker while he sings).
 *
 * HOWL AND LATENCY (research note 15 §1–2). Through the page his voice comes out an estimated
 * 55–75 ms late: he hears himself with a slap, which the effects (echo, stadium, cave) turn
 * into part of the fun, and which does not stop a child singing (Stuart et al.). What keeps the
 * loop from howling is, in order: the microphone close to his mouth and away from the speaker,
 * the gate (shut between phrases, so the room and the speaker are not fed back at rest), the
 * voice's own limiter here, and the studio's ceiling after it. No effect has a feedback loop at
 * or above unity.
 *
 * Every effect is a low-latency one: delays, filters, convolution with a generated room (no
 * impulse files to ship), ring modulation, and a two-head delay-line pitch shifter (about 25 ms
 * on average, no lookahead) as an AudioWorklet, loaded once per audio context.
 */
import { ctx } from "./sound.ts";
import { detectPitch, type EffectId } from "./voicefx.ts";

// ── the pitch shifter, as an AudioWorklet (two read heads, crossfaded) ─────────

const SHIFTER = `
class PitchShift extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: "pitch", defaultValue: 1, minValue: 0.25, maxValue: 4, automationRate: "k-rate" }]; }
  constructor() {
    super();
    this.n = 1 << 14; this.buf = new Float32Array(this.n); this.w = 0;
    this.grain = Math.floor(sampleRate * 0.05); this.phase = 0;
  }
  read(d) {
    let p = this.w - d; while (p < 0) p += this.n;
    const i = Math.floor(p), f = p - i, a = this.buf[i % this.n], b = this.buf[(i + 1) % this.n];
    return a + (b - a) * f;
  }
  process(inputs, outputs, params) {
    const inp = inputs[0] && inputs[0][0], out = outputs[0][0];
    if (!out) return true;
    const pitch = params.pitch[0], G = this.grain, step = (1 - pitch) / G;
    for (let k = 0; k < out.length; k++) {
      this.buf[this.w] = inp ? inp[k] : 0;
      this.phase += step; this.phase -= Math.floor(this.phase);
      const p2 = (this.phase + 0.5) % 1;
      const g1 = Math.sin(Math.PI * this.phase) ** 2, g2 = Math.sin(Math.PI * p2) ** 2;
      out[k] = this.read(this.phase * G + 1) * g1 + this.read(p2 * G + 1) * g2;
      this.w = (this.w + 1) % this.n;
    }
    return true;
  }
}
registerProcessor("pb-pitch-shift", PitchShift);`;

/**
 * Once per audio context: the studio may be turned off and on, and its context with it. A load
 * that failed is forgotten, so the next microphone tries again instead of failing for good.
 */
const shifters = new WeakMap<BaseAudioContext, Promise<void>>();
function loadShifter(): Promise<void> {
  const c = ctx;
  let p = shifters.get(c);
  if (!p) {
    const url = URL.createObjectURL(new Blob([SHIFTER], { type: "text/javascript" }));
    const loading: Promise<void> = c.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
    loading.catch(() => { if (shifters.get(c) === loading) shifters.delete(c); });
    shifters.set(c, (p = loading));
  }
  return p;
}
const shifter = (pitch: number) => new AudioWorkletNode(ctx, "pb-pitch-shift", { outputChannelCount: [1], parameterData: { pitch } });

// ── small building blocks ─────────────────────────────────────────────

/** A generated room: stereo noise with an exponential tail; `dark` > 0 low-passes it, for a cave. */
const rooms = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();
function room(seconds: number, decay: number, dark = 0): AudioBuffer {
  let mine = rooms.get(ctx);
  if (!mine) rooms.set(ctx, (mine = new Map()));
  const key = `${seconds}|${decay}|${dark}`;
  const hit = mine.get(key);
  if (hit) return hit;
  const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * 2 - 1;
      lp = lp + (x - lp) * (1 - dark);
      d[i] = lp * (1 - i / n) ** decay;
    }
  }
  mine.set(key, b);
  return b;
}
const gain = (v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };
const filter = (type: BiquadFilterType, f: number, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
const lfo = (hz: number, depth: number, type: OscillatorType = "sine") => {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz;
  const g = gain(depth); o.connect(g); o.start();
  return { out: g, stop: () => { try { o.stop(); } catch { /* already */ } } };
};
function crunch(amount: number): WaveShaperNode {
  const w = ctx.createWaveShaper(), n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * amount) / Math.tanh(amount); }
  w.curve = c; w.oversample = "2x";
  return w;
}

/**
 * An effect: wires `input` to `output` and returns what tears it down. Never more than
 * ~2 dB louder than the plain voice, quiet or loud (measured with a voice-like tone, 2026-12-15):
 * every dB above it is a dB closer to a howl.
 */
type Build = (input: AudioNode, output: AudioNode, beat: number) => () => void;

const BUILD: Record<EffectId, Build> = {
  plain: (i, o) => { i.connect(o); return () => i.disconnect(o); },

  // Mountain echo: a dotted-eighth repeat of the record's beat that fades, a little darker each time.
  ekko: (i, o, beat) => {
    const d = ctx.createDelay(2); d.delayTime.value = Math.min(1.5, beat * 0.75);
    const fb = gain(0.5), tone = filter("lowpass", 3200), wet = gain(0.75);
    i.connect(o); i.connect(d); d.connect(tone).connect(fb).connect(d); tone.connect(wet).connect(o);
    return () => { i.disconnect(); [d, fb, tone, wet].forEach((x) => x.disconnect()); };
  },

  // Stadium: a big bright room plus a slap off the far stand.
  hall: (i, o) => {
    const cv = ctx.createConvolver(); cv.buffer = room(3.2, 2.6);
    const slap = ctx.createDelay(1); slap.delayTime.value = 0.21;
    const wet = gain(0.8), sg = gain(0.3);
    i.connect(o); i.connect(cv).connect(wet).connect(o); i.connect(slap).connect(sg).connect(cv);
    return () => { i.disconnect(); [cv, slap, wet, sg].forEach((x) => x.disconnect()); };
  },

  // A choir: him, a third up, a fifth up and a fourth down, in a small room.
  kor: (i, o) => {
    const a = shifter(2 ** (4 / 12)), b = shifter(2 ** (7 / 12)), c = shifter(2 ** (-5 / 12));
    const ga = gain(0.55), gb = gain(0.45), gc = gain(0.4);
    const cv = ctx.createConvolver(); cv.buffer = room(1.4, 3); const wet = gain(0.35);
    i.connect(o); i.connect(a).connect(ga).connect(o); i.connect(b).connect(gb).connect(o); i.connect(c).connect(gc).connect(o);
    [ga, gb, gc].forEach((g) => g.connect(cv)); cv.connect(wet).connect(o);
    return () => { i.disconnect(); [a, b, c, ga, gb, gc, cv, wet].forEach((x) => x.disconnect()); };
  },

  // Mouse: up most of an octave, thin.
  mus: (i, o) => {
    const s = shifter(1.7), hp = filter("highpass", 300), g = gain(1.1);
    i.connect(s).connect(hp).connect(g).connect(o);
    return () => { i.disconnect(); [s, hp, g].forEach((x) => x.disconnect()); };
  },

  // Giant: down a fifth and a bit, big in the low end, in a hall.
  kjempe: (i, o) => {
    const s = shifter(0.66), lo = filter("lowshelf", 220), lp = filter("lowpass", 3400), g = gain(0.85);
    lo.gain.value = 9;
    const cv = ctx.createConvolver(); cv.buffer = room(1.8, 2.5); const wet = gain(0.3);
    i.connect(s).connect(lo).connect(lp).connect(g).connect(o); g.connect(cv).connect(wet).connect(o);
    return () => { i.disconnect(); [s, lo, lp, g, cv, wet].forEach((x) => x.disconnect()); };
  },

  // Robot: ring-modulated at 70 Hz, through a short metal comb.
  robot: (i, o) => {
    const ring = gain(0), car = lfo(70, 1, "square");
    car.out.connect(ring.gain);
    const comb = ctx.createDelay(0.05); comb.delayTime.value = 0.009;
    const fb = gain(0.5), g = gain(0.65), lp = filter("lowpass", 4200);
    i.connect(ring); ring.connect(comb); comb.connect(fb).connect(comb); ring.connect(lp); comb.connect(lp); lp.connect(g).connect(o);
    return () => { i.disconnect(); car.stop(); [ring, comb, fb, g, lp, car.out].forEach((x) => x.disconnect()); };
  },

  // Alien: a little higher, wobbling (vibrato from a swinging delay), through a sweeping flanger.
  romvesen: (i, o) => {
    const vib = ctx.createDelay(0.05); vib.delayTime.value = 0.012;
    const v = lfo(6.5, 0.006); v.out.connect(vib.delayTime);
    const fl = ctx.createDelay(0.05); fl.delayTime.value = 0.004;
    const f = lfo(0.35, 0.003); f.out.connect(fl.delayTime);
    const fb = gain(0.7), up = shifter(1.18), g = gain(0.9);
    i.connect(up).connect(vib); vib.connect(g); vib.connect(fl); fl.connect(fb).connect(fl); fl.connect(g); g.connect(o);
    return () => { i.disconnect(); v.stop(); f.stop(); [vib, fl, fb, up, g, v.out, f.out].forEach((x) => x.disconnect()); };
  },

  // An old telephone or radio: a narrow band, a bit of grit.
  telefon: (i, o) => {
    const hp = filter("highpass", 450, 1.1), lp = filter("lowpass", 2800, 1.4), peak = filter("peaking", 1500, 1.2);
    peak.gain.value = 5;
    const pre = gain(1.2), sh = crunch(2.5), g = gain(0.28);
    i.connect(hp).connect(peak).connect(pre).connect(sh).connect(lp).connect(g).connect(o);
    return () => { i.disconnect(); [hp, lp, peak, pre, sh, g].forEach((x) => x.disconnect()); };
  },

  // Wah: a talking band-pass, opening and closing on the record's beat.
  wah: (i, o, beat) => {
    const bp = filter("bandpass", 900, 5.5), dry = gain(0.25), g = gain(2.6);
    const sweep = lfo(1 / Math.max(0.2, beat), 700, "triangle"); sweep.out.connect(bp.frequency);
    i.connect(bp).connect(g).connect(o); i.connect(dry).connect(o);
    return () => { i.disconnect(); sweep.stop(); [bp, dry, g, sweep.out].forEach((x) => x.disconnect()); };
  },

  // Cave: dark and dripping, a long low room and a slow far echo.
  hule: (i, o) => {
    const cv = ctx.createConvolver(); cv.buffer = room(4.5, 1.8, 0.82);
    const lp = filter("lowpass", 1800), wet = gain(0.35), dry = gain(0.55);
    const d = ctx.createDelay(2); d.delayTime.value = 0.62; const fb = gain(0.35);
    i.connect(lp); lp.connect(dry).connect(o); lp.connect(cv).connect(wet).connect(o); lp.connect(d); d.connect(fb).connect(d); d.connect(cv);
    return () => { i.disconnect(); [cv, lp, wet, dry, d, fb].forEach((x) => x.disconnect()); };
  },
};

// ── the voice ────────────────────────────────────────────────────────

export interface VoiceOpts {
  /** Where the voice goes: the games' master (sound.ts), so the studio's ceiling holds it. */
  dest: AudioNode;
  /** The record's beat in seconds now, for the echo and the wah. */
  beat: () => number;
  /**
   * Level after the voice's limiter (default 1). Chromium's compressor always adds make-up gain,
   * +6.5 dB with these settings (research note 23 §4); Synge takes it back with MAKEUP_BACK.
   */
  after?: number;
}
export const MAKEUP_BACK = 0.47;

export class Voice {
  /** 0..1, how loud he is right now. */
  level = 0;
  /** The gate is open: he is singing. */
  open = false;
  /** His pitch in Hz, or null. */
  hz: number | null = null;
  effect: EffectId = "plain";

  #stream: MediaStream;
  #src: MediaStreamAudioSourceNode;
  #gate = gain(0);
  #fxIn = gain(1);
  #out: GainNode;
  #limit: DynamicsCompressorNode;
  #after: GainNode;
  #an = ctx.createAnalyser();
  #buf = new Float32Array(2048);
  #teardown: () => void = () => {};
  #fxOut: GainNode | null = null;
  #timer = 0;
  #floor = 0.008;
  #hold = 0;
  #opts: VoiceOpts;
  #closed = false;

  private constructor(stream: MediaStream, opts: VoiceOpts) {
    this.#stream = stream; this.#opts = opts;
    this.#src = ctx.createMediaStreamSource(stream);
    const hp = filter("highpass", 110);
    this.#an.fftSize = 2048;
    this.#out = gain(0.9);
    // The voice's own limiter, before the studio's: a shout into a close microphone, or the choir's
    // three voices at once, never reaches the ceiling hard enough to pump the record.
    this.#limit = ctx.createDynamicsCompressor();
    this.#limit.threshold.value = -14; this.#limit.knee.value = 6; this.#limit.ratio.value = 12;
    this.#limit.attack.value = 0.003; this.#limit.release.value = 0.15;
    this.#src.connect(hp); hp.connect(this.#an); hp.connect(this.#gate).connect(this.#fxIn);
    this.#after = gain(opts.after ?? 1);
    this.#out.connect(this.#limit).connect(this.#after).connect(opts.dest);
    this.setEffect("plain");
    this.#timer = window.setInterval(() => this.#tick(), 30);
  }

  /** His voice from the studio's microphone; rejects if the pitch shifter cannot load. */
  static async open(stream: MediaStream, opts: VoiceOpts): Promise<Voice> {
    await loadShifter();
    return new Voice(stream, opts);
  }

  /** Swap the effect with a short crossfade, so a tap mid-word does not click. */
  setEffect(id: EffectId): void {
    if (this.#closed) return;
    this.effect = id;
    const old = this.#fxOut, oldDown = this.#teardown;
    const fxOut = gain(0);
    fxOut.connect(this.#out);
    const input = gain(1);
    this.#fxIn.connect(input);
    const down = BUILD[id](input, fxOut, this.#opts.beat());
    fxOut.gain.setTargetAtTime(1, ctx.currentTime, 0.03);
    if (old) {
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      // Let the old tail (the echo, the room) ring out a moment before it goes.
      setTimeout(() => { oldDown(); old.disconnect(); }, 2500);
    }
    this.#fxOut = fxOut;
    this.#teardown = () => { this.#fxIn.disconnect(input); down(); input.disconnect(); };
  }

  #tick(): void {
    this.#an.getFloatTimeDomainData(this.#buf);
    let s = 0;
    for (const x of this.#buf) s += x * x;
    const rms = Math.sqrt(s / this.#buf.length);
    // The gate: opens a clear step over the room's own level and holds a quarter of a second.
    // The room's level is learnt only while it is shut, so his singing never raises the bar.
    const th = Math.max(0.018, this.#floor * 3.2);
    if (rms > th) this.#hold = 8;
    else if (this.#hold > 0) this.#hold--;
    const open = this.#hold > 0;
    if (!open) this.#floor = this.#floor * 0.96 + rms * 0.04;
    if (open !== this.open) {
      this.open = open;
      this.#gate.gain.setTargetAtTime(open ? 1 : 0, ctx.currentTime, open ? 0.008 : 0.08);
    }
    this.level = open ? Math.min(1, rms / (th * 4)) : this.level * 0.8;
    this.hz = open ? detectPitch(this.#buf, ctx.sampleRate) : null;
  }

  /** Let go of the microphone; the last tail fades out first. */
  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    clearInterval(this.#timer);
    this.#gate.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    for (const t of this.#stream.getTracks()) t.stop();
    setTimeout(() => { this.#teardown(); this.#src.disconnect(); this.#out.disconnect(); this.#limit.disconnect(); this.#after.disconnect(); }, 300);
  }
}
