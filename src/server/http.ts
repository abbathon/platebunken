/**
 * The small amount of HTTP this server needs, in one place.
 *
 * No framework. Six routes and a static directory do not earn a dependency tree that has to
 * be audited and upgraded for the next decade — the same argument §5.1 makes for `node:sqlite`
 * over a native addon.
 */
import type { IncomingMessage, ServerResponse } from "node:http";

export function json(res: ServerResponse, code: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.statusCode = code;
  res.setHeader("content-type", "application/json; charset=utf-8");
  // The crate and the shelves change when the parent approves something; nothing here may be
  // served from a stale cache, and Chromium on the kiosk is aggressive about deciding for
  // itself when it has not been told.
  res.setHeader("cache-control", "no-store");
  res.setHeader("content-length", Buffer.byteLength(body));
  res.end(body);
}

/** More came than the route takes. `handle` (app.ts) answers it with a 413; the words are for /admin. */
export class TooLarge extends Error {
  constructor() { super("Det som ble sendt, er for stort til å bli lagret."); }
}

/** How much past the limit is read and thrown away, so that the sender gets its answer. */
const DRAIN_MAX = 64 * 1024 * 1024;

/**
 * The body, or null past `limit` bytes. The rest is read and dropped rather than cut off: a browser
 * whose upload is cut off never reads the answer, and /admin then blamed the parent's network.
 * Past DRAIN_MAX it is cut off after all. Nothing over the limit is ever kept.
 */
function read(req: IncomingMessage, limit: number, broken: Buffer | null): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let n = 0;
    req.on("data", (c: Buffer) => {
      n += c.length;
      if (n <= limit) { chunks.push(c); return; }
      chunks.length = 0;
      if (n > limit + DRAIN_MAX) { resolve(null); req.destroy(); }
    });
    req.on("end", () => resolve(n > limit ? null : Buffer.concat(chunks)));
    req.on("error", () => resolve(broken));
  });
}

/**
 * Read a JSON request body, capped.
 *
 * A malformed body resolves to `{}` and the route validates from there, which keeps every
 * failure on one path instead of two. The one thing that rejects is a body over the limit
 * (`TooLarge`): a route must not go on as if nothing had been sent. The cap exists because this
 * port is open on a LAN: 8 KiB is more than most requests here send, and an unbounded read is a
 * way to exhaust a small container's memory with one curl.
 */
export async function body(req: IncomingMessage, limit = 8192): Promise<Record<string, unknown>> {
  const raw = await read(req, limit, Buffer.alloc(0));
  if (!raw) throw new TooLarge();
  try { return raw.length ? JSON.parse(raw.toString("utf8")) : {}; } catch { return {}; }
}

/** The raw request body, or null past `limit` bytes (the upload is refused, not cut short). */
export const rawBody = (req: IncomingMessage, limit: number): Promise<Buffer | null> => read(req, limit, null);

/** Path without query string or trailing slash. "/api/speaker/play/" -> "/api/speaker/play". */
export function routeOf(url: string | undefined): string {
  const path = (url ?? "/").split("?")[0]!;
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}
