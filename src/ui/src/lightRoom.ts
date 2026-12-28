/**
 * His room (kiosk-1): the drawing of it over the whole screen, his lamps to press, and one button for
 * them all. No words. The way back is the same target in the same corner as on every other screen, and
 * Esc (main.ts).
 *
 * Off until the parent turns it on in /admin: the server answers 404 and nothing of it is drawn
 * (server: lightRoutes.ts). Asked once a minute for that, and every other second while the room is up,
 * so a lamp switched on the wall shows here too.
 */
import { drop } from "./drop.ts";
import { Room, type RoomLamp, type RoomNow } from "./room.ts";

interface LightAnswer { room: RoomNow | null; control: boolean }

const LOOK_MS = 60_000, NEAR_MS = 2000;

/** The mark of the room on his rail, and on the button for every lamp in it. */
export const BULB = `<svg viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-4 12.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3A7 7 0 0 0 12 2zM9 19.5h6v1a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 20.5z"/></svg>`;

export const hisRoom = (() => {
  const el = document.createElement("div");
  el.className = "roomview";
  const all = document.createElement("button");
  all.className = "btn roomview__all";
  all.innerHTML = BULB;
  const lit = (lamps: readonly RoomLamp[]) => {
    const on = lamps.some((l) => l.on);
    all.toggleAttribute("data-on", on);
    all.setAttribute("aria-label", on ? "Slå av alle lampene" : "Slå på alle lampene");
  };
  const room = new Room({ tabStops: false, press: (k, on) => void ask({ do: "lamp", k, on }), changed: lit });
  lit([]);
  all.addEventListener("click", () => { const on = room.pressAll(all); if (on !== null) void ask({ do: on ? "on" : "off" }); });
  el.append(room.el, all);

  let on = false, changed = (): void => {}, busy = false;
  /** The newest question asked: an older answer that comes after it is not what is true now. */
  let asked = 0;

  async function ask(press?: Record<string, unknown>): Promise<void> {
    if (!press && busy) return;
    const n = ++asked;
    if (!press) busy = true;
    try {
      const signal = AbortSignal.timeout(8000);
      const r = await fetch("/api/light", press ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(press), signal } : { cache: "no-store", signal });
      if (!r.ok) drop(r);
      if (!r.ok && r.status !== 404) return;                 // a server that starts again: keep what we had
      const a = r.ok ? ((await r.json()) as LightAnswer) : null;
      if (n !== asked) return;
      if (a?.room) room.tell(a.room, !a.control);
      if (on !== (on = !!a?.room)) changed();
    } catch { /* the next look asks again */ } finally { if (!press) busy = false; }
  }

  return {
    get on() { return on; },
    el,
    step: room.step.bind(room),
    /** `near`: is he looking at it now? `redraw`: the parent turned it on or off. */
    watch(near: () => boolean, redraw: () => void): void {
      changed = redraw;
      let last = 0;
      void ask();
      setInterval(() => { if (near() || Date.now() - last >= LOOK_MS) { last = Date.now(); void ask(); } }, NEAR_MS);
    },
  };
})();
