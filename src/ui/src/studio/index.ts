/**
 * The studio, switched on and off by the parent's setting (`studioEnabled`, default off).
 *
 * Off — the default — means none of this exists: no AudioContext, no socket to the MIDI
 * helper, no listener. The record player he uses today is exactly what it was.
 *
 * On, it plays what the pads and the keyboard send, tells the server when he starts and stops
 * playing (for duck/pause), and lends the visualiser what it plays. Everything played — from
 * the hardware, or from a pad tapped on the studio screen (`studioInput`) — goes one way:
 * engine, activity report, then the page's listeners (`onStudioEvent`), which is how the
 * studio screen lights up and how a hit on the crate brings the screen up (main.ts).
 * Pads never control Platebunken's records (plan §1).
 */
import { StudioEngine } from "./engine.ts";
import { studioConnection, type StudioConnection } from "./connection.ts";
import { ActivityReporter } from "./activity.ts";
import { PAD_MAP, roleOf, withKnobModes, type Bank, type MidiDevice, type StudioEvent } from "./midi.ts";
import { gameClaim, inputLister, openMic, pickMic, type InputDevice } from "./mic.ts";
import { createMonitorClient, type MonitorClient, type MonitorFacts } from "./monitor.ts";
import { setExtraSource } from "../visualiser.ts";
import { loadSamples } from "./samples.ts";
import { cycleKit } from "./voices.ts";
import type { PadKit } from "./synth.ts";
import { createMaker, type Maker } from "./maker.ts";
import { GAMES, type Devices, type Game, type GameDef, type GameHost, type GameId } from "./games/games.ts";

let engine: StudioEngine | null = null;
/** The JP-1's ‹: "again!" (maker.ts). The album playing names the clip's cover on his shelf. */
export function studioAgain(albumUri: string | null): Promise<boolean> {
  return maker ? maker.again(albumUri) : Promise.resolve(false);
}

/** Each bank's loaded kits by slot (samples.ts KITS), for › to step through. */
let kitSlots: PadKit[][] = [[], [], []];

/**
 * The next kit on a bank (the JP-1's ›): its loaded kits in order, with his chop first on bank 2
 * while there is one. Returns where it is now, for the screen, or null with nothing to step to.
 */
export function nextStudioKit(bank: Bank): { at: number; of: number } | null {
  if (!engine) return null;
  const options = [...(bank === 1 && engine.chopKit ? [engine.chopKit] : []), ...kitSlots[bank].filter(Boolean)];
  const next = cycleKit(options, engine.kit(bank));
  if (!next || options.length < 2) return null;
  engine.selectKit(bank, next.kit);
  return { at: next.at, of: options.length };
}

/** The speaker's volume and ceiling (0..1 of Music Assistant's 0..100) and the mix: the pads follow the record's. */
let volume = { level: 0.15, mix: 0, ceiling: 0.5 };

/** The page's volume or the mix changed (his blocks, the speaker after a reload, the mix control). */
export function setStudioVolume(level: number, mix: number, ceiling: number): void {
  volume = { level, mix, ceiling };
  engine?.setVolume(level, mix, ceiling);
}
let conn: StudioConnection | null = null;
let reporter: ActivityReporter | null = null;
let maker: Maker | null = null;
const makerFns = new Set<(m: Maker | null) => void>();
const echoListeners = new Set<(e: StudioEvent) => void>();

/** The chop, loop, grid and tracks (maker.ts), once loaded; null while the studio is off. */
export const studioMaker = (): Maker | null => maker;

/** Hear when the maker arrives or goes. */
export function onStudioMaker(fn: (m: Maker | null) => void): () => void {
  makerFns.add(fn);
  return () => makerFns.delete(fn);
}

/**
 * Hits the loop or a playing track sounds, for the screen to light. Not his own hits: these never
 * bring the studio up, and never count as him playing (a loop left running must not keep the
 * record ducked).
 */
export function onStudioEcho(fn: (e: StudioEvent) => void): () => void {
  echoListeners.add(fn);
  return () => echoListeners.delete(fn);
}

const eventListeners = new Set<(e: StudioEvent) => void>();
const activityListeners = new Set<(active: boolean) => void>();

/** Hear every instrument event while the studio is on. Returns the unsubscribe. */
export function onStudioEvent(fn: (e: StudioEvent) => void): () => void {
  eventListeners.add(fn);
  return () => eventListeners.delete(fn);
}

/** Hear when he starts and stops counting as playing (what the server is told). */
export function onStudioActivity(fn: (active: boolean) => void): () => void {
  activityListeners.add(fn);
  return () => activityListeners.delete(fn);
}

/** Whether he is playing, as the server has been told. False while the studio is off. */
export const studioActive = (): boolean => reporter?.active ?? false;

let lastActive = false;

const sendActivity = (body: { playing?: boolean; game?: string; run?: string }): void => {
  void fetch("/api/studio/activity", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    // So the last "idle" still goes out when the page is being torn down.
    keepalive: true,
  }).catch(() => {});
};

/**
 * A game is listening through the microphone: the record waits until it ends (mic.ts). The
 * browser's echo cancellation does not hear the record, so it must not be in the room.
 */
const listening = gameClaim("mic", { send: sendActivity });

/**
 * "Plata venter" is running: the record plays while he plays and waits when he stops. Every
 * report says so, and between reports a heartbeat does (he may sit still for a long time, and
 * the server lets a game it has not heard from go: studio.ts, GAME_HOLD_MS).
 */
const waiting = gameClaim("venter", { send: sendActivity });
/** A bit of the record looping ("again", his clips): the record waits until it stops (maker.ts). */
const againHold = gameClaim("again", { send: sendActivity });

/** Fire and forget, like every speaker call: the child never waits on the server. */
function report(playing: boolean): void {
  // While a game listens he counts as playing whatever his hands do: an "idle" between two
  // pad hits must not start the record under the microphone.
  sendActivity(listening.run ? { playing: true, game: "mic", run: listening.run }
    : waiting.run ? { playing, game: "venter", run: waiting.run } : { playing });
  if (playing !== lastActive) {
    lastActive = playing;
    for (const fn of activityListeners) fn(playing);
  }
}

function handle(ev: StudioEvent): void {
  if (!engine) return;
  if (ev.kind === "knob" && ev.bank === 1 && ev.index === 0) {
    // KNOB BANK 2's first knob is the mix (main.ts): no effect, no sound.
    for (const fn of eventListeners) fn(ev);
    return;
  }
  if (ev.kind === "button") {
    // The JP-1's transport keys (midi.ts PAD_MAP): the page's listeners alone decide (main.ts,
    // the studio screen's loop and record). They never control Platebunken's records (plan §1),
    // make no sound, do not bring the studio up and do not count as playing.
    for (const fn of eventListeners) fn(ev);
    return;
  }
  // A game may take a hit for itself (Lysrutenett: the pads set steps instead of playing).
  const taken = game?.g.capture?.(ev) ?? false;
  if (!taken) {
    engine.play(ev);
    maker?.played(ev);
  }
  game?.g.input?.(ev);
  if (ev.kind === "pad" || (ev.kind === "key" && ev.on)) reporter?.played();
  for (const fn of eventListeners) fn(ev);
}

// ── the games (games/games.ts, plan §9b) ─────────────────────────────

let devices: Devices = { pads: false, keys: false, mic: false };
let game: { id: GameId; g: Game } | null = null;
const gameFns = new Set<() => void>();
const gamesChanged = () => { for (const fn of gameFns) fn(); };

/** Hear when a game starts or stops, or what is plugged in changes. */
export function onStudioGames(fn: () => void): () => void {
  gameFns.add(fn);
  return () => gameFns.delete(fn);
}

/** The games the parent switched on whose hardware is here now, in their fixed order. */
export const availableGames = (enabled: readonly string[]): GameDef[] =>
  engine ? GAMES.filter((g) => enabled.includes(g.id) && g.needs(devices)) : [];
export const activeGame = (): GameId | null => game?.id ?? null;

/** What a game shows, which only the screen can do. main.ts passes the studio screen's. */
export type GameUi = Pick<GameHost, "target" | "targetKeys" | "turn" | "stage" | "bloom" | "setBank">;

let lightAt = 0;
const post = (url: string, payload: unknown) => void fetch(url, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
}).catch(() => {});

/** The studio's microphone while it is plugged in (mic.ts `pickMic`), and every input's name. */
let micDevice: InputDevice | null = null;
let micLabels: string[] = [];

/**
 * The microphone's loudness, frame by frame, on the engine's own context. Never played out.
 * The stop comes back at once (mic.ts `openMic`): a game stopped before the microphone has
 * opened lets go of it the moment it does. The record waits for as long as this listens.
 */
function listen(onLevel: (rms: number) => void): () => void {
  const mic = micDevice, media = navigator.mediaDevices;
  if (!engine || !mic || !media?.getUserMedia) return () => {};
  listening.start();
  const stop = openMic({
    getUserMedia: (c) => media.getUserMedia(c),
    context: () => engine?.ctx ?? null,
    requestFrame: (fn) => requestAnimationFrame(fn),
    cancelFrame: (id) => cancelAnimationFrame(id),
  }, mic.deviceId, onLevel);
  return () => { stop(); listening.stop(); };
}

function hostFor(ui: GameUi): GameHost | null {
  const e = engine, m = maker;
  if (!e || !m) return null;
  const echo = (ev: StudioEvent, when?: number) => {
    const ms = when === undefined ? 0 : Math.max(0, (when - e.ctx.currentTime) * 1000);
    setTimeout(() => { for (const fn of echoListeners) fn(ev); }, ms);
  };
  return {
    ...ui,
    now: () => e.ctx.currentTime,
    bpm: () => m.view().bpm,
    pad(bank, index, velocity, when) {
      e.pad(bank, index, velocity, when);
      echo({ kind: "pad", bank, index, velocity }, when);
    },
    key(note, velocity, on, when) {
      if (on) e.keyOn(note, velocity, when, "played");
      else e.keyOff(note, when, "played");
      echo({ kind: "key", note, velocity, on }, when);
    },
    addLayer: (hits) => m.addHits(hits),
    grid: (on) => m.setGrid(on),
    gridStep: (step) => m.gridTap(step),
    light(level) {
      // The server spaces the changes too; this only saves it a request per hit.
      if (performance.now() - lightAt < 250) return;
      lightAt = performance.now();
      post("/api/studio/light", { level });
    },
    lightRestore: () => post("/api/studio/light", { restore: true }),
    waitGame(on) {
      // Said at once, so the record waits from the start if he is not playing yet; then a
      // heartbeat that keeps the claim alive and says nothing about him (mic.ts, gameClaim).
      if (on) waiting.start(studioActive());
      else waiting.stop();
    },
    listen,
    devices: () => devices,
    rand: Math.random,
  };
}

/** Start a game (stopping any other). Nothing if the studio is off or the game is not here. */
export function startGame(id: GameId, ui: GameUi): void {
  stopGame();
  const def = GAMES.find((g) => g.id === id);
  const host = hostFor(ui);
  if (!def || !host || !def.needs(devices)) return;
  game = { id, g: def.start(host) };
  gamesChanged();
}

export function stopGame(): void {
  if (!game) return;
  const g = game.g;
  game = null;
  g.stop();
  gamesChanged();
}

function setDevices(d: Partial<Devices>): void {
  devices = { ...devices, ...d };
  // A game whose instrument was pulled out stops; the others carry on.
  if (game && !GAMES.find((x) => x.id === game!.id)!.needs(devices)) stopGame();
  gamesChanged();
}

/** What the parent configured for the studio's hardware (settings `studioMic`, `studioKnobs`). */
export interface StudioConfig {
  /** Part of the microphone's name; empty takes the plugged-in one, never the laptop's own. */
  mic: string;
  /** Each knob's encoding, knob 1 first (midi.ts `KnobMode`); anything else is absolute. */
  knobs: readonly unknown[];
}
let config: StudioConfig = { mic: "", knobs: [] };

/**
 * A microphone game is offered only while THE studio's microphone is plugged in — not while
 * any input exists: the laptop has one of its own, switched off at the mixer, that would only
 * ever hear silence.
 */
let listInputs: (() => Promise<readonly InputDevice[]>) | null = null;
const checkMic = () => {
  const media = navigator.mediaDevices;
  if (!media?.enumerateDevices || !media.getUserMedia) return;
  // Names first (mic.ts, inputLister): without them the studio's microphone cannot be told
  // from the laptop's own. One lister for the page, so the microphone is asked for once.
  listInputs ??= inputLister({
    enumerateDevices: () => media.enumerateDevices(),
    getUserMedia: (c) => media.getUserMedia(c),
  });
  void listInputs().then((list) => {
    if (!engine) return;
    micLabels = list.filter((d) => d.kind === "audioinput" && d.label).map((d) => d.label);
    micDevice = pickMic(list, config.mic);
    setDevices({ mic: micDevice !== null });
    monitor?.soon();
  }).catch(() => {});
};

// ── the parent's monitor (monitor.ts, /admin → Oppsett → Studio) ─────

let monitor: MonitorClient | null = null;
let cables: MidiDevice[] = [];

const monitorFacts = (): MonitorFacts => {
  const c = engine?.ctx;
  return {
    devices: cables.map((d) => ({ id: d.id, name: d.name, port: d.port ?? "", role: roleOf(d.name) })),
    mics: micLabels,
    mic: micDevice?.label ?? null,
    audio: c ? { baseLatency: c.baseLatency ?? null, outputLatency: c.outputLatency ?? null, sampleRate: c.sampleRate } : null,
  };
};

/**
 * What the browser believes its own latency is, once, a moment after the studio starts
 * (`outputLatency` is 0 until audio has run). Research note 15 §1: log it, but trust the
 * acoustic measurement. /admin's monitor shows the same numbers live.
 */
function logLatency(e: StudioEngine): void {
  setTimeout(() => {
    if (engine !== e) return;
    const ms = (s: number | undefined) => (typeof s === "number" ? `${(s * 1000).toFixed(1)} ms` : "unknown");
    console.info(`[studio] audio latency as the browser reports it: base ${ms(e.ctx.baseLatency)}, output ${ms(e.ctx.outputLatency)}, at ${e.ctx.sampleRate} Hz`);
  }, 3000);
}

// ── Premiere (research/14 #9): his loop, left playing, gets announced, now and then ──

let premiereOn = false;
let premiereTimer: ReturnType<typeof setInterval> | null = null;
let premiered = false;

/** The parent's switch for "Premiere". The server also keeps it from coming twice in a row. */
export function setPremiere(on: boolean): void {
  premiereOn = on;
}

function watchPremiere(): void {
  if (premiereTimer) return;
  premiereTimer = setInterval(() => {
    const left = maker?.loopLeftFor() ?? -1;
    if (left < 0) { premiered = false; return; }
    // He built a loop and stepped back to listen: once per loop, unannounced.
    if (premiereOn && !premiered && left > 12) {
      premiered = true;
      post("/api/studio/premiere", {});
    }
  }, 2000);
}

/** An event from the studio screen itself: a pad tapped on screen. Nothing when the studio is off. */
export function studioInput(ev: StudioEvent): void {
  handle(ev);
}

/** Off the kiosk a context made before a tap starts suspended; any tap wakes it. */
const wake = () => engine?.wake();

/**
 * `hardware` is read when the studio is turned on. Settings reach a kiosk page when it loads,
 * so a change in /admin takes effect at the reload /admin offers.
 */
export function syncStudio(on: boolean, hardware?: StudioConfig): void {
  if (on === (engine !== null)) return;
  if (on) {
    config = hardware ?? { mic: "", knobs: [] };
    try {
      engine = new StudioEngine();
      engine.setVolume(volume.level, volume.mix, volume.ceiling);
    } catch (e) {
      // No Web Audio: no studio, and no error on screen.
      console.warn(`[studio] no audio: ${(e as Error).message}`);
      return;
    }
    const e = engine;
    kitSlots = [[], [], []];
    void loadSamples(e.ctx, (s) => {
      if (engine !== e) return;          // turned off (or on again) while loading
      if ("piano" in s) { e.setKeys(s.piano); return; }
      kitSlots[s.bank][s.slot] = s.kit;
      if (s.slot === 0) e.setKit(s.bank, s.kit);
    });
    void createMaker(e, { hold: (on) => (on ? againHold.start() : againHold.stop()) }).then((m) => {
      if (engine !== e) { m.stop(); return; }
      maker = m;
      m.onEcho((ev) => { for (const fn of echoListeners) fn(ev); });
      for (const fn of makerFns) fn(m);
    }).catch((err) => console.warn(`[studio] no maker: ${(err as Error).message}`));
    reporter = new ActivityReporter({ send: report, held: () => e.held });
    monitor = createMonitorClient({
      post: async (body) => {
        const r = await fetch("/api/studio/monitor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        return r.ok ? (await r.json()) as { monitor?: boolean } : null;
      },
      facts: monitorFacts,
    });
    conn = studioConnection({
      onEvent: handle,
      onDevices: (d) => setDevices(d),
      onDeviceList: (list) => { cables = list; monitor?.soon(); },
      onRaw: (m, from) => monitor?.raw(m, from),
      map: withKnobModes(PAD_MAP, config.knobs),
    });
    monitor.start();
    logLatency(e);
    checkMic();
    navigator.mediaDevices?.addEventListener?.("devicechange", checkMic);
    watchPremiere();
    conn.start();
    setExtraSource((bands, wave) => e.readBands(bands, wave));
    addEventListener("pointerdown", wake, { capture: true, passive: true });
  } else {
    removeEventListener("pointerdown", wake, { capture: true });
    setExtraSource(null);
    // Stopping the connection lets go of every held key, through `handle`, so the screen's
    // held keys are released too; the engine is still there to hear it.
    stopGame();
    // A game ends its own claims; these only make sure no claim outlives the studio.
    waiting.stop();
    listening.stop();
    againHold.stop();
    navigator.mediaDevices?.removeEventListener?.("devicechange", checkMic);
    if (premiereTimer) { clearInterval(premiereTimer); premiereTimer = null; }
    conn?.stop();
    monitor?.stop();
    monitor = null;
    cables = [];
    micDevice = null;
    micLabels = [];
    devices = { pads: false, keys: false, mic: false };
    maker?.stop();
    maker = null;
    for (const fn of makerFns) fn(null);
    reporter?.stop();
    void engine?.close();
    conn = null;
    reporter = null;
    engine = null;
  }
}
