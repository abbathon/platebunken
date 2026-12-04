/**
 * Her first visit to Platebutikken (0.9.25): whether she has been shown round the shop, and
 * whether the starter pack ("Velg 3 plater å starte med") is still on offer. Once per profile,
 * not per browser: a kiosk that is wiped, or a second screen, does not show her round again.
 *
 * No table of its own: two profile_setting rows under keys settings.ts DEFAULTS does not have,
 * so `PUT /api/settings` can never write them (the same rule as wall.found and wall.top10).
 *
 *   wall.onboarding  { shopSeen: ISO | null, starter: "done" | null, dismissed: n }
 *                    written only by her own routes (herRoutes.ts): the shop's round seen,
 *                    the starter pack taken, or put away ("Ikke nå").
 *   wall.starter     the parent's shortlist for the starter pack, ≤ STARTER_MAX album uris,
 *                    written only by `pb profile <id> --starter` (starterCommand below).
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings, type Profile } from "./profiles.ts";

export const ONBOARDING_KEY = "wall.onboarding";
export const STARTER_KEY = "wall.starter";
/** The parent's shortlist at most. */
export const STARTER_MAX = 16;
/** How many she chooses. */
export const STARTER_PICK = 3;
/** Offered on her wall while she owns fewer records than this (and has not taken it). */
export const STARTER_BELOW = 5;
/** "Ikke nå" this many times, and it is not offered again. */
export const STARTER_DISMISS_MAX = 2;
/** The `from` her wall's stories say for a record from the pack (store/found.ts). */
export const FROM_STARTER = "Startpakken";

export interface Onboarding { shopSeen: string | null; starter: "done" | null; dismissed: number }

export function onboarding(db: DatabaseSync, profileId: string): Onboarding {
  const raw = profileSettings(db, profileId)[ONBOARDING_KEY] as Record<string, unknown> | undefined;
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const seen = typeof o.shopSeen === "string" && Number.isFinite(Date.parse(o.shopSeen)) ? o.shopSeen : null;
  const dismissed = Number.isInteger(o.dismissed) && (o.dismissed as number) > 0 ? Math.min(o.dismissed as number, 99) : 0;
  return { shopSeen: seen, starter: o.starter === "done" ? "done" : null, dismissed };
}

function write(db: DatabaseSync, profileId: string, next: Onboarding): Onboarding {
  setProfileSettings(db, profileId, { [ONBOARDING_KEY]: next });
  return next;
}

/** The shop's round was shown (or skipped). The first time is kept. */
export function markShopSeen(db: DatabaseSync, profileId: string, at = new Date()): Onboarding {
  const o = onboarding(db, profileId);
  return o.shopSeen ? o : write(db, profileId, { ...o, shopSeen: at.toISOString() });
}

/** "Ikke nå" on the starter pack. */
export function dismissStarter(db: DatabaseSync, profileId: string): Onboarding {
  const o = onboarding(db, profileId);
  return o.starter ? o : write(db, profileId, { ...o, dismissed: o.dismissed + 1 });
}

export function markStarterDone(db: DatabaseSync, profileId: string): Onboarding {
  return write(db, profileId, { ...onboarding(db, profileId), starter: "done" });
}

/**
 * Whether the starter pack is offered now: never once taken or put away twice; otherwise on
 * her first visit to the shop, or while her wall holds fewer than STARTER_BELOW records.
 */
export function starterOffered(o: Onboarding, owned: number): boolean {
  if (o.starter === "done" || o.dismissed >= STARTER_DISMISS_MAX) return false;
  return !o.shopSeen || owned < STARTER_BELOW;
}

/** An album uri as Music Assistant writes one: `<provider>://album/<id>`. */
const ALBUM_URI = /^[a-z0-9_-]+:\/\/album\/\S+$/;
export const isAlbumUri = (u: unknown): u is string => typeof u === "string" && u.length <= 200 && ALBUM_URI.test(u);

/** The parent's shortlist, in the parent's order. Anything stored that is not an album uri is ignored. */
export function starterList(db: DatabaseSync, profileId: string): string[] {
  const v = profileSettings(db, profileId)[STARTER_KEY];
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const u of v) if (isAlbumUri(u) && !out.includes(u)) out.push(u);
  return out.slice(0, STARTER_MAX);
}

/**
 * `pb profile <id> --starter [list | add <uri> | remove <uri> | clear]`, as a function the
 * tests can call; the CLI only parses argv and prints `message`. Refused for the approval
 * profile (his crate has one door) and for an unknown profile, like the shelves.
 */
export function starterCommand(
  db: DatabaseSync, profile: Profile | null, defaultProfileId: string, args: readonly string[],
): { ok: boolean; message: string } {
  if (!profile) return { ok: false, message: "No such profile. See pb profiles." };
  if (profile.id === defaultProfileId || profile.gate !== "open-with-review") {
    return { ok: false, message: `${profile.id} has the approval gate; the starter pack is for an open-with-review profile.` };
  }
  const [action = "list", uri] = args;
  const show = (list: string[]) => (list.length
    ? list.map((u, i) => `  ${i + 1}. ${u}`).join("\n")
    : "  (empty: Topplista's and her playlist rows' first LPs are offered)");
  const now = starterList(db, profile.id);
  const done = (list: string[]) => {
    setProfileSettings(db, profile.id, { [STARTER_KEY]: list });
    return { ok: true, message: `${profile.id} starter pack:\n${show(list)}` };
  };
  if (action === "list") return { ok: true, message: `${profile.id} starter pack:\n${show(now)}` };
  if (action === "clear") return done([]);
  if (action !== "add" && action !== "remove") return { ok: false, message: "Use list, add <uri>, remove <uri> or clear." };
  if (!uri) return { ok: false, message: `${action} needs an album uri.` };
  if (action === "remove") return done(now.filter((u) => u !== uri));
  if (!isAlbumUri(uri)) return { ok: false, message: `"${uri}" is not a Music Assistant album uri (provider://album/id).` };
  if (now.includes(uri)) return { ok: true, message: `${profile.id} starter pack:\n${show(now)}` };
  if (now.length >= STARTER_MAX) return { ok: false, message: `The starter pack holds at most ${STARTER_MAX} records; remove one first.` };
  return done([...now, uri]);
}
