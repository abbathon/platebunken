// Veggen — the older child's home (docs/plans/2026-11-29-studio-and-sibling.md §2, §2c).
//
// She is seven, reads, and drives it from the keyboard. One question, "what do I feel like?",
// answered by one calm wall: the records she pinned herself, the stations and stories a parent
// chose below them, a now-playing bar floating over everything, and a search palette a key
// away where anything clean on Qobuz can be played or pinned. The comp is variant A of
// `prototype/shelves-v2`; this is its rebuild against the real server, not a copy of it.
//
// What the device never does, here as on the crate: ask her a question, show her an error, or
// tell her something was withheld. Search results arrive already filtered (server/openSearch.ts)
// and an empty shelf is simply not drawn.
//
// Keys: arrows move to the nearest thing that way · Enter plays · Space pauses · / searches ·
// T picks a theme · Esc goes back · + and − set the volume. The mouse works too, but nothing
// needs it.
//
// The wall is never quite still (2026-11-29, the parent's ask): the theme's light drifts over
// the paint, the sun crosses the room and the sleeves' shadows turn with it (style.css). After a
// quiet minute it rests — drifting, or with a record on, the listening scene: the record hangs
// on silk drawn from the music itself (sound.ts). Any key brings her wall straight back.
import * as api from "./api.ts";
import type { ListenItem, NowPlaying, SearchAlbum, WallAlbum } from "./api.ts";
import { KIND_NAME, TEMA, clock, elapsedNow, lightFor, lineFor, listeningOrder, matchesShelf, progressOf, restFor, temaFor, type Rest, type TemaId } from "./logic.ts";
import { startSilk } from "./sound.ts";

// ── icons: drawn, one weight ─────────────────────────────────────────
const I = {
  search: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 0 1 5.2 10.4l4.4 4.4-1.4 1.4-4.4-4.4A6.5 6.5 0 1 1 10.5 4Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.2-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6Z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>`,
  next: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5.6v12.8a1 1 0 0 0 1.53.85L16 13.9V18a1 1 0 0 0 2 0V6a1 1 0 0 0-2 0v4.1L7.53 4.75A1 1 0 0 0 6 5.6Z"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>`,
  check: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.6 16.2-4.2-4.2-1.4 1.4 5.6 5.6L21 7.6l-1.4-1.4z"/></svg>`,
  eq: `<svg viewBox="0 0 24 24" aria-hidden="true" class="vg-eq"><rect x="4" y="8" width="3" height="10" rx="1"/><rect x="10.5" y="4" width="3" height="14" rx="1"/><rect x="17" y="10" width="3" height="8" rx="1"/></svg>`,
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

// ── state: what is on screen ─────────────────────────────────────────
type Item = { kind: "album"; album: WallAlbum } | { kind: "listen"; item: ListenItem };

const state = {
  /** Her wall from the store. null until it has answered once. */
  wall: null as WallAlbum[] | null,
  /** Pinned a moment ago and not yet back from the store (the number line is being fetched). */
  pending: [] as { album: WallAlbum; at: number }[],
  /** Uris that should arrive with the hanging motion, once. */
  fresh: new Set<string>(),
  shelves: { radio: [], podcast: [], audiobook: [] } as api.Shelves,
  np: api.IDLE as NowPlaying,
  polledAt: 0,
  /** What she just pressed, shown until the speaker agrees or a few seconds pass. */
  hope: null as { np: NowPlaying; until: number } | null,
  step: 3,
  open: false,
  q: "",
  results: [] as SearchAlbum[],
  searching: false,
  /** Where focus was before the palette opened, by key. */
  returnTo: null as string | null,
};

const byUri = new Map<string, Item>();

// ── art ──────────────────────────────────────────────────────────────
const hueOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;

/**
 * A cover, or a plain painted sleeve — never a hole. A wall-sized sleeve carries the whole
 * title; a small one (a row, the dock, a book spine) only its first letter, because a title
 * cut off at 54 px reads as a broken picture; a station carries its last word ("P3", "Super"),
 * which is what tells one round button from the next.
 */
type Size = "wall" | "small" | "round";
function art(cover: api.Cover | null, title: string, size: Size = "wall"): string {
  const words = title.trim().split(/\s+/);
  const label = size === "wall" ? title : size === "round" ? words.at(-1) ?? "" : [...(words[0] ?? "")][0]?.toLocaleUpperCase("nb") ?? "";
  const sleeve = `<span class="vg-sleeve vg-sleeve--${size}" style="--h:${hueOf(title)}"><span>${esc(label)}</span></span>`;
  if (!cover) return sleeve;
  return `<img class="vg-img" src="${esc(cover.lg)}" alt="" draggable="false" decoding="async" data-sleeve="${esc(sleeve)}">`;
}

// A cover that will not load becomes its sleeve, in place.
document.addEventListener("error", (e) => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.classList.contains("vg-img") && img.dataset.sleeve) {
    img.outerHTML = img.dataset.sleeve;
  }
}, true);

// ── the colour a cover "is", for the wall's ambient tint ─────────────
const tints = new Map<string, string>();
function sample(img: HTMLImageElement): string | null {
  const hit = tints.get(img.src);
  if (hit) return hit;
  if (!img.complete || !img.naturalWidth) return null;
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    // Weighted by saturation × value: a pink sleeve with a white border reads pink.
    let r = 0, gg = 0, b = 0, w = 0;
    for (let i = 0; i < d.length; i += 4) {
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
      const k = (mx - mn) / 255 * (mx / 255) + 0.02;
      r += d[i] * k; gg += d[i + 1] * k; b += d[i + 2] * k; w += k;
    }
    const css = `rgb(${Math.round(r / w)} ${Math.round(gg / w)} ${Math.round(b / w)})`;
    tints.set(img.src, css);
    return css;
  } catch {
    return null;
  }
}

function tint(): void {
  const host = document.activeElement as HTMLElement | null;
  const img = host?.querySelector<HTMLImageElement>("img.vg-img") ?? document.querySelector<HTMLImageElement>(".vg-dock img.vg-img");
  const sleeve = host?.querySelector<HTMLElement>(".vg-sleeve");
  const c = (img && sample(img)) ?? (sleeve ? `hsl(${sleeve.style.getPropertyValue("--h")} 45% 50%)` : null);
  if (c) vg().style.setProperty("--tint", c);
}

/** The playing record's colour, for the listening scene, where nothing has focus. */
function tintFromDock(): void {
  const img = dock.querySelector<HTMLImageElement>("img.vg-img");
  const c = img && sample(img);
  if (c) vg().style.setProperty("--tint", c);
}

// ── the page ─────────────────────────────────────────────────────────
const app = document.getElementById("app")!;
app.innerHTML = `<div class="vg" id="vg" data-rest="awake">
  <div class="vg-aura" aria-hidden="true"><i></i><i></i><i></i></div>
  <canvas class="vg-silk" id="vg-silk" aria-hidden="true"></canvas>
  <div class="vg-home" id="vg-home">
    <header class="vg-top">
      <h1 class="vg-title">Veggen min</h1>
      <div class="vg-top__end">
        <button class="vg-tema-btn" type="button" data-nav data-key="tema" data-open-tema aria-label="Velg tema">
          <span class="vg-tema-btn__dots" aria-hidden="true"><i></i><i></i><i></i></span><span>Tema</span><kbd>T</kbd>
        </button>
        <button class="vg-find" type="button" data-nav data-key="find" data-open-search>
          ${I.search}<span>Søk etter musikk, radio og bøker</span><kbd>/</kbd>
        </button>
      </div>
    </header>
    <main class="vg-wall" id="vg-wall">
      <section class="vg-grid" id="vg-grid" aria-label="Musikken min"></section>
      <div class="vg-lower" id="vg-lower"></div>
    </main>
  </div>
  <div class="vg-lytt" id="vg-lytt" aria-hidden="true"></div>
  <div class="vg-dock" id="vg-dock"></div>
  <div id="vg-pal-host"></div>
  <div id="vg-tema-host"></div>
</div>`;
const vg = () => document.getElementById("vg")!;
const home = document.getElementById("vg-home")!;
const grid = document.getElementById("vg-grid")!;
const lower = document.getElementById("vg-lower")!;
const dock = document.getElementById("vg-dock")!;
const palHost = document.getElementById("vg-pal-host")!;
const lyttHost = document.getElementById("vg-lytt")!;
const temaHost = document.getElementById("vg-tema-host")!;

/** Redraw a region without losing her place: focus goes back to the same key if it survives. */
function keepFocus(region: HTMLElement, draw: () => void): void {
  const had = region.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : null;
  draw();
  if (had) region.querySelector<HTMLElement>(`[data-key="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
}

const playingUri = () => (state.hope && Date.now() < state.hope.until ? state.hope.np : state.np).uri;
const isPlaying = (uri: string) => playingUri() === uri && shown().state !== "idle";

function wallAlbums(): WallAlbum[] {
  const on = state.wall ?? [];
  const have = new Set(on.map((a) => a.uri));
  return [...on, ...state.pending.filter((p) => !have.has(p.album.uri)).map((p) => p.album)];
}

function coverTile(a: WallAlbum): string {
  byUri.set(a.uri, { kind: "album", album: a });
  const fresh = state.fresh.has(a.uri);
  return `<button class="vg-cover${fresh ? " is-fresh" : ""}" type="button" data-nav data-key="a:${esc(a.uri)}" data-play="${esc(a.uri)}"
      aria-label="${esc(a.title)} – ${esc(a.artist)}"${isPlaying(a.uri) ? " data-playing" : ""}>
    ${art(a.cover, a.title)}
    <span class="vg-cover__cap"><b>${esc(a.title)}</b><small>${esc(a.artist)}</small></span>
    <span class="vg-cover__now" aria-hidden="true">${I.eq}</span>
  </button>`;
}

function renderWall(): void {
  const albums = wallAlbums();
  keepFocus(grid, () => {
    grid.innerHTML = albums.map(coverTile).join("") +
      `<button class="vg-ghost" type="button" data-nav data-key="ghost" data-open-search>${I.plus}<span>Finn mer å feste</span></button>` +
      (state.wall && !albums.length
        ? `<p class="vg-empty">Veggen er tom ennå. Søk etter noe du liker, og fest det her.</p>`
        : "");
  });
  // Under the palette the hanging motion would play where she cannot see it: keep it for
  // the redraw when the palette closes.
  if (!state.open) state.fresh.clear();
}

function radioTile(it: ListenItem): string {
  byUri.set(it.uri, { kind: "listen", item: it });
  return `<button class="vg-radio" type="button" data-nav data-key="l:${esc(it.uri)}" data-play="${esc(it.uri)}"${isPlaying(it.uri) ? " data-playing" : ""}>
    <span class="vg-radio__art">${art(it.cover, it.title, "round")}</span><span class="vg-radio__name">${esc(it.title)}</span></button>`;
}

function listenTile(it: ListenItem): string {
  byUri.set(it.uri, { kind: "listen", item: it });
  const p = progressOf(it);
  return `<button class="vg-listen vg-listen--${it.kind}" type="button" data-nav data-key="l:${esc(it.uri)}" data-play="${esc(it.uri)}"${isPlaying(it.uri) ? " data-playing" : ""}>
    <span class="vg-listen__art">${art(it.cover, it.title, "small")}</span>
    <span class="vg-listen__txt"><b>${esc(it.title)}</b><small>${esc(lineFor(it))}</small>
      ${p !== null ? `<span class="vg-bar"><i style="width:${(p * 100).toFixed(1)}%"></i></span>` : ""}</span>
  </button>`;
}

/** The rows a parent filled. A row with nothing in it is not drawn at all — never an empty box. */
function renderLower(): void {
  const { radio, podcast, audiobook } = state.shelves;
  const listening = listeningOrder(podcast, audiobook);
  keepFocus(lower, () => {
    lower.innerHTML =
      (radio.length ? `<section class="vg-sec vg-sec--radio" aria-labelledby="vg-h-radio">
        <h2 class="vg-h" id="vg-h-radio">Radio, direkte</h2><div class="vg-radios">${radio.map(radioTile).join("")}</div></section>` : "") +
      (listening.length ? `<section class="vg-sec vg-sec--listen" aria-labelledby="vg-h-listen">
        <h2 class="vg-h" id="vg-h-listen">${podcast.length && audiobook.length ? "Hørespill, podkast og bøker" : podcast.length ? "Hørespill og podkast" : "Lydbøker"}</h2>
        <div class="vg-listens">${listening.map(listenTile).join("")}</div></section>` : "");
  });
  lower.hidden = !radio.length && !listening.length;
}

// ── now playing ──────────────────────────────────────────────────────
const shown = (): NowPlaying => (state.hope && Date.now() < state.hope.until ? state.hope.np : state.np);

function volumePips(): string {
  return `<span class="vg-vol" role="img" aria-label="Lydstyrke ${state.step} av ${api.VOLUME_STEPS}">${
    Array.from({ length: api.VOLUME_STEPS }, (_, i) => `<i${i < state.step ? " class=on" : ""}></i>`).join("")}</span>`;
}

let dockShape = "";
function renderDock(): void {
  const np = shown();
  const shape = np.state === "idle" ? `idle|${state.step}` : `${np.uri}|${np.title}|${np.state}|${np.cover?.lg ?? ""}|${state.step}`;
  if (shape !== dockShape) {
    dockShape = shape;
    keepFocus(dock, () => {
      dock.dataset.state = np.state;
      dock.innerHTML = np.state === "idle"
        ? `<span class="vg-dock__idle">Stille. Velg noe på veggen, eller trykk <kbd>/</kbd> for å søke.</span>${volumePips()}`
        : `<span class="vg-dock__art">${art(np.cover, np.title, "small")}</span>
          <span class="vg-dock__txt"><b>${esc(np.title)}</b><small>${esc(np.sub)}</small>
            ${np.duration ? `<span class="vg-bar vg-bar--dock"><i data-np-bar></i></span>` : `<span class="vg-dock__live"><i></i>Direkte</span>`}</span>
          <span class="vg-dock__time" data-np-time></span>
          <button class="vg-dock__btn vg-dock__btn--main" type="button" data-nav data-key="toggle" data-toggle
            aria-label="${np.state === "paused" ? "Spill" : "Pause"}">${np.state === "paused" ? I.play : I.pause}</button>
          ${np.duration ? `<button class="vg-dock__btn" type="button" data-nav data-key="next" data-next aria-label="Neste">${I.next}</button>` : ""}
          <span class="vg-dock__keys"><kbd>Mellomrom</kbd> ${np.state === "paused" ? "spill" : "pause"}</span>
          ${volumePips()}`;
    });
    markPlaying();
    renderLytt();
  }
  tick();
}

function tick(): void {
  const np = shown();
  if (np.state === "idle") return;
  const e = elapsedNow(np, state.hope && Date.now() < state.hope.until ? Date.now() : state.polledAt, Date.now());
  const bar = dock.querySelector<HTMLElement>("[data-np-bar]");
  if (bar && np.duration) bar.style.transform = `scaleX(${Math.min(1, e / np.duration).toFixed(4)})`;
  const t = dock.querySelector<HTMLElement>("[data-np-time]");
  if (t) t.textContent = np.duration ? `${clock(e)} / ${clock(np.duration)}` : clock(e);
  const lb = lyttHost.querySelector<HTMLElement>("[data-lytt-bar]");
  if (lb && np.duration) lb.style.transform = `scaleX(${Math.min(1, e / np.duration).toFixed(4)})`;
}

function markPlaying(): void {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-play]"))) {
    el.toggleAttribute("data-playing", isPlaying(el.dataset.play!));
  }
}

async function poll(): Promise<void> {
  const np = await api.nowPlaying();
  state.np = np;
  state.polledAt = Date.now();
  if (state.hope && np.uri === state.hope.np.uri && np.state !== "idle") state.hope = null;
  renderDock();
}

// ── doing things ─────────────────────────────────────────────────────
function play(uri: string): void {
  const it = byUri.get(uri);
  if (!it) return;
  // The record already on: Enter resumes it if paused and otherwise leaves it alone.
  if (playingUri() === uri && shown().state !== "idle") {
    if (shown().state === "paused") togglePause();
    return;
  }
  const np: NowPlaying = it.kind === "album"
    ? { ...api.IDLE, state: "playing", uri, title: it.album.title, sub: it.album.artist, cover: it.album.cover }
    : { ...api.IDLE, state: "playing", uri, title: it.item.title, sub: lineFor(it.item), cover: it.item.cover,
        elapsed: it.item.position, duration: it.item.duration };
  state.hope = { np, until: Date.now() + 5000 };
  renderDock();
  void api.play(uri, state.step).then((ok) => {
    if (ok && it.kind === "album") void api.played(uri);
    if (!ok) state.hope = null;
    setTimeout(() => void poll(), 700);
  });
}

function togglePause(): void {
  if (shown().state === "idle") return;
  if (state.hope) state.hope.np = { ...state.hope.np, state: state.hope.np.state === "paused" ? "playing" : "paused" };
  else state.np = { ...state.np, state: state.np.state === "paused" ? "playing" : "paused", elapsed: elapsedNow(state.np, state.polledAt, Date.now()) };
  state.polledAt = Date.now();
  renderDock();
  void api.playPause().then(() => setTimeout(() => void poll(), 500));
}

function next(): void {
  if (shown().state === "idle") return;
  void api.next().then(() => setTimeout(() => void poll(), 600));
}

const STEP_KEY = "veggen.volume";
function setStep(d: number): void {
  const s = Math.max(0, Math.min(api.VOLUME_STEPS, state.step + d));
  if (s === state.step) return;
  state.step = s;
  try { localStorage.setItem(STEP_KEY, String(s)); } catch { /* a private window: the server's start level next time */ }
  dockShape = "";
  renderDock();
  if (shown().state !== "idle") void api.volume(s);
}

/** Pinning from the palette: on the wall at once, and in the store a moment later. */
function pin(r: SearchAlbum): void {
  if (r.pinned) return;
  r.pinned = true;
  state.pending.push({ album: r, at: Date.now() });
  state.fresh.add(r.uri);
  renderWall();
  void api.pin(r.uri).then((ok) => {
    if (!ok) {
      // Refused or lost: it quietly is not there. She is never told why.
      r.pinned = false;
      state.pending = state.pending.filter((p) => p.album.uri !== r.uri);
      renderWall();
      renderResults();
      return;
    }
    for (const wait of [1500, 5000, 15000]) setTimeout(() => void refreshWall(), wait);
  });
}

async function refreshWall(): Promise<void> {
  const w = await api.wall();
  if (!w) return; // unreachable: keep the wall she has, rather than blink it away
  const before = new Set(wallAlbums().map((a) => a.uri));
  state.wall = w;
  // A pin waits for its number line; past two minutes it is the half-hourly sweep's job.
  state.pending = state.pending.filter((p) => !w.some((a) => a.uri === p.album.uri) && Date.now() - p.at < 120_000);
  if (wallAlbums().some((a) => !before.has(a.uri)) || grid.childElementCount !== wallAlbums().length + 1) renderWall();
}

async function refreshShelves(): Promise<void> {
  state.shelves = await api.shelves();
  renderLower();
}

// ── spatial navigation ───────────────────────────────────────────────
type Dir = "left" | "right" | "up" | "down";
const DIRS: Record<string, Dir> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

/** The nearest control that lies that way from `from`: past its edge, and closest in line. */
function nearest(dir: Dir, scope: ParentNode, from: HTMLElement): HTMLElement | null {
  const r = from.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const horizontal = dir === "left" || dir === "right";
  let best: HTMLElement | null = null, bestScore = Infinity;
  for (const e of Array.from(scope.querySelectorAll<HTMLElement>("[data-nav]"))) {
    if (e === from || !e.getClientRects().length || e.closest("[inert],[hidden]")) continue;
    const q = e.getBoundingClientRect();
    const dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
    const along = dir === "right" ? dx : dir === "left" ? -dx : dir === "down" ? dy : -dy;
    const past = dir === "right" ? q.left >= r.right - r.width * 0.4 : dir === "left" ? q.right <= r.left + r.width * 0.4
      : dir === "down" ? q.top >= r.bottom - r.height * 0.4 : q.bottom <= r.top + r.height * 0.4;
    if (along <= 4 || !past) continue;
    const overlap = horizontal ? Math.min(r.bottom, q.bottom) > Math.max(r.top, q.top) : Math.min(r.right, q.right) > Math.max(r.left, q.left);
    const score = along + (horizontal ? Math.abs(dy) : Math.abs(dx)) * (overlap ? 1 : 3);
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best;
}

function focus(e: HTMLElement | null | undefined): boolean {
  if (!e) return false;
  e.focus({ preventScroll: true });
  e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return true;
}

const firstOnWall = () => grid.querySelector<HTMLElement>("[data-nav]");

// ── the search palette ───────────────────────────────────────────────
function openPalette(): void {
  if (state.open) return;
  state.returnTo = (document.activeElement as HTMLElement | null)?.dataset.key ?? null;
  state.open = true;
  home.inert = true;
  dock.inert = true;
  palHost.innerHTML = `<div class="vg-scrim" data-close></div>
    <div class="vg-pal" role="dialog" aria-modal="true" aria-label="Søk">
      <label class="vg-pal__field">${I.search}
        <input id="vg-q" type="text" autocomplete="off" spellcheck="false" enterkeyhint="search"
          placeholder="Artist, album, kanal eller bok" value="${esc(state.q)}" aria-controls="vg-res">
        <kbd>Esc</kbd>
      </label>
      <div class="vg-pal__res" id="vg-res"></div>
      <footer class="vg-pal__foot"><span><kbd>↑</kbd><kbd>↓</kbd> velg</span><span><kbd>Enter</kbd> spill</span>
        <span><kbd>→</kbd> fest på veggen</span><span><kbd>Esc</kbd> lukk</span></footer>
    </div>`;
  const q = document.getElementById("vg-q") as HTMLInputElement;
  q.addEventListener("input", () => { state.q = q.value; queueSearch(); });
  renderResults();
  q.focus();
  q.setSelectionRange(q.value.length, q.value.length);
}

function closePalette(): void {
  if (!state.open) return;
  state.open = false;
  palHost.innerHTML = "";
  home.inert = false;
  dock.inert = false;
  if (state.fresh.size) renderWall();
  const back = state.returnTo ? document.querySelector<HTMLElement>(`[data-key="${CSS.escape(state.returnTo)}"]`) : null;
  focus(back ?? firstOnWall());
}

let searchTimer: ReturnType<typeof setTimeout> | undefined;
let inflight: AbortController | null = null;
function queueSearch(): void {
  clearTimeout(searchTimer);
  const q = state.q.trim();
  if (!q) { inflight?.abort(); state.results = []; state.searching = false; renderResults(); return; }
  state.searching = true;
  renderResults();
  searchTimer = setTimeout(async () => {
    inflight?.abort();
    const ctl = (inflight = new AbortController());
    const results = await api.search(q, ctl.signal);
    if (ctl.signal.aborted || q !== state.q.trim()) return;
    state.results = results;
    state.searching = false;
    renderResults();
  }, 220);
}

function resultRow(key: string, uri: string, cover: api.Cover | null, title: string, sub: string, kind: string, pinBtn: string, round = false): string {
  return `<div class="vg-row">
    <button class="vg-row__main" type="button" data-key="${esc(key)}" data-play="${esc(uri)}"${isPlaying(uri) ? " data-playing" : ""}>
      <span class="vg-row__art${round ? " vg-row__art--round" : ""}">${art(cover, title, round ? "round" : "small")}</span>
      <span class="vg-row__txt"><b>${esc(title)}</b><small>${esc(sub)}</small></span>
      <span class="vg-row__kind">${esc(kind)}</span>
    </button>${pinBtn}</div>`;
}

function renderResults(): void {
  const res = document.getElementById("vg-res");
  if (!res) return;
  const q = state.q.trim();
  const mine = [...state.shelves.radio, ...state.shelves.podcast, ...state.shelves.audiobook].filter((it) => matchesShelf(q, it));
  let html = "";
  if (!q) {
    html = `<p class="vg-pal__hint">Skriv navnet på en artist, et album, en radiokanal eller en bok.</p>`;
  } else {
    const albums = state.results.map((r) => {
      byUri.set(r.uri, { kind: "album", album: r });
      const pinBtn = `<button class="vg-pin" type="button" data-key="p:${esc(r.uri)}" data-pin="${esc(r.uri)}"${r.pinned ? " data-on" : ""}>
        ${r.pinned ? `${I.check}På veggen` : `${I.plus}Fest på veggen`}</button>`;
      return resultRow(`r:${r.uri}`, r.uri, r.cover, r.title, [r.artist, r.year].filter(Boolean).join(" · "), KIND_NAME.album, pinBtn);
    });
    const group = (h: string, rows: string[]) => rows.length ? `<h3 class="vg-pal__h">${h}</h3>${rows.join("")}` : "";
    const kinds = (k: api.ShelfKind) => mine.filter((it) => it.kind === k).map((it) => {
      byUri.set(it.uri, { kind: "listen", item: it });
      return resultRow(`r:${it.uri}`, it.uri, it.cover, it.title, lineFor(it), KIND_NAME[k], `<span class="vg-pin vg-pin--none"></span>`, k === "radio");
    });
    html = group("Musikk", albums) + group("Radio", kinds("radio")) + group("Hørespill og podkast", kinds("podcast")) + group("Lydbøker", kinds("audiobook"));
    if (!html) {
      html = state.searching
        ? `<p class="vg-pal__hint vg-pal__hint--busy">Leter etter «${esc(q)}» …</p>`
        : `<p class="vg-pal__hint">Fant ingenting som heter «${esc(q)}».</p>`;
    }
  }
  keepFocus(res, () => { res.innerHTML = html; });
}

function paletteKey(e: KeyboardEvent): void {
  const act = document.activeElement as HTMLElement | null;
  const input = document.getElementById("vg-q") as HTMLInputElement | null;
  const rows = Array.from(document.querySelectorAll<HTMLElement>(".vg-row__main"));
  if (e.key === "Escape") { e.preventDefault(); closePalette(); return; }
  if (act === input) {
    // While a new query is on its way the rows below are the old query's: stay in the field.
    if (state.searching && (e.key === "ArrowDown" || e.key === "Enter")) { e.preventDefault(); return; }
    if (e.key === "ArrowDown" || (e.key === "Enter" && rows.length)) { e.preventDefault(); focus(rows[0]); }
    return;
  }
  const row = act?.closest(".vg-row");
  const i = row ? rows.indexOf(row.querySelector<HTMLElement>(".vg-row__main")!) : -1;
  if (e.key === "ArrowDown") { e.preventDefault(); focus(rows[i + 1] ?? rows[i]); return; }
  if (e.key === "ArrowUp") { e.preventDefault(); if (i <= 0) input?.focus(); else focus(rows[i - 1]); return; }
  if (e.key === "ArrowRight") { e.preventDefault(); focus(row?.querySelector<HTMLElement>("button.vg-pin")); return; }
  if (e.key === "ArrowLeft") { e.preventDefault(); focus(row?.querySelector<HTMLElement>(".vg-row__main")); return; }
  // Typing anywhere in the palette types into the field.
  if (input && e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) input.focus();
  if (input && e.key === "Backspace") input.focus();
}

// ── input ────────────────────────────────────────────────────────────
app.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-play],[data-pin],[data-toggle],[data-next],[data-open-search],[data-open-tema],[data-close]");
  if (!t) return;
  if (t.dataset.close !== undefined) return closePalette();
  if (t.dataset.openTema !== undefined) return openTema();
  if (t.dataset.openSearch !== undefined) return openPalette();
  if (t.dataset.toggle !== undefined) return togglePause();
  if (t.dataset.next !== undefined) return next();
  if (t.dataset.pin) {
    const r = state.results.find((x) => x.uri === t.dataset.pin);
    if (r) { pin(r); renderResults(); }
    return;
  }
  if (t.dataset.play) {
    const uri = t.dataset.play;
    if (state.open) {
      // From the palette: play, close, and land on the record if it is on her wall.
      const onWall = wallAlbums().some((a) => a.uri === uri) || state.shelves.radio.concat(state.shelves.podcast, state.shelves.audiobook).some((x) => x.uri === uri);
      state.returnTo = onWall ? `${byUri.get(uri)?.kind === "album" ? "a" : "l"}:${uri}` : state.returnTo;
      play(uri);
      closePalette();
    } else {
      play(uri);
    }
  }
});

const VOL_UP = new Set(["+", "=", "AudioVolumeUp"]);
const VOL_DOWN = new Set(["-", "_", "AudioVolumeDown"]);

document.addEventListener("keydown", (e) => {
  const was = rest;
  wake();
  if (state.open) return paletteKey(e);
  if (temaOpen) return temaKey(e);
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  // From the listening scene the first key only brings the wall back — except the ones that
  // answer the music itself, which work from anywhere.
  if (was === "lytt" && !(e.key === " " || VOL_UP.has(e.key) || VOL_DOWN.has(e.key))) { e.preventDefault(); return; }
  if (e.key === "/" || e.key === "s" || e.key === "S") { e.preventDefault(); openPalette(); return; }
  if (e.key === "t" || e.key === "T") { e.preventDefault(); openTema(); return; }
  if (e.key === " ") { e.preventDefault(); togglePause(); return; }
  if (VOL_UP.has(e.key)) { e.preventDefault(); setStep(1); return; }
  if (VOL_DOWN.has(e.key)) { e.preventDefault(); setStep(-1); return; }
  if (e.key === "Escape") {
    e.preventDefault();
    document.getElementById("vg-wall")!.scrollTo({ top: 0, behavior: "smooth" });
    focus(firstOnWall());
    return;
  }
  const d = DIRS[e.key];
  if (!d) return;
  e.preventDefault();
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !cur.hasAttribute("data-nav")) { focus(firstOnWall()); return; }
  focus(nearest(d, vg(), cur));
});
// Space must not also press the focused button on its way up.
document.addEventListener("keyup", (e) => { if (e.key === " " && !state.open) e.preventDefault(); });
document.addEventListener("focusin", () => tint());

// ── themes: hers to choose ───────────────────────────────────────────
const TEMA_KEY = "veggen.tema";
let tema: TemaId = "puss";
let temaOpen = false;
let temaBefore: TemaId = "puss";

function applyTema(id: TemaId): void {
  document.documentElement.dataset.tema = id;
}

function openTema(): void {
  if (temaOpen || state.open) return;
  temaOpen = true;
  temaBefore = tema;
  state.returnTo = (document.activeElement as HTMLElement | null)?.dataset.key ?? null;
  home.inert = true;
  dock.inert = true;
  temaHost.innerHTML = `<div class="vg-scrim vg-scrim--clear" data-close-tema></div>
    <div class="vg-tema" role="dialog" aria-modal="true" aria-labelledby="vg-tema-h">
      <h2 class="vg-tema__h" id="vg-tema-h">Hvilken farge skal veggen ha?</h2>
      <div class="vg-tema__row" role="radiogroup" aria-labelledby="vg-tema-h">${TEMA.map((t) => `
        <button class="vg-swatch" type="button" role="radio" data-tema="${t.id}" data-pick-tema="${t.id}"
          aria-checked="${t.id === tema}"${t.id === tema ? " data-on" : ""}>
          <span class="vg-swatch__wall" aria-hidden="true"><i></i><i></i><i></i><b></b></span>
          <span class="vg-swatch__name">${esc(t.name)}</span>
        </button>`).join("")}
      </div>
      <footer class="vg-tema__foot"><span><kbd>←</kbd><kbd>→</kbd> prøv</span><span><kbd>Enter</kbd> velg</span><span><kbd>Esc</kbd> angre</span></footer>
    </div>`;
  temaHost.querySelector<HTMLElement>(`[data-pick-tema="${tema}"]`)?.focus();
}

/** keep: she chose what she is looking at. Otherwise the wall goes back to what it was. */
function closeTema(keep: boolean): void {
  if (!temaOpen) return;
  temaOpen = false;
  if (keep) {
    tema = (document.documentElement.dataset.tema as TemaId) ?? tema;
    try { localStorage.setItem(TEMA_KEY, tema); } catch { /* the parent's default next time */ }
  } else {
    applyTema(temaBefore);
  }
  temaHost.innerHTML = "";
  home.inert = false;
  dock.inert = false;
  const back = state.returnTo ? document.querySelector<HTMLElement>(`[data-key="${CSS.escape(state.returnTo)}"]`) : null;
  focus(back ?? firstOnWall());
  tint();
}

function temaKey(e: KeyboardEvent): void {
  const all = Array.from(temaHost.querySelectorAll<HTMLElement>("[data-pick-tema]"));
  const i = all.indexOf(document.activeElement as HTMLElement);
  if (e.key === "Escape" || e.key === "t" || e.key === "T") { e.preventDefault(); closeTema(false); return; }
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); closeTema(true); return; }
  const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!d) return;
  e.preventDefault();
  const n = all[Math.max(0, Math.min(all.length - 1, (i < 0 ? 0 : i) + d))];
  n.focus();
}

// Trying a theme is looking at it: focus (by key or by mouse) paints the wall.
temaHost.addEventListener("focusin", (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>("[data-pick-tema]")?.dataset.pickTema as TemaId | undefined;
  if (id) applyTema(id);
});
temaHost.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (t.closest("[data-close-tema]")) return closeTema(false);
  const sw = t.closest<HTMLElement>("[data-pick-tema]");
  if (sw) { applyTema(sw.dataset.pickTema as TemaId); closeTema(true); }
});

// ── rest ─────────────────────────────────────────────────────────────
let lastInputAt = Date.now();
let rest: Rest = "awake";

function setRest(r: Rest): void {
  if (r === rest) return;
  const from = rest;
  rest = r;
  if (from === "drift") settleHome();
  if (r === "lytt") { renderLytt(); tintFromDock(); }
  vg().dataset.rest = r;
  if (r === "awake") tint();
}

/** Leaving the drift: ease the wall home from wherever the breath had it, never a jump. */
function settleHome(): void {
  const now = getComputedStyle(home).transform;
  if (!now || now === "none") return;
  home.animate([{ transform: now }, { transform: "none" }], { duration: 650, easing: "cubic-bezier(.16, 1, .3, 1)" });
}

function wake(): void {
  lastInputAt = Date.now();
  setRest("awake");
}

/** `?hvile=drift` or `?hvile=lytt` holds the wall at rest, for screenshots and for the parent to look. */
const restPin = new URLSearchParams(location.search).get("hvile");

function checkRest(): void {
  if (restPin === "drift" || restPin === "lytt") return setRest(restPin);
  setRest(restFor(Date.now() - lastInputAt, shown().state === "playing", state.open || temaOpen));
}

let lyttShape = "";
function renderLytt(): void {
  const np = shown();
  const shape = `${np.uri}|${np.title}|${np.sub}|${np.cover?.lg ?? ""}|${!!np.duration}`;
  if (shape === lyttShape) return;
  lyttShape = shape;
  lyttHost.innerHTML = np.state === "idle" ? "" : `
    <div class="vg-lytt__rec">${art(np.cover, np.title, np.cover ? "wall" : "small")}</div>
    <div class="vg-lytt__txt"><b>${esc(np.title)}</b><small>${esc(np.sub)}</small>
      ${np.duration ? `<span class="vg-lytt__bar"><i data-lytt-bar></i></span>` : `<span class="vg-lytt__live"><i></i>Direkte</span>`}</div>`;
  tick();
}

/** Where the rings leave from: the record in the listening scene, or its sleeve on the wall. */
function ringOrigin(): { x: number; y: number } | null {
  const el = rest === "lytt"
    ? lyttHost.querySelector<HTMLElement>(".vg-lytt__rec")
    : document.querySelector<HTMLElement>(".vg-cover[data-playing], .vg-radio[data-playing] .vg-radio__art");
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

for (const ev of ["pointermove", "pointerdown", "wheel"] as const) {
  document.addEventListener(ev, () => wake(), { passive: true });
}

// ── light ────────────────────────────────────────────────────────────
function applyLight(): void {
  document.documentElement.dataset.lys = lightFor(location.search, new Date());
}

// ── boot ─────────────────────────────────────────────────────────────
applyLight();
setInterval(applyLight, 60_000);

try { tema = temaFor(localStorage.getItem(TEMA_KEY), location.search); } catch { tema = temaFor(null, location.search); }
applyTema(tema);
setInterval(checkRest, 1000);
startSilk({
  canvas: document.getElementById("vg-silk") as HTMLCanvasElement,
  origin: ringOrigin,
  stage: () => (rest === "lytt" ? "lytt" : "wall"),
  wallLine: () => {
    const r = grid.getBoundingClientRect();
    const top = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight * 0.75);
    return bottom > top ? (top + bottom) / 2 : innerHeight * 0.4;
  },
  palette: vg(),
});

void (async () => {
  // Served only to her profile (server/home.ts); a stale tab on another profile goes home.
  const p = await api.profile();
  if (p && !(p.gate === "open-with-review" && p.text && p.search)) { location.replace("/"); return; }

  try {
    const saved = Number(localStorage.getItem(STEP_KEY));
    if (Number.isInteger(saved) && saved >= 0 && saved <= api.VOLUME_STEPS && localStorage.getItem(STEP_KEY) !== null) state.step = saved;
    else throw new Error("unset");
  } catch {
    const cfg = await api.speakerConfig();
    if (cfg && cfg.ceiling > 0) state.step = Math.max(1, Math.round((cfg.start / cfg.ceiling) * api.VOLUME_STEPS));
  }

  const [w, s] = await Promise.all([api.wall(), api.shelves()]);
  // null (unreachable) is not an empty wall: no "Veggen er tom" for a server that is restarting.
  state.wall = w;
  if (!w) setTimeout(() => void refreshWall(), 3000);
  state.shelves = s;
  renderWall();
  renderLower();
  await poll();
  focus(firstOnWall());
  tint();

  setInterval(() => { if (!document.hidden) void poll(); }, 2500);
  setInterval(() => { if (!document.hidden) tick(); }, 1000);
  setInterval(() => { if (!document.hidden) void refreshWall(); }, 60_000);
  setInterval(() => { if (!document.hidden) void refreshShelves(); }, 5 * 60_000);

  // Review hooks for the parent and for screenshots: ?q= opens search with a query.
  const q = new URLSearchParams(location.search).get("q");
  if (q !== null) { state.q = q; openPalette(); queueSearch(); }
})();
