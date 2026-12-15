/**
 * The learning games' voice: one seam, three ways to say a word, best first.
 *
 *   1. Piper clips: the house's own voice (the one that reads her notes), made by Home Assistant
 *      and fetched once through the server's clip route (`/api/studio/word`, only the words in
 *      words.ts). They play through the studio's own audio, under its limiter and his volume,
 *      and are kept for the page's life. This is the product's voice.
 *   2. The browser's speechSynthesis, if it has a Norwegian voice: for a computer with no Home
 *      Assistant (development). It does not follow the studio's volume. Chromium on the kiosk
 *      (Linux) has usually no voice at all, and never a Norwegian one, so there this is skipped.
 *   3. Nothing to say it with: `say` returns false and the game uses sound instead (a number is
 *      that many chimes, a counted hit is its rising note, a letter is its creature's note).
 *
 * A letter's SOUND ("sss") is not a word: no speech voice can say it. When the parent has
 * recorded one in /admin, `prepareLetters` fetches it (`/api/studio/letters`, `/api/studio/letter/<L>`)
 * and it plays like a Piper clip, through the same queue, under the studio's limiter and his
 * volume; `soundOf(letter)` is its key for `say`. A letter with no recording has no sound, and
 * `say(soundOf(l))` is false (the browser's voice is never handed one).
 *
 * Every word waits its turn in speech-queue.ts. A word that never reports its end (Chrome's
 * speechSynthesis loses an `onend` now and then; a clip may fail to start) is ended by a guard
 * after its own length, so one lost word never silences the rest or holds the game.
 */
import { ctx, play, sample } from "../sound.ts";
import { SpeechQueue } from "./speech-queue.ts";

export interface SayOpts { loud?: boolean; queue?: boolean; volume?: number; /** A counted number: never cuts a word off, skips ahead to the latest. */ count?: boolean }

interface Line { text: string; o: SayOpts }

// ── 1. Piper clips ─────────────────────────────────────────────────

/** The clips, for the context they were decoded on (the studio's; a new one after the studio is turned off and on). */
let clipCtx: AudioContext | null = null;
const clips = new Map<string, AudioBuffer>();
const asked = new Set<string>();
/** The server said there is no voice (no HA, the game off): ask no more this page. */
let noClips = false;

/** Clips are decoded for one context: a new studio context starts the cache afresh. */
function fresh(): void {
  if (clipCtx !== ctx) { clipCtx = ctx; clips.clear(); asked.clear(); soundAt.clear(); }
}

/**
 * Fetch the clips for these words, a few at a time, in the order given (the first are needed
 * first). Fire and forget: a word with no clip yet is said the next way down.
 */
export function prepare(texts: readonly string[]): void {
  fresh();
  const todo = [...new Set(texts)].filter((t) => !asked.has(t));
  for (const t of todo) asked.add(t);
  const c = ctx;
  const one = async (t: string): Promise<void> => {
    if (noClips) return;
    try {
      const r = await fetch(`/api/studio/word?text=${encodeURIComponent(t)}`);
      // 404: no voice on this server, or the game is off. Not worth asking for the next 58.
      if (r.status === 404 || r.status === 400) { noClips = true; return; }
      if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("audio/")) { asked.delete(t); return; }
      const b = await c.decodeAudioData(await r.arrayBuffer());
      if (clipCtx === c) clips.set(t, b);
    } catch {
      asked.delete(t);   // a network blip: asked again next game
    }
  };
  const lanes = 3;
  for (let k = 0; k < lanes; k++) {
    void (async () => { for (let i = k; i < todo.length; i += lanes) await one(todo[i]); })();
  }
}

export const hasClip = (text: string): boolean => clipCtx === ctx && clips.has(text);

// ── 1b. letter sounds, recorded by the parent ──────────────────────

/** A key no word can be: a letter's recorded sound, in the clip cache. */
const SOUND = "\u0000lyd:";
export const soundOf = (letter: string): string => SOUND + letter;
export const hasSound = (letter: string): boolean => hasClip(soundOf(letter));
/** Which recording of each letter is decoded (its made-at time), so a re-recording is fetched again. */
const soundAt = new Map<string, string>();

/**
 * Fetch the parent's recorded letter sounds, new or re-recorded ones only, and forget deleted
 * ones. Fire and forget, like `prepare`: until a sound is here, the letter's name is said.
 */
export function prepareLetters(): void {
  fresh();
  const c = ctx;
  void (async () => {
    try {
      const r = await fetch("/api/studio/letters");
      if (!r.ok) return;   // 404: the game is off, or not his kiosk
      const list = ((await r.json()) as { letters?: { letter: string; madeAt: string }[] }).letters ?? [];
      if (clipCtx !== c) return;
      const now = new Set(list.map((l) => l.letter));
      for (const l of [...soundAt.keys()]) if (!now.has(l)) { soundAt.delete(l); clips.delete(soundOf(l)); }
      for (const { letter, madeAt } of list) {
        if (soundAt.get(letter) === madeAt) continue;
        try {
          const a = await fetch(`/api/studio/letter/${encodeURIComponent(letter)}?v=${encodeURIComponent(madeAt)}`);
          if (!a.ok) continue;
          const b = await c.decodeAudioData(await a.arrayBuffer());
          if (clipCtx !== c) return;
          clips.set(soundOf(letter), b); soundAt.set(letter, madeAt);
        } catch { /* a recording this browser cannot decode: the name is said instead */ }
      }
    } catch { /* a network blip: asked again next game */ }
  })();
}

// ── 2. the browser's voice ─────────────────────────────────────────

const synth: SpeechSynthesis | null = typeof speechSynthesis !== "undefined" ? speechSynthesis : null;
let voice: SpeechSynthesisVoice | null = null;
function pickVoice(): void {
  if (!synth) return;
  const nb = synth.getVoices().filter((v) => /^(nb|no)([-_]|$)/i.test(v.lang));
  voice = nb.find((v) => v.localService) ?? nb[0] ?? null;
}
pickVoice();
synth?.addEventListener?.("voiceschanged", pickVoice);

// ── the queue ──────────────────────────────────────────────────────

let source: AudioBufferSourceNode | null = null;

const words = new SpeechQueue<Line>({
  speak({ text, o }, token) {
    let done = false;
    const end = () => { if (!done) { done = true; clearTimeout(guard); words.ended(token); } };
    const buf = hasClip(text) ? clips.get(text)! : null;
    const guard = setTimeout(end, buf ? buf.duration * 1000 + 400 : 1500 + text.length * 160);
    const gain = o.volume ?? (o.loud ? 1 : 0.8);
    if (buf) {
      const s = play(buf, { gain: gain * 1.2 });
      s.onended = end;
      source = s;
      return;
    }
    if (synth && voice) {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice; u.lang = voice.lang;
      u.pitch = 1.25;                       // a lighter voice than adult speech (research 17 §3)
      u.rate = o.loud ? 0.85 : 1;
      u.volume = gain;
      u.onend = end; u.onerror = end;
      synth.speak(u);
      return;
    }
    end();
  },
  cancel() {
    try { source?.stop(); } catch { /* already */ }
    source = null;
    synth?.cancel();
  },
});

/** Can this word be said now, one way or the other? */
export const canSay = (text: string): boolean => hasClip(text) || (!text.startsWith(SOUND) && synth !== null && voice !== null);

/** Say it (by default now, cutting off what was being said). False if there is nothing to say it with. */
export function say(text: string, o: SayOpts = {}): boolean {
  if (!canSay(text)) return false;
  words.say({ text, o }, o.count ? "count" : o.queue ? "queue" : "now");
  return true;
}

/** Stop talking: the game is over, or its goodbye has begun. */
export function hush(): void { words.hush(); }

/** For the parent's console: which voice the game has. */
export function voiceNote(): string {
  const sounds = clipCtx === ctx ? soundAt.size : 0, words = clipCtx === ctx ? clips.size - sounds : 0;
  const rec = sounds ? `, ${sounds} recorded letter sound${sounds === 1 ? "" : "s"}` : "";
  if (words) return `Piper clips (${words})${rec}`;
  if (voice) return `browser voice ${voice.name} (${voice.lang})${rec}`;
  if (sounds) return `no voice for names: chimes and notes${rec}`;
  return noClips ? "no voice (the server has none): chimes and notes" : "no voice yet: chimes and notes until the clips arrive";
}

/** No voice: a number is announced as that many chimes, quick and even. */
export function chimes(n: number, when: number, gap: number): void {
  void sample("drums/triangle.flac").then((b) => { for (let k = 0; k < n; k++) play(b, { when: when + k * gap, gain: 0.5, rate: 1 + k * 0.02 }); });
}
