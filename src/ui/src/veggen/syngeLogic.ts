/**
 * Synge's rules (synge.ts), pure, so syngeLogic.test.ts drives them under node: which words show,
 * the count-in, where the song is, which microphones sing, what a howl looks like, and how a
 * recording is put together.
 */
import type { InputDevice } from "../studio/mic.ts";

// ── the words ─────────────────────────────────────────────────────────
export interface Line { t: number | null; text: string }
export interface LineView {
  /** The big line: the one being sung, or in a pause the one that is coming. */
  now: string;
  /** Under it, smaller. */
  next: string;
  after: string;
  /** Nobody sings now: `now` is the line to get ready for. */
  resting: boolean;
  /** 3, 2, 1: dots counting her in. 0: none. */
  count: number;
  /** Seconds until the coming line, in a rest; 0 while a line is sung, or when none is coming. */
  wait: number;
  /** How long that rest is in all, so a bar can empty over it. 0 when `wait` is. */
  rest: number;
  /** Which line `now` is, so the page redraws only on a change. */
  at: number;
}

/** A line with no words after it for this long has been sung out, and the pause begins. */
const PAUSE_S = 6;
/** How long singing a line takes at most, by its words: the timing says when a line starts, never when it ends. */
export const sungOut = (text: string) => Math.max(3, text.split(/\s+/).length * 0.7 + 1.5);

/**
 * What to show at `e` seconds. Only the line's own start time is known (LRC), so no word is ever
 * lit on a guess. An empty line in the text is a pause; so is a long wait after a line.
 */
export function lineView(lines: readonly Line[], e: number): LineView {
  const sung = lines.map((l, i) => ({ t: l.t ?? 0, text: l.text.trim(), i })).filter((l) => l.text);
  const none: LineView = { now: "", next: "", after: "", resting: true, count: 0, wait: 0, rest: 0, at: -1 };
  if (!sung.length) return none;
  let k = -1;
  for (let i = 0; i < sung.length && sung[i].t <= e; i++) k = i;
  const coming = sung[k + 1];
  let resting = k < 0;
  /** When this rest began: the top of the song, the empty line, or when the last line was sung out. */
  let since = 0;
  if (k >= 0) {
    const cur = sung[k];
    const blank = lines.slice(cur.i + 1, coming ? coming.i : undefined).find((l) => !l.text.trim() && l.t !== null && l.t <= e);
    const wait = (coming?.t ?? Infinity) - cur.t;
    resting = !!blank || (wait > sungOut(cur.text) + PAUSE_S && e > cur.t + sungOut(cur.text));
    since = blank ? blank.t! : cur.t + sungOut(cur.text);
  }
  if (resting && !coming) return none;
  const at = resting ? k + 1 : k;
  const left = coming ? coming.t - e : Infinity;
  return {
    now: sung[at].text, next: sung[at + 1]?.text ?? "", after: sung[at + 2]?.text ?? "",
    resting, count: resting && left <= 3 ? Math.max(1, Math.ceil(left)) : 0,
    wait: resting ? left : 0, rest: resting ? Math.max(left, coming!.t - since) : 0, at,
  };
}

/** A rest shorter than this is only the dots: a bar that comes and goes in a breath says nothing. */
export const COMING_S = 6;
/**
 * The words are on their way: what the line over them says through a long intro or a long solo,
 * and how much of the bar is left (1 to 0). null in a short rest, where the three dots are enough.
 */
export function comingUp(v: Pick<LineView, "resting" | "wait" | "rest">): { text: string; left: number } | null {
  if (!v.resting || v.rest < COMING_S || v.wait <= 3) return null;
  return { text: `Du synger om ${Math.ceil(v.wait)}`, left: Math.min(1, v.wait / v.rest) };
}

/**
 * How far down a text without timing should be, 0..1, `e` seconds into the song. Nobody knows
 * where a line is sung, so the text only drifts with the song: still through a short intro, at
 * the end a little before the record is. The arrows move it from there (synge.ts).
 */
export function readPlace(e: number, duration: number | null): number {
  if (!duration || duration <= 0) return 0;
  const from = Math.min(12, duration * 0.08), to = duration * 0.92;
  return Math.max(0, Math.min(1, (e - from) / Math.max(1, to - from)));
}

/** A microphone's sound card is not ready the moment the browser says a device came: look again at these (ms). */
export const LOOK_AGAIN_MS = [1500, 4000, 10_000] as const;

// ── the room's two faces ──────────────────────────────────────────────
/** A song paused this long gives the screen to the voices; one that ended, or a gap between two songs, this long. */
export const PAUSED_S = 10, GAP_S = 2.5;
export type Face = "words" | "voices";
/**
 * Who owns the screen. While a song plays, the words. Without one the voices: she says something,
 * presses a creature, and it says it (karaoke review, 2026-12-24). `kept`: a song stands paused, or
 * is over. `asked`: she pressed a voice since it stopped, so she is playing with them already.
 */
export function faceFor(s: { state: "playing" | "paused" | "idle"; kept: boolean; stillS: number; asked: boolean }): Face {
  if (s.state === "playing") return "words";
  if (s.asked || (s.state === "idle" && !s.kept)) return "voices";
  return s.stillS >= (s.state === "idle" ? GAP_S : PAUSED_S) ? "voices" : "words";
}

/**
 * Space in here, by the owner's rule for every view: it pauses what plays and plays on what is
 * paused. Only with no song at all does it say her last sentence once more.
 */
export function spaceHere(s: { state: "playing" | "paused" | "idle"; kept: boolean; take: boolean }): "stop" | "pause" | "resume" | "say" {
  if (s.take) return "stop";
  if (s.state === "playing") return "pause";
  return s.state === "paused" || s.kept ? "resume" : "say";
}

// ── where the song is ─────────────────────────────────────────────────
/**
 * The song's position between the server's answers. Each answer is a little early or late (the
 * network, MA's own clock), so the middle of the last five is used and the words do not twitch;
 * a real jump (from the top, a new song, a pause) is followed at once.
 */
export class SongClock {
  #offs: number[] = [];
  #playing = false;
  #still = 0;
  reset(): void { this.#offs = []; this.#playing = false; this.#still = 0; }
  /** The server said `elapsed`, true at `at` (ms, the page's clock). */
  hear(elapsed: number, at: number, playing: boolean): void {
    const off = elapsed - at / 1000;
    if (!playing || !this.#playing || Math.abs(off - this.#off()) > 1.2) this.#offs = [];
    this.#playing = playing; this.#still = elapsed;
    this.#offs.push(off);
    if (this.#offs.length > 5) this.#offs.shift();
  }
  get playing(): boolean { return this.#playing; }
  at(now: number): number { return this.#playing ? Math.max(0, now / 1000 + this.#off()) : this.#still; }
  #off(): number { const s = [...this.#offs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; }
}

// ── the microphones ───────────────────────────────────────────────────
/** The last two are the FM-1 synth, a sound card too, by the two names it goes under (docs/research/26-fm1-synth.md §4). */
const INTERNAL = /built-?in|internal|innebygd|intern\b|hda intel|\bpch\b|monitor of|webcam|camera|kamera|\bfm-?1\b|composite device/i;
export const MICS_MAX = 2;
/** The microphones plugged in, two at most: never the laptop's own, never a camera's, never her synth, never one without a name. */
export function pickMics(list: readonly InputDevice[]): InputDevice[] {
  return list.filter((d) => d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications" && d.label && !INTERNAL.test(d.label)).slice(0, MICS_MAX);
}

/**
 * The bin of a howl in one spectrum (dB per bin), or -1. Feedback is close to a pure tone: one
 * peak far above everything else. A sung note has overtones nearly as loud as itself, so it is
 * not mistaken for one. Synge turns the voice down when the same bin howls for HOWL_MS.
 */
export function howlBin(db: Float32Array, over = 24, loud = -38): number {
  let top = 0;
  for (let i = 4; i < db.length; i++) if (db[i] > db[top] || top === 0) top = i;
  if (!(db[top] > loud)) return -1;
  let second = -Infinity;
  for (let i = 4; i < db.length; i++) if (Math.abs(i - top) > 4 && db[i] > second) second = db[i];
  return db[top] - second > over ? top : -1;
}
export const HOWL_MS = 350;
/** After a howl the microphone comes back this much lower than it was, and never under the floor. */
export const HOWL_STEP = 0.75, HOWL_FLOOR = 0.3;
/**
 * A howl is forgiven: from HOWL_REST_S after the last one, the microphone creeps back up, from the
 * floor to full in HOWL_FORGIVE_S. A held "uuu" or a whistle that tripped the guard costs her half
 * a minute, not the rest of her visit. Real feedback trips it again on the way up, so it settles
 * just under where the room howls.
 */
export const HOWL_REST_S = 3, HOWL_FORGIVE_S = 30;
export const howlDown = (level: number): number => Math.max(HOWL_FLOOR, level * HOWL_STEP);
/** The microphone's level `dt` seconds on, `since` seconds after its last howl. */
export function howlForgive(level: number, since: number, dt: number): number {
  if (level >= 1 || since < HOWL_REST_S) return level;
  return Math.min(1, level + dt * (1 - HOWL_FLOOR) / HOWL_FORGIVE_S);
}

// ── a recording ───────────────────────────────────────────────────────
export const TAKE_MAX_S = 90;
export const TAKE_RATE = 24_000;
/**
 * A recording sung to the end of the song stops this long before it: once the next song is on,
 * the take would be her voice alone, with no record, no title and no cover.
 */
export const TAKE_END_S = 0.5;
/** The song is at its end, `e` seconds into `duration` (unknown: never). */
export const songEnding = (e: number, duration: number | null): boolean => !!duration && duration > TAKE_END_S && e >= duration - TAKE_END_S;

/** `x` at another rate: the average over each new sample's span, so nothing folds back as a whine. */
export function resample(x: Float32Array, from: number, to: number): Float32Array<ArrayBuffer> {
  const n = Math.floor(x.length * to / from), out = new Float32Array(n), step = from / to;
  for (let i = 0; i < n; i++) {
    const a = i * step;
    if (step <= 1) {
      const j = Math.floor(a), f = a - j;
      out[i] = x[j] + ((x[Math.min(j + 1, x.length - 1)] ?? 0) - x[j]) * f;
      continue;
    }
    const b = Math.min(x.length, Math.max(Math.floor(a) + 1, Math.floor(a + step)));
    let s = 0;
    for (let j = Math.floor(a); j < b; j++) s += x[j];
    out[i] = s / (b - Math.floor(a));
  }
  return out;
}

const rms = (x: Float32Array) => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / Math.max(1, x.length)); };

/**
 * Her voice and the record as one sound at TAKE_RATE, both ending at the moment she stopped. The
 * voice was sung to a record heard a little after the tape had it, so it is moved `late` seconds
 * earlier. The record is set to an even level under the voice. Null if she was silent.
 */
export function mixTake(voice: Float32Array, voiceRate: number, record: { mono: Float32Array; rate: number } | null, late: number): Float32Array<ArrayBuffer> | null {
  const v = resample(voice, voiceRate, TAKE_RATE);
  if (v.length < TAKE_RATE * 2 || rms(v) < 0.002) return null;
  const out = new Float32Array(v.length);
  let top = 0;
  for (const x of v) top = Math.max(top, Math.abs(x));
  const vg = Math.min(6, 0.7 / Math.max(0.01, top)), shift = record ? Math.round(late * TAKE_RATE) : 0;
  for (let i = 0; i + shift < v.length; i++) out[i] = v[i + shift] * vg;
  if (record && record.mono.length) {
    const r = resample(record.mono, record.rate, TAKE_RATE), rg = Math.min(8, 0.11 / Math.max(0.005, rms(r)));
    const n = Math.min(r.length, out.length);
    for (let i = 0; i < n; i++) out[out.length - 1 - i] += r[r.length - 1 - i] * rg;
  }
  const fade = Math.floor(0.15 * TAKE_RATE);
  for (let i = 0; i < out.length; i++) {
    const g = Math.min(1, i / fade, (out.length - 1 - i) / fade);
    out[i] = Math.tanh(out[i] * g);
  }
  return out;
}

/** "1:05" for the recording clock. */
export const takeClock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
