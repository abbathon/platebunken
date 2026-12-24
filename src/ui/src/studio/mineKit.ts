/**
 * His own sounds, sounding: the kit "Mine" (the rules are mine.ts, the picture mineFaces.ts).
 *
 *   the open microphone (openMic.ts) ─► its dry tap ─► a short tape ─► `cut` ─► that pad's buffer ─► the server
 *
 * It is a kit like the others (samples.ts), so the loop, the grid, his tracks and the knobs play it
 * as they play a drum. What differs is a hit of his own hand (index.ts `handle`): it goes through
 * `MineHands`, which knows when a press is a hit and when it is the start of a recording.
 *
 * The tape is the microphone before any creature, in memory: the last third of a second while no pad
 * listens, so the first sound of the word is there, and as long as he holds while one does. Nothing
 * else is ever kept of it. While a pad listens the live creature is shut (no howl, and no mouse in
 * his "mjau"), the sounds of these pads stop, and it stays so until the pad has said it back.
 */
import type { StudioEngine } from "./engine.ts";
import type { Bank, StudioEvent } from "./midi.ts";
import { keepSong, listSongs, songBuffer } from "./keep.ts";
import { BEFORE_S } from "./games/phrase.ts";
import { MINE, MineHands, SaveQueue, cut, type Piece } from "./mine.ts";
import type { OneShot, PadKit, VoiceKit } from "./synth.ts";
import { PENTATONIC, mtof } from "./voices.ts";

export interface MineDeps {
  engine: StudioEngine;
  /** The microphone is on, and his (openMic.ts). */
  mic(): boolean;
  /** Shut the live creature, or let it speak again. */
  shut(on: boolean): void;
  /** The microphone is off and he needs it: its picture asks once. */
  ask(): void;
  /** A pad sounds by itself now: light it. */
  lit(bank: Bank, index: number): void;
  /** A creature fell asleep, woke or pricked up its ears: draw it. */
  changed(): void;
}

/** What the pads look like now (mineFaces.ts asks in every frame while something moves). */
export interface MineView {
  full(i: number): boolean;
  /** It records: "all" once its three seconds are in. */
  listening(i: number): false | true | "all";
  /** How loud he is, 0..1. */
  level(): number;
  /** How open its mouth is, 0..1, while it sounds; null when it does not. A sleeping one's pip too. */
  open(i: number): number | null;
  readonly moving: boolean;
}

export interface Mine {
  readonly kit: PadKit;
  /** Only the creatures' own pips: what a taste of the kit is. */
  readonly hello: PadKit;
  readonly view: MineView;
  /** He has a sound on a pad. */
  readonly any: boolean;
  /** The server has said what he has, or has not answered. */
  readonly ready: Promise<void>;
  /** A pad of this kit, hit by his hand. True when it sounded, false when it began a recording. */
  hit(ev: Extract<StudioEvent, { kind: "pad" }>): boolean;
  /** Any pad let go, or borne down on. */
  hand(ev: Extract<StudioEvent, { kind: "release" | "pressure" }>): void;
  /** The microphone, dry, piece by piece, and the level his voice has to be over (openMic.ts); null: it is off. */
  hear(x: Float32Array | null, bar: number): void;
  /** What is being recorded is dropped: a game starts. */
  drop(): void;
  stop(): void;
}

const TICK_MS = 30;
/** After a sound of these pads the room is still sounding of it for this long. */
const RING_S = 0.06;
/** Two pads under one palm: a sound that began this lately is not stopped by the one that listens. */
const SAME_PALM_S = 0.1;
const FADE_S = 0.012;
/** An answer is as loud as a good hit, and the next one waits this long after it. */
const ANSWER_V = 0.85, BETWEEN_S = 0.08;
/** The microphone's own creature comes back this long after the last answer. */
const AFTER_S = 0.25;
/** What the parent deleted in /admin is gone here when he plays these pads again, asked for this seldom. */
const SYNC_MS = 60_000;
const PIP_S = 0.3;
/** The mouth follows the sound at this many steps a second. */
const ENV_HZ = 60;

/** How open the mouth is all through a sound: its loudness, 0..1, a little rounded. */
export function mouth(x: Float32Array, rate: number): Float32Array {
  const step = Math.max(1, Math.round(rate / ENV_HZ)), out = new Float32Array(Math.ceil(x.length / step));
  let top = 1e-6, v = 0;
  for (let h = 0; h < out.length; h++) {
    let s = 0, k = 0;
    for (let i = h * step; i < Math.min(x.length, (h + 1) * step); i++, k++) s += x[i] * x[i];
    const l = Math.sqrt(s / Math.max(1, k));
    v += (l - v) * (l > v ? 0.7 : 0.35);
    out[h] = v;
    top = Math.max(top, v);
  }
  for (let h = 0; h < out.length; h++) out[h] = Math.min(1, (out[h] / top) ** 0.7);
  return out;
}

/** A sleeping creature's "mm?": low and soft, up at the end, each pad its own note. */
function pip(k: VoiceKit, dest: AudioNode, t: number, gain: number, i: number): (at: number) => void {
  const loud = gain * (i % 2 ? 0.28 : 0.6), f = mtof(PENTATONIC[i] + 12), o = k.ctx.createOscillator(), g = k.ctx.createGain(), lp = k.ctx.createBiquadFilter();
  o.type = (["triangle", "square", "triangle", "sawtooth"] as const)[i % 4];
  o.detune.value = k.detune;
  o.frequency.setValueAtTime(f, t);
  o.frequency.linearRampToValueAtTime(f * 0.94, t + 0.09);
  o.frequency.exponentialRampToValueAtTime(f * 1.34, t + 0.22);
  lp.type = "lowpass"; lp.frequency.value = Math.min(2400, f * 3);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(loud, t + 0.015);
  g.gain.setValueAtTime(loud, t + 0.15);
  g.gain.exponentialRampToValueAtTime(0.001, t + PIP_S);
  o.connect(lp).connect(g).connect(dest);
  k.started(o);
  o.start(t); o.stop(t + PIP_S + 0.02);
  return (at) => { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(0, at, FADE_S / 3); };
}

interface Sounding { i: number; from: number; until: number; env: Float32Array | null; answer: boolean; end(at: number): void }
interface Take { from: number; press: number; end: number | null }

export function createMine(d: MineDeps): Mine {
  const { engine } = d, ctx = engine.ctx, rate = ctx.sampleRate;

  // ── the sixteen ───────────────────────────────────────────────────
  const sounds: ({ buf: AudioBuffer; env: Float32Array } | null)[] = new Array(16).fill(null);
  /** The recording on the server that pad i plays; null while the server does not have it (yet). */
  const ids: (string | null)[] = new Array(16).fill(null);
  /** The last one he recorded on it here. */
  const newest: (Float32Array | null)[] = new Array(16).fill(null);
  const banks: Bank[] = new Array(16).fill(1);
  let sounding: Sounding[] = [];
  /** When the last sound of these pads ended, in the context's time. */
  let quietSince = -Infinity;
  let answering = false;
  const takes = new Map<number, Take>();

  const prune = (): void => {
    const now = ctx.currentTime;
    for (const s of sounding) if (s.until <= now) quietSince = Math.max(quietSince, s.until);
    sounding = sounding.filter((s) => s.until > now);
  };
  /** Stop what sounds, but for what began under the same palm just now, and every answer that waits. */
  const hush = (): void => {
    prune();
    const now = ctx.currentTime;
    sounding = sounding.filter((s) => {
      if (!s.answer && s.from > now - SAME_PALM_S) return true;
      s.end(now);
      if (s.from <= now) quietSince = now + FADE_S * 2;
      return false;
    });
  };

  const shot = (i: number, own: boolean): OneShot => (k, dest, when, gain) => {
    // The loop may come to a pad that is listening: it says nothing into its own ear.
    if (takes.has(i)) return;
    const t = Math.max(when, k.ctx.currentTime), it = own ? sounds[i] : null;
    prune();
    if (!it) {
      const end = pip(k, dest, t, gain, i);
      sounding.push({ i, from: t, until: t + PIP_S, env: null, answer: answering, end });
      d.changed();
      return;
    }
    // The same pad again cuts what it was saying: quick hits are a rhythm, not a crowd.
    for (const s of sounding) if (s.i === i && s.env && s.until > t) { s.end(t); s.until = t; }
    const src = k.ctx.createBufferSource(), g = k.ctx.createGain();
    src.buffer = it.buf; src.detune.value = k.detune;
    g.gain.value = gain;
    src.connect(g).connect(dest);
    k.started(src);
    src.start(t);
    sounding.push({
      i, from: t, until: t + it.buf.duration / 2 ** (k.detune / 1200), env: it.env, answer: answering,
      end(at) { g.gain.setTargetAtTime(0, at, FADE_S / 3); try { src.stop(at + FADE_S * 2); } catch { /* over */ } },
    });
    d.changed();
  };
  const kit: PadKit = { name: MINE, pads: Array.from({ length: 16 }, (_, i) => shot(i, true)) };
  const hello: PadKit = { name: MINE, pads: Array.from({ length: 16 }, (_, i) => shot(i, false)) };

  const put = (i: number, buf: AudioBuffer | null, id: string | null): void => {
    sounds[i] = buf ? { buf, env: mouth(buf.getChannelData(0), buf.sampleRate) } : null;
    ids[i] = id;
    d.changed();
  };

  // ── the tape ──────────────────────────────────────────────────────
  let tape: Piece[] = [];
  /** Samples heard in all, and where the tape begins. */
  let pos = 0, first = 0;
  let level = 0, said = -Infinity;

  const trim = (): void => {
    const from = Math.min(pos - BEFORE_S * rate, ...[...takes.values()].map((t) => t.from));
    while (tape.length > 0 && first + tape[0].x.length <= from) first += tape.shift()!.x.length;
  };
  const between = (from: number, to: number): Piece[] => {
    const out: Piece[] = [];
    let at = first;
    for (const p of tape) {
      const a = Math.max(0, Math.round(from - at)), b = Math.min(p.x.length, Math.round(to - at));
      if (b > a) out.push({ x: p.x.subarray(a, b), bar: p.bar });
      at += p.x.length;
    }
    return out;
  };

  // ── the live creature is shut from the first pad that listens until the last answer ──
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  const openAfter = (s: number): void => {
    clearTimeout(openTimer);
    openTimer = setTimeout(() => { if (takes.size === 0) d.shut(false); }, s * 1000);
  };

  // ── his hands ─────────────────────────────────────────────────────
  const hands = new MineHands({
    full: (i) => sounds[i] !== null,
    mic: d.mic,
    speaking: () => performance.now() - said < 60,
    play: (i, v) => engine.padWith(kit, i, v),
    pip: (i, v) => engine.padWith(hello, i, v),
    ask: d.ask,
    listen(i) {
      const over = sounds[i] !== null;
      hush();
      const back = Math.min(BEFORE_S, ctx.currentTime - quietSince - RING_S);
      takes.set(i, { from: pos - back * rate, press: over ? -Infinity : pos, end: null });
      clearTimeout(openTimer);
      d.shut(true);
      d.changed();
    },
    enough(i) { const t = takes.get(i); if (t) t.end = pos; d.changed(); },
    keep(i, ago) {
      const t = takes.get(i)!;
      takes.delete(i);
      const x = cut(between(t.from, t.end ?? pos), rate, { press: (t.press - t.from) / rate, up: (pos - t.from) / rate - ago / 1000 });
      if (x) {
        const buf = ctx.createBuffer(1, x.length, rate);
        buf.copyToChannel(x, 0);
        put(i, buf, null);
        newest[i] = x;
        changes++;
        queue.put(i, x);
      }
      d.changed();
      return x !== null;
    },
    forget(i) { takes.delete(i); if (takes.size === 0) openAfter(0); d.changed(); },
    answer(pads) {
      let t = ctx.currentTime + 0.02;
      answering = true;
      for (const i of pads) {
        engine.padWith(kit, i, ANSWER_V, t);
        const wait = (t - ctx.currentTime) * 1000;
        setTimeout(() => { if (!stopped && takes.size === 0) d.lit(banks[i], i); }, wait);
        t += (sounds[i]?.buf.duration ?? PIP_S) + BETWEEN_S;
      }
      answering = false;
      openAfter(t - ctx.currentTime + AFTER_S);
    },
  });
  let timer: ReturnType<typeof setInterval> | null = null;
  const work = (): void => {
    if (timer || !hands.busy) return;
    timer = setInterval(() => {
      hands.tick(performance.now());
      if (!hands.busy && timer) { clearInterval(timer); timer = null; }
    }, TICK_MS);
  };

  // ── the server ────────────────────────────────────────────────────
  let stopped = false, syncedAt = -Infinity, changes = 0;
  const queue = new SaveQueue<Float32Array<ArrayBuffer>>(async (slot, x) => {
    const kept = await keepSong("pad", [x], rate, { slot });
    if (!kept) return false;
    changes++;
    // Recorded over while it was on its way: this id is not what the pad plays.
    if (newest[slot] === x) ids[slot] = kept.id;
    return true;
  });
  /**
   * What the server has is what he has: at the start, and again when he plays these pads after a
   * while, so a sound deleted in /admin is gone without a reload. A sound of his that the server
   * does not have yet is left alone. False when the server did not say.
   */
  async function sync(): Promise<boolean> {
    const before = changes;
    syncedAt = performance.now();
    const list = await listSongs("pad");
    if (!list || stopped) return false;
    if (changes !== before) return true;   // he recorded meanwhile: the list may be older than that
    const there = new Map(list.map((s) => [s.meta.slot, s.id]));
    await Promise.all(sounds.map(async (_, i) => {
      const id = there.get(i) ?? null;
      if (queue.waiting(i) || takes.has(i) || id === ids[i]) return;
      if (!id) { put(i, null, null); return; }
      const buf = await songBuffer(ctx, id);
      if (buf && !stopped && changes === before) put(i, buf, id);
    }));
    return true;
  }
  const ready = (async () => {
    if (await sync()) return;
    // The server was away as the page came up: asked again a little later, and he does not wait for it.
    for (const ms of [5000, 20_000]) setTimeout(() => { if (!stopped && !ids.some(Boolean)) void sync(); }, ms);
  })();

  const view: MineView = {
    full: (i) => sounds[i] !== null,
    listening: (i) => { const t = takes.get(i); return t ? (t.end === null ? true : "all") : false; },
    level: () => level,
    open(i) {
      const now = ctx.currentTime;
      for (let k = sounding.length - 1; k >= 0; k--) {
        const s = sounding[k];
        if (s.i !== i || s.from > now || s.until <= now) continue;
        if (!s.env) return Math.sin(Math.PI * Math.min(1, (now - s.from) / PIP_S)) * 0.35;
        return s.env[Math.min(s.env.length - 1, Math.floor(((now - s.from) / (s.until - s.from)) * s.env.length))];
      }
      return null;
    },
    get moving() { prune(); return takes.size > 0 || sounding.length > 0; },
  };

  return {
    kit, hello, view, ready,
    get any() { return sounds.some(Boolean); },
    hit(ev) {
      engine.wake();
      banks[ev.index] = ev.bank;
      if (performance.now() - syncedAt > SYNC_MS) void sync();
      const heard = hands.down(ev.index, performance.now(), ev.velocity);
      work();
      return heard;
    },
    hand(ev) {
      if (ev.kind === "pressure") hands.press(ev.index, performance.now()); else hands.up(ev.index, performance.now());
    },
    hear(x, bar) {
      if (!x) { tape = []; first = pos; level = 0; return; }
      tape.push({ x, bar });
      pos += x.length;
      let s = 0;
      for (const v of x) s += v * v;
      const rms = Math.sqrt(s / x.length);
      if (rms > bar * 0.6) said = performance.now();
      level += (Math.min(1, rms / (bar * 5)) - level) * 0.5;
      trim();
    },
    drop() { hands.drop(); hush(); },
    stop() {
      stopped = true;
      hands.drop();
      if (timer) { clearInterval(timer); timer = null; }
      clearTimeout(openTimer);
      queue.stop();
      tape = [];
    },
  };
}
