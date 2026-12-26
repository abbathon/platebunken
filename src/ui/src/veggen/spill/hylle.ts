/**
 * "Ukas hylle" on her side (store/hylle.ts): one short article as a page to read. A room (engine.ts,
 * Game.room): nothing to answer, no stars, and nobody is told that she read it. The text is another's, kept
 * for this house: who wrote it stands under it. Lines come as plain text and are written as plain text.
 */
import type { Board, Game, RoomHost } from "./engine.ts";

export interface Side { id: string; tittel: string; tekst: readonly string[]; av: readonly string[] }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

/** Whole minutes, at least one: about 90 words a minute, slow enough to look up and think. */
export const minutter = (tekst: readonly string[]): number => Math.max(1, Math.round(tekst.join(" ").split(/\s+/).length / 90));

export function sideHtml(s: Side): string {
  const ut: string[] = []; let liste = false;
  for (const l of s.tekst) {
    const punkt = l.startsWith("• ");
    if (punkt !== liste) { ut.push(punkt ? "<ul>" : "</ul>"); liste = punkt; }
    ut.push(punkt ? `<li>${esc(l.slice(2))}</li>` : l.startsWith("# ") ? `<h3>${esc(l.slice(2))}</h3>` : `<p>${esc(l)}</p>`);
  }
  if (liste) ut.push("</ul>");
  return `<article class="hy-ark" tabindex="0" data-sp-nav data-hy-ark><h2>${esc(s.tittel)}</h2>${ut.join("")}
    <p class="hy-slutt">Fant du noe du ikke visste? Fortell det til noen.</p>
    <p class="hy-av">Fra Lille norske leksikon${s.av.length ? `. Skrevet av ${esc(s.av.join(", "))}` : ""}.</p></article>`;
}

function room(s: Side, el: HTMLElement): Board {
  el.innerHTML = `<div class="hy">${sideHtml(s)}</div>`;
  const ark = el.querySelector<HTMLElement>("[data-hy-ark]")!;
  ark.focus({ preventScroll: true });
  const flate = el.closest<HTMLElement>(".sp") ?? ark;
  // Where she is on her way to: quick presses add up, and none starts from halfway.
  let mål = 0, sist = 0;
  const rull = (d: number) => { const nå = performance.now(), fra = nå - sist < 400 ? mål : flate.scrollTop; sist = nå; mål = Math.max(0, Math.min(flate.scrollHeight - flate.clientHeight, fra + d)); flate.scrollTo({ top: mål, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return true; };
  return {
    key(e) {
      const side = flate.clientHeight * 0.7;
      return e.key === "ArrowDown" ? rull(120) : e.key === "ArrowUp" ? rull(-120) : e.key === "PageDown" || e.key === "Enter" ? rull(side) : e.key === "PageUp" ? rull(-side) : false;
    },
  };
}

export const sideSpill = (s: Side): Game => ({
  id: `side-${s.id}`, subject: "norsk", name: s.tittel, about: `Les · ${minutter(s.tekst) === 1 ? "1 minutt" : `${minutter(s.tekst)} minutter`}`, levels: [1],
  make: () => { throw new Error("a page has no questions"); }, room: (el: HTMLElement, _h: RoomHost) => room(s, el),
});
