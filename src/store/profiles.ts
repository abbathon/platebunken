/**
 * Profiles: who a crate is for, and which gate stands in front of it.
 *
 * The `profile` table has existed since schema v1 so that a second child could be added without
 * renumbering the first child's crate. Schema v7 gives it a gate policy and two switches
 * (docs/plans/2026-11-29-studio-and-sibling.md §5). Ids are opaque and labels come from the
 * environment or the operator: no child's name is ever written into this repository.
 */
import type { DatabaseSync } from "node:sqlite";
import { getAlbum } from "./crate.ts";
import { blockList } from "./blocks.ts";
import { passesExplicit } from "../server/gate.ts";

export const GATES = ["approval", "open-with-review"] as const;
export type Gate = (typeof GATES)[number];

/** How the open gate treats the explicit flag (server/gate.ts, schema v7). */
export const EXPLICIT_FILTERS = ["strict", "marked", "off"] as const;
export type ExplicitFilter = (typeof EXPLICIT_FILTERS)[number];

export interface Profile {
  id: string;
  label: string;
  gate: Gate;
  /** Words on screen. Her page (Veggen) needs this and search both on (server/home.ts). */
  text: boolean;
  /** A search box. */
  search: boolean;
  /** The open gate's explicit filter, set by the parent. Unused for an approval profile. */
  explicitFilter: ExplicitFilter;
}

const toProfile = (r: Record<string, unknown>): Profile => ({
  id: r.id as string,
  label: r.label as string,
  gate: r.gate as Gate,
  text: r.text_on === 1,
  search: r.search_on === 1,
  explicitFilter: (r.explicit_filter ?? "marked") as ExplicitFilter,
});

export function getProfile(db: DatabaseSync, id: string): Profile | null {
  const r = db.prepare(`SELECT * FROM profile WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  return r ? toProfile(r) : null;
}

export function listProfiles(db: DatabaseSync): Profile[] {
  return (db.prepare(`SELECT * FROM profile ORDER BY created_at, id`).all() as Record<string, unknown>[]).map(toProfile);
}

/**
 * Ids go into a cookie and a URL on the kiosk, so they are kept to characters that need no
 * escaping anywhere. Opaque by convention; this only refuses what would break the plumbing.
 */
export const PROFILE_ID = /^[A-Za-z0-9_-]{1,32}$/;

export interface ProfileInput {
  id: string;
  label: string;
  gate: Gate;
  text?: boolean;
  search?: boolean;
  /** Left as it is on an existing profile when not given; `marked` for a new one. */
  explicitFilter?: ExplicitFilter;
}

/**
 * Add a profile, or update an existing one's label, gate and switches.
 *
 * An operator verb (`pb profile`), not a web route. The gate is the one property here that
 * decides what reaches a child, and the only web surfaces that could change it are behind a
 * four-digit child gate on the kiosk itself. A gate a phone can loosen is a setting, and
 * ARCHITECTURE.md §2 principle 6 says it is not one.
 */
export function createProfile(db: DatabaseSync, p: ProfileInput): Profile {
  if (!PROFILE_ID.test(p.id)) throw new Error(`Profile id "${p.id}" must be 1-32 of A-Z a-z 0-9 _ -.`);
  if (!GATES.includes(p.gate)) throw new Error(`Unknown gate "${p.gate}". Use ${GATES.join(" or ")}.`);
  if (p.explicitFilter !== undefined && !EXPLICIT_FILTERS.includes(p.explicitFilter)) {
    throw new Error(`Unknown explicit filter "${p.explicitFilter}". Use ${EXPLICIT_FILTERS.join(", ")}.`);
  }
  // An update that does not name a filter keeps the one the parent set before.
  const keep = p.explicitFilter === undefined ? 1 : 0;
  db.prepare(
    `INSERT INTO profile (id, label, created_at, gate, text_on, search_on, explicit_filter) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET label = excluded.label, gate = excluded.gate,
       text_on = excluded.text_on, search_on = excluded.search_on,
       explicit_filter = CASE WHEN ? THEN profile.explicit_filter ELSE excluded.explicit_filter END`,
  ).run(p.id, p.label, new Date().toISOString(), p.gate, p.text ? 1 : 0, p.search ? 1 : 0, p.explicitFilter ?? "marked", keep);
  return getProfile(db, p.id)!;
}

/**
 * Change a profile's gate. The CHECK on the column refuses anything that is not a policy, so a
 * typo cannot leave a profile with a gate nothing knows how to enforce.
 *
 * Changing a gate never touches what is already on a wall: what a parent approved stays
 * approved, and what she pinned stays pinned. It only changes what can be added from now on.
 */
export function setProfileGate(db: DatabaseSync, id: string, gate: Gate): boolean {
  return Number(db.prepare(`UPDATE profile SET gate = ? WHERE id = ?`).run(gate, id).changes) > 0;
}

/**
 * Change only a profile's explicit filter (server/gate.ts). Like a gate change it never
 * touches what is already on a wall; it only decides what can be added and played from now on.
 */
export function setExplicitFilter(db: DatabaseSync, id: string, filter: ExplicitFilter): boolean {
  if (!EXPLICIT_FILTERS.includes(filter)) throw new Error(`Unknown explicit filter "${filter}".`);
  return Number(db.prepare(`UPDATE profile SET explicit_filter = ? WHERE id = ?`).run(filter, id).changes) > 0;
}

/* ── settings for a profile that is not the default one ──────────────────
 * The default profile's settings stay in the v3 `setting` table (`settings()` in crate.ts),
 * untouched, so the existing child's settings screen reads and writes exactly what it always
 * did. See schema v7 for why nothing is copied.
 */

export function profileSettings(db: DatabaseSync, profileId: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const rows = db.prepare(`SELECT key, value FROM profile_setting WHERE profile_id = ?`).all(profileId) as Record<string, unknown>[];
  for (const r of rows) {
    try {
      out[r.key as string] = JSON.parse(r.value as string);
    } catch {
      // Same rule as the default table: one corrupt row must not stop a wall from rendering.
      console.warn(`[store] setting ${r.key} for ${profileId} is not valid JSON; ignoring it`);
    }
  }
  return out;
}

export function setProfileSettings(db: DatabaseSync, profileId: string, patch: Record<string, unknown>): void {
  const stmt = db.prepare(
    `INSERT INTO profile_setting (profile_id, key, value, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  );
  const t = new Date().toISOString();
  db.exec("BEGIN");
  try {
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) continue;
      stmt.run(profileId, k, JSON.stringify(v), t);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/* ── pinning: the open gate's only way onto a wall ─────────────────────── */

export interface PinResult {
  ok: boolean;
  /** For the parent or the log. Never shown to the child, who is never asked anything. */
  error?: string;
}

/**
 * The older child putting a record on her own wall.
 *
 * Placed at once, with the next append-only position: there is no trickle for her, because
 * the trickle exists so a pre-reader has a reason to walk over and look in the morning, and she
 * chose this one herself a second ago. Positions are still permanent and still never reused,
 * so everything the crate's triggers defend holds for her wall too.
 *
 * Refused for an approval profile, an album the store has never seen, an album her explicit
 * filter hides (server/gate.ts), and a blocked one. The first two are also refused by the database
 * (`approved_needs_review`, `approved_open_needs_clean`); the checks here are for the answer,
 * not the defence.
 */
export function pin(db: DatabaseSync, profileId: string, uri: string): PinResult {
  const p = getProfile(db, profileId);
  if (!p) return { ok: false, error: "unknown profile" };
  if (p.gate !== "open-with-review") return { ok: false, error: "this profile's crate is filled by the review queue" };
  const a = getAlbum(db, uri);
  if (!a) return { ok: false, error: "unknown album" };
  if (!passesExplicit(p.explicitFilter, a.explicit)) return { ok: false, error: `explicit for the ${p.explicitFilter} filter` };
  if (blockList(db).isBlocked(a)) return { ok: false, error: "blocked" };

  const row = db.prepare(`SELECT position, withdrawn_at FROM approved WHERE profile_id = ? AND uri = ?`)
    .get(profileId, uri) as { position: number | null; withdrawn_at: string | null } | undefined;
  if (row) {
    // Already hers. A pin taken down and pinned again returns to its own slot rather than
    // spending a new one, the same as `restore()` for the parent's withdraw.
    if (row.withdrawn_at) {
      db.prepare(`UPDATE approved SET withdrawn_at = NULL WHERE profile_id = ? AND uri = ?`).run(profileId, uri);
    }
    return { ok: true };
  }

  const t = new Date().toISOString();
  db.exec("BEGIN");
  try {
    const next = Number((db.prepare(`SELECT COALESCE(MAX(position) + 1, 0) AS n FROM approved WHERE profile_id = ?`)
      .get(profileId) as { n: number }).n);
    db.prepare(
      `INSERT INTO approved (profile_id, uri, approved_at, position, released_at) VALUES (?, ?, ?, ?, ?)`,
    ).run(profileId, uri, t, next, t);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    return { ok: false, error: (e as Error).message };
  }
  return { ok: true };
}
