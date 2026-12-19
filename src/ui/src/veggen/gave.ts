// The kiosk as a present (0.9.59): the first time it is switched on after the parent wrapped it
// (`pb profile <id> --gift arm`, server store/onboarding.ts), her wall opens with a wrapped
// present with her name on it. She opens it with any key or a tap, records fly out, and a short
// round shows her what is on her wall: her records, the sound, her light, messages and the
// shop's door. The round ends at the door, where the shop's own round and the starter pack
// (forste.ts) take over.
//
// Once per profile, kept on the server: opened is opened, on any screen. Asked only when the
// page loads, never later, so a present wrapped while the kiosk is on does not appear under a
// parent's hands. Everything after the present can be skipped with Esc.
//
// `?vis=gave` shows it for the parent and for screenshots, and opens nothing on the server.
import type { Cover } from "./api.ts";
import * as api from "./api.ts";
import * as S from "./butikkSound.ts";

export interface GiftHost {
  /** Her name as the profile has it, or null when the label is not a name. */
  name(): string | null;
  /** While the present or the round is up, the wall and the dock are inert. */
  setInert(on: boolean): void;
  /** The round is over or skipped: her wall has the keys again. */
  done(): void;
  /** The round's last step: into the shop. */
  enterShop(): void;
}

const rm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const h = <T extends HTMLElement = HTMLElement>(html: string): T => {
  const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild as T;
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

let host: GiftHost;
let stage: "none" | "wrapped" | "opening" | "open" | "round" = "none";
let root: HTMLElement | null = null;
let preview = false;
/** Sleeves that fly out of the box: the starter pack's first records, when the server has them. */
let covers: (Cover | null)[] = [];

/** The present, or its round, is up: the wall stays awake and her keys are ours. */
export const giftUp = () => stage !== "none";

/**
 * Asked once, when the page loads. A server that is still starting is asked again for a couple
 * of minutes: the first boot after the wrapping paper is the one that must not miss it.
 */
export async function initGift(h0: GiftHost): Promise<void> {
  host = h0;
  preview = new URLSearchParams(location.search).get("vis") === "gave";
  for (let i = 0; i < 40; i++) {
    const o = preview ? { gift: true } : await api.onboarding();
    if (o) { if (o.gift) show(); return; }
    await new Promise((r) => setTimeout(r, 3000));
  }
}

const SLEEVES = 5;
const december = () => { const d = new Date(); return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6); };

function show(): void {
  if (root) return;
  stage = "wrapped";
  document.documentElement.classList.add("gv-on");
  host.setInert(true);
  const name = host.name();
  const hello = december() ? (name ? `God jul, ${esc(name)}!` : "God jul!") : (name ? `Til ${esc(name)}!` : "Til deg!");
  root = h(`<section class="gv" role="dialog" aria-modal="true" aria-label="${hello} En gave til deg. Trykk Enter for å åpne.">
    <div class="gv-snow" aria-hidden="true">${Array.from({ length: 46 }, () => `<i style="left:${rnd(0, 100).toFixed(1)}%;--s:${rnd(4, 11).toFixed(1)}px;--t:${rnd(9, 22).toFixed(1)}s;--d:${rnd(-22, 0).toFixed(1)}s;--x:${rnd(-60, 60).toFixed(0)}px;opacity:${rnd(0.35, 0.95).toFixed(2)}"></i>`).join("")}</div>
    <header class="gv-top">
      <h1 class="gv-h" data-gv-h>${hello}</h1>
      <p class="gv-sub" data-gv-sub>Denne er til deg.</p>
    </header>
    <div class="gv-stage">
      <div class="gv-rays" aria-hidden="true"></div>
      <div class="gv-glow" aria-hidden="true"></div>
      <div class="gv-fan" aria-hidden="true">${Array.from({ length: SLEEVES }, (_, i) => `<i class="gv-sleeve" data-i="${i}" style="--h:${(330 + i * 47) % 360}"><b></b></i>`).join("")}</div>
      <button class="gv-box" type="button" data-gv-open aria-label="Åpne gaven">
        <span class="gv-box__back"></span>
        <span class="gv-box__body"><i class="gv-rib gv-rib--v"></i><i class="gv-rib gv-rib--h"></i></span>
        <span class="gv-box__lid"><i class="gv-rib gv-rib--v"></i>
          <span class="gv-bow"><i></i><i></i><b></b></span>
        </span>
        <span class="gv-tag"><small>Til</small><b>${name ? esc(name) : "deg"}</b></span>
      </button>
      <div class="gv-bits" aria-hidden="true"></div>
    </div>
    <footer class="gv-foot">
      <p class="gv-prompt" data-gv-prompt>Trykk <kbd>Enter</kbd> for å åpne</p>
      <div class="gv-go" data-gv-go hidden>
        <button class="gv-next" type="button" data-gv-round>Se deg rundt <kbd>Enter</kbd></button>
      </div>
    </footer>
  </section>`);
  document.body.append(root);
  size();
  addEventListener("resize", size);
  root.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    S.wake();
    if (t.closest("[data-gv-round]")) { startRound(); return; }
    if (stage === "wrapped") open();
  });
  root.querySelector<HTMLElement>("[data-gv-open]")?.focus({ preventScroll: true });
  // Her own first records, if the starter pack has them, are what flies out of the box.
  void api.starter().then((p) => { if (p?.items.length) setCovers(p.items.map((a) => a.cover)); });
}

/** The box and its records are drawn for a 1707 × 960 screen and grow with a larger one. */
function size(): void {
  root?.style.setProperty("--gz", Math.max(0.7, Math.min(innerHeight / 960, innerWidth / 1707, 1.7)).toFixed(3));
}

function setCovers(list: (Cover | null)[]): void {
  covers = list.filter((c) => c).slice(0, SLEEVES);
  root?.querySelectorAll<HTMLElement>(".gv-sleeve").forEach((el, i) => {
    const c = covers[i];
    if (c) { el.style.backgroundImage = `url("${c.sm.replace(/"/g, "%22")}")`; el.classList.add("has-art"); }
  });
}

/** Opened is opened: told to the server until it has heard, so a reboot does not wrap it again. */
async function tellOpened(): Promise<void> {
  if (preview) return;
  for (let i = 0; i < 30; i++) {
    if (await api.giftOpened()) return;
    await new Promise((r) => setTimeout(r, 4000));
  }
}

function open(): void {
  if (stage !== "wrapped" || !root) return;
  stage = "opening";
  void tellOpened();
  S.wake();
  S.unwrap();
  const el = root;
  el.classList.add("is-opening");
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
  setTimeout(() => {
    if (!root) return;
    stage = "open";
    el.classList.add("is-open");
    const name = host.name();
    el.querySelector("[data-gv-h]")!.textContent = name ? `Denne er din, ${name}!` : "Denne er din!";
    el.querySelector("[data-gv-sub]")!.textContent = "Din egen vegg med musikk. Finn plater du liker, og heng dem opp.";
    el.querySelector<HTMLElement>("[data-gv-prompt]")!.hidden = true;
    el.querySelector<HTMLElement>("[data-gv-go]")!.hidden = false;
    el.querySelector<HTMLElement>("[data-gv-round]")?.focus({ preventScroll: true });
    S.crown();
  }, still ? 0 : 1900);
}

// ── the round of her wall ─────────────────────────────────────────────
interface Step { target: string; title: string; text: string; keys: string; round?: boolean }
const STEPS: Step[] = [
  { target: "#vg-grid", title: "Veggen din", text: "Her henger platene dine. Nå er den tom, men den fyller du snart.", keys: "<kbd>←</kbd><kbd>→</kbd> flytt deg &nbsp; <kbd>Enter</kbd> spill" },
  { target: "#vg-dock", title: "Lyden", text: "Her ser du hva som spiller. Du skrur lyden opp og ned selv.", keys: "<kbd>+</kbd><kbd>−</kbd>", round: true },
  { target: ".vg-top [data-open-light]", title: "Lyset på rommet", text: "Du bestemmer lyset selv: av og på, farger og stemning.", keys: "<kbd>F</kbd>", round: true },
  { target: ".vg-top .vg-chatchip", title: "Meldinger", text: "Her kan du sende meldinger, og lese dem du får.", keys: "<kbd>M</kbd>", round: true },
  { target: ".vg-top [data-open-shop]", title: "Platebutikken", text: "Her finner du plater. De du liker, tar du med hjem til veggen din.", keys: "<kbd>B</kbd>", round: true },
];

let steps: Step[] = [];
let at = 0;
let guide: HTMLElement | null = null;

const seen = (sel: string) => {
  const el = document.querySelector<HTMLElement>(sel);
  return el && !el.hidden && el.getClientRects().length ? el : null;
};

function startRound(): void {
  if (stage !== "open" || !root) return;
  stage = "round";
  const el = root; root = null;
  if (rm()) el.remove();
  else el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: "ease-in" }).finished.then(() => el.remove(), () => el.remove());
  steps = STEPS.filter((s) => seen(s.target));
  if (!steps.length) { finish(false); return; }
  guide = h(`<div class="fs-guide gv-guide" role="dialog" aria-modal="true" aria-label="En runde på veggen din">
    <div class="fs-spot" aria-hidden="true"></div>
    <div class="fs-coach" aria-live="polite"></div>
  </div>`);
  document.body.append(guide);
  guide.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-gv]");
    if (!t) return;
    S.wake();
    if (t.dataset.gv === "next") next(); else finish(false);
  });
  addEventListener("resize", place);
  goTo(0);
}

function goTo(i: number): void {
  at = i;
  const s = steps[i];
  const last = i === steps.length - 1;
  const toShop = last && s.target.includes("shop");
  const c = guide!.querySelector<HTMLElement>(".fs-coach")!;
  c.innerHTML = `
    <p class="fs-coach__n">${i + 1} av ${steps.length}</p>
    <h2 class="fs-coach__h">${s.title}</h2>
    <p class="fs-coach__t">${s.target === "#vg-grid" && document.querySelector("#vg-grid .vg-cover") ? "Her henger platene dine. Finn flere, så fylles veggen." : s.text}</p>
    <p class="fs-coach__keys">${s.keys}</p>
    <div class="fs-coach__foot">
      <span class="fs-dots" aria-hidden="true">${steps.map((_, j) => `<i class="${j === i ? "on" : j < i ? "done" : ""}"></i>`).join("")}</span>
      <button class="fs-skip" type="button" data-gv="skip">Hopp over <kbd>Esc</kbd></button>
      <button class="fs-next" type="button" data-gv="next">${toShop ? "Gå i butikken" : last ? "Ferdig!" : "Neste"} <kbd>Enter</kbd></button>
    </div>`;
  place();
  S.pop();
  if (!rm()) c.animate([{ opacity: 0, transform: "translateY(14px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 360, easing: "cubic-bezier(.2,1.2,.4,1)" });
}

/** The light on this step's part of her wall, and the card under it, or over it at the bottom. */
function place(): void {
  if (!guide) return;
  const s = steps[at];
  const t = seen(s.target);
  const spot = guide.querySelector<HTMLElement>(".fs-spot")!;
  const card = guide.querySelector<HTMLElement>(".fs-coach")!;
  const W = innerWidth, H = innerHeight, cw = 500, ch = card.offsetHeight || 300;
  if (!t) { spot.style.opacity = "0"; card.style.left = `${(W - cw) / 2}px`; card.style.top = `${(H - ch) / 2}px`; return; }
  const r = t.getBoundingClientRect();
  const pad = s.round ? 10 : 14;
  // Her wall is as tall as it has records: the light keeps to its first rows.
  const hgt = Math.min(r.height, H * 0.42);
  Object.assign(spot.style, { opacity: "1", left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${hgt + pad * 2}px`, borderRadius: s.round ? "999px" : "24px" });
  const below = r.top + hgt + pad + 30;
  const top = below + ch < H - 24 ? below : Math.max(24, r.top - pad - 30 - ch);
  const left = r.left + r.width / 2 - cw / 2;
  card.style.left = `${Math.max(32, Math.min(W - cw - 32, left))}px`;
  card.style.top = `${top}px`;
}

function next(): void {
  if (!guide) return;
  if (at < steps.length - 1) { goTo(at + 1); return; }
  finish(steps[at].target.includes("shop"));
}

function finish(toShop: boolean): void {
  removeEventListener("resize", place);
  removeEventListener("resize", size);
  const g = guide; guide = null;
  if (g) {
    if (rm()) g.remove();
    else g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260 }).finished.then(() => g.remove(), () => g.remove());
  }
  root?.remove(); root = null;
  stage = "none";
  document.documentElement.classList.remove("gv-on");
  host.setInert(false);
  host.done();
  S.pop(false);
  if (toShop) host.enterShop();
}

/** Every key while the present or its round is up: true when it was theirs. */
export function giftKey(e: KeyboardEvent): boolean {
  if (stage === "none") return false;
  // A parent's reload, and nothing else, passes.
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  e.preventDefault();
  if (e.repeat) return true;
  const k = e.key;
  if (k === "Shift" || k === "Control" || k === "Alt" || k === "Meta" || k === "CapsLock" || k.startsWith("Audio")) return true;
  S.wake();
  if (stage === "wrapped") { open(); return true; }
  if (stage === "opening") return true;
  if (stage === "open") {
    if (k === "Escape") finish(false);
    else if (k === "Enter" || k === " " || k === "ArrowRight") startRound();
    return true;
  }
  if (k === "Escape") finish(false);
  else if (k === "Enter" || k === " " || k === "ArrowRight") next();
  else if (k === "ArrowLeft" && at > 0) goTo(at - 1);
  return true;
}
