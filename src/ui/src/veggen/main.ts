// Veggen — the older child's home (docs/plans/2026-11-29-studio-and-sibling.md §2, §2c).
//
// She is seven, reads, and drives it from the keyboard. One question, "what do I feel like?",
// answered by one calm wall: the records she pinned herself, the stations and stories a parent
// chose below them, a now-playing bar floating over everything, and a search palette a key
// away where anything clean on Qobuz can be played or pinned. The comp is variant A of
// `prototype/shelves-v2`; this is its rebuild against the real server, not a copy of it.
//
// What the device never does, here as on the crate: ask her a question, show her an error, or
// tell her something was withheld. Search results arrive already filtered (server/openSearch.ts)
// and an empty shelf is simply not drawn.
//
// Keys: arrows move to the nearest thing that way · Tab and Shift+Tab jump between the wall's
// sections · Enter on a record shows its songs (its page) and P plays it whole · Space pauses · S searches (so does /, but that is Shift+7 on her
// keyboard and no hint shows it) · T picks a theme · Y shows the words to the song · Esc goes
// back · + and − set the volume · M makes what plays the last record (the sleep timer) · , and . step ten seconds in a story · Backspace takes a
// record down and Z hangs it up again · B opens Platebutikken (butikk.ts) and K the Samlekort
// binder · V opens Verden rundt (verden.ts) · R puts the record she stands on in "Min topp 10" (again: one place up); in that row
// Shift+← → move it and Delete or X takes it out (Z puts it back). The mouse works too, and
// so does a finger, for the screen is a touch screen (touch.ts); nothing needs either.
//
// The wall is never quite still (2026-11-29, the parent's ask): the theme's light drifts over
// the paint, the sun crosses the room and the sleeves' shadows turn with it (style.css). After a
// quiet minute with a record on it turns to the listening scene, and after five with nothing on
// to the weather window (sky.ts): with a record on, the record hangs
// on silk drawn from the music itself (sound.ts). Any key brings her wall straight back, except
// Y, which shows the song's words under the record and leaves the scene as it is.
import * as api from "./api.ts";
import { Room } from "../room.ts";
import type { ListenItem, NowPlaying, SearchAlbum, WallAlbum } from "./api.ts";
import { KLOKKE, klokkeFor, timeInWords, type KlokkeId } from "./logic.ts";
import { kindLabel, recordLine, trackToFocus } from "./logic.ts";
import { ALARM_DAYS_WORDS, alarmWhen } from "./logic.ts";
import { stepFromSpeaker } from "./logic.ts";
import { GRACE_MS } from "../playback.ts";
import { keepAwake } from "../awake.ts";
import { dayRange, degrees, favouriteSongs, historyDays, isHearted, weatherWords } from "./logic.ts";
import { albumOnWall, isLive, nowAfterPoll, repeatAllowed, stillPending, toastMs, wallShape, zoomCombo } from "./logic.ts";
import { AWAKE, NIGHT_EVERY_MS, askNight, sayAway, soonLine, wakeLine, type Night } from "../night.ts";
import { ghostAsTile, gridColumns, hangable, heartHint, homeworkDue, recentRecords, sectionJump, spaceDoes, wakeSources, wayBack, weeklyHomework, type Light, type WayState } from "./logic.ts";
import { lyricPair, parseSearches, rememberSearch, restBusy, saverDay, wallArtists } from "./logic.ts";
import { childName } from "./logic.ts";
import { UNDO_MS, SAVER_MS, hangBack, stepIn, takeDown } from "./logic.ts";
import { oneAtATime, ownRows, shelfOf } from "./logic.ts";
import { chartShape, chartTiles, type ChartTile } from "./logic.ts";
import { moreFromName, playlistShape, playlistShelves, type PlaylistShelf, type PlaylistTile } from "./logic.ts";
import { SLEEP_OFF, duskVeil, moonAt, sleepWords, type SleepState } from "./logic.ts";
import { countdown, dayHeadline, dayName, dayShort, focusDay, homeworkFor, isoWeek, lessonNow, offLine, remember, upcoming, weekOf } from "./logic.ts";
import { KIND_NAME, TEMA, clock, clockHands, dateLine, digital, duration, elapsedNow, lightFor, lineFor, listeningOrder, matchesShelf, progressOf, restFor, seasonAt, seasonTema, stepAt, temaFor, wallTitle, type Rest, type TemaId } from "./logic.ts";
import { roomScale } from "./spill/engine.ts";
import { startSilk } from "./sound.ts";
import { ambientFor, ambientLayers, setAmbient } from "./ambient.ts";
import { clockSpot } from "./saver.ts";
import { phaseFor, skyScene } from "./sky.ts";
import { focusShop, takeHomeFromPage } from "./butikk.ts";
import { CARDS_ICON, SHOP_ICON, backToShop, cardFor, cardHtml, countHtml, initShop, openCards, openShop, openToastCard, paintCard, refreshCards, shopKey, shopListsChanged, shopOpen, shopPlace } from "./butikk.ts";
import * as BS from "./butikkSound.ts";
import { TOP_MAX, isNy, ownedOn, rankBack, rankMove, rankOnWall, rankOut, rankUp, storyLine, cardCount, type CrateItem } from "./logic.ts";
import "./butikk.css";
import "./verden.css";
import "./kloden.css";
import "./synge.css";
import "./toner.css";
import "./arcade.css";
import "./synthen.css";
import "./spill/maal.css";
import "./spill/kode.css";
import "./spill/eier.css";
import "./spill/perlesudoku.css";
import "./spill/kryssord.css";
import "./spill/perlekoden.css";
import "./spill/glasset.css";
import "./spill/turnmatta.css";
import "./spill/hylle.css";
import { arcadeChanged, arcadeKey, arcadeOpen, arcadeReady, closeArcade, initArcade, openArcade } from "./arcade.ts";
import { PAD_ICON, cameBack, watchArcade } from "../games/room.ts";
import { HER_PAD, padKeys } from "../gamepad.ts";
import { closeSynge, initSynge, openSynge, refreshSynge, syngeHasSound, syngeKey, syngeLastSung, syngeNow, syngeOpen, syngePause, syngeReady, syngeWay } from "./synge.ts";
import { kindOf, strayTap, type Tap } from "./touch.ts";
import { SYNTHEN_ICON } from "./synthenArt.ts";
import { closeSynthen, initSynthen, openSynthen, refreshSynthen, synthenKey, synthenLastPlayed, synthenNow, synthenOn, synthenOpen, synthenReady } from "./synthen.ts";
import { VERDEN_ICON, closeVerden, focusVerden, initVerden, openVerden, pauseVerden, refreshWorld, takeHomeFromVerden, verdenKey, verdenOpen, verdenReady , verdenPlace } from "./verden.ts";
import { startChat, type ChatApi } from "./chat.ts";
import "./forste.css";
import "./gave.css";
import { giftKey, giftUp, initGift } from "./gave.ts";
import { firstKey, guideOpen, initFirst, openPack, packOpen, packTile, refreshFirst, shopOpened } from "./forste.ts";
import type { Standing } from "../../../store/stars.ts";
import { closeSpill, openSpill, spillAt, spillClick, spillKey, spillOpen, spillStarsChanged, spillSubmit, spillWay } from "./spill/ui.ts";

// ── icons: drawn, one weight ─────────────────────────────────────────
const I = {
  search: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 0 1 5.2 10.4l4.4 4.4-1.4 1.4-4.4-4.4A6.5 6.5 0 1 1 10.5 4Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.2-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6Z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>`,
  next: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5.6v12.8a1 1 0 0 0 1.53.85L16 13.9V18a1 1 0 0 0 2 0V6a1 1 0 0 0-2 0v4.1L7.53 4.75A1 1 0 0 0 6 5.6Z"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>`,
  check: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.6 16.2-4.2-4.2-1.4 1.4 5.6 5.6L21 7.6l-1.4-1.4z"/></svg>`,
  prev: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5.6v12.8a1 1 0 0 1-1.53.85L8 13.9V18a1 1 0 0 1-2 0V6a1 1 0 0 1 2 0v4.1l8.47-5.35A1 1 0 0 1 18 5.6Z"/></svg>`,
  quiet: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z"/></svg>`,
  loud: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5h3.2L11 5.6v12.8l-4.8-3.9H3zM14.2 8.4a5 5 0 0 1 0 7.2l-1.4-1.4a3 3 0 0 0 0-4.4zM17 5.6a9 9 0 0 1 0 12.8l-1.4-1.4a7 7 0 0 0 0-10z"/></svg>`,
  close: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"/></svg>`,
  list: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h11v2H4zM4 11h11v2H4zM4 16h7v2H4zM18 11h2v3h3v2h-3v3h-2v-3h-3v-2h3z"/></svg>`,
  up: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.6 19.4 13 18 14.4l-5-5V19h-2V9.4l-5 5L4.6 13z"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3 4.6 13A4.9 4.9 0 0 1 12 6.6 4.9 4.9 0 0 1 19.4 13z"/></svg>`,
  history: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a8 8 0 1 1-7.4 5H7a6 6 0 1 0 1.2-2.3L10 8.5H4v-6l2.8 2.8A8 8 0 0 1 12 4Zm-1 4h2v4.6l3.2 1.9-1 1.7L11 13.7z"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a1.5 1.5 0 0 1 1.5 1.5v.6A6 6 0 0 1 18 11v4.2l1.7 2.3a.8.8 0 0 1-.6 1.3H4.9a.8.8 0 0 1-.6-1.3L6 15.2V11a6 6 0 0 1 4.5-5.9v-.6A1.5 1.5 0 0 1 12 3Zm-2.2 17h4.4a2.2 2.2 0 0 1-4.4 0Z"/></svg>`,
  bulb: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5a6.5 6.5 0 0 1 3.9 11.7c-.6.5-.9 1.1-.9 1.8v.5H9v-.5c0-.7-.3-1.3-.9-1.8A6.5 6.5 0 0 1 12 2.5ZM9 18h6v1.2a1.8 1.8 0 0 1-1.8 1.8h-2.4A1.8 1.8 0 0 1 9 19.2V18Z"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17a5 5 0 0 1 10 0zM11 6h2v3h-2zM4.2 9.6l1.4-1.4 2.1 2.1-1.4 1.4zM16.3 10.3l2.1-2.1 1.4 1.4-2.1 2.1zM2 17h3v2H2zM19 17h3v2h-3zM6 19h12v2H6z"/></svg>`,
  back10: `<svg viewBox="0 0 24 24" aria-hidden="true" class="vg-ten"><path d="M12 4.5V1.8L7.6 5.5 12 9.2V6.5a6.5 6.5 0 1 1-6.5 6.5h-2A8.5 8.5 0 1 0 12 4.5Z"/><text x="12" y="16.4">10</text></svg>`,
  fwd10: `<svg viewBox="0 0 24 24" aria-hidden="true" class="vg-ten"><path d="M12 4.5V1.8l4.4 3.7L12 9.2V6.5a6.5 6.5 0 1 0 6.5 6.5h2A8.5 8.5 0 1 1 12 4.5Z"/><text x="12" y="16.4">10</text></svg>`,
  moon: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.6 14.9A8.2 8.2 0 0 1 9.1 4.4a8.2 8.2 0 1 0 10.5 10.5Z"/></svg>`,
  shelf: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h3v12H5zM10 6h3v10h-3zM15.2 5.3l2.9-.8 2.9 10.7-2.9.8zM3 18h18v2H3z"/></svg>`,
  pen: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15.2 4.6 4.2 4.2L8.7 19.5 4 20l.5-4.7zM16.6 3.2l1.3-1.3a1.5 1.5 0 0 1 2.1 0l2.1 2.1a1.5 1.5 0 0 1 0 2.1l-1.3 1.3z"/></svg>`,
  send: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6 3 10l11 2-11 2z"/></svg>`,
  podium: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h6v15H9zM3 11h5v10H3zM16 14h5v7h-5z"/></svg>`,
  bag: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V7a5 5 0 0 1 10 0v1h2.2a1 1 0 0 1 1 .9l1 11a1 1 0 0 1-1 1.1H3.8a1 1 0 0 1-1-1.1l1-11a1 1 0 0 1 1-.9Zm2 0h6V7a3 3 0 0 0-6 0Z"/></svg>`,
  disc: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 2a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/></svg>`,
  down: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v2H5zM11 8h2v7.2l2.6-2.6 1.4 1.4-5 5-5-5 1.4-1.4 2.6 2.6z"/></svg>`,
  eq: `<svg viewBox="0 0 24 24" aria-hidden="true" class="vg-eq"><rect x="4" y="8" width="3" height="10" rx="1"/><rect x="10.5" y="4" width="3" height="14" rx="1"/><rect x="17" y="10" width="3" height="8" rx="1"/></svg>`,
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

// ── state: what is on screen ─────────────────────────────────────────
type Item = { kind: "album"; album: WallAlbum } | { kind: "listen"; item: ListenItem };

const state = {
  /** Her wall from the store. null until it has answered once. */
  wall: null as WallAlbum[] | null,
  /** Pinned a moment ago and not yet back from the store (the number line is being fetched). */
  pending: [] as { album: WallAlbum; at: number }[],
  /** Uris that should arrive with the hanging motion, once. */
  fresh: new Set<string>(),
  shelves: { radio: [], podcast: [], audiobook: [] } as api.Shelves,
  np: api.IDLE as NowPlaying,
  polledAt: 0,
  /** When the speaker last answered at all; a failed poll does not move it (nowAfterPoll). */
  answeredAt: 0,
  /** What she just pressed, shown until the speaker agrees or a few seconds pass. */
  hope: null as { np: NowPlaying; until: number } | null,
  step: 3,
  open: false,
  q: "",
  results: [] as SearchAlbum[],
  /** The palette's other groups: songs and artists (server/openSearch.ts). */
  tracks: [] as api.SearchTrack[],
  artists: [] as api.SearchArtist[],
  /** Enter on an artist: the palette shows that artist's albums until she types or presses Esc. */
  artistView: null as { uri: string; name: string; albums: SearchAlbum[]; loading: boolean; from?: string } | null,
  searching: false,
  /** Her own shelves under the wall (store/wallShelves.ts). */
  own: [] as api.OwnShelf[],
  ownMax: 4,
  /** Her own lists of songs (store/songLists.ts). */
  lists: [] as api.SongList[],
  listMax: 8,
  /** "Topplista · Pop" as the server last gave it (server/chart.ts). Empty: no row. */
  chart: [] as api.ChartItem[],
  /** "Spillelister" as the server last gave them (server/playlists.ts). A row with nothing: not drawn. */
  playlists: [] as api.PlaylistRow[],
  /** Where and when each record on her wall was found ("Ny!" and its story; store/found.ts). */
  found: {} as Record<string, api.Found>,
  /** "Min topp 10", place 1 first (store/top10.ts). */
  top10: [] as string[],
  /** Where focus was before the palette opened, by key. */
  returnTo: null as string | null,
};

const byUri = new Map<string, Item>();

// ── art ──────────────────────────────────────────────────────────────
const hueOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;

/**
 * A cover, or a plain painted sleeve — never a hole. A wall-sized sleeve carries the whole
 * title; a small one (a row, the dock, a book spine) only its first letter, because a title
 * cut off at 54 px reads as a broken picture; a station carries its last word ("P3", "Super"),
 * which is what tells one round button from the next.
 */
type Size = "wall" | "small" | "round";
function art(cover: api.Cover | null, title: string, size: Size = "wall"): string {
  const words = title.trim().split(/\s+/);
  const label = size === "wall" ? title : size === "round" ? words.at(-1) ?? "" : [...(words[0] ?? "")][0]?.toLocaleUpperCase("nb") ?? "";
  const sleeve = `<span class="vg-sleeve vg-sleeve--${size}" style="--h:${hueOf(title)}"><span>${esc(label)}</span></span>`;
  if (!cover) return sleeve;
  return `<img class="vg-img" src="${esc(cover.lg)}" alt="" draggable="false" decoding="async" data-sleeve="${esc(sleeve)}">`;
}

/**
 * An NRK station: NRK's own brand picture (server/nrkArt.ts) with the station's short name over
 * it, since NRK's pictures carry none. Music Assistant's own picture for NRK is mostly a favicon.
 * A small one (the dock) is the picture alone: the title is written beside it. Anything else,
 * or a brand picture that will not load, is `art` as before.
 */
type Branded = { cover: api.Cover | null; title: string; brand?: api.Brand };
function stationArt(it: Branded, size: Size): string {
  const plain = art(it.cover, it.title, size);
  const b = it.brand;
  if (!b) return plain;
  const name = size === "small" ? "" : `<span class="vg-brand__name${[...b.name].length > 4 ? " is-long" : ""}"><b>${esc(b.name)}</b>${b.region ? `<small>${esc(b.region)}</small>` : ""}</span>`;
  return `<span class="vg-brand vg-brand--${size}"${b.focus ? ` style="--focus:${esc(b.focus)}"` : ""}><img class="vg-img" src="${esc(b.art)}" alt="" draggable="false" decoding="async" data-sleeve="${esc(plain)}">${name}</span>`;
}

// A cover that will not load becomes its sleeve, in place; a brand picture becomes MA's art.
document.addEventListener("error", (e) => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.classList.contains("vg-img") && img.dataset.sleeve) {
    (img.closest(".vg-brand") ?? img).outerHTML = img.dataset.sleeve;
  }
}, true);

// ── the colour a cover "is", for the wall's ambient tint ─────────────
const tints = new Map<string, string>();
function sample(img: HTMLImageElement): string | null {
  const hit = tints.get(img.src);
  if (hit) return hit;
  if (!img.complete || !img.naturalWidth) return null;
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    // Weighted by saturation × value: a pink sleeve with a white border reads pink.
    let r = 0, gg = 0, b = 0, w = 0;
    for (let i = 0; i < d.length; i += 4) {
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
      const k = (mx - mn) / 255 * (mx / 255) + 0.02;
      r += d[i] * k; gg += d[i + 1] * k; b += d[i + 2] * k; w += k;
    }
    const css = `rgb(${Math.round(r / w)} ${Math.round(gg / w)} ${Math.round(b / w)})`;
    tints.set(img.src, css);
    return css;
  } catch {
    return null;
  }
}

function tint(): void {
  const host = document.activeElement as HTMLElement | null;
  const img = host?.querySelector<HTMLImageElement>("img.vg-img") ?? document.querySelector<HTMLImageElement>(".vg-dock img.vg-img");
  const sleeve = host?.querySelector<HTMLElement>(".vg-sleeve");
  const c = (img && sample(img)) ?? (sleeve ? `hsl(${sleeve.style.getPropertyValue("--h")} 45% 50%)` : null);
  if (c) vg().style.setProperty("--tint", c);
}

/** The playing record's colour, for the listening scene, where nothing has focus. */
function tintFromDock(): void {
  const img = dock.querySelector<HTMLImageElement>("img.vg-img");
  const c = img && sample(img);
  if (c) vg().style.setProperty("--tint", c);
}

// ── the page ─────────────────────────────────────────────────────────
const app = document.getElementById("app")!;
app.innerHTML = `<div class="vg" id="vg" data-rest="awake">
  <div class="vg-aura" aria-hidden="true"><i></i><i></i><i></i></div>
  <canvas class="vg-silk" id="vg-silk" aria-hidden="true"></canvas>
  <div class="vg-home" id="vg-home">
    <header class="vg-top">
      <div class="vg-titlebox"><h1 class="vg-title" id="vg-title">Veggen min</h1><span class="bk-count" data-count></span></div>
      <button class="vg-today" type="button" data-nav data-key="today" data-open-day hidden>
        <span class="vg-today__dot" aria-hidden="true"></span><span data-today-line></span><kbd>D</kbd>
      </button>
      <div class="vg-top__end">
        <button class="vg-lightchip" type="button" data-nav data-key="light" data-open-light hidden aria-label="Lyset">
          <span class="vg-lightchip__bulb">${I.bulb}</span>
        </button>
        <button class="vg-alarm" type="button" data-nav data-key="alarm" data-open-clock hidden aria-label="Vekkerklokka">
          ${I.bell}<span data-alarm-when></span>
        </button>
        <button class="vg-clock" type="button" data-nav data-key="clock" data-open-clock aria-label="Klokka">
          <span class="vg-clock__host" data-clock-face></span>
          <span class="vg-clock__txt"><b><span data-clock-time></span><span class="vg-clock__sec" data-clock-sec></span></b><small data-clock-date></small></span>
        </button>
        <button class="vg-tema-btn" type="button" data-nav data-key="tema" data-open-tema aria-label="Velg tema">
          <span class="vg-tema-btn__dots" aria-hidden="true"><i></i><i></i><i></i></span><span>Tema</span><kbd>T</kbd>
        </button>
        <button class="vg-find" type="button" data-nav data-key="find" data-open-search aria-label="Søk">
          ${I.search}<span>Søk</span><kbd>S</kbd>
        </button>
        <button class="vg-find bk-cardsbtn" type="button" data-nav data-key="cards" data-open-cards aria-label="Samlekort">${CARDS_ICON}<span>Samlekort</span><kbd>K</kbd></button>
        <button class="bk-door bk-door--games" type="button" data-nav data-key="games" data-door="spill" data-games-door><span class="bk-door__mark" aria-hidden="true"></span><span>Spill og øv</span><kbd>L</kbd></button>
        <button class="bk-door" type="button" data-nav data-key="shop" data-open-shop aria-label="Platebutikken"><span class="bk-door__mark">${SHOP_ICON}</span><span>Platebutikken</span><kbd>B</kbd></button>
        <button class="bk-door vd-door" type="button" data-nav data-key="verden" data-open-verden aria-label="Verden rundt" hidden><span class="bk-door__mark">${VERDEN_ICON}</span><span>Verden rundt</span><kbd>V</kbd></button>
        <button class="bk-door sn-door" type="button" data-nav data-key="synthen" data-open-synthen aria-label="Synthen" hidden><span class="bk-door__mark">${SYNTHEN_ICON}</span><span>Synthen</span><kbd>E</kbd></button>
      </div>
    </header>
    <main class="vg-wall" id="vg-wall">
      <section class="vg-grid" id="vg-grid" data-section="wall" aria-label="Musikken min"></section>
      <div class="vg-lower" id="vg-lower"></div>
    </main>
  </div>
  <div class="vg-lytt" id="vg-lytt" aria-hidden="true"></div>
  <div class="vg-corner" id="vg-corner" aria-hidden="true" data-side="start">
    <p class="vg-corner__time"><b data-clock-time></b><span data-clock-date></span></p>
    <div class="vg-corner__wx" data-corner-wx hidden></div>
  </div>
  <div class="vg-saver" id="vg-saver" aria-hidden="true"></div>
  <div class="vg-dock" id="vg-dock"></div>
  <div id="vg-pal-host"></div>
  <div id="vg-tema-host"></div>
  <div id="vg-sheet-host"></div>
  <div id="vg-spill-host"></div>
  <div id="vg-shop-host"></div>
  <div id="vg-verden-host"></div>
  <div id="vg-synge-host"></div>
  <div id="vg-arcade-host"></div>
  <div id="vg-synthen-host"></div>
  <div class="vg-now" id="vg-now" role="region" aria-label="Det som spilles" hidden></div>
  <div class="vg-dusk" id="vg-dusk" aria-hidden="true"><i class="vg-dusk__veil"></i><i class="vg-dusk__moon" id="vg-moon" hidden></i></div>
  <div class="vg-dawn" id="vg-dawn" aria-hidden="true" hidden><i class="vg-dawn__veil"></i><i class="vg-dawn__glow"></i></div>
  <div id="vg-wake-host"></div>
  <button class="vg-way" id="vg-way" type="button" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 5.2 12 6.6 7.6 11H20v2H7.6l4.4 4.4-1.4 1.4L3.8 12z"/></svg><span data-way-to></span><kbd>Esc</kbd></button>
</div>`;
const vg = () => document.getElementById("vg")!;
/** The pages over the wall are drawn for a laptop's screen and grow with hers, as the games' room does (style.css, --room). */
const sizePages = () => document.documentElement.style.setProperty("--room", roomScale(innerWidth, innerHeight).toFixed(3));
sizePages();
addEventListener("resize", sizePages);
const home = document.getElementById("vg-home")!;
const grid = document.getElementById("vg-grid")!;
const lower = document.getElementById("vg-lower")!;
const dock = document.getElementById("vg-dock")!;
const nowHost = document.getElementById("vg-now")!;
const palHost = document.getElementById("vg-pal-host")!;
const lyttHost = document.getElementById("vg-lytt")!;
const temaHost = document.getElementById("vg-tema-host")!;
const sheetHost = document.getElementById("vg-sheet-host")!;
const spillHost = document.getElementById("vg-spill-host")!;

/** Redraw a region without losing her place: focus goes back to the same key if it survives. */
function keepFocus(region: HTMLElement, draw: () => void): void {
  const had = region.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : null;
  draw();
  if (had) region.querySelector<HTMLElement>(`[data-key="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
}

const playingUri = () => (state.hope && Date.now() < state.hope.until ? state.hope.np : state.np).uri;
const isPlaying = (uri: string) => playingUri() === uri && shown().state !== "idle";

function wallAlbums(): WallAlbum[] {
  const on = state.wall ?? [];
  // A pin a moment old hangs where the store will put it (alphabetical), so nothing jumps when it answers.
  let out: WallAlbum[] = [...on];
  for (const p of state.pending) out = hangBack(out, p.album);
  return out;
}

/** The record's label (Singel, EP, LP, Samling) as a small chip, or nothing when it is not known. */
function kindTag(a: WallAlbum, cls = ""): string {
  const k = kindLabel(a);
  return k ? `<span class="vg-kind${cls ? ` ${cls}` : ""}">${k}</span>` : "";
}

function coverTile(a: WallAlbum): string {
  byUri.set(a.uri, { kind: "album", album: a });
  const fresh = state.fresh.has(a.uri);
  return `<button class="vg-cover${fresh ? " is-fresh" : ""}" type="button" data-nav data-key="a:${esc(a.uri)}" data-play="${esc(a.uri)}" data-record
      aria-label="${esc(a.title)} – ${esc(a.artist)}"${isPlaying(a.uri) ? " data-playing" : ""}>
    ${art(a.cover, a.title)}
    ${kindTag(a, "vg-kind--sleeve")}
    ${isNy(state.found[a.uri], new Date()) ? `<span class="bk-ny" aria-label="Ny">Ny!</span>` : ""}
    <span class="vg-cover__cap" data-detail="${esc(a.uri)}"><b>${esc(a.title)}</b><small>${esc(a.artist)}</small></span>
    <span class="vg-cover__now" aria-hidden="true">${I.eq}</span>
  </button>`;
}

/**
 * "Spilt 4 dager" (0.9.43): a record she came back to on three days or more and has not hung
 * up. A quiet tile after her own: the sleeve opens its page as any record's does, and the round
 * + hangs it on her wall. It says what she did; it never asks her anything (PRODUCT.md).
 */
let often: api.OftenItem[] = [];
function oftenTiles(): string {
  const mine = new Set(wallAlbums().map((a) => a.uri));
  return often.filter((o) => !mine.has(o.uri)).slice(0, 2).map((o) => {
    const album: WallAlbum = { uri: o.uri, artist: o.artist, title: o.title, year: null, cover: o.cover };
    if (!byUri.has(o.uri) || byUri.get(o.uri)!.kind !== "album") byUri.set(o.uri, { kind: "album", album });
    return `<div class="vg-often">
      <button class="vg-often__rec" type="button" data-nav data-key="often:${esc(o.uri)}" data-play="${esc(o.uri)}" data-record
          aria-label="${esc(o.title)} – ${esc(o.artist)}. Spilt ${o.days} dager.">
        ${art(o.cover, o.title)}
        <span class="vg-often__cap"><b>Spilt ${o.days} dager</b><small>${esc(o.title)}</small></span>
      </button>
      <button class="vg-often__pin" type="button" data-nav data-key="often-pin:${esc(o.uri)}" data-often-pin="${esc(o.uri)}" aria-label="Heng ${esc(o.title)} på veggen">${I.plus}</button>
    </div>`;
  }).join("");
}
async function refreshOften(): Promise<void> {
  const got = await api.playedOften();
  if (!got) return;
  const shape = (l: api.OftenItem[]) => l.map((o) => `${o.uri}:${o.days}`).join("|");
  if (shape(got) === shape(often)) return;
  often = got;
  renderWall();
}

/** Columns the wall was last drawn for: a resize that changes them redraws it (the ghost's shape). */
let wallColumns = 0;
const columnsNow = () => gridColumns(getComputedStyle(grid).gridTemplateColumns);

function renderWall(): void {
  const albums = wallAlbums();
  wallColumns = columnsNow();
  // A full last row: the ghost is a small button at the wall's end, not a sleeve-high row of its own (logic.ts, ghostAsTile).
  const oft = oftenTiles();
  const tile = ghostAsTile(albums.length + (oft.match(/class="vg-often"/g)?.length ?? 0), wallColumns);
  keepFocus(grid, () => {
    grid.innerHTML = albums.map(coverTile).join("") + oft + packTile() +
      (tile
        ? `<button class="vg-ghost bk-ghost" type="button" data-nav data-key="ghost" data-open-shop>${SHOP_ICON}<span>Finn flere plater i Platebutikken</span></button>`
        : `<button class="vg-ghost vg-ghost--pill bk-ghost" type="button" data-nav data-key="ghost" data-open-shop>${SHOP_ICON}<span>Finn flere plater i Platebutikken</span><kbd>B</kbd></button>`) +
      (state.wall && !albums.length
        ? `<p class="vg-empty">Veggen er tom ennå. Gå i Platebutikken og ta med deg noe du liker hjem.</p>`
        : "");
  });
  // Under the palette the hanging motion would play where she cannot see it: keep it for
  // the redraw when the palette closes.
  if (!state.open) state.fresh.clear();
  paintCount();
}

/** "Du eier N plater", in the header (and the shop's). */
function paintCount(): void {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-count]"))) el.innerHTML = countHtml();
}
addEventListener("resize", () => { if (columnsNow() !== wallColumns) renderWall(); });

function radioTile(it: ListenItem): string {
  byUri.set(it.uri, { kind: "listen", item: it });
  return `<button class="vg-radio" type="button" data-nav data-key="l:${esc(it.uri)}" data-play="${esc(it.uri)}"${isPlaying(it.uri) ? " data-playing" : ""}>
    <span class="vg-radio__art">${stationArt(it, "round")}</span><span class="vg-radio__name" data-detail="${esc(it.uri)}">${esc(it.title)}</span></button>`;
}

function listenTile(it: ListenItem): string {
  byUri.set(it.uri, { kind: "listen", item: it });
  const p = progressOf(it);
  return `<button class="vg-listen vg-listen--${it.kind}" type="button" data-nav data-key="l:${esc(it.uri)}" data-play="${esc(it.uri)}"${isPlaying(it.uri) ? " data-playing" : ""}>
    <span class="vg-listen__art">${art(it.cover, it.title, "small")}</span>
    <span class="vg-listen__txt" data-detail="${esc(it.uri)}"><b>${esc(it.title)}</b><small>${esc(lineFor(it))}</small>
      ${p !== null ? `<span class="vg-bar"><i style="width:${(p * 100).toFixed(1)}%"></i></span>` : ""}</span>
  </button>`;
}

/**
 * Kor Arti' (plan §7): the school's song-learning site, opened as itself, because the licence is
 * for the site and there is no API. Shown only when the kiosk URL carries `?korarti=1`, which a
 * parent sets alongside the kiosk's allowlist (ansible kiosk_extra_urls). The link is Kor Arti's
 * own Feide sign-in, which lands on its front page; Shift+Esc on the kiosk brings her back.
 */
const KORARTI = "https://www.korarti.no/simplesaml/module.php/saml/sp/login/default-sp?ReturnTo=%2F";
const korArti = new URLSearchParams(location.search).get("korarti") === "1";

/** Bedtime (night.ts): from the evening until the morning everything sleeps but the music. */
let night: Night = AWAKE;
const asleepNow = () => night.asleep;
const sleepLine = () => `Alt unntatt musikken sover nå. ${wakeLine(night.until)}.`;
/** Opens a room, or says that it sleeps. */
const unlessNight = (open: () => void): void => { if (asleepNow()) toastLine(sleepLine()); else open(); };
/** The games' door in the top bar, beside Platebutikken: a star, or a moon while they sleep. */
function paintGamesDoor(): void {
  const door = document.querySelector<HTMLElement>("[data-games-door]")!, asleep = asleepNow();
  if (door.dataset.asleep === String(asleep)) return;
  door.dataset.asleep = String(asleep);
  door.querySelector(".bk-door__mark")!.innerHTML = asleep ? MOON : STAR;
  door.setAttribute("aria-label", asleep ? `Spill og øv. Spillene sover nå. ${wakeLine(night.until)}` : "Spill og øv");
}
/** How the door was last drawn; `heedNight` draws it again at bedtime. null: not drawn yet. */
let doorAsleep: boolean | null = null;

const STAR = `<svg viewBox="0 0 24 24"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>`;
const MOON = `<svg viewBox="0 0 24 24"><path d="M19.6 14.9A8.2 8.2 0 0 1 9.1 4.4a8.2 8.2 0 1 0 10.5 10.5Z"/><path d="M16.2 3.2l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7zM20.3 8.6l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4z"/></svg>`;

/**
 * The way into the games. At bedtime it is drawn asleep (a moon, and when it wakes), so
 * she sees it before she presses it rather than being told afterwards.
 */
function doorTile(): string {
  const asleep = (doorAsleep = asleepNow());
  return `<section class="vg-sec vg-sec--door" data-section="door" aria-labelledby="vg-h-door">
    <h2 class="vg-h" id="vg-h-door">Øv og lek</h2>
    <div class="vg-doors">
    <button class="vg-door${asleep ? " is-asleep" : ""}" type="button" data-nav data-key="door:spill" data-door="spill">
      <span class="vg-door__mark vg-door__mark--spill" aria-hidden="true">${asleep ? MOON : STAR}</span>
      <span class="vg-door__txt"><b>Spill og øv</b>${asleep
        ? `<small>Spillene sover nå</small><small class="vg-door__home">${esc(wakeLine(night.until))}</small>`
        : `<small>Matte, norsk og engelsk · du velger trinn</small><small class="vg-door__home"><kbd>L</kbd></small>`}</span>
    </button>
    ${arcadeReady() ? `<button class="vg-door${asleep ? " is-asleep" : ""}" type="button" data-nav data-key="door:arcade" data-door="arcade">
      <span class="vg-door__mark vg-door__mark--arcade" aria-hidden="true">${asleep ? MOON : PAD_ICON}</span>
      <span class="vg-door__txt"><b>Spillrommet</b>${asleep
        ? `<small>Spillene sover nå</small><small class="vg-door__home">${esc(wakeLine(night.until))}</small>`
        : `<small>Tv-spill med håndkontroll</small>`}</span>
    </button>` : ""}
    ${korArti ? `<button class="vg-door" type="button" data-nav data-key="door:korarti" data-door="korarti">
      <span class="vg-door__mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 18.5a2.5 2.5 0 1 1-2-2.45V6.2l11-2.2v11.5a2.5 2.5 0 1 1-2-2.45V8.1l-7 1.4z"/></svg></span>
      <span class="vg-door__txt"><b>Kor Arti'</b><small>Sanger fra skolen · logg inn med Feide</small><small class="vg-door__home">Hjem igjen: <kbd>Shift</kbd> + <kbd>Esc</kbd></small></span>
    </button>` : ""}</div></section>`;
}

/**
 * "Mine sanger": the songs she hearted, each one a button that plays exactly that song, and the
 * way into "Hva spilte jeg?". With no hearts yet, one line says how to make one.
 */
function songsTile(): string {
  const songs = favouriteSongs(wallAlbums());
  return `<section class="vg-sec vg-sec--songs" data-section="songs" aria-labelledby="vg-h-songs">
    <h2 class="vg-h" id="vg-h-songs">Mine sanger</h2>
    <div class="vg-songs">
      ${songs.map(({ album, track }) => `<button class="vg-song" type="button" data-nav data-key="song:${esc(album.uri)}#${track.n}" data-song="${esc(album.uri)}#${track.n}">
        <span class="vg-song__art">${art(album.cover, album.title, "small")}</span>
        <span class="vg-song__txt"><b>${esc(track.title)}</b><small>${esc(album.artist)}</small></span>
        <span class="vg-song__heart" aria-hidden="true">${I.heart}</span></button>`).join("")}
      ${songs.length ? "" : `<p class="vg-songs__hint">Hører du en sang du liker? Trykk <kbd>J</kbd> eller hjertet, så havner den her.</p>`}
      <button class="vg-song vg-song--history" type="button" data-nav data-key="door:history" data-open-history>
        <span class="vg-song__art vg-song__art--icon" aria-hidden="true">${I.history}</span>
        <span class="vg-song__txt"><b>Hva spilte jeg?</b><small><kbd>H</kbd></small></span></button>
    </div></section>`;
}

/**
 * "Nylig spilt": her last six records as small sleeves, newest first, from her history. Enter
 * shows the record's songs (its page), P plays it again; the server's gate decides, as for a search result. Not drawn until
 * she has played something.
 */
let recentShape = "";
function recentTile(): string {
  const recs = recentRecords(historyItems);
  recentShape = recs.map((a) => a.uri).join("|");
  if (!recs.length) return "";
  return `<section class="vg-sec vg-sec--recent" data-section="recent" aria-labelledby="vg-h-recent">
    <h2 class="vg-h" id="vg-h-recent">Nylig spilt</h2>
    <div class="vg-recents">${recs.map((a) => {
      // Her wall's own copy when it hangs there: that one has the track list for its page.
      byUri.set(a.uri, { kind: "album", album: albumOnWall(wallAlbums(), a) });
      const b = byUri.get(a.uri) as { kind: "album"; album: WallAlbum };
      return `<button class="vg-recent" type="button" data-nav data-key="rec:${esc(a.uri)}" data-play="${esc(a.uri)}" data-record
          aria-label="${esc(a.title)} – ${esc(a.artist)}"${isPlaying(a.uri) ? " data-playing" : ""}>
        <span class="vg-recent__art">${art(a.cover, a.title, "small")}${kindTag(b.album, "vg-kind--small")}</span>
        <span class="vg-recent__name" data-detail="${esc(a.uri)}">${esc(a.title)}</span></button>`;
    }).join("")}</div></section>`;
}

/**
 * "Topplista · Pop" (server/chart.ts) and the playlist rows lived on her wall until 0.9.22;
 * they are crates in Platebutikken now (butikk.ts). The tiles are still made here, from the
 * same answers, so a record's page knows what it was shown and the shop has its crates.
 */
let topTiles: ChartTile[] = [];
/** Enter on a place: the record from the top, or the song's record from that song. */
function playTop(i: number): void {
  const t = topTiles[i];
  if (t) play(t.album.uri, t.from);
}

/** The button on a chart record's page: the record goes on her wall, as from the shop. */
function pinTop(t: ChartTile | undefined): void {
  if (!t) return;
  if (t.pinned) { toastLine("Den henger på veggen"); return; }
  pin(t.album, "Topplista");
  renderLower();
  toastLine("Festet på veggen");
}

/** The list changes a few times a day at most; an open shop keeps her place when it does. */
async function refreshChart(): Promise<void> {
  const c = await api.chart();
  if (!c) return; // unreachable: the crate she has stays
  const before = chartShape(topTiles);
  state.chart = c;
  topTiles = chartTiles(c, wallAlbums());
  if (chartShape(topTiles) !== before) shopListsChanged();
}

/** "Spillelister" (server/playlists.ts): a crate each in the shop, under the parent's name for the row. */
let plShelves: PlaylistShelf[] = [];
const plTile = (uri: string): PlaylistTile | undefined => {
  for (const sh of plShelves) { const t = sh.tiles.find((x) => x.album.uri === uri); if (t) return t; }
  return undefined;
};
/** The button on a playlist record's page: the record goes on her wall. */
function pinRowAlbum(t: { album: SearchAlbum; pinned: boolean } | undefined): void {
  if (!t) return;
  if (t.pinned) { toastLine("Den henger på veggen"); return; }
  pin(t.album, plShelves.find((sh) => sh.tiles.some((x) => x.album.uri === t.album.uri))?.name);
  renderLower();
  toastLine("Festet på veggen");
}

async function refreshPlaylists(): Promise<void> {
  const rows = await api.playlists();
  if (!rows) return; // unreachable: the crates she has stay
  const before = playlistShape(plShelves);
  state.playlists = rows;
  plShelves = playlistShelves(rows, wallAlbums());
  if (playlistShape(plShelves) !== before) shopListsChanged();
}

/**
 * Her own shelves: a row each, named by her, of records from her wall. The name is hers, so it
 * is escaped like everything else that was typed. The pen beside it opens the name again; an
 * empty shelf says how a record gets onto it.
 */
function ownTiles(): string {
  return ownRows(state.own, state.wall ?? []).map((s) => `<div class="vg-lower__row"><section class="vg-sec vg-sec--own" data-section="own:${s.id}" aria-labelledby="vg-h-own-${s.id}">
    <div class="vg-own__head"><h2 class="vg-h" id="vg-h-own-${s.id}">${esc(s.name)}</h2>
      <button class="vg-own__edit" type="button" data-nav data-key="own-edit:${s.id}" data-shelf-edit="${s.id}" aria-label="Endre navnet på hylla ${esc(s.name)}">${I.pen}</button></div>
    ${s.albums.length ? `<div class="vg-recents">${s.albums.map((a) => `<button class="vg-recent" type="button" data-nav data-key="own:${s.id}:${esc(a.uri)}" data-play="${esc(a.uri)}" data-record
        aria-label="${esc(a.title)} – ${esc(a.artist)}"${isPlaying(a.uri) ? " data-playing" : ""}>
      <span class="vg-recent__art">${art(a.cover, a.title, "small")}${kindTag(a, "vg-kind--small")}</span>
      <span class="vg-recent__name" data-detail="${esc(a.uri)}">${esc(a.title)}</span></button>`).join("")}</div>`
      : `<p class="vg-own__empty">Hylla er tom. Gå til en plate på veggen, trykk <kbd>I</kbd> og velg hylla.</p>`}
  </section></div>`).join("");
}

async function refreshOwn(): Promise<void> {
  const o = await api.ownShelves();
  if (o) setOwn(o);
}

function setOwn(o: api.OwnShelves): void {
  const same = JSON.stringify(o.shelves) === JSON.stringify(state.own);
  state.own = o.shelves;
  state.ownMax = o.max;
  if (same) return;
  renderLower();
  if (sheet?.kind === "detail") renderSheet();
}

/** A shelf chip on a record's page: on it → off it; another shelf → moved there. */
function placeRecord(uri: string, shelf: number): void {
  const to = shelfOf(state.own, uri) === shelf ? null : shelf;
  // Shown at once; the server's answer is the truth a moment later.
  state.own = state.own.map((s) => ({ ...s, albums: s.id === to ? [...s.albums.filter((u) => u !== uri), uri] : s.albums.filter((u) => u !== uri) }));
  renderLower();
  if (sheet?.kind === "detail") renderSheet();
  void api.shelfPlace(uri, to).then((o) => { if (o) setOwn(o); });
}

/** The sheet where a shelf gets its name: a new one (and the record that goes on it), or one she has. */
function shelfBody(sh: Extract<Sheet, { kind: "shelf" }>): string {
  const have = sh.id === null ? null : state.own.find((s) => s.id === sh.id) ?? null;
  return `<form class="vg-shelfform" data-shelf-form autocomplete="off">
    <p class="vg-sheet__kind">${have ? "Hylle" : "Ny hylle"}</p>
    <h2 class="vg-sheet__h" id="vg-shelf-h">${have ? "Navnet på hylla" : "Gi hylla et navn"}</h2>
    <input class="vg-shelfform__in" id="vg-shelf-name" type="text" maxlength="24" spellcheck="false" enterkeyhint="done"
      aria-labelledby="vg-shelf-h" aria-describedby="vg-shelf-hint"${sh.bad ? ` aria-invalid="true"` : ""} value="${esc(have?.name ?? "")}" data-nav data-key="s:name" data-sheet-first>
    <p class="vg-shelfform__hint" id="vg-shelf-hint" role="status"${sh.bad ? " data-bad" : ""}>${sh.bad ? BAD_NAME : "For eksempel Dansemusikk eller Rolig."}</p>
    <div class="vg-acts">
      <button class="vg-act vg-act--go" type="submit" data-nav data-key="s:save">${I.check}<span>Lagre</span><kbd>Enter</kbd></button>
      ${have ? `<button class="vg-act" type="button" data-nav data-key="s:rm" data-shelf-remove="${have.id}">${I.down}<span>Ta bort hylla. Platene blir på veggen</span></button>` : ""}
    </div>
  </form>`;
}

async function saveShelf(): Promise<void> {
  if (sheet?.kind !== "shelf") return;
  const sh = sheet;
  const name = (document.getElementById("vg-shelf-name") as HTMLInputElement | null)?.value ?? "";
  const o = sh.id === null ? await api.shelfCreate(name) : await api.shelfRename(sh.id, name);
  if (!o || sheet !== sh) return;
  if (o.reason === "name" || (!o.ok && o.reason !== "full")) {
    // Not a name the wall can keep: the line under the field says what a name is. What she typed stays.
    sheet = { ...sh, bad: true };
    refused("vg-shelf-name", "vg-shelf-hint");
    return;
  }
  if (o.ok && sh.id === null && sh.uri && typeof o.id === "number") {
    const placed = await api.shelfPlace(sh.uri, o.id);
    setOwn(placed ?? o);
  } else setOwn(o);
  closeShelf(sh);
}

/** Back to the record's page it was opened from, or to the wall. */
function closeShelf(sh: Extract<Sheet, { kind: "shelf" }>): void {
  if (sh.uri && byUri.has(sh.uri)) { sheet = { kind: "detail", uri: sh.uri }; renderSheet(); sheetHost.querySelector<HTMLElement>(`[data-key="s:newshelf"], [data-shelf-place]`)?.focus(); return; }
  closeSheet();
}

function removeShelf(id: number): void {
  const sh = sheet?.kind === "shelf" ? sheet : null;
  void api.shelfRemove(id).then((o) => { if (o) setOwn(o); });
  state.own = state.own.filter((s) => s.id !== id);
  renderLower();
  if (sh) closeSheet();
}

// ── her own lists of songs (store/songLists.ts) ──────────────────────
/** A song as a list names it, with what the chooser writes of it. */
interface Chosen { album: string; n: number; title: string; artist: string }
const songKeyOf = (s: { album: string; n: number }) => `${s.album}#${s.n}`;
const songOf = (key: string): api.SongRef => { const i = key.lastIndexOf("#"); return { album: key.slice(0, i), n: Number(key.slice(i + 1)) }; };

/** Each list a row of its own under Mine sanger: its name, a button that plays all of it, and its songs. */
function listTiles(): string {
  const covers = new Map(wallAlbums().map((a) => [a.uri, a]));
  return state.lists.map((l) => `<div class="vg-lower__row"><section class="vg-sec vg-sec--list" data-section="list:${l.id}" aria-labelledby="vg-h-list-${l.id}">
    <div class="vg-own__head"><h2 class="vg-h" id="vg-h-list-${l.id}">${esc(l.name)}</h2>
      <button class="vg-own__edit" type="button" data-nav data-key="list-edit:${l.id}" data-list-edit="${l.id}" aria-label="Endre lista ${esc(l.name)}">${I.pen}</button>
      ${l.songs.length ? `<button class="vg-act vg-list__play" type="button" data-nav data-key="list-play:${l.id}" data-list-play="${l.id}">${I.play}<span>Spill lista</span></button>` : ""}</div>
    ${l.songs.length ? `<div class="vg-songs">${l.songs.map((s) => `<button class="vg-song" type="button" data-nav data-key="list:${l.id}:${esc(songKeyOf(s))}" data-list-from="${l.id}" data-list-song="${esc(songKeyOf(s))}">
        <span class="vg-song__art">${art(covers.get(s.album)?.cover ?? null, s.title, "small")}</span>
        <span class="vg-song__txt"><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span></button>`).join("")}</div>`
      : `<p class="vg-own__empty">Lista er tom. Trykk <kbd>G</kbd> mens en sang spilles, så kan du legge den her.</p>`}
  </section></div>`).join("");
}

async function refreshLists(): Promise<void> {
  const o = await api.songLists();
  if (o) setLists(o);
}
/** The list she just took away, while Z still brings it back (logic.ts, UNDO_MS). The server is told when that time is over. */
let listUndo: { list: api.SongList; place: number; timer: number } | null = null;
function setLists(got: api.SongLists): void {
  const o = listUndo ? { ...got, lists: got.lists.filter((l) => l.id !== listUndo!.list.id) } : got;
  const same = JSON.stringify(o.lists) === JSON.stringify(state.lists);
  state.lists = o.lists;
  state.listMax = o.max;
  if (same) return;
  renderLower();
  if (sheet?.kind === "song" || (sheet?.kind === "list" && sheet.id !== null)) renderSheet();
}

/** The list from its first song, or from the one she pressed. */
function playList(id: number, from?: api.SongRef): void {
  const l = state.lists.find((x) => x.id === id), s = from ? l?.songs.find((x) => x.album === from.album && x.n === from.n) : l?.songs[0];
  if (!l || !s) return;
  state.hope = { np: { ...api.IDLE, state: "playing", uri: s.album, title: s.title, sub: s.artist, cover: wallAlbums().find((a) => a.uri === s.album)?.cover ?? null, track: s.n }, until: Date.now() + 8000 };
  volumeAt = Infinity;
  renderDock();
  void api.playList(id, state.step, from).then((ok) => {
    volumeAt = Date.now();
    if (ok) void api.played(s.album); else state.hope = null;
    setTimeout(() => void poll(), 700);
  });
}

/** Which song G is about: the one she stands on in a record's list, or the one that plays. null: none a list can take. */
function songForList(): Chosen | null {
  const at = (document.activeElement as HTMLElement | null)?.dataset.track, np = shown();
  const uri = sheet?.kind === "detail" ? sheet.uri : np.state === "idle" ? null : np.uri, n = at ? Number(at) : sheet?.kind === "detail" ? null : np.track;
  return chosen(uri, n);
}
function chosen(uri: string | null, n: number | null): Chosen | null {
  const a = wallAlbums().find((x) => x.uri === uri), s = a?.tracks?.find((x) => x.n === n);
  return a && s ? { album: a.uri, n: s.n, title: s.title, artist: a.artist } : null;
}
function openChooser(song: Chosen | null): void {
  if (!song) {
    const np = shown();
    toastLine(sheet?.kind === "detail" ? "Gå til en sang i lista, og trykk G" : np.state === "idle" ? "Spill en sang først, så kan du legge den i en liste" : "Bare sanger fra plater på veggen din kan legges i en liste");
    return;
  }
  const back = sheet?.kind === "detail" || sheet?.kind === "now" ? sheet : null;
  if (sheet) { sheet = { kind: "song", song, back }; renderSheet(); firstInSheet(); } else openSheet({ kind: "song", song, back });
}
const firstInSheet = () => sheetHost.querySelector<HTMLElement>("[data-sheet-first]")?.focus();

/** Where a song goes: Mine sanger and her lists, each on or off, and a new one. */
function songBody(sh: Extract<Sheet, { kind: "song" }>): string {
  const { song } = sh, heart = isHearted(wallAlbums(), song.album, song.n) === true;
  const chip = (on: boolean, data: string, key: string, icon: string, name: string, first = false) =>
    `<button class="vg-act vg-choose__in" type="button" data-nav data-key="${key}" ${data} aria-pressed="${on}"${first ? " data-sheet-first" : ""}>${on ? I.check : icon}<span>${esc(name)}</span></button>`;
  const lists = state.lists.map((l, i) => chip(l.songs.some((s) => s.album === song.album && s.n === song.n), `data-list-put="${l.id}"`, `s:l${l.id}`, I.list, l.name, i === 0)).join("");
  return `<div class="vg-choose">
    <p class="vg-sheet__kind">Legg i liste</p>
    <h2 class="vg-sheet__h">${esc(song.title)}</h2>
    <p class="vg-sheet__sub">${esc(song.artist)}</p>
    <div class="vg-choose__all">${chip(heart, "data-list-heart", "s:lh", I.heart, "Mine sanger")}${lists}
      ${state.lists.length < state.listMax ? `<button class="vg-act vg-choose__in" type="button" data-nav data-key="s:lnew" data-list-new${state.lists.length ? "" : " data-sheet-first"}>${I.plus}<span>Ny liste</span></button>` : ""}</div>
  </div>`;
}
function putInList(id: number): void {
  if (sheet?.kind !== "song") return;
  const { song } = sheet, l = state.lists.find((x) => x.id === id);
  if (!l) return;
  const on = !l.songs.some((s) => s.album === song.album && s.n === song.n);
  // Shown at once; the server's answer is the truth a moment later.
  state.lists = state.lists.map((x) => x.id !== id ? x : { ...x, songs: on ? [...x.songs, song] : x.songs.filter((s) => !(s.album === song.album && s.n === song.n)) });
  renderLower();
  renderSheet();
  void api.listSong(id, song, on).then((o) => {
    if (!o) return void refreshLists();
    if (on && !o.ok) toastLine(`${l.name} er full`);
    setLists(o);
  });
}
function heartChosen(): void {
  if (sheet?.kind !== "song") return;
  const { song } = sheet, t = wallAlbums().find((a) => a.uri === song.album)?.tracks?.find((x) => x.n === song.n);
  if (!t) return;
  const on = !t.favouriteManual;
  t.favouriteManual = on;
  redrawSongs();
  void api.favourite(song.album, song.n, on).then((ok) => { if (!ok) { t.favouriteManual = !on; redrawSongs(); } });
}

/** A list's own sheet: its name, and its songs, which move up or go out. A new one has only the name. */
function listBody(sh: Extract<Sheet, { kind: "list" }>): string {
  const have = sh.id === null ? null : state.lists.find((l) => l.id === sh.id) ?? null;
  return `<form class="vg-shelfform" data-list-form autocomplete="off">
    <p class="vg-sheet__kind">${have ? "Liste" : "Ny liste"}</p>
    <h2 class="vg-sheet__h" id="vg-list-h">${have ? "Navnet på lista" : "Gi lista et navn"}</h2>
    <input class="vg-shelfform__in" id="vg-list-name" type="text" maxlength="24" spellcheck="false" enterkeyhint="done"
      aria-labelledby="vg-list-h" aria-describedby="vg-list-hint"${sh.bad ? ` aria-invalid="true"` : ""} value="${esc(have?.name ?? "")}" data-nav data-key="s:name" data-sheet-first>
    <p class="vg-shelfform__hint" id="vg-list-hint" role="status"${sh.bad ? " data-bad" : ""}>${sh.bad ? BAD_NAME : "For eksempel Dansesanger eller Til bilturen."}</p>
    ${have?.songs.length ? `<ol class="vg-listsongs">${have.songs.map((s, i) => `<li><span class="vg-listsongs__t"><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span>
      <button class="vg-act" type="button" data-nav data-key="s:up:${esc(songKeyOf(s))}" data-list-up="${esc(songKeyOf(s))}" aria-label="Flytt ${esc(s.title)} opp"${i ? "" : " disabled"}>${I.up}</button>
      <button class="vg-act" type="button" data-nav data-key="s:out:${esc(songKeyOf(s))}" data-list-out="${esc(songKeyOf(s))}" aria-label="Ta ut ${esc(s.title)}">${I.close}</button></li>`).join("")}</ol>` : ""}
    <div class="vg-acts">
      <button class="vg-act vg-act--go" type="submit" data-nav data-key="s:save">${I.check}<span>Lagre</span><kbd>Enter</kbd></button>
      ${have ? `<button class="vg-act vg-act--away" type="button" data-nav data-key="s:rm" data-list-remove="${have.id}">${I.close}<span>Ta bort lista. Sangene blir der de er</span></button>` : ""}
    </div>
  </form>`;
}
const BAD_NAME = "Bruk bokstaver og tall. Navnet kan ha opptil 24 tegn.";
/** A name the server would not have: the line under the field says so, aloud too, and the field has the keyboard. */
function refused(field: string, hint: string): void {
  const f = document.getElementById(field) as HTMLInputElement, h = document.getElementById(hint)!;
  h.textContent = BAD_NAME;
  h.toggleAttribute("data-bad", true);
  f.setAttribute("aria-invalid", "true");
  f.focus();
}
async function saveList(): Promise<void> {
  if (sheet?.kind !== "list") return;
  const sh = sheet, name = (document.getElementById("vg-list-name") as HTMLInputElement | null)?.value ?? "";
  const o = sh.id === null ? await api.listCreate(name, sh.song) : await api.listRename(sh.id, name);
  if (!o || sheet !== sh) return;
  if (o.reason === "name") {
    sheet = { ...sh, bad: true };
    refused("vg-list-name", "vg-list-hint");
    return;
  }
  setLists(o);
  leaveList();
}
/** From a list's sheet to the song it was made for, from the song to where it was chosen, and else to the wall. */
function leaveList(): void {
  const to = sheet?.kind === "list" && sheet.song ? { kind: "song" as const, song: sheet.song, back: sheet.back } : sheet?.kind === "song" ? sheet.back : null;
  if (!to || (to.kind === "now" && shown().state === "idle")) return closeSheet();
  const song = sheet?.kind === "song" ? sheet.song : null;
  sheet = to;
  renderSheet();
  // On the record's page she is on the song again, and on "Spilles nå" on the button she came by.
  const from = song && to.kind !== "song" ? sheetHost.querySelector<HTMLElement>(to.kind === "detail" ? `[data-key="t:${song.n}"]` : `[data-key="s:list"]`) : null;
  if (from) { from.focus({ preventScroll: true }); from.scrollIntoView({ block: "nearest" }); } else firstInSheet();
}
function changeList(key: string, how: "up" | "out"): void {
  if (sheet?.kind !== "list" || sheet.id === null) return;
  const song = songOf(key), id = sheet.id;
  // What she has typed in the name's field stays there while the songs move.
  const typed = (document.getElementById("vg-list-name") as HTMLInputElement | null)?.value;
  // The light stays on the song that moved, and on the next one when a song went out; the list stays where she had it.
  const before = state.lists.find((l) => l.id === id)?.songs.map(songKeyOf) ?? [], at = before.indexOf(key), next = how === "up" ? key : before[at + 1] ?? before[at - 1];
  const top = sheetHost.querySelector(".vg-listsongs")?.scrollTop ?? 0, stood = listRows();
  void (how === "up" ? api.listUp(id, song) : api.listSong(id, song, false)).then((o) => {
    if (!o) return;
    setLists(o);
    const field = document.getElementById("vg-list-name") as HTMLInputElement | null, list = sheetHost.querySelector(".vg-listsongs");
    if (field && typed !== undefined) field.value = typed;
    if (list) list.scrollTop = top;
    slideRows(stood);
    const on = next === undefined ? null : [`s:${how}:${next}`, `s:out:${next}`].map((k) => sheetHost.querySelector<HTMLButtonElement>(`[data-key="${CSS.escape(k)}"]`)).find((b) => b && !b.disabled);
    if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: "nearest" }); } else if (!sheetHost.contains(document.activeElement)) firstInSheet();
  });
}
/** The songs of the open list, and how high in the list each stands. */
const listRows = () => new Map(Array.from(sheetHost.querySelectorAll<HTMLElement>(".vg-listsongs li"), (li) => [li.querySelector<HTMLElement>("[data-list-out]")!.dataset.listOut!, li.offsetTop]));
/** Every song that has another place than it had glides there, so she sees which one passed which. */
function slideRows(stood: Map<string, number>): void {
  if (still()) return;
  sheetHost.querySelectorAll<HTMLElement>(".vg-listsongs li").forEach((li) => {
    const was = stood.get(li.querySelector<HTMLElement>("[data-list-out]")!.dataset.listOut!);
    if (was !== undefined && was !== li.offsetTop) li.animate([{ transform: `translateY(${was - li.offsetTop}px)` }, { transform: "none" }], { duration: 160, easing: "cubic-bezier(.16, 1, .3, 1)" });
  });
}
function removeList(id: number): void {
  const place = state.lists.findIndex((l) => l.id === id);
  if (place < 0) return;
  dropListNow();
  listUndo = { list: state.lists[place], place, timer: window.setTimeout(dropListNow, UNDO_MS) };
  state.lists = state.lists.filter((l) => l.id !== id);
  renderLower();
  closeSheet();
  toastLine("Lista er tatt bort. Trykk Z for å få den tilbake", UNDO_MS, putListBack);
}
/** The time to change her mind is over, or she takes away another: now it goes for good. */
function dropListNow(): void {
  if (!listUndo) return;
  const { list, timer } = listUndo;
  clearTimeout(timer);
  void api.listRemove(list.id).then((o) => { if (listUndo?.list.id === list.id) listUndo = null; if (o) setLists(o); });
}
function putListBack(): boolean {
  if (!listUndo) return false;
  const { list, place, timer } = listUndo;
  clearTimeout(timer);
  listUndo = null;
  document.querySelector(".vg-toast")?.remove();
  state.lists = [...state.lists.slice(0, place), list, ...state.lists.slice(place)];
  renderLower();
  if (!sheet) focus(lower.querySelector<HTMLElement>(`[data-key="${CSS.escape(`list-play:${list.id}`)}"]`));
  return true;
}

/** Leaving the wall for the site: the record pauses first, so the two never sing over each other. */
async function openDoor(): Promise<void> {
  if (shown().state === "playing") await api.playPause();
  // Told first, or the parent is shown a page that does not answer. She does not wait for it.
  void sayAway("korarti");
  location.assign(KORARTI);
}

// ── Min topp 10: her own chart (store/top10.ts) ──────────────────────
let topStale10 = false;
const inTop10 = () => !!(document.activeElement as HTMLElement | null)?.closest(".vg-sec--top10");
/** The record she just took out of her list, while Z still puts it back. */
let topUndo: { uri: string; place: number; until: number } | null = null;
const topPlace = (uri: string): number | null => { const i = state.top10.indexOf(uri); return i < 0 ? null : i + 1; };

function topAlbums(): WallAlbum[] {
  const w = wallAlbums();
  return state.top10.map((u) => w.find((a) => a.uri === u)).filter((a): a is WallAlbum => !!a);
}

/**
 * "Min topp 10": up to ten of her records, number 1 her favourite, each with a big place on it
 * like Topplista's in the shop. Enter shows its songs, P plays it, R moves a record up, Shift+← → move it, X or Delete
 * take it out. With nothing on it, one line says how a record gets there.
 */
function top10Tile(): string {
  const list = topAlbums();
  return `<section class="vg-sec vg-sec--top10" data-section="top10" aria-labelledby="vg-h-top10">
    <div class="vg-top10__head"><h2 class="vg-h" id="vg-h-top10">Min topp 10</h2>${list.length
      ? `<p class="vg-top10__hint"><kbd>Enter</kbd>sangene · <kbd>P</kbd>spill · <kbd>R</kbd>flytt opp · <kbd>Shift</kbd>+<kbd>←</kbd><kbd>→</kbd>flytt · <kbd>X</kbd>ta ut</p>` : ""}</div>
    ${list.length ? `<div class="vg-top10s" data-top10-row>${list.map((a, i) => {
      byUri.set(a.uri, { kind: "album", album: a });
      return `<button class="vg-top10" type="button" data-nav data-key="t10:${esc(a.uri)}" data-play="${esc(a.uri)}" data-top10="${esc(a.uri)}" data-record
          aria-label="Nummer ${i + 1}: ${esc(a.title)} – ${esc(a.artist)}"${isPlaying(a.uri) ? " data-playing" : ""}>
        <span class="vg-top10__art">${art(a.cover, a.title, "small")}<span class="vg-top10__n" aria-hidden="true">${i + 1}</span></span>
        <span class="vg-top10__name" data-detail="${esc(a.uri)}">${esc(a.title)}</span><span class="vg-top10__by">${kindTag(a)}<span>${esc(a.artist)}</span></span></button>`;
    }).join("")}</div>`
      : `<p class="vg-top10__empty">Hvilke plater er best? Trykk <kbd>R</kbd> på en plate for å sette den på din topp 10.</p>`}
  </section>`;
}

/** Her list changed here: drawn at once, celebrated when number 1 is new, kept by the server a moment later. */
function setTop(list: string[], focusUri?: string): void {
  const was1 = state.top10[0];
  state.top10 = list.slice(0, TOP_MAX);
  const inRow = inTop10();
  renderLower();
  if (focusUri && inRow) focus(lower.querySelector<HTMLElement>(`[data-key="${CSS.escape(`t10:${focusUri}`)}"]`));
  if (state.top10[0] && state.top10[0] !== was1) newNumberOne();
  if (sheet?.kind === "detail") renderSheet();
  void api.setTop10(state.top10).then((kept) => {
    if (kept && kept.join("|") !== state.top10.join("|")) { state.top10 = kept; renderLower(); }
  });
}

function newNumberOne(): void {
  BS.wake();
  BS.crown();
  lower.querySelector(".vg-top10:first-child .vg-top10__n")?.classList.add("is-crowned");
  document.querySelector(".vg-ny-one")?.remove();
  const el = document.createElement("div");
  el.className = "vg-ny-one";
  el.setAttribute("role", "status");
  el.textContent = "Ny nummer 1!";
  vg().append(el);
  setTimeout(() => el.remove(), 1900);
}

/** R: into her list at the bottom, or one place up. */
function rank(uri: string): void {
  if (!wallAlbums().some((a) => a.uri === uri)) return;
  const r = rankUp(state.top10, uri);
  if (r.full) { toastLine("Topp 10 er full. Ta ut en plate først med X"); return; }
  if (r.list.join("|") === state.top10.join("|")) { toastLine("Den er nummer 1 på din topp 10!"); return; }
  setTop(r.list, uri);
  const p = r.list.indexOf(uri) + 1;
  if (p !== 1) toastLine(`Nr. ${p} på din topp 10`);
}

function moveTop(uri: string, by: number): void {
  const l = rankMove(state.top10, uri, by);
  if (l.join("|") !== state.top10.join("|")) setTop(l, uri);
}

function removeTop(uri: string): void {
  const place = state.top10.indexOf(uri);
  if (place < 0) return;
  const next = state.top10[place + 1] ?? state.top10[place - 1];
  topUndo = { uri, place, until: Date.now() + UNDO_MS };
  setTop(rankOut(state.top10, uri));
  // From the record's own page she stays on it, by the button that puts it back in.
  if (sheet) sheetHost.querySelector<HTMLElement>('[data-key="s:rank"]')?.focus();
  else focus((next ? lower.querySelector<HTMLElement>(`[data-key="${CSS.escape(`t10:${next}`)}"]`) : null) ?? coverOf(uri) ?? firstOnWall());
  toastLine("Tatt ut av topp 10. Trykk Z for å sette den tilbake", UNDO_MS, putTopBack);
}

function putTopBack(): boolean {
  if (!topUndo || Date.now() > topUndo.until) return false;
  const { uri, place } = topUndo;
  topUndo = null;
  document.querySelector(".vg-toast")?.remove();
  setTop(rankBack(state.top10, uri, place));
  if (!sheet) focus(lower.querySelector<HTMLElement>(`[data-key="${CSS.escape(`t10:${uri}`)}"]`));
  return true;
}

async function refreshTop10(): Promise<void> {
  const t = await api.top10();
  if (!t || t.join("|") === state.top10.join("|")) return;
  state.top10 = t;
  if (inTop10()) topStale10 = true; else renderLower();
}

/** A drag in the row (a finger or the mouse): the record goes where it is let go. */
{
  let drag: { uri: string; el: HTMLElement; x: number; moved: boolean; id: number } | null = null;
  const slotAt = (x: number) => {
    const tiles = Array.from(lower.querySelectorAll<HTMLElement>(".vg-top10"));
    let i = tiles.findIndex((t) => { const r = t.getBoundingClientRect(); return x < r.left + r.width / 2; });
    if (i < 0) i = tiles.length;
    return { tiles, i };
  };
  lower.addEventListener("pointerdown", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>(".vg-top10");
    if (!el || e.button !== 0) return;
    drag = { uri: el.dataset.top10!, el, x: e.clientX, moved: false, id: e.pointerId };
  });
  lower.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) < 12) return;
    if (!drag.moved) { drag.moved = true; drag.el.classList.add("is-dragging"); drag.el.setPointerCapture(e.pointerId); }
    const { tiles, i } = slotAt(e.clientX);
    tiles.forEach((t, j) => t.classList.toggle("is-drop-before", j === i && t !== drag!.el));
  });
  const end = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    d.el.classList.remove("is-dragging");
    if (!d.moved) return;
    const { tiles, i } = slotAt(e.clientX);
    tiles.forEach((t) => t.classList.remove("is-drop-before"));
    const from = state.top10.indexOf(d.uri);
    const to = i > from ? i - 1 : i;
    // The click that ends a drag does not also play the record. It comes at once or not at all, so the next one is hers.
    const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
    addEventListener("click", eat, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", eat, true), 50);
    if (to !== from) moveTop(d.uri, to - from);
  };
  lower.addEventListener("pointerup", end);
  lower.addEventListener("pointercancel", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.el.classList.remove("is-dragging"); drag = null;
    lower.querySelectorAll(".is-drop-before").forEach((t) => t.classList.remove("is-drop-before"));
  });
}

/** The rows a parent filled. A row with nothing in it is not drawn at all — never an empty box. */
function renderLower(): void {
  const { radio, podcast, audiobook } = state.shelves;
  const listening = listeningOrder(podcast, audiobook);
  // Two rows of two, then the stories across: her own songs and what she does, what she played
  // and the radio. A row with one section gives it the whole width.
  const row = (...secs: string[]) => { const on = secs.filter(Boolean); return on.length ? `<div class="vg-lower__row">${on.join("")}</div>` : ""; };
  keepFocus(lower, () => {
    // Mine sanger first, straight under her wall, where she sees the hearts she gave.
    // An empty Min topp 10 is one small card beside them, not a row of its own (on a short
    // screen that row pushed the radio below the edge).
    const topEmpty = topAlbums().length === 0;
    lower.innerHTML = row(songsTile(), doorTile(), topEmpty ? top10Tile() : "") + listTiles() + (topEmpty ? "" : row(top10Tile())) + ownTiles() +
      row(recentTile(), radio.length ? `<section class="vg-sec vg-sec--radio" data-section="radio" aria-labelledby="vg-h-radio">
        <h2 class="vg-h" id="vg-h-radio">Radio, direkte</h2><div class="vg-radios">${radio.map(radioTile).join("")}</div></section>` : "") +
      (listening.length ? `<section class="vg-sec vg-sec--listen" data-section="listen" aria-labelledby="vg-h-listen">
        <h2 class="vg-h" id="vg-h-listen">${podcast.length && audiobook.length ? "Hørespill, podkast og bøker" : podcast.length ? "Hørespill og podkast" : "Lydbøker"}</h2>
        <div class="vg-listens">${listening.map(listenTile).join("")}</div></section>` : "");
  });
  lower.hidden = false;
  recentStale = false;
  topStale10 = false;
}

/**
 * Nylig spilt changes as she listens, but never under her: while she stands in that row it
 * keeps its order, and it is redrawn when she has walked on.
 */
let recentStale = false;
const inRecent = () => !!(document.activeElement as HTMLElement | null)?.closest(".vg-sec--recent");
function recentChanged(): void {
  if (recentRecords(historyItems).map((a) => a.uri).join("|") === recentShape) return;
  if (inRecent()) recentStale = true; else renderLower();
}
home.addEventListener("focusin", () => { if ((recentStale && !inRecent()) || (topStale10 && !inTop10())) renderLower(); });

// ── now playing ──────────────────────────────────────────────────────
const shown = (): NowPlaying => (state.hope && Date.now() < state.hope.until ? state.hope.np : state.np);

/**
 * The volume: a real control, not a gauge. Quieter and louder at the ends, and the bar between
 * them can be pressed or dragged to any step. When it has focus, ← and → move it; + and − work
 * from anywhere, as before. It is redrawn in place (paintVolume) so a drag is never cut short
 * by the dock re-rendering under the pointer.
 */
function volumeControl(key: string): string {
  return `<div class="vg-vol" role="slider" tabindex="0" data-nav data-key="${key}" data-vol aria-label="Lydstyrke"
      aria-valuemin="0" aria-valuemax="${api.VOLUME_STEPS}">
    <button class="vg-vol__end" type="button" tabindex="-1" data-vol-by="-1" aria-label="Lavere">${I.quiet}</button>
    <span class="vg-vol__track" data-vol-track>${Array.from({ length: api.VOLUME_STEPS }, () => "<i></i>").join("")}</span>
    <button class="vg-vol__end" type="button" tabindex="-1" data-vol-by="1" aria-label="Høyere">${I.loud}</button>
  </div>`;
}

function paintVolume(): void {
  for (const v of Array.from(document.querySelectorAll<HTMLElement>("[data-vol]"))) {
    v.setAttribute("aria-valuenow", String(state.step));
    v.setAttribute("aria-valuetext", state.step ? `${state.step} av ${api.VOLUME_STEPS}` : "Av");
    v.querySelectorAll("i").forEach((i, n) => i.classList.toggle("on", n < state.step));
  }
}

let dockShape = "";
/**
 * "Syng med" in the dock (0.9.43): only for a song whose words are here, so a press never finds
 * nothing. The words are asked for once per song (lyricsFor), which also serves Y and the scene.
 */
function canSing(np: NowPlaying): boolean {
  if (np.state === "idle" || !np.duration || np.seek) return false;
  const l = lyricsFor(np);
  return !l.loading && !!l.data;
}
const singButton = (text: string) => `<button class="vg-dock__sing" type="button" data-nav data-key="sing" data-sing>${text}<kbd>Y</kbd></button>`;
function renderDock(): void {
  const np = shown();
  const heart = np.state === "idle" ? null : hearted(np);
  const hang = np.state !== "idle" && canHang(np);
  // With Synge on and a microphone plugged in, any song can be sung to, words or not (synge.ts).
  // With no song on, "Syng" is there all the same: she may want only her own voice.
  const mic = syngeReady() && (np.state === "idle" || (!!np.duration && !np.seek));
  const sing = canSing(np) || mic;
  const shape = np.state === "idle" ? `idle|${mic}` : `${np.uri}|${np.title}|${np.state}|${np.cover?.lg ?? ""}|${np.brand?.art ?? ""}|${np.track}|${!!np.seek}|${heart}|${hang}|${sing}|${mic}`;
  if (shape !== dockShape) {
    dockShape = shape;
    keepFocus(dock, () => {
      dock.dataset.state = np.state;
      dock.toggleAttribute("data-hangs", hang);
      dock.innerHTML = np.state === "idle"
        ? `<span class="vg-dock__idle">Stille. Velg noe på veggen, eller trykk <kbd>S</kbd> for å søke.</span>${mic ? singButton("Syng") : ""}${volumeControl("vol")}`
        : `<button class="vg-dock__open" type="button" data-nav data-key="np" data-open-now aria-label="Det som spilles nå: ${esc(np.title)}">
          <span class="vg-dock__art">${stationArt(np, "small")}</span>
          <span class="vg-dock__txt"><b>${esc(np.title)}</b><small>${esc(np.sub)}</small>
            ${!isLive(np) ? `<span class="vg-bar vg-bar--dock"><i data-np-bar></i></span>` : `<span class="vg-dock__live"><i></i>Direkte</span>`}</span>
          <span class="vg-dock__time" data-np-time></span></button>
          ${np.seek ? seekButton(-10, "back", "vg-dock__btn") : ""}
          <button class="vg-dock__btn vg-dock__btn--main" type="button" data-nav data-key="toggle" data-toggle
            aria-label="${np.state === "paused" ? "Spill" : "Pause"}">${np.state === "paused" ? I.play : I.pause}</button>
          <kbd class="vg-dock__space" aria-hidden="true">Mellomrom</kbd>
          ${np.seek ? seekButton(10, "fwd", "vg-dock__btn") : ""}
          ${np.duration ? `<button class="vg-dock__btn" type="button" data-nav data-key="next" data-next aria-label="Neste">${I.next}</button>` : ""}
          ${hang ? `<button class="vg-dock__sing vg-dock__hang" type="button" data-nav data-key="hang" data-hang>${I.plus}<span>Fest på veggen</span></button>` : ""}
          ${heart === null ? "" : `<button class="vg-dock__btn vg-dock__heart" type="button" data-nav data-key="heart" data-heart aria-pressed="${heart}"
            aria-label="${heart ? "Fjern fra Mine sanger" : "Legg til i Mine sanger"}">${I.heart}</button>`}
          ${sing ? singButton(mic ? "Syng" : "Syng med") : ""}
          ${volumeControl("vol")}`;
    });
    renderNowBar();
    paintVolume();
    markPlaying();
    renderLytt();
    if (sheet?.kind === "now") renderSheet();
    else if (sheet) markTracks();
  }
  syngeNow();
  synthenNow();
  tick();
}

// ── the strip under every room (nowbar.ts) ───────────────────────────
/** For the trackpad alone: nothing in it takes the focus, so a game or a search keeps the keys. */
function renderNowBar(): void {
  const np = shown(), idle = np.state === "idle";
  nowHost.dataset.state = np.state;
  nowHost.innerHTML = `${idle ? `<span class="vg-now__idle">Stille</span>` : `
    <span class="vg-now__art">${stationArt(np, "small")}</span>
    <span class="vg-now__txt"><b>${esc(np.title)}</b><small>${esc(np.sub)}</small></span>
    <button class="vg-dock__btn vg-dock__btn--main" type="button" tabindex="-1" data-toggle
      aria-label="${np.state === "paused" ? "Spill" : "Pause"}">${np.state === "paused" ? I.play : I.pause}</button>
    ${np.duration ? `<button class="vg-dock__btn" type="button" tabindex="-1" data-next aria-label="Neste">${I.next}</button>` : ""}`}
    ${volumeControl("nv").replace('tabindex="0" data-nav data-key="nv" ', 'tabindex="-1" ')}
    ${np.duration && !idle ? `<span class="vg-now__bar"><i data-np-bar></i></span>` : ""}`;
}
/** Up while something lies over the wall, except what is playing now's own page, which has it all, and her present. */
function placeNowBar(): void {
  const up = dock.inert && sheet?.kind !== "now" && !giftUp();
  if (up === !nowHost.hidden) return;
  nowHost.hidden = !up;
  document.documentElement.toggleAttribute("data-now", up);
  if (up) { paintVolume(); tick(); }
  // The rooms drawn to a stage measure themselves again (arcade.ts, synge.ts, synthen.ts, verden.ts).
  dispatchEvent(new Event("resize"));
}
nowHost.addEventListener("pointerdown", (e) => e.preventDefault());
new MutationObserver(placeNowBar).observe(dock, { attributes: true, attributeFilter: ["inert"] });
new MutationObserver(placeNowBar).observe(sheetHost, { childList: true });

/** Ten seconds back or forward, for a story (a podcast, a hørespill, a book). Keys: , and . */
const seekButton = (by: -10 | 10, key: string, cls: string) =>
  `<button class="${cls} vg-seek" type="button" data-nav data-key="${cls === "vg-dock__btn" ? "" : "s:"}${key}" data-seek="${by}"
    aria-label="${by < 0 ? "Ti sekunder tilbake" : "Ti sekunder fram"}">${by < 0 ? I.back10 : I.fwd10}<kbd>${by < 0 ? "," : "."}</kbd></button>`;

function tick(): void {
  const np = shown();
  if (np.state === "idle") return;
  const e = elapsedNow(np, state.hope && Date.now() < state.hope.until ? Date.now() : state.polledAt, Date.now());
  const f = np.duration ? Math.min(1, e / np.duration).toFixed(4) : "0";
  for (const bar of Array.from(document.querySelectorAll<HTMLElement>("[data-np-bar]"))) bar.style.transform = `scaleX(${f})`;
  for (const t of Array.from(document.querySelectorAll<HTMLElement>("[data-np-time]"))) t.textContent = np.duration ? `${clock(e)} / ${clock(np.duration)}` : clock(e);
  for (const t of Array.from(document.querySelectorAll<HTMLElement>("[data-np-at]"))) t.textContent = clock(e);
  for (const t of Array.from(document.querySelectorAll<HTMLElement>("[data-np-left]"))) t.textContent = np.duration ? `−${clock(np.duration - e)}` : "";
  const lb = lyttHost.querySelector<HTMLElement>("[data-lytt-bar]");
  if (lb && np.duration) lb.style.transform = `scaleX(${Math.min(1, e / np.duration).toFixed(4)})`;
}

function markPlaying(): void {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-play]"))) {
    el.toggleAttribute("data-playing", isPlaying(el.dataset.play!));
  }
}

async function poll(): Promise<void> {
  const np = await api.nowPlaying();
  const now = Date.now();
  // No answer is not "nothing plays": the last answer stands (the dock, the now sheet, Space),
  // and its clock keeps running from when it was true.
  state.np = nowAfterPoll(state.np, np, state.answeredAt, now);
  if (np) {
    state.polledAt = state.answeredAt = now;
    // Until it does what she asked: a record being fetched is not a paused one.
    if (state.hope && np.uri === state.hope.np.uri && np.state === state.hope.np.state) state.hope = null;
    if (np.ceiling) ceilingNow = np.ceiling / 100;
    const step = stepFromSpeaker(state.step, np, api.VOLUME_STEPS, now - volumeAt > GRACE_MS);
    if (step !== state.step) { state.step = step; paintVolume(); }
  }
  renderDock();
  void lightTick();
}

// ── doing things ─────────────────────────────────────────────────────
/** `counts` false: a song in a game, which is not one she chose to play. Answers whether the speaker took it. */
async function play(uri: string, from?: api.WallTrack, counts = true): Promise<boolean> {
  const it = byUri.get(uri);
  if (!it) return false;
  // The record already on: Enter resumes it if paused and otherwise leaves it alone.
  if (!from && playingUri() === uri && shown().state !== "idle") {
    if (shown().state === "paused") togglePause();
    return true;
  }
  const np: NowPlaying = it.kind === "album"
    ? { ...api.IDLE, state: "playing", uri, title: from?.title ?? it.album.title, sub: it.album.artist, cover: it.album.cover, track: from?.n ?? null }
    : { ...api.IDLE, state: "playing", uri, title: it.item.title, sub: lineFor(it.item), cover: it.item.cover, brand: it.item.brand,
        elapsed: it.item.position, duration: it.item.duration };
  state.hope = { np, until: Date.now() + 5000 };
  volumeAt = Infinity;
  renderDock();
  const ok = await api.play(uri, state.step, from);
  volumeAt = Date.now();
  if (ok && counts && it.kind === "album") void api.played(uri);
  if (!ok) state.hope = null;
  setTimeout(() => void poll(), 700);
  return ok;
}

function togglePause(): void {
  if (shown().state === "idle") return;
  if (state.hope && Date.now() < state.hope.until) state.hope.np = { ...state.hope.np, state: state.hope.np.state === "paused" ? "playing" : "paused" };
  // After a long pause the speaker fetches the song again, which takes a moment: the button must not flip back.
  else if (state.np.state === "paused") state.hope = { np: { ...state.np, state: "playing" }, until: Date.now() + 8000 };
  else state.np = { ...state.np, state: "paused", elapsed: elapsedNow(state.np, state.polledAt, Date.now()) };
  state.polledAt = Date.now();
  renderDock();
  void api.playPause().then((ok) => { if (!ok) state.hope = null; setTimeout(() => void poll(), 500); });
}

/** , and . — the clock moves at once, and the speaker follows. Nothing happens on a song or a station. */
function stepStory(by: -10 | 10): void {
  if (state.hope && Date.now() < state.hope.until) return;
  const to = stepIn(state.np, elapsedNow(state.np, state.polledAt, Date.now()), by);
  if (to === null) return;
  state.np = { ...state.np, elapsed: to };
  state.polledAt = Date.now();
  tick();
  void api.seek(by).then(() => setTimeout(() => void poll(), 900));
}

function next(): void {
  if (shown().state === "idle") return;
  void api.next().then(() => setTimeout(() => void poll(), 600));
}

function previous(): void {
  if (shown().state === "idle") return;
  void api.previous().then(() => setTimeout(() => void poll(), 600));
}

const STEP_KEY = "veggen.volume";
/** When a level of hers last reached the server, Infinity while one is on its way: for GRACE_MS after, the speaker may not have it yet. */
let volumeAt = 0;
function setStep(d: number): void { setStepTo(state.step + d); }

function setStepTo(to: number): void {
  const s = Math.max(0, Math.min(api.VOLUME_STEPS, to));
  if (s === state.step) return;
  state.step = s;
  try { localStorage.setItem(STEP_KEY, String(s)); } catch { /* a private window: the server's start level next time */ }
  paintVolume();
  volumeAt = Infinity;
  // Also when nothing plays: the bar shows the speaker's level, so a press must reach the speaker.
  void api.volume(s).then(() => { volumeAt = Date.now(); });
}

// Pressing or dragging along the bar. Captured, so a drag that leaves the bar keeps working.
document.addEventListener("pointerdown", (e) => {
  const track = (e.target as HTMLElement).closest<HTMLElement>("[data-vol-track]");
  if (!track) return;
  e.preventDefault();
  const at = (x: number) => { const r = track.getBoundingClientRect(); setStepTo(stepAt((x - r.left) / r.width, api.VOLUME_STEPS)); };
  at(e.clientX);
  track.setPointerCapture(e.pointerId);
  const move = (m: PointerEvent) => at(m.clientX);
  const up = () => { track.removeEventListener("pointermove", move); track.removeEventListener("pointerup", up); track.removeEventListener("pointercancel", up); };
  track.addEventListener("pointermove", move);
  track.addEventListener("pointerup", up);
  track.addEventListener("pointercancel", up);
});

/** Pinning from the palette (or a record's page): on the wall at once, and in the store a moment later. True when the store has it. */
async function pin(r: SearchAlbum, from?: string): Promise<boolean> {
  if (r.pinned) return true;
  r.pinned = true;
  state.pending.push({ album: r, at: Date.now() });
  state.fresh.add(r.uri);
  state.found[r.uri] = { at: new Date().toISOString(), from: from ?? null, known: true };
  renderWall();
  const ok = await api.pin(r.uri, from);
  if (!ok) {
    // Refused or lost: it quietly is not there. She is never told why.
    r.pinned = false;
    state.pending = state.pending.filter((p) => p.album.uri !== r.uri);
    renderWall();
    renderLower();
    renderResults();
    return false;
  }
  for (const wait of [1500, 5000, 15000]) setTimeout(() => void refreshWall(), wait);
  return true;
}

// ── what is playing, onto her wall ───────────────────────────────────
/** The record playing is not on her wall, and it is one the server will let her hang there. */
const canHang = (np: NowPlaying) => state.wall !== null && hangable(wallAlbums(), np);
/** Her hearts on songs from a record that waits for its number line (`uri#n`): the wall cannot show them itself yet. */
const heartSoon = new Set<string>();
/** Her heart on the playing song: true, false, or null when it can have none (logic.ts, isHearted). */
function hearted(np: NowPlaying): boolean | null {
  const on = isHearted(wallAlbums(), np.uri, np.track);
  if (on !== null || !np.uri || np.track === null) return on;
  return canHang(np) || state.pending.some((p) => p.album.uri === np.uri) ? heartSoon.has(`${np.uri}#${np.track}`) : null;
}
/** "Fest på veggen" on what is playing: the dock's button, the now page's, and J on a song from such a record. */
function hangPlaying(): Promise<boolean> {
  const np = shown();
  if (!canHang(np)) return Promise.resolve(false);
  const had = (document.activeElement as HTMLElement | null)?.dataset.hang !== undefined;
  const inSheet = sheet?.kind === "now";
  const done = pin({ uri: np.uri!, artist: np.album!.artist, title: np.album!.title, year: null, cover: np.cover, pinned: false });
  const redraw = () => { renderDock(); if (sheet?.kind === "now") renderSheet(); };
  redraw();
  // The button she pressed is gone, for the record hangs: she stands on the heart beside it.
  if (had) (inSheet ? sheetHost : dock).querySelector<HTMLElement>("[data-heart]")?.focus({ preventScroll: true });
  void done.then((ok) => { if (!ok) redraw(); });
  return done;
}

/** "Ny!" and the stories, from the server (store/found.ts). The wall redraws only if a sticker changed. */
async function refreshFound(): Promise<void> {
  const f = await api.found();
  if (!f) return;
  const now = new Date();
  const ny = (m: Record<string, api.Found>) => Object.keys(m).filter((u) => isNy(m[u], now)).sort().join("|");
  // A pin a moment old keeps its local story until the server has it.
  const merged = { ...f };
  for (const p of state.pending) if (!merged[p.album.uri] && state.found[p.album.uri]) merged[p.album.uri] = state.found[p.album.uri];
  const changed = ny(merged) !== ny(state.found);
  state.found = merged;
  if (changed) renderWall();
}

/** Platebutikken's host (butikk.ts): what the shop may ask of her wall. */
function hangFromShop(a: SearchAlbum, from: string): void {
  a.pinned = true;
  byUri.set(a.uri, { kind: "album", album: a });
  state.pending.push({ album: a, at: Date.now() });
  state.found[a.uri] = { at: new Date().toISOString(), from, known: true };
  renderWall();
  renderLower();
  for (const w of [1500, 5000, 15000]) setTimeout(() => { void refreshWall(); void refreshFound(); }, w);
}

async function refreshWall(): Promise<void> {
  const w = await api.wall();
  if (!w) return; // unreachable: keep the wall she has, rather than blink it away
  const before = wallShape(wallAlbums());
  state.wall = w;
  // A pin waits on the wall for its number line, through the half-hourly sweep if it must.
  state.pending = stillPending(state.pending, w, Date.now());
  const albums = wallAlbums();
  // A record's page and the now sheet read byUri: give them the store's copy, which has the
  // track list a search result or a fresh pin did not.
  for (const a of albums) byUri.set(a.uri, { kind: "album", album: a });
  // Its songs are here, and her hearts with them: the wall can say so itself.
  for (const k of heartSoon) if (w.some((a) => a.tracks?.length && k.startsWith(`${a.uri}#`))) heartSoon.delete(k);
  // Her sleeves only: the "Spilt N dager" tiles and the starter pack hang there too.
  if (wallShape(albums) === before && grid.querySelectorAll(".vg-cover").length === albums.length) return;
  renderWall();
  renderLower();
  // The number line of the record she is looking at just arrived: draw it under her.
  if (sheet?.kind === "detail" || sheet?.kind === "now") renderSheet();
}

async function refreshShelves(): Promise<void> {
  const s = await api.shelves();
  if (!s) return; // unreachable: her radio and stories stay where they are
  state.shelves = s;
  renderLower();
}

// ── taking a record down, with a way back ────────────────────────────
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const onWall = (uri: string) => (state.wall ?? []).some((a) => a.uri === uri);
const coverOf = (uri: string) => grid.querySelector<HTMLElement>(`[data-key="${CSS.escape(`a:${uri}`)}"]`);
/** The record she just took down, while Z still hangs it up again (logic.ts, UNDO_MS). */
let undo: { album: WallAlbum; until: number } | null = null;

/**
 * "Ta ned fra veggen", from the record's page or Backspace on its sleeve. The sleeve lifts off,
 * one line says how to get it back, and Z does that for eight seconds. Nothing is asked first:
 * the undo is the safety, not an "are you sure".
 */
function takeRecordDown(uri: string): void {
  const t = takeDown(wallAlbums(), uri);
  if (!t.taken || !onWall(uri)) return;
  if (sheet) closeSheet();
  undo = { album: t.taken, until: Date.now() + UNDO_MS };
  const finish = () => {
    // Z came first: the sleeve stays.
    if (undo?.album.uri !== uri) return;
    state.wall = (state.wall ?? []).filter((a) => a.uri !== uri);
    state.pending = state.pending.filter((p) => p.album.uri !== uri);
    state.top10 = rankOut(state.top10, uri);
    delete state.found[uri];
    renderWall();
    renderLower();
    focus((t.focus ? coverOf(t.focus) : null) ?? firstOnWall());
  };
  const tile = coverOf(uri);
  if (tile && !still()) { tile.classList.add("is-leaving"); setTimeout(finish, 420); } else finish();
  toastLine("Tatt ned. Trykk Z for å henge den opp igjen", UNDO_MS, hangUp);
  void api.unpin(uri);
}

/** Z: the record goes back where it hung, hearts and all (the server kept its place). */
function hangUp(): void {
  if (!undo || Date.now() > undo.until) return;
  const { album } = undo;
  undo = null;
  document.querySelector(".vg-toast")?.remove();
  state.wall = hangBack(state.wall ?? [], album);
  state.fresh.add(album.uri);
  renderWall();
  renderLower();
  focus(coverOf(album.uri));
  void api.pin(album.uri).then((ok) => {
    // Refused (a parent blocked it meanwhile): it quietly is not there, as for any pin.
    if (!ok) { state.wall = (state.wall ?? []).filter((a) => a.uri !== album.uri); renderWall(); renderLower(); }
    else void refreshOwn(); // back on the shelf it was on
  });
}

// ── the sleep timer: Siste plate (server/sleepRunner.ts) ─────────────
// M, or the moon on the now sheet, makes what plays the last record. A moon then sets slowly
// along the top edge and the wall dims a little with it; nothing counts down and nothing pops
// up (research 16 §3). The server fades the volume and stops; the wall then goes dark and still
// until she touches it. M again takes it back.
let sleepV: SleepState = SLEEP_OFF;
const duskEl = document.getElementById("vg-dusk")!;
const moonEl = document.getElementById("vg-moon")!;

/** Which timer M would set for what is on: a record ends; a station, a podcast or a book does not. */
function sleepMode(): "record" | "time" {
  const np = shown();
  const it = np.uri ? byUri.get(np.uri) : undefined;
  return it?.kind === "album" || np.track !== null ? "record" : "time";
}

function paintSleep(): void {
  const m = moonAt(sleepV);
  moonEl.hidden = !m;
  if (m) {
    moonEl.style.setProperty("--x", `${m.x.toFixed(2)}vw`);
    moonEl.style.setProperty("--y", `${m.y + Math.round(m.sunk * 64)}px`);
    moonEl.style.setProperty("--o", String(1 - m.sunk * 0.85));
  }
  duskEl.style.setProperty("--veil", String(duskVeil(sleepV)));
  vg().toggleAttribute("data-asleep", sleepV.asleep);
  for (const b of Array.from(document.querySelectorAll<HTMLElement>("[data-sleep-toggle]"))) {
    b.setAttribute("aria-pressed", String(sleepV.on));
    const w = sleepWords(sleepV.on && sleepV.mode ? sleepV.mode : sleepMode());
    b.querySelector("span")!.textContent = sleepV.on ? w.on : w.button;
  }
}

function setSleep(v: SleepState): void {
  const fell = v.asleep && !sleepV.asleep;
  sleepV = v;
  // The music has stopped: whatever was open closes, and the wall is left dark and still.
  if (fell) { if (state.open) closePalette(); if (temaOpen) closeTema(false); if (sheet) closeSheet(); }
  paintSleep();
}

async function refreshSleep(): Promise<void> {
  const v = await api.sleep();
  if (v) setSleep(v);
}

/** M: set it for what is on, or take it back. With nothing on there is nothing to stop. */
function toggleSleep(): void {
  if (shown().state === "idle" && !sleepV.on) return;
  const on = !sleepV.on;
  const w = sleepWords(on ? sleepMode() : sleepV.mode ?? sleepMode());
  void api.sleepSet(on).then((v) => {
    if (!v) return;
    setSleep(v);
    if (v.on === on) toastLine(on ? w.set : w.off);
  });
}

/** A key or a touch on the sleeping wall: it is hers again, and that touch does nothing else. */
function wakeFromSleep(): boolean {
  if (!sleepV.asleep) return false;
  setSleep(SLEEP_OFF);
  void api.sleepSet(false);
  return true;
}

const sleepButton = () => {
  const w = sleepWords(sleepV.on && sleepV.mode ? sleepV.mode : sleepMode());
  return `<button class="vg-act vg-act--moon" type="button" data-nav data-key="s:sleep" data-sleep-toggle aria-pressed="${sleepV.on}">${I.moon}<span>${esc(sleepV.on ? w.on : w.button)}</span></button>`;
};

// ── spatial navigation ───────────────────────────────────────────────
type Dir = "left" | "right" | "up" | "down";
const DIRS: Record<string, Dir> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

/** The nearest control that lies that way from `from`: past its edge, and closest in line. */
function nearest(dir: Dir, scope: ParentNode, from: HTMLElement, selector = "[data-nav]"): HTMLElement | null {
  const r = from.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const horizontal = dir === "left" || dir === "right";
  let best: HTMLElement | null = null, bestScore = Infinity;
  for (const e of Array.from(scope.querySelectorAll<HTMLElement>(selector))) {
    if (e === from || !e.getClientRects().length || e.closest("[inert],[hidden]")) continue;
    const q = e.getBoundingClientRect();
    const dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
    const along = dir === "right" ? dx : dir === "left" ? -dx : dir === "down" ? dy : -dy;
    const past = dir === "right" ? q.left >= r.right - r.width * 0.4 : dir === "left" ? q.right <= r.left + r.width * 0.4
      : dir === "down" ? q.top >= r.bottom - r.height * 0.4 : q.bottom <= r.top + r.height * 0.4;
    if (along <= 4 || !past) continue;
    const overlap = horizontal ? Math.min(r.bottom, q.bottom) > Math.max(r.top, q.top) : Math.min(r.right, q.right) > Math.max(r.left, q.left);
    const score = along + (horizontal ? Math.abs(dy) : Math.abs(dx)) * (overlap ? 1 : 3);
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best;
}

function focus(e: HTMLElement | null | undefined): boolean {
  if (!e) return false;
  e.focus({ preventScroll: true });
  e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return true;
}

const firstOnWall = () => grid.querySelector<HTMLElement>("[data-nav]");

/**
 * Tab and Shift+Tab: from one section of the wall to the next (logic.ts, sectionJump). Each
 * section remembers where she was in it, so going back lands on the same thing; the arrows go
 * on moving to the nearest thing, across sections too, as they always did.
 */
const placeIn = new Map<string, string>();
home.addEventListener("focusin", (e) => {
  const t = e.target as HTMLElement;
  const sec = t.closest<HTMLElement>("[data-section]")?.dataset.section;
  if (sec && t.dataset.key) placeIn.set(sec, t.dataset.key);
});

function jumpSection(back: boolean): void {
  const drawn = Array.from(home.querySelectorAll<HTMLElement>("[data-section]")).filter((s) => s.getClientRects().length && s.querySelector("[data-nav]"));
  const cur = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-section]")?.dataset.section ?? null;
  const to = sectionJump(drawn.map((s) => s.dataset.section!), cur, back);
  const sec = drawn.find((s) => s.dataset.section === to);
  if (!sec) return;
  const was = placeIn.get(to!);
  // The heading comes into view with the row, so she can read where she landed.
  sec.scrollIntoView({ block: "nearest" });
  focus((was ? sec.querySelector<HTMLElement>(`[data-nav][data-key="${CSS.escape(was)}"]`) : null) ?? sec.querySelector<HTMLElement>("[data-nav][data-play]") ?? sec.querySelector<HTMLElement>("[data-nav]"));
}

// ── the search palette ───────────────────────────────────────────────
function openPalette(): void {
  if (state.open) return;
  state.returnTo = (document.activeElement as HTMLElement | null)?.dataset.key ?? null;
  state.open = true;
  home.inert = true;
  dock.inert = true;
  palHost.innerHTML = `<div class="vg-scrim" data-close></div>
    <div class="vg-pal" role="dialog" aria-modal="true" aria-label="Søk">
      <label class="vg-pal__field">${I.search}
        <input id="vg-q" type="text" autocomplete="off" spellcheck="false" enterkeyhint="search"
          placeholder="Sang, artist, album, kanal eller bok" value="${esc(state.q)}" aria-controls="vg-res">
      </label>
      <div class="vg-pal__res" id="vg-res"></div>
      <footer class="vg-pal__foot" id="vg-pal-foot"></footer>
    </div>`;
  const q = document.getElementById("vg-q") as HTMLInputElement;
  q.addEventListener("input", () => { state.q = q.value; queueSearch(); });
  renderResults();
  q.focus();
  q.setSelectionRange(q.value.length, q.value.length);
}

function closePalette(): void {
  if (!state.open) return;
  state.open = false;
  palHost.innerHTML = "";
  home.inert = false;
  dock.inert = false;
  if (state.fresh.size) renderWall();
  const back = state.returnTo ? document.querySelector<HTMLElement>(`[data-key="${CSS.escape(state.returnTo)}"]`) : null;
  focus(back ?? firstOnWall());
}

let searchTimer: ReturnType<typeof setTimeout> | undefined;
let inflight: AbortController | null = null;
function queueSearch(): void {
  clearTimeout(searchTimer);
  const q = state.q.trim();
  state.artistView = null;
  if (!q) { inflight?.abort(); state.results = []; state.tracks = []; state.artists = []; state.searching = false; renderResults(); return; }
  state.searching = true;
  renderResults();
  searchTimer = setTimeout(async () => {
    inflight?.abort();
    const ctl = (inflight = new AbortController());
    const found = await api.search(q, ctl.signal);
    if (ctl.signal.aborted || q !== state.q.trim()) return;
    state.results = found.albums;
    state.tracks = found.tracks;
    state.artists = found.artists;
    state.searching = false;
    renderResults();
  }, 220);
}

/**
 * Her own searches, kept on this kiosk and nowhere else (localStorage; the server never sees
 * the list). A search is kept when it led somewhere: she played or pinned one of its results.
 */
const SEARCHES_KEY = "veggen.sok";
function mySearches(): string[] {
  try { return parseSearches(localStorage.getItem(SEARCHES_KEY)); } catch { return []; }
}
function keepSearch(q: string): void {
  try { localStorage.setItem(SEARCHES_KEY, JSON.stringify(rememberSearch(mySearches(), q))); } catch { /* a convenience only */ }
}

/** A word to search for, as a row she can arrow to: spelling it once is enough. */
function suggestRow(key: string, text: string, pic: string, kind: string): string {
  return `<div class="vg-row">
    <button class="vg-row__main" type="button" data-key="${esc(key)}" data-suggest="${esc(text)}">
      <span class="vg-row__art${pic ? "" : " vg-row__art--icon"}">${pic || I.search}</span>
      <span class="vg-row__txt"><b>${esc(text)}</b></span>
      <span class="vg-row__kind">${esc(kind)}</span>
    </button></div>`;
}

/** The empty palette: what she searched for before, and the artists on her wall. */
function suggestions(): string {
  const mine = mySearches().map((s, i) => suggestRow(`q:${i}`, s, "", "Søk igjen"));
  const artists = wallArtists(wallAlbums()).map((a, i) => suggestRow(`qa:${i}`, a.name, art(a.cover, a.name, "small"), "Artist"));
  return (mine.length ? `<h3 class="vg-pal__h">Du har søkt etter</h3>${mine.join("")}` : "")
    + (artists.length ? `<h3 class="vg-pal__h">Fra veggen din</h3>${artists.join("")}` : "");
}

/** A suggestion chosen: it goes into the field as if she had typed it, and the search runs. */
function useSuggestion(text: string): void {
  const input = document.getElementById("vg-q") as HTMLInputElement | null;
  if (!input) return;
  state.q = input.value = text;
  input.focus();
  input.setSelectionRange(text.length, text.length);
  queueSearch();
}

function resultRow(key: string, uri: string, cover: api.Cover | null, title: string, sub: string, kind: string, pinBtn: string, round = false): string {
  return `<div class="vg-row">
    <button class="vg-row__main" type="button" data-key="${esc(key)}" data-play="${esc(uri)}"${isPlaying(uri) ? " data-playing" : ""}>
      <span class="vg-row__art${round ? " vg-row__art--round" : ""}">${art(cover, title, round ? "round" : "small")}</span>
      <span class="vg-row__txt"><b>${esc(title)}</b><small>${esc(sub)}</small></span>
      <span class="vg-row__kind">${esc(kind)}</span>
    </button>${pinBtn}</div>`;
}

/** An album in the palette: a search result, or one of an artist's albums. */
function albumRow(r: SearchAlbum): string {
  // A record already on her wall keeps the wall's copy: that one has the track list.
  byUri.set(r.uri, { kind: "album", album: albumOnWall(wallAlbums(), r) });
  const pinBtn = `<button class="vg-pin" type="button" data-key="p:${esc(r.uri)}" data-pin="${esc(r.uri)}"${r.pinned ? " data-on" : ""}>
    ${r.pinned ? `${I.check}På veggen` : `${I.plus}Fest på veggen`}</button>`;
  return resultRow(`r:${r.uri}`, r.uri, r.cover, r.title, [r.artist, r.year].filter(Boolean).join(" · "), KIND_NAME.album, pinBtn);
}

/** Enter on a song: its album plays from that song, and the palette closes as for an album. */
function playSearchTrack(uri: string): void {
  const t = state.tracks.find((x) => x.uri === uri);
  if (!t) return;
  const album = albumOnWall(wallAlbums(), t.album);
  byUri.set(album.uri, { kind: "album", album });
  state.returnTo = wallAlbums().some((a) => a.uri === album.uri) ? `a:${album.uri}` : state.returnTo;
  play(album.uri, { n: t.n ?? 0, title: t.title, uri: t.uri });
  keepSearch(state.q);
  state.q = "";
  state.results = []; state.tracks = []; state.artists = [];
  closePalette();
}

/**
 * "Mer fra <artist>" on a record's page: the palette opens on that record's artist and their
 * albums, through her gate (server: /api/search/artist?album=). Typing searches as usual; Esc
 * goes back to the wall.
 */
function openMoreFrom(albumUri: string, name: string): void {
  closeSheet();
  openPalette();
  const view: NonNullable<typeof state.artistView> = { uri: "", name, albums: [], loading: true, from: albumUri };
  state.artistView = view;
  renderResults();
  void api.albumArtist(albumUri).then(({ artist, albums }) => {
    if (state.artistView !== view) return;
    if (artist) { view.uri = artist.uri; view.name = artist.name; }
    view.albums = albums;
    view.loading = false;
    renderResults();
    if (state.open && albums.length) focus(document.querySelector<HTMLElement>("#vg-res .vg-row__main"));
  });
}

/** Enter on an artist: the palette lists that artist's albums. Esc, or typing, brings the search back. */
function openArtist(uri: string): void {
  const a = state.artists.find((x) => x.uri === uri);
  if (!a) return;
  const view: NonNullable<typeof state.artistView> = { uri, name: a.name, albums: [], loading: true };
  state.artistView = view;
  renderResults();
  (document.getElementById("vg-q") as HTMLInputElement | null)?.focus();
  void api.artistAlbums(uri).then((albums) => {
    if (state.artistView !== view) return;
    view.albums = albums;
    view.loading = false;
    renderResults();
    if (state.open && albums.length) focus(document.querySelector<HTMLElement>("#vg-res .vg-row__main"));
  });
}

function closeArtist(): void {
  const was = state.artistView;
  if (!was) return;
  // Opened from a record's page: Esc leaves as it came, back to the wall.
  if (was.from) { state.artistView = null; closePalette(); return; }
  state.artistView = null;
  renderResults();
  focus(document.querySelector<HTMLElement>(`#vg-res [data-key="${CSS.escape(`ar:${was.uri}`)}"]`) ?? document.getElementById("vg-q"));
}

function renderResults(): void {
  const res = document.getElementById("vg-res");
  if (!res) return;
  const q = state.q.trim();
  const mine = [...state.shelves.radio, ...state.shelves.podcast, ...state.shelves.audiobook].filter((it) => matchesShelf(q, it));
  let html = "";
  if (state.artistView) {
    // One artist's albums, each one an album row like any other.
    const v = state.artistView;
    html = `<h3 class="vg-pal__h">${v.from ? "Mer fra" : "Album av"} ${esc(v.name)}</h3>` + (v.albums.length ? v.albums.map(albumRow).join("")
      : `<p class="vg-pal__hint${v.loading ? " vg-pal__hint--busy" : ""}">${v.loading ? `Leter etter album av ${esc(v.name)} …` : `Fant ingen album av ${esc(v.name)}.`}</p>`);
  } else if (!q) {
    html = `<p class="vg-pal__hint">Skriv navnet på en sang, en artist, et album, en radiokanal eller en bok.</p>` + suggestions();
  } else {
    const songs = state.tracks.map((t) => `<div class="vg-row">
      <button class="vg-row__main" type="button" data-key="t:${esc(t.uri)}" data-song-play="${esc(t.uri)}">
        <span class="vg-row__art">${art(t.album.cover, t.album.title, "small")}</span>
        <span class="vg-row__txt"><b>${esc(t.title)}</b><small>${esc([t.artist, t.album.title].filter(Boolean).join(" · "))}</small></span>
        <span class="vg-row__kind">Sang</span>
      </button><span class="vg-pin vg-pin--none"></span></div>`);
    const artists = state.artists.map((a) => `<div class="vg-row">
      <button class="vg-row__main" type="button" data-key="ar:${esc(a.uri)}" data-artist="${esc(a.uri)}">
        <span class="vg-row__art vg-row__art--round">${art(a.cover, a.name, "small")}</span>
        <span class="vg-row__txt"><b>${esc(a.name)}</b><small>Se albumene</small></span>
        <span class="vg-row__kind">Artist</span>
      </button><span class="vg-pin vg-pin--none"></span></div>`);
    const albums = state.results.map(albumRow);
    const group = (h: string, rows: string[]) => rows.length ? `<h3 class="vg-pal__h">${h}</h3>${rows.join("")}` : "";
    const kinds = (k: api.ShelfKind) => mine.filter((it) => it.kind === k).map((it) => {
      byUri.set(it.uri, { kind: "listen", item: it });
      return resultRow(`r:${it.uri}`, it.uri, it.cover, it.title, lineFor(it), KIND_NAME[k], `<span class="vg-pin vg-pin--none"></span>`, k === "radio");
    });
    html = group("Sanger", songs) + group("Artister", artists) + group("Album", albums)
      + group("Radio", kinds("radio")) + group("Hørespill og podkast", kinds("podcast")) + group("Lydbøker", kinds("audiobook"));
    if (!html) {
      html = state.searching
        ? `<p class="vg-pal__hint vg-pal__hint--busy">Leter etter «${esc(q)}» …</p>`
        : `<p class="vg-pal__hint">Fant ingenting som heter «${esc(q)}».</p>`;
    }
  }
  keepFocus(res, () => { res.innerHTML = html; });
  // The keys that mean something for the rows that are up: a suggestion is searched for, a result is played or pinned.
  const foot = document.getElementById("vg-pal-foot");
  if (foot) foot.innerHTML = `<span><kbd>↑</kbd><kbd>↓</kbd> velg</span>` + (q || state.artistView
    ? `<span><kbd>Enter</kbd> spill</span><span><kbd>→</kbd> fest på veggen</span>`
    : res.querySelector("[data-suggest]") ? `<span><kbd>Enter</kbd> søk etter det</span>` : "");
}

function paletteKey(e: KeyboardEvent): void {
  const act = document.activeElement as HTMLElement | null;
  const input = document.getElementById("vg-q") as HTMLInputElement | null;
  const rows = Array.from(document.querySelectorAll<HTMLElement>(".vg-row__main"));
  if (e.key === "Escape") { e.preventDefault(); if (state.artistView) closeArtist(); else closePalette(); return; }
  if (act === input) {
    // While a new query is on its way the rows below are the old query's: stay in the field.
    if (state.searching && (e.key === "ArrowDown" || e.key === "Enter")) { e.preventDefault(); return; }
    if (e.key === "ArrowDown" || (e.key === "Enter" && rows.length)) { e.preventDefault(); focus(rows[0]); }
    return;
  }
  const row = act?.closest(".vg-row");
  const i = row ? rows.indexOf(row.querySelector<HTMLElement>(".vg-row__main")!) : -1;
  if (e.key === "ArrowDown") { e.preventDefault(); focus(rows[i + 1] ?? rows[i]); return; }
  if (e.key === "ArrowUp") { e.preventDefault(); if (i <= 0) input?.focus(); else focus(rows[i - 1]); return; }
  if (e.key === "ArrowRight") { e.preventDefault(); focus(row?.querySelector<HTMLElement>("button.vg-pin")); return; }
  if (e.key === "ArrowLeft") { e.preventDefault(); focus(row?.querySelector<HTMLElement>(".vg-row__main")); return; }
  // Typing anywhere in the palette types into the field.
  if (input && e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) input.focus();
  if (input && e.key === "Backspace") input.focus();
}

// ── input ────────────────────────────────────────────────────────────
app.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-detail],[data-play],[data-pin],[data-suggest],[data-toggle],[data-next],[data-prev],[data-vol-by],[data-open-now],[data-open-search],[data-open-tema],[data-close],[data-close-sheet],[data-track],[data-open-clock],[data-door],[data-open-day],[data-day-view],[data-heart],[data-hang],[data-song],[data-open-history],[data-hist],[data-lyrics-toggle],[data-wake],[data-wake-src],[data-alarm-btn],[data-take-down],[data-seek],[data-sleep-toggle],[data-send],[data-shelf-place],[data-shelf-new],[data-shelf-edit],[data-shelf-remove],[data-song-play],[data-artist],[data-pin-top],[data-more-from],[data-open-shop],[data-open-verden],[data-open-synthen],[data-open-cards],[data-card],[data-rank],[data-rank-out],[data-take-home],[data-often-pin],[data-sing],[data-starter],[data-open-light],[data-light-do],[data-light-mood],[data-light-colour],[data-light-white],[data-light-plate],[data-list-edit],[data-list-play],[data-list-song],[data-list-put],[data-list-heart],[data-list-new],[data-list-up],[data-list-out],[data-list-remove],[data-list-for],[data-list-open]");
  if (!t) return;
  if (t.dataset.starter !== undefined) { if (sheet) closeSheet(); return openPack(); }
  if (t.dataset.openShop !== undefined) return goShop(() => openShop());
  if (t.dataset.openVerden !== undefined) return unlessNight(() => goShop(() => openVerden()));
  if (t.dataset.openSynthen !== undefined) return unlessNight(() => goShop(() => openSynthen()));
  if (t.dataset.openCards !== undefined) return goShop(() => openCards());
  if (t.dataset.card) { const a = t.dataset.card; return goShop(() => openCards(a, true)); }
  if (t.dataset.rank) return rank(t.dataset.rank);
  if (t.dataset.rankOut) return removeTop(t.dataset.rankOut);
  if (t.dataset.alarmBtn) { void pressAlarm(t.dataset.alarmBtn as "snooze" | "stop"); return; }
  if (t.dataset.wake) return chooseWake({ wake: t.dataset.wake as api.AlarmWake });
  if (t.dataset.wakeSrc !== undefined) return chooseWake({ source: t.dataset.wakeSrc || null });
  if (t.dataset.volBy) return setStep(Number(t.dataset.volBy));
  if (t.dataset.takeDown) return takeRecordDown(t.dataset.takeDown);
  if (t.dataset.send) { void sendToBrother(t.dataset.send); return; }
  if (t.dataset.shelfPlace && sheet?.kind === "detail") return placeRecord(sheet.uri, Number(t.dataset.shelfPlace));
  if (t.dataset.shelfNew !== undefined && sheet?.kind === "detail") { sheet = { kind: "shelf", id: null, uri: sheet.uri }; renderSheet(); sheetHost.querySelector<HTMLElement>("[data-sheet-first]")?.focus(); return; }
  if (t.dataset.shelfEdit) return openSheet({ kind: "shelf", id: Number(t.dataset.shelfEdit) });
  if (t.dataset.shelfRemove) return removeShelf(Number(t.dataset.shelfRemove));
  if (t.dataset.listPlay) return playList(Number(t.dataset.listPlay));
  if (t.dataset.listSong) return playList(Number(t.dataset.listFrom), songOf(t.dataset.listSong));
  if (t.dataset.listEdit) return openSheet({ kind: "list", id: Number(t.dataset.listEdit), back: null });
  if (t.dataset.listPut) return putInList(Number(t.dataset.listPut));
  if (t.dataset.listHeart !== undefined) return heartChosen();
  if (t.dataset.listNew !== undefined && sheet?.kind === "song") { sheet = { kind: "list", id: null, song: sheet.song, back: sheet.back }; renderSheet(); firstInSheet(); return; }
  if (t.dataset.listUp) return changeList(t.dataset.listUp, "up");
  if (t.dataset.listOut) return changeList(t.dataset.listOut, "out");
  if (t.dataset.listRemove) return removeList(Number(t.dataset.listRemove));
  if (t.dataset.listFor) return openChooser(chosen(sheet?.kind === "detail" ? sheet.uri : shown().uri, Number(t.dataset.listFor)));
  if (t.dataset.listOpen !== undefined) return openChooser(songForList());
  if (t.dataset.sleepToggle !== undefined) return toggleSleep();
  if (t.dataset.seek) return stepStory(t.dataset.seek === "-10" ? -10 : 10);
  if (t.dataset.closeSheet !== undefined) return closeSheet();
  if (t.dataset.takeHome !== undefined) {
    const uri = sheet?.kind === "detail" ? sheet.uri : "";
    closeSheet();
    if (verdenOpen()) void takeHomeFromVerden(uri); else takeHomeFromPage();
    return;
  }
  if (t.dataset.sing !== undefined) { singAlong(); return; }
  if (t.dataset.oftenPin) {
    const o = often.find((x) => x.uri === t.dataset.oftenPin);
    if (o) pin({ uri: o.uri, artist: o.artist, title: o.title, year: null, cover: o.cover, pinned: false }, api.FROM_OFTEN);
    return;
  }
  if (t.dataset.detail) { e.stopPropagation(); return openRecord(t.dataset.detail); }
  if (t.dataset.openNow !== undefined) return openNowPage();
  if (t.dataset.openClock !== undefined) return openSheet({ kind: "clock" });
  if (t.dataset.openLight !== undefined) return openSheet({ kind: "light" });
  if (t.dataset.lightDo) { void pressLight({ do: t.dataset.lightDo as "on" | "off" | "brighter" | "darker" | "fest" }); return; }
  if (t.dataset.lightMood) { void pressLight({ do: "mood", i: Number(t.dataset.lightMood) }); return; }
  if (t.dataset.lightColour) { void pressLight({ do: "colour", rgb: t.dataset.lightColour.split(",").map(Number) as [number, number, number] }); return; }
  if (t.dataset.lightWhite) { void pressLight({ do: "white", kelvin: Number(t.dataset.lightWhite) }); return; }
  if (t.dataset.lightPlate !== undefined) { plateCover = ""; void pressLight({ do: "plate", rgb: coverRgb() }); return; }
  if (t.dataset.door === "spill") { openGames(); return; }
  if (t.dataset.door === "arcade") return unlessNight(() => openArcade());
  if (t.dataset.door) return unlessNight(() => void openDoor());
  if (t.dataset.openDay !== undefined) return openSheet({ kind: "day", view: "dag" });
  if (t.dataset.dayView) { sheet = { kind: "day", view: t.dataset.dayView as "dag" | "uke" }; renderSheet(); return; }
  if (t.dataset.heart !== undefined) return toggleHeart();
  if (t.dataset.hang !== undefined) {
    const name = shown().album?.title;
    void hangPlaying();
    if (name) toastLine(`${name} henger på veggen din`);
    return;
  }
  if (t.dataset.lyricsToggle !== undefined) return toggleLyrics();
  if (t.dataset.openHistory !== undefined) return openHistory();
  if (t.dataset.song) return playSong(t.dataset.song);
  if (t.dataset.hist) return playHistory(Number(t.dataset.hist));
  if (t.dataset.prev !== undefined) return previous();
  if (t.dataset.track) {
    const a = sheet?.kind === "detail" ? byUri.get(sheet.uri) : sheet?.kind === "now" && shown().uri ? byUri.get(shown().uri!) : null;
    const tr = a?.kind === "album" ? withTracks(a.album).tracks?.find((x) => String(x.n) === t.dataset.track) : undefined;
    if (a?.kind === "album" && tr) play(a.album.uri, tr);
    return;
  }
  if (t.dataset.close !== undefined) return closePalette();
  if (t.dataset.suggest) return useSuggestion(t.dataset.suggest);
  if (t.dataset.openTema !== undefined) return openTema();
  if (t.dataset.openSearch !== undefined) return openPalette();
  if (t.dataset.toggle !== undefined) return togglePause();
  if (t.dataset.next !== undefined) return next();
  if (t.dataset.songPlay) return playSearchTrack(t.dataset.songPlay);
  if (t.dataset.artist) return openArtist(t.dataset.artist);
  if (t.dataset.pin) {
    const r = [...state.results, ...(state.artistView?.albums ?? [])].find((x) => x.uri === t.dataset.pin);
    if (r) { keepSearch(state.q); pin(r, api.FROM_SEARCH); renderResults(); }
    return;
  }
  if (t.dataset.top !== undefined) return playTop(Number(t.dataset.top));
  if (t.dataset.moreFrom) return openMoreFrom(t.dataset.moreFrom, t.dataset.moreName ?? "");
  if (t.dataset.pinTop) {
    const top = topTiles.find((x) => x.album.uri === t.dataset.pinTop);
    if (top) pinTop(top); else pinRowAlbum(plTile(t.dataset.pinTop));
    if (sheet?.kind === "detail") { renderSheet(); sheetHost.querySelector<HTMLElement>("[data-sheet-first]")?.focus(); }
    return;
  }
  if (t.dataset.play) {
    const uri = t.dataset.play;
    if (sheet) { play(uri); return; }
    // A record's sleeve (0.9.24): its page with its songs, not track 1. P plays it whole.
    if (t.dataset.record !== undefined && !state.open && byUri.get(uri)?.kind === "album") { openRecord(uri); return; }
    if (state.open) {
      // From the palette: play, close, and land on the record if it is on her wall.
      const onWall = wallAlbums().some((a) => a.uri === uri) || state.shelves.radio.concat(state.shelves.podcast, state.shelves.audiobook).some((x) => x.uri === uri);
      state.returnTo = onWall ? `${byUri.get(uri)?.kind === "album" ? "a" : "l"}:${uri}` : state.returnTo;
      play(uri);
      // The search led somewhere: it is kept as a row for next time, and the field starts empty.
      keepSearch(state.q);
      state.q = "";
      state.results = []; state.tracks = []; state.artists = []; state.artistView = null;
      closePalette();
    } else {
      play(uri);
    }
  }
});

const VOL_UP = new Set(["+", "=", "AudioVolumeUp"]);
const VOL_DOWN = new Set(["-", "_", "AudioVolumeDown"]);

/** A text field has the key: holding a letter there is typing, not an action repeated. */
const typing = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;

document.addEventListener("keydown", (e) => {
  // The page never zooms: Chromium would remember it for the kiosk (logic.ts, zoomCombo).
  if (zoomCombo(e)) { e.preventDefault(); return; }
  // A held key acts once, except where holding means something (logic.ts, repeatAllowed).
  // Prevented too, or a held Enter would keep clicking the focused button.
  if (e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !repeatAllowed(e.key, typing(e.target))) { e.preventDefault(); return; }
  if (spaceKey(e)) return;
  // Y in the listening scene shows or hides the words there, and the scene stays.
  if (rest === "lytt" && (e.key === "y" || e.key === "Y") && !e.ctrlKey && !e.metaKey && !e.altKey
    && !sceneOn() && !spillOpen() && !state.open && !temaOpen && !sheet) { e.preventDefault(); toggleSceneLyrics(); return; }
  // The kiosk as a present (gave.ts): the wrapped box, and the round of her wall after it.
  if (giftUp()) { herInput(); giftKey(e); return; }
  const was = rest;
  // A sleeping wall: the first key only wakes it, unless the alarm is what woke it.
  if (!sceneOn() && wakeFromSleep()) { e.preventDefault(); herInput(); return; }
  herInput();
  if (alarmKey(e)) return;
  // The laptop's own volume keys, in every room. "+" and "−" are each room's own: in a game they are typed.
  if (e.key === "AudioVolumeUp" || e.key === "AudioVolumeDown") { e.preventDefault(); setStep(e.key === "AudioVolumeUp" ? 1 : -1); return; }
  // Her first visit (forste.ts): the shop's round, and the starter pack over the shop or the wall.
  if (firstKey(e)) return;
  // Meldinger's drawer has the keys while it is open (chat.ts).
  if (chat.isOpen()) return chat.key(e);
  if (spillOpen()) return spillKey(e);
  if (arcadeOpen()) return arcadeKey(e);
  // A record's page over the shop (0.9.24): its keys are the page's, and Esc goes back to the shop.
  if (sheet && inRoom()) return sheetKey(e);
  if (shopOpen()) return shopKey(e);
  if (verdenOpen()) return verdenKey(e);
  if (syngeOpen()) return syngeKey(e);
  if (synthenOpen()) return synthenKey(e);
  if (state.open) return paletteKey(e);
  if (temaOpen) return temaKey(e);
  if (sheet) return sheetKey(e);
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  // From the listening scene the first key only brings the wall back — except the ones that
  // answer the music itself, which work from anywhere.
  if (was === "lytt" && !(e.key === "," || e.key === "." || VOL_UP.has(e.key) || VOL_DOWN.has(e.key))) { e.preventDefault(); return; }
  if (e.key === "Tab") { e.preventDefault(); jumpSection(e.shiftKey); return; }
  if (e.key === "/" || e.key === "s" || e.key === "S") { e.preventDefault(); openPalette(); return; }
  if (e.key === "t" || e.key === "T") { e.preventDefault(); openTema(); return; }
  // Y: the words to the song that is on (the now sheet, with them showing), or Synge, also with no song on.
  if ((e.key === "y" || e.key === "Y") && (shown().state === "idle" ? syngeReady() : shown().duration)) { e.preventDefault(); singAlong(); return; }
  // I: about the thing she is on. N: what is playing now.
  if (e.key === "i" || e.key === "I") {
    const uri = (document.activeElement as HTMLElement | null)?.dataset.play;
    if (uri) { e.preventDefault(); openRecord(uri); }
    return;
  }
  if ((e.key === "n" || e.key === "N") && shown().state !== "idle") { e.preventDefault(); openNowPage(); return; }
  // P: the record she stands on, whole, from the top, without opening its page.
  if (e.key === "p" || e.key === "P") {
    const uri = (document.activeElement as HTMLElement | null)?.dataset.play;
    if (uri) { e.preventDefault(); play(uri); }
    return;
  }
  // K: Samlekort (the card just filled, if its line is still up). B: Platebutikken.
  if (e.key === "k" || e.key === "K") { e.preventDefault(); goShop(() => { if (!openToastCard()) openCards(); }); return; }
  if (e.key === "b" || e.key === "B") { e.preventDefault(); goShop(() => backToShop()); return; }
  // V: Verden rundt, while a parent has it on and it has countries to show; otherwise nothing.
  if ((e.key === "v" || e.key === "V") && verdenReady()) { e.preventDefault(); unlessNight(() => goShop(() => openVerden())); return; }
  // E: Synthen, while a parent has it on, synth or no synth: the computer's keyboard plays it too.
  if ((e.key === "e" || e.key === "E") && synthenOn()) { e.preventDefault(); unlessNight(() => goShop(() => openSynthen())); return; }
  if (e.key === "r" || e.key === "R") {
    const uri = (document.activeElement as HTMLElement | null)?.dataset.play;
    if (uri && onWall(uri)) { e.preventDefault(); rank(uri); }
    return;
  }
  // In "Min topp 10": Shift+← → move the record, X or Delete take it out.
  {
    const t10 = (document.activeElement as HTMLElement | null)?.dataset.top10;
    if (t10 && e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); moveTop(t10, e.key === "ArrowLeft" ? -1 : 1); return; }
    if (t10 && (e.key === "x" || e.key === "X" || e.key === "Delete")) { e.preventDefault(); removeTop(t10); return; }
  }
  // In one of her lists: X or Delete takes the song out of it.
  {
    const at = (document.activeElement as HTMLElement | null)?.dataset;
    if (at?.listSong && (e.key === "x" || e.key === "X" || e.key === "Delete")) {
      e.preventDefault();
      const id = Number(at.listFrom), song = songOf(at.listSong), l = state.lists.find((x) => x.id === id);
      const next = l?.songs[(l.songs.findIndex((s) => songKeyOf(s) === at.listSong) + 1)] ?? l?.songs[l.songs.length - 2];
      void api.listSong(id, song, false).then((o) => { if (o) { setLists(o); focus(document.querySelector<HTMLElement>(`[data-key="${CSS.escape(next ? `list:${id}:${songKeyOf(next)}` : `list-edit:${id}`)}"]`) ?? firstOnWall()); } });
      return;
    }
  }
  if (e.key === "g" || e.key === "G") { e.preventDefault(); openChooser(songForList()); return; }
  if (e.key === "l" || e.key === "L") { e.preventDefault(); openGames(); return; }
  if ((e.key === "f" || e.key === "F") && lightView?.lights) { e.preventDefault(); openSheet({ kind: "light" }); return; }
  if (e.key === "h" || e.key === "H") { e.preventDefault(); openHistory(); return; }
  if (e.key === "j" || e.key === "J") { e.preventDefault(); toggleHeart(); return; }
  // Backspace on a sleeve takes it down; Z hangs the last one up again while its line stands.
  if (e.key === "Backspace") {
    const key = (document.activeElement as HTMLElement | null)?.dataset.key;
    if (key?.startsWith("t10:")) { e.preventDefault(); removeTop(key.slice(4)); return; }
    if (key?.startsWith("a:")) { e.preventDefault(); takeRecordDown(key.slice(2)); }
    return;
  }
  if (e.key === "z" || e.key === "Z") { e.preventDefault(); if (!putListBack() && !putTopBack()) hangUp(); return; }
  // M opens Meldinger (owner, 2026-12-12); sleep lives on its dock button only.
  if (e.key === "m" || e.key === "M") { e.preventDefault(); chat.open(); return; }
  if ((plan || wx || chat.hasNewest()) && (e.key === "d" || e.key === "D")) { e.preventDefault(); openSheet({ kind: "day", view: "dag" }); return; }
  if (plan && (e.key === "u" || e.key === "U")) { e.preventDefault(); openSheet({ kind: "day", view: "uke" }); return; }
  if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && (document.activeElement as HTMLElement | null)?.dataset.vol !== undefined) {
    e.preventDefault(); setStep(e.key === "ArrowRight" ? 1 : -1); return;
  }
  if (e.key === "," || e.key === ".") { e.preventDefault(); stepStory(e.key === "," ? -10 : 10); return; }
  if (VOL_UP.has(e.key)) { e.preventDefault(); setStep(1); return; }
  if (VOL_DOWN.has(e.key)) { e.preventDefault(); setStep(-1); return; }
  if (e.key === "Escape") {
    e.preventDefault();
    if (chat.hideBubble()) return;
    document.getElementById("vg-wall")!.scrollTo({ top: 0, behavior: "smooth" });
    focus(firstOnWall());
    return;
  }
  const d = DIRS[e.key];
  if (!d) return;
  e.preventDefault();
  if (chat.arrow(d)) return;
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !cur.hasAttribute("data-nav")) { focus(firstOnWall()); return; }
  focus(nearest(d, vg(), cur));
});
// Space never presses the focused button, on its way up either: Enter does that.
document.addEventListener("keyup", (e) => { if (e.key === " " && !typing(e.target)) e.preventDefault(); });

// ── Space: pause, and play on (logic.ts, spaceDoes) ──────────────────
/** Paused from the listening scene: the scene stays, so the next Space finds it, until the saver's usual time. */
let sceneHeldUntil = 0;
function spaceKey(e: KeyboardEvent): boolean {
  if (e.key !== " " || e.ctrlKey || e.metaKey || e.altKey) return false;
  const does = spaceDoes({
    typing: typing(e.target), own: giftUp() || sceneOn(), resting: rest !== "awake" || sleepV.asleep,
    on: syngeOpen() ? syngeHasSound() : shown().state !== "idle",
  });
  if (does === "type" || does === "own" || does === "wake") return false;
  e.preventDefault();
  if (does === "nothing") { herInput(); return true; }
  if (does === "toggle") {
    herInput();
    if (syngeOpen()) syngePause(); else togglePause();
  } else {
    togglePause();
    if (rest === "lytt" && shown().state === "paused") sceneHeldUntil = Math.max(Date.now() + 60_000, lastInputAt + SAVER_MS);
  }
  // The dark room stays dark; anywhere else she sees what her press did.
  if (!sleepV.asleep && !musicInView()) sign(shown().state === "paused");
  return true;
}
/** The dock, the now page, or Synge's or Synthen's own button shows whether it plays. */
const musicInView = () => rest === "awake" && (syngeOpen() || synthenOpen() || sheet?.kind === "now" || (!wallCovered() && !sheet && !state.open && !chat.isOpen()));
let signGone = 0;
/** "Pause" or "Spiller", in the middle near the bottom, for a moment. */
function sign(paused: boolean): void {
  let el = document.querySelector<HTMLElement>(".vg-sign");
  if (!el) { el = document.createElement("div"); el.className = "vg-sign"; el.setAttribute("role", "status"); vg().append(el); }
  el.innerHTML = `${paused ? I.pause : I.play}<span>${paused ? "Pause" : "Spiller"}</span>`;
  el.classList.remove("is-leaving");
  clearTimeout(signGone);
  signGone = window.setTimeout(() => { el.classList.add("is-leaving"); signGone = window.setTimeout(() => el.remove(), 400); }, 1400);
}
document.addEventListener("focusin", () => tint());
// Ctrl with the wheel, and a pinch on the trackpad (which Chromium sends as the same), zoom too.
document.addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

// ── themes: hers to choose ───────────────────────────────────────────
const TEMA_KEY = "veggen.tema";
let tema: TemaId = "puss";
let temaOpen = false;
let temaBefore: TemaId = "puss";
let klokkeBefore: KlokkeId = "klassisk";

function applyTema(id: TemaId): void {
  document.documentElement.dataset.tema = id;
  paintWeather();
}

function openTema(): void {
  if (temaOpen || state.open) return;
  // The season's card is up and she pressed T: the picker opens on that season, already tried
  // on the wall. Enter keeps it, Esc puts the wall back, as for any other paint.
  const offered = document.querySelector<HTMLElement>(".vg-season")?.dataset.tema;
  endSeason(true);
  temaOpen = true;
  temaBefore = tema;
  klokkeBefore = klokke;
  state.returnTo = (document.activeElement as HTMLElement | null)?.dataset.key ?? null;
  home.inert = true;
  dock.inert = true;
  temaHost.innerHTML = `<div class="vg-scrim vg-scrim--clear" data-close-tema></div>
    <div class="vg-tema" role="dialog" aria-modal="true" aria-labelledby="vg-tema-h">
      <h2 class="vg-tema__h" id="vg-tema-h">Fargen på veggen</h2>
      <div role="radiogroup" aria-labelledby="vg-tema-h">
        <div class="vg-tema__row">${TEMA.filter((t) => !("season" in t)).map(swatch).join("")}</div>
        <h3 class="vg-tema__sub">Årstider</h3>
        <div class="vg-tema__row">${TEMA.filter((t) => "season" in t).map(swatch).join("")}</div>
      </div>
      <h3 class="vg-tema__sub" id="vg-klokke-h">Klokke</h3>
      <div class="vg-tema__row" role="radiogroup" aria-labelledby="vg-klokke-h">${KLOKKE.map((k) => `
        <button class="vg-swatch vg-swatch--klokke" type="button" role="radio" data-pick-klokke="${k.id}" aria-checked="${k.id === klokke}"${k.id === klokke ? " data-on" : ""}>
          <span class="vg-swatch__clock" aria-hidden="true">${clockSvg(k.id)}</span>
          <span class="vg-swatch__name">${esc(k.name)}</span>
        </button>`).join("")}
      </div>
      <footer class="vg-tema__foot"><span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> prøv</span><span><kbd>Enter</kbd> velg</span><span><kbd>Esc</kbd> angre</span></footer>
    </div>`;
  temaHost.querySelector<HTMLElement>(`[data-pick-tema="${offered ?? tema}"]`)?.focus();
}

/** Trying a face is choosing it until Esc: the dot follows what is on the wall. */
function markKlokke(): void {
  for (const b of Array.from(temaHost.querySelectorAll<HTMLElement>("[data-pick-klokke]"))) {
    const on = b.dataset.pickKlokke === klokke;
    b.toggleAttribute("data-on", on);
    b.setAttribute("aria-checked", String(on));
  }
}

function swatch(t: (typeof TEMA)[number]): string {
  const now = "season" in t && seasonTema(seasonAt(new Date())) === t.id;
  return `<button class="vg-swatch" type="button" role="radio" data-tema="${t.id}" data-pick-tema="${t.id}"
      aria-checked="${t.id === tema}"${t.id === tema ? " data-on" : ""}>
    <span class="vg-swatch__wall" aria-hidden="true"><i></i><i></i><i></i><b></b></span>
    <span class="vg-swatch__name">${esc(t.name)}${now ? `<em>nå</em>` : ""}</span>
  </button>`;
}

/** keep: she chose what she is looking at. Otherwise the wall goes back to what it was. */
function closeTema(keep: boolean): void {
  if (!temaOpen) return;
  temaOpen = false;
  if (keep) {
    try { localStorage.setItem(KLOKKE_KEY, klokke); } catch { /* the parent's default next time */ }
    tema = (document.documentElement.dataset.tema as TemaId) ?? tema;
    try { localStorage.setItem(TEMA_KEY, tema); } catch { /* the parent's default next time */ }
  } else {
    applyTema(temaBefore);
    applyKlokke(klokkeBefore);
  }
  temaHost.innerHTML = "";
  home.inert = false;
  dock.inert = false;
  const back = state.returnTo ? document.querySelector<HTMLElement>(`[data-key="${CSS.escape(state.returnTo)}"]`) : null;
  focus(back ?? firstOnWall());
  tint();
}

function temaKey(e: KeyboardEvent): void {
  const all = Array.from(temaHost.querySelectorAll<HTMLElement>("[data-pick-tema],[data-pick-klokke]"));
  const i = all.indexOf(document.activeElement as HTMLElement);
  if (e.key === "Escape" || e.key === "t" || e.key === "T") { e.preventDefault(); closeTema(false); return; }
  if (e.key === "Enter") { e.preventDefault(); closeTema(true); return; }
  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    e.preventDefault();
    const cur = all[i < 0 ? 0 : i];
    focus(nearest(e.key === "ArrowUp" ? "up" : "down", temaHost, cur) ?? cur);
    return;
  }
  const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!d) return;
  e.preventDefault();
  const n = all[Math.max(0, Math.min(all.length - 1, (i < 0 ? 0 : i) + d))];
  n.focus();
}

// Trying a theme is looking at it: focus (by key or by mouse) paints the wall.
temaHost.addEventListener("focusin", (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>("[data-pick-tema]")?.dataset.pickTema as TemaId | undefined;
  if (id) applyTema(id);
  const k = (e.target as HTMLElement).closest<HTMLElement>("[data-pick-klokke]")?.dataset.pickKlokke as KlokkeId | undefined;
  if (k) { applyKlokke(k); markKlokke(); }
});
temaHost.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (t.closest("[data-close-tema]")) return closeTema(false);
  const sw = t.closest<HTMLElement>("[data-pick-tema]");
  if (sw) { applyTema(sw.dataset.pickTema as TemaId); closeTema(true); }
  const kw = t.closest<HTMLElement>("[data-pick-klokke]");
  if (kw) { applyKlokke(kw.dataset.pickKlokke as KlokkeId); closeTema(true); }
});

// ── rest ─────────────────────────────────────────────────────────────
let lastInputAt = Date.now();
let rest: Rest = "awake";

function setRest(r: Rest): void {
  if (r === rest) return;
  const from = rest;
  rest = r;
  // A sheet she was only looking at (now, the clock, her history) goes when the wall rests:
  // left open, it would hold the screen lit all night (logic.ts, restBusy).
  if (r !== "awake" && sheet) closeSheet();
  // Verden rundt too: its globe stops, and the saver or the listening scene shows over her wall.
  if (r !== "awake" && verdenOpen()) closeVerden(true);
  if (r !== "awake" && syngeOpen()) closeSynge(true);
  if (r !== "awake" && synthenOpen()) closeSynthen(true);
  if (r !== "awake" && arcadeOpen()) closeArcade(true);
  if (r === "drift") startSaver();
  else if (from === "drift") endSaver();
  if (r === "lytt") { renderLytt(); tintFromDock(); }
  vg().dataset.rest = r;
  paintLyttMode();
  if (r === "awake") tint();
}

/** The wall comes back from rest. Also called by the wall itself: the alarm's dawn and morning. */
function wake(): void {
  lastInputAt = Date.now();
  sceneHeldUntil = 0;
  setRest("awake");
  moveLight();
}

/**
 * An opaque layer covers the whole wall: the shop, Verden, Synge, Synthen, Spill, the starter pack, the
 * morning scene, or the drift's weather window. Nothing behind it is drawn for nobody.
 */
const wallCovered = () => inRoom() || syngeOpen() || synthenOpen() || arcadeOpen() || spillOpen() || packOpen() || sceneOn() || rest === "drift";
/** The light and the weather move while she is here, and stand still when she is not (ambient.ts). */
const moveLight = () => setAmbient(vg(), ambientFor({ idleMs: Date.now() - lastInputAt, rest, covered: wallCovered() }));

/** She touched something: the wall wakes. */
const herInput = wake;

/** `?hvile=drift` or `?hvile=lytt` holds the wall at rest, for screenshots and for the parent to look. */
const restPin = new URLSearchParams(location.search).get("hvile");

function checkRest(): void {
  if (restPin === "drift" || restPin === "lytt") setRest(restPin);
  else if (rest === "lytt" && shown().state === "paused" && Date.now() < sceneHeldUntil) { /* she paused it from here: the scene waits for her */ }
  else {
    // The shop holds the wall awake; Verden rundt only until the saver's usual time (it closes then, setRest).
    // Synge holds the wall awake while she sings, as long after as a touch does.
    const inSynge = syngeOpen() && Date.now() - Math.max(lastInputAt, syngeLastSung()) < SAVER_MS;
    const inSynthen = synthenOpen() && Date.now() - Math.max(lastInputAt, synthenLastPlayed()) < SAVER_MS;
    const inVerden = verdenOpen() && Date.now() - lastInputAt < SAVER_MS;
    const busy = restBusy({ palette: state.open || shopOpen() || inVerden || inSynge || inSynthen || chat.isOpen() || giftUp(), tema: temaOpen, games: spillOpen(), alarm: sceneOn(), sheet: sheet?.kind ?? null, readingLyrics: readingPlainLyrics() });
    setRest(restFor(Date.now() - lastInputAt, shown().state === "playing", busy));
  }
  moveLight();
  if (rest !== "awake") placeSaverClock(false);
  // The hour turned to dusk, or the screen changed: the window follows; so does the day card.
  if (rest === "drift") { paintSky(); paintSaverDay(); }
}

// ── the drift: her screen saver (saver.ts) ───────────────────────────
const saverHost = document.getElementById("vg-saver")!;
/** The time and the weather in a top corner of the listening scene. */
const corner = document.getElementById("vg-corner")!;
const cornerWx = corner.querySelector<HTMLElement>("[data-corner-wx]")!;
let saverAnims: Animation[] = [];
let saverGone = 0;
let saverSpot = "";
/** The weather, the time of day and the screen the window was drawn for: a change redraws it. */
let skyKey = "";

/**
 * Værvinduet: the wall goes still and the screen becomes a window on today's weather (sky.ts),
 * with the clock, the day and the weather's words standing on the hills. Each layer of the sky
 * is drawn once and only slides or fades; nothing in here is drawn again while it rests, except
 * the clock's digits once a minute.
 */
function startSaver(): void {
  clearTimeout(saverGone);
  saverHost.innerHTML = `<div class="vg-saver__sky" data-saver-sky></div>
    <div class="vg-saver__clock" data-saver-clock>
      <span class="vg-saver__face" data-clock-face="vg-saver__dial"></span>
      <div class="vg-saver__words">
        <p class="vg-saver__time"><b data-clock-time></b><span data-clock-date></span></p>
        <div class="vg-saver__wx" data-saver-wx></div>
      </div>
    </div>
    <section class="vg-saver__day" data-saver-day aria-label="Hva skjer i dag?"></section>`;
  const face = saverHost.querySelector<HTMLElement>("[data-clock-face]")!;
  face.innerHTML = clockSvg(klokke, "vg-saver__dial") + SWEEP;
  startSweep(face.querySelector<HTMLElement>(".vg-saver__sweep")!);
  skyKey = "";
  dayKey = "";
  paintSky();
  paintSaverWeather();
  paintSaverDay();
  saverSpot = "";
  placeSaverClock(true);
  paintClock();
  void document.fonts.ready.then(() => requestAnimationFrame(alignSaverDay));
}

/**
 * The second hand, sweeping. The face's own second hand ticks by redrawing the face; this one is
 * drawn once on a layer of its own over the face and turned by the compositor, a full turn a
 * minute, set to the real second when the window opens. Reduced motion has none.
 */
const SWEEP = `<i class="vg-saver__sweep" aria-hidden="true"><svg viewBox="0 0 100 100"><line x1="50" y1="62" x2="50" y2="11"/><circle cx="50" cy="50" r="2.6"/></svg></i>`;
let sweepAnim: Animation | null = null;
function startSweep(el: HTMLElement): void {
  sweepAnim?.cancel();
  sweepAnim = null;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.hidden = true; return; }
  const now = new Date();
  sweepAnim = el.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }],
    { duration: 60_000, iterations: Infinity, easing: "linear", delay: -(now.getSeconds() * 1000 + now.getMilliseconds()) });
}

/** What the day card last said: it is redrawn only when that changes. */
let dayKey = "";

/**
 * "Hva skjer i dag?" (logic.ts, saverDay), on the near hill opposite the clock. Checked every
 * second while the window is up; the words are written again only when they change (after school,
 * at midnight, a new plan).
 */
function paintSaverDay(): void {
  const el = saverHost.querySelector<HTMLElement>("[data-saver-day]");
  if (!el) return;
  const card = saverDay(plan, new Date());
  const key = JSON.stringify(card);
  if (key === dayKey) return;
  dayKey = key;
  const end = (l: string) => l.startsWith("Ferdig kl.");
  el.classList.toggle("is-solo", !card.lines.length);
  requestAnimationFrame(alignSaverDay);
  el.innerHTML = `<h2 class="vg-saver__dayhead">${esc(card.head)}</h2>${card.lines.length
    ? `<ul class="vg-saver__daylines">${card.lines.map((l) => `<li${end(l) ? ` class="is-end"` : ""}>${esc(l)}</li>`).join("")}</ul>` : ""}`;
}

/**
 * The day card's top meets the clock's, so the words make one band across the hill. Measured
 * only when the words change (the weather, the day, the fonts arriving), never every second.
 */
function alignSaverDay(): void {
  const card = saverHost.querySelector<HTMLElement>("[data-saver-day]");
  const big = saverHost.querySelector<HTMLElement>("[data-saver-clock]");
  if (!card || !big) return;
  const h = `${big.offsetHeight}px`;
  if (card.style.height !== h) card.style.height = h;
}

/** The window's sky, drawn for the weather and the hour; again only when one of them changes. */
function paintSky(): void {
  const box = saverHost.querySelector<HTMLElement>("[data-saver-sky]");
  if (!box) return;
  const w = innerWidth, h = innerHeight;
  const phase = phaseFor(location.search, new Date(), document.documentElement.dataset.lys === "kveld" ? "kveld" : "dag");
  const kind = wx?.kind ?? null;
  const key = `${kind}|${phase}|${w}x${h}`;
  if (key === skyKey) return;
  skyKey = key;
  for (const a of saverAnims) a.cancel();
  saverAnims = [];
  const scene = skyScene(kind, phase, w, h);
  const p = scene.palette;
  saverHost.style.background = scene.sky;
  for (const [k, v] of [["--ink", p.ink], ["--ink-2", p.ink2], ["--wall", p.near]] as const) saverHost.style.setProperty(k, v);
  saverHost.dataset.phase = phase;
  box.innerHTML = scene.layers.map((l) =>
    `<i class="vg-sky vg-sky--${l.name}" style="left:${l.left}px;top:${l.top}px;width:${l.width}px;height:${l.height}px;z-index:${l.z};opacity:${l.opacity};background:${esc(l.background)}"></i>`).join("");
  // Reduced motion: the same window standing still, each layer where its first frame has it.
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.querySelectorAll<HTMLElement>(".vg-sky").forEach((el, i) => {
    const l = scene.layers[i];
    if (!l.frames) return;
    if (still) {
      if (l.frames[0].transform) el.style.transform = l.frames[0].transform;
      return;
    }
    saverAnims.push(el.animate(l.frames as Keyframe[], { duration: l.duration, delay: l.delay ?? 0, iterations: Infinity, easing: l.easing ?? "linear", direction: l.alternate ? "alternate" : "normal" }));
    if (l.also) saverAnims.push(el.animate(l.also.frames as Keyframe[], { duration: l.also.duration, iterations: Infinity, easing: l.also.easing, direction: l.also.alternate ? "alternate" : "normal", composite: "replace" }));
  });
}

/** The drift is over: the room fades (CSS), then its layers and their animations go. */
function endSaver(): void {
  clearTimeout(saverGone);
  saverGone = window.setTimeout(() => {
    if (rest === "drift") return;
    for (const a of saverAnims) a.cancel();
    saverAnims = [];
    sweepAnim?.cancel();
    sweepAnim = null;
    saverHost.innerHTML = "";
    skyKey = "";
  }, 1000);
}

/**
 * The weather in the drift (the picture, the degrees, the word, the day's lowest and highest)
 * and in the listening scene's corner (no more than the picture, the degrees and the word).
 * Nothing when there is no weather.
 */
function paintSaverWeather(): void {
  const span = wx ? dayRange(wx) ?? "" : "";
  const now = !wx ? "" : `${wxIcon(wx.kind)}<p><b>${esc(wx.temp !== null ? degrees(wx.temp) : wx.word)}</b>${wx.temp !== null ? `<span>${esc(wx.word)}</span>` : ""}`;
  for (const [el, html] of [[saverHost.querySelector<HTMLElement>("[data-saver-wx]"), `${now}${span ? `<small>${esc(span)}</small>` : ""}</p>`], [cornerWx, `${now}</p>`]] as const) {
    if (!el) continue;
    el.hidden = !wx;
    el.innerHTML = wx ? html : "";
  }
  if (rest === "drift") requestAnimationFrame(alignSaverDay);
}

/**
 * Every few minutes the clock moves to another place (saver.ts, clockSpot), so no digit lights
 * the same pixels all night. It fades out, moves, and fades in; with reduced motion it just moves.
 */
function placeSaverClock(now: boolean): void {
  const s = clockSpot(Date.now());
  const key = `${s.side}|${s.lift}`;
  if (key === saverSpot) return;
  const first = saverSpot === "";
  saverSpot = key;
  // The listening scene's corner goes from side to side with it; it sits at the top, so no lift.
  const els: [HTMLElement, number][] = [[corner, 0]];
  const big = saverHost.querySelector<HTMLElement>("[data-saver-clock]");
  if (big) els.push([big, -Math.round(s.lift * innerHeight)]);
  // The day card stands across from the clock, and trades sides with it.
  const card = saverHost.querySelector<HTMLElement>("[data-saver-day]");
  if (card) els.push([card, -Math.round(s.lift * innerHeight)]);
  const put = () => {
    for (const [el, y] of els) {
      el.dataset.side = el === card ? (s.side === "start" ? "end" : "start") : s.side;
      el.style.transform = y ? `translate3d(0, ${y}px, 0)` : "";
    }
  };
  if (now || first || matchMedia("(prefers-reduced-motion: reduce)").matches) return put();
  for (const [el] of els) el.classList.add("is-moving");
  setTimeout(() => { put(); for (const [el] of els) el.classList.remove("is-moving"); }, 1400);
}

let lyttShape = "";
function renderLytt(): void {
  const np = shown();
  const shape = `${np.uri}|${np.title}|${np.sub}|${np.cover?.lg ?? ""}|${np.brand?.art ?? ""}|${!!np.duration}`;
  if (shape === lyttShape) return;
  lyttShape = shape;
  // The two lyric lines are always in the scene, empty; Y gives them room (paintLyttMode), so
  // the record is never redrawn for them.
  lyttHost.innerHTML = np.state === "idle" ? "" : `
    <div class="vg-lytt__rec">${np.brand ? stationArt(np, "wall") : art(np.cover, np.title, np.cover ? "wall" : "small")}</div>
    <div class="vg-lytt__txt"><b>${esc(np.title)}</b><small>${esc(np.sub)}</small>
      ${!isLive(np) ? `<span class="vg-lytt__bar"><i data-lytt-bar></i></span>` : `<span class="vg-lytt__live"><i></i>Direkte</span>`}
      ${twoLines(" vg-lytt__lyr")}</div>`;
  paintLyttMode();
  tick();
}

/** Where the rings leave from: the record in the listening scene, or its sleeve on the wall. */
function ringOrigin(): { x: number; y: number } | null {
  const el = rest === "lytt"
    ? lyttHost.querySelector<HTMLElement>(".vg-lytt__rec")
    : document.querySelector<HTMLElement>(".vg-cover[data-playing], .vg-radio[data-playing] .vg-radio__art");
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * A press that wakes the room does nothing else, as the first key does (keydown): the wall lies
 * unseen under the saver, the listening scene and the dawn, and a station under her finger started.
 */
const dawning = () => alarm?.phase === "lyser" && dawnAnims.length > 0;
let onlyWoke = false;
addEventListener("pointerdown", (e) => {
  onlyWoke = !sceneOn() && !giftUp() && (rest !== "awake" || sleepV.asleep || dawning());
  if (!onlyWoke) return;
  if (dawning()) endDawn();
  wakeFromSleep();
  herInput();
  e.preventDefault();
  e.stopPropagation();
}, true);
/** The tap before this one, and what it was on: the second of a double tap is not a new one (touch.ts). */
let lastTap: Tap | null = null;
const tapped = (el: Element | null) => kindOf(el?.closest<HTMLElement>("button, a, input, textarea, canvas, .vg-scrim, .vg-toast") ?? null);
addEventListener("click", (e) => {
  // A key's click, or the page's own, has no pointer.
  if (!(e as PointerEvent).pointerType) return;
  const now = { at: e.timeStamp, x: e.clientX, y: e.clientY };
  const stray = strayTap(lastTap, now, lastTap ? tapped(document.elementFromPoint(lastTap.x, lastTap.y)) : "");
  lastTap = stray ? { ...lastTap!, at: now.at } : { ...now, kind: onlyWoke ? "asleep" : tapped(e.target as Element) };
  if (!stray && !onlyWoke) return;
  onlyWoke = false;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
// A long press has no menu of the browser's to offer her. A parent's right click in a text field has: it pastes.
addEventListener("contextmenu", (e) => { if ((e as PointerEvent).pointerType !== "mouse" || !typing(e.target)) e.preventDefault(); });
for (const ev of ["pointerdown", "wheel"] as const) {
  document.addEventListener(ev, () => { wakeFromSleep(); herInput(); }, { passive: true });
}
// Chromium also sends a move when the page moves under a pointer that is lying still (and once
// when the page loads). Only a pointer that went somewhere is her.
let pointerAt: string | null = null;
document.addEventListener("pointermove", (e) => {
  const at = `${e.screenX},${e.screenY}`;
  const moved = pointerAt !== null && at !== pointerAt;
  pointerAt = at;
  if (moved) herInput();
}, { passive: true });

// ── the clock ────────────────────────────────────────────────────────
const ROMAN = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

/**
 * A face, drawn on a 100-unit dial. The hands carry data-hand and are turned by paintClock, so
 * every face on the page (the top bar, the picker's swatches, the big clock) keeps time at once.
 */
function clockSvg(face: KlokkeId, cls = ""): string {
  const pos = (i: number, r: number) => {
    const a = (i / 12) * Math.PI * 2;
    return [50 + Math.sin(a) * r, 50 - Math.cos(a) * r].map((v) => v.toFixed(2));
  };
  const ticks = (every: number, from: number, to: number, hourFrom: number) => Array.from({ length: 60 }, (_, i) =>
    i % every ? "" : `<line class="vg-clock__tick${i % 5 ? "" : " is-hour"}" x1="50" y1="${i % 5 ? from : hourFrom}" x2="50" y2="${to}" transform="rotate(${i * 6} 50 50)"/>`).join("");
  const nums = (list: (string | number)[], r: number, size: string) => list.map((n, i) => {
    const [x, y] = pos(i, r);
    return n === "" ? "" : `<text class="vg-clock__num vg-clock__num--${size}" x="${x}" y="${y}">${n}</text>`;
  }).join("");
  let marks = "";
  switch (face) {
    case "klassisk": marks = ticks(1, 7, 9.5, 6).replace(/y2="9.5"( transform="rotate\((0|30|60|90|120|150|180|210|240|270|300|330) )/g, 'y2="13"$1') + nums([12, "", "", 3, "", "", 6, "", "", 9, "", ""], 31, "m"); break;
    case "tall": marks = ticks(5, 6, 10, 6) + nums([12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 33, "m"); break;
    // Minutes round the rim, outside a thin ring; the hours inside it, where the short hand reaches.
    case "laer": marks = ticks(1, 11.5, 13.5, 11) + nums(["00", "05", 10, 15, 20, 25, 30, 35, 40, 45, 50, 55], 42, "s") + nums([12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 27, "l"); break;
    case "romersk": marks = ticks(5, 6, 9, 6) + nums(ROMAN, 34, "r"); break;
    case "enkel": marks = Array.from({ length: 12 }, (_, i) => `<line class="vg-clock__bar" x1="50" y1="${i % 3 ? 7 : 5}" x2="50" y2="${i % 3 ? 13 : 17}" transform="rotate(${i * 30} 50 50)"/>`).join(""); break;
  }
  return `<svg class="vg-clock__face vg-clock__face--${face}${cls ? ` ${cls}` : ""}" viewBox="0 0 100 100" aria-hidden="true">
    <circle class="vg-clock__rim" cx="50" cy="50" r="47"/>${face === "laer" ? `<circle class="vg-clock__ring" cx="50" cy="50" r="37.8"/>` : ""}
    ${marks}
    <line class="vg-clock__h" data-hand="h" x1="50" y1="54" x2="50" y2="${face === "laer" ? 31 : 28}"/>
    <line class="vg-clock__m" data-hand="m" x1="50" y1="56" x2="50" y2="${face === "laer" ? 13 : 15}"/>
    ${face === "enkel" ? "" : `<line class="vg-clock__s" data-hand="s" x1="50" y1="60" x2="50" y2="12"/>`}
    <circle class="vg-clock__pin" cx="50" cy="50" r="3.2"/>
  </svg>`;
}

const KLOKKE_KEY = "veggen.klokke";
let klokke: KlokkeId = "klassisk";
function applyKlokke(id: KlokkeId): void {
  klokke = id;
  for (const host of Array.from(document.querySelectorAll<HTMLElement>("[data-clock-face]"))) host.innerHTML = clockSvg(id, host.dataset.clockFace);
  paintClock();
}
/** A wall clock she is learning to read, and the digital time and date beside it to check. */
function paintClock(): void {
  const d = new Date();
  const h = clockHands(d);
  for (const el of Array.from(document.querySelectorAll<SVGElement>("[data-hand]"))) {
    el.setAttribute("transform", `rotate(${h[el.dataset.hand as "h" | "m" | "s"].toFixed(2)} 50 50)`);
  }
  // Only on a change: the drift's clock is a layer of its own, and a digit set again is drawn again.
  const t = digital(d), day = dateLine(d);
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-clock-time]"))) if (el.textContent !== t) el.textContent = t;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-clock-sec]"))) el.textContent = `:${String(d.getSeconds()).padStart(2, "0")}`;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-clock-date]"))) if (el.textContent !== day) el.textContent = day;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-clock-words]"))) el.textContent = timeInWords(d);
}

// ── sheets: an album's own page, and what is playing now ─────────────
type Sheet = { kind: "detail"; uri: string } | { kind: "now" } | { kind: "clock" } | { kind: "day"; view: "dag" | "uke" } | { kind: "history" } | { kind: "light" }
  /** A shelf's name: `id` null makes a new one, and `uri` is the record that then goes on it. */
  | { kind: "shelf"; id: number | null; uri?: string; bad?: boolean }
  /** Where a song goes, and a list's name and songs. `back`: the page it was opened from. */
  | { kind: "song"; song: Chosen; back: Back } | { kind: "list"; id: number | null; song?: Chosen; back: Back; bad?: boolean };
type Back = { kind: "detail"; uri: string } | { kind: "now" } | null;
let sheet: Sheet | null = null;

function openSheet(s: Sheet): void {
  if (s.kind === "detail" && !byUri.has(s.uri)) return;
  if (s.kind === "now" && shown().state === "idle") return;
  if (!sheet) state.returnTo = (document.activeElement as HTMLElement | null)?.dataset.key ?? state.returnTo;
  if (state.open) { state.open = false; palHost.innerHTML = ""; }
  if (s.kind !== "now") nowTracks = false;
  // Over Platebutikken (a record's page from the shop): above it, and Esc goes back to it.
  sheetHost.classList.toggle("vg-sheet-host--shop", inRoom());
  // The globe stands still under the page (verden.ts); closeSheet → focusVerden starts it again.
  if (verdenOpen()) pauseVerden();
  sheet = s;
  home.inert = true;
  dock.inert = true;
  renderSheet();
  sheetHost.querySelector<HTMLElement>("[data-sheet-first]")?.focus();
}

function closeSheet(): void {
  if (!sheet) return;
  sheet = null;
  nowTracks = false;
  drawnSheet = "";
  sheetHost.innerHTML = "";
  if (shopOpen()) { sheetHost.classList.remove("vg-sheet-host--shop"); focusShop(); return; }
  if (verdenOpen()) { sheetHost.classList.remove("vg-sheet-host--shop"); focusVerden(); return; }
  home.inert = false;
  dock.inert = false;
  const back = state.returnTo ? document.querySelector<HTMLElement>(`[data-key="${CSS.escape(state.returnTo)}"]`) : null;
  focus(back ?? firstOnWall());
}

const npBlock = (np: NowPlaying) => !isLive(np)
  ? `<div class="vg-sheet__prog"><span class="vg-sheet__bar"><i data-np-bar></i></span>
      <span class="vg-sheet__times"><span data-np-at></span><span data-np-left></span></span></div>`
  : `<div class="vg-sheet__prog"><span class="vg-dock__live vg-sheet__live"><i></i>Direkte</span><span class="vg-sheet__times"><span data-np-at></span></span></div>`;

/**
 * A record's page (0.9.24): what a sleeve opens, instead of starting track 1. Focus on
 * "Spill hele platen"; the songs are under it, and a record with none yet (from the shop,
 * Topplista, a card) has them fetched (fillTracks).
 */
function openRecord(uri: string): void {
  openSheet({ kind: "detail", uri });
  void fillTracks(uri);
}

/** Songs fetched for records that came without them (server/albumTracks.ts), by uri. */
const fetchedTracks = new Map<string, api.WallTrack[]>();
const fetchingTracks = new Set<string>();
/** The record with its songs: its own, or fetched for its page. */
const withTracks = (a: WallAlbum): WallAlbum => a.tracks?.length ? a : fetchedTracks.has(a.uri) ? { ...a, tracks: fetchedTracks.get(a.uri) } : a;

async function fillTracks(uri: string | null): Promise<void> {
  const it = uri ? byUri.get(uri) : undefined;
  if (!uri || it?.kind !== "album" || withTracks(it.album).tracks?.length || fetchingTracks.has(uri)) return;
  fetchingTracks.add(uri);
  redrawFor(uri);
  const r = await api.albumTracks(uri);
  fetchingTracks.delete(uri);
  if (r?.tracks?.length) fetchedTracks.set(uri, r.tracks);
  redrawFor(uri);
  if (sheet?.kind === "now" && shown().uri === uri && sheetHost.querySelector(".vg-sheet")?.contains(document.activeElement)
    && (document.activeElement as HTMLElement).dataset.sheetFirst !== undefined) focusPlayingTrack();
}
/** Redraw the open page if it is this record's. */
function redrawFor(uri: string): void {
  if ((sheet?.kind === "detail" && sheet.uri === uri) || (sheet?.kind === "now" && shown().uri === uri)) renderSheet();
}

/**
 * The footer's bar, and N (0.9.24): a record playing opens on its songs, the one playing in
 * focus and in sight (not the words, even when she left them on: Y shows them). A station, a
 * podcast or a book opens what is playing now, as before.
 */
let nowTracks = false;
function openNowPage(): void {
  const np = shown();
  if (np.state === "idle") return;
  const it = np.uri ? byUri.get(np.uri) : undefined;
  const record = it?.kind === "album";
  openSheet({ kind: "now" });
  if (!record) return;
  nowTracks = true;
  renderSheet();
  focusPlayingTrack();
  void fillTracks(np.uri);
}
function focusPlayingTrack(): void {
  const np = shown();
  const all = Array.from(sheetHost.querySelectorAll<HTMLElement>("[data-track]"));
  const n = trackToFocus(np.uri ?? "", np, all.map((b) => Number(b.dataset.track)));
  const b = n === null ? null : all.find((x) => Number(x.dataset.track) === n);
  if (!b) return;
  b.focus({ preventScroll: true });
  showInList(b, true);
}
/**
 * A song in sight inside the page's own scrolling list, and nothing else moved (the sheet
 * itself does not scroll). `center`: the playing song in the middle, as the footer opens it.
 */
function showInList(b: HTMLElement, center = false): void {
  const list = b.closest<HTMLElement>(".vg-tracks");
  if (!list) return;
  const top = b.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
  const h = b.offsetHeight;
  if (center) list.scrollTop = top - list.clientHeight / 2 + h / 2;
  else if (top < list.scrollTop) list.scrollTop = top;
  else if (top + h > list.scrollTop + list.clientHeight) list.scrollTop = top + h - list.clientHeight;
}
const lyricsShown = (np: NowPlaying) => lyricsOn && !nowTracks && !!np.duration;

function trackList(a0: WallAlbum): string {
  const a = withTracks(a0);
  if (!a.tracks?.length) return fetchingTracks.has(a.uri) ? `<p class="vg-tracks vg-tracks--wait">Henter sangene …</p>` : "";
  // With a finger: a plus beside each song of a record of hers. The keyboard has G.
  const add = (t: api.WallTrack) => onWall(a.uri) && !inRoom() ? `<button class="vg-track__add" type="button" tabindex="-1" data-list-for="${t.n}" aria-label="Legg ${esc(t.title)} i en liste">${I.list}</button>` : "";
  return `<ol class="vg-tracks">${a.tracks.map((t) => `<li><button class="vg-track" type="button" data-nav data-key="t:${t.n}" data-track="${t.n}">
      <span class="vg-track__n">${t.n}</span><span class="vg-track__t">${esc(t.title)}</span>${t.favouriteManual ? `<span class="vg-track__heart" aria-label="Mine sanger">${I.heart}</span>` : ""}<span class="vg-track__now" aria-hidden="true">${I.eq}</span></button>${add(t)}</li>`).join("")}</ol>`;
}

/** What she can do with a record of her own, under its play button. Only for one on her wall. */
function albumActions(a: WallAlbum): string {
  // A record from Topplista that is not on her wall yet: its page can hang it up.
  if (!onWall(a.uri)) {
    return topTiles.some((t) => t.album.uri === a.uri && !t.pinned) || plShelves.some((s) => s.tiles.some((t) => t.album.uri === a.uri && !t.pinned))
      ? `<div class="vg-acts"><button class="vg-act" type="button" data-nav data-key="s:pin" data-pin-top="${esc(a.uri)}">${I.plus}<span>Fest på veggen</span></button></div>` : "";
  }
  const place = topPlace(a.uri);
  const topBtn = `<button class="vg-act vg-act--top" type="button" data-nav data-key="s:rank" data-rank="${esc(a.uri)}">${I.podium}<span>${place
    ? place === 1 ? "Nummer <b>1</b> på din topp 10" : `Nr. <b>${place}</b> på din topp 10 · flytt opp` : "Sett på min topp 10"}</span><kbd>R</kbd></button>`
    + (place ? `<button class="vg-act" type="button" data-nav data-key="s:rankout" data-rank-out="${esc(a.uri)}">${I.close}<span>Ta ut av topp 10</span></button>` : "");
  const on = shelfOf(state.own, a.uri);
  const chips = state.own.map((s) => `<button class="vg-act" type="button" data-nav data-key="s:shelf:${s.id}" data-shelf-place="${s.id}" aria-pressed="${s.id === on}">${s.id === on ? I.check : I.shelf}<span>${esc(s.name)}</span></button>`).join("")
    + (state.own.length < state.ownMax ? `<button class="vg-act" type="button" data-nav data-key="s:newshelf" data-shelf-new>${I.plus}<span>Ny hylle</span></button>` : "");
  return `<div class="vg-acts vg-acts--shelves" role="group" aria-label="Hylle"><span class="vg-acts__h">Hylle</span>${chips}</div>
  <div class="vg-acts">
    ${topBtn}
    <button class="vg-act" type="button" data-nav data-key="s:send" data-send="${esc(a.uri)}">${I.send}<span>Send til lillebror</span></button>
    <button class="vg-act" type="button" data-nav data-key="s:down" data-take-down="${esc(a.uri)}">${I.down}<span>Ta ned fra veggen</span><kbd>⌫</kbd></button>
  </div>`;
}

/**
 * Where she found a record, and its artist's card: on its page, under the title. The card
 * opens the binder at that artist (K).
 */
function storyBlock(a: WallAlbum): string {
  const st = storyLine(state.found[a.uri]);
  const c = cardFor(a.artist);
  const total = c ? c.total ?? c.set.length : 0;
  return `<p class="bk-story${st.found ? "" : " bk-story--old"}">${st.found ? I.bag : I.disc}<span>${esc(st.text)}</span></p>
    ${c ? `<button class="bk-minicard" type="button" data-nav data-key="s:card" data-card="${esc(c.artist)}">
      <span class="bk-minicard__art" data-minicard>${cardHtml(c, true)}</span>
      <span class="bk-minicard__txt"><small>Samlekort nr. ${c.nr}</small><b>${esc(c.artist)}</b>
        <span class="bk-prog"><i style="width:${total ? (c.have / total) * 100 : 100}%"></i></span>
        <small>${esc(cardCount(c))}</small></span>
      <kbd>K</kbd></button>` : ""}`;
}

/**
 * "Mer fra <artist>": the artist's other records, in the search palette, through her gate. On
 * any record's page (her wall, Topplista, a playlist row, what she played).
 */
function moreFromButton(a: WallAlbum): string {
  const name = moreFromName(a.artist);
  return name ? `<div class="vg-acts"><button class="vg-act" type="button" data-nav data-key="s:more" data-more-from="${esc(a.uri)}" data-more-name="${esc(name)}">${I.search}<span>Mer fra ${esc(name)}</span></button></div>` : "";
}

/**
 * "Send til lillebror": the record goes to a parent, who decides whether it goes on his crate.
 * She is told exactly that, or that the day's three are used, or that he has it. Never asked.
 */
const SEND_LINES = { ok: "Sendt. En voksen ser på den først", cap: "Du har sendt tre i dag", has: "Lillebror har den allerede" } as const;
let sending = false;
async function sendToBrother(uri: string): Promise<void> {
  if (sending) return;
  sending = true;
  let out: Awaited<ReturnType<typeof api.sendToBrother>>;
  try { out = await api.sendToBrother(uri); } finally { sending = false; }
  if (out !== "no") toastLine(SEND_LINES[out]);
}

/** The playing track, marked in an open album page, without redrawing it under her focus. */
function markTracks(): void {
  const np = shown();
  const uri = sheet?.kind === "detail" ? sheet.uri : np.uri;
  for (const b of Array.from(sheetHost.querySelectorAll<HTMLElement>("[data-track]"))) {
    b.toggleAttribute("data-playing", np.state !== "idle" && np.uri === uri && String(np.track) === b.dataset.track);
  }
}

let drawnSheet = "";
function renderSheet(): void {
  if (!sheet) return;
  const np = shown();
  let body = "";
  if (sheet.kind === "day") {
    body = sheet.view === "uke" ? weekBody() : dayBody();
    // Opening her day is hearing Pappa's newest there, as it was for the note.
    if (sheet.view === "dag") chat.dayOpened();
  } else if (sheet.kind === "history") {
    body = historyBody();
  } else if (sheet.kind === "shelf") {
    body = shelfBody(sheet);
  } else if (sheet.kind === "song") {
    body = songBody(sheet);
  } else if (sheet.kind === "list") {
    body = listBody(sheet);
  } else if (sheet.kind === "light") {
    body = lightBody();
  } else if (sheet.kind === "clock") {
    body = `<div class="vg-sheet__clock" data-clock-face="vg-clock__face--big"></div>
      <div class="vg-sheet__main vg-sheet__main--clock">
        <p class="vg-sheet__kind" data-clock-date></p>
        <h2 class="vg-sheet__h vg-sheet__h--clock"><span data-clock-time></span><span class="vg-clock__sec" data-clock-sec></span></h2>
        <p class="vg-sheet__words" data-clock-words></p>
        <p class="vg-sheet__hint">Den korte viseren viser timene. Den lange viser minuttene.</p>
      </div>
      ${wakeBlock()}`;
  } else if (sheet.kind === "now") {
    if (np.state === "idle") { closeSheet(); return; }
    const it = np.uri ? byUri.get(np.uri) : undefined;
    const album = it?.kind === "album" ? it.album : null;
    const lyr = lyricsShown(np);
    const toggle = np.duration && !np.seek ? `<button class="vg-lyrtoggle" type="button" data-nav data-key="s:lyrics" data-lyrics-toggle aria-pressed="${lyr}">${lyr ? "Vis sangene" : "Sangtekst"} <kbd>Y</kbd></button>` : "";
    // With the words up, the sheet is theirs: the record and its name step into one line at the
    // top, the controls into one at the bottom, and everything between is two big lines.
    if (lyr) body = `<header class="vg-lyrhead">
        <span class="vg-lyrhead__art">${art(np.cover, np.title, "small")}</span>
        <div class="vg-lyrhead__txt">
          <p class="vg-sheet__kind">Spilles nå${album ? ` · ${esc(album.title)}` : ""}</p>
          <h2 class="vg-lyrhead__h">${esc(np.title)}</h2>
          <p class="vg-lyrhead__sub">${esc(np.sub)}</p>
        </div>
        ${heartButton(np)}
      </header>
      <div class="vg-lyrstage">${lyricsStage(np)}</div>
      <footer class="vg-lyrfoot">
        ${npBlock(np)}
        <div class="vg-sheet__ctl">
          <button class="vg-dock__btn vg-sheet__btn" type="button" data-nav data-key="s:prev" data-prev aria-label="Forrige">${I.prev}</button>
          <button class="vg-dock__btn vg-dock__btn--main vg-sheet__btn vg-sheet__btn--main" type="button" data-nav data-key="s:toggle" data-toggle data-sheet-first
            aria-label="${np.state === "paused" ? "Spill" : "Pause"}">${np.state === "paused" ? I.play : I.pause}</button>
          <button class="vg-dock__btn vg-sheet__btn" type="button" data-nav data-key="s:next" data-next aria-label="Neste">${I.next}</button>
          ${toggle}
          ${sleepButton()}
          ${volumeControl("s:vol")}
        </div>
      </footer>`;
    else body = `<div class="vg-sheet__art">${art(np.cover, np.title, np.cover ? "wall" : "small")}</div>
      <div class="vg-sheet__main${album ? " vg-sheet__main--record" : ""}">
        <p class="vg-sheet__kind">Spilles nå${album ? ` · ${esc(album.title)}` : ""}${album && kindLabel(withTracks(album)) ? ` · ${kindLabel(withTracks(album))}` : ""}</p>
        <div class="vg-sheet__titlerow"><h2 class="vg-sheet__h">${esc(np.title)}</h2>${heartButton(np)}</div>
        <p class="vg-sheet__sub">${esc(np.sub)}</p>
        ${npBlock(np)}
        <div class="vg-sheet__ctl">
          ${np.duration && !np.seek ? `<button class="vg-dock__btn vg-sheet__btn" type="button" data-nav data-key="s:prev" data-prev aria-label="Forrige">${I.prev}</button>` : ""}
          ${np.seek ? seekButton(-10, "back", "vg-dock__btn vg-sheet__btn") : ""}
          <button class="vg-dock__btn vg-dock__btn--main vg-sheet__btn vg-sheet__btn--main" type="button" data-nav data-key="s:toggle" data-toggle data-sheet-first
            aria-label="${np.state === "paused" ? "Spill" : "Pause"}">${np.state === "paused" ? I.play : I.pause}</button>
          ${np.seek ? seekButton(10, "fwd", "vg-dock__btn vg-sheet__btn") : ""}
          ${np.duration ? `<button class="vg-dock__btn vg-sheet__btn" type="button" data-nav data-key="s:next" data-next aria-label="Neste">${I.next}</button>` : ""}
          ${volumeControl("s:vol")}
        </div>
        <div class="vg-acts">${canHang(np) ? `<button class="vg-act" type="button" data-nav data-key="s:hang" data-hang>${I.plus}<span>Fest på veggen</span></button>` : ""}${isHearted(wallAlbums(), np.uri, np.track) !== null ? `<button class="vg-act" type="button" data-nav data-key="s:list" data-list-open>${I.list}<span>Legg i liste</span><kbd>G</kbd></button>` : ""}${toggle}${sleepButton()}</div>
        ${album ? trackList(album) : ""}
      </div>`;
  } else {
    const it = byUri.get(sheet.uri)!;
    const on = isPlaying(sheet.uri);
    const verb = on && np.state !== "paused" ? "Spilles nå" : on ? "Fortsett" : it.kind === "listen" && it.item.position ? "Fortsett" : it.kind === "listen" && it.item.kind === "radio" ? "Lytt" : it.kind === "album" ? "Spill hele platen" : "Spill";
    if (it.kind === "album") {
      const a = withTracks(it.album);
      const mine = onWall(a.uri);
      // Over the shop: "Ta med hjem" (or that it is hers), and nothing that leaves the shop behind.
      const inShop = inRoom();
      const shopAct = !inShop ? "" : mine
        ? `<p class="vg-sheet__owned">${I.check}<span>På veggen din</span></p>`
        : `<button class="vg-act vg-act--go" type="button" data-nav data-key="s:take" data-take-home>${I.plus}<span>Ta med hjem</span></button>`;
      // The songs get the right-hand side to themselves; where it was found, its card and what
      // she can do with it sit under the sleeve.
      body = `<div class="vg-sheet__side">
          <div class="vg-sheet__art">${art(a.cover, a.title)}${mine && isNy(state.found[a.uri], new Date()) ? `<span class="bk-ny bk-ny--big" aria-label="Ny">Ny!</span>` : ""}</div>
          ${mine ? storyBlock(a) : ""}
          ${inShop ? "" : albumActions(a)}
          ${inShop ? "" : moreFromButton(a)}
        </div>
        <div class="vg-sheet__main vg-sheet__main--record">
          <p class="vg-sheet__kind">${esc(recordLine(a))}</p>
          <h2 class="vg-sheet__h">${esc(a.title)}</h2>
          <p class="vg-sheet__sub">${esc(a.artist)}</p>
          <div class="vg-sheet__ctl"><button class="vg-sheet__play" type="button" data-nav data-key="s:play" data-play="${esc(a.uri)}" data-sheet-first>${I.play}<span>${verb}</span><kbd>P</kbd></button>${shopAct}</div>
          ${trackList(a)}
        </div>`;
    } else {
      const x = it.item;
      const p = progressOf(x);
      body = `<div class="vg-sheet__art${x.kind === "radio" ? " vg-sheet__art--round" : x.kind === "audiobook" ? " vg-sheet__art--book" : ""}">${x.kind === "radio" ? stationArt(x, "round") : art(x.cover, x.title, x.cover ? "wall" : "small")}</div>
        <div class="vg-sheet__main">
          <p class="vg-sheet__kind">${esc(KIND_NAME[x.kind])}${x.duration && x.kind !== "radio" ? ` · ${duration(x.duration)}` : ""}</p>
          <h2 class="vg-sheet__h">${esc(x.title)}</h2>
          <p class="vg-sheet__sub">${esc(x.kind === "podcast" && x.episode ? `${x.episode} · ${x.sub}` : x.sub || lineFor(x))}</p>
          ${p !== null ? `<div class="vg-sheet__prog"><span class="vg-sheet__bar"><i style="transform:scaleX(${p.toFixed(4)})"></i></span>
            <span class="vg-sheet__times"><span>${clock(x.position)}</span><span>${duration(x.duration! - x.position)} igjen</span></span></div>` : ""}
          <div class="vg-sheet__ctl"><button class="vg-sheet__play" type="button" data-nav data-key="s:play" data-play="${esc(x.uri)}" data-sheet-first>${I.play}<span>${verb}</span></button></div>
        </div>`;
    }
  }
  // A redraw (the next song, a heart, the songs arriving) keeps the list where she scrolled it.
  const sheetId = sheet.kind === "detail" ? `d:${sheet.uri}` : sheet.kind;
  const listTop = sheetId === drawnSheet ? sheetHost.querySelector<HTMLElement>(".vg-tracks")?.scrollTop ?? 0 : 0;
  drawnSheet = sheetId;
  // Already open: it is redrawn where it stands. Only an opening fades in, or every press would make the wall blink through.
  sheetHost.toggleAttribute("data-redrawn", !!sheetHost.querySelector(".vg-scrim"));
  keepFocus(sheetHost, () => {
    sheetHost.innerHTML = `<div class="vg-scrim" data-close-sheet></div>
      <section class="vg-sheet vg-sheet--${sheet!.kind}${sheet!.kind === "now" && lyricsShown(np) ? " vg-sheet--lyrics" : ""}" role="dialog" aria-modal="true" aria-label="${sheet!.kind === "now" ? "Spilles nå" : sheet!.kind === "song" || sheet!.kind === "list" ? "Lister" : sheet!.kind === "clock" ? "Klokka" : sheet!.kind === "day" ? "Hva skjer i dag?" : sheet!.kind === "history" ? "Hva spilte jeg?" : sheet!.kind === "shelf" ? "Hylle" : sheet!.kind === "light" ? "Lyset" : "Om"}">
        <button class="vg-sheet__x" type="button" data-nav data-key="s:x" data-close-sheet aria-label="Lukk"${sheet!.kind === "clock" || (sheet!.kind === "history" && !historyItems.length) ? " data-sheet-first" : ""}>${I.close}</button>
        ${body}
      </section>`;
    sheetHost.querySelector("[data-room]")?.append(room.el);
  });
  const list = sheetHost.querySelector<HTMLElement>(".vg-tracks");
  if (list && listTop) list.scrollTop = listTop;
  paintVolume();
  markTracks();
  const mini = sheetHost.querySelector<HTMLElement>("[data-card]");
  if (mini) { const c = cardFor(mini.dataset.card!); if (c) void paintCard(mini, c); }
  if (sheet.kind === "clock") applyKlokke(klokke);
  lyrShape = "";
  paintLyrics();
  tick();
}

/** ↑ ↓ walk the rows of a list's sheet, ← → the two buttons of a song. */
function listArrow(e: KeyboardEvent): void {
  e.preventDefault();
  const at = document.activeElement as HTMLElement | null, all = Array.from(sheetHost.querySelectorAll<HTMLElement>(".vg-shelfform [data-nav]:not(:disabled), .vg-sheet__x"));
  const x = all.findIndex((b) => b.classList.contains("vg-sheet__x"));
  if (x > 0) all.unshift(...all.splice(x, 1));
  const i = all.indexOf(at!), step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { focus(all[Math.max(0, Math.min(all.length - 1, i + step))]); return; }
  // Down a row: the next button that is not on this song's line, the same one of the two if it can be.
  const row = at?.closest("li") ?? null, kind = at?.dataset.listUp !== undefined ? "listUp" : "listOut";
  for (let k = i + step; k >= 0 && k < all.length; k += step) {
    const li = all[k]!.closest("li");
    if (li && li === row) continue;
    const twin = li && row ? Array.from(li.querySelectorAll<HTMLElement>("[data-nav]:not(:disabled)")).find((b) => b.dataset[kind] !== undefined) : null;
    focus(twin ?? all[k]);
    return;
  }
}

/** The shelf-name sheet: the field has the keyboard. Esc goes back, ↑ ↓ walk the field and its buttons. */
function shelfKey(e: KeyboardEvent, sh: Extract<Sheet, { kind: "shelf" }>): void {
  if (e.key === "Escape") { e.preventDefault(); closeShelf(sh); return; }
  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
  e.preventDefault();
  const all = Array.from(sheetHost.querySelectorAll<HTMLElement>(".vg-shelfform [data-nav], .vg-sheet__x"));
  const order = [all.find((x) => x.classList.contains("vg-sheet__x"))!, ...all.filter((x) => !x.classList.contains("vg-sheet__x"))];
  const i = order.indexOf(document.activeElement as HTMLElement);
  focus(order[Math.max(0, Math.min(order.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]);
}

function sheetKey(e: KeyboardEvent): void {
  if (sheet?.kind === "shelf") return shelfKey(e, sheet);
  if (sheet?.kind === "list") {
    if (e.key === "Escape") { e.preventDefault(); leaveList(); return; }
    // Letters belong to the field; the arrows walk the sheet from there as well.
    if ((document.activeElement as HTMLElement | null)?.id === "vg-list-name" && e.key !== "ArrowDown") return;
    if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight") listArrow(e);
    return;
  }
  if (sheet?.kind === "song" && (e.key === "Escape" || e.key === "g" || e.key === "G")) { e.preventDefault(); leaveList(); return; }
  if (sheet?.kind === "day" && (e.key === "u" || e.key === "U" || e.key === "d" || e.key === "D")) {
    e.preventDefault();
    const want = e.key.toLowerCase() === "u" ? "uke" : "dag";
    if (sheet.view === want) closeSheet(); else { sheet = { kind: "day", view: want }; renderSheet(); sheetHost.querySelector<HTMLElement>("[data-sheet-first]")?.focus(); }
    return;
  }
  if (e.key === "Escape" || ((e.key === "i" || e.key === "I") && sheet?.kind === "detail") || ((e.key === "n" || e.key === "N") && sheet?.kind === "now") || ((e.key === "h" || e.key === "H") && sheet?.kind === "history")) {
    e.preventDefault(); closeSheet(); return;
  }
  if ((e.key === "f" || e.key === "F") && sheet?.kind === "light") { e.preventDefault(); closeSheet(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "," || e.key === ".") { e.preventDefault(); stepStory(e.key === "," ? -10 : 10); return; }
  if (VOL_UP.has(e.key)) { e.preventDefault(); setStep(1); return; }
  if (VOL_DOWN.has(e.key)) { e.preventDefault(); setStep(-1); return; }
  if (e.key === "j" || e.key === "J") { e.preventDefault(); toggleHeart(); return; }
  if ((e.key === "g" || e.key === "G") && (sheet?.kind === "now" || sheet?.kind === "detail")) { e.preventDefault(); openChooser(songForList()); return; }
  // P on a record's page: the whole record, from the top ("Spill hele platen").
  if ((e.key === "p" || e.key === "P") && sheet?.kind === "detail") { e.preventDefault(); play(sheet.uri); return; }
  if (e.key === "Backspace" && sheet?.kind === "detail" && onWall(sheet.uri) && !inRoom()) { e.preventDefault(); takeRecordDown(sheet.uri); return; }
  // R: her top 10, from the record's own page. K: its artist's card.
  if ((e.key === "r" || e.key === "R") && sheet?.kind === "detail" && onWall(sheet.uri) && !inRoom()) { e.preventDefault(); rank(sheet.uri); return; }
  // B over Verden rundt: Platebutikken, as from her wall; the room closes first (goShop).
  if ((e.key === "b" || e.key === "B") && verdenOpen()) { e.preventDefault(); goShop(() => backToShop()); return; }
  if ((e.key === "k" || e.key === "K") && sheet?.kind === "detail") {
    const it = byUri.get(sheet.uri);
    const c = it?.kind === "album" && onWall(sheet.uri) ? cardFor(it.album.artist) : null;
    // Through goShop: over Verden rundt, the room closes first and the binder opens over her wall.
    if (c) { e.preventDefault(); goShop(() => openCards(c.artist, true)); }
    return;
  }
  // Y, not T: T is the theme on the wall, and one key must not mean two things.
  if ((e.key === "y" || e.key === "Y") && sheet?.kind === "now") { e.preventDefault(); toggleLyrics(); return; }
  const cur = document.activeElement as HTMLElement | null;
  if (cur?.dataset.hist && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    e.preventDefault();
    const all = Array.from(sheetHost.querySelectorAll<HTMLElement>("[data-hist]"));
    const i = all.indexOf(cur);
    focus(e.key === "ArrowDown" ? all[i + 1] ?? cur : all[i - 1] ?? sheetHost.querySelector<HTMLElement>("[data-close-sheet].vg-sheet__x"));
    return;
  }
  if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && cur?.dataset.vol !== undefined) {
    e.preventDefault(); setStep(e.key === "ArrowRight" ? 1 : -1); return;
  }
  // The whole text of a song without timing: up and down read on through it, and walk out of
  // it at either end.
  if (cur?.dataset.lyrics !== undefined && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    const down = e.key === "ArrowDown";
    const more = down ? cur.scrollTop + cur.clientHeight < cur.scrollHeight - 2 : cur.scrollTop > 0;
    if (more) { e.preventDefault(); cur.scrollBy({ top: (down ? 1 : -1) * cur.clientHeight * 0.6, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return; }
  }
  const d = DIRS[e.key];
  if (!d) return;
  e.preventDefault();
  const scope = sheetHost.querySelector<HTMLElement>(".vg-sheet")!;
  if (!cur || !scope.contains(cur)) { focus(scope.querySelector<HTMLElement>("[data-sheet-first]")); return; }
  // The track list is a column: up and down walk it in order, wherever the eye is.
  if (cur.dataset.track && (d === "up" || d === "down")) {
    const all = Array.from(scope.querySelectorAll<HTMLElement>("[data-track]"));
    const i = all.indexOf(cur);
    // The list scrolls inside the page: the song in focus is kept in sight.
    const to = d === "down" ? all[i + 1] ?? cur : all[i - 1] ?? scope.querySelector<HTMLElement>(".vg-sheet__main [data-sheet-first]");
    focus(to);
    if (to) showInList(to);
    return;
  }
  // From the play row down: the first song, wherever the eye is.
  if (d === "down" && cur.closest(".vg-sheet__ctl") && cur.closest(".vg-sheet__main--record")) {
    const first = scope.querySelector<HTMLElement>("[data-track]");
    if (first) { focus(first); showInList(first); return; }
  }
  // In the drawing of her room: from lamp to lamp by where they are drawn, and past the last one to the buttons.
  if (cur.matches(".room .lamp")) { focus(room.step(cur, d) ?? nearest(d, scope, cur, "[data-nav]:not(.lamp)") ?? cur); return; }
  focus(nearest(d, scope, cur) ?? cur);
}

// ── her songs and her history (plan §7a) ─────────────────────────────

/** The heart beside the playing song's name: for a song on her wall, or on a record that may hang there (J hangs it). The dock has its own (renderDock). */
function heartButton(np: NowPlaying): string {
  const on = hearted(np);
  if (on === null) return "";
  return `<button class="vg-heart" type="button" data-nav data-key="s:heart" data-heart aria-pressed="${on}"
    aria-label="${on ? "Fjern fra Mine sanger" : "Legg til i Mine sanger"}">${I.heart}<kbd>J</kbd></button>`;
}

/**
 * Her heart on the playing song, from the now sheet, the wall (J) or the button. Shown at once
 * and put back if the server says no: the page never shows her an error, only the old heart.
 * On a record that is not on her wall but may be, the heart hangs the record up first. On
 * something that cannot take one, a line says why (logic.ts, heartHint).
 */
function toggleHeart(): void {
  const np = shown();
  if (np.state === "idle") return;
  if (isHearted(wallAlbums(), np.uri, np.track) === null && hearted(np) !== null) return heartBeforeSongs(np);
  if (isHearted(wallAlbums(), np.uri, np.track) === null) {
    // Not a dead key: one line says what a heart needs. A statement, never a question.
    const known = np.uri ? byUri.get(np.uri) : undefined;
    const shelfItem = known?.kind === "listen" || [...state.shelves.radio, ...state.shelves.podcast, ...state.shelves.audiobook].some((x) => x.uri === np.uri)
      || (known?.kind !== "album" && np.track === null);
    const hint = heartHint(wallAlbums(), np, shelfItem);
    if (hint) toastLine(hint);
    return;
  }
  const t = wallAlbums().find((a) => a.uri === np.uri)!.tracks!.find((x) => x.n === np.track)!;
  const on = !t.favouriteManual;
  t.favouriteManual = on;
  redrawSongs();
  toastLine(on ? `${t.title} er i Mine sanger` : `${t.title} er tatt ut av Mine sanger`);
  void api.favourite(np.uri!, t.n, on).then((ok) => { if (!ok) { t.favouriteManual = !on; redrawSongs(); } });
}

/**
 * A heart on a song whose record is not on her wall, or has just been hung and has no songs yet:
 * the record goes up, and the heart is kept by the song's number, which is all the server needs.
 */
function heartBeforeSongs(np: NowPlaying): void {
  const uri = np.uri!, n = np.track!, key = `${uri}#${n}`, on = !heartSoon.has(key);
  const set = (to: boolean) => { if (to) heartSoon.add(key); else heartSoon.delete(key); redrawSongs(); };
  const hanging = canHang(np) ? hangPlaying() : Promise.resolve(true);
  set(on);
  toastLine(!on ? `${np.title} er tatt ut av Mine sanger` : np.album && !(state.wall ?? []).some((a) => a.uri === uri)
    ? `${np.album.title} henger på veggen, og ${np.title} er i Mine sanger` : `${np.title} er i Mine sanger`);
  void hanging.then(async (ok) => {
    if (ok && (await api.favourite(uri, n, on))) return;
    if (heartSoon.has(key) === on) set(!on);
  });
}

function redrawSongs(): void {
  renderLower();
  renderDock();
  if (sheet && sheet.kind !== "day" && sheet.kind !== "clock" && sheet.kind !== "shelf" && sheet.kind !== "list") renderSheet();
}

function playSong(key: string): void {
  const i = key.lastIndexOf("#");
  const album = wallAlbums().find((a) => a.uri === key.slice(0, i));
  const track = album?.tracks?.find((t) => String(t.n) === key.slice(i + 1));
  if (album && track) play(album.uri, track);
}

let historyItems: api.HistoryItem[] = [];
/** Whether the server has answered at all: until then the sheet does not claim she played nothing. */
let historyKnown = false;

/** The sheet opens at once with what the wall already has, and fills when the server answers. */
function openHistory(): void {
  openSheet({ kind: "history" });
  void refreshHistory();
}

/** Her history, asked at boot, every minute and whenever she opens it. No answer keeps the last one. */
async function refreshHistory(): Promise<void> {
  const items = await api.history();
  if (!items) return;
  const same = historyKnown && JSON.stringify(items) === JSON.stringify(historyItems);
  const wasEmpty = !historyItems.length;
  historyItems = items;
  historyKnown = true;
  if (same) return;
  if (sheet?.kind === "history") {
    renderSheet();
    // It opened empty with her on the close button: now there is a first song to stand on.
    if (wasEmpty) sheetHost.querySelector<HTMLElement>("[data-sheet-first]")?.focus();
  }
  if (sheet?.kind === "clock") renderSheet();
  recentChanged();
  void refreshOften();
}

function historyBody(): string {
  const days = historyDays(historyItems, new Date());
  let i = 0;
  const row = (h: (typeof days)[number]["items"][number]) => {
    const n = i++;
    return `<li><button class="vg-hist" type="button" data-nav data-key="h:${n}" data-hist="${n}"${n === 0 ? " data-sheet-first" : ""}>
      <span class="vg-hist__art">${art(h.cover, h.albumTitle, "small")}</span>
      <span class="vg-hist__txt"><b>${esc(h.title)}</b><small>${esc(h.artist)}${h.n !== null ? ` · ${esc(h.albumTitle)}` : ""}</small></span>
      <span class="vg-hist__t">${esc(h.time)}</span></button></li>`;
  };
  return `<div class="vg-day vg-history">
    <p class="vg-sheet__kind">Hva spilte jeg?</p>
    ${days.length ? days.map((d) => `<h3 class="vg-day__h">${esc(d.label)}</h3><ol class="vg-hist__list">${d.items.map(row).join("")}</ol>`).join("")
      : historyKnown ? `<p class="vg-day__none">Her kommer sangene du har hørt på.</p>` : ""}
  </div>`;
}

/**
 * A song from her history, again. A record that is no longer on her wall is still playable:
 * the server's gate decides, exactly as for a search result.
 */
function playHistory(i: number): void {
  const h = historyItems[i];
  if (!h) return;
  if (!byUri.has(h.album)) byUri.set(h.album, { kind: "album", album: { uri: h.album, artist: h.artist, title: h.albumTitle, year: null, cover: h.cover } });
  play(h.album, h.n !== null ? { n: h.n, title: h.title, uri: h.uri } : undefined);
}

// ── the words to the song (server/lyrics.ts) ──────────────────────────
// Shown two ways, both for a child who is learning to read (research 17 §6–7): on the now
// sheet, which they then have to themselves, and under the record in the listening scene.
// Either way she sees two lines: the one being sung, large, and the next one, dimmed. Lines
// are lit by their own timing and nothing finer. No word is ever lit on a guess.
const LYRICS_KEY = "veggen.sangtekst";
let lyricsOn = (() => { try { return localStorage.getItem(LYRICS_KEY) === "1"; } catch { return false; } })();
let lyr: { key: string; data: api.Lyrics | null; loading: boolean } | null = null;
/** The two lines last painted, so a line is only redrawn (and eased in) when it changes. */
let lyrShape = "";
/** The song she pressed Y for in the listening scene, until it is known whether it has words. */
let sceneAsked: string | null = null;
const songKey = (np: NowPlaying) => `${np.uri}#${np.track}#${np.title}`;

function setLyrics(on: boolean): void {
  lyricsOn = on;
  try { localStorage.setItem(LYRICS_KEY, on ? "1" : "0"); } catch { /* a convenience only */ }
}

/** Y on the wall: what is playing now, with the words showing. */
function openLyrics(): void {
  nowTracks = false;
  setLyrics(true);
  openSheet({ kind: "now" });
}

/** "Syng med" (Y): Synge's room when there is a microphone to sing in, else the words on the now sheet. */
function singAlong(): void {
  const np = shown();
  // At bedtime there is no singing, but the words of what plays are the music's.
  if (!asleepNow() && syngeReady() && (np.state === "idle" || (np.duration && !np.seek))) goShop(() => openSynge());
  else if (np.state !== "idle") openLyrics();
}

function toggleLyrics(): void {
  if (sheet?.kind !== "now") return;
  // From the songs (the footer opened them): the words. From the words: the songs.
  const showing = lyricsShown(shown());
  nowTracks = false;
  setLyrics(!showing);
  renderSheet();
  // The song she stood on is not on the other side: the button that turns it back is on both.
  if (!sheetHost.contains(document.activeElement)) focus(sheetHost.querySelector<HTMLElement>("[data-lyrics-toggle]"));
}

/** The words for the playing song, asked once per song; whoever shows them redraws when they come. */
function lyricsFor(np: NowPlaying): NonNullable<typeof lyr> {
  const key = songKey(np);
  if (lyr?.key !== key) {
    lyr = { key, data: null, loading: true };
    void api.lyrics().then((data) => {
      if (lyr?.key !== key) return;
      lyr = { key, data, loading: false };
      renderDock();
      if (sheet?.kind === "now" && lyricsShown(shown())) renderSheet();
      paintLyttMode();
    });
  }
  return lyr;
}

const twoLines = (cls = "") => `<div class="vg-lyr2${cls}" data-lyr2><p class="vg-lyr2__now" data-lyr-now></p><p class="vg-lyr2__next" data-lyr-next></p></div>`;

/** The now sheet's stage: two timed lines, or the whole text to read when it has no timing. */
function lyricsStage(np: NowPlaying): string {
  const l = lyricsFor(np);
  if (l.loading) return `<p class="vg-lyr__none">Henter sangteksten …</p>`;
  if (!l.data) return `<p class="vg-lyr__none">Denne sangen har ingen sangtekst her.</p>`;
  if (l.data.synced) return twoLines();
  return `<ol class="vg-lyr" data-lyrics data-nav data-key="s:words" tabindex="0" aria-label="Sangtekst">${l.data.lines
    .map((x) => (x.text ? `<li>${esc(x.text)}</li>` : `<li class="vg-lyr__gap" aria-hidden="true"></li>`)).join("")}</ol>`;
}

/** Words without timing are up on the now sheet: they can be read nowhere else (logic.ts, restBusy). */
const readingPlainLyrics = () => sheet?.kind === "now" && lyricsShown(shown()) && !!lyr?.data && !lyr.data.synced && lyr.key === songKey(shown());

/** Whether the listening scene shows the words: she asked for them, and this song's are timed. */
function sceneLyrics(): boolean {
  const np = shown();
  if (rest !== "lytt" || !lyricsOn || np.state === "idle" || !np.duration) return false;
  return !!lyricsFor(np).data?.synced;
}

/** The scene makes room for two lines under the record, or gives the room back. Never a redraw. */
function paintLyttMode(): void {
  lyttHost.toggleAttribute("data-lyrics", sceneLyrics());
  lyrShape = "";
  paintLyrics();
  // She pressed Y here and this song has nothing to show in the scene: one line says so.
  const np = shown();
  if (sceneAsked && sceneAsked === songKey(np) && lyr?.key === sceneAsked && !lyr.loading) {
    sceneAsked = null;
    if (!lyr.data) toastLine("Denne sangen har ingen sangtekst her");
    else if (!lyr.data.synced) toastLine("Sangteksten står under Spilles nå. Trykk N");
  }
}

/**
 * Y in the listening scene: the words come up under the record, or go away, and the scene
 * stays. It is the one key besides the music's own that does not bring the wall back.
 */
function toggleSceneLyrics(): void {
  const np = shown();
  setLyrics(!lyricsOn);
  sceneAsked = null;
  if (lyricsOn) {
    if (np.duration) sceneAsked = songKey(np);
    else toastLine("Denne sangen har ingen sangtekst her");
  }
  paintLyttMode();
}

/** The line being sung and the next, wherever they show. Four times a second, only on a change. */
function paintLyrics(): void {
  const np = shown();
  if (!lyr?.data?.synced || lyr.key !== songKey(np)) return;
  const stages = Array.from(document.querySelectorAll<HTMLElement>("[data-lyr2]"));
  if (!stages.length) return;
  const e = elapsedNow(np, state.hope && Date.now() < state.hope.until ? Date.now() : state.polledAt, Date.now());
  const pair = lyricPair(lyr.data.lines, e);
  const shape = `${pair.now}\n${pair.next}`;
  if (shape === lyrShape) return;
  lyrShape = shape;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (const st of stages) {
    const now = st.querySelector<HTMLElement>("[data-lyr-now]")!, next = st.querySelector<HTMLElement>("[data-lyr-next]")!;
    const changed = now.textContent !== (pair.now || "♪");
    // Between lines and before the first, a note holds the place of the line.
    now.textContent = pair.now || "♪";
    now.classList.toggle("is-rest", !pair.now);
    next.textContent = pair.next;
    if (changed && !still) now.animate([{ opacity: .35, transform: "translateY(.18em)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.16, 1, .3, 1)" });
  }
}
setInterval(() => { if (!document.hidden) paintLyrics(); }, 250);

// ── her day and week, from the school's plan (plan §7) ───────────────
let plan: api.Ukeplan | null = null;
/** Her weather (server/weather.ts), refreshed with the plan. null: the sheet leaves it out. */
let wx: api.Weather | null = null;

const dmy = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
const longDate = (iso: string) => dateLine(dmy(iso));

/** The chip in the top bar: one line, "Nå: Norsk · så Tema", "I morgen: Turdag". */
function paintToday(): void {
  const chip = document.querySelector<HTMLElement>("[data-open-day]");
  if (!chip) return;
  // No school line (a weekend, no plan uploaded): the chip still says the weather.
  const words = wx ? weatherWords(wx) : null;
  const said = dayHeadline(plan, new Date());
  const weather = !said && words ? `${words.now} ${words.word}`.trim() : null;
  const line = said ?? weather;
  chip.hidden = !line;
  const out = chip.querySelector<HTMLElement>("[data-today-line]")!;
  // Only the weather to say: its picture and the degrees, which fit a narrow bar where the
  // words were cut ("−4°C K…"). The words stay for a screen reader, and in her day.
  const html = weather && wx && words ? `${wxIcon(wx.kind, " vg-wx__icon--sm")}<span>${esc(words.now || words.word)}</span>` : null;
  if (out.dataset.line !== (line ?? "")) {
    out.dataset.line = line ?? "";
    if (html) out.innerHTML = html; else out.textContent = line ?? "";
    // Beside a lamp, a clock and an alarm the bar has room for a dozen letters.
    if (said && out.scrollWidth > out.clientWidth + 1) out.textContent = dayShort(plan, new Date()) ?? said;
  }
  chip.toggleAttribute("data-wx", !!html);
  if (html) chip.setAttribute("aria-label", `Været: ${weather}`); else if (said) chip.setAttribute("aria-label", said); else chip.removeAttribute("aria-label");
}

function dayTabs(view: "dag" | "uke"): string {
  return `<div class="vg-daytabs" role="tablist">
    <button type="button" role="tab" data-nav data-key="s:tab-dag" data-day-view="dag" aria-selected="${view === "dag"}"${view === "dag" ? " data-sheet-first" : ""}>Hva skjer i dag? <kbd>D</kbd></button>
    <button type="button" role="tab" data-nav data-key="s:tab-uke" data-day-view="uke" aria-selected="${view === "uke"}"${view === "uke" ? " data-sheet-first" : ""}>Uka <kbd>U</kbd></button>
  </div>`;
}

function lessonRows(day: api.PlanDay, live: boolean): string {
  const hm = digital(new Date());
  const { now, next } = live ? lessonNow(day, hm) : { now: null, next: null };
  return `<ol class="vg-plan">${day.lessons.map((l, i) => `<li class="vg-plan__row${l.pause ? " is-pause" : ""}${i === now ? " is-now" : ""}${i === next && now === null ? " is-next" : ""}${live && l.end <= hm ? " is-done" : ""}">
      <span class="vg-plan__t">${esc(l.start)}</span><span class="vg-plan__what">${esc(l.title)}</span>${i === now ? `<em>nå</em>` : ""}</li>`).join("")}
    ${day.ends ? `<li class="vg-plan__row is-end"><span class="vg-plan__t">${esc(day.ends)}</span><span class="vg-plan__what">Skolen slutter</span></li>` : ""}</ol>`;
}

function dayBody(): string {
  const now = new Date();
  const f = focusDay(plan, now);
  const day = f && plan!.days.find((d) => d.date === f.date);
  const hw = f && plan ? homeworkFor(plan, f.date) : [];
  const soon = upcoming(plan, now, 30).slice(0, 4);
  const topics = plan?.topics ?? [];
  return `<div class="vg-day">
    ${dayTabs("dag")}
    <div class="vg-day__cols">
      <section class="vg-day__main">
        <p class="vg-sheet__kind">${f ? `${esc(f.label)} · ${esc(longDate(f.date))}` : esc(dateLine(now))}</p>
        ${day && !day.off ? remember(day, now).map((r) => `<p class="vg-day__husk">${esc(r)}</p>`).join("") : ""}
        ${day?.off ? `<p class="vg-day__off">${esc(offLine(day))}</p>` : day ? `${lessonRows(day, f!.label === "I dag")}${day.source === "timetable" ? `<p class="vg-day__from">Fra timeplanen. Ukeplanen fra skolen er ikke kommet ennå.</p>` : ""}` : `<p class="vg-day__none">Ingen skole i planen nå.</p>`}
      </section>
      <aside class="vg-day__side">
        ${chat.dayBlock()}
        ${weatherBlock()}
        ${hw.length ? `<h3 class="vg-day__h">Lekse${f!.label === "I dag" ? " til i dag" : f!.label === "I morgen" ? " til i morgen" : ` til ${esc(f!.label.toLocaleLowerCase("nb"))}`}</h3>
          <ul class="vg-day__list">${hw.map((h) => `<li><b>${esc(h.weekly ? "Ukelekse" : "Lekse")}</b> ${esc(h.text)}${h.optional ? `<small>Valgfritt: ${esc(h.optional)}</small>` : ""}</li>`).join("")}</ul>` : ""}
        ${soon.length ? `<h3 class="vg-day__h">Snart</h3>
          <ul class="vg-day__list vg-day__soon">${soon.map((e) => `<li><b>${esc(e.title)}</b><span>${esc(countdown(e.date, now))}${e.time ? ` kl. ${esc(e.time)}` : ""}</span><small>${esc(longDate(e.date))}</small></li>`).join("")}</ul>` : ""}
        ${topics.length ? `<h3 class="vg-day__h">Vi lærer om</h3>
          <ul class="vg-day__list vg-day__topics">${topics.map((t) => `<li><b>${esc(t.subject)}</b> ${esc(t.text)}</li>`).join("")}</ul>` : ""}
      </aside>
    </div>
  </div>`;
}

function weekBody(): string {
  const now = new Date();
  const f = focusDay(plan, now);
  const anchor = f ? dmy(f.date) : now;
  const days = weekOf(anchor).slice(0, 5);
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const col = (d: Date) => {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const day = plan?.days.find((x) => x.date === iso);
    const ev = plan?.events.filter((e) => e.date === iso) ?? [];
    const hw = plan ? homeworkDue(plan, iso) : [];
    return `<div class="vg-week__day${iso === today ? " is-today" : ""}${iso < today ? " is-past" : ""}">
      <h3 class="vg-week__h">${esc(dayName(d))} <span>${d.getDate()}.</span></h3>
      ${ev.map((e) => `<p class="vg-week__ev">${esc(e.title)}${e.time ? ` <span>kl. ${esc(e.time)}</span>` : ""}</p>`).join("")}
      ${day?.off ? `<p class="vg-week__ev">${esc(day.off)}</p><p class="vg-week__none">Ingen skole</p>` : day ? `${day.gym || day.trip ? `<p class="vg-week__husk">${[...(day.gym ? ["Gymtøy"] : []), ...(day.trip ? ["Tursekk"] : [])].join(" · ")}</p>` : ""}<ul class="vg-week__list">${day.lessons.filter((l) => !l.pause).map((l) => `<li><span>${esc(l.start)}</span>${esc(l.title)}</li>`).join("")}</ul>
        ${day.ends ? `<p class="vg-week__end">Ferdig ${esc(day.ends)}</p>` : ""}` : `<p class="vg-week__none">Ingen plan</p>`}
      ${hw.map((h) => `<p class="vg-week__hw"><b>Lekse</b>${esc(h.text)}${h.optional ? `<small>Valgfritt: ${esc(h.optional)}</small>` : ""}</p>`).join("")}
    </div>`;
  };
  // The week's own homework is due no one day: printed once, under the week.
  const weekly = plan ? weeklyHomework(plan, isoWeek(anchor)) : [];
  return `<div class="vg-day">
    ${dayTabs("uke")}
    <p class="vg-sheet__kind">Uke ${isoWeek(anchor)}</p>
    <div class="vg-week">${days.map(col).join("")}</div>
    ${weekly.map((h) => `<p class="vg-week__weekly"><b>Ukelekse</b><span>${esc(h.text)}${h.optional ? `<small>Valgfritt: ${esc(h.optional)}</small>` : ""}</span></p>`).join("")}
  </div>`;
}

/**
 * The weather's pictures: a few strokes in the ink colour, so they sit in every theme. The
 * words beside them carry the meaning; the picture is for a glance from across the room.
 */
const CLOUD_HI = `<path d="M15 28h19a8 8 0 0 0 .7-16A11 11 0 0 0 14 14.5 7 7 0 0 0 15 28z"/>`;
const WX_ICON: Readonly<Record<api.WeatherKind, string>> = {
  sol: `<circle cx="24" cy="24" r="8"/><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11.3 11.3l3.5 3.5M33.2 33.2l3.5 3.5M11.3 36.7l3.5-3.5M33.2 14.8l3.5-3.5"/>`,
  natt: `<path d="M30 8a16 16 0 1 0 10 26A13 13 0 0 1 30 8z"/>`,
  delvis: `<circle cx="17" cy="16" r="6"/><path d="M17 4v3M5 16h3M8.5 7.5l2 2M25.5 7.5l-2 2"/><path d="M19 40h17a7 7 0 0 0 .6-14A10 10 0 0 0 18 27.5 6.3 6.3 0 0 0 19 40z"/>`,
  sky: `<path d="M15 36h19a8 8 0 0 0 .7-16A11 11 0 0 0 14 22.5 7 7 0 0 0 15 36z"/>`,
  tåke: `<path d="M8 16h32M12 24h26M8 32h32M14 40h20"/>`,
  regn: `${CLOUD_HI}<path d="M17 33l-2 6M25 33l-2 6M33 33l-2 6"/>`,
  sludd: `${CLOUD_HI}<path d="M17 33l-2 6M33 33l-2 6"/><path class="dot" d="M25 36v.01M21 43v.01M29 43v.01"/>`,
  snø: `${CLOUD_HI}<path class="dot" d="M17 35v.01M25 38v.01M33 35v.01M21 43v.01M29 43v.01"/>`,
  torden: `${CLOUD_HI}<path d="M26 30l-5 8h6l-4 8"/>`,
  vind: `<path d="M6 20h24a5 5 0 1 0-5-5M6 28h32a5 5 0 1 1-5 5M6 36h16"/>`,
};
const wxIcon = (k: api.WeatherKind, cls = "") =>
  `<svg class="vg-wx__icon${cls}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${WX_ICON[k]}</svg>`;

function weatherBlock(): string {
  if (!wx) return "";
  const w = weatherWords(wx);
  const laterAt = wx.later ? w.lines.findIndex((l) => l.startsWith(`${wx!.later!.word} senere`)) : -1;
  return `<h3 class="vg-day__h">Været</h3>
    <section class="vg-wx" aria-label="Været">
      ${wxIcon(wx.kind)}
      <p class="vg-wx__now">${w.now ? `<b>${esc(w.now)}</b>` : ""}<span>${esc(w.word)}</span></p>
      ${w.lines.length ? `<ul class="vg-wx__lines">${w.lines.map((l, i) => `<li>${i === laterAt ? wxIcon(wx!.later!.kind, " vg-wx__icon--sm") : ""}${esc(l)}</li>`).join("")}</ul>` : ""}
    </section>`;
}

// ── Meldinger: her chat, and Pappa's words where the note sat (chat.ts) ──
const chat: ChatApi = startChat({
  playing: () => {
    const np = shown();
    const it = np.state !== "idle" && np.uri ? byUri.get(np.uri) : undefined;
    return it?.kind === "album" ? { artist: it.album.artist, title: it.album.title } : null;
  },
  asleep: () => (asleepNow() ? sleepLine() : null),
  toast: (t) => toastLine(t),
  setInert(on) { home.inert = on; dock.inert = on; },
  chipAfter: () => document.querySelector<HTMLElement>(".vg-titlebox")!,
  changed() { paintToday(); if (sheet?.kind === "day" && sheet.view === "dag") renderSheet(); },
  openDay: () => openSheet({ kind: "day", view: "dag" }),
});

async function refreshPlan(): Promise<void> {
  [plan, wx] = await Promise.all([api.ukeplan(), api.weather()]);
  paintToday();
  paintSaverWeather();
  if (rest === "drift") { paintSky(); paintSaverDay(); }
  if (sheet?.kind === "day") renderSheet();
}

// ── Øv og lek: the games (spill/, plan §8) ───────────────────────────
let practice: api.Practice = api.NO_PRACTICE;

/**
 * At bedtime the door is drawn asleep (doorTile), and pressing it or L says so, kindly, and opens
 * nothing. A round she is in the middle of carries on to its end (putToBed).
 */
function openGames(): void {
  if (spillOpen() || state.open || temaOpen) return;
  if (sheet) closeSheet();
  state.returnTo = (document.activeElement as HTMLElement | null)?.dataset.key ?? null;
  if (asleepNow()) {
    toastLine(sleepLine());
    return;
  }
  home.inert = true;
  dock.inert = true;
  openSpill({
    root: spillHost,
    ...herRounds,
    close: closeGames,
    nearest: (d, scope, from) => nearest(d, scope, from, "[data-sp-nav]:not(:disabled)"),
  });
  void refreshStars();
}

/** What a room with rounds in it needs: the games, and «Finn landet» on the globe (verden.ts). */
const herRounds = {
  practice: () => practice,
  // Hers at once, by the same rule the server uses; the server's word when it comes, now or later.
  report: (round: api.SpillRound, now: Standing) => {
    const k = `${round.game}:${round.level}`, { [k]: _, ...nine } = practice.nine;
    if (now.stars) practice = { ...practice, stars: { ...practice.stars, [k]: now.stars }, nine: now.nine && now.stars === 2 ? { ...nine, [k]: now.nine } : nine };
    void api.spillRound(round).then(takePractice);
  },
  left: (r: { game: string; subject: string; level: number; seconds: number }) => void api.spillLeft(r),
};

/** Her games as the server has them; null, or a part left out (an older server), keeps what was there. */
function takePractice(got: Partial<api.Practice> | null): void {
  if (!got?.stars) return;
  const { nine = {}, fits = {}, again = {}, ukas = practice.ukas, on = practice.on } = got, stars = { ...got.stars };
  // A round still on its way: the server does not know the star it gave.
  if (api.roundsWait()) for (const [k, n] of Object.entries(practice.stars)) stars[k] = Math.max(n, stars[k] ?? 0);
  const now: api.Practice = { stars, nine, fits, again, ukas, on };
  if (JSON.stringify(now) === JSON.stringify(practice)) return;
  const globe = ["kloden", "horlandet", "norge"].some((id) => on.includes(id) !== practice.on.includes(id));
  practice = now;
  spillStarsChanged();
  // The countries were turned on or off: the room is another one, and may have a door where it had none.
  if (globe) void refreshVerden();
}

/**
 * Her stars and her week, asked at boot, every few minutes and
 * each time the games open; a failed fetch keeps the old ones. A round that is still waiting to be
 * sent goes first.
 */
async function refreshStars(): Promise<void> {
  await api.sendRounds();
  const got = await api.spill();
  takePractice(got);
}

function closeGames(): void {
  closeSpill();
  spillHost.innerHTML = "";
  home.inert = false;
  dock.inert = false;
  const back = state.returnTo ? document.querySelector<HTMLElement>(`[data-key="${CSS.escape(state.returnTo)}"]`) : null;
  focus(back ?? firstOnWall());
}

spillHost.addEventListener("click", (e) => { spillClick(e); });
spillHost.addEventListener("submit", (e) => spillSubmit(e));
sheetHost.addEventListener("submit", (e) => {
  const form = e.target as HTMLElement;
  if (form.matches("[data-shelf-form]")) { e.preventDefault(); void saveShelf(); }
  if (form.matches("[data-list-form]")) { e.preventDefault(); void saveList(); }
});

// ── Platebutikken and Samlekort (butikk.ts) ──────────────────────────
/** Into the shop or the binder: a sheet or the palette closes first, and her place is kept for the way back. */
function goShop(open: () => void): void {
  if (spillOpen() || temaOpen) return;
  if (sheet) closeSheet();
  if (state.open) closePalette();
  const k = (document.activeElement as HTMLElement | null)?.dataset.key;
  if (k && home.contains(document.activeElement)) state.returnTo = k;
  // From Verden rundt (a record's page over it): the room closes, so the shop or the binder is
  // the only room open, and their way home is her wall.
  if (verdenOpen()) closeVerden(true);
  open();
}

initShop({
  wall: wallAlbums,
  chart: () => topTiles,
  shelves: () => plShelves,
  found: (uri) => state.found[uri],
  topPlace,
  play(it: CrateItem) {
    byUri.set(it.album.uri, { kind: "album", album: albumOnWall(wallAlbums(), it.album) });
    play(it.album.uri, it.from);
  },
  showRecord(it: CrateItem) {
    byUri.set(it.album.uri, { kind: "album", album: albumOnWall(wallAlbums(), it.album) });
    openRecord(it.album.uri);
  },
  togglePause,
  volume: (by) => setStep(by),
  pin: (a, from) => api.pin(a.uri, from),
  hang: hangFromShop,
  grid,
  coverOf,
  setInert(on) { home.inert = on; dock.inert = on; },
  backToWall(uri) {
    const el = (uri ? coverOf(uri) : null) ?? (state.returnTo ? document.querySelector<HTMLElement>(`[data-key="${CSS.escape(state.returnTo)}"]`) : null) ?? firstOnWall();
    el?.focus({ preventScroll: !!uri });
    if (!uri) el?.scrollIntoView({ block: "nearest" });
  },
  openRecord: (uri) => openRecord(uri),
  async moreFrom(a) {
    const r = await api.albumArtist(a.uri);
    return r.artist ? { name: r.artist.name, albums: r.albums } : null;
  },
  cardsChanged() { if (sheet?.kind === "detail") renderSheet(); },
  opened: shopOpened,
}, document.getElementById("vg-shop-host")!);

// ── Verden rundt (verden.ts) ─────────────────────────────────────────
/** Platebutikken or Verden rundt: a room over her wall, where a record's page shows "Ta med hjem". */
function inRoom(): boolean { return shopOpen() || verdenOpen(); }

initVerden({
  wall: wallAlbums,
  showRecord(a) {
    byUri.set(a.uri, { kind: "album", album: albumOnWall(wallAlbums(), a) });
    openRecord(a.uri);
  },
  play(a) {
    byUri.set(a.uri, { kind: "album", album: albumOnWall(wallAlbums(), a) });
    play(a.uri);
  },
  pin: (a, from) => api.pin(a.uri, from),
  hang: hangFromShop,
  togglePause,
  volume: (by) => setStep(by),
  setInert(on) { home.inert = on; dock.inert = on; },
  backToWall() {
    const el = (state.returnTo ? document.querySelector<HTMLElement>(`[data-key="${CSS.escape(state.returnTo)}"]`) : null) ?? firstOnWall();
    el?.focus();
  },
  kloden: {
    on: () => practice.on.includes("kloden"), hearOn: () => practice.on.includes("horlandet"), norgeOn: () => practice.on.includes("norge"), ...herRounds,
    hear(x) {
      byUri.set(x.album.uri, { kind: "album", album: albumOnWall(wallAlbums(), x.album) });
      return play(x.album.uri, { n: 1, title: x.title, uri: x.uri }, false);
    },
    asleep: () => (asleepNow() ? sleepLine() : null),
    found: () => state.found,
    nearest: (d, scope, from) => nearest(d, scope, from, "[data-kl-nav]"),
  },
}, document.getElementById("vg-verden-host")!);

/** The door shows only while the room has countries (no door to an empty room). */
async function refreshVerden(): Promise<void> {
  const ready = await refreshWorld();
  const door = document.querySelector<HTMLElement>("[data-open-verden]");
  if (door && door.hidden === ready) door.hidden = !ready;
}

// ── Synge (synge.ts) ─────────────────────────────────────────────────
/** Her room's ceiling, 0..1. Low until the server has said: her voice is never louder than it should be. */
let ceilingNow = 0.4;
async function readCeiling(): Promise<void> {
  const cfg = await api.speakerConfig();
  if (cfg && cfg.ceiling > 0) ceilingNow = cfg.ceiling / 100;
}
const herLevel = () => ({ level: (state.step / api.VOLUME_STEPS) * ceilingNow, ceiling: ceilingNow });
async function refreshSing(): Promise<void> {
  await refreshSynge();
  if (syngeReady()) await readCeiling();
}
initSynge({
  now: shown,
  words: lyricsFor,
  songKey,
  togglePause,
  playAgain(np) {
    if (!np.uri) return;
    // Words asked for while nothing was on came back empty: ask again now that it plays.
    if (lyr && !lyr.data) lyr = null;
    state.hope = { np: { ...np, state: "playing", elapsed: 0 }, until: Date.now() + 8000 };
    renderDock();
    void api.play(np.uri, state.step, np.track === null ? undefined : { n: np.track, title: np.title, uri: np.song ?? null }).then((ok) => {
      if (!ok) state.hope = null;
      setTimeout(() => void poll(), 700);
    });
  },
  volume: (by) => setStep(by),
  level: herLevel,
  setInert(on) { home.inert = on; dock.inert = on; },
  backToWall() { (dock.querySelector<HTMLElement>("[data-sing]") ?? firstOnWall())?.focus(); },
  changed() { renderDock(); void refreshSing(); },
}, document.getElementById("vg-synge-host")!);

// ── Synthen (synthen.ts) ─────────────────────────────────────────────
async function refreshInstrument(): Promise<void> {
  await refreshSynthen();
  if (synthenOn()) await readCeiling();
}
const synthenDoor = () => document.querySelector<HTMLElement>("[data-open-synthen]")!;
initSynthen({
  now: shown,
  togglePause,
  volume: (by) => setStep(by),
  level: herLevel,
  step: () => ({ at: state.step, of: api.VOLUME_STEPS }),
  setInert(on) { home.inert = on; dock.inert = on; },
  backToWall() { ((state.returnTo ? document.querySelector<HTMLElement>(`[data-key="${CSS.escape(state.returnTo)}"]:not([hidden])`) : null) ?? firstOnWall())?.focus(); },
  changed() { synthenDoor().hidden = !synthenReady(); },
  knock() {
    if (rest !== "awake" || wallCovered()) return;
    const d = synthenDoor();
    d.classList.remove("is-knocked");
    void d.offsetWidth;
    d.classList.add("is-knocked");
  },
}, document.getElementById("vg-synthen-host")!);

// ── Spillrommet (arcade.ts, PROTOTYPE) ───────────────────────────────
initArcade({
  setInert(on) { home.inert = on; dock.inert = on; },
  backToWall() { (document.querySelector<HTMLElement>('[data-door="arcade"]') ?? firstOnWall())?.focus(); },
  async beforePlay() { if (shown().state === "playing") await api.playPause(); },
}, document.getElementById("vg-arcade-host")!);
{
  // Back from a game (`#spill`): the room opens again, on the game she played. Asleep, the wall.
  let back = cameBack();
  watchArcade(() => {
    renderLower();
    arcadeChanged();
    const again = back;
    back = false;
    if (again) void nightKnown.then(() => { if (arcadeReady() && !asleepNow()) openArcade(); });
  });
  padKeys(HER_PAD, () => arcadeOpen());
}

/** A line that says something and goes again, over the wall. `tap`: what the key it names does, for a finger on the line. */
function toastLine(text: string, ms = toastMs(text), tap?: () => void): void {
  document.querySelector(".vg-toast")?.remove();
  const t = document.createElement("div");
  t.className = "vg-toast";
  t.setAttribute("role", "status");
  t.textContent = text;
  if (tap) { t.dataset.tap = ""; t.onclick = () => { t.remove(); tap(); }; }
  vg().append(t);
  setTimeout(() => t.remove(), ms);
}

// ── seasons: told, never asked ───────────────────────────────────────
const SEASON_KEY = "veggen.season-offered";
const SEASON_MS = 20_000;

/**
 * When a season turns and she is not already wearing it, the wall says so once: a small card
 * by the theme button, "Det er jul. Jul-veggen ligger under Tema T". It is a statement and it
 * goes away by itself: no buttons, no focus taken, nothing to answer (the device never asks her
 * a question, PRODUCT.md). The season is in the picker, marked "nå", whenever she wants it;
 * T while the card is up opens the picker on it.
 */
function offerSeason(): void {
  const season = seasonAt(new Date());
  const id = seasonTema(season);
  const stamp = `${new Date().getFullYear()}-${season}`;
  let told: string | null = null;
  try { told = localStorage.getItem(SEASON_KEY); } catch { return; }
  if (told === stamp || tema === id || new URLSearchParams(location.search).has("tema")) return;
  const name = TEMA.find((t) => t.id === id)!.name;
  const line = season === "jul" ? "Det er jul." : `Nå er det ${name.toLocaleLowerCase("nb")}.`;
  const card = document.createElement("div");
  card.className = "vg-season";
  card.dataset.tema = id;
  // Pressing it with the mouse opens the picker too. The keyboard never lands on it.
  card.dataset.openTema = "";
  card.setAttribute("role", "status");
  card.innerHTML = `<span class="vg-season__wall vg-swatch__wall" aria-hidden="true"><i></i><i></i><i></i><b></b></span>
    <span class="vg-season__txt"><b>${esc(line)}</b><small>${esc(name)}-veggen ligger under Tema <kbd>T</kbd></small></span>`;
  vg().append(card);
  try { localStorage.setItem(SEASON_KEY, stamp); } catch { /* told again next time; harmless */ }
  setTimeout(() => endSeason(false), SEASON_MS);
}

/** The card fades out by itself, or goes at once when she opened the picker. */
function endSeason(now: boolean): void {
  const card = document.querySelector<HTMLElement>(".vg-season");
  if (!card) return;
  if (now) { card.remove(); return; }
  card.classList.add("is-leaving");
  setTimeout(() => card.remove(), 900);
}

/**
 * The seasonal themes' own weather: a slow snowfall for jul and vinter, a few leaves for høst.
 * Twenty-odd small elements on long transform-only loops, behind everything she can touch,
 * and nothing at all under reduced motion.
 */
function paintWeather(): void {
  const id = document.documentElement.dataset.tema;
  const kind = id === "jul" || id === "vinter" ? "snow" : id === "host" ? "leaf" : id === "var" ? "petal" : "";
  let layer = document.getElementById("vg-weather");
  if (!kind) { layer?.remove(); ambientLayers(vg()); return; }
  if (layer?.dataset.kind === kind) return;
  layer?.remove();
  layer = document.createElement("div");
  layer.id = "vg-weather";
  layer.className = `vg-weather vg-weather--${kind}`;
  layer.dataset.kind = kind;
  layer.setAttribute("aria-hidden", "true");
  const n = kind === "snow" ? 28 : 12;
  // Fixed, not random: the same quiet pattern every time she opens it.
  layer.innerHTML = Array.from({ length: n }, (_, i) => {
    const x = (i * 37.3) % 100, dur = 26 + ((i * 7) % 19), delay = -((i * 13.7) % dur), size = 0.6 + ((i * 5) % 7) / 6, sway = 2 + (i % 4);
    return `<i style="--x:${x.toFixed(1)}vw;--d:${dur}s;--t:${delay.toFixed(1)}s;--z:${size.toFixed(2)};--w:${sway}vw"></i>`;
  }).join("");
  vg().prepend(layer);
  ambientLayers(vg());
}

// ── the alarm (plan §6, server/alarmRunner.ts) ───────────────────────
// The parent sets the time; she chooses what wakes her, in the clock sheet (K). Ten minutes
// before, the screen wakes and the wall rises from dusk to day (the dawn); at the time, her
// station fades up under the morning scene, where Space snoozes and Enter stops. Something
// already playing gets only the chime over it.
const ALARM_POLL_MS = 5_000;
const LIGHT_LEAD_MS = 10 * 60_000;
const wakeHost = document.getElementById("vg-wake-host")!;
const dawnEl = document.getElementById("vg-dawn")!;
let alarm: api.Alarm | null = null;
/** The date (toDateString) whose morning the alarm lit; applyLight keeps it day. */
let litMorning: string | null = null;
let chimeShown: number | null = null;
let dawnFor: number | null = null;
let dawnAnims: Animation[] = [];
let scenePhase: api.AlarmPhase | null = null;

const sceneOn = () => alarm?.phase === "ringer" || alarm?.phase === "slumrer";
const hm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

async function refreshAlarm(): Promise<void> {
  const a = await api.alarm();
  if (!a) return;
  const shape = (x: api.Alarm | null) => (x ? JSON.stringify([x.enabled, x.time, x.days, x.choice]) : "");
  const changed = shape(a) !== shape(alarm);
  alarm = a;
  paintAlarmChip();
  paintDawn();
  renderScene();
  if (a.chimedAt && a.chimedAt !== chimeShown && Date.now() - a.chimedAt < 3 * 60_000) {
    chimeShown = a.chimedAt;
    toastLine("God morgen!");
  }
  if (changed && sheet?.kind === "clock") renderSheet();
}

// ── her room light (plan §10; server: roomLight.ts) ─────────────────
/**
 * Her own lights. The chip by the clock shows them (the bulb takes their colour, dark when off)
 * and opens the sheet: on/off, lighter/darker, her moods, colours and whites, Plate (the
 * colour lights follow the record's cover) and Fest. Asked with every poll, so a switch on the
 * wall or the HA app shows here within seconds. Lysstyring off: the sheet shows them, locked.
 */
let lightView: api.LightView | null = null;
let lightShape = "";
/** Her room, drawn, on top of the sheet (room.ts): one drawing, moved into the sheet when it opens. */
const room = new Room({ tabStops: true, press: (k, on) => void pressLight({ do: "lamp", k, on }) });
/** The cover Plate last sent; a new one is sent once, when the record changes. */
let plateCover = "";

const COLOURS: [number, number, number][] = [
  [255, 70, 60], [255, 140, 40], [255, 210, 60], [90, 210, 80], [40, 200, 190], [40, 140, 255], [130, 80, 255], [255, 80, 180],
];
const WHITES: { k: number; word: string }[] = [{ k: 2200, word: "Varm" }, { k: 3500, word: "Rolig" }, { k: 5500, word: "Dag" }];

async function refreshLight(): Promise<void> {
  const v = await api.light();
  if (v) paintLight(v);
}
/** Asked with every poll of the music, so a slow answer is not asked again over itself. */
const lightTick = oneAtATime(refreshLight);

function paintLight(v: api.LightView): void {
  lightView = v;
  const chip = document.querySelector<HTMLElement>(".vg-lightchip")!;
  chip.hidden = !v.lights;
  chip.dataset.on = String(v.on);
  chip.style.setProperty("--bulb", v.on ? (v.colour ?? "#ffd27a") : "transparent");
  chip.setAttribute("aria-label", v.on ? `Lyset: ${v.mode === "fest" ? "fest" : v.mode === "plate" ? "følger platen" : `${v.level} prosent`}` : "Lyset: av");
  followRecord();
  if (v.room) room.tell(v.room, !v.control);
  const shape = JSON.stringify(v);
  if (shape === lightShape) return;
  lightShape = shape;
  if (sheet?.kind !== "light") return;
  // With her room in the sheet only the rest is written anew: the drawing's own light fades from one state to the next.
  const at = v.room ? sheetHost.querySelector<HTMLElement>(".vg-lightset--room") : null;
  if (!at) { renderSheet(); return; }
  const [side, below] = lightParts(v);
  keepFocus(at, () => {
    at.querySelector("[data-light-side]")!.innerHTML = side;
    at.querySelector("[data-light-below]")!.innerHTML = below;
  });
}

async function pressLight(p: api.LightPress): Promise<void> {
  const v = await api.lightPress(p);
  if (v) paintLight(v);
}

/** The playing record's cover colour, from the dock's picture (the same sampling as the tint). */
function coverRgb(): [number, number, number] | null {
  const img = dock.querySelector<HTMLImageElement>("img.vg-img");
  const c = img && shown().state !== "idle" ? sample(img) : null;
  const m = c?.match(/^rgb\((\d+) (\d+) (\d+)\)$/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Plate: a new record's colour goes to her lights once, when its picture has loaded. */
function followRecord(): void {
  if (lightView?.mode !== "plate") { plateCover = ""; return; }
  const src = dock.querySelector<HTMLImageElement>("img.vg-img")?.src ?? "";
  if (!src || src === plateCover) return;
  const rgb = coverRgb();
  if (!rgb) return; // not loaded yet: the next poll tries again
  plateCover = src;
  void api.lightPress({ do: "plate", rgb, follow: true });
}

function lightBody(): string {
  const v = lightView;
  if (!v?.lights) return `<div class="vg-lightset"><p class="vg-lightset__note">Lyset er ikke satt opp.</p></div>`;
  const [side, below] = lightParts(v);
  // `data-room`: renderSheet hangs the drawing there.
  return v.room
    ? `<div class="vg-lightset vg-lightset--room"><div class="vg-lightset__room" data-room></div>
        <div class="vg-lightset__side" data-light-side>${side}</div><div class="vg-lightset__below" data-light-below>${below}</div></div>`
    : `<div class="vg-lightset">${side}${below}</div>`;
}

/** The sheet in two parts: what every light does, and the moods and colours. */
function lightParts(v: api.LightView): [string, string] {
  const locked = !v.control || !v.reachable;
  const dis = locked ? " disabled" : "";
  const pips = v.levels.map((l) => `<i class="${v.on && v.level >= l ? "on" : ""}"></i>`).join("");
  const why = !v.reachable ? "Får ikke kontakt med lyset akkurat nå." : !v.control ? "Lyset er låst nå." : "";
  const tile = (attrs: string, swatch: string, word: string, pressed = false) =>
    `<button class="vg-lightset__tile${pressed ? " is-on" : ""}" type="button" data-nav ${attrs} aria-pressed="${pressed}"${dis}>
      <span class="vg-lightset__sw" style="--sw:${swatch}"></span><span>${esc(word)}</span></button>`;
  const moods = v.moods.map((m, i) => tile(`data-key="l:m${i}" data-light-mood="${i}"`, m.swatch, m.label)).join("");
  const colours = v.colourable ? COLOURS.map((c, i) =>
    `<button class="vg-lightset__dot" type="button" data-nav data-key="l:c${i}" data-light-colour="${c.join(",")}" style="--sw:rgb(${c.join(" ")})" aria-label="Farge ${i + 1}"${dis}></button>`).join("") : "";
  const whites = WHITES.map((w) => tile(`data-key="l:w${w.k}" data-light-white="${w.k}"`, `rgb(255 ${Math.round(150 + (w.k - 2000) / 4500 * 95)} ${Math.round(60 + (w.k - 2000) / 4500 * 180)})`, w.word)).join("");
  const special = v.colourable ? [
    tile(`data-key="l:plate" data-light-plate`, "conic-gradient(from 90deg, #ff9a3c, #ff4fa3, #6a8bff, #39d0b5, #ff9a3c)", "Plate", v.mode === "plate"),
    v.fest ? tile(`data-key="l:fest" data-light-do="fest"`, "conic-gradient(#ffb03c, #ff4fa3, #9a5bff, #3c9bff, #3cdcae, #ffd23c, #ffb03c)", "Fest", v.mode === "fest") : "",
  ].join("") : "";
  return [`<header class="vg-lightset__head">
      <span class="vg-lightset__bulb" data-on="${v.on}" style="--bulb:${v.on ? (v.colour ?? "#ffd27a") : "transparent"}">${I.bulb}</span>
      <div><h2 class="vg-sheet__h">Lyset</h2>${why ? `<p class="vg-lightset__note">${why}</p>` : ""}</div>
    </header>
    <div class="vg-lightset__main">
      <button class="vg-lightset__power" type="button" data-nav data-key="l:power" data-light-do="${v.on ? "off" : "on"}" data-sheet-first aria-pressed="${v.on}"${dis}>
        ${I.bulb}<span>${v.on ? "Slå av" : "Slå på"}</span></button>
      <div class="vg-lightset__level" role="group" aria-label="Lysstyrke">
        <button class="vg-lightset__step" type="button" data-nav data-key="l:down" data-light-do="darker" aria-label="Mørkere"${dis}>−</button>
        <span class="vg-lightset__pips" aria-hidden="true">${pips}</span>
        <button class="vg-lightset__step" type="button" data-nav data-key="l:up" data-light-do="brighter" aria-label="Lysere"${dis}>+</button>
      </div>
      ${special}
    </div>`, `${moods ? `<p class="vg-lightset__q">Stemning</p><div class="vg-lightset__row">${moods}</div>` : ""}
    <p class="vg-lightset__q">${colours ? "Farge og hvitt" : "Hvitt"}</p><div class="vg-lightset__row">${colours}${whites}</div>`];
}

function paintAlarmChip(): void {
  const chip = document.querySelector<HTMLElement>(".vg-alarm")!;
  const on = !!alarm?.enabled && alarm.nextRing !== null;
  chip.hidden = !on;
  if (on) chip.querySelector("[data-alarm-when]")!.textContent = alarmWhen(alarm!.nextRing!, new Date());
}

/** The dawn: a dusk veil lifting off the day wall, and a warm light rising from below it. */
function paintDawn(): void {
  const full = alarm?.lightFullAt ?? null;
  if (full !== null) { litMorning = new Date(full).toDateString(); applyLight(); }
  if (alarm?.phase === "lyser" && full !== null) {
    if (dawnFor === full) return;
    dawnFor = full;
    wake();
    dawnEl.hidden = false;
    const at = Math.max(0, Date.now() - (full - LIGHT_LEAD_MS));
    const opts: KeyframeAnimationOptions = { duration: LIGHT_LEAD_MS, fill: "forwards", easing: "cubic-bezier(.45, 0, .55, 1)" };
    dawnAnims = [
      dawnEl.querySelector(".vg-dawn__veil")!.animate([{ opacity: 1 }, { opacity: 0 }], opts),
      dawnEl.querySelector(".vg-dawn__glow")!.animate([{ opacity: 0, transform: "translateY(55%)" }, { opacity: 1, offset: .55, transform: "translateY(20%)" }, { opacity: 0, transform: "translateY(-10%)" }], opts),
    ];
    for (const an of dawnAnims) an.currentTime = at;
    return;
  }
  if (dawnFor !== null && alarm?.phase !== "lyser") endDawn();
}

/** Any key in the dawn, or the dawn over: the wall, in day light, at once. */
function endDawn(): void {
  for (const an of dawnAnims) an.finish();
  dawnAnims = [];
  dawnEl.hidden = true;
  dawnFor = alarm?.lightFullAt ?? dawnFor;
}

function renderScene(): void {
  const phase = sceneOn() ? alarm!.phase : null;
  if (phase === scenePhase) { if (phase) paintSceneLine(); return; }
  const was = scenePhase;
  scenePhase = phase;
  if (!phase) {
    const el = wakeHost.firstElementChild as HTMLElement | null;
    if (el) { el.classList.add("is-leaving"); setTimeout(() => { if (!scenePhase) wakeHost.innerHTML = ""; }, 700); }
    if (!sheet && !state.open && !temaOpen && !spillOpen()) { home.inert = false; dock.inert = false; focus(firstOnWall()); }
    return;
  }
  if (dawnFor !== null && dawnAnims.length) endDawn();
  wake();
  home.inert = true;
  dock.inert = true;
  const ringing = phase === "ringer";
  wakeHost.innerHTML = `<div class="vg-wake${was ? " is-quiet-in" : ""}" data-phase="${phase}" role="dialog" aria-modal="true" aria-label="Vekkerklokka">
    <div class="vg-wake__sky" aria-hidden="true"><i class="vg-wake__sun"></i></div>
    <div class="vg-wake__body">
      <p class="vg-wake__hi">God morgen!</p>
      <p class="vg-wake__time" data-clock-time></p>
      <p class="vg-wake__line" data-wake-line></p>
      <div class="vg-wake__btns">
        ${ringing ? `<button class="vg-wake__btn" type="button" data-alarm-btn="snooze"><span>Slumre</span><small>9 minutter til</small><kbd>Mellomrom</kbd></button>` : ""}
        <button class="vg-wake__btn vg-wake__btn--stop" type="button" data-alarm-btn="stop" data-wake-first><span>${ringing ? "Stopp" : "Jeg er våken"}</span><small>${ringing ? "for i dag" : "slå av slumringen"}</small><kbd>Enter</kbd></button>
      </div>
    </div>
  </div>`;
  paintClock();
  paintSceneLine();
  wakeHost.querySelector<HTMLElement>("[data-wake-first]")?.focus();
}

/** Under the time: what plays, or when a snooze is over. */
function paintSceneLine(): void {
  const el = wakeHost.querySelector<HTMLElement>("[data-wake-line]");
  if (!el || !alarm) return;
  const np = shown();
  el.innerHTML = alarm.phase === "slumrer" && alarm.nextRing
    ? `Ringer igjen ${esc(hm(alarm.nextRing))}`
    : np.state !== "idle" && np.title ? `${I.eq}<span>${esc(np.title)}</span>` : "";
}

async function pressAlarm(button: "snooze" | "stop"): Promise<void> {
  if (!sceneOn() && !(button === "stop" && alarm?.phase === "lyser")) return;
  if (alarm) alarm = { ...alarm, phase: button === "snooze" ? "slumrer" : "venter", nextRing: button === "snooze" ? Date.now() + 9 * 60_000 : alarm.nextRing };
  if (button === "stop") endDawn();
  renderScene();
  await api.alarmPress(button);
  await refreshAlarm();
}

/** The alarm's keys come before everything else on the wall. true: the key was the alarm's. */
function alarmKey(e: KeyboardEvent): boolean {
  if (sceneOn()) {
    if (VOL_UP.has(e.key)) { e.preventDefault(); setStep(1); return true; }
    if (VOL_DOWN.has(e.key)) { e.preventDefault(); setStep(-1); return true; }
    e.preventDefault();
    if (e.key === " " && alarm!.phase === "ringer") void pressAlarm("snooze");
    else if (e.key === "Enter") void pressAlarm("stop");
    return true;
  }
  if (alarm?.phase === "lyser" && dawnAnims.length) {
    e.preventDefault();
    if (e.key === "Enter") void pressAlarm("stop"); else endDawn();
    return true;
  }
  return false;
}

/** Her choice, saved at once; the sheet redraws under her focus. */
function chooseWake(patch: { wake?: api.AlarmWake; source?: string | null }): void {
  if (!alarm) return;
  alarm = { ...alarm, choice: { ...alarm.choice, ...patch } };
  if (sheet?.kind === "clock") renderSheet();
  void api.alarmChoice(patch);
}

/** The clock sheet's Vekkerklokka: the parent's time, her three ways to wake, and what to wake to. */
function wakeBlock(): string {
  if (!alarm) return "";
  if (!alarm.enabled) return `<section class="vg-wakeset vg-wakeset--off">${I.bell}<p>Vekkerklokka er av.</p></section>`;
  const c = alarm.choice;
  const opt = (w: api.AlarmWake, label: string, icon: string) =>
    `<button class="vg-wakeset__opt" type="button" role="radio" aria-checked="${c.wake === w}" data-nav data-key="w:${w}" data-wake="${w}">
      <span class="vg-wakeset__ico">${icon}</span><span>${label}</span></button>`;
  const src = (uri: string, title: string, pic: string, round = false) =>
    `<button class="vg-wakeset__src${round ? " is-round" : ""}" type="button" role="radio" aria-checked="${(c.source ?? "") === uri}" data-nav data-key="ws:${esc(uri)}" data-wake-src="${esc(uri)}">
      <span class="vg-wakeset__art">${pic}</span><span class="vg-wakeset__name">${esc(title)}</span></button>`;
  // Her stations, the records Mine sanger come from and the last six she played: not the whole wall.
  const sources = [
    src("", "Klokkespill", `<span class="vg-wakeset__hello">${I.bell}</span>`, true),
    ...wakeSources(state.shelves.radio, wallAlbums(), historyItems, c.source).map((s) => src(s.uri, s.title, art(s.cover, s.title, s.round ? "round" : "small"), s.round)),
  ].join("");
  return `<section class="vg-wakeset" aria-labelledby="vg-wakeset-h">
    <h3 class="vg-wakeset__h" id="vg-wakeset-h">${I.bell}<span>Vekkerklokka</span><b>${esc(alarm.time)}</b><small>${esc(ALARM_DAYS_WORDS[alarm.days] ?? alarm.days)}</small></h3>
    <div class="vg-wakeset__row">
      <p class="vg-wakeset__q" id="vg-wake-q">Du våkner av</p>
      <div class="vg-wakeset__opts" role="radiogroup" aria-labelledby="vg-wake-q">
        ${opt("lyd", "Lyd", I.loud)}${opt("lys", "Lys", I.sun)}${opt("begge", "Begge", `${I.sun}${I.loud}`)}
      </div>
    </div>
    ${c.wake === "lys" ? `<p class="vg-wakeset__note">Veggen lyser opp sakte, ti minutter før.</p>` : `<div class="vg-wakeset__row vg-wakeset__row--src">
      <p class="vg-wakeset__q" id="vg-wake-src">Våkne til</p>
      <div class="vg-wakeset__srcs" role="radiogroup" aria-labelledby="vg-wake-src">${sources}</div>
    </div>`}
  </section>`;
}

// ── the way back ─────────────────────────────────────────────────────
// One button at the top left of every view, "Veggen Esc" (the owner's wish, 2026-12-24). It is
// Esc: pressed, it sends the key, so it can never lead anywhere the key does not. Its words say
// where that is (logic.ts, wayBack). Drawn from what is up, not told by each view, so a new view
// cannot forget it.
const wayBtn = document.getElementById("vg-way") as HTMLButtonElement;
function wayState(): WayState {
  return {
    none: sceneOn() || giftUp() || vg().hasAttribute("data-asleep"),
    first: guideOpen() || packOpen(), chat: chat.isOpen(), spill: spillAt(), within: spillWay(), arcade: arcadeOpen(),
    sheet: !sheet ? null : (sheet.kind === "shelf" && sheet.uri && byUri.has(sheet.uri)) || (sheet.kind === "song" && sheet.back?.kind === "detail") ? "named"
      : sheet.kind === "song" && sheet.back && shown().state !== "idle" ? "now" : sheet.kind === "list" && sheet.song ? "song" : "page",
    shop: shopPlace(), verden: verdenPlace(), synge: syngeWay(), synthen: synthenOpen(),
    search: !state.open ? null : state.artistView && !state.artistView.from ? "artist" : "search",
    tema: temaOpen, resting: rest !== "awake",
  };
}
let wayShape = "";
function paintWay(): void {
  const w = wayBack(wayState());
  const shape = w ? `${w.to}|${w.faint}` : "";
  if (shape === wayShape) return;
  wayShape = shape;
  wayBtn.hidden = !w;
  vg().toggleAttribute("data-way", !!w);
  if (!w) return;
  wayBtn.querySelector("[data-way-to]")!.textContent = w.to;
  wayBtn.setAttribute("aria-label", `Tilbake: ${w.to}`);
  wayBtn.toggleAttribute("data-faint", w.faint);
}
// Whatever opens or closes a view is a key, a press, or the wall's own clock (checkRest).
let waySoon = 0;
const paintWaySoon = () => { cancelAnimationFrame(waySoon); waySoon = requestAnimationFrame(paintWay); };
for (const ev of ["keydown", "keyup", "click", "focusin"]) addEventListener(ev, paintWaySoon, true);
setInterval(paintWay, 500);
// It never takes the focus from what she stood on.
wayBtn.addEventListener("pointerdown", (e) => e.preventDefault());
wayBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  // A press on a resting wall has woken it already, and then there is nowhere to go back to.
  if (!wayBack(wayState())) return;
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
});

// ── light ────────────────────────────────────────────────────────────
function applyLight(): void {
  const d = new Date();
  const pinned = new URLSearchParams(location.search).has("lys");
  // A morning the alarm lit stays day, even before 07:00 when the clock alone would say dusk.
  const lit = !pinned && litMorning === d.toDateString() && d.getHours() < 12;
  document.documentElement.dataset.lys = lit ? "dag" : lightFor(location.search, d);
}

// ── bedtime ──────────────────────────────────────────────────────────
/** A round may end after bedtime, but a drawing or a puzzle has no end: this many minutes, then it closes too. */
const ROUND_MIN = 15;
let noticed = false;
/** What is open closes, music apart. She was told five minutes before. */
function putToBed(): void {
  const inRound = ["play", "week", "step"].includes(spillAt() ?? "") && (night.slept ?? 0) < ROUND_MIN;
  const open = [[chat.isOpen(), () => chat.close()], [verdenOpen(), () => closeVerden()], [syngeOpen(), () => closeSynge()], [synthenOpen(), () => closeSynthen()],
    [arcadeOpen(), () => closeArcade()], [spillOpen() && !inRound, () => closeGames()]] as [boolean, () => void][];
  const shut = open.filter(([is]) => is);
  for (const [, close] of shut) close();
  if (shut.length) toastLine(sleepLine());
}
async function heedNight(): Promise<void> {
  const got = await askNight();
  if (!got) return;
  night = got;
  paintGamesDoor();
  if (doorAsleep !== null && doorAsleep !== asleepNow()) renderLower();
  if (got.soon === null) noticed = false;
  else if (!noticed && (chat.isOpen() || verdenOpen() || syngeOpen() || synthenOpen() || arcadeOpen() || spillOpen())) { noticed = true; toastLine(soonLine(got.soon)); }
  if (got.asleep) putToBed();
}
const nightKnown = heedNight();
setInterval(() => void heedNight(), NIGHT_EVERY_MS);
// A round that ends is not followed by another.
setInterval(() => { if (night.asleep && spillOpen()) putToBed(); }, 1000);

// ── boot ─────────────────────────────────────────────────────────────
applyLight();
setInterval(applyLight, 60_000);
try { klokke = klokkeFor(localStorage.getItem(KLOKKE_KEY), location.search); } catch { klokke = klokkeFor(null, location.search); }
applyKlokke(klokke);
setInterval(paintClock, 1000);
setTimeout(offerSeason, 4000);

let savedTema: string | null = null;
try { savedTema = localStorage.getItem(TEMA_KEY); } catch { /* a private window: no pick of hers to keep */ }
tema = temaFor(savedTema, location.search);
applyTema(tema);
// The parent's theme from /admin arrives a moment later; it only matters if she has not picked one.
void api.parentTema().then((p) => {
  const next = temaFor(savedTema, location.search, p);
  if (next !== tema && !temaOpen) { tema = next; applyTema(tema); }
});
setInterval(checkRest, 1000);
// Synge and Synthen close by themselves when she has stopped singing or playing (checkRest).
keepAwake(() => syngeOpen() || synthenOpen());
startSilk({
  canvas: document.getElementById("vg-silk") as HTMLCanvasElement,
  origin: ringOrigin,
  stage: () => (rest === "lytt" ? "lytt" : "wall"),
  wallLine: () => {
    const r = grid.getBoundingClientRect();
    const top = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight * 0.75);
    return bottom > top ? (top + bottom) / 2 : innerHeight * 0.4;
  },
  palette: vg(),
  covered: wallCovered,
});

void (async () => {
  // Served only to her profile (server/home.ts); a stale tab on another profile goes home.
  const p = await api.profile();
  if (p && !(p.gate === "open-with-review" && p.text && p.search)) { location.replace("/"); return; }
  const title = wallTitle(p?.label);
  document.getElementById("vg-title")!.textContent = title;
  document.title = title;

  // The first load may fail or throw; the pollers below are still set going, and they heal it.
  try {
    try {
      const saved = Number(localStorage.getItem(STEP_KEY));
      if (Number.isInteger(saved) && saved >= 0 && saved <= api.VOLUME_STEPS && localStorage.getItem(STEP_KEY) !== null) state.step = saved;
      else throw new Error("unset");
    } catch {
      const cfg = await api.speakerConfig();
      if (cfg && cfg.ceiling > 0) state.step = Math.max(1, Math.round((cfg.start / cfg.ceiling) * api.VOLUME_STEPS));
    }

    const [w, s, f, t10] = await Promise.all([api.wall(), api.shelves(), api.found(), api.top10()]);
    if (f) state.found = f;
    if (t10) state.top10 = t10;
    // null (unreachable) is not an empty wall: no "Veggen er tom" for a server that is restarting.
    state.wall = w;
    if (!w) setTimeout(() => void refreshWall(), 3000);
    if (s) state.shelves = s; else setTimeout(() => void refreshShelves(), 3000);
    renderWall();
    renderLower();
    await poll();
    focus(firstOnWall());
    tint();
  } catch (e) {
    console.warn(`[veggen] first load: ${(e as Error).message}`);
  }

  const pollTick = oneAtATime(poll);
  setInterval(() => { if (!document.hidden) void pollTick(); }, 2500);
  setInterval(() => { if (!document.hidden) tick(); }, 1000);
  setInterval(() => { if (!document.hidden) { void refreshWall(); void refreshFound(); void refreshTop10(); } }, 60_000);
  void refreshCards();
  setInterval(() => { if (!document.hidden && !shopOpen()) void refreshCards(); }, 15 * 60_000);
  // Her first visit to the shop, and the starter pack while her wall is nearly empty (forste.ts).
  void initFirst({ wall: wallAlbums, setInert(on) { home.inert = on; dock.inert = on; }, changed: () => renderWall() });
  setInterval(() => { if (!document.hidden && !shopOpen()) void refreshFirst(); }, 5 * 60_000);
  // The kiosk as a present: a wrapped box over her wall, the first time it is switched on (gave.ts).
  void initGift({
    name: () => childName(p?.label),
    setInert(on) { home.inert = on; dock.inert = on; },
    done: () => { herInput(); focus(firstOnWall()); },
    enterShop: () => goShop(() => backToShop()),
  });
  void refreshHistory();
  setInterval(() => { if (!document.hidden) void refreshHistory(); }, 60_000);
  void refreshOwn();
  setInterval(() => { if (!document.hidden && sheet?.kind !== "shelf") void refreshOwn(); }, 60_000);
  void refreshLists();
  setInterval(() => { if (!document.hidden && sheet?.kind !== "list" && sheet?.kind !== "song") void refreshLists(); }, 60_000);
  setInterval(() => { if (!document.hidden) void refreshShelves(); }, 5 * 60_000);
  // Often, though the list changes rarely: asking is also what lets her play it after a restart.
  void refreshChart();
  setInterval(() => { if (!document.hidden) void refreshChart(); }, 10 * 60_000);
  void refreshPlaylists();
  setInterval(() => { if (!document.hidden) void refreshPlaylists(); }, 10 * 60_000);
  void refreshVerden();
  setInterval(() => { if (!document.hidden) void refreshVerden(); }, 10 * 60_000);
  void refreshSing();
  setInterval(() => { if (!document.hidden) { void refreshSing(); void refreshStars(); } }, 5 * 60_000);
  void refreshInstrument();
  setInterval(() => { if (!document.hidden) void refreshInstrument(); }, 5 * 60_000);
  void refreshPlan();
  void refreshStars();
  void refreshAlarm();
  const alarmTick = oneAtATime(refreshAlarm);
  setInterval(() => void alarmTick(), ALARM_POLL_MS);
  // Her light is asked with every poll of the music (poll → refreshLight), every 2.5 s.
  void refreshSleep();
  const sleepTick = oneAtATime(refreshSleep);
  setInterval(() => void sleepTick(), ALARM_POLL_MS);
  setInterval(() => { if (!document.hidden) void refreshPlan(); }, 15 * 60_000);
  setInterval(() => { if (!document.hidden) { paintToday(); if (sheet?.kind === "day" && sheet.view === "dag") renderSheet(); } }, 30_000);

  // Review hooks for the parent and for screenshots: ?q= opens search with a query.
  const q = new URLSearchParams(location.search).get("q");
  if (q !== null) { state.q = q; openPalette(); queueSearch(); }
  // ?vis=butikk or ?vis=samlekort opens the shop or the binder, for screenshots.
  const vis = new URLSearchParams(location.search).get("vis");
  if (vis === "butikk") setTimeout(() => openShop(), 600);
  if (vis === "samlekort") setTimeout(() => openCards(), 600);
  if (vis === "verden") void refreshVerden().then(() => openVerden());
  if (vis === "synthen") void refreshInstrument().then(() => openSynthen());
})();
