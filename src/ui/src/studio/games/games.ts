/**
 * The studio games: four full-screen scenes (scenes.ts), karaoke (syng.ts), the band studio
 * (band/band.ts) and two learning games (learn/: Telletromma counts, Bokstavbandet sings
 * letters), each the parent's to switch on (`studioGames`, off by default). The direction is
 * .impeccable/decision/games-brief.md:
 *
 *   A game is not drawn on the machine; it replaces it. The machine slides away and the game owns
 *   the screen edge to edge: the scene above, his record's cover as its sky, and the sixteen pads
 *   as a lit strip of keys along the bottom. He hits a pad, something big happens on screen and in
 *   the music at once; every success makes the song bigger. He never reads, never waits, never fails.
 *
 * The record a game plays is his, from his speaker (deck.ts): the demo beat at once, his record's
 * own sound as soon as the kiosk's tape has enough of it, and then the speaker waits until the
 * game ends. Off the kiosk (no tape) the demo beat plays the whole game.
 *
 * Next to the four scenes the shelf holds Syng med (syng.ts), karaoke with ten live voices, which
 * brings its own screen and the same record.
 *
 * The JP-1's pads (all three banks) and the keyboard's keys play the strip, with how hard he hit;
 * the JP-1's first key, the home target, and Esc leave. Leaving is a goodbye show where the scene
 * has one, and a hit during it is an encore.
 */
import "./games.css";
import "./learn/learn.css";
import type { StudioEvent } from "../midi.ts";
import { GameDeck, loadImg, type DeckRecord, type Hold } from "./deck.ts";
import { barSwitch, keyPad } from "./record.ts";
import { VOICE_ICONS, creature, kjempe, konsert, papegoye, remiks, type Scene, type World } from "./scenes.ts";
import { Clock, STYLES, bindSound, ctx, demoSong, retimeAt, startRecord, stopRecord, swapRecordAt } from "./sound.ts";
import { homeButton, takeoverLayer } from "./layer.ts";
import { startSyng } from "./syng.ts";
import { SYNG_ICON } from "./syngart.ts";
import { startBand } from "./band/band.ts";
import { telle } from "./learn/telle.ts";
import { bokstav } from "./learn/bokstav.ts";
import { WINDOWS, afterCall, afterRound, letterQueue, lettersFrom, showsWhere, store, swapOne, telleFrom } from "./learn/progress.ts";

export type GameId = "remiks" | "papegoye" | "kjempe" | "konsert" | "syng" | "band" | "telle" | "bokstav";

/** Bokstavbandet's call ("rop"): a switch of its own in /admin, read every bar, so it works at once. */
export const BOKSTAV_CALL = "bokstavrop";

export interface Devices { pads: boolean; keys: boolean; mic: boolean }

/**
 * Anything on the studio's games shelf: a key with a picture that takes over the screen. The four
 * scene games run through `startTakeover`; a mode with a screen of its own (karaoke, the learning
 * games, …) brings its own `start`, with the same deps and the same `Running` back.
 */
export interface GameDef {
  id: GameId;
  label: string;
  /** The picture on its key: an SVG body for viewBox 0 0 64 64, in the scenes' own colours. */
  icon: string;
  /** Offered only with something to play it on. */
  needs(d: Devices): boolean;
  /** Up over the whole screen, opening out of `from`; null if `cancelled()` before it was up. */
  start(d: TakeoverDeps, from: DOMRect | null | undefined, cancelled: () => boolean): Promise<Running | null>;
}

/** A scene game (scenes.ts) as a shelf entry. */
const scene = (make: (w: World) => Scene): GameDef["start"] => (d, from, cancelled) => startTakeover(make, d, from, cancelled);

const crew = (k: number, x: number, y: number, s: number, c: string) =>
  `<g style="--cc:var(${c})" transform="translate(${x} ${y}) scale(${s})">${creature(k).replace(/<\/?svg[^>]*>/g, "")}</g>`;
const anyHands = (d: Devices) => d.pads || d.keys;

/**
 * The learning games' progress, on this kiosk's page (learn/progress.ts says why not the
 * server). Read when a game starts and written after every round, so a reload loses nothing.
 */
const telleStore = store("telle", telleFrom);
const letterStore = store("letters", (raw) => lettersFrom(raw));

/** Telletromma: the window of numbers moves by itself toward about four easy rounds in five. */
const startTelle: GameDef["start"] = (d, from, cancelled) => {
  let st = telleStore.load();
  return startTakeover((w) => telle(w, {
    window: () => WINDOWS[st.level],
    result: (_n, _himself, stopped) => { st = afterRound(st, stopped); telleStore.save(st); },
  }), d, from, cancelled);
};

/**
 * His name's letters, as the parent typed the name in /admin (the server keeps only the letters).
 * Asked as the game starts, and not waited on for long: with none, Språkløyper's order.
 */
async function nameLetters(): Promise<string> {
  try {
    const r = await fetch("/api/studio/name-letters", { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return "";
    const v = ((await r.json()) as { letters?: unknown }).letters;
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").join("") : "";
  } catch { return ""; }
}

/** Bokstavbandet: four letters at a time, his name's first, then Språkløyper's order; the call only with the parent's switch. */
const startBokstav: GameDef["start"] = async (d, from, cancelled) => {
  const queue = letterQueue(await nameLetters());
  if (cancelled()) return null;
  let st = store("letters", (raw) => lettersFrom(raw, queue)).load();
  return startTakeover((w) => bokstav(w, {
    letters: () => st.set,
    call: () => d.on?.(BOKSTAV_CALL) ?? false,
    showsWhere: (l, n) => showsWhere(st, l, n),
    answered: (l, first) => { st = afterCall(st, l, first); letterStore.save(st); },
    roundDone: () => { st = swapOne(st, queue); letterStore.save(st); return st.set; },
  }), d, from, cancelled);
};
/** The pictures on their keys may use only a numeral or a letter, in the readers' face. */
const glyph = (x: number, y: number, size: number, ch: string, cls = "") =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size="${size}"${cls ? ` class="${cls}"` : ""}>${ch}</text>`;

export const GAMES: readonly GameDef[] = [
  {
    id: "remiks", label: "Remiks", needs: anyHands, start: scene(remiks),
    icon: crew(0, 4, 14, 0.36, "--k1") + crew(2, 24, 6, 0.42, "--k2") + crew(3, 44, 16, 0.34, "--k3"),
  },
  {
    id: "papegoye", label: "Papegøye", needs: anyHands, start: scene(papegoye),
    icon: `<ellipse cx="30" cy="44" rx="14" ry="16" fill="var(--k1)"/><circle cx="32" cy="22" r="12" fill="var(--k1)"/><circle cx="35" cy="20" r="3.5" fill="var(--paper)"/><path d="M42 22c8 0 12 6 10 12-3-3-7-4-11-4z" fill="var(--ink)"/><path d="M18 40c-6 8-4 18 4 22l6-2c-4-6-4-14-2-20z" fill="var(--k2)"/>`,
  },
  {
    id: "kjempe", label: "Kjempe og mus", needs: anyHands, start: scene(kjempe),
    icon: `<rect x="6" y="10" width="30" height="40" rx="13" fill="var(--k1)"/><circle cx="16" cy="24" r="3.5" fill="var(--paper)"/><circle cx="26" cy="24" r="3.5" fill="var(--paper)"/><ellipse cx="48" cy="50" rx="10" ry="6" fill="var(--k2)"/><circle cx="52" cy="42" r="4.5" fill="var(--k2)"/>`,
  },
  {
    id: "konsert", label: "Konsert", needs: anyHands, start: scene(konsert),
    icon: `<polygon points="14,4 22,4 34,46 18,46" fill="var(--k3)" opacity=".6"/><polygon points="42,4 50,4 46,46 30,46" fill="var(--k2)" opacity=".6"/><rect x="8" y="46" width="48" height="8" rx="3" fill="var(--k1)"/><circle cx="32" cy="36" r="8" fill="var(--k1)"/>`,
  },
  // Karaoke for the younger one (syng.ts): a mode with a screen of its own, his voice through ten
  // voices. Only with the studio's microphone: without it there is nothing to sing into.
  { id: "syng", label: "Syng med", needs: (d) => d.mic, start: startSyng, icon: SYNG_ICON },
  {
    // The band studio (band/band.ts): a screen of its own, not a scene. Three of the band over
    // a row of lit clips.
    id: "band", label: "Bandet", needs: anyHands, start: startBand,
    icon: `<circle cx="14" cy="22" r="9" fill="var(--k1)"/><rect x="25" y="8" width="14" height="22" rx="6" fill="var(--k2)"/><ellipse cx="50" cy="22" rx="9" ry="10" fill="var(--k3)"/>`
      + `<rect x="5" y="38" width="16" height="10" rx="3" fill="var(--k1)"/><rect x="24" y="38" width="16" height="10" rx="3" fill="var(--k2)" opacity=".45"/><rect x="43" y="38" width="16" height="10" rx="3" fill="var(--k3)"/>`
      + `<rect x="5" y="51" width="16" height="10" rx="3" fill="var(--k1)" opacity=".45"/><rect x="24" y="51" width="16" height="10" rx="3" fill="var(--k2)"/><rect x="43" y="51" width="16" height="10" rx="3" fill="var(--k3)" opacity=".45"/>`,
  },
  {
    id: "telle", label: "Telletromma", needs: anyHands, start: startTelle,
    icon: `<rect x="3" y="14" width="26" height="40" rx="12" fill="var(--k1)"/><circle cx="11" cy="28" r="3.4" class="ft"/><circle cx="21" cy="28" r="3.4" class="ft"/>`
      + glyph(47, 36, 32, "3") + `<circle cx="36" cy="50" r="4.5" fill="var(--k2)"/><circle cx="47" cy="50" r="4.5" fill="var(--k2)"/><circle cx="58" cy="50" r="4.5" fill="var(--k2)"/>`,
  },
  {
    id: "bokstav", label: "Bokstavbandet", needs: anyHands, start: startBokstav,
    icon: crew(0, 2, 30, 0.26, "--k1") + crew(2, 36, 30, 0.26, "--k2")
      + `<rect x="2" y="2" width="26" height="26" rx="8"/>${glyph(15, 23, 21, "A", "ft")}<rect x="36" y="2" width="26" height="26" rx="8"/>${glyph(49, 23, 21, "B", "ft")}`,
  },
];

let warmed = false;
/**
 * Render the three demo beats before he asks for a game, when the page is idle, so a game opens
 * the moment he taps it instead of after the render (a second or so on the kiosk's laptop).
 * Once per page; studio/index.ts calls it when the shelf has a game on it.
 */
export function warmGames(): void {
  if (warmed) return;
  warmed = true;
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 10_000 }) : setTimeout(fn, 2000));
  for (const s of Object.keys(STYLES) as (keyof typeof STYLES)[]) idle(() => void demoSong(s).catch(() => { /* rendered again when a game asks */ }));
}

/** What a game needs from the studio core (index.ts). */
export interface TakeoverDeps {
  ctx: AudioContext;
  /** Where its sound goes: the engine's `gameIn`. */
  out: AudioNode;
  record: DeckRecord;
  /** The record waits on the speaker while the game plays it. */
  hold: Hold;
  /** The studio's microphone; the record stays quiet while it is open. */
  mic(): Promise<MediaStream>;
  /** Two children: the strip's left eight keys are one, the right eight the other. */
  duet: boolean;
  /** What is plugged in now: the band has a voice track only with the studio's microphone. */
  devices: Devices;
  /** Is this switch of the parent's on now (`studioGames`, e.g. Bokstavbandet's call)? */
  on?(id: string): boolean;
  /** The game is over (he left, or the studio is going): the core forgets it. */
  ended(): void;
  /** Where the scene goes; the page's body by default. */
  root?: HTMLElement;
}

/** A game on screen. */
export interface Running {
  /** A hit from the JP-1 or the keyboard; true when the game took it (the engine stays quiet). */
  input(e: StudioEvent): boolean;
  /** The house: the goodbye show, or at once with `now` (Esc, a second press, the studio leaving). */
  leave(now?: boolean): void;
}

/** How long with nothing played before the scene invites him back. */
const IDLE_MS = 20_000;
const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Start a game over the whole screen. Its scene opens out of the record's window (`from`, the
 * cover's rectangle on the studio screen) and grows to the edges. Resolves once it is up; a
 * game left before then (`cancelled`) never shows.
 */
export async function startTakeover(make: (w: World) => Scene, d: TakeoverDeps, from?: DOMRect | null, cancelled: () => boolean = () => false): Promise<Running | null> {
  bindSound(d.ctx, d.out);
  // His cover is the sky, and its colours are the scene's. The demo beat is ready at once
  // (rendered once per page); his record's own sound follows (deck.ts).
  const [img, deck] = await Promise.all([
    d.record.cover ? loadImg(d.record.cover) : Promise.resolve(null),
    GameDeck.open(d.record, d.hold),
  ]);
  if (cancelled()) { deck.stop(); return null; }

  const root = d.root ?? document.body;
  const { layer, scene } = takeoverLayer(from, img);
  fitKeys(layer);
  root.append(layer);

  const t0 = startRecord(deck.song);
  const clock = new Clock(deck.song.bpm, t0);
  let keys: HTMLElement[] = [];
  let sc: Scene | null = null;
  let glyphs: readonly string[] = [];
  const mics: MediaStream[] = [];
  /** The strip key a pad lights: its group on the voices strip, its column on the letters strip. */
  const keyOf = (i: number) => keys[sc?.strip === "voices" ? Math.floor(i / 4) : sc?.strip === "letters" ? i % 4 : i];

  const world: World = {
    record: deck.song, cover: img ? d.record.cover : null, clock, duet: d.duet,
    lit(i, v) {
      const k = keyOf(i);
      if (!k) return;
      k.style.setProperty("--l", String(v));
      setTimeout(() => k.style.setProperty("--l", "0"), 160);
    },
    call(i, on) { keys[i]?.toggleAttribute("data-call", on); },
    burst(x, y, n = 10) {
      const svg = scene.querySelector<SVGSVGElement>(".fx");
      if (!svg || still()) return;
      for (let k = 0; k < n; k++) {
        const tag = k % 3 === 0 ? "circle" : k % 3 === 1 ? "rect" : "polygon";
        const shape = document.createElementNS("http://www.w3.org/2000/svg", tag);
        const s = 10 + Math.random() * 16;
        if (tag === "circle") shape.setAttribute("r", String(s / 2));
        else if (tag === "rect") { shape.setAttribute("width", String(s)); shape.setAttribute("height", String(s)); shape.setAttribute("x", String(-s / 2)); shape.setAttribute("y", String(-s / 2)); shape.setAttribute("rx", "3"); }
        else shape.setAttribute("points", `0,${-s / 1.6} ${s / 1.7},${s / 2.4} ${-s / 1.7},${s / 2.4}`);
        shape.setAttribute("fill", `var(--c${(k % 3) + 1})`);
        svg.append(shape);
        const a = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 260;
        shape.animate([
          { transform: `translate(${x}px, ${y}px) rotate(0deg) scale(.4)`, opacity: 1 },
          { transform: `translate(${x + Math.cos(a) * dist}px, ${y + Math.sin(a) * dist * 0.7 - 80}px) rotate(${(Math.random() - 0.5) * 540}deg) scale(1)`, opacity: 0 },
        ], { duration: 900 + Math.random() * 500, easing: "cubic-bezier(.16,1,.3,1)" }).onfinish = () => shape.remove();
      }
    },
    shake(px) {
      const el = scene.querySelector<HTMLElement>(".shake") ?? scene.querySelector<HTMLElement>(".stage");
      if (!el || still()) return;
      el.animate([
        { transform: "translate(0,0)" }, { transform: `translate(${-px}px, ${px * 0.6}px)` }, { transform: `translate(${px * 0.7}px, ${-px * 0.4}px)` },
        { transform: `translate(${-px * 0.35}px, ${px * 0.2}px)` }, { transform: "translate(0,0)" },
      ], { duration: 380, easing: "ease-out" });
    },
    labels(g) {
      glyphs = g.slice();
      keys.forEach((k, c) => { const s = k.querySelector(".g"); if (s) s.textContent = glyphs[c] ?? ""; });
    },
    log: (m) => console.info(`[studio] game: ${m}`),
    async mic() {
      const s = await d.mic();
      // Opened after the game ended (the microphone is slow to come): let go at once.
      if (done) { for (const t of s.getTracks()) t.stop(); throw new Error("game over"); }
      mics.push(s);
      return s;
    },
  };
  sc = make(world);

  // His record's own sound arrived: it takes over at the next bar line, the count running on.
  deck.onchange = (song) => {
    if (done) return;
    const sw = barSwitch(clock.t0, clock.bpm, ctx.currentTime, song.bpm, 0.3);
    swapRecordAt(song, sw.at);
    retimeAt(clock, sw.at, song.bpm, sw.t0);
    world.record = song;
  };

  let lastTouch = performance.now(), lastNudge = lastTouch, done = false;
  let leaving: ReturnType<typeof setTimeout> | 0 = 0;
  const hit = (i: number, v: number) => {
    if (done || !sc) return;
    void ctx.resume();
    lastTouch = performance.now();
    if (leaving) {
      // A hit during the goodbye: an encore, the show goes on.
      clearTimeout(leaving); leaving = 0;
      home.removeAttribute("data-leaving");
      sc.encore?.();
    }
    sc.pad(i, v);
  };

  const strip = buildStrip(sc.strip, d.duet, sc.softRight ?? false, hit);
  keys = strip.keys;
  world.labels(glyphs);
  const home = homeButton(() => leave());
  const fx = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  fx.setAttribute("class", "fx");
  scene.append(sc.el, fx, strip.el, home);
  clock.start();
  const idle = setInterval(() => {
    if (leaving) return;
    const now = performance.now();
    if (now - lastTouch > IDLE_MS && now - lastNudge > IDLE_MS) { lastNudge = now; sc?.nudge?.(); }
  }, 500);
  const onResize = () => fitKeys(layer);
  addEventListener("resize", onResize);
  // The scene's clip opens from the cover to the screen, a frame after it is in place.
  requestAnimationFrame(() => requestAnimationFrame(() => layer.setAttribute("data-open", "")));

  function finish(): void {
    if (done) return;
    done = true;
    clearTimeout(leaving); leaving = 0;
    clearInterval(idle);
    removeEventListener("resize", onResize);
    sc?.stop();
    clock.stop();
    stopRecord();
    for (const s of mics) for (const t of s.getTracks()) t.stop();
    deck.stop();   // and the record comes back on his speaker
    layer.removeAttribute("data-open");
    setTimeout(() => layer.remove(), still() ? 0 : 900);
    d.ended();
  }

  function leave(now = false): void {
    if (done) return;
    if (leaving || now || !sc?.finale) { finish(); return; }
    home.setAttribute("data-leaving", "");
    leaving = setTimeout(finish, sc.finale());
  }

  return {
    input(e) {
      if (done) return false;
      if (e.kind === "pad") {
        // The strip mirrors the hand: the key lights as a touch would.
        const k = keyOf(e.index);
        if (k) { k.style.setProperty("--l", "1"); setTimeout(() => k.style.setProperty("--l", "0"), 140); }
        if (sc?.strip === "voices") keys.forEach((x, n) => x.toggleAttribute("data-on", n === Math.floor(e.index / 4)));
        hit(e.index, e.velocity);
        return true;
      }
      if (e.kind === "key") {
        if (e.on) hit(keyPad(e.note), e.velocity);
        return true;
      }
      return false;
    },
    leave,
  };
}

/** The strip of sixteen keys (or four wide ones: Papegøye's voices, Bokstavbandet's letters) along the bottom. */
function buildStrip(kind: Scene["strip"], duet: boolean, softRight: boolean, hit: (i: number, v: number) => void): { el: HTMLElement; keys: HTMLElement[] } {
  const el = html(`<div class="strip${kind === "pads" ? "" : ` ${kind}`}"${duet && kind === "pads" ? " data-duet" : ""}></div>`);
  const keys: HTMLElement[] = [];
  for (let g = 0; g < 4; g++) {
    const grp = html(`<div class="grp"></div>`);
    if (kind === "voices") {
      const k = html(`<button class="k" data-c="${(g % 3) + 1}" aria-label="Stemme ${g + 1}"><svg viewBox="0 0 64 64" aria-hidden="true">${VOICE_ICONS[g]}</svg></button>`);
      k.addEventListener("pointerdown", (e) => { e.preventDefault(); hit(g * 4, 0.85); keys.forEach((x, j) => x.toggleAttribute("data-on", j === g)); });
      grp.append(k); keys.push(k);
    } else if (kind === "letters") {
      // One wide key under each creature: the four pads of its column on the JP-1. Its letter is
      // the creature's (World.labels); a touch sings it at a full, middle strength.
      const k = html(`<button class="k" data-c="${g}" aria-label="Bokstav ${g + 1}"><span class="g"></span></button>`);
      k.addEventListener("pointerdown", (e) => { e.preventDefault(); hit(4 + g, 0.85); });
      grp.append(k); keys.push(k);
    } else {
      for (let j = 0; j < 4; j++) {
        const i = g * 4 + j;
        const k = html(`<button class="k" data-c="${((i + g) % 3) + 1}" data-side="${i < 8 ? "a" : "b"}" aria-label="Pad ${i + 1}"></button>`);
        k.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          // A finger has no strength: in Kjempe og mus the right half is the mouse's, soft.
          hit(i, softRight && !duet && i >= 8 ? 0.3 : 0.92);
        });
        grp.append(k); keys.push(k);
      }
    }
    el.append(grp);
  }
  return { el, keys };
}

/**
 * The strip's keys share the width: sixteen keys and their gaps, never past the screen, and never
 * under the 76 px floor. The gaps give way first: on the kiosk's 1366 px screen the roomy gaps
 * leave 71 px keys, so there the gaps close (4 px in a group, 10 px between groups) and the keys
 * keep 79 px; on a 1280 px screen they close further. The crew over the strip (Remiks) uses the same gaps, so it stays over its pads.
 */
export function fitKeys(layer: HTMLElement, width = innerWidth): void {
  const fit = (pad: number, kgap: number, ggap: number) => Math.floor((width - 2 * pad - 12 * kgap - 3 * ggap) / 16);
  // Roomy, tight, tightest (a 1280 px screen): the first that keeps the keys at 76 px.
  const tiers: [number, number, number][] = [[24, 8, 18], [12, 4, 10], [4, 2, 8]];
  const [pad, kgap, ggap] = tiers.find(([p, k, g]) => fit(p, k, g) >= 76) ?? tiers[2];
  const key = fit(pad, kgap, ggap);
  layer.style.setProperty("--key", `${Math.min(120, Math.max(76, key))}px`);
  layer.style.setProperty("--kgap", `${kgap}px`);
  layer.style.setProperty("--ggap", `${ggap}px`);
  layer.style.setProperty("--strip-pad", `${pad}px`);
}
