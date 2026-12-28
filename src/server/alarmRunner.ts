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
 * What is wanted is held until it is so (review C1, C2, N13 and N14, 2026-12-27). Music Assistant
 * can be away, slow or late, and a command that was sent is not a thing that happened. So a ring is
 * kept (`Ring`) from before anything is asked for until the speaker is silent and her level is back,
 * and every tick looks at it:
 *
 *   while it rings   nothing heard yet: one more go at a sound, never while Music Assistant still
 *                    holds the last one. A record that comes late is taken as the sound it is.
 *   once it is over  (Stop, snooze, or its time is out) only silence is wanted, also of a record
 *                    that was asked for before it and starts after it. Her level goes back when
 *                    nothing more can come, and stays at almost nothing until then.
 *   she put on something herself, meanwhile: that is hers, sound and level, and the ring lets go.
 *
 * Nothing here throws into the loop: a speaker that will not answer is a log line, and the
 * machine carries on (it rang, as far as HA is concerned). A chime that failed, a ring without
 * a sound or one that came late is told to the parent: `fault` in /admin, and `problems` in the
 * Musikk-sjekk (index.ts).
 *
 * Every profile rings on its own player. Whether it can is asked of that player, never of the
 * default profile's (`speaker.canPlay()`): her alarm rang silently whenever his speaker was unset.
 */
import type { DatabaseSync } from "node:sqlite";
import { SECONDS as CHIME_SECONDS } from "../alarm/chime.ts";
import { FADE_UP_MS, GRACE_MS, fadeLevel, initialAlarm, nextRing, step, type AlarmPhase, type AlarmState, type Effect } from "../alarm/alarm.ts";
import { alarmConfig, alarmRing, setAlarmRing } from "../alarm/store.ts";
import { MaLost, MaTimeout } from "../ma/client.ts";
import { getProfile, listProfiles } from "../store/profiles.ts";
import { shelves } from "../store/shelves.ts";
import { config, maConfigured } from "./config.ts";
import { ceilingFor, startFor } from "./ceiling.ts";
import type { Chime } from "./chime.ts";
import { commandState, queueCommand } from "./kioskCommands.ts";
import { machinesNow } from "./machine.ts";
import { load } from "./settings.ts";
import type { PlayGate } from "./playGate.ts";
import { realWait, silence } from "./silence.ts";
import * as speaker from "./speaker.ts";
import { noteLevel } from "./speech.ts";
import { sayOnce, type SayOnce } from "./steady.ts";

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
/** What MA said yes to and nobody has heard starts within this, or not at all. */
const COMING_MS = 15_000;
/** What MA has not answered may start when it wakes up. Not after this: her level is worth more then. */
const HELD_MS = 10 * 60_000;
/** A first sound this long after the time is late, and told. */
const LATE_MS = 30_000;
/** A ring found this long after it rang, after a restart: what plays by now is not the alarm's to stop. */
const OLD_MS = 3_600_000;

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

/**
 * `heard`: what sounded instead of the chime, or "late": the right sound, but not at the time. Null:
 * nothing did (yet, while it still rings). `lateMs`: how long after the time the first sound came.
 */
export interface AlarmFault { at: number; heard: "station" | "music" | "late" | null; lateMs?: number }

/** One ring on one speaker. What of it a restart must know is this, and is kept in the store. */
interface Ring {
  player: string;
  /** When it rang. */
  at: number;
  /** What sounds now, as far as the alarm knows. */
  sound: "record" | "chime" | null;
  /** Something has been heard: nothing more is started. */
  heard: boolean;
  /** When the sound started: the fade up counts from here. */
  since: number;
  /** The alarm still owns the volume. Over once it is up, or once the child pressed it. */
  fading: boolean;
  /** The chime ends by itself, then; null for a record or a station. */
  ends: number | null;
  /** Where the fade up goes. */
  herLevel: number;
  /** Her speaker's level before the ring; null while nobody knows. */
  restore: number | null;
  /** The speaker may be at the alarm's level: hers is still to be put back. */
  low: boolean;
  /** When MA was asked for a sound that has not been heard, and may still come. */
  asked: number | null;
  /** Stopped, snoozed or out of time: only silence and her level are wanted now. */
  over: boolean;
}

/** `plays`: what had been put on when it rang (speaker.ts). More since is the child's own. */
interface Live extends Ring {
  plays: number;
  trying: boolean; tried: boolean; failed: boolean; eased: boolean; old: boolean;
  quieting: Promise<void> | null;
}
const LIVE = { trying: false, tried: false, failed: false, eased: false, old: false, quieting: null } as const;
const toKeep = ({ player, at, sound, heard, since, fading, ends, herLevel, restore, low, asked, over }: Ring): Ring =>
  ({ player, at, sound, heard, since, fading, ends, herLevel, restore, low, asked, over });

interface Kept { state: AlarmState | null; ring: Ring | null }
const isKept = (v: unknown): v is Kept => {
  const k = v as Kept | null;
  return !!k && typeof k === "object" && (!k.state || typeof k.state.phase === "string" && Number.isFinite(k.state.doneUntil))
    && (!k.ring || typeof k.ring.player === "string" && Number.isFinite(k.ring.at) && Number.isFinite(k.ring.since));
};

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
  /** Called when a ring goes wrong, and when what there is to tell about it has changed. */
  onFault(fn: (profileId: string) => void): void;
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
  /** Settles when the sound is over. False, or an error: refused, unless it is a MaTimeout. */
  announce(player: string, url: string, level: number): Promise<boolean>;
  /** End an announcement now. */
  hush(player: string): Promise<void>;
  /** How many times somebody has put something on, on this player. */
  plays?(player: string): number;
  /** What became of what was put on after the first `since`. Without it, all of it plays. */
  putOn?(player: string, since: number): speaker.PutOn;
}

const maRoom: AlarmRoom = {
  ready: maConfigured,
  playerNow: speaker.playerNow,
  setVolume: speaker.setPlayerVolume,
  play: async (player, uri) => { await (await speaker.ma()).playAlbum(player, uri); },
  pause: speaker.pausePlayer,
  // Without MA's own chime first: it is not soft.
  announce: async (player, url, level) => {
    await (await speaker.ma()).command("players/cmd/play_announcement", { player_id: player, url, pre_announce: false, volume_level: level });
    return true;
  },
  // The queue's stop, not the player's: `players/cmd/stop` waits until the announcement is over,
  // and a pause can leave the rest of the chime for her next Play (MA's source, 2.10.15).
  hush: async (player) => {
    try { await (await speaker.ma()).command("player_queues/stop", { queue_id: player }); }
    catch { await speaker.pausePlayer(player); }
  },
  plays: speaker.playsOn,
  putOn: speaker.putOnSince,
};

/** `wait`: the tests' clock, for the steps of the fade out and the looks at the speaker. */
export interface AlarmOptions { started?: number; room?: AlarmRoom; wait?: (ms: number) => Promise<void> }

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
  const wait = opts.wait ?? realWait;
  const rings = new Map<string, Live>();
  const chimed = new Map<string, number>();
  const faults = new Map<string, AlarmFault>();
  /** By profile: her ring that waits for a slow MA must not hold up his. */
  const busy = new Set<string>();
  const listeners: ((pid: string, name: "ringing" | "snoozed" | "stopped") => void)[] = [];
  const faultListeners: ((pid: string) => void)[] = [];

  const isDefault = (pid: string) => pid === config.profile.id;
  const playerOf = (pid: string) => (isDefault(pid) ? speaker.target() : load(db, pid).playerId ?? "");
  const kioskOf = (pid: string) =>
    machinesNow().find((m) => m.kiosk && (m.profile ?? config.profile.id) === pid)?.kiosk ?? null;
  const stateOf = (pid: string) => states.get(pid) ?? initialAlarm(started);
  const log = (pid: string, m: string) => console.log(`[alarm] ${pid}: ${m}`);
  const says = new Map<string, SayOnce>();
  /** For what may go wrong at every tick. */
  const say = (pid: string): SayOnce => {
    if (!says.has(pid)) says.set(pid, sayOnce((m) => log(pid, m)));
    return says.get(pid)!;
  };

  const playsOn = (player: string) => room.plays?.(player) ?? 0;
  /** She has put on something herself since it rang: what plays is hers, and so is the level. */
  const putOn = (r: Live): speaker.PutOn => (room.putOn ? room.putOn(r.player, r.plays) : playsOn(r.player) !== r.plays ? "hers" : null);
  const hers = (r: Live) => putOn(r) === "hers";
  /**
   * Hers, or a newer ring has taken over: nothing more is this one's to do. Also while MA has not
   * answered her press: nothing is touched then, but the ring is kept, for MA may say no.
   */
  const gone = (pid: string, r: Live) => rings.get(pid) !== r || putOn(r) !== null;

  /** What MA was asked to start and has not answered, by player. It may carry it out whenever it wakes up. */
  const held = new Map<string, number>();
  const holds = (player: string) => (held.get(player) ?? 0) > 0;
  function hold(player: string, until: Promise<unknown>): void {
    held.set(player, (held.get(player) ?? 0) + 1);
    const free = () => { held.set(player, held.get(player)! - 1); };
    void until.then(free, free);
  }

  const kept = new Map<string, string>();
  /** The ring as it is now, for the next server (N14). Written only when it has changed. */
  function keep(pid: string): void {
    const s = states.get(pid), r = rings.get(pid);
    const state = s && (s.phase === "ringer" || s.phase === "slumrer") ? s : null;
    const v: Kept | null = state || r ? { state, ring: r ? toKeep(r) : null } : null;
    const text = JSON.stringify(v);
    if (text === (kept.get(pid) ?? "null")) return;
    try { setAlarmRing(db, pid, v); kept.set(pid, text); } catch (e) { say(pid).fault(`the ring is not kept over a restart: ${(e as Error).message}`); }
  }
  for (const { id: pid } of listProfiles(db)) {
    const was = alarmRing(db, pid);
    if (!isKept(was)) continue;
    kept.set(pid, JSON.stringify(was));
    const old = started - (was.ring?.at ?? was.state?.scheduled ?? 0) > OLD_MS;
    if (was.state && !old) states.set(pid, was.state);
    if (was.ring) rings.set(pid, {
      ...was.ring, ...LIVE, old, sound: old ? null : was.ring.sound, over: was.ring.over || old || was.state?.phase !== "ringer", plays: playsOn(was.ring.player),
    });
    log(pid, "the server stopped in the middle of a ring; going on with it");
  }

  function setFault(pid: string, f: AlarmFault): void {
    faults.set(pid, f);
    faultChanged(pid);
  }
  function faultChanged(pid: string): void {
    for (const fn of faultListeners) {
      try { fn(pid); } catch (e) { log(pid, `fault listener: ${(e as Error).message}`); }
    }
  }

  /** Can this profile's own speaker be reached? `player` is the profile's, from `playerOf`. */
  const canRing = (player: string) => speaker.playable(room.ready(), player);

  /**
   * The chime, at the lowest level the alarm uses (the file itself grows). True once MA has
   * fetched it; false when it cannot be played. Never throws. `ring`: hers to stop, unlike a
   * chime over a record that already plays.
   */
  async function playChime(pid: string, player: string, ring: Live | null, tell: (m: string) => void): Promise<boolean> {
    try {
      const url = await chime.url();
      if (!url || (ring && (ring.over || gone(pid, ring)))) return false;
      const mayCome = holds(player);
      const fetched = chime.asked(CHIME_FETCH_MS);
      const told = room.announce(player, url, noteLevel(null, 7, ceilingFor(db, pid)));
      hold(player, told.catch((e: unknown) => (e instanceof MaTimeout ? e.finished : null)));
      // MA answers when the chime is over, so only a refusal is waited for.
      const refused = new Promise<boolean>((r) => {
        void told.then((ok) => { if (!ok) r(false); }, (e: unknown) => {
          if (e instanceof MaTimeout) return; // slow, not refused
          tell(`chime: ${(e as Error).message}`);
          r(false);
        });
      });
      if (await Promise.race([fetched, refused])) return true;
      tell("Music Assistant did not play the chime");
      // Never over a record, also one that may have started late: that would stop it.
      if (ring && !mayCome) await room.hush(player).catch(() => {});
    } catch (e) {
      tell(`chime: ${(e as Error).message}`);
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
      say(pid).fault(`play gate: ${(e as Error).message}`);
      return false;
    }
  }

  async function startRing(pid: string, source: string | null, now: number): Promise<void> {
    const player = playerOf(pid);
    faults.delete(pid);
    if (!canRing(player)) {
      setFault(pid, { at: now, heard: null });
      return log(pid, "no speaker; rang silently");
    }
    // The ring before a snooze, if MA has not let it end yet: what it knows of her level goes on.
    const left = rings.get(pid);
    const { restore, low, asked } = left?.player === player ? left : { restore: null, low: false, asked: null };
    const r: Live = {
      player, at: now, sound: null, heard: false, since: now, fading: false, ends: null, herLevel: 0, restore, low, asked, over: false,
      ...LIVE, plays: playsOn(player),
    };
    // Before anything is asked for: a Stop from now on finds it.
    rings.set(pid, r);
    await tryRing(pid, r, source, now);
  }

  /** One go at a sound, at the time and at every tick after it until one is heard. */
  async function tryRing(pid: string, r: Live, source: string | null, now: number): Promise<void> {
    r.trying = true;
    try { await makeSound(pid, r, source, now); } finally { r.trying = false; }
    if (r.over) return quiet(pid, r, now); // stopped while MA was asked
    if (r.heard || r.failed || gone(pid, r)) return;
    r.failed = true;
    log(pid, "nothing could be played; trying again for as long as it rings");
    setFault(pid, { at: r.at, heard: null });
  }

  /** Her choice, else the chime, else a station from her shelf. */
  async function makeSound(pid: string, r: Live, source: string | null, now: number): Promise<void> {
    const { player } = r, t0 = Date.now();
    /** The time now, on the clock `now` is from: MA may take a minute to answer. */
    const at = () => now + Math.floor((Date.now() - t0) / 1000) * 1000;
    const tell = r.tried ? () => {} : (m: string) => log(pid, m); // once: this may go on for half an hour
    r.tried = true;
    const off = () => r.over || gone(pid, r);
    const lookNow = () => room.playerNow(player).catch(() => null);

    const p = await lookNow();
    if (off()) return;
    if (p?.state === "playing") {
      // Asked for a while ago, given up, and here it is.
      if (r.low || r.asked !== null) { r.asked = null; return sounds(pid, r, "record", at()); }
      // Somebody put music on meanwhile. It is not the alarm's, and nothing is played over it.
      rings.delete(pid);
      return setFault(pid, { at: r.at, heard: "music" });
    }
    if (r.heard || holds(player)) return;
    r.restore ??= p?.volume ?? null; // once: later it may be the alarm's own level that is read
    // Her level is what her speaker was left at, but never so low that she would not hear it.
    r.herLevel = Math.max(r.restore ?? startFor(db, pid), noteLevel(null, 7, ceilingFor(db, pid)));

    let slow = false;
    /** Her record or station, from almost nothing. False when it cannot be played. */
    const start = async (uri: string): Promise<boolean> => {
      if (!(await allowed(pid, uri))) { tell(`${uri} is not allowed on this wall (any more)`); return false; }
      if (off()) return false;
      const wasLow = r.low;
      let sent = false;
      r.low = true;
      keep(pid); // before the level is touched: after a restart nobody else knows what hers was
      try {
        await room.setVolume(player, 1); // volume BEFORE audio, as speaker.play does
        if (off()) return false;
        r.asked = at();
        sent = true;
        await room.play(player, uri);
        return true;
      } catch (e) {
        slow = e instanceof MaTimeout;
        if (sent && e instanceof MaTimeout) hold(player, e.finished);
        tell(`could not play ${uri}: ${(e as Error).message}`);
        // Slow, or the connection went: it may still start, so the level stays where it is.
        if (slow || e instanceof MaLost) return false;
        if (sent) { r.asked = null; await putBack(pid, r).catch(() => {}); } else r.low = wasLow;
        return false;
      }
    };

    if (source && await start(source)) return sounds(pid, r, "record", at());
    if (off()) return;
    if (r.asked !== null && (await lookNow())?.state === "playing") { r.asked = null; return sounds(pid, r, "record", at()); }
    if (source) tell("the chime instead");
    const record = r.asked;
    r.sound = "chime"; // before it is heard: a Stop in between ends it
    r.asked ??= at();
    const rang = await playChime(pid, player, r, tell);
    if (r.over && rang) return;
    r.asked = record ?? (!rang && holds(player) ? r.asked : null);
    if (rang) return sounds(pid, r, "chime", at());
    r.sound = null;
    for (const uri of shelves(db, pid).radio.filter((u) => u !== source).slice(0, STATIONS_TRIED)) {
      // A hung MA may still play what it was asked for: never a pile of stations. And pressed
      // while we waited for MA: she is up, or asked for nine minutes more.
      if (slow || off()) return;
      if (!(await start(uri))) continue;
      tell("the chime failed; a station from the shelf instead");
      return sounds(pid, r, "record", at(), true);
    }
  }

  /** It sounds, from `at`. The fade up counts from there, and so does how long it may ring: a late sound must have time to wake her. */
  function sounds(pid: string, r: Live, what: "record" | "chime", at: number, station = false): void {
    r.sound = what;
    r.heard = true;
    r.since = at;
    r.fading = what === "record";
    r.ends = what === "chime" ? at + CHIME_MS : null;
    if (r.over) return;
    const s = stateOf(pid), lateMs = at - r.at;
    if (s.phase === "ringer") states.set(pid, { ...s, soundSince: at });
    if (r.failed || lateMs >= LATE_MS) {
      log(pid, `sounds ${Math.round(lateMs / 1000)} s late`);
      setFault(pid, { at: r.at, heard: station ? "station" : "late", lateMs });
    } else if (station) setFault(pid, { at: r.at, heard: "station" });
    keep(pid);
  }

  /** What her speaker was at before, but not above her ceiling if something else left it there. */
  async function putBack(pid: string, r: Live): Promise<void> {
    if (!r.low) return;
    await room.setVolume(r.player, Math.min(r.restore ?? startFor(db, pid), ceilingFor(db, pid)));
    r.low = false;
  }

  /** The ring is over: silence, then her level. Every tick comes back here until both are so. */
  function quiet(pid: string, r: Live, now: number): Promise<void> {
    return (r.quieting ??= toQuiet(pid, r, now).finally(() => { r.quieting = null; }));
  }
  async function toQuiet(pid: string, r: Live, now: number): Promise<void> {
    const done = () => { if (rings.get(pid) === r) rings.delete(pid); keep(pid); };
    // Once let go, let go for this round, also if MA says no in the middle of it. The next tick begins again.
    let left = false;
    const off = () => (left ||= gone(pid, r));
    const letGo = () => { if (rings.get(pid) !== r || hers(r)) done(); };
    const { player } = r;
    const p = await room.playerNow(player).catch(() => null);
    const plays = p?.state === "playing";
    if (off()) return letGo();
    if (plays && r.old) return done();
    if (r.sound || (plays && (r.low || r.asked !== null))) {
      const end = r.sound === "chime" ? room.hush : room.pause;
      const from = p?.volume ?? r.herLevel;
      const ease = !!r.sound && !r.eased && from > 1;
      if (ease) await easeDown(r, from, off);
      if (off()) return letGo();
      r.low = true;
      const silent = await silence({
        // Down already, or not to be had: a slow MA is not asked for it a second time before the pause.
        low: async () => { if (!ease && !off()) await room.setVolume(player, 0); },
        stop: async () => { if (!off()) await end(player); },
        playing: async () => !off() && (await room.playerNow(player))?.state === "playing",
        wait,
      }, (m) => say(pid).fault(`the alarm is stopped and the speaker is not, trying again: ${m}`));
      if (off()) return letGo();
      if (!silent) return;
      r.sound = null;
      if (plays) r.asked = null; // it was here, and it is gone: nothing more to come
    }
    // Asked for and not heard: it may still start. Her level would then be loud, and nobody's to stop.
    const coming = r.asked !== null && now - r.asked < (holds(player) ? HELD_MS : COMING_MS);
    if (r.trying || coming) return;
    try { await putBack(pid, r); } catch (e) { return say(pid).fault(`her level is not back, trying again: ${(e as Error).message}`); }
    if (r.asked !== null && holds(player)) return; // her level is back; a sound this late is still not wanted
    done();
  }

  async function easeDown(r: Live, from: number, off: () => boolean): Promise<void> {
    r.eased = true;
    r.low = true;
    try {
      for (let i = FADE_OUT_STEPS - 1; i >= 0; i--) {
        if (off()) return;
        await room.setVolume(r.player, Math.round((from * i) / FADE_OUT_STEPS));
        await wait(FADE_OUT_STEP_MS);
      }
    } catch { /* then without the steps */ }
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
        case "sound": await startRing(pid, source, now); break;
        case "chime": {
          chimed.set(pid, now);
          const player = playerOf(pid);
          if (!canRing(player)) break;
          if (await playChime(pid, player, null, (m) => log(pid, m))) faults.delete(pid);
          else setFault(pid, { at: now, heard: "music" });
          break;
        }
        case "fadeOut": {
          const r = rings.get(pid);
          if (!r) break;
          r.over = true;
          keep(pid);
          if (!r.heard && r.failed) faultChanged(pid); // no longer trying
          await quiet(pid, r, now);
          break;
        }
        case "event":
          // Stopped while MA was asked for the sound: "stopped" has been told, and must be the last word.
          if (e.name === "ringing" && effects[0]?.kind === "sound" && stateOf(pid).phase !== "ringer") break;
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
    const left = rings.get(pid);
    if (left && !hers(left)) return false; // the alarm's own, from before the snooze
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
    const on = due ? await playing(pid) : false;
    // The state as it is after that: she may have pressed Stop while the speaker was asked.
    const r = step(stateOf(pid), { type: "tick", now, cfg, maxRingMs: cfg.maxRingMs, playing: on });
    states.set(pid, r.state);
    // The wall stays lit through the ring and a snooze, and for "light only" or a chime as long
    // as a ring would last; it goes back to the clock's own colours once it is over.
    const lit = light.get(pid);
    if (lit !== undefined && (r.state.phase === "venter" || r.state.phase === "av") && now > lit + cfg.maxRingMs) light.delete(pid);
    await carryOut(pid, r.effects, now, cfg.source);
    const ring = rings.get(pid);
    if (ring) await attend(pid, ring, cfg.source, now, r.effects.some((e) => e.kind === "sound"));
    keep(pid);
  }

  /** `fresh`: it rang on this tick, and has had its go. */
  async function attend(pid: string, r: Live, source: string | null, now: number, fresh: boolean): Promise<void> {
    if (r.over) return quiet(pid, r, now);
    if (hers(r)) { rings.delete(pid); return; }
    if (gone(pid, r)) return; // MA has not answered her press yet
    if (r.ends !== null && now >= r.ends) { // the chime is over
      r.sound = null;
      r.ends = null;
      if (!r.low && r.asked === null) { rings.delete(pid); return; } // nothing left to stop
    }
    if (!r.sound && !fresh) await tryRing(pid, r, source, now);
    // The fade up, one step per tick while it rings, until it is up or the child took the
    // volume (volumePressed). After that the level is theirs: it used to be set again on
    // every tick for as long as it rang.
    if (r.sound !== "record" || !r.fading || r.over || gone(pid, r)) return;
    const set = await room.setVolume(r.player, fadeLevel(now - r.since, r.herLevel, ceilingFor(db, pid))).then(() => true, () => false);
    if (set && now - r.since >= FADE_UP_MS) r.fading = false;
  }

  return {
    async tick(now = Date.now()) {
      await Promise.all(listProfiles(db).map(async ({ id: pid }) => {
        if (busy.has(pid)) return; // a slow MA must not stack ticks on top of each other
        busy.add(pid);
        try {
          await tickOne(pid, now);
        } catch (e) {
          say(pid).fault(`tick: ${(e as Error).message}`);
        } finally {
          busy.delete(pid);
        }
      }));
    },
    async press(pid, button, now = Date.now()) {
      const cfg = alarmConfig(db, pid);
      const r = step(stateOf(pid), { type: button, now, cfg, maxRingMs: cfg.maxRingMs });
      states.set(pid, r.state);
      await carryOut(pid, r.effects, now, cfg.source);
      // Pressed again while the speaker has not obeyed the first: not at the next tick, now.
      const left = r.effects.length ? undefined : rings.get(pid);
      if (left?.over) await quiet(pid, left, now);
      keep(pid);
      return r.effects.length > 0 || !!left?.over;
    },
    view(pid) {
      // The loop ticks every few seconds, so the machine's own state is current enough.
      const s = stateOf(pid);
      return { phase: s.phase, nextRing: s.ringAt, lightFullAt: light.get(pid) ?? null, chimedAt: chimed.get(pid) ?? null, fault: faults.get(pid) ?? null };
    },
    // Sounding, not merely in the ringing phase: an alarm with no record chosen plays its
    // chime once and stays "ringer" for minutes with the room quiet.
    ringing: (pid) => stateOf(pid).phase === "ringer" && !!rings.get(pid)?.sound,
    volumePressed(pid) {
      const r = rings.get(pid);
      if (!r?.fading || r.over || stateOf(pid).phase !== "ringer") return false;
      r.fading = false;
      keep(pid);
      log(pid, "volume pressed while ringing; the fade stops there");
      return true;
    },
    onEvent(fn) { listeners.push(fn); },
    onFault(fn) { faultListeners.push(fn); },
    async problems(now = Date.now()) {
      const out: string[] = [];
      const on = listProfiles(db).map((p) => p.id).filter((pid) => { const c = alarmConfig(db, pid); return c.enabled && c.wake !== "lys"; });
      if (on.length && !(await chime.url())) {
        out.push(`the alarm's chime cannot be fetched (${on.join(", ")}): SERVER_URL must be this server's address as Music Assistant reaches it`);
      }
      for (const [pid, f] of faults) {
        if (!on.includes(pid) || now - f.at > FAULT_KEPT_MS) continue;
        const r = rings.get(pid), trying = !!r && r.at === f.at && !r.over && !r.heard;
        const late = f.lateMs === undefined ? "" : `, ${Math.round(f.lateMs / 1000)} s late`;
        out.push(`${pid}: at the last ring ${f.heard === "late" ? `nothing could be played in time; it sounded${late}`
          : `the chime could not be played; ${f.heard === "station" ? `a station played instead${late}` : f.heard === "music" ? "the music went on"
          : trying ? "NOTHING was heard so far, and it is still trying" : "NOTHING was heard"}`}`);
      }
      return out;
    },
  };
}
