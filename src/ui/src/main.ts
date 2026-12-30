// The crate — the child's interface.
//
// This began as three crates on one route: A the wall, B the stack, C the shelf. The question
// was which one a four-year-old could actually drive. It is answered — **A, the wall** — so B
// and C are gone rather than kept around as options. A codebase that still carries the
// alternatives after the decision is one nobody trusts the decision of.
// First, before anything that can throw: it is what reloads a page that broke while starting.
import { recover } from "./recover";
import { BULB, hisRoom } from "./lightRoom";
import { enableCoverCache, loadCrate, loadSettings, loadStats, recordFavourite, recordPlay, saveSettings, type Album, type Crate, type Stats, type Track } from "./store";
import { markSvg } from "./marks";
import { coverSvg } from "./cover";
import { THEMES, applyTheme, emblemSvg, frameEl, nextRotationTheme, setEntryDirection, themeById, themeFromUrl, themePicker, type Theme } from "./theme";
import { DEFAULT_SETTINGS, adminView, type Settings } from "./admin";
import { numeralFace, numeralVars } from "../../theme/fonts.ts";
import { speaker, speakerConfig, speakerPlayers, deviceInfo, speakerNow, commandInFlight, commandsSettled, stopAlarm,
  type PlayerOption, type DeviceInfo, type SpeakerConfig, type SpeakerPosition } from "./speaker";
import { GRACE_MS, albumOf, blocksFor, clampCursor as clampTo, nextRow, playIntent, previousRow, reconcile, trackOf } from "./playback";
import { createPress } from "./press";
import { syncVisualiser, wakeVisualiser } from "./visualiser";
import {
  activeGame, availableGames, onStudioActivity, onStudioEcho, onStudioEvent, onStudioGames, onStudioMaker, setGameSwitches, setPremiere,
  backInGame, gameArrow, gameEnter, gameIsUp, gameKey, gameLight, gameOwnKey, micRoomChanged, micState, nextMicVoice, onMic, onStudioChoice, setGameSpeaker, setRoomPlays, stopMic, toggleGamePause, toggleMic, studioHasKeys, setStudioVolume, startGame, studioAgain, stopGame, studioActive, studioInput, studioMaker, syncStudio,
  onStudioMine, studioMine, onStudioKits, putStudioKit, studioKits, studioChop, centreStudioPitch, onStudioPadBank,
} from "./studio/index.ts";
import { padLights } from "./studio/lights.ts";
import type { GameId } from "./studio/games/games.ts";
import type { Bank } from "./studio/midi.ts";
import { ScreenState, entersStudio, mixFromKnob, recordDisplay, stepBackTo, studioKey, type Panel } from "./studio/screen-state.ts";
import { createStudioScreen, type StudioScreen } from "./studio/screen.ts";
import { PAD_ICON, arcade, boxMarks, cameBack, consoleArt, playHref, watchArcade, type ArcadeGame } from "./games/room.ts";
import { HIS_PAD, padKeys } from "./gamepad.ts";
import { JUMP_SEC, createPlayer, refreshVideos, startPreview, stopPreview, tileHtml, videoForRecord, videos, watchVideos, type Player, type Video, type VideoRecord } from "./videoRoom.ts";
import { DIR_OF, KeyLight, pressable, type Dir } from "./keynav.ts";
import { volumeGain } from "./studio/engine.ts";
import { AWAKE, MOON, NIGHT_EVERY_MS, askNight, type Night } from "./night.ts";
import { micMark } from "./studio/openMic.ts";
import { giftKey, initGift } from "./gave.ts";
import { keepAwake } from "./awake.ts";

// ── icons: drawn, one weight, never glyphs or emoji ──────────────
const ICON = {
  play:  `<svg viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 0 0 1.53.85l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5Z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>`,
  next:  `<svg viewBox="0 0 24 24"><path d="M6 5.5v13a1 1 0 0 0 1.53.85L16 13.9V18a1 1 0 0 0 2 0V6a1 1 0 0 0-2 0v4.1L7.53 4.65A1 1 0 0 0 6 5.5Z"/></svg>`,
  // The mirror of `next`, to the pixel. Two controls that do opposite things must look like
  // each other reversed, or they are two shapes to learn instead of one.
  prev:  `<svg viewBox="0 0 24 24"><path d="M18 5.5v13a1 1 0 0 1-1.53.85L8 13.9V18a1 1 0 0 1-2 0V6a1 1 0 0 1 2 0v4.1l8.47-5.45A1 1 0 0 1 18 5.5Z"/></svg>`,
  left:  `<svg viewBox="0 0 24 24"><path d="M15.2 3.8 7 12l8.2 8.2 1.6-1.6L10.2 12l6.6-6.6z"/></svg>`,
  right: `<svg viewBox="0 0 24 24"><path d="m8.8 3.8 8.2 8.2-8.2 8.2-1.6-1.6L13.8 12 7.2 5.4z"/></svg>`,
  // A chevron pointing up. The number line's own scroll hint reuses this one path, mirrored
  // in CSS for "more below" — one shape to learn, not two.
  chevron: `<svg viewBox="0 0 24 24"><path d="M12 8 5.4 15l1.4 1.4L12 10.8l5.2 5.6L19 15Z"/></svg>`,
  home:  `<svg viewBox="0 0 24 24"><path d="M4 9.5 12 3l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>`,
  menu:  `<svg viewBox="0 0 24 24"><path d="M4 6h16v2H4zM4 11h16v2H4zM4 16h16v2H4z"/></svg>`,
  // The mark, small. brand/mark.svg is the source; this is its geometry inlined so the page
  // needs no asset and the mark takes the theme's colour.
  logo:  `<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="currentColor"><rect x="3" y="50" width="58" height="4.5" rx="1.5"/><rect x="5" y="17" width="3.5" height="33" rx="1"/><rect x="10.5" y="17" width="3.5" height="33" rx="1"/><rect x="16" y="17" width="3.5" height="33" rx="1"/><rect x="21.5" y="17" width="3.5" height="33" rx="1"/><rect x="27" y="17" width="3.5" height="33" rx="1"/><path fill-rule="evenodd" transform="rotate(-6 34 50)" d="M34 23h27v27H34z M47.5 29.9a6.6 6.6 0 1 0 0 13.2 6.6 6.6 0 0 0 0-13.2z"/></g></svg>`,
  minus: `<svg viewBox="0 0 24 24"><path d="M5 11h14v2H5z"/></svg>`,
  // Where the sound comes out. A cabinet with a cone, not a megaphone: the thing in the room.
  out:   `<svg viewBox="0 0 24 24"><path d="M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm6 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm0-6a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z"/></svg>`,
  // Shelf marks. Learned by position first and shape second, never by name.
  crate: `<svg viewBox="0 0 24 24"><path d="M3 5h3v14H3zM8 5h3v14H8zM13 5h3v14h-3zM18.2 5.6l2.6.8-3.9 12.6-2.6-.8z"/></svg>`,
  star:  `<svg viewBox="0 0 24 24"><path d="m12 2 2.6 6.3 6.8.5-5.2 4.4 1.6 6.6L12 16.3 6.2 19.8l1.6-6.6L2.6 8.8l6.8-.5z"/></svg>`,
  again: `<svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 0 7.5 10.6l-1.9-.7A6 6 0 1 1 12 6v3l4.5-4L12 1z"/></svg>`,
  heart: `<svg viewBox="0 0 24 24"><path d="M12 21S3.5 15.4 3.5 9.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.6C20.5 15.4 12 21 12 21Z"/></svg>`,
  // The billboard: a podium. It replaced the most-played heart because the slot now means
  // something different — not "the ones I love" but "the ones on top" — and a changed meaning
  // deserves a changed shape rather than an old one he has learned to read another way.
  podium: `<svg viewBox="0 0 24 24"><path d="M9 6h6v15H9zM2 11h6v10H2zM16 14h6v7h-6z"/></svg>`,
  plus:  `<svg viewBox="0 0 24 24"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>`,
  // His music videos: a television with its aerial. The video shelf, and the mark on a record
  // that has a video.
  tv:    `<svg viewBox="0 0 24 24"><path d="M8 2.5 12 6l4-3.5 1.1 1.1L14.4 6h5.1A1.5 1.5 0 0 1 21 7.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-11A1.5 1.5 0 0 1 4.5 6h5.1L6.9 3.6zM5 8v10h14V8z"/></svg>`,
};

// ── state. What is on screen; never what is true. ───────────────────
//
// This block used to say "in memory only; this must not depend on persistence." That
// stopped being true when the crate started coming from the store: what he owns, where it
// sits and what he has played are all persisted now, and none of them are in here. What is
// left is genuinely screen state — which shelf, which cursor, which page — and losing it on
// a reload costs him nothing he had memorised.
//
// `now` is what is PLAYING. `view` is what is ON SCREEN. They were one thing, which meant the
// crate had no way to know a record was running and could not mark the sleeve it came from —
// and a four-year-old who walks away and comes back does not hold that in his head.
/**
 * `album` is the record he is LOOKING at. `state.now` is the record that is PLAYING, and they
 * are no longer the same thing: opening a sleeve does not start it, so he can look through the
 * crate while something plays without interrupting it.
 */
type View = { name: "crate" } | { name: "album"; album: Album } | { name: "admin" } | { name: "studio" } | { name: "video" } | { name: "room" };
type Shelf = "crate" | "new" | "recent" | "played" | "videos" | "spill";

const state = {
  view: { name: "crate" } as View,
  /** `track` is the row's number, or 0 while a track of this record that is not on his list plays. */
  now: null as { album: Album; track: number } | null,
  /** Polls in a row that disagreed with `now` (playback.ts `reconcile`). */
  misses: 0,
  /** His alarm is ringing (from the position poll): any press on the screen stops it. */
  alarm: false,
  /** Which surface is showing. Shelves are ADDITIONAL surfaces, never reorderings (§4.1). */
  shelf: "crate" as Shelf,
  /**
   * A cursor per shelf. Leaving the crate to look at the new shelf and coming back must not
   * cost him his place — position is the only index he has.
   */
  cursors: { crate: 0, new: 0, recent: 0, played: 0, videos: 0, spill: 0 } as Record<Shelf, number>,

  // The recent and most-played shelves used to live here, in page memory, and reset on every
  // reload. They are the store's now: `CRATE.recent` and `CRATE.played`, built from the play
  // log, so they survive the nightly reboot that used to empty them.
  page: 0,          // A
  cursor: 0,        // B and C, and the focused album in A
  focusTrack: 1,    // focused row in the number line
  playing: false,
  volume: 3,        // of 7 blocks

  // Direction of the last move, so the selection frame arrives from where the hand came.
  from: { x: 0, y: 0 },
  lastPage: 0,      // the page the crate was showing on the previous render
  lastFlipAt: 0,    // timestamp of the last page flip, to tell a deliberate flip from a scrub
  settings: { ...DEFAULT_SETTINGS } as Settings,
  admin: { unlocked: false, tab: "stats" },
  /** Parent-surface data, fetched only when the settings screen opens. null = not loaded. */
  players: null as PlayerOption[] | null,
  device: null as DeviceInfo | null,
  /** The Statistics tab: its numbers, and which window they cover (7, 30 or 0 for all time). */
  stats: null as Stats | null,
  statsDays: 30,
};

const PER_PAGE = 9;
const COLS = 3;
const VOL_STEPS = 7;

/**
 * The crate, from the store and from nowhere else.
 *
 * `null` means the store could not be reached, and the page renders §10's sleepy state and
 * keeps trying. There is deliberately no fallback data: the old loader fell back to a mock
 * set of twenty albums nobody had approved, which on the kiosk would have put them in front
 * of the child the first time the server hiccuped. An empty screen is a bad moment. The wrong
 * albums is the one failure this whole product is built to prevent.
 */
let CRATE: Crate | null = null;

/**
 * Consecutive failures. The last known crate is held through the first few, because the
 * commonest reason this call fails is a deploy: the container restarts, three fetches miss,
 * and it is back. A screen that blinks to sleep every time the server is redeployed is a
 * worse screen than one that waits — the covers are already warm and he may not even look up.
 *
 * Three misses is about thirty seconds. Past that it is not a restart, and the sleepy state is
 * the honest answer.
 */
let misses = 0;

async function fetchCrate(): Promise<void> {
  try {
    CRATE = await loadCrate();
    misses = 0;
  } catch (e) {
    misses++;
    console.warn(`[crate] ${(e as Error).message} (miss ${misses})`);
    if (misses >= 3) CRATE = null;
  }
}

/**
 * What the wall is made of: which records, in which order, with how many tracks. When this
 * changes the wall is drawn again (below); when it does not, the wall is left alone.
 */
const crateKey = (): string => (CRATE?.slots ?? []).map((a) => (a ? `${a.uri}#${a.tracks.length}` : "-")).join("|");

/**
 * Keep trying, quietly, forever.
 *
 * The kiosk boots before the server is necessarily up, and a child standing in front of a
 * sleepy screen cannot press reload — there is no reload, and there is no keyboard shortcut
 * that reaches one. Ten seconds is often enough that a server coming back is a ten-second
 * wait, and rare enough to be invisible.
 */
const asleep = () => !CRATE || CRATE.slots.length === 0;

function refreshCrate(): Promise<void> {
  const was = asleep(), before = crateKey();
  const focused = state.shelf === "played" ? null : shown()[state.cursor]?.uri ?? null;
  return fetchCrate().then(() => {
    // Redraw when it wakes or sleeps, and when the crate itself changed: a record the parent
    // withdrew or blocked stayed on his wall, open and playable, until the next reload (the
    // wall was only ever redrawn on the sleep transition). Otherwise leave it: a re-render
    // mid-flip interrupts the riffle, and one while he is choosing moves the frame under his hand.
    if (was === asleep() && before === crateKey()) return;
    if (!asleep()) warmCovers();
    crateChanged(focused);
    render();
  });
}

/**
 * The crate is a new one. Everything the page was holding from the old one is pointed at the
 * new, or let go: an open sleeve that is no longer his closes, and a record that is no longer
 * his is not shown as playing (the server refuses to start it again, playGate.ts). The frame
 * stays on the record it was on, wherever that now sits.
 */
function crateChanged(focusedUri: string | null): void {
  const find = (uri: string) => albums().find((a) => a.uri === uri) ?? null;
  if (state.view.name === "album") {
    const a = find(state.view.album.uri);
    state.view = a ? { name: "album", album: a } : { name: "crate" };
  }
  if (state.now) {
    const a = find(state.now.album.uri);
    if (a) state.now = { album: a, track: state.now.track };
    else { state.now = null; state.playing = false; POS = null; }
  }
  if (state.shelf !== "played") {
    const i = focusedUri ? shown().findIndex((a) => a?.uri === focusedUri) : -1;
    state.cursor = clampTo(i >= 0 ? i : state.cursor, shown().length);
    // Not a flip: the page he is on is where the frame is, and nothing riffles in.
    state.lastPage = Math.floor(state.cursor / PER_PAGE);
  }
}

/** Set once the first screen is drawn. Nothing below redraws a page that is still starting. */
let booted = false;

setInterval(() => {
  if (!booted) return;
  void refreshCrate();
  // What the page asked for once at boot and did not get (the server was restarting, or took
  // the connection and said nothing) is asked for again until it arrives.
  if (!SPEAKER) void speakerConfig().then((c) => { if (c && !SPEAKER) { adoptSpeaker(c); render(); } });
  if (!settingsLoaded) void loadSettings().then((s) => { if (s && !settingsLoaded) { adoptSettings(s); render(); } });
}, 10_000);

/**
 * The speaker, if there is one. `configured: false` (no player, host or token in .env) leaves
 * the page silent rather than half-wired.
 *
 * The starting volume comes from .env, mapped into blocks, so what he sees on the rail before
 * he has touched anything is what the room will actually do. VOLUME_CEILING is enforced on the
 * server; the blocks are only ever a fraction of it.
 */
/**
 * Covers that survive a reboot. §9 wants this and §3.1 explains why it might not exist: on a
 * plain-http origin from another host the browser refuses a service worker outright, and warm
 * covers are the only thing standing between a held-down arrow key and a grid of black squares.
 */
enableCoverCache();

/**
 * `null` is "not known yet", which is not "no speaker": the page was loaded while the server
 * was away. It used to stay null until the next restart, and every press was then silent but
 * logged as a play. Now it is asked for again (the ten-second loop above), and a press made
 * meanwhile is sent anyway: the server knows whether there is a speaker.
 */
let SPEAKER: SpeakerConfig | null = null;
/** Known to have no speaker at all (a dev page): presses stay on the page, as they always did. */
const silent = (): boolean => SPEAKER !== null && !SPEAKER.configured;

function adoptSpeaker(c: SpeakerConfig): void {
  SPEAKER = c;
  if (!c.configured || !(c.ceiling > 0)) return;
  // The speaker's own level when Music Assistant knows it, VOLUME_START when it does not. It
  // was always VOLUME_START, so after any reload the blocks could say 3 with the room at 6,
  // and "−" then made it louder.
  state.volume = blocksFor(typeof c.level === "number" ? c.level : c.start, c.ceiling, VOL_STEPS);
  syncStudioVolume();
}

/** The mix (the steps on screen, or KNOB BANK 2's first knob): saved for the kiosk, heard and shown at once. */
function setStudioMix(step: number): void {
  state.settings = { ...state.settings, studioMix: step };
  saveSettings({ studioMix: step });
  syncStudioVolume();
  studioScreen?.mix(step);
}

/** The pads play as loud as the record: the level his blocks give the speaker (speaker.ts levelFor). */
function syncStudioVolume(): void {
  if (!SPEAKER || !(SPEAKER.ceiling > 0)) return;
  setStudioVolume(Math.round((state.volume / VOL_STEPS) * SPEAKER.ceiling) / 100, state.settings.studioMix ?? 0, SPEAKER.ceiling / 100);
}

/**
 * Settings, from the store.
 *
 * They used to start from a hardcoded default every load, so a kiosk that reboots nightly
 * forgot the theme, the language and the numeral face every morning — and the volume ceiling
 * shown here was a local 50 whatever the server actually enforced, which made the one
 * safety-critical number in the product the least trustworthy thing on the screen.
 */
let settingsLoaded = false;

/**
 * The three things the page needs before it can draw, asked for together and none of them
 * waited on for long (store.ts, speaker.ts: every request gives up). One after the other with
 * no limit, a server that took the connection and said nothing left the page blank: nothing
 * below this line ran.
 */
{
  const [, speakerAtBoot, stored] = await Promise.all([fetchCrate(), speakerConfig(), loadSettings()]);
  if (speakerAtBoot) adoptSpeaker(speakerAtBoot);
  if (stored) {
    state.settings = { ...state.settings, ...(stored as Partial<Settings>) };
    settingsLoaded = true;
    syncStudioVolume();
  }
}

/**
 * Settings that arrived late (the ten-second loop): the same as at boot, a moment later. The
 * theme and the rotation follow, as they would have; `?theme=` still wins.
 */
function adoptSettings(stored: Record<string, unknown>): void {
  const font = new URLSearchParams(location.search).get("font");
  state.settings = { ...state.settings, ...(stored as Partial<Settings>), ...(font ? { numeralFace: state.settings.numeralFace } : {}) };
  applyNumeralFace(state.settings.numeralFace);
  settingsLoaded = true;
  syncStudioVolume();
  studioScreen?.mix(state.settings.studioMix ?? 0);
  if (!new URLSearchParams(location.search).has("theme")) {
    THEME = themeById(state.settings.theme);
    applyTheme(THEME);
  }
  scheduleRotation();
}

/**
 * Everything the crate holds, gaps included.
 *
 * `?all=1` is gone with the snapshot it belonged to. There is no "whole library" left to fall
 * back to — the store holds the approved set and nothing else, so the crate IS the curated set
 * by construction rather than by a filter that anyone could remove later.
 */
const slots = (): (Album | null)[] => CRATE?.slots ?? [];
const albums = (): Album[] => slots().filter((a): a is Album => !!a);

/**
 * Warm every sleeve into the browser cache up front, small size first.
 * The crate must never show a black square: a child navigating with a held-down arrow key
 * moves faster than the network, and an empty tile is indistinguishable from a broken one.
 * On the kiosk this becomes a service worker doing the same thing across reboots.
 */
function warmCovers(): void {
  const which = tileSize();
  for (const a of albums()) {
    if (!a.cover) continue;
    const img = new Image();
    img.decoding = "async";
    img.src = a.cover[which];
  }
}
warmCovers();

// The theme is chrome only: background, frame, buttons. It never touches the artwork, and
// it carries no position, so changing it cannot move anything the child has memorised.
// That is what makes it safe to hand him the switch.
// `?theme=` wins when present, for flipping in front of him; otherwise the parent's stored
// choice. This used to read the URL alone, so the kiosk — which opens with no query string —
// started every boot in the default theme whatever the parent had picked.
let THEME = new URLSearchParams(location.search).has("theme") ? themeFromUrl() : themeById(state.settings.theme);
applyTheme(THEME);

/**
 * The room changes on its own, if the parent asked for it (Appearance → "Bytt tema").
 *
 * Any theme but the current one, so a rotation never visibly does nothing. "Daily" lands at six
 * in the morning — the same moment the trickle puts a new record out — so he wakes up to a new
 * room and a new sleeve together, rather than to a change in the middle of a song at teatime.
 *
 * A disc he presses himself restarts the clock: his choice holds for a whole interval before
 * the room moves again. Nothing turns while the parent's settings are open, and nothing turns
 * while he is using it — a rotation that comes due mid-browse waits until he has been still for
 * a couple of minutes, so the room never changes colour under his hand. And none of it is
 * saved — the parent's stored theme stays the one a reboot comes back to.
 */
const ROTATION_MS: Record<string, number> = { "15m": 15 * 60_000, "1h": 60 * 60_000 };
let rotationTimer: ReturnType<typeof setTimeout> | undefined;

function msUntilSixAm(): number {
  const now = new Date();
  const six = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 6);
  if (six <= now) six.setDate(six.getDate() + 1);
  return six.getTime() - now.getTime();
}

/**
 * When he last touched anything. Rotation waits for stillness: it is not something he asked
 * for, so it may not happen while he is in the middle of something. A trackpad that merely moves counts — that is a hand on the machine.
 */
let lastInputAt = Date.now();
for (const ev of ["keydown", "pointerdown", "pointermove", "wheel"] as const) {
  addEventListener(ev, () => { lastInputAt = Date.now(); }, { passive: true, capture: true });
}
const idleFor = () => Date.now() - lastInputAt;
const STILL_MS = 2 * 60_000;
const GAME_STILL_MS = 10 * 60_000;

function scheduleRotation(): void {
  clearTimeout(rotationTimer);
  const mode = state.settings.themeRotation;
  const ms = mode === "1d" ? msUntilSixAm() : ROTATION_MS[mode];
  if (!ms) return;
  const due = () => {
    if (state.view.name === "admin" || idleFor() < STILL_MS) { rotationTimer = setTimeout(due, 30_000); return; }
    swapTheme(nextRotationTheme(THEME.id, Math.random()), true);
    scheduleRotation();
  };
  rotationTimer = setTimeout(due, ms);
}
scheduleRotation();


/**
 * The numeral face, applied as custom properties the track list reads.
 *
 * `?font=` is here so they can be flipped in front of the child in seconds; the parent's real
 * control is in settings, under Appearance. All three faces are self-hosted (public/fonts/),
 * because the kiosk has no WAN — a webfont link worked on every machine except the one the
 * face is being chosen for.
 */
function applyNumeralFace(id: string): void {
  for (const [k, v] of Object.entries(numeralVars(numeralFace(id)))) {
    document.documentElement.style.setProperty(k, v);
  }
}
// The parent's choice, once the settings have come: it used to be written over at every load (review D9).
state.settings.numeralFace = numeralFace(new URLSearchParams(location.search).get("font") ?? (settingsLoaded ? state.settings.numeralFace : null)).id;
applyNumeralFace(state.settings.numeralFace);

/** His disc, the keyboard theme key, or the parent: a deliberate choice restarts the rotation. */
function setTheme(t: Theme): void {
  swapTheme(t, false);
  scheduleRotation();
}

function swapTheme(t: Theme, crossfade: boolean): void {
  if (t.id === THEME.id) return;
  // A rotation the child did not ask for arrives as a slow crossfade rather than a cut; his own
  // press stays instant, because a reply should be immediate. No fade under reduced motion.
  const fade = crossfade && "startViewTransition" in document
    && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (fade) {
    (document as Document & { startViewTransition: (cb: () => void) => unknown }).startViewTransition(() => swapTheme(t, false));
    return;
  }
  THEME = t;
  applyTheme(t);
  // replaceState, not a reload: the crate must not blink, and he must not lose his place.
  const u = new URL(location.href);
  u.searchParams.set("theme", t.id);
  history.replaceState(null, "", u);
  render();
}

/**
 * The shelves — §4.1.
 *
 * "Separate shelves — new, recent, most-played — are *additional surfaces*, never reorderings
 * of the crate." That is still the whole rule, even though the crate's own order is no longer
 * append-only ON SCREEN (docs/ARCHITECTURE.md §4.1: the grid is alphabetical by artist now).
 * The internal release order — permanent, append-only, one position per album forever — is
 * untouched; a shelf is still a different window onto the same albums, with its own order and
 * its own cursor.
 *
 * Each shelf is capped at one page. A shelf you can get lost in is just a second crate, and
 * the point of a shelf is that it is a short answer to a question — what is new, what did I
 * just play, what do I play most.
 *
 * `new` USED to be the tail of the crate reversed, which was exact only because the crate's
 * own display order was append-only — the last albums added were the newest by construction.
 * That stopped being true the day the grid became alphabetical: the tail of an alphabetically
 * sorted array is "whatever sorts last by artist", not "newest". So `new` is now server-
 * computed from the permanent internal release position (`newlyReleased` in the store, sent as
 * `shelves.new`), the same way *recent* and *most-played* already are below.
 *
 * *recent* and *most-played* come from the store, not from page memory. They used to reset on
 * every reload, which on a kiosk that reboots nightly meant both were empty every morning — a
 * rail slot that is permanently inert teaches nothing except that it does not work.
 */
const SHELF_SIZE = PER_PAGE;

function shelfAlbums(shelf: Shelf): (Album | null)[] {
  switch (shelf) {
    // The crate no longer has gaps to keep — see the comment above wireCrate's swap to
    // crateAlphabetical (src/server/crate.ts). A withdrawn or still-trackless album is simply
    // absent from this array rather than rendered as an empty slot.
    case "crate":
      return slots();
    case "new":
      return CRATE?.new ?? [];
    case "recent":
      return CRATE?.recent ?? [];
    case "played":
      return CRATE?.played ?? [];
    // Videos are not records: the video shelf draws its own wall (videoWall) and counts its own.
    case "videos":
    case "spill":
      return [];
  }
}

/** The videos he can choose now: none while they are off or closed. */
/** Bedtime (night.ts): from the evening until the morning everything sleeps but his records. */
let night: Night = AWAKE;
const studioAwake = (): boolean => state.settings.studioEnabled === true && !night.asleep;
const vids = (): Video[] => (videos.on && videos.open && !night.asleep ? videos.list : []);

/** How many things the shelf he is on holds, whatever they are. */
const shelfLength = (): number =>
  state.shelf === "videos" ? vids().length : state.shelf === "spill" ? arcade.list.length : state.shelf === "played" ? billboardItems().length : shown().length;

/**
 * The shelf rail: which surface he is looking at.
 *
 * Four fixed slots, right edge, every screen, forever. A shelf with nothing on it keeps its
 * slot and goes inert rather than disappearing — a rail that grows as shelves fill would move
 * the marks he has already learned, and spatial position is the only index a pre-reader has.
 * A dim, visibly different slot is a worse control than a live one and a far better one than
 * a rail that rearranges itself.
 */
const SHELVES: { id: Shelf; icon: string; label: string }[] = [
  { id: "crate",  icon: ICON.crate, label: "Bunken" },
  { id: "new",    icon: ICON.star,  label: "Nytt" },
  { id: "recent", icon: ICON.again, label: "Nylig spilt" },
  { id: "played", icon: ICON.podium, label: "Toppliste" },
];

/**
 * The video shelf: a fifth slot, below the four, only once the parent has switched videos on
 * (Christmas, 2026). Outside the video hours, or with nothing on his list, it is there and inert,
 * like an empty shelf: it never moves the four above it.
 */
const VIDEO_SHELF = { id: "videos" as Shelf, icon: ICON.tv, label: "Videoer" };
/** The games room (games/room.ts, PROTOTYPE): the last slot, only once the parent has switched it on. */
const ARCADE_SHELF = { id: "spill" as Shelf, icon: PAD_ICON, label: "Spill" };

/** The studio: after everything else, so no slot he knows moves. It is a place, not a shelf (shelfRail). */
const STUDIO_SLOT = { icon: `<svg viewBox="0 0 24 24">${[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => `<rect x="${2 + c * 5.4}" y="${2 + r * 5.4}" width="4.2" height="4.2" rx="1.2"/>`)).join("")}</svg>`, label: "Studio" };
const studioSlot = (): boolean => state.settings.studioEnabled === true;
/** A slot that sleeps: a moon on it, and a press shows the moon large. He needs no words for it. */
function sleepingSlot(b: HTMLElement): void {
  b.dataset.night = "1";
  b.append(el(`<i class="shelf-moon" aria-hidden="true">${MOON}</i>`));
  onPress(b, moonUp);
}
function moonUp(): void {
  document.querySelector(".moonup")?.remove();
  const m = el(`<div class="moonup" aria-hidden="true">${MOON}</div>`);
  document.body.append(m);
  setTimeout(() => m.remove(), 2600);
}
function studioFromRail(): void {
  if (night.asleep) return moonUp();
  const quiet = Date.now() - lastStudioAt;
  lastStudioAt = Date.now();
  openStudio(quiet);
  light.light(studioStart());
}

/** His room (lightRoom.ts): the very last slot, once the parent has switched it on. It is awake at night too, as the switch on the wall is. */
const roomDigit = (): number => railShelves().length + (studioSlot() ? 1 : 0) + 1;
function openRoom(): void {
  light.off();
  state.view = { name: "room" };
  render();
  // From the keyboard the light stands on a lamp at once; a finger or the pointer needs none.
  if (keyed) light.light(first(".room .lamp[data-nav]") ?? first(".roomview__all"));
}

/** The slots on the rail now, top to bottom. The number on each is its key (onKey). */
const railShelves = () => [...SHELVES, ...(videos.on ? [VIDEO_SHELF] : []), ...(arcade.on ? [ARCADE_SHELF] : [])];
const shelfEmpty = (id: Shelf): boolean =>
  id === "videos" ? vids().length === 0 : id === "spill" ? night.asleep || arcade.list.length === 0 : shelfAlbums(id).every((a) => !a);

function shelfRail(): HTMLElement {
  const rail = el(`<nav class="rail rail--right" aria-label="Hyller"></nav>`);
  for (const [i, sh] of railShelves().entries()) {
    const empty = shelfEmpty(sh.id);
    const b = el(`<button class="btn shelf-btn" aria-label="${sh.label}" aria-pressed="${sh.id === state.shelf}">${sh.icon}<kbd class="keycap" aria-hidden="true">${i + 1}</kbd></button>`);
    if (sh.id === state.shelf) b.dataset.on = "1";
    if (night.asleep && (sh.id === "videos" || sh.id === "spill")) sleepingSlot(b);
    else if (empty) { b.dataset.empty = "1"; b.toggleAttribute("disabled", true); }
    else onPress(b, () => setShelf(sh.id));
    rail.append(b);
  }
  if (studioSlot()) {
    const b = el(`<button class="btn shelf-btn" aria-label="${STUDIO_SLOT.label}">${STUDIO_SLOT.icon}<kbd class="keycap" aria-hidden="true">${railShelves().length + 1}</kbd></button>`);
    if (night.asleep) sleepingSlot(b); else onPress(b, studioFromRail);
    rail.append(b);
  }
  if (hisRoom.on) {
    const b = el(`<button class="btn shelf-btn" aria-label="Rommet">${BULB}<kbd class="keycap" aria-hidden="true">${roomDigit()}</kbd></button>`);
    onPress(b, openRoom);
    rail.append(b);
  }
  return rail;
}

/**
 * What the crate is currently showing. Everything downstream reads this.
 *
 * It may contain nulls — see `shelfAlbums`. Callers must render a null as an empty tile and
 * must never compact the array.
 */
const shown = (): (Album | null)[] => shelfAlbums(state.shelf);

function setShelf(next: Shelf): void {
  if (next === state.shelf) return;
  state.cursors[state.shelf] = state.cursor;
  state.shelf = next;
  const len = next === "played" ? billboardItems().length : next === "videos" ? vids().length : next === "spill" ? arcade.list.length : shelfAlbums(next).length;
  state.cursor = Math.min(state.cursors[next], Math.max(0, len - 1));
  state.lastPage = Math.floor(state.cursor / PER_PAGE);
  state.from = { x: 0, y: 0 };
  state.view = { name: "crate" };
  render();
}

const app = document.getElementById("app")!;

const el = (html: string): HTMLElement => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};

/**
 * His controls act when the finger goes down, not when it comes up (press.ts): `render()`
 * replaces every button, and a press that straddled a redraw used to be lost. Enter and Space
 * on a focused button work as before. The parent's surfaces (the menu, settings) keep `click`.
 */
const onPress = createPress(window);
/**
 * The crate tile is about 374 CSS px wide, so the 512 px `sm` render is short of the ~748
 * device pixels a 2x screen asks for and the sleeve goes soft — in a product whose entire
 * argument is that album art deserves the resolution. The kiosk laptop is 1x and unaffected,
 * but anything shown to him on a retina screen is not.
 */
// A function declaration, not a const: warmCovers() runs at module top level, above this
// point, and a const here would be in its temporal dead zone.
function tileSize(): "sm" | "lg" { return devicePixelRatio > 1 ? "lg" : "sm"; }

const art = (a: Album, which: "sm" | "lg"): string =>
  a.cover
    // NOT lazy. Holding an arrow key outruns lazy loading and leaves black squares where
    // sleeves should be. Only nine are on screen and they are already in the warm cache.
    ? `<img src="${a.cover[which]}" alt="" decoding="async" draggable="false">`
    : coverSvg(a); // no artwork in MA — the gap should be visible, not a broken tile

/**
 * A cover whose image fails to load falls back to the procedural one rather than leaving a
 * blank tile. The kiosk has no WAN and MA can be mid-restart; a hole in the crate is worse
 * than a plain sleeve, because a hole is not tappable and the child cannot report a bug.
 */
function withImageFallback(host: HTMLElement, a: Album): void {
  const img = host.querySelector("img");
  if (!img) return;
  img.addEventListener("error", () => { host.innerHTML = coverSvg(a); host.dataset.artFailed = "1"; }, { once: true });
}

/**
 * A mouse/trackpad tilt on the now-playing cover, following the pointer.
 *
 * `host` is rebuilt fresh on every `render()` — the whole now-playing stage is a new template
 * each time, and the old one is discarded wholesale by `app.replaceChildren()` — so a listener
 * attached here dies with it. No manual teardown needed, same reasoning as `withImageFallback`
 * right above.
 *
 * Gated on `pointerType === "mouse"` per event, not on any one-time device check: a touch-
 * originated `pointermove` always reports `"touch"`, so this can never fire from touch input
 * regardless of what the input hardware turns out to be. `prefers-reduced-motion` is checked
 * live on every move for the same reason the CSS media query is live — it stays correct if the
 * setting changes mid-visit rather than only at attach time.
 */
function attachCoverTilt(host: HTMLElement): void {
  const MAX_DEG = 8;
  host.addEventListener("pointermove", (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = host.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width * 2 - 1;
    const ny = (e.clientY - r.top) / r.height * 2 - 1;
    host.style.setProperty("--tilt-x", `${(nx * MAX_DEG).toFixed(2)}deg`);
    host.style.setProperty("--tilt-y", `${(-ny * MAX_DEG).toFixed(2)}deg`);
  });
  host.addEventListener("pointerleave", () => {
    host.style.setProperty("--tilt-x", "0deg");
    host.style.setProperty("--tilt-y", "0deg");
  });
}

/**
 * A sleeve in its slot. The slot, not the button, carries focus and the lift, so the frame
 * travels with the cover instead of peeling off it.
 */
const coverEl = (a: Album, onPlay: (a: Album) => void, which: "sm" | "lg" = tileSize()): HTMLElement => {
  const b = el(`<button class="cover" aria-label="${esc(a.artist)} – ${esc(a.title)}">${art(a, which)}</button>`);
  withImageFallback(b, a);
  onPress(b, () => onPlay(a));
  const slot = el(`<div class="slot"></div>`);
  slot.append(b, frameEl(THEME));
  /**
   * The sleeve a record is currently coming from.
   *
   * He plays something, wanders off, comes back — and until now the crate told him nothing
   * about which one was running. He is four; he will not be holding it. A solid bar under the
   * sleeve, never a ring, so it cannot be confused with the selection frame, and never over
   * the artwork. §4.2 marks the playing track the same way and for the same reason: a solid
   * block of colour, not a pulse, not a glow, not an animation.
   */
  if (state.now?.album.id === a.id) slot.dataset.nowPlaying = "1";
  /**
   * A record with a music video wears a small TV. Pressing the TV plays the video; pressing the
   * sleeve still opens the record. The TV is the size of every other thing he presses.
   */
  const v = videoForRecord(a.uri);
  if (v) {
    const tv = el(`<button class="tvmark" aria-label="Se videoen">${ICON.tv}<kbd class="keycap" aria-hidden="true">V</kbd></button>`);
    onPress(tv, () => playVideo(v));
    slot.append(tv);
  }
  return slot;
};

/**
 * A withdrawn album's slot.
 *
 * §5.1: "A withdrawn album leaves its slot empty forever." The parent can take a record back,
 * but the crate must not flow up into the gap — that would move every position after it, and
 * spatial position is the only index a pre-reader has. One empty tile is cheap; re-flowing
 * costs him everything he has memorised.
 *
 * So it is drawn as a slot, not skipped: the frame still travels through it, it still takes a
 * press, and the press does nothing. It reads as a record that is out, which is exactly what
 * it is — the same thing an empty sleeve in a real crate tells you.
 */
const emptySlot = (): HTMLElement => {
  const slot = el(`<div class="slot slot--empty"><div class="cover cover--empty" aria-hidden="true"></div></div>`);
  slot.append(frameEl(THEME));
  return slot;
};

/**
 * What is selected, in words, along the bottom edge.
 *
 * Deliberately not for the child. He cannot read it and never needs to — the frame tells him
 * what is selected, and this only ever agrees with the frame. It is the same move the album
 * view already makes with track titles: small, dim, off to one side, and non-functional, so it
 * is there for whoever is standing next to him without asking anything of him.
 *
 * It lives in the bottom gutter, which §4.5 keeps clear of critical actions anyway, and it is
 * always rendered even when empty so the line below the crate never changes height.
 */
function caption(a: Album | null | undefined): HTMLElement {
  const bar = el(`<p class="caption" aria-hidden="true"></p>`);
  if (!a) return bar;
  bar.append(el(`<span class="caption__artist">${esc(a.artist.toUpperCase())}</span>`));
  bar.append(el(`<span class="caption__title">${esc(a.title)}</span>`));
  if (a.year) bar.append(el(`<span class="caption__year">${a.year}</span>`));
  return bar;
}

/**
 * The top bar: the mark, and the way in to the parent's settings.
 *
 * PRODUCT.md said the logo never appears in the child's interface — no splash, no boot screen,
 * no branding on any surface he touches. The parent overruled that, so it is here and the rule
 * is rewritten rather than left contradicting the code.
 *
 * The menu button is deliberately BELOW the 76px floor, at 44. That floor exists so the child
 * can hit the controls he needs; this is the one control he must not hit, and the same logic
 * that sets a minimum for the others sets a maximum for this. A stray press still costs
 * nothing — it opens a keypad he cannot pass, with the home target he already knows sitting in
 * its usual corner, and an idle return behind that.
 */
function topbar(): HTMLElement {
  // Mark and wordmark as one lockup, sharing a colour and an opacity so they read as a single
  // object rather than a picture next to a word. He cannot read it; it is not for him.
  const bar = el(`<div class="topbar"><span class="topbar__logo">${ICON.logo}<span class="topbar__word">Platebunken</span></span>
    <button class="topbar__menu" aria-label="Innstillinger / Settings">${ICON.menu}</button></div>`);
  bar.querySelector(".topbar__menu")!.addEventListener("click", openAdmin);
  return bar;
}

function loadStatsFor(days: number): void {
  state.statsDays = days;
  void loadStats(days).then((s) => {
    if (state.statsDays !== days) return;   // a newer window was picked while this was in flight
    state.stats = s;
    if (state.view.name === "admin" && state.admin.unlocked) render();
  });
}

function openAdmin(): void {
  state.admin = { unlocked: false, tab: state.admin.tab };
  state.view = { name: "admin" };
  render();
  // Asked for once the screen is open, never at boot: this is the one call that asks Music
  // Assistant what it has got, and it belongs to the parent's surface, not the child's.
  loadParentData();
  leaveIdleGate();
}

/** A keypad nobody types on goes back to the covers: whoever opened it by accident cannot read it. */
const GATE_MS = 30_000;
let gateTimer = 0;
function leaveIdleGate(): void {
  clearTimeout(gateTimer);
  if (state.view.name !== "admin" || state.admin.unlocked) return;
  const left = GATE_MS - idleFor();
  if (left <= 0) goHome(); else gateTimer = window.setTimeout(leaveIdleGate, left);
}

// Drawn again only when unlocked: the keypad shows none of this, and a new one forgets the digits typed.
function loadParentData(): void {
  state.players = null;
  loadStatsFor(state.statsDays);
  void Promise.all([speakerPlayers(), deviceInfo()]).then(([players, device]) => {
    state.players = players;
    state.device = device;
    if (state.view.name === "admin" && state.admin.unlocked) render();
  });
}

/** Mark a slot selected and tell its frame which way the hand just moved. */
function focusSlot(slot: HTMLElement): void {
  slot.dataset.focus = "1";
  setEntryDirection(slot, state.from.x, state.from.y);
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}
const play = (album: Album | null | undefined, track = 1, resume = false) => {
  // An empty slot. He pressed Enter on a withdrawn album's gap, which is a real thing to do
  // and must cost nothing: no sound, no error, no screen change. Silence is an answer.
  if (!album) return;
  /**
   * The only two things Music Assistant is ever asked at runtime are "give me this cover" and
   * "play this uri" (§5.1). This is the second one.
   *
   * The start track goes as its uri, and as its place on the list for a record without uris.
   * Its place, not its number minus one: a list with a gap in its numbers (1, 2, 4) has track
   * 4 third in MA's queue.
   *
   * `resume`: his Play on the record he paused (see `resumeOrPlay`).
   */
  const at = Math.max(0, album.tracks.findIndex((x) => x.n === track));
  const t = album.tracks.find((x) => x.n === track);
  /**
   * The recent and most-played shelves are built from the play log and from nothing else.
   * There is no separate tracking: what he played is what he played.
   *
   * So it is written once the server has taken the play, not when he pressed: a press the
   * server refused or never heard (a withdrawn record, no speaker, a server that was away)
   * used to be silent in the room and a play in the log. A record carried on is not a new
   * play. A page that knows it has no speaker at all logs the press, as it always did.
   */
  if (silent()) { if (!resume) recordPlay(album.uri, track); }
  else {
    void speaker.play(album.uri, state.volume, VOL_STEPS, at, t?.uri ?? undefined, resume).then((r) => {
      if (r.ok) { if (!r.resumed) recordPlay(album.uri, track); return; }
      // Nothing started. Not shown as playing for the seconds until the next poll; and if the
      // server said no because the record is no longer his, the wall should find that out now.
      // (Unless he has pressed something else since: that press is still on its way.)
      if (state.now?.album.uri === album.uri && !commandInFlight()) {
        state.now = null;
        state.playing = false;
        render();
      }
      void refreshCrate();
    });
  }
  // The optimistic local update keeps the shelf right for this session even if the write
  // does not land; the store is what makes it right tomorrow morning.
  if (CRATE && !resume) {
    CRATE.recent = [album, ...CRATE.recent.filter((a) => a.uri !== album.uri)].slice(0, SHELF_SIZE);
  }
  state.now = { album, track };
  if (!resume) state.focusTrack = track;
  state.playing = true;
  state.misses = 0;
  POS = null;
  // Deliberately does NOT change the view. Starting a record is not the same act as going to
  // look at one, and a screen that jumped on every press would take the crate away from him
  // mid-browse.
  render();
};

/**
 * His Play: carry on the record he paused, or start this one.
 *
 * It was a bare play/pause toggle whenever the sleeve was the one the page held as playing,
 * and a toggle resumes whatever queue Music Assistant last held. Now the page asks for a
 * resume only when the speaker was last seen on this very record (playback.ts `playIntent`),
 * and the server looks at MA's own queue once more before it resumes; in every other case
 * the record starts, at the track his frame is on.
 */
function resumeOrPlay(album: Album, track: number): void {
  const b = { now: state.now, playing: state.playing, misses: state.misses };
  if (playIntent(album, b, LAST_SEEN) === "resume") play(album, state.now!.track || track, true);
  else play(album, track);
}

/** His Pause. A command of its own, so a belief that is a moment old can never make it a play. */
function pause(): void {
  if (!state.now || !state.playing) return;
  state.playing = false;
  if (!silent()) void speaker.pause();
  render();
}

/**
 * Set or clear a manual like.
 *
 * Optimistic, same pattern as the recent shelf in `play()` above: the in-memory track is the
 * same object `shown()`/`state.now` already point at, so mutating it in place is enough for
 * every view that draws it to agree without a re-fetch, and the store write is fire-and-forget
 * underneath it.
 */
function toggleManualFavourite(album: Album, t: Track): void {
  t.favouriteManual = !t.favouriteManual;
  recordFavourite(album.uri, t.n, t.favouriteManual);
  render();
}

/**
 * Open a sleeve. **Does not start it.**
 *
 * This reverses "tap a cover, the record plays", at the parent's decision after watching it
 * used: tapping a cover to see what a record is would stop whatever was already playing, so
 * browsing and listening could not happen at the same time. Now the crate is a crate — you can
 * pull a sleeve out and look at it while the music keeps going — and the number line's own play
 * control, or any track row, is what starts it.
 */
const openAlbum = (album: Album | null | undefined) => {
  // The same non-event as pressing Enter on a withdrawn album's gap: no sound, no error, no
  // screen change. Silence is an answer.
  if (!album) return;
  state.focusTrack = (state.now?.album.id === album.id && state.now.track) || 1;
  state.view = { name: "album", album };
  render();
};

const goHome = () => { light.off(); state.view = { name: "crate" }; render(); };

/**
 * The record ended.
 *
 * Principle 3 says silence is a feature: a record stops, and that is what sends him back to
 * the crate. That only works if the screen goes with him. Staying on a stopped now-playing
 * screen makes an ending look like a failure, and he has no way to tell the two apart.
 *
 * So: back to the crate, with the album that just finished still selected. He lands exactly
 * where choosing happens, and the selection is the only record he has of what he just heard.
 *
 * Here it is reached by skipping past the last track. On the kiosk it is whatever Music
 * Assistant reports when the queue runs out — the same function, a different trigger.
 */
function endOfRecord(): void {
  const done = state.now?.album;
  state.now = null;
  state.playing = false;
  if (done) {
    const i = shown().findIndex((a) => a?.id === done.id);
    if (i >= 0) { state.cursor = i; state.from = { x: 0, y: 0 }; }
  }
  // Not out of the studio (review E3): he is playing, and a record that runs out under him, or
  // under a game, is no reason to take the instrument away.
  if (state.view.name !== "studio") state.view = { name: "crate" };
  render();
}

/**
 * §10, and principle 4: **the child never sees an error.**
 *
 * The store is unreachable — the server is restarting, the network is out, the container is
 * being deployed. He is four, standing in front of a screen, and every honest thing this
 * screen could tell him is a thing he cannot read and could not act on.
 *
 * So it sleeps. The theme's own emblem, dim, breathing slowly; no text, no code, no spinner
 * (a spinner is a promise, and this makes none). The rails stay where they always are because
 * they are on every screen forever and a rail that vanishes is a rail he has to relearn. The
 * page retries in the background and the crate simply appears when it can.
 *
 * What it must never do is show him something else. The loader this replaced fell back to a
 * mock set of twenty albums nobody had approved — on the kiosk, one server hiccup and they
 * were in front of him.
 */
function sleeping(): HTMLElement {
  return el(`<section class="stage sleeping" aria-hidden="true">
    <div class="sleeping__emblem">${emblemSvg(THEME)}</div>
  </section>`);
}

// ── A · Vegg — 9 covers, tap any one. Position is the index. ─────
function wall(): HTMLElement {
  // `.stage--crate` reserves the now-playing column. See the rule for why it is unconditional.
  const list = shown();
  const per = PER_PAGE, pages = Math.max(1, Math.ceil(list.length / per));
  // A crate that shrank (a record withdrawn or blocked) must not leave the frame past its end,
  // on a page that does not exist. The billboard clamps the same way.
  state.cursor = clampTo(state.cursor, list.length);
  // The page follows the focused album, so arrow keys flip pages without a separate concept.
  state.page = Math.floor(state.cursor / per);

  /**
   * The riffle. A flipped page does not appear, it arrives: nine sleeves sweep in from the
   * side the hand moved towards, column by column, nearest edge first. Flipping WAS the
   * physical act this whole thing imitates, and until now it happened instantly, which made
   * a new page indistinguishable from a redraw.
   *
   * A flip landing on top of the previous one is a scrub, not a flip — he is holding the key
   * down to get somewhere. Replaying the riffle then would leave the crate permanently
   * half-faded while he travels, so a scrub just cuts.
   */
  const flipped = state.page !== state.lastPage;
  const dir = state.page > state.lastPage ? 1 : -1;
  const at = performance.now();
  const scrubbing = flipped && at - state.lastFlipAt < 260;
  if (flipped) state.lastFlipAt = at;
  state.lastPage = state.page;

  const root = el(`<section class="stage stage--crate wall">
    <div class="wall__row"><div class="wall__grid"></div></div>
  </section>`);
  const grid = root.querySelector(".wall__grid") as HTMLElement;
  if (flipped && !scrubbing) grid.dataset.flip = dir > 0 ? "right" : "left";
  list.slice(state.page * per, state.page * per + per).forEach((a, i) => {
    const cell = a ? coverEl(a, openAlbum) : emptySlot();
    // Column order, counted from the edge the page is coming in from.
    const col = i % COLS;
    cell.style.setProperty("--d", String(dir > 0 ? COLS - 1 - col : col));
    if (state.page * per + i === state.cursor) focusSlot(cell);
    grid.append(cell);
  });

  /**
   * The flip arrows, beside the crate and pointing the way they take you.
   *
   * They replaced two things at once: a pair of buttons parked in the bottom corners, and the
   * crate-depth rails that stood where these do now. The rails were honest — thickness you see
   * rather than count — but honest is not the bar. He is four, and an arrow on the left edge
   * pointing left is the most direct statement this interface can make. A stack of sleeve
   * edges asks him to work out what it means. It only ever meant "there is more that way".
   *
   * They still go to nothing at the ends of the crate, which is what keeps the silent stop
   * legible rather than merely dead — that part of the rails was worth keeping.
   *
   * Laid out beside the grid rather than pinned to the window, so they sit next to the covers
   * at any width instead of drifting out into the margin or onto them.
   */
  const row = root.querySelector(".wall__row")!;
  const prev = el(`<button class="btn btn--lg flip" aria-label="Forrige side">${ICON.left}</button>`);
  const next = el(`<button class="btn btn--lg flip" aria-label="Neste side">${ICON.right}</button>`);
  prev.toggleAttribute("disabled", state.page === 0);
  next.toggleAttribute("disabled", state.page >= pages - 1);
  onPress(prev, () => { moveCursor(-per); });
  onPress(next, () => { moveCursor(per); });
  row.prepend(prev);
  row.append(next);
  return root;
}

// ── his music videos (videoRoom.ts) ─────────────────────────────
//
// The same wall as his records: nine to a page, the arrows beside it, left and right flip. A
// video on one of his records wears the sleeve; the focused tile previews itself after a beat.

function videoWall(): HTMLElement {
  const list = vids();
  const per = PER_PAGE, pages = Math.max(1, Math.ceil(list.length / per));
  state.cursor = clampTo(state.cursor, list.length);
  state.page = Math.floor(state.cursor / per);
  const flipped = state.page !== state.lastPage;
  const dir = state.page > state.lastPage ? 1 : -1;
  state.lastPage = state.page;
  const root = el(`<section class="stage stage--crate wall videowall">
    <div class="wall__row"><div class="wall__grid"></div></div>
  </section>`);
  const grid = root.querySelector(".wall__grid") as HTMLElement;
  if (flipped) grid.dataset.flip = dir > 0 ? "right" : "left";
  let focused: { slot: HTMLElement; v: Video } | null = null;
  list.slice(state.page * per, state.page * per + per).forEach((v, i) => {
    const b = el(`<button class="cover cover--video" aria-label="${esc(v.artist)} – ${esc(v.title)}">${tileHtml(v, ICON.tv, ICON.star)}</button>`);
    onPress(b, () => { state.cursor = state.page * per + i; playVideo(v); });
    const slot = el(`<div class="slot slot--video"></div>`);
    slot.append(b, frameEl(THEME));
    const col = i % COLS;
    slot.style.setProperty("--d", String(dir > 0 ? COLS - 1 - col : col));
    if (state.page * per + i === state.cursor) { focusSlot(slot); focused = { slot, v }; }
    grid.append(slot);
  });
  const row = root.querySelector(".wall__row")!;
  const prev = el(`<button class="btn btn--lg flip" aria-label="Forrige side">${ICON.left}</button>`);
  const next = el(`<button class="btn btn--lg flip" aria-label="Neste side">${ICON.right}</button>`);
  prev.toggleAttribute("disabled", state.page === 0);
  next.toggleAttribute("disabled", state.page >= pages - 1);
  onPress(prev, () => { moveCursor(-per); });
  onPress(next, () => { moveCursor(per); });
  row.prepend(prev);
  row.append(next);
  // After it is in the page: the preview needs its tile connected.
  if (focused) { const f = focused as { slot: HTMLElement; v: Video }; queueMicrotask(() => startPreview(f.slot, f.v)); }
  return root;
}

// ── the games room (games/room.ts, PROTOTYPE) ───────────────────
//
// His wall again, nine to a page, so the hand he knows works here too; the boxes stand on a lit
// shelf in their console's colour, each with its console drawn under it. A press leaves for the
// play page (the record pauses first: one sound at a time).

const ARCADE_CURSOR = "platebunken.arcade.cursor";
function restoreArcadeCursor(): void {
  const id = Number(sessionStorage.getItem(ARCADE_CURSOR));
  const i = arcade.list.findIndex((g) => g.id === id);
  if (i >= 0) { state.cursors.spill = i; if (state.shelf === "spill") state.cursor = i; }
}

function arcadeWall(): HTMLElement {
  const list = arcade.list;
  const per = PER_PAGE, pages = Math.max(1, Math.ceil(list.length / per));
  state.cursor = clampTo(state.cursor, list.length);
  state.page = Math.floor(state.cursor / per);
  const flipped = state.page !== state.lastPage;
  const dir = state.page > state.lastPage ? 1 : -1;
  state.lastPage = state.page;
  const root = el(`<section class="stage stage--crate wall arcadewall">
    <div class="wall__row"><div class="wall__grid"></div></div>
  </section>`);
  const grid = root.querySelector(".wall__grid") as HTMLElement;
  if (flipped) grid.dataset.flip = dir > 0 ? "right" : "left";
  list.slice(state.page * per, state.page * per + per).forEach((g, i) => {
    const art = consoleArt(g.platform);
    const pic = g.cover ? `<img class="gtile__bg" src="${esc(g.cover)}" alt="" decoding="async" draggable="false"><img class="gtile__box" src="${esc(g.cover)}" alt="" decoding="async" draggable="false">`
      : `<span class="gtile__none">${PAD_ICON}</span>`;
    const b = el(`<button class="cover cover--game" aria-label="${esc(g.name)}"><span class="gtile" style="--console:${art.color}">${pic}${boxMarks(g)}<span class="gtile__console" aria-hidden="true">${art.svg}</span><span class="gtile__go" aria-hidden="true">${ICON.play}</span></span></button>`);
    b.querySelectorAll<HTMLElement>("img").forEach((img) => img.addEventListener("error", () => { if (img.matches(".game-was")) img.remove(); else b.querySelector(".gtile")!.classList.add("gtile--nopic"); }, { once: true }));
    onPress(b, () => { state.cursor = state.page * per + i; launchGame(g); });
    const slot = el(`<div class="slot slot--game"></div>`);
    slot.append(b, frameEl(THEME));
    const col = i % COLS;
    slot.style.setProperty("--d", String(dir > 0 ? COLS - 1 - col : col));
    if (state.page * per + i === state.cursor) focusSlot(slot);
    grid.append(slot);
  });
  const row = root.querySelector(".wall__row")!;
  const prev = el(`<button class="btn btn--lg flip" aria-label="Forrige side">${ICON.left}</button>`);
  const next = el(`<button class="btn btn--lg flip" aria-label="Neste side">${ICON.right}</button>`);
  prev.toggleAttribute("disabled", state.page === 0);
  next.toggleAttribute("disabled", state.page >= pages - 1);
  onPress(prev, () => { moveCursor(-per); });
  onPress(next, () => { moveCursor(per); });
  row.prepend(prev);
  row.append(next);
  return root;
}

/** The parent's line under the wall: the game's name. He never needs to read it. */
function arcadeCaption(g: ArcadeGame | undefined): HTMLElement {
  const bar = el(`<p class="caption" aria-hidden="true"></p>`);
  if (!g) return bar;
  bar.append(el(`<span class="caption__artist">${esc(g.platformName.toUpperCase())}</span>`));
  bar.append(el(`<span class="caption__title">${esc(g.name)}</span>`));
  return bar;
}

let launching = false;
/** Off to the play page. The record pauses first, and the box he pressed comes forward as he goes. */
function launchGame(g: ArcadeGame): void {
  if (launching) return;
  if (night.asleep) return moonUp();
  launching = true;
  sessionStorage.setItem(ARCADE_CURSOR, String(g.id));
  if (state.playing && state.now) pause();
  app.querySelector('.slot--game[data-focus="1"]')?.classList.add("is-launching");
  document.body.classList.add("is-leaving-for-game");
  setTimeout(() => location.assign(playHref(g.id)), 320);
}

/** The parent's line under the wall: who and what. He cannot read it and never needs to. */
function videoCaption(v: Video | undefined): HTMLElement {
  const bar = el(`<p class="caption" aria-hidden="true"></p>`);
  if (!v) return bar;
  bar.append(el(`<span class="caption__artist">${esc(v.artist.toUpperCase())}</span>`));
  bar.append(el(`<span class="caption__title">${esc(v.title)}</span>`));
  return bar;
}

let player: Player | null = null;
/** The film goes down a little while he speaks into the microphone, and comes back (micTick). */
let micDuck = 1;
/** His record was playing when the video started: it carries on when the video is done. */
let resumeRecord = false;

/**
 * Play a video, full screen. His record pauses under it (one sound at a time, and the video's is
 * the one he chose) and carries on after, unless he picks something else at the end.
 */
function playVideo(v: Video): void {
  // A film plays to its end after bedtime, and is not followed by another.
  if (night.asleep) { if (player) closeVideo(); return moonUp(); }
  player?.stop();
  if (state.playing && state.now) { resumeRecord = true; pause(); }
  player = createPlayer(v, {
    el, onPress,
    icons: { home: ICON.home, play: ICON.play, pause: ICON.pause, again: ICON.again, next: ICON.next, tv: ICON.tv },
    // The pads' curve, not the plain fraction: at half volume a video was some 10 dB louder than
    // the pads and further still above the record, so turning the speaker down for a video made
    // the next record too quiet to hear (kiosk-1, Christmas Eve, 2026).
    volume: () => { const top = (SPEAKER?.ceiling ?? 50) / 100; return micDuck * volumeGain((state.volume / VOL_STEPS) * top, 0, top); },
    touch: () => { lastInputAt = Date.now(); },
    onAgain: () => playVideo(v),
    onNext: (n) => { const i = vids().findIndex((x) => x.id === n.id); if (i >= 0) state.cursor = i; playVideo(n); },
    onRecord: (r) => playRecordOf(r),
    loudest: () => { const top = (SPEAKER?.ceiling ?? 50) / 100; return volumeGain(top, 0, top); },
    onClose: () => closeVideo(),
  });
  const i = vids().findIndex((x) => x.id === v.id);
  if (i >= 0 && state.shelf === "videos") state.cursor = i;
  state.view = { name: "video" };
  render();
}

/** Back to the video shelf, and his record on again if the video had paused it. */
function closeVideo(): void {
  player?.stop();
  player = null;
  // Back to the shelf he was on: the video shelf, or the crate if he came from a record's TV.
  state.view = { name: "crate" };
  const carryOn = resumeRecord && state.now;
  resumeRecord = false;
  if (carryOn && state.now) resumeOrPlay(state.now.album, state.now.track || 1);
  else render();
}

/** "The record" at the end of a video: it plays, and its sleeve opens, as from the crate. */
function playRecordOf(r: VideoRecord): void {
  const a = albums().find((x) => x.uri === r.uri);
  player?.stop();
  player = null;
  resumeRecord = false;
  if (!a) { state.view = { name: "crate" }; render(); return; }
  state.focusTrack = 1;
  state.view = { name: "album", album: a };
  play(a, 1);
}

// ── the billboard ───────────────────────────────────────────────
//
// The fourth rail slot. It was the most-played shelf — nine covers in most-played order, a
// grid that looked exactly like every other grid — and is now a chart: his top records on the
// left, his top tracks on the right, each ranked, each with a bar as long as its plays.
//
// It is a picture of what he already did, never a target. There is no score he can raise by
// pressing anything here, no "you played 12 times!", no movement up or down announced: the
// bars are drawn, not counted, and the only numerals are the ranks and the track numbers he
// already reads on the number line. A record tapped here opens, the same as in the crate; a
// track tapped here opens its record and starts that track, the same as on the number line.
//
// Seven rows a side, because seven rows of covers fit on the kiosk with nothing to scroll.
const BB_ROWS = 7;

/** The billboard as one flat list for the cursor: records first, then tracks. */
function billboardItems(): ({ kind: "album"; album: Album; plays: number } | { kind: "track"; album: Album; n: number; plays: number })[] {
  const bb = CRATE?.billboard ?? { albums: [], tracks: [] };
  return [
    ...bb.albums.slice(0, BB_ROWS).map((r) => ({ kind: "album" as const, ...r })),
    ...bb.tracks.slice(0, BB_ROWS).map((r) => ({ kind: "track" as const, ...r })),
  ];
}

function billboard(): HTMLElement {
  const items = billboardItems();
  const albumsN = items.filter((i) => i.kind === "album").length;
  const root = el(`<section class="stage stage--crate billboard">
    <ol class="bb bb--albums" aria-label="Topplater"></ol>
    <ol class="bb bb--tracks" aria-label="Toppspor"></ol>
  </section>`);
  const cols = [root.querySelector(".bb--albums")!, root.querySelector(".bb--tracks")!];
  const top = [
    Math.max(1, ...items.filter((i) => i.kind === "album").map((i) => i.plays)),
    Math.max(1, ...items.filter((i) => i.kind === "track").map((i) => i.plays)),
  ];
  state.cursor = Math.min(state.cursor, Math.max(0, items.length - 1));

  items.forEach((it, i) => {
    const side = it.kind === "album" ? 0 : 1;
    const rank = it.kind === "album" ? i + 1 : i - albumsN + 1;
    // A bar never shorter than a sliver: the bottom of the chart is still on the chart.
    const share = Math.max(0.08, it.plays / top[side]!);
    const label = it.kind === "album"
      ? `${esc(it.album.artist)} – ${esc(it.album.title)}`
      : `${esc(it.album.artist)} – ${it.n}`;
    // Ranks only on the record side. On the track side the one numeral is the TRACK number —
    // the same one he presses on the number line — and a rank printed beside it ("2 1") would
    // put two numbers side by side for a child who is learning what one of them means. The
    // order and the bar already say which is on top.
    const row = el(`<li class="bb__row"><button class="bb__item" aria-label="${label}">
      ${it.kind === "album" ? `<span class="bb__rank">${rank}</span>` : ""}
      <span class="bb__art">${art(it.album, "sm")}</span>
      ${it.kind === "track" ? `<span class="bb__n">${it.n}</span>` : ""}
      <span class="bb__bar"><span style="--share:${share.toFixed(3)}"></span></span>
    </button></li>`);
    withImageFallback(row.querySelector(".bb__art") as HTMLElement, it.album);
    const b = row.querySelector(".bb__item") as HTMLElement;
    if (i === state.cursor) b.dataset.focus = "1";
    if (state.now?.album.id === it.album.id && (it.kind === "album" || state.now.track === it.n)) b.dataset.nowPlaying = "1";
    onPress(b, () => { state.cursor = i; activateBillboard(); });
    cols[side]!.append(row);
  });
  return root;
}

/** Enter on the billboard: a record opens; a track opens its record and starts that track. */
function activateBillboard(): void {
  const it = billboardItems()[state.cursor];
  if (!it) return;
  openAlbum(it.album);
  if (it.kind === "track") play(it.album, it.n);
}

/**
 * Arrows on the billboard. Up and down walk a column and stop at its ends; left and right
 * cross to the same rank in the other column, or its last row if that one is shorter.
 */
function moveBillboard(dx: number, dy: number): boolean {
  const items = billboardItems();
  const albumsN = items.filter((i) => i.kind === "album").length;
  const tracksN = items.length - albumsN;
  const inTracks = state.cursor >= albumsN;
  const row = inTracks ? state.cursor - albumsN : state.cursor;
  if (dy !== 0) {
    const next = row + dy, len = inTracks ? tracksN : albumsN;
    if (next < 0 || next >= len) return false;
    state.cursor = (inTracks ? albumsN : 0) + next;
  } else {
    if ((dx > 0) === inTracks) return false;                 // already on that side
    const len = dx > 0 ? tracksN : albumsN;
    if (len === 0) return false;
    state.cursor = (dx > 0 ? albumsN : 0) + Math.min(row, len - 1);
  }
  render();
  return true;
}

// ── now playing ─────────────────────────────────────────────────
//
// Cover, band name, and the track list — visible, not behind a key. It was moved to a screen
// of its own and reached with up or down, which was wrong twice over: a four-year-old has no
// reason to guess that a key opens something, and the list is most of what the screen is FOR.
// If it is worth having it is worth showing.
//
// §4.3 asked for a near-fullscreen cover and no list. That was written before anyone watched a
// child use it. The list stays; the cover gives up some size for it.
function albumView(album: Album, track: number): HTMLElement {
  const root = el(`<section class="stage np">
    <div class="np__art"><div class="cover" id="np-art">${art(album, "lg")}</div></div>
    <div class="np__side">
      <h1 class="np__artist">${esc(album.artist.toUpperCase())}</h1>
      <div class="tracks-wrap">
        <div class="tracks__pager">
          <button class="btn tracks__page tracks__page--up" aria-label="Lenger opp" disabled>${ICON.chevron}</button>
          <button class="btn tracks__page tracks__page--down" aria-label="Lenger ned" disabled>${ICON.chevron}</button>
        </div>
        <ol class="tracks" data-album="${esc(album.id)}" data-marks="${state.settings.favouritesShown ? 1 : 0}"></ol>
      </div>
      <div class="transport"></div>
    </div>
  </section>`);
  withImageFallback(root.querySelector("#np-art") as HTMLElement, album);
  attachCoverTilt(root.querySelector("#np-art") as HTMLElement);

  // The number line — §4.2. One straight, evenly spaced column. The geometry carries the
  // measured effect, not the numerals, so this is never a wheel, arc, ring, carousel or grid.
  // True track numbers, 1..n, no truncation and no renumbering: accuracy is what makes it
  // learnable. No pips beside the numerals — subitizing range at 42-57 months is 2.8, and the
  // row's position in the column already is the magnitude cue.
  //
  // There is no empty state here, and there must not be one. This screen used to print
  // "Music Assistant returned no tracks for this album" — in English, at a four-year-old who
  // cannot read — for every album approved at /admin, because nothing but the seed ever
  // cached a track list. An album with no number line is now simply never shown: the server
  // holds it back from the crate (`release`) or draws its slot empty (`wireCrate`), so the
  // only records that reach this function are records that can be played.
  const list = root.querySelector(".tracks")!;
  for (const t of album.tracks) {
    /**
     * The mark for a track he keeps choosing — §4.2's number line, and nothing else about it
     * changes. It is drawn AFTER the title, at the quiet end of the row, so the numeral still
     * leads and the column still reads as a straight evenly-spaced line. It never reorders and
     * never reflows: an album he has played to death looks exactly like one he has not, except
     * that two of the rows carry a small shape.
     *
     * Derived, never declared — the algorithmic mark. A second, MANUAL mark now exists
     * alongside it (`.track__like`, below): a later, deliberate reversal of "there is no like
     * button and there must not be one", scoped to reach him through the kiosk's own trackpad.
     */
    const fav = t.favourite && state.settings.favouritesShown
      ? `<span class="track__fav">${markSvg(state.settings.favouriteMark)}</span>`
      : "";
    const row = el(`<li class="track-row"><button class="track" aria-current="${t.n === track}" data-focus="${t.n === state.focusTrack ? 1 : 0}">
      <span class="track__n">${t.n}</span><span class="track__t">${esc(t.title)}</span>${fav}</button></li>`);
    // In a list that scrolls: a finger acts on the click (it may be dragging the list), the
    // trackpad on the way down (press.ts).
    onPress(row.querySelector(".track") as HTMLButtonElement, () => play(album, t.n), { scrolls: true });

    /**
     * The like button is a SIBLING of `.track`, never a child of it: a second independently-
     * clickable control cannot nest inside a `<button>` — invalid HTML, and browsers reparent
     * it out from under you. Present on every row whenever marks are shown at all, liked or
     * not, for the same reason `.track__fav`'s column is reserved unconditionally: liking a
     * track must never shift any row's width.
     */
    if (state.settings.favouritesShown) {
      const liked = t.favouriteManual;
      const like = el(`<button class="track__like" data-nav="like-${t.n}" aria-pressed="${liked}" aria-label="Lik">${markSvg(state.settings.manualFavouriteMark)}</button>`);
      onPress(like as HTMLButtonElement, () => toggleManualFavourite(album, t), { scrolls: true });
      row.append(like);
    }
    list.append(row);
  }

  /**
   * More of the list, up and down: two buttons beside it, each a full target.
   *
   * These were two small chevrons that looked like controls and did nothing. They only said
   * that the list went on, and with a trackpad that has no scroll gesture the tracks past the
   * fold could not be reached at all. Now a press moves the list by the rows that fit, less
   * one, so the last row he saw is the first he sees next.
   *
   * They stand beside the list as the flip arrows stand beside the crate, and like those they
   * go to nothing where there is nothing that way: the space stays, so nothing moves when one
   * appears. A press scrolls the list itself and redraws nothing.
   *
   * `list.scrollHeight`/`clientHeight` read as 0/0 on a node that is not yet connected to the
   * document, and `root` is still detached here — `render()` is what appends it, after this
   * function returns. `queueMicrotask` runs after that synchronous append, in the same render
   * pass, so the first measurement is already accurate rather than a guess that self-corrects
   * on the next scroll.
   */
  const up = root.querySelector(".tracks__page--up") as HTMLButtonElement;
  const down = root.querySelector(".tracks__page--down") as HTMLButtonElement;
  const updatePager = () => {
    const overflows = list.scrollHeight > list.clientHeight + 1;
    up.disabled = !(overflows && list.scrollTop > 0);
    down.disabled = !(overflows && list.scrollTop < list.scrollHeight - list.clientHeight - 1);
  };
  const page = (dir: number) => {
    const row = list.querySelector("li")?.getBoundingClientRect().height || list.clientHeight;
    const rows = Math.max(1, Math.floor(list.clientHeight / row) - 1);
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({ top: dir * rows * row, behavior: smooth ? "smooth" : "auto" });
  };
  onPress(up, () => page(-1));
  onPress(down, () => page(1));
  list.addEventListener("scroll", updatePager);
  queueMicrotask(updatePager);

  /**
   * The transport: back, play, pause, forward. Four buttons, each with one meaning that never
   * changes.
   *
   * This was one button that showed play or pause depending on state, which is the convention
   * everywhere and is wrong here. Principle 2 — nothing he has memorised ever moves — applies
   * to meaning as much as to position: a control whose symbol swaps under his finger is two
   * controls sharing a place, and at four he is learning the shape, not reading the state. Two
   * buttons that are always themselves cost one extra target and remove the guessing.
   *
   * The inactive one is dimmed rather than removed, so the row never reflows and both stay
   * where he left them.
   */
  const tp = root.querySelector(".transport")!;
  const mine = state.now?.album.id === album.id;
  const sounding = mine && state.playing;

  /**
   * Back and forward belong to the record that is PLAYING, so on any other sleeve they are
   * dim. They used to act from every sleeve: with one record playing and another open, forward
   * skipped the playing one and marked the open one as playing.
   */
  const back = el(`<button class="btn btn--lg" aria-label="Forrige spor">${ICON.prev}</button>`) as HTMLButtonElement;
  back.disabled = !mine;
  onPress(back, prevTrack);

  const go = el(`<button class="btn btn--lg btn--play" aria-label="Spill">${ICON.play}</button>`) as HTMLButtonElement;
  go.disabled = sounding;
  // Not merely "resume". If this record is not the one playing, the play button starts THIS
  // one — which is the whole way a record begins now that a cover tap no longer starts it.
  onPress(go, () => resumeOrPlay(album, state.focusTrack || 1));

  const halt = el(`<button class="btn btn--lg" aria-label="Pause">${ICON.pause}</button>`) as HTMLButtonElement;
  halt.disabled = !sounding;
  onPress(halt, pause);

  const skip = el(`<button class="btn btn--lg" aria-label="Neste spor">${ICON.next}</button>`) as HTMLButtonElement;
  skip.disabled = !mine;
  onPress(skip, skipTrack);

  tp.append(back, go, halt, skip);
  return root;
}

/**
 * Back one track, asked of Music Assistant rather than recomputed here.
 *
 * MA owns the queue and is the only thing that knows where in the record it actually is: the
 * page's `state.now.track` is a copy, and autoplay moves the real one underneath it. Pressing
 * back at track 1 is a non-event rather than an error — half of all presses miss, and every
 * miss must be harmless.
 *
 * What is drawn at once is what MA will do (playback.ts `previousRow`): it starts the track
 * over once it is five seconds in, and only steps back before that. The page used to step the
 * light back every time, and was wrong for most presses until the next poll.
 */
function prevTrack(): void {
  const now = state.now;
  if (!now) return;
  const elapsed = POS ? POS.p.elapsedSec + (POS.p.playing ? (performance.now() - POS.at) / 1000 : 0) : null;
  if (!silent()) void speaker.previous();
  // A page with no speaker has no clock to ask: there, back is a step back, as it was.
  const to = previousRow(now.album, now.track, silent() ? 0 : elapsed);
  if (to !== now.track) {
    state.now = { album: now.album, track: to };
    state.focusTrack = to;
  }
  state.misses = 0;
  POS = null;
  render();
}

/**
 * What is playing, on the crate screen — bottom left, out of the covers' way.
 *
 * "It is hard to tell what is playing" was the first thing said after real use, and it became
 * true the moment a cover tap stopped starting the record: browsing and listening are separate
 * now, so the crate has to carry the answer to *what is on* without being asked.
 *
 * The sleeve is the answer, not a title. He cannot read, and he already knows this record BY
 * its cover — so the cover is both the statement and the way back into it: tapping it opens
 * that record's number line.
 *
 * Drawn small and hit large. The glyphs sit on a 52 px disc so the bar stays a footnote beside
 * nine covers, while every control keeps the full 76 px target the crate is built on — half of
 * all taps miss at this age, and a miss here must land on another button rather than on nothing.
 */
function nowBar(): HTMLElement {
  const now = state.now;

  /**
   * Stacked, after the Qobuz reference the parent gave: the sleeve on top, the transport under
   * it, and the output device named at the foot. The sleeve is the largest thing in the panel
   * because it is the part he reads.
   *
   * The speaker line is the one piece of text on the child's screen, and it is there for the
   * parent — he cannot read it and never needs to. It answers "why can I not hear anything",
   * which until now could only be answered from the settings screen behind the keypad.
   */
  const out = state.settings.playerName;
  const bar = el(`<aside class="nowbar" aria-label="Spilles nå" data-idle="${now ? 0 : 1}">
    <button class="nowbar__art" aria-label="Vis platen som spilles"${now ? "" : " disabled"}>
      ${now
        ? `<span class="cover">${art(now.album, "sm")}</span>`
        // Nothing has played yet. The mark, dim — a shape that belongs here rather than a
        // hole, and one that cannot be mistaken for a record he owns.
        : `<span class="nowbar__empty" aria-hidden="true">${ICON.logo}</span>`}
    </button>
    <div class="nowbar__ctl"></div>
    <p class="nowbar__out" title="${esc(out ?? "")}">
      <span class="nowbar__outIcon" aria-hidden="true">${ICON.out}</span>
      <span class="nowbar__outName">${esc(out ?? "Ingen høyttaler")}</span>
    </p>
  </aside>`);

  if (now) onPress(bar.querySelector(".nowbar__art") as HTMLButtonElement, () => openAlbum(now.album));

  /**
   * The four controls are drawn whether or not anything is playing, and are inert when nothing
   * is. They are part of the furniture of the screen, not something that appears with the
   * music: a control that is only there sometimes is a control he has to find again each time,
   * and at four the way he finds anything is by remembering where it was.
   */
  const ctl = bar.querySelector(".nowbar__ctl")!;
  const btn = (cls: string, label: string, icon: string, enabled: boolean, onClick: () => void) => {
    const b = el(`<button class="btn btn--sm ${cls}" aria-label="${label}">${icon}</button>`) as HTMLButtonElement;
    b.disabled = !enabled;
    if (enabled) onPress(b, onClick);
    return b;
  };

  /**
   * Row order is the grouping, not the reading order of the album view's transport.
   *
   * Play and pause are one pair — sound on, sound off — and back and forward are another. Laid
   * out row-major as back/play then pause/forward, the 2x2 split both pairs across two lines and
   * put the two halves of the same decision diagonally apart. Pairs stay on their own line: the
   * thing he presses most on top, the two that move within a record beneath.
   */
  ctl.append(
    btn("btn--play", "Spill", ICON.play, Boolean(now) && !state.playing, () => { if (now) resumeOrPlay(now.album, now.track || 1); }),
    btn("", "Pause", ICON.pause, Boolean(now) && state.playing, pause),
    btn("", "Forrige spor", ICON.prev, Boolean(now), prevTrack),
    btn("", "Neste spor", ICON.next, Boolean(now), skipTrack),
  );
  return bar;
}

/**
 * How far into the track he is — a bar that fills along the bottom of the playing row.
 *
 * Length as geometry, the same idea as the number line itself: no clock, no "2:31", nothing to
 * read. A long song is a slow bar and a short one a quick bar, and that is the whole lesson.
 *
 * The position comes from Music Assistant through `/api/speaker/position`, never from a timer the
 * page started on its own: a guess would drift through every pause, buffer and parent pressing
 * pause in Home Assistant, and a bar that lies is worse than none. Polled every couple of
 * seconds; between polls the bar is ONE compositor transition of `transform`, which the old
 * i915 does for free, rather than a frame loop.
 *
 * The same answer is how the page knows what is on AT ALL (playback.ts). It used to be asked
 * only while the page already held a record as playing, and was believed only about that
 * record: so sound the page had not started itself (after a reload, his alarm, a parent) played
 * with the now-playing bar idle and Pause dead, and a record that ran out never ended on screen.
 * It is asked always now, whoever started the sound; a record from his crate is adopted, and
 * nothing else is ever shown. It is not believed in the few seconds after the page itself sent
 * a command the poll may not have seen yet, nor while one is still on its way.
 *
 * Two more things ride on the answer: the speaker's level, so the blocks show what the room
 * does, and whether his alarm is ringing.
 */
let POS: { p: SpeakerPosition; at: number } | null = null;
/** The last thing the speaker was seen on, kept through "nothing playing": for `playIntent`. */
let LAST_SEEN: SpeakerPosition | null = null;
/** When he last stopped playing the studio: the record's level is on its way back for a moment. */
let duckedAt = 0;

async function pollPosition(): Promise<void> {
  if (!booted || silent() || state.view.name === "admin") { POS = null; return; }
  const r = await speakerNow();
  if (r === undefined) return;            // the ask failed: keep drawing what we had
  const settled = commandsSettled(GRACE_MS);
  let redraw = false;

  if (r.alarm && !state.alarm) stopMic();
  state.alarm = r.alarm;

  // The blocks follow the speaker: after a reload, the alarm's fade, the parent's phone. Not
  // while the record is turned down under him on purpose (duck), nor just after, while it comes
  // back up. In the other modes nothing but a hand moves the volume, in the studio too (review E8).
  const ducked = (state.settings.studioRecordMode ?? "mix") === "duck" && (studioActive() || Date.now() - duckedAt < 6000);
  if (SPEAKER && r.ceiling && r.ceiling !== SPEAKER.ceiling) { SPEAKER = { ...SPEAKER, ceiling: r.ceiling }; syncStudioVolume(); }
  if (settled && r.volume !== null && SPEAKER && SPEAKER.ceiling > 0 && !ducked) {
    const blocks = blocksFor(r.volume, SPEAKER.ceiling, VOL_STEPS);
    if (blocks !== state.volume) { state.volume = blocks; redraw = true; syncStudioVolume(); }
  }
  // The film as well: turned down from a phone, or a lower limit in /admin, holds from now and not from his next press.
  player?.setVolume();

  const p = r.position;
  if (p) LAST_SEEN = p;
  const was = state.now;
  const v = reconcile({ now: was, playing: state.playing, misses: state.misses }, p, slots(), settled);
  state.misses = v.misses;
  if (v.ended) { POS = null; endOfRecord(); return; }

  const sameAlbum = v.now?.album.uri === was?.album.uri;
  if (!sameAlbum || v.now?.track !== was?.track) {
    // The focused row follows the music only if it was on the old playing row; if he has
    // walked the cursor elsewhere, it stays where his hand put it.
    if (v.now && was && sameAlbum && v.now.track > 0 && state.focusTrack === was.track) state.focusTrack = v.now.track;
    state.now = v.now;
    // The crate wall does not draw track numbers, so a track change there is not a reason
    // to rebuild the grid under his hand. The billboard and the album view do draw them.
    // Another record, or none, is drawn everywhere: the sleeve's mark and the now-playing bar.
    if (!sameAlbum || state.view.name === "album" || state.shelf === "played") redraw = true;
  }
  // Play/pause is drawn on every child screen, so a pause from elsewhere always redraws.
  if (v.playing !== state.playing) { state.playing = v.playing; redraw = true; }

  POS = p && state.now && albumOf([state.now.album], p) ? { p, at: performance.now() } : null;
  if (redraw) render(); else paintProgress();
}
setInterval(() => { void pollPosition(); }, 2_000);

function paintProgress(): void {
  const row = app.querySelector<HTMLElement>('.track[aria-current="true"]');
  if (!row) return;
  let bar = row.querySelector<HTMLElement>(".track__progress");
  const now = state.now;
  const p = POS?.p;
  // Only on the row MA says is playing: by the track's uri, as the light itself is found.
  const ok = p && now && now.track > 0 && trackOf(now.album, p) === now.track;
  if (!ok) { bar?.remove(); return; }
  if (!bar) {
    bar = el(`<span class="track__progress" aria-hidden="true"></span>`);
    row.append(bar);
  }
  const elapsed = p.elapsedSec + (p.playing ? (performance.now() - POS!.at) / 1000 : 0);
  const frac = Math.min(1, Math.max(0, elapsed / p.durationSec));
  bar.style.transition = "none";
  bar.style.transform = `scaleX(${frac})`;
  if (p.playing && frac < 1) {
    void bar.offsetWidth;                 // commit the start before the transition begins
    bar.style.transition = `transform ${(p.durationSec - elapsed).toFixed(2)}s linear`;
    bar.style.transform = "scaleX(1)";
  }
}

/**
 * Skip forward, on the record that is playing.
 *
 * The light moves to the next row of his list at once. What happens at the END is not the
 * page's to decide: his list can be shorter than Music Assistant's queue (a second disc), and
 * MA's own "next" does nothing on the last track, so the page used to go back to the crate
 * while the sound carried on with every control dead. The server looks at MA's queue: on its
 * last track it stops the speaker and says `ended`, and only then is the record over here.
 * A page with no speaker ends at the end of its own list, as it did.
 */
function skipTrack(): void {
  const now = state.now;
  if (!now) return;
  const to = nextRow(now.album, now.track);
  if (silent()) {
    if (to === null) { endOfRecord(); return; }
  } else {
    void speaker.next().then((r) => { if (r.ended && state.now?.album.uri === now.album.uri) endOfRecord(); });
  }
  if (to !== null) {
    state.now = { album: now.album, track: to };
    state.focusTrack = to;
  }
  state.misses = 0;
  POS = null;
  render();
}

/**
 * Volume, in one place, on every screen.
 *
 * It used to live in the now-playing transport, so the crate took the keys and showed nothing;
 * a later fix flashed a readout that appeared and vanished. Both were wrong for the same
 * reason: a four-year-old learns a control by where it is, and a control that moves with the
 * screen — or is nowhere until you touch it — is several controls, not one.
 *
 * Vertical, on the left rail under the theme discs. Louder is up: the only mapping he can
 * already be assumed to hold, and it costs nothing to honour.
 */
function volume(): HTMLElement {
  const vol = el(`<div class="vol" role="group" aria-label="Lyd"></div>`);
  const up   = el(`<button class="btn" aria-label="Høyere">${ICON.plus}</button>`);
  const down = el(`<button class="btn" aria-label="Lavere">${ICON.minus}</button>`);
  onPress(up, () => setVolume(1));
  onPress(down, () => setVolume(-1));
  vol.append(up, volumeBlocks(), down);
  return vol;
}

const volumeBlocks = (): HTMLElement =>
  el(`<div class="vol__blocks">${Array.from({ length: VOL_STEPS },
    (_, i) => `<span class="vol__b" data-on="${i < state.volume ? 1 : 0}"></span>`).join("")}</div>`);

// ── development readout: not part of the design being judged ──
/** Step to the next theme. Backs both the picker's keyboard route and the dev bar. */
function hopTheme(d: number): void {
  const i = (THEMES.findIndex((t) => t.id === THEME.id) + d + THEMES.length) % THEMES.length;
  setTheme(THEMES[i]!);
}

/**
 * The development readout. It can no longer say "mock data", because there is no mock data —
 * the only source of albums is the approved set, and when that cannot be reached the screen
 * says so by being asleep rather than by quietly showing something else.
 */
function switcher(): HTMLElement {
  const gaps = slots().length - albums().length;
  const src = !CRATE
    ? "store unreachable"
    : `${albums().length} in the crate${gaps ? ` · ${gaps} withdrawn` : ""}`;
  const bar = el(`<div class="switch"><span>${src}</span>
    <button class="switch__theme" aria-label="Next theme">${THEME.label}</button></div>`);
  bar.children[1].addEventListener("click", () => hopTheme(1));
  return bar;
}

// ── the studio ────────────────────────────────────────────────────
//
// How he gets there: **the instrument is the way in.** With the studio on (the parent's
// setting, default off), a pad hit or a key pressed while the crate or a record's page is up
// brings the studio screen up, and the same hit is already sounding and already lit on it.
// He plays, and the screen comes to him. On the rail it has the last slot too (Christmas Eve,
// 2026: with the pad unplugged, or a parent at the keyboard, there was no way in at all).
//
// The JP-1's ‹ and › mean one thing each, on every screen: ‹ is one step back, as Esc is (game,
// chooser, studio, crate), and › is the games. "Again!" and the next kit were on them; those are
// keys on the screen. ● is the microphone, over anything (studio/openMic.ts).
//
// How he leaves: ‹, in the same corner as in every game, a tap on the cover (that record's number line, as the now-playing panel does),
// or by walking away — two minutes with nothing played and no hand on the machine and the crate
// comes back by itself. Nothing in the studio is a question, and nothing he leaves is lost: the
// next hit brings it straight back.
//
// Off, none of this runs: no events arrive (studio/index.ts makes no connection), so the view
// can never become "studio", and `studioScreen` is never built.
const studioState = new ScreenState();
let studioScreen: StudioScreen | null = null;
let lastStudioAt = 0;

function studioView(): StudioScreen {
  if (studioScreen) return studioScreen;
  studioScreen = createStudioScreen({
    state: studioState,
    onPad: (bank, index) => studioInput({ kind: "pad", bank, index, velocity: 0.85 }),
    onPadUp: (bank, index) => studioInput({ kind: "release", bank, index }),
    onKey: (note, on) => studioInput({ kind: "key", note, velocity: on ? 0.8 : 0, on }),
    onCover: () => { if (state.now) openAlbum(state.now.album); },
    // A clip's cover: its record from his crate, if it is still there.
    clipSleeve: (uri) => {
      const a = uri ? (state.now?.album.uri === uri ? state.now.album : slots().find((x) => x?.uri === uri) ?? undefined) : undefined;
      return a ? studioSleeve(a) : null;
    },
    onBack: () => studioBack(),
    // Over the pads or off them again: where the light stands is gone, so it goes with him.
    onPanel: (p) => { chooserSince = Date.now(); if (light.on) light.light(p === "pads" ? first(`.studio .make--games`) : studioStart()); },
    // A sleeve out of the box: that kit on the bank, its dots on the bank's key as › draws them.
    onKit: (bank, name) => {
      lastStudioAt = Date.now();
      const at = putStudioKit(bank, name);
      if (at) studioScreen?.kit(bank, at.at, at.of);
    },
    // Making music (plan §9). Each goes to the maker if it has loaded; before that, nothing.
    onMake: {
      chop: () => studioChop(),
      loop: () => studioMaker()?.toggleLoop(),
      grid: () => studioMaker()?.toggleGrid(),
      record: () => studioMaker()?.toggleRecord(),
      track: (id) => studioMaker()?.playTrack(id),
      step: (i) => studioMaker()?.gridTap(i),
      again: () => studioAgain(state.now?.album.uri ?? null),
      clip: (id) => studioMaker()?.playClip(id),
      game: (id) => {
        lastStudioAt = Date.now();
        startGame(id as GameId, {
          uri: state.now?.album.uri ?? null,
          cover: state.now?.album.cover?.lg ?? null,
          playing: state.playing,
          playsNow: () => state.playing,
        }, studioScreen?.tileRect(id));
      },
    },
  });
  paintGames();
  paintKits();
  studioScreen.mine(studioMine());
  studioScreen.keyboard(studioHasKeys());
  studioScreen.mix(state.settings.studioMix ?? 0);
  studioScreen.maker(studioMaker()?.view() ?? null);
  // The quiet return to the crate (§4.4), started with the first studio screen and not before.
  setInterval(() => {
    if (state.view.name !== "studio") return;
    // Singing presses nothing: a game waits longer before it is taken for left (review E3).
    const still = activeGame() ? GAME_STILL_MS : STILL_MS;
    if (idleFor() < still || Date.now() - lastStudioAt < still || studioState.holding) return;
    goHome();
  }, 10_000);
  return studioScreen;
}

/** The sleeve on the machine: the playing record's real cover, as the crate draws it. */
function studioSleeve(a: Album): HTMLElement {
  const c = el(`<span class="cover">${art(a, "lg")}</span>`);
  withImageFallback(c, a);
  return c;
}

function syncStudioScreen(): void {
  if (!studioScreen || state.view.name !== "studio") return;
  const now = state.now;
  const mode = state.settings.studioRecordMode ?? "mix";
  studioScreen.sync({
    record: now ? { id: now.album.id, sleeve: () => studioSleeve(now.album) } : null,
    mode,
    display: recordDisplay({ hasRecord: Boolean(now), playing: state.playing, mode, active: studioActive() }),
  });
}

/**
 * The studio comes up from the crate or a record's page. Left long enough to have gone home by
 * itself (STILL_MS), with nothing of his still playing, the pitch knob is back in the middle: he
 * comes back to an instrument in tune, never one still turned down an octave from last time.
 */
function openStudio(quietMs: number, panel: Panel = "pads"): void {
  const v = studioMaker()?.view();
  if (quietMs >= STILL_MS && !v?.looping && !v?.recording && !v?.clipping && !v?.playing) {
    centreStudioPitch();
    studioState.resetKnob("pitch");
  }
  state.view = { name: "studio" };
  studioView().show(panel);
  render();
}

/** ‹, Esc and the key they are drawn on: one step back, never two. */
function studioBack(): void {
  lastStudioAt = Date.now();
  const to = stepBackTo({ game: activeGame() !== null, panel: studioScreen?.panel ?? "pads" });
  if (to === "games") backInGame();
  else if (to === "crate") goHome();
  else studioScreen?.show("pads");
}

/** When the chooser came up. A child still drumming as he leaves one game must not start the next. */
let chooserSince = 0;
const CHOOSER_REST_MS = 700;
/** And his hands must have rested a moment: one hit chooses, a run of them is drumming (15 of 15 landed in a new game). */
const PADS_REST_MS = 400;
let lastPadAt = 0;
onStudioChoice((pad) => {
  const rested = Date.now() - lastPadAt >= PADS_REST_MS;
  lastPadAt = Date.now();
  const id = state.view.name === "studio" ? studioScreen?.gameAt(pad) : null;
  if (!id || !rested || Date.now() - chooserSince < CHOOSER_REST_MS) return false;
  light.off();
  app.querySelector<HTMLElement>(`.studio .game[data-id="${id}"]`)?.click();
  return true;
});

/** The pad he used last: where the light starts in a game. */
let lastPad = 0;
/** A hit made with a key, not on the JP-1: the light stays where it is. */
let keyed = false;

onStudioEvent((ev) => {
  if (ev.kind === "button") {
    const m = studioMaker();
    const quiet = Date.now() - lastStudioAt, here = state.view.name;
    lastStudioAt = Date.now();
    if (activeGame()) return;   // the game's own (studio/index.ts)
    if (ev.index === 0) { if (here === "studio") studioBack(); }
    else if (ev.index === 1) {
      if ((here === "crate" || here === "album") && studioAwake()) openStudio(quiet, "games");
      else if (here === "studio") studioScreen?.show("games");
    } else if (here === "studio" && m) studioKey(ev.index, m);
    return;
  }
  if (ev.kind === "release") return;   // what is held is the studio's (studio/index.ts), not the page's
  if (ev.kind === "knob" && ev.bank === 1 && ev.index === 0) {
    // KNOB BANK 2's first knob is the mix, the same as the steps on screen.
    const step = "value" in ev ? mixFromKnob(ev.value) : Math.max(-2, Math.min(2, (state.settings.studioMix ?? 0) + Math.sign(ev.delta)));
    if (step !== (state.settings.studioMix ?? 0)) setStudioMix(step);
    return;
  }
  // A knob in a game is the game's, or nothing (studio/index.ts): the studio's knobs stay put.
  if (ev.kind === "knob" && activeGame()) return;
  const quiet = Date.now() - lastStudioAt;
  lastStudioAt = Date.now();
  if (ev.kind === "pad") {
    lastPad = ev.index;
    lastPadAt = Date.now();
    if (!keyed && light.on && state.view.name === "studio") light.off();   // his hands have it now
  }
  wakeVisualiser();   // a pad's sound has bars of its own, and the bars rest while nothing sounds
  const hit = studioState.apply(ev);
  if (studioAwake() && entersStudio(ev, state.view.name)) openStudio(quiet);
  if (state.view.name !== "studio" || !studioScreen) return;
  if (hit) studioScreen.hit(hit);
  else studioScreen.wake();
});
// He started or stopped playing: the disc ducks, pauses or comes back out.
onStudioActivity((on) => { if (!on) duckedAt = Date.now(); syncStudioScreen(); });

// The loop and his tracks: their hits light the machine, but never bring the studio up.
onStudioEcho((ev) => {
  const hit = studioState.apply(ev);
  if (state.view.name !== "studio" || !studioScreen) return;
  lastStudioAt = Date.now();   // a loop he is listening to keeps the studio up
  if (hit) studioScreen.hit(hit);
  else studioScreen.wake();
});
// PAD BANK on the pad itself, told by the helper that lights it: the screen is on that bank at once,
// not only from the next hit. The grid keeps its own sound's bank.
onStudioPadBank((bank) => {
  if (!studioMaker()?.view().grid) studioState.setBank(bank);
  padLights.place(state.view.name === "studio", studioState.bank);
  syncStudioScreen();
});
/** The chooser's games: the parent's choice, narrowed to the hardware plugged in now. */
function paintGames(): void {
  // Without a prepared song "Sangstjerner" (its id is "refreng") has nothing to play: no tile, rather than one that does nothing.
  const enabled = (state.settings.studioGames ?? []).filter((g) => g !== "refreng" || state.settings.refrengReady !== false);
  setPremiere(enabled.includes("premiere"));
  setGameSwitches(enabled);
  studioScreen?.games(availableGames(enabled).map((g) => ({ id: g.id, label: g.label, icon: g.icon })), activeGame());
}
/** The game that is on, as the light last saw it, and whether he started it with the keys. */
let soundsNow = false;
let gameSeen: GameId | null = null, gameKeyed = false;
onStudioGames(() => {
  paintGames();
  studioScreen?.keyboard(studioHasKeys());
  const id = activeGame(), was = gameSeen;
  gameSeen = id;
  if (id && id !== was) gameKeyed = light.on;
  if (!id && was) chooserSince = Date.now();
  if (state.view.name !== "studio") return;
  // Started with the keys, the light goes onto the game's own keys, his pads first; and when he
  // leaves, back onto the tile he came from. Asked again for a moment: the scene opens over a
  // second, and until it has reached that corner nothing there can be pressed.
  if (id && (!gameIsUp() || !gameKeyed)) return;
  if (!id && !(was && (gameKeyed || light.on))) return;
  let tries = 20;
  const settle = () => {
    if (activeGame() !== id || state.view.name !== "studio") return;
    const e = id ? first(".takeover[data-open] .board .p[data-first], .takeover[data-open] .sang [data-first]") ?? (tries < 6 ? first(".takeover[data-open] button:not(.home)") : null)
      : first(`.studio .game[data-id="${was}"]`);
    if (e) light.light(e);
    else if (--tries > 0) setTimeout(settle, 100);
  };
  setTimeout(settle, 60);
});

/** The box's sleeves: the kits loaded so far and the one on each bank (a kit loaded, ›, the box, a chop). */
function paintKits(): void {
  const k = studioKits();
  studioScreen?.kits(k?.loaded ?? [], k?.on ?? []);
}
onStudioKits(paintKits);
onStudioMine(() => studioScreen?.mine(studioMine()));

let unwatchMaker: (() => void) | null = null;
onStudioMaker((m) => {
  unwatchMaker?.();
  // A chop lands on bank 2 through the maker: the box key wears it from then on.
  unwatchMaker = m ? m.onChange(() => { studioScreen?.maker(m.view()); paintKits(); }) : null;
  studioScreen?.maker(m?.view() ?? null);
});

// ── keyboard: the primary input ───────────────────────────────────
//
// A keypress cannot miss, which matters more here than anywhere else: measured tap
// accuracy on an intended target at ages 4-6 is about 57%. Four arrows map onto a grid
// without reading, and Enter is unambiguous. Mouse and touch keep working alongside.
//
//   ← ↑ → ↓   move, everywhere (the light, below)      Enter  press what is lit
//   Space     pause what plays, or play on             Esc    one step back
//   1-7       a shelf, a track, a game or a bank       Tab    the next part of the screen
//   + / -     volume          V  the record's video    *      next theme
//   M         the microphone, over anything            N      the next voice in it
//
// Left and right used to be the volume outside the crate. With no touch screen he steered with
// them, and turned his music down to nothing instead (Christmas Eve, 2026).

function clampCursor(n: number): number {
  return Math.max(0, Math.min(shelfLength() - 1, n));
}

function moveCursor(delta: number): void {
  const next = clampCursor(state.cursor + delta);
  if (next === state.cursor) return;   // silent at the ends: no error, nothing happens
  state.from = { x: Math.sign(delta), y: 0 };
  state.cursor = next;
  render();
}

/**
 * Grid movement for the 3x3 wall.
 *
 * Left and right FLIP THE PAGE rather than wrapping onto the next row — that is the
 * riffling motion the crate is imitating, and it means a whole new set of nine sleeves
 * appears with one key. Up and down move within the page and stop at its edges.
 *
 * Flipping keeps the cursor in the same row and puts it on the opposite column, so the
 * hand's sense of position survives the flip.
 *
 * False when there was nowhere left to go that way: the arrow then goes on, out of the covers,
 * to the controls beside them (`arrow`, below).
 */
function moveGrid(dx: number, dy: number): boolean {
  if (state.shelf === "played") return moveBillboard(dx, dy);
  const page = Math.floor(state.cursor / PER_PAGE);
  const slot = state.cursor % PER_PAGE;
  const row = Math.floor(slot / COLS);
  const col = slot % COLS;
  const lastPage = Math.max(0, Math.ceil(shelfLength() / PER_PAGE) - 1);

  if (dy !== 0) {
    const nextRow = row + dy;
    if (nextRow < 0 || nextRow >= COLS) return false;       // the top and the bottom
    // The last page may be short: a row with nothing on it is past the bottom too.
    if (dy > 0 && page * PER_PAGE + nextRow * COLS >= shelfLength()) return false;
    state.from = { x: 0, y: dy };
    state.cursor = clampCursor(page * PER_PAGE + nextRow * COLS + col);
    render();
    return true;
  }

  const nextCol = col + dx;
  if (nextCol >= 0 && nextCol < COLS) {
    const target = page * PER_PAGE + row * COLS + nextCol;
    if (target >= shelfLength()) return false;              // past the end of the last page
    state.from = { x: dx, y: 0 };
    state.cursor = target;
    render();
    return true;
  }

  // Off the edge: flip a page and land on the opposite column, same row.
  const nextPage = page + dx;
  if (nextPage < 0 || nextPage > lastPage) return false;    // the ends of the crate
  const landingCol = dx > 0 ? 0 : COLS - 1;
  state.from = { x: dx, y: 0 };
  state.cursor = clampCursor(nextPage * PER_PAGE + row * COLS + landingCol);
  render();
  return true;
}

// ── the light: every other control, with the same four arrows (keynav.ts) ─────
//
// The covers and the number line have a light of their own (the frame, the focused row). Past
// their edge an arrow goes on to the control beside them, so nothing on a screen of his needs a
// pointer: the kiosk has a trackpad and no touch screen, and the pointer hides itself.
//
//   up, or right past the last sleeve   the shelves        down    what is playing
//   left past the first sleeve          themes, volume     Esc     back to the covers
//   1-6                                 that shelf         V       the lit record's video
//
// Not reachable, on purpose: the parent's menu, and the flip and scroll arrows, whose job the
// arrow keys do themselves.
const NOT_LIT = ".topbar__menu, .switch__theme, .flip, .tracks__page, .cover, .bb__item, .track, .tvmark";

/** A game, or a shelf in the studio, lies over the screen: what is under it cannot be pressed. */
const inReach = (e: HTMLElement): boolean => {
  // The lamps in the drawing of his room overlap, and nothing lies over that screen.
  if (e.matches(".room .lamp")) return true;
  const r = e.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return top !== null && (e.contains(top) || top.contains(e) && !(top as HTMLElement).matches(".takeover, .scene"));
};

const light = new KeyLight({
  controls() {
    if (state.view.name === "admin" || state.view.name === "video") return [];
    // In a game the way back is Esc and ‹, not a key the light can stand on: one press too many
    // on an arrow, and Enter would have thrown him out.
    const game = document.querySelector<HTMLElement>(".takeover[data-open]");
    return [...Array.from((game ?? app).querySelectorAll<HTMLElement>("button, .room .lamp[data-nav]")), mark.el]
      .filter((e) => !e.matches(game ? `${NOT_LIT}, .home` : NOT_LIT) && pressable(e) && inReach(e));
  },
  main: () => (state.view.name === "crate" ? app.querySelector(".wall__grid, .billboard") : state.view.name === "album" ? app.querySelector(".tracks") : null),
  mainFocus: () => (state.view.name === "crate"
    ? app.querySelector('.slot[data-focus="1"], .bb__item[data-focus="1"]')
    : state.view.name === "album" ? app.querySelector('.track[data-focus="1"]') : null),
});
const first = (sel: string): HTMLElement | null => Array.from(document.querySelectorAll<HTMLElement>(sel)).find((e) => pressable(e) && inReach(e)) ?? null;
const shelfNow = () => first('.shelf-btn[data-on="1"]') ?? first(".shelf-btn");

/** Where the light starts in the studio: on the first thing over the pads, else on the games. */
const studioStart = (): HTMLElement | null => {
  const games = Array.from(app.querySelectorAll<HTMLElement>(".studio .chooser .game")).sort((a, b) => Number(a.dataset.n) - Number(b.dataset.n));
  return games.find((e) => pressable(e) && inReach(e))
    ?? first(".studio .shelf .mine-clip, .studio .shelf .mine-disc") ?? first(".studio .box .kit")
    ?? first(".studio .make--games") ?? first(".studio .make--mine");
};

/** One arrow, on any of his screens. */
function arrow(dir: Dir): void {
  const dx = dir === "right" ? 1 : dir === "left" ? -1 : 0, dy = dir === "down" ? 1 : dir === "up" ? -1 : 0;
  const here = gameLight();
  if (here) light.light(here);
  const lit = light.element();
  const to = gameArrow(dir, lit);
  if (to) { light.light(to); return; }
  if (lit) {
    // The hearts beside the tracks: up and down walk the list, and the heart goes with it.
    const heart = lit.matches(".track__like");
    if (heart && dy !== 0 && moveTrack(dy)) { light.light(first(`.track__like[data-nav="like-${state.focusTrack}"]`)); return; }
    if (heart && dir === "left") { light.off(); return; }
    // In his room: from lamp to lamp by where they are drawn, and past the last one to the buttons.
    const lamp = lit.matches(".room .lamp") ? hisRoom.step(lit, dir) : null;
    if (lamp) { light.light(lamp); return; }
    light.move(dir);
    return;
  }
  light.off();
  if (state.view.name === "crate") {
    if (!asleep() || state.shelf !== "crate") { if (moveGrid(dx, dy)) return; }
    if (dir === "up" || dir === "right") light.light(shelfNow());
    else if (dir === "down") light.light(first(".nowbar__art") ?? first(".nowbar button"));
    else light.move(dir);
  } else if (state.view.name === "album") {
    if (dy !== 0 && moveTrack(dy)) return;
    if (dir === "right") light.light(first(`.track__like[data-nav="like-${state.focusTrack}"]`) ?? shelfNow());
    else if (dir !== "up") light.move(dir);
  } else if (state.view.name === "studio") {
    // In a game: from the pad he used last. In the studio: from the games.
    light.light(activeGame() ? first(`.takeover[data-open] .board .p[data-i="${lastPad}"]`) ?? first(".takeover[data-open] button:not(.home)") : studioStart());
  }
  else light.move(dir);
}

/** Tab: from one part of the screen to the next. Shift+Tab: back. */
function nextPart(back: boolean): void {
  const parts = state.view.name === "studio"
    ? [studioStart(), first(".studio .bank[data-on]"), first(".studio .pad"), first(".studio .kitkey"), first(".studio__back")]
    : [null, shelfNow(), first(".transport .btn--play") ?? first(".transport button") ?? first(".nowbar__art"), first('.picker__dot[data-on="1"]'), first(".home")];
  const stops = parts.filter((p, i) => p !== null || (i === 0 && state.view.name !== "studio"));
  const lit = light.element();
  const same = (p: HTMLElement | null) => p === lit || (p !== null && lit !== null && p.parentElement === lit.parentElement);
  const at = Math.max(0, stops.findIndex(same));
  const to = stops[(at + (back ? stops.length - 1 : 1)) % stops.length] ?? null;
  if (to) light.light(to); else light.off();
}

/** Enter on the lit control: the same as a press on it. False when nothing is lit. */
function pressLit(): boolean {
  const e = light.element();
  if (!e) return false;
  const leaves = e.matches(".shelf-btn, .home, .studio__back, .nowbar__art");   // to another screen, or to the covers
  if (leaves) light.off();
  // What opens over the pads takes the light with it (`onPanel`), and so does a game (`onStudioGames`).
  enterOn = litPad(e);
  keyed = true;
  // A lamp in the drawing of his room is not an HTML element, and has no click() of its own.
  try { if (e instanceof HTMLElement) e.click(); else (e as Element).dispatchEvent(new MouseEvent("click", { bubbles: true })); } finally { keyed = false; }
  if (!leaves) light.paint();
  return true;
}

/**
 * Space, on every screen: what is playing waits, and plays on at the next press (owner, 2026-12-24:
 * "space-key should be pause running media - globally"). A film has its own, in the player. With
 * nothing on it starts what he is looking at, as Enter does, so the key is never dead.
 */
function spaceKey(): void {
  if (activeGame()) { toggleGamePause(); return; }
  const now = state.now, m = studioMaker(), v = state.view.name === "studio" ? m?.view() : null;
  if (state.playing && now) { pause(); return; }
  // His own music, with no record over it: his loop, a track, a clip.
  if (m && v?.looping) { m.haltLoop(); return; }
  if (m && v?.playing) { m.playTrack(v.playing); return; }
  if (m && v?.clipping) { m.playClip(v.clipping); return; }
  if (now) { resumeOrPlay(now.album, now.track || 1); return; }
  if (state.view.name === "studio") { m?.toggleLoop(); return; }
  if (!pressLit()) enterKey();
}

/** Esc: one step back, never two. The game, what lies over the pads, the studio; else the light, the screen, the shelf. */
function stepBack(): void {
  if (state.view.name === "studio") { studioBack(); return; }
  // In his room the light is on a lamp from the start, so putting it out first would be a press that does nothing.
  if (state.view.name === "room") { light.off(); goHome(); return; }
  if (light.element()) { light.off(); return; }
  if (state.view.name !== "crate") { goHome(); return; }
  if (state.shelf !== "crate") setShelf("crate");
}

/** 1-7 on the crate: that slot of the rail. On a record: that track. In the studio: that game, or that bank. */
function digit(n: number): void {
  if (state.view.name === "crate") {
    const sh = railShelves()[n - 1];
    if (sh && night.asleep && (sh.id === "videos" || sh.id === "spill")) moonUp();
    else if (sh && !shelfEmpty(sh.id)) { light.off(); setShelf(sh.id); }
    else if (!sh && studioSlot() && n === railShelves().length + 1) studioFromRail();
    else if (hisRoom.on && n === roomDigit()) { keyed = true; try { openRoom(); } finally { keyed = false; } }
  } else if (state.view.name === "album") {
    const album = state.view.album;
    if (album.tracks.some((t) => t.n === n)) { light.off(); play(album, n); }
  } else if (state.view.name === "studio" && !activeGame()) {
    if (studioScreen?.panel === "games") {
      const tile = first(`.studio .game[data-n="${n}"]`);
      if (tile) { light.light(tile); tile.click(); }
    } else if (studioScreen?.panel === "pads") first(`.studio .bank[data-b="${n - 1}"]`)?.click();
  }
}

/** V: the video of the record he is on. */
function videoKey(): void {
  const a = state.view.name === "album" ? state.view.album : state.view.name === "crate" && state.shelf !== "played" && state.shelf !== "videos" && state.shelf !== "spill" ? shown()[state.cursor] : null;
  const v = a ? videoForRecord(a.uri) : null;
  if (v) { light.off(); playVideo(v); }
}

// ── the microphone, over everything he does (studio/openMic.ts) ───
//
// Its picture hangs on the body, above the games and the films: render() rebuilds everything in
// #app, and a game covers it.
const mark = micMark(toggleMic);
document.body.append(mark.el);
setRoomPlays(() => state.playing || player !== null);
// Synge plays his real record: with the page's own play, so the bar and his play log are true.
setGameSpeaker({
  play: (uri, n) => { play(slots().find((a) => a?.uri === uri), n); },
  pause,
  resume: () => { if (state.now) resumeOrPlay(state.now.album, state.now.track || 1); },
  level: () => state.volume,
  volume: (by) => setVolume(by),
});
let micTimer = 0, micWake: { release(): Promise<void> } | null = null;
function micTick(): void {
  const s = micState(), quiet = state.view.name === "admin" || app.inert || asleep();
  mark.paint({ ...s, here: s.here && !quiet });
  if (s.on && s.hears) lastInputAt = Date.now();   // singing is using the kiosk, though it presses nothing
  const to = s.on && s.hears ? 0.6 : 1, was = micDuck;
  micDuck = Math.abs(to - was) < 0.02 ? to : was + (to - was) * (to < was ? 0.4 : 0.06);
  if (micDuck !== was) player?.setVolume();
  padLights.voice(s.on && s.hears ? s.level : 0);
}
onMic(() => {
  const on = micState().on;
  micTick();
  // The ring and the film follow his voice while it is on, and until the film is back up.
  if (on && !micTimer) micTimer = window.setInterval(() => {
    micTick();
    if (!micState().on && micDuck === 1) { clearInterval(micTimer); micTimer = 0; }
  }, 33);
  const nav = navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } };
  if (on && !micWake && nav.wakeLock) void nav.wakeLock.request("screen").then((w) => { if (micState().on) micWake = w; else void w.release(); }).catch(() => {});
  else if (!on && micWake) { void micWake.release().catch(() => {}); micWake = null; }
});
document.addEventListener("visibilitychange", () => { if (document.hidden) stopMic(); });

// A finger or the pointer takes over: one light at a time.
addEventListener("pointerdown", () => { light.off(); padLights.touch(); }, { capture: true });
/** Enter held on a lit pad is that pad held: letting go of the key lets go of it, wherever the light is by then. */
let enterOn: { bank: Bank; index: number } | null = null;
function litPad(e: HTMLElement): typeof enterOn {
  const pad = state.view.name === "studio" ? e.closest<HTMLElement>(".board .p, .studio .pad") : null;
  const index = pad ? Number(pad.dataset.i ?? Number(/\d+/.exec(pad.getAttribute("aria-label") ?? "")?.[0]) - 1) : NaN;
  return Number.isInteger(index) ? { bank: studioState.bank, index } : null;
}
addEventListener("keyup", (e) => {
  if (e.key !== "Enter" || !enterOn) return;
  const pad = enterOn;
  enterOn = null;
  studioInput({ kind: "release", ...pad });
});

/**
 * Volume, from anywhere.
 *
 * The crate used to accept these keys and show nothing — the blocks only existed on the now
 * playing view — so pressing + in the crate changed the state and moved nothing on screen. A
 * press that appears to do nothing is exactly the disappointment principle 1 is about, and
 * volume is one of the four verbs, so he will press it here.
 *
 * At the ceiling the blocks render full and do not move, which says "that is all there is"
 * without a word. Silence there would be indistinguishable from a broken key.
 */
function setVolume(delta: number): void {
  const next = Math.max(0, Math.min(VOL_STEPS, state.volume + delta));
  if (next === state.volume) { render(); return; }   // at the ceiling: full blocks, no command
  state.volume = next;
  syncStudioVolume();
  player?.setVolume();
  if (!silent()) void speaker.volume(state.volume, VOL_STEPS);
  render();
}

/** Enter with nothing lit: the sleeve, the film, the game or the track he is on. */
function enterKey(): void {
  const where = state.view.name;
  if (where === "crate" && state.shelf === "played") activateBillboard();
  else if (where === "crate" && state.shelf === "videos") { const v = vids()[state.cursor]; if (v) playVideo(v); }
  else if (where === "crate" && state.shelf === "spill") { const g = arcade.list[state.cursor]; if (g) launchGame(g); }
  else if (where === "crate") openAlbum(shown()[state.cursor]);
  else if (where === "album") play(state.view.name === "album" ? state.view.album : null, state.focusTrack);
}

function onKey(e: KeyboardEvent): void {
  const tag = (e.target as HTMLElement)?.tagName ?? "";
  if (/^(INPUT|TEXTAREA)$/.test(tag)) return;
  padLights.touch();

  // Theme switching from the keyboard is dev chrome; the discs are the real control.
  if (e.shiftKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    e.preventDefault();
    hopTheme(e.key === "ArrowUp" ? -1 : 1);
    return;
  }

  // The child's own theme key, the keyboard twin of the picker discs. On the numeric keypad
  // recommended in §8, NumLock off leaves `*` doing nothing else, and it reaches no letter,
  // no modifier and no TTY.
  if (e.key === "*" || e.code === "NumpadMultiply") {
    e.preventDefault();
    if (state.view.name === "crate") hopTheme(1);
    return;
  }

  /**
   * The admin view is handled ENTIRELY separately, before the crate/album switch below, and
   * that ordering is load-bearing. It used to fall THROUGH the switch first — arrows and Space
   * have their own `case`s there, unconditional on `where` — so while the settings panel was
   * open, arrow keys were actually moving the real speaker volume and Space was actually
   * toggling play. Only bare digits fell through far enough to reach the intended
   * admin-only handling, and nothing consumed them there either. See `handleAdminKey`.
   */
  if (state.view.name === "admin") { handleAdminKey(e); return; }

  // The video player: Space and Enter pause (or, at the end, choose); left and right jump back and
  // forward while it plays, and walk the choices at the end; Esc goes back.
  if (state.view.name === "video" && player) {
    const p = player;
    if (e.key === "Escape" || e.key === "Backspace") { e.preventDefault(); closeVideo(); return; }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!e.repeat) p.activate(); return; }
    // Left and right jump back and forward, the way every video player does; + and - are volume
    // (below). At the end they walk the choices.
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const d = e.key === "ArrowRight" ? 1 : -1;
      if (p.ended) p.move(d); else p.seek(d * JUMP_SEC);
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); p.wake(); return; }
    p.wake();
  }

  // Synge has the whole keyboard, the same on both kiosks (studio/games/synge.ts).
  if (activeGame() && gameOwnKey(e)) return;
  // Some games have keys of their own: the voices on the digits, the last sentence on Space.
  if (activeGame() && /^([0-9]| |n|f)$/i.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat && gameKey(e.key.toLowerCase())) { e.preventDefault(); return; }

  switch (e.key) {
    case "ArrowLeft":
    case "ArrowRight":
    case "ArrowUp":
    case "ArrowDown":
      e.preventDefault();
      arrow(DIR_OF[e.key]!);
      return;
    case "Tab":
      e.preventDefault();
      nextPart(e.shiftKey);
      return;
    case "Enter":
      e.preventDefault();
      // Held, a key repeats about thirty times a second, and every repeat used to be another
      // play(): a burst of restarts he heard as stutter, logged as hundreds of plays (see
      // CHOICES in the store). Enter and Space act once per press. Arrows and volume still
      // repeat — holding one to travel or turn it up is the point of holding it.
      if (e.repeat) return;
      if (!gameEnter() && !pressLit()) enterKey();
      return;
    case " ":
      e.preventDefault();
      if (!e.repeat) spaceKey();
      return;
    case "Escape":
    case "Backspace":
      e.preventDefault();
      if (!e.repeat) stepBack();
      return;
  }
  if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); if (!e.repeat) digit(Number(e.key)); return; }
  // M: the microphone, on whatever he is doing. N: the next creature in it (openMic.ts).
  if (/^[mn]$/i.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); if (!e.repeat) { if (e.key.toLowerCase() === "m") toggleMic(); else nextMicVoice(); } return; }
  if (e.key.toLowerCase() === "v" && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); if (!e.repeat) videoKey(); return; }

  // Volume, across layouts. On a Norwegian keyboard "+" and "-" are both unshifted keys,
  // so e.key matches directly; NumpadAdd/Subtract and the media keys cover a keypad and
  // anything with dedicated volume buttons. Whichever the final hardware has, it works.
  if (VOL_UP.has(e.key) || VOL_UP.has(e.code)) { e.preventDefault(); setVolume(1); return; }
  if (VOL_DOWN.has(e.key) || VOL_DOWN.has(e.code)) { e.preventDefault(); setVolume(-1); return; }
}

const VOL_UP = new Set(["+", "=", "NumpadAdd", "AudioVolumeUp", "PageUp"]);
const VOL_DOWN = new Set(["-", "_", "NumpadSubtract", "AudioVolumeDown", "PageDown"]);

/**
 * Keyboard handling for the settings panel and its gate, entirely separate from the crate's
 * own switch above.
 *
 * Unlocked (the panel proper): Tab, Enter, Space and the arrow keys are left alone — no
 * `preventDefault`. Every control in `admin.ts`'s panel is a plain native `<button>` or
 * `<input type="range">` with no keyboard handling of its own, so simply not swallowing these
 * keys is what makes Tab-focus, Enter/Space-activation and arrow-adjustment on a slider work
 * at all, for the first time.
 *
 * Locked (the gate): there is no native multi-key widget to defer to — twelve independent
 * buttons in a 3-column grid — so digits and a roving 2D focus are hand-rolled here, calling
 * straight into the same DOM the gate's own click handlers use.
 */
function handleAdminKey(e: KeyboardEvent): void {
  const navKeys = new Set(["Tab", "Enter", " ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);

  if (e.key === "Escape") { e.preventDefault(); goHome(); return; }
  if (!state.admin.unlocked) {
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      (document.querySelector(`.gate__pad button[aria-label="${e.key}"]`) as HTMLButtonElement | null)?.click();
      return;
    }
    if (e.key === "Tab" || e.key === "Enter" || e.key === " ") return;   // native focus/activation
    if (e.key.startsWith("Arrow")) { e.preventDefault(); moveGateFocus(e.key); return; }
    e.preventDefault();
    return;
  }

  if (navKeys.has(e.key)) return;   // native: Tab order, button activation, slider adjustment
  e.preventDefault();
}

/**
 * Roving focus over the gate's 3-column button grid. Native Tab order already walks it in
 * reading order — row-major, which happens to already agree with the 2D layout here — but
 * gives no up/down semantics at all, since these are twelve independent buttons rather than a
 * native radio group. Clamped, not wrapped, at the grid's edges: the same "silent stop" the
 * crate's own grid navigation uses.
 *
 * Indexed over ALL twelve cells, blank filler `<span>`s included — `.gate__pad`'s CSS lays it
 * out `repeat(3, ...)`, so row/col math only agrees with what is actually on screen when the
 * two blanks (after 9, and after 0) stay in the array. Landing on one steps one further in the
 * same direction rather than sitting on a cell that cannot take focus.
 */
function moveGateFocus(key: string): void {
  const pad = document.querySelector(".gate__pad");
  if (!pad) return;
  const cells = Array.from(pad.children) as HTMLElement[];
  const cols = 3;
  const isKey = (el: HTMLElement | undefined): el is HTMLButtonElement => !!el && el.tagName === "BUTTON";

  const current = cells.indexOf(document.activeElement as HTMLElement);
  let i = current < 0 ? cells.findIndex(isKey) : current;
  if (current < 0) { (cells[i] as HTMLButtonElement | undefined)?.focus(); return; }

  const step = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : key === "ArrowUp" ? -cols : cols;
  const sameRow = (key === "ArrowLeft" || key === "ArrowRight");
  do {
    const row = Math.floor(i / cols), col = i % cols;
    const next = i + step;
    if (next < 0 || next >= cells.length) return;                          // stop at the ends
    if (sameRow && Math.floor(next / cols) !== row) return;                // stop at the row edge
    if (!sameRow && next % cols !== col) return;                           // (defensive; cols=3 keeps this true)
    i = next;
  } while (!isKey(cells[i]));   // skip a blank filler cell, one more step the same way
  (cells[i] as HTMLButtonElement).focus();
}

/**
 * Walk the number line of the record ON SCREEN. This read the playing record's length, so on a
 * sleeve he had pulled out while another record played the arrows walked the wrong list — and
 * with nothing playing, they did not move at all. `render()` keeps the focused row in view.
 * False at either end: the arrow then goes on, to the buttons under the list.
 */
function moveTrack(delta: number): boolean {
  const n = state.view.name === "album" ? state.view.album.tracks.length : 0;
  const to = Math.max(1, Math.min(n, state.focusTrack + delta));
  if (n === 0 || to === state.focusTrack) return false;
  state.focusTrack = to;
  render();
  return true;
}

/**
 * Keep the number line where he left it across a re-render, and the row that matters on screen.
 *
 * `render()` rebuilds the whole stage, and a new list starts scrolled to the top. On a record
 * longer than the five rows that fit, pressing track 7 lit row 7 — below the fold — and showed
 * him rows 1 to 5: to a four-year-old, the light had jumped back to 1. So: same record, same
 * scroll position; then, if the FOCUSED row is out of view, scroll the LIST — never the page —
 * just far enough to show it.
 *
 * The focused row, not the playing one. It first followed the playing row, which kept the light
 * in view after a press but fought the arrow keys: with 5 playing, walking down to 9 left the
 * list pinned on 5 and the selection walked off the bottom. Pressing a track moves the focus to
 * it (play() sets focusTrack), so following the focus keeps the playing row in view too.
 */
let settledOn: { album: string; focus: number } | null = null;

function settleTrackList(prev: { album: string; top: number } | null): void {
  const list = app.querySelector<HTMLElement>(".tracks");
  if (!list || state.view.name !== "album") { settledOn = null; return; }
  const same = prev !== null && prev.album === state.view.album.id;
  if (same) list.scrollTop = prev.top;
  // Only when the focus MOVED (or the sleeve was just opened). The list is his to move too,
  // with the buttons beside it: a redraw for some other reason (the track changed, he paused)
  // must not pull it back to the focused row from where he had paged to.
  const moved = !same || settledOn?.album !== state.view.album.id || settledOn.focus !== state.focusTrack;
  settledOn = { album: state.view.album.id, focus: state.focusTrack };
  const row = list.querySelector<HTMLElement>('.track[data-focus="1"]')
    ?? list.querySelector<HTMLElement>('.track[aria-current="true"]');
  if (!row || !moved) { list.dispatchEvent(new Event("scroll")); return; }
  const li = (row.closest("li") as HTMLElement).getBoundingClientRect();
  const box = list.getBoundingClientRect();
  if (li.top < box.top) list.scrollTop -= box.top - li.top;
  else if (li.bottom > box.bottom) list.scrollTop += li.bottom - box.bottom;
  list.dispatchEvent(new Event("scroll"));   // the more-above / more-below hints follow it
}

/**
 * No way out of the crate through the browser itself. While the kiosk's DevTools port is on
 * for the freeze investigation, Chromium's policy has to allow DevTools (ansible/roles/kiosk,
 * chromium-policy.json.j2), so F12, Ctrl+Shift+I/J/C and the trackpad's right-click "Inspect"
 * all opened it on the child's screen. Chromium hands these keys to the page before acting on
 * them, so the page can swallow them; the right-click menu (Back, Reload, Inspect) goes too.
 */
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (e.key === "F12" || (e.ctrlKey && e.shiftKey && "ijck".includes(k)) || (e.ctrlKey && k === "u")) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}, { capture: true });
addEventListener("contextmenu", (e) => e.preventDefault());
// His present (gave.ts), while it is on his screen: every key is its, before the alarm's or the crate's.
addEventListener("keydown", (e) => { giftKey(e); }, { capture: true });

/**
 * His alarm, on his own screen: while it rings, any press stops it.
 *
 * There was no way to stop it from his page at all; the wall's Stop is the older child's. The
 * stop is the existing one (`POST /api/alarm/stop`: fade out, pause, his volume put back).
 * The press that stops it does nothing else: he is silencing an alarm, not choosing a record,
 * and whatever happened to be under his finger stays as it was.
 *
 * Except the volume: those two buttons (and the volume keys) work as always, and on the
 * server a volume press during the alarm's fade ends the fade at his level, so turning it
 * down is not undone five seconds later.
 */
let swallowClick = false;
function stopRingingAlarm(e: Event): boolean {
  if (!state.alarm || state.view.name === "admin") return false;
  if (e.target instanceof Element && e.target.closest(".vol")) return false;
  state.alarm = false;
  void stopAlarm();
  e.preventDefault();
  e.stopImmediatePropagation();
  return true;
}
addEventListener("pointerdown", (e) => { swallowClick = stopRingingAlarm(e); }, { capture: true });
addEventListener("click", (e) => {
  if (!swallowClick) return;
  swallowClick = false;
  e.preventDefault();
  e.stopImmediatePropagation();
}, { capture: true });
addEventListener("keydown", (e) => {
  if (VOL_UP.has(e.key) || VOL_UP.has(e.code) || VOL_DOWN.has(e.key) || VOL_DOWN.has(e.code)) return;
  stopRingingAlarm(e);
}, { capture: true });

addEventListener("keydown", onKey);

/**
 * Draw the screen. A throw part-way through used to leave it as it was at that moment: emptied
 * (the first thing `draw` does) or half built, for good. Now a failed draw shows the sleepy
 * state, which is what every other failure shows him, and the page reloads itself after a
 * wait that grows if it keeps failing (recover.ts).
 */
function render(): void {
  try {
    draw();
  } catch (e) {
    try { app.replaceChildren(sleeping()); } catch { /* the window's own handler takes it from here */ }
    recover(e);
  }
}

function draw() {
  // The bars run behind the crate as well as the album view while a record plays (the parent's
  // request, 2026-11-29). On the crate they are dimmed (style.css), so the covers stay the hero.
  document.body.dataset.view = state.view.name;
  if (state.view.name === "admin" || asleep()) stopMic();
  if (soundsNow !== (soundsNow = state.playing || player !== null)) micRoomChanged();
  syncVisualiser(state.settings.visualiser ?? "off", state.view.name === "album" || state.view.name === "crate");
  // Off unless the parent turned it on; strictly true, so an older server's missing key is off.
  syncStudio(studioAwake(), { mic: state.settings.studioMic ?? "", knobs: state.settings.studioKnobs ?? [], sets: state.settings.studioSets ?? [] });
  padLights.set(state.settings.studioPadLights === true && !night.asleep, state.settings.studioPadLightLevel ?? 2);
  // The parent turned the studio off while it was up, or it is bedtime: back to the crate, not to a dead machine.
  if (state.view.name === "studio" && !studioAwake()) state.view = { name: "crate" };
  // A game is the studio's: leaving the studio ends it. The parent's choice may have changed too.
  if (state.view.name !== "studio" && activeGame()) stopGame();
  padLights.place(state.view.name === "studio", studioState.bank);
  paintGames();
  // The preview ran on a tile that is about to be replaced.
  stopPreview();
  // The parent switched videos off, or the hours closed, while he was on the shelf: back to the crate.
  if (state.shelf === "videos" && vids().length === 0) { state.shelf = "crate"; state.cursor = state.cursors.crate; }
  if (state.shelf === "spill" && (!arcade.on || arcade.list.length === 0 || night.asleep)) { state.shelf = "crate"; state.cursor = state.cursors.crate; }
  if (state.view.name === "video" && !player) state.view = { name: "crate" };
  if (state.view.name === "room" && !hisRoom.on) state.view = { name: "crate" };
  const oldList = app.querySelector<HTMLElement>(".tracks");
  const keep = oldList && app.querySelector(".np") ? { album: String(oldList.dataset.album), top: oldList.scrollTop } : null;
  app.replaceChildren();
  const now = state.now;

  if (state.view.name === "admin") {
    app.append(adminView({
      settings: state.settings,
      unlocked: state.admin.unlocked,
      tab: state.admin.tab,
      themes: THEMES,
      onUnlock: (ok) => { if (ok) { state.admin.unlocked = true; render(); } },
      onTab: (tab) => { state.admin.tab = tab; render(); },
      players: state.players,
      device: state.device,
      stats: state.stats,
      statsDays: state.statsDays,
      onStatsDays: (days) => loadStatsFor(days),
      onPickPlayer: (id) => {
        speaker.setTarget(id);
        // Reflect it immediately; the next fetch confirms it from the server.
        state.players = state.players?.map((p) => ({ ...p, current: p.id === id })) ?? null;
        render();
      },
      onClose: goHome,
      onChange: (patch) => {
        state.settings = { ...state.settings, ...patch };
        // Straight to the store. Settings that only lived here were settings the kiosk forgot
        // on its next reboot, which for a machine that reboots nightly is every morning.
        saveSettings(patch as Record<string, unknown>);
        if (patch.theme) setTheme(THEMES.find((t) => t.id === patch.theme) ?? THEME);
        if (patch.numeralFace) applyNumeralFace(patch.numeralFace);
        if (patch.themeRotation) scheduleRotation();
        if (patch.volumeCeiling !== undefined) state.volume = Math.min(state.volume, VOL_STEPS);
        render();
      },
    }));
  } else if (state.view.name === "album") {
    const a = state.view.album;
    app.append(albumView(a, state.now?.album.id === a.id ? state.now.track : 0));
  } else if (state.view.name === "studio") {
    // One persistent machine, re-hung on every render: its lights and bursts outlive a redraw.
    app.append(studioView().el);
  } else if (state.view.name === "video" && player) {
    // The same for the player: its <video> must not be rebuilt by a redraw.
    app.append(player.el);
  } else if (state.view.name === "room") {
    // And for the drawing of his room, whose light fades from one state to the next.
    app.append(hisRoom.el);
  } else if (state.shelf === "videos") {
    app.append(videoWall());
    app.append(videoCaption(vids()[state.cursor]));
  } else if (state.shelf === "spill") {
    app.append(arcadeWall());
    app.append(arcadeCaption(arcade.list[state.cursor]));
  } else if (!CRATE || albums().length === 0) {
    /**
     * No crate, no wall. Not an empty grid: an empty grid reads as "your music is gone",
     * which is the single worst thing this screen can say to him.
     *
     * "Unreachable" and "nothing approved yet" are one screen on purpose. They are different
     * problems for the parent and the same non-event for the child, and the parent finds out
     * from the server's boot log, which says the crate is empty in as many words.
     */
    app.append(sleeping());
  } else if (state.shelf === "played") {
    app.append(billboard());
    app.append(caption(billboardItems()[state.cursor]?.album));
  } else {
    app.append(wall());
    // Now playing prints the artist large already; repeating it small underneath it would
    // just be the screen talking to itself.
    app.append(caption(shown()[state.cursor]));
  }

  /**
   * The two rails. They are on EVERY screen, in the same place, always.
   *
   * Left is the device: which theme, how loud. Right is which surface he is looking at. Both
   * live in the edge dead zones of §4.5, which is where controls belong when a stray palm
   * press on them costs nothing — and neither of these can destroy anything.
   */
  // The bar is on the child's screens only: settings has its own header and its own way out.
  // The studio is a machine face edge to edge, with the mark printed on it; the rails would
  // cut it in three, and nothing on them is about what he is doing there. Its ‹ is his way back
  // to them.
  if (state.view.name !== "admin" && state.view.name !== "studio" && state.view.name !== "video" && state.view.name !== "room") {
    app.append(topbar());
    const left = el(`<div class="rail rail--left"></div>`);
    left.append(themePicker(THEME, setTheme), volume());
    app.append(left, shelfRail());
  }

  // Only on the crate. The album view already carries the full-size transport, and two sets of
  // the same four controls on one screen is two things to learn.
  if (state.view.name === "crate") app.append(nowBar());

  // Settings has its own close, in its own header, and Esc. The child's home target would be a
  // third way out of a screen he should not be on, sitting on top of the footnote.
  // (The studio draws its own, in the corner a game has it: studio/screen.ts.)
  if (state.view.name === "album" || state.view.name === "room") {
    const home = el(`<button class="btn home" aria-label="Tilbake til bunken">${ICON.home}</button>`) as HTMLButtonElement;
    onPress(home, goHome);
    app.append(home);
  }
  // The player's way back: the same target in the same corner, to the shelf he came from.
  if (state.view.name === "video") {
    const home = el(`<button class="btn home home--video" aria-label="Tilbake">${ICON.home}</button>`) as HTMLButtonElement;
    onPress(home, closeVideo);
    app.append(home);
  }

  // The development readout: on the dev server only. It was drawn in the built page too, so
  // an English pill with a theme button sat in the corner of his screen.
  if (import.meta.env.DEV && state.view.name !== "admin" && state.view.name !== "studio" && state.view.name !== "video" && state.view.name !== "room") app.append(switcher());

  settleTrackList(keep);
  syncStudioScreen();
  paintProgress();
  light.paint();   // the buttons are new: light the same one again
}
render();
booted = true;
// His present (gave.ts, server kioskGift.ts): wrapped in /admin, shown when the JP-1 is plugged
// in, and opening it is what switches on the studio and his videos.
initGift({
  setInert: (on) => { app.inert = on; },
  studioOn: () => state.settings.studioEnabled === true,
  opened: (settings) => {
    if (settings) adoptSettings(settings);
    if (state.view.name !== "admin") render();
    void refreshVideos().then(() => { if (state.view.name !== "admin") render(); });
  },
  done: () => {},
});
// A gamepad steers all of his page, as the arrows, Enter, Esc and Space do. Never the parent's settings,
// and never a screen that has gone dark (the laptop turns it off ten minutes after the last use, and a pad
// cannot light it): a button squeezed in a drawer at night must not start a record.
const DARK_MS = 10 * 60_000;
let padAt = -Infinity;
padKeys(HIS_PAD, () => state.view.name !== "admin" && (idleFor() < DARK_MS || state.alarm || state.view.name === "studio"), () => { padAt = Date.now(); });
// The laptop does not count a pad as somebody there, so the page holds the screen for as long as a key would have.
// The studio is left by itself a while after he stops playing, so the screen is never held for long.
// A film holds it only while the picture moves: a paused one lit his room all night, also after bedtime (2026-12-27).
keepAwake(() => state.view.name === "studio" || Date.now() - padAt < DARK_MS || (state.view.name === "video" && player?.running() === true));
// Bedtime: what is open closes (render), but for a film, which plays to its end. The moon comes up five minutes before.
let noticed = false;
/** A pause this long after bedtime is not a trip to the bathroom any more. */
const NIGHT_PAUSE_MS = 5 * 60_000;
async function heedNight(): Promise<void> {
  const got = await askNight();
  if (!got) return;
  const was = night, busy = () => state.view.name === "studio" || state.view.name === "video" || state.shelf === "videos" || state.shelf === "spill";
  if (got.soon === null) noticed = false;
  else if (!noticed && busy()) { noticed = true; moonUp(); }
  const shuts = got.asleep && !was.asleep && busy();
  night = got;
  if (shuts) moonUp();
  // A film he runs after bedtime plays to its end. One that stands still is put away after a moment, and his record,
  // which waits for a film to end, does not start by itself in the night.
  if (got.asleep && player && player.still() > NIGHT_PAUSE_MS) { resumeRecord = false; closeVideo(); }
  if (was.asleep !== got.asleep && state.view.name !== "admin" && state.view.name !== "video") render();
}
const nightKnown = heedNight();
setInterval(() => void heedNight(), NIGHT_EVERY_MS);
// His music videos: asked now and every minute, so the parent's switch needs no reload.
watchVideos(() => { if (state.view.name !== "admin") render(); });
// His room and its lamps: asked every minute if the parent has it on, and every other second while he looks at it.
hisRoom.watch(() => state.view.name === "room", () => { if (state.view.name !== "admin") render(); });
setInterval(() => { if (state.view.name === "room" && idleFor() > STILL_MS) goHome(); }, 10_000);
// The games room (games/room.ts, PROTOTYPE): asked now and every minute. Back from a game
// (`#spill`), the room opens again on the game he played.
{
  const back = cameBack();
  let first = true;
  watchArcade(() => {
    if (first && back && arcade.on) { first = false; void nightKnown.then(() => { if (night.asleep) return moonUp(); restoreArcadeCursor(); setShelf("spill"); }); return; }
    first = false;
    if (state.view.name !== "admin") render();
  });
}
// What is on right now, before the first two seconds are up: a page that was just reloaded
// while a record plays shows it at once.
void pollPosition();
