/**
 * Her room light, the parent's part (plan §10). One key in `profile_setting`, outside the
 * settings DEFAULTS, so a PUT to /api/settings (which a kiosk may send without a login) can
 * never write it:
 *
 *   light.parent  which HA lights are hers, her moods, whether she may control them
 *                 (Lysstyring) and whether Fest may run. /admin behind the login, and the two
 *                 switches from HA over MQTT.
 *
 * Her lights are HA light entities named one by one, never a group (owner, 2026-12-05). The
 * ids live in the database only: an entity id names a room in the household (no-personal-data).
 *
 * Validated on the way out, like alarm/store.ts: a bad row reads as the default. The default
 * has no lights, so a profile only gets the light sheet once a parent has chosen them.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";

const KEY = "light.parent";

export type Rgb = readonly [number, number, number];

/**
 * A mood: a name she reads, how bright, and either a colour or a white (kelvin). Or an HA scene
 * (`scene`, owner 2026-12-06): then HA sets her lights, `level` is not used, and `rgb`, when
 * given, is only the tile's colour on her wall.
 */
export interface LightMood { label: string; level: number; rgb: Rgb | null; kelvin: number | null; scene?: string }

export interface LightParent {
  /** HA light entity ids, one by one. Empty: no light on this wall. */
  lights: string[];
  moods: LightMood[];
  /** Lysstyring: she may change her lights from the wall. Off: the wall only shows them. */
  control: boolean;
  /** Fest tillatt: the Fest tile may run. */
  fest: boolean;
  /** The drawing of the room is shown on the kiosk (server/rooms.ts). Off until the parent turns it on. */
  room: boolean;
  /** Which light each lamp in the drawing is, by the drawing's own name for it. Only lights that are in `lights`. */
  lamps: Record<string, string>;
}

export const MAX_LIGHTS = 12;
export const MAX_MOODS = 8;
export const KELVIN = { min: 2000, max: 6500 } as const;

/** A first set, generic on purpose; the parent renames and recolours them in /admin. */
export const DEFAULT_MOODS: readonly LightMood[] = [
  { label: "Lese", level: 90, rgb: null, kelvin: 4000 },
  { label: "Kos", level: 40, rgb: null, kelvin: 2500 },
  { label: "Natt", level: 5, rgb: null, kelvin: 2200 },
  { label: "Hav", level: 50, rgb: [40, 140, 255], kelvin: null },
  { label: "Solnedgang", level: 55, rgb: [255, 110, 40], kelvin: null },
  { label: "Skog", level: 45, rgb: [60, 200, 90], kelvin: null },
];

export const PARENT_DEFAULTS: LightParent = { lights: [], moods: [...DEFAULT_MOODS], control: true, fest: true, room: false, lamps: {} };

const LAMP_KEY = /^[a-z][a-z0-9-]{0,19}$/;
export const isLampKey = (v: unknown): v is string => typeof v === "string" && LAMP_KEY.test(v);

export const isLightEntity = (v: unknown): v is string => typeof v === "string" && /^light\.[a-z0-9_]{1,80}$/.test(v);
export const isSceneEntity = (v: unknown): v is string => typeof v === "string" && /^scene\.[a-z0-9_]{1,80}$/.test(v);
const byte = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 255;
export const isRgb = (v: unknown): v is Rgb => Array.isArray(v) && v.length === 3 && v.every(byte);
export const isKelvin = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= KELVIN.min && v <= KELVIN.max;
const isLevel = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 100;

/** A mood as stored, or null. A scene, or exactly one of rgb and kelvin; a label she can read on a tile. */
export function moodFrom(v: unknown): LightMood | null {
  if (!v || typeof v !== "object") return null;
  const m = v as Record<string, unknown>;
  const label = typeof m.label === "string" ? m.label.trim() : "";
  if (!label || label.length > 20) return null;
  const rgb = isRgb(m.rgb) ? ([...m.rgb] as unknown as Rgb) : null;
  if (isSceneEntity(m.scene)) return { label, level: isLevel(m.level) ? m.level : 100, rgb, kelvin: null, scene: m.scene };
  if (!isLevel(m.level)) return null;
  const kelvin = isKelvin(m.kelvin) ? m.kelvin : null;
  if ((rgb === null) === (kelvin === null)) return null;
  return { label, level: m.level, rgb, kelvin };
}

function parentFrom(v: Record<string, unknown>): LightParent {
  const lights = Array.isArray(v.lights) ? [...new Set(v.lights.filter(isLightEntity))].slice(0, MAX_LIGHTS) : [];
  const moods = Array.isArray(v.moods)
    ? v.moods.map(moodFrom).filter((m): m is LightMood => m !== null).slice(0, MAX_MOODS)
    : [...DEFAULT_MOODS];
  const lamps = Object.fromEntries(Object.entries(obj(v.lamps)).filter(([k, id]) => isLampKey(k) && lights.includes(id as string)).slice(0, MAX_LIGHTS)) as Record<string, string>;
  // Strictly true, like every switch that shows a child something new.
  return { lights, moods, control: v.control !== false, fest: v.fest !== false, room: v.room === true, lamps };
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

export function lightParent(db: DatabaseSync, profileId: string): LightParent {
  return parentFrom(obj(profileSettings(db, profileId)[KEY]));
}

/**
 * A patch of the parent's part. Unknown fields are ignored; `lights`, `moods` and `lamps` replace
 * the whole list, and their bad entries are dropped. Returns what is stored.
 */
export function setLightParent(db: DatabaseSync, profileId: string, patch: Record<string, unknown>): LightParent {
  const cur = lightParent(db, profileId);
  const next = parentFrom({
    ...cur,
    ...(Array.isArray(patch.lights) ? { lights: patch.lights } : {}),
    ...(Array.isArray(patch.moods) ? { moods: patch.moods } : {}),
    ...(typeof patch.control === "boolean" ? { control: patch.control } : {}),
    ...(typeof patch.fest === "boolean" ? { fest: patch.fest } : {}),
    ...(typeof patch.room === "boolean" ? { room: patch.room } : {}),
    ...(patch.lamps && typeof patch.lamps === "object" ? { lamps: patch.lamps } : {}),
  });
  setProfileSettings(db, profileId, { [KEY]: next });
  return next;
}
