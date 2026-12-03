/**
 * When the page breaks, it reloads itself.
 *
 * `render()` empties the stage before it draws. A throw part-way through left him an empty or
 * half-drawn screen for good: nothing redraws by itself, there is no reload he can reach, and
 * the kiosk's freeze watch saw a page that still answered and called it healthy. The same goes
 * for a throw while the page starts, before the first render.
 *
 * So a failed render shows the sleepy state and comes here (main.ts), and an error that
 * reaches the window while the stage is empty comes here too. Either way: reload, after a
 * wait that grows if it keeps happening, so a build that throws on every load does not spin
 * all night. Sound is not touched; it plays from Music Assistant, and the reloaded page finds
 * out what is on (playback.ts).
 *
 * An error with the stage still drawn is only logged. A handler that threw has not taken the
 * screen with it, and reloading under his hand would cost more than it fixes.
 *
 * The count lives in sessionStorage, which survives the reload and not the browser's restart.
 */
export const RELOAD_DELAYS_MS = [2_000, 10_000, 60_000, 5 * 60_000] as const;
/** A page that ran this long after a reload was working; the next failure is a first one. */
export const HEALTHY_AFTER_MS = 10 * 60_000;

export interface ReloadRecord { count: number; at: number }

const valid = (r: unknown): r is ReloadRecord => {
  const v = r as ReloadRecord | null;
  return !!v && Number.isInteger(v.count) && v.count >= 0 && Number.isFinite(v.at);
};

/** How long to wait before this reload, and what to remember for the next one. */
export function nextReload(prev: ReloadRecord | null | undefined, now: number): { delayMs: number; record: ReloadRecord } {
  const last = RELOAD_DELAYS_MS.length - 1;
  let count = 0;
  if (valid(prev)) {
    const waited = RELOAD_DELAYS_MS[Math.min(Math.max(prev.count - 1, 0), last)]!;
    if (now - prev.at <= waited + HEALTHY_AFTER_MS) count = prev.count;
  }
  return { delayMs: RELOAD_DELAYS_MS[Math.min(count, last)]!, record: { count: count + 1, at: now } };
}

const KEY = "platebunken.reload";
let scheduled = false;

/** Reload after the backoff. Called for a failed render, and by the listeners below. */
export function recover(why: unknown): void {
  console.error("[recover]", why);
  if (scheduled) return;
  scheduled = true;
  let prev: ReloadRecord | null = null;
  try { prev = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as ReloadRecord | null; } catch { /* no storage: first failure */ }
  const { delayMs, record } = nextReload(prev, Date.now());
  try { sessionStorage.setItem(KEY, JSON.stringify(record)); } catch { /* reload anyway */ }
  setTimeout(() => location.reload(), delayMs);
}

/**
 * Installed as this file loads, and main.ts imports it before anything else: an error while
 * the rest of the page is still starting is exactly the one that leaves the stage empty.
 * (Nothing to install outside a browser, which is how the tests load this file.)
 */
if (typeof document !== "undefined" && typeof addEventListener === "function") {
  const blank = () => (document.getElementById("app")?.childElementCount ?? 0) === 0;
  addEventListener("error", (e) => {
    if (blank()) recover(e.error ?? e.message);
    else console.error("[page]", e.error ?? e.message);
  });
  addEventListener("unhandledrejection", (e) => {
    if (blank()) recover(e.reason);
    else console.error("[page]", e.reason);
  });
}
