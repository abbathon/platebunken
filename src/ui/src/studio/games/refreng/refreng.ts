/**
 * "Rop refrenget": his real record plays on his speaker, a singer has the verses, and the short line
 * that comes back is his to shout. The rules are in rules.ts, the picture in stage.ts, his songs and
 * their refrains in src/server/refreng.ts.
 *
 *   his covers ─► a song ─► the crowd cheers, and the next cover stands first
 *
 * Unlike the other games it does not stop the record and play a tape of it: a song has a refrain
 * only when all of it plays. So the microphone hears the record too, and the ear (rules.ts) tells
 * them apart. Nothing he shouts is recorded, and nothing of it leaves the page. His voice is not
 * played back either: with the record in the room it would howl.
 *
 * Space pauses the record itself. ‹ and Esc go back at once, a song to the covers, and the record
 * plays on, as it does everywhere else.
 */
import "../games.css";
import "./refreng.css";
import type { StudioEvent } from "../../midi.ts";
import type { GameDef } from "../games.ts";
import { SongClock } from "../../../veggen/syngeLogic.ts";
import { recordFeed } from "../../openMic.ts";
import { loadImg } from "../deck.ts";
import { homeButton, onTap, takeoverLayer, TO_GAMES } from "../layer.ts";
import { gameColours } from "../colours.ts";
import { bindSound, cheer, crowdClap, ctx, paletteFrom, whoo } from "../sound.ts";
import { detectPitch } from "../voicefx.ts";
import { html, still } from "../learn/stage.ts";
import { Ear, Show, isOver, nextOf, type Call } from "./rules.ts";
import { Stage } from "./stage.ts";

interface Song { uri: string; n: number; title: string; track?: string | null; cover: string | null; calls: Call[] }
interface Now { playing: boolean; elapsed: number; duration: number; song: { uri: string; n: number } | null }

export const REFRENG_ICON = `<circle cx="24" cy="24" r="15" fill="var(--k1)"/><path d="M33 35 50 56" stroke="var(--k2)" stroke-width="11" stroke-linecap="round"/><path d="M45 12c4 6 4 14 0 20M53 7c7 9 7 22 0 31" fill="none" stroke="var(--k3)" stroke-width="5" stroke-linecap="round"/>`;
const MIC = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="2" width="8" height="12.5" rx="4" fill="currentColor"/><path d="M4.8 11a7.2 7.2 0 0 0 14.4 0M12 18.2V22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
const AGAIN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.2-5.1" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M19.5 2.5v6h-6z" fill="currentColor"/></svg>`;

const TICK_MS = 30, ASK_MS = 1000, ASK_FAST_MS = 350;
/** An answer from before his press says where the last song was. */
const OLD_MS = 1200;
/** The song never came (no speaker, no Music Assistant): back to the covers, and nothing is said. */
const NEVER_MS = 20_000;

async function get<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(path, { signal: AbortSignal.timeout(4000) }), j = await r.json();
    return r.ok ? j as T : null;
  } catch { return null; }
}

export const startRefreng: GameDef["start"] = async (d, from, cancelled) => {
  bindSound(d.ctx, d.out);
  const sp = d.speaker, songs = (await get<{ songs: Song[] }>("/api/refreng"))?.songs ?? [];
  if (cancelled()) return null;
  if (!sp || !songs.length) throw new Error("no songs are ticked for it in /admin");
  const covers = await Promise.all(songs.map((s) => (s.cover ? loadImg(s.cover) : null)));
  if (cancelled()) return null;

  const { layer, scene } = takeoverLayer(from, covers[0]);
  layer.dataset.game = "refreng";
  const el = html(`<div class="stage refreng"><canvas aria-hidden="true"></canvas>
    <div class="shelf pick"${songs.length > 4 ? " data-many" : ""}>${songs.map((_, i) => tile(i, MIC, i === 0, String(i + 1))).join("")}</div><div class="shelf end" hidden></div></div>`);
  function tile(i: number, badge: string, first: boolean, key = "", small = false): string {
    const s = songs[i], say = document.createElement("i"); say.textContent = s.title;
    return `<button type="button" class="song${small ? " small" : ""}" data-song="${i}" data-nav="refreng-${i}-${small}" aria-label="${say.innerHTML.replace(/"/g, "&quot;")}"${first ? " data-first" : ""}>${s.cover ? `<img src="${s.cover}" alt="">` : ""}<span class="badge">${badge}</span>${key ? `<kbd aria-hidden="true">${key}</kbd>` : ""}</button>`;
  }
  const pick = el.querySelector<HTMLElement>(".pick")!, end = el.querySelector<HTMLElement>(".end")!;
  scene.append(el);
  if (!d.ownWay) scene.append(homeButton(() => { if (!back()) leave(); }));
  (d.root ?? document.body).append(layer);
  const press = (box: HTMLElement) => box.querySelectorAll<HTMLElement>("[data-song]").forEach((b) => onTap(b, () => begin(Number(b.dataset.song))));
  press(pick);

  const calm = still(), stage = new Stage(el.querySelector("canvas")!, calm);
  /** The cover's three colours, as a canvas can use them, or the theme's own. */
  const wear = (i: number) => {
    const img = covers[i];
    let pal: string[] = [];
    try { if (img) pal = paletteFrom(img); } catch { /* a cover the canvas may not read */ }
    gameColours(pal).forEach((c, k) => layer.style.setProperty(`--c${k + 1}`, c ?? `var(--k${k + 1})`));
    const probe = document.createElement("i");
    scene.append(probe);
    const colours = [1, 2, 3].map((k) => { probe.style.color = `var(--c${k})`; return getComputedStyle(probe).color; });
    probe.remove();
    stage.dress(colours, img);
  };

  let place: "songs" | "song" | "end" = "songs", me = 0, done = false;
  let show = new Show([]), clock = new SongClock(), began = 0, seen = false, gone = 0, duration = 0, deaf = 0;
  const ear = new Ear();
  let feed: ReturnType<typeof recordFeed> | null = null;

  // ── a song ──
  function begin(i: number): void {
    if (done) return;
    void ctx.resume();
    place = "song"; me = i; show = new Show(songs[i].calls); el.dataset.tent = "0"; clock = new SongClock();
    began = performance.now(); seen = false; gone = 0; duration = 0; deaf = began + OLD_MS;
    pick.hidden = end.hidden = true;
    paused(false);
    wear(i);
    sp!.play(songs[i].uri, songs[i].n, songs[i]);
    ask(ASK_FAST_MS);
    look();
  }
  function toSongs(): void {
    place = "songs"; end.hidden = true; pick.hidden = false;
    pick.querySelectorAll("[data-song]").forEach((b, i) => b.toggleAttribute("data-first", i === me));
    paused(false);
    wear(me);
    look();
  }
  function finish(): void {
    if (place !== "song") return;
    place = "end";
    // Stopped here, or his next track would begin under the cheers.
    sp!.pause();
    paused(false);
    stage.bang(1.6);
    cheer(ctx.currentTime, 4, 0.8);
    const next = nextOf(me, songs.length);
    // The next song first and largest; then this one again, and all of them.
    end.innerHTML = tile(next, MIC, true) + (next === me ? "" : tile(me, AGAIN, false, "", true))
      + `<button type="button" class="all" aria-label="Alle sangene">${TO_GAMES}</button>`;
    press(end);
    onTap(end.querySelector<HTMLElement>(".all")!, toSongs);
    finished = performance.now();
    look();
  }
  /** The crowd has the stage for a moment before the covers come. */
  let finished = 0;
  const CHEER_MS = calm ? 600 : 2600;

  const paused = (on: boolean) => layer.toggleAttribute("data-paused", on);
  function space(): void {
    const now = Date.now(), at = clock.at(now), on = clock.playing;
    clock.hear(at, now, !on);
    deaf = performance.now() + OLD_MS;
    if (on) sp!.pause(); else sp!.resume();
    paused(on);
    look();
  }

  let asking = 0;
  function ask(ms: number): void { clearTimeout(asking); asking = window.setTimeout(() => void where(), ms); }
  async function where(): Promise<void> {
    if (done || place !== "song") return;
    const sent = Date.now(), at = performance.now(), run = began, r = await get<{ now: Now | null }>("/api/refreng/now");
    if (done || place !== "song" || run !== began) return;
    const here = performance.now(), n = r?.now ?? null, s = songs[me];
    ask(clock.playing ? ASK_MS : ASK_FAST_MS);
    if (!r || at < deaf) return;
    if (n?.song?.uri === s.uri && n.song.n === s.n) {
      // The same song from before his press, not started again yet.
      if (!seen && n.elapsed > (here - began) / 1000 + 5) return;
      seen = true; gone = 0; duration = n.duration;
      const was = clock.playing;
      clock.hear(n.elapsed, (sent + Date.now()) / 2, n.playing);
      paused(!n.playing);
      if (was !== n.playing) look();
    } else if (seen) { if (++gone > 1) finish(); }
    else if (here - began > NEVER_MS) toSongs();
  }

  // ── his voice ──
  let mic: { an: AnalyserNode; stop(): void } | null = null, voice = 0, lastRms = 0;
  const wave = new Float32Array(2048);
  void d.mic().then((stream) => {
    if (done) { for (const t of stream.getTracks()) t.stop(); return; }
    const src = ctx.createMediaStreamSource(stream), hp = ctx.createBiquadFilter(), an = ctx.createAnalyser();
    hp.type = "highpass"; hp.frequency.value = 160; an.fftSize = 2048;
    src.connect(hp).connect(an);
    feed = recordFeed();
    mic = { an, stop() { src.disconnect(); hp.disconnect(); for (const t of stream.getTracks()) t.stop(); } };
  }).catch((e) => console.info(`[studio] Rop refrenget without a microphone, his pads and Enter do it: ${(e as Error).message}`));

  let heardAt = performance.now(), loud = -1;
  const listen = setInterval(() => {
    const now = performance.now(), dt = Math.min(0.2, (now - heardAt) / 1000);
    heardAt = now;
    if (done || place !== "song" || !seen || !clock.playing) { voice = 0; return; }
    const e = clock.at(Date.now());
    if (isOver(e, duration)) { finish(); return; }
    if (!mic) { voice = Math.max(0, voice - dt * 2); return; }
    if (sp!.level() !== loud) { loud = sp!.level(); ear.forget(); }
    mic.an.getFloatTimeDomainData(wave);
    let s = 0; for (const x of wave) s += x * x;
    lastRms = Math.sqrt(s / wave.length);
    const call = show.at(e).phase === "call";
    // The pitch costs the most, and says something only in a refrain and over the bar.
    const hz = call && lastRms > ear.bar ? detectPitch(wave, ctx.sampleRate) : null;
    const his = ear.hear(lastRms, hz, feed?.level() ?? null, call, dt);
    voice = his ? Math.max(0.45, Math.min(1, lastRms * 2.4)) : Math.max(0, voice - dt * 2.5);
    if (his) answer(show.shout(e, dt));
  }, TICK_MS);
  function answer(lit: number): void {
    if (lit < 0) return;
    el.dataset.tent = String(show.count);
    stage.bang();
    whoo(ctx.currentTime + 0.02, 0.6);
    look();
  }
  /** A pad, a key, Enter: the crowd claps at once, wherever in the song it is, and in a refrain it counts. */
  function hit(v: number): void {
    if (done || place !== "song" || !clock.playing) return;
    void ctx.resume();
    crowdClap(ctx.currentTime, 0.5 + v * 0.5);
    voice = Math.max(voice, 0.4 + v * 0.4);
    answer(show.hit(clock.at(Date.now())));
  }

  // ── the picture ──
  let raf = 0, drawn = 0, sway = 0, rest = 0;
  /** Draw from now, until the picture has come to rest. */
  function look(): void { rest = 0; if (!raf && !done) { drawn = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(t: number): void {
    raf = 0;
    if (done) return;
    const dt = Math.max(0, Math.min(0.1, (t - drawn) / 1000)), runs = place === "song" ? clock.playing && seen : place === "end" && t - finished < 9000;
    drawn = t;
    if (runs) sway += dt;
    const e = clock.at(Date.now()), m = place === "song" && seen ? show.at(e) : null;
    // Without the kiosk's feed the picture keeps a quiet pulse of its own.
    const level = runs && place === "song" ? feed?.level() ?? 0.22 + 0.1 * Math.sin(sway * 5) : 0;
    stage.draw({
      t: sway, sings: runs && m !== null && (m.phase === "verse" || m.phase === "over") && e > 1, count: m?.count ?? 0, mine: m?.phase === "call",
      fill: m && m.phase === "call" ? show.fill(m.i) : 0, voice: runs ? voice : 0, level: Math.min(1, level * 1.6),
      step: place === "songs" ? 0 : show.step, lit: show.calls.map((_, i) => show.lit(i)), over: place === "end", shelf: place === "songs",
    }, dt);
    if (place === "end" && end.hidden && t - finished > CHEER_MS) end.hidden = false;
    rest = runs || stage.moving || (place === "end" && end.hidden) ? 0 : rest + dt;
    // Standing still, nothing is drawn: a pause, the covers, a song on its way.
    if (rest < 0.9) raf = requestAnimationFrame(frame);
  }
  const fit = () => { stage.fit(); look(); };
  addEventListener("resize", fit);

  toSongs();
  requestAnimationFrame(() => requestAnimationFrame(() => { layer.setAttribute("data-open", ""); fit(); }));

  const lit = () => layer.querySelector<HTMLElement>("[data-lit]:not(.home), .shelf button:focus");
  const first = () => (place === "songs" ? pick : place === "end" && !end.hidden ? end : null)?.querySelector<HTMLElement>("[data-first]") ?? null;

  function back(): boolean {
    if (done || place === "songs") return false;
    toSongs();
    return true;
  }
  function leave(): void {
    if (done) return;
    done = true;
    clearInterval(listen); clearTimeout(asking); cancelAnimationFrame(raf);
    removeEventListener("resize", fit);
    mic?.stop(); feed?.close();
    layer.removeAttribute("data-open");
    setTimeout(() => layer.remove(), calm ? 0 : 450);
    d.ended();
  }
  function enter(): boolean {
    if (done || layer.querySelector(".home[data-lit]")) return false;
    if (place === "song") { hit(0.9); return true; }
    const b = lit() ?? first();
    b?.click();
    return true;
  }

  return {
    input(e: StudioEvent): boolean {
      if (done) return false;
      if (e.kind === "pad") { if (place === "songs") { if (songs[e.index]) begin(e.index); } else hit(e.velocity); return true; }
      if (e.kind === "key") { if (e.on) hit(e.velocity); return true; }
      // ▶ is go: the lit cover, or the record on and off.
      if (e.kind === "button") { if (e.index === 2) { if (place === "song") space(); else enter(); } return true; }
      return false;
    },
    key(k) {
      if (done) return false;
      if (k === " ") { if (place === "song") { if (seen) space(); } else enter(); return true; }
      if (/^[1-9]$/.test(k)) { if (place === "songs" && songs[Number(k) - 1]) begin(Number(k) - 1); else hit(0.9); return true; }
      return false;
    },
    // An arrow starts from the cover Enter would take. In a song there is only the way back.
    light: () => (lit() ? null : first()),
    enter, back, leave,
  };
};
