/**
 * His music videos on kiosk-1 (docs/plans/2026-12-13-music-videos.md §4; owner, 2026-12-14).
 *
 * Off until the parent turns videos on in /admin: the server answers 404 and none of this is
 * drawn. It is asked once a minute, so turning it on (Christmas morning) needs no reload.
 *
 * Three pieces, called from main.ts:
 *
 *   - **The video shelf**: a fifth slot on his rail, a TV. Behind it the same 3x3 wall as his
 *     records, flipped the same way. A video that belongs to one of his records wears that sleeve
 *     with a small screen on it; one that does not is a screen of its own. The tile his frame is
 *     on comes alive the way YouTube's do on hover: after a beat its screen grows and plays the
 *     video's three-second preview clip, silent, in a loop (or its frames, where no clip was made).
 *   - **The player**: full screen, his record paused under it and carried on after. Tap to pause.
 *     Nothing plays next on its own.
 *   - **The end**: "again" first and largest (he will want it again), then the next video, then
 *     the record it belongs to. Esc or the home target goes back to the shelf.
 *
 * Plus a TV mark on a record in his crate that has a video: pressing the mark plays it.
 */

import { drop } from "./drop.ts";

export type VideoRecord = { uri: string; artist: string; title: string; cover: { sm: string; lg: string } | null };
export type Video = {
  id: string;
  title: string;
  artist: string;
  durationSec: number | null;
  ready: boolean;
  picture: string | null;
  frames: string[];
  preview: string | null;
  record: VideoRecord | null;
  /** Makes it as loud as his records: a factor on the volume (src/server/videoLoudness.ts). */
  gain: number;
  plays: number;
  isNew: boolean;
};

/* ── the list ────────────────────────────────────────────────────────── */

/** `on`: the parent switched videos on. `open`: inside the video hours. `list`: his, in his order. */
export const videos = { on: false, open: false, list: [] as Video[] };
let key = "";

/** Ask the server. Resolves true when anything he would see changed. Never throws. */
export async function refreshVideos(): Promise<boolean> {
  let on = false, open = false, list: Video[] = [];
  try {
    const r = await fetch("/api/videos", { cache: "no-store" });
    if (!r.ok) drop(r);
    if (r.status === 404) on = false;
    else if (!r.ok) return false;                     // a hiccup: keep what we had
    else {
      const d = await r.json() as { open: boolean; videos: Video[] };
      on = true; open = d.open; list = (d.videos ?? []).filter((v) => v.ready);
    }
  } catch { return false; }
  const k = JSON.stringify([on, open, list.map((v) => [v.id, v.picture, v.preview, v.record?.uri, v.isNew])]);
  videos.on = on; videos.open = open; videos.list = list;
  if (k === key) return false;
  key = k;
  for (const v of list) if (v.picture) new Image().src = v.picture;
  return true;
}

/** Every minute, and now. `changed` redraws the screen. */
export function watchVideos(changed: () => void): void {
  const tick = () => void refreshVideos().then((c) => { if (c) changed(); });
  tick();
  setInterval(tick, 60_000);
}

/** The video a record in his crate has, if any. */
export const videoForRecord = (uri: string): Video | null =>
  videos.on && videos.open ? videos.list.find((v) => v.record?.uri === uri) ?? null : null;

/** He watched it: once per viewing, past half way or at the end. */
export function markWatched(id: string): void {
  const v = videos.list.find((x) => x.id === id);
  if (v) { v.plays++; v.isNew = false; }
  void fetch("/api/videos/watched", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }),
  }).then(drop, () => {});
}

/* ── the tile ────────────────────────────────────────────────────────── */

const escAttr = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * A tile's inner markup. With a record: the sleeve, and the video's picture on a small screen
 * in its corner. Without: the picture on a screen of its own, on a dark panel.
 */
export function tileHtml(v: Video, tvIcon: string, newIcon: string): string {
  const pic = v.picture ? `<img src="${escAttr(v.picture)}" alt="" decoding="async" draggable="false">` : "";
  const mark = v.isNew ? `<span class="vtile__new" aria-hidden="true">${newIcon}</span>` : "";
  if (v.record?.cover) {
    return `<span class="vtile vtile--rec"><img class="vtile__sleeve" src="${escAttr(v.record.cover.sm)}" alt="" decoding="async" draggable="false">
      <span class="vtile__screen">${pic}</span>${mark}</span>`;
  }
  return `<span class="vtile vtile--tv"><span class="vtile__screen">${pic}</span><span class="vtile__tv" aria-hidden="true">${tvIcon}</span>${mark}</span>`;
}

/* ── the preview on the focused tile ─────────────────────────────────── */

let pvTimer = 0, pvFrames = 0;
const PREVIEW_AFTER_MS = 450;
const FRAME_MS = 1100;

/** Stop whatever preview runs. Called on every render: the tile it ran on is gone. */
export function stopPreview(): void {
  clearTimeout(pvTimer); clearInterval(pvFrames);
  pvTimer = 0; pvFrames = 0;
}

/**
 * After a beat, the focused tile's screen grows (CSS, `data-live`) and plays the clip, silent and
 * looping; with no clip, its frames cross-fade. A tile he only passes over on the way somewhere
 * never starts: the beat is the difference between looking and travelling.
 */
export function startPreview(slot: HTMLElement, v: Video): void {
  stopPreview();
  const screen = slot.querySelector<HTMLElement>(".vtile__screen");
  if (!screen || (!v.preview && v.frames.length === 0)) return;
  pvTimer = window.setTimeout(() => {
    if (!slot.isConnected) return;
    slot.dataset.live = "1";
    if (v.preview) {
      const clip = document.createElement("video");
      clip.className = "vtile__clip";
      clip.muted = true; clip.loop = true; clip.playsInline = true; clip.autoplay = true;
      clip.setAttribute("muted", "");
      clip.src = v.preview;
      clip.addEventListener("playing", () => clip.classList.add("on"), { once: true });
      // A clip that will not play: the frames instead.
      clip.addEventListener("error", () => { clip.remove(); cycleFrames(screen, v); }, { once: true });
      screen.append(clip);
      void clip.play().catch(() => {});
    } else cycleFrames(screen, v);
  }, PREVIEW_AFTER_MS);
}

function cycleFrames(screen: HTMLElement, v: Video): void {
  if (!v.frames.length) return;
  const a = document.createElement("img"), b = document.createElement("img");
  for (const im of [a, b]) { im.className = "vtile__frame"; im.alt = ""; screen.append(im); }
  let k = 0, front = b;
  const step = () => {
    if (!screen.isConnected) { stopPreview(); return; }
    const back = front === a ? b : a;
    back.src = v.frames[k % v.frames.length]!;
    back.decode().catch(() => {}).then(() => { back.classList.add("on"); front.classList.remove("on"); front = back; });
    k++;
  };
  step();
  pvFrames = window.setInterval(step, FRAME_MS);
}

/* ── the player ──────────────────────────────────────────────────────── */

export interface PlayerDeps {
  el: (html: string) => HTMLElement;
  onPress: (b: HTMLElement, fn: () => void) => void;
  icons: { home: string; play: string; pause: string; again: string; next: string; tv: string };
  /** The level he chose, inside the room's ceiling: 0 … 1. */
  volume: () => number;
  /** The level at the room's ceiling: a quiet video is raised no further. */
  loudest: () => number;
  /** He is using the screen: keeps the idle timers (theme rotation, screen) from acting. */
  touch: () => void;
  /** The end screen's choices. */
  onAgain: () => void;
  onNext: (v: Video) => void;
  onRecord: (r: VideoRecord) => void;
  onClose: () => void;
}

export interface Player {
  el: HTMLElement;
  video: Video;
  ended: boolean;
  /** 0 again, 1 next, 2 the record: which one the keyboard is on. */
  choice: number;
  togglePause(): void;
  setVolume(): void;
  /** Jump by this many seconds (rewind is negative), and show the controls. */
  seek(deltaSec: number): void;
  /** The picture is moving, now or a moment ago: the screen is held lit for it, and for nothing else (main.ts, keepAwake). */
  running(): boolean;
  /** Milliseconds it has stood still, paused or at its end; 0 while it plays. */
  still(): number;
  /** Show the controls for a while (he pressed something). */
  wake(): void;
  move(d: number): void;
  activate(): void;
  stop(): void;
}

/** The one after this one in his list, if there is another. */
export const nextAfter = (v: Video): Video | null => {
  const l = videos.list;
  if (l.length < 2) return null;
  const i = l.findIndex((x) => x.id === v.id);
  return l[(i + 1) % l.length] ?? null;
};

/**
 * One persistent player per video, re-hung on every render (as the studio is): the <video> must
 * not be rebuilt by a redraw. Removing it and putting it back in the same task does not stop it.
 */
/** Back and forward: two triangles each way, the mark every remote control has. */
const REW = `<svg viewBox="0 0 24 24"><path d="M11.5 6v12L3 12zM21 6v12l-8.5-6z"/></svg>`;
const FWD = `<svg viewBox="0 0 24 24"><path d="M12.5 6v12l8.5-6zM3 6v12l8.5-6z"/></svg>`;
/** How far back and forward jump. */
export const JUMP_SEC = 10;
/** The controls fade this long after the last touch, while the video plays. */
const CHROME_MS = 3500;
/** Playing, but no picture has come for this long: the server or the network is away. It is paused then. */
const STALL_MS = 60_000;

/**
 * Where in the video a frame was taken (videoAssets.ts: FRAME_COUNT of them, 5 % to 95 % in), so
 * the scrubber can show the nearest one under his finger.
 */
export function frameAt(share: number, frames: number): number {
  if (frames < 2) return 0;
  return Math.max(0, Math.min(frames - 1, Math.round(((share - 0.05) / 0.9) * (frames - 1))));
}

/** For a video that came without its gain (an older server, after a rollback): taken as a loud one. */
const NO_GAIN = 0.56;

/**
 * What the <video> element is set to: the level he chose times the video's own gain. A loud video
 * goes down by all of its gain. A quiet one goes up only as far as `loudest`, the level at his
 * ceiling, so at his top step it stays as it is, and nothing of his is ever set above that.
 */
export function playerVolume(level: number, gain: number, loudest: number): number {
  const g = Number.isFinite(gain) && gain > 0 ? gain : NO_GAIN;
  return Math.max(0, Math.min(1, loudest, level * g));
}

export function createPlayer(v: Video, d: PlayerDeps): Player {
  const el = d.el(`<section class="vplayer" aria-label="${escAttr(v.artist)} – ${escAttr(v.title)}" data-chrome="1">
    <video class="vplayer__video" playsinline preload="auto"></video>
    <span class="vplayer__paused" aria-hidden="true">${d.icons.play}</span>
    <span class="vplayer__bar" aria-hidden="true"><span></span></span>
    <div class="vctl">
      <button class="vctl__btn" data-act="back" aria-label="Tilbake">${REW}</button>
      <button class="vctl__btn vctl__btn--play" data-act="play" aria-label="Spill eller pause">${d.icons.pause}</button>
      <button class="vctl__btn" data-act="fwd" aria-label="Fram">${FWD}</button>
      <div class="vscrub" role="slider" aria-label="Hvor i videoen" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="vscrub__track"><div class="vscrub__fill"></div><div class="vscrub__knob"></div></div>
        <div class="vscrub__peek" hidden><img alt="" draggable="false"></div>
      </div>
    </div>
    <div class="vplayer__end vend" hidden></div>
  </section>`);
  const video = el.querySelector("video")!;
  const bar = el.querySelector<HTMLElement>(".vplayer__bar span")!;
  const endBox = el.querySelector<HTMLElement>(".vplayer__end")!;
  const scrub = el.querySelector<HTMLElement>(".vscrub")!;
  const track = el.querySelector<HTMLElement>(".vscrub__track")!;
  const fill = el.querySelector<HTMLElement>(".vscrub__fill")!;
  const knob = el.querySelector<HTMLElement>(".vscrub__knob")!;
  const peek = el.querySelector<HTMLElement>(".vscrub__peek")!;
  const peekImg = peek.querySelector("img")!;
  const playBtn = el.querySelector<HTMLElement>('[data-act="play"]')!;
  let dragging: number | null = null;
  let chromeTimer = 0;
  let watched = false;
  /** The end screen's buttons' actions, in order: the keyboard's Enter calls them directly. */
  let actions: (() => void)[] = [];
  /** When the picture last moved, and since when it has been paused (null: it plays). */
  let movedAt = Date.now();
  let pausedAt: number | null = null;
  // A film that waits for more is "playing" to the browser, which then keeps the screen lit all night by itself.
  const stall = setInterval(() => { if (!video.paused && Date.now() - movedAt > STALL_MS) video.pause(); }, 10_000);

  const p: Player = {
    el, video: v, ended: false, choice: 0,
    togglePause() {
      if (p.ended) return;
      if (video.paused) void video.play().catch(() => {});
      else video.pause();
    },
    running: () => !video.paused && !p.ended && Date.now() - movedAt < STALL_MS,
    still: () => (pausedAt === null ? 0 : Date.now() - pausedAt),
    setVolume() { video.volume = playerVolume(d.volume(), v.gain, d.loudest()); },
    seek(deltaSec: number) {
      if (p.ended || !Number.isFinite(video.duration)) return;
      video.currentTime = Math.max(0, Math.min(video.duration - 0.25, video.currentTime + deltaSec));
      paintAt(video.currentTime / video.duration);
      p.wake();
    },
    wake() {
      el.dataset.chrome = "1";
      clearTimeout(chromeTimer);
      chromeTimer = window.setTimeout(() => {
        if (!video.paused && dragging === null && !p.ended) el.dataset.chrome = "0";
      }, CHROME_MS);
    },
    move(dx: number) {
      if (!p.ended) return;
      const n = endBox.querySelectorAll(".vend__btn").length;
      p.choice = Math.max(0, Math.min(n - 1, p.choice + dx));
      paintChoice();
    },
    activate() {
      if (!p.ended) { p.togglePause(); return; }
      actions[p.choice]?.();
    },
    stop() {
      clearInterval(stall);
      video.pause();
      video.removeAttribute("src");
      video.load();
    },
  };

  const paintChoice = () => endBox.querySelectorAll<HTMLElement>(".vend__btn").forEach((b, i) => { b.dataset.focus = i === p.choice ? "1" : "0"; });

  function showEnd(): void {
    p.ended = true;
    p.choice = 0;
    el.dataset.ended = "1";
    endBox.hidden = false;
    endBox.replaceChildren();
    actions = [];
    const add = (b: HTMLElement, fn: () => void) => { d.onPress(b, fn); actions.push(fn); endBox.append(b); };
    const next = nextAfter(v);
    const again = d.el(`<button class="vend__btn vend__btn--again" aria-label="Igjen">
      ${v.picture ? `<img src="${escAttr(v.picture)}" alt="" draggable="false">` : ""}<span class="vend__icon">${d.icons.again}</span></button>`);
    add(again, d.onAgain);
    if (next) {
      const b = d.el(`<button class="vend__btn" aria-label="Neste video">
        ${next.picture ? `<img src="${escAttr(next.picture)}" alt="" draggable="false">` : ""}<span class="vend__icon">${d.icons.next}</span></button>`);
      add(b, () => d.onNext(next));
    }
    if (v.record) {
      const r = v.record;
      const b = d.el(`<button class="vend__btn vend__btn--rec" aria-label="Spill plata">
        ${r.cover ? `<img src="${escAttr(r.cover.sm)}" alt="" draggable="false">` : ""}<span class="vend__icon">${d.icons.play}</span></button>`);
      add(b, () => d.onRecord(r));
    }
    paintChoice();
  }

  /** The scrubber and the thin bar at this share of the video (0 … 1). */
  function paintAt(share: number): void {
    const f = Math.max(0, Math.min(1, share));
    fill.style.transform = `scaleX(${f})`;
    knob.style.left = `${f * 100}%`;
    bar.style.transform = `scaleX(${f})`;
    scrub.setAttribute("aria-valuenow", String(Math.round(f * 100)));
  }
  const shareAt = (clientX: number) => {
    const r = track.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
  };
  /** While he drags: the knob follows, and the frame nearest that moment shows above his finger. */
  function dragTo(clientX: number): void {
    const f = shareAt(clientX);
    dragging = f;
    paintAt(f);
    if (v.frames.length) {
      peek.hidden = false;
      peek.style.left = `${f * 100}%`;
      const src = v.frames[frameAt(f, v.frames.length)]!;
      if (!peekImg.src.endsWith(src)) peekImg.src = src;
    }
  }
  scrub.addEventListener("pointerdown", (e) => {
    if (p.ended || e.button !== 0) return;
    e.preventDefault();
    scrub.setPointerCapture(e.pointerId);
    dragTo(e.clientX);
    p.wake();
  });
  scrub.addEventListener("pointermove", (e) => { if (dragging !== null) dragTo(e.clientX); });
  const drop = () => {
    if (dragging === null) return;
    if (Number.isFinite(video.duration)) video.currentTime = Math.min(video.duration - 0.25, dragging * video.duration);
    dragging = null;
    peek.hidden = true;
    p.wake();
  };
  scrub.addEventListener("pointerup", drop);
  scrub.addEventListener("pointercancel", drop);
  d.onPress(el.querySelector<HTMLElement>('[data-act="back"]')!, () => p.seek(-JUMP_SEC));
  d.onPress(el.querySelector<HTMLElement>('[data-act="fwd"]')!, () => p.seek(JUMP_SEC));
  d.onPress(playBtn, () => { p.togglePause(); p.wake(); });

  // A tap anywhere else on the picture pauses or plays, and shows the controls. Not through
  // onPress: a press on an end-screen button bubbles here, and must not pause the video that
  // button just started; nor may a press on the controls.
  el.addEventListener("pointerdown", (e) => {
    if (p.ended || e.button !== 0 || (e.target as Element).closest(".vend, .home, .vctl")) return;
    if (el.dataset.chrome !== "1" && !video.paused) { p.wake(); return; }   // the first tap only shows them
    p.togglePause();
    p.wake();
  });
  video.addEventListener("play", () => {
    el.dataset.paused = "0";
    playBtn.innerHTML = d.icons.pause;
    p.wake();
    movedAt = Date.now();
    pausedAt = null;
  });
  video.addEventListener("pause", () => {
    playBtn.innerHTML = d.icons.play;
    pausedAt ??= Date.now();
    if (!p.ended) { el.dataset.paused = "1"; el.dataset.chrome = "1"; }
  });
  video.addEventListener("timeupdate", () => {
    // A jump in a paused film moves the picture too, but nobody is watching it run.
    if (!video.paused) { d.touch(); movedAt = Date.now(); }
    const dur = video.duration;
    if (Number.isFinite(dur) && dur > 0) {
      if (dragging === null) paintAt(video.currentTime / dur);
      if (!watched && video.currentTime >= dur / 2) { watched = true; markWatched(v.id); }
    }
  });
  video.addEventListener("ended", () => {
    if (!watched) { watched = true; markWatched(v.id); }
    pausedAt ??= Date.now();
    showEnd();
  });
  // A video that will not load is the same non-event as a record that will not start: back out.
  video.addEventListener("error", () => d.onClose(), { once: true });

  // His picture of it while it loads, never a black screen.
  if (v.picture) video.poster = v.picture;
  video.src = `/video/${encodeURIComponent(v.id)}`;
  p.setVolume();
  /**
   * It starts by itself: the press that chose it is the go. His screen acts as the finger goes
   * down, and Safari does not count that as a gesture that may start sound, so a refused start
   * is tried again on the same press's release (click, touchend, keyup), which every browser
   * counts. The kiosk's Chromium allows it outright (--autoplay-policy).
   */
  void video.play().catch((e: DOMException) => {
    if (e.name !== "NotAllowedError") { el.dataset.paused = "1"; return; }
    const again = () => {
      for (const t of ["click", "touchend", "keyup"]) removeEventListener(t, again, true);
      if (video.paused && !p.ended) void video.play().catch(() => { el.dataset.paused = "1"; });
    };
    for (const t of ["click", "touchend", "keyup"]) addEventListener(t, again, { capture: true, once: true });
    // No release coming (the press already ended): show the play mark, and a tap starts it.
    setTimeout(() => { if (video.paused && !p.ended) el.dataset.paused = "1"; }, 800);
  });
  return p;
}
