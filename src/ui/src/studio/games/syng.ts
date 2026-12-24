/**
 * Stemmer: his voice room (it was "Syng med", karaoke; the id is still "syng"). A mode in the
 * studio's chooser (games.ts), the parent's to switch on, offered only while the studio's
 * microphone is plugged in.
 *
 *   SAY SOMETHING. THEN HIT A CREATURE, AND IT SAYS IT.
 *
 * That is all of it (karaoke review, 2026-12-24: trying the voices was as much fun as the singing,
 * and every press was silent). The last thing he said (phrase.ts) is said again by whichever
 * creature he hits, and from then on he sounds like it too, live, as before. Ten creatures, and
 * six things to do with a sentence: backwards, slow, fast, a hiccup, his own voice, everyone
 * (tricks.ts). With nothing said yet they babble, so no pad is ever silent.
 *
 *   A singer dressed as the voice he has: its mouth opens as wide as the voice is loud, and the
 *   voice pours out of it as a ribbon, high when it is high, thick when it is loud. It leans in,
 *   a hand to its ear, while it waits for him, and his pads glow once when it has got something.
 *
 * NO MUSIC until ▶: his record's own loop, or the demo beat; ▶ or Space again and it stops. In a
 * quiet room he is heard at a whisper. Singing along to a whole record is the microphone's job now,
 * on any screen (openMic.ts).
 *
 * His live voice goes out through the speaker, through the howl guard (guard.ts), into the studio's
 * limiter, ceiling and volume (engine.gameIn). While a creature speaks the microphone is shut.
 *
 * NOTHING HE SAYS IS KEPT (owner, 2026-12-24). It used to record by itself, and up to 30 s of him
 * went to the server without anyone asking for it. The last sentence lives in memory until the next
 * one or until he leaves. The shelf still holds the songs kept before that (keep.ts, store kind
 * 'syng'), for him to play; the parent can delete them in /admin.
 *
 *   pads 1-10, 1-9 and 0   a creature      N, knob 8   the next, or any       knob 1  tiny to huge
 *   ▶ and Space            music on, off   ■           quiet                  ‹, Esc  back, at once
 */
import "./games.css";
import { BACK, TO_GAMES, onTap } from "./layer.ts";
import "./syng.css";
import "./costumes.css";
import type { StudioEvent } from "../midi.ts";
import { GameDeck, loadImg } from "./deck.ts";
import { padBoard } from "./board.ts";
import { gameColours } from "./colours.ts";
import { HowlGuard } from "../guard.ts";
import { CREATURES, EVERYONE, TRICK_FACE, nextCreature, onPad, padOfDigit, padOfVoice, sizeRate, type Trick } from "./tricks.ts";
import type { Running, TakeoverDeps } from "./games.ts";
import { barSwitch, keyPad } from "./record.ts";
import { bindSound, ctx, duck, master, paletteFrom, startRecord, stopRecord, swapRecordAt } from "./sound.ts";
import { DISC, ICONS, SINGER } from "./syngart.ts";
import { MAKEUP_BACK, Voice, type Say } from "./voice.ts";
import { listSongs, songBuffer, type SongMeta } from "../keep.ts";
import { SHELF_MAX, isEffect, pitchHeight, type EffectId } from "./voicefx.ts";

const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** How long with no voice and no touch before a picture glows at him. */
const IDLE_MS = 20_000;

// ── the shelf: his songs, newest first, kept on the server ──────────

/**
 * One song on the shelf. `id` is the server's once kept (null: not kept, this page only);
 * `buffer` is null until it is first tapped (a song listed by the server).
 */
interface Take { id: string | null; buffer: AudioBuffer | null; cover: string | null; effect: EffectId }
const takes: Take[] = [];
/** The context the buffers were made on: the studio turned off and on fetches them again. */
let takesCtx: BaseAudioContext | null = null;

/** A cover worth keeping with a song: the server's own image proxy path, short, nothing to escape (it goes into the sleeve's HTML). */
const keepCover = (c: string | null): string | null => (c && c.length <= 500 && /^\/[\w\-./?=&%:+]*$/.test(c) ? c : null);

/** The shelf from the server's list, newest first: buffers already here are kept, songs not kept stay on top. */
function mergeShelf(list: readonly SongMeta[]): void {
  const have = new Map(takes.filter((t) => t.id).map((t) => [t.id!, t]));
  const local = takes.filter((t) => !t.id);
  const kept = list.map((m): Take => have.get(m.id) ?? {
    id: m.id, buffer: null,
    cover: typeof m.meta.cover === "string" ? keepCover(m.meta.cover) : null,
    effect: isEffect(m.meta.effect) ? m.meta.effect : "plain",
  });
  takes.splice(0, takes.length, ...[...local, ...kept].slice(0, SHELF_MAX));
}

/** Start Syng med over the whole screen, opening out of `from`; null if `cancelled()` first. */
export async function startSyng(d: TakeoverDeps, from: DOMRect | null | undefined, cancelled: () => boolean): Promise<Running | null> {
  bindSound(d.ctx, d.out);
  if (takesCtx !== d.ctx) { for (const t of takes) t.buffer = null; takes.splice(0, takes.length, ...takes.filter((t) => t.id)); takesCtx = d.ctx; }
  const img = d.record.cover ? await loadImg(d.record.cover) : null;
  if (cancelled()) return null;
  const cover = img ? d.record.cover : null;

  // ── the screen ──
  const root = d.root ?? document.body;
  const layer = html(`<div class="takeover syng"><div class="scene">
    <div class="sky"></div>
    <svg class="sg-cave" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h1000v40c-30 0-30 70-50 70s-10-60-40-60-20 110-50 110-20-90-60-90-20 50-50 50-30-80-60-80-20 130-50 130-30-110-60-110-10 50-40 50-30-60-60-60-30 100-60 100-20-80-50-80-30 60-60 60-30-90-60-90-20 70-50 70-20-50-50-50-30 90-60 90-10-60-40-60L0 60z"/></svg>
    <svg class="sg-lights" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true"><polygon points="60,0 120,0 560,600 380,600"/><polygon points="880,0 940,0 640,600 460,600"/><polygon points="470,0 530,0 600,600 420,600"/></svg>
    <div class="sg-dark"></div>
    <canvas class="sg-ribbon"></canvas>
    <div class="sg-room">
      <div class="sg-record">${DISC}</div>
      <div class="sg-ghost g1">${SINGER}</div><div class="sg-ghost g2">${SINGER}</div>
      <div class="sg-singer">${SINGER}</div>
      <div class="sg-hark" aria-hidden="true"><i></i><i></i><i></i></div>
    </div>
    <div class="sg-shelf"></div>
    <button type="button" class="home" aria-label="Tilbake til spillene">${BACK}${TO_GAMES}</button>
  </div></div>`);
  const scene = layer.querySelector<HTMLElement>(".scene")!;
  if (from) {
    scene.style.setProperty("--from-t", `${from.top}px`); scene.style.setProperty("--from-l", `${from.left}px`);
    scene.style.setProperty("--from-r", `${innerWidth - from.right}px`); scene.style.setProperty("--from-b", `${innerHeight - from.bottom}px`);
  }
  if (img) {
    let pal: string[] = [];
    try { pal = paletteFrom(img); } catch { /* a cover the canvas may not read: the theme's colours */ }
    gameColours(pal).forEach((c, i) => layer.style.setProperty(`--c${i + 1}`, c ?? `var(--k${i + 1})`));
    const sky = img.cloneNode() as HTMLImageElement;
    sky.alt = "";
    layer.querySelector(".sky")!.append(sky);
  }
  root.append(layer);

  const canvas = layer.querySelector<HTMLCanvasElement>(".sg-ribbon")!, g = canvas.getContext("2d")!;
  const singer = layer.querySelector<HTMLElement>(".sg-singer")!;
  const ghosts = Array.from(layer.querySelectorAll<HTMLElement>(".sg-ghost"));
  const record = layer.querySelector<HTMLElement>(".sg-record")!;
  const shelf = layer.querySelector<HTMLElement>(".sg-shelf")!;
  const home = layer.querySelector<HTMLElement>(".home")!;

  // ── the music, only when he asks for it ──
  let deck: GameDeck | null = null, music = 0, t0 = Infinity, bpm = 100;
  const beat = () => 60 / bpm;
  const stopMusic = () => {
    music++;
    if (!deck) return;
    stopRecord();
    deck.stop();   // the record is his speaker's again; it waits there while the microphone is open
    deck = null; t0 = Infinity; bpm = 100;
    layer.removeAttribute("data-music");
  };
  const startMusic = async () => {
    const mine = ++music, dk = await GameDeck.open(d.record, d.hold);
    if (done || mine !== music) { dk.stop(); return; }
    deck = dk; t0 = startRecord(dk.song); bpm = dk.song.bpm;
    layer.setAttribute("data-music", "");
    // His record's own sound arrived: it takes over at the next bar line, the beat running on.
    dk.onchange = (song) => {
      if (done || deck !== dk) return;
      const sw = barSwitch(t0, bpm, ctx.currentTime, song.bpm, 0.3), at = swapRecordAt(song, sw.at);
      setTimeout(() => { if (!done && deck === dk) { t0 = at; bpm = song.bpm; } }, Math.max(0, (at - ctx.currentTime) * 1000));
    };
  };
  const toggleMusic = () => { if (layer.hasAttribute("data-music")) stopMusic(); else void startMusic(); };

  // ── his voice, and theirs ──
  let voice: Voice | null = null, done = false, fx: EffectId = CREATURES[0], size = 1;
  let lastTouch = performance.now(), nudges = 0, raf = 0;
  const guard = new HowlGuard(ctx);
  guard.node.connect(master);
  const guardTimer = setInterval(() => { if (voice) guard.tick(voice, 0.03); }, 30);
  void (async () => {
    let stream: MediaStream | null = null;
    try {
      stream = await d.mic();
      // The microphone is slow to come: he may have left already.
      if (done) { for (const t of stream.getTracks()) t.stop(); return; }
      voice = await Voice.open(stream, { dest: guard.node, beat, after: MAKEUP_BACK, phrase: got });
      if (done) { voice.close(); voice = null; return; }
      voice.setEffect(fx);
      singer.setAttribute("data-ear", "");
    } catch (err) {
      // A microphone that opened for a voice that did not is let go: its light goes out.
      if (!voice) stream?.getTracks().forEach((t) => t.stop());
      console.info(`[studio] voices: no microphone (${(err as Error).message}); the pads still dress the singer up`);
    }
  })();

  const pad = (i: number): { tone: 1 | 2 | 3 | 4; face: string } => {
    const p = onPad(i)!;
    if ("trick" in p) return { tone: 4, face: TRICK_FACE[p.trick] };
    return p.voice === "plain" ? { tone: 4, face: TRICK_FACE.own } : { tone: ((i + (i >> 2)) % 3) + 1 as 1 | 2 | 3, face: ICONS[p.voice] };
  };
  const board = padBoard({ pad, first: 0 }, (i, v) => press(i, v));
  scene.append(board.el);

  /** A new sentence: the creatures' pads glow once, one after another, for "now hit one of us". */
  function got(): void {
    if (done) return;
    lastTouch = performance.now(); nudges = 0;
    singer.removeAttribute("data-pop"); void singer.offsetWidth; singer.setAttribute("data-pop", "");
    if (!still()) CREATURES.forEach((_, i) => { setTimeout(() => board.call(i, true), i * 45); setTimeout(() => board.call(i, false), i * 45 + 260); });
  }
  const dress = (id: EffectId) => {
    if (fx !== id) voice?.setEffect(id);
    fx = id;
    layer.dataset.fx = id;
    board.pick(padOfVoice(id));
    singer.removeAttribute("data-pop"); void singer.offsetWidth; singer.setAttribute("data-pop", "");
  };
  /** It says it, and the music makes room. Returns how long it takes. */
  const say = (id: EffectId, how: Say = {}): number => {
    const secs = voice?.say(id, { ...how, rate: (how.rate ?? 1) * size }) ?? 0;
    if (deck && secs) { duck(0.35, 0.05); setTimeout(() => { if (!done && !voice?.saying) duck(1, 0.4); }, secs * 1000 + 60); }
    return secs;
  };
  /** Everyone, one after the other, until he hits something else. */
  let turn = 0;
  const everyone = (loud: number) => {
    const mine = ++turn, next = (k: number) => {
      if (done || mine !== turn || k >= EVERYONE.length) return;
      dress(EVERYONE[k]);
      setTimeout(() => next(k + 1), say(EVERYONE[k], { loud }) * 1000 + 80);
    };
    next(0);
  };
  const TRICK: Record<Exclude<Trick, "own" | "all">, Say> = { back: { back: true }, slow: { rate: 0.55 }, fast: { rate: 1.75 }, hick: { only: 0.2 } };
  function press(i: number, loud = 0.85): void {
    const p = onPad(i);
    if (!p || done) return;
    void ctx.resume();
    stopShelf();
    lastTouch = performance.now(); nudges = 0;
    board.light(i, 1); setTimeout(() => board.light(i, 0), 160);
    if ("trick" in p) {
      if (p.trick === "all") everyone(loud);
      else if (p.trick !== "own") { turn++; say(fx, { ...TRICK[p.trick], loud }); }
      return;
    }
    turn++;
    dress(p.voice);
    say(p.voice, { loud });
  }
  home.addEventListener("click", () => leave());

  // ── the shelf ──
  let playing: { src: AudioBufferSourceNode; take: Take } | null = null;
  const renderShelf = () => {
    shelf.replaceChildren(...takes.map((t, k) => {
      const badge = t.effect !== "plain" ? `<svg class="sg-badge" viewBox="0 0 64 64" aria-hidden="true">${ICONS[t.effect]}</svg>` : "";
      const art = t.cover ? `<img src="${t.cover}" alt="">` : `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="var(--c1)"/></svg>`;
      const b = html(`<button type="button" class="sg-sleeve" aria-label="Sang ${k + 1}"><i class="sg-disc"></i><span class="sg-art">${art}</span>${badge}</button>`);
      if (playing?.take === t) b.setAttribute("data-play", "");
      onTap(b, () => toggle(t));
      return b;
    }));
  };
  const stopShelf = () => {
    if (!playing) return;
    const p = playing;
    playing = null;
    try { p.src.stop(); } catch { /* ended */ }
    duck(1, 0.4);
    singer.removeAttribute("data-listen");
    renderShelf();
  };
  /** The sleeve tapped last, while its audio is on its way from the server. */
  let fetching: Take | null = null;
  const toggle = (t: Take) => {
    const was = playing?.take;
    stopShelf();
    lastTouch = performance.now();
    if (was === t || done) return;
    void ctx.resume();
    if (!t.buffer) {
      if (!t.id) return;
      fetching = t;
      void songBuffer(ctx, t.id).then((b) => {
        if (!b || done) return;
        t.buffer = b;
        // Still the one he wants, and nothing else started meanwhile: it plays now.
        if (fetching === t && !playing) { fetching = null; toggle(t); }
      });
      return;
    }
    fetching = null;
    // Past the tape, straight into the studio's limiter: an old song never ends up in a new one.
    const s = ctx.createBufferSource(); s.buffer = t.buffer;
    s.connect(d.out);
    s.start();
    s.onended = () => { if (playing?.src === s) stopShelf(); };
    playing = { src: s, take: t };
    duck(0.08, 0.3);
    singer.setAttribute("data-listen", "");
    renderShelf();
  };
  renderShelf();
  // His songs from before (another visit, before a reload), as the server has them.
  void listSongs("syng").then((list) => {
    if (!list || done) return;
    mergeShelf(list);
    renderShelf();
  });

  // ── the ribbon and the singer, every frame ──
  interface Sample { lv: number; y: number | null }
  const hist: Sample[] = [];
  const parts: { x: number; y: number; vx: number; vy: number; r: number; c: number; kind: number; life: number }[] = [];
  let lastY = 0, wasOpen = false, beatN = -1, dpr = 1;
  const fit = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.floor(canvas.clientWidth * dpr); canvas.height = Math.floor(canvas.clientHeight * dpr);
  };
  fit();
  addEventListener("resize", fit);
  const css = getComputedStyle(layer);
  const col = (i: number) => css.getPropertyValue(`--c${i}`).trim() || "#f5a";
  const spawn = (x: number, y: number, power: number) => {
    if (still() || parts.length > 80) return;
    const a = Math.PI + (Math.random() - 0.5) * 1.6;
    const sp = (3 + Math.random() * 5) * power * dpr;
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: (5 + Math.random() * 9) * dpr, c: 1 + Math.floor(Math.random() * 3), kind: Math.floor(Math.random() * 3), life: 1 });
  };

  const frame = () => {
    raf = requestAnimationFrame(frame);
    const v = voice, W = canvas.width, H = canvas.height, now = ctx.currentTime;
    const lv = v?.level ?? 0;
    singer.style.setProperty("--open", lv.toFixed(3));
    singer.toggleAttribute("data-sing", !!v?.open);
    // The echo's ghosts sing a moment late: the echo you can see. The choir sings with him.
    ghosts.forEach((gh, k) => gh.style.setProperty("--open", (fx === "ekko" ? (hist[hist.length - 12 * (k + 1)]?.lv ?? 0) : lv).toFixed(3)));
    // His own song playing back is not him singing.
    if (v?.open && !v.saying && !playing) { lastTouch = performance.now(); nudges = 0; }

    // On the beat: the record's label kicks and the singer bobs.
    const b = Math.floor((now - t0) / beat());
    if (b !== beatN && now >= t0) {
      beatN = b;
      record.removeAttribute("data-beat"); void record.offsetWidth; record.setAttribute("data-beat", "");
      singer.toggleAttribute("data-bob", b % 2 === 0);
    }

    // Nobody says anything and nobody touches: the singer waves, says a little something, and its pad
    // breathes. At once the first time, so he sees what a pad does; then seldom, and after the
    // third it leaves him alone.
    const pnow = performance.now();
    if (v && !v.saying && nudges < 3 && pnow - lastTouch > [2000, 9000, IDLE_MS][nudges]) {
      nudges++; lastTouch = pnow;
      const k = padOfVoice(fx);
      board.call(k, true); singer.setAttribute("data-wave", "");
      say(fx, { loud: 0.35 });
      setTimeout(() => { board.call(k, false); singer.removeAttribute("data-wave"); }, 2400);
    }
    singer.toggleAttribute("data-ear", !!v && !v.saying && !v.open && !playing);

    // Where the voice comes out: the singer's mouth, in canvas pixels.
    const sr = singer.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
    const mx = (sr.left + sr.width * 0.38 - cr.left) * dpr, my = (sr.top + sr.height * 0.55 - cr.top) * dpr;

    let y: number | null = null;
    if (v?.open && v.hz) {
      y = H * 0.82 - pitchHeight(v.hz) * H * 0.68;
      if (fx === "mus") y -= H * 0.08;
      if (fx === "kjempe") y += H * 0.1;
    }
    hist.push({ lv: v?.open ? lv : 0, y });
    if (hist.length > 400) hist.shift();
    if (v?.open && !wasOpen) for (let k = 0; k < 10; k++) spawn(mx, my, 1.4);
    if (v?.open && lv > 0.7 && Math.random() < 0.3) spawn(mx, my, 1);
    wasOpen = !!v?.open;

    g.clearRect(0, 0, W, H);
    const speed = 5 * dpr * (fx === "kjempe" ? 0.7 : fx === "mus" ? 1.4 : 1);
    const draw = (offY: number, alpha: number, lag: number, scale: number, ci: number) => {
      // The ribbon's top and bottom edge, from the mouth leftwards.
      const top: [number, number][] = [], bot: [number, number][] = [];
      let yy = lastY || my;
      for (let k = hist.length - 1 - lag, n = 0; k >= 0; k--, n++) {
        const s = hist[k];
        const x = mx - n * speed;
        if (x < -40) break;
        if (s.y !== null) yy = yy + (s.y - yy) * 0.35;
        let py = yy + offY;
        if (fx === "romvesen") py += Math.sin(n * 0.18 + now * 7) * 18 * dpr;
        if (fx === "robot") py = Math.round(py / (26 * dpr)) * 26 * dpr;
        if (fx === "vann") py += (Math.sin(n * 0.055 + now * 2.6) * 30 + Math.sin(n * 0.13 - now * 1.7) * 10) * dpr;
        if (fx === "spokelse") py += Math.sin(n * 0.04 - now * 1.3 + offY) * 34 * dpr;
        // Near the mouth the ribbon bends to where the sound comes out.
        const near = Math.max(0, 1 - n / 18);
        py = py * (1 - near) + (my + offY * 0.3) * near;
        let th = (3 + s.lv * 58 * scale) * dpr * (fx === "kjempe" ? 1.6 : fx === "mus" ? 0.55 : 1);
        if (fx === "wah") th *= 0.6 + 0.6 * Math.abs(Math.sin(n * 0.12 - now * 6));
        if (fx === "telefon" && Math.floor(n / 7) % 2) th = 0.6 * dpr;
        top.push([x, py - th / 2]); bot.push([x, py + th / 2]);
      }
      if (top.length < 2) return;
      const grad = g.createLinearGradient(mx, 0, Math.max(0, mx - top.length * speed), 0);
      grad.addColorStop(0, col(ci)); grad.addColorStop(0.5, col((ci % 3) + 1)); grad.addColorStop(1, col(((ci + 1) % 3) + 1));
      g.globalAlpha = alpha;
      g.fillStyle = grad;
      g.shadowColor = col(ci); g.shadowBlur = fx === "hall" ? 40 * dpr : fx === "hule" ? 0 : 12 * dpr;
      g.beginPath();
      g.moveTo(top[0][0], top[0][1]);
      for (const [x, yv] of top) g.lineTo(x, yv);
      for (let k = bot.length - 1; k >= 0; k--) g.lineTo(bot[k][0], bot[k][1]);
      g.closePath(); g.fill();
      g.shadowBlur = 0; g.globalAlpha = 1;
    };
    if (fx === "kor") { draw(-60 * dpr, 0.55, 0, 0.7, 2); draw(60 * dpr, 0.55, 0, 0.7, 3); }
    // The ghost's voice is a mist: three thin sheets drifting apart. The singing robot's is a chord.
    if (fx === "spokelse") { draw(-46 * dpr, 0.28, 3, 1.5, 2); draw(38 * dpr, 0.28, 6, 1.5, 3); }
    if (fx === "synger") { draw(-78 * dpr, 0.9, 0, 0.45, 2); draw(-39 * dpr, 0.9, 0, 0.45, 3); draw(39 * dpr, 0.9, 0, 0.45, 2); }
    if (fx === "ekko") { draw(-40 * dpr, 0.3, 24, 0.9, 2); draw(-20 * dpr, 0.5, 12, 0.95, 3); }
    draw(0, fx === "spokelse" ? 0.45 : 1, 0, fx === "synger" ? 0.45 : 1, 1);
    const last = hist[hist.length - 1];
    if (last?.y != null) lastY = lastY ? lastY + (last.y - lastY) * 0.35 : last.y;

    // Shapes thrown from the mouth drift with the ribbon (in the cave they drip, under water they are bubbles).
    for (let k = parts.length - 1; k >= 0; k--) {
      const p = parts[k];
      p.x += p.vx; p.y += p.vy; p.vy += fx === "hule" ? 0.25 * dpr : fx === "vann" ? -0.16 * dpr : 0.02 * dpr; p.life -= 0.012;
      if (p.life <= 0 || p.x < -50) { parts.splice(k, 1); continue; }
      g.globalAlpha = Math.min(1, p.life * 1.5);
      g.fillStyle = col(p.c);
      g.beginPath();
      if (p.kind === 0 || fx === "vann") g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      else if (p.kind === 1) g.rect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      else { g.moveTo(p.x, p.y - p.r * 1.2); g.lineTo(p.x + p.r, p.y + p.r * 0.8); g.lineTo(p.x - p.r, p.y + p.r * 0.8); g.closePath(); }
      g.fill();
    }
    g.globalAlpha = 1;
  };
  raf = requestAnimationFrame(frame);
  dress(fx);
  // The scene's clip opens from the cover to the screen, a frame after it is in place.
  requestAnimationFrame(() => requestAnimationFrame(() => layer.setAttribute("data-open", "")));

  function leave(): void {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    removeEventListener("resize", fit);
    stopShelf();
    clearInterval(guardTimer);
    voice?.close();
    voice = null;
    stopMusic();
    duck(1, 0.1);
    setTimeout(() => guard.close(), 500);
    layer.removeAttribute("data-open");
    setTimeout(() => layer.remove(), still() ? 0 : 450);
    d.ended();
  }

  return {
    input(e: StudioEvent): boolean {
      if (done) return false;
      if (e.kind === "pad") { press(e.index, e.velocity); return true; }
      if (e.kind === "key") { if (e.on) press(keyPad(e.note), e.velocity); return true; }
      if (e.kind === "button") {
        if (e.index === 2) toggleMusic();                                       // ▶
        else if (e.index === 3) { turn++; voice?.hush(); stopMusic(); }          // ■
        return true;
      }
      if (e.kind === "knob" && "value" in e) {
        if (e.index === 0) { size = sizeRate(e.value); singer.style.setProperty("--size", (size ** -0.35).toFixed(3)); lastTouch = performance.now(); return true; }
        if (e.index === 7) { const to = CREATURES[Math.min(9, Math.floor(e.value * 10))]; if (to !== fx) press(padOfVoice(to), 0.6); return true; }
      }
      return false;
    },
    key(k) {
      if (done) return false;
      if (k === "n") { press(padOfVoice(nextCreature(fx))); return true; }
      if (k === " ") {
        // Space pauses what plays. With no music on, the creature says it once more.
        if (layer.hasAttribute("data-music")) { stopMusic(); return true; }
        turn++; lastTouch = performance.now(); say(fx); return true;
      }
      const i = padOfDigit(k);
      if (i < 0) return false;
      press(i);
      return true;
    },
    leave: () => leave(),
  };
}
