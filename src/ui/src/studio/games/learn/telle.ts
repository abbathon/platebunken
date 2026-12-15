/**
 * Telletromma, the counting drum (research 21 §3.4, concept 2), from prototype/studio-games.
 *
 * A numeral comes up with its dots (a row to three, a dice face for four and five, two rows of
 * five from six). Every pad is a drum, and every hit is counted: one hit, one word, one dot, one
 * stomp from the giant, one step up the record's scale. On the last one the band lands the
 * record's chord and the record comes up. More hits after that are just drumming. If he stops
 * early the giant taps the rest on the beat, counting on; from then on the giant's taps are the
 * count and his hits drum along (count.ts). Nothing is ever "too many" or "too few", and there
 * is no score: the window of numbers moves by itself (progress.ts), and he never sees it.
 *
 * After four numbers, free play: the record and the drums, no number, for four bars. Then the
 * next number comes. Under reduced motion the giant does not step, stomp or jump and the dots
 * fill without popping: the sound, the colour and the words carry it.
 */
import { boom, cheer, crowdClap, ctx, duck, note, play, sample } from "../sound.ts";
import type { Scene, World } from "../scenes.ts";
import { Counting } from "./count.ts";
import { pickNumber } from "./progress.ts";
import { countScale, chordsOf } from "./scale.ts";
import { at, chordAt, glow, html, nextBeat, still } from "./stage.ts";
import { chimes, hush, prepare, say, voiceNote } from "./voice.ts";
import { NUMBER_WORDS, TELLE_WORDS, praise } from "./words.ts";

/** Every pad is a drum: the CC0 kit, bottom-left pad first. */
const KIT = ["kick.flac", "snare.flac", "hat-closed.flac", "hat-open.flac", "clap.ogg", "tom-lo.flac", "tom-mid.flac", "tom-hi.flac",
  "wood.flac", "cowbell.flac", "crash.flac", "shaker.ogg", "ride.flac", "tambourine.ogg", "snap.flac", "triangle.flac"];

export interface TelleCfg {
  /** The numbers a round draws from right now. */
  window(): readonly number[];
  /** A round ended: did he get there himself, and did he stop on the number? */
  result(n: number, himself: boolean, stopped: boolean): void;
}

/** Dice faces on a 3×3 grid (cell numbers, reading order). */
const DICE: Record<number, number[]> = { 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8] };

function dotsFor(n: number): string {
  if (n <= 3) return `<div class="dots row">${`<i class="d"></i>`.repeat(n)}</div>`;
  if (n <= 5) return `<div class="dots dice">${Array.from({ length: 9 }, (_, c) => (DICE[n].includes(c) ? `<i class="d"></i>` : `<b></b>`)).join("")}</div>`;
  return `<div class="dots ten">${Array.from({ length: 10 }, (_, c) => (c < n ? `<i class="d" data-r="${c < 5 ? 1 : 2}"></i>` : `<i class="ghost"></i>`)).join("")}</div>`;
}

export function telle(w: World, cfg: TelleCfg): Scene {
  prepare(TELLE_WORDS);
  const el = html(`<div class="stage telle"><div class="sky">${w.cover ? `<img src="${w.cover}" alt="">` : ""}</div>
    <div class="shake">
    <svg class="land" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
      <path class="hill2" d="M0 430c140-70 260-90 400-40s300 40 600-30v240H0z"/>
      <path class="hill1" d="M0 470c200-40 380-20 520 10s330 20 480-20v160H0z"/>
      <rect class="ground" x="0" y="520" width="1000" height="80"/>
      <path class="crack" d="M180 525l20 22-16 18 22 20M220 528l-12 30 18 16"/></svg>
    <div class="giant" style="left:7%"><svg viewBox="0 0 200 280" aria-hidden="true"><g class="whole">
      <rect class="legL" x="52" y="200" width="38" height="78" rx="14"/><rect class="legR" x="110" y="200" width="38" height="78" rx="14"/>
      <rect class="bd" x="22" y="40" width="156" height="180" rx="66"/>
      <rect class="bl armL" x="10" y="110" width="30" height="70" rx="15"/><rect class="bl armR" x="160" y="110" width="30" height="70" rx="15"/>
      <circle class="ey" cx="76" cy="100" r="17"/><circle class="ey" cx="124" cy="100" r="17"/>
      <circle class="pu" cx="80" cy="104" r="8"/><circle class="pu" cx="128" cy="104" r="8"/>
      <rect class="mo" x="70" y="140" width="60" height="16" rx="8"/></g></svg>
      <svg class="dust" viewBox="0 0 200 60" style="position:absolute;left:0;bottom:-6%;width:100%;overflow:visible" aria-hidden="true">
        <circle cx="40" cy="40" r="14" style="--dx:-40px"/><circle cx="80" cy="46" r="10" style="--dx:-14px"/><circle cx="130" cy="46" r="12" style="--dx:16px"/><circle cx="170" cy="40" r="15" style="--dx:42px"/></svg></div>
    <div class="count" hidden><div class="num"></div><div class="dotbox"></div></div>
    <div class="conductor free" hidden><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="vinyl" cx="50" cy="50" r="49"/>
      ${[42, 36, 30, 24].map((r) => `<circle class="groove" cx="50" cy="50" r="${r}"/>`).join("")}
      <circle class="label" cx="50" cy="50" r="16"/><circle cx="50" cy="50" r="2.4" fill="var(--ink)"/></svg></div>
    </div></div>`);
  const giant = el.querySelector<HTMLElement>(".giant")!, land = el.querySelector<SVGElement>(".land")!;
  const dust = giant.querySelector<SVGElement>(".dust")!;
  const count = el.querySelector<HTMLElement>(".count")!, num = count.querySelector<HTMLElement>(".num")!, box = count.querySelector<HTMLElement>(".dotbox")!;
  const disc = el.querySelector<HTMLElement>(".free")!;

  type Phase = "wait" | "count" | "party" | "free" | "bye";
  let phase: Phase = "wait", alive = true;
  let n = 0, c = new Counting(1), extra = 0, reachedAt = 0, partyBeats = 0, freeBeats = 0, rounds = 0;
  let foot: "L" | "R" = "L", dots: HTMLElement[] = [];
  duck(0.5, 0.4);

  const stomp = (hard: boolean) => {
    if (still()) return;
    foot = foot === "L" ? "R" : "L";
    giant.dataset.step = foot;
    setTimeout(() => {
      if (!alive) return;
      delete giant.dataset.step;
      giant.dataset.stomp = "";
      w.shake(hard ? 12 : 5);
      dust.removeAttribute("data-on"); void dust.getBoundingClientRect(); dust.setAttribute("data-on", "");
      if (hard) { land.removeAttribute("data-crack"); void land.getBoundingClientRect(); land.setAttribute("data-crack", ""); }
      setTimeout(() => delete giant.dataset.stomp, 150);
    }, 90);
  };

  /** The number, said (or, with no voice, as that many chimes). */
  const announce = () => { if (!say(NUMBER_WORDS[n], { loud: true })) chimes(n, ctx.currentTime + 0.05, 0.14); };

  const newRound = () => {
    n = pickNumber(cfg.window(), n);
    c = new Counting(n); extra = 0;
    phase = "count";
    num.textContent = String(n);
    box.innerHTML = dotsFor(n);
    dots = Array.from(box.querySelectorAll<HTMLElement>(".d"));
    count.hidden = false; disc.hidden = true;
    delete count.dataset.done; delete giant.dataset.cheer;
    giant.dataset.look = "";
    if (!still()) count.animate([{ transform: "translate(-50%, -8%) scale(0.5)", opacity: 0 }, { transform: "translate(-50%, 0) scale(1)", opacity: 1 }], { duration: 520, easing: "cubic-bezier(.16,1,.3,1)" });
    duck(0.42, 0.3);
    if (rounds === 0) w.log(`Telletromma: ${voiceNote()}`);
    announce();
  };

  /** One more was counted (c.k went up): his hit, or the giant's tap. */
  const tick = (byGiant: boolean) => {
    const k = c.k;
    const d = dots[k - 1];
    if (d) {
      d.dataset.on = "";
      if (!still()) d.animate([{ transform: "scale(0.3)" }, { transform: "scale(1.35)" }, { transform: "scale(1)" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
    }
    const last = k === n;
    say(NUMBER_WORDS[k], { loud: last, count: true });
    // The count climbs the record's scale (in C over his record's own sound: its key is not known).
    void note("marimba", countScale(chordsOf(w.record))[k - 1], { gain: last ? 0.9 : 0.6 });
    if (byGiant) boom(ctx.currentTime, 0.7);
    stomp(byGiant || last);
    if (last) reach();
  };

  const reach = () => {
    const himself = !c.helping;
    phase = "party"; partyBeats = 0; extra = 0; reachedAt = ctx.currentTime;
    count.dataset.done = ""; giant.dataset.cheer = ""; delete giant.dataset.look;
    // The band lands the record's chord, and the record comes up.
    const t = ctx.currentTime, ch = chordAt(w, t);
    void note("piano", ch[0] - 12, { gain: 0.8 });
    for (const p of ch) { void note("piano", p, { gain: 0.5 }); void note("marimba", p + 12, { gain: 0.45 }); }
    void sample("drums/crash.flac").then((b) => play(b, { gain: himself ? 0.5 : 0.25 }));
    boom(t, 1);
    duck(1, 0.2);
    w.shake(16);
    const r = num.getBoundingClientRect(), s = el.getBoundingClientRect();
    w.burst(r.left - s.left + r.width / 2, r.top - s.top + r.height / 2, himself ? 28 : 10);
    if (himself) {
      cheer(t + 0.1, 2.6, 0.6);
      for (let b = 1; b <= 4; b++) crowdClap(nextBeat(w.clock) + (b - 1) * w.clock.beat, 0.8);
    }
    say(praise(n, himself), { queue: true });
  };

  const endRound = () => {
    cfg.result(n, !c.helping, !c.helping && extra <= 1);
    rounds++;
    delete giant.dataset.cheer; delete giant.dataset.jump;
    if (rounds % 4 === 0) {
      // Free play after four numbers (research 17: every game ends in free play): just drums and the record.
      phase = "free"; freeBeats = 0;
      count.hidden = true; disc.hidden = false;
      delete count.dataset.done;
      duck(0.9, 0.4);
    } else newRound();
  };

  const offBeat = w.clock.onBeat((b, when) => at(when, () => {
    if (!alive) return;
    giant.toggleAttribute("data-breathe", b % 2 === 0);
    const bar = b % 4 === 0;
    if (phase === "wait") { if (bar) newRound(); return; }
    if (phase === "count") {
      // He stopped early (two bars), or never started (four): the giant taps the rest, counting on.
      const what = c.beat();
      if (what === "tap") tick(true);
      // Nothing yet after two bars: say the number again and show where to hit.
      else if (what === "remind") { announce(); glow(w, [5, 6, 9, 10]); }
      return;
    }
    if (phase === "party") {
      partyBeats++;
      count.toggleAttribute("data-b", b % 2 === 0);
      giant.toggleAttribute("data-jump", b % 2 === 0 && !still());
      if (bar && partyBeats >= 6) endRound();
      return;
    }
    if (phase === "free") {
      freeBeats++;
      if (!still()) giant.dataset.step = b % 2 ? "L" : "R";
      if (bar && freeBeats >= 16) { delete giant.dataset.step; newRound(); }
    }
  }));

  return {
    el, strip: "pads",
    pad(i, v) {
      void sample(`drums/${KIT[i % 16]}`).then((b) => play(b, { gain: 0.35 + v * 0.65 }));
      w.lit(i, 1);
      if (phase === "bye") return;
      if (phase === "count") {
        if (c.hit()) { tick(false); return; }
        // The giant is counting the rest: this is drumming along with him (not counted).
      }
      // After the number (or between numbers) a hit is a drum hit and a small stomp.
      if (phase === "party" && ctx.currentTime - reachedAt < 2 * w.clock.beat) extra++;
      stomp(false);
    },
    stop() { alive = false; offBeat(); duck(1, 0.3); hush(); },
    nudge() {
      if (phase === "free") glow(w, [4, 7, 8, 11]);
    },
    finale() {
      phase = "bye";
      hush();
      count.hidden = true; disc.hidden = true;
      giant.dataset.cheer = ""; if (!still()) giant.dataset.jump = "";
      duck(1, 0.2);
      cheer(ctx.currentTime, 2.2, 0.6);
      boom(ctx.currentTime, 1);
      const r = giant.getBoundingClientRect(), s = el.getBoundingClientRect();
      w.burst(r.left - s.left + r.width / 2, r.top - s.top + r.height * 0.3, 22);
      return 2400;
    },
    encore() { delete giant.dataset.jump; delete giant.dataset.cheer; phase = "wait"; duck(0.5, 0.3); },
  };
}
