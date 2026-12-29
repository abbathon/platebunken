/**
 * The band of "Treff tonen": the whole tune mixed once, before it starts, from the CC0 samples we
 * ship and a few plain waves. Then it is one sound with one start time, so the bars on the screen
 * and the music cannot drift apart.
 *
 * Mixed by plain sums and not by an OfflineAudioContext: that one runs every node through the whole
 * tune, and a thousand of them took four to ten seconds. The tune itself (marimba and a soft tone)
 * is a sound of its own, so that it can be turned off.
 */
import type { ChordStep } from "../songs.ts";
import type { Slag, Tune } from "./tonerLogic.ts";

const BASE = "/studio/samples/";
const DRUMS = { kick: "drums/kick.flac", snare: "drums/snare.flac", clap: "drums/clap.ogg", hat: "drums/hat-closed.flac", open: "drums/hat-open.flac", shaker: "drums/shaker.ogg", tamb: "drums/tambourine.ogg", crash: "drums/crash.flac", wood: "drums/wood.flac", tom: "drums/tom-mid.flac", boom: "drums/tom-lo.flac" } as const;
type Drum = keyof typeof DRUMS;
const PIANO: readonly [string, number][] = [["piano/G3.ogg", 55], ["piano/C4.ogg", 60], ["piano/G4.ogg", 67], ["piano/C5.ogg", 72]];
const MARIMBA: readonly [string, number][] = [["marimba/F3.ogg", 53], ["marimba/C4.ogg", 60], ["marimba/G4.ogg", 67], ["marimba/B4.ogg", 71], ["marimba/F5.ogg", 77]];
export const SAMPLES: readonly string[] = [...Object.values(DRUMS), ...PIANO.map((x) => x[0]), ...MARIMBA.map((x) => x[0])];
const CHORD: Record<ChordStep, readonly number[]> = { 1: [60, 64, 67], 4: [60, 65, 69], 5: [59, 62, 65, 67] };
const BASS: Record<ChordStep, number> = { 1: 36, 4: 41, 5: 43 };
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const TAIL_S = 2.2;
/** The tune against the band. */
export const GUIDE = 0.8;

export type Got = ReadonlyMap<string, Float32Array | null>;
export interface Mix { left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer>; guide: Float32Array<ArrayBuffer> }
export interface Band { band: AudioBuffer; guide: AudioBuffer }

const kept = new Map<string, Promise<Float32Array | null>>();
function sample(c: BaseAudioContext, path: string): Promise<Float32Array | null> {
  let p = kept.get(path);
  if (!p) {
    // One that does not come is left out, and asked for again the next time.
    p = fetch(BASE + path).then(async (r) => { const b = await r.arrayBuffer(); return r.ok ? (await c.decodeAudioData(b)).getChannelData(0) : null; }).catch(() => null);
    kept.set(path, p);
    void p.then((b) => { if (!b) kept.delete(path); });
  }
  return p;
}

export async function makeBand(c: BaseAudioContext, tune: Tune): Promise<Band> {
  const got = new Map(await Promise.all(SAMPLES.map(async (n) => [n, await sample(c, n)] as const)));
  const work = mix(tune, c.sampleRate, got);
  // A little at a time: the page goes on drawing meanwhile.
  let step = work.next(), since = performance.now();
  while (!step.done) {
    if (performance.now() - since > 12) { await new Promise((r) => setTimeout(r)); since = performance.now(); }
    step = work.next();
  }
  const { left, right, guide } = step.value;
  const band = c.createBuffer(2, left.length, c.sampleRate), g = c.createBuffer(1, guide.length, c.sampleRate);
  band.copyToChannel(left, 0); band.copyToChannel(right, 1); g.copyToChannel(guide, 0);
  return { band, guide: g };
}
// ── waves: one turn of each, with only the overtones that belong under `cut` ──
const TURN = 2048, waves = new Map<string, Float32Array>();
function wave(kind: "saw" | "soft" | "sine", over: number): Float32Array {
  const most = kind === "sine" ? 1 : Math.max(1, Math.min(24, Math.round(over * 1.8))), key = `${kind}${most}`;
  let w = waves.get(key);
  if (!w) {
    w = new Float32Array(TURN + 1);
    for (let h = 1; h <= most; h++) {
      if (kind === "soft" && h % 2 === 0) continue;
      const g = (kind === "soft" ? 1 / (h * h) : 0.6 / h) / Math.sqrt(1 + (h / Math.max(1, over)) ** 4);
      for (let i = 0; i <= TURN; i++) w[i] += g * Math.sin((2 * Math.PI * h * i) / TURN);
    }
    waves.set(key, w);
  }
  return w;
}

/** The whole tune in samples. A generator, so that whoever asks can take a breath between two beats. */
export function* mix(u: Tune, sr: number, got: Got): Generator<void, Mix> {
  const frames = Math.ceil((u.end + TAIL_S) * sr), L = new Float32Array(frames), R = new Float32Array(frames), G = new Float32Array(frames);
  /** Left and right for a place from -1 to 1. */
  const sides = (pan: number) => [Math.min(1, 1 - pan), Math.min(1, 1 + pan)];
  const strike = (path: string, t: number, gain: number, pan = 0, rate = 1, len = Infinity, to?: Float32Array): void => {
    const b = got.get(path), from = Math.round(t * sr);
    if (!b || from < 0) return;
    const [l, r] = sides(pan), off = len * sr, fade = 0.09 * sr, n = Math.min(frames - from, Math.floor((b.length - 1) / rate), Math.ceil(off + fade));
    for (let i = 0; i < n; i++) {
      const p = i * rate, k = p | 0, x = (b[k] + (b[k + 1] - b[k]) * (p - k)) * gain * (i < off ? 1 : 1 - (i - off) / fade);
      if (to) to[from + i] += x; else { L[from + i] += x * l; R[from + i] += x * r; }
    }
  };
  const pitched = (set: readonly [string, number][], midi: number, t: number, len: number, gain: number, pan = 0, to?: Float32Array): void => {
    const root = set.reduce((x, y) => (Math.abs(y[1] - midi) < Math.abs(x[1] - midi) ? y : x));
    strike(root[0], t, gain, pan, 2 ** ((midi - root[1]) / 12), len, to);
  };
  const tone = (kind: "saw" | "soft" | "sine", midi: number, t: number, len: number, gain: number, cut: number, attack = 0.008, cents = 0, pan = 0, to?: Float32Array): void => {
    const from = Math.round(t * sr), n = Math.min(frames - from, Math.round(len * sr));
    if (from < 0) return;
    const f = hz(midi) * 2 ** (cents / 1200), w = wave(kind, cut / f), step = (f * TURN) / sr, [l, r] = sides(pan), a = attack * sr, z = 0.05 * sr;
    for (let i = 0, p = 0; i < n; i++, p += step) {
      if (p >= TURN) p -= TURN;
      const k = p | 0, x = (w[k] + (w[k + 1] - w[k]) * (p - k)) * gain * Math.min(1, i / a, (n - i) / z);
      if (to) to[from + i] += x; else { L[from + i] += x * l; R[from + i] += x * r; }
    }
  };
  const hit = (d: Drum, t: number, gain: number, pan = 0, rate = 1) => strike(DRUMS[d], t, gain, pan, rate);

  const { stil, song } = u.sang, B = u.beatS, three = song.beats === 3, rocking = song.beatUnits === 3;
  const chord = (s: Slag, t: number, len: number, gain: number) => CHORD[s.chord].forEach((m, i) => pitched(PIANO, m + s.up, t, len, gain, (i - 1) * 0.25));
  const pad = (s: Slag, len: number, gain: number) => { for (const m of CHORD[s.chord]) for (const d of [-7, 7]) tone("saw", m + s.up, s.t, len, gain, 900, 0.12, d, d > 0 ? 0.5 : -0.5); };
  const bass = (s: Slag, t: number, len: number, gain = 0.34, up = 0) => { tone("saw", BASS[s.chord] + s.up + up, t, len, gain, stil === "disko" ? 620 : 420); tone("sine", BASS[s.chord] + s.up + up, t, len, gain * 0.9, 900); };
  const begins = u.beats.findIndex((x) => x.round === 0);
  let g = 0, round = -2;
  for (const [i, s] of u.beats.entries()) {
    yield;
    const t = s.t;
    if (s.round !== round) { round = s.round; g = 0; if (s.round >= 0) hit("crash", t, s.round ? 0.34 : 0.26, 0.3); }
    if (s.round < 0) {
      // Counted in on wood, the first of each bar a little higher.
      hit("wood", t, 0.5, 0, s.beat === 0 ? 1.25 : 1);
      if (i >= begins - 2) hit("tom", t + B / 2, 0.35);
      continue;
    }
    const full = s.round > 0 || s.t > u.start + (u.end - u.start) * 0.5, q = g++ % 4, one = s.beat === 0;
    if (s.gap) {
      // The bar that leads up to the new key: a roll that grows.
      for (let n = 0; n < 4; n++) hit("snare", t + (n * B) / 4, 0.14 + (0.3 * (s.beat * 4 + n)) / (song.beats * 4));
      bass(s, t, B * 0.9); if (one) pad(s, B * song.beats, 0.035);
    } else if (rocking) {
      if (one) hit("kick", t, 0.62); else hit("snare", t, 0.2);
      for (const n of [0, 1, 2]) hit("shaker", t + (n * B) / 3, n ? 0.12 : 0.2, 0.3);
      bass(s, t, B * 0.8); for (const n of [1, 2]) chord(s, t + (n * B) / 3, B / 3, 0.17); pad(s, B, 0.03);
    } else if (three) {
      if (one) { hit("kick", t, 0.68); bass(s, t, B * 1.6); } else { chord(s, t, B * 0.5, 0.26); hit(stil === "folk" ? "tamb" : "hat", t, 0.24, 0.3); }
      if (stil === "folk") { if (s.beat === 1) hit("boom", t, 0.36); if (s.beat === 2) { hit("clap", t, 0.24); bass(s, t, B * 0.8, 0.24, 12); } }
      if (full) hit("shaker", t + B / 2, 0.14, -0.3);
      if (one) pad(s, B * 3, 0.026);
    } else if (stil === "rolig") {
      if (q === 0) hit("kick", t, 0.5);
      if (q === 2) hit("snare", t, 0.2);
      hit("shaker", t + B / 2, 0.13, 0.3);
      if (q % 2 === 0) bass(s, t, B * 1.8, 0.28);
      CHORD[s.chord].slice(0, full ? 3 : 2).forEach((m, n) => pitched(PIANO, m + s.up, t + (n * B) / 4, B, 0.2, (n - 1) * 0.4));
      pad(s, B, 0.032);
    } else if (stil === "disko") {
      hit("kick", t, 0.78); hit("open", t + B / 2, 0.17, 0.25);
      if (q % 2) hit("clap", t, 0.46);
      for (const n of [1, 3]) hit("hat", t + (n * B) / 4, 0.12, -0.25);
      bass(s, t, B * 0.42); bass(s, t + B / 2, B * 0.42, 0.3, 12);
      chord(s, t + B / 2, B * 0.3, full ? 0.26 : 0.2); pad(s, B, 0.026);
    } else if (stil === "rock") {
      if (q % 2 === 0) hit("kick", t, 0.86);
      if (q === 2) hit("kick", t + B / 2, 0.6);
      if (q % 2) hit("snare", t, 0.68);
      for (const n of [0, 1]) {
        hit(full ? "open" : "hat", t + (n * B) / 2, full ? 0.15 : 0.26, 0.25);
        bass(s, t + (n * B) / 2, B * 0.44, 0.34);
        for (const m of [0, 7]) for (const d of [-9, 9]) tone("saw", BASS[s.chord] + 12 + s.up + m, t + (n * B) / 2, B * 0.42, 0.075, 1900, 0.006, d, d > 0 ? 0.6 : -0.6);
      }
    } else {
      const folk = stil === "folk";
      if (q % 2 === 0) hit("kick", t, 0.72);
      if (q === 2 && !folk) hit("kick", t + B / 2, 0.5);
      if (q % 2) hit(folk ? "tamb" : "clap", t, 0.4);
      for (const n of [0, 1]) hit("shaker", t + (n * B) / 2, n ? 0.2 : 0.12, 0.3);
      if (q % 2 === 0) bass(s, t, B * 0.9); else bass(s, t + B / 2, B * 0.4, 0.28);
      chord(s, t + B / 2, B * 0.4, 0.24); if (full && !folk) pad(s, B, 0.03);
    }
  }
  // The end: one chord that rings.
  const last = u.beats.at(-1)!, end: Slag = { ...last, chord: 1, t: last.t + B };
  hit("crash", end.t, 0.4, 0.2); hit("kick", end.t, 0.8); chord(end, end.t, 1.7, 0.34); bass(end, end.t, 1.6, 0.34);

  // The tune. Its first tone comes twice while it is counted in, so that she has it before it comes.
  const n0 = u.tones[0];
  for (const back of [4, 2]) { pitched(MARIMBA, n0.midi, u.start - back * B, B, 0.85, 0, G); tone("soft", n0.midi, u.start - back * B, B * 1.4, 0.16, 1400, 0.03, 0, 0, G); }
  for (const n of u.tones) { yield; pitched(MARIMBA, n.midi, n.t, n.d, 0.85, 0, G); tone("soft", n.midi, n.t, n.d * 0.94, 0.19, 1500, 0.02, 0, 0, G); }
  // Never over full, and bent and not cut.
  for (const x of [L, R, G]) for (let i = 0; i < frames; i++) { if (i % 200_000 === 0) yield; x[i] = 0.86 * Math.tanh(x[i] * 0.78); }
  return { left: L, right: R, guide: G };
}
