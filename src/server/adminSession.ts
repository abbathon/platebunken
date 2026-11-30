/**
 * The parent's login to /admin: NOTE_PIN once, then a signed cookie on that phone.
 *
 * The 4-digit gate code is a child gate, not a login — /api/settings hands it out — so it
 * cannot protect the parent's routes. NOTE_PIN can: it is a real secret (`.env`), checked with
 * a lockout (pinGuard.ts). One good PIN sets `pb_admin`, and every /api/review route then
 * accepts the phone without asking again for SESSION_DAYS.
 *
 * Stateless: the cookie is `<expiry>.<hmac>`. The key is a random secret kept in the store
 * (so a redeploy logs nobody out) mixed with a hash of NOTE_PIN (so changing the PIN logs
 * every phone out). Nothing about the PIN can be worked back from a cookie.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE = "pb_admin";
export const SESSION_DAYS = 90;

export function createAdminSessions(opts: { secret: () => string; pin: string; now?: () => number }) {
  const now = opts.now ?? Date.now;
  const pinHash = createHash("sha256").update(`platebunken-admin:${opts.pin}`).digest("hex");
  const sign = (exp: string) => createHmac("sha256", opts.secret()).update(`${exp}:${pinHash}`).digest("base64url");
  return {
    issue(): string {
      const exp = String(Math.floor(now() / 1000) + SESSION_DAYS * 86400);
      return `${exp}.${sign(exp)}`;
    },
    valid(token: string | null | undefined): boolean {
      if (!opts.pin || !token) return false;
      const [exp, mac] = token.split(".");
      if (!exp || !mac || !/^\d+$/.test(exp) || Number(exp) * 1000 < now()) return false;
      const want = Buffer.from(sign(exp)), got = Buffer.from(mac);
      return want.length === got.length && timingSafeEqual(want, got);
    },
    /** The Set-Cookie value. Secure when the request came in over https (Caddy says so). */
    cookie(token: string, secure: boolean): string {
      return `${ADMIN_COOKIE}=${token}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;
    },
    cleared(secure: boolean): string {
      return `${ADMIN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;
    },
  };
}

export const newSecret = (): string => randomBytes(32).toString("hex");
