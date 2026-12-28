/**
 * A kiosk's device secret, first made for kiosk-2 (docs/plans/2026-12-12-kiosk-chat.md §5).
 *
 * Any device on the Wi-Fi can act as her profile with one header (profile.ts). That was fine for
 * a wall of records; it is not fine for her messages. So her chat takes one more thing: an
 * HttpOnly cookie that only her kiosk has.
 *
 *   1. `pb chat device <profile>` makes a secret, prints it once, and keeps only its SHA-256.
 *   2. The secret goes into kiosk-2's gitignored host_vars (`kiosk_device_secret`); Ansible adds
 *      `&device=<secret>` to the kiosk's launch URL.
 *   3. When the server serves her page at that URL, it sets `pb_device` (HttpOnly, SameSite=Strict),
 *      so the page's own fetches carry it and no script on the page can read it.
 *
 * The same key keeps a child's recorded voice to the child's own kiosk (`voiceRefused`), his as well as hers.
 *
 * Chat on her wall needs the parent's switch AND a secret set AND this cookie. Without them her
 * wall still shows what Pappa writes, the way the note always did; it cannot send or read her
 * other threads.
 */
import type { IncomingMessage } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { PROFILE_ID, profileSettings, setProfileSettings } from "../store/profiles.ts";
import { cookie } from "./profile.ts";

export const DEVICE_COOKIE = "pb_device";
const KEY = "deviceSecretHash";

const hash = (s: string) => createHash("sha256").update(s, "utf8").digest();
const stored = (db: DatabaseSync, profileId: string): Buffer | null => {
  const v = profileSettings(db, profileId)[KEY];
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v) ? Buffer.from(v, "hex") : null;
};

export const deviceSecretSet = (db: DatabaseSync, profileId: string): boolean => stored(db, profileId) !== null;

/** A new secret for this profile's kiosk. Returned once; only its hash is kept. Replaces any old one. */
export function newDeviceSecret(db: DatabaseSync, profileId: string): string {
  const secret = randomBytes(24).toString("base64url");
  setProfileSettings(db, profileId, { [KEY]: hash(secret).toString("hex") });
  return secret;
}

export function clearDeviceSecret(db: DatabaseSync, profileId: string): void {
  setProfileSettings(db, profileId, { [KEY]: null });
}

function matches(db: DatabaseSync, profileId: string, secret: string | null): boolean {
  const want = stored(db, profileId);
  if (!want || !secret || secret.length > 200) return false;
  return timingSafeEqual(hash(secret), want);
}

/** Does this request come from the profile's own kiosk? */
export const deviceOk = (db: DatabaseSync, profileId: string, req: IncomingMessage): boolean =>
  matches(db, profileId, cookie(req, DEVICE_COOKIE));

/**
 * A child's recorded voice, asked for by something that is not the child's own kiosk. Once the kiosk
 * has a key, nothing else on the Wi-Fi may list the recordings, fetch them, or push them out with new
 * ones. Until then they are open, as they always were, and /admin says so (`locked`).
 */
export const voiceRefused = (db: DatabaseSync, profileId: string, req: IncomingMessage): boolean =>
  deviceSecretSet(db, profileId) && !deviceOk(db, profileId, req);

/**
 * The Set-Cookie for the page served at `url`, or null. Only for a URL naming a profile and the
 * right secret for it: a wrong secret sets nothing, so a guessed URL gains nothing.
 */
export function deviceCookie(db: DatabaseSync, url: string | undefined): string | null {
  const q = new URL(url ?? "/", "http://localhost").searchParams;
  const id = q.get("profile")?.trim() ?? "", secret = q.get("device") ?? "";
  if (!PROFILE_ID.test(id) || !matches(db, id, secret)) return null;
  return `${DEVICE_COOKIE}=${secret}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`;
}
