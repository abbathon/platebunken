/**
 * The studio's sound: pads and keys played in Web Audio, in the kiosk page.
 *
 *   pad / key voices ─► inst ─► filter (knob 1) ─┬──────────────► sum ─► compressor ─► ceiling ─► analyser ─► out
 *                                                └► echo (knob 0) ┘        (limiter)   (WaveShaper)  (visualiser tap)
 *   a game's own sound (games/sound.ts) ─► gameIn ─┘
 *
 * The record does NOT pass through here. It plays from squeezelite, outside the browser, so
 * mix/duck/pause are done to it by the server (src/server/studio.ts), and this graph only ever
 * carries what the child plays.
 *
 * **The limiter is the reason this graph has a shape** (plan §0): a drum pad hit at full
 * velocity is a sharp peak a record never has, and twenty of them at once is a child with both
 * hands on the pads. Two stages:
 *   1. A DynamicsCompressor set as hard as it goes — no knee, ratio 20, 1 ms attack. It does the
 *      musical part, but it is not a brickwall: its attack lets the first milliseconds of a
 *      transient through, and Chromium adds automatic makeup gain after it.
 *   2. So a WaveShaper after it, whose curve (voices.ts `ceilingCurve`) is the identity at
 *      ordinary levels and bends into −1 dBFS. A WaveShaper cannot output more than its curve's
 *      end points, so this is the guarantee, and it is tested where it can be: in voices.test.ts.
 *
 * Under `audio_stack: pipewire` this reaches the Scarlett through PipeWire beside squeezelite.
 * Under `alsa` the kiosk's browser user has no sound device at all (ARCHITECTURE §7.2), so the
 * studio is silent there: it needs the PipeWire switch.
 */
import type { Bank, StudioEvent } from "./midi.ts";
import { DRUMS, FUN, NOTES, POLYSYNTH, type HeldVoice, type KeyInstrument, type PadKit, type VoiceKit } from "./synth.ts";
import {
  BankSlots, CEILING, KNOBS, MAX_KEY_VOICES, MAX_ONE_SHOTS, VoicePool, ceilingCurve, knobStep, pitchCents, toBands, velocityGain,
} from "./voices.ts";

export interface EngineOptions {
  /** Bank 1, 2, 3. Defaults to the synthesised drums, fun sounds and pentatonic mallet. */
  kits?: readonly [PadKit, PadKit, PadKit];
  keys?: KeyInstrument;
  /** For a test or a page that already owns one. Otherwise the engine makes its own. */
  context?: AudioContext;
}

/** The instrument bus's level before the limiter: headroom for a few pads at once. */
const INST_LEVEL = 0.7;

/**
 * How many dB below full Music Assistant's volume 1 (of 100) is, as the record hears it:
 * squeezelite under PipeWire does MA's volume itself, on a decibel scale. Approximate: 50 made
 * the pads too quiet on kiosk-1 (2026-12-11), and the mix on the studio screen corrects the rest
 * by ear. The point is that the pads and the record move together.
 */
export const VOLUME_RANGE_DB = 30;
/** One step of the studio screen's mix (settings `studioMix`, -2 … +2). */
export const MIX_STEP_DB = 6;

const dbGain = (db: number) => Math.pow(10, db / 20);

/**
 * The studio's output gain for the speaker's volume (0..1 of Music Assistant's 0..100), so a
 * pad is as loud as the record at the same volume and moves with it (owner, 2026-12-11: the
 * pads were far louder than the record). `mix` (steps) moves the pads against the record; the
 * result is never above what the record gets at `ceiling` (0..1), so his ceiling holds for the
 * pads too. 0 is silent.
 */
export function volumeGain(level: number, mix = 0, ceiling = 1): number {
  if (!(level > 0)) return 0;
  const at = (l: number) => dbGain(-VOLUME_RANGE_DB * (1 - Math.min(1, l)));
  return Math.min(at(level) * dbGain(mix * MIX_STEP_DB), at(ceiling > 0 ? ceiling : 1));
}
const ECHO_S = 0.28;

export class StudioEngine {
  readonly ctx: AudioContext;
  /** After the limiter: exactly what the speaker gets from the studio. For the visualiser. */
  readonly analyser: AnalyserNode;

  readonly #kits: BankSlots<PadKit>;
  #keys: KeyInstrument;
  readonly #inst: GainNode;
  /** The loop playing (`loop`), to end it. */
  #loopStop: (() => void) | null = null;
  /** A held pad's pressure, 0..1: closes the filter (`pressure`). */
  #pressure = 0;
  #pressureTimer: ReturnType<typeof setTimeout> | undefined;
  /** The speaker's volume (volumeGain), last before the speaker. */
  readonly #out: GainNode;
  /**
   * Where a full-screen game's sound comes in (games/sound.ts): past the knobs, before the
   * limiter, so a game is held to the same ceiling and follows the speaker's volume as the pads.
   */
  readonly gameIn: GainNode;
  readonly #filter: BiquadFilterNode;
  readonly #echoWet: GainNode;
  readonly #echoFeedback: GainNode;
  readonly #noise: AudioBuffer;
  /** His own held keys. */
  readonly #pool = new VoicePool<HeldVoice>(MAX_KEY_VOICES);
  /**
   * Keys a track or a game plays. Apart from his, so that a track playing the note he holds
   * does not cut his off, and so that a track's chord never counts as him holding something.
   */
  readonly #played = new VoicePool<HeldVoice>(MAX_KEY_VOICES);
  readonly #knobs: number[] = KNOBS.map((k) => k.initial);
  #sounding = 0;
  #detune = 0;
  #bins: Uint8Array<ArrayBuffer>;
  #time: Uint8Array<ArrayBuffer>;
  #closed = false;

  constructor(opts: EngineOptions = {}) {
    this.#kits = new BankSlots<PadKit>(opts.kits ?? [DRUMS, FUN, NOTES]);
    this.#keys = opts.keys ?? POLYSYNTH;
    // "interactive" asks for the smallest buffer the device allows; latency is the feel.
    const ctx = (this.ctx = opts.context ?? new AudioContext({ latencyHint: "interactive" }));

    this.#inst = ctx.createGain();
    this.#inst.gain.value = INST_LEVEL;
    this.#filter = ctx.createBiquadFilter();
    this.#filter.type = "lowpass";
    this.#filter.Q.value = 2;
    const sum = ctx.createGain();
    const delay = ctx.createDelay(1);
    delay.delayTime.value = ECHO_S;
    this.#echoFeedback = ctx.createGain();
    this.#echoWet = ctx.createGain();

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.1;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = ceilingCurve(2049, CEILING);
    // Oversampled, so the bend into the ceiling does not alias into a fizz on loud hits.
    ceiling.oversample = "2x";

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.55;
    this.#bins = new Uint8Array(this.analyser.frequencyBinCount);
    this.#time = new Uint8Array(this.analyser.fftSize);

    this.#inst.connect(this.#filter);
    this.#filter.connect(sum);
    this.#filter.connect(delay);
    delay.connect(this.#echoFeedback).connect(delay);
    delay.connect(this.#echoWet).connect(sum);
    this.#out = ctx.createGain();
    this.#out.gain.value = volumeGain(0.15);
    this.gameIn = ctx.createGain();
    this.gameIn.connect(sum);
    sum.connect(limiter).connect(ceiling).connect(this.analyser).connect(this.#out).connect(ctx.destination);

    const noise = (this.#noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate));
    const ch = noise.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;

    for (let i = 0; i < KNOBS.length; i++) this.#applyKnob(i);
  }
  /** The speaker's volume and ceiling, 0..1 of Music Assistant's 0..100, and the mix (volumeGain). */
  setVolume(level: number, mix = 0, ceiling = 1): void {
    this.#out.gain.setTargetAtTime(volumeGain(level, mix, ceiling), this.ctx.currentTime, 0.05);
  }


  /**
   * Resume a suspended context. The kiosk runs Chromium with
   * `--autoplay-policy=no-user-gesture-required`, so this is a formality there; anywhere else
   * a context made before a tap starts suspended, and the first tap must wake it.
   */
  wake(): void {
    if (this.ctx.state === "suspended" && !this.#closed) void this.ctx.resume().catch(() => {});
  }

  /** True while anything is sounding or held — what counts as "he is playing". */
  get busy(): boolean { return this.#pool.size > 0 || this.#played.size > 0 || this.#sounding > 0; }
  get held(): boolean { return this.#pool.size > 0; }

  play(e: StudioEvent): void {
    if (this.#closed) return;
    this.wake();
    if (e.kind === "pad") this.pad(e.bank, e.index, e.velocity);
    else if (e.kind === "key") e.on ? this.keyOn(e.note, e.velocity) : this.keyOff(e.note);
    else if (e.kind === "knob") this.knob(e);
    else if (e.kind === "pressure") this.pressure(e.value);
    // A button makes no sound.
  }

  /** A pad, now — or at `when` (context time), for the loop and a track playing back. */
  pad(bank: Bank, index: number, velocity: number, when?: number): void {
    this.padWith(this.#kits.get(bank), index, velocity, when);
  }

  /** A pad of a kit that is not on a bank: an old track's chop. */
  padWith(kit: PadKit | undefined, index: number, velocity: number, when?: number): void {
    const hit = kit?.pads[index];
    if (!hit || this.#sounding >= MAX_ONE_SHOTS || this.#closed) return;
    hit(this.#voiceKit(), this.#inst, Math.max(this.ctx.currentTime, when ?? 0), velocityGain(velocity));
  }

  /** A key down: his own (`his`, the default), or one a track or a game plays (`played`). */
  keyOn(note: number, velocity: number, when?: number, from: "his" | "played" = "his"): void {
    const t = Math.max(this.ctx.currentTime, when ?? 0);
    const voice = this.#keys.start(this.#voiceKit(), this.#inst, note, velocityGain(velocity), t);
    (from === "his" ? this.#pool : this.#played).add(note, voice)?.voice.stop(t);
  }

  keyOff(note: number, when?: number, from: "his" | "played" = "his"): void {
    (from === "his" ? this.#pool : this.#played).remove(note)?.stop(Math.max(this.ctx.currentTime, when ?? 0));
  }

  /** The kit on a bank now. */
  kit(bank: Bank): PadKit { return this.#kits.get(bank); }

  /**
   * A bank's samples, arrived. Sounds already ringing finish as they are; the next hit plays the
   * new kit. Bank 2's are ignored once his chop is on it (voices.ts, BankSlots).
   */
  setKit(bank: Bank, kit: PadKit): void {
    this.#kits.setSamples(bank, kit);
  }

  /**
   * A bit of a record, looping ("again", his clips): through the knobs, the limiter and the
   * volume like a pad, until the returned stop. One at a time: a new one ends the old.
   */
  loop(samples: Float32Array<ArrayBuffer>, rate: number): () => void {
    this.#loopStop?.();
    if (this.#closed || samples.length === 0) return () => {};
    const buf = this.ctx.createBuffer(1, samples.length, rate);
    buf.copyToChannel(samples, 0);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = 0.9;
    src.connect(g).connect(this.#inst);
    src.start();
    let done = false;
    const stop = () => {
      if (done) return;
      done = true;
      if (this.#loopStop === stop) this.#loopStop = null;
      const t = this.ctx.currentTime;
      g.gain.setTargetAtTime(0, t, 0.02);
      try { src.stop(t + 0.15); } catch { /* the context is gone */ }
    };
    this.#loopStop = stop;
    return stop;
  }

  /** A kit chosen with ›: plays from the next hit, his chop or not. */
  selectKit(bank: Bank, kit: PadKit): void {
    this.#kits.select(bank, kit);
  }

  /** His chop, while there is one. */
  get chopKit(): PadKit | null { return this.#kits.chop; }

  /** His chop on bank 2, which no sample arriving later replaces. */
  setChop(kit: PadKit): void {
    this.#kits.setChop(kit);
  }

  /** Swap the keyboard's instrument. Held notes are let go first, so none is left hanging. */
  setKeys(keys: KeyInstrument): void {
    this.allOff();
    this.#keys = keys;
  }

  /**
   * Let go of every held key, for a lost connection or the studio being turned off; or, with
   * "played", only of the keys a track or a game held (a track stopped while he holds a chord).
   */
  allOff(only?: "played"): void {
    const t = this.ctx.currentTime;
    for (const v of [...(only ? [] : this.#pool.clear()), ...this.#played.clear()]) v.stop(t);
  }

  /**
   * A firm press held on a pad: the filter closes with it, a "wah" under his hand, and opens
   * again as he lets go (the JP-1 sends the pressure falling to nothing before the note-off).
   * At most 3 octaves down, from wherever the filter knob is.
   */
  pressure(value: number): void {
    this.#pressure = Math.max(0, Math.min(1, value));
    this.#applyKnob(KNOBS.findIndex((k) => k.name === "filter"));
    clearTimeout(this.#pressureTimer);
    // A note-off that never came, or a last value that was not 0: back to open by itself.
    if (this.#pressure > 0) this.#pressureTimer = setTimeout(() => this.pressure(0), 400);
  }

  knob(e: Extract<StudioEvent, { kind: "knob" }>): void {
    if (e.index < 0 || e.index >= this.#knobs.length) return;
    this.#knobs[e.index] = knobStep(this.#knobs[e.index], e);
    this.#applyKnob(e.index);
  }

  /**
   * The pitch knob back to the middle: in tune. For the studio coming up again after he left it,
   * so he does not come back to a machine still turned down an octave. Never while he plays.
   */
  centrePitch(): void {
    const i = KNOBS.findIndex((k) => k.name === "pitch");
    this.#knobs[i] = KNOBS[i].initial;
    this.#applyKnob(i);
  }

  /**
   * Fill `bands` (0..1, log-spaced) and `wave` (−1..1) from what the studio is playing, in the
   * shape visualiser.ts draws. Returns false when there is nothing audible.
   */
  readBands(bands: Float32Array, wave: Float32Array): boolean {
    if (this.#closed) return false;
    this.analyser.getByteFrequencyData(this.#bins);
    const any = toBands(this.#bins, this.ctx.sampleRate, bands);
    if (any) {
      this.analyser.getByteTimeDomainData(this.#time);
      const step = this.#time.length / wave.length;
      for (let i = 0; i < wave.length; i++) wave[i] = (this.#time[Math.floor(i * step)] - 128) / 128;
    }
    return any;
  }

  async close(): Promise<void> {
    if (this.#closed) return;
    this.allOff();
    clearTimeout(this.#pressureTimer);
    this.#loopStop?.();
    this.#closed = true;
    await this.ctx.close().catch(() => {});
  }

  #applyKnob(i: number): void {
    const v = this.#knobs[i], t = this.ctx.currentTime;
    switch (KNOBS[i].name) {
      case "echo":
        // Feedback stops at 0.55 so the echo always dies away; it never runs into a howl.
        this.#echoWet.gain.setTargetAtTime(v * 0.5, t, 0.03);
        this.#echoFeedback.gain.setTargetAtTime(v * 0.55, t, 0.03);
        break;
      case "filter":
        // 350 Hz to 18 kHz, exponential: closed is muffled but still clearly playing.
        this.#filter.frequency.setTargetAtTime(Math.max(120, 350 * (18_000 / 350) ** v / 8 ** this.#pressure), t, 0.03);
        break;
      case "pitch":
        // ±1 octave in semitones, in tune across the middle (pitchCents), for voices that start from now on.
        this.#detune = pitchCents(v);
        break;
    }
  }

  #voiceKit(): VoiceKit {
    return {
      ctx: this.ctx,
      noise: this.#noise,
      detune: this.#detune,
      started: (src) => {
        this.#sounding++;
        src.onended = () => {
          this.#sounding--;
          src.disconnect();
        };
      },
    };
  }
}
