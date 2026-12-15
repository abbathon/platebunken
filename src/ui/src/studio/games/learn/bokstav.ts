/**
 * Bokstavbandet, the letter band (research 21 §3.4, concept 1), from prototype/studio-games.
 *
 * Four creatures stand over four wide keys, each with one capital letter in its speech bubble
 * (the same letter is on its key). A pad in a creature's column, or its wide key, makes it sing:
 * a note from the record's chord on the next eighth, so four letters make a riff, and the voice
 * says the letter. The bottom row of pads sings an octave down, the top row an octave up; a hard
 * hit is loud, a soft one quiet. When every creature has sung a few times, the band plays the
 * four back as a riff, and one creature gets the next letter (progress.ts: Språkløyper's order).
 *
 * With the parent's "rop" switch on, every other bar the record ducks and one letter is called.
 * Hit that creature and it joins the band (its note loops on its beat); hit another and that one
 * just sings its own letter, as always. Nothing is wrong: after three calls the call moves on,
 * and a creature passed over twice joins by itself. A new letter's creature waves when it is
 * called (errorless); a letter he knows is called once without the wave, so he has to listen.
 *
 * The voice says the letter's NAME ("ess", Piper). Its SOUND ("sss") has to be recorded by a
 * person (research 21 §3.2): the parent records them in /admin, one per letter. Where a letter
 * has one, a creature that brings its letter in or a letter that is called says the name and
 * the sound follows ("ess … sss"). A hit on a creature (and the riff) always says the name (the
 * owner's choice, 2026-12-15; research 04: names at this age). A letter with no recording is
 * said by its name everywhere; for the nine vowels the two are the same.
 * With no voice and no recording, a creature sings its note and the letter on screen carries it.
 *
 * His name's letters come first in the queue (the parent types the name in /admin; games.ts
 * asks for its letters as the game starts, progress.ts orders them).
 */
import { cheer, crowdClap, ctx, duck, note } from "../sound.ts";
import { creature, type Scene, type World } from "../scenes.ts";
import { at, chordAt, html, nextBeat } from "./stage.ts";
import { hasSound, hush, prepare, prepareLetters, say, soundOf, voiceNote, type SayOpts } from "./voice.ts";
import { BOKSTAV_WORDS, LETTER_NAMES } from "./words.ts";

export interface BokstavCfg {
  /** The four letters on stage, by creature. */
  letters(): string[];
  /** Is the call on (read every bar, so the parent's switch works at once)? */
  call(): boolean;
  /** Should this call show which creature (wave and ring)? */
  showsWhere(letter: string, callNo: number): boolean;
  /** He answered a call; `first` if before it was repeated. */
  answered(letter: string, first: boolean): void;
  /** A round is done; returns the four for the next (one swapped). */
  roundDone(): string[];
}

/** A hit (and the riff): the letter's name, recorded sound or not. */
const voiced = (l: string, o: SayOpts): boolean => say(LETTER_NAMES[l], o);
/** A letter brought in or called: its name, then its recorded sound if there is one. */
function named(l: string, o: SayOpts): boolean {
  const said = say(LETTER_NAMES[l], o);
  if (!hasSound(l)) return said;
  return say(soundOf(l), { ...o, queue: said });
}

/** The pad rows shift a creature's note: the bottom row an octave down, the top row an octave up. */
const ROW = [-12, 0, 0, 12];

export function bokstav(w: World, cfg: BokstavCfg): Scene {
  let set = cfg.letters().slice();
  prepare([...set.map((l) => LETTER_NAMES[l]), ...BOKSTAV_WORDS]);
  prepareLetters();
  const el = html(`<div class="stage band-stage"><div class="sky">${w.cover ? `<img src="${w.cover}" alt="">` : ""}</div>
    <svg class="lights" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>
    <div class="floor"></div>
    <div class="band">${[0, 1, 2, 3].map((c) => `<div class="lc" data-c="${c}">
      <div class="bubble"><span class="g"></span></div>
      <div class="body">${creature(c)}</div></div>`).join("")}</div></div>`);
  const lcs = Array.from(el.querySelectorAll<HTMLElement>(".lc"));
  const spots = el.querySelector<SVGSVGElement>(".lights")!;
  const paint = () => { lcs.forEach((lc, c) => { lc.querySelector(".g")!.textContent = set[c]; }); w.labels(set); };

  type Phase = "intro" | "play" | "riff" | "bye";
  let phase: Phase = "intro", alive = true;
  const joined = [false, false, false, false], sung = [0, 0, 0, 0], passes = [0, 0, 0, 0];
  let intro = [0, 1, 2, 3], target = -1, callNo = 0, riffBeats = 0, riffDue = false, playBars = 0, last = 3;
  duck(0.6, 0.4);

  /** A spotlight per creature, placed once the band has a size. */
  const placeSpots = () => {
    const s = el.getBoundingClientRect();
    if (!s.width) return;
    spots.innerHTML = lcs.map((lc) => {
      const r = lc.getBoundingClientRect(), x = ((r.left + r.width / 2 - s.left) / s.width) * 100, half = (r.width / s.width) * 50;
      return `<polygon points="${x - 2},0 ${x + 2},0 ${x + half},100 ${x - half},100"/>`;
    }).join("");
  };
  paint();
  // For the parent's console: which voice he hears, once the clips have had a moment.
  setTimeout(() => { if (alive) w.log(`Bokstavbandet: ${voiceNote()}`); }, 4000);
  requestAnimationFrame(() => { if (alive) placeSpots(); });
  addEventListener("resize", placeSpots);
  const spot = (c: number, on: boolean) => spots.children[c]?.toggleAttribute("data-on", on);

  /**
   * Creature c sings at `when`: its note from the chord, and the voice says its letter's name. `quiet` is a band loop, not a hit; `intro` brings a letter in: name, then sound.
   */
  const sing = (c: number, v: number, when: number, row = 1, quiet = false, intro = false) => {
    const l = set[c], ch = chordAt(w, when);
    const n = ch[c % ch.length] + (c === 3 ? 12 : 0) + ROW[row];
    void note("marimba", n, { when, gain: quiet ? 0.3 : 0.25 + v * 0.5 });
    const lc = lcs[c];
    at(when, () => {
      if (!alive) return;
      if (!quiet) (intro ? named : voiced)(l, { volume: 0.4 + v * 0.6 });
      lc.style.setProperty("--v", String(quiet ? 0.4 : v));
      lc.removeAttribute("data-sing"); void lc.offsetWidth; lc.dataset.sing = "";
      setTimeout(() => lc.removeAttribute("data-sing"), 320);
    });
  };

  const clearCall = () => {
    if (target >= 0) { lcs[target].removeAttribute("data-wave"); w.call(target, false); }
  };

  const join = (c: number, himself: boolean) => {
    joined[c] = true;
    clearCall();
    target = -1; callNo = 0;
    spot(c, true);
    lcs[c].dataset.joined = "";
    const t = ctx.currentTime, ch = chordAt(w, t);
    for (const p of ch) void note("piano", p, { gain: 0.4 });
    if (himself) {
      crowdClap(nextBeat(w.clock), 0.9);
      const r = lcs[c].getBoundingClientRect(), s = el.getBoundingClientRect();
      w.burst(r.left - s.left + r.width / 2, r.top - s.top + r.height * 0.3, 16);
    }
    duck(0.6, 0.3);
    if (joined.every(Boolean)) riffDue = true;
  };

  /** Every other bar: the record ducks and one letter is called. */
  const callOut = (when: number) => {
    if (target < 0 || joined[target]) {
      const order = [1, 2, 3, 4].map((d) => (last + d) % 4).filter((c) => !joined[c]);
      // Those passed over come back after the others.
      order.sort((a, b) => passes[a] - passes[b]);
      if (!order.length) return;
      target = last = order[0]; callNo = 0;
    }
    callNo++;
    if (callNo > 3) {
      // Three calls went by: move on. The second time round the creature comes in by itself; nobody is stuck.
      clearCall();
      passes[target]++;
      if (passes[target] >= 2) { cfg.answered(set[target], false); join(target, false); return; }
      const t = target; target = -1;
      last = t;
      callOut(when);
      return;
    }
    const l = set[target], where = cfg.showsWhere(l, callNo), c = target;
    lcs[c].toggleAttribute("data-wave", where);
    w.call(c, where);
    duck(0.22, 0.15);
    at(when + 1.5 * w.clock.beat, () => { if (alive && phase === "play") duck(0.6, 0.4); });
    // No voice: the called creature sings its own note instead, and waves whatever it knows.
    at(when, () => {
      if (!alive || named(l, { loud: true })) return;
      lcs[c].toggleAttribute("data-wave", true); w.call(c, true);
      sing(c, 0.8, when);
    });
  };

  const startRiff = () => {
    phase = "riff"; riffBeats = 0; riffDue = false;
    clearCall();
    duck(1, 0.2);
    cheer(ctx.currentTime, 3.6, 0.7);
    el.dataset.riff = "";
    lcs.forEach((_, c) => spot(c, true));
  };
  const endRiff = () => {
    delete el.dataset.riff;
    const before = set;
    set = cfg.roundDone().slice();
    for (let c = 0; c < 4; c++) { joined[c] = false; sung[c] = 0; passes[c] = 0; spot(c, false); delete lcs[c].dataset.joined; }
    target = -1; callNo = 0; playBars = 0;
    // The creature with the new letter shows it and sings it, before the next round.
    intro = [0, 1, 2, 3].filter((c) => set[c] !== before[c]);
    intro.forEach((c) => lcs[c].querySelector(".bubble")!.animate([{ transform: "rotateY(90deg) scale(0.6)" }, { transform: "none" }], { duration: 500, easing: "cubic-bezier(.16,1,.3,1)" }));
    paint();
    phase = intro.length ? "intro" : "play";
    duck(0.6, 0.4);
  };

  const offBeat = w.clock.onBeat((b, when) => {
    if (!alive) return;
    const bar = b % 4 === 0, barNo = Math.floor(b / 4);
    at(when, () => { if (alive) el.toggleAttribute("data-up", b % 2 === 0); });
    if (phase === "intro") {
      // One creature a bar: it sings its letter.
      if (!bar) return;
      const c = intro.shift();
      if (c === undefined) { phase = "play"; playBars = 0; }
      else { sing(c, 0.9, when, 1, false, true); return; }
    }
    if (phase === "riff") {
      // Two bars: the four, one a beat, over the record at full level.
      if (riffBeats >= 8 && bar) { endRiff(); return; }
      sing(riffBeats % 4, 1, when);
      crowdClap(when, 0.5);
      riffBeats++;
      return;
    }
    if (phase !== "play") return;
    if (bar) playBars++;
    if (bar && riffDue) { startRiff(); sing(0, 1, when); riffBeats = 1; return; }
    // Those who have joined keep their note on their own beat.
    for (let c = 0; c < 4; c++) if (joined[c] && b % 4 === c) {
      const ch = chordAt(w, when);
      void note("marimba", ch[c % ch.length] + (c === 3 ? 12 : 0), { when, gain: 0.3 });
    }
    if (cfg.call()) {
      if (bar && barNo % 2 === 0) callOut(when);
    } else {
      if (target >= 0) { clearCall(); target = -1; callNo = 0; }
      // Free play: when every creature has sung a few times, the band plays them back as a riff.
      if (bar && playBars >= 12 && sung.every((s) => s >= 3)) riffDue = true;
    }
  });

  return {
    el, strip: "letters",
    pad(i, v) {
      const c = i % 4, row = Math.floor(i / 4) % 4;
      w.lit(i, 1);
      if (phase === "bye") return;
      sing(c, v, nextBeat(w.clock, 2), row);
      sung[c]++;
      if (phase === "play" && cfg.call() && c === target && !joined[c]) {
        cfg.answered(set[c], callNo === 1);
        join(c, true);
      }
    },
    stop() { alive = false; offBeat(); removeEventListener("resize", placeSpots); duck(1, 0.3); hush(); },
    nudge() {
      // Nobody has played: one creature waves and sings, and its key glows.
      if (phase !== "play" || target >= 0) return;
      const c = Math.floor(Math.random() * 4);
      sing(c, 0.7, nextBeat(w.clock));
      lcs[c].dataset.wave = ""; w.call(c, true);
      setTimeout(() => { lcs[c].removeAttribute("data-wave"); if (target !== c) w.call(c, false); }, 2400);
    },
    finale() {
      phase = "bye";
      clearCall(); hush();
      duck(1, 0.2);
      el.dataset.riff = "";
      lcs.forEach((_, c) => spot(c, true));
      const t = nextBeat(w.clock);
      [0, 1, 2, 3].forEach((c) => {
        const ch = chordAt(w, t);
        void note("marimba", ch[c % ch.length] + (c === 3 ? 12 : 0), { when: t + c * w.clock.beat * 0.5, gain: 0.6 });
        at(t + c * w.clock.beat * 0.5, () => { lcs[c].dataset.sing = ""; setTimeout(() => lcs[c].removeAttribute("data-sing"), 300); });
      });
      cheer(ctx.currentTime, 2.4, 0.6);
      return 2600;
    },
    encore() {
      delete el.dataset.riff;
      lcs.forEach((_, c) => spot(c, joined[c]));
      phase = "play"; duck(0.6, 0.3);
    },
  };
}
