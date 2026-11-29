/**
 * The gate policies, as one small strategy each (docs/plans/2026-11-29-studio-and-sibling.md §5.5).
 *
 * `approval` is the product as it has always been: nothing reaches the child's crate unless a
 * parent approved it, and the boundary is upstream of everything here — in `approve()` and in
 * the `approved_needs_review` trigger. This policy therefore adds no checks of its own. What
 * the younger child can press today plays exactly as it did, because the page only ever holds
 * uris from his crate.
 *
 * `open-with-review` is the older child's: anything that passes her explicit filter, minus the
 * block list, and the parent reviews afterwards. The filter is the parent's, per profile
 * (`profile.explicit_filter`, schema v7), because Music Assistant's providers disagree about
 * the flag (§5.9):
 *
 *   strict  only `explicit === false` passes. Unmarked counts as explicit (docs/research/03 §4),
 *           so a provider that never says "clean" is invisible — and Qobuz never does: it sets
 *           the flag only when `parental_warning` is on. Strict on Qobuz is an empty search.
 *   marked  the default. Only `explicit === true` is hidden; clean and unmarked pass. The
 *           parent's decision ("explicit is not that important"); the block list is the fence.
 *   off     no explicit filtering at all.
 *
 * The block list applies in every mode. For the approval child the flag stays advisory, as
 * ARCHITECTURE.md §5 says: a person looked at the cover.
 */
import { EXPLICIT_FILTERS, type ExplicitFilter, type Gate } from "../store/profiles.ts";
import type { BlockList } from "../store/blocks.ts";

/** Only a record explicitly marked clean is clean. The `strict` filter's rule. */
export const isClean = (explicit: boolean | null | undefined): boolean => explicit === false;

/** Does a record with this flag pass this filter? Throws on a filter that does not exist. */
export function passesExplicit(filter: ExplicitFilter, explicit: boolean | null | undefined): boolean {
  if (filter === "strict") return isClean(explicit);
  if (filter === "marked") return explicit !== true;
  if (filter === "off") return true;
  // Same reasoning as policyFor: an unknown mode is a bug to surface, never a mode to guess.
  throw new Error(`No explicit filter called "${filter as string}".`);
}

export interface GateAlbum {
  artist: string;
  title: string;
  explicit: boolean | null;
}

export interface GatePolicy {
  readonly gate: Gate;
  /** The open gate's explicit filter. null for the approval gate, which has none. */
  readonly explicitFilter: ExplicitFilter | null;
  /**
   * May this profile play this album? `null` is an album the store has never written down,
   * which has no marking at all.
   */
  mayPlay(album: GateAlbum | null, blocks: BlockList): boolean;
  /** May the child put this album on her own wall herself? */
  maySelfPin(album: GateAlbum | null, blocks: BlockList): boolean;
  /** What a search may show this child. Order is kept; nothing is added. */
  filterSearch<T extends GateAlbum>(results: readonly T[], blocks: BlockList): T[];
}

const approval: GatePolicy = {
  gate: "approval",
  explicitFilter: null,
  mayPlay: () => true,
  maySelfPin: () => false,
  // Search is off for him, and not as a switch: a result list is a way to reach music that no
  // one approved, which is the one thing this gate exists to make impossible.
  filterSearch: () => [],
};

function openWithReview(filter: ExplicitFilter): GatePolicy {
  const passes = (a: GateAlbum | null, blocks: BlockList): boolean =>
    !!a && passesExplicit(filter, a.explicit) && !blocks.isBlocked(a);
  return {
    gate: "open-with-review",
    explicitFilter: filter,
    mayPlay: passes,
    maySelfPin: passes,
    filterSearch: (results, blocks) => results.filter((r) => passes(r, blocks)),
  };
}

/**
 * Built on first use, not at import: store/profiles.ts imports `passesExplicit` from here and
 * this file imports the filter list from there, so nothing may touch the other at load time.
 */
const OPEN = new Map<ExplicitFilter, GatePolicy>();

/**
 * The policy for a gate, and for the open gate its explicit filter (default `marked`, the
 * column's default). Throws on anything else rather than defaulting: a typo that quietly
 * became the open gate would be the worst bug this product could have, and one that quietly
 * became the closed gate would hide the typo. The approval gate ignores the filter.
 */
export function policyFor(gate: Gate, filter: ExplicitFilter = "marked"): GatePolicy {
  if (gate === "approval") return approval;
  if (gate === "open-with-review") {
    if (!EXPLICIT_FILTERS.includes(filter)) throw new Error(`No explicit filter called "${filter as string}".`);
    let p = OPEN.get(filter);
    if (!p) OPEN.set(filter, (p = openWithReview(filter)));
    return p;
  }
  throw new Error(`No gate policy called "${gate as string}".`);
}
