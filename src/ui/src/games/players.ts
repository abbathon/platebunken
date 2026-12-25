/**
 * Who presses what in a game: the pads and the keyboard as the players of an old console.
 *
 * By **place**, not by letter: the lower button is the lower button, whatever is printed on it. Old
 * pads had it so, and the letters on new ones differ (A is the right one on a Nintendo pad and the
 * lower one on an Xbox pad). On a console with two buttons the other two do the same as the nearest,
 * so that no button under a small thumb is dead.
 *
 * As in ../gamepad.ts: a button that is down when the pad turns up is no press until it has been let
 * go, a stick counts once it has been seen at rest, and only a known layout is listened to.
 *
 * The first pad to press is player one, the next is player two. The keyboard is always player one.
 */
import { isPad, type PadLike } from "../gamepad.ts";
import { A, B, DOWN, L, L2, LEFT, R, R2, RIGHT, SELECT, START, UP, X, Y } from "./core.ts";

export interface Pressed { player: number; button: number; value: 0 | 1 }

const PLACES: Readonly<Record<number, number>> = { 0: B, 1: A, 2: Y, 3: X, 4: L, 5: R, 6: L2, 7: R2, 8: SELECT, 9: START, 12: UP, 13: DOWN, 14: LEFT, 15: RIGHT };
/** By where the key sits, so a Norwegian keyboard and another give the same. Z and X are the two that every game has. */
const KEYS: Readonly<Record<string, number>> = {
  ArrowUp: UP, ArrowDown: DOWN, ArrowLeft: LEFT, ArrowRight: RIGHT, KeyZ: B, KeyX: A, KeyA: Y, KeyS: X, KeyQ: L, KeyW: R,
  Enter: START, NumpadEnter: START, Backspace: SELECT, ShiftRight: SELECT,
};
/** Consoles whose pad had two buttons. */
const TWO = new Set(["nes", "sms", "gb", "gbc", "gba"]);
const onConsole = (platform: string, button: number) => !TWO.has(platform) ? button : button === Y ? B : button === X ? A : button;

/** The console's button for a key on the keyboard (`KeyboardEvent.code`), or null. */
export const keyButton = (platform: string, code: string): number | null =>
  Object.hasOwn(KEYS, code) ? onConsole(platform, KEYS[code]!) : null;

const MOST = 2;
/** A stick is a direction from here, and until it is back here. Two at once are a slant. */
const OUT = 0.5, BACK = 0.35;

export function createPlayers(platform: string) {
  /** Which pad each player holds. */
  const who: (string | null)[] = Array.from({ length: MOST }, () => null);
  let ready = new Set<string>(), down = new Set<string>();
  const held = Array.from({ length: MOST }, () => new Set<number>());

  return {
    /** What changed since the last look, and whether a player's pad has gone. */
    look(pads: readonly (PadLike | null)[]): { pressed: Pressed[]; lost: boolean } {
      const was = down, seen = new Set<string>(), want = held.map(() => new Set<number>()), here = new Set<string>();
      down = new Set();
      for (const p of pads) {
        if (!isPad(p)) continue;
        const pad = `${p.index}|${p.id}`, now = new Set<number>();
        here.add(pad);
        const one = (id: string, button: number, pressed: boolean) => {
          seen.add(id);
          if (!pressed) { ready.add(id); return; }
          down.add(id);
          if (ready.has(id)) now.add(onConsole(platform, button));
        };
        for (const [b, button] of Object.entries(PLACES)) one(`${pad}|${b}`, button, !!p.buttons[Number(b)]?.pressed);
        const x = p.axes[0] ?? 0, y = p.axes[1] ?? 0;
        const stick = (id: string, button: number, v: number) => one(`${pad}|${id}`, button, v > (was.has(`${pad}|${id}`) ? BACK : OUT));
        stick("left", LEFT, -x); stick("right", RIGHT, x); stick("up", UP, -y); stick("down", DOWN, y);
        if (!now.size) continue;
        let i = who.indexOf(pad);
        if (i < 0) { i = who.indexOf(null); if (i < 0) continue; who[i] = pad; }
        want[i] = now;
      }
      ready = new Set([...ready].filter((id) => seen.has(id)));
      let lost = false;
      who.forEach((pad, i) => { if (pad && !here.has(pad)) { who[i] = null; lost = true; } });
      const pressed: Pressed[] = [];
      held.forEach((h, player) => {
        for (const button of [...h]) if (!want[player]!.has(button)) { h.delete(button); pressed.push({ player, button, value: 0 }); }
        for (const button of want[player]!) if (!h.has(button)) { h.add(button); pressed.push({ player, button, value: 1 }); }
      });
      return { pressed, lost };
    },
    /** Let go of everything: at a pause, or on the way out. What is still held counts again once it has been let go. */
    release(): Pressed[] {
      const out = held.flatMap((h, player) => [...h].map((button): Pressed => ({ player, button, value: 0 })));
      held.forEach((h) => h.clear());
      ready = new Set(); down = new Set();
      return out;
    },
  };
}
