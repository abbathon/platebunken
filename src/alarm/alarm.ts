/**
 * The alarm clock (docs/plans/2026-11-29-studio-and-sibling.md §6), as pure logic: no clock,
 * no MA, no MQTT. The server feeds it the time and carries out what it asks for.
 *
 * The alarm time is when the sound starts. "Light first" begins LIGHT_LEAD_MS earlier.
 */

export const TZ = "Europe/Oslo";

export const ALARM_DAYS = ["hverdager", "alle", "helg"] as const;
export type AlarmDays = (typeof ALARM_DAYS)[number];

/** What wakes her (her choice, on her wall): sound, light first, or both. */
export const ALARM_WAKES = ["lyd", "lys", "begge"] as const;
export type AlarmWake = (typeof ALARM_WAKES)[number];

export interface AlarmConfig {
  enabled: boolean;
  /** "HH:MM", 24-hour, Oslo wall time. */
  time: string;
  days: AlarmDays;
  wake: AlarmWake;
}

const DAY_MS = 86_400_000;

/** The parts of an instant as Oslo wall time. */
function wall(ms: number): { y: number; m: number; d: number; hh: number; mm: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(ms);
  const n = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const y = n("year"), m = n("month"), d = n("day");
  return { y, m, d, hh: n("hour"), mm: n("minute"), weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

/** Oslo's offset from UTC at an instant, in ms. */
function offsetAt(ms: number): number {
  const w = wall(ms);
  return Date.UTC(w.y, w.m - 1, w.d, w.hh, w.mm) - Math.floor(ms / 60_000) * 60_000;
}

/** The instant an Oslo wall time happens. A time skipped by the spring change lands an hour later. */
function instant(y: number, m: number, d: number, hh: number, mm: number): number {
  const naive = Date.UTC(y, m - 1, d, hh, mm);
  const first = naive - offsetAt(naive);
  return naive - offsetAt(first);
}

/** Midnight in Oslo, the start of the day `now` is in. For "today" as the household means it. */
export function dayStart(now: number): number {
  const w = wall(now);
  return instant(w.y, w.m, w.d, 0, 0);
}

const dayMatches = (days: AlarmDays, weekday: number): boolean =>
  days === "alle" || (days === "helg") === (weekday === 0 || weekday === 6);

export const isAlarmTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** The next time the alarm rings (its sound time) strictly after `now`, or null when it is off. */
export function nextRing(cfg: AlarmConfig, now: number): number | null {
  if (!cfg.enabled || !isAlarmTime(cfg.time)) return null;
  const [hh, mm] = cfg.time.split(":").map(Number);
  const today = wall(now);
  const base = Date.UTC(today.y, today.m - 1, today.d);
  for (let i = 0; i <= 7; i++) {
    const day = new Date(base + i * DAY_MS);
    if (!dayMatches(cfg.days, day.getUTCDay())) continue;
    const t = instant(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), hh, mm);
    if (t > now) return t;
  }
  return null;
}

// ── The machine ──────────────────────────────────────────────────────────────────────────────

/** How long before the sound "light first" starts the wall's sunrise and wakes the screen. */
export const LIGHT_LEAD_MS = 10 * 60_000;

/** The sensor's states (HA shows these). */
export type AlarmPhase = "av" | "venter" | "lyser" | "ringer" | "slumrer";

export interface AlarmState {
  phase: AlarmPhase;
  /** The next sound time: the scheduled ring, or the end of a snooze. Null when off. */
  ringAt: number | null;
  /** The scheduled ring this belongs to (a snooze keeps it), so it is never rung twice. */
  scheduled: number | null;
  /** When the sound started, while ringing. */
  soundSince: number | null;
  /** Rings at or before this are done (rung, stopped or missed) and never come back. */
  doneUntil: number;
}

/**
 * A tick may come a little late (the loop runs every few seconds, the event loop can be busy).
 * A ring found later than this is treated as missed: skipped, never played late (§6).
 */
export const GRACE_MS = 2 * 60_000;

/** Space on her wall, or the snooze button in HA. */
export const SNOOZE_MS = 9 * 60_000;

/** What the server is asked to do. The machine never does any of it itself. */
export type Effect =
  | { kind: "wakeScreen" }
  /** Ease the wall from dusk to day, fully up at `fullAt`. */
  | { kind: "light"; fullAt: number }
  /** Start the wake-up sound, fading up from almost nothing (see fadeLevel). */
  | { kind: "sound" }
  /** A short chime over what is already playing (an MA announcement, as for notes). */
  | { kind: "chime" }
  /** Fade the wake-up sound down and stop it. */
  | { kind: "fadeOut" }
  | { kind: "event"; name: "ringing" | "snoozed" | "stopped" };

interface Common { now: number; cfg: AlarmConfig; maxRingMs: number }
export type AlarmEvent =
  | (Common & { type: "tick"; playing: boolean })
  | (Common & { type: "snooze" })
  | (Common & { type: "stop" });

/** A fresh machine at server start: every ring before `now` was missed and stays missed. */
export const initialAlarm = (now: number): AlarmState =>
  ({ phase: "av", ringAt: null, scheduled: null, soundSince: null, doneUntil: now });

const lightFirst = (w: AlarmWake) => w === "lys" || w === "begge";

type Result = { state: AlarmState; effects: Effect[] };

/** Back to waiting for the next scheduled ring after `done` (or off, when there is none). */
function rest(s: AlarmState, done: number, cfg: AlarmConfig): AlarmState {
  const doneUntil = Math.max(s.doneUntil, done);
  const ringAt = nextRing(cfg, doneUntil);
  return { phase: ringAt === null ? "av" : "venter", ringAt, scheduled: ringAt, soundSince: null, doneUntil };
}

/**
 * The alarm time. Already playing: only a chime over it (§6). Light only: no sound at all.
 * Either way that ring is done at once, and HA still hears that it rang.
 */
function ring(s: AlarmState, now: number, cfg: AlarmConfig, playing: boolean): Result {
  const rang: Effect = { kind: "event", name: "ringing" };
  if (playing) return { state: rest(s, s.scheduled ?? now, cfg), effects: [{ kind: "chime" }, rang] };
  if (cfg.wake === "lys") return { state: rest(s, s.scheduled ?? now, cfg), effects: [rang] };
  return { state: { ...s, phase: "ringer", soundSince: now }, effects: [{ kind: "sound" }, rang] };
}

export function step(s: AlarmState, ev: AlarmEvent): Result {
  const { now, cfg } = ev;
  const done = s.scheduled ?? now;

  if (ev.type === "snooze") {
    if (s.phase !== "ringer") return { state: s, effects: [] };
    return {
      state: { ...s, phase: "slumrer", ringAt: now + SNOOZE_MS, soundSince: null },
      effects: [{ kind: "fadeOut" }, { kind: "event", name: "snoozed" }],
    };
  }

  if (ev.type === "stop") {
    if (s.phase !== "ringer" && s.phase !== "slumrer" && s.phase !== "lyser") return { state: s, effects: [] };
    const effects: Effect[] = s.phase === "ringer" ? [{ kind: "fadeOut" }] : [];
    return { state: rest(s, done, cfg), effects: [...effects, { kind: "event", name: "stopped" }] };
  }

  if (s.phase === "ringer") {
    if (s.soundSince !== null && now - s.soundSince >= ev.maxRingMs) {
      return { state: rest(s, s.scheduled ?? now, cfg), effects: [{ kind: "fadeOut" }, { kind: "event", name: "stopped" }] };
    }
    return { state: s, effects: [] };
  }

  if (s.phase === "av" || s.phase === "venter") {
    const ringAt = nextRing(cfg, Math.max(s.doneUntil, now - GRACE_MS));
    if (ringAt === null) return { state: rest(s, s.doneUntil, cfg), effects: [] };
    const next: AlarmState = { ...s, phase: "venter", ringAt, scheduled: ringAt };
    if (now >= ringAt) return ring(next, now, cfg, ev.playing);
    if (lightFirst(cfg.wake) && now >= ringAt - LIGHT_LEAD_MS) {
      return { state: { ...next, phase: "lyser" }, effects: [{ kind: "wakeScreen" }, { kind: "light", fullAt: ringAt }] };
    }
    return { state: next, effects: [] };
  }

  // Rising light or a snooze for a ring the parent has since turned off or moved: that ring is
  // gone. Off never rings. A snooze ends as if stopped, and the next ring is the new schedule's.
  // A light-up is armed again for the new time: still within the lead, the light only moves;
  // otherwise it goes out ("stopped" puts the wall and HA's room light back, as a stop does).
  if (s.scheduled === null || nextRing(cfg, s.scheduled - 1) !== s.scheduled) {
    const stopped: Effect = { kind: "event", name: "stopped" };
    if (s.phase === "slumrer") return { state: rest(s, done, cfg), effects: [stopped] };
    const again = step({ ...s, phase: "venter" }, ev);
    return again.effects.length === 0 ? { state: again.state, effects: [stopped] } : again;
  }

  // Rising light or a snooze: ring when the time comes, unless the ticks stalled past it.
  if (s.ringAt !== null && now >= s.ringAt) {
    if (now - s.ringAt > GRACE_MS) return { state: rest(s, done, cfg), effects: [] };
    return ring(s, now, cfg, ev.playing);
  }
  return { state: s, effects: [] };
}

/** How long the wake-up sound takes to reach her level. */
export const FADE_UP_MS = 60_000;

/**
 * The wake-up sound's MA level `elapsedMs` after it started: from 1 (almost nothing) up to her
 * level, in a straight line over FADE_UP_MS. Never above the ceiling, whatever it is given:
 * a hearing-safety rule (PRODUCT.md), the same as levelFor in server/speaker.ts.
 */
export function fadeLevel(elapsedMs: number, herLevel: number, ceiling: number): number {
  const top = Math.max(1, Math.min(herLevel, ceiling));
  const t = Math.max(0, Math.min(1, elapsedMs / FADE_UP_MS));
  return Math.min(ceiling, Math.round(1 + (top - 1) * t));
}
