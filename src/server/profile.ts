/**
 * Which profile a request is for (docs/plans/2026-11-29-studio-and-sibling.md §5.3).
 *
 * A kiosk is bound to one profile by the URL it is launched with: `/?profile=<id>` makes the
 * server set a cookie when it serves the page, and the browser then sends that cookie with every
 * same-origin fetch the page makes. So the page does not change, and the existing kiosk — whose
 * URL has no query — sets no cookie and keeps getting the default profile, as before.
 *
 * Child routes take, first match wins: the header, the query, the cookie. Parent routes take
 * only the query. A parent's phone that once opened her kiosk URL carries her cookie, and /admin
 * on that phone must still mean his review queue unless the parent asks otherwise.
 */
import type { IncomingMessage } from "node:http";
import { PROFILE_ID } from "../store/profiles.ts";

export const PROFILE_HEADER = "x-platebunken-profile";
export const PROFILE_COOKIE = "pb_profile";

export type Surface = "child" | "parent";

export function cookie(req: IncomingMessage, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

const clean = (v: string | null | undefined): string | null => (v ?? "").trim() || null;

/** The profile id a request asks for, or null when it asks for none (then: the default). */
export function requestedProfile(req: IncomingMessage, surface: Surface): string | null {
  const query = clean(new URL(req.url ?? "/", "http://localhost").searchParams.get("profile"));
  if (surface === "parent") return query;
  const header = req.headers[PROFILE_HEADER];
  return clean(Array.isArray(header) ? header[0] : header) ?? query ?? clean(cookie(req, PROFILE_COOKIE));
}

/**
 * The Set-Cookie value that binds a kiosk, for the page served at `url` — or null when the URL
 * names no profile, which is the existing kiosk and must stay byte for byte what it was.
 *
 * Not checked against the store on purpose. A kiosk launched with an id that does not exist is
 * bound to that id anyway, and every API call then answers 404: the page shows its sleepy
 * state, and the mistake is visible, rather than quietly showing her brother's crate.
 *
 * Not HttpOnly: nothing secret is in it, and a later page may want to know whose wall it is.
 * A year, because the kiosk re-sets it on every launch anyway.
 *
 * `icon`: for the tablet's page, which is opened from the home screen without the profile in its
 * address. A browser counts that as coming from outside and leaves a Strict cookie at home; a Lax
 * one it brings when a page is opened, and still not with anything another site sends here.
 */
export function bindingCookie(url: string | undefined, icon = false): string | null {
  const id = clean(new URL(url ?? "/", "http://localhost").searchParams.get("profile"));
  if (!id || !PROFILE_ID.test(id)) return null;
  return `${PROFILE_COOKIE}=${id}; Path=/; SameSite=${icon ? "Lax" : "Strict"}; Max-Age=31536000`;
}
