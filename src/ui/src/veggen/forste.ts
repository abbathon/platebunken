// Her first visit to Platebutikken (0.9.25): the invitation on her wall, a short round of the
// shop the first time she goes in, and the starter pack, "Velg 3 plater å starte med".
//
// Once per profile, kept on the server (server store/onboarding.ts), so a wiped kiosk does not
// show her round again. Everything here can be skipped: Esc leaves the round (it counts as
// seen) and puts the pack away ("Ikke nå"; twice, and it is not offered again).
//
// The round never does anything for her: each step lights one part of the shop and says what
// it does, and moves on when she has tried it (the arrows) or pressed Neste (Enter, a tap).
// Holding "Ta med hjem" is shown, not done, while the round is up: a record taken home is hers
// to choose.
//
// The pack's records are pinned by the server, each through the same gate as the shop's
// (`/api/starter`), and fly to her wall like a record from the shop (butikk.ts landBatch).
import type { SearchAlbum, Cover, WallAlbum } from "./api.ts";
import * as api from "./api.ts";
import * as S from "./butikkSound.ts";
import { landBatch, openShop, shopOpen } from "./butikk.ts";
import { pickToggle, starterGridMove } from "./logic.ts";

export interface FirstHost {
  wall(): WallAlbum[];
  /** While the pack is up over her wall, the wall and the dock are inert. */
  setInert(on: boolean): void;
  /** The wall should redraw (the pack's tile comes or goes). */
  changed(): void;
}

const rm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const hueOf = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
const art = (cover: Cover | null, title: string, big = false) => cover
  ? `<img class="vg-img" src="${esc(big ? cover.lg : cover.sm)}" alt="" draggable="false">`
  : `<span class="vg-sleeve" style="--h:${hueOf(title)}"><span>${esc(title)}</span></span>`;
const h = <T extends HTMLElement = HTMLElement>(html: string): T => {
  const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild as T;
};

let host: FirstHost;
let state: api.Onboarding | null = null;
let pack: api.Starter | null = null;

/** Whether the shop's round is still to be shown. */
export const shopNew = () => state !== null && !state.shopSeen;
/** Whether the pack is on offer, with something in it. */
export const packOffered = () => !!state?.starter && !!pack?.offer && pack.items.length > 0;
/** The first sleeves of the pack, for its tile on her wall. */
export const packPreview = () => (pack?.items ?? []).slice(0, 3);

export async function initFirst(h0: FirstHost): Promise<void> {
  host = h0;
  await refreshFirst();
}

/** Asked on load and every few minutes: the store alone answers, the pack's list only when on offer. */
export async function refreshFirst(): Promise<void> {
  const o = await api.onboarding();
  if (!o) return;
  const was = `${shopNew()}|${packOffered()}`;
  state = o;
  pack = o.starter ? await api.starter() : null;
  if (`${shopNew()}|${packOffered()}` !== was) host.changed();
  paintInvite();
}

// ── the invitation on her wall ────────────────────────────────────────
/** "Platebutikken har åpnet!", under the shop's door, until she has been in. */
export function paintInvite(): void {
  const door = document.querySelector<HTMLElement>(".vg-top .bk-door");
  door?.classList.toggle("is-invite", shopNew());
  let el = document.getElementById("fs-invite");
  if (!shopNew()) { el?.remove(); return; }
  if (el) return;
  el = h(`<button class="fs-invite" id="fs-invite" type="button" data-open-shop aria-label="Platebutikken har åpnet! Trykk B for å gå inn.">
    <span class="fs-invite__arrow" aria-hidden="true"></span>
    <span class="fs-invite__new" aria-hidden="true">Ny!</span>
    <span class="fs-invite__fan" aria-hidden="true">${(pack?.items ?? []).slice(0, 3).map((a) => `<i>${art(a.cover, a.title)}</i>`).join("")}</span>
    <span class="fs-invite__txt">
      <b><span class="fs-neon">Platebutikken</span> har åpnet!</b>
      <small>Gå inn og finn plater du vil ha på veggen din.</small>
    </span>
    <span class="fs-invite__key">Trykk <kbd>B</kbd></span>
  </button>`);
  document.getElementById("vg-home")?.append(el);
}

// ── the round ─────────────────────────────────────────────────────────
interface Step { key: string; target: string; title: string; text: string; keys: string; demo?: "take" | "card" }
const STEPS: Step[] = [
  { key: "bla", target: ".bk-sleeve.is-focus", title: "Bla i platene", text: "Se på platene i kassa. Trykk pilene til sidene, eller sveip.", keys: "<kbd>←</kbd><kbd>→</kbd>" },
  { key: "kasse", target: ".bk-rail", title: "Bytt kasse", text: "Hver kasse har sine egne plater: Topplista, og listene du har fått.", keys: "<kbd>↑</kbd><kbd>↓</kbd>" },
  { key: "ta", target: ".bk-take", title: "Ta med hjem", text: "Liker du en plate? Hold inne F, eller knappen, til ringen er full. Da flyr den hjem til veggen din!", keys: "hold <kbd>F</kbd>", demo: "take" },
  { key: "kort", target: '.bk-shop__end [data-bk="cards"]', title: "Samlekort", text: "Hver artist på veggen din blir et kort. Finn flere plater av samme artist, så fylles kortet.", keys: "<kbd>K</kbd>", demo: "card" },
];

let step = -1;
let coach: HTMLElement | null = null;
let watch: ReturnType<typeof setInterval> | undefined;
let seenAt = "";

export const guideOpen = () => coach !== null;

/** The shop has opened: the first time ever, the round begins. */
export function shopOpened(): void {
  if (!shopNew() || coach || picker) return;
  setTimeout(() => { if (shopOpen() && shopNew() && !coach) startGuide(); }, rm() ? 0 : 650);
}

function shopEl(): HTMLElement { return document.getElementById("bk-shop")!; }

function startGuide(): void {
  shopEl().classList.add("is-guided");
  coach = h(`<div class="fs-guide" role="dialog" aria-modal="false" aria-label="Velkommen til Platebutikken">
    <div class="fs-spot" aria-hidden="true"></div>
    <div class="fs-coach" aria-live="polite"></div>
  </div>`);
  shopEl().append(coach);
  coach.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-fs]");
    if (!t) return;
    S.wake();
    if (t.dataset.fs === "next") next();
    else if (t.dataset.fs === "skip") endGuide(true);
  });
  addEventListener("resize", place);
  goTo(0);
}

/** Something she can see moving in the shop: the record in front, the crate that is lit. */
const shopMark = () => `${shopEl().querySelector<HTMLElement>(".bk-sleeve.is-focus")?.dataset.sleeve ?? ""}|${shopEl().querySelector<HTMLElement>(".bk-tab.is-on")?.dataset.crate ?? ""}`;

function goTo(i: number): void {
  step = i;
  const s = STEPS[i];
  const c = coach!.querySelector<HTMLElement>(".fs-coach")!;
  const last = i === STEPS.length - 1;
  const nextLabel = last ? (packOffered() ? "Velg plater" : "Ferdig!") : "Neste";
  c.innerHTML = `
    <p class="fs-coach__n">${i + 1} av ${STEPS.length}</p>
    <h2 class="fs-coach__h">${s.title}</h2>
    <p class="fs-coach__t">${s.text}</p>
    ${s.demo === "card" ? demoCard() : ""}
    <p class="fs-coach__keys">${s.keys}</p>
    <div class="fs-coach__foot">
      <span class="fs-dots" aria-hidden="true">${STEPS.map((_, j) => `<i class="${j === i ? "on" : j < i ? "done" : ""}"></i>`).join("")}</span>
      <button class="fs-skip" type="button" data-fs="skip">Hopp over <kbd>Esc</kbd></button>
      <button class="fs-next" type="button" data-fs="next">${nextLabel} <kbd>Enter</kbd></button>
    </div>`;
  shopEl().querySelector(".bk-take")?.classList.toggle("fs-demo-take", s.demo === "take");
  coach!.dataset.step = s.key;
  place();
  S.pop();
  if (!rm()) c.animate([{ opacity: 0, transform: "translateY(14px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 360, easing: "cubic-bezier(.2,1.2,.4,1)" });
  clearInterval(watch);
  // The arrows (or a swipe, or a tap on a crate) move the shop: once she has tried it, on to the next step.
  if (s.key === "bla" || s.key === "kasse") {
    seenAt = shopMark();
    watch = setInterval(() => {
      const now = shopMark();
      if (now === seenAt) return;
      const [a0, b0] = seenAt.split("|"), [a1, b1] = now.split("|");
      seenAt = now;
      place();
      if ((s.key === "bla" && a0 !== a1 && b0 === b1) || (s.key === "kasse" && b0 !== b1)) {
        clearInterval(watch);
        setTimeout(() => { if (step === i && coach) { S.sparkle(5); next(); } }, 900);
      }
    }, 120);
  }
}

/** A card filling, drawn from her own first record or the pack's (the real card's look, butikk.css). */
function demoCard(): string {
  const a = host.wall()[0] ?? pack?.items[0] ?? shopFront();
  const name = a?.artist ?? "Artisten";
  return `<div class="fs-democard" aria-hidden="true"><span class="bk-card bk-card--mini">
    <span class="bk-card__frame">
      <span class="bk-card__top"><span class="bk-card__no">Nr. 1</span></span>
      <span class="bk-card__art">${a ? art(a.cover, a.title) : ""}</span>
      <span class="bk-card__name">${esc(name)}</span>
      <span class="bk-card__pips" style="--n:4"><i class="on"></i><i class="fs-pip"></i><i class="fs-pip"></i><i></i></span>
      <span class="bk-card__count">Fyll kortet!</span>
    </span></span></div>`;
}
function shopFront(): { cover: Cover | null; title: string; artist: string } | null {
  const img = shopEl().querySelector<HTMLImageElement>(".bk-sleeve.is-focus img");
  const t = shopEl().querySelector(".bk-info__t")?.textContent ?? "";
  const a = shopEl().querySelector(".bk-info__a")?.textContent ?? "";
  return img ? { cover: { sm: img.src, lg: img.src }, title: t, artist: a } : null;
}

/** The light on this step's part of the shop, and the card beside it where it fits. */
function place(): void {
  if (!coach || step < 0) return;
  const s = STEPS[step];
  const t = shopEl().querySelector<HTMLElement>(s.target);
  const spot = coach.querySelector<HTMLElement>(".fs-spot")!;
  const card = coach.querySelector<HTMLElement>(".fs-coach")!;
  if (!t) { spot.style.opacity = "0"; return; }
  const r = t.getBoundingClientRect();
  const pad = s.key === "bla" ? 26 : 16;
  Object.assign(spot.style, { opacity: "1", left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`, borderRadius: s.key === "bla" || s.key === "kasse" ? "28px" : "999px" });
  // Beside what is lit: to its right for the crates, to the left of the sleeve, above the buttons.
  const W = innerWidth, H = innerHeight, cw = 500;
  let left: number, top: number;
  if (s.key === "kasse") { left = r.right + 40; top = Math.min(Math.max(150, r.top + 40), H - 420); }
  else if (s.key === "bla") { left = Math.max(40, r.left - cw - 70); top = r.top + 30; }
  else if (s.key === "ta") { left = r.right + 50; top = r.top - 250; }
  else { left = r.right - cw; top = r.bottom + 34; }
  card.style.left = `${Math.max(32, Math.min(W - cw - 32, left))}px`;
  card.style.top = `${Math.max(32, Math.min(H - 340, top))}px`;
  card.dataset.side = s.key;
}

function next(): void {
  if (!coach) return;
  if (step < STEPS.length - 1) { goTo(step + 1); return; }
  endGuide(false);
}

/** The round is over (or skipped): it is seen, for good; then the pack, if it is on offer. */
function endGuide(skipped: boolean): void {
  clearInterval(watch);
  removeEventListener("resize", place);
  shopEl().querySelector(".bk-take")?.classList.remove("fs-demo-take");
  shopEl().classList.remove("is-guided");
  const c = coach; coach = null; step = -1;
  if (c) {
    if (rm()) c.remove();
    else c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260 }).finished.then(() => c.remove(), () => c.remove());
  }
  if (state) state = { ...state, shopSeen: true };
  void api.shopSeen();
  paintInvite();
  host.changed();
  S.pop(false);
  if (packOffered()) setTimeout(() => openPack(), skipped || rm() ? 150 : 420);
  else shopEl().querySelector<HTMLElement>(".bk-take")?.focus({ preventScroll: true });
}

function guideKey(e: KeyboardEvent): boolean {
  const k = e.key;
  if (k === "Escape") { e.preventDefault(); endGuide(true); return true; }
  if (k === "Enter") { e.preventDefault(); if (!e.repeat) next(); return true; }
  const s = STEPS[step];
  // The arrows work as in the shop (the round watches them); everything else waits for the round.
  if ((k === "ArrowLeft" || k === "ArrowRight") && s?.key !== "kasse") return false;
  if ((k === "ArrowUp" || k === "ArrowDown") && s?.key !== "bla") return false;
  if (k === "+" || k === "-" || k === "=" || k === "_" || k.startsWith("Audio")) return false;
  e.preventDefault();
  if (s?.key === "ta" && (k === "f" || k === "F" || k === " ")) nudge(".bk-take");
  return true;
}
function nudge(sel: string): void {
  S.pop();
  if (!rm()) shopEl().querySelector(sel)?.animate([{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" });
}

// ── the starter pack ──────────────────────────────────────────────────
let picker: HTMLElement | null = null;
let chosen: string[] = [];
let busy = false;

export const packOpen = () => picker !== null;

/** "Velg 3 plater å starte med": over the shop, or over her wall from its tile. */
export function openPack(): void {
  if (picker || !pack || !packOffered()) return;
  chosen = [];
  const need = pack.pick;
  const items = pack.items;
  const onWall = !shopOpen();
  if (onWall) host.setInert(true);
  picker = h(`<section class="fs-pack${items.length > 6 ? "" : " fs-pack--one"}" role="dialog" aria-modal="true" aria-label="Velg ${need} plater å starte med">
    <div class="fs-pack__light" aria-hidden="true"></div>
    <header class="fs-pack__top">
      <p class="fs-pack__over"><span class="fs-neon">Startpakken</span></p>
      <h2 class="fs-pack__h">Velg ${need} plater å starte med</h2>
      <p class="fs-pack__sub">De blir dine, og flyr rett hjem til veggen din.</p>
    </header>
    <div class="fs-pack__grid" role="listbox" aria-multiselectable="true">${items.map((a, i) => `
      <button class="fs-pick" type="button" role="option" aria-selected="false" data-i="${i}" style="--d:${i * 40}ms" aria-label="${esc(a.title)} – ${esc(a.artist)}">
        <span class="fs-pick__art">${art(a.cover, a.title, true)}<span class="fs-pick__no" aria-hidden="true"></span></span>
        <span class="fs-pick__t">${esc(a.title)}</span><span class="fs-pick__a">${esc(a.artist)}</span>
      </button>`).join("")}
    </div>
    <footer class="fs-pack__bar">
      <button class="fs-later" type="button" data-fs-later>Ikke nå <kbd>Esc</kbd></button>
      <div class="fs-slots" aria-hidden="true">${Array.from({ length: need }, (_, i) => `<i data-slot="${i}"><span>${i + 1}</span></i>`).join("")}</div>
      <p class="fs-count" aria-live="polite"></p>
      <button class="fs-take" type="button" data-fs-take disabled><span>Ta med hjem</span></button>
    </footer>
  </section>`);
  document.getElementById("vg-shop-host")!.append(picker);
  picker.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    // While her pick is being sent only "Ikke nå" answers: she is never shut in by a slow server.
    if (busy && !t.closest("[data-fs-later]")) return;
    S.wake();
    const p = t.closest<HTMLElement>(".fs-pick");
    if (p) { p.focus({ preventScroll: true }); toggle(Number(p.dataset.i)); return; }
    if (t.closest("[data-fs-later]")) { later(); return; }
    if (t.closest("[data-fs-take]")) void take();
  });
  paintPack();
  S.pop();
  if (!rm()) picker.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: "ease-out" });
  picker.querySelector<HTMLElement>(".fs-pick")?.focus({ preventScroll: true });
}

function paintPack(): void {
  if (!picker || !pack) return;
  const need = pack.pick;
  for (const el of Array.from(picker.querySelectorAll<HTMLElement>(".fs-pick"))) {
    const uri = pack.items[Number(el.dataset.i)].uri;
    const at = chosen.indexOf(uri);
    el.classList.toggle("is-on", at >= 0);
    el.classList.toggle("is-dim", at < 0 && chosen.length >= need);
    el.setAttribute("aria-selected", String(at >= 0));
    el.querySelector(".fs-pick__no")!.textContent = at >= 0 ? String(at + 1) : "";
  }
  for (const s of Array.from(picker.querySelectorAll<HTMLElement>("[data-slot]"))) {
    const a = pack.items.find((x) => x.uri === chosen[Number(s.dataset.slot)]);
    s.classList.toggle("is-on", !!a);
    s.innerHTML = a ? art(a.cover, a.title) : `<span>${Number(s.dataset.slot) + 1}</span>`;
  }
  const left = need - chosen.length;
  picker.querySelector(".fs-count")!.innerHTML = left > 0
    ? `<b>${chosen.length}</b> av ${need} valgt${chosen.length ? ` · ${left === 1 ? "én til" : `${left} til`}` : ""}`
    : `<b>${need} av ${need}!</b> Klare for veggen`;
  const take = picker.querySelector<HTMLButtonElement>("[data-fs-take]")!;
  take.disabled = left > 0;
  take.classList.toggle("is-ready", left === 0);
}

function toggle(i: number): void {
  if (!pack) return;
  const a = pack.items[i];
  const out = pickToggle(chosen, a.uri, pack.pick);
  const el = picker!.querySelector<HTMLElement>(`.fs-pick[data-i="${i}"]`);
  if (out === null) {
    S.nope();
    if (!rm()) el?.animate([{ translate: "0 0" }, { translate: "-8px 0" }, { translate: "6px 0" }, { translate: "0 0" }], { duration: 320 });
    if (!rm()) picker!.querySelector(".fs-take")?.animate([{ transform: "scale(1)" }, { transform: "scale(1.07)" }, { transform: "scale(1)" }], { duration: 420 });
    return;
  }
  const added = out.length > chosen.length;
  chosen = out;
  paintPack();
  if (added) { S.flick(); S.sparkle(chosen.length === pack.pick ? 10 : 4); } else S.pop(false);
  // The last one chosen: "Ta med hjem" is where she goes next.
  if (added && chosen.length === pack.pick) setTimeout(() => picker?.querySelector<HTMLElement>("[data-fs-take]")?.focus({ preventScroll: true }), 220);
}

function close(): void {
  const p = picker; picker = null;
  if (!p) return;
  if (!shopOpen()) host.setInert(false);
  if (rm()) p.remove();
  else p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240 }).finished.then(() => p.remove(), () => p.remove());
}

/** "Ikke nå": put away. Back where she was: the shop, or her wall. */
function later(): void {
  if (state) state = { ...state, starter: false };
  void api.starterLater().then(() => refreshFirst());
  S.pop(false);
  close();
  host.changed();
  if (shopOpen()) document.querySelector<HTMLElement>("#bk-shop .bk-take")?.focus({ preventScroll: true });
}

async function take(): Promise<void> {
  if (!pack || busy || chosen.length !== pack.pick || !picker) return;
  busy = true;
  picker.classList.add("is-sending");
  const offered = pack.items;
  const rects = new Map(offered.map((a, i) => [a.uri, picker!.querySelector<HTMLElement>(`.fs-pick[data-i="${i}"] .fs-pick__art`)?.getBoundingClientRect() ?? null] as const));
  let pinned: string[] | null;
  try { pinned = await api.starterTake(chosen); } finally { busy = false; }
  if (!pinned || !pinned.length) {
    picker?.classList.remove("is-sending");
    S.nope();
    picker?.querySelector(".fs-count")?.replaceChildren("Det gikk ikke akkurat nå. Prøv igjen litt senere!");
    return;
  }
  const albums = pinned.map((u) => offered.find((a) => a.uri === u)).filter((a): a is SearchAlbum => !!a);
  state = state ? { ...state, starter: false } : state;
  // She may have left with "Ikke nå" while it was sent: they still come home, just not flying from a picker that is gone.
  const p = picker; picker = null;
  if (p) { host.setInert(false); p.remove(); }
  pack = null;
  host.changed();
  await landBatch(albums.map((a) => ({ album: { ...a, pinned: true }, rect: p ? rects.get(a.uri) ?? null : null })), api.FROM_STARTER);
}

function packKey(e: KeyboardEvent): void {
  const k = e.key;
  if (k === "Escape" || k === "Backspace") { e.preventDefault(); later(); return; }
  // Only the way out works while her pick is being sent; every other key could send it twice.
  if (busy) { e.preventDefault(); return; }
  const on = document.activeElement as HTMLElement | null;
  const picks = Array.from(picker!.querySelectorAll<HTMLElement>(".fs-pick"));
  const bar = Array.from(picker!.querySelectorAll<HTMLButtonElement>(".fs-pack__bar button")).filter((b) => !b.disabled);
  const at = on ? picks.indexOf(on) : -1;
  if (k === "Enter" || k === " ") {
    e.preventDefault();
    if (e.repeat) return;
    if (at >= 0) toggle(at); else on?.click();
    return;
  }
  if (k === "f" || k === "F") { e.preventDefault(); void take(); return; }
  const DIRS: Record<string, "left" | "right" | "up" | "down"> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
  const dir = DIRS[k];
  if (dir) {
    e.preventDefault();
    const cols = getComputedStyle(picker!.querySelector(".fs-pack__grid")!).gridTemplateColumns.split(" ").length;
    if (at >= 0) {
      const n = starterGridMove(at, picks.length, cols, dir);
      if (n === null) { (bar.at(-1) ?? bar[0])?.focus({ preventScroll: true }); S.flick(); return; }
      if (n !== at) { picks[n].focus({ preventScroll: true }); S.flick(); }
      return;
    }
    const b = bar.indexOf(on as HTMLButtonElement);
    if (dir === "up") { picks[Math.min(picks.length - 1, picks.length - cols + (b > 0 ? cols - 1 : 0))]?.focus({ preventScroll: true }); S.flick(); return; }
    if (dir === "left" || dir === "right") { bar[Math.max(0, Math.min(bar.length - 1, b + (dir === "right" ? 1 : -1)))]?.focus({ preventScroll: true }); S.flick(); }
    return;
  }
  if (k === "Tab") { e.preventDefault(); const all = [...picks, ...bar]; all[(all.indexOf(on!) + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus(); return; }
  e.preventDefault();
}

/** Every key while the round or the pack is up: true when it was theirs. */
export function firstKey(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (picker) { packKey(e); return true; }
  if (coach && shopOpen()) return guideKey(e);
  return false;
}

/** The pack's tile on her wall (a nearly empty wall, the round already seen): it opens the pack. */
export function packTile(): string {
  if (!packOffered() || shopNew()) return "";
  const fan = packPreview().map((a) => `<i>${art(a.cover, a.title)}</i>`).join("");
  return `<button class="fs-tile" type="button" data-nav data-key="starter" data-starter>
    <span class="fs-tile__fan" aria-hidden="true">${fan}</span>
    <span class="fs-tile__txt"><small>Startpakken</small><b>Velg ${pack!.pick} plater å starte med</b></span>
  </button>`;
}

/** B on the wall the first time: into the shop, where the round starts. */
export function enterShop(): void { openShop(); }
