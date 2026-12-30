/**
 * "Sangstjerner": the real record plays on the speaker, the song's tones stand on the screen a line at
 * a time, and the voice paints them (owner, 2026-12-30: "with lyrics, pitch bar mechanics etc from
 * singstar"). The idea is SingStar's; all that is drawn and written here is our own. One game for both
 * kiosks: his studio opens it from the games, her Synge from its door (veggen/synge.ts).
 *
 *   covers ─► a song, line by line ─► stars, and the next song stands first
 *
 *   the server   the songs and their tones (src/server/sang.ts), and where the record is
 *   SongClock    the record's place between two answers. A song may come late, or not at all
 *   Voice        the microphone out on the speaker, all through the song; how loud, how high. RoomLevel
 *                keeps the record from coming out again, HowlGuard turns a howl down
 *   Take, Late   what was hit, and how late the voice comes (rules.ts); Bars draws it (bars.ts)
 *
 * Nothing that is sung is recorded, and nothing of it leaves the page. The page remembers the most
 * stars of each song, and how late the voice was.
 *
 * Space pauses the record. Enter jumps over a long rest, and claps otherwise. ‹ and Esc go back at once,
 * a song to the covers, and the record plays on, as it does everywhere else. N is her Lett and Vanlig.
 */
import "../games.css";
import "./sang.css";
import type { StudioEvent } from "../../midi.ts";
import type { GameDef } from "../games.ts";
import { SongClock } from "../../../veggen/syngeLogic.ts";
import { LETT, VANLIG } from "../../../veggen/tonerLogic.ts";
import type { Figure } from "../../../veggen/tonerFigur.ts";
import { HowlGuard } from "../../guard.ts";
import { RoomLevel } from "../../roomLevel.ts";
import { recordFeed } from "../../openMic.ts";
import { loadImg } from "../deck.ts";
import { homeButton, onTap, takeoverLayer, TO_GAMES } from "../layer.ts";
import { gameColours } from "../colours.ts";
import { bindSound, cheer, crowdClap, ctx, paletteFrom, whoo } from "../sound.ts";
import { hzToMidi } from "../voicefx.ts";
import { MAKEUP_BACK, Voice } from "../voice.ts";
import { html, still } from "../learn/stage.ts";
import { Bars } from "./bars.ts";
import { LATE_S, Late, MUTE_S, NEAR_HIS, OUT_S, Take, nextOf, noteAt, placeAt, ros, sagt, starFill, starsOf, type Line } from "./rules.ts";

interface Song { id: string; title: string; artist: string; cover: string | null }
interface Now { playing: boolean; elapsed: number; id: string | null }

export const SANG_ICON = `<rect x="5" y="40" width="17" height="9" rx="4.5" fill="var(--k2)"/><rect x="25" y="28" width="15" height="9" rx="4.5" fill="var(--k2)"/><rect x="43" y="46" width="16" height="9" rx="4.5" fill="var(--k3)"/><path d="m46 4 4.6 9.6 10.4 1.4-7.6 7.3 1.9 10.5L46 27.7l-9.3 5.1 1.9-10.5L31 15l10.4-1.4z" fill="var(--k1)"/>`;
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const MIC = `<rect x="8" y="2" width="8" height="12.5" rx="4" fill="currentColor"/><path d="M4.8 11a7.2 7.2 0 0 0 14.4 0M12 18.2V22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`;
const AGAIN = svg(`<path d="M19 12a7 7 0 1 1-2.2-5.1" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M19.5 2.5v6h-6z" fill="currentColor"/>`);
const ON = svg(`<path d="M3 5v14l8.5-7zM12 5v14l8.5-7z" fill="currentColor"/>`);
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 1.6 3.2 6.6 7.2 1-5.2 5.1 1.3 7.2L12 18l-6.5 3.5 1.3-7.2L1.600 9.200l7.2-1z"/></svg>`;

const TICK_MS = 30, ASK_MS = 1000, ASK_FAST_MS = 350;
/** An answer from before a press says where the last song was. */
const OLD_MS = 1200;
/** The song never came (no speaker, no Music Assistant): back to the covers, and nothing is said. */
const NEVER_MS = 20_000;
/** The words light up this much before they are sung: the eye is ahead of the voice. */
const LEAD_S = 0.08;
/** The room is remembered for 20 s and the record for a minute, in half seconds (as in Synge): somebody who sings all the way is not the room. */
const ROOM_PARTS = 40, ROOM_RATIOS = 120;
const BEST_KEY = "sang.stjerner", LATE_KEY = "sang.sent", LEVEL_KEY = "sang.vanlig";

async function call<T>(path: string, post?: object, ms = 6000): Promise<T | null> {
  try {
    const r = await fetch(path, { signal: AbortSignal.timeout(ms), ...(post ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(post) } : {}) }), j = await r.json();
    return r.ok ? j as T : null;
  } catch { return null; }
}
const kept = <T>(k: string, or: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") as T ?? or; } catch { return or; } };
const keep = (k: string, v: unknown): void => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* this visit only */ } };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export const startSang: GameDef["start"] = async (d, from, cancelled) => {
  bindSound(d.ctx, d.out);
  const songs = (await call<{ songs: Song[] }>("/api/sang"))?.songs ?? [];
  if (cancelled()) return null;
  if (!songs.length) throw new Error("no prepared songs on this shelf");
  const covers = await Promise.all(songs.map((s) => (s.cover ? loadImg(s.cover) : null)));
  if (cancelled()) return null;
  const best = kept<Record<string, number>>(BEST_KEY, {}), lates = kept<Record<string, number>>(LATE_KEY, {});
  let hard = d.reads ? kept(LEVEL_KEY, false) : false;
  const near = () => (d.reads ? (hard ? VANLIG : LETT) : NEAR_HIS);

  const { layer, scene } = takeoverLayer(from, covers[0]);
  layer.dataset.game = "sang";
  const stars = (n: number) => `<span class="has" aria-hidden="true">${STAR.repeat(5).replace(/<svg/g, () => (n-- > 0 ? "<svg data-on" : "<svg"))}</span>`;
  const tile = (i: number, o: { first?: boolean; key?: string; small?: boolean; badge?: string; best?: boolean } = {}): string => {
    const s = songs[i];
    return `<button type="button" class="song${o.small ? " small" : ""}" data-song="${i}" data-nav="sang-${i}-${!!o.small}" aria-label="${esc(s.title)}, ${esc(s.artist)}"${o.first ? " data-first" : ""}>`
      + `<span class="pic">${s.cover ? `<img src="${s.cover}" alt="">` : svg(MIC)}${o.badge ? `<span class="badge">${o.badge}</span>` : ""}${o.key ? `<kbd aria-hidden="true">${o.key}</kbd>` : ""}</span><b>${esc(s.title)}</b>${o.best ? stars(best[s.id] ?? 0) : ""}</button>`;
  };
  const el = html(`<div class="stage sang"><div class="light"><i></i><i></i></div>
    <header hidden><img alt=""><p><b></b><span></span></p>${d.reads ? `<button type="button" class="hold" aria-label="Pause">${svg(`<path d="M6 4h4.500v16H6zM13.500 4H18v16h-4.500z" fill="currentColor"/>`)}${svg(`<path d="M7 3.500v17L20.500 12z" fill="currentColor"/>`)}</button>` : ""}<div class="stars">${STAR.repeat(5)}</div></header>
    <canvas hidden aria-hidden="true"></canvas><p class="ros" aria-live="polite"></p>
    <div class="words" hidden><p class="now"></p><p class="next"></p></div>
    <button type="button" class="skip" hidden aria-label="Hopp til sangen">${ON}</button>
    <div class="mute" hidden role="status">${svg(`${MIC}<path d="M3 3 21 21" stroke="#ff8d7a" stroke-width="3" stroke-linecap="round"/>`)}${d.reads ? "<p>Mikrofonen er skrudd av. Trykk på knappen på den.</p>" : ""}</div>
    ${d.reads ? `<button type="button" class="level"></button>` : ""}
    <div class="shelf pick"></div><div class="shelf end" hidden></div></div>`);
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => el.querySelector<T>(q)!;
  const pick = $(".pick"), end = $(".end"), head = $("header"), canvas = $<HTMLCanvasElement>("canvas"), wordsEl = $(".words"), nowEl = $(".words .now"), nextEl = $(".words .next"), skipEl = $(".skip"), muteEl = $(".mute"), rosEl = $(".ros");
  scene.append(el);
  if (!d.ownWay) scene.append(homeButton(() => { if (!back()) leave(); }));
  (d.root ?? document.body).append(layer);
  const press = (box: HTMLElement) => box.querySelectorAll<HTMLElement>("[data-song]").forEach((b) => onTap(b, () => begin(Number(b.dataset.song))));
  onTap(skipEl, skip);
  const holdEl = el.querySelector<HTMLElement>(".hold");
  if (holdEl) onTap(holdEl, () => { if (seen) space(); });

  const levelEl = el.querySelector<HTMLElement>(".level");
  const paintLevel = () => { if (levelEl) levelEl.innerHTML = `<span${hard ? "" : " data-on"}>Lett</span><span${hard ? " data-on" : ""}>Vanlig</span><kbd>N</kbd>`; };
  function setLevel(): void { if (!d.reads) return; hard = !hard; keep(LEVEL_KEY, hard); paintLevel(); if (take) take.near = near(); }
  if (levelEl) { paintLevel(); onTap(levelEl, setLevel); }

  const calm = still(), bars = new Bars(canvas, calm);
  /** The cover's three colours, or the theme's own. */
  const wear = (i: number) => {
    const img = covers[i];
    let pal: string[] = [];
    try { if (img) pal = paletteFrom(img); } catch { /* a cover the canvas may not read */ }
    gameColours(pal).forEach((c, k) => layer.style.setProperty(`--c${k + 1}`, c ?? `var(--k${k + 1})`));
    const probe = document.createElement("i");
    scene.append(probe);
    const say = (c: string) => { probe.style.color = c; return getComputedStyle(probe).color; };
    bars.dress(say("var(--c1)"), say("oklch(from var(--c1) 0.36 0.07 h)"));
    probe.remove();
  };

  let place: "songs" | "song" | "end" = "songs", me = 0, done = false;
  let lines: readonly Line[] = [], take: Take | null = null, late = new Late(), clock = new SongClock();
  let began = 0, seen = false, gone = 0, deaf = 0, turn = 0, had = 0, judged = 0;

  // ── a song ──
  async function begin(i: number): Promise<void> {
    if (done) return;
    void ctx.resume();
    const mine = ++turn, s = songs[i];
    place = "song"; me = i; lines = []; take = null; clock = new SongClock(); late = new Late(lates[s.id] ?? LATE_S);
    began = performance.now(); seen = false; gone = 0; deaf = began + OLD_MS; had = 0; judged = 0; shown = ""; silentS = 0;
    // Emptied too: the light may be on a cover, and must not stay there.
    pick.hidden = end.hidden = true; pick.innerHTML = end.innerHTML = ""; skipEl.hidden = muteEl.hidden = wordsEl.hidden = true; rosEl.textContent = "";
    head.hidden = canvas.hidden = false;
    if (levelEl) levelEl.hidden = true;
    head.querySelector("img")!.src = s.cover ?? ""; head.querySelector("img")!.hidden = !s.cover;
    head.querySelector("b")!.textContent = s.title; head.querySelector("p span")!.textContent = s.artist;
    paused(false); wear(i); bars.fit(); bars.clear(); paintStars(0);
    silenced = false;
    const played = call<{ ok: boolean }>("/api/sang/play", { id: s.id }, 20_000), got = await call<{ lines: Line[] }>(`/api/sang/song?id=${encodeURIComponent(s.id)}`);
    if (done || mine !== turn) return;
    if (!got?.lines.length) { toSongs(); return; }
    lines = got.lines; take = new Take(lines, near());
    ask(ASK_FAST_MS); look();
    if (!(await played)?.ok && !done && mine === turn && !seen) toSongs();
  }
  function toSongs(): void {
    turn++; clearTimeout(asking);
    place = "songs"; take = null; end.innerHTML = "";
    end.hidden = head.hidden = canvas.hidden = wordsEl.hidden = skipEl.hidden = muteEl.hidden = true; rosEl.textContent = "";
    pick.innerHTML = songs.map((_, i) => tile(i, { first: i === me, key: i < 9 ? String(i + 1) : "", best: true })).join("");
    press(pick);
    pick.hidden = false;
    if (levelEl) levelEl.hidden = false;
    paused(false); wear(me);
    if (d.ownWay) pick.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
  }
  function finish(): void {
    if (place !== "song" || !take) return;
    const score = take.score, n = starsOf(score), s = songs[me];
    place = "end"; clearTimeout(asking);
    void call("/api/speaker/pause", {});
    if (n > (best[s.id] ?? 0)) { best[s.id] = n; keep(BEST_KEY, best); }
    canvas.hidden = wordsEl.hidden = skipEl.hidden = muteEl.hidden = true; head.hidden = true; rosEl.textContent = "";
    paused(false);
    cheer(ctx.currentTime, 2 + n * 0.5, 0.45 + n * 0.08);
    const next = nextOf(me, songs.length), said = sagt(score);
    // The next song first and largest; then this one again, and all of them.
    end.innerHTML = `<div class="got" data-n="${n}" role="img" aria-label="${n} av 5 stjerner">${STAR.repeat(5)}</div>`
      + (d.reads ? `<div class="said"><h1>${said.head}</h1><p>${said.more}</p></div>` : "")
      + `<div class="ways">${tile(next, { first: true, badge: svg(MIC) })}${next === me ? "" : tile(me, { small: true, badge: AGAIN })}<button type="button" class="all" aria-label="Alle sangene">${TO_GAMES}${d.reads ? "<b>Alle sangene</b>" : ""}</button></div>`;
    end.querySelectorAll(".got svg").forEach((x, k) => { if (k < n) { x.setAttribute("data-on", ""); if (!calm) (x as SVGElement).style.animationDelay = `${0.25 + k * 0.32}s`; } });
    if (!calm) for (let k = 0; k < n; k++) whoo(ctx.currentTime + 0.25 + k * 0.32, 0.35);
    press(end);
    onTap(end.querySelector<HTMLElement>(".all")!, toSongs);
    end.hidden = false;
    if (d.ownWay) end.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
  }

  const paused = (on: boolean) => layer.toggleAttribute("data-paused", on);
  function space(): void {
    const now = Date.now(), at = clock.at(now), on = clock.playing;
    clock.hear(at, now, !on);
    deaf = performance.now() + OLD_MS;
    void call(on ? "/api/speaker/pause" : "/api/speaker/resume", {});
    paused(on);
    look();
  }
  let skipping = false;
  function skip(): void {
    if (skipping || place !== "song" || !clock.playing || !placeAt(lines, clock.at(Date.now())).long) return;
    const mine = turn;
    skipping = true; skipEl.hidden = true;
    void call<{ ok: boolean; to?: number }>("/api/sang/skip", {}).then((r) => {
      skipping = false;
      if (mine !== turn || !r?.ok || r.to === undefined) return;
      deaf = performance.now() + OLD_MS;
      clock.hear(r.to, Date.now(), true);
    });
  }

  let asking = 0;
  function ask(ms: number): void { clearTimeout(asking); asking = window.setTimeout(() => void where(), ms); }
  async function where(): Promise<void> {
    if (done || place !== "song") return;
    const sent = Date.now(), at = performance.now(), mine = turn, r = await call<{ now: Now | null }>("/api/sang/now", undefined, 4000);
    if (done || place !== "song" || mine !== turn) return;
    const here = performance.now(), n = r?.now ?? null;
    ask(clock.playing ? ASK_MS : ASK_FAST_MS);
    if (!r || at < deaf) return;
    if (n?.id === songs[me].id) {
      // The same song from before the press, not started again yet.
      if (!seen && n.elapsed > (here - began) / 1000 + 5) return;
      const news = !seen || clock.playing !== n.playing;
      seen = true; gone = 0;
      clock.hear(n.elapsed, (sent + Date.now()) / 2, n.playing);
      paused(!n.playing);
      if (news) look();
    } else if (seen) { if (++gone > 2) { if (take && take.score > 0) finish(); else toSongs(); } }
    else if (here - began > NEVER_MS) toSongs();
  }

  // ── the voice ──
  /** `silenced`: it howled again and again, so not on the speaker in this song. The bars hear it all the same. */
  let out: { v: Voice; guard: HowlGuard; level: GainNode } | null = null, silenced = false, silentS = 0;
  const feed = recordFeed(), room = new RoomLevel(ROOM_PARTS, ROOM_RATIOS);
  void d.mic().then(async (stream) => {
    if (done) { for (const t of stream.getTracks()) t.stop(); return; }
    const guard = new HowlGuard(ctx), level = ctx.createGain();
    level.gain.value = d.voiceLevel?.() ?? 1;
    guard.node.connect(level).connect(d.out);
    try {
      const v = await Voice.open(stream, { dest: guard.node, beat: () => 0.5, after: MAKEUP_BACK, gate: (rms) => room.hear(rms, TICK_MS / 1000, feed.level(), clock.playing) });
      out = { v, guard, level };
      if (done) quiet();
    } catch (e) {
      guard.close(); level.disconnect(); for (const t of stream.getTracks()) t.stop();
      console.info(`[sang] no voice: ${(e as Error).message}`);
    }
  }).catch((e) => console.info(`[sang] no microphone: ${(e as Error).message}`));
  function quiet(): void {
    const o = out;
    out = null;
    o?.v.close();
    if (o) setTimeout(() => { o.guard.close(); o.level.disconnect(); }, 400);
  }

  const fig: Figure = { loud: 0, mouth: 0, sings: false, offS: 0, dir: 0 };
  let off = 0, heardAt = performance.now(), loud = -1;
  const listen = setInterval(() => {
    const now = performance.now(), dt = Math.min(0.2, (now - heardAt) / 1000);
    heardAt = now;
    if (out) {
      if (out.guard.tick(out.v, dt) === "off") silenced = true;
      out.level.gain.setTargetAtTime(silenced ? 0 : d.voiceLevel?.() ?? 1, ctx.currentTime, 0.05);
    }
    const volume = d.speaker?.level() ?? 0;
    if (volume !== loud) { loud = volume; room.forget(); }
    if (done || place !== "song" || !take || !seen || !clock.playing) { fig.sings = false; return; }
    const e = clock.at(Date.now()), v = out?.v, sings = !!v?.open, midi = sings && v!.hz ? hzToMidi(v!.hz) : null, t = e - late.value;
    silentS = v && v.rms < 1e-5 ? silentS + dt : 0;
    if (muteEl.hidden === silentS >= MUTE_S) muteEl.hidden = silentS < MUTE_S;
    if (sings) d.sang?.();
    late.hear(e, midi);
    const l = placeAt(lines, t), was = l.i >= 0 ? noteAt(lines[l.i], t) : -1, lit = was >= 0 && take.lit(l.i, was), said = take.hear(t, dt, midi, sings);
    if (was >= 0 && !lit && take.lit(l.i, was)) bars.burst(lines[l.i].notes[was].gold, Math.max(120, Bars.x(lines[l.i], e)));
    fig.sings = sings; fig.loud = sings ? Math.min(1, v!.rms * 4) : 0;
    off = said ?? 0;
    fig.offS = said ? fig.offS + dt : 0; if (said) fig.dir = said < 0 ? 1 : -1;
    for (const upTo = l.i < 0 ? lines.length : l.i; judged < upTo; judged++) over(judged);
    if (l.i < 0) {
      const last = lines[lines.length - 1].notes, n = last[last.length - 1];
      if (e > n.t + n.d + OUT_S) finish();
    }
  }, TICK_MS);
  /** A line is over: the stars, a word when it went well, and what it said of the delay. */
  function over(i: number): void {
    const n = take!.stars, part = take!.line(i), word = ros(part, i);
    lates[songs[me].id] = Math.round(late.learn(lines) * 1000) / 1000; keep(LATE_KEY, lates);
    paintStars(take!.score);
    if (n > had) { had = n; whoo(ctx.currentTime + 0.02, 0.4); const s = head.querySelectorAll(".stars svg")[n - 1]; if (!calm) s?.animate([{ transform: "scale(1)" }, { transform: "scale(1.7)", offset: 0.3 }, { transform: "scale(1)" }], { duration: 700, easing: "cubic-bezier(.16,1,.3,1)" }); }
    if (!word || !d.reads) return;
    rosEl.textContent = word;
    rosEl.getAnimations().forEach((a) => a.cancel());
    rosEl.animate(calm ? [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }] : [{ opacity: 0, transform: "translateY(20px) scale(.88)" }, { opacity: 1, transform: "none", offset: 0.16 }, { opacity: 1, transform: "none", offset: 0.76 }, { opacity: 0, transform: "translateY(-12px)" }], { duration: 1400, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" });
  }
  function paintStars(score: number): void {
    head.querySelectorAll<SVGElement>(".stars svg").forEach((s, k) => { const f = starFill(score, k); s.style.setProperty("--f", `${Math.round(f * 100)}%`); s.toggleAttribute("data-on", f >= 1); });
  }

  // ── the picture ──
  let raf = 0, drawn = 0, rest = 0, shown = "";
  /** Draw from now, until the picture has come to rest. */
  function look(): void { rest = 0; if (!raf && !done) { drawn = performance.now(); raf = requestAnimationFrame(frame); } }
  function words(i: number, e: number): void {
    const l = lines[i], at = `${i}|${l ? noteAt(l, e + LEAD_S) : ""}`;
    if (at === shown) return;
    if (!shown.startsWith(`${i}|`)) {
      wordsEl.hidden = !l;
      if (l) {
        // A held tone has no word of its own: the one before it goes on.
        nowEl.innerHTML = l.notes.map((n, k) => (n.text.trim() ? `<span data-k="${k}"${n.gold ? " data-gold" : ""}>${esc(n.text)}</span>` : n.text ? " " : "")).join("");
        nowEl.toggleAttribute("data-long", l.text.length > 34);
        nextEl.textContent = lines[i + 1]?.text ?? "";
      }
    }
    shown = at;
    if (!l) return;
    const k = noteAt(l, e + LEAD_S), all = Array.from(nowEl.querySelectorAll<HTMLElement>("[data-k]")), on = all.findLast((x) => Number(x.dataset.k) <= k);
    for (const x of all) { x.toggleAttribute("data-now", x === on); x.toggleAttribute("data-sung", Number(x.dataset.k) <= k); }
  }
  function frame(t: number): void {
    raf = 0;
    if (done || place !== "song" || !take) return;
    const dt = Math.max(0, Math.min(0.1, (t - drawn) / 1000)), runs = clock.playing && seen;
    drawn = t;
    const e = seen ? clock.at(Date.now()) : 0, l = placeAt(lines, e);
    fig.mouth += ((fig.sings ? 0.35 + fig.loud * 0.65 : 0) - fig.mouth) * (1 - Math.exp(-dt * 22));
    if (seen) words(l.i, e);
    const jump = runs && l.long && !skipping;
    if (skipEl.hidden === jump) skipEl.hidden = !jump;
    bars.draw({ line: seen ? lines[l.i] ?? null : null, i: l.i, e, take, voice: fig, off, count: l.count, here: !!out, words: !!d.reads }, dt);
    rest = runs ? 0 : rest + dt;
    // Standing still, nothing is drawn: a pause, a song on its way.
    if (rest < 0.9) raf = requestAnimationFrame(frame);
  }
  const fit = () => { if (!canvas.hidden) { bars.fit(); look(); } };
  addEventListener("resize", fit);

  toSongs();
  requestAnimationFrame(() => requestAnimationFrame(() => layer.setAttribute("data-open", "")));

  const lit = () => layer.querySelector<HTMLElement>("[data-lit]:not(.home), .shelf button:focus");
  const first = () => (place === "songs" ? pick : place === "end" ? end : null)?.querySelector<HTMLElement>("[data-first]") ?? null;

  function back(): boolean {
    if (done || place === "songs") return false;
    toSongs();
    return true;
  }
  function leave(): void {
    if (done) return;
    done = true; turn++;
    clearInterval(listen); clearTimeout(asking); cancelAnimationFrame(raf);
    removeEventListener("resize", fit);
    quiet(); feed.close();
    layer.removeAttribute("data-open");
    setTimeout(() => layer.remove(), calm ? 0 : 450);
    d.ended();
  }
  /** A pad, a key, Enter: the crowd claps along. It is worth nothing: the stars are for singing. */
  function clap(v: number): void {
    if (done || place !== "song" || !clock.playing) return;
    void ctx.resume();
    crowdClap(ctx.currentTime, 0.4 + v * 0.4);
  }
  function enter(): boolean {
    if (done || layer.querySelector(".home[data-lit]")) return false;
    if (place === "song") { if (!skipEl.hidden) skip(); else clap(0.8); return true; }
    (lit() ?? first())?.click();
    return true;
  }

  return {
    input(e: StudioEvent): boolean {
      if (done) return false;
      if (e.kind === "pad") { if (place === "songs") { if (songs[e.index]) void begin(e.index); } else clap(e.velocity); return true; }
      if (e.kind === "key") { if (e.on) clap(e.velocity); return true; }
      // ▶ is go: the lit cover, or the record on and off.
      if (e.kind === "button") { if (e.index === 2) { if (place === "song") { if (seen) space(); } else enter(); } return true; }
      return false;
    },
    key(k) {
      if (done) return false;
      if (k === " ") { if (place === "song") { if (seen) space(); } else enter(); return true; }
      if (k === "n" && d.reads) { setLevel(); return true; }
      if (/^[1-9]$/.test(k)) { if (place === "songs" && songs[Number(k) - 1]) void begin(Number(k) - 1); return true; }
      return false;
    },
    // An arrow starts from the cover Enter would take. In a song there is only the way back.
    light: () => (lit() ? null : first()),
    enter, back, leave,
  };
};
