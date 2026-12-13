/**
 * Commands for a kiosk laptop from the parent's phone: reload the page, restart Chromium, or
 * reboot. The kiosk PULLS them — its freeze watch (root's cron, once a minute) asks
 * `GET /api/device/command?kiosk=<name>` — so nothing on the server can reach into a laptop,
 * and a kiosk that is off simply never picks one up.
 *
 * Threat model: like the kiosk's own POST to /api/device/report, the pull is unauthenticated on
 * the home LAN (queuing takes the parent's login).
 * The worst a forged request can do is one of the commands below, which is no more than
 * the power button does; nothing else can be expressed. In memory on purpose: a server
 * restart drops a queued command rather than rebooting a laptop hours later.
 *
 * One per kiosk: a newer command replaces an older one not yet taken. Taken once, then kept
 * (marked taken) so /admin can say the laptop picked it up. Not taken within ten minutes, it
 * expires — a reboot meant for now must not happen when the laptop wakes tomorrow.
 */
/**
 * `wake` turns a blanked display on (xset dpms force on). The alarm queues it for "light
 * first" (alarmRunner.ts); /admin has no button for it.
 */
export const KIOSK_COMMANDS = ["reload", "restart", "reboot", "wake"] as const;
export type KioskCommand = (typeof KIOSK_COMMANDS)[number];

export const COMMAND_TTL_MS = 10 * 60_000;

export interface QueuedCommand {
  id: string;
  command: KioskCommand;
  queuedAt: number;
  takenAt: number | null;
  /** How long it waits for the kiosk; COMMAND_TTL_MS unless the caller says shorter (a chat's wake). */
  ttlMs?: number;
}

const queued = new Map<string, QueuedCommand>();
let seq = 0;

export const isKioskName = (s: unknown): s is string => typeof s === "string" && /^[a-z0-9][a-z0-9-]{0,31}$/.test(s);
export const isKioskCommand = (s: unknown): s is KioskCommand => typeof s === "string" && (KIOSK_COMMANDS as readonly string[]).includes(s);

export function queueCommand(kiosk: string, command: KioskCommand, now = Date.now(), ttlMs = COMMAND_TTL_MS): QueuedCommand {
  const c: QueuedCommand = { id: `${now.toString(36)}-${(++seq).toString(36)}`, command, queuedAt: now, takenAt: null, ttlMs };
  queued.set(kiosk, c);
  return c;
}

/** For the kiosk: the command waiting for it, once. Null when there is none or it expired. */
export function takeCommand(kiosk: string, now = Date.now()): { id: string; command: KioskCommand } | null {
  const c = queued.get(kiosk);
  if (!c || c.takenAt !== null || now - c.queuedAt > (c.ttlMs ?? COMMAND_TTL_MS)) return null;
  c.takenAt = now;
  return { id: c.id, command: c.command };
}

/** For /admin: the last command per kiosk and what became of it. */
export function commandState(kiosk: string, now = Date.now()): (QueuedCommand & { state: "waiting" | "taken" | "expired" }) | null {
  const c = queued.get(kiosk);
  if (!c) return null;
  const state = c.takenAt !== null ? "taken" : now - c.queuedAt > (c.ttlMs ?? COMMAND_TTL_MS) ? "expired" : "waiting";
  return { ...c, state };
}

/** Take back a command the kiosk has not picked up yet (Angre). False if it already has. */
export function cancelCommand(kiosk: string, id: string): boolean {
  const c = queued.get(kiosk);
  if (!c || c.id !== id || c.takenAt !== null) return false;
  queued.delete(kiosk);
  return true;
}

/** For tests. */
export function forgetCommands(): void { queued.clear(); }
