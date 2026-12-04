/**
 * May this profile start this uri on its speaker? One answer, asked everywhere a child's choice
 * becomes sound: her play button (`/api/speaker/play`), her alarm when she chooses what wakes
 * her (`PUT /api/alarm/choice`), and the alarm again when it rings (alarmRunner.ts), because a
 * record blocked or a shelf emptied since she chose must not play at seven the next morning.
 *
 * It was written out once, inside the play route, and the alarm played its source without it:
 * any uri a page sent was stored and rung.
 *
 * The approval profile may start what is in his crate now (approved, released, not withdrawn:
 * the question the play log asks, `inCrate` in store/crate.ts) and not on the block list. It
 * used to pass anything, on the grounds that his page only holds uris from his crate. But a
 * page holds what it loaded: a record withdrawn or blocked since stayed playable from an open
 * sleeve or the now-playing bar, and any uri at all was taken for his alarm.
 *
 * The open gate passes
 *
 *   - an album its policy allows (explicit filter and block list, gate.ts), and
 *   - what a parent put on her listening shelves: the chosen uris, and the podcast episodes the
 *     shelves last put in front of her (listenShelves.ts `shelfUris`).
 *
 * The episodes are known only from Music Assistant, and are kept in memory. After a restart
 * nothing is kept until her page next asks for its shelves, and every episode she pressed
 * meanwhile was refused. So when nothing is kept the shelves are resolved here, before
 * refusing. That is the one case where the answer waits on MA; an album or a chosen uri never
 * does, so those refusals still do not depend on whether the room is reachable.
 */
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import { blockList } from "../store/blocks.ts";
import { getAlbum, inCrate } from "../store/crate.ts";
import type { Profile } from "../store/profiles.ts";
import { shelves as chosenShelves } from "../store/shelves.ts";
import { policyFor } from "./gate.ts";
import { createShelfCache, shelfUris } from "./listenShelves.ts";
import { admit } from "./openSearch.ts";

export interface PlayGate {
  mayStart(profile: Profile, uri: string): Promise<boolean>;
  /** The resolved shelves (a minute's cache), shared with `/api/listen-shelves`. */
  readonly shelves: ReturnType<typeof createShelfCache>;
}

/** `ma` answers null when Music Assistant is not configured or will not answer; it never throws. */
export function createPlayGate(
  db: DatabaseSync,
  ma: () => Promise<Pick<MassClient, "command"> | null>,
  shelves = createShelfCache(),
): PlayGate {
  return {
    shelves,
    async mayStart(profile, uri) {
      const policy = policyFor(profile.gate, profile.explicitFilter);
      if (policy.gate === "approval") {
        if (!inCrate(db, profile.id, uri)) return false;
        const album = getAlbum(db, uri);
        return album !== null && !blockList(db).isBlocked(album);
      }
      // A record she found in search is written down now, and then judged like any other.
      admit(db, profile.id, uri);
      if (policy.mayPlay(getAlbum(db, uri), blockList(db))) return true;
      const chosen = chosenShelves(db, profile.id);
      if (shelfUris(chosen, null).has(uri)) return true;
      // Only an episode is left, and only a podcast shelf has those.
      if (!chosen.podcast.length) return false;
      const resolved = shelves.last(profile.id) ?? await shelves.get(profile.id, await ma(), chosen);
      return shelfUris(chosen, resolved).has(uri);
    },
  };
}
