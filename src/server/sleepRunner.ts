/**
 * The sleep timer on her wall, "Siste plate" (plan §2, Veggen idea 5; research 16 §3).
 *
 * She presses the moon and the record that is on becomes the last one: it plays to its end,
 * the volume eases down over its last two minutes, and nothing comes after it. A station, a
 * podcast or a book has no end worth waiting for, so those stop after half an hour instead.
 * Research 16 §3 is why it is shaped like this: an ending at a natural stopping point, carried
 * by the device, with a picture of time passing and never a warning. The page draws a moon
 * setting from `progress`; no number of minutes leaves this file.
 *
 * It runs here and not in the page so that a reload, a frozen Chromium or a closed lid cannot
 * leave the music on all night. The timer is kept in the profile's settings under a key no
 * route can write (`sleepTimer`, outside settings.ts DEFAULTS), so it outlives a restart too.
 *
 * The fade is the alarm's, run backwards: `fadeLevel` (alarm/alarm.ts) takes the wake-up sound
 * from almost nothing up to her level and never above the room's ceiling; here the time left
 * is fed to it, so the same line is walked down. Like the alarm's fade-out, the speaker is
 * stopped first and her own level put back afterwards, for whatever she plays tomorrow.
 *
 * Nothing here throws into the loop: a speaker that will not answer is a log line.
 */
import type { DatabaseSync } from "node:sqlite";
import { FADE_UP_MS, fadeLevel } from "../alarm/alarm.ts";
import type { MassClient } from "../ma/client.ts";
import type { PlayerQueue } from "../ma/types.ts";
import { listProfiles, profileSettings, setProfileSettings } from "../store/profiles.ts";
import { ceilingFor, startFor } from "./ceiling.ts";
import { config } from "./config.ts";
import { queueState } from "./nowPlaying.ts";
import { load } from "./settings.ts";
import * as speaker from "./speaker.ts";

export const SLEEP_TICK_MS = 5_000;
/** How long the volume takes to ease down at the end. */
export const FADE_MS = 2 * 60_000;
/** What has no end (radio) or no end tonight (a book) stops after this. */
export const RADIO_MS = 30 * 60_000;
/** A wall left dark is given back to the day after this, if nobody touched it. */
export const ASLEEP_KEEP_MS = 12 * 3600_000;

const KEY = "sleepTimer";

export type SleepMode = "record" | "time";

export interface SleepView {
  /** The timer is running: the moon is on its way down. */
  on: boolean;
  mode: SleepMode | null;
  /** 0 when she pressed the moon, 1 when the music stops. A picture's position, never minutes. */
  progress: number;
  /** The last two minutes: the volume is on its way down. */
  fading: boolean;
  /** It ran out: the music has stopped and the wall is dark and still until she touches it. */
  asleep: boolean;
}

interface Timer {
  mode: SleepMode;
  player: string;
  startedAt: number;
  /** time: when it stops. */
  endsAt: number | null;
  /** record: the album that is the last one, and how far into its queue she was when she said so. */
  album: string | null;
  from: number;
  /** record: the last song has been reached (a queue that starts over after it is stopped). */
  lastSeen: boolean;
  progress: number;
  /** Her volume before the fade began; null until it has. */
  restore: number | null;
  fading: boolean;
  asleepAt: number | null;
}

/** The room, as the timer uses it. The server passes Music Assistant; the tests pass a fake. */
export interface SleepRoom {
  /**
   * null: Music Assistant answered and this player has no queue. Throws when Music Assistant
   * cannot be asked at all, which is not the same: then nothing is known about the record.
   */
  queue(player: string): Promise<PlayerQueue | null>;
  volume(player: string): Promise<number | null>;
  setVolume(player: string, level: number): Promise<void>;
  pause(player: string): Promise<void>;
}

type Ma = (Pick<MassClient, "command" | "queue"> & Partial<Pick<MassClient, "player">>) | null;

/** `ma` answers null when Music Assistant is not configured or will not answer. */
export function maSleepRoom(ma: () => Promise<Ma> | null): SleepRoom {
  const client = async () => { try { return (await ma()) ?? null; } catch { return null; } };
  const need = async () => { const c = await client(); if (!c) throw new Error("Music Assistant is not reachable"); return c; };
  return {
    queue: async (p) => (await need()).queue(p) ?? null,
    volume: async (p) => (await client())?.player?.(p)?.volume_level ?? null,
    setVolume: async (p, level) => { await (await need()).command("players/cmd/volume_set", { player_id: p, volume_level: Math.round(level) }); },
    pause: async (p) => { await (await need()).command("players/cmd/pause", { player_id: p }); },
  };
}

export interface SleepRunner {
  /** The moon pressed. false when nothing is on to stop. */
  start(profileId: string, now?: number): Promise<boolean>;
  /** The moon pressed again, or a key on a sleeping wall. Puts her volume back if it was fading. */
  cancel(profileId: string): Promise<void>;
  view(profileId: string): SleepView;
  /**
   * When a running timer stops, for the parent (haBridge.ts): known only for the half hour of a
   * station or a book. A record ends when it ends, so null. Never sent to her page.
   */
  endsAt(profileId: string): number | null;
  tick(now?: number): Promise<void>;
}

const OFF: SleepView = Object.freeze({ on: false, mode: null, progress: 0, fading: false, asleep: false });

const isTimer = (v: unknown): v is Timer => {
  const t = v as Partial<Timer> | null;
  return !!t && typeof t === "object" && (t.mode === "record" || t.mode === "time") && typeof t.player === "string"
    && Number.isFinite(t.startedAt) && Number.isFinite(t.from) && Number.isFinite(t.progress);
};

/** How far through its queue a speaker is: the song's number plus how much of it has played. */
function placeIn(q: PlayerQueue, nowSec: number): { at: number; leftMs: number | null; last: boolean } {
  const index = q.current_index ?? 0;
  const duration = Number(q.current_item?.media_item?.duration ?? q.current_item?.duration);
  let elapsed = Number(q.elapsed_time) || 0;
  if (q.state === "playing" && Number.isFinite(q.elapsed_time_last_updated)) elapsed += Math.max(0, nowSec - q.elapsed_time_last_updated);
  const known = Number.isFinite(duration) && duration > 0;
  return {
    at: index + (known ? Math.min(1, elapsed / duration) : 0),
    leftMs: known ? Math.max(0, duration - elapsed) * 1000 : null,
    last: index >= q.items - 1,
  };
}

export function createSleepRunner(
  db: DatabaseSync, room: SleepRoom,
  opts: { playerOf?: (profileId: string) => string } = {},
): SleepRunner {
  const playerOf = opts.playerOf
    ?? ((pid: string) => (pid === config.profile.id ? speaker.target() : load(db, pid).playerId ?? ""));
  const log = (pid: string, m: string) => console.log(`[sleep] ${pid}: ${m}`);
  let busy = false;

  const read = (pid: string): Timer | null => {
    const v = profileSettings(db, pid)[KEY];
    return isTimer(v) ? v : null;
  };
  const write = (pid: string, t: Timer | null) => setProfileSettings(db, pid, { [KEY]: t });

  /** Her own level back, never above her room's ceiling if something else left it higher. */
  async function restore(pid: string, t: Timer): Promise<void> {
    if (t.restore === null) return;
    await room.setVolume(t.player, Math.min(t.restore, ceilingFor(db, pid))).catch((e) => log(pid, `volume back: ${(e as Error).message}`));
  }

  /** The end: silence first, then her level, and the wall is left dark. */
  async function finish(pid: string, t: Timer, now: number, playing: boolean): Promise<void> {
    if (playing) await room.pause(t.player).catch((e) => log(pid, `stop: ${(e as Error).message}`));
    await restore(pid, t);
    write(pid, { ...t, progress: 1, fading: false, restore: null, asleepAt: now });
    log(pid, "asleep");
  }

  async function fade(pid: string, t: Timer, leftMs: number): Promise<Timer> {
    const next: Timer = t.fading ? t : { ...t, fading: true, restore: (await room.volume(t.player).catch(() => null)) ?? startFor(db, pid) };
    // The alarm's own line, walked down: FADE_MS left is her level, nothing left is almost nothing.
    const level = fadeLevel(leftMs * (FADE_UP_MS / FADE_MS), next.restore!, ceilingFor(db, pid));
    await room.setVolume(t.player, level).catch((e) => log(pid, `fade: ${(e as Error).message}`));
    return next;
  }

  async function tickOne(pid: string, now: number): Promise<void> {
    const t = read(pid);
    if (!t) return;
    let q: PlayerQueue | null;
    try {
      q = await room.queue(t.player);
    } catch {
      // Music Assistant cannot be asked (a restart while it is away, say). Unknown is not "the
      // record ended": deciding now would leave the wall asleep and her music on all night, so
      // a running timer waits for the next tick. A sleeping one still lets the night run out.
      if (t.asleepAt === null) return;
      q = null;
    }
    const sounding = q?.state === "playing";
    if (t.asleepAt !== null) {
      // Something plays again (she chose it, or the alarm rang), or the night is long over.
      if (sounding || now - t.asleepAt > ASLEEP_KEEP_MS) write(pid, null);
      return;
    }
    if (t.mode === "time") {
      const left = t.endsAt! - now;
      if (left <= 0) return finish(pid, t, now, sounding);
      let next: Timer = { ...t, progress: Math.max(0, Math.min(1, (now - t.startedAt) / (t.endsAt! - t.startedAt))) };
      if (left <= FADE_MS && sounding) next = await fade(pid, next, left);
      return write(pid, next);
    }
    // The record ended by itself, or was stopped: that was the last one.
    if (!q || !q.current_item || (q.state !== "playing" && q.state !== "paused")) return finish(pid, t, now, false);
    const album = q.current_item.media_item?.album?.uri ?? null;
    if (album !== t.album) {
      // She put on something else. This record was not the last after all.
      await restore(pid, t);
      write(pid, null);
      return log(pid, "another record was put on; the timer is off");
    }
    const place = placeIn(q, now / 1000);
    // A queue set to repeat starts over after its last song: that is the end too.
    if (t.lastSeen && !place.last) return finish(pid, t, now, sounding);
    const span = Math.max(0.001, q.items - t.from);
    let next: Timer = { ...t, lastSeen: t.lastSeen || place.last, progress: Math.max(t.progress, Math.min(1, (place.at - t.from) / span)) };
    if (place.last && place.leftMs !== null && place.leftMs <= FADE_MS && sounding) next = await fade(pid, next, place.leftMs);
    write(pid, next);
  }

  return {
    async start(pid, now = Date.now()) {
      const player = playerOf(pid);
      const q = player ? await room.queue(player).catch(() => null) : null;
      // A record MA stopped after a long pause is still hers to end: the wall then goes dark at the next tick.
      if (!q || !q.current_item || queueState(q, now / 1000) === "idle") return false;
      const had = read(pid);
      if (had && had.asleepAt === null) return true; // already running: pressing twice in a row is not a restart
      const album = q.current_item.media_item?.album?.uri ?? null;
      const base = { player, startedAt: now, lastSeen: false, progress: 0, restore: null, fading: false, asleepAt: null };
      write(pid, album
        ? { ...base, mode: "record", endsAt: null, album, from: placeIn(q, now / 1000).at }
        : { ...base, mode: "time", endsAt: now + RADIO_MS, album: null, from: 0 });
      log(pid, album ? "last record" : "stops in half an hour");
      return true;
    },
    async cancel(pid) {
      const t = read(pid);
      if (!t) return;
      if (t.asleepAt === null) await restore(pid, t);
      write(pid, null);
    },
    view(pid) {
      // As of the last tick, a few seconds ago at most: the page eases the moon between answers.
      const t = read(pid);
      if (!t) return OFF;
      if (t.asleepAt !== null) return { on: false, mode: t.mode, progress: 1, fading: false, asleep: true };
      return { on: true, mode: t.mode, progress: t.progress, fading: t.fading, asleep: false };
    },
    endsAt(pid) {
      const t = read(pid);
      return t && t.asleepAt === null && t.mode === "time" ? t.endsAt : null;
    },
    async tick(now = Date.now()) {
      if (busy) return; // a slow MA must not stack ticks on top of each other
      busy = true;
      try {
        for (const p of listProfiles(db)) {
          await tickOne(p.id, now).catch((e) => log(p.id, `tick: ${(e as Error).message}`));
        }
      } finally {
        busy = false;
      }
    },
  };
}
