/**
 * The kiosk laptop, as it last reported itself: its battery, and whether it is keeping itself
 * patched and healthy.
 *
 * The page cannot read sysfs or apt's logs, and the server is on another host, so the kiosk
 * pushes. A systemd timer there (ansible/roles/kiosk, platebunken-kiosk-report) POSTs every
 * 15 minutes. The latest report lives in memory only: a restarted server shows nothing until
 * the next push, which is at most 15 minutes away. None of this is worth a schema migration.
 *
 * Why the parent sees it at all:
 * - the laptop never leaves the charger, and its battery is the only thing between a power cut
 *   and a record stopping mid-song. It was already worn when first measured (74%), and a
 *   battery wears out silently;
 * - it patches itself (unattended-upgrades at 03:30), and a machine that has quietly stopped
 *   updating looks exactly like one that is fine;
 * - a frozen page now heals itself, so a freeze no longer reaches the parent. The report is
 *   where they can still see one happened.
 */
import { PROFILE_ID } from "../store/profiles.ts";
import { seenNow, type SeenNow } from "./pageSeen.ts";

export interface BatteryReport {
  /** Charge, 0–100. */
  level: number;
  /** The kernel's word: Charging, Discharging, Not charging, Full, Unknown. */
  status: string;
  /** Full capacity now as a share of design capacity, 0–100. null if the battery does not say. */
  health: number | null;
  cycles: number | null;
  /** The charge window the kiosk is holding, e.g. 55–60. null where the hardware has none. */
  limitStart: number | null;
  limitEnd: number | null;
}

export interface SystemReport {
  /** When apt last finished an upgrade (any upgrade, manual or unattended), ISO 8601. */
  lastUpgrade: string | null;
  /** Upgrades waiting, and how many of those come from the security archive. */
  pending: number | null;
  pendingSecurity: number | null;
  /** A newer kernel is installed than the one running: only a reboot finishes the update. */
  rebootNeeded: boolean;
  kernel: string | null;
  chromium: string | null;
  uptimeSec: number | null;
  /** Times the freeze watch restarted a frozen Chromium in the last 7 days, and the latest. */
  recoveries7d: number | null;
  lastRecovery: string | null;
}

export interface MachineReport {
  battery: BatteryReport | null;
  system: SystemReport | null;
}

export interface MachineNow extends MachineReport {
  /** When the server received it, ISO 8601. */
  at: string;
  /** Minutes since then: a stale report means the kiosk has stopped talking, not a flat battery. */
  ageMin: number;
}

const STATUSES = new Set(["Charging", "Discharging", "Not charging", "Full", "Unknown"]);

/** sysfs and shell hand over strings; "" means "not known", never zero. */
function num(v: unknown): number | null {
  const n = typeof v === "string" ? (v.trim() === "" ? NaN : Number(v)) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function pct(v: unknown): number | null {
  const n = num(v);
  return n !== null && n >= 0 && n <= 100 ? Math.round(n) : null;
}

function count(v: unknown, max = 1e9): number | null {
  const n = num(v);
  return n !== null && Number.isInteger(n) && n >= 0 && n < max ? n : null;
}

function date(v: unknown): string | null {
  if (typeof v !== "string" || v.trim() === "") return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** A version string from dpkg or uname — short, printable, nothing that could be markup. */
function version(v: unknown): string | null {
  return typeof v === "string" && /^[\w.+~:-]{1,64}$/.test(v) ? v : null;
}

export function parseBattery(body: unknown): BatteryReport | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const level = pct(b.level);
  if (level === null) return null;
  const status = typeof b.status === "string" && STATUSES.has(b.status) ? b.status : "Unknown";
  let limitStart = pct(b.limitStart);
  let limitEnd = pct(b.limitEnd);
  // 0–100 is the kernel's way of saying "no limit".
  if (limitEnd === 100 && (limitStart ?? 0) === 0) limitStart = limitEnd = null;
  return { level, status, health: pct(b.health), cycles: count(b.cycles, 100_000), limitStart, limitEnd };
}

export function parseSystem(body: unknown): SystemReport | null {
  if (!body || typeof body !== "object") return null;
  const s = body as Record<string, unknown>;
  return {
    lastUpgrade: date(s.lastUpgrade),
    pending: count(s.pending, 100_000),
    pendingSecurity: count(s.pendingSecurity, 100_000),
    rebootNeeded: s.rebootNeeded === true || s.rebootNeeded === "1" || s.rebootNeeded === "true",
    kernel: version(s.kernel),
    chromium: version(s.chromium),
    uptimeSec: count(s.uptimeSec),
    recoveries7d: count(s.recoveries7d, 100_000),
    lastRecovery: date(s.lastRecovery),
  };
}

/** A report from the kiosk, or null if it has neither half. The endpoint is unauthenticated. */
export function parseMachineReport(body: unknown): MachineReport | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const report = { battery: parseBattery(b.battery), system: parseSystem(b.system) };
  return report.battery || report.system ? report : null;
}

/**
 * Which kiosk sent a report, and whose screen it shows. Both come from the kiosk's own Ansible
 * config (`inventory_hostname` and the `profile=` in its kiosk_url, read by
 * platebunken-kiosk-report.sh.j2 with the same characters as PROFILE_ID; the role's tests hold
 * the two together). A report from a kiosk that predates them has no id and is filed as ""
 * (shown as "ukjent kiosk") until it is updated.
 */
export interface KioskId { id: string; profile: string | null }

export function parseKiosk(body: unknown): KioskId {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const id = typeof b.kiosk === "string" && /^[a-z0-9][a-z0-9-]{0,31}$/.test(b.kiosk) ? b.kiosk : "";
  // The server's own pattern, not a second one: this took lowercase only, and a kiosk showing a
  // capitalised profile was filed under the default profile, the other child's.
  const profile = typeof b.profile === "string" && PROFILE_ID.test(b.profile) ? b.profile : null;
  return { id, profile };
}

/** `heardSec` and `page`: what the server has seen of it since it started (pageSeen.ts). */
export interface KioskNow extends MachineNow, SeenNow { kiosk: string; profile: string | null }

/** One report per kiosk: two laptops posting to one slot overwrote each other (2026-11-30). */
const latest = new Map<string, { report: MachineReport; at: number; profile: string | null }>();

export function recordMachine(report: MachineReport, now = Date.now(), kiosk: KioskId = { id: "", profile: null }): void {
  latest.set(kiosk.id, { report, at: now, profile: kiosk.profile });
  // Once a kiosk names itself, its own older nameless reports are the same machine: drop them.
  if (kiosk.id) latest.delete("");
}

/** For tests: forget every report. */
export function forgetMachines(): void { latest.clear(); }

const asNow = (id: string, e: { report: MachineReport; at: number; profile: string | null }, now: number): KioskNow => ({
  ...e.report,
  kiosk: id,
  profile: e.profile,
  at: new Date(e.at).toISOString(),
  ageMin: Math.max(0, Math.floor((now - e.at) / 60_000)),
  ...seenNow(id, now),
});

/** Every kiosk's latest report, named ones first in name order. */
export function machinesNow(now = Date.now()): KioskNow[] {
  return [...latest.entries()]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)))
    .map(([id, e]) => asNow(id, e, now));
}

/**
 * One kiosk's report: the one showing `profileId` when there is one, else the newest. The
 * kiosk's own Device tab asks with its profile, so each laptop sees itself.
 */
export function machineNow(now = Date.now(), profileId?: string | null): MachineNow | null {
  const all = machinesNow(now);
  if (!all.length) return null;
  const mine = profileId !== undefined ? all.find((m) => (m.profile ?? null) === (profileId ?? null)) : undefined;
  return mine ?? all.reduce((a, b) => (Date.parse(b.at) > Date.parse(a.at) ? b : a));
}
