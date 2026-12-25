/**
 * The play page (PROTOTYPE, served at /games/play?rom=<id>&back=<path>; docs/plans/2026-12-25-own-player.md):
 * a game from the games room, and the way home. The console runs in this page (core.ts).
 *
 *   - **Home**: Esc; the house in the corner, held; Select+Start or the Home button held on a pad.
 *     It keeps his place first, so home is never a loss, and next time he is where he was.
 *   - **Pause**: Space, a tap on the game, or a pad that goes away in the middle. Three pictures: play
 *     on, from the beginning (held, as it lets go of his place), home.
 *   - **Volume**: + and −, the kiosk's own steps and limit, on the videos' curve.
 *   - **Nobody there** for ten minutes: it keeps his place and goes home, and the screen may go dark.
 *   - **Bedtime**: a moon five minutes before, then it keeps his place and goes home.
 *   - **When something fails**: a sleeping picture and the way home. Never code, never a black screen.
 */
import { keepAwake } from "../awake.ts";
import { PAUSE_PAD, isPad, padKeys } from "../gamepad.ts";
import { MOON, NIGHT_EVERY_MS, askNight, soonLine } from "../night.ts";
import { blocksFor } from "../playback.ts";
import { speaker, speakerConfig } from "../speaker.ts";
import { volumeGain } from "../studio/engine.ts";
import { keepTheScreenOurs, startCore, throughOurVolume, unpack, type Core } from "./core.ts";
import { HOLD_PAD_MS, HOLD_TOUCH_MS, backHeld, backTo, createHold } from "./hold.ts";
import { createPlayers, keyButton } from "./players.ts";
import { coreId, openPlace, packPlace } from "./save.ts";

type Playing = { game: { id: number; name: string; platform: string; cover: string | null }; core: string; ext: string; saved: string | null; words: boolean };

const STEPS = 7;
const NOBODY_MS = 10 * 60_000, KEEP_EVERY_MS = 2 * 60_000;
/** A game that has not come by now does not come. */
const GIVE_UP_MS = 45_000;
/** The box he chose stands there at least this long, or it only flashes by. */
const SPLASH_MS = 900;

const HOUSE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5 12 3l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>`;
const PLAY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.53.85l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5Z"/></svg>`;
const AGAIN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.7 5h2.2A5 5 0 1 0 12 7v3.2L6.8 6 12 1.8z"/></svg>`;
const RING = `<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="ring__bg" cx="50" cy="50" r="44"/><circle class="ring__fg" cx="50" cy="50" r="44" pathLength="1"/></svg>`;
/** Select and Start, drawn: two small pills, the way they sit on every pad. */
const PADKEYS = `<svg viewBox="0 0 120 60" aria-hidden="true"><rect x="10" y="22" width="40" height="16" rx="8"/><path d="M76 20 L104 30 L76 40 Z"/></svg>`;
/** A game cartridge, asleep. */
const ASLEEP = `<svg viewBox="0 0 200 170" aria-hidden="true"><path d="M40 40a10 10 0 0 1 10-10h100a10 10 0 0 1 10 10v100h-14v16H54v-16H40z" fill="#3a3550"/><rect x="56" y="48" width="88" height="66" rx="6" fill="#57507a"/>
  <path d="M74 82q9 9 18 0M108 82q9 9 18 0" fill="none" stroke="#e9e3ff" stroke-width="5" stroke-linecap="round"/><path d="M94 98q6 5 12 0" fill="none" stroke="#e9e3ff" stroke-width="4" stroke-linecap="round"/>
  <g fill="none" stroke="#ffd23f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M166 40h14l-14 16h14"/><path d="M182 12h11l-11 13h11"/></g></svg>`;
const KEYS = `<div class="keys" aria-hidden="true"><span class="keys__cross"><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd></span><span class="keys__two"><kbd>Z</kbd><kbd>X</kbd></span><span class="keys__start"><kbd>Enter</kbd></span></div>`;

const q = new URLSearchParams(location.search);
const romId = Number(q.get("rom"));
const back = backTo(q.get("back"));
const root = document.getElementById("app")!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

let mode: "loading" | "playing" | "paused" | "asleep" | "leaving" = "loading";
let playing: Playing | null = null, core: Core | null = null, made = "";
let used = performance.now();
let players = createPlayers("");

// Before the core: the page's own wish for a lit screen, then the core's is taken from it.
keepAwake(() => (mode === "loading" || mode === "playing" || mode === "paused") && performance.now() - used < NOBODY_MS);
keepTheScreenOurs();
const sound = throughOurVolume();

// ── home ──────────────────────────────────────────────────────────────
async function goHome(): Promise<void> {
  if (mode === "leaving") return;
  const was = mode;
  mode = "leaving";
  root.classList.add("is-leaving");
  sound.suspend();
  if (was === "playing") await snap();
  core?.pause(true);
  if (was === "playing" || was === "paused") await Promise.race([keep(), wait(3000)]);
  // replace, not assign: the kiosk has no back button, and history must not lead into the game again.
  location.replace(back);
}

/** Nothing to play: a picture, and home by itself if nobody presses. */
function asleep(why: string): void {
  if (mode === "leaving" || mode === "asleep") return;
  console.warn(`[play] ${why}`);
  mode = "asleep";
  core?.pause(true); sound.suspend();
  root.classList.remove("is-playing", "is-paused");
  root.classList.add("is-asleep");
  $(".pause").hidden = true;
  $(".asleep").hidden = false;
  $("[data-asleep]").focus();
  setTimeout(() => void goHome(), 15_000);
}

// ── his place ─────────────────────────────────────────────────────────
/** What was on the screen, small, for the box on the shelf. */
let picture: Blob | null = null;
/** Taken in the same frame as the core drew it: a moment later the canvas is empty. A game stands in the middle, 4 to 3. */
const snap = (): Promise<void> => Promise.race([wait(250), new Promise<void>((done) => requestAnimationFrame(() => {
  try {
    const from = $<HTMLCanvasElement>("#canvas"), to = Object.assign(document.createElement("canvas"), { width: 240, height: 180 });
    const w = Math.min(from.width, from.height * 4 / 3), h = w * 3 / 4;
    to.getContext("2d")!.drawImage(from, (from.width - w) / 2, (from.height - h) / 2, w, h, 0, 0, 240, 180);
    to.toBlob((b) => { picture = b; done(); }, "image/webp", 0.8);
  } catch { done(); }
}))]);

let keeping: Promise<void> | null = null, keptAt = performance.now();
/** One at a time. A failed one is tried again at the next: he loses minutes, not the game. */
function keep(): Promise<void> {
  if (keeping) return keeping;
  if (!core || !playing) return Promise.resolve();
  keptAt = performance.now();
  let place;
  try { place = { state: core.state(), battery: core.battery() }; } catch (e) { console.warn("[play] keep:", e); return Promise.resolve(); }
  if (!place.state && !place.battery) return Promise.resolve();
  const url = `/api/games/${playing.game.id}/save`;
  const shot = picture;
  return keeping = packPlace(place)
    .then((data) => fetch(url, {
      method: "PUT", headers: { "content-type": "application/octet-stream", "x-core": made, "x-picture": String(shot?.size ?? 0) },
      body: new Blob([...(shot ? [shot] : []), data as Uint8Array<ArrayBuffer>]), signal: AbortSignal.timeout(10_000),
    }))
    .then(async (r) => { await r.arrayBuffer(); if (!r.ok) console.warn(`[play] keep: ${r.status}`); })
    .catch((e) => console.warn("[play] keep:", e))
    .finally(() => { keeping = null; });
}

// ── pause ─────────────────────────────────────────────────────────────
async function pause(): Promise<void> {
  if (mode !== "playing" || !core) return;
  letGo();
  mode = "paused";
  sound.suspend();
  root.classList.add("is-paused");
  $(".pause").hidden = false;
  $("[data-on]").focus();
  await snap();                                             // one more picture of the game, then it stands
  if ((mode as string) !== "paused") return;                // he was quick: it plays on, or is on its way home
  core.pause(true);
  void keep();
}
function playOn(): void {
  if (mode !== "paused" || !core) return;
  mode = "playing";
  root.classList.remove("is-paused");
  $(".pause").hidden = true;
  (document.activeElement as HTMLElement | null)?.blur();
  sound.resume(); core.pause(false);
}
function fromTheStart(): void {
  if (mode !== "paused") return;
  playOn();
  core?.again();
}

// ── the buttons of the game ───────────────────────────────────────────
const keysDown = new Map<string, number>();
function letGo(): void {
  for (const p of players.release()) core?.press(p.player, p.button, p.value);
  for (const b of keysDown.values()) core?.press(0, b, 0);
  keysDown.clear();
}
function use(): void { used = performance.now(); if (mode === "playing") sound.resume(); }

addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  use();
  const k = e.key;
  if (mode === "asleep") { e.preventDefault(); if (!e.repeat) void goHome(); return; }
  if (k === "Escape") { e.preventDefault(); if (!e.repeat) void goHome(); return; }
  if (k === "+" || k === "=" || k === "AudioVolumeUp") { e.preventDefault(); return louder(1); }
  if (k === "-" || k === "_" || k === "AudioVolumeDown") { e.preventDefault(); return louder(-1); }
  if (k === " ") { e.preventDefault(); if (!e.repeat) void (mode === "paused" ? playOn : pause)(); return; }
  if (mode === "paused") {
    e.preventDefault();
    // A pad's Enter is made here (gamepad.ts), and the browser clicks nothing for it. The one that is held has its own.
    if (k === "Enter" && !e.repeat) { const f = document.activeElement; if (f instanceof HTMLElement && f.matches("[data-on],[data-home]")) f.click(); }
    const all = Array.from(root.querySelectorAll<HTMLElement>(".pause button")), at = all.indexOf(document.activeElement as HTMLElement);
    if (k === "ArrowLeft" || k === "ArrowRight") all[Math.max(0, Math.min(all.length - 1, at + (k === "ArrowRight" ? 1 : -1)))]!.focus();
    return;
  }
  const b = playing ? keyButton(playing.game.platform, e.code) : null;
  if (b === null) { if (k === "Tab") e.preventDefault(); return; }
  e.preventDefault();
  if (mode !== "playing" || e.repeat) return;
  keysDown.set(e.code, b);
  core?.press(0, b, 1);
});
addEventListener("keyup", (e) => {
  const b = keysDown.get(e.code);
  if (b === undefined) return;
  keysDown.delete(e.code);
  // Two keys can be the same button: it is up when both are.
  if (![...keysDown.values()].includes(b)) core?.press(0, b, 0);
});
addEventListener("blur", letGo);
document.addEventListener("visibilitychange", () => { if (document.hidden) void pause(); });

const pads = () => { try { return Array.from(navigator.getGamepads?.() ?? []); } catch { return []; } };
/** The pads are asked, they don't tell. While he plays with every picture, else now and then. */
function watchPads(ring: HTMLElement): void {
  const hold = createHold(HOLD_PAD_MS);
  const look = () => {
    if (mode === "leaving") return;
    const now = pads();
    if (mode === "playing") {
      const { pressed, lost } = players.look(now);
      for (const p of pressed) { if (p.value) use(); core?.press(p.player, p.button, p.value); }
      if (lost) void pause();                                      // flat, or carried off: the game waits
    }
    const { progress, done } = hold.update(backHeld(now.filter(isPad)), performance.now());
    ring.style.setProperty("--p", String(progress));
    // Shown only once the hold is clearly meant: a quick Start+Select for a game's own menu stays invisible.
    ring.classList.toggle("is-on", progress > 0.12);
    if (done) return void goHome();
    if (mode === "playing") requestAnimationFrame(look); else setTimeout(look, 40);
  };
  look();
  // Paused, a pad steers the three pictures.
  padKeys(PAUSE_PAD, () => mode === "paused" || mode === "asleep", use);
}

// ── the volume ────────────────────────────────────────────────────────
let step = 3, top = 50, volumeAt = -Infinity, hideVolume = 0;
function hear(): void { const c = top / 100; sound.set(volumeGain((step / STEPS) * c, 0, c)); }
/** The speaker's own level is the truth (a parent's phone, a new limit in /admin), but not just after his own press. */
async function askVolume(): Promise<void> {
  const c = await speakerConfig();
  if (performance.now() - volumeAt < 5000 || !c || !(c.ceiling > 0)) return;
  top = c.ceiling;
  step = blocksFor(typeof c.level === "number" ? c.level : c.start, top, STEPS);
  hear();
}
function louder(by: number): void {
  const to = Math.max(0, Math.min(STEPS, step + by));
  const bar = $(".vol");
  if (to !== step) { step = to; volumeAt = performance.now(); hear(); void speaker.volume(step, STEPS); }
  bar.querySelectorAll("i").forEach((d, i) => d.toggleAttribute("data-on", i < step));
  bar.classList.add("is-on");
  clearTimeout(hideVolume);
  hideVolume = window.setTimeout(() => bar.classList.remove("is-on"), 1500);
}

// ── things that are held ──────────────────────────────────────────────
/** A button that must be held: its ring fills, then `done`. Let go early and it empties again. By finger, mouse, Enter or a pad. */
function holdable(btn: HTMLButtonElement, done: () => void): void {
  const hold = createHold(HOLD_TOUCH_MS);
  let raf = 0, down = false;
  const tick = () => {
    const now = hold.update(down, performance.now());
    btn.style.setProperty("--p", String(now.progress));
    if (now.done) { up(); return done(); }
    if (down) raf = requestAnimationFrame(tick);
  };
  const begin = () => { down = true; btn.classList.add("is-held"); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
  const up = () => { down = false; btn.classList.remove("is-held"); hold.update(false, performance.now()); btn.style.setProperty("--p", "0"); };
  btn.addEventListener("pointerdown", (e) => { e.preventDefault(); use(); btn.setPointerCapture(e.pointerId); begin(); });
  for (const t of ["pointerup", "pointercancel", "lostpointercapture", "blur", "keyup"]) btn.addEventListener(t, up);
  btn.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.repeat) begin(); });
}

// ── the start ─────────────────────────────────────────────────────────
async function bytes(url: string): Promise<Uint8Array> {
  const r = await fetch(url, { signal: AbortSignal.timeout(GIVE_UP_MS) });
  const d = new Uint8Array(await r.arrayBuffer());
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return d;
}
/** Where he was, if this very emulator made it. Anything else is no place. */
async function placeOf(id: number): Promise<Awaited<ReturnType<typeof openPlace>>> {
  const r = await fetch(`/api/games/${id}/save`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  const d = new Uint8Array(await r.arrayBuffer());
  if (r.status !== 200) return null;
  const place = await openPlace(d);
  if (place && r.headers.get("x-core") !== made) place.state = null;     // the battery any core can read
  return place;
}

function draw(): void {
  root.innerHTML = `
    <div class="screen"><canvas id="canvas"></canvas></div>
    <div class="splash"><i class="splash__dots" aria-hidden="true"><b></b><b></b><b></b></i></div>
    <button class="home" type="button" tabindex="-1" aria-label="Hjem (hold inne)">${RING}${HOUSE}</button>
    <section class="pause" hidden aria-label="Pause">
      <div class="pause__row">
        <button type="button" data-on aria-label="Spill videre">${PLAY}<span>Spill videre</span></button>
        <button type="button" data-again aria-label="Start på nytt (hold inne)">${RING}${AGAIN}<span>Start på nytt<small>hold inne</small></span></button>
        <button type="button" data-home aria-label="Hjem">${HOUSE}<span>Hjem</span></button>
      </div>
      ${KEYS}
    </section>
    <section class="asleep" hidden aria-label="Spillet sover">${ASLEEP}<p>Spillet sover nå. Prøv et annet.</p><button type="button" data-asleep aria-label="Hjem">${HOUSE}</button></section>
    <div class="moon" role="status">${MOON}<span></span></div>
    <div class="vol" aria-hidden="true">${"<i></i>".repeat(STEPS)}</div>
    <div class="padhold" aria-hidden="true">${RING}<span class="padhold__house">${HOUSE}</span><span class="padhold__keys">${PADKEYS}</span></div>`;
  holdable($<HTMLButtonElement>(".home"), () => void goHome());
  holdable($<HTMLButtonElement>("[data-again]"), fromTheStart);
  $("[data-on]").addEventListener("click", playOn);
  $("[data-home]").addEventListener("click", () => void goHome());
  $(".screen").addEventListener("click", () => { use(); void pause(); });
  $(".pause").addEventListener("click", (e) => { use(); if (e.target === e.currentTarget) playOn(); });
  $(".asleep").addEventListener("click", () => void goHome());
  let quiet = 0;
  addEventListener("pointermove", () => {
    root.classList.add("has-mouse"); clearTimeout(quiet);
    quiet = window.setTimeout(() => root.classList.remove("has-mouse"), 2500);
  });
  watchPads($(".padhold"));
}

async function start(): Promise<void> {
  const since = performance.now();
  setTimeout(() => { if (mode === "loading") asleep("it took too long"); }, GIVE_UP_MS);
  void askVolume();
  const r = await fetch(`/api/games/${romId}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const d = await r.json() as Playing;
  if (!r.ok) throw new Error(`game ${romId}: ${r.status}`);
  playing = d; players = createPlayers(d.game.platform);
  root.classList.toggle("has-words", d.words);
  if (d.game.cover) {
    const img = Object.assign(new Image(), { className: "splash__cover", alt: "", src: d.game.cover });
    img.addEventListener("error", () => img.remove());
    $(".splash").prepend(img);
  }
  const [packed, rom] = await Promise.all([bytes(`/games/emu/${d.core}.data`), bytes(`/games/rom/${d.game.id}`)]);
  made = coreId(d.core, packed);
  const [pack, place] = await Promise.all([unpack(packed, "/games/emu/unpack.js"), d.saved ? placeOf(d.game.id).catch(() => null) : null]);
  if (mode !== "loading") return;                            // he went home, or it gave up
  core = await startCore({ pack, rom, ext: d.ext, canvas: $<HTMLCanvasElement>("#canvas"), battery: place?.battery ?? null });
  if (place?.state) core.restore(place.state);
  await wait(Math.max(0, SPLASH_MS - (performance.now() - since)));
  if ((mode as string) !== "loading") return core.pause(true);
  mode = "playing"; keptAt = used = performance.now();
  root.classList.add("is-playing");
  sound.resume();
  await askVolume(); hear();
}

// A core that has fallen over throws from its own loop, and the picture stands. His place is the last one kept, not this one.
addEventListener("error", (e) => {
  if (mode === "playing" && (e.error instanceof WebAssembly.RuntimeError || /Aborted/.test(e.message))) asleep(`the core fell over: ${e.message}`);
});
let framesThen = -1, still = 0;
setInterval(() => {
  if (mode !== "playing" && mode !== "paused") return;
  const now = performance.now();
  if (mode === "playing" && core && !document.hidden) {
    const f = core.frames();
    still = f === framesThen ? still + 1 : 0; framesThen = f;
    if (still >= 2) return asleep("the game stands still");
  }
  if (now - used > NOBODY_MS) return void goHome();
  if (mode === "playing" && now - keptAt > KEEP_EVERY_MS && used > keptAt) void snap().then(keep);
  void askVolume();
}, 10_000);

let noticed = false;
async function heedNight(): Promise<void> {
  const n = await askNight();
  if (!n || mode === "leaving") return;
  if (n.asleep) return void goHome();
  if (n.soon === null) { noticed = false; return; }
  if (noticed) return;
  noticed = true;
  const m = $(".moon");
  m.querySelector("span")!.textContent = playing?.words ? soonLine(n.soon) : "";
  m.classList.add("is-on");
  setTimeout(() => m.classList.remove("is-on"), 8000);
}
setInterval(() => void heedNight(), NIGHT_EVERY_MS);

draw();
void heedNight();
if (!Number.isInteger(romId) || romId <= 0) void goHome();
else start().catch((e) => asleep(String(e)));
