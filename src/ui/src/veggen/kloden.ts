/**
 * Verden rundt with every country (a parent turns it on: "kloden" in store/newGames.ts): a globe to walk
 * about on. verden.ts keeps the music room as it is and opens it as one of four parts:
 *
 *   Se deg om      the globe by day and night; the country she chose, with its clock, how far it is from
 *                  home, how big it is beside Norway, and what is worth knowing
 *   Platene        the music room (verden.ts), for the countries that have a chart list
 *   Spill          the games: Finn landet, Landgåta, Naboveien and Hør landet (klodenFinn.ts)
 *   Passet         her stamps (klodenPass.ts)
 *   Norge          the counties and the places on a map of their own, and Finn fylket (norge/norgeRom.ts); a switch of its own
 *
 * Loaded only when it is on. Keys: ← → ↑ ↓ the next country that way · + and − nearer and farther · F the
 * plane from Oslo · Enter the country's records · Tab from the globe to the buttons and on · 1–5 the parts ·
 * Esc one step back. What can be pressed is a box; what can only be read is not.
 *
 * Music is said nothing about where a country has no list, and the page asks for none: the records are
 * those /api/world sent (verdenData.ts, roomCountries).
 */
import type { Found, Practice, SpillRound, Stamps } from "./api.ts";
import * as api from "./api.ts";
import type { Standing } from "../../../store/stars.ts";
import * as S from "./butikkSound.ts";
import { digitalClock } from "./spill/digital.ts";
import { HOME_CC, PLACES, countryName, worldFrom, type RoomCountry } from "./verdenData.ts";
import { AREAS, LAND, type Land } from "./verdenLand.ts";
import { Klode, OSLO } from "./klodeGlobe.ts";
import { EARTH_KM, MAX_ZOOM, kmBetween, nearer, nextThatWay, sunAt, sunOver, zoomFor, type Dir, type LonLat } from "./klodeGeo.ts";
import { NORWAY_KM, capital, digits, esc, kmText, kmWords, lightWords, list, peopleWords, round, sizeWords, stampDay, timeThere } from "./klodeOrd.ts";
import { alone, beside } from "./klodeArt.ts";
import { flagUrl } from "./klodenFlagg.ts";
import { Finn } from "./klodenFinn.ts";
import { nokSanger, type Sang } from "./horLandet.ts";
import { Pass } from "./klodenPass.ts";
import { Norge } from "./norge/norgeRom.ts";
import { UTSNITT } from "./norge/norgeKart.ts";
import { påJorda } from "./norge/norgeGeo.ts";

export type Part = "se" | "plater" | "finn" | "pass" | "norge";
/** What the way back says (logic.ts, wayBack): the globe itself, another part of the room, a round of a game, or the levels beside the map of Norway. */
export type KlodenPlace = "globe" | "part" | "round" | "kart";

export interface KlodenHost {
  /** The room laid out at 1707 × 960 (verden.ts). */
  stage: HTMLElement;
  /** A country's records this week, if /api/world has any for it. */
  music(cc: string): RoomCountry | null;
  hasMusic(): boolean;
  /** The music room: at a country's records, or as it was left. */
  openMusic(cc: string | null): void;
  closeMusic(): void;
  /** The light back in the music room, as she left it. */
  focusMusic(): void;
  /** Back to her wall. */
  leave(): void;
  practice(): Practice;
  report(r: SpillRound, now: Standing): void;
  left(r: { game: string; subject: string; level: number; seconds: number }): void;
  /** The games sleep at night: what to say then, or null. */
  asleep(): string | null;
  /** «Norge» is on. */
  norgeOn(): boolean;
  /** «Hør landet» is on. */
  hearOn(): boolean;
  /** Its song on her speaker. False: no sound came of it. */
  hear(x: Sang): Promise<boolean>;
  /** Where each record on her wall was found. */
  found(): Record<string, Found>;
  nearest(d: Dir, scope: ParentNode, from: HTMLElement): HTMLElement | null;
}

/** What a part of the room can use (klodenFinn.ts, klodenPass.ts). */
export interface Room {
  globe: Klode;
  panel: HTMLElement;
  host: KlodenHost;
  land(key: string): Land | null;
  byCc(cc: string): Land | null;
  stamps(): Stamps;
  /** The songs of «Hør landet»; none when it is off, or when there are too few for a round. */
  songs(): readonly Sang[];
  /** True when it is a new one. */
  stamp(key: string, found: boolean): boolean;
  /** Turn to a country, near enough to see it. */
  turnTo(key: string, ms?: number): void;
  /** The light on the globe itself. */
  focusGlobe(): void;
  hints(html: string): void;
  zoomButtons(): void;
  goTo(part: Part): void;
  /** To the globe, at this country. */
  visit(key: string): void;
  /** The next country that way: from this one, or from the middle when she has turned away from it. */
  /** `only`: among these, and null when none of them lies that way. */
  thatWay(from: string | null, d: Dir, only?: ReadonlySet<string>): string | null;
}

const SIZE = 760, LAST = "veggen.kloden";
/** A country is visited, and stamped, when she has stayed at it this long: not each she passes with the arrows. */
const VISIT_MS = 2000;

const BY = new Map<string, Land>([...LAND, ...AREAS.map((a) => a.land)].map((l) => [l.id, l]));
const CC = new Map(LAND.filter((l) => l.cc).map((l) => [l.cc!, l]));
const HOME = CC.get(HOME_CC)!;

let host: KlodenHost, box: HTMLElement, panel: HTMLElement, bar: HTMLElement, hint: HTMLElement;
let globe: Klode, finn: Finn, pass: Pass, norge: Norge, room: Room;
let open = false, part: Part = "se", chosen = HOME.id;
let mine: Stamps = {}, songs: readonly Sang[] = [], visit = 0, minute = 0;

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => box.querySelector<T>(sel);

export function mountKloden(h: KlodenHost): void {
  if (box) return;
  host = h;
  h.stage.insertAdjacentHTML("beforeend", `<nav class="kl-parts" data-kl-parts aria-label="Deler av rommet" hidden></nav>
    <div class="kl" data-kl hidden>
      <div class="kl-glow" aria-hidden="true"></div>
      <div class="kl-globe"><div class="vd-shine" aria-hidden="true"></div></div>
      <div class="kl-zoom" data-kl-zoombox></div>
      <div class="no-kart" data-no-kart></div>
      <section class="kl-panel" data-kl-panel aria-live="polite"></section>
    </div>`);
  box = h.stage.querySelector("[data-kl]")!; bar = h.stage.querySelector("[data-kl-parts]")!; hint = h.stage.querySelector("[data-vd-keys]")!;
  panel = $("[data-kl-panel]")!;
  globe = new Klode(SIZE);
  globe.lights = LAND.flatMap((l) => (l.capitalAt ? [l.capitalAt] : []));
  $(".kl-globe")!.prepend(globe.canvas);
  globe.canvas.setAttribute("aria-label", "Kloden");
  room = {
    globe, panel, host, land: (k) => BY.get(k) ?? null, byCc: (cc) => CC.get(cc) ?? null, stamps: () => mine, songs: () => songs, stamp: addStamp, turnTo, focusGlobe, zoomButtons,
    hints: (html) => { hint.innerHTML = html; }, goTo: (p) => show(p), visit: (key) => { chosen = key; show("se"); }, thatWay,
  };
  finn = new Finn(room); pass = new Pass(room); norge = new Norge(room, $("[data-no-kart]")!);
  globe.onTap = (hit, at) => {
    if (part === "finn") return finn.tap(hit, at);
    if (!hit) return;
    if (part === "pass") { const key = hit === "zoom" ? at && globe.under(at) : hit.hit; if (key && mine[key]) pass.stand(key); else if (key) room.visit(key); return; }
    // It answers at once with the one under her finger. Tapped once more, or where there is only sea between small islands, it comes nearer: then the next tap can say which.
    const under = hit === "zoom" ? at && globe.under(at) : hit.hit;
    if (under && under !== chosen) choose(under);
    else if (at && globe.zoomTo < MAX_ZOOM - 0.1) { S.flick(); globe.flyTo(at, nearer(globe.zoom), 700, zoomButtons); zoomButtons(); }
  };
  globe.onSettle = () => { if (part === "se" && globe.zoom < 1.5) { const n = globe.under(globe.middle) ?? nearby(); if (n) choose(n); } zoomButtons(); };
  globe.onHand = () => { clearTimeout(visit); zoomButtons(); if (part === "finn") finn.byHand(); };
  globe.onNear = () => { landRundt(); if (open && part === "se") paintSize(); };
  globe.onTrip = (k) => { const el = $("[data-kl-km]"), l = BY.get(chosen); if (el && l?.capitalAt) el.textContent = k >= 1 ? kmText(kmBetween(OSLO, l.capitalAt)) : kmText(Math.max(1000, kmBetween(OSLO, l.capitalAt)) * k); };
  h.stage.addEventListener("click", onClick);
}

/** Her stamps from the server, and whatever waited goes there. "off": a parent has turned the countries off. */
export async function refreshKloden(): Promise<boolean> {
  const got = await api.stamps();
  if (got === "off") return false;
  if (got) mine = { ...mine, ...got };
  // Not while she is in the room: a round is dealt from the songs she had when it began.
  if (!open) void refreshSongs();
  return true;
}
/** The songs, and once more in a minute when the server has not found them all yet. */
async function refreshSongs(again = true): Promise<void> {
  const list = host.hearOn() ? await api.heardSongs() : [];
  if (open || !list) return;
  songs = nokSanger(list) ? list : [];
  if (again && host.hearOn() && !songs.length) setTimeout(() => void refreshSongs(false), 60_000);
}
function addStamp(key: string, found: boolean): boolean {
  const had = mine[key], isNew = !had || (found && !had.found);
  if (!isNew) return false;
  const at = Date.now(), iso = new Date(at).toISOString();
  mine = { ...mine, [key]: { seen: had?.seen ?? iso, ...(found ? { found: iso } : had?.found ? { found: had.found } : {}) } };
  void api.stamps([{ id: key, found, at }]).then((got) => { if (got && got !== "off") mine = { ...mine, ...got }; });
  return true;
}

export function openKloden(): void {
  open = true;
  try { const v = localStorage.getItem(LAST); if (v && BY.has(v)) chosen = v; } catch { /* private window: she starts at home */ }
  bar.hidden = false;
  show("se", true);
  minute = window.setInterval(tick, 1000);
}
export function closeKloden(): void {
  if (!open) return;
  if (part === "finn") finn.leave(); else if (part === "norge") norge.leave();
  open = false;
  clearInterval(minute); clearTimeout(visit);
  globe.stop();
  bar.hidden = box.hidden = true;
  delete host.stage.dataset.part;
}
/** Something lies over the room (a record's page), or no longer does. */
export function pauseKloden(): void { globe?.stop(); }
export function resumeKloden(): void { if (open && part !== "plater") { if (part !== "norge" || !box.hasAttribute("data-framme")) globe.start(); focusHere(); } }

export const partNow = (): Part => part;
export const klodenPlace = (): KlodenPlace => (part === "se" ? "globe" : part === "norge" ? norge.place : part === "finn" && finn.playing ? "round" : "part");

const PARTS: readonly { id: Part; name: string }[] = [{ id: "se", name: "Se deg om" }, { id: "plater", name: "Platene" }, { id: "finn", name: "Spill" }, { id: "pass", name: "Passet" }, { id: "norge", name: "Norge" }];
const partsNow = () => PARTS.filter((p) => (p.id !== "plater" || host.hasMusic()) && (p.id !== "norge" || host.norgeOn()));
/** The parts anew: the music may have come, or gone. */
export function paintParts(): void {
  if (!open) return;
  const had = bar.contains(document.activeElement);
  bar.innerHTML = partsNow().map((p, i) => `<button type="button" class="kl-part" data-kl-part="${p.id}" tabindex="-1"${p.id === part ? ` aria-current="page"` : ""}><span>${p.name}</span><kbd>${i + 1}</kbd></button>`).join("");
  if (had) bar.querySelector<HTMLElement>("[aria-current]")?.focus();
}

/** One part of the room. `music`: which country's records the music room opens at. */
function show(to: Part, first = false, music: string | null = null): void {
  if (part === "finn" && to !== "finn") finn.leave();
  if (part === "norge") norge.leave();
  delete box.dataset.framme;
  const was = part;
  part = to;
  host.stage.dataset.part = to;
  const stay = bar.contains(document.activeElement);
  paintParts();
  clearTimeout(visit);
  if (!first) S.knock();
  if (was === "plater" && to !== "plater") host.closeMusic();
  box.hidden = to === "plater";
  box.dataset.part = to;
  if (to === "plater") { globe.stop(); host.openMusic(music); return; }
  globe.rest();
  globe.show({ chosen: null, line: null, route: [], arrow: null, marks: [], glow: new Set(), sun: null });
  globe.start();
  if (to === "se") { if (first) globe.setLook(at(chosen), 1); choose(chosen, false); }
  else if (to === "finn") finn.enter();
  else if (to === "norge") tilNorge();
  else pass.enter();
  zoomButtons();
  if (stay) bar.querySelector<HTMLElement>("[aria-current]")?.focus(); else focusHere();
}
/** The globe flies there, and the map takes over: the same land, as near, seen from the same place. */
function tilNorge(): void {
  landRundt(); norge.enter();
  const u = UTSNITT.hele;
  // The middle of the globe is a little above and beside the middle of the map (kloden.css).
  globe.flyTo(påJorda([u.x, u.y - 26 / u.k]), Math.min(MAX_ZOOM, (u.k * EARTH_KM) / globe.radius), 1300, () => { box.dataset.framme = ""; globe.stop(); if (document.activeElement === globe.canvas || document.activeElement === document.body) norge.focus(); });
}
function landRundt(): void { norge?.kart.rundt((id) => globe.outline(id)); }

function focusHere(): void {
  if (part === "norge") norge.focus(); else if (part === "se") focusGlobe(); else if (part === "finn") finn.focus(); else if (part === "pass") pass.focus(); else host.focusMusic();
}
function focusGlobe(): void { globe.canvas.focus({ preventScroll: true }); }

// ── Se deg om ────────────────────────────────────────────────────────
/** Where to look: the forty have their place from the music room; the others their own middle. */
function at(key: string): LonLat {
  const l = BY.get(key), p = l?.cc ? PLACES[l.cc] : undefined;
  return p?.id === key ? p.at : globe.shape(key)?.at ?? l?.capitalAt ?? OSLO;
}
function turnTo(key: string, ms = 1200): void {
  const s = globe.shape(key);
  globe.flyTo(at(key), zoomFor(s?.span ?? 0.02, globe.radius, globe.zoom), ms, zoomButtons);
  zoomButtons();
}
/** The countries on her wall's own story: those she took a record home from, in this room (store/found.ts). What a record's country *is* nobody has told us, so nothing here says it. */
function takenHome(): Map<string, number> {
  const n = new Map<string, number>(), from = new Map(Object.entries(PLACES).map(([cc, p]) => [worldFrom(countryName(cc)), p.id]));
  for (const f of Object.values(host.found())) { const id = f.from ? from.get(f.from) : undefined; if (id) n.set(id, (n.get(id) ?? 0) + 1); }
  return n;
}
/** The nearest country to the middle, not farther than she would call the middle. */
function nearby(): string | null {
  let best: string | null = null, d = 1700;
  for (const s of globe.shapes) { const km = kmBetween(s.at, globe.middle); if (km < d) { d = km; best = s.key; } }
  return best;
}

function choose(key: string, sound = true): void {
  const l = BY.get(key);
  if (!l) return;
  chosen = key;
  try { localStorage.setItem(LAST, key); } catch { /* private window */ }
  const from = l.capitalAt && key !== HOME.id ? l.capitalAt : null;
  globe.show({ chosen: { key, at: l.capitalAt ?? globe.shape(key)?.at, flag: flagUrl(l.cc) || undefined }, line: from, glow: new Set(takenHome().keys()), sun: sunAt(new Date()), marks: [], arrow: null });
  turnTo(key);
  if (sound) S.flick();
  paintLand(l);
  clearTimeout(visit);
  if (!mine[key]) visit = window.setTimeout(() => { if (open && part === "se" && chosen === key && addStamp(key, false)) { paintSeal(true); S.turn(); } }, VISIT_MS);
}

const isLand = (l: Land) => !l.area_note;
function paintLand(l: Land): void {
  const music = l.cc ? host.music(l.cc) : null, home = l.id === HOME.id, taken = takenHome().get(l.id) ?? 0, url = flagUrl(l.cc);
  const where = l.id === "010" ? "" : isLand(l) ? `Et land i ${l.continent}.` : `I ${l.continent}.`;
  const km = l.capitalAt && !home ? kmBetween(OSLO, l.capitalAt) : null, far = km === null ? null : kmWords(km);
  const says: string[] = [];
  if (l.people) says.push(`<p class="kl-say"><b>${round(l.people.n)}</b><span>bor her. ${home ? "" : `${capital(peopleWords(l.people.n, HOME.people!.n))}. `}<small>Tall fra ${l.people.year}</small></span></p>`);
  if (l.languages.length) says.push(`<p class="kl-say"><b>${esc(capital(list(l.languages)))}</b><span>${l.languages.length > 1 ? "er språkene her" : "er språket her"}</span></p>`);
  if (l.currency) says.push(`<p class="kl-say"><b>${esc(capital(l.currency))}</b><span>er pengene her</span></p>`);
  panel.innerHTML = `
    <header class="kl-head${url ? "" : " is-bare"}">${url ? `<img class="kl-head__flag" src="${esc(url)}" alt="">` : ""}
      <div><h2 style="--n:${l.name.length}">${esc(l.name)}</h2><p>${where}${l.capital ? ` Hovedstaden heter <b>${esc(l.capital)}</b>.` : ""}</p></div><span data-kl-seal></span></header>
    ${l.area_note ? `<p class="kl-note">${esc(l.area_note)}</p>` : ""}
    <div class="kl-two">
      <div class="kl-clock" data-kl-clock></div>
      ${far ? `<div class="kl-far"><b data-kl-km>${kmText(km!)}</b><span>fra Oslo til ${esc(l.capital ?? l.name)}. Det er ${far.plane}${far.norways ? `, og ${far.norways}` : ""}.</span></div>` : ""}
    </div>
    <div class="kl-two kl-two--b"><figure class="kl-size" data-kl-size></figure><div class="kl-says">${says.join("")}</div></div>
    ${l.fact ? `<p class="kl-fact"><i aria-hidden="true"></i>${esc(l.fact)}</p>` : ""}
    <div class="kl-do">
      ${music ? `<button type="button" class="kl-door" data-kl-nav data-kl-do="music" tabindex="-1"><span class="kl-door__art">${music.albums.slice(0, 4).map((a) => (a.cover ? `<img src="${esc(a.cover.sm)}" alt="" draggable="false">` : "")).join("")}</span>
        <span class="kl-door__txt"><b>Se platene</b><small>${taken ? `Du har tatt med ${taken === 1 ? "én plate" : `${taken} plater`} hjem herfra` : "De ti som spilles mest denne uka"}</small></span><kbd>Enter</kbd></button>` : ""}
      ${far ? `<button type="button" class="kl-btn" data-kl-nav data-kl-do="fly" tabindex="-1">${PLANE}<span>Fly fra Oslo</span><kbd>F</kbd></button>` : ""}
      ${home && host.norgeOn() ? `<button type="button" class="kl-btn" data-kl-nav data-kl-do="norge" tabindex="-1"><span>Se Norge nær</span></button>` : ""}
    </div>`;
  panel.classList.remove("is-new"); void panel.offsetWidth; panel.classList.add("is-new");
  paintClock(); paintSize(); paintSeal(false);
  hint.innerHTML = `<span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> neste land</span><span><kbd>+</kbd><kbd>−</kbd> nærmere og lenger unna</span>`;
}
const PLANE = `<svg viewBox="-16 -16 32 32" aria-hidden="true"><path d="M15 0C15-2 12-2.600 9-2.600H4L-3-13H-6.500L-3.500-2.600H-9L-12-6.500H-14.500L-12.800 0L-14.500 6.500H-12L-9 2.600H-3.500L-6.500 13H-3L4 2.600H9C12 2.600 15 2 15 0Z"/></svg>`;

/** The clock there, as the clock on an oven or a train (spill/digital.ts), and the sun over it. */
function paintClock(): void {
  const el = $("[data-kl-clock]"), l = BY.get(chosen);
  if (!el || !l) return;
  const now = new Date(), t = l.zone ? timeThere(l.zone, now) : null;
  if (!t) { el.innerHTML = ""; el.hidden = true; return; }
  const p = l.capitalAt ?? globe.shape(l.id)?.at, sun = p ? sunOver(p, sunAt(now)) : null, light = sun ? lightWords(sun.height, sun.rising) : null;
  const html = `${digitalClock(t.time)}<p><b>${l.id === HOME.id ? "Klokka hos oss" : t.words}</b><span>${light ? `<i class="kl-sky kl-sky--${light.kind}" aria-hidden="true"></i>${l.id === HOME.id ? light.words.replace(" der", "") : light.words}.` : ""}${t.day ? ` ${t.day}.` : ""}</span></p>`;
  if (el.dataset.is === html) return;
  el.dataset.is = html; el.innerHTML = html;
}
function paintSize(): void {
  // The detailed outline is for the small ones: Canada's is 84 kB of drawing, and looks the same at this size.
  const el = $("[data-kl-size]"), l = BY.get(chosen), small = (globe.shape(chosen)?.span ?? 0) < 0.12, of = (k: string) => (small ? globe.outline(k) : globe.shape(k)), it = of(chosen), no = of(HOME.id);
  if (!el || !l || !it || !no) return;
  if (l.id === HOME.id) { el.innerHTML = `<div class="kl-size__pic">${alone(no, 360, 196)}</div><figcaption>Fra sør til nord er det ${digits(NORWAY_KM)} km i rett linje</figcaption>`; return; }
  if (!l.area) { el.innerHTML = ""; el.hidden = true; return; }
  const { svg, at: [a, b] } = beside(it, no, 360, 168);
  el.innerHTML = `<div class="kl-size__pic">${svg}${l.name.length > 16 ? "" : `<span style="left:${a + 4}px">${esc(l.name)}</span>`}<span style="left:${b + 4}px">Norge</span></div><figcaption>${capital(sizeWords(l.area, HOME.area!))}</figcaption>`;
}
/** The stamp in the corner of the page: she has been here, or found it. */
function paintSeal(fresh: boolean): void {
  const el = $("[data-kl-seal]"), s = mine[chosen];
  if (!el) return;
  el.className = s ? `kl-seal${s.found ? " is-found" : ""}${fresh ? " is-fresh" : ""}` : "";
  el.innerHTML = s ? `<b>${s.found ? "Funnet" : "Besøkt"}</b><small>${stampDay(s.found ?? s.seen)}</small>` : "";
}

function fly(): void {
  const l = BY.get(chosen);
  if (!l?.capitalAt || l.id === HOME.id) return;
  S.whoosh();
  const km = kmBetween(OSLO, l.capitalAt);
  globe.travel(l.capitalAt, 1500 + Math.min(3500, km * 0.4), () => { turnTo(chosen, 900); S.pop(); });
  zoomButtons();
}

let lastMinute = -1;
/** Each second a look at the clock; something is drawn only when the minute has changed, and the night moves every fourth. */
function tick(): void {
  if (document.hidden || part !== "se") return;
  const m = Math.floor(Date.now() / 60_000);
  if (m === lastMinute) return;
  lastMinute = m;
  paintClock();
  if (m % 4 === 0 && !globe.flying) globe.show({ sun: sunAt(new Date()) });
}

/** Nearer and farther: only the one that does something is there. */
function zoomButtons(): void {
  const el = $("[data-kl-zoombox]")!, z = globe.zoomTo, html = `<button type="button" class="kl-z" data-kl-zoom="in" tabindex="-1" aria-label="Nærmere"${z >= MAX_ZOOM - 0.1 ? " disabled" : ""}><i></i></button><button type="button" class="kl-z kl-z--out" data-kl-zoom="out" tabindex="-1" aria-label="Lenger unna"${z <= 1.02 ? " disabled" : ""}><i></i></button>`;
  if (el.dataset.is !== html) { el.dataset.is = html; el.innerHTML = html; }
}
function zoom(way: "in" | "out"): void {
  if (part === "norge") { norge.zoom(way); return; }
  const z = globe.zoomTo;
  if ((way === "in" && z >= MAX_ZOOM - 0.1) || (way === "out" && z <= 1.02)) { S.nope(); return; }
  S.flick();
  globe.zoomBy(way === "in" ? 1.9 : z < 2.2 ? 1 / z : 1 / 1.9, part === "se" && globe.sees(at(chosen)) ? at(chosen) : undefined);
  zoomButtons();
}

// ── her hands ────────────────────────────────────────────────────────
function onClick(e: MouseEvent): void {
  if (!open) return;
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-kl-part],[data-kl-do],[data-kl-zoom],[data-kl-go]");
  if (!t) return;
  S.wake();
  if (t.dataset.klPart) { const to = t.dataset.klPart as Part; if (to !== part || part === "finn" || part === "norge") show(to); focusHere(); return; }
  if (t.dataset.klZoom) { zoom(t.dataset.klZoom as "in" | "out"); focusGlobe(); return; }
  if (part === "finn") return finn.click(t);
  if (part === "pass") return pass.click(t);
  if (part === "norge") return norge.click(t);
  if (t.dataset.klDo === "norge") { show("norge"); focusHere(); return; }
  if (t.dataset.klDo === "music") return music();
  if (t.dataset.klDo === "fly") { fly(); focusGlobe(); }
}
function music(): void { const l = BY.get(chosen); if (l?.cc && host.music(l.cc)) show("plater", false, l.cc); }

const DIRS: Record<string, Dir> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
function thatWay(from: string | null, d: Dir, only?: ReadonlySet<string>): string | null {
  const here = from && globe.sees(at(from)) ? from : null, start = here ? at(here) : globe.middle;
  const places = globe.places.filter((s) => BY.has(s.key) && (!only || only.has(s.key))).map((s) => ({ key: s.key, at: at(s.key) }));
  return nextThatWay(start, d, places, here ?? "")?.key ?? null;
}

/** Tab: from the globe to what can be pressed beside it, on to the parts, and round. */
function tab(back: boolean): void {
  const now = document.activeElement as HTMLElement | null, stops: HTMLElement[] = [part === "norge" ? norge.kart.canvas : globe.canvas, ...Array.from(panel.querySelectorAll<HTMLElement>("[data-kl-nav]:not([disabled])")), ...(part === "norge" ? norge.nøkkel : []), bar.querySelector<HTMLElement>("[aria-current]")!];
  const i = now ? stops.indexOf(now) : -1;
  stops[(i + (back ? -1 : 1) + stops.length) % stops.length]!.focus();
}
/** True: the key was used. False: the music room has it (verden.ts). */
export function klodenKey(e: KeyboardEvent): boolean {
  if (!open) return false;
  const k = e.key, on = document.activeElement as HTMLElement | null, use = () => { e.preventDefault(); return true; };
  const nth = /^[1-5]$/.test(k) ? partsNow()[Number(k) - 1] : undefined;
  if (nth) { if (nth.id !== part) { S.wake(); show(nth.id); focusHere(); } return use(); }
  if (on && bar.contains(on)) {
    const all = Array.from(bar.querySelectorAll<HTMLElement>("[data-kl-part]")), i = all.indexOf(on), d = DIRS[k];
    if (d === "left" || d === "right") { const n = all[(i + (d === "right" ? 1 : -1) + all.length) % all.length]!; show(n.dataset.klPart as Part); bar.querySelector<HTMLElement>("[aria-current]")?.focus(); return use(); }
    if (d === "down" || k === "Enter" || (k === "Tab" && part === "plater")) { focusHere(); return use(); }
  }
  if (part === "plater") {
    if (k !== "Tab") return false;
    bar.querySelector<HTMLElement>("[aria-current]")?.focus();
    return use();
  }
  if (k === "Tab") { tab(e.shiftKey); return use(); }
  if (k === "+" || k === "=") { zoom("in"); return use(); }
  if (k === "-" || k === "_" || k === "−") { zoom("out"); return use(); }
  if (k === "Escape" || k === "Backspace") { e.preventDefault(); return back(), true; }
  if (/^v$/i.test(k) || (/^h$/i.test(k) && klodenPlace() !== "round")) { host.leave(); return use(); }
  if (part === "finn") return finn.key(e), true;
  if (part === "pass") return pass.key(e), true;
  if (part === "norge") return norge.key(e), true;
  if (/^f$/i.test(k)) { fly(); return use(); }
  const d = DIRS[k];
  if (d && on && panel.contains(on)) { const n = host.nearest(d, panel, on); if (n) n.focus(); else if (d === "left") focusGlobe(); return use(); }
  if (d) { const n = thatWay(chosen, d); if (n) choose(n); return use(); }
  if (k === "Enter") { if (e.repeat) return use(); if (on && panel.contains(on)) on.click(); else if (panel.querySelector(`[data-kl-do="music"]`)) music(); else fly(); return use(); }
  return true;
}
/** One step back: out of a round, then to the globe, then to her wall. */
function back(): void {
  if (part === "se") return host.leave();
  if ((part === "finn" && finn.back()) || (part === "norge" && norge.back())) return;
  S.pop(false);
  show("se");
  focusHere();
}
/** Esc in the music room, when she has come from the globe. */
export function backToGlobe(): void { S.pop(false); show("se"); focusHere(); }
