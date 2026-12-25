/**
 * The volume ceiling of one profile's room, and the level a record starts at there.
 *
 * The parent's own limit for the kiosk (/admin, `volumeLimit`) comes first. With none, the rule is
 * config.ts's (`roomCeilings`: VOLUME_CEILING, or the room's own `VOLUME_CEILING__<ID>`). It was
 * .env alone until 0.9.64: the parent wanted to change it without a redeploy (2026-12-25). It is
 * still a hearing-safety limit, and the parent's login guards it (settings.ts, PARENT_SETTINGS).
 * This file only joins them to the profiles in the store, so that every
 * place that sets a level on a child's speaker asks one question: the play route and the volume
 * button (speaker.ts), the parent's volume from the phone, the alarm's fade
 * and chime, the studio's restore, and the number the page is shown.
 *
 * Asked per use, not kept: a profile can be added with `pb profile` while the server runs, and
 * the answer for an existing room can then change (two ids that map to one variable).
 */
import type { DatabaseSync } from "node:sqlite";
import { settings as readDefault } from "../store/crate.ts";
import { listProfiles, profileSettings } from "../store/profiles.ts";
import { config, roomCeilings } from "./config.ts";

export const VOLUME_LIMIT_MIN = 10;

/** A limit as the parent may set it, or null for "what the server says". Anything odd is null, never louder. */
export const volumeLimitOf = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= VOLUME_LIMIT_MIN && v <= 100 ? v : null;

/** No profile named means the default one, as everywhere else. Never above 100, never NaN. */
export function ceilingFor(db: DatabaseSync, profileId?: string): number {
  const id = profileId || config.profile.id;
  const s = id === config.profile.id ? readDefault(db) : profileSettings(db, id);
  return volumeLimitOf(s.volumeLimit) ?? serverCeiling(db, id);
}

/** What .env says for this room, whatever the parent has set. */
export function serverCeiling(db: DatabaseSync, profileId?: string): number {
  const id = profileId || config.profile.id;
  const ids = [...listProfiles(db).map((p) => p.id), id];
  return roomCeilings(config.volume.ceiling, config.volume.roomCeilings, ids).ceilings.get(id) ?? config.volume.ceiling;
}

/** VOLUME_START, but never above the room's ceiling. */
export const startFor = (db: DatabaseSync, profileId?: string): number =>
  Math.min(config.volume.start, ceilingFor(db, profileId));
