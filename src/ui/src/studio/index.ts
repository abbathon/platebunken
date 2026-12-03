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

/** Fire and forget, like every speaker call: the child never waits on the server. */
function report(playing: boolean): void {
  void fetch("/api/studio/activity", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ playing }),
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
  engine.play(ev);
  maker?.played(ev);
  if (ev.kind === "pad" || (ev.kind === "key" && ev.on)) reporter?.played();
  for (const fn of eventListeners) fn(ev);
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
    conn = studioConnection({ onEvent: handle });
    conn.start();
    setExtraSource((bands, wave) => e.readBands(bands, wave));
    addEventListener("pointerdown", wake, { capture: true, passive: true });
  } else {
    removeEventListener("pointerdown", wake, { capture: true });
    setExtraSource(null);
    // Stopping the connection lets go of every held key, through `handle`, so the screen's
    // held keys are released too; the engine is still there to hear it.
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
