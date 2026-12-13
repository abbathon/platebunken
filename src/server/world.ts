/**
 * "Verden rundt" (plan docs/plans/2026-12-12-verden-rundt.md): the room on her wall with a globe,
 * where each country shows the records most played there this week. Built on our own chart
 * playlists (chartLists.ts): one MA library playlist per country, made weekly from Apple's list.
 *
 * Per country she is shown **records, not songs**: the albums of the list's songs, in chart
 * order, each album once (Turkey's top ten songs were six from one album; showing it once and
 * reading on down the chart fixes that). Every song and album passes her gate exactly as in the
 * shop's crates (openSearch.ts `gateTracks`: her explicit filter, the block list), and what she
 * is shown is remembered for her, so she may play and pin exactly that.
 *
 * A country is in the room only while its list leaves at least WORLD_MIN records after her
 * filter: a thin week hides it by itself, and the device never explains why.
 *
 * Names: Qobuz mostly names Korean and Japanese records in Latin letters, and the lists were
 * matched by the Latin name first (chartLists.ts). Where an album's own title or artist is still
 * in another script, the song's name from MA is used when that one is Latin, since her kiosk
 * may have no font for those scripts. A record with no Latin title or no Latin artist at all is
 * left out (owner, 2026-12-12: no fonts added to the kiosk), and the next one down the chart
 * takes its place; it does not count towards WORLD_MIN.
 */
import type { DatabaseSync } from "node:sqlite";
import type { GatePolicy } from "./gate.ts";
import { gateTracks, rememberShown, type OpenSearchResult } from "./openSearch.ts";
import { SONGS_READ, type PlaylistList } from "./playlists.ts";
import { fold, notLatin } from "./chartLists.ts";
import { profileSettings, setProfileSettings } from "../store/profiles.ts";

const ENABLED_KEY = "verdenEnabled";
/**
 * Whether her wall has Verden rundt: off until a parent turns it on in /admin (released hidden,
 * 2026-12-12, so its frame rate can be measured on her kiosk first). Off: no door, and
 * /api/world answers 404.
 */
export const verdenEnabled = (db: DatabaseSync, profileId: string): boolean => profileSettings(db, profileId)[ENABLED_KEY] === true;
export const setVerdenEnabled = (db: DatabaseSync, profileId: string, on: boolean): void => setProfileSettings(db, profileId, { [ENABLED_KEY]: on });

/** Records a country needs after her filter to be in the room. */
export const WORLD_MIN = 10;
/** Records shown per country: "Nr. 1" and 2–10. */
export const WORLD_SHOWN = 10;

export interface WorldCountry {
  /** ISO 3166 alpha-2, lower case, as in CHART_LISTS. */
  cc: string;
  /** Different records on the list after her filter. */
  records: number;
  /** The first WORLD_SHOWN of them, in chart order. */
  albums: OpenSearchResult[];
}

/** The first name in Latin letters, else the first one. */
export const latinFirst = (...names: (string | null | undefined)[]): string => {
  const all = names.filter((n): n is string => !!n && !!n.trim());
  return all.find((n) => !notLatin(n)) ?? all[0] ?? "";
};

/**
 * The room's countries for this profile, from each country's list as last read (`list` null: not
 * read yet, or failed). In the order given; a country under WORLD_MIN is left out. Asks MA
 * nothing: every album was looked up when the playlist was read.
 */
export async function worldFor(
  db: DatabaseSync, profileId: string, policy: GatePolicy,
  lists: readonly { cc: string; list: PlaylistList | null }[], pinnedUris: ReadonlySet<string>,
): Promise<WorldCountry[]> {
  const shown = (await worldRows(db, profileId, policy, lists, pinnedUris)).filter((c) => c.records >= WORLD_MIN);
  // Only what the room shows is remembered as shown to her (MEMO_LIMIT, openSearch.ts).
  for (const c of shown) rememberShown(db, profileId, c.albums.map((a) => a.uri), lists.find((l) => l.cc === c.cc)?.list?.albums ?? []);
  return shown;
}

/**
 * Every country whose list was read, however few records it leaves (/admin shows them all).
 * Remembers nothing for her: what she may play and pin is only what worldFor shows.
 */
export async function worldRows(
  db: DatabaseSync, profileId: string, policy: GatePolicy,
  lists: readonly { cc: string; list: PlaylistList | null }[], pinnedUris: ReadonlySet<string>,
): Promise<WorldCountry[]> {
  if (policy.gate === "approval") return [];
  const out: WorldCountry[] = [];
  for (const { cc, list } of lists) {
    if (!list) continue;
    const songs = await gateTracks(db, null, profileId, policy, list.tracks, list.albums, pinnedUris, { max: SONGS_READ, considered: SONGS_READ, remember: false });
    const seen = new Set<string>();
    const albums: OpenSearchResult[] = [];
    for (const s of songs) {
      // Once per album, and once per release where Qobuz has the same record twice.
      const key = `${fold(s.album.artist)}|${fold(s.album.title)}`;
      if (seen.has(s.album.uri) || seen.has(key)) continue;
      seen.add(s.album.uri); seen.add(key);
      const title = latinFirst(s.album.title, s.title), artist = latinFirst(s.album.artist, s.artist);
      if (notLatin(title) || notLatin(artist)) continue;
      albums.push({ ...s.album, title, artist });
    }
    out.push({ cc, records: albums.length, albums: albums.slice(0, WORLD_SHOWN) });
  }
  return out;
}
