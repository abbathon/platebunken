// Synthen: an instrument room on her wall. She plays the synth's keys (or the computer's), the kiosk
// makes the sound, and something comes up from every key she presses.
//
// It exists only while a parent has it on in /admin (server/synthen.ts). Then the page listens to the
// kiosk's MIDI helper (studio/connection.ts, `kiosk_studio`), and with a keyboard plugged in the door
// "Synthen" stands in the top bar. The key E opens the room with or without one, so it can be tried
// before the synth has come: the computer's keyboard is a piano too (synthenLogic.ts, `codeNote`).
//
// The sound is the studio's engine, made when the room opens and closed when she leaves:
//
//   key ─► instrument (synthenSounds.ts) ─► its own room ─► engine.gameIn ─► limiter ─► ceiling ─► the speaker's volume
//
// so it is under her hearing limit, and + and − move it with the record. The record goes on under her;
// Space pauses it. Nothing here is recorded, scored, spoken or sent to the synth: this page has no way
// to send anything to a device.
//
// Keys: the letters play · 1–8 or ← → the sound · N the notes' names · Space the record · + − the
// volume · Esc home. ↑ and ↓ are free: they are for the songs that wait for her (research/26 §7.3), and
// `down` below is the one place every note passes, from any hand.
//
// Drawing: no frame loop. A key puts one small svg on the stage and the compositor moves it (synthen.css);
// a room nobody plays in is a still picture.
import * as api from "./api.ts";
import type { NowPlaying } from "./api.ts";
import { studioConnection, type StudioConnection } from "../studio/connection.ts";
import { StudioEngine } from "../studio/engine.ts";
import { roleOf } from "../studio/midi.ts";
import { GROUND, H, PICTURES, W, WORLDS, keyX } from "./synthenArt.ts";
import { Hands, KEYS, Playing, SOUNDS, WHITES, chordOf, codeNote, drawnKey, keyBox, keyNames, letterFor, roomLine, soundFor, soundKey, type Hand, type SoundId } from "./synthenLogic.ts";
import { instrument, warm } from "./synthenSounds.ts";
import { roomHeight } from "./nowbar.ts";
import { Fingers } from "./touch.ts";

export interface SynthenHost {
  now(): NowPlaying;
  togglePause(): void;
  volume(by: 1 | -1): void;
  /** The speaker's volume and her room's ceiling, 0..1 of Music Assistant's 0..100. */
  level(): { level: number; ceiling: number };
  /** The volume's place, for the little bar. */
  step(): { at: number; of: number };
  setInert(on: boolean): void;
  backToWall(): void;
  /** A keyboard came or went, or the parent's switch moved: the door shows or hides. */
  changed(): void;
  /** She pressed a key of the synth on her wall: the door says where that belongs. */
  knock(): void;
}

const SOUND_KEY = "veggen.synthen.lyd", NAMES_KEY = "veggen.synthen.navn";
/** How hard a letter or the mouse plays: as the synth's own keys, which always send 100 of 127. */
const SOFT = 100 / 127;
/**
 * How the instruments stand to the record, in the engine's mix steps (6 dB each). The record is -14 LUFS (Music
 * Assistant's normalisation); measured in an offline render, one note is -20, a chord -16 to -19, ten notes
 * at once -15 to -17, and both hands flat on the keys -14 to -19, over its whole length.
 */
const MIX = -1;
/** A chord's name stays this long after she lets go: time to look up from the keys. */
const CHORD_MS = 1600;
/** The most things on the stage at once. The oldest goes first. */
const MOST = 48;
/** How long a thing lives after she lets go of its key, until it is taken away (synthen.css has the same times). */
const AFTER: Record<SoundId, number> = { piano: 700, elpiano: 1700, orgel: 700, spilledase: 2700, marimba: 16_000, nordlys: 3000, romskip: 1000, katt: 800 };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* this visit only */ } };
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const I = {
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h4v15H6zM14 4.5h4v15h-4z"/></svg>`,
  disc: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/></svg>`,
};

let host: SynthenHost;
let root: HTMLElement;
let enabled = false, open = false;
let conn: StudioConnection | null = null;
/** A keyboard is plugged in now; and whether one has been during this visit. */
let synth = false, was = false;
let engine: StudioEngine | null = null;
let sound: SoundId = "piano";
let names = false;
/** She has played since the room last had something to say. */
let played = false;
let count = 0, chordGone = 0, recShape = "";
const hands = new Hands(), playing = new Playing(), fingers = new Fingers();
/** What is on the stage for each note that is down. */
const up = new Map<number, HTMLElement>();
let turn = 0;

const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

export const synthenOpen = () => open;
/** A parent has it on: the key opens it, synth or no synth. */
export const synthenOn = () => enabled;
/** And there is a keyboard to play: the door stands in the top bar. */
export const synthenReady = () => enabled && synth;
/** When she last played, so the wall stays awake while she does (main.ts checkRest). */
export const synthenLastPlayed = () => playing.last;

const unit = W / WHITES;
function keysHtml(): string {
  const one = (n: number) => {
    const b = keyBox(n), nm = keyNames(n), l = letterFor(n);
    return `<i class="sn-key${b.black ? " is-black" : ""}" data-key-note="${n}" style="left:${(b.x * unit).toFixed(1)}px;width:${(b.w * unit).toFixed(1)}px"><span class="sn-key__names">${nm.map((x) => `<b>${x}</b>`).join("")}</span>${l ? `<kbd>${l}</kbd>` : ""}</i>`;
  };
  return KEYS.filter((n) => !keyBox(n).black).map(one).join("") + KEYS.filter((n) => keyBox(n).black).map(one).join("");
}

export function initSynthen(h: SynthenHost, el: HTMLElement): void {
  host = h; root = el;
  sound = soundFor(read(SOUND_KEY));
  names = read(NAMES_KEY) === "1";
  root.innerHTML = `<section class="sn" hidden aria-label="Synthen">
    <div class="sn-stage">
      <div class="sn-scenes" data-sn-scenes aria-hidden="true"></div>
      <div class="sn-things" data-sn-things aria-hidden="true"></div>
      <div class="sn-keys" data-sn-keys aria-hidden="true">${keysHtml()}</div>
      <header class="sn-top">
        <i class="vg-way-room" aria-hidden="true"></i>
        <div class="sn-sounds" role="group" aria-label="Lyder">${SOUNDS.map((s, i) => `<button type="button" data-sn-sound="${s.id}" aria-pressed="false"><svg viewBox="0 0 128 84" aria-hidden="true">${PICTURES[s.id]}</svg><span>${s.name}</span><kbd>${i + 1}</kbd></button>`).join("")}</div>
        <div class="sn-side">
          <button class="sn-rec" type="button" data-sn="record" data-sn-rec data-none></button>
          <div class="sn-tools"><button type="button" data-sn="names" data-sn-names aria-pressed="false">Navn<kbd>N</kbd></button>
            <div class="sn-vol" role="group" aria-label="Volum"><button type="button" data-sn="down" aria-label="Lavere">−</button><span data-sn-vol aria-hidden="true"></span><button type="button" data-sn="up" aria-label="Høyere">+</button></div></div>
        </div>
      </header>
      <p class="sn-chord" data-sn-chord role="status" hidden></p>
      <div class="sn-line" data-sn-line role="status" hidden></div>
    </div>
  </section>`;
  root.addEventListener("click", onClick);
  const keys = $("[data-sn-keys]");
  keys.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    // A finger is held by the key it came down on until the page lets go of it: then the next key hears of it.
    const on = e.target as HTMLElement;
    if (on.hasPointerCapture(e.pointerId)) on.releasePointerCapture(e.pointerId);
    finger(e);
  });
  // Pressed and drawn along the keys: every key on the way sounds, as with a finger on a piano. Each finger is its own.
  keys.addEventListener("pointerover", (e) => { if (e.buttons & 1) finger(e); });
  for (const ev of ["pointerup", "pointercancel"] as const) addEventListener(ev, lift);
  keys.addEventListener("pointerleave", lift);
  addEventListener("keyup", (e) => { const n = codeNote(e.code); if (n !== null) end("tastatur", n); });
  // The page lost the keyboard with a key down: its keyup goes somewhere else.
  addEventListener("blur", () => { letGo("tastatur"); letGo("mus"); fingers.clear(); });
  addEventListener("resize", () => { if (open) fit(); });
}

/** Ask whether a parent has it on (every few minutes from her wall), and listen for the synth if so. */
export async function refreshSynthen(): Promise<void> {
  const on = await api.synthen();
  if (on === null || on === enabled) return;
  enabled = on;
  if (on) {
    conn ??= studioConnection({
      onEvent(e) {
        if (e.kind !== "key") return;
        if (!e.on) end("synth", e.note);
        else if (open) down("synth", e.note, e.velocity);
        else host.knock();
      },
      onDeviceList(list) {
        // Any keyboard will do: the synth goes by more than one name, and hers may be another one some day.
        const is = list.some((d) => roleOf(d.name) === "keys");
        if (is === synth) return;
        synth = is;
        if (is && open) was = true;
        played = false;
        host.changed();
        if (open) paintHands();
      },
    });
    conn.start();
  } else {
    conn?.stop();
    synth = false;
    if (open) closeSynthen();
  }
  host.changed();
}

// ── the room ──────────────────────────────────────────────────────────
function fit(): void {
  const z = Math.min(innerWidth / W, innerHeight / H), y = roomHeight() - H * z, st = $<HTMLElement>(".sn-stage");
  // On a taller screen the keys stay at the lower edge and the sky grows. They stand on the strip with what
  // plays (nowbar.ts), and the room gives the height for it: what stands at the top comes as far down again.
  st.style.transform = `translate(${(innerWidth - W * z) / 2}px, ${y}px) scale(${z})`;
  st.style.setProperty("--cut", `${Math.max(0, -y / z).toFixed(1)}px`);
}

export function openSynthen(): void {
  if (open || !enabled) return;
  open = true;
  was = synth; played = false; count = 0;
  const room = $<HTMLElement>(".sn");
  room.hidden = false;
  host.setInert(true);
  fit();
  try {
    const e = (engine = new StudioEngine());
    e.wake();
    void warm(e.ctx);
    logDelay(e);
  } catch (e) {
    // No Web Audio: the pictures play all the same, and she sees no error.
    console.warn(`[synthen] no sound: ${(e as Error).message}`);
  }
  levels(true);
  choose(sound, true);
  paintNames(); paintHands(); synthenNow();
  $<HTMLElement>(`[data-sn-sound="${sound}"]`).focus({ preventScroll: true });
  if (!still()) room.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
}

export function closeSynthen(quiet = false): void {
  if (!open) return;
  // Every note she holds ends, whoever holds it: also an arpeggio the synth plays by itself.
  for (const n of hands.clear()) quietNote(n);
  fingers.clear();
  open = false;
  const e = engine;
  engine = null;
  // The last tone fades before the sound is shut.
  if (e) { e.allOff(); setTimeout(() => void e.close(), 700); }
  clearTimeout(chordGone);
  chordGone = 0;
  $("[data-sn-things]").replaceChildren(); $("[data-sn-scenes]").replaceChildren();
  $<HTMLElement>("[data-sn-chord]").hidden = true;
  $<HTMLElement>(".sn").hidden = true;
  host.setInert(false);
  if (!quiet) host.backToWall();
}

/** The speaker's volume, as the record has it, and never over what the record gets at her ceiling. */
function levels(first = false): void {
  const { level, ceiling } = host.level();
  engine?.setVolume(level, MIX, ceiling);
  const { at, of } = host.step(), bar = $("[data-sn-vol]");
  if (first || bar.childElementCount !== of) bar.innerHTML = "<i></i>".repeat(of);
  bar.querySelectorAll("i").forEach((i, k) => i.toggleAttribute("data-on", k < at));
}

/** For the parent's log: what this machine's sound adds between a key and the speaker. */
function logDelay(e: StudioEngine): void {
  setTimeout(() => {
    if (engine === e) console.info(`[synthen] sound out: base ${(e.ctx.baseLatency * 1000).toFixed(1)} ms, output ${((e.ctx.outputLatency || 0) * 1000).toFixed(1)} ms`);
  }, 2000);
}

function choose(id: SoundId, first = false): void {
  if (id === sound && !first) return;
  sound = id;
  store(SOUND_KEY, id);
  const e = engine;
  if (e) e.setKeys(instrument(e.ctx, e.gameIn, id));
  // What she holds ends with its sound; the next key plays the new one.
  for (const n of [...up.keys()]) leave(n);
  clearStage(first);
  for (const b of Array.from(root.querySelectorAll<HTMLElement>("[data-sn-sound]"))) b.setAttribute("aria-pressed", String(b.dataset.snSound === id));
  const w = WORLDS[id], dusk = document.documentElement.dataset.lys === "kveld", room = $<HTMLElement>(".sn"), scenes = $("[data-sn-scenes]"), old = Array.from(scenes.children);
  room.dataset.sound = id;
  room.style.setProperty("--sky", dusk ? w.dusk ?? w.sky : w.sky);
  room.style.setProperty("--accent", w.accent);
  const s = document.createElement("div");
  s.className = "sn-scene";
  s.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" overflow="visible">${w.scene(dusk)}</svg>`;
  scenes.append(s);
  if (first || still()) { old.forEach((o) => o.remove()); return; }
  s.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease-out" }).finished.then(() => old.forEach((o) => o.remove()), () => {});
}

/** What the old sound left on the stage goes with its world: no flowers in space. */
function clearStage(now: boolean): void {
  for (const el of Array.from($("[data-sn-things]").children)) {
    if (now || still()) { el.remove(); continue; }
    el.animate({ opacity: 0 }, { duration: 220, fill: "forwards" }).finished.then(() => el.remove(), () => {});
  }
}

// ── playing ───────────────────────────────────────────────────────────
/**
 * A note goes down, from the synth, the letters or the mouse. Every note passes here, and only here:
 * a song that waits for her (research/26 §7.3) asks from this line whether it was the one.
 */
function down(hand: Hand, note: number, velocity: number): void {
  if (!open) return;
  playing.note(Date.now());
  if (!hands.down(hand, note)) return;
  engine?.keyOn(note, velocity);
  if (!played) { played = true; paintLine(); }
  bring(note);
  chord();
}
function end(hand: Hand, note: number): void {
  if (hands.up(hand, note)) quietNote(note);
}
function letGo(hand: Hand): void {
  for (const n of hands.clear(hand)) quietNote(n);
}
function quietNote(note: number): void {
  engine?.keyOff(note);
  leave(note);
  chord();
}

/** What this sound brings up from the key, and the key itself, lit. */
function bring(note: number): void {
  const key = drawnKey(note), x = keyX(key), n = count++, things = $("[data-sn-things]");
  const p = WORLDS[sound].piece({ note: key, n, x });
  const el = document.createElement("div");
  el.className = "sn-thing";
  el.dataset.thing = sound;
  el.style.cssText = `left:${(x - p.w / 2).toFixed(1)}px;bottom:${H - GROUND}px;width:${p.w}px;height:${p.h.toFixed(1)}px;--n:${n % 7}`;
  el.innerHTML = `<div class="sn-in"><svg viewBox="0 0 ${p.w} ${p.h.toFixed(1)}" width="${p.w}" height="${p.h.toFixed(1)}" overflow="visible">${p.svg}</svg></div>`;
  things.append(el);
  while (things.childElementCount > MOST) things.firstElementChild!.remove();
  leave(note);
  up.set(note, el);
  $(`[data-key-note="${key}"]`).classList.add("is-down");
  light();
  const dancer = root.querySelector<HTMLElement>("[data-turn]");
  if (dancer) dancer.style.transform = `rotateY(${(turn += 180)}deg)`;
}
function leave(note: number): void {
  const el = up.get(note);
  if (!el) return;
  up.delete(note);
  el.classList.add("is-gone");
  setTimeout(() => el.remove(), AFTER[el.dataset.thing as SoundId]);
  const key = drawnKey(note);
  if (![...up.keys()].some((n) => drawnKey(n) === key)) $(`[data-key-note="${key}"]`).classList.remove("is-down");
  light();
}
/** The church window: a pane for each of the twelve notes, lit while one of them is down. */
function light(): void {
  const on = new Set([...up.keys()].map((n) => n % 12));
  for (const p of Array.from(root.querySelectorAll<SVGElement>("[data-pc]"))) p.toggleAttribute("data-lit", on.has(Number(p.dataset.pc)));
}

let chordNow = "";
function chord(): void {
  const c = chordOf(hands.notes), el = $<HTMLElement>("[data-sn-chord]");
  if (c) {
    clearTimeout(chordGone);
    chordGone = 0;
    const html = `<b>${esc(c.name)}</b><span>${c.notes.map((n) => `<i>${esc(n)}</i>`).join("")}</span>`;
    if (html === chordNow && !el.hidden && !el.classList.contains("is-gone")) return;
    chordNow = html;
    el.innerHTML = html;
    el.classList.remove("is-gone");
    el.hidden = false;
    if (!still()) el.animate([{ transform: "translateX(-50%) scale(.86)" }, { transform: "translateX(-50%) scale(1.03)", offset: 0.6 }, { transform: "translateX(-50%)" }], { duration: 240, easing: "ease-out" });
    return;
  }
  // Fingers leave a chord one by one: its name waits, and goes.
  if (el.hidden || chordGone) return;
  chordGone = window.setTimeout(() => {
    el.classList.add("is-gone");
    chordGone = window.setTimeout(() => { el.hidden = true; chordGone = 0; }, 300);
  }, CHORD_MS);
}

// ── what the room says ────────────────────────────────────────────────
function paintLine(): void {
  const l = roomLine({ synth, was, played }), el = $<HTMLElement>("[data-sn-line]");
  el.hidden = !l;
  if (l) el.innerHTML = `<b>${esc(l.head)}</b><span>${esc(l.sub)}</span>`;
}
/** The letters stand on the keys while there is no synth to play. */
function paintHands(): void {
  $<HTMLElement>(".sn").toggleAttribute("data-letters", !synth);
  paintLine();
}
function paintNames(): void {
  $<HTMLElement>(".sn").toggleAttribute("data-names", names);
  $("[data-sn-names]").setAttribute("aria-pressed", String(names));
}

/** The record that is on: its cover, its name, and whether it plays. Called on every change of it (main.ts, renderDock). */
export function synthenNow(): void {
  if (!open) return;
  levels();
  const np = host.now(), on = np.state !== "idle", shape = on ? `${np.uri}|${np.title}|${np.state}` : "";
  const el = $<HTMLElement>("[data-sn-rec]");
  // Its place is kept: the buttons under it never move.
  el.toggleAttribute("data-none", !on);
  el.tabIndex = on ? 0 : -1;
  if (shape === recShape || !on) { recShape = shape; return; }
  recShape = shape;
  const paused = np.state === "paused";
  el.setAttribute("aria-label", `${paused ? "Spill" : "Pause"}: ${np.title}`);
  el.innerHTML = `<span class="sn-rec__art">${np.cover ? `<img src="${esc(np.cover.sm ?? np.cover.lg)}" alt="" draggable="false">` : I.disc}</span><span class="sn-rec__txt"><b>${esc(np.title)}</b><small>${paused ? I.play : I.pause}<kbd>Mellomrom</kbd></small></span>`;
}

// ── input ─────────────────────────────────────────────────────────────
/** A finger, or the mouse button held: on a key, or on to the next. */
function finger(e: PointerEvent): void {
  const n = Number((e.target as HTMLElement).closest<HTMLElement>("[data-key-note]")?.dataset.keyNote);
  if (!n) return;
  const is = fingers.press(e.pointerId, n);
  if (is.up !== null) end("mus", is.up);
  if (is.down !== null) down("mus", is.down, SOFT);
}
function lift(e: PointerEvent): void {
  const n = fingers.lift(e.pointerId);
  if (n !== null) end("mus", n);
}
function onClick(e: MouseEvent): void {
  if (!open) return;
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-sn],[data-sn-sound]");
  if (!t) return;
  if (t.dataset.snSound) return choose(t.dataset.snSound as SoundId);
  act(t.dataset.sn!);
}
function act(what: string): void {
  if (what === "record") host.togglePause();
  else if (what === "names") { names = !names; store(NAMES_KEY, names ? "1" : "0"); paintNames(); }
  else if (what === "up" || what === "down") { host.volume(what === "up" ? 1 : -1); levels(); }
}
/** Every key while the room is up. Tab and Enter are the browser's: they walk and press the buttons. Space is main.ts's. */
export function synthenKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.key === "Tab" || e.key === "Enter") return;
  const to = soundKey(e.key, sound);
  if (to) { e.preventDefault(); choose(to); $<HTMLElement>(`[data-sn-sound="${to}"]`).focus({ preventScroll: true }); return; }
  if (e.key === "Escape" || e.key === "Backspace") { e.preventDefault(); closeSynthen(); return; }
  if (e.key === "+" || e.key === "=" || e.key === "AudioVolumeUp") { e.preventDefault(); act("up"); return; }
  if (e.key === "-" || e.key === "_" || e.key === "AudioVolumeDown") { e.preventDefault(); act("down"); return; }
  if (e.code === "KeyN") { e.preventDefault(); act("names"); return; }
  const n = codeNote(e.code);
  if (n !== null) { e.preventDefault(); down("tastatur", n, SOFT); }
}
