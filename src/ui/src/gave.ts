// His Christmas present (kiosk-1, server kioskGift.ts): the studio, his music videos and the
// games are wrapped, and the JP-1 pad he gets under the tree unwraps them.
//
//   wrapped   the parent wrapped them in /admin. His kiosk works as always; this page asks the
//             server every half minute and, while a present waits, listens to the kiosk's MIDI
//             helper (the studio's own connection, which is off while the studio is).
//   shown     the JP-1 is plugged in: the present is on his screen at once, whatever he was
//             doing (a record playing keeps playing under it). No words to read: a box that
//             jumps when he hits a pad, and a pad that pulses under it.
//   opening   five hits (or a tap, or any key) and it bursts: the server switches on what was
//             inside, and his pads, a TV and a star fly out.
//   open      "Slå på padene!": the next hit closes the present and is already the studio's
//             (the studio is the instrument's way in, main.ts). A tap or a key goes to the crate.
//
// No speech, on purpose (owner, 2026-12-19): pictures and sound only. Shares the box and its
// look with her present (veggen/gave.css) and the shop's small sounds.
//
// `?vis=gave` shows it without the server and without a pad; opening it changes nothing.
import "./veggen/gave.css";
import "./gave.css";
import { drop } from "./drop.ts";
import * as S from "./veggen/butikkSound.ts";
import { studioConnection, type StudioConnection } from "./studio/connection.ts";
import { onStudioEvent } from "./studio/index.ts";

export interface GiftHost {
  /** While the present is up, his page is inert: the present has the keys and the taps. */
  setInert(on: boolean): void;
  /** He opened it: the settings the server left (studio and videos on). */
  opened(settings: Record<string, unknown> | null): void;
  /** Whether the studio is on now (then the studio owns the pad and this listens to nothing). */
  studioOn(): boolean;
  /** The present is gone, after he opened it. */
  done(): void;
}

type Item = "studio" | "videos";
type Stage = "none" | "wrapped" | "opening" | "open";

const HITS_TO_OPEN = 5;
const ASK_MS = 30_000;

const rm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const h = <T extends HTMLElement = HTMLElement>(html: string): T => {
  const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild as T;
};

let host: GiftHost;
let stage: Stage = "none";
let root: HTMLElement | null = null;
let preview = false;
let waiting = false;
let items: Item[] = [];
let hits = 0;
let conn: StudioConnection | null = null;
/** The JP-1 is plugged in, as the helper last said. */
let padsIn = false;
let offStudio: (() => void) | null = null;

/** The present is on his screen: his page's keys are its. */
export const giftUp = (): boolean => stage !== "none";

// ── the pictures that fly out (drawn, no words) ───────────────────────
const PADS = `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="6" y="6" width="88" height="88" rx="12" fill="#1c1622"/>${
  Array.from({ length: 16 }, (_, i) => {
    const x = 14 + (i % 4) * 19, y = 14 + Math.floor(i / 4) * 19;
    const c = ["#ff5ea4", "#ffd23a", "#7be0ff", "#9dff8a"][(i + Math.floor(i / 4)) % 4];
    return `<rect x="${x}" y="${y}" width="15" height="15" rx="3" fill="${c}"/>`;
  }).join("")}</svg>`;
const TV = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M34 12 50 26 66 12" stroke="#fff5ea" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="8" y="26" width="84" height="62" rx="12" fill="#2a2140"/><rect x="16" y="33" width="68" height="48" rx="7" fill="#7be0ff"/><path d="M44 46v22l18-11z" fill="#1c1622"/></svg>`;
const STAR = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6l12.6 27.4L92 37l-22 20.6L75.6 88 50 73.4 24.4 88 30 57.6 8 37l29.4-3.6z" fill="#ffd23a" stroke="#fff5ea" stroke-width="3" stroke-linejoin="round"/><circle cx="40" cy="48" r="4.5" fill="#1c1622"/><circle cx="60" cy="48" r="4.5" fill="#1c1622"/><path d="M39 60q11 10 22 0" stroke="#1c1622" stroke-width="4.5" fill="none" stroke-linecap="round"/></svg>`;

/** Where each flies (gave.css's five places, 0 far left … 4 far right), by how many there are. */
const SLOTS: Record<number, number[]> = { 1: [2], 2: [1, 3], 3: [1, 2, 3] };

/** What flies out, left to right: the pads in the middle, as they are the present. */
function toys(): string[] {
  const out: string[] = [];
  if (items.includes("videos")) out.push(TV);
  if (items.includes("studio")) out.push(PADS, STAR);
  return out.length ? out : [PADS];
}

// ── asking the server, listening for the pad ────────────────────────────
async function ask(): Promise<void> {
  if (preview) return;
  try {
    const r = await fetch("/api/gift", { cache: "no-store" });
    if (!r.ok) { drop(r); return; } /* an error is no answer: keep what we had */
    const d = await r.json() as { gift?: boolean; items?: Item[] };
    waiting = d.gift === true;
    items = Array.isArray(d.items) ? d.items : [];
  } catch { return; /* the server is away: keep what we had */ }
  if (waiting && !host.studioOn()) {
    listen();
    // The pad was plugged in before the server said that a present waits.
    if (padsIn && stage === "none") show();
  } else {
    hush();
    // The parent took the present away before he saw it opened: it simply goes.
    if (!waiting && stage === "wrapped") close();
  }
}

function listen(): void {
  if (conn) return;
  conn = studioConnection({
    onDevices: (d) => { padsIn = d.pads; if (padsIn && waiting && stage === "none") show(); },
    onEvent: (e) => { if (e.kind === "pad" && e.velocity > 0) hit(e.velocity); },
  });
  conn.start();
}

function hush(): void {
  conn?.stop();
  conn = null;
  padsIn = false;
}

export function initGift(h0: GiftHost): void {
  host = h0;
  preview = new URLSearchParams(location.search).get("vis") === "gave";
  if (preview) { items = ["studio", "videos"]; waiting = true; show(); return; }
  void ask();
  setInterval(() => { if (stage === "none" || stage === "wrapped") void ask(); }, ASK_MS);
}

// ── the present ─────────────────────────────────────────────────────────
function show(): void {
  if (root) return;
  stage = "wrapped";
  hits = 0;
  document.documentElement.classList.add("gv-on");
  host.setInert(true);
  const list = toys();
  root = h(`<section class="gv gv--his" role="dialog" aria-modal="true" aria-label="En gave til deg. Slå på padene for å åpne den.">
    <div class="gv-snow" aria-hidden="true">${Array.from({ length: 46 }, () => `<i style="left:${rnd(0, 100).toFixed(1)}%;--s:${rnd(4, 11).toFixed(1)}px;--t:${rnd(9, 22).toFixed(1)}s;--d:${rnd(-22, 0).toFixed(1)}s;--x:${rnd(-60, 60).toFixed(0)}px;opacity:${rnd(0.35, 0.95).toFixed(2)}"></i>`).join("")}</div>
    <header class="gv-top">
      <h1 class="gv-h" data-gv-h>God jul!</h1>
    </header>
    <div class="gv-stage">
      <div class="gv-rays" aria-hidden="true"></div>
      <div class="gv-glow" aria-hidden="true"></div>
      <div class="gv-fan gv-fan--toys" aria-hidden="true">${list.map((svg, i) => `<i class="gv-sleeve gv-toy" data-i="${SLOTS[list.length]![i]}">${svg}</i>`).join("")}</div>
      <button class="gv-box" type="button" data-gv-open aria-label="Åpne gaven">
        <span class="gv-box__back"></span>
        <span class="gv-box__body"><i class="gv-rib gv-rib--v"></i><i class="gv-rib gv-rib--h"></i></span>
        <span class="gv-box__lid"><i class="gv-rib gv-rib--v"></i>
          <span class="gv-bow"><i></i><i></i><b></b></span>
        </span>
      </button>
      <div class="gv-bits" aria-hidden="true"></div>
    </div>
    <footer class="gv-foot">
      <div class="gv-hit" data-gv-hit aria-hidden="true">
        <span class="gv-hit__pads">${Array.from({ length: 4 }, (_, i) => `<i style="--k:${i}"></i>`).join("")}</span>
        <span class="gv-hit__dots">${Array.from({ length: HITS_TO_OPEN }, () => "<b></b>").join("")}</span>
      </div>
    </footer>
  </section>`);
  document.body.append(root);
  size();
  addEventListener("resize", size);
  root.addEventListener("click", () => {
    S.wake();
    if (stage === "wrapped") open();
    else if (stage === "open") close();
  });
  root.querySelector<HTMLElement>("[data-gv-open]")?.focus({ preventScroll: true });
  // The screen may have gone dark while nobody used it: the server wakes it (a minute at most).
  if (!preview) void fetch("/api/gift", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ shown: true }) }).then(drop, () => {});
}

/** Drawn for a 1707 × 960 screen, as hers, and grows or shrinks with his. */
function size(): void {
  root?.style.setProperty("--gz", Math.max(0.7, Math.min(innerHeight / 960, innerWidth / 1707, 1.7)).toFixed(3));
}

/** A pad hit on the wrapped box: it jumps, harder for a harder hit, and one more dot lights. */
function hit(velocity: number): void {
  // It has burst and the server has not answered yet: the pads are not dead, they knock.
  if (stage === "opening") { S.knock(); return; }
  if (stage !== "wrapped" || !root) return;
  S.wake();
  hits++;
  S.knock();
  const box = root.querySelector<HTMLElement>(".gv-box");
  if (box && !rm()) {
    const v = Math.max(0.4, Math.min(1, velocity));
    const lean = (hits % 2 ? -1 : 1) * (3 + v * 5);
    box.animate([
      { transform: "none" },
      { transform: `translateY(${-(18 + v * 40)}px) rotate(${lean}deg) scale(${1 + v * 0.06})`, offset: 0.35 },
      { transform: `rotate(${-lean / 2}deg)`, offset: 0.7 },
      { transform: "none" },
    ], { duration: 420, easing: "cubic-bezier(.2,.9,.3,1.2)" });
  }
  root.querySelectorAll<HTMLElement>(".gv-hit__dots b").forEach((b, i) => b.classList.toggle("on", i < hits));
  if (hits >= HITS_TO_OPEN) setTimeout(open, 180);
}

/** Opened is opened: told until the server has heard, so a reload does not wrap it again. */
async function tellOpened(): Promise<Record<string, unknown> | null> {
  if (preview) return null;
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch("/api/gift", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ opened: true }), signal: AbortSignal.timeout(8000) });
      if (r.ok) return ((await r.json()) as { settings?: Record<string, unknown> }).settings ?? null;
      drop(r);
    } catch { /* try again */ }
    await new Promise((r) => setTimeout(r, 3000));
  }
  return null;
}

function open(): void {
  if (stage !== "wrapped" || !root) return;
  stage = "opening";
  waiting = false;
  S.wake();
  S.unwrap();
  const el = root;
  el.classList.add("is-opening");
  // "Slå på padene!" is said when the pads play, not before: it has burst, and the studio is on.
  let burst = false, on = false;
  const ready = () => {
    if (!root || !burst || !on) return;
    stage = "open";
    el.classList.add("is-open");
    el.querySelector("[data-gv-h]")!.textContent = "Slå på padene!";
    S.crown();
  };
  void tellOpened().then((settings) => {
    // The pad is the studio's from now on: this connection goes before the studio's comes up.
    hush();
    host.opened(settings);
    // From here a pad hit (the studio's now) closes the present and is already playing.
    offStudio = onStudioEvent((e) => { if (e.kind === "pad" && stage === "open") close(); });
    on = true;
    ready();
  });
  const still = rm();
  if (!still) {
    const bits = el.querySelector<HTMLElement>(".gv-bits")!;
    const COL = ["#ffd23a", "#ff5ea4", "#7be0ff", "#fff5ea", "#9dff8a", "#ffb648"];
    bits.innerHTML = Array.from({ length: 90 }, (_, i) => `<i style="--c:${COL[i % COL.length]};--w:${rnd(8, 16).toFixed(0)}px"></i>`).join("");
    bits.querySelectorAll<HTMLElement>("i").forEach((b) => {
      const a = rnd(-Math.PI * 0.95, -Math.PI * 0.05), v = rnd(320, 980);
      const x = Math.cos(a) * v, y = Math.sin(a) * v;
      b.animate([
        { transform: "translate(0,0) rotate(0)", opacity: 1 },
        { transform: `translate(${x * 0.8}px,${y}px) rotate(${rnd(-400, 400)}deg)`, opacity: 1, offset: 0.45, easing: "ease-in" },
        { transform: `translate(${x}px,${y + rnd(500, 900)}px) rotate(${rnd(-900, 900)}deg)`, opacity: 0 },
      ], { duration: rnd(2200, 3600), delay: 560 + rnd(0, 260), easing: "cubic-bezier(.1,.8,.3,1)", fill: "both" });
    });
  }
  setTimeout(() => { burst = true; ready(); }, still ? 0 : 1900);
}

function close(): void {
  removeEventListener("resize", size);
  offStudio?.(); offStudio = null;
  const el = root; root = null;
  if (el) {
    if (rm()) el.remove();
    else el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: "ease-in" }).finished.then(() => el.remove(), () => el.remove());
  }
  const was = stage;
  stage = "none";
  document.documentElement.classList.remove("gv-on");
  host.setInert(false);
  if (was === "open") host.done();
}

/** Every key while the present is up: true when it was the present's. */
export function giftKey(e: KeyboardEvent): boolean {
  if (stage === "none") return false;
  // A parent's reload, and nothing else, passes.
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return true;
  const k = e.key;
  if (k === "Shift" || k === "Control" || k === "Alt" || k === "Meta" || k === "CapsLock" || k.startsWith("Audio")) return true;
  S.wake();
  if (stage === "wrapped") open();
  else if (stage === "open") close();
  return true;
}
