/**
 * The playlist a parent chose as "Topplista · Pop" on the older child's wall
 * (docs/research/20-qobuz-charts.md, server/chart.ts).
 *
 * Music Assistant 2.10 has no chart of its own to ask Qobuz for, so until it does (2.11: the
 * most-streamed row) the list is a playlist a person picked: one Music Assistant playlist uri
 * per profile. Only the uri is kept; MA owns what is on the playlist, and every song on it
 * still passes her explicit filter and the block list before the page sees it. The playlist
 * itself is never hers to start.
 *
 * Kept in `profile_setting` under a key DEFAULTS does not have (server/settings.ts), like the
 * listening shelves (shelves.ts): `PUT /api/settings` can never write it, the only writer is
 * `pb profile <id> --chart`, and there is no migration.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings, type Profile } from "./profiles.ts";

const KEY = "chart.pop";

/** `<provider>://playlist/<id>`: `qobuz://playlist/1234`, `library://playlist/7`. */
const URI = /^([a-z0-9_-]+):\/\/playlist\/([^\s/]+)$/;

/** What `music/playlists/playlist_tracks` is asked with, or null for anything not a playlist uri. */
export function playlistRef(uri: string): { provider: string; itemId: string } | null {
  const m = URI.exec(uri);
  return m ? { provider: m[1], itemId: m[2] } : null;
}

export function chartPlaylist(db: DatabaseSync, profileId: string): string | null {
  const v = profileSettings(db, profileId)[KEY];
  return typeof v === "string" && playlistRef(v) ? v : null;
}

/** null takes the choice away. Throws on anything that is not a playlist uri. */
export function setChartPlaylist(db: DatabaseSync, profileId: string, uri: string | null): void {
  if (uri !== null && !playlistRef(uri)) throw new Error(`"${uri}" is not a Music Assistant playlist uri (provider://playlist/id).`);
  setProfileSettings(db, profileId, { [KEY]: uri });
}

/**
 * `pb profile <id> --chart [show | set <uri> | clear]`, as a function the tests can call.
 * Refused for the default profile and any approval profile, as the shelves are: his crate has
 * one door, and a list from a catalogue would be a second one.
 */
export function chartCommand(
  db: DatabaseSync,
  profile: Profile | null,
  defaultProfileId: string,
  args: readonly string[],
): { ok: boolean; message: string } {
  if (!profile) return { ok: false, message: "No such profile. See pb profiles." };
  if (profile.id === defaultProfileId || profile.gate !== "open-with-review") {
    return { ok: false, message: `${profile.id} has the approval gate; the chart is for an open-with-review profile.` };
  }
  const [action = "show", uri] = args;
  const show = () => {
    const now = chartPlaylist(db, profile.id);
    return `${profile.id} chart: ${now ?? "no playlist chosen (Music Assistant's Qobuz most-streamed row is used when it has one)"}`;
  };
  if (action === "show") return { ok: true, message: show() };
  if (action === "clear") { setChartPlaylist(db, profile.id, null); return { ok: true, message: show() }; }
  if (action !== "set") return { ok: false, message: "Use show, set <uri> or clear." };
  if (!uri) return { ok: false, message: "set needs a playlist uri (qobuz://playlist/<id>)." };
  try {
    setChartPlaylist(db, profile.id, uri);
    return { ok: true, message: show() };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
