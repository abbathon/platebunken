/**
 * The studio's sound arithmetic: everything engine.ts needs that is not Web Audio itself.
 *
 * Kept here, pure, because node:test has no AudioContext. What can be got wrong in numbers —
 * the loudness curve, the voice cap, the limiter's ceiling, where a knob sits — is tested in
 * voices.test.ts; engine.ts only wires nodes together.
 */
import type { StudioEvent } from "./midi.ts";

export const mtof = (note: number): number => 440 * 2 ** ((note - 69) / 12);

/**
 * Velocity 0..1 → peak gain 0..1. A curve rather than a line, because a child's hits are
 * mostly hard and a linear map leaves the top quarter of the range doing all the work. The
 * floor is above zero so a hit he barely lands still makes a sound — silence after a press
 * reads as broken at four.
 */
export function velocityGain(v: number): number {
  const x = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
  return 0.08 + 0.92 * x ** 1.6;
}

/**
 * Bank 3: C major pentatonic from C3, sixteen notes rising. Pentatonic, because it has no two
 * notes that clash, so nothing he plays can sound wrong — and C, because a fixed key is the
 * honest choice until the record's key is known. (Following the record's key is a later idea.)
 */
export const PENTATONIC: readonly number[] = [48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];

/** The keyboard's polyphony. Ten fingers; more than that is fists, and fists should steal. */
export const MAX_KEY_VOICES = 10;

/**
 * Pad hits sounding at once, all banks together. Beyond this a new hit is dropped rather than
 * started: the kiosk is an old X270, and a child drumming with both hands on sixteen pads can
 * start hundreds of short voices a minute. Each lives under two seconds, so this is reached only
 * by a real flurry, and in a flurry one missing hit is inaudible.
 */
export const MAX_ONE_SHOTS = 48;

/**
 * The brickwall's ceiling, in linear full scale: about −1 dBFS. The compressor ahead of it does
 * the musical limiting; this is the guarantee that nothing gets past, whatever piles up.
 */
export const CEILING = 0.89;

/**
 * A WaveShaper curve that is the identity for ordinary levels and bends smoothly into
 * ±ceiling. A WaveShaper clamps any input outside −1..1 to the curve's end points, so the
 * curve's own extremes are the output's extremes: nothing can come out louder than `ceiling`.
 */
export function ceilingCurve(n: number, ceiling = CEILING, knee = 0.5): Float32Array<ArrayBuffer> {
  const out = new Float32Array(n);
  const span = ceiling - knee;
  const a = (1 - knee) / span;
  const norm = Math.tanh(a);   // so x = 1 lands exactly on the ceiling
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, m = Math.abs(x);
    const y = m <= knee ? m : knee + span * (Math.tanh(((m - knee) / span)) / norm);
    out[i] = Math.sign(x) * Math.min(ceiling, y);
  }
  return out;
}

/**
 * Notes held on the keyboard, oldest first, capped. `add` hands back whatever voice must be
 * stopped to make room — the same key's previous voice, or the oldest one — so the caller does
 * the stopping and this stays free of audio.
 */
export class VoicePool<V> {
  readonly #cap: number;
  #held = new Map<number, V>();   // insertion order is age

  constructor(cap: number) {
    this.#cap = cap;
  }

  get size(): number { return this.#held.size; }
  notes(): number[] { return [...this.#held.keys()]; }

  add(note: number, voice: V): { note: number; voice: V } | null {
    let stolen: { note: number; voice: V } | null = null;
    const same = this.#held.get(note);
    if (same !== undefined) {
      this.#held.delete(note);
      stolen = { note, voice: same };
    } else if (this.#held.size >= this.#cap) {
      const [oldNote, oldVoice] = this.#held.entries().next().value!;
      this.#held.delete(oldNote);
      stolen = { note: oldNote, voice: oldVoice };
    }
    this.#held.set(note, voice);
    return stolen;
  }

  remove(note: number): V | null {
    const v = this.#held.get(note);
    if (v === undefined) return null;
    this.#held.delete(note);
    return v;
  }

  clear(): V[] {
    const all = [...this.#held.values()];
    this.#held.clear();
    return all;
  }
}

/**
 * What the eight knobs do, by index. Each starts where it sounds like nothing has been done,
 * and each range is chosen so every position is still fun (plan §1): the filter never closes
 * all the way, the echo never runs away, the pitch stays within an octave.
 *
 * Indices 3–7 are spare: they are meant for the guitar amp's gain and tone (plan §1, "Guitar"),
 * which plays natively and not in this engine.
 */
export const KNOBS = [
  { name: "echo", initial: 0 },
  { name: "filter", initial: 1 },
  { name: "pitch", initial: 0.5 },
  { name: "spare3", initial: 0 },
  { name: "spare4", initial: 0 },
  { name: "spare5", initial: 0 },
  { name: "spare6", initial: 0 },
  { name: "spare7", initial: 0 },
] as const;

/** Either side of the pitch knob's middle that is still "in tune" (±6 % of its turn). */
export const PITCH_DEAD = 0.06;

/**
 * The pitch knob (0..1) as cents: whole semitones, ±1 octave, and a wide middle that is exactly
 * in tune. A knob's middle is 63 or 64 of 127, never one half, so without the dead zone the
 * studio stayed a few cents out after he turned it back; between semitones it sounded wrong.
 */
export function pitchCents(v: number): number {
  const d = v - 0.5;
  if (Math.abs(d) <= PITCH_DEAD) return 0;
  const semis = Math.round(((Math.abs(d) - PITCH_DEAD) / (0.5 - PITCH_DEAD)) * 12);
  return Math.sign(d) * Math.min(12, semis) * 100 || 0;
}

/** Detents of an endless knob per full sweep. */
const DETENTS = 64;

/** A knob's new position 0..1 after an event, from either an absolute or a relative knob. */
export function knobStep(current: number, e: Extract<StudioEvent, { kind: "knob" }>): number {
  const next = "value" in e ? e.value : current + e.delta / DETENTS;
  return Math.max(0, Math.min(1, next));
}

const LOW_HZ = 40, HIGH_HZ = 16_000;

/**
 * Analyser bins (getByteFrequencyData) → `out.length` log-spaced bands 0..1, the shape
 * visualiser.ts draws from the record's feed. Returns whether there is anything to draw.
 *
 * A band narrower than one bin — the bottom few, at fftSize 1024 — takes its nearest bin, so
 * the bass is not drawn as gaps.
 */
export function toBands(bins: Uint8Array, sampleRate: number, out: Float32Array): boolean {
  const binHz = sampleRate / (bins.length * 2);
  const ratio = HIGH_HZ / LOW_HZ;
  let any = false;
  for (let b = 0; b < out.length; b++) {
    const lo = LOW_HZ * ratio ** (b / out.length), hi = LOW_HZ * ratio ** ((b + 1) / out.length);
    let i0 = Math.floor(lo / binHz), i1 = Math.ceil(hi / binHz);
    if (i1 <= i0) i1 = i0 + 1;
    i0 = Math.min(i0, bins.length - 1);
    i1 = Math.min(i1, bins.length);
    let m = 0;
    for (let i = i0; i < i1; i++) if (bins[i] > m) m = bins[i];
    out[b] = m / 255;
    if (m > 2) any = true;
  }
  return any;
}

/**
 * The three pad banks. Bank 2 (index 1) is the fun sounds until he makes a chop, and his chop
 * from then on: the fun sounds' samples, decoding in the background when the studio starts,
 * must not land on top of a chop that was loaded before them (studio/index.ts, maker.ts).
 */
export class BankSlots<K> {
  readonly #kits: [K, K, K];
  #chop: K | null = null;

  constructor(kits: readonly [K, K, K]) {
    this.#kits = [...kits] as [K, K, K];
  }

  get(bank: 0 | 1 | 2): K { return this.#kits[bank]; }

  get hasChop(): boolean { return this.#chop !== null; }

  /** His chop, while there is one. */
  get chop(): K | null { return this.#chop; }

  /** A bank's samples, arrived. Bank 2's are ignored once a chop is on it. */
  setSamples(bank: 0 | 1 | 2, kit: K): void {
    if (bank === 1 && this.#chop !== null) return;
    this.#kits[bank] = kit;
  }

  /** His chop, on bank 2, for good. */
  setChop(kit: K): void {
    this.#kits[1] = kit;
    this.#chop = kit;
  }

  /** A kit chosen with › (cycleKit): it plays from the next hit, chop or not. */
  select(bank: 0 | 1 | 2, kit: K): void {
    this.#kits[bank] = kit;
  }
}

/** The kit after `current` among `options`, wrapping round; the first when `current` is none of them. */
export function cycleKit<K>(options: readonly K[], current: K): { kit: K; at: number } | null {
  if (!options.length) return null;
  const at = (options.indexOf(current) + 1) % options.length;
  return { kit: options[at], at };
}
