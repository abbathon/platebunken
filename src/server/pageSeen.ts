/**
 * Is the page on each kiosk alive, and is it this release? Seen from the server, so it needs no
 * debug port (his kiosk has none on purpose) and nothing new on the laptops.
 *
 * Two things come from the same laptop: its freeze watch asks for commands once a minute and gives
 * the kiosk's name (`GET /api/device/command?kiosk=`), and its page asks for the bedtime three times
 * a minute and gives its release (night.ts, `x-platebunken-page`). The address ties them together. A
 * phone or a tablet with the same page open has another address, so it is never taken for the kiosk.
 *
 * A page is only as new as its last start: after a deploy the laptops show the old one until they are
 * reloaded, and nobody could see it (2026-12-27).
 *
 * In memory, and only for showing: the addresses are not stored, sent or logged. Anybody on the home
 * network could send either request, and could at most make a kiosk look more alive than it is.
 */
import type { IncomingMessage } from "node:http";
import { isKioskName } from "./kioskCommands.ts";
import { VERSION } from "./metrics.ts";

export const PAGE_HEADER = "x-platebunken-page";
/** Nothing from the page for this long: it is not answering. It asks every 20 seconds. */
export const PAGE_QUIET_MS = 3 * 60_000;
/** Nothing from the laptop for this long: it is off, asleep or off the network. It asks every minute. */
export const LAPTOP_QUIET_MS = 5 * 60_000;
/** Addresses kept: a home has a handful, and this must not grow with every visitor. */
const KEPT = 64;

export interface PageNow {
  /** The release the page is from, or null for one older than this check. */
  version: string | null;
  /** Another release than the server's: a reload would change what the child sees. */
  old: boolean;
  /** Seconds since it last asked for anything; null when it never has, though the laptop itself is there. */
  ageSec: number | null;
  answers: boolean;
}

export interface SeenNow {
  /** Seconds since the laptop itself last asked, or null when it has not since the server started. */
  heardSec: number | null;
  /** null: not known yet, in the first minutes after the server started. */
  page: PageNow | null;
}

const laptops = new Map<string, { address: string; at: number; since: number }>();
const pages = new Map<string, { version: string | null; at: number }>();

/** Who sent it: the reverse proxy's word when it came through one, else the socket's. */
export function clientOf(req: Pick<IncomingMessage, "headers" | "socket">): string {
  const via = String(req.headers["x-forwarded-for"] ?? "").split(",").at(-1)!.trim();
  return (via || req.socket.remoteAddress || "").replace(/^::ffff:/, "");
}

function keep<T>(m: Map<string, T>, key: string, value: T): void {
  m.delete(key);
  m.set(key, value);
  if (m.size > KEPT) m.delete(m.keys().next().value!);
}

/** The laptop asked for its commands. */
export function noteLaptop(kiosk: string, address: string, now = Date.now()): void {
  if (address && isKioskName(kiosk)) keep(laptops, kiosk, { address, at: now, since: laptops.get(kiosk)?.since ?? now });
}

/** A page asked for the bedtime. `version`: what it says it is; a page from before 0.9.76 says nothing. */
export function notePage(address: string, version: unknown, now = Date.now()): void {
  if (!address) return;
  keep(pages, address, { version: typeof version === "string" && /^\d+\.\d+\.\d+$/.test(version) ? version : null, at: now });
}

export function seenNow(kiosk: string, now = Date.now(), current = VERSION): SeenNow {
  const l = laptops.get(kiosk);
  if (!l) return { heardSec: null, page: null };
  const p = pages.get(l.address), sec = (at: number) => Math.max(0, Math.round((now - at) / 1000));
  return {
    heardSec: sec(l.at),
    page: p ? { version: p.version, old: p.version !== current, ageSec: sec(p.at), answers: now - p.at <= PAGE_QUIET_MS }
      // A page that was dead before the server started never asks: say so, once it has had time to.
      : now - l.since > PAGE_QUIET_MS ? { version: null, old: false, ageSec: null, answers: false } : null,
  };
}

/** For tests. */
export function forgetSeen(): void { laptops.clear(); pages.clear(); }
