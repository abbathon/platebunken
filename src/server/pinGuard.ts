/**
 * The parent's PIN for writing her note (docs/plans/2026-11-29-studio-and-sibling.md §7b).
 *
 * A note is read aloud on her speaker, so writing one must take more than reaching the server.
 * GATE_PIN cannot do that job: it is a child gate, written into /admin's page and returned by
 * /api/settings to anyone who asks. NOTE_PIN is a real secret: it lives in `.env` (from
 * Bitwarden), is never sent to a browser, and is typed once on the parent's phone, which
 * remembers it.
 *
 * Five wrong tries lock writing for fifteen minutes (for everyone: behind the reverse proxy every
 * request has the same address). Unset or malformed: every write is refused.
 */
import { timingSafeEqual, createHash } from "node:crypto";

export const validPin = (pin: string): boolean => /^\d{6,12}$/.test(pin);

const MAX_TRIES = 5;
const LOCK_MS = 15 * 60_000;
const digest = (s: string) => createHash("sha256").update(s).digest();

export function createPinGuard(pin: string, opts: { now?: () => number } = {}) {
  const now = opts.now ?? Date.now;
  const want = validPin(pin) ? digest(pin) : null;
  let wrong = 0;
  let lockedUntil = 0;
  return {
    configured: want !== null,
    check(given: unknown): "ok" | "wrong" | "locked" | "unset" {
      if (!want) return "unset";
      if (now() < lockedUntil) return "locked";
      const ok = typeof given === "string" && timingSafeEqual(digest(given), want);
      if (ok) { wrong = 0; return "ok"; }
      if (++wrong >= MAX_TRIES) { wrong = 0; lockedUntil = now() + LOCK_MS; }
      return "wrong";
    },
  };
}
