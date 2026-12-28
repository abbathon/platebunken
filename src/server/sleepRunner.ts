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
 * One of her own lists (songLists.ts) is one thing she put on, as a record is, so the list is the
 * last one: it plays to its end with the same fade, though every song in it is from another record
 * (that used to read as "she put on something else", and up to 60 songs played on, review N8). A list
 * can be three hours long, which is no end tonight. So once the half hour is over, the song that plays
 * is the last: still an ending at the end of something, and never in the middle of a song.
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
 * "Stopped" is what the speaker says, not what it was told (silence.ts). While it still plays, the
 * level stays at almost nothing, the moon stays on, and every tick asks again; the wall is asleep
 * only when the room is quiet (review C3).
 *
 * Nothing here throws into the loop: a speaker that will not answer is a log line, said once. The
 * timers are kept in memory with the store as their copy, so a disk that is full (review B2) does not
 * leave the music on.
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
import { silence } from "./silence.ts";
import * as speaker from "./speaker.ts";
import { sayOnce, type SayOnce } from "./steady.ts";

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
  /** record: the album of the song that plays, and how far into its queue she was when she said so. */
  album: string | null;
  from: number;
  /** The queue as last seen, to tell its next song from something else put on in its place. */
  seen?: Seen;
  /** The songs are from more than one record: a list. */
  list?: boolean;
  /** list: the song that played when the half hour was over, and the one that is the last. */
  overIn?: string | null;
  lastSong?: string | null;
  /** record: the last song has been reached (a queue that starts over after it is stopped). */
  lastSeen: boolean;
  progress: number;
  /** Her volume before the fade began; null until it has. */
  restore: number | null;
  fading: boolean;
  /**
   * The end has come: only silence is wanted now, and the speaker still plays. The count of what had
   * been put on by then (`plays`): what she puts on after it is not the timer's to stop.
   */
  ending?: number | null;
  asleepAt: number | null;
}

/** `songs`: the queue items she has been through lately, so that going back is not something new. */
interface Seen { songs: string[]; next: string | null; index: number; items: number; plays: number }
const SONGS_KEPT = 10;
/** The moon does not go all the way down by the clock: only when the last song does. */
const NEARLY = 0.95;
/** The fade's own last step, and where the level stays while a pause is not obeyed. */
const ALMOST_NOTHING = 1;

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
  /** How many times something has been put on, on this player (speaker.ts). */
  plays?(player: string): number;
  /** What became of what was put on after the first `since`. Without it, all of it plays. */
  putOn?(player: string, since: number): speaker.PutOn;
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
    plays: speaker.playsOn,
    putOn: speaker.putOnSince,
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
  opts: { playerOf?: (profileId: string) => string; wait?: (ms: number) => Promise<void> } = {},
): SleepRunner {
  const playerOf = opts.playerOf
    ?? ((pid: string) => (pid === config.profile.id ? speaker.target() : load(db, pid).playerId ?? ""));
  const log = (pid: string, m: string) => console.log(`[sleep] ${pid}: ${m}`);
  const says = new Map<string, SayOnce>();
  /** For what may go wrong at every tick. */
  const say = (pid: string): SayOnce => {
    if (!says.has(pid)) says.set(pid, sayOnce((m) => log(pid, m)));
    return says.get(pid)!;
  };
  let busy = false;

  const playsOn = (player: string) => room.plays?.(player) ?? 0;
  /** What she has put on since. A record Music Assistant refused is nothing: what plays is what the moon is on. */
  const putOnSince = (player: string, since: number): speaker.PutOn =>
    room.putOn ? room.putOn(player, since) : playsOn(player) !== since ? "hers" : null;
  const timers = new Map<string, Timer | null>();
  const read = (pid: string): Timer | null => {
    if (!timers.has(pid)) {
      const v = profileSettings(db, pid)[KEY];
      // From before a restart: the count of what was put on started over with the server.
      const plays = isTimer(v) ? playsOn(v.player) : 0;
      timers.set(pid, isTimer(v) ? { ...v, ending: typeof v.ending === "number" ? plays : null, ...(v.seen ? { seen: { ...v.seen, plays } } : {}) } : null);
    }
    return timers.get(pid) ?? null;
  };
  const write = (pid: string, t: Timer | null): void => {
    timers.set(pid, t);
    try { setProfileSettings(db, pid, { [KEY]: t }); } catch (e) { say(pid).fault(`the timer is not kept over a restart: ${(e as Error).message}`); }
  };
  /** The timer's next state, unless she took it back (or set another) while the speaker was asked. */
  const step = (pid: string, was: Timer, next: Timer | null): boolean => {
    if (read(pid)?.startedAt !== was.startedAt) return false;
    write(pid, next);
    return true;
  };

  /** Her own level back, never above her room's ceiling if something else left it higher. True when it is. */
  async function restore(pid: string, t: Timer): Promise<boolean> {
    if (t.restore === null) return true;
    try {
      await room.setVolume(t.player, Math.min(t.restore, ceilingFor(db, pid)));
      return true;
    } catch (e) {
      say(pid).fault(`volume back: ${(e as Error).message}`);
      return false;
    }
  }

  /** Her level, and the timer gone: what plays now is not what she set the moon on. */
  async function letGo(pid: string, t: Timer): Promise<void> {
    await restore(pid, t);
    if (step(pid, t, null)) log(pid, "something else was put on; the timer is off");
  }

  const herLevel = async (pid: string, t: Timer): Promise<number> =>
    t.restore ?? (await room.volume(t.player).catch(() => null)) ?? startFor(db, pid);

  /** The end: silence first, then her level, and the wall is left dark. Not silent yet: the same again at the next tick. */
  async function finish(pid: string, was: Timer, now: number, sounding: boolean): Promise<void> {
    let t = was;
    if (sounding) {
      // Kept before the level is touched, so that a restart in between still knows what hers was.
      const plays = was.ending ?? playsOn(was.player);
      t = { ...was, ending: plays, fading: true, progress: 1, restore: await herLevel(pid, was) };
      if (!step(pid, was, t)) return;
      const quiet = await silence({
        low: () => room.setVolume(t.player, Math.min(ALMOST_NOTHING, ceilingFor(db, pid))),
        stop: async () => { if (putOnSince(t.player, plays) === null) await room.pause(t.player); },
        playing: async () => (await room.queue(t.player))?.state === "playing",
        wait: opts.wait,
      }, (m) => say(pid).fault(`not silent yet, and kept at almost nothing: ${m}`));
      if (!quiet || read(pid)?.startedAt !== t.startedAt) return;
    }
    const back = await restore(pid, t);
    if (step(pid, t, { ...t, progress: 1, fading: false, ending: null, restore: back ? null : t.restore, asleepAt: now })) log(pid, "asleep");
  }

  /** `was` goes on as `next`, with its volume on the way down. */
  async function fade(pid: string, was: Timer, next: Timer, leftMs: number): Promise<void> {
    const t: Timer = next.fading ? next : { ...next, fading: true, restore: await herLevel(pid, next) };
    // Kept first: the moon taken back while the speaker is asked must know what her level was.
    if (!step(pid, was, t)) return;
    // The alarm's own line, walked down: FADE_MS left is her level, nothing left is almost nothing.
    const level = fadeLevel(leftMs * (FADE_UP_MS / FADE_MS), t.restore!, ceilingFor(db, pid));
    await room.setVolume(t.player, level).catch((e) => say(pid).fault(`fade: ${(e as Error).message}`));
  }

  /** What the queue shows now, on top of what was seen of it before. */
  function look(q: PlayerQueue, was?: Seen): Seen {
    const song = q.current_item?.queue_item_id ?? "";
    return {
      songs: [...(was?.songs ?? []).filter((s) => s !== song), song].slice(-SONGS_KEPT),
      next: q.next_item?.queue_item_id ?? null, index: q.current_index ?? 0, items: q.items, plays: playsOn(q.queue_id),
    };
  }
  /** Is this still the queue she set the moon on? Another record's song in it is then the list going on. */
  function sameQueue(q: PlayerQueue, was: Seen | undefined): boolean {
    const song = q.current_item?.queue_item_id;
    if (!was || !song) return false;
    return was.songs.includes(song) || song === was.next || (q.items === was.items && (q.current_index ?? 0) > was.index);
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
      if (sounding || now - t.asleepAt > ASLEEP_KEEP_MS) step(pid, t, null);
      else if (t.restore !== null && await restore(pid, t)) step(pid, t, { ...t, restore: null });
      return;
    }
    // Her last press is not answered yet: whether what plays is hers is known at a later tick, and nothing is touched before.
    if (putOnSince(t.player, playsOn(t.player) - 1) === "asking") return;
    if (typeof t.ending === "number" && putOnSince(t.player, t.ending) === "hers") return letGo(pid, t);
    if (t.mode === "time") {
      const left = t.endsAt! - now;
      if (left <= 0) return finish(pid, t, now, sounding);
      const next: Timer = { ...t, progress: Math.max(0, Math.min(1, (now - t.startedAt) / (t.endsAt! - t.startedAt))) };
      if (left <= FADE_MS && sounding) return fade(pid, t, next, left);
      step(pid, t, next);
      return;
    }
    // The record ended by itself, or was stopped: that was the last one.
    if (!q || !q.current_item || (q.state !== "playing" && q.state !== "paused")) return finish(pid, t, now, false);
    const album = q.current_item.media_item?.album?.uri ?? null;
    // Put on since: the same record again is still the last one, but a list is another round of songs.
    const putOn = !!t.seen && putOnSince(t.player, t.seen.plays) === "hers";
    // She put on something else. This record was not the last after all.
    if (album !== t.album ? putOn || !sameQueue(q, t.seen) : putOn && t.list) return letGo(pid, t);
    if (typeof t.ending === "number") return finish(pid, t, now, sounding);
    const list = t.list || album !== t.album;
    const song = q.current_item.queue_item_id;
    const place = placeIn(q, now / 1000);
    // A queue set to repeat starts over after its last song: that is the end too. Without repeat she
    // went back a song, and the last one is still to come.
    if (t.lastSeen && !place.last && q.repeat_mode && q.repeat_mode !== "off") return finish(pid, t, now, sounding);

    let overIn = t.overIn ?? null, lastSong = t.lastSong ?? null;
    if (list && lastSong !== null && song !== lastSong) return finish(pid, t, now, sounding);
    if (list && lastSong === null && now - t.startedAt >= RADIO_MS) {
      overIn ??= song;
      // Too little of this song is left to ease down in: then the next one is the last.
      if (song !== overIn || place.leftMs === null || place.leftMs >= FADE_MS) lastSong = song;
    }
    const last = place.last || lastSong !== null;
    // The next song of a list would begin before the next tick.
    if (!place.last && last && place.leftMs !== null && place.leftMs <= SLEEP_TICK_MS) return finish(pid, t, now, sounding);

    const span = Math.max(0.001, q.items - t.from);
    const clock = list ? Math.min(NEARLY, (now - t.startedAt) / RADIO_MS) : 0;
    const next: Timer = {
      ...t, album, list, overIn, lastSong, seen: look(q, t.seen), lastSeen: place.last,
      progress: Math.max(t.progress, clock, Math.min(1, (place.at - t.from) / span)),
    };
    const ends = last && place.leftMs !== null && place.leftMs <= FADE_MS;
    if (ends && sounding) return fade(pid, t, next, place.leftMs!);
    // Back to an earlier song in the middle of the fade: it is heard at her level again.
    if (!ends && t.fading && await restore(pid, t)) step(pid, t, { ...next, fading: false, restore: null });
    else step(pid, t, next);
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
        ? { ...base, mode: "record", endsAt: null, album, from: placeIn(q, now / 1000).at, seen: look(q) }
        : { ...base, mode: "time", endsAt: now + RADIO_MS, album: null, from: 0 });
      log(pid, album ? "last record" : "stops in half an hour");
      return true;
    },
    async cancel(pid) {
      const t = read(pid);
      if (!t) return;
      // Off first: a tick that is waiting for the speaker must not go on with it (`step`).
      write(pid, null);
      await restore(pid, t);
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
          await tickOne(p.id, now).catch((e) => say(p.id).fault(`tick: ${(e as Error).message}`));
        }
      } finally {
        busy = false;
      }
    },
  };
}
