/**
 * Making music (plan §9): the chop, the loop and the grid, and his own tracks. The studio core
 * (index.ts) hands every hit he plays here after it has sounded; this decides what else it
 * means — a step in the loop, a moment in a take.
 *
 *   chop   the last seconds of the record → sixteen pads on bank 2, kept on the server.
 *   loop   one bar of sixteen steps at the record's tempo. While it runs, every pad he hits
 *          lands on its nearest step and plays again each time round. Off clears it.
 *   grid   the same bar, drawn on the on-screen pads for one sound at a time: a tap sets or
 *          clears a step. Turning it on starts the loop.
 *   take   record: everything he plays (and the loop plays) from now, kept as his track.
 *
 * The clock is Tone.js's Transport (research/13), on the engine's own AudioContext, loaded only
 * when the studio is on, so the record player without the studio never downloads it.
 */
import type { StudioEngine } from "./engine.ts";
import type { Bank, StudioEvent } from "./midi.ts";
import { samplePads, type PadKit } from "./synth.ts";
import { chop, decodeTape, render, CHOP_SECONDS, type Slice } from "./chop.ts";
import { DEFAULT_BPM, Pattern, STEPS, Take, estimateBpm, quantize, stepSeconds, type TakeEvent } from "./pattern.ts";

const TAPE_URL = "ws://127.0.0.1:8786";
const TAPE_TIMEOUT_MS = 4000;

export interface TrackMeta { id: string; madeAt: string; chopId: string | null; bpm: number; lengthS: number }

/** What the screen draws of all this. */
export interface MakerView {
  chopping: boolean;
  hasChop: boolean;
  looping: boolean;
  grid: boolean;
  /** The sound the grid edits. */
  sound: { bank: Bank; index: number };
  /** That sound's sixteen steps. */
  row: boolean[];
  /** The step sounding now, or -1. */
  step: number;
  recording: boolean;
  tracks: TrackMeta[];
  /** The track playing back, or null. */
  playing: string | null;
  bpm: number;
}

type ToneModule = typeof import("tone");

export interface Maker {
  view(): MakerView;
  /** Something changed that the screen should draw. */
  onChange(fn: () => void): () => void;
  /** A hit the loop or a track played, for the screen to light (not for the engine). */
  onEcho(fn: (e: StudioEvent) => void): () => void;
  /** Every hit he played, after the engine sounded it. */
  played(e: StudioEvent): void;
  chopRecord(): Promise<boolean>;
  toggleLoop(): void;
  toggleGrid(): void;
  /** A tap on an on-screen pad in grid mode: that step, for the grid's sound. */
  gridTap(step: number): void;
  toggleRecord(): void;
  playTrack(id: string): void;
  /** Hits into the loop (a game's layer); a hit with no step lands on the step sounding now. */
  addHits(hits: readonly { step?: number; bank: Bank; index: number; velocity: number }[]): void;
  /** The grid on or off, whatever it was. */
  setGrid(on: boolean): void;
  /** Seconds since he last played, while a loop with something in it keeps playing; else -1. */
  loopLeftFor(): number;
  stop(): void;
}

/** Sixteen slices as a pad kit. */
function chopKit(ctx: BaseAudioContext, mono: Float32Array, rate: number, slices: Slice[]): PadKit {
  return samplePads("chop", slices.map((s) => {
    const data = render(mono, s, rate);
    const b = ctx.createBuffer(1, data.length, rate);
    b.copyToChannel(data, 0);
    return b;
  }));
}

const toS16 = (x: Float32Array): Uint8Array => {
  const out = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767)));
  return new Uint8Array(out.buffer);
};
const fromS16 = (b: ArrayBuffer): Float32Array => Float32Array.from(new Int16Array(b), (v) => v / 32768);

/** The record's last seconds, from the visualiser feed's tape (platebunken-vis.py). */
function fetchTape(): Promise<ArrayBuffer | null> {
  return new Promise((resolve) => {
    let ws: WebSocket;
    try { ws = new WebSocket(TAPE_URL); } catch { resolve(null); return; }
    ws.binaryType = "arraybuffer";
    const done = (v: ArrayBuffer | null) => { clearTimeout(timer); try { ws.close(); } catch { /* gone */ } resolve(v); };
    const timer = setTimeout(() => done(null), TAPE_TIMEOUT_MS);
    ws.onopen = () => ws.send("tape");
    // The feed also sends spectrum frames (first byte 0 or 1); the tape's first byte is "T".
    ws.onmessage = (e) => {
      if (e.data instanceof ArrayBuffer && new Uint8Array(e.data)[0] === 0x54) done(e.data);
    };
    ws.onerror = () => done(null);
  });
}

export async function createMaker(engine: StudioEngine): Promise<Maker> {
  const Tone: ToneModule = await import("tone");
  Tone.setContext(engine.ctx);
  // Less lookahead than Tone's default, so a hit added just before its step is not missed.
  Tone.getContext().lookAhead = 0.05;
  const transport = Tone.getTransport();
  const draw = Tone.getDraw();

  const ctx = engine.ctx;
  const pattern = new Pattern();
  const changeFns = new Set<() => void>();
  const echoFns = new Set<(e: StudioEvent) => void>();
  const changed = () => { for (const f of changeFns) f(); };
  const echo = (e: StudioEvent) => { for (const f of echoFns) f(e); };

  const v: MakerView = {
    chopping: false, hasChop: false, looping: false, grid: false, sound: { bank: 0, index: 0 },
    row: new Array(STEPS).fill(false), step: -1, recording: false, tracks: [], playing: null, bpm: DEFAULT_BPM,
  };
  let chopId: string | null = null;
  let take: Take | null = null;
  /** When he last hit something himself: a loop left alone this long stops by itself. */
  let lastLive = ctx.currentTime;
  const FORGOTTEN_S = 180;
  /** The step whose sounds were last scheduled, and when it sounds. */
  let lastStep = -1, lastStepAt = 0;
  /** Steps of the coming pass whose hit already sounded live: "bank:index@step". */
  const skip = new Set<string>();

  const refreshRow = () => { v.row = pattern.row(v.sound.bank, v.sound.index); };

  // ── the clock ──────────────────────────────────────────────────
  let stepN = 0;
  transport.scheduleRepeat((time) => {
    const step = stepN++ % STEPS;
    if (step === 0 && !take && ctx.currentTime - lastLive > FORGOTTEN_S) {
      draw.schedule(() => { if (v.looping) api.toggleLoop(); }, time);
      return;
    }
    lastStep = step;
    lastStepAt = time;
    for (const h of pattern.hitsAt(step)) {
      const k = `${h.bank}:${h.index}@${step}`;
      if (skip.delete(k)) continue;
      engine.pad(h.bank, h.index, h.velocity, time);
      if (take) take.pad(time, h.bank, h.index, h.velocity);
      draw.schedule(() => echo({ kind: "pad", bank: h.bank, index: h.index, velocity: h.velocity }), time);
    }
    draw.schedule(() => { v.step = step; changed(); }, time);
  }, "16n");

  function startClock(): void {
    lastLive = ctx.currentTime;
    if (transport.state === "started") return;
    transport.bpm.value = v.bpm;
    stepN = 0;
    skip.clear();
    transport.start("+0.05");
  }
  function stopClock(): void {
    transport.stop();
    transport.position = 0;
    lastStep = -1;
    v.step = -1;
  }

  // ── his chop and tracks, from the server ───────────────────────
  async function loadChop(meta: { id: string; rate: number; slices: Slice[] }): Promise<PadKit | null> {
    try {
      const r = await fetch(`/api/studio/chop/${encodeURIComponent(meta.id)}.pcm`);
      if (!r.ok) return null;
      return chopKit(ctx, fromS16(await r.arrayBuffer()), meta.rate, meta.slices);
    } catch { return null; }
  }
  const kitsById = new Map<string, PadKit>();

  async function loadTracks(): Promise<void> {
    try {
      const r = await fetch("/api/studio/tracks");
      if (r.ok) v.tracks = ((await r.json()) as { tracks: TrackMeta[] }).tracks;
      changed();
    } catch { /* no server: no shelf */ }
  }

  void (async () => {
    try {
      const r = await fetch("/api/studio/chop");
      const meta = r.ok ? ((await r.json()) as { chop: { id: string; rate: number; slices: Slice[] } | null }).chop : null;
      if (meta) {
        const kit = await loadChop(meta);
        if (kit) {
          kitsById.set(meta.id, kit);
          engine.setKit(1, kit);
          chopId = meta.id;
          v.hasChop = true;
          changed();
        }
      }
    } catch { /* no chop yet */ }
    await loadTracks();
  })();

  // ── playing a track back ───────────────────────────────────────
  let playback: { timer: ReturnType<typeof setInterval>; id: string } | null = null;

  function stopPlayback(): void {
    if (!playback) return;
    clearInterval(playback.timer);
    playback = null;
    engine.allOff();
    v.playing = null;
    changed();
  }

  async function playTrack(id: string): Promise<void> {
    if (v.playing === id) { stopPlayback(); return; }
    stopPlayback();
    let t: { chopId: string | null; events: TakeEvent[]; lengthS: number };
    let chopMeta: { id: string; rate: number; slices: Slice[] } | null = null;
    try {
      const r = await fetch(`/api/studio/tracks/${encodeURIComponent(id)}`);
      if (!r.ok) return;
      const got = (await r.json()) as { track: typeof t; chop: typeof chopMeta };
      t = got.track;
      chopMeta = got.chop;
    } catch { return; }
    // Bank 2 in a track means the chop that was on bank 2 when he made it.
    let kit2: PadKit | undefined = engine.kit(1);
    if (t.chopId && t.chopId !== chopId) {
      kit2 = kitsById.get(t.chopId) ?? (chopMeta ? (await loadChop(chopMeta)) ?? undefined : undefined);
      if (kit2) kitsById.set(t.chopId, kit2);
    }
    const start = ctx.currentTime + 0.1;
    let i = 0;
    // A small lookahead scheduler: events within the next 200 ms are handed to the engine with
    // their exact times, so a long track never creates all its voices at once.
    const tick = () => {
      const horizon = ctx.currentTime + 0.2;
      while (i < t.events.length && start + t.events[i].t <= horizon) {
        const e = t.events[i++], when = start + e.t;
        if (e.k === "pad") {
          if (e.b === 1) engine.padWith(kit2, e.i, e.v, when);
          else engine.pad(e.b, e.i, e.v, when);
          setTimeout(() => echo({ kind: "pad", bank: e.b, index: e.i, velocity: e.v }), Math.max(0, (when - ctx.currentTime) * 1000));
        } else if (e.on) engine.keyOn(e.n, e.v, when);
        else engine.keyOff(e.n, when);
      }
      if (ctx.currentTime > start + t.lengthS) stopPlayback();
    };
    playback = { timer: setInterval(tick, 50), id };
    v.playing = id;
    tick();
    changed();
  }

  // ── recording a take ───────────────────────────────────────────
  async function finishTake(): Promise<void> {
    if (!take) return;
    const done = take.finish(ctx.currentTime);
    take = null;
    v.recording = false;
    changed();
    if (!done) return;
    try {
      await fetch("/api/studio/tracks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chopId, bpm: v.bpm, lengthS: done.lengthS, events: done.events }),
      });
    } catch { /* the server is away: the take is lost, and nothing on screen blames him */ }
    await loadTracks();
  }

  // ── the controls ───────────────────────────────────────────────
  const api: Maker = {
    view: () => v,
    onChange(fn) { changeFns.add(fn); return () => changeFns.delete(fn); },
    onEcho(fn) { echoFns.add(fn); return () => echoFns.delete(fn); },

    played(e) {
      lastLive = ctx.currentTime;
      if (take) {
        if (take.full(ctx.currentTime)) void finishTake();
        else if (e.kind === "pad") take.pad(ctx.currentTime, e.bank, e.index, e.velocity);
        else if (e.kind === "key") take.key(ctx.currentTime, e.note, e.velocity, e.on);
      }
      if (e.kind !== "pad") return;
      if (v.grid) {
        v.sound = { bank: e.bank, index: e.index };
        refreshRow();
        changed();
      }
      if (v.looping && lastStep >= 0) {
        const s = stepSeconds(v.bpm);
        const sinceBar = lastStep * s + (ctx.currentTime - lastStepAt);
        const q = quantize(sinceBar, s);
        // Rounded up to a step whose sounds are not scheduled yet: it already sounded live.
        if (q.ahead && q.step !== lastStep) skip.add(`${e.bank}:${e.index}@${q.step}`);
        pattern.add(q.step, { bank: e.bank, index: e.index, velocity: e.velocity });
        refreshRow();
        changed();
      }
    },

    async chopRecord() {
      if (v.chopping) return false;
      v.chopping = true;
      changed();
      try {
        const raw = await fetchTape();
        const tape = raw && decodeTape(raw);
        if (!tape) return false;
        const from = Math.max(0, tape.mono.length - CHOP_SECONDS * tape.rate);
        const mono = tape.mono.slice(from);
        const slices = chop(mono, tape.rate);
        if (slices.length !== 16) return false;
        const kit = chopKit(ctx, mono, tape.rate, slices);
        engine.setKit(1, kit);
        v.hasChop = true;
        const bpm = estimateBpm(mono, tape.rate);
        if (bpm) { v.bpm = bpm; transport.bpm.value = bpm; }
        changed();
        try {
          const r = await fetch(`/api/studio/chop?rate=${tape.rate}&slices=${encodeURIComponent(JSON.stringify(slices))}`, {
            method: "POST", headers: { "content-type": "application/octet-stream" }, body: toS16(mono) as BodyInit,
          });
          if (r.ok) {
            chopId = ((await r.json()) as { chop: { id: string } }).chop.id;
            kitsById.set(chopId, kit);
          }
        } catch { /* it plays now; it just is not kept */ }
        return true;
      } finally {
        v.chopping = false;
        changed();
      }
    },

    toggleLoop() {
      v.looping = !v.looping;
      if (v.looping) startClock();
      else {
        pattern.clear();
        refreshRow();
        v.grid = false;
        stopClock();
      }
      changed();
    },

    toggleGrid() {
      v.grid = !v.grid;
      if (v.grid && !v.looping) { v.looping = true; startClock(); }
      refreshRow();
      changed();
    },

    gridTap(step) {
      if (!v.grid) return;
      const on = pattern.toggle(step, v.sound.bank, v.sound.index);
      if (on) engine.pad(v.sound.bank, v.sound.index, 0.8);
      refreshRow();
      changed();
    },

    toggleRecord() {
      if (take) { void finishTake(); return; }
      stopPlayback();
      take = new Take(ctx.currentTime);
      v.recording = true;
      changed();
    },

    playTrack(id) { void playTrack(id); },

    addHits(hits) {
      if (!v.looping) { v.looping = true; startClock(); }
      const s = stepSeconds(v.bpm);
      for (const h of hits) {
        const step = h.step ?? (lastStep >= 0 ? quantize(lastStep * s + (ctx.currentTime - lastStepAt), s).step : 0);
        pattern.add(((step % STEPS) + STEPS) % STEPS, { bank: h.bank, index: h.index, velocity: h.velocity });
      }
      refreshRow();
      changed();
    },

    setGrid(on) {
      if (v.grid !== on) api.toggleGrid();
    },

    loopLeftFor() {
      if (!v.looping || pattern.empty) return -1;
      return ctx.currentTime - lastLive;
    },

    stop() {
      stopPlayback();
      if (take) void finishTake();
      stopClock();
      transport.cancel();
      pattern.clear();
      v.looping = v.grid = false;
    },
  };
  return api;
}
