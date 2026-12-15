/**
 * The band's sound: a bar clock with lookahead, six tracks with four clip slots each, launches
 * that land on the next bar (grid.ts), and the instruments the generated clips play through.
 *
 *   each track ─► its bus (volume, mute) ─► band bus ─► filter (knob 8) ─► games master ─► engine.gameIn
 *
 * Plain Web Audio on the studio's own context through the games' graph (../sound.ts), so the
 * band is held to the studio's limiter and ceiling and follows the speaker's volume like the
 * pads. The instruments are the studio's own CC0 recordings (public/studio/samples/: the drum
 * kit, the VCSL piano and marimba, tuned by samples.ts `nearestRoot`) and small synths for what
 * the samples do not have: a bass, a pad, a lead, a guitar amp and an 808.
 */
import { MARIMBA_ROOTS, PIANO_ROOTS, nearestRoot, noteNumber } from "../../samples.ts";
import { ctx, master, play, sample } from "../sound.ts";
import { DRUM_FILES, STYLES, chordSteps, pent, step, type Clip, type Ev, type Key, type MelVoice, type Style } from "./clips.ts";
import { audible, idle, land, lane, press as pressLane, relane, scene as sceneLanes, stopAll, type Lane, type TrackKind } from "./grid.ts";

/** A slot holds a generated clip, a recorded take, or a stretch of the record. */
export type Slot =
  | { type: "events"; clip: Clip }
  /** `id`: a voice take's id on the server, once kept (band.ts, save.ts). */
  | { type: "audio"; buf: AudioBuffer; offset: number; bars: number; srcBpm: number; peaks: number[]; id?: string };

export interface Track extends Lane<Slot> { bus: GainNode }

// ── instruments ────────────────────────────────────────────────────

const ROOTS = {
  piano: PIANO_ROOTS.map((n) => [n, noteNumber(n)] as const),
  marimba: MARIMBA_ROOTS.map((n) => [n, noteNumber(n)] as const),
};
const bufs = new Map<string, AudioBuffer>();

/** Every sample the band plays, fetched and decoded once per context (sound.ts caches them). */
export async function loadInstruments(): Promise<void> {
  const paths = [
    ...DRUM_FILES.map((f) => `drums/${f}`),
    ...PIANO_ROOTS.map((n) => `piano/${n}.ogg`),
    ...MARIMBA_ROOTS.map((n) => `marimba/${n}.ogg`),
  ];
  bufs.clear();
  await Promise.all(paths.map(async (p) => {
    try { bufs.set(p, await sample(p)); } catch { /* one missing sample is one quiet note, never a stop */ }
  }));
}

function sampled(inst: "piano" | "marimba", n: number, when: number, v: number, dur: number, dest: AudioNode): void {
  const { root, rate } = nearestRoot(n, ROOTS[inst].map(([, m]) => m));
  const name = ROOTS[inst].find(([, m]) => m === root)![0];
  const b = bufs.get(`${inst}/${name}.ogg`);
  if (!b) return;
  const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.setValueAtTime(v, when);
  g.gain.setTargetAtTime(0, when + dur, inst === "piano" ? 0.12 : 0.25);
  s.connect(g).connect(dest); s.start(when); s.stop(when + dur + 1.2);
}

const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

function synth(type: OscillatorType, n: number, when: number, v: number, dur: number, dest: AudioNode,
  o: { cutoff?: number; env?: number; attack?: number; release?: number; detune?: number } = {}): void {
  const g = ctx.createGain(), f = ctx.createBiquadFilter();
  f.type = "lowpass"; f.Q.value = 2;
  const cut = o.cutoff ?? 1200;
  f.frequency.setValueAtTime(cut * (1 + (o.env ?? 2)), when);
  f.frequency.setTargetAtTime(cut, when, 0.06);
  const a = o.attack ?? 0.005, rel = o.release ?? 0.08;
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(v, when + a);
  g.gain.setTargetAtTime(v * 0.7, when + a, 0.15);
  g.gain.setTargetAtTime(0, when + dur, rel);
  f.connect(g).connect(dest);
  for (const dt of o.detune ? [-o.detune, o.detune] : [0]) {
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = hz(n); osc.detune.value = dt;
    osc.connect(f); osc.start(when); osc.stop(when + dur + rel * 6 + 0.05);
  }
}

/** A guitar amp: sawtooths into a hard clipper, then a cabinet-ish low-pass. */
const AMP = (() => {
  const c = new Float32Array(1024);
  for (let i = 0; i < c.length; i++) { const x = (i / (c.length - 1)) * 2 - 1; c[i] = Math.tanh(x * 9) * 0.8; }
  return c;
})();
function amp(notes: number[], when: number, v: number, dur: number, dest: AudioNode, o: { cutoff?: number; mute?: boolean } = {}): void {
  const shaper = ctx.createWaveShaper(); shaper.curve = AMP; shaper.oversample = "2x";
  const pre = ctx.createGain(); pre.gain.value = 0.6;
  const cab = ctx.createBiquadFilter(); cab.type = "lowpass"; cab.frequency.value = o.cutoff ?? 3200; cab.Q.value = 0.9;
  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 90;
  const g = ctx.createGain();
  const len = o.mute ? Math.min(dur, 0.11) : dur, rel = o.mute ? 0.03 : 0.12;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(v, when + 0.004);
  g.gain.setTargetAtTime(v * (o.mute ? 0.4 : 0.85), when + 0.004, o.mute ? 0.04 : 0.4);
  g.gain.setTargetAtTime(0, when + len, rel);
  pre.connect(shaper).connect(hp).connect(cab).connect(g).connect(dest);
  if (o.mute) cab.frequency.setValueAtTime(1300, when);
  for (const n of notes) for (const dt of [-7, 7]) {
    const osc = ctx.createOscillator(); osc.type = "sawtooth"; osc.frequency.value = hz(n); osc.detune.value = dt;
    osc.connect(pre); osc.start(when); osc.stop(when + len + rel * 6 + 0.05);
  }
}

/** An 808: a sine that drops into its note and rings. */
function eightOhEight(n: number, when: number, v: number, dur: number, dest: AudioNode): void {
  const osc = ctx.createOscillator(); osc.type = "sine";
  osc.frequency.setValueAtTime(hz(n + 12), when); osc.frequency.exponentialRampToValueAtTime(hz(n), when + 0.05);
  const sat = ctx.createWaveShaper(); sat.curve = AMP;
  const pre = ctx.createGain(); pre.gain.value = 0.25;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(v, when + 0.005);
  g.gain.setTargetAtTime(0, when + Math.max(0.25, dur), 0.18);
  osc.connect(pre).connect(sat).connect(g).connect(dest);
  osc.start(when); osc.stop(when + Math.max(0.25, dur) + 1.2);
}

/** One note of a melody instrument (the melody track, and the keyboard live). */
function melodic(voice: MelVoice, n: number, when: number, v: number, d: number, dest: AudioNode): void {
  if (voice === "marimba") sampled("marimba", n, when, 0.7 * v, d, dest);
  else if (voice === "piano") sampled("piano", n, when, 0.5 * v, d, dest);
  else if (voice === "bell") sampled("marimba", n + 12, when, 0.55 * v, d, dest);
  else if (voice === "guitar") amp([n], when, 0.09 * v, d * 0.95, dest, { cutoff: 4200 });
  else synth("square", n, when, 0.13 * v, d * 0.9, dest, { cutoff: 2000, env: 1, release: 0.06, detune: 4 });
}

// ── the band ───────────────────────────────────────────────────────

export interface Hit { track: number; when: number; v: number }

export class Band {
  bpm = 100;
  key: Key = { root: 57, minor: true };
  style: Style = STYLES[0];
  #nextStyle: Style | null = null;
  #nextBpm: number | null = null;
  tracks: Track[] = [];
  solo: number | null = null;
  /** Context time of step 0. */
  t0 = 0;
  #next = 0;
  #timer = 0;
  running = false;
  /** The whole band goes through one filter: knob 8. */
  readonly filter: BiquadFilterNode;
  readonly bus: GainNode;
  onHit: ((h: Hit) => void) | null = null;
  onBar: ((bar: number, when: number) => void) | null = null;
  /** Work for a bar line (the record's own sound arriving), run as the bar is scheduled. */
  #barJobs: { bar: number; fn: (when: number) => void }[] = [];

  constructor(kinds: readonly TrackKind[]) {
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass"; this.filter.frequency.value = 18000; this.filter.Q.value = 0.8;
    this.bus = ctx.createGain();
    this.bus.connect(this.filter).connect(master);
    this.setTracks(kinds);
  }

  setTracks(kinds: readonly TrackKind[]): void {
    const old = this.tracks;
    this.tracks = relane(old, kinds, (kind) => {
      const bus = ctx.createGain(); bus.connect(this.bus);
      return { ...lane<Slot>(kind), bus };
    });
    for (const t of old) if (!this.tracks.includes(t)) t.bus.disconnect();
    if (this.solo !== null && this.solo >= this.tracks.length) this.solo = null;
    this.fill();
    this.mix();
  }

  /** Put the style's generated clips in the slots of the generated tracks. */
  fill(): void {
    const st = this.#nextStyle ?? this.style;
    for (const t of this.tracks) {
      const src = t.kind === "drums" ? st.drums : t.kind === "bass" ? st.bassClips : t.kind === "chords" ? st.chords
        : t.kind === "melody" ? st.melody : null;
      if (src) t.slots = src.map((clip) => ({ type: "events", clip }));
    }
  }

  /** The style he picked, or the one waiting for the bar. */
  get shownStyle(): Style { return this.#nextStyle ?? this.style; }

  get beat(): number { return 60 / this.bpm; }
  get stepDur(): number { return this.beat / 4; }
  get barDur(): number { return this.beat * 4; }
  /** The bar number (fractional) at a context time. */
  barAt(t: number): number { return (t - this.t0) / this.barDur; }
  /** When the next bar starts. */
  nextBarTime(): number { return this.t0 + Math.ceil(this.barAt(ctx.currentTime) + 0.0001) * this.barDur; }

  /** A new style: its clips go in now, its sound from the next bar. */
  setStyle(st: Style): void { this.#nextStyle = st; this.fill(); }

  /** A new tempo from the next bar line on (the record's own sound arriving): the bar line stays put, nothing is played twice. */
  setBpmAtBar(bpm: number): void { if (this.running) this.#nextBpm = bpm; else this.bpm = bpm; }

  /** A new tempo now (the tempo knob), the bar position kept where it is. */
  setBpm(bpm: number): void {
    const pos = this.barAt(ctx.currentTime);
    this.bpm = bpm;
    this.#nextBpm = null;
    this.t0 = ctx.currentTime - pos * this.barDur;
    this.#next = Math.ceil((ctx.currentTime + 0.01 - this.t0) / this.stepDur);
  }

  audible(i: number): boolean { return audible(this.tracks, this.solo, i); }

  mix(when = ctx.currentTime): void {
    this.tracks.forEach((t, i) => t.bus.gain.setTargetAtTime(this.audible(i) ? t.vol : 0, when, 0.03));
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.t0 = ctx.currentTime + 0.06;
    this.#next = 0;
    this.#timer = window.setInterval(() => this.#tick(), 25);
  }

  /** Silence, at once: the mode is over. */
  stop(): void {
    this.running = false;
    clearInterval(this.#timer);
    this.#barJobs = [];
    this.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    setTimeout(() => { try { this.bus.disconnect(); this.filter.disconnect(); } catch { /* gone */ } }, 400);
  }

  /** Nothing is playing: a press should sound now, not wait out a silent bar. */
  restartIfIdle(): void {
    if (!idle(this.tracks)) return;
    this.t0 = ctx.currentTime + 0.05;
    this.#next = 0;
  }

  /** Run `fn` as the bar at `when` is scheduled. */
  at(when: number, fn: (when: number) => void): void { this.#barJobs.push({ bar: Math.round(this.barAt(when)), fn }); }

  #tick(): void {
    while (this.t0 + this.#next * this.stepDur < ctx.currentTime + 0.12) {
      const s = this.#next++;
      this.#step(s, this.t0 + s * this.stepDur);
    }
  }

  #step(s: number, when: number): void {
    const bar = Math.floor(s / 16), inBar = s % 16;
    if (inBar === 0) {
      if (this.#nextBpm !== null) { this.bpm = this.#nextBpm; this.#nextBpm = null; this.t0 = when - bar * this.barDur; }
      if (this.#nextStyle) { this.style = this.#nextStyle; this.#nextStyle = null; }
      land(this.tracks);
      this.mix(when);
      const jobs = this.#barJobs.filter((j) => j.bar <= bar);
      this.#barJobs = this.#barJobs.filter((j) => j.bar > bar);
      for (const j of jobs) j.fn(when);
      this.onBar?.(bar, when);
    }
    // Swing: the off-beat eighths and the in-between sixteenths come a little late.
    const sw = this.style.swing * this.stepDur;
    const t = when + (s % 4 === 2 ? sw : s % 2 === 1 ? sw * 0.5 : 0);
    this.tracks.forEach((tr, i) => {
      if (tr.playing < 0) return;
      const slot = tr.slots[tr.playing];
      if (!slot) return;
      if (slot.type === "audio") {
        if (inBar !== 0) return;
        // One bar of the take or the record, started on each bar line at the band's tempo.
        const b = ((bar % slot.bars) + slot.bars) % slot.bars;
        const srcBar = (60 / slot.srcBpm) * 4;
        play(slot.buf, { when, offset: slot.offset + b * srcBar, duration: srcBar, rate: this.bpm / slot.srcBpm, dest: tr.bus });
        if (this.audible(i)) this.onHit?.({ track: i, when, v: 0.8 });
        return;
      }
      const pos = ((s % slot.clip.len) + slot.clip.len) % slot.clip.len;
      for (const e of slot.clip.ev) if (e.s === pos) this.#play(i, tr, e, t, bar);
    });
  }

  #play(i: number, tr: Track, e: Ev, when: number, bar: number): void {
    const st = this.style, k = this.key, dur = (d: number) => d * this.stepDur;
    const dest = tr.bus;
    if (e.kind === "drum") {
      const b = bufs.get(`drums/${e.name}`);
      if (b) play(b, { when, gain: e.v, dest });
    } else if (e.kind === "bass") {
      const root = chordSteps(st, bar)[0];
      const n = step(k, root + e.rel) - 24;
      const d = dur(e.d) * 0.92;
      if (st.bass === "saw") synth("sawtooth", n, when, 0.32 * e.v, d, dest, { cutoff: 420, env: 3 });
      else if (st.bass === "sine") synth("sine", n, when, 0.55 * e.v, d, dest, { attack: 0.02, release: 0.15 });
      else if (st.bass === "tri") synth("triangle", n, when, 0.5 * e.v, Math.min(d, 0.5), dest, { cutoff: 900, release: 0.2 });
      else if (st.bass === "808") eightOhEight(n, when, 0.7 * e.v, d, dest);
      else if (st.bass === "dist") amp([n], when, 0.16 * e.v, Math.min(d, dur(1.8)), dest, { cutoff: 1400 });
      else synth("sawtooth", n, when, 0.3 * e.v, Math.min(d, dur(1.6)), dest, { cutoff: 700, env: 4, release: 0.04 });
    } else if (e.kind === "chord") {
      const tones = chordSteps(st, bar).map((x) => step(k, x));
      const notes = e.tone === undefined ? tones : [tones[e.tone % tones.length] + (e.tone >= tones.length ? 12 : 0)];
      const d = dur(e.d);
      if (st.chord === "power" || st.chord === "chug") {
        // A power chord on the bar's root, low: root, fifth, octave (single tones are riffs).
        const r = step(k, chordSteps(st, bar)[0]) - 12;
        const pc = e.tone === undefined ? [r, r + 7, r + 12] : [notes[0] - 12];
        amp(pc, when, 0.11 * e.v, d, dest, { mute: st.chord === "chug" && e.d <= 1 });
      } else {
        for (const n of notes) {
          if (st.chord === "piano") sampled("piano", n, when, 0.3 * e.v, d, dest);
          else if (st.chord === "marimba") sampled("marimba", n + 12, when, 0.5 * e.v, d, dest);
          else if (st.chord === "pad") synth("sawtooth", n, when, 0.07 * e.v, d, dest, { cutoff: 900, env: 0.4, attack: 0.18, release: 0.4, detune: 9 });
          else synth("square", n + 12, when, 0.06 * e.v, Math.min(d, dur(1)), dest, { cutoff: 2400, env: 1.5, release: 0.05, detune: 6 });
        }
      }
    } else {
      melodic(st.mel, pent(k, e.p) + 12, when, e.v, dur(e.d), dest);
    }
    if (this.audible(i)) this.onHit?.({ track: i, when, v: e.v });
  }

  // ── what he does ────────────────────────────────────────────────

  /** Played live, his hand always sounds: through the track if it is heard, else past its mute. */
  #liveDest(i: number): AudioNode { return i >= 0 && this.audible(i) ? this.tracks[i].bus : this.bus; }

  /** A drum hit now (a JP-1 pad with no track of its own): the drummer plays it. */
  hitDrum(name: string, v: number): void {
    const b = bufs.get(`drums/${name}`);
    if (!b) return;
    const i = this.tracks.findIndex((t) => t.kind === "drums"), when = ctx.currentTime + 0.005;
    play(b, { when, gain: 0.35 + 0.65 * v, dest: this.#liveDest(i) });
    if (i >= 0) this.onHit?.({ track: i, when, v });
  }

  /** A key on the keyboard, now: a note on the melody track's instrument in this style. */
  playKey(note: number, v: number): void {
    const i = this.tracks.findIndex((t) => t.kind === "melody"), when = ctx.currentTime + 0.005;
    melodic(this.style.mel, note, when, 0.45 + 0.55 * v, Math.max(0.25, this.beat), this.#liveDest(i));
    if (i >= 0) this.onHit?.({ track: i, when, v });
  }

  /** A clip: start it at the next bar, or stop it if it is the one playing. */
  press(i: number, slot: number): void {
    const t = this.tracks[i];
    if (!t?.slots[slot]) return;
    this.restartIfIdle();
    pressLane(t, slot);
  }

  /** A scene: every track starts its clip in this row; a track with nothing there stops. */
  scene(row: number): void { this.restartIfIdle(); sceneLanes(this.tracks, row); }

  stopAll(): void { stopAll(this.tracks); }
}
