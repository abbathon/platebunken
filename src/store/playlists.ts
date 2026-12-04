/**
 * "Spillelister" on the older child's wall: the playlists a parent chose, each a row of album
 * sleeves under Topplista (server/playlists.ts).
 *
 * An ordered list of Music Assistant playlist uris per profile, at most eight. Only the uris
 * are kept; MA owns what is on each playlist, and every album on it still passes her explicit
 * filter and the block list before the page sees it. A playlist itself is never hers to start.
 *
 * Kept in `profile_setting` under a key DEFAULTS does not have (server/settings.ts), like the
 * chart (chart.ts): `PUT /api/settings` can never write it, the only writer is
 * `pb profile <id> --playlist`, and there is no migration.
 */
import type { DatabaseSync } from "node:sqlite";
import { playlistRef } from "./chart.ts";
import { profileSettings, setProfileSettings, type Profile } from "./profiles.ts";

const KEY = "wall.playlists";

/** Rows on her wall at most: a wall, not a library. */
export const MAX_WALL_PLAYLISTS = 8;

/** Her playlists, in the parent's order. Anything stored that is not a playlist uri is ignored. */
export function wallPlaylists(db: DatabaseSync, profileId: string): string[] {
  const v = profileSettings(db, profileId)[KEY];
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const u of v) if (typeof u === "string" && playlistRef(u) && !out.includes(u)) out.push(u);
  return out.slice(0, MAX_WALL_PLAYLISTS);
}

/** Replace the list. Throws on a uri that is not a playlist, a repeat, or more than the cap. */
export function setWallPlaylists(db: DatabaseSync, profileId: string, uris: readonly string[]): void {
  for (const u of uris) {
    if (!playlistRef(u)) throw new Error(`"${u}" is not a Music Assistant playlist uri (provider://playlist/id).`);
  }
  if (new Set(uris).size !== uris.length) throw new Error("A playlist is listed once.");
  if (uris.length > MAX_WALL_PLAYLISTS) throw new Error(`At most ${MAX_WALL_PLAYLISTS} playlists.`);
  setProfileSettings(db, profileId, { [KEY]: [...uris] });
}

/**
 * `pb profile <id> --playlist [list | add <uri> | remove <uri> | move <uri> <pos> | clear]`, as
 * a function the tests can call. Refused for the default profile and any approval profile, as
 * the chart is: his crate has one door, and a list from a catalogue would be a second one.
 */
export function playlistCommand(
  db: DatabaseSync,
  profile: Profile | null,
  defaultProfileId: string,
  args: readonly string[],
): { ok: boolean; message: string } {
  if (!profile) return { ok: false, message: "No such profile. See pb profiles." };
  if (profile.id === defaultProfileId || profile.gate !== "open-with-review") {
    return { ok: false, message: `${profile.id} has the approval gate; playlists are for an open-with-review profile (a wall).` };
  }
  const [action = "list", uri, pos] = args;
  const now = wallPlaylists(db, profile.id);
  const show = (list = wallPlaylists(db, profile.id)) => list.length
    ? `${profile.id} playlists:\n${list.map((u, i) => `  ${i + 1}. ${u}`).join("\n")}`
    : `${profile.id} playlists: none`;
  const save = (list: string[]) => {
    try {
      setWallPlaylists(db, profile.id, list);
      return { ok: true, message: show() };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  };
  if (action === "list" || action === "show") return { ok: true, message: show(now) };
  if (action === "clear") return save([]);
  if (action !== "add" && action !== "remove" && action !== "move") return { ok: false, message: "Use list, add <uri>, remove <uri>, move <uri> <position> or clear." };
  if (!uri) return { ok: false, message: `${action} needs a playlist uri (qobuz://playlist/<id>).` };
  if (!playlistRef(uri)) return { ok: false, message: `"${uri}" is not a Music Assistant playlist uri (provider://playlist/id).` };
  if (action === "add") {
    if (now.includes(uri)) return { ok: true, message: show(now) };
    if (now.length >= MAX_WALL_PLAYLISTS) return { ok: false, message: `${profile.id} has ${MAX_WALL_PLAYLISTS} playlists already; remove one first.` };
    return save([...now, uri]);
  }
  if (!now.includes(uri)) return { ok: false, message: `${uri} is not on ${profile.id}'s wall.` };
  if (action === "remove") return save(now.filter((u) => u !== uri));
  const n = Number(pos);
  if (!Number.isInteger(n) || n < 1) return { ok: false, message: "move needs a position: 1 is the top row." };
  const rest = now.filter((u) => u !== uri);
  rest.splice(Math.min(n, rest.length + 1) - 1, 0, uri);
  return save(rest);
}
