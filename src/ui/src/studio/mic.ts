/**
 * The studio's microphone (plan §2b, §2f): which input it is, how a game opens and lets go of
 * it, and the record held quiet while a game listens. Pure apart from what is injected, so
 * mic.test.ts drives it under node.
 *
 * WHICH INPUT. The kiosk laptop has a microphone of its own, switched off at the mixer (the
 * base role) but still listed by the browser, and `getUserMedia` with no device takes the
 * system default, which may be that one. So the microphone is picked by name: the parent's
 * setting (`studioMic`, part of the device's name) or, left empty, the first input that is not
 * the laptop's own. A game that needs the microphone is offered only while that input is there.
 *
 * HOW IT IS ASKED FOR (research note 15, real-time voice): no automatic gain, which would turn
 * the room up whenever he is quiet, and no noise suppression, which eats a singing voice.
 * Chromium's echo cancellation stays on: it cancels what the page itself plays (the bird's own
 * call), and nothing else. It does NOT hear the record, which squeezelite plays outside the
 * browser — hence the hold below. The microphone is only ever measured, never played out.
 */

/** The part of MediaDeviceInfo this reads. */
export interface InputDevice { kind: string; label: string; deviceId: string }

/** The laptop's own input, by the names PipeWire/PulseAudio and plain ALSA give it. */
const INTERNAL = /built-?in|internal|innebygd|hda intel|\bpch\b|monitor of/i;
/** Entries that are another name for whatever the system default is, not a device. */
const ALIAS = new Set(["default", "communications"]);

/**
 * The studio's microphone among the browser's devices, or null when it is not here.
 * `wanted` is the parent's choice: part of a device's name (any case) or its id. Empty means
 * "the plugged-in one": a USB device before any other, and never the laptop's own.
 */
export function pickMic(list: readonly InputDevice[], wanted: string): InputDevice | null {
  const inputs = list.filter((d) => d.kind === "audioinput" && !ALIAS.has(d.deviceId));
  const want = wanted.trim().toLowerCase();
  if (want) return inputs.find((d) => d.deviceId === wanted.trim() || d.label.toLowerCase().includes(want)) ?? null;
  // Without a label there is no telling the laptop's own microphone from another.
  const outside = inputs.filter((d) => d.label && !INTERNAL.test(d.label));
  return outside.find((d) => /usb/i.test(d.label)) ?? outside[0] ?? null;
}

export const micConstraints = (deviceId: string) => ({
  audio: { deviceId: { exact: deviceId }, echoCancellation: true, noiseSuppression: false, autoGainControl: false },
});

interface StreamLike { getTracks(): { stop(): void }[] }
interface SourceLike { connect(n: unknown): unknown; disconnect(): void }
interface AnalyserLike { fftSize: number; getFloatTimeDomainData(buf: Float32Array<ArrayBuffer>): void }
interface ContextLike {
  createMediaStreamSource(s: never): SourceLike;
  createAnalyser(): AnalyserLike;
}

export interface MicDeps {
  getUserMedia(c: ReturnType<typeof micConstraints>): Promise<StreamLike>;
  /** The engine's AudioContext, or null when the studio is off. */
  context(): ContextLike | null;
  requestFrame(fn: () => void): number;
  cancelFrame(id: number): void;
}

/**
 * Open the microphone and report its loudness (RMS, 0..1) once a frame. Returns the stop at
 * once, before the browser has answered: a game can end while `getUserMedia` is still thinking,
 * and then the stream is stopped the moment it arrives, and nothing ever listens.
 */
export function openMic(deps: MicDeps, deviceId: string, onLevel: (rms: number) => void): () => void {
  let stopped = false;
  let release: (() => void) | null = null;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    release?.();
    release = null;
  };
  if (!deps.context()) return stop;

  void deps.getUserMedia(micConstraints(deviceId)).then((stream) => {
    const letGo = () => { for (const t of stream.getTracks()) t.stop(); };
    const ctx = deps.context();
    if (stopped || !ctx) return letGo();
    let src: SourceLike, an: AnalyserLike;
    try {
      // Throws if the context was closed while the microphone was being opened.
      src = ctx.createMediaStreamSource(stream as never);
      an = ctx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);   // to the analyser only: his voice is measured, not played back
    } catch {
      stopped = true;
      return letGo();
    }
    const buf = new Float32Array(an.fftSize);
    let raf = 0;
    const tick = () => {
      if (stopped) return;
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const x of buf) sum += x * x;
      onLevel(Math.sqrt(sum / buf.length));
      if (!stopped) raf = deps.requestFrame(tick);   // onLevel may have ended the game
    };
    raf = deps.requestFrame(tick);
    release = () => {
      deps.cancelFrame(raf);
      try { src.disconnect(); } catch { /* the context is gone, and the node with it */ }
      letGo();
    };
  }).catch(() => { /* refused, or unplugged: no microphone, and nothing on screen says so */ });
  return stop;
}

/** How often a game renews its claim on the record. Shorter than the server's hold (studio.ts, GAME_HOLD_MS) and its idle timeout. */
export const MIC_HOLD_MS = 2000;

export interface MicHoldDeps {
  send(body: { playing: boolean; game: "mic" | "none" }): void;
  setInterval?: (fn: () => void, ms: number) => unknown;
  clearInterval?: (id: unknown) => void;
}

/**
 * The record waits while a game listens. Chromium's echo cancellation does not hear the record
 * (squeezelite plays it outside the browser, research note 15 §3), so to the microphone a
 * playing record is someone singing. The server is told a microphone game is on, again every
 * MIC_HOLD_MS for as long as it is, and pauses the record as it does for "Plata venter"; when
 * the game ends it is told so and the record carries on. A page that dies simply stops saying
 * so, and the server's own timeout puts the record back.
 */
export function micHold(deps: MicHoldDeps) {
  const every = deps.setInterval ?? ((fn, ms) => setInterval(fn, ms));
  const clear = deps.clearInterval ?? ((id) => clearInterval(id as ReturnType<typeof setInterval>));
  let timer: unknown = null, on = false;
  const say = () => deps.send({ playing: true, game: "mic" });
  return {
    get on() { return on; },
    start() {
      if (on) return;
      on = true;
      say();
      timer = every(say, MIC_HOLD_MS);
    },
    stop() {
      if (!on) return;
      on = false;
      clear(timer);
      timer = null;
      deps.send({ playing: false, game: "none" });
    },
  };
}
