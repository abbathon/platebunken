/**
 * Dunk, the groove game (research 27 §9): a small band plays a groove, one of them sits down, and he
 * takes the empty place. The band never falls apart, whatever he does.
 *
 *   Foten has the kick, Klappen the snare, Tikken the hi-hat. After two bars the first one sits down;
 *   the light falls on the drum that is free and its pad on his board stands lit. He plays it: every
 *   hit sounds. A soft helper goes on under him until he carries it, and comes back when he stops
 *   (carry.ts). After eight bars the next one waves: hit that drum, and it is his too; and when every
 *   place is his, the next groove's picture. The grooves are
 *   the eight pictures on the two upper rows, and each has its picture behind the band, which every
 *   kick, clap and tick moves, his most of all. Nothing is right or wrong, nothing is counted or kept.
 *
 * Two players: the pad with two children on it. The left half of the lower rows is one child's, the
 * foot, the right half the other's, the hands: one colour each on the pads, on the drums and on the
 * floor under them. Each has a place from the start and a helper of their own.
 *
 * The clock never stops (a groove that waits is not a groove). Until his record is there the band has
 * a tune without drums (backing.ts) at the groove's own speed; then his record decides the speed, a
 * little lower and with less bottom, so that the kick he plays is the one he hears.
 *
 * A drum mat (research 27 §8.1) would be another way in and nothing more: its pieces are `Drum`s, and
 * they go to `strike` as his pads do.
 */
import "./dunk.css";
import { ctx, duck, master, play, recordBus, sample } from "../sound.ts";
import type { Scene, World } from "../scenes.ts";
import type { BoardPlan } from "../board.ts";
import { at, html, still } from "../learn/stage.ts";
import { Carry, NEAR_S, type Place } from "./carry.ts";
import { GROOVES, STEPS, accent, beatsPerBeat, hitsAt, isDrumNow, memberOf, padDoes, sideOf, type Drum, type Groove, type Side } from "./grooves.ts";
import { DRUM_FACE, GROOVE_FACE, MEMBER, ONE_FACE, TWO_FACE } from "./art.ts";
import { playTune, styleOf } from "./backing.ts";

/** Each drum's sound, how loud it stands in the band, and its pitch. */
const SOUND: Record<Drum, { file: string; gain: number; rate?: number }> = {
  kick: { file: "kick.flac", gain: 1 }, snare: { file: "snare.flac", gain: 0.72 },
  hat: { file: "hat-closed.flac", gain: 0.5 }, open: { file: "hat-open.flac", gain: 0.42 },
  clap: { file: "clap.ogg", gain: 0.8 }, tom: { file: "tom-lo.flac", gain: 0.85 }, tomHi: { file: "tom-mid.flac", gain: 0.85 },
  floor: { file: "tom-lo.flac", gain: 1, rate: 0.8 },
};
/** The helper under him: soft enough to leave the place his, loud enough to tell him when. */
const HELPER = 0.34;
/** Decided this long before it sounds: time to lift the foot, and late enough to know what he just did. */
const AHEAD_S = 0.1;
/** Under the band his own record is turned down, and its bottom is left to the kick. */
const RECORD_LEVEL = 0.6, RECORD_BOTTOM_DB = -9;

export function dunk(w: World): Scene {
  let players: 1 | 2 = w.duet ? 2 : 1;
  let groove: Groove = GROOVES[0];
  let carry = new Carry(groove, players);
  let alive = true, own = false, touched = false;
  /** The beat of the clock the groove's first bar began on, and its beats to one of the clock's. */
  let origin = 0, ratio = 1;
  let handsAt = -9, kicks = 0;

  const el = html(`<div class="stage dunk"><div class="sky">${w.cover ? `<img src="${w.cover}" alt="">` : ""}</div>
    <div class="shake"><svg class="dk-land" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
      <path class="far" d="M0 309c180-12 330-9 500-2s330 6 500-4v297H0z"/><path class="road" d="M0 309c180-12 330-9 500-2s330 6 500-4v9c-170 10-330 11-500 4s-320-10-500 2z"/><path class="near" d="M0 398c200-34 380-16 520 10s330 16 480-18v210H0z"/><rect class="deck" x="0" y="478" width="1000" height="122"/><rect class="edge" x="0" y="478" width="1000" height="7"/></svg>
    <div class="dk-prop" aria-hidden="true"></div>
    <div class="dk-rugs" aria-hidden="true">${[0, 1].map((s) => `<i data-side="${s}"><svg viewBox="0 0 64 34">${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<rect x="${1 + (k % 4) * 16}" y="${1 + (k >> 2) * 17}" width="13" height="13" rx="3.4"${(k % 4 < 2) === (s === 0) ? ` class="on"` : ""}/>`).join("")}</svg></i>`).join("")}</div>
    <div class="dk-band">${([0, 1, 2] as const).map((m) => `<div class="dk-m" data-m="${m}"><svg viewBox="0 0 500 620" aria-hidden="true">${MEMBER[m]}</svg></div>`).join("")}</div>
    </div></div>`);
  const prop = el.querySelector<HTMLElement>(".dk-prop")!;
  const members = Array.from(el.querySelectorAll<HTMLElement>(".dk-m"));
  const drumEl = (d: Drum): SVGGElement | null => members[memberOf(d)].querySelector(`[data-drum="${d === "open" ? "hat" : d}"]`);

  // ── what he sees ───────────────────────────────────────────────────

  /** An attribute for a moment. */
  const timers = new Map<string, number>();
  const flick = (e: HTMLElement, name: string, ms: number) => {
    const id = `${name} ${e.dataset.m ?? "prop"}`;
    clearTimeout(timers.get(id));
    e.setAttribute(name, "");
    timers.set(id, window.setTimeout(() => e.removeAttribute(name), ms));
  };

  const plan = (): BoardPlan => ({
    first: 0, split: players === 2,
    pad(i) {
      const d = padDoes(i, groove, players);
      if (d.does === "groove") return { tone: 4, face: GROOVE_FACE[GROOVES[d.k].id] };
      if (d.does === "players") return { tone: 4, face: players === 2 ? ONE_FACE : TWO_FACE };
      return { tone: players === 2 ? (d.side + 1) as 1 | 2 : (memberOf(d.drum) + 1) as 1 | 2 | 3, face: DRUM_FACE[d.drum] };
    },
  });
  const padsOf = (p: Place): number[] => Array.from({ length: 8 }, (_, i) => i).filter((i) => {
    const d = padDoes(i, groove, players);
    return d.does === "drum" && d.drum === p.part[0] && d.side === p.side;
  });

  /** The stage and the board as things stand: who sits, which drum is free, who waves. */
  const show = () => {
    const his = carry.places.filter((p) => p.his), waving = ([0, 1] as Side[]).map((s) => carry.offered(s));
    members.forEach((m, k) => {
      const mine = carry.places.filter((p) => memberOf(p.part[0]) === k);
      m.toggleAttribute("data-sits", mine.some((p) => p.his));
      m.toggleAttribute("data-waves", mine.some((p) => waving.includes(p.part[0])));
      // One with nothing to play in this groove dances.
      m.toggleAttribute("data-free", mine.length === 0);
      m.toggleAttribute("data-floor", mine.some((p) => p.part[0] === "floor"));
    });
    w.mark(his.flatMap(padsOf), [8 + GROOVES.indexOf(groove)]);
    for (const p of carry.places) { const wave = waving.includes(p.part[0]); for (const i of padsOf(p)) w.call(i, wave); }
    const after = (GROOVES.indexOf(groove) + 1) % GROOVES.length;
    GROOVES.forEach((_, k) => w.call(8 + k, carry.more && k === after));
  };

  /** How far the giant has walked, or the train run. */
  let going = 0;
  /** The picture behind the band, large. */
  const scenery = () => {
    el.dataset.groove = groove.id;
    el.dataset.players = String(players);
    kicks = 0;
    prop.innerHTML = `<svg viewBox="0 0 64 64">${GROOVE_FACE[groove.id]}</svg>`;
    going = groove.id === "toget" ? 46 : 0;   // the train is already on the hill
    prop.style.setProperty("--go", String(going));
  };

  /** A drum has sounded: the picture moves with it, whoever played it; small for the helper. */
  const move = (d: Drum, soft: boolean) => {
    prop.style.setProperty("--amp", soft ? "0.45" : "1");
    const m = memberOf(d);
    if (m === 0 || d === "floor") {
      kicks++;
      prop.toggleAttribute("data-odd", kicks % 2 === 1);
      flick(prop, "data-kick", groove.id === "hopp" ? 230 : 130);
      if (groove.id === "hopp" && !still()) at(ctx.currentTime + 0.22, splash);
    }
    if (m === 1) flick(prop, "data-clap", 130);
    if (m === 2) {
      flick(prop, "data-tick", 90);
      if (groove.id === "regn" && !still()) { drip(); drip(); }
      if (groove.id === "toget" && !still()) puff();
    }
    // The giant walks over the hills and back, and the train runs out on the right and in again on the left, as far as the drums drive them.
    const way = groove.id === "kjempen" && m !== 2 ? 48 : groove.id === "toget" && m === 2 ? 76 : 0;
    if (!way) return;
    const was = going;
    going = (going + (soft ? 0.5 : 1)) % way;
    prop.toggleAttribute("data-wrap", groove.id === "toget" && going < was);
    prop.style.setProperty("--go", String(groove.id === "kjempen" ? Math.min(going, way - going) : going));
  };
  const shape = (cls: string, x: number, y: number, frames: Keyframe[], ms: number) => {
    const i = document.createElement("i");
    i.className = cls; i.style.left = `${x}%`; i.style.top = `${y}%`;
    prop.append(i);
    i.animate(frames, { duration: ms, easing: "ease-out" }).onfinish = () => i.remove();
  };
  let drops = 0;
  const drip = () => shape("dk-drop", [16, 60, 36, 80][drops++ % 4], 62, [{ transform: "translateY(0) scale(.5)", opacity: 1 }, { transform: "translateY(34vh) scale(1)", opacity: 1, offset: 0.85 }, { transform: "translateY(35vh) scale(1.6, .3)", opacity: 0 }], 620);
  const puff = () => shape("dk-puff", 68, 8, [{ transform: "scale(.4)", opacity: 0.95 }, { transform: "translate(-7vh, -11vh) scale(1.5)", opacity: 0 }], 900);
  const splash = () => { if (alive) for (let k = -2; k <= 2; k++) shape("dk-drop", 47 + k * 9, 80, [{ transform: "scale(.5)", opacity: 1 }, { transform: `translate(${k * 4}vh, ${-10 + Math.abs(k) * 3}vh) scale(1)`, opacity: 1, offset: 0.5 }, { transform: `translate(${k * 6}vh, 1vh) scale(.6)`, opacity: 0 }], 520); };

  // ── what he hears ──────────────────────────────────────────────────

  const sound = (d: Drum, when: number, level: number) => {
    const s = SOUND[d];
    void sample(`drums/${s.file}`).then((b) => play(b, { when, gain: s.gain * level, rate: s.rate }));
  };
  for (const s of Object.values(SOUND)) void sample(`drums/${s.file}`);

  /** One of the band plays a step: the foot goes up before it, and down on it. */
  const bandPlays = (p: Place, step: number, when: number) => {
    const who = carry.who(p), d = p.part[0], m = members[memberOf(d)];
    if (who !== "him") {
      sound(d, when, accent(step) / 0.75 * (who === "helper" ? HELPER : 0.9));
      if (who === "band") m.setAttribute("data-up", "");
      at(when, () => {
        if (!alive) return;
        m.removeAttribute("data-up");
        flick(m, who === "band" ? "data-hit" : "data-tap", 130);
        if (who === "band") bounce(d, 0.6);
        if (!touched) press(p);
        // His own hit has moved it already, when he played it.
        if (who === "band" || ctx.currentTime - lastOf(d) > NEAR_S) move(d, who === "helper");
      });
    }
    at(when + NEAR_S + 0.03, () => { if (alive) carry.passed(p, when); });
  };
  /** Until his first hit: the pad of the first place goes down with the one who plays it. This pad is that drum. */
  const pressed = [-9, -9];
  const press = (p: Place) => {
    // Never more than twice or so a second, also where the first place is a quick one.
    if (p.part[0] !== carry.first(p.side) || ctx.currentTime - pressed[p.side] < 0.4) return;
    pressed[p.side] = ctx.currentTime;
    for (const i of padsOf(p)) w.lit(i, 1);
  };
  const bounce = (d: Drum, much: number) => {
    const e = drumEl(d);
    if (!e || still()) return;
    e.toggleAttribute("data-open", d === "open");
    e.animate([{ transform: "scale(1)" }, { transform: `scale(${1 + 0.09 * much}, ${1 - 0.07 * much})` }, { transform: "scale(1)" }], { duration: 200, easing: "ease-out" });
  };

  const latest = new Map<Drum, number>();
  const lastOf = (d: Drum) => latest.get(d) ?? -9;

  /**
   * He hits a drum, from a pad, a key, or one day the mat. It always sounds, and it always shows: the
   * drum jumps, a ring runs out from it, and the picture behind the band moves.
   */
  const strike = (d: Drum, side: Side, v: number) => {
    const now = ctx.currentTime;
    sound(d, now, 0.6 + 0.5 * v);
    latest.set(d, now);
    if (side === 1) handsAt = now;
    // What he hears is late by what the sound card holds back: he plays to what he hears.
    const heard = now - (ctx.outputLatency || 0) - (ctx.baseLatency || 0);
    if (carry.hit(d, side, heard)) takes(d);
    bounce(d, 1.6);
    ringOut(d);
    const m = members[memberOf(d)];
    flick(m, m.hasAttribute("data-sits") ? "data-with" : "data-hit", 150);
    move(d, false);
    if (d === "kick") w.shake(5 + v * 6);
  };
  const ringOut = (d: Drum) => {
    const e = drumEl(d);
    if (!e || still()) return;
    const r = e.getBoundingClientRect(), s = el.getBoundingClientRect(), i = document.createElement("i");
    i.className = "dk-ring";
    i.style.cssText = `left:${r.left - s.left + r.width / 2}px;top:${r.top - s.top + r.height / 2}px;--cc:var(--c${players === 2 ? sideOf(d) + 1 : memberOf(d) + 1})`;
    el.append(i);
    i.animate([{ transform: "translate(-50%,-50%) scale(.7)", opacity: 0.95 }, { transform: "translate(-50%,-50%) scale(1.7)", opacity: 0 }], { duration: 460, easing: "cubic-bezier(.16,1,.3,1)" }).onfinish = () => i.remove();
  };
  /** A place has changed hands to him. */
  const takes = (d: Drum) => {
    const r = drumEl(d)?.getBoundingClientRect(), s = el.getBoundingClientRect();
    if (r) w.burst(r.left - s.left + r.width / 2, r.top - s.top + r.height / 3, 12);
    show();
  };

  // ── the band's time ────────────────────────────────────────────────

  /** His record's own sound has taken over from this beat: its speed, and the band's tune is silent. */
  const recordArrived = (n: number, when: number) => {
    own = true;
    ratio = beatsPerBeat(w.record.bpm);
    origin = n;
    recordBus.gain.setTargetAtTime(RECORD_LEVEL, when, 0.1);
  };
  let bar = 0, wall = performance.now(), sounded = ctx.currentTime;
  const offBeat = w.clock.onBeat((n, when) => {
    if (!alive) return;
    // Space holds the audio clock still, not the room's: the helper is beside him when it goes on.
    const real = performance.now();
    if ((real - wall) / 1000 - (ctx.currentTime - sounded) > 1.5) carry.rested();
    wall = real; sounded = ctx.currentTime;

    if (!own && w.record.name === "tape" && n % 4 === 0 && w.clock.bpm === w.record.bpm) recordArrived(n, when);
    if (!own && w.record.name !== "tape" && w.clock.bpm !== groove.bpm) {
      // This beat stays where it is, and those after it come at the groove's own speed.
      w.clock.t0 = when - (n * 60) / groove.bpm;
      w.clock.bpm = groove.bpm;
    }
    const per = 4 * ratio, step = w.clock.beat / per, first = (n - origin) * per, mine = carry, st = styleOf(w.record.name);
    for (let j = 0; j < per; j++) {
      const s = first + j, t = when + j * step;
      at(t - AHEAD_S, () => {
        if (!alive || mine !== carry) return;
        if (s % STEPS === 0) { bar = s / STEPS; if (s > 0) carry.bar(); }
        if (!own) playTune(groove.id, st, bar, s % STEPS, t, step);
        for (const p of carry.places) if (hitsAt(p.part, s)) bandPlays(p, s, t);
      });
    }
    at(when, () => {
      if (!alive) return;
      el.toggleAttribute("data-b", n % 2 === 0);
      if ((n - origin) * per % STEPS === 0) show();
    });
  });

  /** He has chosen a groove, or how many they are: a fill at once, and the band is in it from the next beat. */
  const choose = (g: Groove, many: 1 | 2) => {
    const t = ctx.currentTime;
    // The one that is on already: the fill, and nobody loses his place.
    if (g !== groove || many !== players) {
      // Now they are two: both sit down to it at once. A new groove he hears first.
      carry = new Carry(g, many, { keep: carry.his, intro: many !== players ? 0 : undefined });
      groove = g; players = many;
      w.faces(plan());
      show();
    }
    scenery();
    [["tomHi", 0], ["tomHi", 0.09], ["tom", 0.18]].forEach(([d, x]) => sound(d as Drum, t + (x as number), 0.7));
  };

  duck(0, 0.02);
  // Between his record and the master for as long as the game lasts: less bottom, so his kick is the kick.
  const shelf = ctx.createBiquadFilter();
  shelf.type = "lowshelf"; shelf.frequency.value = 150; shelf.gain.value = RECORD_BOTTOM_DB;
  recordBus.disconnect();
  recordBus.connect(shelf).connect(master);
  scenery();
  show();

  return {
    el,
    board: plan(),
    pad(i, v) {
      const d = padDoes(i, groove, players), now = ctx.currentTime;
      touched = true;
      if (d.does === "drum") strike(d.drum, d.side, v);
      else if (d.does === "groove") choose(GROOVES[d.k], players);
      else if (isDrumNow(players, now - handsAt)) { const right = padDoes(3, groove, players); if (right.does === "drum") strike(right.drum, right.side, v); }
      else choose(groove, players === 2 ? 1 : 2);
      w.lit(i, 1);
    },
    stop() {
      alive = false;
      offBeat();
      duck(1, 0.3);
      recordBus.disconnect();
      recordBus.connect(master);
      shelf.disconnect();
      for (const t of timers.values()) clearTimeout(t);
    },
    nudge() {
      // The first one beckons and its pad breathes; until his first hit the pad goes down with every beat of it too (`press`).
      const drums = ([0, 1] as Side[]).slice(0, players).map((s) => carry.offered(s) ?? carry.his.find((d) => players === 1 || sideOf(d) === s) ?? carry.first(s));
      for (const d of drums) {
        const p = d && carry.places.find((q) => q.part[0] === d);
        if (!p) continue;
        for (const i of padsOf(p)) w.call(i, true);
        flick(members[memberOf(d)], "data-beckons", 1800);
      }
    },
    bye() {
      sound("kick", ctx.currentTime, 1); sound("snare", ctx.currentTime + 0.12, 0.8); sound("open", ctx.currentTime + 0.24, 0.7);
    },
  };
}
