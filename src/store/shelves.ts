/**
 * The listening shelves the parent chooses for a profile: radio stations, podcasts (NRK
 * hørespill among them) and audiobooks (docs/plans/2026-11-29-studio-and-sibling.md §2).
 *
 * Only Music Assistant uris are stored, never names or artwork: MA owns what a station or a
 * book is, and the server asks it when the page wants the shelf (server/listenShelves.ts).
 * A uri here is a choice, not a catalogue entry, so the order is the parent's and nothing is
 * filtered for explicit content: a person picked every one of them.
 *
 * Kept in `profile_setting` under keys DEFAULTS does not have (server/settings.ts), so
 * `PUT /api/settings` — behind a four-digit child gate on the kiosk itself — can never write
 * them. The only writer is `pb profile <id> --shelf`, inside the container, like the gate.
 * That also means no migration: the table exists since v7.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings, type Profile } from "./profiles.ts";

export const SHELVES = ["radio", "podcast", "audiobook"] as const;
export type ShelfKind = (typeof SHELVES)[number];

const KEY: Record<ShelfKind, string> = {
  radio: "listenShelf.radio",
  podcast: "listenShelf.podcast",
  audiobook: "listenShelf.audiobook",
};

/**
 * `<provider>://<media type>/<id>`, the shape MA gives every item — `library://radio/12`,
 * `radiobrowser://radio/<uuid>`, `podcastfeed://podcast/<id>`, `audiobookshelf://audiobook/<id>`.
 * The media type must be the shelf's own, so a station cannot be filed as a book by a typo.
 */
const URI = /^[a-z0-9_-]+:\/\/([a-z_]+)\/\S+$/;

export function shelfUriError(kind: ShelfKind, uri: string): string | null {
  const m = URI.exec(uri);
  if (!m) return `"${uri}" is not a Music Assistant uri (provider://${kind}/id).`;
  if (m[1] !== kind) return `"${uri}" is a ${m[1]}, not a ${kind}.`;
  return null;
}

export const isShelf = (s: string): s is ShelfKind => (SHELVES as readonly string[]).includes(s);

export function shelf(db: DatabaseSync, profileId: string, kind: ShelfKind): string[] {
  const v = profileSettings(db, profileId)[KEY[kind]];
  return Array.isArray(v) ? v.filter((u): u is string => typeof u === "string" && !shelfUriError(kind, u)) : [];
}

export function shelves(db: DatabaseSync, profileId: string): Record<ShelfKind, string[]> {
  return { radio: shelf(db, profileId, "radio"), podcast: shelf(db, profileId, "podcast"), audiobook: shelf(db, profileId, "audiobook") };
}

/** Append a uri to a shelf. Adding one that is already there changes nothing. */
export function addToShelf(db: DatabaseSync, profileId: string, kind: ShelfKind, uri: string): string[] {
  const err = shelfUriError(kind, uri);
  if (err) throw new Error(err);
  const now = shelf(db, profileId, kind);
  if (now.includes(uri)) return now;
  const next = [...now, uri];
  setProfileSettings(db, profileId, { [KEY[kind]]: next });
  return next;
}

export function removeFromShelf(db: DatabaseSync, profileId: string, kind: ShelfKind, uri: string): string[] {
  const next = shelf(db, profileId, kind).filter((u) => u !== uri);
  setProfileSettings(db, profileId, { [KEY[kind]]: next });
  return next;
}

/**
 * `pb profile <id> --shelf <kind> [list | add <uri> | remove <uri>]`, as a function the tests
 * can call. The CLI only parses argv and prints `message`.
 *
 * Refused for the default profile and for any approval profile: his crate has one door, the
 * review queue, and a station on a shelf would be a second one. Also for an unknown profile,
 * so a typo cannot leave choices filed under an id no kiosk will ever be bound to.
 */
export function shelfCommand(
  db: DatabaseSync,
  profile: Profile | null,
  defaultProfileId: string,
  args: readonly string[],
): { ok: boolean; message: string } {
  if (!profile) return { ok: false, message: "No such profile. See pb profiles." };
  if (profile.id === defaultProfileId || profile.gate !== "open-with-review") {
    return { ok: false, message: `${profile.id} has the approval gate; listening shelves are for an open-with-review profile.` };
  }
  const [kind, action = "list", uri] = args;
  if (!kind || !isShelf(kind)) return { ok: false, message: `--shelf must be ${SHELVES.join(", ")}.` };
  const show = (list: string[]) => list.length ? list.map((u, i) => `  ${i + 1}. ${u}`).join("\n") : "  (empty)";
  if (action === "list") return { ok: true, message: `${profile.id} ${kind}:\n${show(shelf(db, profile.id, kind))}` };
  if (action !== "add" && action !== "remove") return { ok: false, message: "Use list, add <uri> or remove <uri>." };
  if (!uri) return { ok: false, message: `${action} needs a uri.` };
  try {
    const list = action === "add" ? addToShelf(db, profile.id, kind, uri) : removeFromShelf(db, profile.id, kind, uri);
    return { ok: true, message: `${profile.id} ${kind}:\n${show(list)}` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
