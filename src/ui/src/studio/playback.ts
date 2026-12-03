/**
 * Playing one of his tracks back (plan §9a): a small lookahead scheduler. Events within the
 * next 200 ms are handed on with their exact times, so a long track never creates all its
 * voices at once.
 *
 * **The newest tap wins.** Fetching a track takes a moment, and he taps fast. Every start and
 * every stop takes a new generation number; whatever was waiting on an older one finds it has
 * been overtaken when it wakes and does nothing. Each playback owns its timer and clears that
 * one itself, so no timer is ever left running with nobody holding it.
 *
 * Pure apart from what is injected, so playback.test.ts drives it under node.
 */
import type { TakeEvent } from "./pattern.ts";

export interface LoadedTrack { events: TakeEvent[]; lengthS: number }

export const TICK_MS = 50;
const HORIZON_S = 0.2;
const LEAD_S = 0.1;

export interface TrackPlayerDeps<T extends LoadedTrack> {
  /** The audio clock, in seconds. */
  now(): number;
  /** Fetch a track and whatever it needs to sound; null if it cannot be had. */
  load(id: string): Promise<T | null>;
  /** Sound one event at `when` (audio clock). */
  sound(track: T, e: TakeEvent, when: number): void;
  /** Let go of every held note. */
  allOff(): void;
  /** `playing` changed. */
  changed(): void;
  setInterval?: (fn: () => void, ms: number) => unknown;
  clearInterval?: (id: unknown) => void;
}

export interface TrackPlayer {
  /** The track playing now, or null. A track still being fetched is not playing yet. */
  readonly playing: string | null;
  /** A tap on a track: play it, or stop it if it is the one playing. */
  toggle(id: string): Promise<void>;
  stop(): void;
}

export function createTrackPlayer<T extends LoadedTrack>(deps: TrackPlayerDeps<T>): TrackPlayer {
  const every = deps.setInterval ?? ((fn, ms) => setInterval(fn, ms));
  const clear = deps.clearInterval ?? ((id) => clearInterval(id as ReturnType<typeof setInterval>));
  let generation = 0;
  let current: { id: string; timer: unknown } | null = null;

  function stop(): void {
    generation++;                 // whatever is still being fetched has been overtaken
    if (!current) return;
    clear(current.timer);
    current = null;
    deps.allOff();
    deps.changed();
  }

  async function toggle(id: string): Promise<void> {
    if (current?.id === id) return stop();
    stop();
    const mine = generation;
    let track: T | null;
    try { track = await deps.load(id); } catch { track = null; }
    if (mine !== generation || !track) return;

    const t = track, start = deps.now() + LEAD_S;
    let i = 0;
    const tick = () => {
      // Never true while this timer is cleared with its playback; kept so that a timer can
      // only ever end itself, whatever else changes here later.
      if (mine !== generation) return void clear(timer);
      const horizon = deps.now() + HORIZON_S;
      while (i < t.events.length && start + t.events[i].t <= horizon) {
        const e = t.events[i++];
        deps.sound(t, e, start + e.t);
      }
      if (deps.now() > start + t.lengthS) stop();
    };
    const timer = every(tick, TICK_MS);
    current = { id, timer };
    tick();
    if (mine === generation) deps.changed();
  }

  return {
    get playing() { return current?.id ?? null; },
    toggle,
    stop,
  };
}
