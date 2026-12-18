/**
 * The way back out of a game (PROTOTYPE): the play page's logic, apart from the page so it can be
 * tested. Two ways, both always there and both hard to do by accident:
 *
 *   - **The gamepad**: Select and Start held together (buttons 8 and 9 in the standard mapping), or
 *     the pad's own Home button (16) alone, for HOLD_PAD_MS. No game asks for that.
 *   - **The screen**: the house in the corner, held for HOLD_TOUCH_MS. A tap only shows the ring.
 *
 * The parent page polls `navigator.getGamepads()` itself, so this does not depend on the game.
 */
export const BACK_BUTTONS = [8, 9] as const;
export const HOME_BUTTON = 16;
export const HOLD_PAD_MS = 2000;
export const HOLD_TOUCH_MS = 1200;

export interface PadLike { readonly buttons: readonly { readonly pressed: boolean }[] }

/** Any pad holding Select+Start, or Home. */
export function backHeld(pads: readonly (PadLike | null | undefined)[]): boolean {
  return pads.some((p) => !!p && (
    BACK_BUTTONS.every((b) => p.buttons[b]?.pressed) || !!p.buttons[HOME_BUTTON]?.pressed
  ));
}

/** A hold: how far it has come (0..1), and done once, when it gets there. Let go and it starts over. */
export function createHold(ms: number) {
  let since: number | null = null, fired = false;
  return {
    update(held: boolean, now: number): { progress: number; done: boolean } {
      if (!held) { since = null; fired = false; return { progress: 0, done: false }; }
      since ??= now;
      const progress = Math.min(1, (now - since) / ms);
      const done = progress >= 1 && !fired;
      if (done) fired = true;
      return { progress, done };
    },
  };
}

/** Where "back" goes: a path on this site (the kiosk's own launch URL), never anywhere else. */
export function backTo(raw: string | null, room = "spill"): string {
  const s = (raw ?? "").trim();
  const path = s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") && s.length <= 300 && !/[\u0000-\u001f]/.test(s)
    ? s.split("#")[0]! : "/";
  return `${path}#${room}`;
}
