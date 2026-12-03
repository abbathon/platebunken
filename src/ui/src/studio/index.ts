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
import type { StudioEvent } from "./midi.ts";
import { setExtraSource } from "../visualiser.ts";
import { loadSamples } from "./samples.ts";
import { createMaker, type Maker } from "./maker.ts";
import { GAMES, type Devices, type Game, type GameDef, type GameHost, type GameId } from "./games/games.ts";

let engine: StudioEngine | null = null;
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

/** "Plata venter" is running: every report says so, and the server pauses the record for it. */
let waitGame = false;

/** Fire and forget, like every speaker call: the child never waits on the server. */
function report(playing: boolean): void {
  void fetch("/api/studio/activity", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(waitGame ? { playing, game: "venter" } : { playing }),
    // So the last "idle" still goes out when the page is being torn down.
    keepalive: true,
  }).catch(() => {});
  if (playing !== lastActive) {
    lastActive = playing;
    for (const fn of activityListeners) fn(playing);
  }
}

function handle(ev: StudioEvent): void {
  if (!engine) return;
  if (ev.kind === "button") {
    // The JP-1's six keys. Nothing is theirs yet (pads never control Platebunken's records,
    // plan §1), so a press is noted and goes no further: it makes no sound, does not bring the
    // studio up and does not count as playing.
    console.info(`[studio] key ${ev.index + 1}${ev.long ? " (long)" : ""}`);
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

/** The microphone's loudness, frame by frame, on the engine's own context. Never played out. */
async function listen(onLevel: (rms: number) => void): Promise<(() => void) | null> {
  const e = engine;
  if (!e || !navigator.mediaDevices?.getUserMedia) return null;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
  } catch { return null; }
  const src = e.ctx.createMediaStreamSource(stream);
  const an = e.ctx.createAnalyser();
  an.fftSize = 1024;
  src.connect(an);   // to the analyser only: his voice is measured, not played back
  const buf = new Float32Array(an.fftSize);
  let raf = 0;
  const tick = () => {
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const x of buf) sum += x * x;
    onLevel(Math.sqrt(sum / buf.length));
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    src.disconnect();
    for (const t of stream.getTracks()) t.stop();
  };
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
      if (on) e.keyOn(note, velocity, when);
      else e.keyOff(note, when);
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
      waitGame = on;
      if (!on) post("/api/studio/activity", { playing: false, game: "none" });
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

const checkMic = () => {
  void navigator.mediaDevices?.enumerateDevices?.().then((list) => {
    setDevices({ mic: list.some((d) => d.kind === "audioinput") });
  }).catch(() => {});
};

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

export function syncStudio(on: boolean): void {
  if (on === (engine !== null)) return;
  if (on) {
    try {
      engine = new StudioEngine();
    } catch (e) {
      // No Web Audio: no studio, and no error on screen.
      console.warn(`[studio] no audio: ${(e as Error).message}`);
      return;
    }
    const e = engine;
    void loadSamples(e.ctx, (s) => {
      if (engine !== e) return;          // turned off (or on again) while loading
      if (s.drums) e.setKit(0, s.drums);
      if (s.fun) e.setKit(1, s.fun);
      if (s.marimba) e.setKit(2, s.marimba);
      if (s.piano) e.setKeys(s.piano);
    });
    void createMaker(e).then((m) => {
      if (engine !== e) { m.stop(); return; }
      maker = m;
      m.onEcho((ev) => { for (const fn of echoListeners) fn(ev); });
      for (const fn of makerFns) fn(m);
    }).catch((err) => console.warn(`[studio] no maker: ${(err as Error).message}`));
    reporter = new ActivityReporter({ send: report, held: () => e.held });
    conn = studioConnection({ onEvent: handle, onDevices: (d) => setDevices(d) });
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
    navigator.mediaDevices?.removeEventListener?.("devicechange", checkMic);
    if (premiereTimer) { clearInterval(premiereTimer); premiereTimer = null; }
    conn?.stop();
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
