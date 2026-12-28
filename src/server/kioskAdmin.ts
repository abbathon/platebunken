/**
 * The kiosks, for the home's own dashboard: how each laptop is, and the four things a parent may
 * ask of it (kioskCommands.ts). Nothing else.
 *
 *   GET  /api/kiosks          every kiosk's latest report and what became of its last command
 *   POST /api/kiosks/command  { kiosk, command } or { kiosk, cancel: <id> }
 *
 * Both take KIOSK_ADMIN_TOKEN in `x-platebunken-kiosk-token`, and only that. The dashboard runs on
 * another machine, and NOTE_PIN there would open everything the children have: this key opens these
 * two routes and no other, and neither the PIN nor the /admin cookie opens them. Without a token on
 * the server the routes do not exist (404).
 *
 * The report leaves out whose kiosk it is. /api/device/report names the child, for /admin; the
 * dashboard can be read by anyone at home, and gets the laptop's name alone. Fields are picked, not
 * removed, so a field added to the report later does not reach the dashboard by itself.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { body, json } from "./http.ts";
import { machinesNow } from "./machine.ts";
import { cancelCommand, commandState, isKioskCommand, isKioskName, queueCommand } from "./kioskCommands.ts";

export const KIOSK_TOKEN_HEADER = "x-platebunken-kiosk-token";
/** Shorter is refused at boot: nothing here counts wrong tries, so the length is the lock. */
export const KIOSK_TOKEN_MIN = 32;

export const isKioskAdminRoute = (route: string): boolean => route === "/api/kiosks" || route === "/api/kiosks/command";

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

/** Queue or take back a command. One rule for /admin and the dashboard. */
export function orderKiosk(p: Record<string, unknown>, now = Date.now()): { status: number; body: Record<string, unknown> } {
  const kiosk = p.kiosk;
  if (!isKioskName(kiosk) || !machinesNow(now).some((m) => m.kiosk === kiosk)) {
    return { status: 400, body: { ok: false, error: "unknown kiosk" } };
  }
  if (typeof p.cancel === "string") {
    return { status: 200, body: cancelCommand(kiosk, p.cancel) ? { ok: true } : { ok: false, error: "the kiosk already took it" } };
  }
  if (!isKioskCommand(p.command)) return { status: 400, body: { ok: false, error: "command must be reload, restart, reboot or wake" } };
  return { status: 200, body: { ok: true, ...queueCommand(kiosk, p.command, now) } };
}

/** Every kiosk that has given its name, without the child's. */
export function kioskList(now = Date.now()): Record<string, unknown>[] {
  return machinesNow(now).filter((m) => m.kiosk).map((m) => {
    const c = commandState(m.kiosk, now);
    return {
      kiosk: m.kiosk, at: m.at, ageMin: m.ageMin, battery: m.battery, system: m.system, heardSec: m.heardSec, page: m.page,
      command: c && { id: c.id, command: c.command, state: c.state, queuedAt: c.queuedAt, takenAt: c.takenAt },
    };
  });
}

export function createKioskAdmin(token: string) {
  const want = token.length >= KIOSK_TOKEN_MIN ? digest(token) : null;
  // Never the value, nor a part of it.
  if (token && !want) console.error(`! KIOSK_ADMIN_TOKEN is shorter than ${KIOSK_TOKEN_MIN} characters: the dashboard's kiosk routes stay off.`);
  return async function handle(req: IncomingMessage, res: ServerResponse, route: string, method: string): Promise<void> {
    if (!want) return json(res, 404, { ok: false, error: "not found" });
    const sent = req.headers[KIOSK_TOKEN_HEADER];
    if (typeof sent !== "string" || !timingSafeEqual(digest(sent), want)) return json(res, 401, { ok: false, error: "token" });
    if (route === "/api/kiosks" && method === "GET") return json(res, 200, { ok: true, kiosks: kioskList() });
    if (route === "/api/kiosks/command" && method === "POST") {
      const out = orderKiosk(await body(req));
      return json(res, out.status, out.body);
    }
    return json(res, 405, { ok: false, error: "method" });
  };
}
