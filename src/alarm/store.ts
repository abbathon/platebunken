/**
 * Where a profile's alarm lives (plan §6). Three keys in `profile_setting`, none in the
 * settings DEFAULTS, so a PUT to /api/settings can never write them:
 *
 *   alarm.parent  the time, on/off, days and how long it may ring: the parent's (/admin now,
 *                 HA over MQTT later).
 *   alarm.choice  what wakes her: sound, light first, or both, and which record or station.
 *                 Hers, chosen on her wall (/api/alarm/choice).
 *   alarm.ring    a ring that is not over, so that a restart in the middle of one can end it.
 *                 The runner's (server/alarmRunner.ts), and only it reads what is in it.
 *
 * Validated on the way out, like settings.ts: a bad row reads as the default, never as an
 * alarm nobody set. The default is OFF; a profile only rings once a parent turns it on.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "../store/profiles.ts";
import { ALARM_DAYS, ALARM_WAKES, isAlarmTime, type AlarmConfig, type AlarmDays, type AlarmWake } from "./alarm.ts";

const PARENT = "alarm.parent";
const CHOICE = "alarm.choice";
const RING = "alarm.ring";

/** The parent's limit on one ring, in whole minutes (§6: 3 by default). */
export const RING_MINUTES = { min: 1, max: 30, default: 3 } as const;

export interface AlarmParent { enabled: boolean; time: string; days: AlarmDays; maxRingMinutes: number }
export interface AlarmChoice { wake: AlarmWake; /** An MA uri from her wall or radio shelf; null = a chime. */ source: string | null }

export const PARENT_DEFAULTS: AlarmParent = { enabled: false, time: "07:00", days: "hverdager", maxRingMinutes: RING_MINUTES.default };
export const CHOICE_DEFAULTS: AlarmChoice = { wake: "begge", source: null };

const isDays = (v: unknown): v is AlarmDays => (ALARM_DAYS as readonly unknown[]).includes(v);
const isWake = (v: unknown): v is AlarmWake => (ALARM_WAKES as readonly unknown[]).includes(v);
const isMinutes = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= RING_MINUTES.min && v <= RING_MINUTES.max;
/** MA uris: library://radio/2, qobuz://album/123, ... */
export const isMediaUri = (v: unknown): v is string => typeof v === "string" && /^[a-z_]+:\/\/[^\s]{1,200}$/.test(v);

function parentFrom(v: Record<string, unknown>): AlarmParent {
  return {
    enabled: v.enabled === true,
    time: isAlarmTime(v.time) ? v.time : PARENT_DEFAULTS.time,
    days: isDays(v.days) ? v.days : PARENT_DEFAULTS.days,
    maxRingMinutes: isMinutes(v.maxRingMinutes) ? v.maxRingMinutes : PARENT_DEFAULTS.maxRingMinutes,
  };
}

function choiceFrom(v: Record<string, unknown>): AlarmChoice {
  return { wake: isWake(v.wake) ? v.wake : CHOICE_DEFAULTS.wake, source: isMediaUri(v.source) ? v.source : null };
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

export function alarmParent(db: DatabaseSync, profileId: string): AlarmParent {
  return parentFrom(obj(profileSettings(db, profileId)[PARENT]));
}

export function alarmChoice(db: DatabaseSync, profileId: string): AlarmChoice {
  return choiceFrom(obj(profileSettings(db, profileId)[CHOICE]));
}

/** A patch of the parent's part. Unknown or invalid fields are ignored; returns what is stored. */
export function setAlarmParent(db: DatabaseSync, profileId: string, patch: Record<string, unknown>): AlarmParent {
  const next = parentFrom({ ...alarmParent(db, profileId), ...validOnly(patch, {
    enabled: (v) => typeof v === "boolean", time: isAlarmTime, days: isDays, maxRingMinutes: isMinutes,
  }) });
  setProfileSettings(db, profileId, { [PARENT]: next });
  return next;
}

/** A patch of her part. `source: null` clears it back to a chime. */
export function setAlarmChoice(db: DatabaseSync, profileId: string, patch: Record<string, unknown>): AlarmChoice {
  const next = choiceFrom({ ...alarmChoice(db, profileId), ...validOnly(patch, {
    wake: isWake, source: (v) => v === null || isMediaUri(v),
  }) });
  setProfileSettings(db, profileId, { [CHOICE]: next });
  return next;
}

function validOnly(patch: Record<string, unknown>, checks: Record<string, (v: unknown) => boolean>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, ok] of Object.entries(checks)) if (k in patch && ok(patch[k])) out[k] = patch[k];
  return out;
}

export const alarmRing = (db: DatabaseSync, profileId: string): unknown => profileSettings(db, profileId)[RING] ?? null;
export const setAlarmRing = (db: DatabaseSync, profileId: string, ring: unknown): void => setProfileSettings(db, profileId, { [RING]: ring });

/** The machine's view of both parts. */
export function alarmConfig(db: DatabaseSync, profileId: string): AlarmConfig & { maxRingMs: number; source: string | null } {
  const p = alarmParent(db, profileId);
  const c = alarmChoice(db, profileId);
  return { enabled: p.enabled, time: p.time, days: p.days, wake: c.wake, source: c.source, maxRingMs: p.maxRingMinutes * 60_000 };
}
