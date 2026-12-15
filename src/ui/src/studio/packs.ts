/**
 * More kits for the pads, made in the browser (from the throwaway pads prototype, 2026-12-04):
 * an 808-style drum machine, lo-fi drums, percussion, bass, synth stabs, the piano on the pads,
 * sung voices, orchestra hits and effects. Nine packs of sixteen sounds.
 *
 * No new audio file is downloaded for any of them. Each pad is either one of the CC0 samples
 * already in /studio/samples/ (CREDITS.md there), reworked — slowed, filtered, crushed,
 * reversed — or synthesised from oscillators and noise. Both are rendered once, offline
 * (OfflineAudioContext), into an ordinary buffer per pad, so a pack plays exactly like a sampled
 * kit (synth.ts `samplePads`): no oscillator is built on a hit, and the X270 pays for a pack
 * once, at load, not on every hit.
 *
 * A pack names every file it reads (`files`), and a recipe can read no other: samples.test.ts
 * checks that each of them is shipped and credited, so a pack can never bring in audio that
 * has no licence.
 *
 * Which bank each pack belongs to, so › steps to it on that bank, is samples.ts's `KITS`. The
 * pitched ones sit on bank 3 and play its notes: C major pentatonic (voices.ts PENTATONIC), so
 * nothing he plays there clashes with anything else.
 *
 * What can be got wrong in numbers here — the loudness, and how much silence is kept at a
 * sound's end — is `normalise` and `tailLength`, tested in packs.test.ts. The recipes themselves
 * were tuned by ear in the prototype.
 */
import { PENTATONIC, mtof } from "./voices.ts";
import { DRUM_FILES, PIANO_ROOTS, nearestRoot, noteNumber } from "./samples.ts";

export const PACK_IDS = ["808", "lofi", "perc", "bass", "stabs", "piano", "voices", "orchestra", "fx"] as const;
export type PackId = (typeof PACK_IDS)[number];

const BASE = "studio/samples/";

// ── loudness and length ────────────────────────────────────────────

/** Every pack's peak: −1 dBFS, so no pack is much louder or quieter than another. */
export const PACK_PEAK = 0.89;

/** Scale `d` in place so its loudest sample is `peak`. Silence stays silence. */
export function normalise(d: Float32Array, peak = PACK_PEAK): void {
  let m = 0;
  for (const x of d) m = Math.max(m, Math.abs(x));
  if (m === 0) return;
  const g = peak / m;
  for (let i = 0; i < d.length; i++) d[i] *= g;
}

/** Below this a sound's tail is silence (−66 dBFS): the room is louder than that. */
export const TAIL_FLOOR = 0.0005;

/**
 * How much of a rendered sound to keep: up to the last sample above the floor, and a few
 * milliseconds more for the fade. A render is as long as the longest pad of its pack needs, so
 * most pads are mostly silence; cutting it keeps nine packs in a few megabytes, not fifty.
 */
export function tailLength(d: Float32Array, rate: number, floor = TAIL_FLOOR): number {
  let last = d.length - 1;
  while (last >= 0 && Math.abs(d[last]) < floor) last--;
  if (last < 0) return 0;
  return Math.min(d.length, last + 1 + Math.round(rate * 0.005));
}

/** A short fade over the last 10 ms of `d`, so a cut tail never ends in a click. */
function fadeOut(d: Float32Array, rate: number): void {
  const n = Math.min(d.length, Math.floor(0.01 * rate));
  for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n;
}

// ── rendering ──────────────────────────────────────────────────────

/** What a recipe draws on: the offline context, and the files its pack named. */
interface Studio {
  o: OfflineAudioContext;
  file(path: string): Promise<AudioBuffer>;
}
type Patch = (s: Studio, out: AudioNode) => void | Promise<void>;

async function renderOne(rate: number, seconds: number, patch: Patch, file: (o: BaseAudioContext, p: string) => Promise<AudioBuffer>,
  into: BaseAudioContext): Promise<AudioBuffer> {
  const o = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
  const bus = o.createGain();
  bus.connect(o.destination);
  await patch({ o, file: (p) => file(o, p) }, bus);
  const d = (await o.startRendering()).getChannelData(0);
  normalise(d);
  const keep = d.subarray(0, Math.max(1, tailLength(d, rate)));
  fadeOut(keep, rate);
  const b = into.createBuffer(1, keep.length, rate);
  b.copyToChannel(keep, 0);
  return b;
}

const noise = (o: BaseAudioContext, seconds: number): AudioBuffer => {
  const b = o.createBuffer(1, Math.ceil(seconds * o.sampleRate), o.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
};
const src = (o: OfflineAudioContext, buf: AudioBuffer, t = 0): AudioBufferSourceNode => {
  const s = o.createBufferSource(); s.buffer = buf; s.start(t); return s;
};
const osc = (o: OfflineAudioContext, type: OscillatorType, f: number, t = 0, dur = 2): OscillatorNode => {
  const s = o.createOscillator(); s.type = type; s.frequency.value = f; s.start(t); s.stop(t + dur); return s;
};
const amp = (o: OfflineAudioContext, a: number, peak: number, d: number, t = 0): GainNode => {
  const g = o.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  return g;
};
const filt = (o: OfflineAudioContext, type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode => {
  const b = o.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b;
};
/** A small room: a convolver with a decaying noise tail. */
function room(o: OfflineAudioContext, seconds = 1.2, wet = 0.35): { input: AudioNode; out: AudioNode } {
  const ir = o.createBuffer(2, Math.ceil(seconds * o.sampleRate), o.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  }
  const input = o.createGain(), out = o.createGain();
  const cv = o.createConvolver(); cv.buffer = ir;
  const w = o.createGain(); w.gain.value = wet;
  input.connect(out); input.connect(cv).connect(w).connect(out);
  return { input, out };
}
const shaper = (o: OfflineAudioContext, f: (x: number) => number): WaveShaperNode => {
  const ws = o.createWaveShaper();
  const c = new Float32Array(1024);
  for (let i = 0; i < c.length; i++) c[i] = f((i / 1023) * 2 - 1);
  ws.curve = c;
  return ws;
};
/** A crunchy curve with few steps, for the lo-fi kit. */
const crush = (o: OfflineAudioContext, steps = 20) => shaper(o, (x) => Math.round(Math.tanh(x * 1.6) * steps) / steps);
const drive = (o: OfflineAudioContext, k = 3) => shaper(o, (x) => Math.tanh(x * k));

// ── the sounds, recipe by recipe ───────────────────────────────────

/** The 808's six square waves, the root of its hats and cymbal. */
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];
const metal = (decay: number, hp = 7000, level = 0.4): Patch => ({ o }, out) => {
  const bp = filt(o, "bandpass", 10000, 0.8);
  for (const f of METAL) osc(o, "square", f * 1.7, 0, decay + 0.1).connect(bp);
  bp.connect(filt(o, "highpass", hp)).connect(amp(o, 0.001, level, decay)).connect(out);
};
const kick808 = (len: number, f0 = 150): Patch => ({ o }, out) => {
  const s = osc(o, "sine", f0, 0, len + 0.1);
  s.frequency.setValueAtTime(f0, 0); s.frequency.exponentialRampToValueAtTime(46, 0.09);
  s.connect(drive(o, 1.6)).connect(amp(o, 0.002, 1, len)).connect(out);
  osc(o, "square", 1200, 0, 0.01).connect(amp(o, 0.0005, 0.2, 0.008)).connect(out);
};
const snare808: Patch = ({ o }, out) => {
  osc(o, "triangle", 185, 0, 0.3).connect(amp(o, 0.001, 0.6, 0.12)).connect(out);
  osc(o, "triangle", 330, 0, 0.3).connect(amp(o, 0.001, 0.3, 0.08)).connect(out);
  src(o, noise(o, 0.4)).connect(filt(o, "highpass", 1800)).connect(amp(o, 0.001, 0.7, 0.22)).connect(out);
};
const clap808: Patch = ({ o }, out) => {
  const n = noise(o, 0.6), bp = filt(o, "bandpass", 1150, 1.4);
  for (const t of [0, 0.011, 0.023]) src(o, n, t).connect(amp(o, 0.001, 0.8, 0.012, t)).connect(bp);
  src(o, n, 0.03).connect(amp(o, 0.002, 0.7, 0.28, 0.03)).connect(bp);
  bp.connect(out);
};
const tom808 = (f: number): Patch => ({ o }, out) => {
  const s = osc(o, "sine", f * 1.4, 0, 0.7);
  s.frequency.exponentialRampToValueAtTime(f, 0.06);
  s.connect(amp(o, 0.002, 1, 0.45)).connect(out);
  src(o, noise(o, 0.1)).connect(filt(o, "lowpass", 1200)).connect(amp(o, 0.001, 0.15, 0.04)).connect(out);
};
const cowbell808: Patch = ({ o }, out) => {
  const bp = filt(o, "bandpass", 800, 1.2);
  osc(o, "square", 540, 0, 0.6).connect(bp); osc(o, "square", 800, 0, 0.6).connect(bp);
  bp.connect(amp(o, 0.001, 0.8, 0.32)).connect(out);
};
const blip = (type: OscillatorType, f: number, d: number): Patch => ({ o }, out) => {
  osc(o, type, f, 0, d + 0.1).connect(amp(o, 0.001, 0.9, d)).connect(out);
};
const conga = (f: number, slap = false): Patch => ({ o }, out) => {
  const s = osc(o, "sine", f * 1.25, 0, 0.6);
  s.frequency.exponentialRampToValueAtTime(f, 0.03);
  s.connect(amp(o, 0.001, 1, slap ? 0.12 : 0.32)).connect(out);
  src(o, noise(o, 0.1)).connect(filt(o, "bandpass", slap ? 3000 : 1500, 1)).connect(amp(o, 0.001, slap ? 0.6 : 0.25, 0.03)).connect(out);
};
const maracas: Patch = ({ o }, out) => {
  src(o, noise(o, 0.2)).connect(filt(o, "highpass", 5000)).connect(amp(o, 0.012, 0.8, 0.06)).connect(out);
};
const guiro: Patch = ({ o }, out) => {
  const g = o.createGain(); g.gain.value = 0;
  const lg = o.createGain(); lg.gain.value = 0.5;
  osc(o, "square", 38, 0, 0.5).connect(lg).connect(g.gain);
  src(o, noise(o, 0.5)).connect(filt(o, "bandpass", 3200, 2)).connect(g).connect(amp(o, 0.02, 1, 0.3)).connect(out);
};

/**
 * One of the shipped samples through a chain, at a rate, or backwards. `loud` brings it to full
 * scale first, for a chain whose sound depends on level: the lo-fi kit's crusher has twenty
 * steps, and a quiet shaker under the first of them came out as silence.
 */
const fromFile = (path: string, opt: { rate?: number; chain?: (o: OfflineAudioContext) => AudioNode[]; reverse?: boolean; loud?: boolean } = {}): Patch =>
  async ({ o, file }, out) => {
    const b = await file(path);
    for (let c = 0; c < b.numberOfChannels; c++) {
      if (opt.reverse) b.getChannelData(c).reverse();
      if (opt.loud) normalise(b.getChannelData(c), 1);
    }
    const s = o.createBufferSource(); s.buffer = b; s.playbackRate.value = opt.rate ?? 1;
    let node: AudioNode = s;
    for (const n of opt.chain?.(o) ?? []) { node.connect(n); node = n; }
    node.connect(out);
    s.start(0);
  };

const PIANO = PIANO_ROOTS.map(noteNumber);
/** A piano note from the nearest recorded root, by rate (samples.ts `nearestRoot`). */
const pianoNote = (note: number): Patch => async ({ o, file }, out) => {
  const { root, rate } = nearestRoot(note, PIANO);
  const s = o.createBufferSource();
  s.buffer = await file(`piano/${PIANO_ROOTS[PIANO.indexOf(root)]}.ogg`);
  s.playbackRate.value = rate;
  s.connect(amp(o, 0.002, 0.5, 1.6)).connect(out);
  s.start(0);
};

/** A bass note: round and driven on the low pads, an acid squelch on every other high one. */
const bassNote = (n: number, acid: boolean): Patch => ({ o }, out) => {
  const f = mtof(n);
  if (!acid) {
    const lp = filt(o, "lowpass", 900);
    osc(o, "sine", f, 0, 0.9).connect(lp);
    osc(o, "triangle", f * 2, 0, 0.9).connect(amp(o, 0.002, 0.25, 0.3)).connect(lp);
    lp.connect(drive(o, 2.2)).connect(amp(o, 0.004, 1, 0.7)).connect(out);
  } else {
    const lp = filt(o, "lowpass", 200, 9);
    lp.frequency.setValueAtTime(200, 0); lp.frequency.linearRampToValueAtTime(2600, 0.015); lp.frequency.exponentialRampToValueAtTime(220, 0.35);
    osc(o, "sawtooth", f, 0, 0.7).connect(lp);
    lp.connect(drive(o, 1.8)).connect(amp(o, 0.003, 1, 0.5)).connect(out);
  }
};

/** A chord stab: detuned saws (the low row) or squares an octave up (the high row) through a closing filter. */
const stab = (notes: readonly number[], kind: "saw" | "square"): Patch => ({ o }, out) => {
  const lp = filt(o, "lowpass", 400, 2);
  lp.frequency.setValueAtTime(kind === "saw" ? 6000 : 3200, 0); lp.frequency.exponentialRampToValueAtTime(500, 0.4);
  for (const n of notes) for (const det of kind === "saw" ? [-9, 0, 9] : [0, 1200]) {
    const s = osc(o, kind === "saw" ? "sawtooth" : "square", mtof(n), 0, 0.8); s.detune.value = det;
    s.connect(lp);
  }
  const r = room(o, 1.4, 0.4);
  lp.connect(amp(o, 0.003, 0.35, kind === "saw" ? 0.5 : 0.28)).connect(r.input); r.out.connect(out);
};

/** A sung vowel: a sawtooth voice through three formant filters, with a little vibrato. */
const FORMANTS: Record<string, [number, number, number]> = {
  a: [800, 1150, 2900], o: [450, 800, 2830], e: [350, 2000, 2800], u: [325, 700, 2530], i: [270, 2300, 3000],
};
const vowel = (n: number, from: string, to = from, glide = false): Patch => ({ o }, out) => {
  const v = osc(o, "sawtooth", mtof(n) * (glide ? 0.94 : 1), 0, 0.7);
  if (glide) v.frequency.linearRampToValueAtTime(mtof(n), 0.12);
  const vg = o.createGain(); vg.gain.value = mtof(n) * 0.012;
  osc(o, "sine", 5.5, 0, 0.7).connect(vg).connect(v.frequency);
  const mix = o.createGain();
  FORMANTS[from].forEach((f, k) => {
    const bp = filt(o, "bandpass", f, 9 - k * 2);
    if (to !== from) bp.frequency.linearRampToValueAtTime(FORMANTS[to][k], 0.3);
    const g = o.createGain(); g.gain.value = [1, 0.6, 0.25][k];
    v.connect(bp).connect(g).connect(mix);
  });
  const r = room(o, 1.0, 0.3);
  mix.connect(amp(o, 0.03, 1, 0.45)).connect(r.input); r.out.connect(out);
};
const hey: Patch = (s, out) => {
  src(s.o, noise(s.o, 0.1)).connect(filt(s.o, "bandpass", 2500, 2)).connect(amp(s.o, 0.005, 0.5, 0.05)).connect(out);
  void vowel(64, "e", "i", true)(s, out);
};

/** An orchestra hit: a chord of detuned saws, a low triangle and a timpani, in a big room. */
const orchHit = (root: number, minor: boolean): Patch => ({ o }, out) => {
  const r = room(o, 1.8, 0.55);
  const lp = filt(o, "lowpass", 5000, 1); lp.frequency.exponentialRampToValueAtTime(900, 0.5);
  for (const n of [root - 12, root, root + (minor ? 3 : 4), root + 7, root + 12]) {
    for (const det of [-7, 7]) { const s = osc(o, "sawtooth", mtof(n), 0, 1); s.detune.value = det; s.connect(lp); }
  }
  lp.connect(amp(o, 0.004, 0.3, 0.55)).connect(r.input);
  osc(o, "triangle", mtof(root - 24), 0, 1).connect(amp(o, 0.003, 0.6, 0.4)).connect(r.input);
  src(o, noise(o, 0.3)).connect(filt(o, "bandpass", 1800, 0.8)).connect(amp(o, 0.001, 0.5, 0.08)).connect(r.input);
  const t = osc(o, "sine", mtof(root - 24) * 1.5, 0, 1); t.frequency.exponentialRampToValueAtTime(mtof(root - 24), 0.1);
  t.connect(amp(o, 0.002, 0.7, 0.7)).connect(r.input);
  r.out.connect(out);
};

const sweep = (type: OscillatorType, f0: number, f1: number, d: number, level = 0.8): Patch => ({ o }, out) => {
  const s = osc(o, type, f0, 0, d + 0.1); s.frequency.exponentialRampToValueAtTime(f1, d);
  const g = o.createGain(); g.gain.setValueAtTime(level, 0); g.gain.setValueAtTime(level, d * 0.7); g.gain.linearRampToValueAtTime(0, d);
  s.connect(g).connect(out);
};
const noiseSweep = (f0: number, f1: number, d: number, rise: boolean): Patch => ({ o }, out) => {
  const bp = filt(o, "bandpass", f0, 3); bp.frequency.exponentialRampToValueAtTime(f1, d);
  const g = o.createGain();
  if (rise) { g.gain.setValueAtTime(0.001, 0); g.gain.exponentialRampToValueAtTime(1, d * 0.95); g.gain.linearRampToValueAtTime(0, d); }
  else { g.gain.setValueAtTime(1, 0); g.gain.exponentialRampToValueAtTime(0.001, d); }
  src(o, noise(o, d + 0.1)).connect(bp).connect(g).connect(out);
};
const FX: Patch[] = [
  noiseSweep(300, 6000, 1.8, true),                         // riser
  noiseSweep(5000, 200, 1.2, false),                        // falling wind
  sweep("square", 2400, 90, 0.25, 0.5),                     // laser
  sweep("sawtooth", 80, 1800, 0.3, 0.6),                    // zap up
  ({ o }, out) => {                                         // boing
    const s = osc(o, "sine", 220, 0, 0.8), lg = o.createGain(); lg.gain.value = 90;
    osc(o, "sine", 14, 0, 0.8).connect(lg).connect(s.frequency);
    s.connect(amp(o, 0.002, 1, 0.6)).connect(out);
  },
  ({ o }, out) => {                                         // bubbles
    for (let k = 0; k < 5; k++) {
      const t = k * 0.07, s = osc(o, "sine", 300 + k * 140, t, 0.08);
      s.frequency.exponentialRampToValueAtTime(900 + k * 200, t + 0.06);
      s.connect(amp(o, 0.003, 0.7, 0.05, t)).connect(out);
    }
  },
  noiseSweep(400, 3000, 0.7, true),                         // whoosh
  async (s, out) => {                                       // impact
    const r = room(s.o, 2, 0.6);
    await kick808(1.2, 120)(s, r.input);
    src(s.o, noise(s.o, 0.5)).connect(filt(s.o, "lowpass", 2500)).connect(amp(s.o, 0.001, 0.8, 0.3)).connect(r.input);
    r.out.connect(out);
  },
  fromFile("drums/crash.flac", { reverse: true }),          // backwards cymbal
  ({ o }, out) => {                                         // filter sweep
    const lp = filt(o, "lowpass", 200, 12); lp.frequency.exponentialRampToValueAtTime(8000, 0.9);
    for (const d of [-12, 0, 12]) { const s = osc(o, "sawtooth", 110, 0, 1); s.detune.value = d; s.connect(lp); }
    lp.connect(amp(o, 0.05, 0.6, 0.9)).connect(out);
  },
  ({ o }, out) => {                                         // siren
    const s = osc(o, "triangle", 700, 0, 1.2), lg = o.createGain(); lg.gain.value = 250;
    osc(o, "sine", 2.2, 0, 1.2).connect(lg).connect(s.frequency);
    s.connect(amp(o, 0.05, 0.7, 1.0)).connect(out);
  },
  ({ o }, out) => {                                         // coin
    const s = osc(o, "square", 988, 0, 0.45); s.frequency.setValueAtTime(1319, 0.07);
    s.connect(amp(o, 0.002, 0.5, 0.38)).connect(out);
  },
  sweep("square", 160, 900, 0.2, 0.45),                     // jump
  sweep("sine", 1400, 60, 0.6, 0.9),                        // drop
  ({ o }, out) => {                                         // beep beep
    for (const t of [0, 0.16]) osc(o, "square", 1250, t, 0.1).connect(amp(o, 0.002, 0.4, 0.08, t)).connect(out);
  },
  ({ o }, out) => {                                         // sparkle
    [84, 88, 91, 96, 100].forEach((n, k) => { const t = k * 0.045; osc(o, "sine", mtof(n), t, 0.5).connect(amp(o, 0.002, 0.4, 0.35, t)).connect(out); });
  },
];

// ── the packs ──────────────────────────────────────────────────────

/** Bank 3's chords: the C major scale's own, so any two of them sit together. */
const CHORDS: readonly (readonly number[])[] = [
  [48, 52, 55], [50, 53, 57], [52, 55, 59], [53, 57, 60], [55, 59, 62], [57, 60, 64], [48, 52, 55, 57], [53, 57, 60, 64],
];

const PERC_FILES = ["cowbell.flac", "wood.flac", "shaker.ogg", "tambourine.ogg", "triangle.flac", "snap.flac", "ride.flac",
  "tom-lo.flac", "tom-mid.flac", "tom-hi.flac"].map((f) => `drums/${f}`);
const perc = (name: string, rate?: number) => fromFile(`drums/${name}`, { rate });

interface PackDef {
  /** Every file the recipes read: shipped and credited (samples.test.ts), and nothing else. */
  files: readonly string[];
  /** How long each pad may ring before its silence is cut (seconds): one for all, or per pad. */
  seconds: number | readonly number[];
  /** The sixteen pads, pad 0 bottom-left. */
  pads: readonly Patch[];
}

const PACKS: Record<PackId, PackDef> = {
  "808": {
    files: [], seconds: 1.6,
    pads: [kick808(0.9), kick808(0.3, 190), snare808, clap808, metal(0.05), metal(0.4),
      tom808(90), tom808(130), tom808(190), cowbell808, blip("triangle", 1700, 0.03), blip("sine", 2500, 0.06),
      conga(190), conga(290), maracas, metal(1.3, 5000, 0.35)],
  },
  lofi: {
    // The studio kit, slowed a little, dulled and crushed: an old tape of the same drums.
    files: DRUM_FILES, seconds: 2.8,
    pads: DRUM_FILES.map((f) => fromFile(f, { rate: 0.84, loud: true, chain: (o) => [filt(o, "lowpass", 3200), crush(o), filt(o, "highpass", 60)] })),
  },
  perc: {
    files: PERC_FILES, seconds: 2,
    pads: [conga(170), conga(250), conga(330, true), conga(420, true), blip("sine", 2500, 0.06), guiro,
      perc("cowbell.flac"), perc("wood.flac"), perc("shaker.ogg"), perc("tambourine.ogg"), perc("triangle.flac"), perc("snap.flac"),
      perc("ride.flac", 1.2), perc("tom-lo.flac", 0.8), perc("tom-mid.flac", 1.1), perc("tom-hi.flac", 1.3)],
  },
  bass: {
    // Bank 3's notes two octaves down, from C1: the low pads round, every other high one acid.
    files: [], seconds: 1,
    pads: PENTATONIC.map((n, i) => bassNote(n - 24, i >= 8 && i % 2 === 1)),
  },
  stabs: {
    files: [], seconds: 1.6,
    pads: [...CHORDS.map((c) => stab(c, "saw")), ...CHORDS.map((c) => stab(c.map((n) => n + 12), "square"))],
  },
  piano: {
    // The keyboard's piano on the pads, bank 3's notes.
    files: PIANO_ROOTS.map((r) => `piano/${r}.ogg`), seconds: 1.8,
    pads: PENTATONIC.map(pianoNote),
  },
  voices: {
    files: [], seconds: 1.2,
    pads: [
      ...[57, 60, 64, 67].map((n) => vowel(n, "a")), ...[57, 60, 64, 67].map((n) => vowel(n, "o")),
      ...[60, 64, 67].map((n) => vowel(n, "u", "a", true)), hey,
      ...[64, 67, 69, 72].map((n) => vowel(n, "e", "i", true)),
    ],
  },
  orchestra: {
    files: [], seconds: 2.2,
    // Up the C major scale twice, each hit the scale's own chord there: minor on D, E, A and B.
    pads: [48, 50, 52, 53, 55, 57, 59, 60, 60, 62, 64, 65, 67, 69, 71, 72].map((r) => orchHit(r, [2, 4, 9, 11].includes(r % 12))),
  },
  fx: {
    files: ["drums/crash.flac"], seconds: [2, 1.4, 0.4, 0.45, 0.9, 0.5, 0.9, 2.2, 2.6, 1.1, 1.3, 0.5, 0.3, 0.7, 0.35, 0.8],
    pads: FX,
  },
};

/** The files a pack reads, for samples.test.ts. */
export const packFiles = (id: PackId): readonly string[] => PACKS[id].files;
/** How many pads a pack has, for the test that none is short. */
export const packSize = (id: PackId): number => PACKS[id].pads.length;

/**
 * Render a pack's sixteen pads, at `into`'s sample rate (so nothing is resampled on a hit), one
 * after another: the kiosk is playing while this runs. A file is fetched once per pack and
 * decoded for each render that reads it.
 */
export async function renderPack(id: PackId, into: BaseAudioContext): Promise<AudioBuffer[]> {
  const def = PACKS[id];
  const fetched = new Map<string, Promise<ArrayBuffer>>();
  const file = async (o: BaseAudioContext, path: string): Promise<AudioBuffer> => {
    if (!def.files.includes(path)) throw new Error(`${id} reads ${path}, which it does not name`);
    if (!fetched.has(path)) {
      fetched.set(path, fetch(BASE + path).then((r) => {
        if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
        return r.arrayBuffer();
      }));
    }
    return o.decodeAudioData((await fetched.get(path)!).slice(0));
  };
  const out: AudioBuffer[] = [];
  for (let i = 0; i < def.pads.length; i++) {
    const s = typeof def.seconds === "number" ? def.seconds : def.seconds[i];
    out.push(await renderOne(into.sampleRate, s, def.pads[i], file, into));
  }
  return out;
}
