/**
 * The volume ceiling of one profile's room, and the level a record starts at there.
 *
 * The rule is config.ts's (`roomCeilings`: VOLUME_CEILING, or the room's own
 * `VOLUME_CEILING__<ID>`). This file only joins it to the profiles in the store, so that every
 * place that sets a level on a child's speaker asks one question: the play route and the volume
 * button (speaker.ts), the parent's volume from the phone, notes read aloud, the alarm's fade
 * and greeting, the studio's restore, and the number the page is shown.
 *
 * Asked per use, not kept: a profile can be added with `pb profile` while the server runs, and
 * the answer for an existing room can then change (two ids that map to one variable).
 */
import type { DatabaseSync } from "node:sqlite";
import { listProfiles } from "../store/profiles.ts";
import { config, roomCeilings } from "./config.ts";

/** No profile named means the default one, as everywhere else. Never above 100, never NaN. */
export function ceilingFor(db: DatabaseSync, profileId?: string): number {
  const id = profileId || config.profile.id;
  const ids = [...listProfiles(db).map((p) => p.id), id];
  return roomCeilings(config.volume.ceiling, config.volume.roomCeilings, ids).ceilings.get(id) ?? config.volume.ceiling;
}

/** VOLUME_START, but never above the room's ceiling. */
export const startFor = (db: DatabaseSync, profileId?: string): number =>
  Math.min(config.volume.start, ceilingFor(db, profileId));
