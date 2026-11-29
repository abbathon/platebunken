/**
 * Which profile plays to which speaker (docs/plans/2026-11-29-studio-and-sibling.md §5.8, P5).
 *
 * One speaker belongs to at most one profile. That is a rule rather than a preference, because
 * the speaker is how a listen is attributed: the server hears "track 2 started on player X" and
 * nothing else, so if two profiles shared X there would be no way to say whose listen it was. Her
 * listens would land in his numbers, or on his ListenBrainz account, and the other way round.
 *
 * The default profile's speaker is the server-wide target (`speaker.target()`), which is the
 * stored choice or `PLAYER_ID_PRIMARY`. Every other profile's is its own stored `playerId`.
 * The caller passes the default one in, so this file needs no Music Assistant and no module state.
 */
import type { DatabaseSync } from "node:sqlite";
import { listProfiles } from "../store/profiles.ts";
import { load } from "./settings.ts";

export interface Assignment {
  profileId: string;
  label: string;
  playerId: string;
}

/**
 * Every profile that has a speaker, the default profile first.
 *
 * The order is the tie-break for a store that already holds a clash (written before this rule,
 * or a `PLAYER_ID_PRIMARY` changed under a stored choice): the default profile wins, so the
 * existing child's listening is never the one that goes missing.
 */
export function assignments(db: DatabaseSync, defaultProfileId: string, defaultPlayer: string): Assignment[] {
  const profiles = listProfiles(db);
  const label = (id: string) => profiles.find((p) => p.id === id)?.label ?? id;
  const out: Assignment[] = [];
  if (defaultPlayer) out.push({ profileId: defaultProfileId, label: label(defaultProfileId), playerId: defaultPlayer });
  for (const p of profiles) {
    if (p.id === defaultProfileId) continue;
    const playerId = load(db, p.id).playerId;
    if (playerId) out.push({ profileId: p.id, label: p.label, playerId });
  }
  return out;
}

/** The profile that owns this player, other than `except`, or null when it is free. */
export function ownerOf(list: readonly Assignment[], playerId: string, except?: string): Assignment | null {
  return list.find((a) => a.playerId === playerId && a.profileId !== except) ?? null;
}

/**
 * Whose listens a queue's events are. A player_id and its queue_id are the same string in Music
 * Assistant. First match wins, so on a clash it is the default profile (see `assignments`).
 */
export function profileOfQueue(list: readonly Assignment[], queueId: string): string | null {
  return list.find((a) => a.playerId === queueId)?.profileId ?? null;
}

/** The sentence a parent sees when the speaker is taken. Says whose it is, by label. */
export const takenMessage = (owner: Assignment): string =>
  `That speaker is already used by the profile "${owner.label}". Choose another one, or move that profile first.`;
