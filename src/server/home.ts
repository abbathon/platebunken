/**
 * Which page a kiosk is served (docs/plans/2026-11-29-studio-and-sibling.md §2c).
 *
 * Decided by the server, when it serves `/`, from the profile the request is bound to — the
 * same header, query and cookie every child route reads (profile.ts). Two pages, two bundles:
 *
 *   index.html  the crate. Every approval profile, an unknown profile, and any request that
 *               names none — which is the existing kiosk, so it gets exactly the file it got.
 *   her.html    Veggen, the older child's wall. Only a profile with the open gate AND both of
 *               its switches on: she reads (text) and she searches (search).
 *
 * Why the server and not the page: the crate's page then never learns that a second home
 * exists. It does not fetch `/api/profile`, does not wait on it, and does not ship her code.
 * And the kiosk's launch URL stays the only thing that decides, as it already does for data.
 */
import type { Profile } from "../store/profiles.ts";

export type Home = "crate" | "veggen";

export const homeFor = (p: Pick<Profile, "gate" | "text" | "search"> | null): Home =>
  p && p.gate === "open-with-review" && p.text && p.search ? "veggen" : "crate";

export const HOME_FILE: Readonly<Record<Home, string>> = { crate: "/index.html", veggen: "/her.html" };
