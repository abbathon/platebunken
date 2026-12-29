/**
 * The four studio games as full-screen scenes (games.ts runs them; .impeccable/decision/games-brief.md).
 *
 * Each scene owns the whole screen, less the corner where his pads are drawn (board.ts). A hit lands as a scene event (a
 * creature sings, the giant stomps, the parrot answers, the star leaps) in the same frame as
 * its sound. Success makes the music bigger. No text, no score, no "wrong".
 */
import {
  Clock, analyser, boom, cheer, chopRecord, crowdClap, ctx, duck, master, note, play, recordBus, sample, squeak, whoo, type Song,
} from "./sound.ts";
import { ECHO_CALLS, echoes } from "./record.ts";
import { padAt } from "../screen-state.ts";
import type { BoardPlan } from "./board.ts";

export interface World {
  record: Song;
  cover: string | null;
  clock: Clock;
  /** Light pad i on the board (0..1), or ask for pad k: column k where the board's columns are the choice. */
  lit(i: number, v: number): void;
  /** Pad i stays lit for as long as what he holds on it lasts (Snurr). */
  hold(i: number, on: boolean): void;
  call(k: number, on: boolean): void;
  /** The column that is chosen now (Papegøye's voice). */
  choose(k: number): void;
  /** Flat shapes thrown from a point (px in the scene). */
  burst(x: number, y: number, n?: number): void;
  shake(px: number): void;
  /** A line for the parent's console: the child never reads. */
  log(msg: string): void;
  /**
   * The studio's microphone (the parent's choice in /admin, never the laptop's own). Rejects
   * when it is not plugged in. The record stays quiet while it is open.
   */
  mic(): Promise<MediaStream>;
  /** Two children: the lower eight pads are one, the upper eight the other. */
  duet: boolean;
  /** One glyph a column on the board (Bokstavbandet's letters). */
  labels(glyphs: readonly string[]): void;
  /** The pads that are his to play now, and those that are on; and new pictures on the pads (board.ts, Dunk). */
  mark(here: readonly number[], on: readonly number[]): void;
  faces(plan: BoardPlan): void;
}

export interface Scene {
  el: HTMLElement;
  /**
   * What each of his pads is here. Where a game has four choices they are the four COLUMNS,
   * always (Papegøye's voices were rows once, Bokstavbandet's letters columns: two rules to learn).
   */
  board: BoardPlan;
  pad(i: number, v: number): void;
  /** He let go of pad i, or bears down on it (0..1): for a game that lasts as long as he holds. */
  up?(i: number): void;
  press?(i: number, v: number): void;
  stop(): void;
  /** Nobody has touched anything for a while: invite him back, without words. */
  nudge?(): void;
  /** He is leaving, at once: what is heard and seen while the scene closes. */
  bye?(): void;
}

/** The context time of the next beat (or eighth) of the record. */
const nextBeat = (c: Clock, div = 1) => c.t0 + (Math.ceil(c.at(ctx.currentTime + 0.03) * div) / div) * c.beat;
/** Glow a pad for a moment, pointing at where to play. */
const glow = (w: World, keys: number[], ms = 2400) => { keys.forEach((k) => w.call(k, true)); setTimeout(() => keys.forEach((k) => w.call(k, false)), ms); };

const NS = "http://www.w3.org/2000/svg";
const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };
const colourOf = (i: number) => `var(--c${(i % 3) + 1})`;
const rand = (n: number) => Math.floor(Math.random() * n);

/** What the remix has become, for the concert to play. Shared across scenes in a session. */
export const remix: { hits: { step: number; slice: number }[]; chops: AudioBuffer[] } = { hits: [], chops: [] };

function sky(w: World): string {
  return `<div class="sky">${w.cover ? `<img src="${w.cover}" alt="">` : ""}</div>`;
}

// ── creatures (Remiks, Konsert's star) ─────────────────────────────

export const BODIES = [
  `<circle class="bd" cx="50" cy="82" r="44"/>`,
  `<rect class="bd" x="8" y="40" width="84" height="86" rx="22"/>`,
  `<rect class="bd" x="20" y="10" width="60" height="116" rx="30"/>`,
  `<path class="bd" d="M50 16c6 0 9 4 12 10l34 84c4 10-2 16-12 16H16c-10 0-16-6-12-16l34-84c3-6 6-10 12-10z"/>`,
];
export const EYES_Y = [72, 70, 46, 76];
export function creature(kind: number): string {
  const ey = EYES_Y[kind % 4];
  return `<svg viewBox="0 0 100 130" preserveAspectRatio="xMidYMax" aria-hidden="true">${BODIES[kind % 4]}
    <circle class="ey" cx="36" cy="${ey}" r="11"/><circle class="ey" cx="64" cy="${ey}" r="11"/>
    <circle class="pu" cx="38" cy="${ey + 2}" r="5"/><circle class="pu" cx="66" cy="${ey + 2}" r="5"/>
    <rect class="lid" x="22" y="${ey - 12}" width="56" height="24" rx="10"/>
    <ellipse class="mo" cx="50" cy="${ey + 26}" rx="11" ry="5"/></svg>`;
}

// ── 1. Remiks ──────────────────────────────────────────────────────

export function remiks(w: World): Scene {
  const beat = w.clock.beat;
  const from = Math.min(w.record.downbeat + 16 * beat, Math.max(0, w.record.buffer.duration - 9 * beat));
  const chops = chopRecord(w.record, from);
  remix.chops = chops;
  remix.hits = [];
  // The crew stands four by four, as his pads do: the one that sang is the pad in its place.
  const el = html(`<div class="stage remiks">${sky(w)}
    <svg class="beams" viewBox="0 0 100 100" preserveAspectRatio="none" data-l="0">
      <polygon points="21,46 80,76 80,98"/><polygon points="21,46 80,52 80,74"/><polygon points="21,46 80,28 80,50"/><polygon points="21,46 80,4 80,26"/></svg>
    <div class="conductor"><i class="ring"></i><svg viewBox="0 0 100 100"><circle class="vinyl" cx="50" cy="50" r="49"/>
      ${[42, 36, 30, 24].map((r) => `<circle class="groove" cx="50" cy="50" r="${r}"/>`).join("")}
      <circle class="label" cx="50" cy="50" r="16"/><circle cx="50" cy="50" r="2.4" fill="var(--ink)"/></svg></div>
    <div class="layers">${"<i></i>".repeat(4)}</div>
    <i class="pulse"></i><svg class="wires" aria-hidden="true"></svg>
    <div class="crew"></div></div>`);
  const crew = el.querySelector(".crew")!;
  const crs: HTMLElement[] = new Array(16);
  const toneOf = (i: number) => ((i + (i >> 2)) % 3) + 1 as 1 | 2 | 3, kindOf = (i: number) => (i * 7 + (i >> 2)) % 4;
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
    const i = padAt(r, k);
    crs[i] = html(`<div class="cr" style="--cc:var(--c${toneOf(i)}); --tilt:${i % 2 ? 5 : -5}deg">${creature(kindOf(i))}</div>`);
    crew.append(crs[i]);
  }
  const conductor = el.querySelector<HTMLElement>(".conductor")!;
  const pulse = el.querySelector<HTMLElement>(".pulse")!, wires = el.querySelector<SVGSVGElement>(".wires")!;
  /** A line from the record to each creature it calls, while it calls. */
  const wire = (pads: number[]) => {
    const s = el.getBoundingClientRect(), r = conductor.getBoundingClientRect();
    const x0 = r.right - s.left - r.width * 0.08, y0 = r.top - s.top + r.height / 2;
    wires.innerHTML = pads.map((i) => {
      const c = crs[i].getBoundingClientRect();
      return `<line x1="${x0}" y1="${y0}" x2="${c.left - s.left + c.width / 2}" y2="${c.top - s.top + c.height * 0.4}"/>`;
    }).join("");
  };
  const beams = el.querySelector<SVGElement>(".beams")!;
  const dots = Array.from(el.querySelectorAll<HTMLElement>(".layers i"));

  // Four creatures are awake at the start; each layer he earns wakes more.
  const awake = new Set<number>();
  const wake = (n: number) => {
    const sleeping = crs.map((_, i) => i).filter((i) => !awake.has(i));
    for (let k = 0; k < n && sleeping.length; k++) awake.add(sleeping.splice(rand(sleeping.length), 1)[0]);
    crs.forEach((c, i) => c.toggleAttribute("data-awake", awake.has(i)));
  };
  wake(4);

  const sing = (i: number, when: number, v = 0.85) => {
    const dur = chops[i]?.duration ?? 0.3;
    play(chops[i], { when, gain: v });
    const ms = Math.max(0, (when - ctx.currentTime) * 1000);
    setTimeout(() => {
      crs[i].setAttribute("data-sing", "");
      w.lit(i, 1);
      setTimeout(() => crs[i].removeAttribute("data-sing"), Math.min(600, dur * 1000));
    }, ms);
  };

  let layers = 0;
  let call: { times: number[]; pads: number[] } | null = null;
  let answer: number[] = [];
  /** The pads he hit in his turn. */
  const hitPads = new Set<number>();
  let listening = false;
  let side = 0;

  const off = w.clock.onBeat((n, when) => {
    setTimeout(() => { pulse.removeAttribute("data-on"); void pulse.offsetWidth; pulse.setAttribute("data-on", ""); }, Math.max(0, (when - ctx.currentTime) * 1000));
    // The awake ones dance: half up on the beat, the other half on the next.
    setTimeout(() => crs.forEach((c, i) => c.toggleAttribute("data-up", awake.has(i) && (i + n) % 2 === 0)), Math.max(0, (when - ctx.currentTime) * 1000));
    // The remix so far, on eighths, two bars round.
    const bar2 = n % 8;
    for (const h of remix.hits) {
      const s = h.step - bar2 * 2;
      if (s === 0 || s === 1) sing(h.slice, when + s * beat / 2, 0.75);
    }
    // Every two bars: judge the last answer, then call again.
    if (bar2 === 0) {
      if (call && listening) {
        listening = false;
        const a = answer.map((t) => t - answer[0]);
        // The rhythm, or the creatures: the lines point at who sang, so hitting them is right too.
        const those = call.pads.every((p) => hitPads.has(p));
        if (answer.length && (those || echoes(call.times.map((x) => x * beat), a))) {
          // His answer joins the song: the call's rhythm, on its creatures, in the loop.
          const base = (layers % 2) * 8;
          call.times.forEach((x, k) => remix.hits.push({ step: (base + Math.round(x * 2)) % 16, slice: call!.pads[k] }));
          layers = Math.min(4, layers + 1);
          dots.forEach((d, k) => d.toggleAttribute("data-on", k < layers));
          beams.dataset.l = String(layers);
          duck([1, 0.75, 0.55, 0.38, 0.22][layers], 1.5);
          wake(3);
          const r = conductor.getBoundingClientRect(), s = el.getBoundingClientRect();
          w.burst(r.left - s.left + r.width / 2, r.top - s.top + r.height / 2, 8 + layers * 4);
          if (layers === 4) { wake(16); for (let k = 0; k < 4; k++) setTimeout(() => w.burst(s.width * (0.2 + 0.2 * k), s.height * 0.5, 12), k * 180); }
        }
      }
      const rhythm = ECHO_CALLS[rand(ECHO_CALLS.length)];
      // Two children take turns: each call goes to one half of the crew.
      const pads = rhythm.map(() => (w.duet ? side * 8 + rand(8) : rand(16)));
      if (w.duet) side ^= 1;
      call = { times: [...rhythm], pads };
      answer = [];
      conductor.dataset.calling = "";
      setTimeout(() => wire(pads), Math.max(0, (when - ctx.currentTime) * 1000));
      rhythm.forEach((x, k) => {
        const t = when + x * beat;
        sing(pads[k], t);
        setTimeout(() => { awake.add(pads[k]); crs[pads[k]].setAttribute("data-awake", ""); crs[pads[k]].setAttribute("data-call", ""); w.call(pads[k], true); },
          Math.max(0, (t - ctx.currentTime) * 1000));
      });
      // His turn from beat 4 of the two bars.
      setTimeout(() => {
        delete conductor.dataset.calling;
        wires.innerHTML = "";
        crs.forEach((c, i) => { c.removeAttribute("data-call"); w.call(i, false); });
        listening = true;
        answer = []; hitPads.clear();
      }, Math.max(0, (when + 3.5 * beat - ctx.currentTime) * 1000));
    }
  });

  return {
    el, board: { pad: (i) => ({ tone: toneOf(i), face: creature(kindOf(i)) }) },
    pad(i, v) {
      sing(i, ctx.currentTime, Math.max(0.5, v));
      awake.add(i); crs[i].setAttribute("data-awake", "");
      if (listening) { answer.push(ctx.currentTime); hitPads.add(i); }
    },
    stop() { off(); duck(1, 0.3); },
    nudge() {
      // A sleeping one wakes, waves and sings its sound twice; its key glows.
      const sleeping = crs.map((_, i) => i).filter((i) => !awake.has(i));
      const i = sleeping.length ? sleeping[rand(sleeping.length)] : rand(16);
      awake.add(i); crs[i].setAttribute("data-awake", ""); crs[i].setAttribute("data-wave", "");
      const t = nextBeat(w.clock);
      sing(i, t); sing(i, t + beat);
      glow(w, [i]);
      setTimeout(() => crs[i].removeAttribute("data-wave"), 2400);
    },
  };
}

// ── 2. Papegøye ────────────────────────────────────────────────────

const GIANT_FACE = `<rect x="12" y="8" width="40" height="48" rx="17" fill="currentColor"/><circle class="hole" cx="24" cy="28" r="4.5"/><circle class="hole" cx="40" cy="28" r="4.5"/><rect class="hole" x="22" y="40" width="20" height="5" rx="2.5"/>`;
const MOUSE_FACE = `<circle cx="17" cy="21" r="10" fill="currentColor"/><circle cx="47" cy="21" r="10" fill="currentColor"/><circle cx="32" cy="38" r="17" fill="currentColor"/><circle class="hole" cx="26" cy="35" r="3"/><circle class="hole" cx="38" cy="35" r="3"/><circle class="hole" cx="32" cy="44" r="2.5"/>`;
const PARROT_FACE = `<circle cx="27" cy="30" r="21" fill="currentColor"/><path d="M12 44c-5 9-3 16 2 18h20c5-6 7-13 6-20z" fill="currentColor"/><circle cx="31" cy="25" r="8" fill="var(--paper)"/><circle cx="33" cy="25" r="4" fill="var(--ink)"/><path d="M46 20c12 0 18 9 15 21-5-6-10-8-17-7z" fill="var(--paper)"/>`;
const ROBOT_FACE = `<rect x="29" y="4" width="6" height="12" fill="currentColor"/><circle cx="32" cy="6" r="5" fill="currentColor"/><rect x="8" y="15" width="48" height="42" rx="8" fill="currentColor"/><rect class="hole" x="17" y="25" width="11" height="11" rx="2"/><rect class="hole" x="36" y="25" width="11" height="11" rx="2"/><rect class="hole" x="18" y="44" width="28" height="5" rx="2"/>`;

const VOICES = [
  { id: "papegoye", rate: 1, icon: PARROT_FACE },
  { id: "mus", rate: 1.65, icon: MOUSE_FACE },
  { id: "robot", rate: 1, icon: ROBOT_FACE },
  { id: "kjempe", rate: 0.66, icon: GIANT_FACE },
] as const;

export function papegoye(w: World): Scene {
  const el = html(`<div class="stage">${sky(w)}
    <div class="ears"><i></i><i></i><i></i></div>
    <div class="parrot" data-voice="papegoye"><svg viewBox="0 0 200 256" aria-hidden="true"><g class="whole">
      <rect class="branch" x="0" y="226" width="200" height="16" rx="8"/>
      <path class="tail" d="M88 190l-18 60h26l14-58z"/>
      <ellipse class="body" cx="100" cy="150" rx="54" ry="72"/>
      <ellipse class="belly" cx="112" cy="164" rx="30" ry="46"/>
      <path class="wing" d="M58 120c-18 30-14 74 14 92l22-6c-14-26-16-60-6-86z"/>
      <g class="head"><circle class="body" cx="104" cy="74" r="44"/>
        <rect class="antenna" x="102" y="14" width="6" height="22" rx="3"/><circle class="antenna" cx="105" cy="12" r="8"/>
        <circle class="eyeW" cx="118" cy="66" r="14"/><circle class="eyeP" cx="121" cy="66" r="7"/>
        <path class="beakU" d="M140 70c22 0 32 14 30 30-8-8-18-12-32-10z"/>
        <path class="beakL" d="M138 92c10 0 18 4 22 10-8 6-18 6-24 0z"/></g>
    </g></svg></div></div>`);
  const parrot = el.querySelector<HTMLElement>(".parrot")!;
  const ears = el.querySelector<HTMLElement>(".ears")!;
  let voice = 0;
  let phrase: AudioBuffer | null = null;
  let stopMic: (() => void) | null = null, stopped = false;
  const replayAn = ctx.createAnalyser(); replayAn.fftSize = 512; replayAn.connect(master);
  const lvBuf = new Float32Array(512);
  let raf = 0, busy = false;

  const beak = () => {
    replayAn.getFloatTimeDomainData(lvBuf);
    let s = 0; for (const x of lvBuf) s += x * x;
    parrot.style.setProperty("--open", Math.min(1, Math.sqrt(s / lvBuf.length) * 9).toFixed(2));
    raf = requestAnimationFrame(beak);
  };
  raf = requestAnimationFrame(beak);

  /** The parrot says it back, on the next beat, in the chosen voice. */
  const say = async () => {
    const v = VOICES[voice];
    const when = w.clock.t0 + Math.ceil(w.clock.at(ctx.currentTime + 0.05)) * w.clock.beat;
    if (!phrase) {
      // Nothing heard yet: a squawk, so a tap is never silent.
      for (let k = 0; k < 2; k++) squeak(when + k * 0.18, v.rate * 0.55);
      return;
    }
    busy = true;
    const s = ctx.createBufferSource();
    s.buffer = phrase;
    s.playbackRate.value = v.rate;
    let out: AudioNode = s;
    if (v.id === "robot") {
      const ring = ctx.createGain(); ring.gain.value = 0;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 55; lfo.connect(ring.gain); lfo.start(when); lfo.stop(when + phrase.duration + 0.5);
      s.connect(ring); out = ring;
    }
    const g = ctx.createGain(); g.gain.value = 1.6;
    out.connect(g).connect(replayAn);
    s.start(when);
    s.onended = () => { busy = false; };
    duck(0.35, 0.2);
    setTimeout(() => duck(0.7, 0.6), (when - ctx.currentTime + phrase.duration / v.rate) * 1000);
  };

  // The mic: loudness to the ears, and a phrase kept from when he starts until he stops.
  void (async () => {
    try {
      const stream = await w.mic();
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      const sink = ctx.createGain(); sink.gain.value = 0;
      src.connect(proc).connect(sink).connect(ctx.destination);
      let floor = 0.01, rec: Float32Array<ArrayBuffer>[] = [], pre: Float32Array<ArrayBuffer>[] = [], quiet = 0, on = false;
      proc.onaudioprocess = (e) => {
        const d = new Float32Array(e.inputBuffer.getChannelData(0));
        let s = 0; for (const x of d) s += x * x;
        const rms = Math.sqrt(s / d.length), th = Math.max(0.025, floor * 3);
        if (busy) return;   // never hear itself
        ears.style.setProperty("--lv", Math.min(1, rms / (th * 3)).toFixed(2));
        if (!on) { floor = floor * 0.97 + rms * 0.03; pre.push(d); if (pre.length > 3) pre.shift(); }
        if (rms >= th) {
          if (!on) { on = true; rec = [...pre]; parrot.dataset.listen = ""; ears.dataset.on = ""; }
          quiet = 0;
        } else if (on) quiet++;
        if (on) rec.push(d);
        const secs = (rec.length * 2048) / ctx.sampleRate;
        if (on && (quiet * 2048 / ctx.sampleRate > 0.55 || secs > 4)) {
          on = false; delete parrot.dataset.listen; delete ears.dataset.on;
          if (secs > 0.35) {
            const n = rec.reduce((a, b) => a + b.length, 0);
            const buf = ctx.createBuffer(1, n, ctx.sampleRate);
            let o = 0; for (const c of rec) { buf.copyToChannel(c, 0, o); o += c.length; }
            phrase = buf;
            void say();
          }
          rec = [];
        }
      };
      stopMic = () => { proc.disconnect(); src.disconnect(); sink.disconnect(); for (const t of stream.getTracks()) t.stop(); };
      // Left before the mic said yes: nothing may stay listening.
      if (stopped) return stopMic();
      w.log("Mikrofonen er på: snakk eller syng, så svarer papegøyen.");
    } catch {
      w.log("Ingen mikrofon: papegøyen skriker på de fire knappene, men kan ikke herme.");
    }
  })();

  duck(0.7, 0.5);
  const offBeat = w.clock.onBeat((n, when) => {
    setTimeout(() => { if (!parrot.dataset.listen) parrot.querySelector<SVGGElement>(".whole")!.style.transform = n % 2 ? "rotate(-2deg)" : "rotate(2deg)"; },
      Math.max(0, (when - ctx.currentTime) * 1000));
  });

  return {
    el, board: { columns: true, pad: (i) => ({ tone: (i % 4) + 1 as 1 | 2 | 3 | 4, face: VOICES[i % 4].icon }) },
    pad(i) {
      voice = i % 4;
      w.choose(voice);
      parrot.dataset.voice = VOICES[voice].id;
      void say();
    },
    // `master` lives for days: whatever this scene hung on it must come off again.
    stop() { stopped = true; cancelAnimationFrame(raf); offBeat(); stopMic?.(); replayAn.disconnect(); duck(1, 0.3); },
    nudge() {
      // The parrot whistles at him, cocks its head, and one voice key glows.
      const t = nextBeat(w.clock);
      void sample("fun/whistle.mp3").then((b) => play(b, { when: t, gain: 0.7 }));
      [0, 0.16, 0.32].forEach((d, k) => squeak(t + 0.5 + d, 0.55 + k * 0.12));
      parrot.dataset.listen = "";
      setTimeout(() => delete parrot.dataset.listen, 1400);
      glow(w, [rand(4)]);
    },
  };
}
// ── 3. Kjempe og mus ───────────────────────────────────────────────

const BASS = [45, 45, 41, 41, 48, 48, 43, 43];
const TUNE = [72, 74, 76, 79, 81, 79, 76, 74, 72, 69, 67, 69];

export function kjempe(w: World): Scene {
  const el = html(`<div class="stage">${sky(w)}
    <div class="shake">
    <svg class="land" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
      <path class="hill2" d="M0 430c140-70 260-90 400-40s300 40 600-30v240H0z"/>
      <path class="hill1" d="M0 470c200-40 380-20 520 10s330 20 480-20v160H0z"/>
      <rect class="ground" x="0" y="520" width="1000" height="80"/>
      <path class="crack" d="M180 525l20 22-16 18 22 20M220 528l-12 30 18 16"/></svg>
    <div class="giant" style="left:4%"><svg viewBox="0 0 200 280" aria-hidden="true"><g class="whole">
      <rect class="legL" x="52" y="200" width="38" height="78" rx="14"/><rect class="legR" x="110" y="200" width="38" height="78" rx="14"/>
      <rect class="bd" x="22" y="40" width="156" height="180" rx="66"/>
      <rect class="bl" x="10" y="110" width="30" height="70" rx="15"/><rect class="bl" x="160" y="110" width="30" height="70" rx="15"/>
      <circle class="ey" cx="76" cy="100" r="17"/><circle class="ey" cx="124" cy="100" r="17"/>
      <circle class="pu" cx="80" cy="104" r="8"/><circle class="pu" cx="128" cy="104" r="8"/>
      <rect class="mo" x="70" y="140" width="60" height="16" rx="8"/></g></svg>
      <svg class="dust" viewBox="0 0 200 60" style="position:absolute;left:0;bottom:-6%;width:100%;overflow:visible" aria-hidden="true">
        <circle cx="40" cy="40" r="14" style="--dx:-40px"/><circle cx="80" cy="46" r="10" style="--dx:-14px"/><circle cx="130" cy="46" r="12" style="--dx:16px"/><circle cx="170" cy="40" r="15" style="--dx:42px"/></svg></div>
    <div class="mouse" style="left:60%"><svg viewBox="0 0 130 100" aria-hidden="true"><g class="whole">
      <path class="tl" d="M18 78c-14 0-16-20-4-24"/>
      <ellipse class="bd" cx="66" cy="70" rx="44" ry="28"/><circle class="er" cx="78" cy="30" r="16"/><circle class="er" cx="104" cy="36" r="13"/>
      <circle class="bd" cx="96" cy="56" r="22"/><circle class="ey" cx="104" cy="52" r="4"/><circle class="ey" cx="117" cy="60" r="3"/></g></svg></div>
    <svg class="notes" aria-hidden="true"></svg>
    </div></div>`);
  const giant = el.querySelector<HTMLElement>(".giant")!, mouse = el.querySelector<HTMLElement>(".mouse")!;
  const land = el.querySelector<SVGElement>(".land")!, dust = giant.querySelector<SVGElement>(".dust")!;
  const notes = el.querySelector<SVGSVGElement>(".notes")!;
  let gx = 4, mx = 60, foot: "L" | "R" = "L", bi = 0, ti = 0;
  duck(0.55, 0.4);
  // Both breathe with the record: the giant on the beat, the mouse on the off-beat.
  const offBeat = w.clock.onBeat((n, when) => {
    setTimeout(() => { giant.toggleAttribute("data-breathe", n % 2 === 0); mouse.toggleAttribute("data-bob", n % 2 === 1); },
      Math.max(0, (when - ctx.currentTime) * 1000));
  });

  const stomp = (v: number) => {
    foot = foot === "L" ? "R" : "L";
    giant.dataset.step = foot;
    setTimeout(() => {
      delete giant.dataset.step;
      giant.dataset.stomp = "";
      boom(ctx.currentTime, 0.8 + v * 0.4);
      void note("piano", BASS[bi++ % BASS.length], { gain: 0.9 });
      w.shake(10 + v * 14);
      dust.removeAttribute("data-on"); void dust.getBoundingClientRect(); dust.setAttribute("data-on", "");
      land.removeAttribute("data-crack"); void land.getBoundingClientRect(); land.setAttribute("data-crack", "");
      setTimeout(() => delete giant.dataset.stomp, 160);
    }, 130);
    gx = gx > 32 ? 2 : gx + 4;   // his pads are drawn on the right: both stay clear of them
    giant.style.left = `${gx}%`;
  };
  const tiptoe = (v: number) => {
    mouse.dataset.hop = "";
    squeak(ctx.currentTime, 0.9 + v * 0.4);
    const n = TUNE[ti++ % TUNE.length];
    void note("marimba", n, { gain: 0.7 });
    setTimeout(() => delete mouse.dataset.hop, 200);
    mx = mx > 62 ? 44 : mx + 3;
    mouse.style.left = `${mx}%`;
    // A note leaves the mouse: a small flat circle on a stem, rising and fading (drawn, not a glyph).
    const r = mouse.getBoundingClientRect(), s = el.getBoundingClientRect();
    const g = document.createElementNS(NS, "g");
    g.innerHTML = `<circle cx="0" cy="0" r="9" fill="var(--c3)"/><rect x="6" y="-30" width="4" height="30" fill="var(--c3)"/>`;
    const x0 = r.left - s.left + r.width * 0.7, y0 = r.top - s.top;
    g.setAttribute("transform", `translate(${x0} ${y0})`);
    notes.append(g);
    g.animate([{ transform: `translate(${x0}px, ${y0}px)`, opacity: 1 }, { transform: `translate(${x0 + 30}px, ${y0 - 160}px)`, opacity: 0 }], { duration: 1100, easing: "cubic-bezier(.16,1,.3,1)" }).onfinish = () => g.remove();
  };

  return {
    // The two left columns are the giant, the two right the mouse, however hard he hits: at five
    // "softly" is hard to do on purpose, and the pads on screen can only show him where.
    el, board: { pad: (i) => (i % 4 < 2 ? { tone: 1, face: GIANT_FACE } : { tone: 2, face: MOUSE_FACE }) },
    pad(i, v) { if (i % 4 < 2) stomp(Math.max(v, 0.6)); else tiptoe(Math.min(v, 0.5)); w.lit(i, 1); },
    stop() { offBeat(); duck(1, 0.3); },
    nudge() {
      // The move itself, one of each: the giant stomps, and a beat later the mouse hops, with their
      // pads lit as they do it. Then the mouse is right up against the giant, who looks down.
      stomp(0.6); w.lit(5, 1);
      setTimeout(() => { tiptoe(0.4); w.lit(6, 1); }, 700);
      mx = Math.min(64, gx + 26);
      mouse.style.left = `${mx}%`;
      const t = nextBeat(w.clock, 2);
      [0, 0.14, 0.28].forEach((d, k) => squeak(t + d, 1 + k * 0.15));
      setTimeout(() => { mouse.dataset.hop = ""; giant.dataset.look = ""; }, 400);
      setTimeout(() => { delete mouse.dataset.hop; }, 650);
      setTimeout(() => { delete giant.dataset.look; }, 2200);
      glow(w, [5, 6]);
    },
  };
}

// ── 4. Konsert ─────────────────────────────────────────────────────

/**
 * The concert: he is the star. The crowd answers him: the people in front of the keys he hits
 * jump (the whole section cheers when he is on the beat, four in a row and the hall goes up),
 * and when he plays a bar and stops, the crowd claps his rhythm back to him. His mic goes
 * through the stage speakers with an echo. As he leaves, the hall cheers him out.
 */
export function konsert(w: World): Scene {
  const people: { x: number }[] = [];
  const heads = (row: number, n: number, y: number, r: number) => Array.from({ length: n }, (_, k) => {
    const x = (k + 0.5 + (row % 2) * 0.5) * (1000 / n);
    people.push({ x: x / 1000 });
    return `<g class="h${row ? " b" : ""}"><circle cx="${x}" cy="${y}" r="${r}"/><rect x="${x - r * 1.1}" y="${y + r * 0.6}" width="${r * 2.2}" height="${r * 3}" rx="${r}"/>
      <line class="arm" x1="${x - r}" y1="${y + r}" x2="${x - r * 1.8}" y2="${y - r * 1.6}"/><line class="arm" x1="${x + r}" y1="${y + r}" x2="${x + r * 1.8}" y2="${y - r * 1.6}"/></g>`;
  }).join("");
  const starAt = (left: string, kind: number, cc: string) => `<div class="star" style="left:${left};--cc:${cc}">
    <div class="cr" data-awake style="--cc:${cc};width:100%;height:100%">${creature(kind)}</div>
    <svg class="mic" viewBox="0 0 40 120" aria-hidden="true"><rect x="10" y="0" width="20" height="30" rx="10"/><rect x="18" y="28" width="4" height="86"/><rect x="6" y="112" width="28" height="8" rx="4"/></svg></div>`;
  const stars = w.duet ? starAt("28%", 0, "var(--c1)") + starAt("52%", 2, "var(--c2)") : starAt("var(--mid)", 0, "var(--c1)");
  const el = html(`<div class="stage"><div class="hall">
    <svg class="bars" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true"></svg>
    <div class="screen">${w.cover ? `<img src="${w.cover}" alt="">` : `<svg class="disc" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="var(--c1)"/><circle cx="50" cy="50" r="22" fill="var(--ink)"/><circle cx="50" cy="50" r="8" fill="var(--c2)"/></svg>`}</div>
    <svg class="spots" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
      <polygon points="80,0 140,0 520,600 300,600" fill="var(--c1)"/><polygon points="860,0 920,0 700,600 480,600" fill="var(--c2)"/><polygon points="470,0 530,0 640,600 360,600" fill="var(--c3)"/></svg>
    <div class="platform"></div>${stars}
    <div class="crowd"><svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">${heads(1, 22, 80, 22)}${heads(0, 18, 130, 30)}</svg></div>
  </div></div>`);
  const hall = el.querySelector<HTMLElement>(".hall")!;
  const bars = el.querySelector<SVGSVGElement>(".bars")!, crowd = el.querySelector<HTMLElement>(".crowd")!;
  const starEls = Array.from(el.querySelectorAll<HTMLElement>(".star")), spots = Array.from(el.querySelectorAll<SVGPolygonElement>(".spots polygon"));
  const headEls = Array.from(crowd.querySelectorAll<SVGGElement>(".h"));
  const N = 40;
  bars.innerHTML = Array.from({ length: N }, (_, k) => `<rect x="${k * (1000 / N) + 3}" width="${1000 / N - 6}" y="600" height="0" fill="${colourOf(k)}" opacity="0.55"/>`).join("");
  const rects = Array.from(bars.querySelectorAll("rect"));
  const fbins = new Uint8Array(analyser.frequencyBinCount);
  const beat = w.clock.beat;

  // ── his mic, through the stage speakers with an echo a dotted eighth long ──
  let micAn: AnalyserNode | null = null, gate: GainNode | null = null, stopMic: (() => void) | null = null, stopped = false;
  const micBuf = new Float32Array(512);
  void (async () => {
    try {
      const stream = await w.mic();
      const src = ctx.createMediaStreamSource(stream);
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 140;
      gate = ctx.createGain(); gate.gain.value = 0;
      const dry = ctx.createGain(); dry.gain.value = 0.9;
      const delay = ctx.createDelay(2); delay.delayTime.value = beat * 0.75;
      const fb = ctx.createGain(); fb.gain.value = 0.38;
      const tone = ctx.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 2600;
      const wet = ctx.createGain(); wet.gain.value = 0.55;
      micAn = ctx.createAnalyser(); micAn.fftSize = 512;
      src.connect(hp); hp.connect(micAn); hp.connect(gate);
      gate.connect(dry).connect(master);
      gate.connect(delay); delay.connect(tone).connect(fb).connect(delay); tone.connect(wet).connect(master);
      hall.dataset.mic = "";
      // Every node of the chain, so stopping takes all of it off `master`, which lives for days;
      // the echo loop above would otherwise keep itself alive.
      const chain: AudioNode[] = [src, hp, micAn, gate, dry, delay, fb, tone, wet];
      stopMic = () => {
        gate!.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        setTimeout(() => { for (const n of chain) n.disconnect(); for (const t of stream.getTracks()) t.stop(); }, 1500);
      };
      // Left before the mic said yes: nothing may stay listening.
      if (stopped) return stopMic();
      w.log("Mikrofonen går gjennom høyttalerne, med ekko. Hyler det: hodetelefoner eller lavere volum.");
    } catch {
      w.log("Ingen mikrofon: stjerna synger ikke, men publikum svarer på tastene.");
    }
  })();

  let raf = 0;
  const draw = () => {
    analyser.getByteFrequencyData(fbins);
    for (let k = 0; k < N; k++) {
      const lo = Math.floor(2 * (fbins.length / 4) ** (k / N)), hi = Math.max(lo + 1, Math.floor(2 * (fbins.length / 4) ** ((k + 1) / N)));
      let m = 0; for (let b = lo; b < hi; b++) m = Math.max(m, fbins[b]);
      const hgt = (m / 255) * 560;
      rects[k].setAttribute("y", String(600 - hgt)); rects[k].setAttribute("height", String(hgt));
    }
    if (micAn && gate) {
      micAn.getFloatTimeDomainData(micBuf);
      let s = 0; for (const x of micBuf) s += x * x;
      const rms = Math.sqrt(s / micBuf.length);
      // A gate: the room's hum stays out of the speakers; his voice opens it.
      gate.gain.setTargetAtTime(rms > 0.02 ? 1 : 0, ctx.currentTime, rms > 0.02 ? 0.01 : 0.15);
      const open = Math.min(1, rms * 9).toFixed(2);
      starEls.forEach((st) => st.style.setProperty("--open", open));
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);

  /** The people in front of a spot (0..1 across) jump; `size` widens the circle. */
  const hey = (x: number, size: number) => {
    const reach = 0.08 + size * 0.22;
    headEls.forEach((h, k) => {
      if (Math.abs(people[k].x - x) > reach) return;
      h.removeAttribute("data-hey"); void h.getBoundingClientRect(); h.setAttribute("data-hey", "");
      setTimeout(() => h.removeAttribute("data-hey"), 420);
    });
  };
  const clapAt = (when: number, level = 1) => {
    crowdClap(when, level);
    setTimeout(() => { crowd.dataset.clap = ""; setTimeout(() => delete crowd.dataset.clap, 140); }, Math.max(0, (when - ctx.currentTime) * 1000));
  };

  // The show: the crowd cheers, the lights sweep, then his music.
  cheer(ctx.currentTime, 3);
  crowd.dataset.cheer = "";
  setTimeout(() => delete crowd.dataset.cheer, 2600);
  recordBus.gain.value = remix.hits.length ? 0.35 : 1;

  /** His hits by bar, as eighth positions (0..7); the crowd claps a bar back once he pauses. */
  const played = new Map<number, Set<number>>();
  let echoBar = -1, streak = 0;
  const off = w.clock.onBeat((n, when) => {
    const ms = Math.max(0, (when - ctx.currentTime) * 1000);
    setTimeout(() => {
      crowd.toggleAttribute(n % 2 ? "data-jump" : "data-jump2", true);
      crowd.removeAttribute(n % 2 ? "data-jump2" : "data-jump");
      starEls.forEach((st, k) => st.toggleAttribute("data-up", (n + k) % 2 === 0));
      spots.forEach((p, k) => { p.style.transform = `rotate(${Math.sin(n * 0.7 + k * 2) * 6}deg)`; });
    }, ms);
    // His remix plays on top, if he made one.
    const bar2 = n % 8;
    for (const h of remix.hits) {
      const s = h.step - bar2 * 2;
      if ((s === 0 || s === 1) && remix.chops[h.slice]) play(remix.chops[h.slice], { when: when + s * beat / 2, gain: 0.8 });
    }
    if (n % 4 === 0) {
      // A bar he played (two hits or more), then a bar's start with no echo going: clap it back.
      const bar = n / 4, prev = played.get(bar - 1);
      if (prev && prev.size >= 2 && echoBar !== bar - 1) {
        echoBar = bar;
        for (const p of prev) clapAt(when + (p * beat) / 2, 1.1);
        setTimeout(() => { crowd.dataset.cheer = ""; setTimeout(() => delete crowd.dataset.cheer, 300); }, Math.max(0, (when + 4 * beat - ctx.currentTime) * 1000));
      }
      played.delete(bar - 2);
    }
    if (n > 0 && n % 32 === 0) {
      cheer(when, 2.4);
      setTimeout(() => { crowd.dataset.cheer = ""; w.burst(innerWidth / 2, innerHeight * 0.3, 18); setTimeout(() => delete crowd.dataset.cheer, 2000); }, ms);
    }
  });

  let kit: AudioBuffer[] = [];
  void Promise.all(["kick.flac", "snare.flac", "hat-closed.flac", "clap.ogg"].map((f) => sample(`drums/${f}`))).then((b) => { kit = b; });
  const lat = () => (ctx.outputLatency || 0) + (ctx.baseLatency || 0);

  return {
    el, board: { pad: (i) => ({ tone: (i % 3) + 1 as 1 | 2 | 3 }) },
    pad(i, v) {
      const src = remix.chops.length ? remix.chops[i] : kit[i % 4];
      if (src) play(src, { gain: Math.max(0.5, v) });
      const st = starEls[w.duet && i >= 8 ? 1 : 0];
      st.dataset.flash = "";
      setTimeout(() => delete st.dataset.flash, 180);
      spots[i % 3].style.opacity = "0.5";
      setTimeout(() => { spots[i % 3].style.opacity = ""; }, 200);
      w.lit(i, 1);

      // What he hears is late by the output latency: judge against that.
      const f = w.clock.at(ctx.currentTime - lat());
      const onBeat = Math.abs(f - Math.round(f)) * beat < 0.09;
      // The people in front of the pad he hit: its column, over the part of the hall he can see.
      const x = (((i % 4) + 0.5) / 4) * 0.76;
      if (onBeat) {
        streak++;
        const big = streak % 4 === 0;
        hey(big ? 0.5 : x, big ? 3 : 0.35);
        whoo(ctx.currentTime, big ? 1 : 0.45);
        if (big) { cheer(ctx.currentTime, 1.6, 0.7); const s = el.getBoundingClientRect(); w.burst(s.width * x, s.height * 0.75, 14); }
      } else {
        streak = 0;
        hey(x, 0);   // off the beat still moves the few in front: a miss costs nothing
      }
      const e = Math.round(f * 2), bar = Math.floor(e / 8);
      if (bar !== echoBar) {
        if (!played.has(bar)) played.set(bar, new Set());
        played.get(bar)!.add(e - bar * 8);
      }
    },
    nudge() {
      // The crowd chants: claps on 2 and 4 for a bar, arms up; the star waves; two keys glow.
      const t = nextBeat(w.clock);
      [1, 3, 5, 7].forEach((b) => clapAt(t + b * beat, 0.9));
      starEls.forEach((st) => { st.dataset.flash = ""; setTimeout(() => delete st.dataset.flash, 500); });
      glow(w, w.duet ? [3, 12] : [6, 9], 8 * beat * 1000);
    },
    bye() {
      starEls.forEach((st) => { st.dataset.bow = ""; });
      cheer(ctx.currentTime, 2.2, 0.9);
      crowd.dataset.cheer = "";
    },
    stop() { stopped = true; cancelAnimationFrame(raf); off(); stopMic?.(); recordBus.gain.value = 1; },
  };
}
