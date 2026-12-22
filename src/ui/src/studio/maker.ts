/**
 * Making music (plan §9): the chop, the loop and the grid, and his own tracks. The studio core
 * (index.ts) hands every hit he plays here after it has sounded; this decides what else it
 * means — a step in the loop, a moment in a take.
 *
 *   chop   the last seconds of the record → sixteen pads on bank 2, kept on the server.
 *   loop   one bar of sixteen steps at the record's tempo. While it runs, every pad he hits
 *          lands on its nearest step and plays again each time round. The loop key off clears
 *          it; the JP-1's ■ only stops it, and ▶ plays the same beat on (screen-state.ts).
 *   grid   the same bar, drawn on the on-screen pads for one sound at a time: a tap sets or
 *          clears a step. Turning it on starts the loop.
 *   take   record: everything he plays (and the loop plays) from now, kept as his track. It
 *          finishes by itself when he stops playing, at its length, or when the page goes.
 *
 * The clock is Tone.js's Transport (research/13), on the engine's own AudioContext, loaded only
 * when the studio is on, so the record player without the studio never downloads it.
 */
import { drop } from "../drop.ts";
import { fetchTape } from "./tape.ts";
import type { StudioEngine } from "./engine.ts";
import type { Bank, StudioEvent } from "./midi.ts";
import { samplePads, type PadKit } from "./synth.ts";
import { chop, decodeTape, loopSamples, loopSpan, normalise, render, tooQuiet, CHOP_SECONDS, type Slice } from "./chop.ts";
import { DEFAULT_BPM, Pattern, STEPS, Take, estimateBpm, quantize, stepSeconds, type TakeEvent } from "./pattern.ts";
import { createTrackPlayer, type LoadedTrack } from "./playback.ts";
import { toneAdopter } from "./tone-context.ts";

const adoptTone = toneAdopter();


export interface TrackMeta { id: string; madeAt: string; chopId: string | null; bpm: number; lengthS: number }
/** A bit he asked to hear again (store/studio.ts ClipMeta). */
export interface ClipMeta { id: string; madeAt: string; rate: number; bpm: number | null; albumUri: string | null }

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
  /** His clips, newest first, and the one looping ("again" is the newest, looping). */
  clips: ClipMeta[];
  clipping: string | null;
  /** "Again" is cutting the tape. */
  againBusy: boolean;
}

type ToneModule = typeof import("tone");

export interface Maker {
  /** Settles once his chop (if any) is on bank 2 and his tracks are listed: the kits on the banks are as they start. */
  readonly ready: Promise<void>;
  view(): MakerView;
  /** Something changed that the screen should draw. */
  onChange(fn: () => void): () => void;
  /** A hit the loop or a track played, for the screen to light (not for the engine). */
  onEcho(fn: (e: StudioEvent) => void): () => void;
  /** Every hit he played, after the engine sounded it. */
  played(e: StudioEvent): void;
  chopRecord(): Promise<boolean>;
  /** The loop key on screen: start the loop, or stop it and clear his beat. */
  toggleLoop(): void;
  /** The JP-1's ■: stop the loop and keep his beat, for ▶ to play on. */
  haltLoop(): void;
  /** The JP-1's ■ again while it is stopped: his beat cleared. */
  clearLoop(): void;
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
  /**
   * The JP-1's ‹: the last two bars of the record, looping, kept as a clip; again while one
   * loops: stop it, and the record carries on. False when there is nothing to take.
   */
  again(albumUri: string | null): Promise<boolean>;
  /** One of his clips: loop it, or stop it if it is the one looping. */
  playClip(id: string): void;
  /** The page is going (a reload, the kiosk shutting down): a take being recorded is kept. */
  leave(): void;
  stop(): void;
}

/** What the maker needs from the studio core: holding the record quiet while a clip loops. */
export interface MakerDeps { hold?: (on: boolean) => void }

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

/** A clip stopped sooner than this was a slip (‹ pressed twice): it loops, but is not kept. */
const CLIP_KEEP_MS = 2000;
/**
 * A browser sends at most 64 KiB of keepalive bodies at once. A take is ~45 bytes an event, so
 * up to ~1300 events go out with the page; a longer one is sent plainly, and may not arrive.
 */
const KEEPALIVE_MAX = 60_000;


export async function createMaker(engine: StudioEngine, deps: MakerDeps = {}): Promise<Maker> {
  const Tone: ToneModule = await import("tone");
  // Tone wraps the engine's AudioContext in a Context of its own, with a ticker (a worker and
  // timers) that runs until it is disposed. One is made each time the studio is turned on, so
  // this one is kept, and `stop()` disposes it: the old one never ticks on behind the new.
  // The first time, the context Tone made on import is disposed too (tone-context.ts).
  const toneCtx = adoptTone(Tone, engine.ctx);
  // Less lookahead than Tone's default, so a hit added just before its step is not missed.
  toneCtx.lookAhead = 0.05;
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
    clips: [], clipping: null, againBusy: false,
  };
  /** The clip looping, to stop it; and the record held quiet for it. */
  let clipStop: (() => void) | null = null;
  const stopClip = () => {
    if (!clipStop) return;
    clipStop();
    clipStop = null;
    v.clipping = null;
    deps.hold?.(false);
    changed();
  };
  const startClip = (id: string, samples: Float32Array<ArrayBuffer>, rate: number) => {
    stopPlayback();
    lastLive = ctx.currentTime;
    clipStop = engine.loop(samples, rate);
    v.clipping = id;
    deps.hold?.(true);
    changed();
  };
  let chopId: string | null = null;
  let take: Take | null = null;
  /** Looks once a second whether the take is done by itself (Take.due). */
  let takeWatch: ReturnType<typeof setInterval> | undefined;
  /** Keeps the "again" looping now once it has looped CLIP_KEEP_MS. */
  let clipKeep: ReturnType<typeof setTimeout> | undefined;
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
      // Stopped, not cleared: his beat is still there for ▶.
      draw.schedule(() => { if (v.looping) api.haltLoop(); }, time);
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
      // Chops kept before they were brought to one level come back at it too (a no-op since).
      const mono = fromS16(await r.arrayBuffer());
      normalise(mono);
      return chopKit(ctx, mono, meta.rate, meta.slices);
    } catch { return null; }
  }
  const kitsById = new Map<string, PadKit>();
  /** Clips already heard on this page, by id, so a second play needs no fetch. */
  const clipSamples = new Map<string, { samples: Float32Array<ArrayBuffer>; rate: number }>();

  async function loadClips(): Promise<void> {
    try {
      const r = await fetch("/api/studio/clips");
      if (r.ok) v.clips = ((await r.json()) as { clips: ClipMeta[] }).clips;
      changed();
    } catch { /* no server: no clips */ }
  }
  void loadClips();
  // A clip left looping with nobody playing stops by itself, as a forgotten loop does, and the
  // record comes back.
  const clipWatch = setInterval(() => { if (clipStop && ctx.currentTime - lastLive > FORGOTTEN_S) stopClip(); }, 10_000);

  async function loadTracks(): Promise<void> {
    try {
      const r = await fetch("/api/studio/tracks");
      if (r.ok) v.tracks = ((await r.json()) as { tracks: TrackMeta[] }).tracks;
      changed();
    } catch { /* no server: no shelf */ }
  }

  const ready = (async () => {
    try {
      const r = await fetch("/api/studio/chop");
      const meta = r.ok ? ((await r.json()) as { chop: { id: string; rate: number; slices: Slice[] } | null }).chop : null;
      if (meta) {
        const kit = await loadChop(meta);
        if (kit) {
          kitsById.set(meta.id, kit);
          engine.setChop(kit);
          chopId = meta.id;
          v.hasChop = true;
          changed();
        }
      }
    } catch { /* no chop yet */ }
    await loadTracks();
  })();

  // ── playing a track back ───────────────────────────────────────
  // The newest tap wins, and each playback owns its timer: playback.ts.
  type Loaded = LoadedTrack & { kit2: PadKit | undefined };
  const player = createTrackPlayer<Loaded>({
    now: () => ctx.currentTime,
    async load(id) {
      const r = await fetch(`/api/studio/tracks/${encodeURIComponent(id)}`);
      if (!r.ok) return null;
      const got = (await r.json()) as {
        track: { chopId: string | null; events: TakeEvent[]; lengthS: number };
        chop: { id: string; rate: number; slices: Slice[] } | null;
      };
      const t = got.track;
      // Bank 2 in a track means the chop that was on bank 2 when he made it.
      let kit2: PadKit | undefined = engine.kit(1);
      if (t.chopId && t.chopId !== chopId) {
        kit2 = kitsById.get(t.chopId) ?? (got.chop ? (await loadChop(got.chop)) ?? undefined : undefined);
        if (kit2) kitsById.set(t.chopId, kit2);
      }
      return { events: t.events, lengthS: t.lengthS, kit2 };
    },
    sound(t, e, when) {
      if (e.k === "pad") {
        if (e.b === 1) engine.padWith(t.kit2, e.i, e.v, when);
        else engine.pad(e.b, e.i, e.v, when);
        setTimeout(() => echo({ kind: "pad", bank: e.b, index: e.i, velocity: e.v }), Math.max(0, (when - ctx.currentTime) * 1000));
      } else if (e.on) engine.keyOn(e.n, e.v, when, "played");
      else engine.keyOff(e.n, when, "played");
    },
    allOff: () => engine.allOff("played"),
    changed: () => { v.playing = player.playing; changed(); },
  });
  const stopPlayback = () => player.stop();

  // ── recording a take ───────────────────────────────────────────
  /**
   * The take ends and is kept. Too small to be a track (pattern.ts TAKE_MIN_S) it just ends: the
   * record dot goes out as it always does, and nothing says no. A post that fails is tried once
   * more; `leaving`, the page is going, so it goes out with keepalive and nothing waits for it.
   */
  async function finishTake(leaving = false): Promise<void> {
    if (!take) return;
    clearInterval(takeWatch);
    const done = take.finish(ctx.currentTime);
    take = null;
    v.recording = false;
    changed();
    if (!done) return;
    const body = JSON.stringify({ chopId, bpm: v.bpm, lengthS: done.lengthS, events: done.events });
    const send = () => fetch("/api/studio/tracks", {
      method: "POST", headers: { "content-type": "application/json" }, body, keepalive: leaving && body.length <= KEEPALIVE_MAX,
    });
    if (leaving) { void send().catch(() => {}); return; }
    for (let tries = 0; tries < 2; tries++) {
      try {
        // Only the server being away is worth a second go; a refusal would be refused again.
        const r = await send();
        drop(r);
        if (r.status < 500) break;
      } catch { /* away: once more, then the take is lost, and nothing on screen blames him */ }
      if (tries === 0) await new Promise((r) => setTimeout(r, 2000));
    }
    await loadTracks();
  }

  // ── the controls ───────────────────────────────────────────────
  const api: Maker = {
    ready,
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
        // A gap between two songs: no chop, and the one he has stays (the scissors shake).
        if (tooQuiet(mono)) return false;
        // One level for all sixteen, as loud as the kits beside them (chop.ts CHOP_PEAK).
        normalise(mono);
        const slices = chop(mono, tape.rate);
        if (slices.length !== 16) return false;
        const kit = chopKit(ctx, mono, tape.rate, slices);
        engine.setChop(kit);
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

    haltLoop() {
      if (!v.looping) return;
      v.looping = false;
      // The grid is the running loop drawn; it comes back with ▶ or the grid key.
      v.grid = false;
      stopClock();
      changed();
    },

    clearLoop() {
      if (v.looping) { api.toggleLoop(); return; }
      pattern.clear();
      refreshRow();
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
      // He pressed ● and walked away: it finishes by itself (Take.due), and is kept.
      takeWatch = setInterval(() => { if (take?.due(ctx.currentTime, lastLive)) void finishTake(); }, 1000);
      v.recording = true;
      changed();
    },

    playTrack(id) { stopClip(); void player.toggle(id); },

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

    async again(albumUri) {
      if (clipStop) { stopClip(); return true; }
      if (v.againBusy) return false;
      v.againBusy = true;
      changed();
      try {
        const raw = await fetchTape();
        const tape = raw && decodeTape(raw);
        if (!tape) return false;
        // The tempo from the last eight seconds, as the chop reads it; the bit is two bars of it.
        const recent = tape.mono.subarray(Math.max(0, tape.mono.length - CHOP_SECONDS * tape.rate));
        const bpm = estimateBpm(recent, tape.rate);
        const span = loopSpan(tape.mono, tape.rate, bpm);
        if (!span) return false;
        const samples = loopSamples(tape.mono, span, tape.rate);
        startClip("again", samples, tape.rate);
        // Kept for him once it has looped a moment (CLIP_KEEP_MS): fire and forget, it plays now
        // either way. Stopped sooner, it was a slip, and keeping it would push a real one out.
        const mine = clipStop;
        clearTimeout(clipKeep);
        clipKeep = setTimeout(() => void (async () => {
          if (clipStop !== mine) return;
          try {
            const q = new URLSearchParams({ rate: String(tape.rate) });
            if (bpm) q.set("bpm", String(Math.round(bpm * 10) / 10));
            if (albumUri) q.set("album", albumUri);
            const r = await fetch(`/api/studio/clips?${q}`, {
              method: "POST", headers: { "content-type": "application/octet-stream" }, body: toS16(samples) as BodyInit,
            });
            if (r.ok) {
              const clip = ((await r.json()) as { clip: ClipMeta }).clip;
              clipSamples.set(clip.id, { samples, rate: tape.rate });
              if (v.clipping === "again") v.clipping = clip.id;
              await loadClips();
            }
          } catch { /* it loops now; it just is not kept */ }
        })(), CLIP_KEEP_MS);
        return true;
      } finally {
        v.againBusy = false;
        changed();
      }
    },

    playClip(id) {
      if (v.clipping === id) { stopClip(); return; }
      const have = clipSamples.get(id);
      if (have) { startClip(id, have.samples, have.rate); return; }
      void (async () => {
        try {
          const r = await fetch(`/api/studio/clips/${encodeURIComponent(id)}.pcm`);
          if (!r.ok) return;
          const rate = Number(r.headers.get("x-rate")) || v.clips.find((c) => c.id === id)?.rate || 44100;
          const samples = fromS16(await r.arrayBuffer()) as Float32Array<ArrayBuffer>;
          clipSamples.set(id, { samples, rate });
          startClip(id, samples, rate);
        } catch { /* no server: nothing plays */ }
      })();
    },

    loopLeftFor() {
      if (!v.looping || pattern.empty) return -1;
      return ctx.currentTime - lastLive;
    },

    leave() {
      if (take) void finishTake(true);
    },

    stop() {
      clearInterval(clipWatch);
      clearTimeout(clipKeep);
      stopClip();
      stopPlayback();
      if (take) void finishTake();
      stopClock();
      transport.cancel();
      pattern.clear();
      v.looping = v.grid = false;
      // Last: disposing Tone's context stops its ticker and closes the AudioContext under it,
      // which is the engine's. The studio is going away, and the engine closes it too (a
      // second close is refused and ignored). A maker is never used after `stop()`.
      try { toneCtx.dispose(); } catch { /* already gone */ }
    },
  };
  return api;
}
