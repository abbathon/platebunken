/**
 * Her own lists of songs: "Dansesanger", "Til bilturen". A heart puts a song in one place, Mine sanger;
 * a list has a name she gives it and an order she decides (the owner, 2026-12-26).
 *
 * A list holds songs from records that hang on her wall, named as a heart names them: the record, and the
 * song's number on it. So it is a way of sorting what she has, and not a way round her gate. The songs of
 * a record she takes down are out of sight, and back in their places when it hangs again.
 *
 * Kept in the profile's own settings, as her practice is: no table of its own.
 */
import type { DatabaseSync } from "node:sqlite";
import { blockList } from "./blocks.ts";
import { getAlbum, inCrate, tracks } from "./crate.ts";
import { profileSettings, setProfileSettings } from "./profiles.ts";
import { shelfName } from "./wallShelves.ts";

export const MAX_LISTS = 8;
export const MAX_SONGS = 60;
const KEY = "songLists";

export interface SongRef { album: string; n: number }
export interface ListSong extends SongRef { title: string; artist: string }
export interface SongList { id: number; name: string; songs: ListSong[] }
interface Kept { id: number; name: string; songs: SongRef[] }

const isRef = (x: unknown): x is SongRef => !!x && typeof (x as SongRef).album === "string" && Number.isInteger((x as SongRef).n);
const same = (a: SongRef, b: SongRef) => a.album === b.album && a.n === b.n;

function kept(db: DatabaseSync, profileId: string): Kept[] {
  const v = profileSettings(db, profileId)[KEY];
  return !Array.isArray(v) ? [] : (v as Kept[]).filter((l) => l && Number.isInteger(l.id) && typeof l.name === "string" && Array.isArray(l.songs))
    .map((l) => ({ id: l.id, name: l.name, songs: l.songs.filter(isRef).map(({ album, n }) => ({ album, n })) }));
}
const save = (db: DatabaseSync, profileId: string, lists: Kept[]) => setProfileSettings(db, profileId, { [KEY]: lists });
/** Changes one list, and says whether there was one to change. */
function change(db: DatabaseSync, profileId: string, id: unknown, how: (l: Kept) => boolean): boolean {
  const all = kept(db, profileId), l = all.find((x) => x.id === id);
  if (!l || !how(l)) return false;
  save(db, profileId, all);
  return true;
}

/** Looks up songs by record, each record once. null for a song she cannot have now. */
function looker(db: DatabaseSync, profileId: string) {
  const blocks = blockList(db), seen = new Map<string, Map<number, ListSong & { uri: string | null }> | null>();
  return (ref: SongRef) => {
    if (!seen.has(ref.album)) {
      const album = inCrate(db, profileId, ref.album) ? getAlbum(db, ref.album) : null;
      seen.set(ref.album, !album || blocks.isBlocked(album) ? null
        : new Map(tracks(db, ref.album).map((t) => [t.n, { album: ref.album, n: t.n, title: t.title, artist: album.artist, uri: t.uri }])));
    }
    return seen.get(ref.album)?.get(ref.n) ?? null;
  };
}

export function songLists(db: DatabaseSync, profileId: string): SongList[] {
  const look = looker(db, profileId);
  return kept(db, profileId).map((l) => ({ id: l.id, name: l.name,
    songs: l.songs.flatMap((r) => { const s = look(r); return s ? [{ album: s.album, n: s.n, title: s.title, artist: s.artist }] : []; }) }));
}

/** What to play, from a song in it or from the first: Music Assistant's names of the songs. A song without one is passed over. */
export function listUris(db: DatabaseSync, profileId: string, id: unknown, from?: unknown): string[] {
  const l = kept(db, profileId).find((x) => x.id === id), look = looker(db, profileId);
  const songs = (l?.songs ?? []).map(look).filter((s) => !!s?.uri);
  const start = isRef(from) ? songs.findIndex((s) => same(s!, from)) : 0;
  return songs.slice(Math.max(0, start)).map((s) => s!.uri!);
}

export type MadeList = { ok: true; id: number } | { ok: false; error: "name" | "full" };
export function createList(db: DatabaseSync, profileId: string, rawName: unknown): MadeList {
  const name = shelfName(rawName), all = kept(db, profileId);
  if (!name) return { ok: false, error: "name" };
  if (all.length >= MAX_LISTS) return { ok: false, error: "full" };
  const id = Math.max(0, ...all.map((l) => l.id)) + 1;
  save(db, profileId, [...all, { id, name, songs: [] }]);
  return { ok: true, id };
}
export function renameList(db: DatabaseSync, profileId: string, id: unknown, rawName: unknown): boolean {
  const name = shelfName(rawName);
  return !!name && change(db, profileId, id, (l) => { l.name = name; return true; });
}
/** The list goes. Its songs stay where they were, hearts and all. */
export function removeList(db: DatabaseSync, profileId: string, id: unknown): boolean {
  const all = kept(db, profileId), rest = all.filter((l) => l.id !== id);
  if (rest.length === all.length) return false;
  save(db, profileId, rest);
  return true;
}
/** Into the list, last, or out of it. A song she cannot have now goes in nowhere. */
export function putSong(db: DatabaseSync, profileId: string, id: unknown, ref: unknown, on: boolean): boolean {
  if (!isRef(ref)) return false;
  if (on && !looker(db, profileId)(ref)) return false;
  return change(db, profileId, id, (l) => {
    const without = l.songs.filter((s) => !same(s, ref));
    if (!on) { l.songs = without; return true; }
    if (without.length < l.songs.length) return true;                       // there already, and keeps its place
    if (l.songs.length >= MAX_SONGS) return false;
    l.songs.push({ album: ref.album, n: ref.n });
    return true;
  });
}
/** One place up among the songs she sees: past any that are out of sight for now. */
export function songUp(db: DatabaseSync, profileId: string, id: unknown, ref: unknown): boolean {
  if (!isRef(ref)) return false;
  const look = looker(db, profileId);
  return change(db, profileId, id, (l) => {
    const i = l.songs.findIndex((s) => same(s, ref));
    let to = i - 1;
    while (to >= 0 && !look(l.songs[to]!)) to--;
    if (i < 0 || to < 0) return false;
    l.songs.splice(to, 0, ...l.songs.splice(i, 1));
    return true;
  });
}
