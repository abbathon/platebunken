/**
 * The alarm clock, running (plan §6). The decisions are src/alarm/alarm.ts's; this file only
 * feeds it the time every few seconds and carries out what it asks for, per profile:
 *
 *   wakeScreen  a `wake` command for the kiosk showing the profile (kioskCommands.ts); its
 *               freeze watch turns the display on within a minute.
 *   light       the wall's sunrise, read by the page from GET /api/alarm (lightFullAt).
 *   sound       her record or station on her player, from MA level 1 up to her level over a
 *               minute (fadeLevel), never above her room's ceiling (ceiling.ts). No choice
 *               made: a spoken chime.
 *               Her choice is asked of the play gate again as it rings (playGate.ts): what was
 *               blocked or taken off her shelf since she chose is not played, and she gets the
 *               spoken chime instead.
 *   chime       an MA announcement over what already plays ("God morgen!", MA's chime first).
 *   fadeOut     down to nothing, paused, and her own volume put back for whatever comes next.
 *   event       logged, and passed to whoever listens (the MQTT bridge publishes them to HA).
 *
 * Nothing here throws into the loop: a speaker that will not answer is a log line, and the
 * machine carries on (it rang, as far as HA is concerned).
 *
 * Every profile rings on its own player. Whether it can is asked of that player, never of the
 * default profile's (`speaker.canPlay()`): her alarm rang silently whenever his speaker was unset.
 */
import type { DatabaseSync } from "node:sqlite";
import { FADE_UP_MS, GRACE_MS, fadeLevel, initialAlarm, nextRing, step, type AlarmPhase, type AlarmState, type Effect } from "../alarm/alarm.ts";
import { alarmConfig } from "../alarm/store.ts";
import { getProfile, listProfiles } from "../store/profiles.ts";
import { config, maConfigured } from "./config.ts";
import { ceilingFor, startFor } from "./ceiling.ts";
import { commandState, queueCommand } from "./kioskCommands.ts";
import { machinesNow } from "./machine.ts";
import { load } from "./settings.ts";
import type { PlayGate } from "./playGate.ts";
import * as speaker from "./speaker.ts";
import { announce, noteLevel, type SpeechVoice } from "./speech.ts";

export const TICK_MS = 5_000;
const GREETING = "God morgen!";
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
}

/** `fading`: the alarm still owns the volume. Over once it is up, or once the child pressed it. */
interface Sound { player: string; since: number; herLevel: number; restore: number | null; fading: boolean }

interface Speech { audioUrl(message: string, voice?: SpeechVoice | null): Promise<string | null> }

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
}

const maRoom: AlarmRoom = {
  ready: maConfigured,
  playerNow: speaker.playerNow,
  setVolume: speaker.setPlayerVolume,
  play: async (player, uri) => { await (await speaker.ma()).playAlbum(player, uri); },
  pause: speaker.pausePlayer,
  announce: async (player, url, level) => announce(await speaker.ma(), player, url, level),
};

export interface AlarmOptions { started?: number; room?: AlarmRoom }

/**
 * `gate` is required, not optional: a runner made without one would play whatever is stored,
 * which is the hole this parameter closes.
 */
export function createAlarmRunner(
  db: DatabaseSync, speech: Speech, gate: Pick<PlayGate, "mayStart">, opts: AlarmOptions = {},
): AlarmRunner {
  const started = opts.started ?? Date.now();
  const room = opts.room ?? maRoom;
  const states = new Map<string, AlarmState>();
  const light = new Map<string, number>();
  const sounds = new Map<string, Sound>();
  const chimed = new Map<string, number>();
  let busy = false;
  const listeners: ((pid: string, name: "ringing" | "snoozed" | "stopped") => void)[] = [];

  const isDefault = (pid: string) => pid === config.profile.id;
  const playerOf = (pid: string) => (isDefault(pid) ? speaker.target() : load(db, pid).playerId ?? "");
  const kioskOf = (pid: string) =>
    machinesNow().find((m) => m.kiosk && (m.profile ?? config.profile.id) === pid)?.kiosk ?? null;
  const stateOf = (pid: string) => states.get(pid) ?? initialAlarm(started);
  const log = (pid: string, m: string) => console.log(`[alarm] ${pid}: ${m}`);
  const voiceOf = (pid: string): SpeechVoice | null => {
    const s = load(db, pid);
    return s.ttsVoice ? { voice: s.ttsVoice, speaker: s.ttsSpeaker } : null;
  };

  /** Can this profile's own speaker be reached? `player` is the profile's, from `playerOf`. */
  const canRing = (player: string) => speaker.playable(room.ready(), player);

  /** The spoken chime. Never throws: it is the fallback, and nothing stands behind it. */
  async function greet(pid: string, player: string): Promise<void> {
    try {
      const url = await speech.audioUrl(GREETING, voiceOf(pid));
      if (!url) return log(pid, "no greeting audio (speech is off or failed)");
      await room.announce(player, url, noteLevel(null, 7, ceilingFor(db, pid)));
    } catch (e) {
      log(pid, `greeting: ${(e as Error).message}`);
    }
  }

  /** The play gate's answer for her choice, now. Any doubt is a no: she gets the greeting. */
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
    if (!canRing(player)) return log(pid, "no speaker; rang silently");
    const before = await room.playerNow(player).catch(() => null);
    const restore = before?.volume ?? null;
    // Her level is what her speaker was left at, but never so low that she would not hear it.
    const herLevel = Math.max(restore ?? startFor(db, pid), noteLevel(null, 7, ceilingFor(db, pid)));
    if (source && !(await allowed(pid, source))) {
      log(pid, `${source} is not allowed on this wall (any more); greeting instead`);
      source = null;
    }
    if (!source) return greet(pid, player);
    try {
      await room.setVolume(player, 1); // volume BEFORE audio, as speaker.play does
      await room.play(player, source);
      sounds.set(pid, { player, since: now, herLevel, restore, fading: true });
    } catch (e) {
      log(pid, `could not play ${source}: ${(e as Error).message}; greeting instead`);
      if (restore !== null) await room.setVolume(player, Math.min(restore, ceilingFor(db, pid))).catch(() => {});
      await greet(pid, player);
    }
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
      await room.pause(s.player);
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
          if (canRing(player)) await greet(pid, player);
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
      return { phase: s.phase, nextRing: s.ringAt, lightFullAt: light.get(pid) ?? null, chimedAt: chimed.get(pid) ?? null };
    },
    // Sounding, not merely in the ringing phase: an alarm with no record chosen says its
    // greeting once and stays "ringer" for minutes with the room quiet.
    ringing: (pid) => stateOf(pid).phase === "ringer" && sounds.has(pid),
    volumePressed(pid) {
      const s = sounds.get(pid);
      if (!s?.fading || stateOf(pid).phase !== "ringer") return false;
      s.fading = false;
      log(pid, "volume pressed while ringing; the fade stops there");
      return true;
    },
    onEvent(fn) { listeners.push(fn); },
  };
}
