// Verden rundt (plan docs/plans/2026-12-12-verden-rundt.md): a room of its own beside
// Platebutikken, with a globe, where each country shows the records most played there this
// week. The look is the approved prototype's A ("Romferd"): a dark room with stars that stays
// dark, a big globe with flag pins, and on the right the country's flag and name, a large
// "Nr. 1 i <land>" and then numbers 2–10. Along the bottom, B's row of flag tickets: she knows
// the flags before she can read every name.
//
// Keys: ← → country (the flag strip and the globe follow) · Enter or ↓ goes in to the records ·
// ← → (and ↑ ↓) record · Enter opens the record's page with "Ta med hjem", the same page the shop
// uses · P plays it whole · Esc back to the globe, and from the globe home to her wall (so do H
// and V). The touchpad can click a flag, a country on the globe, or a record.
//
// The room opens on Norway the first time, then on the last country she visited (kept on her
// kiosk). A quiet two-note chime when the globe stops at a country. What she sees came through
// her gate on the server (world.ts); a country with fewer than ten records this week is simply
// not there. The device asks her nothing, and says nothing about what is new.
//
// GPU (kiosk 2): one canvas (verdenGlobe.ts), at most 30 frames a second; the stars are painted
// once into a picture; shine, rim and glow are static CSS; the room is laid out at 1707×960 and
// scaled as one to the screen.
import type { SearchAlbum, WallAlbum, Cover } from "./api.ts";
import * as api from "./api.ts";
import { ownedOn } from "./logic.ts";
import * as S from "./butikkSound.ts";
import { Globe } from "./verdenGlobe.ts";
import { parseLast, roomCountries, startIndex, stepCountry, stepRecord, worldFrom, type RoomCountry } from "./verdenData.ts";
import { roomHeight } from "./nowbar.ts";
import { TAP_PX } from "./globeSpin.ts";
import type { Dir } from "./klodeGeo.ts";
import type { KlodenHost, KlodenPlace } from "./kloden.ts";

export interface VerdenHost {
  /** Her wall as the page has it, pins a moment old included. */
  wall(): WallAlbum[];
  /** Enter on a record: its page with its songs and "Ta med hjem", over the room. */
  showRecord(a: SearchAlbum): void;
  /** P: the record plays whole, by the wall's own play path. */
  play(a: SearchAlbum): void;
  /** The real pin, through /api/pin with its from. true only when the server said yes. */
  pin(a: SearchAlbum, from: string): Promise<boolean>;
  /** After a yes: the record joins her wall. */
  hang(a: SearchAlbum, from: string): void;
  togglePause(): void;
  volume(by: 1 | -1): void;
  /** While the room is up, the wall and the dock are inert. */
  setInert(on: boolean): void;
  /** Back on her wall, where she was. */
  backToWall(): void;
  /** Every country, the game and the passport (kloden.ts): on when a parent has ticked it. The rest is what that needs. */
  kloden: Pick<KlodenHost, "practice" | "report" | "left" | "asleep" | "found" | "hear" | "hearOn" | "norgeOn"> & { on(): boolean; nearest(d: Dir, scope: ParentNode, from: HTMLElement): HTMLElement | null };
}

const W = 1707, H = 960, GLOBE = 600;
const LAST_KEY = "veggen.verden";

// Each flag's SVG (flag-icons, MIT), bundled: her kiosk's page has no internet.
const FLAG_FILES = import.meta.glob<string>(
  "../../../../node_modules/flag-icons/flags/4x3/{no,us,gb,dk,se,kr,jp,mx,br,is,es,fr,ng,de,za,fi,tr,in,ph,au,ca,nl,pl,pt,ie,ch,at,be,ua,cn,eg,ke,ma,nz,th,vn,cz,it,co,hu}.svg",
  { eager: true, query: "?url", import: "default" },
);
const FLAGS = new Map(Object.entries(FLAG_FILES).map(([path, url]) => [path.slice(-6, -4), url]));
const flag = (cc: string) => FLAGS.get(cc) ?? "";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const hueOf = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
/** A sleeve with no artwork is painted and titled, never a hole (Veggen's rule). */
const art = (cover: Cover | null, title: string, big = false) => cover
  ? `<img class="vg-img" src="${esc(big ? cover.lg : cover.sm)}" alt="" draggable="false">`
  : `<span class="vg-sleeve" style="--h:${hueOf(title)}"><span>${esc(title)}</span></span>`;
const rm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const I = {
  home: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 11h2.5v9a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1v-9h2.5Z"/></svg>`,
  check: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.6 16.2-4.2-4.2-1.4 1.4 5.6 5.6L21 7.6l-1.4-1.4z"/></svg>`,
};
/** The door's mark on her wall: a little globe. */
export const VERDEN_ICON = `<span class="vd-mark" aria-hidden="true"></span>`;

const KEYS_GLOBE = `<span><kbd>←</kbd><kbd>→</kbd> land</span><span><kbd>Enter</kbd> se platene</span>`;
const KEYS_IN = `<span><kbd>←</kbd><kbd>→</kbd> plate</span><span><kbd>Enter</kbd> vis sangene</span><span><kbd>P</kbd> spill</span>`;

// ── state ─────────────────────────────────────────────────────────────
let host: VerdenHost;
let root: HTMLElement;
let globe: Globe | null = null;
let countries: RoomCountry[] = [];
let open = false;
let zone: "globe" | "records" = "globe";
let ci = 0;
let ri = 0;
let busy = false;

/**
 * The globe with every country (kloden.ts), fetched the first time it is on and never before. Null: the
 * room is only the music, as it was made. When she is in it, `whole` is true and this room's own globe,
 * strip and records are the part called "Platene".
 */
let K: typeof import("./kloden.ts") | null = null;
let whole = false;
/** She came to the records from the globe: one step back is there again. */
let fromGlobe = false;
const inMusic = () => !whole || K!.partNow() === "plater";

export const verdenOpen = () => open;
/** Which part of it is up: what the way back says (logic.ts, wayBack). */
export const verdenPlace = (): "globe" | "records" | "list" | KlodenPlace | null =>
  !open ? null : !whole ? zone : !inMusic() ? K!.klodenPlace() : zone === "records" && !fromGlobe ? "list" : "part";
/** The room has countries to show: her wall draws the door only then (no door to an empty room). */
export const verdenReady = () => countries.length > 0 || !!K;
const country = () => countries[ci];
const records = () => country()?.albums ?? [];
const owned = (a: SearchAlbum) => a.pinned || !!ownedOn(host.wall(), a);

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

export function initVerden(h: VerdenHost, el: HTMLElement): void {
  host = h; root = el;
  root.innerHTML = `<section class="vd" id="vd-room" hidden aria-label="Verden rundt">
    <div class="vd-stars" aria-hidden="true"></div>
    <div class="vd-stage">
      <header class="vd-top">
        <i class="vg-way-room" aria-hidden="true"></i>
        <h1 class="vd-title">${VERDEN_ICON}Verden rundt</h1>
        <p class="vd-keys" data-vd-keys></p>
      </header>
      <div class="vd-glow" aria-hidden="true"></div>
      <div class="vd-globe" data-vd-globe><div class="vd-shine" aria-hidden="true"></div></div>
      <section class="vd-panel" data-vd-panel aria-live="polite"></section>
      <nav class="vd-strip" data-vd-strip aria-label="Land"></nav>
      <div class="vd-toast" data-vd-toast hidden></div>
    </div>
  </section>`;
  root.addEventListener("click", onClick);
  addEventListener("resize", () => { if (open) fit(); });
}

/** Ask the server for the room's countries again (every few minutes from her wall). */
export async function refreshWorld(): Promise<boolean> {
  const [got] = await Promise.all([api.world(), refreshLands()]);
  if (!got) return verdenReady(); // unreachable: keep what she has
  const was = country()?.cc;
  const next = roomCountries(got);
  if (open && busy) return verdenReady();
  countries = next;
  if (whole) K!.paintParts();
  if (open && inMusic()) {
    if (!countries.length) { if (whole) K!.backToGlobe(); else close(); return verdenReady(); }
    const i = was ? countries.findIndex((c) => c.cc === was) : -1;
    ci = i >= 0 ? i : Math.min(ci, countries.length - 1);
    ri = Math.min(ri, Math.max(0, records().length - 1));
    globe?.setCountries(countries);
    renderStrip(); renderPanel();
  }
  return verdenReady();
}

/** Every country, while a parent has it on: fetched, and her stamps with it. Not while she is in the room. */
async function refreshLands(): Promise<void> {
  if (!host.kloden.on()) { if (!open) K = null; return; }
  try {
    const mod = await import("./kloden.ts");
    mod.mountKloden({
      stage: $(".vd-stage"), ...host.kloden, music: (cc) => countries.find((c) => c.cc === cc) ?? null, hasMusic: () => countries.length > 0,
      leave: close, closeMusic: () => globe?.stop(), focusMusic: focusNow,
      openMusic(cc) {
        fromGlobe = !!cc;
        startMusic(cc);
        if (cc) enter(); else focusNow();
      },
    });
    const on = await mod.refreshKloden();
    if (!open) K = on ? mod : null;
  } catch { /* unreachable: the room as it was, and asked again in ten minutes */ }
}

export function openVerden(): void {
  if (!verdenReady() || open) return;
  const room = $("#vd-room");
  room.hidden = false;
  open = true;
  host.setInert(true);
  whole = !!K; fromGlobe = false;
  if (!whole) startMusic();
  else { if (!$(".vd-stars").style.backgroundImage) paintStars(); fit(); K!.openKloden(); }
  S.wake(); S.pop();
  if (!rm()) room.animate([{ opacity: 0, transform: "scale(1.03)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
  if (!whole) focusNow();
}

/** The music: its globe, its strip and its records. `cc`: at this country. */
function startMusic(cc: string | null = null): void {
  let last: string | null = null;
  try { last = parseLast(localStorage.getItem(LAST_KEY)); } catch { /* private window: Norway */ }
  ci = startIndex(countries, cc ?? last);
  zone = "globe"; ri = 0;
  if (!globe) {
    globe = new Globe(GLOBE, flag);
    $("[data-vd-globe]").prepend(globe.canvas);
    globe.onArrive = () => chime();
    globe.onSettle = (cc) => pick(countries.findIndex((c) => c.cc === cc));
    byHand(globe.canvas);
    paintStars();
  }
  globe.setCountries(countries);
  globe.jumpTo(country().cc);
  fit();
  renderStrip(); renderPanel(); keys();
  globe.start();
}

/** Out of the room, to her wall. `quiet`: no sound (the wall resting, or the binder or shop opening instead). */
export function closeVerden(quiet = false): void {
  if (!open) return;
  open = false;
  globe?.stop();
  if (whole) K!.closeKloden();
  whole = false;
  $("#vd-room").hidden = true;
  host.setInert(false);
  if (!quiet) S.pop(false);
  host.backToWall();
}
const close = () => closeVerden();

/** A record's page is over the room: the globe stops drawing until it closes (focusVerden). */
export function pauseVerden(): void { globe?.stop(); if (whole) K!.pauseKloden(); }

/** The room laid out at 1707×960, scaled as one to the screen. */
function fit(): void {
  const z = Math.min(innerWidth / W, roomHeight() / H);
  const st = $(".vd-stage");
  st.style.setProperty("--vz", String(z));
  st.style.left = `${(innerWidth - W * z) / 2}px`;
  st.style.top = `${(roomHeight() - H * z) / 2}px`;
}

/** The stars, painted once into a picture: no second canvas on the page. */
function paintStars(): void {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 420; k++) {
    x.globalAlpha = 0.3 + rnd() * 0.7;
    x.fillStyle = rnd() < 0.15 ? "#ffe6b0" : "#fff";
    x.beginPath(); x.arc(rnd() * W, rnd() * H, rnd() ** 3 * 1.8 + 0.3, 0, 7); x.fill();
  }
  $(".vd-stars").style.backgroundImage = `url(${c.toDataURL("image/png")})`;
}

// ── drawing ───────────────────────────────────────────────────────────
function keys(): void {
  $("[data-vd-keys]").innerHTML = zone === "globe" ? KEYS_GLOBE : KEYS_IN;
  $("#vd-room").classList.toggle("is-in", zone === "records");
}

function renderStrip(): void {
  const strip = $("[data-vd-strip]");
  strip.innerHTML = countries.map((c, k) => `<button type="button" class="vd-pass${k === ci ? " is-on" : ""}" data-vd-pick="${k}" tabindex="-1">
    <img src="${esc(flag(c.cc))}" alt="" draggable="false"><span>${esc(c.name)}</span></button>`).join("");
  centreStrip(true);
}

function centreStrip(instant = false): void {
  const strip = $("[data-vd-strip]");
  strip.querySelectorAll<HTMLElement>(".vd-pass").forEach((el, k) => el.classList.toggle("is-on", k === ci));
  const on = strip.children[ci] as HTMLElement | undefined;
  if (!on) return;
  strip.scrollTo({ left: on.offsetLeft - strip.clientWidth / 2 + on.offsetWidth / 2, behavior: instant || rm() ? "auto" : "smooth" });
}

function renderPanel(): void {
  const c = country();
  if (!c) return;
  const [first, ...rest] = c.albums;
  const on = (k: number) => (zone === "records" && ri === k ? " is-on" : "");
  const mine = (a: SearchAlbum) => (owned(a) ? `<span class="vd-mine">${I.check}<span>På veggen</span></span>` : "");
  $("[data-vd-panel]").innerHTML = `
    <div class="vd-head" data-cc="${esc(c.cc)}"><img class="vd-head__flag" src="${esc(flag(c.cc))}" alt=""><div><h2>${esc(c.name)}</h2><p>Mest spilt denne uka</p></div></div>
    ${first ? `<button class="vd-one${on(0)}" type="button" data-vd-rec="0" tabindex="-1">
      <span class="vd-one__art">${art(first.cover, first.title, true)}<span class="vd-one__no">1</span></span>
      <span class="vd-one__txt"><small>Nr. 1 i ${esc(c.name)}</small><b>${esc(first.title)}</b><span>${esc(first.artist)}</span>${mine(first)}</span></button>` : ""}
    <ol class="vd-list">${rest.map((a, k) => `<li><button type="button" data-vd-rec="${k + 1}" class="${on(k + 1).trim()}" tabindex="-1">
      <span class="vd-list__n">${k + 2}</span><span class="vd-list__art">${art(a.cover, a.title)}</span>
      <span class="vd-list__txt"><b>${esc(a.title)}</b><small>${esc(a.artist)}</small></span>${owned(a) ? `<span class="vd-list__mine" aria-label="På veggen">${I.check}</span>` : ""}</button></li>`).join("")}</ol>`;
}

function focusNow(): void {
  const el = zone === "records"
    ? root.querySelector<HTMLElement>(`[data-vd-rec="${ri}"]`)
    : root.querySelector<HTMLElement>(`[data-vd-pick="${ci}"]`);
  el?.focus({ preventScroll: true });
}

// ── moving ────────────────────────────────────────────────────────────
function pick(i: number): void {
  if (!countries.length) return;
  ci = stepCountry(i, 0, countries.length);
  zone = "globe"; ri = 0;
  globe?.flyTo(country().cc);
  try { localStorage.setItem(LAST_KEY, country().cc); } catch { /* private window: she starts on Norway */ }
  S.flick();
  centreStrip(); renderPanel(); keys(); focusNow();
}

function enter(): void {
  if (!records().length) return;
  zone = "records"; ri = 0;
  S.knock();
  renderPanel(); keys(); focusNow();
}

function toGlobe(): void {
  zone = "globe";
  S.pop(false);
  renderPanel(); keys(); focusNow();
}

function moveRecord(d: number): void {
  const n = stepRecord(ri, d, records().length);
  if (n === ri) { S.nope(); return; }
  ri = n;
  S.flick();
  renderPanel(); focusNow();
}

function showRecord(): void {
  const a = records()[ri];
  if (!a) return;
  S.pop();
  host.showRecord(a);
}

function playNow(): void {
  const a = records()[ri];
  if (!a) return;
  S.pop();
  host.play(a);
  toast(`Spiller ${esc(a.title)}`);
}

/**
 * "Ta med hjem" on the record's page over the room: the real pin, and only on the server's yes
 * does it hang on her wall. She stays in the room, with the record marked as hers.
 */
export async function takeHomeFromVerden(uri: string): Promise<void> {
  const c = country();
  const a = c?.albums.find((x) => x.uri === uri);
  if (!open || busy || !a) return;
  if (owned(a)) { S.nope(); toast("Den henger allerede på veggen din"); return; }
  busy = true;
  const from = worldFrom(c.name);
  const ok = await host.pin(a, from);
  busy = false;
  if (!ok) { S.nope(); toast("Den kan ikke tas med hjem akkurat nå"); return; }
  a.pinned = true;
  host.hang(a, from);
  S.land(); S.sparkle(9);
  renderPanel(); focusNow();
  toast(`${esc(a.title)} henger på veggen din nå`);
}

/** Back from the record's page: the room as she left it. */
export function focusVerden(): void {
  if (open && !inMusic()) K!.resumeKloden();
  else if (open) { globe?.start(); renderPanel(); focusNow(); }
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
function toast(html: string): void {
  const t = $("[data-vd-toast]");
  t.innerHTML = html;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

// ── the chime: two quiet notes when the globe stops at a country ─────
let audio: AudioContext | null = null;
function chime(): void {
  if (!open) return;
  try {
    audio ??= new AudioContext({ latencyHint: "interactive" });
    if (audio.state !== "running") return; // only after she pressed something; never a sound she did not ask for
    const t = audio.currentTime;
    [784, 1175].forEach((f, k) => {
      const o = audio!.createOscillator(), g = audio!.createGain();
      o.type = "sine"; o.frequency.value = f;
      const at = t + k * 0.09;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.06, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
      o.connect(g).connect(audio!.destination);
      o.start(at); o.stop(at + 0.7);
    });
  } catch { /* no sound: the globe still turns */ }
}
function wakeChime(): void {
  try { audio ??= new AudioContext({ latencyHint: "interactive" }); if (audio.state === "suspended") void audio.resume(); } catch { /* no sound */ }
}

// ── input ─────────────────────────────────────────────────────────────
/** The pointer that holds the globe, and whether it has moved far enough to be more than a tap. */
let held: { id: number; x: number; y: number; far: number; caught: boolean } | null = null, spun = false, wheelIdle = 0;
/** Spinning it: a finger, the mouse button held, or two fingers on the trackpad (globeSpin.ts). */
function byHand(el: HTMLCanvasElement): void {
  const scale = () => GLOBE / el.getBoundingClientRect().width;
  el.addEventListener("pointerdown", (e) => {
    if (busy || held || !globe || (e.pointerType === "mouse" && e.button !== 0)) return;
    // A touch on a turning globe only stops it, as a hand on a real one does.
    held = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, caught: globe.spinning }; spun = held.caught;
    if (held.caught) globe.grab(e.timeStamp);
    el.setPointerCapture(e.pointerId); wakeChime(); S.wake();
  });
  el.addEventListener("pointermove", (e) => {
    if (!held || e.pointerId !== held.id || !globe) return;
    const k = scale(), dx = (e.clientX - held.x) * k, dy = (e.clientY - held.y) * k;
    held.far += Math.hypot(dx, dy); held.x = e.clientX; held.y = e.clientY;
    if (!spun && held.far < TAP_PX) return;
    if (!spun) { spun = true; el.classList.add("is-held"); globe.grab(e.timeStamp); }
    globe.drag(dx, dy, e.timeStamp);
  });
  const done = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return;
    held = null; el.classList.remove("is-held");
    if (spun) globe?.letGo(e.timeStamp);
  };
  el.addEventListener("pointerup", done);
  el.addEventListener("pointercancel", done);
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (busy || held || !globe) return;
    const k = scale(); globe.drag(-e.deltaX * k, -e.deltaY * k, e.timeStamp);
    clearTimeout(wheelIdle); wheelIdle = window.setTimeout(() => globe?.letGo(performance.now()), 90);
  }, { passive: false });
}

function onClick(e: MouseEvent): void {
  // The click that ends a spin is not a choice of country.
  if (spun && e.target === globe?.canvas) { spun = false; return; }
  if (!open || busy) return;
  wakeChime(); S.wake();
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-vd],[data-vd-pick],[data-vd-rec],canvas");
  if (!t || !inMusic()) return;
  if (t.dataset.vd === "home") return close();
  if (t.dataset.vdPick !== undefined) return pick(Number(t.dataset.vdPick));
  if (t.dataset.vdRec !== undefined) { zone = "records"; ri = Number(t.dataset.vdRec); renderPanel(); keys(); showRecord(); return; }
  if (t instanceof HTMLCanvasElement && globe) {
    const r = t.getBoundingClientRect();
    const cc = globe.hit((e.clientX - r.left) * GLOBE / r.width, (e.clientY - r.top) * GLOBE / r.height);
    const i = cc ? countries.findIndex((c) => c.cc === cc) : -1;
    if (i >= 0 && i !== ci) pick(i);
    else if (i === ci) enter();
  }
}

/** Every key while the room is up (and no record's page is over it). */
export function verdenKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  wakeChime(); S.wake();
  const k = e.key, lk = k.toLowerCase();
  if (busy) { e.preventDefault(); return; }
  if (whole && K!.klodenKey(e)) return;
  if (k === "+" || k === "=" || k === "AudioVolumeUp") { e.preventDefault(); host.volume(1); return; }
  if (k === "-" || k === "_" || k === "AudioVolumeDown") { e.preventDefault(); host.volume(-1); return; }
  if (lk === "h" || lk === "v") { e.preventDefault(); close(); return; }
  if (zone === "globe") {
    if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); pick(stepCountry(ci, k === "ArrowRight" ? 1 : -1, countries.length)); return; }
    if (k === "Enter" || k === "ArrowDown") { e.preventDefault(); enter(); return; }
    if (k === "Escape" || k === "Backspace") { e.preventDefault(); if (whole) K!.backToGlobe(); else close(); return; }
    if (k === "Tab" || k === "ArrowUp") { e.preventDefault(); return; }
    return;
  }
  if (k === "ArrowLeft" || k === "ArrowUp") { e.preventDefault(); moveRecord(-1); return; }
  if (k === "ArrowRight" || k === "ArrowDown") { e.preventDefault(); moveRecord(1); return; }
  if (k === "Enter") { e.preventDefault(); showRecord(); return; }
  if (lk === "p") { e.preventDefault(); playNow(); return; }
  if (k === "Escape" || k === "Backspace") { e.preventDefault(); if (whole && fromGlobe) K!.backToGlobe(); else toGlobe(); return; }
  if (k === "Tab") { e.preventDefault(); return; }
}
