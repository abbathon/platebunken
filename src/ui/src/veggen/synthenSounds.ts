/**
 * Synthen's eight sounds (synthen.ts): what plays when she presses a key.
 *
 * Four are recordings the studio already ships (CC0, /studio/samples/CREDITS.md), four are made in the
 * page (studio/fm.ts); nothing is downloaded from anywhere else. Each stands in a room of its own, and
 * each is set so that one note of it is about as loud as one note of the others (`LEVEL`, measured in an
 * offline render of StudioEngine). They come in at the engine's `gameIn`: past the studio's knobs, before
 * its limiter, so they are held to the same ceiling and follow the speaker's volume.
 *
 * A recording that is not here yet, or never comes, is played by its stand-in: a key always sounds.
 */
import { ELPIANO, KLOKKE, NORDLYS, ORGEL, ROMSKIP, inRoom, ringing, type RingingVoice, type Room } from "../studio/fm.ts";
import { GLOCK_ROOTS, MARIMBA_ROOTS, PIANO_ROOTS, Pitched, decode, nearestRoot } from "../studio/samples.ts";
import type { KeyInstrument } from "../studio/synth.ts";
import { mtof } from "../studio/voices.ts";
import type { SoundId } from "./synthenLogic.ts";

const ROOM: Record<SoundId, Room> = {
  piano: { seconds: 1.6, wet: 0.16, soft: 0.6 },
  elpiano: { seconds: 1.4, wet: 0.14, soft: 0.6, sway: 4.4 },
  orgel: { seconds: 3.4, wet: 0.5, soft: 0.45 },
  spilledase: { seconds: 2.2, wet: 0.36, soft: 0.25 },
  marimba: { seconds: 1.0, wet: 0.2, soft: 0.5 },
  nordlys: { seconds: 3.4, wet: 0.55, soft: 0.35 },
  romskip: { seconds: 1.8, wet: 0.2, soft: 0.4, again: 0.24 },
  katt: { seconds: 0.9, wet: 0.16, soft: 0.5 },
};
/** One note of each is −20 LUFS at the speaker at full volume, and ten of any no louder than the record (−14); see `MIX` in synthen.ts. */
export const LEVEL: Record<SoundId, number> = { piano: 1.58, elpiano: 0.49, orgel: 0.35, spilledase: 1.58, marimba: 1.59, nordlys: 0.7, romskip: 0.4, katt: 0.24 };

/** Recordings of pitched things: how far to move the note, and how it is let go (a time constant). */
const RECORDED = {
  piano: { roots: PIANO_ROOTS, up: 0, release: 0.09, meanwhile: ELPIANO },
  // A music box is high and small, and its comb rings on when the key is let go.
  spilledase: { dir: "glockenspiel", roots: GLOCK_ROOTS, up: 12, release: 0.5, meanwhile: KLOKKE },
  marimba: { roots: MARIMBA_ROOTS, up: 0, release: 0.3, meanwhile: KLOKKE },
} as const;

/** What has been fetched and decoded is kept for the next visit: a buffer belongs to no context. */
const kept = new Map<string, Promise<unknown>>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let p = kept.get(key) as Promise<T> | undefined;
  if (!p) {
    p = load();
    kept.set(key, p);
    // Failed (the server was restarting): asked for again the next time.
    p.catch(() => kept.delete(key));
  }
  return p;
}

/**
 * How loud a struck thing is to the ear: its loudest 0.4 seconds, through the two filters loudness is measured
 * with (ITU-R BS.1770: the rumble out, the treble up), and with silence after a short one.
 */
export function strike(x: Float32Array, rate: number): number {
  const n = Math.min(x.length, Math.round(rate * 1.5)), win = Math.round(rate * 0.4), hop = Math.max(1, Math.round(rate * 0.02));
  const heard = new Float32Array(n);
  let a1 = 0, a2 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0;
  for (let i = 0; i < n; i++) {
    const v = 1.53512485958697 * x[i] - 2.69169618940638 * a1 + 1.19839281085285 * a2 + 1.69065929318241 * b1 - 0.73248077421585 * b2;
    a2 = a1; a1 = x[i];
    const w = v - 2 * b1 + b2 + 1.99004745483398 * c1 - 0.99007225036621 * c2;
    b2 = b1; b1 = v; c2 = c1; c1 = w;
    heard[i] = w * w;
  }
  let top = 0;
  for (let from = 0; from === 0 || from + win <= n; from += hop) {
    let e = 0;
    for (let i = from; i < from + win && i < n; i++) e += heard[i];
    top = Math.max(top, e);
  }
  return Math.sqrt(top / win);
}
/** The recordings of one instrument were not made equally loud (the marimba's differ by 14 dB): each is brought here. */
const EVEN = 0.1;
/** The recordings of an instrument, and what each is multiplied by. */
async function evened(ctx: BaseAudioContext, dir: string, roots: readonly string[]): Promise<{ set: Pitched; even: Map<number, number> }> {
  const set = await Pitched.load(ctx, dir, [...roots]);
  // Both sides together: a piano's high strings are at the right of the microphones.
  const loud = (b: AudioBuffer) => Math.hypot(...Array.from({ length: b.numberOfChannels }, (_, c) => strike(b.getChannelData(c), b.sampleRate)));
  return { set, even: new Map([...set.buffers].map(([root, b]) => [root, EVEN / Math.max(0.0005, loud(b))])) };
}

function recorded(ctx: BaseAudioContext, id: keyof typeof RECORDED): KeyInstrument {
  const r = RECORDED[id];
  let all: Awaited<ReturnType<typeof evened>> | null = null;
  once(id, () => evened(ctx, "dir" in r ? r.dir : id, r.roots)).then((p) => { all = p; }, (e) => console.info(`[synthen] ${id}: ${(e as Error).message}`));
  return {
    name: id,
    start(k, dest, note, gain, t) {
      if (!all) return r.meanwhile.start(k, dest, note + r.up, gain, t);
      const { set, even } = all, s = set.source(k.ctx, note + r.up, k.detune), g = k.ctx.createGain();
      g.gain.value = gain * (even.get(nearestRoot(note + r.up, set.roots).root) ?? 1);
      s.connect(g).connect(dest);
      k.started(s);
      s.start(t);
      return ringing([g], [s], r.release);
    },
  };
}

// ── the cat ───────────────────────────────────────────────────────────
/**
 * One miaow, sung at any note. In the recording the cat holds a tone of CAT_HZ from half a second in
 * (measured), and that part goes round for as long as she holds the key; let go, the miaow ends as the
 * cat ended it. What comes before the voice is skipped, or the cat would be late.
 */
const CAT_HZ = 595, CAT_TONE = [0.45, 0.64] as const;
/**
 * And how it gets there: it starts most of two half tones over and slides down (seconds, Hz, measured). On a
 * low note that slide lasts a second, and the tune would be out of tune: most of it is taken out.
 */
const CAT_SLIDE: readonly (readonly [number, number])[] = [[0.2, 658], [0.24, 632], [0.33, 632], [0.36, 623], [0.39, 608], [0.42, 600], [0.52, 595]];
const SLIDE_LEFT = 0.12;
export const catCents = (hz: number): number => -1200 * Math.log2(hz / CAT_HZ) * (1 - SLIDE_LEFT);
/**
 * When to have turned the cat how far, in seconds after the key, played at `rate` from `at` in the recording.
 * Turning it down slows it down too, so each step takes as long as the cat takes, not as the recording does.
 */
export function slideOut(rate: number, at: number): { t: number; cents: number }[] {
  const out = [{ t: 0, cents: catCents(CAT_SLIDE[0][1]) }];
  let from = at, t = 0;
  for (const [s, hz] of CAT_SLIDE) {
    if (s <= at) { out[0].cents = catCents(hz); continue; }
    const cents = catCents(hz);
    t += (s - from) / (rate * 2 ** ((out[out.length - 1].cents + cents) / 2400));
    from = s;
    out.push({ t, cents });
  }
  return out;
}

/** Where a sound first rises over `part` of its loudest: the start of the voice, in seconds. */
export function voiceStart(x: Float32Array, rate: number, part = 0.4): number {
  let top = 0;
  for (const v of x) top = Math.max(top, Math.abs(v));
  const i = x.findIndex((v) => Math.abs(v) > top * part);
  return Math.max(0, i) / rate;
}
/**
 * A loop inside from..to (seconds) that cannot be heard: the end is moved, by at most two turns of the
 * tone, to where the wave goes on most like it does at the start.
 */
export function smoothLoop(x: Float32Array, rate: number, from: number, to: number, hz: number): [number, number] {
  const a = Math.round(from * rate), turn = rate / hz, win = Math.round(turn * 4);
  let best = Math.round(to * rate), score = -Infinity;
  for (let b = Math.round(to * rate - turn * 2); b <= to * rate; b++) {
    let s = 0, p = 0;
    for (let i = -win; i < win; i++) { const v = x[b + i] ?? 0; s += (x[a + i] ?? 0) * v; p += v * v; }
    s /= Math.sqrt(p) || 1;
    if (s > score) { score = s; best = b; }
  }
  return [a / rate, best / rate];
}

function cat(ctx: BaseAudioContext): KeyInstrument {
  let v: { buf: AudioBuffer; at: number; loop: [number, number] } | null = null;
  once("katt", () => decode(ctx, "fun/cat.mp3")).then((buf) => {
    const x = buf.getChannelData(0);
    v = { buf, at: voiceStart(x, buf.sampleRate), loop: smoothLoop(x, buf.sampleRate, ...CAT_TONE, CAT_HZ) };
  }, (e) => console.info(`[synthen] katt: ${(e as Error).message}`));
  return {
    name: "katt",
    start(k, dest, note, gain, t) {
      if (!v) return ROMSKIP.start(k, dest, note, gain, t);
      const s = k.ctx.createBufferSource(), g = k.ctx.createGain();
      s.buffer = v.buf; s.loop = true; [s.loopStart, s.loopEnd] = v.loop;
      const rate = mtof(note) / CAT_HZ;
      s.playbackRate.value = rate;
      s.detune.setValueAtTime(k.detune, t);
      for (const p of slideOut(rate, v.at)) s.detune.linearRampToValueAtTime(k.detune + p.cents, t + p.t);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.006);
      s.connect(g).connect(dest);
      k.started(s);
      s.start(t, v.at);
      const end = ringing([g], [s], 0.12);
      // The miaow goes on to its own end for a moment, and then the mouth is shut.
      return { ...end, tail: 1.1, stop(at) { s.loop = false; end.stop(at + 0.12); } } as RingingVoice;
    },
  };
}

/** The instrument, playing into `out` (the engine's `gameIn`). Its room is built now, not on the first note. */
export function instrument(ctx: BaseAudioContext, out: AudioNode, id: SoundId): KeyInstrument {
  const made = id === "elpiano" ? ELPIANO : id === "orgel" ? ORGEL : id === "nordlys" ? NORDLYS : id === "romskip" ? ROMSKIP
    : id === "katt" ? cat(ctx) : recorded(ctx, id);
  return inRoom(ctx, out, made, ROOM[id], LEVEL[id]);
}

/** The recordings, asked for when the room opens, so each sound is there before she chooses it. */
export async function warm(ctx: BaseAudioContext): Promise<void> {
  for (const id of Object.keys(RECORDED) as (keyof typeof RECORDED)[]) recorded(ctx, id);
  cat(ctx);
  await Promise.allSettled(kept.values());
}
