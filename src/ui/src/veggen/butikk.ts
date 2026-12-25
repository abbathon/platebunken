// Platebutikken, "Ta med hjem" and Samlekort (0.9.22): the record shop her wall's rows moved
// into, taking a record home onto her wall, and a binder of artist cards. The look is the
// approved prototype (prototype/studio-games, proto-butikk); this is its rebuild against the
// real server.
//
// The shop is a different room on purpose: dark and warm, a neon sign, the sleeve in front of
// her in a spotlight the colour of its cover, the others leaning in the rack on a shelf. Crates
// down the left: Topplista, each playlist row a parent chose, and "Mer av <artist>" when she
// asks for one.
//
// Keys in the shop: ← → browse · ↑ ↓ change crate · Enter (a tap) opens the record's page with
// its songs (0.9.24; Esc comes back to the same place) · P plays it whole · hold F, Enter or
// (or the button) to take the record home · A "Mer av <artist>" · K Samlekort · Esc, H
// or B home. In the binder: arrows (the page turns at the edge), Enter opens a card, B the shop,
// Esc/K/H home. On a card: Enter on a missing record finds it in the shop, F "Finn flere".
//
// Taking a record home is the real pin (/api/pin, the same gate as everywhere): only when the
// server has said yes does anything fly. A refusal is a soft "no", and nothing moves.
import type { Card, Found, SearchAlbum, WallAlbum, Cover } from "./api.ts";
import * as api from "./api.ts";
import {
  CARDS_PER_PAGE, HOLD_MS, artistFold, TAP_MS, binderSpread, binderTurn, cardColour, cardCount, cardViews, crateFrom, holdProgress,
  kindLabel, ownedOn, parseShopPlace, plater, shopCrates, shopResume, spreadOf,
  type CardView, type ChartTile, type Crate, type CrateItem, type PlaylistShelf, type ShopPlace, crateHasNew,
} from "./logic.ts";
import * as S from "./butikkSound.ts";
import { sleevePlace } from "./rack.ts";
import { swipeTurn } from "./touch.ts";

export interface ShopHost {
  /** Her wall as the page has it, pins a moment old included. */
  wall(): WallAlbum[];
  chart(): ChartTile[];
  shelves(): PlaylistShelf[];
  found(uri: string): Found | undefined;
  /** Her place for this record on "Min topp 10", 1.., or null. */
  topPlace(uri: string): number | null;
  /** P, or the Spill button: the record plays, by the wall's own play path. */
  play(item: CrateItem): void;
  /** A tap of Enter, or a tap on the sleeve in front: the record's page, with its songs, over the shop. */
  showRecord(item: CrateItem): void;
  togglePause(): void;
  volume(by: 1 | -1): void;
  /** The real pin, through /api/pin with its from. true only when the server said yes. */
  pin(album: SearchAlbum, from: string): Promise<boolean>;
  /** After a yes: the record joins her wall (drawn now, no motion of its own). */
  hang(album: SearchAlbum, from: string): void;
  grid: HTMLElement;
  coverOf(uri: string): HTMLElement | null;
  /** While the shop or the binder is up, the wall and the dock are inert. */
  setInert(on: boolean): void;
  /** Back on her wall, focus on this record (or where she was). */
  backToWall(uri?: string): void;
  /** A record's page on her wall. */
  openRecord(uri: string): void;
  /** "Mer av <artist>" for a record not on a card: the artist's albums through her gate. */
  moreFrom(album: SearchAlbum): Promise<{ name: string; albums: SearchAlbum[] } | null>;
  /** Called after cards change, so the record page and the wall can redraw what they show of them. */
  cardsChanged(): void;
  /** The shop has just opened (her first visit's round starts here, forste.ts). */
  opened?(): void;
}

const rm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const h = <T extends HTMLElement = HTMLElement>(html: string): T => {
  const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild as T;
};
/** The record's label as a small chip (logic.ts kindLabel), or nothing. */
const kindChip = (a: { kind?: import("./api.ts").RecordKind | null; tracks?: readonly unknown[] }) => { const k = kindLabel(a); return k ? `<span class="vg-kind">${k}</span>` : ""; };
const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode) => Array.from(root.querySelectorAll<T>(sel));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hueOf = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;

/** A sleeve with no artwork is painted and titled, never a hole (Veggen's rule). */
const art = (cover: Cover | null, title: string, big = false) => cover
  ? `<img class="vg-img" src="${esc(big ? cover.lg : cover.sm)}" alt="" draggable="false">`
  : `<span class="vg-sleeve" style="--h:${hueOf(title)}"><span>${esc(title)}</span></span>`;

const I = {
  shop: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18l-1 4.5a3 3 0 0 1-5.5 1 3 3 0 0 1-5 0A3 3 0 0 1 4 8.5Zm2 8.2a4.6 4.6 0 0 0 3.5-.5 4.7 4.7 0 0 0 7 0 4.6 4.6 0 0 0 3.5.5V20a1 1 0 0 1-1 1h-4v-5h-4v5H6a1 1 0 0 1-1-1Z"/></svg>`,
  cards: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 3.2 18.7 6a1.5 1.5 0 0 1 1 1.8l-3.4 12.7a1.5 1.5 0 0 1-1.8 1L4.4 18.8a1.5 1.5 0 0 1-1-1.8L6.8 4.3a1.5 1.5 0 0 1 1.8-1.1Zm3.5 6.1-1.3 2.5-2.8.4 2 2-.4 2.8 2.5-1.3 2.5 1.3-.4-2.8 2-2-2.8-.4Z"/></svg>`,
  home: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 11h2.5v9a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1v-9h2.5Z"/></svg>`,
  x: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4Z"/></svg>`,
  disc: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 2a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7Z"/></svg>`,
  check: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 16.2-4.2-4.2-1.4 1.4 5.6 5.6 11-11-1.4-1.4Z"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3Zm-1 4v1a2 2 0 0 0 1.2 1.8A5 5 0 0 1 7 9V7Zm12 0h-1v2l-.2.8A2 2 0 0 0 18 8Z"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.2-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6Z"/></svg>`,
  note: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5a2.5 2.5 0 1 1-2-2.45V6.2l11-2.2v11.5a2.5 2.5 0 1 1-2-2.45V8.1l-7 1.4z"/></svg>`,
  back: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5.5 4.5 12l6.5 6.5 1.4-1.5-4-4h11.1v-2H8.4l4-4Z"/></svg>`,
  podium: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h6v15H9zM3 11h5v10H3zM16 14h5v7h-5z"/></svg>`,
};
export const SHOP_ICON = I.shop;
export const CARDS_ICON = I.cards;

// ── colour from a cover: the shop's light, a card's frame ─────────────
const tints = new Map<string, Promise<{ c: string; c2: string; glow: string }>>();
function paletteOf(hh: number, s: number, l: number) {
  // A warm hue darkened turns brown or olive: its deep end leans to red instead, like a sunset.
  const warm = hh >= 20 && hh <= 75;
  const h2 = warm ? (hh + 335) % 360 : (hh + 14) % 360;
  return { c: `hsl(${hh} ${s}% ${l}%)`, c2: `hsl(${h2} ${Math.min(80, s + 4)}% ${warm ? 28 : Math.max(18, l - 24)}%)`, glow: `hsl(${hh} ${Math.min(95, s + 18)}% 64%)` };
}
function tint(cover: Cover | null, title: string): Promise<{ c: string; c2: string; glow: string }> {
  const fb = hueOf(title);
  if (!cover) { const x = cardColour([], fb); return Promise.resolve(paletteOf(x.h, x.s, x.l)); }
  let p = tints.get(cover.sm);
  if (!p) {
    p = new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        try {
          const cv = document.createElement("canvas"); cv.width = cv.height = 24;
          const g = cv.getContext("2d", { willReadFrequently: true })!; g.drawImage(img, 0, 0, 24, 24);
          const x = cardColour(g.getImageData(0, 0, 24, 24).data, fb);
          res(paletteOf(x.h, x.s, x.l));
        } catch { const x = cardColour([], fb); res(paletteOf(x.h, x.s, x.l)); }
      };
      img.onerror = () => { const x = cardColour([], fb); res(paletteOf(x.h, x.s, x.l)); };
      img.src = cover.sm;
    });
    tints.set(cover.sm, p);
  }
  return p;
}

// ── state ─────────────────────────────────────────────────────────────
let host: ShopHost;
let root: HTMLElement;
type View = null | "shop" | "cards";
let view: View = null;
let busy = false;
let cardsData: Card[] | null = null;
let cardsPending = 0;

const PLACE_KEY = "veggen.butikk";
let place: ShopPlace = { crate: null, at: {} };
let artistCrate: { name: string; albums: SearchAlbum[] } | null = null;
let crates: Crate[] = [];
let ci = 0;
const crate = () => crates[ci];
const idx = () => { const c = crate(); return c ? Math.max(0, Math.min(c.items.length - 1, c.items.findIndex((i) => i.album.uri === place.at[c.id]))) : 0; };
const item = (): CrateItem | undefined => crate()?.items[idx()];
const savePlace = () => { try { localStorage.setItem(PLACE_KEY, JSON.stringify(place)); } catch { /* private window: she starts at the top */ } };

/*
 * What her shop remembers on her kiosk (0.9.43): how much she uses each crate (a play or a record
 * taken home from it), so the crates she likes come first under their heading; and what was in
 * each crate when she last looked, so one with records she has not seen wears a "Nytt!" sticker.
 * Kept here, not on the server: they only order and mark her own shop.
 */
const USE_KEY = "pb.shop.use", SEEN_KEY = "pb.shop.seen";
let use: Record<string, number> = {};
let seen: Record<string, string[]> = {};
const readJson = <T,>(key: string, fallback: T): T => {
  try { const v = JSON.parse(localStorage.getItem(key) ?? "null"); return v && typeof v === "object" ? v as T : fallback; } catch { return fallback; }
};
const keep = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private window */ } };
function bumpUse(c: Crate | undefined): void {
  if (!c || c.kind === "artist") return;
  use[c.id] = (use[c.id] ?? 0) + 1;
  keep(USE_KEY, use);
}
/** She has looked in this crate: what is in it now is not new any more. */
function markSeen(c: Crate | undefined): void {
  if (!c || c.kind === "artist") return;
  seen[c.id] = c.items.map((i) => i.album.uri);
  keep(SEEN_KEY, seen);
}
/** The first time a crate is in her shop, what is in it is where "new" starts counting. */
function baseline(): void {
  let changed = false;
  for (const c of crates) if (c.kind !== "artist" && !seen[c.id]) { seen[c.id] = c.items.map((i) => i.album.uri); changed = true; }
  if (changed) keep(SEEN_KEY, seen);
}

export const shopOpen = () => view !== null;
/** Which part of it is up: what the way back says (logic.ts, wayBack). */
export const shopPlace = () => (view === null ? null : detail ? "card" as const : view);
export const shopView = () => view;
const owned = (a: SearchAlbum) => ownedOn(host.wall(), a);

/** Her cards as the binder draws them, true to her wall this second. */
export const cardList = (): CardView[] => cardViews(cardsData, host.wall());
export const cardFor = (artist: string): CardView | null => cardList().find((c) => artistFold(c.artist) === artistFold(artist)) ?? null;

let pollTimer: ReturnType<typeof setTimeout> | undefined;
let polls = 0;
/** The server's cards; while it is still finding sets, it is asked again a few times. */
export async function refreshCards(again = false): Promise<void> {
  if (!again) polls = 0;
  const r = await api.cards();
  if (r) { cardsData = r.cards; cardsPending = r.pending; }
  host.cardsChanged();
  if (view === "cards") redrawBinder();
  if (view === "shop") renderRail();
  clearTimeout(pollTimer);
  if (cardsPending > 0 && polls++ < 30) pollTimer = setTimeout(() => void refreshCards(true), 12_000);
}

export function initShop(h0: ShopHost, host0: HTMLElement): void {
  host = h0; root = host0;
  try { place = parseShopPlace(localStorage.getItem(PLACE_KEY)); } catch { /* private window */ }
  use = readJson(USE_KEY, {}); seen = readJson(SEEN_KEY, {});
  root.innerHTML = `<section class="bk-shop" id="bk-shop" hidden aria-label="Platebutikken"></section>
    <section class="bk-binder" id="bk-binder" hidden aria-label="Samlekort"></section>
    <div class="bk-toasts" id="bk-toasts" aria-live="polite"></div>`;
  buildShop();
  document.addEventListener("keyup", (e) => { if (view === "shop") shopKeyUp(e); });
  addEventListener("pointerup", () => { if (hold?.via === "pointer") holdEnd(); });
  // A touch the browser took back is let go too: the ring must not fill, and take the record, by itself.
  addEventListener("pointercancel", () => { if (hold?.via === "pointer") { hold.start = -Infinity; holdEnd(); } });
  // The binder's pages turn by a swipe, as the arrows turn them.
  let from: { id: number; x: number; y: number } | null = null;
  binderEl().addEventListener("pointerdown", (e) => { from = e.pointerType !== "mouse" && (e.target as HTMLElement).closest(".bk-book") ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
  binderEl().addEventListener("pointercancel", () => { from = null; });
  binderEl().addEventListener("pointerup", (e) => {
    const turn = from?.id === e.pointerId ? swipeTurn(e.clientX - from.x, e.clientY - from.y) : 0;
    from = null;
    if (turn && !flip(turn)) S.nope();
  });
  addEventListener("pointerdown", () => S.wake(), { capture: true });
}

const shopEl = () => document.getElementById("bk-shop")!;
const binderEl = () => document.getElementById("bk-binder")!;
const toastsEl = () => document.getElementById("bk-toasts")!;

function show(v: View, keepShop = false): void {
  view = v;
  shopEl().hidden = v !== "shop" && !keepShop;
  binderEl().hidden = v !== "cards";
  host.setInert(v !== null);
}

// ── Platebutikken ─────────────────────────────────────────────────────
function buildShop(): void {
  const shop = shopEl();
  shop.innerHTML = `
    <div class="bk-shop__light" aria-hidden="true"></div>
    <header class="bk-shop__top">
      <h1 class="bk-sign" aria-label="Platebutikken"><span class="bk-sign__a">Plate</span><span class="bk-sign__b">butikken</span></h1>
      <div class="bk-shop__end">
        <span class="bk-count bk-count--shop" data-count></span>
        <button class="bk-btn" type="button" data-bk="cards">${I.cards}<span>Samlekort</span><kbd>K</kbd></button>
      </div>
    </header>
    <nav class="bk-rail" aria-label="Kasser"></nav>
    <div class="bk-stage">
      <div class="bk-rack" role="listbox" aria-label="Platene i kassa"></div>
      <div class="bk-shelf" aria-hidden="true"></div>
      <div class="bk-info" aria-live="polite"></div>
      <div class="bk-actions">
        <button class="bk-btn bk-songs" type="button" data-bk="songs">${I.note}<span>Sangene</span><kbd>Enter</kbd></button>
        <button class="bk-btn bk-play" type="button" data-bk="play">${I.play}<span>Spill</span><kbd>P</kbd></button>
        <button class="bk-take" type="button"><span class="bk-take__ring" aria-hidden="true"></span><span class="bk-take__txt">Ta med hjem</span><kbd>F</kbd></button>
        <button class="bk-btn bk-more" type="button" data-bk="more"></button>
      </div>
      <p class="bk-hint"><kbd>←</kbd><kbd>→</kbd> bla &nbsp; <kbd>↑</kbd><kbd>↓</kbd> bytt kasse &nbsp; <kbd>Enter</kbd> vis sangene &nbsp; <kbd>P</kbd> spill &nbsp; hold <kbd>F</kbd> for å ta med hjem</p>
    </div>
    <div class="bk-empty" hidden><p>Butikken er tom akkurat nå. Kom tilbake litt senere!</p></div>`;
  const rack = shop.querySelector<HTMLElement>(".bk-rack")!;
  const take = shop.querySelector<HTMLElement>(".bk-take")!;
  const rail = shop.querySelector<HTMLElement>(".bk-rail")!;
  rail.addEventListener("scroll", () => railEdges(rail), { passive: true });
  addEventListener("resize", () => railEdges(rail));
  shop.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-bk],[data-crate],[data-sleeve]");
    // While a take waits on the server, only Hjem answers: she is never shut in by it.
    if (!t || (busy && t.dataset.bk !== "home")) return;
    S.wake();
    if (t.dataset.crate !== undefined) return setCrate(Number(t.dataset.crate));
    if (t.dataset.sleeve !== undefined) { const i = Number(t.dataset.sleeve); if (i === idx()) showNow(); else setIndex(i); return; }
    const what = t.dataset.bk;
    if (what === "songs") return showNow();
    if (what === "home") return goHome();
    if (what === "cards") return openCards();
    if (what === "play") return playNow();
    if (what === "more") return moreOf();
  });
  take.addEventListener("pointerdown", (e) => { e.preventDefault(); S.wake(); holdStart("pointer"); });
  take.addEventListener("pointerleave", () => { if (hold?.via === "pointer") holdEnd(); });
  take.addEventListener("click", (e) => e.preventDefault());
  // A focused "Ta med hjem" button that gets Enter: the key handler holds it.
  take.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });

  // Swipe and the wheel on the rack: touch and the mouse work too.
  let sx: number | null = null, moved = false;
  rack.addEventListener("pointerdown", (e) => { sx = e.clientX; moved = false; });
  rack.addEventListener("pointermove", (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx;
    if (Math.abs(dx) > 70) { setIndex(idx() - Math.sign(dx)); sx = e.clientX; moved = true; }
  });
  addEventListener("pointerup", (e) => {
    // A short flick is one record too.
    const dx = sx === null || moved || e.pointerType === "mouse" ? 0 : e.clientX - sx;
    if (Math.abs(dx) > 24) setIndex(idx() - Math.sign(dx));
    sx = null;
  });
  addEventListener("pointercancel", () => { sx = null; });
  rack.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); moved = false; } }, true);
  let wheelAt = 0;
  rack.addEventListener("wheel", (e) => {
    e.preventDefault();
    const now = performance.now(); if (now - wheelAt < 90) return; wheelAt = now;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(d) > 4) setIndex(idx() + Math.sign(d));
  }, { passive: false });
}

const countText = () => { const n = host.wall().length; return `<span class="bk-count__own">Du eier</span> <b>${n}</b> ${n === 1 ? "plate" : "plater"}`; };
export const countHtml = countText;

function rebuildCrates(): void {
  const was = crate()?.id;
  crates = shopCrates(host.chart(), host.shelves(), artistCrate, use);
  const i = crates.findIndex((c) => c.id === was);
  ci = i >= 0 ? i : Math.min(ci, Math.max(0, crates.length - 1));
}

/**
 * Open the shop: where she left it, or on a card's artist ("Mer av …") at a given record, or at
 * the first she does not have.
 */
export function openShop(opts: { artist?: string; albums?: SearchAlbum[]; uri?: string } = {}): void {
  if (busy) return;
  closeDetail(false);
  toastsEl().querySelector(".bk-toast--card")?.remove();
  toastsEl().querySelector(".bk-back")?.remove();
  if (opts.artist && opts.albums?.length) {
    artistCrate = { name: opts.artist, albums: opts.albums };
    crates = shopCrates(host.chart(), host.shelves(), artistCrate, use);
    ci = 0;
    const c = crates[0];
    const at = opts.uri ? c.items.findIndex((i) => i.album.uri === opts.uri) : c.items.findIndex((i) => !owned(i.album));
    place.at[c.id] = c.items[Math.max(0, at)].album.uri;
  } else {
    artistCrate = null;
    crates = shopCrates(host.chart(), host.shelves(), null, use);
    const r = shopResume(crates, place);
    ci = r.crate;
    if (crates[ci]) place.at[crates[ci].id] = crates[ci].items[r.index].album.uri;
  }
  const shop = shopEl();
  shop.querySelector<HTMLElement>("[data-count]")!.innerHTML = countText();
  baseline();
  renderRail(); renderRack();
  markSeen(crate());
  show("shop");
  // Measured now that the shop is on screen: hidden, the rail has no height to overflow.
  requestAnimationFrame(() => railEdges(shop.querySelector<HTMLElement>(".bk-rail")!));
  S.wake(); S.pop();
  shop.querySelector<HTMLElement>(".bk-take")?.focus({ preventScroll: true });
  if (!rm()) {
    shop.animate([{ opacity: 0, transform: "scale(1.03)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
    shop.querySelector(".bk-sign")?.animate([{ opacity: 0.1 }, { opacity: 1, offset: 0.12 }, { opacity: 0.3, offset: 0.2 }, { opacity: 1, offset: 0.32 }, { opacity: 1 }], { duration: 900 });
  }
  host.opened?.();
}

/** The lists changed under an open shop (refreshed every few minutes): redraw, keeping her place. */
export function shopListsChanged(): void {
  if (view !== "shop" || busy || hold) return;
  rebuildCrates();
  renderRail(); renderRack();
}

function renderRail(): void {
  const rail = shopEl().querySelector<HTMLElement>(".bk-rail")!;
  const empty = !crates.length;
  shopEl().querySelector<HTMLElement>(".bk-stage")!.hidden = empty;
  shopEl().querySelector<HTMLElement>(".bk-empty")!.hidden = !empty;
  let head: string | null = null;
  const shelved = crates.some((x) => x.group);
  rail.innerHTML = crates.map((c, i) => {
    // A heading above the first crate under it, and "Annet" above the unshelved ones after a heading.
    const g = c.kind === "liste" ? c.group ?? null : null;
    const h = c.kind === "liste" && shelved && g !== head ? `<p class="bk-rail__h">${esc(g ?? "Annet")}</p>` : "";
    if (c.kind === "liste") head = g;
    const ny = i !== ci && c.kind !== "artist" && crateHasNew(c.items, seen[c.id]) ? `<span class="bk-tab__ny">Nytt!</span>` : "";
    const fan = c.items.slice(0, 3).map((x) => `<i>${art(x.album.cover, x.album.title)}</i>`).join("");
    const card = c.kind === "artist" ? cardFor(artistCrate?.name ?? "") : null;
    const sub = c.kind === "artist" && card ? cardCount(card) : plater(c.items.length);
    const over = c.kind === "topp" ? "Det alle hører på" : c.kind === "artist" ? "Samlekort" : "Kasse";
    return `${h}<button class="bk-tab bk-tab--${c.kind}${i === ci ? " is-on" : ""}" type="button" data-crate="${i}" tabindex="-1" aria-current="${i === ci}">${ny}
      <span class="bk-tab__fan" aria-hidden="true">${fan}</span>
      <span class="bk-tab__txt"><small>${over}</small><b>${esc(c.name)}</b><small>${esc(sub)}</small></span></button>`;
  }).join("");
  railEdges(rail);
}

/** More crates above or below the ones she sees: that edge of the rail fades (butikk.css). */
function railEdges(rail: HTMLElement): void {
  rail.toggleAttribute("data-more-up", rail.scrollTop > 4);
  rail.toggleAttribute("data-more-down", rail.scrollTop + rail.clientHeight < rail.scrollHeight - 4);
}

function renderRack(dir = 0): void {
  const c = crate();
  const rack = shopEl().querySelector<HTMLElement>(".bk-rack")!;
  if (!c) { rack.innerHTML = ""; return; }
  rack.innerHTML = c.items.map((x, i) => `<button class="bk-sleeve" type="button" data-sleeve="${i}" tabindex="-1" role="option" aria-label="${esc(x.album.title)} – ${esc(x.album.artist)}">
      <span class="bk-sleeve__art">${art(x.album.cover, x.album.title, true)}</span>
      ${x.place ? `<span class="bk-place" aria-hidden="true">${x.place}</span>` : ""}
      ${owned(x.album) ? `<span class="bk-din" aria-hidden="true">Din!</span>` : ""}
    </button>`).join("");
  layoutRack(true);
  if (dir && !rm()) rack.animate([{ transform: `translateY(${dir * 90}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
  renderInfo();
}

function layoutRack(instant = false): void {
  const f = idx();
  for (const el of $$(".bk-sleeve", shopEl())) {
    const p = sleevePlace(Number(el.dataset.sleeve) - f);
    // Far sleeves are not drawn at all (rack.ts); one coming back takes its place without sliding.
    const back = p.drawn && el.hidden;
    if (instant || back) el.style.transition = "none";
    el.hidden = !p.drawn;
    el.style.transform = p.transform;
    el.style.zIndex = String(p.z);
    el.classList.toggle("is-focus", p.focus);
    el.setAttribute("aria-selected", String(p.focus));
    if (instant || back) { void el.offsetWidth; el.style.transition = ""; }
  }
  const it = item();
  if (it) void tint(it.album.cover, it.album.title).then((t) => {
    if (item() !== it || view !== "shop") return;
    shopEl().style.setProperty("--glow", t.glow); shopEl().style.setProperty("--tint", t.c);
  });
}

function renderInfo(): void {
  const it = item(), c = crate();
  if (!it || !c) return;
  const a = it.album, own = owned(a);
  const top = own ? host.topPlace(own.uri) : null;
  const info = shopEl().querySelector<HTMLElement>(".bk-info")!;
  info.innerHTML = `
    <div class="bk-chips">
      ${it.place ? `<span class="bk-chip bk-chip--place">${I.trophy}Nr. ${it.place} på Topplista</span>` : ""}
      ${own ? `<span class="bk-chip bk-chip--own">${I.check}På veggen din</span>` : ""}
      ${top ? `<span class="bk-chip bk-chip--top">${I.podium}Nr. ${top} på din topp 10</span>` : ""}
      ${it.song ? `<span class="bk-chip">${I.note}${esc(it.song)}</span>` : ""}
      ${kindLabel(own ?? a) ? `<span class="bk-chip bk-chip--kind">${kindLabel(own ?? a)}</span>` : ""}
      ${a.year ? `<span class="bk-chip">${a.year}</span>` : ""}
    </div>
    <h2 class="bk-info__t">${esc(a.title)}</h2>
    <p class="bk-info__a">${esc(a.artist)}</p>`;
  if (!rm()) info.animate([{ opacity: 0.2, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "ease-out" });
  const take = shopEl().querySelector<HTMLElement>(".bk-take")!;
  take.classList.toggle("is-owned", !!own);
  // While her wall is still small, the button says how it works: a tap only told her afterwards.
  take.querySelector(".bk-take__txt")!.textContent = own ? "På veggen din" : host.wall().length < LEARNING_WALL ? "Hold for å ta med hjem" : "Ta med hjem";
  take.querySelector("kbd")!.hidden = !!own;
  const more = shopEl().querySelector<HTMLElement>(".bk-more")!;
  const mine = c.kind === "artist" && artistCrate && artistCrate.name === a.artist && cardFor(a.artist);
  more.innerHTML = mine ? `${I.cards}<span>Se samlekortet</span><kbd>K</kbd>` : `${I.disc}<span>Mer av ${esc(a.artist)}</span><kbd>A</kbd>`;
  more.hidden = !a.artist || a.artist === "—";
}

function setIndex(i: number): void {
  const c = crate(); if (!c) return;
  const n = Math.max(0, Math.min(c.items.length - 1, i));
  if (n === idx()) {
    if (!rm()) shopEl().querySelector(".bk-rack")!.animate([{ transform: "translateX(0)" }, { transform: `translateX(${i < n ? 14 : -14}px)` }, { transform: "translateX(0)" }], { duration: 220 });
    return;
  }
  place.at[c.id] = c.items[n].album.uri; savePlace();
  S.flick(); layoutRack(); renderInfo();
}
function setCrate(i: number): void {
  const n = Math.max(0, Math.min(crates.length - 1, i));
  if (n === ci) return;
  const dir = Math.sign(n - ci); ci = n;
  place.crate = crate().id;
  if (!place.at[crate().id]) place.at[crate().id] = crate().items[0].album.uri;
  savePlace();
  S.knock();
  markSeen(crate());
  $$(".bk-tab", shopEl())[ci]?.querySelector(".bk-tab__ny")?.remove();
  $$(".bk-tab", shopEl()).forEach((t, j) => { t.classList.toggle("is-on", j === ci); t.setAttribute("aria-current", String(j === ci)); });
  $$(".bk-tab", shopEl())[ci]?.scrollIntoView({ block: "nearest", behavior: rm() ? "auto" : "smooth" });
  renderRack(dir);
}

/** The record in front: its page, with its songs, over the shop. */
function showNow(): void {
  const it = item(); if (!it) return;
  S.pop();
  host.showRecord(it);
}

/** "Ta med hjem" on the record's page over the shop: the same flight as the held button. */
export function takeHomeFromPage(): void {
  if (view !== "shop" || busy) return;
  const it = item();
  if (!it) return;
  if (owned(it.album)) { alreadyHome(); return; }
  shopEl().querySelector(".bk-sleeve.is-focus")?.classList.add("is-lifting");
  void takeHome();
}

/** Back from the record's page: the shop as she left it, "Ta med hjem" in hand. */
export function focusShop(): void {
  if (view === "shop") shopEl().querySelector<HTMLElement>(".bk-take")?.focus({ preventScroll: true });
}

function playNow(): void {
  const it = item(); if (!it) return;
  S.pop();
  host.play(it);
  bumpUse(crate());
  toast(`Spiller ${esc(it.song ?? it.album.title)}`);
}

/** "Mer av <artist>": her card's set when the artist has one, else the artist's albums through her gate. */
async function moreOf(): Promise<void> {
  const it = item(); if (!it) return;
  const a = it.album;
  if (crate()?.kind === "artist" && artistCrate?.name === a.artist && cardFor(a.artist)) { openCards(a.artist, true); return; }
  const card = cardFor(a.artist);
  let albums: SearchAlbum[] = card && card.total !== null ? card.set : [];
  let name = a.artist;
  if (!albums.length) {
    toast("Leter i kassene …");
    const got = await host.moreFrom(a);
    if (view !== "shop") return;
    if (!got || !got.albums.length) { S.nope(); toast(`Fant ikke mer av ${esc(a.artist)} akkurat nå`); return; }
    albums = got.albums; name = got.name;
  }
  // The record she stood on is in the crate, first if it was not.
  if (!albums.some((x) => x.uri === a.uri)) albums = [a, ...albums];
  artistCrate = { name, albums };
  crates = shopCrates(host.chart(), host.shelves(), artistCrate, use);
  ci = 0; place.crate = crates[0].id; place.at[crates[0].id] = a.uri; savePlace();
  S.knock(); renderRail(); renderRack(-1);
}

/** Below this many records on her wall, "Ta med hjem" reads "Hold for å ta med hjem". */
const LEARNING_WALL = 5;

// ── holding "Ta med hjem" ─────────────────────────────────────────────
type Via = "pointer" | "f" | "enter";
let hold: { via: Via; start: number; stop: (() => void) | null; raf: number } | null = null;

function holdStart(via: Via): void {
  if (hold || busy) return;
  const it = item(); if (!it) return;
  const take = shopEl().querySelector<HTMLElement>(".bk-take")!;
  // Already hers: a tap of Enter still opens its page; anything else says where it is.
  if (owned(it.album) && via !== "enter") { alreadyHome(); return; }
  hold = { via, start: performance.now(), stop: null, raf: 0 };
  const tick = () => {
    if (!hold) return;
    const ms = performance.now() - hold.start;
    const p = holdProgress(ms);
    if (p > 0 && !hold.stop) {
      if (owned(it.album)) { hold = null; alreadyHome(); return; }
      hold.stop = S.charge(HOLD_MS - TAP_MS);
      take.classList.add("is-holding");
      shopEl().querySelector(".bk-sleeve.is-focus")?.classList.add("is-lifting");
    }
    take.style.setProperty("--p", String(p));
    if (p >= 1) { holdEnd(true); return; }
    hold.raf = requestAnimationFrame(tick);
  };
  hold.raf = requestAnimationFrame(tick);
}

function holdEnd(done = false): void {
  if (!hold) return;
  const h0 = hold;
  hold = null;
  cancelAnimationFrame(h0.raf); h0.stop?.();
  const take = shopEl().querySelector<HTMLElement>(".bk-take")!;
  take.classList.remove("is-holding"); take.style.setProperty("--p", "0");
  const tapped = performance.now() - h0.start < TAP_MS;
  if (done) { void takeHome(); return; }
  shopEl().querySelector(".bk-sleeve.is-focus")?.classList.remove("is-lifting");
  if (!tapped) return;
  // A tap: Enter shows the record's songs, as on her wall; F and the button say how it works.
  if (h0.via === "enter") showNow();
  else nudgeTake();
}

function nudgeTake(): void {
  S.pop();
  toast(`Hold inne <kbd>F</kbd> eller knappen for å ta den med hjem`);
  if (!rm()) shopEl().querySelector(".bk-take")?.animate([{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" });
}
function alreadyHome(): void {
  S.nope();
  toast("Den henger allerede på veggen din");
  if (!rm()) shopEl().querySelector(".bk-sleeve.is-focus")?.animate([{ translate: "0 0" }, { translate: "-10px 0" }, { translate: "8px 0" }, { translate: "-4px 0" }, { translate: "0 0" }], { duration: 360 });
}

// ── the flight home ───────────────────────────────────────────────────
async function takeHome(): Promise<void> {
  const it = item(), c = crate();
  if (!it || !c || busy || owned(it.album)) return;
  busy = true;
  // Whatever happens on the way (a failed call, a throw), the shop answers her again after.
  try { await carryHome(it, c); } finally { busy = false; }
}

async function carryHome(it: CrateItem, c: Crate): Promise<void> {
  const a = it.album;
  const from = crateFrom(c);
  const sleeve = shopEl().querySelector<HTMLElement>(".bk-sleeve.is-focus");
  sleeve?.classList.add("is-waiting");
  const before = cardFor(a.artist);
  const ok = await host.pin(a, from);
  sleeve?.classList.remove("is-waiting");
  if (ok) bumpUse(c);
  if (!ok) {
    // A gentle no: nothing moves, nothing is said about why.
    sleeve?.classList.remove("is-lifting");
    S.nope();
    toast("Den kan ikke tas med hjem akkurat nå");
    if (!rm()) sleeve?.animate([{ translate: "0 0" }, { translate: "-10px 0" }, { translate: "8px 0" }, { translate: "0 0" }], { duration: 360 });
    busy = false;
    return;
  }
  const srcEl = sleeve?.querySelector<HTMLElement>(".bk-sleeve__art") ?? null;
  const src = srcEl?.getBoundingClientRect() ?? null;
  // The wall underneath makes room: where every sleeve was (in the grid), the record goes up, where they are now.
  const grid = host.grid;
  const was = new Map($$("[data-key]", grid).map((el) => [el.dataset.key!, { x: el.offsetLeft, y: el.offsetTop }]));
  host.hang(a, from);
  const target = host.coverOf(a.uri);
  // She went home while it was on its way: it just appears on the wall, with no flight from a shop she left.
  if (!target || !src || rm() || view !== "shop") {
    // Reduced motion (or nothing to fly from): a cut to the wall, and the sound.
    show(null);
    S.land();
    host.backToWall(a.uri);
    bump();
    await wait(200);
    afterLanding(a, before);
    return;
  }
  target.classList.add("bk-incoming");
  target.scrollIntoView({ block: "center", behavior: "auto" });
  for (const el of $$("[data-key]", grid)) {
    const b = was.get(el.dataset.key!); if (!b || el === target) continue;
    const dx = b.x - el.offsetLeft, dy = b.y - el.offsetTop;
    if (dx || dy) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: `translate(${dx}px, ${dy}px)`, offset: 0.3 }, { transform: "none" }], { duration: 1000, easing: "cubic-bezier(.3,.7,.2,1)" });
  }
  const dst = target.getBoundingClientRect();
  S.whoosh();
  // The sleeve leaves the rack: a lift, an arc, and the shop falls away beneath it.
  const fly = h(`<div class="bk-fly" aria-hidden="true">${art(a.cover, a.title, true)}</div>`);
  Object.assign(fly.style, { left: `${dst.left}px`, top: `${dst.top}px`, width: `${dst.width}px`, height: `${dst.height}px` });
  document.body.append(fly);
  if (srcEl) srcEl.style.visibility = "hidden";
  const sx = src.width / dst.width, sy = src.height / dst.height;
  const x0 = src.left - dst.left, y0 = src.top - dst.top;
  const midX = x0 * 0.45, midY = Math.min(y0, 0) * 0.5 - 140;
  const anim = fly.animate([
    { transform: `translate(${x0}px, ${y0}px) scale(${sx}, ${sy})`, boxShadow: "0 30px 60px -20px rgb(0 0 0 / .6)" },
    { transform: `translate(${x0}px, ${y0 - 40}px) scale(${sx * 1.06}, ${sy * 1.06}) rotate(-3deg)`, offset: 0.16 },
    { transform: `translate(${midX}px, ${midY}px) scale(${((sx + 1) / 2) * 1.08}) rotate(-9deg)`, offset: 0.58 },
    { transform: "translate(0, -14px) scale(1.04) rotate(1.5deg)", offset: 0.88 },
    { transform: "none", boxShadow: "0 2px 3px rgb(0 0 0 / .2)" },
  ], { duration: 1150, easing: "cubic-bezier(.45,0,.2,1)", fill: "forwards" });
  show(null, true);
  const shop = shopEl();
  const fade = shop.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.94) translateY(30px)" }], { duration: 620, delay: 180, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
  void fade.finished.then(() => { shop.hidden = true; fade.cancel(); });
  await anim.finished;
  fly.remove();
  if (srcEl) srcEl.style.visibility = "";
  sleeve?.classList.remove("is-lifting");
  target.classList.remove("bk-incoming");
  target.classList.add("bk-landed");
  setTimeout(() => target.classList.remove("bk-landed"), 600);
  burst(target);
  S.land();
  bump();
  host.backToWall(a.uri);
  await wait(650);
  afterLanding(a, before);
}

/**
 * The starter pack's records (forste.ts), already pinned by the server: they hang on her wall
 * and fly there from where she chose them, one after the other, each landing with its spark.
 * `from`: where each sleeve was on screen (null: it just appears).
 */
export async function landBatch(list: { album: SearchAlbum; rect: DOMRect | null }[], from: string): Promise<void> {
  if (!list.length) return;
  busy = true;
  try { await landAll(list, from); } finally { busy = false; }
}

async function landAll(list: { album: SearchAlbum; rect: DOMRect | null }[], from: string): Promise<void> {
  closeDetail(false);
  toastsEl().querySelector(".bk-back")?.remove();
  for (const x of list) host.hang(x.album, from);
  show(null);
  shopEl().hidden = true;
  const first = host.coverOf(list[0].album.uri);
  first?.scrollIntoView({ block: "center", behavior: "auto" });
  const flights = list.map(async (x, i) => {
    const target = host.coverOf(x.album.uri);
    if (!target) return;
    if (!x.rect || rm()) { if (i === 0) S.land(); return; }
    target.classList.add("bk-incoming");
    await wait(120 + i * 320);
    const dst = target.getBoundingClientRect(), src = x.rect;
    const fly = h(`<div class="bk-fly" aria-hidden="true">${art(x.album.cover, x.album.title, true)}</div>`);
    Object.assign(fly.style, { left: `${dst.left}px`, top: `${dst.top}px`, width: `${dst.width}px`, height: `${dst.height}px` });
    document.body.append(fly);
    const sx = src.width / dst.width, sy = src.height / dst.height;
    const x0 = src.left - dst.left, y0 = src.top - dst.top;
    S.whoosh();
    await fly.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(${sx}, ${sy})`, boxShadow: "0 30px 60px -20px rgb(0 0 0 / .6)" },
      { transform: `translate(${x0}px, ${y0 - 50}px) scale(${sx * 1.08}, ${sy * 1.08}) rotate(${i % 2 ? 4 : -4}deg)`, offset: 0.2 },
      { transform: `translate(${x0 * 0.4}px, ${Math.min(y0, 0) * 0.5 - 120}px) scale(${((sx + 1) / 2) * 1.08}) rotate(${i % 2 ? 8 : -8}deg)`, offset: 0.6 },
      { transform: "translate(0, -12px) scale(1.04) rotate(1deg)", offset: 0.88 },
      { transform: "none", boxShadow: "0 2px 3px rgb(0 0 0 / .2)" },
    ], { duration: 1050, easing: "cubic-bezier(.45,0,.2,1)", fill: "forwards" }).finished;
    fly.remove();
    target.classList.remove("bk-incoming");
    target.classList.add("bk-landed");
    setTimeout(() => target.classList.remove("bk-landed"), 600);
    burst(target);
    S.land();
    bump();
  });
  await Promise.all(flights);
  bump();
  host.backToWall(list[0].album.uri);
  busy = false;
  toast(`${list.length === 1 ? "En plate" : `${list.length} plater`} fra Startpakken henger på veggen din!`);
  S.sparkle(12);
  backPill();
  void refreshCards();
}

function bump(): void {
  for (const el of $$<HTMLElement>("[data-count]", document)) {
    el.innerHTML = countText();
    if (!rm()) el.animate([{ transform: "scale(1)" }, { transform: "scale(1.18)", offset: 0.35 }, { transform: "scale(1)" }], { duration: 650, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
}

/** On the wall: her card fills (or a new one), and the way back to the shop. */
function afterLanding(a: SearchAlbum, before: CardView | null): void {
  busy = false;
  cardToast(a.artist, before);
  backPill();
  void refreshCards();
}

/** Little sparks around something that just arrived. */
function burst(el: Element, n = 14): void {
  if (rm()) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const s = h(`<i class="bk-spark" aria-hidden="true"></i>`);
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const x = r.left + r.width / 2 + Math.cos(ang) * r.width * 0.52, y = r.top + r.height / 2 + Math.sin(ang) * r.height * 0.52;
    Object.assign(s.style, { left: `${x}px`, top: `${y}px` });
    s.style.setProperty("--hue", String(40 + Math.random() * 300));
    document.body.append(s);
    const d = 30 + Math.random() * 50;
    void s.animate([{ transform: "translate(-50%,-50%) scale(0)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(ang) * d}px), calc(-50% + ${Math.sin(ang) * d}px)) scale(1)`, opacity: 1, offset: 0.4 },
      { transform: `translate(calc(-50% + ${Math.cos(ang) * d * 1.5}px), calc(-50% + ${Math.sin(ang) * d * 1.5 + 20}px)) scale(.2)`, opacity: 0 }], { duration: 900 + Math.random() * 300, easing: "cubic-bezier(.2,.8,.2,1)" }).finished.then(() => s.remove());
  }
}

// ── toasts ────────────────────────────────────────────────────────────
function toast(html: string): void {
  toastsEl().querySelector(".bk-toast--plain")?.remove();
  const t = h(`<div class="bk-toast bk-toast--plain" role="status">${html}</div>`);
  toastsEl().append(t);
  setTimeout(() => { t.classList.add("is-out"); setTimeout(() => t.remove(), 400); }, 2200);
}

/** After a landing: "Tilbake til butikken", for a while. B does the same. */
function backPill(): void {
  toastsEl().querySelector(".bk-back")?.remove();
  const b = h<HTMLButtonElement>(`<button class="bk-toast bk-back" type="button">${I.back}<span>Tilbake til butikken</span><kbd>B</kbd></button>`);
  b.onclick = () => { b.remove(); openShop(); };
  toastsEl().append(b);
  setTimeout(() => { if (b.isConnected) { b.classList.add("is-out"); setTimeout(() => b.remove(), 400); } }, 10_000);
}

/** The artist's card after a take: new, filling, or full. K opens it. */
function cardToast(artist: string, before: CardView | null): void {
  const c = cardFor(artist); if (!c) return;
  const total = c.total ?? c.set.length;
  const had = before?.have ?? 0;
  const isNew = !before;
  const t = h<HTMLButtonElement>(`<button class="bk-toast bk-toast--card${c.full ? " is-full" : ""}" type="button">
    <span class="bk-toast__card">${cardHtml(c, true)}</span>
    <span class="bk-toast__txt">
      <small>${isNew ? "Nytt samlekort!" : c.full ? "Full samling!" : "Samlekortet ditt"}</small>
      <b>${esc(artist)}</b>
      <span class="bk-prog bk-prog--big"><i style="width:${total ? (had / total) * 100 : 0}%"></i></span>
      <small class="bk-toast__n">${c.total !== null ? `<span>${had}</span> av ${plater(total)}` : `<span>${esc(plater(had))}</span>`}</small>
    </span>
    <kbd>K</kbd>
  </button>`);
  toastsEl().querySelector(".bk-toast--card")?.remove();
  toastsEl().append(t);
  void paintCard(t, c);
  t.onclick = () => { t.remove(); openCards(artist, true); };
  setTimeout(() => {
    const bar = t.querySelector<HTMLElement>(".bk-prog i");
    if (bar) bar.style.width = `${total ? (c.have / total) * 100 : 100}%`;
    const n = t.querySelector(".bk-toast__n span"); if (n) n.textContent = c.total !== null ? String(c.have) : plater(c.have);
    S.sparkle(c.full ? 16 : 9);
    burst(t.querySelector(".bk-toast__card")!, 10);
  }, rm() ? 0 : 550);
  setTimeout(() => { if (t.isConnected) { t.classList.add("is-out"); setTimeout(() => t.remove(), 500); } }, 7000);
}
/** K on the wall right after a take opens that card. */
export function openToastCard(): boolean {
  const t = toastsEl().querySelector<HTMLElement>(".bk-toast--card");
  if (!t) return false;
  t.click();
  return true;
}
export function backToShop(): boolean {
  if (busy) return true;
  toastsEl().querySelector(".bk-back")?.remove();
  openShop();
  return true;
}

// ── Samlekort ─────────────────────────────────────────────────────────
let spread = 0;
let detail: HTMLElement | null = null;

/** The record a card wears: her first by the artist; the next two as chips. */
export function cardHtml(c: CardView, mini = false): string {
  const main = c.mine[0] ?? c.set[0];
  const extra = c.mine.slice(1, 3);
  const pips = c.total === null ? c.mine.map(() => true) : c.set.map((s) => s.owned);
  return `<span class="bk-card${c.full ? " is-full" : ""}${mini ? " bk-card--mini" : ""}" data-artist="${esc(c.artist)}">
    <span class="bk-card__frame">
      <span class="bk-card__top"><span class="bk-card__no">Nr. ${c.nr}</span>${c.full ? `<span class="bk-card__star" aria-hidden="true">★</span>` : ""}</span>
      <span class="bk-card__art">${main ? art(main.cover, main.title) : ""}${extra.map((e, i) => `<span class="bk-card__chip bk-card__chip--${i}">${art(e.cover, e.title)}</span>`).join("")}</span>
      <span class="bk-card__name">${esc(c.artist)}</span>
      <span class="bk-card__pips" aria-hidden="true" style="--n:${Math.max(1, pips.length)}">${pips.map((on) => `<i class="${on ? "on" : ""}"></i>`).join("")}</span>
      <span class="bk-card__count">${esc(cardCount(c))}</span>
    </span>
    <span class="bk-card__holo" aria-hidden="true"></span>
  </span>`;
}
async function paintCard(root0: HTMLElement, c: CardView): Promise<void> {
  const main = c.mine[0] ?? c.set[0];
  const t = await tint(main?.cover ?? null, c.artist);
  const el = root0.classList.contains("bk-card") ? root0 : root0.querySelector<HTMLElement>(".bk-card");
  if (!el) return;
  el.style.setProperty("--c", t.c); el.style.setProperty("--c2", t.c2); el.style.setProperty("--glow", t.glow);
}
export { paintCard };

export function openCards(artist?: string, openIt = false): void {
  if (busy) return;
  closeDetail(false);
  toastsEl().querySelector(".bk-toast--card")?.remove();
  toastsEl().querySelector(".bk-back")?.remove();
  const list = cardList();
  if (artist) spread = spreadOf(Math.max(0, list.findIndex((c) => c.artist === artist)));
  redrawBinder();
  show("cards");
  S.wake(); S.turn();
  if (!rm()) binderEl().animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
  const p = (artist && binderEl().querySelector<HTMLElement>(`.bk-pocket[data-artist="${CSS.escape(artist)}"]`)) || binderEl().querySelector<HTMLElement>(".bk-pocket[data-artist]") || binderEl().querySelector<HTMLElement>("[data-bk-go]");
  p?.focus({ preventScroll: true });
  if (artist && openIt && cardFor(artist)) setTimeout(() => openDetail(artist), rm() ? 0 : 260);
  void refreshCards();
}

function redrawBinder(): void {
  const b = binderEl();
  const had = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".bk-pocket")?.dataset.artist ?? null;
  const list = cardList();
  const sp = binderSpread(list.length, spread);
  spread = sp.spread;
  const full = list.filter((c) => c.full).length;
  const page = (from: number, to: number) => {
    const items = list.slice(from, to);
    return `<div class="bk-page">${items.map((c) => `<button class="bk-pocket" type="button" data-artist="${esc(c.artist)}" aria-label="${esc(c.artist)}: ${esc(cardCount(c))}">${cardHtml(c)}</button>`).join("")}${
      Array.from({ length: CARDS_PER_PAGE - items.length }, () => `<span class="bk-pocket bk-pocket--empty" aria-hidden="true"><span>${I.plus}</span></span>`).join("")}</div>`;
  };
  b.innerHTML = `
    <header class="bk-binder__top">
      <div class="bk-titlebox"><h1 class="vg-title">Samlekort</h1>
        <span class="bk-count">${list.length} kort${full ? ` · ${full} ${full === 1 ? "full" : "fulle"}` : ""}</span></div>
      <div class="vg-top__end">
        <button class="bk-door" type="button" data-bk-go="shop"><span class="bk-door__mark">${I.shop}</span><span>Platebutikken</span><kbd>B</kbd></button>
      </div>
    </header>
    <div class="bk-book">
      <div class="bk-book__cover">
        ${page(sp.left[0], sp.left[1])}
        <div class="bk-spine" aria-hidden="true"><i></i><i></i><i></i></div>
        ${page(sp.right[0], sp.right[1])}
      </div>
    </div>
    <footer class="bk-binder__foot">
      <button class="bk-pg" type="button" data-pg="-1" aria-label="Forrige side" ${sp.spread === 0 ? "disabled" : ""}>←</button>
      <span>Side ${sp.spread + 1} av ${sp.spreads}</span>
      <button class="bk-pg" type="button" data-pg="1" aria-label="Neste side" ${sp.spread >= sp.spreads - 1 ? "disabled" : ""}>→</button>
      <span class="bk-binder__hint">${list.length ? "Hver artist på veggen din er et kort. Finn alle platene for å fylle det." : "Ta med en plate hjem fra Platebutikken, så får du ditt første kort."}</span>
    </footer>`;
  for (const p of $$(".bk-pocket[data-artist]", b)) {
    p.onclick = () => openDetail(p.dataset.artist!);
    const c = list.find((x) => x.artist === p.dataset.artist);
    if (c) void paintCard(p, c);
  }
  for (const x of $$<HTMLButtonElement>(".bk-pg", b)) x.onclick = () => flip(Number(x.dataset.pg));
  for (const x of $$(".bk-binder [data-bk-go]", document)) x.onclick = () => (x.dataset.bkGo === "shop" ? openShop() : goHome());
  if (had && view === "cards" && !detail) b.querySelector<HTMLElement>(`.bk-pocket[data-artist="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
}

function flip(d: number): boolean {
  const sp = binderSpread(cardList().length, spread);
  const n = sp.spread + d;
  if (n < 0 || n >= sp.spreads) return false;
  spread = n; redrawBinder(); S.turn();
  if (!rm()) binderEl().querySelector(".bk-book__cover")?.animate([{ transform: `perspective(2000px) rotateY(${d * 14}deg) translateX(${d * 60}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 450, easing: "cubic-bezier(.2,.8,.2,1)" });
  const ps = $$(".bk-pocket[data-artist]", binderEl());
  (d > 0 ? ps[0] : ps[ps.length - 1])?.focus({ preventScroll: true });
  return true;
}

function openDetail(artist: string): void {
  const c = cardFor(artist); if (!c) return;
  closeDetail(false);
  S.turn();
  const left = c.total === null ? null : c.total - c.have;
  const line = c.full ? "Du har hele samlingen!"
    : left === null ? `Du har ${c.have} LP. Resten av samlingen kommer straks.`
    : `Du har ${c.have} av ${c.total} LP. ${left === 1 ? "Bare én igjen!" : `${left} igjen å finne.`}`;
  detail = h(`<div class="bk-layer"><div class="vg-scrim bk-scrim--deep" data-close-detail></div>
    <div class="bk-detail" role="dialog" aria-modal="true" aria-label="${esc(artist)}">
      <div class="bk-detail__card">${cardHtml(c)}</div>
      <div class="bk-detail__main">
        <p class="vg-sheet__kind">Samlekort nr. ${c.nr}</p>
        <h2 class="vg-sheet__h">${esc(artist)}</h2>
        <p class="vg-sheet__sub">${esc(line)}</p>
        <div class="bk-set">${c.set.map((a) => `<button class="bk-slot${a.owned ? " is-own" : ""}" type="button" data-uri="${esc(a.uri)}" aria-label="${esc(a.title)}${a.owned ? ": på veggen din" : ": finn meg"}">
            <span class="bk-slot__art">${art(a.cover, a.title)}</span>${a.owned ? `<span class="bk-slot__ok">${I.check}</span>` : `<span class="bk-slot__q">Finn meg!</span>`}
            <span class="bk-slot__t">${kindChip(a)}${esc(a.title)}</span></button>`).join("")}</div>
        ${c.extras.length ? `<div class="bk-extras"><p class="bk-extras__h">Også i samlingen din</p><div class="bk-set bk-set--extras">${c.extras.map((a) => `<button class="bk-slot is-own" type="button" data-uri="${esc(a.uri)}" aria-label="${esc(a.title)}: ${esc(kindLabel(a) ?? "plate")} på veggen din">
            <span class="bk-slot__art">${art(a.cover, a.title)}</span>
            <span class="bk-slot__t">${kindChip(a)}${esc(a.title)}</span></button>`).join("")}</div></div>` : ""}
        <div class="bk-detail__btns">
          ${c.full ? "" : `<button class="bk-findmore" type="button" data-find-more>${I.shop}<span>Finn flere i butikken</span><kbd>F</kbd></button>`}
        </div>
      </div>
      <button class="vg-sheet__x" type="button" data-close-detail aria-label="Lukk">${I.x}</button>
    </div></div>`);
  root.append(detail);
  void paintCard(detail.querySelector(".bk-detail__card")!, c);
  void tint((c.mine[0] ?? c.set[0])?.cover ?? null, c.artist).then((t) => detail?.style.setProperty("--glow", t.glow));
  for (const x of $$("[data-close-detail]", detail)) x.onclick = () => closeDetail();
  detail.querySelector<HTMLElement>("[data-find-more]")?.addEventListener("click", () => findMore(artist));
  for (const s of $$(".bk-slot", detail)) s.onclick = () => slot(artist, s.dataset.uri!);
  (detail.querySelector<HTMLElement>(".bk-slot:not(.is-own)") ?? detail.querySelector<HTMLElement>(".bk-slot"))?.focus({ preventScroll: true });
}

/** A record in the set: hers opens its page on her wall; a missing one is found in the shop. */
function slot(artist: string, uri: string): void {
  const c = cardFor(artist); if (!c) return;
  const a = c.set.find((x) => x.uri === uri) ?? c.extras.find((x) => x.uri === uri); if (!a) return;
  if (a.owned) {
    const mine = ownedOn(host.wall(), a);
    closeDetail(false); show(null); host.backToWall(mine?.uri); if (mine) host.openRecord(mine.uri);
    return;
  }
  openShop({ artist, albums: c.set, uri });
}
function findMore(artist: string): void {
  const c = cardFor(artist); if (!c) return;
  openShop({ artist, albums: c.set });
}

function closeDetail(sound = true): void {
  if (!detail) return;
  const a = detail.querySelector<HTMLElement>(".bk-card")?.dataset.artist;
  detail.remove(); detail = null;
  if (sound) S.pop(false);
  if (view === "cards" && a) binderEl().querySelector<HTMLElement>(`.bk-pocket[data-artist="${CSS.escape(a)}"]`)?.focus({ preventScroll: true });
}

function goHome(): void {
  // Leaving is allowed while a take waits on the server (carryHome then hangs it without the
  // flight); during the flight itself she is already on her way home.
  if (busy && view !== "shop") return;
  closeDetail(false);
  if (view) S.pop(false);
  show(null);
  host.backToWall();
}

// ── keys ──────────────────────────────────────────────────────────────
type Dir = "left" | "right" | "up" | "down";
const DIRS: Record<string, Dir> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
function nearest(list: HTMLElement[], from: HTMLElement | null, dir: Dir): HTMLElement | null {
  if (!from || !list.includes(from)) return list[0] ?? null;
  const r = from.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best: HTMLElement | null = null, bestD = Infinity;
  for (const el of list) {
    if (el === from) continue;
    const q = el.getBoundingClientRect(); const dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
    const ok = dir === "right" ? dx > 8 && Math.abs(dy) < r.height / 2 : dir === "left" ? dx < -8 && Math.abs(dy) < r.height / 2 : dir === "down" ? dy > 8 : dy < -8;
    if (!ok) continue;
    const dist = dir === "left" || dir === "right" ? Math.abs(dx) : Math.abs(dy) * 3 + Math.abs(dx);
    if (dist < bestD) { bestD = dist; best = el; }
  }
  return best;
}

/** Every key while the shop or the binder is up. */
export function shopKey(e: KeyboardEvent): void {
  S.wake();
  const k = e.key, lk = k.toLowerCase();
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (busy) {
    // Only the way out works while a take waits; every other key could start a second one.
    e.preventDefault();
    if (k === "Escape" || lk === "h" || k === "Backspace") goHome();
    return;
  }
  if (k === "+" || k === "=" || k === "AudioVolumeUp") { e.preventDefault(); host.volume(1); return; }
  if (k === "-" || k === "_" || k === "AudioVolumeDown") { e.preventDefault(); host.volume(-1); return; }

  if (detail) {
    if (k === "Escape" || k === "Backspace") { e.preventDefault(); closeDetail(); return; }
    const artist = detail.querySelector<HTMLElement>(".bk-card")!.dataset.artist!;
    if (lk === "f") { e.preventDefault(); if (!cardFor(artist)?.full) findMore(artist); return; }
    if (lk === "b") { e.preventDefault(); findMore(artist); return; }
    const d = DIRS[k];
    if (d) { e.preventDefault(); const n = nearest($$(".bk-slot, .bk-detail__btns button", detail), document.activeElement as HTMLElement, d); if (n) { n.focus({ preventScroll: true }); S.flick(); } return; }
    return;
  }

  if (view === "shop") {
    if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); setIndex(idx() + (k === "ArrowRight" ? 1 : -1)); return; }
    if (k === "ArrowUp" || k === "ArrowDown") { e.preventDefault(); setCrate(ci + (k === "ArrowDown" ? 1 : -1)); return; }
    if (k === "Enter" || lk === "f") {
      e.preventDefault();
      // The other buttons answer Enter as buttons do; the sleeve and "Ta med hjem" hold.
      const on = document.activeElement as HTMLElement | null;
      if (k === "Enter" && on?.matches(".bk-btn, .bk-tab")) { on.click(); return; }
      if (!e.repeat) holdStart(k === "Enter" ? "enter" : "f");
      return;
    }
    if (lk === "p") { e.preventDefault(); playNow(); return; }
    if (lk === "a") { e.preventDefault(); void moreOf(); return; }
    if (lk === "k") { e.preventDefault(); openCards(); return; }
    if (k === "Escape" || lk === "h" || lk === "b" || k === "Backspace") { e.preventDefault(); goHome(); return; }
    if (k === "Tab") { e.preventDefault(); const bs = $$(".bk-actions button:not([hidden]), .bk-shop__end button", shopEl()); const i = bs.indexOf(document.activeElement as HTMLElement); bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length]?.focus(); return; }
    return;
  }

  if (view === "cards") {
    if (k === "Escape" || lk === "h" || lk === "k" || k === "Backspace") { e.preventDefault(); goHome(); return; }
    if (lk === "b") { e.preventDefault(); openShop(); return; }
    if (k === "PageDown") { e.preventDefault(); flip(1); return; }
    if (k === "PageUp") { e.preventDefault(); flip(-1); return; }
    const d = DIRS[k];
    if (d) {
      e.preventDefault();
      const list = $$(".bk-pocket[data-artist], .bk-binder [data-bk-go]", binderEl());
      const cur = document.activeElement as HTMLElement | null;
      const pockets = $$(".bk-pocket[data-artist]", binderEl());
      const at = cur ? pockets.indexOf(cur) : -1;
      if (at >= 0 && (d === "left" || d === "right")) {
        // The column on the spread: three on the left page (0..2), three on the right (3..5).
        const all = $$(".bk-pocket", binderEl());
        const col = all.indexOf(cur!) % 3 + (all.indexOf(cur!) >= CARDS_PER_PAGE ? 3 : 0);
        const sp = binderSpread(cardList().length, spread);
        const lastOnSpread = at === pockets.length - 1;
        const turn = binderTurn(lastOnSpread && d === "right" ? 5 : col, d, sp.spread, sp.spreads);
        if (turn !== null && (d === "left" ? col === 0 : col === 5 || lastOnSpread)) { flip(turn - sp.spread); return; }
      }
      const n = nearest(list, cur, d);
      if (n) { n.focus({ preventScroll: true }); S.flick(); } else S.nope();
      return;
    }
    return;
  }
}

function shopKeyUp(e: KeyboardEvent): void {
  const lk = e.key.toLowerCase();
  if (!hold) return;
  if ((lk === "f" && hold.via === "f") || (e.key === "Enter" && hold.via === "enter")) { e.preventDefault(); holdEnd(); }
}

export const shopBusy = () => busy;
