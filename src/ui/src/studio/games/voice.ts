/**
 * Syng med's live voice (syng.ts): the studio's microphone through one of the voices and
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
 *
 * `say` plays the last thing said (phrase.ts) through any of the voices. The microphone is shut
 * while it plays, so it cannot howl at any volume, and what a creature says is never taken for
 * something new. Mouse and giant are the recording played faster and slower, which is cleaner than
 * the live shifter and makes them quick and slow as well.
 */
import { ctx } from "./sound.ts";
import { PhraseTape, babble, backwards } from "./phrase.ts";
import { detectPitch, type EffectId } from "./voicefx.ts";
import { CHORDS, VOICELETS, type Vocoder, type Water } from "./voicelets.ts";

// ── the pitch shifter, as an AudioWorklet (two read heads, crossfaded) ─────────

const SHIFTER = `
class PitchShift extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: "pitch", defaultValue: 1, minValue: 0.25, maxValue: 4, automationRate: "k-rate" }]; }
  constructor(o) {
    super();
    this.n = 1 << 14; this.buf = new Float32Array(this.n); this.w = 0;
    this.grain = Math.floor(sampleRate * ((o && o.processorOptions && o.processorOptions.grain) || 0.05)); this.phase = 0; this.on = true;
    this.port.onmessage = () => { this.on = false; };
  }
  read(d) {
    let p = this.w - d; while (p < 0) p += this.n;
    const i = Math.floor(p), f = p - i, a = this.buf[i % this.n], b = this.buf[(i + 1) % this.n];
    return a + (b - a) * f;
  }
  process(inputs, outputs, params) {
    const inp = inputs[0] && inputs[0][0], out = outputs[0][0];
    if (!this.on) return false;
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
registerProcessor("pb-pitch-shift", PitchShift);
/* The microphone as it is, in pieces, for the last thing said (phrase.ts). */
class PhraseTap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1024); this.n = 0; this.on = true; this.port.onmessage = () => { this.on = false; }; }
  process(inputs) {
    if (!this.on) return false;
    const a = inputs[0] && inputs[0][0];
    for (let i = 0; i < 128; i++) {
      this.b[this.n++] = a ? a[i] : 0;
      if (this.n === 1024) { this.port.postMessage(this.b); this.n = 0; }
    }
    return true;
  }
}
registerProcessor("pb-phrase-tap", PhraseTap);
${VOICELETS}`;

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
/**
 * Take a node out for good. A worklet that answers `true` runs for ever, connected or not: forty
 * changes of voice left sixty-six shifters running (2026-12-24), until the sound breaks up.
 */
const off = (n: AudioNode): void => { n.disconnect(); if (n instanceof AudioWorkletNode) n.port.postMessage("stop"); };
/** `grain`: how long a piece it reads at a time, in seconds. It is half of that late, and a short one shakes more. */
const shifter = (pitch: number, grain = 0.05) => new AudioWorkletNode(ctx, "pb-pitch-shift", { outputChannelCount: [1], parameterData: { pitch }, processorOptions: { grain } });
/** The ghost, the singing robot and the water (voicelets.ts). */
const vocoder = (o: Vocoder) => new AudioWorkletNode(ctx, "pb-vocoder", { outputChannelCount: [1], processorOptions: o });
const water = (o: Water) => new AudioWorkletNode(ctx, "pb-water", { outputChannelCount: [1], processorOptions: o });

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
    return () => { i.disconnect(); [d, fb, tone, wet].forEach(off); };
  },

  // Stadium: a big bright room plus a slap off the far stand.
  hall: (i, o) => {
    const cv = ctx.createConvolver(); cv.buffer = room(3.2, 2.6);
    const slap = ctx.createDelay(1); slap.delayTime.value = 0.21;
    const wet = gain(0.8), sg = gain(0.3);
    i.connect(o); i.connect(cv).connect(wet).connect(o); i.connect(slap).connect(sg).connect(cv);
    return () => { i.disconnect(); [cv, slap, wet, sg].forEach(off); };
  },

  // A choir: him, a third up, a fifth up and a fourth down, in a small room.
  kor: (i, o) => {
    const a = shifter(2 ** (4 / 12)), b = shifter(2 ** (7 / 12)), c = shifter(2 ** (-5 / 12));
    const ga = gain(0.55), gb = gain(0.45), gc = gain(0.4);
    const cv = ctx.createConvolver(); cv.buffer = room(1.4, 3); const wet = gain(0.35);
    i.connect(o); i.connect(a).connect(ga).connect(o); i.connect(b).connect(gb).connect(o); i.connect(c).connect(gc).connect(o);
    [ga, gb, gc].forEach((g) => g.connect(cv)); cv.connect(wet).connect(o);
    return () => { i.disconnect(); [a, b, c, ga, gb, gc, cv, wet].forEach(off); };
  },

  // Mouse: up most of an octave, thin.
  mus: (i, o) => {
    const s = shifter(1.7), hp = filter("highpass", 300), g = gain(1.1);
    i.connect(s).connect(hp).connect(g).connect(o);
    return () => { i.disconnect(); [s, hp, g].forEach(off); };
  },

  // Giant: down a fifth and a bit, big in the low end, in a hall.
  kjempe: (i, o) => {
    const s = shifter(0.66), lo = filter("lowshelf", 220), lp = filter("lowpass", 3400), g = gain(0.85);
    lo.gain.value = 9;
    const cv = ctx.createConvolver(); cv.buffer = room(1.8, 2.5); const wet = gain(0.3);
    i.connect(s).connect(lo).connect(lp).connect(g).connect(o); g.connect(cv).connect(wet).connect(o);
    return () => { i.disconnect(); [s, lo, lp, g, cv, wet].forEach(off); };
  },

  // Robot: ring-modulated at 70 Hz, through a short metal comb.
  robot: (i, o) => {
    const ring = gain(0), car = lfo(70, 1, "square");
    car.out.connect(ring.gain);
    const comb = ctx.createDelay(0.05); comb.delayTime.value = 0.009;
    const fb = gain(0.5), g = gain(0.65), lp = filter("lowpass", 4200);
    i.connect(ring); ring.connect(comb); comb.connect(fb).connect(comb); ring.connect(lp); comb.connect(lp); lp.connect(g).connect(o);
    return () => { i.disconnect(); car.stop(); [ring, comb, fb, g, lp, car.out].forEach(off); };
  },

  // Alien: a little higher, wobbling, through a sweeping flanger. The shifter itself swings, and reads
  // shorter pieces: a swinging delay after it, and the long pieces, made it 16 ms later than it is now.
  romvesen: (i, o) => {
    const fl = ctx.createDelay(0.05); fl.delayTime.value = 0.004;
    const f = lfo(0.35, 0.003); f.out.connect(fl.delayTime);
    const fb = gain(0.7), up = shifter(1.18, 0.03), g = gain(0.9);
    const v = lfo(6.5, 0.29); v.out.connect((up.parameters as unknown as Map<string, AudioParam>).get("pitch")!);
    i.connect(up); up.connect(g); up.connect(fl); fl.connect(fb).connect(fl); fl.connect(g); g.connect(o);
    return () => { i.disconnect(); v.stop(); f.stop(); [fl, fb, up, g, v.out, f.out].forEach(off); };
  },

  // An old telephone or radio: a narrow band, a bit of grit.
  telefon: (i, o) => {
    const hp = filter("highpass", 450, 1.1), lp = filter("lowpass", 2800, 1.4), peak = filter("peaking", 1500, 1.2);
    peak.gain.value = 5;
    const pre = gain(1.2), sh = crunch(2.5), g = gain(0.28);
    i.connect(hp).connect(peak).connect(pre).connect(sh).connect(lp).connect(g).connect(o);
    return () => { i.disconnect(); [hp, lp, peak, pre, sh, g].forEach(off); };
  },

  // Wah: a talking band-pass, opening and closing on the record's beat.
  wah: (i, o, beat) => {
    const bp = filter("bandpass", 900, 5.5), dry = gain(0.25), g = gain(2.6);
    const sweep = lfo(1 / Math.max(0.2, beat), 700, "triangle"); sweep.out.connect(bp.frequency);
    i.connect(bp).connect(g).connect(o); i.connect(dry).connect(o);
    return () => { i.disconnect(); sweep.stop(); [bp, dry, g, sweep.out].forEach(off); };
  },

  // Cave: dark and dripping, a long low room and a slow far echo.
  hule: (i, o) => {
    const cv = ctx.createConvolver(); cv.buffer = room(4.5, 1.8, 0.82);
    const lp = filter("lowpass", 1800), wet = gain(0.35), dry = gain(0.55);
    const d = ctx.createDelay(2); d.delayTime.value = 0.62; const fb = gain(0.35);
    i.connect(lp); lp.connect(dry).connect(o); lp.connect(cv).connect(wet).connect(o); lp.connect(d); d.connect(fb).connect(d); d.connect(cv);
    return () => { i.disconnect(); [cv, lp, wet, dry, d, fb].forEach(off); };
  },

  // Ghost: the words on noise, a whisper, with a wind in it and a breath after every word.
  spokelse: (i, o) => {
    const v = vocoder({ breath: 0.008, wind: 0.7 }), g = gain(1.11);
    i.connect(v).connect(g).connect(o);
    return () => { i.disconnect(); [v, g].forEach(off); };
  },

  // Under water: muffled, swaying, and full of bubbles.
  vann: (i, o) => {
    const w = water({}), g = gain(0.92);
    i.connect(w).connect(g).connect(o);
    return () => { i.disconnect(); [w, g].forEach(off); };
  },

  // The singing robot: the words on a held chord; after a pause, the next chord.
  synger: (i, o) => {
    const v = vocoder({ chords: CHORDS }), g = gain(1.13);
    i.connect(v).connect(g).connect(o);
    return () => { i.disconnect(); [v, g].forEach(off); };
  },
};

/**
 * Voices that say it otherwise than they do it live. The recording itself does the pitch for mouse
 * and giant. For the new three nothing is late and nothing can howl here, so they get more of what
 * they are: the ghost is slower and has a hall, the water sways more, the chord closes softer.
 */
const SAID: Partial<Record<EffectId, { rate: number; build: Build }>> = {
  mus: { rate: 1.7, build: (i, o) => {
    const hp = filter("highpass", 300), g = gain(1.1);
    i.connect(hp).connect(g).connect(o);
    return () => { i.disconnect(); [hp, g].forEach(off); };
  } },
  kjempe: { rate: 0.66, build: (i, o) => {
    const lo = filter("lowshelf", 220), lp = filter("lowpass", 3400), g = gain(0.85), cv = ctx.createConvolver(), wet = gain(0.3);
    lo.gain.value = 9; cv.buffer = room(1.8, 2.5);
    i.connect(lo).connect(lp).connect(g).connect(o); g.connect(cv).connect(wet).connect(o);
    return () => { i.disconnect(); [lo, lp, g, cv, wet].forEach(off); };
  } },
  spokelse: { rate: 0.92, build: (i, o) => {
    const v = vocoder({ breath: 0.02, wind: 0.8 }), g = gain(1.48), cv = ctx.createConvolver(), wet = gain(0.4);
    cv.buffer = room(2.2, 2.4);
    i.connect(v).connect(g).connect(o); g.connect(cv).connect(wet).connect(o);
    return () => { i.disconnect(); [v, g, cv, wet].forEach(off); };
  } },
  vann: { rate: 0.94, build: (i, o) => {
    const w = water({ sway: 1.1, bubbles: 7 }), g = gain(0.82);
    i.connect(w).connect(g).connect(o);
    return () => { i.disconnect(); [w, g].forEach(off); };
  } },
  synger: { rate: 1, build: (i, o) => {
    const v = vocoder({ chords: CHORDS, breath: 0.02 }), g = gain(1.02), cv = ctx.createConvolver(), wet = gain(0.18);
    cv.buffer = room(1.4, 3);
    i.connect(v).connect(g).connect(o); g.connect(cv).connect(wet).connect(o);
    return () => { i.disconnect(); [v, g, cv, wet].forEach(off); };
  } },
};
/** How long a voice rings after its last word: the echo, the room. */
const TAIL_S = 2.5;
/** The microphone stays shut this long after a creature has spoken: the room is still sounding of it. */
const AFTER_S = 0.25;

/** How a creature says it. */
export interface Say {
  /** 0..1, a hard hit is loud. */
  loud?: number;
  /** Faster or slower than it was said (1). */
  rate?: number;
  back?: boolean;
  /** Only the first bit, in seconds. */
  only?: number;
}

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
  /** Another judge of whether it is his voice (roomLevel.ts, with music in the room), asked every 30 ms. */
  gate?: (rms: number) => boolean;
  /** Keep the last thing said, for `say`. Called when there is a new one. */
  phrase?: () => void;
  /** The microphone before any effect, piece by piece, whatever it hears (his own sounds, mineKit.ts). */
  dry?: (x: Float32Array) => void;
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
  /** How loud the microphone is now, whatever it hears (rms). */
  rms = 0;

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
  #tap: AudioWorkletNode | null = null;
  #tape: PhraseTape | null = null;
  #said: { src: AudioBufferSourceNode; an: AnalyserNode; end(): void } | null = null;
  /** The microphone is shut until this context time: a creature speaks, or just did. */
  #shutUntil = 0;
  #talked = false;

  private constructor(stream: MediaStream, opts: VoiceOpts) {
    this.#stream = stream; this.#opts = opts;
    this.#src = ctx.createMediaStreamSource(stream);
    const hp = filter("highpass", 110);
    this.#an.fftSize = 2048; this.#an.smoothingTimeConstant = 0;
    this.#out = gain(0.9);
    // The voice's own limiter, before the studio's: a shout into a close microphone, or the choir's
    // three voices at once, never reaches the ceiling hard enough to pump the record.
    this.#limit = ctx.createDynamicsCompressor();
    this.#limit.threshold.value = -14; this.#limit.knee.value = 6; this.#limit.ratio.value = 12;
    this.#limit.attack.value = 0.003; this.#limit.release.value = 0.15;
    this.#src.connect(hp); hp.connect(this.#an); hp.connect(this.#gate).connect(this.#fxIn);
    this.#after = gain(opts.after ?? 1);
    this.#out.connect(this.#limit).connect(this.#after).connect(opts.dest);
    if (opts.phrase || opts.dry) {
      const tape = (this.#tape = opts.phrase ? new PhraseTape(ctx.sampleRate) : null);
      this.#tap = new AudioWorkletNode(ctx, "pb-phrase-tap", { numberOfOutputs: 0 });
      hp.connect(this.#tap);
      this.#tap.port.onmessage = (e: MessageEvent<Float32Array>) => {
        opts.dry?.(e.data);
        if (!tape) return;
        if (this.saying || ctx.currentTime < this.#shutUntil) { tape.drop(); return; }
        if (tape.push(e.data, this.open)) opts.phrase!();
      };
    }
    this.setEffect("plain");
    this.#timer = window.setInterval(() => this.#tick(), 30);
  }

  /** His voice from the studio's microphone; rejects if the pitch shifter cannot load. */
  static async open(stream: MediaStream, opts: VoiceOpts): Promise<Voice> {
    await loadShifter();
    return new Voice(stream, opts);
  }

  /** What the microphone hears now, before any effect, as a spectrum in dB (toner.ts). */
  spectrum(db: Float32Array<ArrayBuffer>): void { this.#an.getFloatFrequencyData(db); }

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

  /** A creature is speaking now. */
  get saying(): boolean { return this.#said !== null; }
  /** Something has been said that a creature can say. */
  get hasPhrase(): boolean { return this.#tape?.last != null; }

  /**
   * The last thing said, in this voice, at once; with nothing said yet, a babble. A new one cuts
   * the old, so quick presses become a rhythm. Returns its length in seconds.
   */
  say(id: EffectId, how: Say = {}): number {
    if (this.#closed) return 0;
    this.hush();
    const said = this.#tape?.last ?? babble(ctx.sampleRate), x = how.back ? backwards(said) : said, own = SAID[id];
    const b = ctx.createBuffer(1, x.length, ctx.sampleRate);
    b.copyToChannel(x as Float32Array<ArrayBuffer>, 0);
    const src = ctx.createBufferSource(), input = gain(1), out = gain(0.4 + 0.75 * (how.loud ?? 0.8)), an = ctx.createAnalyser();
    src.buffer = b;
    src.playbackRate.value = (own?.rate ?? 1) * (how.rate ?? 1);
    an.fftSize = 2048;
    const down = (own?.build ?? BUILD[id])(input, out, this.#opts.beat());
    src.connect(input); out.connect(this.#out); out.connect(an);
    const secs = Math.min(how.only ?? Infinity, x.length / ctx.sampleRate / src.playbackRate.value);
    this.#shutUntil = ctx.currentTime + secs + AFTER_S;
    this.#gate.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
    this.#tape?.drop();
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      if (this.#said?.src === src) this.#said = null;
      setTimeout(() => { down(); [src, input, out, an].forEach(off); }, TAIL_S * 1000);
    };
    src.onended = end;
    this.#said = { src, an, end };
    if (how.only) src.start(0, 0, how.only * src.playbackRate.value); else src.start();
    return secs;
  }

  /** The creature that speaks stops. */
  hush(): void {
    const s = this.#said;
    if (!s) return;
    this.#said = null;
    try { s.src.stop(); } catch { /* ended */ }
    s.end();
    this.#shutUntil = ctx.currentTime + AFTER_S;
  }

  #tick(): void {
    // A creature speaks: the singer's mouth and the line follow what comes out, and the microphone is shut.
    const shut = ctx.currentTime < this.#shutUntil;
    if (this.#said || shut) {
      if (this.#said) this.#said.an.getFloatTimeDomainData(this.#buf); else this.#buf.fill(0);
      let e = 0;
      for (const x of this.#buf) e += x * x;
      const l = Math.sqrt(e / this.#buf.length);
      this.rms = 0; this.#hold = 0;
      this.open = l > 0.01;
      this.level = Math.min(1, l * 5);
      this.hz = this.open ? detectPitch(this.#buf, ctx.sampleRate) : null;
      this.#talked = true;
      return;
    }
    if (this.#talked) { this.#talked = false; this.open = false; this.#gate.gain.setTargetAtTime(0, ctx.currentTime, 0.01); }
    this.#an.getFloatTimeDomainData(this.#buf);
    let s = 0;
    for (const x of this.#buf) s += x * x;
    const rms = (this.rms = Math.sqrt(s / this.#buf.length));
    // The gate: opens a clear step over the room's own level and holds a quarter of a second.
    // The room's level is learnt only while it is shut, so his singing never raises the bar.
    const th = Math.max(0.018, this.#floor * 3.2);
    if (rms > th) this.#hold = 8;
    else if (this.#hold > 0) this.#hold--;
    const open = this.#opts.gate ? this.#opts.gate(rms) : this.#hold > 0;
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
    this.hush();
    clearInterval(this.#timer);
    if (this.#tap) { this.#tap.port.onmessage = null; off(this.#tap); this.#tap = null; }
    this.#gate.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    for (const t of this.#stream.getTracks()) t.stop();
    setTimeout(() => { this.#teardown(); this.#src.disconnect(); this.#out.disconnect(); this.#limit.disconnect(); this.#after.disconnect(); }, 300);
  }
}
