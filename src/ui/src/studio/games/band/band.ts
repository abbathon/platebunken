/**
 * Bandet: the studio mode, a band of characters over a clip grid (research 19 §4), on the
 * studio's games shelf. It takes over the screen like the games (games.ts) but is not a scene
 * game: it has a screen of its own.
 *
 *   ┌ house ┐ ┌──────── seven styles, as pictures ────────┐
 *   │ disc  │ │ the stage: one character per track,        │
 *   │ beats │ │ bobbing on the beat, singing on each note  │
 *   │ undo  │ ├── grid: tracks across, four clips down ────┤ ► a row's arrow starts the row
 *   └───────┘ └────────────────────────────────────────────┘
 *
 * Columns are tracks, rows are the four clip slots; the arrow at a row's end starts the whole
 * row (a scene). Everything lands on the next bar, in one key and the record's tempo, so nothing
 * he does can sound wrong. Tap a character to mute it (its eyes close), hold it to hear it alone.
 * The big back arrow undoes. There is nothing to read, no score, and nothing fails: an empty cell
 * does nothing, a silent voice take keeps nothing. A voice cell held empties, for a new take.
 *
 * The tracks: drums, bass, chords and melody, generated in the style he picks (clips.ts); his
 * voice, if the studio's microphone is plugged in; and his record, "Plata": one-bar loops of the
 * record on his speaker (deck.ts: the demo beat at once, his record's own sound from the kiosk's
 * tape at a bar line, the speaker waiting while the band plays it). The band follows the
 * record's tempo; its key is the demo beat's, as the record's own key is not known (research 19
 * §2: no key detector).
 *
 * The JP-1 (pads.ts): bank 1 the first four tracks' clips, bank 2 his voice and the record (a
 * pad with no track is a drum), bank 3 rows, mutes and styles; knobs 1–6 the tracks' volumes,
 * 7 the tempo, 8 a filter over the band. The keyboard plays the melody instrument, always in the
 * band's key. The JP-1's first key is the house (index.ts), its second undoes.
 *
 * What he makes is kept for him on the server (save.ts, keep.ts): his style, what each track
 * plays, mutes and volumes (store key 'band', saved a moment after each change and as he leaves),
 * and his voice takes with their audio (store kind 'voice', mono s16 at about 24 kHz). Opened
 * again, the band is as he left it, his record track cut from the record playing now. If the
 * server is not there the band starts as new, and nothing on screen says so.
 */
import "./band.css";
import type { StudioEvent } from "../../midi.ts";
import { knobStep } from "../../voices.ts";
import { GameDeck, loadImg } from "../deck.ts";
import type { Running, TakeoverDeps } from "../games.ts";
import { homeButton, takeoverLayer } from "../layer.ts";
import { styleFor, type DemoStyle } from "../record.ts";
import { bindSound, ctx, play, sample, type Song } from "../sound.ts";
import { ICON, STYLE_ICON, character } from "./art.ts";
import { STYLES, type Key } from "./clips.ts";
import { Band, loadInstruments, type Slot } from "./engine.ts";
import { History, ROWS, kindsFor, restore, snap, toggleSolo, type TrackKind } from "./grid.ts";
import { cutoffOf, keyNote, knobOfTempo, knobTarget, padLook, padTarget, tempoOf, tracksOfBank } from "./pads.ts";
import { padLights } from "../../lights.ts";
import { peaks, recordLoops, stitch, takeWindow } from "./take.ts";
import { keepSong, loadState, songBuffer, stateSaver } from "../../keep.ts";
import { bandToSave, readBand, type SavedBand, type SavedVoice } from "./save.ts";

/** A change he makes is saved this long after the last one (a knob turned is one save). */
const SAVE_AFTER_MS = 1500;

/** His last band from the server, and the voice takes in it, fetched with the mode. Null: a new band. */
async function loadBand(mic: boolean): Promise<{ saved: SavedBand; voices: (AudioBuffer | null)[] } | null> {
  const saved = readBand(await loadState("band"), STYLES.map((s) => s.id));
  if (!saved) return null;
  // Without his microphone there is no voice track to put them in: they wait for the next visit.
  const voices = mic ? await Promise.all(saved.voice.map((v) => (v ? songBuffer(ctx, v.id) : Promise.resolve(null)))) : saved.voice.map(() => null);
  return { saved, voices };
}

/** The demo beats' own keys (sound.ts STYLES: C major, A minor, D minor), so the band and the record agree. */
const DEMO_KEYS: Record<DemoStyle, Key> = { sol: { root: 60, minor: false }, hav: { root: 57, minor: true }, skog: { root: 62, minor: true } };

/** For the screen reader only: nothing on his screen is words. */
const NAMES: Record<TrackKind, string> = { drums: "Trommer", bass: "Bass", chords: "Akkorder", melody: "Melodi", voice: "Stemme", record: "Plata" };
const STYLE_NAMES: Record<string, string> = { pop: "Pop", lofi: "Lo-fi", disco: "Disco", folk: "Folk", hiphop: "Hiphop", punk: "Punk", metal: "Metal" };

/** Hold a character this long and it is the only one heard. */
const HOLD_MS = 450;

const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Restart a one-shot CSS animation on `el`. */
const flash = (el: Element | undefined, attr = "data-press") => {
  if (!el) return;
  el.removeAttribute(attr); void (el as HTMLElement).offsetWidth; el.setAttribute(attr, "");
};

/** The stage behind the band: one picture per style, cross-faded (band.css). */
const BACKDROP = `<svg class="bn-backdrop" viewBox="0 0 1000 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <g class="bd-pop">${[[120, "var(--c1)"], [500, "var(--c2)"], [880, "var(--c3)"]].map(([x, c]) => `<polygon class="beam" points="${Number(x) - 14},0 ${Number(x) + 14},0 ${Number(x) + 150},300 ${Number(x) - 150},300" fill="${c}"/>`).join("")}
    ${Array.from({ length: 22 }, (_, k) => `<circle class="twinkle" cx="${(k * 137) % 1000}" cy="${(k * 71) % 170 + 10}" r="${1.5 + (k % 3)}" style="animation-delay:${(k % 7) * 0.3}s"/>`).join("")}</g>
  <g class="bd-lofi"><circle cx="840" cy="70" r="44" fill="var(--c3)" opacity=".85"/><circle cx="822" cy="58" r="40" class="moonbite"/>
    ${Array.from({ length: 18 }, (_, k) => `<circle class="twinkle" cx="${(k * 151) % 760 + 40}" cy="${(k * 53) % 160 + 14}" r="${1.2 + (k % 2)}" style="animation-delay:${(k % 5) * 0.5}s"/>`).join("")}
    <rect x="70" y="40" width="150" height="120" rx="10" class="window"/><line x1="145" y1="40" x2="145" y2="160" class="sash"/><line x1="70" y1="100" x2="220" y2="100" class="sash"/></g>
  <g class="bd-disco"><line x1="500" y1="0" x2="500" y2="34" class="sash"/><g class="ball"><circle cx="500" cy="78" r="44" fill="var(--c2)"/>
    ${[0, 1, 2, 3, 4].map((r) => `<line x1="456" y1="${50 + r * 14}" x2="544" y2="${50 + r * 14}" class="facet"/>`).join("")}
    ${[0, 1, 2, 3, 4].map((c) => `<line x1="${468 + c * 16}" y1="34" x2="${468 + c * 16}" y2="122" class="facet"/>`).join("")}</g>
    <g class="sparks">${Array.from({ length: 26 }, (_, k) => `<circle cx="${(k * 97) % 1000}" cy="${(k * 41) % 240 + 20}" r="${3 + (k % 4)}" fill="var(--c${(k % 3) + 1})"/>`).join("")}</g></g>
  <g class="bd-folk"><path class="aurora" d="M0 90C150 40 260 120 420 70S700 30 1000 80v40C760 70 620 140 420 110S160 90 0 130z"/>
    ${Array.from({ length: 14 }, (_, k) => { const x = k * 76 + 10, h = 80 + ((k * 37) % 60); return `<path class="tree" d="M${x} 300l30 -${h}l30 ${h}z"/>`; }).join("")}</g>
  <g class="bd-hiphop">${Array.from({ length: 12 }, (_, k) => { const x = k * 86, w = 70 + ((k * 23) % 20), h = 90 + ((k * 53) % 110); return `<rect class="block" x="${x}" y="${300 - h}" width="${w}" height="${h}"/>${Array.from({ length: Math.floor(h / 26) * 2 }, (_, j) => `<rect class="lit" x="${x + 12 + (j % 2) * 32}" y="${300 - h + 14 + Math.floor(j / 2) * 26}" width="16" height="12" style="animation-delay:${((k * 7 + j * 3) % 11) * 0.4}s"/>`).join("")}`; }).join("")}
    <circle cx="860" cy="60" r="30" fill="var(--c3)" opacity=".7"/></g>
  <g class="bd-punk">${Array.from({ length: 9 }, (_, k) => `<path class="splat" d="M${k * 120 + 30} ${60 + ((k * 47) % 140)}l18 -26l6 20l24 -8l-14 20l22 12l-28 2l-6 22l-10 -20l-24 6z" fill="var(--c${(k % 3) + 1})"/>`).join("")}
    <path class="bolt" d="M520 0l-60 140h50l-40 160 110-190h-56l40-110z"/></g>
  <g class="bd-metal"><rect class="cab" x="40" y="130" width="150" height="170" rx="6"/><rect class="cab" x="810" y="130" width="150" height="170" rx="6"/>
    ${[40, 810].map((x) => [0, 1, 2, 3].map((j) => `<circle class="cone" cx="${x + 40 + (j % 2) * 70}" cy="${175 + Math.floor(j / 2) * 75}" r="28"/>`).join("")).join("")}
    ${Array.from({ length: 20 }, (_, k) => `<path class="flame" d="M${k * 52} 300q10 -${70 + (k % 4) * 22} 26 -${110 + (k % 3) * 30}q14 50 26 ${110 + (k % 3) * 30}z" style="animation-delay:${(k % 5) * 0.13}s"/>`).join("")}</g>
</svg>`;

/** Each track's colour, turned from the cover's three. */
const trackColour = (i: number) => {
  const base = `var(--c${(i % 3) + 1})`;
  const turn = Math.floor(i / 3) * 55;
  return turn ? `oklch(from ${base} l c calc(h + ${turn}))` : base;
};

/** A small picture of each clip: drum hits as dots, notes as dashes, a take or the record as its waveform. */
function clipArt(slot: Slot | null, kind: TrackKind): string {
  if (!slot) return kind === "voice" ? `<svg viewBox="0 0 64 64" class="empty" aria-hidden="true">${ICON.mic}</svg>` : "";
  if (slot.type === "audio") {
    const w = 100 / slot.peaks.length;
    return `<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">${slot.peaks.map((p, k) => `<rect x="${k * w + w * 0.15}" y="${20 - p * 17}" width="${w * 0.7}" height="${Math.max(1.5, p * 34)}" rx="1"/>`).join("")}</svg>`;
  }
  const { len, ev } = slot.clip;
  const x = (s: number) => (s / len) * 100 + 1;
  const rows: Record<string, number> = { "kick.flac": 34, "tom-lo.flac": 30, "snare.flac": 22, "clap.ogg": 22, "snap.flac": 22, "wood.flac": 22, "tom-mid.flac": 26, "tom-hi.flac": 18 };
  return `<svg viewBox="0 0 102 40" preserveAspectRatio="none" aria-hidden="true">${ev.map((e) => {
    if (e.kind === "drum") return `<circle cx="${x(e.s) + 2}" cy="${rows[e.name] ?? 8}" r="${e.v > 0.5 ? 2.6 : 1.6}"/>`;
    const y = e.kind === "bass" ? 30 - e.rel * 2.6 : e.kind === "chord" ? (e.tone === undefined ? 14 : 30 - e.tone * 6) : 36 - e.p * 3.4;
    const h = e.kind === "chord" && e.tone === undefined ? 16 : 4;
    return `<rect x="${x(e.s)}" y="${y - h / 2}" width="${Math.max(2.4, (e.d / len) * 100 - 1)}" height="${h}" rx="2"/>`;
  }).join("")}</svg>`;
}

/**
 * Open the band over the whole screen, out of `from` (the cover on the studio screen). Resolves
 * once it is up; left before then (`cancelled`), it never shows.
 */
export async function startBand(d: TakeoverDeps, from: DOMRect | null | undefined, cancelled: () => boolean): Promise<Running | null> {
  bindSound(d.ctx, d.out);
  const [img, deck, , kept] = await Promise.all([
    d.record.cover ? loadImg(d.record.cover) : Promise.resolve(null),
    GameDeck.open(d.record, d.hold),
    loadInstruments(),
    loadBand(d.devices.mic).catch(() => null),
  ]);
  if (cancelled()) { deck.stop(); return null; }

  const cover = img ? d.record.cover! : "";
  const band = new Band(kindsFor(d.devices.mic));
  band.key = DEMO_KEYS[styleFor(d.record.uri ?? "")];
  band.bpm = deck.song.bpm;
  let song: Song = deck.song;
  let done = false;

  // ── his band as he left it (save.ts) ─────────────────────────────
  const saver = stateSaver("band", SAVE_AFTER_MS);
  /** The voice takes saved last time: kept for a slot that is empty only because its take did not come back. */
  let savedVoice: (SavedVoice | null)[] = kept?.saved.voice ?? [];
  if (kept) {
    const { saved, voices } = kept;
    const st = STYLES.find((x) => x.id === saved.style);
    if (st) band.setStyle(st);
    band.tracks.forEach((t) => {
      const s = saved.tracks[t.kind];
      if (s) { t.muted = s.muted; t.vol = s.vol; }
      if (t.kind !== "voice") return;
      voices.forEach((buf, r) => {
        const v = saved.voice[r];
        if (!buf || !v) return;
        const data = buf.getChannelData(0);
        t.slots[r] = { type: "audio", buf, offset: 0, bars: 2, srcBpm: v.bpm, peaks: peaks(data, 0, data.length), id: v.id };
      });
    });
    band.mix();
  }
  // The page going (a reload, the kiosk switched off) takes a waiting save with it.
  const flushNow = () => saver.flush();
  addEventListener("pagehide", flushNow);
  /** Save the band a moment from now (the last change wins). */
  function keep(): void {
    if (done) return;
    const value = bandToSave(band.tracks, band.shownStyle.id, savedVoice);
    savedVoice = value.voice;
    saver.save(value);
  }

  // ── the page ─────────────────────────────────────────────────────
  const { layer, scene } = takeoverLayer(from, img);
  const room = html(`<div class="bandroom">
    <aside class="bn-rail">
      <div class="bn-disc"><svg viewBox="0 0 120 120" aria-hidden="true">
        <circle class="ring-bg" cx="60" cy="60" r="56"/><circle class="ring" cx="60" cy="60" r="56" pathLength="100"/>
        <g class="spin"><circle class="vinyl" cx="60" cy="60" r="48"/>${[42, 37, 32].map((r) => `<circle class="groove" cx="60" cy="60" r="${r}"/>`).join("")}
        <clipPath id="band-disc-lbl"><circle cx="60" cy="60" r="20"/></clipPath>
        <image class="lbl" x="40" y="40" width="40" height="40" clip-path="url(#band-disc-lbl)" preserveAspectRatio="xMidYMid slice"/></g>
        <circle cx="60" cy="60" r="2.4" class="hole"/></svg>
        <div class="bn-beats"><i></i><i></i><i></i><i></i></div></div>
      <button class="bn-undo" aria-label="Angre"><svg viewBox="0 0 64 64" aria-hidden="true">${ICON.undo}</svg></button>
    </aside>
    <section class="bn-main">
      <div class="bn-styles"></div>
      <div class="bn-stage">${BACKDROP}<div class="bn-floor"></div><div class="bn-players"></div></div>
      <div class="bn-grid"></div>
    </section>
  </div>`);
  const $ = <T extends Element = HTMLElement>(s: string) => room.querySelector<T>(s)!;
  if (cover) $<SVGImageElement>(".lbl").setAttribute("href", cover);
  const home = homeButton(() => leave());
  scene.append(room, home);
  (d.root ?? document.body).append(layer);

  // ── the record: four one-bar loops of it ─────────────────────────
  function chopRecord(): void {
    const t = band.tracks.find((x) => x.kind === "record");
    if (!t) return;
    const data = song.buffer.getChannelData(0), rate = song.buffer.sampleRate, bar = (240 / song.bpm) * rate;
    t.slots = recordLoops({ duration: song.buffer.duration, bpm: song.bpm, downbeat: song.downbeat }).map((offset) => ({
      type: "audio", buf: song.buffer, offset, bars: 1, srcBpm: song.bpm, peaks: peaks(data, Math.round(offset * rate), Math.round(bar)),
    }));
  }
  chopRecord();

  // ── the grid, the band, the styles ───────────────────────────────
  let cells: HTMLElement[][] = [];
  let chars: HTMLElement[] = [];
  let rowGos: HTMLElement[] = [];
  /** The JP-1 bank last played (null until the JP-1 is used): markHw. */
  // His first bank from the start: the frame says which clips his pads are before he has hit one.
  let hwBank: number | null = 0;
  const grid = $(".bn-grid"), players = $(".bn-players"), stylesEl = $(".bn-styles"), stage = $(".bn-stage");
  const history = new History();

  function render(): void {
    room.style.setProperty("--n", String(band.tracks.length));
    players.replaceChildren(); grid.replaceChildren();
    chars = band.tracks.map((t, i) => {
      const c = html(`<button class="bn-ch" style="--tc:${trackColour(i)}" aria-label="${NAMES[t.kind]}">${character(t.kind)}</button>`);
      if (t.kind === "record" && cover) c.querySelector("image")!.setAttribute("href", cover);
      holdOrTap(c, () => act(() => { t.muted = !t.muted; band.mix(); }), () => act(() => { band.solo = toggleSolo(band.solo, i); band.mix(); }));
      players.append(c);
      return c;
    });
    players.append(html(`<span></span>`));
    cells = band.tracks.map(() => []);
    rowGos = [];
    for (let r = 0; r < ROWS; r++) {
      band.tracks.forEach((t, i) => {
        const c = html(`<button class="bn-cell" style="--tc:${trackColour(i)}" aria-label="${NAMES[t.kind]} ${r + 1}"><i class="fuse"></i><i class="ph"></i><span class="art"></span></button>`);
        c.addEventListener("pointerdown", (e) => { e.preventDefault(); void ctx.resume(); cellPress(i, r); });
        grid.append(c); cells[i][r] = c;
      });
      const go = html(`<button class="bn-go" aria-label="Rad ${r + 1}"><svg viewBox="0 0 64 64" aria-hidden="true">${ICON.scene}</svg>
        <span class="dots">${band.tracks.map((_, i) => `<i style="--tc:${trackColour(i)}"></i>`).join("")}</span></button>`);
      go.addEventListener("pointerdown", (e) => { e.preventDefault(); void ctx.resume(); playRow(r); });
      grid.append(go); rowGos.push(go);
    }
    paintCells();
    syncVols();
  }

  stylesEl.replaceChildren(...STYLES.map((st, k) => {
    const b = html(`<button class="bn-style" data-id="${st.id}" aria-label="${STYLE_NAMES[st.id] ?? st.id}"><svg viewBox="0 0 64 64" aria-hidden="true">${STYLE_ICON[st.id]}</svg></button>`);
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); void ctx.resume(); pickStyle(k); });
    return b;
  }));
  function markStyle(): void {
    const id = band.shownStyle.id;
    stylesEl.querySelectorAll<HTMLElement>(".bn-style").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    stage.dataset.style = id;
  }

  function paintCells(): void {
    band.tracks.forEach((t, i) => {
      for (let r = 0; r < ROWS; r++) {
        const c = cells[i]?.[r];
        if (!c) continue;
        c.querySelector(".art")!.innerHTML = clipArt(t.slots[r], t.kind);
        c.toggleAttribute("data-empty", !t.slots[r]);
      }
    });
    paintState();
  }

  /** Which clips play, which wait for the bar, who is muted. Cheap; runs on every change and bar. */
  function paintState(): void {
    if (done) return;
    markHw();
    markStyle();
    const toBar = Math.max(0.05, band.nextBarTime() - ctx.currentTime);
    band.tracks.forEach((t, i) => {
      for (let r = 0; r < ROWS; r++) {
        const c = cells[i]?.[r];
        if (!c) continue;
        c.toggleAttribute("data-play", t.playing === r && t.queued !== -1);
        c.toggleAttribute("data-stopping", t.playing === r && t.queued === -1);
        const q = t.queued === r;
        if (q && !c.hasAttribute("data-queued")) c.style.setProperty("--wait", `${toBar}s`);
        c.toggleAttribute("data-queued", q);
      }
      const ch = chars[i];
      if (!ch) return;
      ch.toggleAttribute("data-on", t.playing >= 0);
      ch.toggleAttribute("data-mute", !band.audible(i));
      ch.toggleAttribute("data-solo", band.solo === i);
    });
  }

  /** Which part of the screen the JP-1's bank is playing, shown with a soft ring (nothing to read). */
  function markHw(): void {
    const cols = hwBank === null ? [] : tracksOfBank(band.tracks.map((t) => t.kind), hwBank);
    cells.forEach((col, i) => col.forEach((c) => c?.toggleAttribute("data-hw", cols.includes(i))));
    rowGos.forEach((g) => g.toggleAttribute("data-hw", hwBank === 2));
    chars.forEach((ch) => ch.toggleAttribute("data-hw", hwBank === 2));
    stylesEl.toggleAttribute("data-hw", hwBank === 2);
    // And the pads themselves: the same clips, lit under his hand.
    const now = { tracks: band.tracks, audible: (i: number) => band.audible(i), style: STYLES.indexOf(band.shownStyle) };
    padLights.game(layer, Array.from({ length: 16 }, (_, i) => {
      const { track, look } = padLook(now, hwBank ?? 0, i);
      return { colour: track === null ? "var(--c4)" : trackColour(track), look };
    }));
  }

  // ── what he does ─────────────────────────────────────────────────

  /** Everything he does goes through here, so the big back arrow can take it back. */
  function act(fn: () => void): void {
    if (done) return;
    const s = snap(band.tracks, band.solo, STYLES.indexOf(band.shownStyle));
    const vt = band.tracks.find((t) => t.kind === "voice");
    if (vt) s.voice = vt.slots.slice();
    history.push(s);
    fn();
    paintState();
    keep();
  }

  function undo(): void {
    flash($(".bn-undo"), "data-spin");
    const s = history.pop();
    if (!s) return;
    const vt = band.tracks.find((t) => t.kind === "voice");
    if (vt && s.voice) vt.slots = s.voice.slice() as typeof vt.slots;
    const back = restore(band.tracks, s);
    band.solo = back.solo;
    const st = STYLES[back.style];
    if (st && st !== band.shownStyle) band.setStyle(st);
    band.mix(); paintCells();
    keep();
  }
  $(".bn-undo").addEventListener("pointerdown", (e) => { e.preventDefault(); undo(); });

  function cellPress(i: number, r: number): void {
    const t = band.tracks[i];
    if (!t) return;
    if (!t.slots[r]) { if (t.kind === "voice") void takeVoice(i, r); return; }
    act(() => band.press(i, r));
    flash(cells[i]?.[r]);
    if (t.kind === "voice") holdToEmpty(i, r);
  }

  /**
   * His voice cells are kept between visits, so a full one must be able to take a new song:
   * held, a voice cell empties (it stops at the bar), and the next press records again. The big
   * back arrow brings the take back.
   */
  function holdToEmpty(i: number, r: number): void {
    const c = cells[i]?.[r];
    if (!c) return;
    const timer = window.setTimeout(() => {
      off();
      const t = band.tracks[i];
      if (!t || t.kind !== "voice" || !t.slots[r]) return;
      act(() => {
        if (t.playing === r || t.queued === r) t.queued = -1;
        t.slots[r] = null;
        savedVoice[r] = null;
      });
      paintCells();
      flash(c);
    }, HOLD_MS);
    const off = () => {
      clearTimeout(timer);
      for (const ev of ["pointerup", "pointerleave", "pointercancel"] as const) c.removeEventListener(ev, off);
    };
    for (const ev of ["pointerup", "pointerleave", "pointercancel"] as const) c.addEventListener(ev, off);
  }

  function playRow(r: number): void {
    act(() => band.scene(r));
    flash(rowGos[r]);
  }

  function pickStyle(k: number): void {
    const st = STYLES[k];
    if (!st) return;
    act(() => band.setStyle(st));
    paintCells();
    flash(stylesEl.children[k]);
  }

  /** Tap: one thing. Hold: the other. */
  function holdOrTap(el: HTMLElement, tap: () => void, hold: () => void): void {
    let timer = 0, held = false, down = false;
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault(); void ctx.resume();
      down = true; held = false;
      timer = window.setTimeout(() => { held = true; hold(); flash(el); }, HOLD_MS);
    });
    el.addEventListener("pointerup", () => { clearTimeout(timer); if (down && !held) { tap(); flash(el); } down = false; });
    el.addEventListener("pointerleave", () => { clearTimeout(timer); down = false; });
    el.addEventListener("pointercancel", () => { clearTimeout(timer); down = false; });
  }

  // ── his voice: a two-bar take, after a bar of counting in ────────
  //
  // The studio's microphone is opened the first time he presses an empty voice cell, not
  // before: while it is open the record waits (index.ts `listening`), and the band should have
  // had his record's own sound from the tape by then. If it will not open, the voice track goes
  // and the band plays on without it.

  let mic: { stream: MediaStream; src: MediaStreamAudioSourceNode; proc: ScriptProcessorNode } | null = null;
  let micOpening: Promise<boolean> | null = null;
  let take: { from: number; to: number; blocks: { t: number; d: Float32Array }[] } | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => { timers.delete(t); if (!done) fn(); }, Math.max(0, ms));
    timers.add(t);
  };

  function openMic(): Promise<boolean> {
    micOpening ??= (async () => {
      try {
        const stream = await d.mic();
        if (done) { for (const tr of stream.getTracks()) tr.stop(); return false; }
        const src = ctx.createMediaStreamSource(stream);
        const proc = ctx.createScriptProcessor(2048, 1, 1);
        const sink = ctx.createGain(); sink.gain.value = 0;
        src.connect(proc).connect(sink).connect(ctx.destination);
        proc.onaudioprocess = (e) => {
          if (!take) return;
          const t = e.playbackTime - e.inputBuffer.duration;
          if (t + e.inputBuffer.duration < take.from || t > take.to) return;
          take.blocks.push({ t, d: new Float32Array(e.inputBuffer.getChannelData(0)) });
        };
        mic = { stream, src, proc };
        return true;
      } catch (err) {
        console.info(`[studio] band: no microphone (${(err as Error).message}); the voice track goes`);
        if (!done) { band.setTracks(kindsFor(false)); history.clear(); render(); }
        return false;
      }
    })();
    return micOpening;
  }

  async function takeVoice(i: number, r: number): Promise<void> {
    if (take || done) return;
    const cell = cells[i]?.[r];
    if (!cell) return;
    cell.setAttribute("data-armed", "");
    if (!(await openMic()) || done) return;
    // Another empty cell was pressed while the microphone was opening: that one takes it.
    if (take) { cell.removeAttribute("data-armed"); return; }
    band.restartIfIdle();
    const bar = band.barDur, beat = band.beat;
    // He hears the beat late by the output latency, and sings to what he hears.
    const lat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0) + 0.02;
    const w = takeWindow(band.nextBarTime(), bar, lat);
    take = { from: w.from - 0.2, to: w.to + 0.2, blocks: [] };
    cell.style.setProperty("--count", "0");
    const wood = await sample("drums/wood.flac").catch(() => null);
    for (let b = 0; b < 4; b++) {
      if (wood) play(wood, { when: w.count + b * beat, gain: b === 0 ? 0.9 : 0.6, rate: b === 0 ? 1.25 : 1 });
      later(() => cell.style.setProperty("--count", String(b + 1)), (w.count + b * beat - ctx.currentTime) * 1000);
    }
    later(() => {
      cell.removeAttribute("data-armed"); cell.setAttribute("data-rec", ""); cell.style.setProperty("--rec", `${2 * bar}s`);
      chars[i]?.setAttribute("data-listen", "");
    }, (w.count + bar - ctx.currentTime) * 1000);
    later(() => {
      cell.removeAttribute("data-rec"); cell.style.removeProperty("--count"); chars[i]?.removeAttribute("data-listen");
      const tk = take!; take = null;
      const rate = ctx.sampleRate;
      const out = stitch(tk.blocks, w.from, 2 * bar, rate);
      // Silence: nothing kept, nothing said; the cell is as it was.
      if (!out) { flash(cell); return; }
      const buf = ctx.createBuffer(1, out.length, rate); buf.copyToChannel(out, 0);
      const t = band.tracks[i];
      if (!t || t.kind !== "voice") return;
      const slot = { type: "audio" as const, buf, offset: 0, bars: 2, srcBpm: band.bpm, peaks: peaks(out, 0, out.length) } as Slot & { type: "audio" };
      t.slots[r] = slot;
      act(() => band.press(i, r));
      paintCells();
      // Kept for him on the server; it plays now either way. Once kept, the band is saved with it.
      void keepSong("voice", [out], rate, { bpm: slot.srcBpm }).then((s) => {
        if (!s) return;
        slot.id = s.id;
        keep();
      });
    }, (w.to - ctx.currentTime + 0.35) * 1000);
  }

  // ── the knobs: 1–6 volumes, 7 tempo, 8 filter ────────────────────

  let filterV = 1, bandV = 1;
  const kinds = () => band.tracks.map((t) => t.kind);
  function knobVal(k: number): number {
    const tg = knobTarget(kinds(), k);
    return tg.type === "volume" ? band.tracks[tg.track].vol : tg.type === "band" ? bandV : tg.type === "tempo" ? knobOfTempo(band.bpm) : filterV;
  }
  function turn(e: Extract<StudioEvent, { kind: "knob" }>): void {
    const tg = knobTarget(kinds(), e.index);
    if (tg.type === "none") return;
    const v = knobStep(knobVal(e.index), e);
    if (tg.type === "volume") { band.tracks[tg.track].vol = v; band.mix(); }
    else if (tg.type === "band") { bandV = v; band.bus.gain.setTargetAtTime(v, ctx.currentTime, 0.03); }
    else if (tg.type === "tempo") { const bpm = tempoOf(v); if (bpm !== band.bpm) band.setBpm(bpm); }
    else { filterV = v; band.filter.frequency.setTargetAtTime(cutoffOf(v), ctx.currentTime, 0.05); stage.style.setProperty("--dim", (1 - v).toFixed(2)); }
    syncVols();
    if (tg.type === "volume") keep();
  }
  /** Each character is as big as it is loud (knobs 1–6), the whole band with the band's level. */
  function syncVols(): void {
    room.style.setProperty("--all", bandV.toFixed(2));
    band.tracks.forEach((t, i) => chars[i]?.style.setProperty("--vol", t.vol.toFixed(2)));
  }

  // ── his record's own sound: at the next bar line, in its tempo ───
  deck.onchange = (s) => {
    if (done) return;
    band.setBpmAtBar(s.bpm);
    band.at(band.nextBarTime(), () => {
      song = s;
      chopRecord();
      setTimeout(paintCells, 0);
    });
  };

  // ── time: the disc's bar ring, the beat dots, playheads, hits ───
  const ring = $<SVGCircleElement>(".ring"), spin = $<SVGGElement>(".spin");
  const beatDots = Array.from(room.querySelectorAll<HTMLElement>(".bn-beats i"));
  let raf = 0;
  function frame(): void {
    if (done) return;
    const pos = band.barAt(ctx.currentTime);
    const inBar = pos - Math.floor(pos);
    ring.style.strokeDashoffset = String(100 - inBar * 100);
    if (!still()) spin.style.transform = `rotate(${pos * 90}deg)`;
    const b = Math.floor(inBar * 4);
    beatDots.forEach((dot, k) => dot.toggleAttribute("data-on", pos >= 0 && k <= b));
    room.style.setProperty("--bob", still() ? "0" : (Math.max(0, 1 - ((pos * 4) % 1) * 3) ** 2).toFixed(3));
    band.tracks.forEach((t, i) => {
      const slot = t.playing >= 0 ? t.slots[t.playing] : null;
      if (!slot) return;
      const lenBars = slot.type === "audio" ? slot.bars : slot.clip.len / 16;
      cells[i]?.[t.playing]?.style.setProperty("--x", ((((pos % lenBars) + lenBars) % lenBars) / lenBars).toFixed(4));
    });
    raf = requestAnimationFrame(frame);
  }

  band.onBar = (_bar, when) => later(paintState, (when - ctx.currentTime) * 1000 + 5);
  band.onHit = ({ track, when, v }) => later(() => {
    const ch = chars[track];
    if (!ch) return;
    ch.style.setProperty("--m", (0.6 + v).toFixed(2));
    flash(ch, "data-hit");
    const t = band.tracks[track];
    flash(cells[track]?.[t?.playing ?? -1], "data-hit");
  }, (when - ctx.currentTime) * 1000);

  // ── up: the drums and his record play at once ────────────────────
  render();
  band.start();
  const drums = band.tracks.findIndex((t) => t.kind === "drums"), rec = band.tracks.findIndex((t) => t.kind === "record");
  const was = kept?.saved.tracks;
  if (was && band.tracks.some((t) => t.kind !== "record" && (was[t.kind]?.playing ?? -1) >= 0)) {
    // What played when he left plays again (the record from its first loop, as always).
    band.tracks.forEach((t, i) => {
      const p = t.kind === "record" ? 0 : was[t.kind]?.playing ?? -1;
      if (p >= 0 && t.slots[p]) band.press(i, p);
    });
  } else {
    band.press(drums, 0);
    band.press(rec, 0);
  }
  paintState();
  raf = requestAnimationFrame(frame);
  // The scene's clip opens from the cover to the screen, a frame after it is in place.
  requestAnimationFrame(() => requestAnimationFrame(() => layer.setAttribute("data-open", "")));

  function leave(): void {
    if (done) return;
    keep();
    saver.flush();
    removeEventListener("pagehide", flushNow);
    done = true;
    cancelAnimationFrame(raf);
    for (const t of timers) clearTimeout(t);
    timers.clear();
    band.stop();
    if (mic) {
      mic.proc.onaudioprocess = null;
      try { mic.src.disconnect(); mic.proc.disconnect(); } catch { /* gone */ }
      for (const t of mic.stream.getTracks()) t.stop();
    }
    deck.stop();   // and the record comes back on his speaker
    layer.removeAttribute("data-open");
    setTimeout(() => layer.remove(), still() ? 0 : 450);
    d.ended();
  }

  return {
    input(e) {
      if (done) return false;
      void ctx.resume();
      if (e.kind === "pad") {
        if (hwBank !== e.bank) { hwBank = e.bank; markHw(); }
        const p = padTarget(kinds(), e.bank, e.index);
        if (p.type === "cell") cellPress(p.track, p.row);
        else if (p.type === "drum") band.hitDrum(p.name, e.velocity);
        else if (p.type === "scene") playRow(p.row);
        else if (p.type === "mute") { const t = band.tracks[p.track]; act(() => { t.muted = !t.muted; band.mix(); }); flash(chars[p.track]); }
        else pickStyle(p.index);
        return true;
      }
      if (e.kind === "key") {
        // The keyboard plays the melody instrument live, every key in the band's key.
        if (e.on) band.playKey(keyNote(e.note, band.key), e.velocity);
        return true;
      }
      if (e.kind === "knob") { turn(e); return true; }
      if (e.kind === "button") {
        // The first key is the house (index.ts); the second takes back the last thing he did.
        if (e.index === 1) { undo(); return true; }
        return false;
      }
      // A firm press held on a pad: nothing of the band's, and nothing of the kits' under it.
      return true;
    },
    bank(b) { if (!done && hwBank !== b) { hwBank = b; markHw(); } },
    leave: () => leave(),
  };
}
