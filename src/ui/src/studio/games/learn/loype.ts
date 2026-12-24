/**
 * Lysløypa, the floodlit ski trail: he learns a tune by following the lights. The research, the
 * layout, the songs and the reasons are in docs/research/25-melodies-on-the-pads.md (§8 is this).
 *
 *   A trail runs through a winter forest with one lamp for each note. The song's own creature skis
 *   it and plays; then the song waits for him: the next pad glows, he hits it, its lamp lights, and
 *   a band follows at his speed. Each time he manages without the light, it comes a little later.
 *
 * His pads are the instrument here, so they are drawn large, and each has one tone for good. Two
 * colours say what to do and never which note: cool is a pad of the song, warm is this one now. The
 * shape is the note, and its lamp wears the same. Nothing is ever wrong, no pad is ever silent, and
 * nothing he plays is kept: only how long each piece waits before it helps (trail.ts).
 *
 * It has a screen of its own like karaoke: no demo beat and no tape, and his record waits on the
 * speaker from the start, for a record in another key under his tune is noise. The rules are in
 * trail.ts, the drawing in loypeArt.ts, the sound in loypeSound.ts.
 *
 * Everything that happens by itself is planned on the audio clock (`Cues`), so Space, which stops
 * that clock, stops all of it at once and it goes on from the same place.
 */
import "./loype.css";
import type { StudioEvent } from "../../midi.ts";
import type { GameDef } from "../games.ts";
import { SONGS, chordAt, midiOf, padOfMidi, type Song } from "../../../songs.ts";
import { loadImg } from "../deck.ts";
import { homeButton, takeoverLayer } from "../layer.ts";
import { padBoard, type PadShow } from "../board.ts";
import { bindSound, ctx } from "../sound.ts";
import { FREE_BEATS, Walk, bandBetween, freeChord, memoryFrom, nextTurn, stepsFor, type Step } from "./trail.ts";
import { MOON, WORLD, forest, friend, portrait, shapeOf, trailArt, trailOf, type TrailPlan } from "./loypeArt.ts";
import { LoypeSound, type Struck } from "./loypeSound.ts";
import { store } from "./progress.ts";
import { html, still } from "./stage.ts";

/** Where each creature stands while he chooses: as its pad lies in his hand, the row nearest him in front. */
const HOME = (k: number) => ({ x: 170 + (k % 4) * 278, y: 1000 - (k >> 2) * 330, s: 1.36 - (k >> 2) * 0.16 });

/** One hit chooses, a run of them is drumming (as in the chooser of the games, main.ts). */
const REST_S = 0.4, OPEN_S = 0.7;
/** A hit this soon after the creature began is the end of what he did before. */
const GUARD_S = 0.35;
/** The creatures show who they are: this soon, and then again until he has hit something. */
const FIRST_S = 1.1, AGAIN_S = 8, IDLE_S = 20;
/** Stuck on a lit pad: the creature hums it, a few times, and then leaves him in peace. */
const STUCK_S = 5, HUMS = 4;
/** The arrows' light goes back to following the tune when he has left it alone. */
const OWN_S = 4;
/** Sounds are handed to the audio clock this far ahead. */
const LEAD_S = 0.12;

/** What happens by itself, on the audio clock: sounds a little ahead, pictures as they are due. */
class Cues {
  #all: { at: number; fn: (at: number) => void }[] = [];
  sound(at: number, fn: (at: number) => void): void { this.#all.push({ at: at - LEAD_S, fn: () => fn(at) }); }
  see(at: number, fn: () => void): void { this.#all.push({ at, fn }); }
  clear(): void { this.#all = []; }
  run(now: number): void {
    // One at a time: a cue may clear the rest, and begin something new.
    for (;;) {
      let k = -1;
      this.#all.forEach((c, i) => { if (c.at <= now && (k < 0 || c.at < this.#all[k].at)) k = i; });
      if (k < 0) return;
      const [c] = this.#all.splice(k, 1);
      c.fn(c.at);
    }
  }
}

const memoryStore = store("loype", (raw) => memoryFrom(raw, SONGS));

export const startLoype: GameDef["start"] = async (d, from, cancelled) => {
  bindSound(d.ctx, d.out);
  const img = d.record.cover ? await loadImg(d.record.cover) : null;
  if (cancelled()) return null;
  const sound = new LoypeSound(), cues = new Cues();
  let memory = memoryStore.load();

  // ── the scene ──
  const { layer, scene } = takeoverLayer(from, img);
  layer.dataset.game = "loype";
  const el = html(`<div class="stage loype" data-place="songs" data-eve="0"><div class="sky">${img ? `<img src="${d.record.cover}" alt="">` : ""}</div>
    <div class="world">${forest()}<div class="dusk"></div>${MOON}<div class="flakes"></div><div class="trail"></div>
    <div class="pals">${SONGS.map((s) => `<div class="pal" data-id="${s.id}"><div class="turn">${friend(s.id)}</div></div>`).join("")}</div></div></div>`);
  const world = el.querySelector<HTMLElement>(".world")!, trailEl = el.querySelector<HTMLElement>(".trail")!;
  const pals = Array.from(el.querySelectorAll<HTMLElement>(".pal"));
  const board = padBoard({ pad: () => ({ tone: 1 }), first: 0 }, (i, v) => hit(i, v));
  scene.append(el, board.el, homeButton(() => { if (!back()) leave(); }));
  (d.root ?? document.body).append(layer);
  /** The world is 1920 by 1080 and covers the screen, from its lower left corner: his pads are at the right. */
  const fit = () => {
    const k = Math.max(scene.clientWidth / WORLD.w, scene.clientHeight / WORLD.h);
    world.style.transform = `translateY(${scene.clientHeight - WORLD.h * k}px) scale(${k})`;
  };
  fit();
  addEventListener("resize", fit);

  let done = false, touched = false, touchedAt = ctx.currentTime, padAt = -Infinity;
  const lights: number[] = [];
  const press = (i: number) => {
    board.light(i, 1);
    clearTimeout(lights[i]);
    lights[i] = window.setTimeout(() => board.light(i, 0), 320);
  };

  // ── the creatures ──
  /** Puts a creature somewhere, there in `ms`. */
  const put = (k: number, x: number, y: number, s: number, ms: number, dir = 1, glide = false) => {
    const p = pals[k];
    p.style.transitionDuration = `${still() ? 0 : Math.round(ms)}ms`;
    p.style.transitionTimingFunction = glide ? "linear" : "cubic-bezier(.3,.7,.3,1)";
    p.style.transform = `translate(${x - 80}px, ${y - 183}px) scale(${s})`;
    p.style.setProperty("--dir", String(dir));
  };
  const mouths: number[] = [];
  const sing = (k: number, seconds: number) => {
    pals[k].toggleAttribute("data-sing", true);
    clearTimeout(mouths[k]);
    mouths[k] = window.setTimeout(() => pals[k].removeAttribute("data-sing"), Math.max(120, seconds * 1000 - 70));
  };

  // ── choosing a song ──
  let place: "songs" | "song" = "songs", songsAt = ctx.currentTime, tasteNext = Infinity, tasteOf = 0, tasting = -1, idle = 0;
  let ringOn: string | null = null;

  /** The first notes of a song, from its creature: that is how he knows which it is. */
  function taste(k: number): void {
    cues.clear(); sound.takeBack();
    quiet();
    const s = SONGS[k], e = 60 / (s.bpm * s.beatUnits), t = ctx.currentTime + 0.14;
    const n = s.notes.filter((x) => x.pos < s.beats * s.beatUnits * (s.beats > 2 ? 1 : 2)).slice(0, 8);
    tasting = k;
    paint();
    for (const x of n) {
      cues.sound(t + x.pos * e, (at) => sound.struck(x.midi, 0.5, at));
      cues.see(t + x.pos * e, () => sing(k, x.len * e));
    }
    cues.see(t + (n[n.length - 1].pos + n[n.length - 1].len) * e + 0.35, () => { tasting = -1; paint(); });
  }
  function quiet(): void { tasting = -1; for (const p of pals) p.removeAttribute("data-sing"); }

  function toSongs(): void {
    cues.clear(); sound.takeBack(); sound.hold(null); quiet();
    place = "songs"; walk = null; songsAt = touchedAt = ctx.currentTime;
    tasteNext = Infinity;
    el.dataset.place = "songs"; el.dataset.eve = "0";
    layer.removeAttribute("data-follow");
    trailEl.replaceChildren();
    el.removeAttribute("data-fire");
    pals.forEach((p, k) => { const h = HOME(k); p.removeAttribute("data-away"); p.removeAttribute("data-look"); put(k, h.x, h.y, h.s, 600); });
    paint();
  }

  // ── a song ──
  let song: Song = SONGS[0], me = 0, plan: TrailPlan = trailOf(song), lamps: SVGGElement[] = [];
  let steps: Step[] = [], n = 0, stepAt = 0, walk: Walk | null = null;
  /** The pad the creature plays now, and whether his next one is lit. */
  let playing = -1, lit = false, hums = 0, tune = 0;
  let last: Struck | null = null;
  /** The keyboard: Enter follows the tune, until he moves the light himself. */
  let follow = true, ownAt = 0;

  const lamp = (k: number, s: "" | "shown" | "due" | "on") => { if (lamps[k]) lamps[k].dataset.s = s; };
  const dark = (a: number, b: number) => { for (let k = a; k < b; k++) lamp(k, ""); };
  /** The creature under lamp k; before the first one at the start, after the last one by the fire. */
  const stand = (k: number, ms: number, glide = false) => {
    const s = plan.tall / 176;
    if (k < 0) put(me, plan.start.x, plan.start.y, s, ms);
    else if (k >= plan.lamps.length) put(me, plan.end.x, plan.end.y, s, ms, plan.end.dir, glide);
    else put(me, plan.lamps[k].x, plan.lamps[k].y, s, ms, plan.lamps[k].dir, glide);
  };

  function begin(k: number): void {
    cues.clear(); sound.takeBack(); quiet();
    song = SONGS[k]; me = k; plan = trailOf(song);
    place = "song"; el.dataset.place = "song";
    trailEl.innerHTML = trailArt(song, plan);
    lamps = Array.from(trailEl.querySelectorAll<SVGGElement>(".lamp"));
    walk = new Walk(song, memory);
    steps = stepsFor(song, memory);
    tune = 0; follow = true;
    layer.setAttribute("data-follow", "");
    pals.forEach((p, i) => { if (i !== k) { p.setAttribute("data-away", ""); const h = HOME(i); put(i, h.x - 240, h.y, h.s, 500); } });
    stand(-1, 620);
    go(0);
  }

  /** The creature plays notes a..b with the band. Returns when the last one is over. */
  function perform(a: number, b: number, t0: number, bpm: number, level: number): number {
    const e = 60 / (bpm * song.beatUnits), zero = song.notes[a].pos;
    const when = (pos: number) => t0 + (pos - zero) * e;
    for (let k = a; k < b; k++) {
      const x = song.notes[k], t = when(x.pos), end = when(x.pos + x.len);
      cues.sound(t, (at) => sound.struck(x.midi, 0.62, at));
      cues.see(t, () => {
        // The same pad again stays lit and is only pressed: no light goes on and off that fast.
        playing = x.pad; press(x.pad); lamp(k, "shown"); sing(me, x.len * e); paint();
        stand(k + 1 < b ? k + 1 : k, (end - t) * 1000, true);
      });
      if (song.notes[k + 1]?.pad !== x.pad || k + 1 === b) cues.see(end - 0.05, () => { playing = -1; paint(); });
      accompany(x.pos, x.pos + x.len, t, e, level);
    }
    return when(song.notes[b - 1].pos + song.notes[b - 1].len);
  }

  /** The band, from one place in the song up to another, the first of them at `t`. */
  function accompany(a: number, b: number, t: number, e: number, level: number, chord?: ReturnType<typeof freeChord>): void {
    for (const x of bandBetween(song, a, b, chord)) {
      const at = t + (x.pos - a) * e;
      cues.sound(at, (w) => sound.band(x, w, level));
    }
    const of = chord ?? ((p: number) => chordAt(song, p));
    for (let p = a; p < b; p++) if (p === a || of(p) !== of(p - 1)) cues.see(t + (p - a) * e, () => sound.hold(of(p), level));
  }

  function go(k: number): void {
    cues.clear(); sound.takeBack();
    n = k; stepAt = ctx.currentTime; playing = -1; lit = false; hums = 0;
    const s = steps[n], t = ctx.currentTime, next = (at: number) => cues.see(at, () => go(n + 1)), w = walk!;
    const e = w.pace.eighth, bar = song.beats * song.beatUnits;
    pals[me].toggleAttribute("data-look", s.do === "turn" || s.do === "walk");
    el.toggleAttribute("data-fire", s.do === "rest");
    switch (s.do) {
      case "hear":
        cues.see(t + 0.35, () => stand(s.from, 400));
        next(perform(s.from, s.to, t + 0.75, song.bpm, 0.85) + 0.5);
        break;
      case "show":
        sound.hold(null);
        dark(s.from, song.notes.length);
        stand(s.from, 420);
        next(perform(s.from, s.to, t + 0.5, song.bpm * 0.85, 0.4) + 0.1);
        break;
      case "turn": case "walk":
        w.turn(s.from, s.to, t);
        dark(s.from, song.notes.length);
        if (s.do === "walk") dark(0, song.notes.length);
        stand(s.from, 380);
        sound.hold(chordAt(song, song.notes[s.from].pos), 0.6);
        break;
      case "answer": {
        // The band's own bar after his line, on the chord it ended on; his lamps shimmer with it.
        const ph = song.phrases[s.phrase], end = song.notes[ph.to - 1].pos, c = chordAt(song, end);
        for (let i = ph.from; i < ph.to; i++) lamps[i]?.setAttribute("data-shine", "");
        accompany(0, bar, t + 0.05, e, 1, () => c);
        next(t + 0.05 + bar * e);
        break;
      }
      case "intro":
        sound.hold(null);
        cues.see(t + 0.5, () => { dark(0, song.notes.length); stand(0, 900); });
        accompany(0, bar, t + 1.2, e, 1);
        next(t + 1.2 + bar * e);
        break;
      case "free": {
        const units = FREE_BEATS * song.beatUnits;
        stand(song.notes.length, 700);
        accompany(0, units, t + 0.05, e, 1, freeChord(song));
        next(t + 0.05 + units * e);
        break;
      }
      case "rest":
        sound.hold(1, 1.4);
        sound.band({ pos: 0, bass: 36, chord: [48, 52, 55], brush: 0 }, t + 0.02, 0.9);
        cues.see(t + 2.6, () => sound.hold(null));
        stand(song.notes.length, 700);
        break;
    }
    if (s.do !== "answer") for (const l of lamps) l.removeAttribute("data-shine");
    eve(); paint();
  }

  /** The better he knows the piece, the later in the evening it is. He sees only that. */
  function eve(): void { if (walk?.due) el.dataset.eve = String(walk.patience); }

  /** Whether a hit now is his turn beginning, while something plays by itself. */
  function takesOver(pad: number, t: number): number {
    const s = steps[n], over = s.do === "turn" ? n + 1 : n, k = nextTurn(steps, over), to = steps[k];
    if (s.do === "walk" || s.do === "free" || s.do === "rest") return -1;
    const right = (to.do === "turn" || to.do === "walk") && song.notes[to.from].pad === pad;
    // The creature playing gives way to anything; the band's answer and the pause before it, to the next note.
    if (s.do === "turn" || s.do === "answer") return right && t - stepAt > 0.12 ? k : -1;
    return t - stepAt > GUARD_S ? k : -1;
  }

  /** One of his hits in a song. `tone` is his own when it came from a real keyboard's key. */
  function play(pad: number, v: number, found: boolean, tone = midiOf(pad)): void {
    const w = walk!, t = ctx.currentTime;
    if (!w.due) {
      const s = steps[n];
      // By the fire the first pad glows: he was shown it.
      if (s.do === "rest" && pad === song.notes[0].pad) { found = false; go(steps.findIndex((x) => x.do === "walk")); }
      else { const k = takesOver(pad, t); if (k >= 0) go(k); }
    }
    const a = w.hit(pad, t, found);
    if (a.kind === "bounce") return;
    if (a.soften) last?.soften(0.4);
    const free = steps[n].do === "free";
    last = sound.struck(tone, (0.42 + 0.58 * v) * (free ? 1 : a.loud));
    if (a.kind !== "right") {
      if (free) for (const l of lamps) if (l.dataset.pad === String(pad)) { l.removeAttribute("data-shine"); void l.getBoundingClientRect(); l.setAttribute("data-shine", ""); }
      return;
    }
    // On it goes: its lamp, the creature to the next, and the band with him up to there.
    cues.clear(); sound.takeBack();
    const x = song.notes[a.note], e = w.pace.eighth, level = steps[n].do === "walk" ? 1 : 0.6;
    lamp(a.note, "on");
    lit = false; hums = 0;
    sing(me, Math.min(0.5, x.len * e));
    accompany(x.pos, x.pos + x.len, t, e, level);
    if (a.done) { memory = w.memory; memoryStore.save(memory); }
    if (a.end) {
      stepAt = t;
      cues.see(t + Math.min(1.6, x.len * e) + 0.08, () => go(n + 1));
    } else stand(a.note + 1, 300);
    cues.run(t);   // the band's first note is with his, not at the next look at the clock
    eve(); paint();
  }

  // ── his hands ──
  function hit(i: number, v: number, found = true, tone?: number): void {
    if (done) return;
    void ctx.resume();
    const t = ctx.currentTime;
    if (!touched) { touched = true; paint(); }
    touchedAt = t; idle = 0;
    press(i);
    if (place === "song") { ownAt = t; play(i, v, found, tone); padAt = t; return; }
    const rested = t - padAt >= REST_S && t - songsAt >= OPEN_S;
    padAt = t; tasteNext = Infinity;
    if (SONGS[i] && rested && tone === undefined) { sound.struck(midiOf(i), 0.3); begin(i); return; }
    sound.struck(tone ?? midiOf(i), (0.42 + 0.58 * v) * (SONGS[i] ? 1 : 0.6));
  }
  /** A real keyboard: its own true note, in any octave; one of his pads if there is one for it. */
  function key(note: number, v: number): void {
    if (done) return;
    const pad = padOfMidi(note), due = place === "song" ? walk?.due : null;
    if (pad < 0) { void ctx.resume(); touchedAt = ctx.currentTime; sound.struck(note, 0.25 + 0.35 * v); return; }
    hit(due && (due.midi - note) % 12 === 0 ? due.pad : pad, v, true, note);
  }

  /** Enter in a song: the note it waits for. Between turns the next one, in free play the tune, note by note. */
  function enter(): boolean {
    if (done) return false;
    if (place === "songs") { if (board.el.querySelector("[data-lit]")) return false; hit(0, 0.92); return true; }
    if (!follow) return false;
    const s = steps[n], due = walk!.due;
    if (due) hit(due.pad, 0.92, false);
    else if (s.do === "free") hit(song.notes[tune++ % song.notes.length].pad, 0.92, false);
    else { const to = steps[nextTurn(steps, s.do === "turn" ? n + 1 : n)]; hit(song.notes["from" in to ? to.from : 0].pad, 0.92, false); }
    return true;
  }
  /** An arrow in a song: the light starts from the pad that glows, and is his to steer until he lets it be. */
  function light(): HTMLElement | null {
    if (place !== "song") return null;
    ownAt = ctx.currentTime;
    if (!follow) return null;
    follow = false;
    layer.removeAttribute("data-follow");
    const at = lit ? walk!.due!.pad : walk!.at > 0 ? song.notes[walk!.at - 1].pad : song.notes[0].pad;
    return board.el.querySelector(`.p[data-i="${at}"]`);
  }

  // ── his pads, as they are drawn, and as they will be lit ──
  function face(i: number): PadShow {
    if (place === "songs") {
      const s = SONGS[i];
      if (!s) return { look: "dark", face: "" };
      return { look: tasting === i ? "now" : "here", face: `${portrait(s.id)}<kbd>${i + 1}</kbd>` };
    }
    const s = steps[n], shape = `<svg class="sh" viewBox="0 0 64 64" aria-hidden="true">${shapeOf(i)}</svg>`;
    if (s?.do === "free") return { look: "here", face: shape };
    if (!song.pads.has(i)) return { look: "dark", face: "" };
    if (playing === i) return { look: "play", face: shape };
    if ((lit && walk?.due?.pad === i) || (s?.do === "rest" && song.notes[0].pad === i)) return { look: "now", face: shape };
    // He knows it: the forest is dark, and so are the pads.
    return { look: walk?.due && walk.patience === 3 ? "dark" : "here", face: shape };
  }
  function paint(): void {
    for (let i = 0; i < 16; i++) {
      board.show(i, face(i));
      board.call(i, place === "songs" && !touched && Boolean(SONGS[i]));
    }
  }

  // ── the clock ──
  const tick = setInterval(() => {
    if (ctx.state !== "running") return;
    const t = ctx.currentTime;
    cues.run(t);
    if (place === "songs") {
      // The arrows' light on a creature: it says who it is.
      const ring = board.el.querySelector<HTMLElement>("[data-lit]")?.dataset.i ?? null;
      if (ring !== ringOn) {
        ringOn = ring;
        if (ring && SONGS[Number(ring)] && t - songsAt > OPEN_S) { tasteNext = Infinity; touchedAt = t; taste(Number(ring)); }
      }
      // Left alone, one of them says hello now and then, and soon no more: silence is fine.
      if (tasteNext === Infinity && idle < 3 && t - touchedAt > IDLE_S && tasting < 0) { idle++; touchedAt = t; tasteOf = (tasteOf + 1) % SONGS.length; taste(tasteOf); }
      if (t >= tasteNext && tasting < 0) {
        taste(tasteOf);
        const s = SONGS[tasteOf], bars = s.beats > 2 ? 1 : 2, len = (60 / s.bpm) * s.beats * bars;
        tasteOf = (tasteOf + 1) % SONGS.length;
        tasteNext = t + len + (tasteOf ? 0.7 : AGAIN_S);
      }
      return;
    }
    if (!follow && t - ownAt > OWN_S) { follow = true; layer.setAttribute("data-follow", ""); }
    const w = walk;
    if (!w?.due) return;
    const h = w.hint(t);
    if (h.light && !lit) { lit = true; lamp(w.at, "due"); paint(); }
    const stuck = lit && hums < HUMS && t > w.lightAt + STUCK_S * (hums + 1) && t > touchedAt + STUCK_S * 0.6;
    if (stuck) hums++;
    if (h.hum || stuck) { sound.hum(w.due.midi); sing(me, 0.7); }
  }, 25);

  d.hold.start();   // his record waits: in another key, under his tune, it would be noise
  toSongs();
  tasteNext = ctx.currentTime + FIRST_S;
  // The scene's clip opens from the cover to the screen, a frame after it is in place.
  requestAnimationFrame(() => requestAnimationFrame(() => layer.setAttribute("data-open", "")));

  /** One step back inside the game: from a song to the songs. False when there is none. */
  function back(): boolean {
    if (done || place === "songs") return false;
    void ctx.resume();   // from a song that stood paused, too
    toSongs();
    return true;
  }
  function leave(): void {
    if (done) return;
    done = true;
    clearInterval(tick);
    removeEventListener("resize", fit);
    for (const x of [...lights, ...mouths]) clearTimeout(x);
    cues.clear();
    sound.close();
    d.hold.stop();   // and his record comes back on the speaker
    layer.removeAttribute("data-open");
    setTimeout(() => layer.remove(), still() ? 0 : 450);
    d.ended();
  }

  return {
    input(e: StudioEvent): boolean {
      if (done) return false;
      if (e.kind === "pad") { hit(e.index, e.velocity); return true; }
      if (e.kind === "key") { if (e.on) key(e.note, e.velocity); return true; }
      // ▶ is go: the song he is at, or the note it waits for.
      if (e.kind === "button") { if (e.index === 2 && !enter()) board.el.querySelector<HTMLElement>("[data-lit]")?.click(); return true; }
      return false;
    },
    key(k) {
      if (done) return false;
      if (/^[1-9]$/.test(k)) { hit(Number(k) - 1, 0.92); return true; }
      // Space pauses what plays. Where nothing does, it starts what he is looking at.
      if (k === " " && (place === "songs" || steps[n].do === "rest")) { if (!enter()) board.el.querySelector<HTMLElement>("[data-lit]")?.click(); return true; }
      return false;
    },
    enter, light, back, leave,
  };
};
