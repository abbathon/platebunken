/**
 * "Spillelister" on the older child's wall: the playlists a parent chose, each a row of album
 * sleeves under Topplista (server/playlists.ts).
 *
 * An ordered list of Music Assistant playlist uris per profile (at most 50, a guard), each with an
 * optional name the parent gave the row (`--playlist name <uri> "<label>"`), shown instead of
 * Qobuz's own. MA owns what is on each playlist, and every album on it still passes her
 * explicit filter and the block list before the page sees it. A playlist itself is never hers
 * to start.
 *
 * Stored as a JSON array whose entries are a bare uri (no name, the 0.9.20 format, still read)
 * or `{ "uri": …, "name": …, "group": … }` for a named or shelved row. Only those are written as
 * objects, so a list with neither is byte-for-byte what 0.9.20 wrote.
 *
 * Kept in `profile_setting` under a key DEFAULTS does not have (server/settings.ts), like the
 * chart (chart.ts): `PUT /api/settings` can never write it, the only writer is
 * `pb profile <id> --playlist`, and there is no migration.
 */
import type { DatabaseSync } from "node:sqlite";
import { playlistRef } from "./chart.ts";
import { profileSettings, setProfileSettings, type Profile } from "./profiles.ts";

const KEY = "wall.playlists";

/**
 * Not a limit on her shop (owner, 2026-12-12: "we dont need a limit?"), only a guard against a
 * runaway script: each playlist costs MA two commands every three hours and its albums looked up
 * once. Eight until 0.9.42, twelve in 0.9.42; the rail scrolls and fades the edge with more beyond.
 */
export const MAX_WALL_PLAYLISTS = 50;

/** A row's own name at most, in characters: it heads a row on a 1920-wide wall. */
export const MAX_LABEL = 40;

/**
 * One playlist on her wall, the name a parent gave its row (null: Qobuz's own), and the heading
 * it is shelved under in her shop (0.9.43; null: none, it sits with the others at the end).
 */
export interface WallPlaylist { uri: string; label: string | null; group?: string | null }

/**
 * A row name as it will be kept, or why not: trimmed, 1–40 characters, no control characters
 * (a newline or a tab would break the heading and the HA attribute alike).
 */
export function cleanLabel(raw: string): { ok: true; label: string } | { ok: false; error: string } {
  const label = raw.trim();
  if (!label) return { ok: false, error: "A row name needs at least one character." };
  if (/\p{Cc}/u.test(label)) return { ok: false, error: "A row name cannot hold control characters (a newline, a tab)." };
  if ([...label].length > MAX_LABEL) return { ok: false, error: `A row name is at most ${MAX_LABEL} characters.` };
  return { ok: true, label };
}

/** Her playlists with their row names, in the parent's order. Anything stored that is not a playlist is ignored. */
export function wallPlaylistEntries(db: DatabaseSync, profileId: string): WallPlaylist[] {
  const v = profileSettings(db, profileId)[KEY];
  if (!Array.isArray(v)) return [];
  const out: WallPlaylist[] = [];
  for (const e of v) {
    const uri = typeof e === "string" ? e : e && typeof e === "object" && typeof (e as { uri?: unknown }).uri === "string" ? (e as { uri: string }).uri : null;
    if (!uri || !playlistRef(uri) || out.some((x) => x.uri === uri)) continue;
    const name = typeof e === "object" ? (e as { name?: unknown }).name : null;
    const c = typeof name === "string" ? cleanLabel(name) : null;
    const group = typeof e === "object" ? (e as { group?: unknown }).group : null;
    const g = typeof group === "string" ? cleanLabel(group) : null;
    out.push({ uri, label: c?.ok ? c.label : null, group: g?.ok ? g.label : null });
  }
  return out.slice(0, MAX_WALL_PLAYLISTS);
}

/** Her playlists, in the parent's order. */
export function wallPlaylists(db: DatabaseSync, profileId: string): string[] {
  return wallPlaylistEntries(db, profileId).map((e) => e.uri);
}

/** The name a parent gave each playlist's row, by uri. Only named rows are in it. */
export function playlistLabels(db: DatabaseSync, profileId: string): Map<string, string> {
  return new Map(wallPlaylistEntries(db, profileId).filter((e) => e.label).map((e) => [e.uri, e.label!] as const));
}

function write(db: DatabaseSync, profileId: string, list: readonly WallPlaylist[]): void {
  setProfileSettings(db, profileId, {
    [KEY]: list.map((e) => (e.label || e.group ? { uri: e.uri, ...(e.label ? { name: e.label } : {}), ...(e.group ? { group: e.group } : {}) } : e.uri)),
  });
}

/** The heading each playlist is shelved under in her shop, by uri. Only shelved rows are in it. */
export function playlistGroups(db: DatabaseSync, profileId: string): Map<string, string> {
  return new Map(wallPlaylistEntries(db, profileId).filter((e) => e.group).map((e) => [e.uri, e.group!] as const));
}

/**
 * Replace the whole list from /admin: each entry's uri, row name and heading, in order. Throws
 * on a uri that is not a playlist, a repeat, more than the guard, or a bad name or heading.
 */
export function replaceWallPlaylists(db: DatabaseSync, profileId: string, list: readonly { uri: string; label?: string | null; group?: string | null }[]): WallPlaylist[] {
  const out: WallPlaylist[] = [];
  for (const e of list) {
    if (!playlistRef(e.uri)) throw new Error(`"${e.uri}" is not a Music Assistant playlist uri (provider://playlist/id).`);
    if (out.some((x) => x.uri === e.uri)) throw new Error("A playlist is listed once.");
    const clean = (v: string | null | undefined, what: string) => {
      if (v === null || v === undefined || !v.trim()) return null;
      const c = cleanLabel(v);
      if (!c.ok) throw new Error(`${what}: ${c.error}`);
      return c.label;
    };
    out.push({ uri: e.uri, label: clean(e.label, "Row name"), group: clean(e.group, "Heading") });
  }
  if (out.length > MAX_WALL_PLAYLISTS) throw new Error(`At most ${MAX_WALL_PLAYLISTS} playlists.`);
  write(db, profileId, out);
  return wallPlaylistEntries(db, profileId);
}

/**
 * Replace the list. Throws on a uri that is not a playlist, a repeat, or more than the cap.
 * A playlist that stays keeps its row name; one that goes loses it.
 */
export function setWallPlaylists(db: DatabaseSync, profileId: string, uris: readonly string[]): void {
  for (const u of uris) {
    if (!playlistRef(u)) throw new Error(`"${u}" is not a Music Assistant playlist uri (provider://playlist/id).`);
  }
  if (new Set(uris).size !== uris.length) throw new Error("A playlist is listed once.");
  if (uris.length > MAX_WALL_PLAYLISTS) throw new Error(`At most ${MAX_WALL_PLAYLISTS} playlists.`);
  const had = wallPlaylistEntries(db, profileId);
  write(db, profileId, uris.map((uri) => { const e = had.find((x) => x.uri === uri); return { uri, label: e?.label ?? null, group: e?.group ?? null }; }));
}

/** Give a playlist on her wall its own row name, or with null go back to Qobuz's. Throws on a bad name or a playlist not on her wall. */
export function setPlaylistLabel(db: DatabaseSync, profileId: string, uri: string, label: string | null): void {
  const list = wallPlaylistEntries(db, profileId);
  if (!list.some((e) => e.uri === uri)) throw new Error(`${uri} is not on ${profileId}'s wall.`);
  let clean: string | null = null;
  if (label !== null) {
    const c = cleanLabel(label);
    if (!c.ok) throw new Error(c.error);
    clean = c.label;
  }
  write(db, profileId, list.map((e) => (e.uri === uri ? { ...e, label: clean } : e)));
}

/** Shelve a playlist under a heading in her shop, or with null under none. Throws on a bad heading or a playlist not on her wall. */
export function setPlaylistGroup(db: DatabaseSync, profileId: string, uri: string, group: string | null): void {
  const list = wallPlaylistEntries(db, profileId);
  if (!list.some((e) => e.uri === uri)) throw new Error(`${uri} is not on ${profileId}'s wall.`);
  let clean: string | null = null;
  if (group !== null) {
    const c = cleanLabel(group);
    if (!c.ok) throw new Error(c.error);
    clean = c.label;
  }
  write(db, profileId, list.map((e) => (e.uri === uri ? { ...e, group: clean } : e)));
}

/**
 * `pb profile <id> --playlist [list | add <uri> | remove <uri> | move <uri> <pos> | clear |
 * name <uri> "<label>" | name <uri> --clear]`, as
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
  const show = (list = wallPlaylistEntries(db, profile.id)) => list.length
    ? `${profile.id} playlists:\n${list.map((e, i) => `  ${i + 1}. ${e.label ? `"${e.label}"  ${e.uri}` : e.uri}${e.group ? `  [${e.group}]` : ""}`).join("\n")}`
    : `${profile.id} playlists: none`;
  const save = (list: string[]) => {
    try {
      setWallPlaylists(db, profile.id, list);
      return { ok: true, message: show() };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  };
  if (action === "list" || action === "show") return { ok: true, message: show() };
  if (action === "clear") return save([]);
  if (action !== "add" && action !== "remove" && action !== "move" && action !== "name" && action !== "group") {
    return { ok: false, message: `Use list, add <uri>, remove <uri>, move <uri> <position>, name <uri> "<name>", name <uri> --clear, group <uri> "<heading>", group <uri> --clear or clear.` };
  }
  if (!uri) return { ok: false, message: `${action} needs a playlist uri (qobuz://playlist/<id>).` };
  if (!playlistRef(uri)) return { ok: false, message: `"${uri}" is not a Music Assistant playlist uri (provider://playlist/id).` };
  if (action === "add") {
    if (now.includes(uri)) return { ok: true, message: show() };
    if (now.length >= MAX_WALL_PLAYLISTS) return { ok: false, message: `${profile.id} has ${MAX_WALL_PLAYLISTS} playlists already; remove one first.` };
    return save([...now, uri]);
  }
  if (!now.includes(uri)) return { ok: false, message: `${uri} is not on ${profile.id}'s wall.` };
  if (action === "group") {
    const rest = args.slice(2);
    if (!rest.length) return { ok: false, message: `group needs a heading in quotes, or --clear: group ${uri} "Norsk"` };
    try {
      setPlaylistGroup(db, profile.id, uri, rest.length === 1 && rest[0] === "--clear" ? null : rest.join(" "));
      return { ok: true, message: show() };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  }
  if (action === "name") {
    // The rest of the line is the name, so a forgotten pair of quotes still gives the whole of it.
    const rest = args.slice(2);
    if (!rest.length) return { ok: false, message: `name needs the row's name in quotes, or --clear: name ${uri} "Rolige sanger"` };
    try {
      setPlaylistLabel(db, profile.id, uri, rest.length === 1 && rest[0] === "--clear" ? null : rest.join(" "));
      return { ok: true, message: show() };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  }
  if (action === "remove") return save(now.filter((u) => u !== uri));
  const n = Number(pos);
  if (!Number.isInteger(n) || n < 1) return { ok: false, message: "move needs a position: 1 is the top row." };
  const rest = now.filter((u) => u !== uri);
  rest.splice(Math.min(n, rest.length + 1) - 1, 0, uri);
  return save(rest);
}
