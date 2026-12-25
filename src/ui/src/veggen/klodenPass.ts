/**
 * «Passet»: a stamp for each country she has looked at or found, in a small book beside the globe, where
 * those countries shine. The stamps lie in the order she got them, twelve to an opening. Nothing says how
 * many there are to get, and nothing is ever taken out (store/pass.ts).
 *
 * Keys: the arrows from stamp to stamp, and past the edge the page turns · Enter goes to the country.
 */
import * as S from "./butikkSound.ts";
import type { Dir } from "./klodeGeo.ts";
import { flagUrl } from "./klodenFlagg.ts";
import { esc, stampDay } from "./klodeOrd.ts";
import type { Room } from "./kloden.ts";

const COLS = 4, ROWS = 3, PAGE = COLS * ROWS;
/** An ink for each part of the world, dark enough on the page's paper. */
const INK: Record<string, string> = { Europa: "#2b4f9e", Asia: "#a3323a", Afrika: "#8a5410", "Nord-Amerika": "#1d6b52", "Sør-Amerika": "#6a3a94", Oseania: "#116a80", Antarktis: "#4a5568" };

export class Pass {
  #r: Room;
  #on = -1;
  constructor(room: Room) { this.#r = room; }
  /** Her stamps, the first she got first. */
  #all(): string[] { const s = this.#r.stamps(); return Object.keys(s).filter((k) => this.#r.land(k)).sort((a, b) => s[a]!.seen.localeCompare(s[b]!.seen)); }

  enter(): void {
    const all = this.#all();
    this.#on = all.length - 1;
    this.#r.globe.show({ glow: new Set(all) });
    if (all.length) { this.#r.globe.show({ chosen: { key: all.at(-1)! } }); this.#r.turnTo(all.at(-1)!, 900); }
    this.#draw();
  }
  focus(): void { this.#r.panel.querySelector<HTMLElement>("[data-kl-first]")?.focus({ preventScroll: true }); }
  /** The light on this one: the globe turns to it. */
  stand(key: string): void {
    const i = this.#all().indexOf(key);
    if (i < 0) return;
    const turned = Math.floor(i / PAGE) !== Math.floor(this.#on / PAGE);
    this.#on = i;
    if (turned) S.turn(); else S.flick();
    this.#r.globe.show({ chosen: { key } });
    this.#r.turnTo(key, 800);
    this.#draw(); this.focus();
  }
  #draw(): void {
    const all = this.#all(), s = this.#r.stamps(), p = this.#r.panel;
    if (!all.length) {
      p.innerHTML = `<div class="kl-book is-empty"><h2>Passet ditt</h2><p>Her kommer et stempel når du har vært i et land, og når du har funnet et.</p><button type="button" class="kl-btn" data-kl-nav data-kl-first data-kl-go="se" tabindex="-1"><span>Se deg om på kloden</span><kbd>Enter</kbd></button></div>`;
      this.#r.hints("");
      return;
    }
    const page = Math.floor(this.#on / PAGE), pages = Math.ceil(all.length / PAGE), here = all.slice(page * PAGE, (page + 1) * PAGE);
    p.innerHTML = `<div class="kl-book"><h2>Passet ditt</h2>
      <div class="kl-stamps">${here.map((k, i) => { const l = this.#r.land(k)!, n = page * PAGE + i, url = flagUrl(l.cc), hue = [...k].reduce((a, c) => a * 7 + c.charCodeAt(0), 3), found = s[k]!.found;
        return `<button type="button" class="kl-stamp kl-stamp--${hue % 3}${found ? " is-found" : ""}" data-kl-nav data-kl-go="stamp" data-key="${esc(k)}" tabindex="-1"${n === this.#on ? " data-kl-first" : ""} style="--ink:${INK[l.continent] ?? "#4a5568"};--tilt:${(hue % 9) - 4}deg">
          ${url ? `<img src="${esc(url)}" alt="">` : ""}<b style="--n:${l.name.length}">${esc(l.name)}</b><small>${found ? "Funnet" : "Besøkt"} ${stampDay(found ?? s[k]!.seen)}</small></button>`; }).join("")}</div>
      ${pages > 1 ? `<div class="kl-pages"><button type="button" class="kl-turn" data-kl-go="page" data-by="-1" tabindex="-1" aria-label="Bla tilbake"${page ? "" : " disabled"}><i></i></button><span>Side ${page + 1}</span><button type="button" class="kl-turn kl-turn--on" data-kl-go="page" data-by="1" tabindex="-1" aria-label="Bla fram"${page + 1 < pages ? "" : " disabled"}><i></i></button></div>` : ""}</div>`;
    this.#r.hints(`<span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> stempel</span><span><kbd>Enter</kbd> dra dit</span>`);
  }
  #to(i: number): void {
    const all = this.#all(), n = Math.max(0, Math.min(all.length - 1, i));
    if (n === this.#on) { S.nope(); return; }
    this.stand(all[n]!);
  }
  click(t: HTMLElement): void {
    const go = t.dataset.klGo;
    if (go === "se") this.#r.goTo("se");
    else if (go === "stamp") this.#r.visit(t.dataset.key!);
    else if (go === "page") this.#to((Math.floor(this.#on / PAGE) + Number(t.dataset.by)) * PAGE);
  }
  key(e: KeyboardEvent): void {
    const d = ({ ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" } as Record<string, Dir>)[e.key], on = document.activeElement as HTMLElement | null;
    if (e.key === "Enter") { e.preventDefault(); if (!e.repeat) (on && this.#r.panel.contains(on) ? on : this.#r.panel.querySelector<HTMLElement>("[data-kl-first]"))?.click(); return; }
    if (!d || !this.#all().length) return;
    e.preventDefault();
    this.#to(this.#on + { left: -1, right: 1, up: -COLS, down: COLS }[d]);
  }
}
