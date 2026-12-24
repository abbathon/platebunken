/**
 * The studio's microphone (plan §2b, §2f): which input it is, how it is asked for, and the
 * record held quiet while a game listens or plays the record itself. Pure apart from what is
 * injected, so mic.test.ts drives it under node.
 *
 * WHICH INPUT. The kiosk laptop has a microphone of its own, switched off at the mixer (the
 * base role) but still listed by the browser, and `getUserMedia` with no device takes the
 * system default, which may be that one. So the microphone is picked by name: the parent's
 * setting (`studioMic`, part of the device's name) or, left empty, the first input that is not
 * the laptop's own. Without that input a game plays on without listening (Papegøye squawks on
 * its four keys, Konsert's star does not sing).
 *
 * HOW IT IS ASKED FOR (research note 15, real-time voice): no automatic gain, which would turn
 * the room up whenever he is quiet, and no noise suppression, which eats a singing voice.
 * Chromium's echo cancellation stays on: it cancels what the page itself plays (the parrot's
 * answer, Konsert's echo), and nothing else. It does NOT hear the record, which squeezelite
 * plays outside the browser — hence the hold below. Konsert plays his voice out through the
 * studio's limiter and ceiling (engine.ts), with an echo; Papegøye only measures and repeats it.
 */

/** The part of MediaDeviceInfo this reads. */
export interface InputDevice { kind: string; label: string; deviceId: string }

/**
 * Not a microphone: the laptop's own input, by the names PipeWire/PulseAudio and plain ALSA give it,
 * and the FM-1 synth, which is a sound card too and calls itself "FM-1" or "USB Composite Device"
 * (docs/research/26-fm1-synth.md §4). The audio role hides it from the browser as well.
 */
const INTERNAL = /built-?in|internal|innebygd|hda intel|\bpch\b|monitor of|\bfm-?1\b|composite device/i;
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

export interface MediaLike {
  enumerateDevices(): Promise<readonly InputDevice[]>;
  getUserMedia(c: { audio: true }): Promise<{ getTracks(): { stop(): void }[] }>;
}

/**
 * The browser's inputs, with their names. Chromium gives an input no label (and no id) until
 * the page has been allowed the microphone, and the kiosk's policy (AudioCaptureAllowedUrls)
 * allows it only when asked: so a list without names opens the microphone once, lets go of
 * it at once, and lists again. Asked once per lister, granted or refused, never on every plug.
 * The microphone is never listened to here.
 */
export function inputLister(media: MediaLike): () => Promise<readonly InputDevice[]> {
  let asked = false;
  return async () => {
    const first = await media.enumerateDevices();
    const nameless = first.some((d) => d.kind === "audioinput" && !d.label);
    if (asked || !nameless) return first;
    asked = true;
    try {
      const stream = await media.getUserMedia({ audio: true });
      for (const t of stream.getTracks()) t.stop();
    } catch {
      return first;   // refused, or nothing to open: no names, so no studio microphone
    }
    return media.enumerateDevices();
  };
}

export const micConstraints = (deviceId: string) => ({
  audio: { deviceId: { exact: deviceId }, echoCancellation: true, noiseSuppression: false, autoGainControl: false },
});

/** How often a game renews its claim on the record. Shorter than the server's hold (studio.ts, GAME_HOLD_MS) and its idle timeout. */
export const MIC_HOLD_MS = 2000;

/** What a game's claim on the record says to the server (POST /api/studio/activity). */
export interface ClaimBody { playing?: boolean; game: "mic" | "record" | "again" | "none"; run: string }

export interface GameClaimDeps {
  send(body: ClaimBody): void;
  /** A fresh id for one run of a game. */
  newRun?: () => string;
  setInterval?: (fn: () => void, ms: number) => unknown;
  clearInterval?: (id: unknown) => void;
}

const randomRun = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * A game's claim on the record, renewed every MIC_HOLD_MS for as long as the game runs.
 *
 *   mic     the record waits while a game listens. Chromium's echo cancellation does not hear
 *           the record (squeezelite plays it outside the browser, research note 15 §3), so to
 *           the microphone a playing record is someone singing. He counts as playing throughout.
 *   record  a game plays his record itself (games/deck.ts), so the speaker waits.
 *   again   a bit of the record loops on the kiosk (maker.ts), so the speaker waits.
 *
 * Every run of a game has its own id, sent with each claim and with its end. The requests are
 * fire-and-forget, so a heartbeat sent just before the end can arrive after it; the server drops
 * anything from a run it has seen end (studio.ts, `createGameHold`). A page that dies simply
 * stops saying so, and the server's own timeout puts the record back.
 */
export function gameClaim(game: "mic" | "record" | "again", deps: GameClaimDeps) {
  const every = deps.setInterval ?? ((fn, ms) => setInterval(fn, ms));
  const clear = deps.clearInterval ?? ((id) => clearInterval(id as ReturnType<typeof setInterval>));
  const newRun = deps.newRun ?? randomRun;
  let timer: unknown = null, run: string | null = null;
  // Every claim holds the record quiet, so each one says he plays.
  const beat = (r: string) => deps.send({ playing: true, game, run: r });
  return {
    get on() { return run !== null; },
    /** The run in force, or null. */
    get run() { return run; },
    start() {
      if (run !== null) return;
      const r = (run = newRun());
      beat(r);
      timer = every(() => beat(r), MIC_HOLD_MS);
    },
    stop() {
      if (run === null) return;
      const r = run;
      run = null;
      clear(timer);
      timer = null;
      deps.send({ playing: false, game: "none", run: r });
    },
  };
}
