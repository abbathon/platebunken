/**
 * The microphone, on over anything he is doing: the crate, a record, a video, the pads, a game
 * (owner, 2026-12-24: "it should be possible to enable the mic in all modes, also normal music and
 * video watching - its part of the fun"). His voice comes out as one of four creatures while the
 * record or the film plays on.
 *
 *   studio mic ─► Voice (games/voice.ts: gate, effect, limiter) ─► turned down on a howl ─► level ─► engine.gameIn
 *
 * Four creatures, never his own voice: they are the ones that differ most from it, and a voice
 * moved in pitch does not howl as readily as a plain one. The gate is the room's (roomLevel.ts):
 * the record is in the room, and the browser's echo cancelling does not hear it.
 *
 * Two guards against a howl (guard.ts). Nothing is ever recorded here: only a pad he holds records
 * (mine.ts), from the microphone as it is (`dry`), and the creature is shut meanwhile (`shut`). It
 * starts off, turns itself off after three minutes without his voice, and there is one owner of the
 * microphone: a game that listens takes it, and gives it back (index.ts).
 */
import { bindSound } from "./games/sound.ts";
import { ICONS } from "./games/syngart.ts";
import { MAKEUP_BACK, Voice } from "./games/voice.ts";
import { HowlGuard } from "./guard.ts";
import { RoomLevel } from "./roomLevel.ts";

export const MIC_VOICES = ["mus", "kjempe", "robot", "romvesen"] as const;
export type MicVoice = (typeof MIC_VOICES)[number];

/** Without his voice for this long it goes off; the creature gets sleepy before that. */
const QUIET_MS = 3 * 60_000, SLEEPY_MS = 10_000;
const TICK_S = 0.03;
/**
 * His voice against the record: 3 dB over it, and 3 dB under it when the record is at his ceiling,
 * because the ceiling holds each of them and not the two together. `at` and `top` are the engine's
 * gains at the volume now and at the ceiling (engine.ts volumeGain).
 */
export const voiceLevel = (at: number, top: number): number => (at > 0 ? Math.min(1.4, (0.71 * top) / at) : 0);

/** The four on a knob's turn, 0..1. */
export const voiceOnKnob = (value: number): MicVoice => MIC_VOICES[Math.max(0, Math.min(3, Math.floor(value * 4)))];
export const nextVoice = (v: MicVoice): MicVoice => MIC_VOICES[(MIC_VOICES.indexOf(v) + 1) % MIC_VOICES.length];

export interface MicState {
  /** Plugged in, and not in the hands of a game that listens. */
  here: boolean;
  on: boolean;
  voice: MicVoice;
  /** He is heard now, and how loud, 0..1. */
  hears: boolean;
  level: number;
  /** 1, or less while a howl has turned it down. */
  held: number;
  sleepy: boolean;
}

export interface OpenMicDeps {
  ctx: AudioContext;
  /** Where the voice goes: the engine's `gameIn`, under the studio's limiter and his ceiling. */
  out: AudioNode;
  stream(): Promise<MediaStream>;
  /** The voice's level now (`voiceLevel`). */
  level(): number;
  /** Something sounds in the room: a record, a film. */
  playing(): boolean;
  changed(): void;
  /** The microphone before any creature, piece by piece, and what a voice has to be over now; null when it goes off. */
  dry?(x: Float32Array | null, bar: number): void;
}

// ── how loud the record is, from the kiosk's own feed (platebunken-vis.py) ──

const FEED_URL = "ws://127.0.0.1:8786", WAVE = 64;
/** The record's level in one frame: the last 64 bytes are its waveform, 128 is silence; the first says it sounds. */
export function feedLevel(b: Uint8Array): number {
  if (b.length < 1 + WAVE || b[0] === 0) return 0;
  let s = 0;
  for (let i = b.length - WAVE; i < b.length; i++) s += ((b[i] - 127.5) / 127.5) ** 2;
  return Math.sqrt(s / WAVE);
}
export function recordFeed(): { level(): number | null; close(): void } {
  let ws: WebSocket | null = null, last = 0, at = -Infinity;
  try {
    ws = new WebSocket(FEED_URL);
    ws.binaryType = "arraybuffer";
    ws.onmessage = (e) => { if (e.data instanceof ArrayBuffer) { last = feedLevel(new Uint8Array(e.data)); at = performance.now(); } };
    ws.onerror = () => { /* no feed: the room alone decides */ };
  } catch { /* the same */ }
  return { level: () => (performance.now() - at < 500 ? last : null), close: () => ws?.close() };
}

// ── the microphone ────────────────────────────────────────────────────

export class OpenMic {
  voice: MicVoice = MIC_VOICES[0];
  readonly #d: OpenMicDeps;
  #v: Voice | null = null;
  #guard: HowlGuard | null = null;
  #mine: GainNode | null = null;
  #feed: ReturnType<typeof recordFeed> | null = null;
  #room = new RoomLevel();
  #heardAt = 0;
  #timer = 0;
  /** Grows on every start and stop: a microphone that comes late to a "no" is let go. */
  #run = 0;
  #on = false;
  #shut = false;

  constructor(d: OpenMicDeps) { this.#d = d; }
  get on(): boolean { return this.#on; }
  /** 1, or less while a howl has turned it down. */
  get held(): number { return this.#guard?.held ?? 1; }
  get hears(): boolean { return Boolean(this.#v?.open); }
  get level(): number { return this.#v?.level ?? 0; }
  get sleepy(): boolean { return this.#on && performance.now() - this.#heardAt > QUIET_MS - SLEEPY_MS; }

  async start(pip = true): Promise<void> {
    if (this.#on) return;
    const run = ++this.#run, c = this.#d.ctx;
    this.#on = true;
    this.#heardAt = performance.now();
    this.#d.changed();
    void c.resume();
    bindSound(c, this.#d.out);
    if (pip) this.#pip();
    let stream: MediaStream | null = null;
    try {
      stream = await this.#d.stream();
      const guard = new HowlGuard(c), mine = c.createGain();
      mine.gain.value = this.#shut ? 0 : this.#d.level();
      guard.node.connect(mine).connect(this.#d.out);
      const v = await Voice.open(stream, {
        dest: guard.node, beat: () => 0.5, after: MAKEUP_BACK,
        gate: (rms) => this.#room.hear(rms, TICK_S, this.#feed?.level() ?? null, this.#d.playing()),
        dry: this.#d.dry && ((x) => this.#d.dry!(x, this.#room.bar)),
      });
      if (run !== this.#run) { v.close(); setTimeout(() => { guard.close(); mine.disconnect(); }, 400); return; }
      this.#room = new RoomLevel();
      this.#feed = recordFeed();
      this.#v = v; this.#guard = guard; this.#mine = mine;
      v.setEffect(this.voice);
      stream.getAudioTracks()[0]?.addEventListener("ended", () => this.stop());
      this.#timer = window.setInterval(() => this.#tick(), TICK_S * 1000);
    } catch (e) {
      for (const t of stream?.getTracks() ?? []) t.stop();
      console.info(`[studio] microphone: ${(e as Error).message}`);
      if (run === this.#run) this.stop();
    }
  }

  stop(): void {
    if (!this.#on) return;
    this.#on = false; this.#run++;
    clearInterval(this.#timer);
    this.#feed?.close(); this.#feed = null;
    this.#v?.close(); this.#v = null;
    const guard = this.#guard, mine = this.#mine;
    this.#guard = null; this.#mine = null;
    setTimeout(() => { guard?.close(); mine?.disconnect(); }, 400);
    this.#d.dry?.(null, 0);
    this.#d.changed();
  }

  /** No creature comes out while a pad listens (mineKit.ts): no howl, and no mouse in what he records. */
  shut(on: boolean): void {
    if (on === this.#shut) return;
    this.#shut = on;
    this.#mine?.gain.setTargetAtTime(on ? 0 : this.#d.level(), this.#d.ctx.currentTime, 0.008);
  }

  set(v: MicVoice): void {
    if (v === this.voice) return;
    this.voice = v;
    this.#v?.setEffect(v);
    if (this.#on) this.#pip();
    this.#d.changed();
  }

  /** The volume moved, or the music began or ended: the room is heard afresh. */
  roomChanged(): void { this.#room.forget(); }

  /** The creature's own little sound: it is on, and this is who it is. */
  #pip(): void {
    const c = this.#d.ctx, t = c.currentTime + 0.02, o = c.createOscillator(), g = c.createGain();
    const [type, a, b] = ({ mus: ["sine", 1250, 1700], kjempe: ["triangle", 130, 92], robot: ["square", 220, 220], romvesen: ["sine", 520, 900] } as const)[this.voice];
    o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + 0.16);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(type === "square" ? 0.1 : 0.22, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g).connect(this.#d.out); o.start(t); o.stop(t + 0.3);
    o.onended = () => g.disconnect();
  }

  #tick(): void {
    const v = this.#v, g = this.#guard, now = performance.now();
    if (!v || !g) return;
    if (v.open) this.#heardAt = now;
    else if (now - this.#heardAt > QUIET_MS) { this.stop(); return; }
    // Shut, nothing goes round, and a long note of his must not be taken for a howl.
    if (this.#shut) return;
    this.#mine?.gain.setTargetAtTime(this.#d.level(), this.#d.ctx.currentTime, 0.05);
    const said = g.tick(v, TICK_S);
    if (said === "off") this.stop(); else if (said) this.#d.changed();
  }
}

// ── its picture ───────────────────────────────────────────────────────

const MIC = `<svg class="mm-mic" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="2.5" width="7" height="11.5" rx="3.5" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

let asked: () => void = () => {};
/** He needs it and it is off: its picture swells once. Nothing is said, and nothing turns it on but him. */
export const askForMic = (): void => asked();

/**
 * One picture in one place on every screen: a grey microphone while it is off, the creature's face
 * while it is on, with a ring that swells only when his voice gets through.
 */
export function micMark(press: () => void): { el: HTMLElement; paint(s: MicState): void } {
  const el = document.createElement("button");
  el.type = "button"; el.className = "micmark"; el.hidden = true;
  el.setAttribute("aria-label", "Mikrofon");
  el.innerHTML = `<i class="mm-ring"></i><span class="mm-face"></span><kbd class="keycap" aria-hidden="true">M</kbd>`;
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); press(); });
  el.addEventListener("click", (e) => { if (e.detail === 0) press(); });
  const face = el.querySelector<HTMLElement>(".mm-face")!;
  asked = () => { el.removeAttribute("data-ask"); void el.offsetWidth; el.setAttribute("data-ask", ""); };
  let shown = "";
  return {
    el,
    paint(s) {
      el.hidden = !s.here;
      const want = s.on ? s.voice : "off";
      if (want !== shown) { shown = want; face.innerHTML = s.on ? `<svg viewBox="0 0 64 64" aria-hidden="true">${ICONS[s.voice]}</svg>` : MIC; }
      el.toggleAttribute("data-on", s.on);
      el.toggleAttribute("data-hears", s.on && s.hears);
      el.toggleAttribute("data-held", s.on && s.held < 0.9);
      el.toggleAttribute("data-sleepy", s.sleepy);
      el.setAttribute("aria-pressed", String(s.on));
      el.style.setProperty("--l", s.on && s.hears ? s.level.toFixed(2) : "0");
    },
  };
}
