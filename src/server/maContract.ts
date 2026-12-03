/**
 * What a tap needs from Music Assistant, checked without a sound.
 *
 * The MA 2.10 upgrade (2026-12-01) broke both walls twice over, and nothing said so until a
 * child pressed a record: the speakers' universal-player ids were gone, and `play_media`'s
 * `start_item` no longer matched the track uris the crate stores. Both were visible from here
 * with a few read-only commands. So this asks those questions, at boot and every half hour,
 * and the answer goes to the log, /metrics and Home Assistant (index.ts):
 *
 *   - does each profile's chosen speaker still exist in MA?
 *   - for a sample of records (each provider in each crate), does MA still find the record,
 *     and does its stored first track still match the way `playAlbum` sends it?
 *
 * The match uses `itemIdOf`, the same function `playAlbum` uses, and MA's own rule (exact
 * item_id or uri), so this cannot pass while a real tap would fail for that reason.
 * Never throws: a broken MA is a report with problems in it.
 */
import type { DatabaseSync } from "node:sqlite";
import { itemIdOf } from "../ma/client.ts";
import { crate, tracks as storedTracks, type StoredTrack } from "../store/crate.ts";
import { listProfiles } from "../store/profiles.ts";
import { config } from "./config.ts";
import { load } from "./settings.ts";

export interface ContractInput {
  /** Each profile's chosen speaker; an empty id means none is chosen. */
  players: { profile: string; id: string }[];
  albums: { profile: string; uri: string; provider: string; itemId: string; tracks: StoredTrack[] }[];
}

export interface ContractReport {
  at: number;
  maVersion: string | null;
  ok: boolean;
  problems: string[];
  checked: { players: number; albums: number };
}

interface MaLike {
  readonly info: { server_version: string } | null;
  command<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  albumTracks(itemId: string, provider: string): Promise<{ item_id: string; uri: string }[]>;
}

const msg = (e: unknown) => (e as Error)?.message ?? String(e);

export async function checkMaContract(ma: MaLike, input: ContractInput, now = Date.now()): Promise<ContractReport> {
  const problems: string[] = [];

  let known: Set<string> | null = null;
  try {
    known = new Set((await ma.command<{ player_id: string }[]>("players/all")).map((p) => p.player_id));
  } catch (e) {
    problems.push(`MA did not list its players: ${msg(e)}`);
  }
  for (const { profile, id } of input.players) {
    if (!id) problems.push(`${profile}: no speaker chosen`);
    else if (known && !known.has(id)) problems.push(`${profile}: speaker ${id} no longer exists in MA (choose it again in /admin)`);
  }

  for (const a of input.albums) {
    const first = a.tracks.find((t) => t.uri);
    try {
      const live = await ma.albumTracks(a.itemId, a.provider);
      if (!live.length) { problems.push(`${a.profile}: MA finds no tracks on ${a.uri}`); continue; }
      if (!first?.uri) continue; // an album without track uris plays from the top; nothing to match
      const want = itemIdOf(first.uri);
      if (!live.some((t) => t.item_id === want || t.uri === want)) {
        problems.push(`${a.profile}: MA no longer recognises the start track of ${a.uri} (${first.uri}); a tap would not start it`);
      }
    } catch (e) {
      problems.push(`${a.profile}: MA could not read ${a.uri}: ${msg(e)}`);
    }
  }

  return {
    at: now,
    maVersion: ma.info?.server_version ?? null,
    ok: problems.length === 0,
    problems,
    checked: { players: input.players.length, albums: input.albums.length },
  };
}

/**
 * What to check, from the store: each profile's speaker, and per profile the first record of
 * each provider in its crate (Qobuz, the library, …) plus the last one released. A handful
 * of commands, not the whole crate: the failures this exists for break every record at once.
 */
export function contractInput(db: DatabaseSync): ContractInput {
  const players: ContractInput["players"] = [];
  const albums: ContractInput["albums"] = [];
  for (const p of listProfiles(db)) {
    const isDefault = p.id === config.profile.id;
    players.push({ profile: p.id, id: load(db, p.id).playerId ?? (isDefault ? config.playerId : "") ?? "" });
    const slots = crate(db, p.id).map((s) => s.album).filter((a) => a !== null);
    const pick = new Map<string, (typeof slots)[number]>();
    for (const a of slots) if (!pick.has(a.provider)) pick.set(a.provider, a);
    const last = slots.at(-1);
    if (last) pick.set(`last:${last.uri}`, last);
    for (const a of new Set(pick.values())) {
      albums.push({ profile: p.id, uri: a.uri, provider: a.provider, itemId: a.itemId, tracks: storedTracks(db, a.uri) });
    }
  }
  return { players, albums };
}
