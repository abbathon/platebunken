/**
 * Syng med: karaoke for the younger child, a mode on the studio's games shelf (games.ts), the
 * parent's to switch on (`studioGames` "syng", off by default), offered only while the studio's
 * microphone is plugged in. From the prototype's "Syng med" view (prototype/studio-games,
 * proto-karaoke/little.ts, QC 2026-12-04).
 *
 *   No words anywhere. A singer stands on his record, which spins as a stage. When he sings, the
 *   singer sings with his voice: its mouth opens as wide as he is loud, and his voice pours out of
 *   it as a ribbon across the screen, high when he sings high, thick when he is loud. Ten
 *   pictures along the bottom change his voice, and the singer with it (mouse ears, a robot, a
 *   cave, a choir of three…). The lit picture again, or a pad past the ten, is his own voice.
 *
 * Nothing is scored, nothing fails, nothing waits for him: the record plays, and whatever he sings
 * or does not sing is the right thing. The record is his, from his speaker, as in the games
 * (deck.ts): the demo beat at once, his record's own sound from the kiosk's tape at a bar line,
 * and the speaker waits until he leaves. His records have no words here (no lyrics are fetched
 * on kiosk-1), and this view shows none anyway.
 *
 * His voice goes out through the speaker (voice.ts), through the games' master into the studio's
 * limiter, ceiling and volume (engine.gameIn), like everything else a game plays.
 *
 * THE SHELF OF HIS SONGS. When he has sung for a few seconds and stops, the last stretch of what
 * sounded (the record and his voice, as he heard it) flies as a little sleeve onto the shelf at
 * the top; a tap on it plays it back to him. It is kept for him on the server (keep.ts, store
 * kind 'syng': mono s16 at about 24 kHz, at most 30 s, ~1.44 MB; his newest six, which is what the
 * shelf holds), so his songs are still there after a reload or a power cut. The shelf shows the
 * server's list when Syng med opens; a song's audio is fetched the first time it is tapped. A
 * song the server could not keep stays on the shelf for this page only. Nothing on screen ever
 * says whether a save worked.
 *
 * The JP-1's pads and the keyboard's keys pick the voices (voicefx.ts `fxForPad`); the JP-1's
 * first key, the house, and Esc leave, at once.
 */
import "./games.css";
import "./syng.css";
import type { StudioEvent } from "../midi.ts";
import { GameDeck, loadImg } from "./deck.ts";
import type { Running, TakeoverDeps } from "./games.ts";
import { barSwitch, keyPad } from "./record.ts";
import { bindSound, ctx, duck, master, paletteFrom, startRecord, stopRecord, swapRecordAt } from "./sound.ts";
import { DISC, ICONS, SINGER } from "./syngart.ts";
import { Voice } from "./voice.ts";
import { keepSong, listSongs, songBuffer, type SongMeta } from "../keep.ts";
import { EFFECTS, SHELF_MAX, TAKE_MAX_S, fxForPad, mostUsed, pitchHeight, sungSoFar, takeDue, type EffectId } from "./voicefx.ts";

const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const HOME = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" fill="currentColor"/></svg>`;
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
    effect: (typeof m.meta.effect === "string" && (EFFECTS as readonly string[]).includes(m.meta.effect) ? m.meta.effect : "plain") as EffectId,
  });
  takes.splice(0, takes.length, ...[...local, ...kept].slice(0, SHELF_MAX));
}

/**
 * The tape: the last TAKE_MAX_S seconds of the games' master (the record and his voice), kept in
 * a ring while Syng med is on screen. One pair of buffers for the page (11 MB at 48 kHz).
 */
const tape = { l: new Float32Array(0), r: new Float32Array(0), pos: 0, fill: 0 };
function tapeReset(rate: number): void {
  const n = TAKE_MAX_S * rate;
  if (tape.l.length !== n) { tape.l = new Float32Array(n); tape.r = new Float32Array(n); }
  tape.pos = 0; tape.fill = 0;
}
/** The tape's last `seconds`, faded at both ends; null if under two seconds. */
function tapeTake(seconds: number, rate: number): AudioBuffer | null {
  const n = Math.min(tape.fill, Math.floor(seconds * rate)), len = tape.l.length;
  if (n < rate * 2) return null;
  const b = ctx.createBuffer(2, n, rate);
  const L = b.getChannelData(0), R = b.getChannelData(1);
  for (let i = 0; i < n; i++) { const j = (tape.pos - n + i + len * 2) % len; L[i] = tape.l[j]; R[i] = tape.r[j]; }
  const fade = Math.floor(0.3 * rate);
  for (let i = 0; i < fade; i++) { const g = i / fade; L[i] *= g; R[i] *= g; L[n - 1 - i] *= g; R[n - 1 - i] *= g; }
  return b;
}

/** Start Syng med over the whole screen, opening out of `from`; null if `cancelled()` first. */
export async function startSyng(d: TakeoverDeps, from: DOMRect | null | undefined, cancelled: () => boolean): Promise<Running | null> {
  bindSound(d.ctx, d.out);
  if (takesCtx !== d.ctx) { for (const t of takes) t.buffer = null; takes.splice(0, takes.length, ...takes.filter((t) => t.id)); takesCtx = d.ctx; }
  const [img, deck] = await Promise.all([
    d.record.cover ? loadImg(d.record.cover) : Promise.resolve(null),
    GameDeck.open(d.record, d.hold),
  ]);
  if (cancelled()) { deck.stop(); return null; }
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
    </div>
    <div class="sg-shelf"></div>
    <div class="sg-strip" hidden>${EFFECTS.map((id, i) => `<button type="button" class="sg-fx" data-fx="${id}" aria-label="Stemme ${i + 1}"><svg viewBox="0 0 64 64" aria-hidden="true">${ICONS[id]}</svg></button>`).join("")}</div>
    <button type="button" class="home" aria-label="Hjem">${HOME}</button>
  </div></div>`);
  const scene = layer.querySelector<HTMLElement>(".scene")!;
  if (from) {
    scene.style.setProperty("--from-t", `${from.top}px`); scene.style.setProperty("--from-l", `${from.left}px`);
    scene.style.setProperty("--from-r", `${innerWidth - from.right}px`); scene.style.setProperty("--from-b", `${innerHeight - from.bottom}px`);
  }
  if (img) {
    let pal: string[] = [];
    try { pal = paletteFrom(img); } catch { /* a cover the canvas may not read: the theme's colours */ }
    for (let i = 0; i < 3; i++) layer.style.setProperty(`--c${i + 1}`, pal[i] ?? `var(--k${i + 1})`);
    const sky = img.cloneNode() as HTMLImageElement;
    sky.alt = "";
    layer.querySelector(".sky")!.append(sky);
  }
  root.append(layer);

  const canvas = layer.querySelector<HTMLCanvasElement>(".sg-ribbon")!, g = canvas.getContext("2d")!;
  const singer = layer.querySelector<HTMLElement>(".sg-singer")!;
  const ghosts = Array.from(layer.querySelectorAll<HTMLElement>(".sg-ghost"));
  const record = layer.querySelector<HTMLElement>(".sg-record")!;
  const strip = layer.querySelector<HTMLElement>(".sg-strip")!;
  const fxKeys = Array.from(strip.querySelectorAll<HTMLElement>(".sg-fx"));
  const shelf = layer.querySelector<HTMLElement>(".sg-shelf")!;
  const home = layer.querySelector<HTMLElement>(".home")!;

  // ── the record ──
  let t0 = startRecord(deck.song), bpm = deck.song.bpm;
  const beat = () => 60 / bpm;
  // His record's own sound arrived: it takes over at the next bar line, the beat running on.
  deck.onchange = (song) => {
    if (done) return;
    const sw = barSwitch(t0, bpm, ctx.currentTime, song.bpm, 0.3);
    const at = swapRecordAt(song, sw.at);
    setTimeout(() => { if (!done) { t0 = at; bpm = song.bpm; } }, Math.max(0, (at - ctx.currentTime) * 1000));
  };

  // ── his voice ──
  let voice: Voice | null = null, done = false, fx: EffectId = "plain";
  let lastTouch = performance.now(), lastNudge = lastTouch, raf = 0;
  void (async () => {
    let stream: MediaStream | null = null;
    try {
      stream = await d.mic();
      // The microphone is slow to come: he may have left already.
      if (done) { for (const t of stream.getTracks()) t.stop(); return; }
      voice = await Voice.open(stream, { dest: master, beat });
      if (done) { voice.close(); voice = null; return; }
      voice.setEffect(fx);
      // The pictures show only when there is a voice for them to change (hidden means hidden).
      strip.hidden = false;
    } catch (err) {
      // A microphone that opened for a voice that did not is let go: its light goes out.
      if (!voice) stream?.getTracks().forEach((t) => t.stop());
      // No voice: no pictures, and the pads still dress the singer up, so they are never dead.
      console.info(`[studio] syng: no microphone (${(err as Error).message}); the singer still dresses up on the pads`);
    }
  })();

  const setFx = (id: EffectId) => {
    fx = id;
    voice?.setEffect(id);
    layer.dataset.fx = id;
    fxKeys.forEach((b) => b.toggleAttribute("data-on", b.dataset.fx === id));
    singer.removeAttribute("data-pop"); void singer.offsetWidth; singer.setAttribute("data-pop", "");
    lastTouch = performance.now();
  };
  const pick = (pad: number) => setFx(fxForPad(pad, EFFECTS, fx));
  strip.addEventListener("pointerdown", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>(".sg-fx");
    if (!b) return;
    e.preventDefault();
    void ctx.resume();
    const id = b.dataset.fx as EffectId;
    setFx(fx === id ? "plain" : id);
  });
  home.addEventListener("click", () => leave());

  // ── the tape, and the shelf ──
  const rate = ctx.sampleRate;
  tapeReset(rate);
  const cap = ctx.createScriptProcessor(4096, 2, 2);
  const capSink = ctx.createGain(); capSink.gain.value = 0;
  master.connect(cap); cap.connect(capSink).connect(ctx.destination);
  cap.onaudioprocess = (e) => {
    const l = e.inputBuffer.getChannelData(0), r = e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : l;
    const len = tape.l.length;
    for (let i = 0; i < l.length; i++) { tape.l[tape.pos] = l[i]; tape.r[tape.pos] = r[i]; tape.pos = (tape.pos + 1) % len; }
    tape.fill = Math.min(len, tape.fill + l.length);
  };

  let playing: { src: AudioBufferSourceNode; take: Take } | null = null;
  const renderShelf = (fresh: boolean) => {
    shelf.replaceChildren(...takes.map((t, k) => {
      const badge = t.effect !== "plain" ? `<svg class="sg-badge" viewBox="0 0 64 64" aria-hidden="true">${ICONS[t.effect]}</svg>` : "";
      const art = t.cover ? `<img src="${t.cover}" alt="">` : `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="var(--c1)"/></svg>`;
      const b = html(`<button type="button" class="sg-sleeve" aria-label="Sang ${k + 1}"${fresh && k === 0 ? " data-new" : ""}><i class="sg-disc"></i><span class="sg-art">${art}</span>${badge}</button>`);
      if (playing?.take === t) b.setAttribute("data-play", "");
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); toggle(t); });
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
    renderShelf(false);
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
    renderShelf(false);
  };
  const flyToShelf = () => {
    if (still()) return;
    const sleeve = html(`<i class="sg-flyer">${cover ? `<img src="${cover}" alt="">` : ""}</i>`);
    const r = singer.getBoundingClientRect(), s = shelf.getBoundingClientRect();
    const x = r.left + r.width / 2 - 40, y = r.top + r.height * 0.3;
    sleeve.style.left = `${x}px`; sleeve.style.top = `${y}px`;
    scene.append(sleeve);
    sleeve.animate([
      { transform: "translate(0,0) scale(1) rotate(0deg)" },
      { transform: `translate(${s.left - x}px, ${s.top - y}px) scale(.8) rotate(-370deg)` },
    ], { duration: 900, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => sleeve.remove();
  };

  let sungFrames = 0, firstVoice = 0, lastVoice = 0;
  const fxUse = new Map<EffectId, number>();
  /** His song is done (or he is leaving with one): it goes on the shelf. */
  const maybeKeep = (leaving = false) => {
    const secs = takeDue(sungFrames, firstVoice, lastVoice, ctx.currentTime, leaving);
    if (!secs) return;
    const buf = tapeTake(secs, rate), effect = mostUsed(fxUse, "plain" as EffectId);
    sungFrames = 0; fxUse.clear();
    if (!buf) return;
    const take: Take = { id: null, buffer: buf, cover, effect };
    takes.unshift(take);
    takes.length = Math.min(takes.length, SHELF_MAX);
    if (!leaving) { renderShelf(true); flyToShelf(); }
    // Kept for him on the server; it is on the shelf now either way.
    const chans = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    void keepSong("syng", chans, buf.sampleRate, { cover: keepCover(cover), effect }).then((song) => { if (song) take.id = song.id; });
  };
  renderShelf(false);
  // His songs from before (another visit, before a reload), as the server has them.
  void listSongs("syng").then((list) => {
    if (!list || done) return;
    mergeShelf(list);
    renderShelf(false);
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
    // Bits of talk and coughs far apart are forgotten; his own song playing back is not him singing.
    sungFrames = sungSoFar(sungFrames, lastVoice, now);
    if (v?.open && !playing) {
      sungFrames++; lastVoice = now; if (sungFrames === 1) firstVoice = now;
      fxUse.set(fx, (fxUse.get(fx) ?? 0) + 1);
      lastTouch = performance.now();
    }
    maybeKeep();

    // On the beat: the record's label kicks and the singer bobs.
    const b = Math.floor((now - t0) / beat());
    if (b !== beatN && now >= t0) {
      beatN = b;
      record.removeAttribute("data-beat"); void record.offsetWidth; record.setAttribute("data-beat", "");
      singer.toggleAttribute("data-bob", b % 2 === 0);
    }

    // Nobody sings and nobody touches: one picture glows at him and the singer waves.
    const pnow = performance.now();
    if (pnow - lastTouch > IDLE_MS && pnow - lastNudge > IDLE_MS) {
      lastNudge = pnow;
      const k = fxKeys[Math.floor(Math.random() * fxKeys.length)];
      k.setAttribute("data-call", ""); singer.setAttribute("data-wave", "");
      setTimeout(() => { k.removeAttribute("data-call"); singer.removeAttribute("data-wave"); }, 2400);
    }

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
    if (fx === "ekko") { draw(-40 * dpr, 0.3, 24, 0.9, 2); draw(-20 * dpr, 0.5, 12, 0.95, 3); }
    draw(0, 1, 0, 1, 1);
    const last = hist[hist.length - 1];
    if (last?.y != null) lastY = lastY ? lastY + (last.y - lastY) * 0.35 : last.y;

    // Shapes thrown from the mouth drift with the ribbon (in the cave they drip instead).
    for (let k = parts.length - 1; k >= 0; k--) {
      const p = parts[k];
      p.x += p.vx; p.y += p.vy; p.vy += fx === "hule" ? 0.25 * dpr : 0.02 * dpr; p.life -= 0.012;
      if (p.life <= 0 || p.x < -50) { parts.splice(k, 1); continue; }
      g.globalAlpha = Math.min(1, p.life * 1.5);
      g.fillStyle = col(p.c);
      g.beginPath();
      if (p.kind === 0) g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      else if (p.kind === 1) g.rect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      else { g.moveTo(p.x, p.y - p.r * 1.2); g.lineTo(p.x + p.r, p.y + p.r * 0.8); g.lineTo(p.x - p.r, p.y + p.r * 0.8); g.closePath(); }
      g.fill();
    }
    g.globalAlpha = 1;
  };
  raf = requestAnimationFrame(frame);
  setFx("plain");
  // The scene's clip opens from the cover to the screen, a frame after it is in place.
  requestAnimationFrame(() => requestAnimationFrame(() => layer.setAttribute("data-open", "")));

  function leave(): void {
    if (done) return;
    // Leaving mid-song still keeps it, if he sang.
    maybeKeep(true);
    done = true;
    cancelAnimationFrame(raf);
    removeEventListener("resize", fit);
    stopShelf();
    voice?.close();
    voice = null;
    cap.onaudioprocess = null;
    master.disconnect(cap); cap.disconnect(); capSink.disconnect();
    stopRecord();
    duck(1, 0.1);
    deck.stop();   // and the record comes back on his speaker
    layer.removeAttribute("data-open");
    setTimeout(() => layer.remove(), still() ? 0 : 900);
    d.ended();
  }

  return {
    input(e: StudioEvent): boolean {
      if (done) return false;
      if (e.kind === "pad") { void ctx.resume(); pick(e.index); return true; }
      if (e.kind === "key") { if (e.on) { void ctx.resume(); pick(keyPad(e.note)); } return true; }
      return false;
    },
    // Syng med has no goodbye show: the house is home at once.
    leave: () => leave(),
  };
}
