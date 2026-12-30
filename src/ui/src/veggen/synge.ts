// Synge: karaoke on her wall. A room over the wall, like Verden rundt, with the words of the song
// that is on, large, and her voice through one or two USB microphones and one of ten effects.
//
// It exists only while a parent has it on in /admin (server/synge.ts) AND a microphone is plugged
// in; then "Syng" in the dock (and Y) opens it. Without a microphone "Syng med" shows the words on
// the now sheet, as before.
//
// The room opens with or without a song. A song she paused is kept: after a long pause Music
// Assistant lets go of it and says that nothing is on, and here it still stands, and Space plays
// it again, from the top.
//
// The song is the one on her speaker. The page does not play it: squeezelite does, so nothing
// here can change its sound, and the words follow its place in the song (syngeLogic.ts SongClock).
// Lines are lit by their own timing and nothing finer; no word is ever lit on a guess. Nothing is
// scored, and nothing fails: a song with no words here can still be sung to.
//
// "Lampene" (syngeLys.ts), a parent's tick of its own: one lamp for each line, over the words, that
// fills while she sings it. Whether she sings is asked of two: the voice's own gate, and RoomLevel,
// which knows how loud the record is and what the microphone makes of it. RoomLevel judges the
// lamps only; what comes out of the speaker is as before. When the song is over a card says what
// she did, "Neste" first. L, or "Bare syng", puts them away.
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
// "Treff tonen" (toner.ts), a tick of its own too: tunes with notes to hit, and the page's own band.
// It lies over the whole room, pauses the record, and borrows the microphones and the way out.
//
// "Sangstjerner" (studio/games/sang/), a third tick: the bars and stars his kiosk has too. It opens from here,
// takes the screen and the microphone, and this room is closed under it and opens again after.
//
// Two faces (syngeLogic.ts faceFor). While a song plays, the words own the screen, and the singer
// stands small where her voice's line comes out. Without a song the voices own it: the singer is
// large in the middle, and a press on a voice says her last sentence in it at once
// (studio/games/voice.ts `say`, phrase.ts): never over a song, and the microphone is shut while it
// speaks. The deck at the bottom is the same in both, and does not move.
//
// Keys: Space pause and play on, with no song her sentence once more (main.ts, spaceKey) · R ta
// opp · 1–9 and 0 the voices · M her own · T the tunes · C the concert · ← → the next voice · B backwards and S slowly (no song) ·
// ↑ ↓ her voice louder and quieter · + − the music · L the lamps, or just sing · F from the top · , . words earlier, later ·
// Esc (or H) home.
import { DIR_OF } from "../keynav.ts";
import * as api from "./api.ts";
import type { NowPlaying } from "./api.ts";
import { decodeTape } from "../studio/chop.ts";
import { fetchTape } from "../studio/tape.ts";
import { volumeGain } from "../studio/engine.ts";
import { CEILING, ceilingCurve } from "../studio/voices.ts";
import { fromS16, toS16 } from "../studio/keep.ts";
import { inputLister, type InputDevice, type MediaLike } from "../studio/mic.ts";
import { bindSound, paletteFrom } from "../studio/games/sound.ts";
import { recordFeed } from "../studio/openMic.ts";
import { RoomLevel } from "../studio/roomLevel.ts";
import { ICONS, SINGER } from "../studio/games/syngart.ts";
import "../studio/games/costumes.css";
import { MAKEUP_BACK, Voice, type Say } from "../studio/games/voice.ts";
import { EFFECTS, mostUsed, pitchHeight, type EffectId } from "../studio/games/voicefx.ts";
import { oneAtATime } from "./logic.ts";
import { HOWL_MS, LOOK_AGAIN_MS, SongClock, TAKE_MAX_S, TAKE_RATE, comingUp, faceFor, howlBin, howlDown, howlForgive, lineView, mixTake, pickMics, readPlace, songEnding, spaceHere, takeClock, type Face } from "./syngeLogic.ts";
import { Board, lampAt, told } from "./syngeLys.ts";
import { closeToner, fitToner, initToner, openToner, tonerBack, tonerHear, tonerKey, tonerOpen, tonerPause } from "./toner.ts";
import { roomHeight } from "./nowbar.ts";
import type { Running } from "../studio/games/games.ts";

export interface SyngeHost {
  now(): NowPlaying;
  /** The words of the song that is on, asked for once per song. */
  words(np: NowPlaying): { loading: boolean; data: api.Lyrics | null };
  songKey(np: NowPlaying): string;
  togglePause(): void;
  /** Play this song again from its start: Music Assistant has let go of it. */
  playAgain(np: NowPlaying): void;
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
const VOICE_KEY = "veggen.synge.stemme", NUDGE_KEY = "veggen.synge.tekst", JUST_KEY = "veggen.synge.bare";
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
  back: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.5 5v14L3 12zM21 5v14l-8.5-7z"/></svg>`,
  snail: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18.5h14.5a4 4 0 0 0 3.5-4V9.5M21 9.5l1.2-3M20.5 9.5 19 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="11.5" r="6"/><path d="M10 11.5a2 2 0 1 1-2-2" fill="none" stroke="var(--ink)" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  own: `<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="10" y="8" width="44" height="50" rx="22" fill="var(--c1)"/><circle cx="24" cy="28" r="6" fill="var(--paper)"/><circle cx="40" cy="28" r="6" fill="var(--paper)"/><circle cx="25" cy="29" r="3" fill="var(--ink)"/><circle cx="41" cy="29" r="3" fill="var(--ink)"/><path d="M23 42q9 8 18 0" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/></svg>`,
};
/** How slow "Sakte" is. */
const SLOW = 0.6;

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
interface Mic { id: string; echo: boolean; voice: Voice; duck: GainNode; an: AnalyserNode; db: Float32Array<ArrayBuffer>; howl: number; since: number; level: number; tripped: number; held: boolean; line: { lv: number; y: number | null }[]; room: RoomLevel }
interface Song { id: string | null; meta: Record<string, unknown>; buffer: AudioBuffer | null }

let host: SyngeHost;
let root: HTMLElement;
let enabled = false;
/** The room is remembered for 20 s and the record for a minute, in half seconds: a verse has a pause somewhere in 20 s. */
const SONG_ROOM = 40, SONG_RATIOS = 120;
/** The lamps: a parent's tick, and her own "Bare syng". */
let lampsOn = false, justSing = false, tonesOn = false, refrengOn = false;
/** The concert, while it has the screen. */
let concert: Running | null = null, concertLent = false;
let found: InputDevice[] = [];
let open = false;
/** Grows on every open and close: whatever was asked for before it is dropped when it comes. */
let visit = 0;

let ctx: AudioContext | null = null;
let voices: GainNode, mine: GainNode, out: GainNode, shows: AudioNode, tap: AudioWorkletNode | null = null;
/** The sound being made: two callers at once (a microphone and a recording) share one context. */
let making: Promise<AudioContext> | null = null;
let mics: Mic[] = [];
/** A microphone is plugged in and would not open: she is told, and it is tried again (MIC_RETRY_MS). */
let micFailed = false;
let plugging = false, plugAgain = false;
/**
 * The browser's echo cancelling: off for the record, which it cannot hear, and on for the tunes
 * (toner.ts), whose band the page plays itself. A microphone is opened anew when it changes.
 */
let echo = false;
let fx: EffectId = "plain";
let stemme = 0.6, nudge = 0;

/**
 * The last song she paused here (or heard to its end), for when the speaker says that nothing is
 * on: the room goes on showing it, stopped, and Space plays it again.
 */
let kept: NowPlaying | null = null;
/** What the room shows: what is on, else the song it kept. */
function song(): NowPlaying {
  const np = host.now();
  return np.state === "idle" && kept ? { ...kept, state: "paused" } : np;
}
/** Who owns the screen (syngeLogic.ts), since when nothing has played, and whether she has pressed a voice since. */
let face: Face = "words", stillSince = 0, asked = false;
/** The song's lamps, whose song they are, whether it has come to its end, and how many sang. */
let board: { b: Board; key: string; np: NowPlaying; ending: boolean; two: boolean; painted: string[]; at: string } | null = null;
/** The card after a song: when it came, so that it goes by itself. */
let cardAt = 0;
let feed: ReturnType<typeof recordFeed> | null = null;
let soundsAs = "";
/** The microphone that heard her last sentence says it; the others are shut until then (page clock, ms). */
let spokeTo = "", talkUntil = 0;
const isSong = (np: NowPlaying) => np.state !== "idle" && !!np.duration && !np.seek;
/** Her own scrolling in a text without timing, in pixels, on top of the drift; and where the text is now. */
let readBy = 0, readAt = 0;
let lookAgain: number[] = [];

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

export const syngeOpen = () => open || concertLent;
/** For the button at the top left: open, or the name of the page Esc leads to inside it. */
export const syngeWay = (): boolean | string => (concertLent ? "Synge" : open && tonerOpen() ? tonerBack() : open);
/** A parent has it on and a microphone is plugged in. */
export const syngeReady = () => enabled && found.length > 0;
/** Space in here (main.ts, spaceKey): the song, the one it kept, or a recording that plays. */
export const syngeHasSound = () => open || concertLent;
export function syngePause(): void {
  lastSung = Date.now();
  if (concertLent) { concert?.key?.(" "); return; }
  if (tonerOpen()) { tonerPause(); return; }
  if (spaceHere({ state: host.now().state, kept: kept !== null, take: playing !== null }) === "say") talk(); else pause();
}
/** When she last sang, so the wall stays awake while she does (main.ts checkRest). */
export const syngeLastSung = () => lastSung;

export function initSynge(h: SyngeHost, el: HTMLElement): void {
  host = h; root = el;
  root.innerHTML = `<section class="sy" hidden aria-label="Synge">
    <i class="sy-beam" aria-hidden="true"></i><i class="sy-beam sy-beam--r" aria-hidden="true"></i>
    <div class="sy-stage">
      <header class="sy-top">
        <i class="vg-way-room" aria-hidden="true"></i>
        <p class="sy-status" data-sy-status role="status"></p>
        <button type="button" class="sy-toner" data-sy="toner" data-sy-toner hidden><svg viewBox="0 0 34 24" aria-hidden="true"><rect x="0" y="15" width="12" height="7" rx="3.5"/><rect x="11" y="8" width="9" height="7" rx="3.5"/><rect x="21" y="1" width="13" height="7" rx="3.5"/></svg>Treff tonen<kbd>T</kbd></button>
        <button type="button" class="sy-toner" data-sy="refreng" data-sy-refreng hidden>${I.mic}Sangstjerner<kbd>C</kbd></button>
        <div class="sy-tricks" data-sy-tricks><button type="button" data-sy="back">${I.back}<span>Baklengs</span><kbd>B</kbd></button><button type="button" data-sy="slow">${I.snail}<span>Sakte</span><kbd>S</kbd></button></div>
        <button type="button" class="sy-just" data-sy="just" data-sy-just hidden></button>
        <div class="sy-nudge" data-sy-nudge><span>Teksten</span><button type="button" data-sy="earlier"><kbd>,</kbd>tidligere</button><button type="button" data-sy="later"><kbd>.</kbd>senere</button></div>
      </header>
      <aside class="sy-side">
        <div class="sy-cover" data-sy-cover></div>
        <h1 data-sy-title></h1><p class="sy-sub" data-sy-sub></p>
        <div class="sy-bar"><i data-sy-bar></i></div>
        <div class="sy-play" data-sy-play><button type="button" data-sy="top">${I.top}<span>Fra starten</span><kbd>F</kbd></button><button type="button" data-sy="pause" data-sy-pause></button></div>
        <h2>Mine opptak</h2>
        <div class="sy-takes" data-sy-takes></div>
      </aside>
      <div class="sy-lamps" data-sy-lamps hidden aria-hidden="true"></div>
      <main class="sy-words" data-sy-words>
        <p class="sy-coming" data-sy-coming hidden><span></span><i><b></b></i></p>
        <div class="sy-count" data-sy-count aria-hidden="true"><i></i><i></i><i></i></div>
        <p class="sy-now" data-sy-now></p><p class="sy-next" data-sy-next></p><p class="sy-after" data-sy-after></p>
      </main>
      <div class="sy-read" data-sy-read tabindex="0" hidden></div>
      <p class="sy-tell" data-sy-tell><span>Si noe.</span> <span>Trykk på en stemme.</span></p>
      <canvas class="sy-voice" data-sy-canvas aria-hidden="true"></canvas>
      <div class="sy-stand" data-sy-stand aria-hidden="true"><div class="sy-ghost g1">${SINGER}</div><div class="sy-ghost g2">${SINGER}</div><div class="sy-singer" data-sy-singer>${SINGER}</div></div>
      <footer class="sy-deck">
        <button class="sy-rec" type="button" data-sy="rec" aria-pressed="false"><i></i><span data-sy-rec>Ta opp</span><kbd>R</kbd></button>
        <div class="sy-fx" role="group" aria-label="Stemmer"><button type="button" data-sy-fx="plain" aria-pressed="true">${I.own}<span>Min stemme</span><kbd>M</kbd></button>${EFFECTS.map((id, k) => `<button type="button" data-sy-fx="${id}" aria-pressed="false"><svg viewBox="0 0 64 64" aria-hidden="true">${ICONS[id]}</svg><span>${NAMES[id]}</span><kbd>${(k + 1) % 10}</kbd></button>`).join("")}</div>
        <div class="sy-mine"><span>Stemmevolum</span><div><button type="button" data-sy="down" aria-label="Stemmen lavere">−</button><div class="sy-mine__bar" data-sy-mine>${"<i></i>".repeat(10)}</div><button type="button" data-sy="up" aria-label="Stemmen høyere">+</button></div></div>
      </footer>
      <div class="sy-card" data-sy-card role="dialog" aria-label="Sangen er ferdig" hidden></div>
    </div>
    <div class="tn" data-tn-rot hidden></div>
  </section>`;
  const inStage = $<HTMLElement>("[data-tn-rot]");
  $(".sy-stage").append(inStage);
  initToner({
    sound, out: () => out,     mics: () => mics.map((m) => ({ rms: m.voice.rms, hz: m.voice.hz, spectrum: (db) => m.voice.spectrum(db) })),
    sang: () => { lastSung = Date.now(); },
    changed: (on) => { $<HTMLElement>(".sy").toggleAttribute("data-toner", on); if (echo !== on) { echo = on; if (open) void plug(visit); } if (!on) { fit(); if (open) $<HTMLElement>("[data-sy-toner]").focus({ preventScroll: true }); } },
  }, inStage);
  root.addEventListener("click", onClick);
  addEventListener("resize", () => { if (open) { fit(); fitToner(); } });
  navigator.mediaDevices?.addEventListener?.("devicechange", lookSoon);
  $("[data-sy-read]").addEventListener("wheel", (e) => { e.preventDefault(); readBy += (e as WheelEvent).deltaY; }, { passive: false });
  // And by finger: the text follows it. (The page's own scrolling would be undone by the drift, frame for frame.)
  const read = $<HTMLElement>("[data-sy-read]");
  let from: { id: number; y: number } | null = null;
  read.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") from = { id: e.pointerId, y: e.clientY }; });
  read.addEventListener("pointermove", (e) => {
    if (from?.id !== e.pointerId) return;
    readBy += (from.y - e.clientY) * read.offsetHeight / read.getBoundingClientRect().height;
    from.y = e.clientY;
  });
  for (const ev of ["pointerup", "pointercancel"] as const) read.addEventListener(ev, () => { from = null; });
}

/** Ask whether a parent has it on (every few minutes from her wall), and look for microphones if so. */
export async function refreshSynge(): Promise<void> {
  const said = await api.synge(), on = said && said.on;
  if (said && said.tones !== tonesOn) { tonesOn = said.tones; paintDoor(); if (!tonesOn && tonerOpen()) closeToner(); }
  if (said && said.refreng !== refrengOn) { refrengOn = said.refreng; paintDoor(); }
  if (said && said.lamps !== lampsOn) { lampsOn = said.lamps; if (open) { wordsFor = ""; syngeNow(); } }
  // Every few minutes anyway: a microphone the browser never told of is found all the same.
  if (on === null || on === enabled) { if (enabled && !syngeOpen()) await look(); return; }
  enabled = on;
  if (!on && syngeOpen()) closeSynge();
  await look();
}

/** Now, and again while the sound system gets the new device ready (syngeLogic.ts LOOK_AGAIN_MS). */
function lookSoon(): void {
  lookAgain.forEach(clearTimeout);
  lookAgain = LOOK_AGAIN_MS.map((ms) => window.setTimeout(() => void look(), ms));
  void look();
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
  shows = limiter;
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
  for (const m of mics.filter((x) => x.echo !== echo || !found.some((d) => d.deviceId === x.id))) drop(m);
  let failed = false;
  for (const d of found) {
    if (mics.some((m) => m.id === d.deviceId)) continue;
    const clean = echo;
    let stream: MediaStream | null = null, duck: GainNode | null = null, an: AnalyserNode | null = null;
    try {
      const c = await sound();
      stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: d.deviceId }, echoCancellation: clean, noiseSuppression: false, autoGainControl: false } });
      if (v !== visit || mics.some((m) => m.id === d.deviceId)) { stream.getTracks().forEach((t) => t.stop()); continue; }
      duck = c.createGain(); an = c.createAnalyser();
      an.fftSize = 2048; an.smoothingTimeConstant = 0.3;
      duck.connect(an); duck.connect(voices);
      const id = d.deviceId;
      const voice = await Voice.open(stream, { dest: duck, beat: () => 0.5, after: MAKEUP_BACK, phrase: () => {
        // What a creature said, heard by the other microphone, is not something she said.
        if (Date.now() < talkUntil) return;
        spokeTo = id; lastSung = Date.now(); tell();
      } });
      if (v !== visit) { voice.close(); duck.disconnect(); continue; }
      voice.setEffect(fx);
      const m: Mic = { id: d.deviceId, echo: clean, voice, duck, an, db: new Float32Array(an.frequencyBinCount), howl: -1, since: 0, level: 1, tripped: -Infinity, held: false, line: [], room: new RoomLevel(SONG_ROOM, SONG_RATIOS) };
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
  // While a creature speaks its microphone is shut (voice.ts), and the other one is held shut here.
  const talking = Date.now() < talkUntil;
  lampsHear(now, dt, talking);
  if (tonerOpen()) { if (host.now().state === "playing") tonerPause(true); tonerHear(dt); }
  for (const m of mics) {
    if (m.held !== (talking && m.id !== talker()?.id)) {
      m.held = !m.held;
      m.duck.gain.setTargetAtTime(m.held ? 0 : m.level, ctx.currentTime, m.held ? 0.01 : 0.05);
    }
    if (talking) { m.howl = -1; continue; }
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
  const z = Math.min(innerWidth / W, roomHeight() / H), st = $<HTMLElement>(".sy-stage");
  st.style.transform = `translate(${(innerWidth - W * z) / 2}px, ${(roomHeight() - H * z) / 2}px) scale(${z})`;
  const cv = $<HTMLCanvasElement>("[data-sy-canvas]");
  cv.width = cv.clientWidth; cv.height = cv.clientHeight;
}

/** The words or the voices (syngeLogic.ts faceFor), looked at four times a second and on every change of song. */
function setFace(): void {
  const state = host.now().state;
  if (state === "playing") { stillSince = 0; asked = false; } else stillSince ||= Date.now();
  const f = faceFor({ state, kept: kept !== null, stillS: stillSince ? (Date.now() - stillSince) / 1000 : 0, asked });
  const room = $<HTMLElement>(".sy");
  if (f === face && room.dataset.face === f) return;
  face = f;
  room.dataset.face = f;
  // A song is on again: no creature talks over it.
  if (f === "words") { for (const m of mics) m.voice.hush(); talkUntil = 0; }
  fit(); tell();
}
/** The one line of the voices' face: the half that is her turn now is the bright one. */
function tell(): void {
  $("[data-sy-tell]").querySelectorAll("span").forEach((s, k) => s.toggleAttribute("data-on", k === (mics.some((m) => m.voice.hasPhrase) ? 1 : 0)));
}

export function openSynge(): void {
  if (open || !syngeReady()) return;
  open = true;
  // Opened on a song that has stood still, the voices have the screen at once.
  stillSince = 1; asked = false; spokeTo = ""; talkUntil = 0;
  const v = ++visit;
  stemme = load(VOICE_KEY, 0.5, 0.1, 1); nudge = load(NUDGE_KEY, 0, -2, 2);
  justSing = load(JUST_KEY, 0, 0, 1) === 1; board = null; closeCard();
  fx = "plain"; shape = ""; wordsFor = ""; heardKey = "-"; clock.reset(); lastSung = Date.now(); micFailed = false; pausing = false;
  const room = $<HTMLElement>(".sy");
  room.hidden = false;
  host.setInert(true);
  fit(); paintDoor(); paintFx(); paintMine(); paintTakes(); paintRec(); syngeNow(); status(); tell();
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
  timers = [window.setInterval(() => void hearTick(), 1000), window.setInterval(guard, 33), window.setInterval(() => { levels(); watchRec(); setFace(); watchEnd(); }, 250), window.setInterval(retry, MIC_RETRY_MS)];
  raf = requestAnimationFrame(frame);
}

export function closeSynge(quiet = false): void {
  if (concertLent) { const c = concert, v = visit; endConcert(); c?.leave(); setTimeout(() => { if (v === visit) void ctx?.suspend(); }, 3000); }
  else if (!open) return;
  else closeSyngeRoom();
  host.setInert(false);
  if (!quiet) host.backToWall();
}
function closeSyngeRoom(): void {
  if (rec) void stopRec();
  stopTake();
  closeToner();
  open = false; visit++;
  board = null; closeCard();
  feed?.close(); feed = null;
  timers.forEach(clearInterval); timers = [];
  cancelAnimationFrame(raf);
  for (const m of [...mics]) drop(m);
  // Nothing runs on behind her wall: the sound sleeps once the last echo has gone.
  const c = ctx, v = visit;
  setTimeout(() => { if (v === visit && !concertLent) void c?.suspend(); }, 3000);
  $<HTMLElement>(".sy").hidden = true;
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
  const on = host.now();
  if (isSong(on)) kept = on;
  // A station or a story is on now: the song before it is not what Space should play.
  else if (on.state !== "idle") kept = null;
  if (concertLent) levels();   // the volume may have moved, on her wall or on a phone
  if (!open) return;
  setFace();
  const np = song(), key = np.state === "idle" ? "" : host.songKey(np);
  // The speaker let go of the song: it stands where it was, and so do its words.
  if (on.state === "idle" && kept && clock.playing) clock.hear(clock.at(Date.now()), Date.now(), false);
  if (key !== heardKey) {
    endOf(true);
    heardKey = key; clock.reset(); shape = ""; readBy = 0; readAt = 0;
    void hear();
    $("[data-sy-title]").textContent = np.state === "idle" ? "" : np.title;
    $("[data-sy-sub]").textContent = np.state === "idle" ? "" : np.sub;
    const c = $<HTMLElement>("[data-sy-cover]");
    c.innerHTML = np.cover ? `<img src="${esc(np.cover.lg)}" alt="">` : I.mic;
    const img = c.querySelector("img");
    if (img) img.onload = () => paint(img);
  }
  const paused = np.state !== "playing";
  $<HTMLElement>(".sy").toggleAttribute("data-song", np.state !== "idle");
  // Nothing to start or stop, so no buttons for it.
  $<HTMLElement>("[data-sy-play]").hidden = $<HTMLElement>(".sy-bar").hidden = np.state === "idle";
  $("[data-sy-pause]").innerHTML = `${paused ? I.play : I.pause}<span>${paused ? "Spill" : "Pause"}</span><kbd>Mellomrom</kbd>`;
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
  coming(null);
  if (plain) { read.innerHTML = l.data!.lines.map((x) => `<p>${esc(x.text) || "&nbsp;"}</p>`).join(""); read.scrollTop = 0; readBy = 0; readAt = 0; }
  setLamps(np, l.data);
  if (!plain && !l.data) say(l.loading ? "Henter sangteksten …" : np.state === "idle" ? "" : "Denne sangen har ingen tekst her. Syng i vei likevel!");
}
function say(text: string): void {
  const now = $<HTMLElement>("[data-sy-now]");
  now.textContent = text; now.className = "sy-now sy-now--say";
  $("[data-sy-next]").textContent = ""; $("[data-sy-after]").textContent = "";
  count(0);
}
/** The line over the words: how long until she sings, or that the song stands still and what starts it. */
function coming(c: { text: string; left: number | null } | null): void {
  const el = $<HTMLElement>("[data-sy-coming]");
  if (el.hidden !== !c) el.hidden = !c;
  if (!c) return;
  const words = el.querySelector("span")!, bar = el.querySelector("i")!;
  if (words.textContent !== c.text) words.textContent = c.text;
  bar.hidden = c.left === null;
  if (c.left !== null) bar.querySelector("b")!.style.transform = `scaleX(${c.left.toFixed(4)})`;
}
const count = (n: number) => $("[data-sy-count]").querySelectorAll("i").forEach((d, k) => d.toggleAttribute("data-on", k < n));

function status(): void {
  const el = $("[data-sy-status]");
  el.textContent = saving ? "Lagrer opptaket …" : mics.length > 1 ? "To mikrofoner er klare" : mics.length ? "Mikrofonen er klar"
    : !found.length ? "Sett i mikrofonen" : micFailed ? "Mikrofonen virker ikke. Hent en voksen." : "Kobler til mikrofonen …";
}

function frame(): void {
  raf = requestAnimationFrame(frame);
  if (tonerOpen()) return;
  const np = song();
  const e = clock.at(Date.now());
  $<HTMLElement>("[data-sy-bar]").style.transform = `scaleX(${np.duration ? Math.min(1, e / np.duration) : 0})`;
  const data = np.state === "idle" ? null : host.words(np).data;
  const still = np.state === "paused" ? { text: "Pause. Trykk mellomrom, så spiller den.", left: null } : null;
  if (data && !data.synced) {
    // The whole text drifts with the song; the arrows, the trackpad and a finger move it from there.
    const el = $<HTMLElement>("[data-sy-read]"), room = el.scrollHeight - el.clientHeight;
    const drift = readPlace(e, np.duration) * room;
    readBy = Math.max(-drift, Math.min(room - drift, readBy));
    const to = drift + readBy;
    readAt = rm() || Math.abs(to - readAt) < 0.5 ? to : readAt + (to - readAt) * 0.15;
    el.scrollTop = readAt;
  }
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
    if (board) paintLamps(e - nudge);
    count(still ? 0 : l.count);
    coming(still ?? comingUp(l));
  }
  if (!data) coming(still);
  // Her voice, a line for each microphone, pouring out of the singer's mouth: high when she sings
  // high, thick when she is loud. Over the words it runs back to the left, along the bottom; alone
  // it runs out from the middle, the second microphone's the other way.
  const cv = $<HTMLCanvasElement>("[data-sy-canvas]"), g = cv.getContext("2d")!, css = getComputedStyle(cv);
  const big = face === "voices", low = 276 * (1 - (GROWN[fx] ?? 1)), tall = big ? 300 : cv.height - 30;
  // A mouse's mouth is lower than a giant's: they stand on the same floor.
  const from = big ? { x: VOICES_MOUTH.x, y: VOICES_MOUTH.y + low } : { x: WORDS_MOUTH.x, y: WORDS_MOUTH.y + low * SMALL };
  g.clearRect(0, 0, cv.width, cv.height);
  g.lineCap = "round";
  let loud = 0, sings = false;
  mics.forEach((m, k) => {
    const v = m.voice;
    if (v.open) { lastSung = Date.now(); sings = true; if (rec) rec.use.set(fx, (rec.use.get(fx) ?? 0) + 1); }
    loud = Math.max(loud, v.open ? v.level : 0);
    m.line.push({ lv: v.open ? v.level : 0, y: v.open && v.hz ? pitchHeight(v.hz) : null });
    if (m.line.length > 260) m.line.shift();
    g.strokeStyle = k ? css.outlineColor : css.color;
    const way = big && k === 0 ? 1 : -1, room = way > 0 ? cv.width - from.x : from.x, n = m.line.length;
    const mid = big ? from.y : cv.height * (0.6 + k * 0.15);
    let y = mid, px = -1, py = 0;
    m.line.forEach((s, i) => {
      if (s.y !== null) y += (mid + (0.5 - s.y) * tall - y) * 0.3;
      const age = n - 1 - i, x = from.x + way * age * (room / 260), near = Math.min(1, age / 26), at = from.y + (y - from.y) * near;
      if (px >= 0) { g.lineWidth = (2 + s.lv * 16) * (big ? 1.5 : 1); g.globalAlpha = (0.25 + s.lv * 0.75) * (i / n); g.beginPath(); g.moveTo(px, py); g.lineTo(x, at); g.stroke(); }
      px = x; py = at;
    });
    g.globalAlpha = 1;
  });
  sing(loud, sings);
}
/** Where the singer's mouth is on the canvas, in each face (synge.css places both). */
const VOICES_MOUTH = { x: 413, y: 225 }, WORDS_MOUTH = { x: 1132, y: 68 }, SMALL = 190 / 600;
/** The two that are another size (synge.css, .sy-singer). */
const GROWN: Partial<Record<EffectId, number>> = { mus: 0.74, kjempe: 1.1 };
let mouth = -1;
/** The singer sings with her: the mouth as wide as she is loud, the arms out; listening when it is her turn. */
function sing(loud: number, sings: boolean): void {
  const el = $<HTMLElement>("[data-sy-stand]"), o = Math.round(loud * 40) / 40;
  if (o !== mouth) { mouth = o; el.style.setProperty("--open", String(o)); }
  if (el.hasAttribute("data-sing") !== sings) el.toggleAttribute("data-sing", sings);
  const listens = face === "voices" && !sings && mics.length > 0;
  if (el.hasAttribute("data-listen") !== listens) el.toggleAttribute("data-listen", listens);
}

// ── her voice ─────────────────────────────────────────────────────────
/** She is this one from now on. Without a song it answers at once: it says her last sentence. */
function setFx(id: EffectId): void {
  if (fx !== id) { fx = id; for (const m of mics) m.voice.setEffect(fx); paintFx(); }
  talk();
}
function stepFx(by: 1 | -1): void {
  const all: EffectId[] = ["plain", ...EFFECTS];
  setFx(all[(all.indexOf(fx) + by + all.length) % all.length]);
}
function paintFx(): void {
  root.querySelectorAll<HTMLElement>("[data-sy-fx]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.syFx === fx)));
  $<HTMLElement>(".sy").dataset.fx = fx;
}
/** The microphone her last sentence came in by; before there is one, the first. */
const talker = () => mics.find((m) => m.id === spokeTo) ?? mics[0];
/**
 * Her last sentence in the voice she has (a babble while she has said nothing): never over a song,
 * nor over one of her recordings. A new one cuts the one that speaks.
 */
function talk(how: Say = {}): void {
  if (host.now().state === "playing" || playing) return;
  asked = true; setFace();
  const m = talker();
  if (!m) return;
  lastSung = Date.now();
  talkUntil = Date.now() + m.voice.say(fx, how) * 1000 + 300;
  if (rm()) return;
  $("[data-sy-singer]").animate([{ scale: "1.12 .9" }, { scale: ".96 1.06", offset: 0.45 }, { scale: "1" }], { duration: 380, easing: "cubic-bezier(.16,1,.3,1)" });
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
  const np = song(), key = playingKey(), cover = np.cover?.sm && np.cover.sm.length <= 500 && np.cover.sm.startsWith("/") ? np.cover.sm : null;
  rec = { chunks: [], from: performance.now(), key, title: key ? np.title.slice(0, 120) : "Opptak", cover: key ? cover : null, use: new Map() };
  paintRec();
}
/** The song a recording belongs to: the one that plays. With the music off or paused it is her voice alone. */
const playingKey = () => (host.now().state === "playing" ? heardKey : "");
/**
 * It ends by itself at 90 s, when the song changes, when the music stops under her, and half a
 * second before the song ends, while the tape still holds this song (syngeLogic.ts songEnding).
 */
function watchRec(): void {
  if (!rec) return;
  const s = (performance.now() - rec.from) / 1000, np = host.now();
  const ending = !!rec.key && clock.playing && songEnding(clock.at(Date.now()), np.duration);
  if (s >= TAKE_MAX_S || ending || (s > 1 && rec.key !== playingKey())) void stopRec();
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
  const old = !!playing;
  stopTake();
  // Music Assistant has let go of the song she paused (or it is over): it starts again, from the top.
  if (host.now().state === "idle") {
    if (!kept || old) return;
    if (rec) void stopRec();
    clock.reset(); shape = ""; readBy = 0; relight();
    host.playAgain(kept);
    return;
  }
  if (!rec) { if (!pausing) host.togglePause(); return; }
  pausing = true;
  void stopRec(() => { pausing = false; host.togglePause(); });
}

async function fromTop(): Promise<void> {
  if (rec) await stopRec();
  stopTake();
  if (host.now().state === "idle") { pause(); return; }
  readBy = 0;
  if (await api.syngeRestart()) { clock.reset(); clock.hear(0, Date.now(), host.now().state === "playing"); shape = ""; relight(); }
}

// ── the lamps (syngeLys.ts) ───────────────────────────────────────────
/** The song's lamps, when its words are here and follow the music. The same song keeps those it has. */
function setLamps(np: NowPlaying, data: api.Lyrics | null): void {
  const can = lampsOn && !!data?.synced && np.state !== "idle", b = $<HTMLElement>("[data-sy-just]");
  b.hidden = !can;
  b.innerHTML = justSing ? `Tenn lampene<kbd>L</kbd>` : `Bare syng<kbd>L</kbd>`;
  if (!can || justSing) board = null;
  else if (board?.key !== heardKey) {
    const made = new Board(data!.lines);
    board = made.lamps.length ? { b: made, key: heardKey, np, ending: false, two: false, painted: [], at: "" } : null;
  }
  // The feed is open only while there are lamps to judge.
  if (board) feed ??= recordFeed(); else { feed?.close(); feed = null; }
  const el = $<HTMLElement>("[data-sy-lamps]");
  el.hidden = !board;
  $<HTMLElement>(".sy").toggleAttribute("data-lamps", !!board);
  if (board) { board.painted = []; board.at = ""; el.innerHTML = lampsHtml(board.b); }
}
const paintDoor = (): void => { $<HTMLElement>("[data-sy-toner]").hidden = !tonesOn; $<HTMLElement>("[data-sy-refreng]").hidden = !refrengOn; };
function endConcert(): void { concert = null; concertLent = false; document.querySelector(".sy-sang-rot")?.remove(); }
/** "Sangstjerner": the room closes under it, for there is one microphone, and opens again when it is over. */
async function toConcert(): Promise<void> {
  if (!refrengOn || rec || saving || !found.length) return;
  const mic = found[0].deviceId;
  const c = await sound();
  if (!open) return;
  levels();
  concertLent = true;
  closeSyngeRoom();
  const v = visit, over = () => { if (v !== visit || !concertLent) return; endConcert(); host.setInert(false); openSynge(); };
  const rot = document.createElement("div");
  rot.className = "sy-sang-rot";
  // In the wall, not on the body: the wall is a layer of its own, and the way back in it must lie over the game.
  (document.getElementById("vg") ?? document.body).append(rot);
  host.setInert(true);
  try {
    const { startSang } = await import("../studio/games/sang/sang.ts");
    const state = () => host.now().state;
    const run = await startSang({
      ctx: c, out: shows, voiceLevel: () => stemme * stemme * 4, reads: true, sang: () => { lastSung = Date.now(); }, root: rot, ownWay: true, duet: false, devices: { pads: false, keys: false, mic: true },
      record: { uri: null, cover: null, playing: false }, hold: { start() { /* the record plays on */ }, stop() { /* the same */ } },
      mic: () => navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: mic }, echoCancellation: true, noiseSuppression: false, autoGainControl: false } }),
      speaker: {
        play: (uri, n, s) => host.playAgain({ ...api.IDLE, uri, track: n, title: s?.title ?? "", song: s?.track ?? undefined, cover: s?.cover ? { sm: s.cover, lg: s.cover } : null }),
        pause: () => { if (state() === "playing") host.togglePause(); },
        resume: () => { if (state() !== "playing") host.togglePause(); },
        level: () => host.level().level, volume: (by) => host.volume(by),
      },
      ended: over,
    }, null, () => v !== visit || !concertLent);
    if (run) concert = run; else over();
  } catch (e) { console.info(`[synge] Sangstjerner: ${(e as Error).message}`); over(); }
}
/** Its keys: the arrows between the covers, Enter one of them or a clap, Esc one step back. */
function concertKey(e: KeyboardEvent, k: string): void {
  const run = concert;
  lastSung = Date.now();
  if (k === "+" || k === "=" || k === "AudioVolumeUp" || k === "-" || k === "_" || k === "AudioVolumeDown") { e.preventDefault(); host.volume(k === "+" || k === "=" || k === "AudioVolumeUp" ? 1 : -1); levels(); return; }
  if (k === "Tab") return;
  e.preventDefault();
  if (!run || e.repeat) return;
  if (k === "Escape" || k === "Backspace" || k === "h") { if (!run.back?.()) run.leave(); }
  else if (k === "Enter") run.enter?.();
  else if (k.startsWith("Arrow")) {
    const lit = document.activeElement instanceof HTMLElement && document.activeElement.closest(".sy-sang-rot") ? document.activeElement : null, to = run.arrow?.(DIR_OF[k]!, lit);
    if (to) { to.focus({ preventScroll: true }); return; }
    // The nearest one that way: the covers lie in two rows.
    const all = Array.from(document.querySelectorAll<HTMLElement>(".sy-sang-rot .shelf:not([hidden]) button")), from = all.find((b) => b === document.activeElement) ?? all.find((b) => b.hasAttribute("data-first"));
    if (!from) return;
    const mid = (b: HTMLElement) => { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, at = mid(from), flat = k === "ArrowLeft" || k === "ArrowRight", way = k === "ArrowRight" || k === "ArrowDown" ? 1 : -1;
    const near = all.map((b) => { const m = mid(b), on = (flat ? m.x - at.x : m.y - at.y) * way; return { b, on, d: on + 3 * Math.abs(flat ? m.y - at.y : m.x - at.x) }; }).filter((x) => x.on > 20).sort((x, y) => x.d - y.d)[0];
    (near?.b ?? from).focus();
  } else run.key?.(k);
}
/** The tunes: the record waits, a recording ends, and no creature talks. */
function toTunes(): void {
  if (!tonesOn || rec || saving) return;
  stopTake(); closeCard();
  for (const m of mics) m.voice.hush();
  talkUntil = 0;
  if (host.now().state === "playing") host.togglePause();
  openToner();
}
/** The song starts again, and its lamps with it. */
function relight(): void {
  closeCard();
  if (!board) return;
  board = null; wordsFor = ""; syngeNow();
}
/** One string: a wire that sags a little, and what hangs on it. A gold one is a star, so its shape says it too. */
function lampsHtml(b: Board): string {
  const n = b.lamps.length, size = Math.min(34, Math.max(20, 1207 / n - 8));
  const y = (i: number) => 10 + 14 * Math.sin(Math.PI * (n === 1 ? 0.5 : i / (n - 1)));
  const x = (i: number) => (n === 1 ? 50 : 1.6 + 96.8 * i / (n - 1));
  const wires = b.lamps.slice(1).map((_, i) => `<line data-w="${i}" x1="${x(i)}%" y1="${y(i)}" x2="${x(i + 1)}%" y2="${y(i + 1)}"/>`).join("");
  return `<svg>${wires}</svg>` + b.lamps.map((l, i) => `<i data-l="${i}"${l.gold ? " data-gold" : ""} style="left:${x(i).toFixed(2)}%;top:${y(i).toFixed(1)}px;width:${size.toFixed(0)}px;height:${size.toFixed(0)}px"><b></b></i>`).join("");
}
/** Only what changed is touched: a lamp's height moves in twentieths. */
function paintLamps(e: number): void {
  const s = board!, el = $<HTMLElement>("[data-sy-lamps]"), { i, on } = lampAt(s.b.lamps, e);
  const hears = mics.some((m) => m.voice.open && m.room.open), at = `${i}|${on}|${hears}`;
  if (at !== s.at) {
    s.at = at;
    el.querySelectorAll<HTMLElement>("[data-now]").forEach((x) => { x.removeAttribute("data-now"); x.removeAttribute("data-hears"); });
    const now = el.querySelector<HTMLElement>(`[data-l="${i}"]`);
    now?.setAttribute("data-now", on ? "sing" : "soon");
    now?.toggleAttribute("data-hears", hears);
  }
  s.b.lamps.forEach((_, k) => paintLamp(el, s.b, k, s.painted));
}
function paintLamp(el: HTMLElement, b: Board, k: number, was: string[]): void {
  const f = Math.round(b.fill(k) * 20) / 20, whose = b.whose(k), wire = b.wire(k), key = `${f}${whose}${wire}`;
  if (was[k] === key) return;
  was[k] = key;
  const l = el.querySelector<HTMLElement>(`[data-l="${k}"]`)!;
  l.dataset.who = whose;
  l.toggleAttribute("data-lit", f >= 1);
  l.querySelector<HTMLElement>("b")!.style.clipPath = f >= 1 ? "none" : `inset(${((1 - f) * 100).toFixed(0)}% 0 0 0)`;
  el.querySelector(`[data-w="${k}"]`)?.toggleAttribute("data-lit", wire);
}
/** Thirty times a second (guard): who sings now, and what it does to the lamp of this line. */
function lampsHear(now: number, dt: number, talking: boolean): void {
  if (!board || !dt) return;
  const plays = host.now().state === "playing" && clock.playing, record = plays ? feed?.level() ?? null : null;
  // The music began, stopped, or is louder now: what the microphones made of it before says nothing (roomLevel.ts).
  const sounds = `${plays}|${heardKey}|${host.level().level}`;
  if (sounds !== soundsAs) { soundsAs = sounds; for (const m of mics) m.room.forget(); }
  const heard = mics.map((m) => {
    const room = m.room.hear(m.voice.rms, dt, record, plays);
    return { sings: room && m.voice.open && !m.held && now - m.tripped > 700, rms: m.voice.rms, hz: m.voice.hz };
  });
  if (!plays || talking || playing) return;
  if (heard.length > 1 && heard[1].sings) board.two = true;
  const lit = board.b.hear(clock.at(Date.now()) - nudge, dt, heard);
  if (lit < 0 || rm()) return;
  $(`[data-l="${lit}"]`).animate([{ scale: "1" }, { scale: board.b.lamps[lit].gold ? "1.9" : "1.45", offset: 0.35 }, { scale: "1" }], { duration: board.b.lamps[lit].gold ? 620 : 380, easing: "cubic-bezier(.16,1,.3,1)" });
}
/** The end of a song: near enough to it, and then it is over or another one is on. */
const NEAR_S = 2.5;
function watchEnd(): void {
  const c = $<HTMLElement>("[data-sy-card]");
  if (!c.hidden) {
    // It goes by itself when she is needed at the next song, or after a while.
    const np = host.now(), data = np.state === "playing" ? host.words(np).data : null;
    const v = data?.synced ? lineView(data.lines, clock.at(Date.now()) - nudge) : null;
    if ((v && v.wait < 4 && clock.at(Date.now()) > 1) || Date.now() - cardAt > (np.state === "playing" ? 20_000 : 90_000)) closeCard();
    return;
  }
  const d = board?.np.duration;
  if (!board || !d) return;
  if (clock.playing && clock.at(Date.now()) >= d - NEAR_S) board.ending = true;
  if (board.ending && host.now().state === "idle") endOf(false);
}
/** The lamps' song is over. Sung to its end, it gets its card; left before that, nothing is said. */
function endOf(next: boolean): void {
  const s = board;
  if (!s) return;
  if (s.ending) { s.ending = false; showCard(s, next); }
  if (next) board = null;
}
function showCard(s: NonNullable<typeof board>, next: boolean): void {
  const t = told(s.b, s.two ? 2 : 1);
  if (!t) return;
  const c = $<HTMLElement>("[data-sy-card]");
  c.innerHTML = `<h2>${esc(t.head)}</h2><div class="sy-lamps">${lampsHtml(s.b)}</div><p>${t.more.map(esc).join(" ") || "&nbsp;"}</p>
    <div class="sy-card__go"><button type="button" data-sy="next" data-first>${next ? "Neste sang" : "Velg ny sang"}</button><button type="button" data-sy="again">Syng den igjen</button></div>`;
  const row = c.querySelector<HTMLElement>(".sy-lamps")!;
  s.b.lamps.forEach((_, k) => paintLamp(row, s.b, k, []));
  c.hidden = false; cardAt = Date.now();
  again = s.np; hasNext = next;
  if (!rm()) c.animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
  c.querySelector<HTMLElement>("[data-first]")!.focus({ preventScroll: true });
}
let again: NowPlaying | null = null, hasNext = false;
function closeCard(): void {
  const c = $<HTMLElement>("[data-sy-card]");
  if (c.hidden) return;
  const had = c.contains(document.activeElement);
  c.hidden = true; c.innerHTML = "";
  if (had && open) $<HTMLElement>('[data-sy="rec"]').focus({ preventScroll: true });
}
/** "Neste": the song that has begun, from its start when she has read for a while; with none, her wall to choose from. */
function goNext(): void {
  const on = hasNext && host.now().state !== "idle";
  closeCard();
  if (!on) { closeSynge(); return; }
  if (clock.at(Date.now()) > 6) void fromTop();
}
function singAgain(): void {
  const np = again;
  closeCard();
  if (!np) return;
  stopTake();
  clock.reset(); board = null; wordsFor = ""; shape = "";
  kept = np;
  host.playAgain(np);
}
function setJust(): void {
  if (!lampsOn) return;
  justSing = !justSing;
  store(JUST_KEY, justSing ? 1 : 0);
  wordsFor = ""; syngeNow();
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
  else if (what === "own") setFx("plain");
  else if (what === "just") setJust();
  else if (what === "toner") toTunes();
  else if (what === "refreng") void toConcert();
  else if (what === "next") goNext();
  else if (what === "again") singAgain();
  else if (what === "back") talk({ back: true });
  else if (what === "slow") talk({ rate: SLOW });
}

const KEYS: Record<string, string> = { l: "just", t: "toner", c: "refreng", r: "rec", m: "own", b: "back", s: "slow", f: "top", Escape: "home", h: "home", Backspace: "home", ",": "earlier", ".": "later", ArrowUp: "up", ArrowDown: "down" };
/** Every key while the room is up. Tab and Enter are the browser's: they walk and press the buttons. */
export function syngeKey(e: KeyboardEvent): void {
  if (concertLent && !e.ctrlKey && !e.metaKey && !e.altKey) return concertKey(e, e.key.length === 1 ? e.key.toLowerCase() : e.key);
  if (e.ctrlKey || e.metaKey || e.altKey || e.key === "Tab" || e.key === "Enter") return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  // The tunes have their own keys; only the speaker's volume is the same in here.
  if (tonerOpen() && !["+", "=", "-", "_", "AudioVolumeUp", "AudioVolumeDown"].includes(k)) { e.preventDefault(); tonerKey(k); return; }
  // The card after a song: the arrows go between its two buttons, Esc puts it away, and that is one step.
  const card = $<HTMLElement>("[data-sy-card]");
  if (!card.hidden) {
    if (k === "Escape" || k === "Backspace") { e.preventDefault(); closeCard(); return; }
    if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); card.querySelector<HTMLElement>(`[data-sy="${k === "ArrowLeft" ? "next" : "again"}"]`)!.focus(); return; }
  }
  // The whole text is up to read: the arrows move it.
  if ((k === "ArrowUp" || k === "ArrowDown") && !$<HTMLElement>("[data-sy-read]").hidden) { e.preventDefault(); readBy += k === "ArrowDown" ? 140 : -140; return; }
  if (k === "+" || k === "=" || k === "AudioVolumeUp") { e.preventDefault(); host.volume(1); levels(); return; }
  if (k === "-" || k === "_" || k === "AudioVolumeDown") { e.preventDefault(); host.volume(-1); levels(); return; }
  if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); stepFx(k === "ArrowRight" ? 1 : -1); return; }
  if (/^[0-9]$/.test(k)) { e.preventDefault(); setFx(EFFECTS[(Number(k) + 9) % 10]); return; }
  if (KEYS[k]) { e.preventDefault(); act(KEYS[k]); }
}
