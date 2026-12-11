/**
 * The studio games (plan §9b, research/14). Each is the parent's to switch on (`studioGames`,
 * off by default) and is offered only when its hardware is there. The rules are in rules.ts;
 * here they meet sound, light and the screen, through a `GameHost` the studio core provides, so
 * a game never touches the DOM or the server itself.
 *
 * What every game keeps to (research/14, "five design rules"):
 *   - success is the music getting bigger — a layer joins, the record blooms, the room lights —
 *     never points, stars or a face that is pleased with him;
 *   - a miss costs nothing: the call comes again, the light moves on, the sequence gets shorter;
 *   - lights say where, sound says when;
 *   - no text: every game is a picture, and every picture is a drawing, never a glyph.
 *
 * "Premiere" is not here: it is not a game he starts but a moment that happens (premiere.ts).
 */
import type { Bank, StudioEvent } from "../midi.ts";
import { PENTATONIC } from "../voices.ts";
import {
  ECHO_CALLS, ECHO_PADS, SONGS, callSteps, echoes, followStep, nextLight, nextSimonLength, simonProgress, simonSequence,
  sizeOf, voiceBursts, voiceThreshold, SIMON_MIN, type LayerHit,
} from "./rules.ts";

export type GameId = "ekko" | "kjempe" | "lysjakt" | "venter" | "rutenett" | "huske" | "gjok" | "duett" | "folg";

export interface Devices { pads: boolean; keys: boolean; mic: boolean }

/** What a game may use. The studio core makes one (index.ts); the screen draws it. */
export interface GameHost {
  /** The engine's clock, in seconds. */
  now(): number;
  bpm(): number;
  /** Sound a pad or a key, now or at a context time. */
  pad(bank: Bank, index: number, velocity: number, when?: number): void;
  key(note: number, velocity: number, on: boolean, when?: number): void;
  /** Light pads as targets (pad numbering: 0 is bottom-left), or none. */
  target(pads: readonly number[], bank: Bank): void;
  /** Light keys as targets, by MIDI note, or none. */
  targetKeys(notes: readonly number[]): void;
  /** Which side's turn it is (Søskenduett), or none. */
  turn(side: "pads" | "keys" | null): void;
  /** The game's picture, in the record's window; null puts the record back. */
  stage(el: HTMLElement | null): void;
  /** The record blooms: the music just got bigger. */
  bloom(): void;
  setBank(b: Bank): void;
  /** Hits added to the loop, which starts if it is not running. No step: the step sounding now. */
  addLayer(hits: readonly (Omit<LayerHit, "step"> & { step?: number })[]): void;
  /** The loop's grid, driven from the pads (Lysrutenett). */
  grid(on: boolean): void;
  gridStep(step: number): void;
  /** The room light, 0..1, and back to how it was. */
  light(level: number): void;
  lightRestore(): void;
  /** Tell the server a game wants the record to wait for him (Plata venter), or not. */
  waitGame(on: boolean): void;
  /**
   * The microphone's loudness, frame by frame, until the returned stop is called. The stop is
   * there at once, before the microphone has opened, so a game that ends early still lets go
   * of it; after the stop, `onLevel` is never called again. The record waits meanwhile.
   */
  listen(onLevel: (rms: number) => void): () => void;
  devices(): Devices;
  rand(): number;
}

export interface Game {
  /** An event he played. Return true to keep it from sounding (the game plays it, or not). */
  capture?(e: StudioEvent): boolean;
  /** An event he played, after it sounded. */
  input?(e: StudioEvent): void;
  stop(): void;
}

export interface GameDef {
  id: GameId;
  label: string;
  /** The picture on its key: an SVG body for viewBox 0 0 64 64. */
  icon: string;
  needs(d: Devices): boolean;
  start(h: GameHost): Game;
}

const beatS = (h: GameHost) => 60 / h.bpm();
const svgEl = (body: string, cls: string): HTMLElement => {
  const d = document.createElement("span");
  d.className = `game-stage ${cls}`;
  d.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${body}</svg>`;
  return d;
};
/** Timers a game owns, all cleared on stop. */
function timers() {
  const ids = new Set<ReturnType<typeof setTimeout>>();
  return {
    after(ms: number, fn: () => void) { const id = setTimeout(() => { ids.delete(id); fn(); }, ms); ids.add(id); },
    every(ms: number, fn: () => void) { const id = setInterval(fn, ms); ids.add(id); },
    clear() { for (const id of ids) { clearTimeout(id); clearInterval(id); } ids.clear(); },
  };
}

// ── 1. Ekko ───────────────────────────────────────────────────────

const ekko: GameDef = {
  id: "ekko", label: "Ekko",
  icon: `<circle cx="20" cy="32" r="12"/><path d="M38 20a16 16 0 0 1 0 24M46 13a26 26 0 0 1 0 38" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>`,
  needs: (d) => d.pads,
  start(h) {
    const t = timers();
    let call: readonly number[] = ECHO_CALLS[0];
    let pad: number = ECHO_PADS[0];
    let listening = false, heard: number[] = [], heardPads: number[] = [], round = 0;
    h.setBank(0);
    const play = () => {
      listening = false;
      heard = []; heardPads = [];
      const b = beatS(h), t0 = h.now() + 0.15;
      for (const x of call) h.pad(0, pad, 0.85, t0 + x * b);
      h.target([pad], 0);
      const len = (call[call.length - 1] + 1) * b * 1000;
      t.after(len + 150, () => { listening = true; h.target([], 0); });
      // Nothing for a while: the call comes again. No hurry, no "too slow".
      t.after(len + 6000, () => { if (listening && heard.length === 0) play(); });
    };
    const fresh = () => {
      call = ECHO_CALLS[Math.floor(h.rand() * ECHO_CALLS.length)];
      pad = ECHO_PADS[Math.floor(h.rand() * ECHO_PADS.length)];
      play();
    };
    const judge = () => {
      listening = false;
      const answer = heard.map((x) => x - heard[0]);
      if (echoes(call.map((x) => x * beatS(h)), answer)) {
        // His echo joins the music: the call, as a layer of the loop, on its drum.
        h.addLayer(callSteps(call, (round++ % 2) * 2).map((step) => ({ step, bank: 0 as Bank, index: pad, velocity: 0.85 })));
        h.bloom();
        t.after(beatS(h) * 2000, fresh);
      } else {
        // Not quite: his own answer comes back to him, then the call again.
        const t0 = h.now() + 0.3;
        answer.forEach((x, i) => h.pad(0, heardPads[i] ?? pad, 0.7, t0 + x));
        t.after((answer[answer.length - 1] ?? 0) * 1000 + 1200, play);
      }
    };
    fresh();
    return {
      input(e) {
        if (!listening || e.kind !== "pad") return;
        heard.push(h.now());
        heardPads.push(e.index);
        // His answer is over when a beat and a half passes with nothing.
        const mark = heard.length;
        t.after(beatS(h) * 1500, () => { if (listening && heard.length === mark) judge(); });
      },
      stop() { t.clear(); h.target([], 0); },
    };
  },
};

// ── 2. Kjempe og mus ──────────────────────────────────────────────

const GIANT = `<g class="g-giant"><circle cx="34" cy="52" r="30"/><circle class="ft" cx="24" cy="46" r="4"/><circle class="ft" cx="44" cy="46" r="4"/><rect class="ft" x="22" y="60" width="24" height="7" rx="3.5"/></g>`;
const MOUSE = `<g class="g-mouse"><circle cx="76" cy="70" r="14"/><circle cx="66" cy="57" r="6"/><circle cx="86" cy="57" r="6"/><circle class="ft" cx="72" cy="69" r="2"/><circle class="ft" cx="80" cy="69" r="2"/></g>`;

const kjempe: GameDef = {
  id: "kjempe", label: "Kjempe og mus",
  icon: `<circle cx="22" cy="34" r="18"/><circle cx="50" cy="44" r="8"/><circle cx="45" cy="36" r="3.5"/><circle cx="55" cy="36" r="3.5"/>`,
  needs: (d) => d.pads || d.keys,
  start(h) {
    const t = timers();
    const stage = svgEl(GIANT + MOUSE, "game-kjempe");
    h.stage(stage);
    // Every two bars one of them asks (it stands out); a hit of its size adds itself to the loop.
    let asks: "giant" | "mouse" = "giant";
    stage.dataset.asks = asks;
    t.every(beatS(h) * 8000, () => { asks = asks === "giant" ? "mouse" : "giant"; stage.dataset.asks = asks; });
    let level = 0.4;
    return {
      input(e) {
        if (e.kind === "knob" || e.kind === "button" || e.kind === "pressure" || (e.kind === "key" && !e.on)) return;
        const v = e.velocity, size = sizeOf(v);
        stage.dataset.size = size;
        stage.style.setProperty("--v", v.toFixed(2));
        level = level * 0.6 + v * 0.4;
        h.light(level);
        if (size === asks) {
          h.bloom();
          if (e.kind === "pad") h.addLayer([{ bank: e.bank, index: e.index, velocity: v }]);
        }
        t.after(400, () => { delete stage.dataset.size; });
      },
      stop() { t.clear(); h.stage(null); h.lightRestore(); },
    };
  },
};

// ── 3. Lysjakt ────────────────────────────────────────────────────

const lysjakt: GameDef = {
  id: "lysjakt", label: "Lysjakt",
  icon: `<rect x="8" y="8" width="20" height="20" rx="5" opacity=".4"/><rect x="36" y="8" width="20" height="20" rx="5"/><rect x="8" y="36" width="20" height="20" rx="5" opacity=".4"/><rect x="36" y="36" width="20" height="20" rx="5" opacity=".4"/>`,
  needs: (d) => d.pads,
  start(h) {
    const t = timers();
    let lit = 5;
    h.setBank(2);
    const step = () => {
      lit = nextLight(lit, h.rand);
      h.target([lit], 2);
      // The timing cue is a sound, not the light (rule 3): a soft tick on each new light.
      h.pad(0, 2, 0.25);
    };
    step();
    // Two beats a light: room to find it. A miss just moves on.
    t.every(beatS(h) * 2000, step);
    return {
      input(e) {
        if (e.kind === "pad" && e.index === lit) { h.bloom(); step(); }
      },
      stop() { t.clear(); h.target([], 2); },
    };
  },
};

// ── 4. Plata venter ───────────────────────────────────────────────

const venter: GameDef = {
  id: "venter", label: "Plata venter",
  icon: `<circle cx="32" cy="32" r="26"/><circle class="ft" cx="32" cy="32" r="7"/><rect class="ft" x="44" y="6" width="6" height="18" rx="2"/><rect class="ft" x="54" y="6" width="6" height="18" rx="2"/>`,
  needs: (d) => d.pads || d.keys,
  start(h) {
    // The server pauses the record whenever he stops playing and lets it go when he plays —
    // he conducts it (src/server/studio.ts, the guard's `wait`). It waits from the start, until
    // his first hit. Nothing on screen but the record itself, which is the point.
    h.waitGame(true);
    return { stop() { h.waitGame(false); } };
  },
};

// ── 5. Lysrutenett ────────────────────────────────────────────────

/** Pad (0 bottom-left, rows of four up) → grid step (0 top-left, read like a page). */
export const stepOfPad = (i: number): number => (3 - Math.floor(i / 4)) * 4 + (i % 4);

const rutenett: GameDef = {
  id: "rutenett", label: "Lysrutenett",
  icon: [0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => `<rect x="${8 + c * 13}" y="${8 + r * 13}" width="9" height="9" rx="2.5"${(r + c) % 3 ? ' opacity=".35"' : ""}/>`)).join(""),
  needs: (d) => d.pads,
  start(h) {
    h.grid(true);
    return {
      // The pads are the steps: a hit sets or clears its step instead of playing.
      capture(e) {
        if (e.kind !== "pad") return false;
        h.gridStep(stepOfPad(e.index));
        return true;
      },
      stop() { h.grid(false); },
    };
  },
};

// ── 6. Huskespill ─────────────────────────────────────────────────

const huske: GameDef = {
  id: "huske", label: "Huskespill",
  icon: `<circle cx="14" cy="32" r="8"/><circle cx="32" cy="32" r="8" opacity=".7"/><circle cx="50" cy="32" r="8" opacity=".4"/>`,
  needs: (d) => d.pads,
  start(h) {
    const t = timers();
    let len = SIMON_MIN, seq: number[] = [], played: number[] = [], listening = false;
    h.setBank(2);
    const show = () => {
      listening = false;
      played = [];
      const b = beatS(h);
      seq.forEach((p, i) => {
        t.after(i * b * 1000 + 300, () => { h.target([p], 2); h.pad(2, p, 0.8); });
      });
      t.after(seq.length * b * 1000 + 300, () => { h.target([], 2); listening = true; });
      t.after(seq.length * b * 1000 + 8000, () => { if (listening && played.length === 0) show(); });
    };
    const next = (matched: boolean) => {
      len = nextSimonLength(len, matched);
      seq = simonSequence(len, h.rand);
      t.after(matched ? 1200 : 900, show);
    };
    seq = simonSequence(len, h.rand);
    show();
    return {
      input(e) {
        if (!listening || e.kind !== "pad") return;
        played.push(e.index);
        const p = simonProgress(seq, played);
        if (p === "done") { listening = false; h.bloom(); next(true); }
        else if (p === "off") { listening = false; next(false); }
      },
      stop() { t.clear(); h.target([], 2); },
    };
  },
};

// ── 7. Gjøk ───────────────────────────────────────────────────────

const BIRD = `<g class="bird"><ellipse cx="50" cy="58" rx="30" ry="26"/><circle cx="50" cy="32" r="18"/><circle class="ft" cx="56" cy="28" r="3.5"/><path class="beak" d="M66 32l16 4-16 5z"/></g>`;
const SO = PENTATONIC.indexOf(67), MI = PENTATONIC.indexOf(64);

const gjok: GameDef = {
  id: "gjok", label: "Gjøk",
  icon: `<ellipse cx="30" cy="40" rx="18" ry="15"/><circle cx="30" cy="22" r="11"/><path d="M40 22l14 3-14 4z"/>`,
  needs: (d) => d.mic,
  start(h) {
    const t = timers();
    const stage = svgEl(BIRD, "game-gjok");
    h.stage(stage);
    let floor = 0.01, frames: number[] = [], listening = false, calls = 2;
    const sing = (n: number) => {
      listening = false;
      stage.dataset.sings = "1";
      // so–mi, the first interval children sing (research/14, rule 4): "gjøk-gjøk".
      const b = 0.45, t0 = h.now() + 0.1;
      for (let i = 0; i < n; i++) { h.pad(2, SO, 0.75, t0 + i * 2 * b); h.pad(2, MI, 0.75, t0 + (i * 2 + 1) * b); }
      t.after(n * 2 * b * 1000 + 300, () => { delete stage.dataset.sings; frames = []; listening = true; });
      t.after(n * 2 * b * 1000 + 6000, () => { if (listening) sing(2); });
    };
    const stopMic = h.listen((rms) => {
      if (!listening) { floor = floor * 0.95 + rms * 0.05; return; }
      frames.push(rms);
      const th = voiceThreshold(floor);
      // The bird listens to how loud and how long he sings, never how high.
      stage.style.setProperty("--v", Math.min(1, rms / (th * 4)).toFixed(2));
      stage.toggleAttribute("data-hears", rms >= th);
      const bursts = voiceBursts(frames, 1 / 60, th);
      const last = bursts[bursts.length - 1];
      // He sang and then stopped for most of a second: the bird answers with as many calls.
      if (last && frames.length / 60 - last.end > 0.8) {
        calls = Math.max(1, Math.min(4, Math.round(bursts.length / 2)));
        h.bloom();
        sing(calls);
      }
    });
    sing(2);
    return { stop() { t.clear(); stopMic(); h.stage(null); } };
  },
};

// ── 8. Søskenduett ────────────────────────────────────────────────

const duett: GameDef = {
  id: "duett", label: "Søskenduett",
  icon: `<rect x="6" y="14" width="22" height="22" rx="5"/><rect x="36" y="30" width="22" height="22" rx="5" opacity=".5"/>`,
  needs: (d) => d.pads && d.keys,
  start(h) {
    const t = timers();
    let side: "pads" | "keys" = "pads";
    h.turn(side);
    // Two bars each; a bright note says "your turn" (sound for when, light for who).
    t.every(beatS(h) * 8000, () => {
      side = side === "pads" ? "keys" : "pads";
      h.turn(side);
      h.pad(2, 15, 0.5);
    });
    return { stop() { t.clear(); h.turn(null); } };
  },
};

// ── 10. Følg lysene ───────────────────────────────────────────────

const folg: GameDef = {
  id: "folg", label: "Følg lysene",
  icon: `<rect x="6" y="18" width="10" height="34" rx="2"/><rect x="18" y="18" width="10" height="34" rx="2" opacity=".4"/><rect x="30" y="18" width="10" height="34" rx="2" opacity=".4"/><rect x="42" y="18" width="10" height="34" rx="2" opacity=".4"/><circle cx="11" cy="9" r="5"/>`,
  needs: (d) => d.keys,
  start(h) {
    const t = timers();
    const names = Object.keys(SONGS);
    let n = 0, at = 0;
    const song = () => SONGS[names[n % names.length]];
    const show = () => h.targetKeys(at < song().length ? [song()[at]] : []);
    show();
    return {
      input(e) {
        if (e.kind !== "key" || !e.on) return;
        at = followStep(song(), at, e.note);
        if (at >= song().length) {
          // The whole tune: it blooms, and the next one starts. No score unless asked for.
          h.bloom();
          h.targetKeys([]);
          t.after(1500, () => { n++; at = 0; show(); });
        } else show();
      },
      stop() { t.clear(); h.targetKeys([]); },
    };
  },
};

export const GAMES: readonly GameDef[] = [ekko, kjempe, lysjakt, venter, rutenett, huske, gjok, duett, folg];
