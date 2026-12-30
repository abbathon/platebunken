/**
 * The studio games: five full-screen scenes (scenes.ts, snurr.ts), karaoke (syng.ts), the band studio
 * (band/band.ts) and two learning games (learn/: Telletromma counts, Bokstavbandet sings
 * letters), each the parent's to switch on (`studioGames`, off by default). The direction is
 * .impeccable/decision/games-brief.md:
 *
 *   A game is not drawn on the machine; it replaces it. The machine slides away and the game owns
 *   the screen edge to edge, his record's cover as its sky, with his sixteen pads drawn as he holds
 *   them in the corner (board.ts). He hits a pad, something big happens on screen and in the music
 *   at once; every success makes the song bigger. He never reads, never waits, never fails.
 *
 * The record a game plays is his, from his speaker (deck.ts): the demo beat at once, his record's
 * own sound as soon as the kiosk's tape has enough of it, and then the speaker waits until the
 * game ends. Off the kiosk (no tape) the demo beat plays the whole game.
 *
 * Next to the four scenes the shelf holds Syng med (syng.ts), karaoke with ten live voices, which
 * brings its own screen and the same record.
 *
 * The JP-1's pads (all three banks) and the keyboard's keys play the game, with how hard he hit;
 * the JP-1's ‹, its picture top left, and Esc leave: always at once, back to the chooser. A child
 * who keeps drumming must get out with one press (2026-12-24: the goodbye show took five seconds
 * and every hit in it started the game again), so the goodbye is what is heard as the scene closes.
 */
import "./games.css";
import "./learn/learn.css";
import type { StudioEvent } from "../midi.ts";
import type { Dir } from "../../keynav.ts";
import { GameDeck, loadImg, type DeckRecord, type Hold } from "./deck.ts";
import { barSwitch, keyPad } from "./record.ts";
import { padBoard, type Board } from "./board.ts";
import { creature, kjempe, konsert, papegoye, remiks, type Scene, type World } from "./scenes.ts";
import { Clock, STYLES, bindSound, ctx, demoSong, retimeAt, startRecord, stopRecord, swapRecordAt } from "./sound.ts";
import { homeButton, takeoverLayer } from "./layer.ts";
import { startSyng } from "./syng.ts";
import { SNURR_ICON, snurr } from "./snurr.ts";
import { SYNG_ICON } from "./syngart.ts";
import { startBand } from "./band/band.ts";
import { dunk } from "./dunk/dunk.ts";
import { DUNK_ICON } from "./dunk/art.ts";
import { telle } from "./learn/telle.ts";
import { bokstav } from "./learn/bokstav.ts";
import { startLoype } from "./learn/loype.ts";
import { LOYPE_ICON } from "./learn/loypeArt.ts";
import { SANG_ICON, startSang } from "./sang/sang.ts";
import { SYNGE_ICON, startSynge } from "./synge.ts";
import { WINDOWS, afterCall, afterRound, letterQueue, lettersFrom, showsWhere, store, swapOne, telleFrom } from "./learn/progress.ts";

export type GameId = "remiks" | "papegoye" | "kjempe" | "konsert" | "syng" | "band" | "telle" | "bokstav" | "snurr" | "loype" | "dunk" | "refreng" | "synge";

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
  /** It listens over his record, which plays on: the speaker does not wait for this game, nor for his hits in it. */
  overRecord?: boolean;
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
    icon: crew(0, 0, 27, 0.27, "--k1") + crew(3, 37, 27, 0.27, "--k3") + crew(2, 15, 14, 0.34, "--k2"),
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
  // Playing with voices (syng.ts): he says something, and ten creatures say it. A screen of its
  // own, and only with the studio's microphone: without it there is nothing to say it into.
  { id: "syng", label: "Stemmer", needs: (d) => d.mic, start: startSyng, icon: SYNG_ICON },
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
  // His record, bent for as long as he holds a pad (snurr.ts).
  { id: "snurr", label: "Snurr", needs: anyHands, start: scene(snurr), icon: SNURR_ICON },
  // He learns a tune by following the lights; a screen of its own (learn/loype.ts).
  { id: "loype", label: "Lysløypa", needs: anyHands, start: startLoype, icon: LOYPE_ICON },
  // The groove game (dunk/dunk.ts): he takes a place in the band, alone or two together.
  { id: "dunk", label: "Dunk", needs: anyHands, start: scene(dunk), icon: DUNK_ICON },
  // His real record, its tones as bars, and stars (sang/sang.ts). It took the place of "Rop refrenget", and kept its id: his tick and its pad are the same.
  { id: "refreng", label: "Sangstjerner", needs: (d) => d.mic, start: startSang, icon: SANG_ICON, overRecord: true },
  // Karaoke with the words, the same room as on her wall (synge.ts).
  { id: "synge", label: "Synge", needs: (d) => d.mic, start: startSynge, icon: SYNGE_ICON, overRecord: true },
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

/** The page's own play and pause (main.ts), so that the now-playing bar and his play log stay true. */
export interface Speaker {
  /** This song of a record in his crate, from its start; the record goes on after it. */
  play(uri: string, n: number, song?: { title: string; track?: string | null; cover: string | null }): void;
  pause(): void;
  resume(): void;
  /** The volume, in the page's own steps, and a step up or down. */
  level(): number;
  volume(by: 1 | -1): void;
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
  /** His speaker, for a game that plays his real record on it (`overRecord`); absent on a page without. */
  speaker?: Speaker;
  /** How loud she has set her own voice (Synge's Stemmevolum), as a gain; absent, 1. */
  voiceLevel?(): number;
  /** Who plays can read: words on the picture, and Lett or Vanlig to choose. */
  reads?: boolean;
  /** Told while somebody sings, so that the screen stays awake. */
  sang?(): void;
  /** The page has a way back of its own in that corner. */
  ownWay?: boolean;
  /** Two children: the lower eight pads are one, the upper eight the other. */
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
  /** A key on the keyboard that is this game's own (a digit, Space, N); true when it took it. */
  key?(k: string): boolean;
  /** A game with a whole keyboard of its own: every key goes to it first; true when it is done with it. */
  own?(e: KeyboardEvent): boolean;
  /** One step back inside the game (‹, Esc); false when there is none, and the game ends. */
  back?(): boolean;
  /** Enter, when the game knows better than the light which pad it is for; true when it took it. */
  enter?(): boolean;
  /** An arrow, when the game knows better than the nearest one that way (a page to turn): what is to be lit; null: the nearest. */
  arrow?(dir: Dir, lit: HTMLElement | null): HTMLElement | null;
  /** An arrow was pressed: the pad the light starts from, if it is not where he left it. */
  light?(): HTMLElement | null;
  /** PAD BANK on the pad itself (known only while its lights are on), for a game whose banks differ. */
  bank?(b: number): void;
  /** ‹, Esc, or the studio leaving: the game is over now. */
  leave(): void;
}

/** How long with nothing played before the scene invites him back. */
const IDLE_MS = 20_000;
/** The first time it does not wait: the scene plays its own move, so he sees what a pad does; then again, until he hits one. */
const FIRST_MS = 1500, AGAIN_MS = 8000;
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
  root.append(layer);

  const t0 = startRecord(deck.song);
  const clock = new Clock(deck.song.bpm, t0);
  let sc: Scene | null = null;
  let board: Board | null = null;
  let glyphs: readonly string[] = [];
  let marks: { here: readonly number[]; on: readonly number[] } = { here: [], on: [] };
  const mics: MediaStream[] = [];
  const lights: number[] = [];
  /** Pads whose sound goes on while he holds them. */
  const kept = new Set<number>();
  /** The pads an invitation asked for, and whether one is being given right now. */
  const invited = new Set<number>();
  let inviting = false;

  const world: World = {
    record: deck.song, cover: img ? d.record.cover : null, clock, duet: d.duet,
    lit(i, v) {
      board?.light(i, v);
      clearTimeout(lights[i]);
      lights[i] = window.setTimeout(() => board?.light(i, kept.has(i) ? 1 : 0), 320);
    },
    hold(i, on) {
      if (on === kept.has(i)) return;
      if (on) kept.add(i); else kept.delete(i);
      board?.light(i, on ? 1 : 0);
    },
    call(k, on) {
      // Pads an invitation lit go on breathing until his first hit.
      if (inviting && on) invited.add(k);
      if (!on && invited.has(k)) return;
      board?.call(k, on);
    },
    choose(k) { board?.choose(k); },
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
      board?.labels(glyphs);
    },
    // Before the board is there (a scene marks as it is made), it waits for it.
    mark(here, on) { marks = { here, on }; board?.mark(here, on); },
    faces(p) { board?.faces(p); },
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

  let lastTouch = performance.now(), lastNudge = 0, done = false, touched = false;
  const hit = (i: number, v: number) => {
    if (done || !sc) return;
    void ctx.resume();
    lastTouch = performance.now();
    touched = true;
    if (invited.size) { const ks = [...invited]; invited.clear(); for (const k of ks) board?.call(k, false); }
    sc.pad(i, v);
  };

  const letGo = (i: number) => { if (!done) { lastTouch = performance.now(); sc?.up?.(i); } };
  board = padBoard(sc.board, hit, letGo);
  board.labels(glyphs);
  board.mark(marks.here, marks.on);
  const home = homeButton(() => leave());
  const fx = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  fx.setAttribute("class", "fx");
  scene.append(sc.el, fx, board.el, home);
  clock.start();
  const idle = setInterval(() => {
    const now = performance.now();
    if (ctx.state !== "running") { lastTouch = now; return; }   // paused: nobody is invited
    const wait = touched ? IDLE_MS : lastNudge ? AGAIN_MS : FIRST_MS;
    if (now - lastTouch < wait || now - lastNudge < wait) return;
    lastNudge = now;
    inviting = true;
    try { sc?.nudge?.(); } finally { inviting = false; }
  }, 250);
  // The scene's clip opens from the cover to the screen, a frame after it is in place.
  requestAnimationFrame(() => requestAnimationFrame(() => layer.setAttribute("data-open", "")));

  function leave(): void {
    if (done) return;
    done = true;
    clearInterval(idle);
    sc?.bye?.();
    sc?.stop();
    clock.stop();
    stopRecord();
    for (const s of mics) for (const t of s.getTracks()) t.stop();
    deck.stop();   // and the record comes back on his speaker
    layer.removeAttribute("data-open");
    setTimeout(() => layer.remove(), still() ? 0 : 450);
    d.ended();
  }

  return {
    input(e) {
      if (done) return false;
      if (e.kind === "pad") {
        // The board mirrors the hand, whatever the scene makes of the hit.
        world.lit(e.index, 1);
        hit(e.index, e.velocity);
        return true;
      }
      if (e.kind === "key") {
        if (e.on) hit(keyPad(e.note), e.velocity); else letGo(keyPad(e.note));
        return true;
      }
      if (e.kind === "release") { letGo(e.index); return true; }
      if (e.kind === "pressure" && sc?.press) { lastTouch = performance.now(); sc.press(e.index, e.value); return true; }
      return false;
    },
    leave,
  };
}
