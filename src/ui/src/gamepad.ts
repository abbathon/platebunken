/**
 * A gamepad as keys: what a child presses on it becomes the key presses the page already understands,
 * so no screen has to know that there is one. On the younger child's page it steers everything (he has
 * no touch screen); on the older one's wall, the games room.
 *
 * What a pad in a small hand, or in a drawer, does that a keyboard does not:
 *   - A button that is down when the pad turns up (START is what wakes it), or when the page begins to
 *     listen, is no press. Each button and direction counts from the first time it is seen let go.
 *   - A stick that rests to one side is therefore never a direction, and does not stop the cross.
 *   - A thumb on the cross hits two directions at once. One counts: the first, until it is let go.
 *   - A direction that is held and held stops by itself.
 *   - Other things call themselves gamepads (a sensor in a laptop). Only a known layout is listened to.
 *
 * Pure but for `padKeys` at the end. Nothing here asks for a frame: that keeps the graphics awake.
 */
export interface PadLike {
  readonly id: string;
  readonly index: number;
  readonly mapping: string;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean }[];
}
export interface Press { type: "keydown" | "keyup"; key: string; repeat: boolean }
/** Which key each button is, by its number in the standard layout (0 is the lower one, 1 the right). */
export type PadMap = Readonly<Record<number, string>>;

export const CROSS: PadMap = { 12: "ArrowUp", 13: "ArrowDown", 14: "ArrowLeft", 15: "ArrowRight" };
/** His whole page. Both the buttons a thumb rests on choose, as he knows no letters; the shoulders are the volume, within his limit. */
export const HIS_PAD: PadMap = { ...CROSS, 0: "Enter", 1: "Enter", 9: "Enter", 8: "Escape", 2: " ", 3: " ", 4: "-", 6: "-", 5: "+", 7: "+" };
/** Her games room. The lower and the right button both choose: A is printed on one or the other, by who made the pad. Select goes back, as on his. */
export const HER_PAD: PadMap = { ...CROSS, 0: "Enter", 1: "Enter", 9: "Enter", 8: "Escape" };
/** While a game is paused (games/play.ts): any of the four chooses, Start plays on. */
export const PAUSE_PAD: PadMap = { ...CROSS, 0: "Enter", 1: "Enter", 2: "Enter", 3: "Enter", 9: " " };

const FIRST_MS = 420, REPEAT_MS = 260, MOST_REPEATS = 40;
/** The second of two directions waits this long after the first is let go: a thumb that rolls means it, one that lifts does not. */
const ROLL_MS = 80;
/** A stick is a direction from here, and until it is back here. */
const OUT = 0.6, BACK = 0.4;
const repeats = (key: string) => key.startsWith("Arrow") || key === "+" || key === "-";

export const isPad = (p: PadLike | null | undefined): p is PadLike => !!p && p.mapping === "standard";

/** One look at the pads: the key presses since the last one. `on` false: nobody listens, and what is held is let go. */
export function createPads(map: PadMap): (pads: readonly (PadLike | null)[], now: number, on: boolean) => Press[] {
  /** Seen let go, and down now, by pad and button (or direction of the stick). */
  let ready = new Set<string>(), down = new Set<string>();
  const held = new Map<string, { next: number; times: number }>();
  /** When each direction went down, and when the last one was let go. */
  const since = new Map<string, number>();
  let freed = -Infinity;

  return (pads, now, on) => {
    const out: Press[] = [], want = new Set<string>(), seen = new Set<string>(), was = down;
    down = new Set();
    const look = (id: string, key: string, pressed: boolean) => {
      seen.add(id);
      if (!pressed) { ready.add(id); return; }
      down.add(id);
      if (ready.has(id)) want.add(key);
    };
    if (on) for (const p of pads) {
      if (!isPad(p)) continue;
      const pad = `${p.index}|${p.id}|`;
      for (const [b, key] of Object.entries(map)) look(pad + b, key, !!p.buttons[Number(b)]?.pressed);
      const x = p.axes[0] ?? 0, y = p.axes[1] ?? 0, wide = Math.abs(x) >= Math.abs(y);
      const stick = (id: string, key: string, v: number, most: boolean) => look(pad + id, key, was.has(pad + id) ? v > BACK : v > OUT && most);
      stick("left", "ArrowLeft", -x, wide); stick("right", "ArrowRight", x, wide); stick("up", "ArrowUp", -y, !wide); stick("down", "ArrowDown", y, !wide);
    }
    // A pad that has gone, or a page that does not listen: all of it counts anew afterwards.
    ready = new Set([...ready].filter((id) => seen.has(id)));

    const dirs = [...want].filter((k) => k.startsWith("Arrow"));
    for (const k of dirs) if (!since.has(k)) since.set(k, now);
    for (const k of [...since.keys()]) if (!want.has(k)) since.delete(k);
    const has = [...held.keys()].find((k) => k.startsWith("Arrow"));
    if (has && !want.has(has)) freed = now;
    const one = has && want.has(has) ? has : dirs.sort((a, b) => since.get(a)! - since.get(b)!).find((k) => since.get(k)! >= freed || now - freed >= ROLL_MS);
    for (const k of dirs) if (k !== one) want.delete(k);

    for (const k of [...held.keys()]) if (!want.has(k)) { held.delete(k); out.push({ type: "keyup", key: k, repeat: false }); }
    for (const k of want) {
      const h = held.get(k);
      if (!h) { held.set(k, { next: now + FIRST_MS, times: 0 }); out.push({ type: "keydown", key: k, repeat: false }); }
      else if (repeats(k) && now >= h.next && h.times < MOST_REPEATS) { h.next = now + REPEAT_MS; h.times++; out.push({ type: "keydown", key: k, repeat: true }); }
    }
    return out;
  };
}

/** How often it looks: while the pad is in use, while it lies still, and while nobody listens. With no pad: never. */
const USED_MS = 16, STILL_MS = 40, AWAY_MS = 250, USED_FOR_MS = 5_000;

/** The keys go to what has the focus, so they rise to whichever of document and window the page listens on. `used`: a button was pressed. */
export function padKeys(map: PadMap, active: () => boolean, used?: () => void): void {
  const step = createPads(map);
  let timer = 0, last = -Infinity;
  const tick = () => {
    timer = 0;
    let pads: (Gamepad | null)[] = [];
    try { pads = Array.from(navigator.getGamepads?.() ?? []); } catch { return; }
    const now = performance.now(), on = !document.hidden && active();
    for (const { type, key, repeat } of step(pads, now, on)) {
      last = now;
      if (type === "keydown") used?.();
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { key, repeat, bubbles: true, cancelable: true }));
    }
    if (pads.some(isPad)) timer = window.setTimeout(tick, !on ? AWAY_MS : now - last < USED_FOR_MS ? USED_MS : STILL_MS);
  };
  addEventListener("gamepadconnected", () => { if (!timer) tick(); });
  tick();
}
