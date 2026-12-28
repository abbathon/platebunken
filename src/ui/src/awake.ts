/**
 * The screen stays on while a child plays the pads or sings.
 *
 * The laptop turns its screen off ten minutes after the last key, click or move (ansible,
 * kiosk_screensaver_seconds). A pad, a piano key and a voice are none of those to it, so the
 * screen went dark in the middle of a song. A film counts while its picture moves. The games room
 * holds it the same way on its own page (games/play.ts).
 *
 * `busy` is asked every few seconds rather than told, so no screen can forget to let go. It must
 * be something that ends by itself, or the room is lit all night.
 */
export interface Lock { released?: boolean; release(): Promise<void> }

const EVERY_MS = 5000;

/** One look: take the lock, keep it, or let it go. */
export function createAwake(busy: () => boolean, request: () => Promise<Lock>): () => void {
  let lock: Lock | null = null, asking = false;
  const letGo = () => { void lock?.release().catch(() => {}); lock = null; };
  return () => {
    if (!busy()) return letGo();
    if (asking || (lock && !lock.released)) return;
    asking = true;
    // Refused (the page is hidden, the battery is low): the next look asks again.
    request().then((l) => { lock = l; if (!busy()) letGo(); }, () => {}).finally(() => { asking = false; });
  };
}

export function keepAwake(busy: () => boolean): void {
  const wl = (navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<Lock> } }).wakeLock;
  if (!wl) return;
  const look = createAwake(busy, () => wl.request("screen"));
  setInterval(look, EVERY_MS);
  document.addEventListener("visibilitychange", look);
}
