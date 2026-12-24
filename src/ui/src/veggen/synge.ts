// Synge: karaoke on her wall. A room over the wall, like Verden rundt, with the words of the song
// that is on, large, and her voice through one or two USB microphones and one of ten effects.
//
// It exists only while a parent has it on in /admin (server/synge.ts) AND a microphone is plugged
// in; then "Syng" in the dock (and Y) opens it. Without a microphone "Syng med" shows the words on
// the now sheet, as before.
//
// The song is the one on her speaker. The page does not play it: squeezelite does, so nothing
// here can change its sound, and the words follow its place in the song (syngeLogic.ts SongClock).
// Lines are lit by their own timing and nothing finer; no word is ever lit on a guess. Nothing is
// scored, and nothing fails: a song with no words here can still be sung to.
//
//   microphone ─► Voice (studio/games/voice.ts: high-pass, gate, effect, limiter) ─► duck ─┐
//   microphone ─► Voice ─────────────────────────────────────────────────────────► duck ─┤
//        tape of her voice ◄── voices ◄────────────────────────────────────────────────────┘
//                                └─► "Stemmen" (her slider) ─► limiter ─► ceiling ─► the speaker's volume
//
// Howl: the gate shuts between phrases, and a pure tone that stays (howlBin) turns that microphone
// down at once and lets it up again, a little lower each time; with no howl it creeps back to full.
//
// "Ta opp" keeps her voice and the record together: the voice from here, the record from the
// kiosk's own tape (platebunken-vis.py, when the kiosk has `kiosk_karaoke`), so the recording has
// no room in it. Without the tape it is her voice alone. At most 90 s; the six newest are kept on
// our server under her profile, and nowhere else. The microphones are open only in this room.
//
// Keys: Space pause · R ta opp · 1–9 and 0 the voices (again: her own) · ← → the next voice ·
// ↑ ↓ her voice louder and quieter · + − the music · F from the top · , . words earlier, later ·
// Esc (or H) home.
import * as api from "./api.ts";
import type { NowPlaying } from "./api.ts";
import { decodeTape } from "../studio/chop.ts";
import { fetchTape } from "../studio/tape.ts";
import { volumeGain } from "../studio/engine.ts";
import { CEILING, ceilingCurve } from "../studio/voices.ts";
import { fromS16, toS16 } from "../studio/keep.ts";
import { inputLister, type InputDevice, type MediaLike } from "../studio/mic.ts";
import { bindSound, paletteFrom } from "../studio/games/sound.ts";
import { ICONS } from "../studio/games/syngart.ts";
import "../studio/games/costumes.css";
import { MAKEUP_BACK, Voice } from "../studio/games/voice.ts";
import { EFFECTS, mostUsed, pitchHeight, type EffectId } from "../studio/games/voicefx.ts";
import { oneAtATime } from "./logic.ts";
import { HOWL_MS, SongClock, TAKE_MAX_S, TAKE_RATE, howlBin, howlDown, howlForgive, lineView, mixTake, pickMics, songEnding, takeClock } from "./syngeLogic.ts";

export interface SyngeHost {
  now(): NowPlaying;
  /** The words of the song that is on, asked for once per song. */
  words(np: NowPlaying): { loading: boolean; data: api.Lyrics | null };
  songKey(np: NowPlaying): string;
  togglePause(): void;
  volume(by: 1 | -1): void;
  /** The speaker's volume and her room's ceiling, 0..1 of Music Assistant's 0..100. */
  level(): { level: number; ceiling: number };
  setInert(on: boolean): void;
  backToWall(): void;
  /** A microphone came or went: the dock's button changes. */
  changed(): void;
}

const W = 1707, H = 960;
const NAMES: Record<(typeof EFFECTS)[number], string> = {
  ekko: "Ekko", hall: "Stadion", kor: "Kor", mus: "Mus", kjempe: "Kjempe", robot: "Robot", romvesen: "Romvesen", telefon: "Telefon", wah: "Wah", hule: "Hule",
  spokelse: "Spøkelse", vann: "Under vann", synger: "Syngerobot",
};
/**
 * How much later her voice reaches the tape than the record it was sung to: the speaker's way out
 * and the microphone's way in. An estimate until measured on her kiosk.
 */
const LATE_S = 0.12;
/** A line lights this long before it is sung: the eye is ahead of the voice (research note 23 §2). */
const LEAD_S = 0.3;
const VOICE_KEY = "veggen.synge.stemme", NUDGE_KEY = "veggen.synge.tekst";
/** A microphone that would not open is tried again this often while the room is up. */
const MIC_RETRY_MS = 5000;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const rm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const load = (k: string, d: number, lo: number, hi: number) => {
  try { const v = Number(localStorage.getItem(k) ?? d); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; } catch { return d; }
};
const store = (k: string, v: number) => { try { localStorage.setItem(k, String(v)); } catch { /* this visit only */ } };

const I = {
  home: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 11h2.5v9a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1v-9h2.5Z"/></svg>`,
  mic: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="2" width="7" height="12" rx="3.5"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  top: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h2.5v14H5zM19 5v14L8.5 12z"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h4v15H6zM14 4.5h4v15h-4z"/></svg>`,
};

/** A tap on the voices, on the audio thread, so a busy page never loses a word of hers. */
const TAP = `registerProcessor("pb-synge-tap", class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process(inputs) {
    const a = inputs[0] && inputs[0][0], c = inputs[0] && inputs[0][1];
    for (let i = 0; i < 128; i++) {
      this.b[this.n++] = a ? (c ? (a[i] + c[i]) / 2 : a[i]) : 0;
      if (this.n === 2048) { this.port.postMessage(this.b); this.n = 0; }
    }
    return true;
  }
});`;

// ── state ─────────────────────────────────────────────────────────────
interface Mic { id: string; voice: Voice; duck: GainNode; an: AnalyserNode; db: Float32Array<ArrayBuffer>; howl: number; since: number; level: number; tripped: number; line: { lv: number; y: number | null }[] }
interface Song { id: string | null; meta: Record<string, unknown>; buffer: AudioBuffer | null }

let host: SyngeHost;
let root: HTMLElement;
let enabled = false;
let found: InputDevice[] = [];
let open = false;
/** Grows on every open and close: whatever was asked for before it is dropped when it comes. */
let visit = 0;

let ctx: AudioContext | null = null;
let voices: GainNode, mine: GainNode, out: GainNode, tap: AudioWorkletNode | null = null;
/** The sound being made: two callers at once (a microphone and a recording) share one context. */
let making: Promise<AudioContext> | null = null;
let mics: Mic[] = [];
/** A microphone is plugged in and would not open: she is told, and it is tried again (MIC_RETRY_MS). */
let micFailed = false;
let plugging = false, plugAgain = false;
let fx: EffectId = "plain";
let stemme = 0.6, nudge = 0;

const clock = new SongClock();
let heardKey = "", shape = "", wordsFor = "", raf = 0, timers: number[] = [];
let lastSung = 0;

/** A recording, with the song it was started on: the title and cover are that song's, whatever is on when it stops. */
let rec: { chunks: Float32Array[]; from: number; key: string; title: string; cover: string | null; use: Map<EffectId, number> } | null = null;
let saving = false;
/** Pause was pressed during a recording: the record stops once the tape is in hand. */
let pausing = false;
let songs: Song[] = [];
let playing: { src: AudioBufferSourceNode; song: Song; resume: boolean } | null = null;

const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

export const syngeOpen = () => open;
/** A parent has it on and a microphone is plugged in. */
export const syngeReady = () => enabled && found.length > 0;
/** When she last sang, so the wall stays awake while she does (main.ts checkRest). */
export const syngeLastSung = () => lastSung;

export function initSynge(h: SyngeHost, el: HTMLElement): void {
  host = h; root = el;
  root.innerHTML = `<section class="sy" hidden aria-label="Synge">
    <i class="sy-beam" aria-hidden="true"></i><i class="sy-beam sy-beam--r" aria-hidden="true"></i>
    <div class="sy-stage">
      <header class="sy-top">
        <button class="sy-home" type="button" data-sy="home">${I.home}<span>Hjem</span><kbd>Esc</kbd></button>
        <p class="sy-status" data-sy-status role="status"></p>
        <div class="sy-nudge" data-sy-nudge><span>Teksten</span><button type="button" data-sy="earlier"><kbd>,</kbd>tidligere</button><button type="button" data-sy="later"><kbd>.</kbd>senere</button></div>
      </header>
      <aside class="sy-side">
        <div class="sy-cover" data-sy-cover></div>
        <h1 data-sy-title></h1><p class="sy-sub" data-sy-sub></p>
        <div class="sy-bar"><i data-sy-bar></i></div>
        <div class="sy-play"><button type="button" data-sy="top">${I.top}<span>Fra starten</span><kbd>F</kbd></button><button type="button" data-sy="pause" data-sy-pause></button></div>
        <h2>Mine opptak</h2>
        <div class="sy-takes" data-sy-takes></div>
      </aside>
      <main class="sy-words" data-sy-words>
        <div class="sy-count" data-sy-count aria-hidden="true"><i></i><i></i><i></i></div>
        <p class="sy-now" data-sy-now></p><p class="sy-next" data-sy-next></p><p class="sy-after" data-sy-after></p>
      </main>
      <div class="sy-read" data-sy-read tabindex="0" hidden></div>
      <canvas class="sy-voice" data-sy-canvas aria-hidden="true"></canvas>
      <footer class="sy-deck">
        <button class="sy-rec" type="button" data-sy="rec" aria-pressed="false"><i></i><span data-sy-rec>Ta opp</span><kbd>R</kbd></button>
        <div class="sy-fx" role="group" aria-label="Stemmer">${EFFECTS.map((id, k) => `<button type="button" data-sy-fx="${id}" aria-pressed="false"><svg viewBox="0 0 64 64" aria-hidden="true">${ICONS[id]}</svg><span>${NAMES[id]}</span><kbd>${(k + 1) % 10}</kbd></button>`).join("")}</div>
        <div class="sy-mine"><span>Stemmen min</span><div><button type="button" data-sy="down" aria-label="Stemmen lavere">−</button><div class="sy-mine__bar" data-sy-mine>${"<i></i>".repeat(10)}</div><button type="button" data-sy="up" aria-label="Stemmen høyere">+</button></div></div>
      </footer>
    </div>
  </section>`;
  root.addEventListener("click", onClick);
  addEventListener("resize", () => { if (open) fit(); });
  navigator.mediaDevices?.addEventListener?.("devicechange", () => void look());
}

/** Ask whether a parent has it on (every few minutes from her wall), and look for microphones if so. */
export async function refreshSynge(): Promise<void> {
  const on = await api.synge();
  if (on === null || on === enabled) return;
  enabled = on;
  if (!on && open) closeSynge();
  await look();
}

/** The microphones plugged in now. Off, the browser is never asked. */
async function look(): Promise<void> {
  const media = navigator.mediaDevices;
  let list: InputDevice[] = [];
  if (enabled && media) {
    try { list = pickMics(await inputLister(media as unknown as MediaLike)()); } catch { /* none, then */ }
  }
  const same = list.map((d) => d.deviceId).join() === found.map((d) => d.deviceId).join();
  found = list;
  if (same) return;
  host.changed();
  if (open) void plug(visit);
}

// ── sound ─────────────────────────────────────────────────────────────
function sound(): Promise<AudioContext> {
  making ??= build().finally(() => { making = null; });
  return making;
}
/**
 * The context is kept even when the tap fails to load: the next try loads the tap again on the
 * same one, and never makes a second context.
 */
async function build(): Promise<AudioContext> {
  const c = ctx ?? graph();
  if (!tap) {
    const url = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
    try {
      await c.audioWorklet.addModule(url);
      tap = new AudioWorkletNode(c, "pb-synge-tap", { numberOfOutputs: 0 });
      tap.port.onmessage = (e: MessageEvent<Float32Array>) => { if (rec) rec.chunks.push(e.data); };
      voices.connect(tap);
    } finally { URL.revokeObjectURL(url); }
  }
  if (c.state === "suspended") await c.resume();
  return c;
}
function graph(): AudioContext {
  const c = new AudioContext({ latencyHint: "interactive" });
  ctx = c;
  voices = c.createGain(); mine = c.createGain(); out = c.createGain();
  out.gain.value = 0;
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -10; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.1;
  const ceiling = c.createWaveShaper();
  ceiling.curve = ceilingCurve(2049, CEILING); ceiling.oversample = "2x";
  // The limiter's own make-up gain (+5.7 dB), taken back: research note 23 §4.
  const back = c.createGain(); back.gain.value = 0.52;
  voices.connect(mine).connect(limiter).connect(back).connect(ceiling).connect(out).connect(c.destination);
  bindSound(c, limiter);
  return c;
}

function levels(): void {
  if (!ctx) return;
  const { level, ceiling } = host.level();
  out.gain.setTargetAtTime(volumeGain(level, 0, ceiling), ctx.currentTime, 0.05);
  // Silent while a recording plays, so an old song is never sung back into the room twice.
  // Two open microphones hear the speaker twice: 3 dB less each.
  mine.gain.setTargetAtTime(playing ? 0 : stemme * stemme * 4 * (mics.length > 1 ? 0.71 : 1), ctx.currentTime, 0.03);
}

/**
 * Open the microphones that are plugged in now, and let go of those that went. One at a time: a
 * call while one runs makes it look once more when it is done, so a microphone is never opened twice.
 */
async function plug(v: number): Promise<void> {
  if (plugging) { plugAgain = true; return; }
  plugging = true;
  try {
    do { plugAgain = false; await plugNow(v); v = visit; } while (plugAgain && open);
  } finally { plugging = false; }
}
async function plugNow(v: number): Promise<void> {
  for (const m of mics.filter((x) => !found.some((d) => d.deviceId === x.id))) drop(m);
  let failed = false;
  for (const d of found) {
    if (mics.some((m) => m.id === d.deviceId)) continue;
    let stream: MediaStream | null = null, duck: GainNode | null = null, an: AnalyserNode | null = null;
    try {
      const c = await sound();
      stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: d.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (v !== visit || mics.some((m) => m.id === d.deviceId)) { stream.getTracks().forEach((t) => t.stop()); continue; }
      duck = c.createGain(); an = c.createAnalyser();
      an.fftSize = 2048; an.smoothingTimeConstant = 0.3;
      duck.connect(an); duck.connect(voices);
      const voice = await Voice.open(stream, { dest: duck, beat: () => 0.5, after: MAKEUP_BACK });
      if (v !== visit) { voice.close(); duck.disconnect(); continue; }
      voice.setEffect(fx);
      const m: Mic = { id: d.deviceId, voice, duck, an, db: new Float32Array(an.frequencyBinCount), howl: -1, since: 0, level: 1, tripped: 0, line: [] };
      mics.push(m);
      stream.getAudioTracks()[0]?.addEventListener("ended", () => { drop(m); status(); });
    } catch (e) {
      // Nothing of a microphone that would not open stays on: not its light, not its nodes.
      stream?.getTracks().forEach((t) => t.stop());
      duck?.disconnect(); an?.disconnect();
      failed = true;
      console.info(`[synge] microphone: ${(e as Error).message}`);
    }
  }
  if (v === visit) micFailed = failed;
  status();
}
function drop(m: Mic): void {
  if (!mics.includes(m)) return;
  mics = mics.filter((x) => x !== m);
  m.voice.close();
  setTimeout(() => m.duck.disconnect(), 3000);
}

/**
 * Thirty times a second: a howl is turned down at once, and let up again a little lower; with no
 * howl for a while the microphone creeps back up to full (syngeLogic.ts howlForgive).
 */
let guardAt = 0;
function guard(): void {
  if (!ctx) return;
  const now = performance.now(), dt = guardAt ? Math.min(1, (now - guardAt) / 1000) : 0;
  guardAt = now;
  for (const m of mics) {
    m.an.getFloatFrequencyData(m.db);
    const bin = howlBin(m.db);
    if (bin >= 0 && Math.abs(bin - m.howl) <= 1 && now - m.since >= HOWL_MS) {
      m.howl = -1;
      m.level = howlDown(m.level); m.tripped = now;
      m.duck.gain.cancelScheduledValues(ctx.currentTime);
      m.duck.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      m.duck.gain.setTargetAtTime(m.level, ctx.currentTime + 0.7, 0.4);
      continue;
    }
    if (bin < 0 || Math.abs(bin - m.howl) > 1) { m.howl = bin; m.since = now; }
    if (m.level >= 1) continue;
    // Up in small steps, each a smooth glide: about one a second.
    const was = m.level;
    m.level = howlForgive(m.level, (now - m.tripped) / 1000, dt);
    if (Math.floor(m.level * 50) !== Math.floor(was * 50) || m.level === 1) m.duck.gain.setTargetAtTime(m.level, ctx.currentTime, 0.3);
  }
}

// ── the room ──────────────────────────────────────────────────────────
function fit(): void {
  const z = Math.min(innerWidth / W, innerHeight / H), st = $<HTMLElement>(".sy-stage");
  st.style.transform = `translate(${(innerWidth - W * z) / 2}px, ${(innerHeight - H * z) / 2}px) scale(${z})`;
  const cv = $<HTMLCanvasElement>("[data-sy-canvas]");
  cv.width = cv.clientWidth; cv.height = cv.clientHeight;
}

export function openSynge(): void {
  if (open || !syngeReady()) return;
  open = true;
  const v = ++visit;
  stemme = load(VOICE_KEY, 0.5, 0.1, 1); nudge = load(NUDGE_KEY, 0, -2, 2);
  fx = "plain"; shape = ""; wordsFor = ""; heardKey = ""; clock.reset(); lastSung = Date.now(); micFailed = false; pausing = false;
  const room = $<HTMLElement>(".sy");
  room.hidden = false;
  host.setInert(true);
  fit(); paintFx(); paintMine(); paintTakes(); paintRec(); syngeNow(); status();
  if (!rm()) room.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease-out" });
  $<HTMLElement>('[data-sy="rec"]').focus({ preventScroll: true });
  void plug(v);
  void hear();
  void api.syngeSongs().then((list) => {
    if (v !== visit || !list) return;
    const have = new Map(songs.map((s) => [s.id, s]));
    songs = list.map((s) => have.get(s.id) ?? { id: s.id, meta: s.meta, buffer: null });
    paintTakes();
  });
  // A slow answer is not asked again over itself: one question at a time (logic.ts oneAtATime).
  const hearTick = oneAtATime(hear);
  // A microphone that would not open (a busy device, a worklet that failed) is asked for again.
  const retry = () => { if (found.some((d) => !mics.some((m) => m.id === d.deviceId))) void plug(visit); };
  timers = [window.setInterval(() => void hearTick(), 1000), window.setInterval(guard, 33), window.setInterval(() => { levels(); watchRec(); }, 250), window.setInterval(retry, MIC_RETRY_MS)];
  raf = requestAnimationFrame(frame);
}

export function closeSynge(quiet = false): void {
  if (!open) return;
  if (rec) void stopRec();
  stopTake();
  open = false; visit++;
  timers.forEach(clearInterval); timers = [];
  cancelAnimationFrame(raf);
  for (const m of [...mics]) drop(m);
  // Nothing runs on behind her wall: the sound sleeps once the last echo has gone.
  const c = ctx, v = visit;
  setTimeout(() => { if (v === visit) void c?.suspend(); }, 3000);
  $<HTMLElement>(".sy").hidden = true;
  host.setInert(false);
  if (!quiet) host.backToWall();
}

/** Where the song is, to the fraction of a second, asked once a second. */
async function hear(): Promise<void> {
  const t0 = Date.now(), v = visit;
  const at = await api.syngeNow();
  if (v !== visit || !at) return;
  clock.hear(at.elapsed, (t0 + Date.now()) / 2, at.playing);
}

/** The song or its state changed (main.ts calls it whenever the dock is drawn). */
export function syngeNow(): void {
  if (!open) return;
  const np = host.now(), key = np.state === "idle" ? "" : host.songKey(np);
  if (key !== heardKey) {
    heardKey = key; clock.reset(); shape = "";
    void hear();
    $("[data-sy-title]").textContent = np.state === "idle" ? "Ingen sang spiller" : np.title;
    $("[data-sy-sub]").textContent = np.state === "idle" ? "Gå hjem og velg en plate" : np.sub;
    const c = $<HTMLElement>("[data-sy-cover]");
    c.innerHTML = np.cover ? `<img src="${esc(np.cover.lg)}" alt="">` : I.mic;
    const img = c.querySelector("img");
    if (img) img.onload = () => paint(img);
  }
  const paused = np.state !== "playing";
  $("[data-sy-pause]").innerHTML = `${paused ? I.play : I.pause}<span>${paused ? "Spill" : "Pause"}</span><kbd>Space</kbd>`;
  words(np);
  status();
}
function paint(img: HTMLImageElement): void {
  try { paletteFrom(img).slice(0, 3).forEach((c, i) => $<HTMLElement>(".sy").style.setProperty(`--r${i + 1}`, c)); } catch { /* the room's own colours */ }
}

/** The song's words: timed lines, or the whole text to read, or a line that says there are none. */
function words(np: NowPlaying): void {
  const l = np.state === "idle" ? { loading: false, data: null } : host.words(np);
  const state = `${heardKey}|${l.loading}|${l.data ? (l.data.synced ? "timed" : "plain") : "none"}`;
  if (state === wordsFor) return;
  wordsFor = state; shape = "";
  const plain = !!l.data && !l.data.synced;
  $<HTMLElement>("[data-sy-words]").hidden = plain;
  $<HTMLElement>("[data-sy-nudge]").hidden = !l.data?.synced;
  const read = $<HTMLElement>("[data-sy-read]");
  read.hidden = !plain;
  if (plain) { read.innerHTML = l.data!.lines.map((x) => `<p>${esc(x.text) || "&nbsp;"}</p>`).join(""); read.scrollTop = 0; }
  else if (!l.data) say(l.loading ? "Henter sangteksten …" : np.state === "idle" ? "" : "Denne sangen har ingen tekst her. Syng i vei likevel!");
}
function say(text: string): void {
  const now = $<HTMLElement>("[data-sy-now]");
  now.textContent = text; now.className = "sy-now sy-now--say";
  $("[data-sy-next]").textContent = ""; $("[data-sy-after]").textContent = "";
  count(0);
}
const count = (n: number) => $("[data-sy-count]").querySelectorAll("i").forEach((d, k) => d.toggleAttribute("data-on", k < n));

function status(): void {
  const el = $("[data-sy-status]");
  el.textContent = saving ? "Lagrer opptaket …" : mics.length > 1 ? "To mikrofoner er klare" : mics.length ? "Mikrofonen er klar"
    : !found.length ? "Sett i mikrofonen" : micFailed ? "Mikrofonen virker ikke. Hent en voksen." : "Kobler til mikrofonen …";
}

function frame(): void {
  raf = requestAnimationFrame(frame);
  const np = host.now();
  const e = clock.at(Date.now());
  $<HTMLElement>("[data-sy-bar]").style.transform = `scaleX(${np.duration ? Math.min(1, e / np.duration) : 0})`;
  const data = np.state === "idle" ? null : host.words(np).data;
  if (data?.synced) {
    const l = lineView(data.lines, e - nudge + LEAD_S);
    const s = `${l.at}|${l.resting}`;
    if (s !== shape) {
      const moved = shape.split("|")[0] !== String(l.at);
      shape = s;
      const now = $<HTMLElement>("[data-sy-now]");
      now.textContent = l.now || "♪"; now.className = `sy-now${l.resting ? " is-coming" : ""}${l.now.length > 42 ? " is-long" : ""}`;
      $("[data-sy-next]").textContent = l.next; $("[data-sy-after]").textContent = l.after;
      if (moved && !rm()) now.animate([{ opacity: 0.4, transform: "translateY(.35em)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(.16,1,.3,1)" });
    }
    count(l.count);
  }
  // Her voice, a line for each microphone: high when she sings high, thick when she is loud.
  const cv = $<HTMLCanvasElement>("[data-sy-canvas]"), g = cv.getContext("2d")!, css = getComputedStyle(cv);
  g.clearRect(0, 0, cv.width, cv.height);
  mics.forEach((m, k) => {
    const v = m.voice;
    if (v.open) { lastSung = Date.now(); if (rec) rec.use.set(fx, (rec.use.get(fx) ?? 0) + 1); }
    m.line.push({ lv: v.open ? v.level : 0, y: v.open && v.hz ? pitchHeight(v.hz) : null });
    if (m.line.length > 260) m.line.shift();
    g.strokeStyle = k ? css.outlineColor : css.color;
    g.lineCap = "round";
    let y = cv.height * (0.6 + k * 0.15), px = -1, py = 0;
    m.line.forEach((s, i) => {
      if (s.y !== null) y += ((1 - s.y) * (cv.height - 30) + 15 - y) * 0.3;
      const x = cv.width - (m.line.length - i) * (cv.width / 260);
      if (px >= 0) { g.lineWidth = 2 + s.lv * 16; g.globalAlpha = (0.25 + s.lv * 0.75) * (i / m.line.length); g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); }
      px = x; py = y;
    });
    g.globalAlpha = 1;
  });
}

// ── her voice ─────────────────────────────────────────────────────────
function setFx(id: EffectId): void {
  fx = fx === id ? "plain" : id;
  for (const m of mics) m.voice.setEffect(fx);
  paintFx();
}
function stepFx(by: 1 | -1): void {
  const all: EffectId[] = ["plain", ...EFFECTS];
  const to = all[(all.indexOf(fx) + by + all.length) % all.length];
  if (to === "plain") setFx(fx); else setFx(to);
}
function paintFx(): void {
  root.querySelectorAll<HTMLElement>("[data-sy-fx]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.syFx === fx)));
}
function setMine(by: number): void {
  stemme = Math.max(0.1, Math.min(1, Math.round((stemme + by) * 10) / 10));
  store(VOICE_KEY, stemme); paintMine(); levels();
}
const paintMine = () => $("[data-sy-mine]").querySelectorAll("i").forEach((d, k) => d.toggleAttribute("data-on", k < Math.round(stemme * 10)));
function setNudge(by: number): void { nudge = Math.max(-2, Math.min(2, Math.round((nudge + by) * 10) / 10)); store(NUDGE_KEY, nudge); shape = ""; }

// ── recordings ────────────────────────────────────────────────────────
function toggleRec(): void {
  if (rec) { void stopRec(); return; }
  if (saving || !mics.length || !ctx || !tap) return;
  stopTake();
  const np = host.now(), cover = np.cover?.sm && np.cover.sm.length <= 500 && np.cover.sm.startsWith("/") ? np.cover.sm : null;
  rec = { chunks: [], from: performance.now(), key: heardKey, title: heardKey ? np.title.slice(0, 120) : "Opptak", cover: heardKey ? cover : null, use: new Map() };
  paintRec();
}
/**
 * It ends by itself at 90 s, when the song changes, when the music stops under her, and half a
 * second before the song ends, while the tape still holds this song (syngeLogic.ts songEnding).
 */
function watchRec(): void {
  if (!rec) return;
  const s = (performance.now() - rec.from) / 1000, np = host.now();
  const ending = !!rec.key && clock.playing && songEnding(clock.at(Date.now()), np.duration);
  if (s >= TAKE_MAX_S || ending || rec.key !== heardKey || (s > 1 && heardKey && np.state !== "playing")) void stopRec();
  else paintRec();
}
function paintRec(): void {
  const b = $('[data-sy="rec"]');
  b.setAttribute("aria-pressed", String(!!rec));
  $("[data-sy-rec]").textContent = rec ? `Stopp ${takeClock((performance.now() - rec.from) / 1000)}` : "Ta opp";
}
/** `tape` runs once the record's tape is in hand (or there is none), before the take is put together and kept. */
async function stopRec(tape?: () => void): Promise<void> {
  const r = rec, c = ctx;
  if (!r || !c) { tape?.(); return; }
  rec = null; saving = true; paintRec(); status();
  let then = tape;
  const taped = () => { const f = then; then = undefined; f?.(); };
  try {
    const withSong = !!r.key && r.key === heardKey;
    const raw = withSong ? await fetchTape() : null;
    taped();
    const voice = new Float32Array(r.chunks.length * 2048);
    r.chunks.forEach((x, i) => voice.set(x, i * 2048));
    const mix = mixTake(voice, c.sampleRate, raw ? decodeTape(raw) : null, LATE_S);
    if (!mix) return;
    const buffer = c.createBuffer(1, mix.length, TAKE_RATE);
    buffer.copyToChannel(mix, 0);
    const meta = { title: r.title, cover: r.cover, effect: mostUsed(r.use, "plain" as EffectId), seconds: Math.round(mix.length / TAKE_RATE) };
    const song: Song = { id: null, meta, buffer };
    songs = [song, ...songs].slice(0, 6);
    paintTakes();
    const kept = await api.syngeKeep(toS16(mix), TAKE_RATE, meta);
    if (kept) song.id = kept.id;
  } finally { taped(); saving = false; status(); }
}

function paintTakes(): void {
  $("[data-sy-takes]").innerHTML = songs.length ? songs.map((s, k) => {
    const cover = typeof s.meta.cover === "string" && s.meta.cover.startsWith("/") ? `<img src="${esc(s.meta.cover)}" alt="">` : I.mic;
    const title = String(s.meta.title ?? "Opptak"), on = playing?.song === s;
    return `<button type="button" data-sy-take="${k}" aria-pressed="${on}" aria-label="${on ? "Stopp" : "Spill av"} ${esc(title)}"><span class="sy-take__art">${cover}<b>${on ? I.pause : I.play}</b></span><span class="sy-take__t">${esc(title)}</span></button>`;
  }).join("") : `<p>Trykk «Ta opp», så havner sangen din her.</p>`;
}
async function playTake(s: Song): Promise<void> {
  const was = playing?.song;
  stopTake();
  if (was === s || rec) return;
  const c = await sound(), v = visit;
  if (!s.buffer && s.id) {
    const got = await api.syngeSong(s.id);
    if (v !== visit || playing) return;
    if (got) { const x = fromS16(got.pcm); s.buffer = c.createBuffer(1, x.length, got.rate); s.buffer.copyToChannel(x, 0); }
  }
  if (!s.buffer || rec) return;
  const resume = host.now().state === "playing";
  if (resume) host.togglePause();
  const src = c.createBufferSource();
  src.buffer = s.buffer;
  src.connect(out);
  src.onended = () => { if (playing?.src === src) stopTake(); };
  playing = { src, song: s, resume };
  levels(); src.start(); paintTakes();
}
/** The recording stops, and the record goes on if it was on. */
function stopTake(): void {
  const p = playing;
  if (!p) return;
  playing = null;
  try { p.src.stop(); } catch { /* ended */ }
  p.src.disconnect();
  if (p.resume && host.now().state === "paused") host.togglePause();
  levels(); paintTakes();
}

/**
 * Pause during a recording ends it first, and the record stops once its tape is in hand: the tape
 * stops with the record, the voice with the tap, and the two are put together by their ends.
 */
function pause(): void {
  stopTake();
  if (!rec) { if (!pausing) host.togglePause(); return; }
  pausing = true;
  void stopRec(() => { pausing = false; host.togglePause(); });
}

async function fromTop(): Promise<void> {
  if (rec) await stopRec();
  stopTake();
  if (await api.syngeRestart()) { clock.reset(); clock.hear(0, Date.now(), host.now().state === "playing"); shape = ""; }
}

// ── input ─────────────────────────────────────────────────────────────
function onClick(e: MouseEvent): void {
  if (!open) return;
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-sy],[data-sy-fx],[data-sy-take]");
  if (!t) return;
  lastSung = Date.now();
  if (t.dataset.syFx) return setFx(t.dataset.syFx as EffectId);
  if (t.dataset.syTake) { const s = songs[Number(t.dataset.syTake)]; if (s) void playTake(s); return; }
  act(t.dataset.sy!);
}
function act(what: string): void {
  if (what === "home") closeSynge();
  else if (what === "rec") toggleRec();
  else if (what === "pause") pause();
  else if (what === "top") void fromTop();
  else if (what === "up" || what === "down") setMine(what === "up" ? 0.1 : -0.1);
  else if (what === "earlier" || what === "later") setNudge(what === "earlier" ? -0.2 : 0.2);
}

const KEYS: Record<string, string> = { " ": "pause", r: "rec", f: "top", Escape: "home", h: "home", Backspace: "home", ",": "earlier", ".": "later", ArrowUp: "up", ArrowDown: "down" };
/** Every key while the room is up. Tab and Enter are the browser's: they walk and press the buttons. */
export function syngeKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.key === "Tab" || e.key === "Enter") return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  // The whole text is up to read: the arrows move it.
  if ((k === "ArrowUp" || k === "ArrowDown") && !$<HTMLElement>("[data-sy-read]").hidden) { e.preventDefault(); $("[data-sy-read]").scrollBy({ top: k === "ArrowDown" ? 140 : -140, behavior: rm() ? "auto" : "smooth" }); return; }
  if (k === "+" || k === "=" || k === "AudioVolumeUp") { e.preventDefault(); host.volume(1); levels(); return; }
  if (k === "-" || k === "_" || k === "AudioVolumeDown") { e.preventDefault(); host.volume(-1); levels(); return; }
  if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); stepFx(k === "ArrowRight" ? 1 : -1); return; }
  if (/^[0-9]$/.test(k)) { e.preventDefault(); setFx(EFFECTS[(Number(k) + 9) % 10]); return; }
  if (KEYS[k]) { e.preventDefault(); act(KEYS[k]); }
}
