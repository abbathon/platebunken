/**
 * The alarm clock, running (plan §6). The decisions are src/alarm/alarm.ts's; this file only
 * feeds it the time every few seconds and carries out what it asks for, per profile:
 *
 *   wakeScreen  a `wake` command for the kiosk showing the profile (kioskCommands.ts); its
 *               freeze watch turns the display on within a minute.
 *   light       the wall's sunrise, read by the page from GET /api/alarm (lightFullAt).
 *   sound       her record or station on her player, from MA level 1 up to her level over a
 *               minute (fadeLevel), never above her room's ceiling (ceiling.ts). No choice
 *               made: the chime, a soft sound of our own that grows by itself (chime.ts).
 *               Her choice is asked of the play gate again as it rings (playGate.ts): what was
 *               blocked or taken off her shelf since she chose is not played, and she gets the
 *               chime instead. A chime that cannot be played: a station from her own shelf.
 *               The alarm never speaks (the owner, 2026-12-24).
 *   chime       the same chime, as an MA announcement over what already plays.
 *   fadeOut     down to nothing, paused, and her own volume put back for whatever comes next.
 *   event       logged, and passed to whoever listens (the MQTT bridge publishes them to HA).
 *
 * Nothing here throws into the loop: a speaker that will not answer is a log line, and the
 * machine carries on (it rang, as far as HA is concerned). A chime that failed, or a ring without
 * a sound, is told to the parent: `fault` in /admin, and `problems` in the Musikk-sjekk (index.ts).
 *
 * Every profile rings on its own player. Whether it can is asked of that player, never of the
 * default profile's (`speaker.canPlay()`): her alarm rang silently whenever his speaker was unset.
 */
import type { DatabaseSync } from "node:sqlite";
import { SECONDS as CHIME_SECONDS } from "../alarm/chime.ts";
import { FADE_UP_MS, GRACE_MS, fadeLevel, initialAlarm, nextRing, step, type AlarmPhase, type AlarmState, type Effect } from "../alarm/alarm.ts";
import { alarmConfig } from "../alarm/store.ts";
import { MaTimeout } from "../ma/client.ts";
import { getProfile, listProfiles } from "../store/profiles.ts";
import { shelves } from "../store/shelves.ts";
import { config, maConfigured } from "./config.ts";
import { ceilingFor, startFor } from "./ceiling.ts";
import type { Chime } from "./chime.ts";
import { commandState, queueCommand } from "./kioskCommands.ts";
import { machinesNow } from "./machine.ts";
import { load } from "./settings.ts";
import type { PlayGate } from "./playGate.ts";
import * as speaker from "./speaker.ts";
import { announce, noteLevel } from "./speech.ts";

export const TICK_MS = 5_000;
/** MA fetches the chime as soon as it is told to play it; not within this, it will not. */
const CHIME_FETCH_MS = 10_000;
/** How long the chime sounds, with the moment MA takes to start it. */
const CHIME_MS = (CHIME_SECONDS + 2) * 1000;
/** A failed ring stays in the Musikk-sjekk this long, or until the next good one. */
const FAULT_KEPT_MS = 24 * 3_600_000;
/** How many of her stations are tried when the chime cannot be played. */
const STATIONS_TRIED = 2;
const FADE_OUT_STEPS = 6;
const FADE_OUT_STEP_MS = 500;

export interface AlarmView {
  phase: AlarmPhase;
  /** The next sound time (ms since epoch), or null when off. */
  nextRing: number | null;
  /** While the wall's sunrise runs: when it is fully up. */
  lightFullAt: number | null;
  /** When the alarm last only chimed over something already playing (the wall says "God morgen!"). */
  chimedAt: number | null;
  /** The last ring, if its chime could not be played or it made no sound; null after a good one. */
  fault: AlarmFault | null;
}

/** `heard`: what sounded instead of the chime. Null: nothing did. */
export interface AlarmFault { at: number; heard: "station" | "music" | null }

/**
 * `fading`: the alarm still owns the volume. Over once it is up, or once the child pressed it.
 * `ends`: the chime ends by itself, then; null for a record or a station.
 */
interface Sound { player: string; since: number; herLevel: number; restore: number | null; fading: boolean; ends: number | null }

export interface AlarmRunner {
  tick(now?: number): Promise<void>;
  press(profileId: string, button: "snooze" | "stop", now?: number): Promise<boolean>;
  view(profileId: string): AlarmView;
  /** Is a wake-up record sounding for this profile now? His page asks, so any press there can stop it. */
  ringing(profileId: string): boolean;
  /**
   * The child set the volume on their own page. While the wake-up sound fades up that ends the
   * fade, at the level they chose: the fade set the level again every tick, so each press was
   * undone within five seconds. True when a fade was ended.
   */
  volumePressed(profileId: string): boolean;
  /** Called with every ringing / snoozed / stopped, after it is carried out. */
  onEvent(fn: (profileId: string, name: "ringing" | "snoozed" | "stopped") => void): void;
  /** What the parent must know about the alarms, in words for the log and the Musikk-sjekk. Empty: nothing. */
  problems(now?: number): Promise<string[]>;
}

/**
 * The rooms, as the alarm uses them. The server passes nothing and gets Music Assistant
 * (speaker.ts); the tests pass a fake, so a ring can be watched without a speaker.
 */
export interface AlarmRoom {
  /** Is Music Assistant configured at all? Which player is the caller's question. */
  ready(): boolean;
  playerNow(player: string): Promise<{ state: string; volume: number | null } | null>;
  setVolume(player: string, level: number): Promise<void>;
  play(player: string, uri: string): Promise<void>;
  pause(player: string): Promise<void>;
  announce(player: string, url: string, level: number): Promise<boolean>;
  /** End an announcement now. */
  hush(player: string): Promise<void>;
}

const maRoom: AlarmRoom = {
  ready: maConfigured,
  playerNow: speaker.playerNow,
  setVolume: speaker.setPlayerVolume,
  play: async (player, uri) => { await (await speaker.ma()).playAlbum(player, uri); },
  pause: speaker.pausePlayer,
  // Without MA's own chime first: it is not soft.
  announce: async (player, url, level) => announce(await speaker.ma(), player, url, level, undefined, false),
  // The queue's stop, not the player's: `players/cmd/stop` waits until the announcement is over,
  // and a pause can leave the rest of the chime for her next Play (MA's source, 2.10.15).
  hush: async (player) => {
    try { await (await speaker.ma()).command("player_queues/stop", { queue_id: player }); }
    catch { await speaker.pausePlayer(player); }
  },
};

export interface AlarmOptions { started?: number; room?: AlarmRoom }

/**
 * `gate` is required, not optional: a runner made without one would play whatever is stored,
 * which is the hole this parameter closes.
 */
export function createAlarmRunner(
  db: DatabaseSync, chime: Pick<Chime, "url" | "asked">, gate: Pick<PlayGate, "mayStart">, opts: AlarmOptions = {},
): AlarmRunner {
  const started = opts.started ?? Date.now();
  const room = opts.room ?? maRoom;
  const states = new Map<string, AlarmState>();
  const light = new Map<string, number>();
  const sounds = new Map<string, Sound>();
  const chimed = new Map<string, number>();
  const faults = new Map<string, AlarmFault>();
  let busy = false;
  const listeners: ((pid: string, name: "ringing" | "snoozed" | "stopped") => void)[] = [];

  const isDefault = (pid: string) => pid === config.profile.id;
  const playerOf = (pid: string) => (isDefault(pid) ? speaker.target() : load(db, pid).playerId ?? "");
  const kioskOf = (pid: string) =>
    machinesNow().find((m) => m.kiosk && (m.profile ?? config.profile.id) === pid)?.kiosk ?? null;
  const stateOf = (pid: string) => states.get(pid) ?? initialAlarm(started);
  const log = (pid: string, m: string) => console.log(`[alarm] ${pid}: ${m}`);

  /** Can this profile's own speaker be reached? `player` is the profile's, from `playerOf`. */
  const canRing = (player: string) => speaker.playable(room.ready(), player);

  /**
   * The chime, at the lowest level the alarm uses (the file itself grows). True once MA has
   * fetched it; false when it cannot be played. Never throws. `sound`: hers to stop, unlike a
   * chime over a record that already plays.
   */
  async function playChime(pid: string, player: string, sound: Sound | null): Promise<boolean> {
    try {
      const url = await chime.url();
      if (!url) return false;
      const fetched = chime.asked(CHIME_FETCH_MS);
      if (sound) sounds.set(pid, sound);
      const level = noteLevel(null, 7, ceilingFor(db, pid));
      // MA answers when the chime is over, so only a refusal is waited for.
      const refused = new Promise<boolean>((r) => {
        void room.announce(player, url, level).then((ok) => { if (!ok) r(false); }, () => r(false));
      });
      if (await Promise.race([fetched, refused])) return true;
      log(pid, "Music Assistant did not play the chime");
      if (sound) await room.hush(player).catch(() => {}); // never over a record: that would stop it
    } catch (e) {
      log(pid, `chime: ${(e as Error).message}`);
    }
    return false;
  }

  /** The play gate's answer for her choice, now. Any doubt is a no: she gets the chime. */
  async function allowed(pid: string, source: string): Promise<boolean> {
    const profile = getProfile(db, pid);
    if (!profile) return false;
    try {
      return await gate.mayStart(profile, source);
    } catch (e) {
      log(pid, `play gate: ${(e as Error).message}`);
      return false;
    }
  }

  async function startSound(pid: string, source: string | null, now: number): Promise<void> {
    const player = playerOf(pid);
    if (!canRing(player)) {
      faults.set(pid, { at: now, heard: null });
      return log(pid, "no speaker; rang silently");
    }
    const before = await room.playerNow(player).catch(() => null);
    const restore = before?.volume ?? null;
    // Her level is what her speaker was left at, but never so low that she would not hear it.
    const herLevel = Math.max(restore ?? startFor(db, pid), noteLevel(null, 7, ceilingFor(db, pid)));
    const sound: Sound = { player, since: now, herLevel, restore, fading: true, ends: null };

    /** Her record or station, from almost nothing. False when it cannot be played. */
    const start = async (uri: string): Promise<boolean> => {
      if (!(await allowed(pid, uri))) { log(pid, `${uri} is not allowed on this wall (any more)`); return false; }
      try {
        await room.setVolume(player, 1); // volume BEFORE audio, as speaker.play does
        await room.play(player, uri);
        sounds.set(pid, sound);
        return true;
      } catch (e) {
        slow = e instanceof MaTimeout;
        log(pid, `could not play ${uri}: ${(e as Error).message}`);
        if (restore !== null) await room.setVolume(player, Math.min(restore, ceilingFor(db, pid))).catch(() => {});
        return false;
      }
    };

    let slow = false;
    faults.delete(pid);
    if (source && await start(source)) return;
    if (source) log(pid, "the chime instead");
    if (await playChime(pid, player, { ...sound, fading: false, ends: now + CHIME_MS })) return;
    faults.set(pid, { at: now, heard: null });
    // Pressed while we waited for MA: she is up, or asked for nine minutes more.
    if (stateOf(pid).phase !== "ringer") return;
    sounds.delete(pid);
    for (const uri of shelves(db, pid).radio.filter((u) => u !== source).slice(0, STATIONS_TRIED)) {
      if (slow) break; // a hung MA may still play what it was asked for: never a pile of stations
      if (!(await start(uri))) continue;
      faults.set(pid, { at: now, heard: "station" });
      return log(pid, "the chime failed; a station from the shelf instead");
    }
    log(pid, "the chime failed and nothing else could be played; rang silently");
  }

  async function fadeOut(pid: string): Promise<void> {
    const s = sounds.get(pid);
    sounds.delete(pid);
    if (!s) return;
    try {
      const from = (await room.playerNow(s.player))?.volume ?? s.herLevel;
      for (let i = FADE_OUT_STEPS - 1; i >= 0; i--) {
        await room.setVolume(s.player, Math.round((from * i) / FADE_OUT_STEPS));
        await new Promise((r) => setTimeout(r, FADE_OUT_STEP_MS));
      }
      await (s.ends === null ? room.pause(s.player) : room.hush(s.player));
      // What her speaker was at before, but not above her ceiling if something else left it there.
      if (s.restore !== null) await room.setVolume(s.player, Math.min(s.restore, ceilingFor(db, pid)));
    } catch (e) {
      log(pid, `fade out: ${(e as Error).message}`);
    }
  }

  async function carryOut(pid: string, effects: Effect[], now: number, source: string | null): Promise<void> {
    for (const e of effects) {
      switch (e.kind) {
        case "wakeScreen": {
          const k = kioskOf(pid);
          // Never over a command the parent queued and the kiosk has not taken yet.
          if (k && commandState(k, now)?.state !== "waiting") queueCommand(k, "wake", now);
          else log(pid, "no kiosk shows this profile; screen not woken");
          break;
        }
        case "light": light.set(pid, e.fullAt); break;
        case "sound": await startSound(pid, source, now); break;
        case "chime": {
          chimed.set(pid, now);
          const player = playerOf(pid);
          if (!canRing(player)) break;
          if (await playChime(pid, player, null)) faults.delete(pid);
          else faults.set(pid, { at: now, heard: "music" });
          break;
        }
        case "fadeOut": await fadeOut(pid); break;
        case "event":
          log(pid, e.name);
          if (e.name === "stopped") light.delete(pid);
          for (const fn of listeners) {
            try { fn(pid, e.name); } catch (err) { log(pid, `event listener: ${(err as Error).message}`); }
          }
          break;
      }
    }
  }

  async function playing(pid: string): Promise<boolean> {
    const player = playerOf(pid);
    if (!canRing(player)) return false;
    const p = await room.playerNow(player).catch(() => null);
    return p?.state === "playing";
  }

  async function tickOne(pid: string, now: number): Promise<void> {
    const cfg = alarmConfig(db, pid);
    const before = stateOf(pid);
    // Asking the speaker costs a lookup; only worth it when a ring could start on this tick.
    const due = before.ringAt !== null && now >= before.ringAt
      // Not only from rest: a parent who moves the time during a light-up or snooze re-arms it.
      || before.phase !== "ringer" && (nextRing(cfg, now - GRACE_MS) ?? Infinity) <= now;
    const r = step(before, { type: "tick", now, cfg, maxRingMs: cfg.maxRingMs, playing: due ? await playing(pid) : false });
    states.set(pid, r.state);
    // The wall stays lit through the ring and a snooze, and for "light only" or a chime as long
    // as a ring would last; it goes back to the clock's own colours once it is over.
    const lit = light.get(pid);
    if (lit !== undefined && (r.state.phase === "venter" || r.state.phase === "av") && now > lit + cfg.maxRingMs) light.delete(pid);
    await carryOut(pid, r.effects, now, cfg.source);
    // The fade up, one step per tick while it rings, until it is up or the child took the
    // volume (volumePressed). After that the level is theirs: it used to be set again on
    // every tick for as long as it rang.
    const s = sounds.get(pid);
    if (s?.ends && now >= s.ends) sounds.delete(pid); // the chime is over: nothing left to stop
    if (s?.fading && r.state.phase === "ringer") {
      await room.setVolume(s.player, fadeLevel(now - s.since, s.herLevel, ceilingFor(db, pid))).catch(() => {});
      if (now - s.since >= FADE_UP_MS) s.fading = false;
    }
  }

  return {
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
    async press(pid, button, now = Date.now()) {
      const cfg = alarmConfig(db, pid);
      const before = stateOf(pid);
      const r = step(before, { type: button, now, cfg, maxRingMs: cfg.maxRingMs });
      states.set(pid, r.state);
      await carryOut(pid, r.effects, now, cfg.source);
      return r.effects.length > 0;
    },
    view(pid) {
      // The loop ticks every few seconds, so the machine's own state is current enough.
      const s = stateOf(pid);
      return { phase: s.phase, nextRing: s.ringAt, lightFullAt: light.get(pid) ?? null, chimedAt: chimed.get(pid) ?? null, fault: faults.get(pid) ?? null };
    },
    // Sounding, not merely in the ringing phase: an alarm with no record chosen plays its
    // chime once and stays "ringer" for minutes with the room quiet.
    ringing: (pid) => stateOf(pid).phase === "ringer" && sounds.has(pid),
    volumePressed(pid) {
      const s = sounds.get(pid);
      if (!s?.fading || stateOf(pid).phase !== "ringer") return false;
      s.fading = false;
      log(pid, "volume pressed while ringing; the fade stops there");
      return true;
    },
    onEvent(fn) { listeners.push(fn); },
    async problems(now = Date.now()) {
      const out: string[] = [];
      const on = listProfiles(db).map((p) => p.id).filter((pid) => { const c = alarmConfig(db, pid); return c.enabled && c.wake !== "lys"; });
      if (on.length && !(await chime.url())) {
        out.push(`the alarm's chime cannot be fetched (${on.join(", ")}): SERVER_URL must be this server's address as Music Assistant reaches it`);
      }
      for (const [pid, f] of faults) {
        if (!on.includes(pid) || now - f.at > FAULT_KEPT_MS) continue;
        out.push(`${pid}: at the last ring the chime could not be played; ${f.heard === "station" ? "a station played instead" : f.heard === "music" ? "the music went on" : "NOTHING was heard"}`);
      }
      return out;
    },
  };
}
