/**
 * The child's own room, drawn, with its lamps to press. Shared by both kiosks: on her wall it lies on
 * top of the light sheet, on his it is a screen of its own.
 *
 * The drawing is the parent's file (server: rooms.ts); this knows nothing of what is in it but this:
 *   - `.lamp[data-lamp=k]` can be pressed, and has an unseen `.hit` that says where;
 *   - its light follows two CSS variables, `--k` (0 to 1) and `--k-c` (a colour);
 *   - `.jul` is there from 1 December to the twentieth day of Christmas;
 *   - `[data-sving="x y"]` swings from that point when it is pressed.
 * A lamp in it that is no real light is a part of the picture.
 *
 * A press shows at once. When the lamp has not followed in five seconds (roomLogic.ts), the drawing goes back to what
 * is true. A lamp that cannot be switched now (no contact, or Lysstyring is off) shakes its head: a
 * press that does nothing at all is the one answer a child cannot read.
 *
 * Space is the page's own, as on every screen (owner, 2026-12-24): it pauses what plays.
 */
import "./room.css";
import { drop } from "./drop.ts";
import { LampsShown, christmasIn, farFrom, lampThatWay, type Dir, type Rect, type RoomLamp, type RoomNow, type Spot } from "./roomLogic.ts";

export type { RoomLamp, RoomNow };

/** What is drawn of a lamp: all but the unseen place to press. */
const parts = (lamp: Element): Rect[] => Array.from(lamp.querySelectorAll("*")).filter((e) => !e.matches(".hit, g")).map((e) => e.getBoundingClientRect());
const middle = (lamp: Element): Spot => {
  const r = parts(lamp);
  return { x: (Math.min(...r.map((q) => q.left)) + Math.max(...r.map((q) => q.right))) / 2, y: (Math.min(...r.map((q) => q.top)) + Math.max(...r.map((q) => q.bottom))) / 2 };
};

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const shake = (e: Element) => {
  if (!still()) e.animate([0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 420, easing: "ease-in-out" });
};

export interface RoomDeps {
  /** One lamp was pressed. */
  press(k: string, on: boolean): void;
  /** Lamps the keyboard stops at by itself (her wall). His page has a light of its own for that (keynav.ts). */
  tabStops: boolean;
  /** What is on the lamps changed: pressed, answered or given up. */
  changed?(lamps: RoomLamp[]): void;
}

export class Room {
  readonly el = document.createElement("div");
  readonly #deps: RoomDeps;
  readonly #lamps = new LampsShown();
  #svg: SVGSVGElement | null = null;
  #v = "";
  #text = "";
  /** Which lamps are real, and whether it is Christmas in there: another answer hangs the drawing anew. */
  #hung = "";
  #locked = false;
  #drawn = "";
  #wait = 0;

  constructor(deps: RoomDeps) {
    this.#deps = deps;
    this.el.className = "room";
  }

  get ready(): boolean { return this.#svg !== null; }

  /** The drawing and its lamps as they are now. Asked for once, and again only when it is another one. */
  tell(now: RoomNow, locked: boolean): void {
    this.#locked = locked;
    this.#lamps.tell(now.lamps, Date.now());
    if (now.v !== this.#v) { this.#v = now.v; void this.#fetch(now.v); }
    else if (this.#text && this.#sort() !== this.#hung) this.#hang();
    this.#paint();
  }

  #sort(): string { return `${this.#lamps.all(Date.now()).map((l) => l.k).join()} ${christmasIn(new Date())}`; }

  async #fetch(v: string): Promise<void> {
    try {
      const r = await fetch(`/api/room?v=${v}`, { signal: AbortSignal.timeout(20_000) });
      if (!r.ok) { drop(r); throw new Error(`HTTP ${r.status}`); }
      const text = await r.text();
      if (v === this.#v) { this.#text = text; this.#hang(); }
    } catch (e) {
      console.warn(`[room] ${(e as Error).message}`);
      if (v === this.#v) this.#v = "";   // asked again at the next word from the server
    }
  }

  #hang(): void {
    this.#hung = this.#sort();
    const doc = new DOMParser().parseFromString(this.#text, "image/svg+xml");
    if (doc.documentElement.localName !== "svg" || doc.querySelector("parsererror")) throw new Error("no drawing");
    const svg = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
    // The server refuses one with a script or a handler in it (rooms.ts).
    const jul = christmasIn(new Date());
    for (const e of Array.from(svg.querySelectorAll<SVGElement>(".jul"))) e.style.display = jul ? "" : "none";
    const real = new Set(this.#lamps.all(Date.now()).map((l) => l.k));
    for (const e of Array.from(svg.querySelectorAll<SVGElement>(".lamp"))) {
      const k = e.dataset.lamp ?? "";
      if (!real.has(k)) {
        e.classList.add("uten");
        for (const a of ["role", "tabindex", "aria-checked", "aria-label"]) e.removeAttribute(a);
        e.setAttribute("aria-hidden", "true");
        continue;
      }
      e.dataset.nav = `lamp-${k}`;
      e.dataset.key = `l:lamp:${k}`;
      if (!this.#deps.tabStops) e.removeAttribute("tabindex");
      // A real press goes to the lamp drawn nearest to it. One from a key (`detail` 0) is this lamp's.
      e.addEventListener("click", (x) => this.press(x.detail ? this.#under(x) ?? k : k));
      e.addEventListener("keydown", (x) => { if (x.key === "Enter" && !x.repeat) { x.preventDefault(); this.press(k); } });
    }
    for (const e of Array.from(svg.querySelectorAll<SVGElement>("[data-sving]"))) e.addEventListener("click", () => {
      if (still()) return;
      const [x, y] = e.dataset.sving!.split(" ");
      e.style.transformOrigin = `${Number(x)}px ${Number(y)}px`;
      for (const a of e.getAnimations()) a.cancel();
      e.animate([0, 13, -10, 7, -4, 2, 0].map((deg) => ({ transform: `rotate(${deg}deg)`, easing: "ease-in-out" })), { duration: 2600 });
    });
    this.#svg = svg;
    this.#drawn = "";
    this.el.replaceChildren(svg);
    this.#paint();
  }

  #lamp(k: string): SVGElement | null { return this.#svg?.querySelector<SVGElement>(`.lamp[data-lamp="${k}"]`) ?? null; }

  #under(x: MouseEvent): string | null {
    const at = { x: x.clientX, y: x.clientY };
    const hit = new Set(document.elementsFromPoint(at.x, at.y).map((e) => e.closest<SVGElement>(".lamp[data-nav]")).filter((e) => e !== null && this.el.contains(e)));
    return Array.from(hit, (e) => ({ k: e!.dataset.lamp!, far: farFrom(at, parts(e!)) })).sort((a, b) => a.far - b.far)[0]?.k ?? null;
  }

  /** The lamp an arrow goes to from this one, or null when the last one that way is behind it. */
  step(from: Element, dir: Dir): HTMLElement | null {
    const others = Array.from(this.el.querySelectorAll<HTMLElement>(".lamp[data-nav]")).filter((e) => e !== from);
    return others[lampThatWay(middle(from), others.map(middle), dir)] ?? null;
  }

  press(k: string): void {
    const on = this.#locked ? null : this.#lamps.press(k, Date.now());
    if (on === null) { const e = this.#lamp(k); if (e) shake(e); return; }
    this.#paint();
    this.#deps.press(k, on);
  }

  /** All of them at once, as the one button says it: off when any is on. Null when none can be switched. */
  pressAll(button: Element): boolean | null {
    const at = Date.now(), all = this.#lamps.all(at).filter((l) => l.ok);
    if (this.#locked || !all.length) { shake(button); return null; }
    const on = !all.some((l) => l.on);
    for (const l of all) this.#lamps.press(l.k, at, on);
    this.#paint();
    return on;
  }

  #paint(): void {
    clearTimeout(this.#wait);
    const at = Date.now(), lamps = this.#lamps.all(at), svg = this.#svg;
    // A press that is never answered goes back by itself, however often the server is asked meanwhile.
    const until = this.#lamps.until;
    if (until !== null) this.#wait = window.setTimeout(() => { this.#lamps.tire(Date.now()); this.#paint(); }, Math.max(0, until - at) + 20);
    const drawn = JSON.stringify([lamps, this.#locked]);
    if (!svg || drawn === this.#drawn) return;
    this.#drawn = drawn;
    for (const l of lamps) {
      svg.style.setProperty(`--${l.k}`, String(l.on ? Math.max(0.05, Math.min(1, l.level / 100)) : 0));
      if (l.colour) svg.style.setProperty(`--${l.k}-c`, l.colour); else svg.style.removeProperty(`--${l.k}-c`);
      const e = this.#lamp(l.k);
      e?.setAttribute("aria-checked", String(l.on));
      e?.setAttribute("aria-disabled", String(!l.ok || this.#locked));
    }
    this.#deps.changed?.(lamps);
  }
}
