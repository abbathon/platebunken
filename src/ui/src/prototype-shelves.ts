// PROTOTYPE — throwaway. Branch prototype/shelves; never merge into main.
//
// Question: how should ONE home screen for the older child (7, reads) hold her music (her pinned
// wall + free Qobuz search with explicit items hidden), NRK live radio, NRK podcasts/hørespill
// and audiobooks with a resume position — text and search allowed, but the device never asks
// her a question (no quizzes, prompts, "are you sure?", streaks)?
//
//   ?variant=A  Hyller   — horizontal shelves stacked vertically, search field always on top
//   ?variant=B  Rom      — four big icon tabs, each a full-screen grid; search only in Musikk
//   ?variant=C  Én vegg  — one mixed wall, kind told by shape; search in a drawer
//
// Everything is fake and in memory: procedural covers, a fake catalogue standing in for Qobuz,
// a fake clock. Nothing talks to a server, Music Assistant, NRK or a speaker, and no audio
// plays. Nothing persists — reload and it is all back to the start.
//
// Prototype keys (NOT the product's): ← / → cycle variants unless a text field has focus,
// `d` toggles the state panel. `?theme=` works as in the main page.
import { applyTheme, themeFromUrl } from "./theme";
import { coverSvg } from "./cover";
import type { Album } from "./store";

// ── fake data ──────────────────────────────────────────────────────
type Kind = "album" | "radio" | "pod" | "book";
type Item = {
  id: string;
  kind: Kind;
  title: string;
  /** artist, author, channel owner… whatever goes on the second line */
  sub: string;
  hue: number;
  mark: number;
  /** albums only. null = Qobuz did not say — treated as explicit, because absent is never clean */
  explicit?: boolean | null;
  /** radio only: what is on air right now */
  onAir?: string;
  /** pod only: newest episode */
  episode?: string;
  /** book only: seconds listened / total */
  pos?: number;
  len?: number;
};

const album = (i: number, artist: string, title: string, explicit: boolean | null = false): Item =>
  ({ id: `q${i}`, kind: "album", title, sub: artist, hue: (i * 47 + 18) % 360, mark: i, explicit });

/** Stands in for Qobuz: everything she *could* find. Fictional artists, no real covers. */
const CATALOGUE: Item[] = [
  album(0, "Fjellbekk", "Steinras"), album(1, "Nattravn", "Vinger av tjære"),
  album(2, "Sølvrev", "Spor i snøen"), album(3, "Lyngheia", "Sommerfugl"),
  album(4, "Måkeskrik", "Brygga"), album(5, "Bølgebass", "Undervann"),
  album(6, "Stormkast", "Kuling", true), album(7, "Isbre", "Kald front"),
  album(8, "Torden & Tind", "Høyfjell"), album(9, "Kometklubben", "Rakettsommer"),
  album(10, "Kometklubben", "Rakettsommer (Uncut)", true), album(11, "Blåbærjentene", "Sankthans"),
  album(12, "Snøfnugg", "Vinterlyd"), album(13, "Nordlys Orkester", "Fargene i himmelen"),
  album(14, "Grusvei", "Sinte sanger", true), album(15, "Blekksprut", "Åtte armer"),
  album(16, "Sommerfugl & Sjøstjerne", "Strandliv"), album(17, "Raketten", "Til månen og tilbake"),
  album(18, "Grusvei", "Rolige sanger"), album(19, "Ukjent Band", "Uten merking", null),
  album(20, "Dansegulvet", "Disko i stua"), album(21, "Dansegulvet", "Disko etter midnatt", true),
  album(22, "Vindkast", "Drager over jordet"), album(23, "Kattepusen", "Mjau-mix"),
];

const RADIO: Item[] = [
  { id: "r-p1", kind: "radio", title: "NRK P1", sub: "Direkte", hue: 210, mark: 0, onAir: "Morgensending" },
  { id: "r-p3", kind: "radio", title: "NRK P3", sub: "Direkte", hue: 330, mark: 0, onAir: "Musikk hele dagen" },
  { id: "r-mp3", kind: "radio", title: "NRK mP3", sub: "Direkte", hue: 280, mark: 0, onAir: "Lista" },
  { id: "r-super", kind: "radio", title: "NRK Super", sub: "Direkte", hue: 45, mark: 0, onAir: "Barnetimen" },
  { id: "r-klassisk", kind: "radio", title: "NRK Klassisk", sub: "Direkte", hue: 160, mark: 0, onAir: "Morgenmusikk" },
];

const PODS: Item[] = [
  { id: "p-sn", kind: "pod", title: "Supernytt forklarer", sub: "NRK Super", hue: 20, mark: 1, episode: "Hvorfor blir det mørkt om vinteren?" },
  { id: "p-mane", kind: "pod", title: "Månetyven", sub: "Hørespill", hue: 240, mark: 2, episode: "Del 3: Over taket" },
  { id: "p-ugla", kind: "pod", title: "Romskipet Ugla", sub: "Hørespill", hue: 190, mark: 3, episode: "Del 7: Stjernestøv" },
  { id: "p-dyr", kind: "pod", title: "Dyrenes hemmeligheter", sub: "Podkast", hue: 100, mark: 4, episode: "Blekkspruten" },
  { id: "p-skog", kind: "pod", title: "Skogen om natta", sub: "Hørespill", hue: 130, mark: 5, episode: "Del 1: Lyden" },
];

const H = 3600;
const BOOKS: Item[] = [
  { id: "b-drage", kind: "book", title: "Dragen under broa", sub: "Kari Fjordheim", hue: 12, mark: 0, pos: 1 * H + 12 * 60 + 30, len: 2 * H + 50 * 60 },
  { id: "b-fyr", kind: "book", title: "Mysteriet på Fyrøya", sub: "Ola Strand", hue: 200, mark: 0, pos: 18 * 60, len: 3 * H + 5 * 60 },
  { id: "b-ida", kind: "book", title: "Ida og isbjørnen", sub: "Siri Nordvik", hue: 190, mark: 0, pos: 0, len: 1 * H + 40 * 60 },
  { id: "b-klubb", kind: "book", title: "Den hemmelige klubben", sub: "Per Lien", hue: 290, mark: 0, pos: 0, len: 4 * H + 10 * 60 },
  { id: "b-tog", kind: "book", title: "Nattoget til nord", sub: "Mona Berg", hue: 60, mark: 0, pos: 2 * H + 1 * 60, len: 2 * H + 20 * 60 },
];

const ALL: Item[] = [...CATALOGUE, ...RADIO, ...PODS, ...BOOKS];
const byId = new Map(ALL.map((x) => [x.id, x]));

/** The parent chose the stations and podcasts; she pins the music. */
const INITIAL_PINNED = ["q0", "q3", "q9", "q11", "q13", "q17", "q23"];

// ── state ──────────────────────────────────────────────────────────
type Variant = "A" | "B" | "C";
const VARIANTS: { key: Variant; name: string }[] = [
  { key: "A", name: "A · Hyller" }, { key: "B", name: "B · Rom" }, { key: "C", name: "C · Én vegg" },
];
type Tab = "musikk" | "radio" | "lyd" | "boker";
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: "musikk", label: "Musikk", icon: "music" },
  { key: "radio", label: "Radio", icon: "radio" },
  { key: "lyd", label: "Lyd", icon: "headphones" },
  { key: "boker", label: "Bøker", icon: "book" },
];

const params = new URLSearchParams(location.search);
const state = {
  variant: (VARIANTS.some((v) => v.key === params.get("variant")) ? params.get("variant") : "A") as Variant,
  tab: "musikk" as Tab,
  /** A: the shelf last touched */
  shelf: "mine",
  drawer: false,
  query: "",
  pinned: [...INITIAL_PINNED],
  playing: null as null | { id: string; paused: boolean; t: number },
  lastAction: "—",
  debug: params.get("debug") === "1",
};

// ── search: the fake Qobuz, with the gate in front of it ───────────
type Hidden = { item: Item; reason: "explicit" | "ukjent" };
function search(q: string): { shown: Item[]; hidden: Hidden[] } {
  const n = q.trim().toLocaleLowerCase("nb");
  if (!n) return { shown: [], hidden: [] };
  const hits = CATALOGUE.filter((a) => `${a.sub} ${a.title}`.toLocaleLowerCase("nb").includes(n));
  const shown: Item[] = [];
  const hidden: Hidden[] = [];
  for (const a of hits) {
    if (a.explicit === false) shown.push(a);
    else hidden.push({ item: a, reason: a.explicit === null ? "ukjent" : "explicit" });
  }
  return { shown, hidden };
}

// ── helpers ────────────────────────────────────────────────────────
const app = document.getElementById("app")!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const hms = (s: number) => {
  const h = Math.floor(s / H), m = Math.floor((s % H) / 60), ss = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}` : `${m}:${String(ss).padStart(2, "0")}`;
};
const left = (b: Item) => {
  const s = (b.len ?? 0) - (b.pos ?? 0);
  const h = Math.floor(s / H), m = Math.round((s % H) / 60);
  return h ? `${h} t ${m} min igjen` : `${m} min igjen`;
};

const ICON: Record<string, string> = {
  search: `<svg viewBox="0 0 24 24"><path d="M10 3a7 7 0 0 1 5.6 11.2l5.1 5.1-1.4 1.4-5.1-5.1A7 7 0 1 1 10 3Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/></svg>`,
  music: `<svg viewBox="0 0 24 24"><path d="M9 4v11.3A3.5 3.5 0 1 0 11 18V8h8V4H9Zm8 2h-6V6h6Z"/></svg>`,
  radio: `<svg viewBox="0 0 24 24"><path d="M12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM7.8 7.8l1.4 1.4a4 4 0 0 0 0 5.6l-1.4 1.4a6 6 0 0 1 0-8.4Zm8.4 0a6 6 0 0 1 0 8.4l-1.4-1.4a4 4 0 0 0 0-5.6ZM5 5l1.4 1.4a8 8 0 0 0 0 11.2L5 19a10 10 0 0 1 0-14Zm14 0a10 10 0 0 1 0 14l-1.4-1.4a8 8 0 0 0 0-11.2Z"/></svg>`,
  headphones: `<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0-9 9v7a2 2 0 0 0 2 2h3v-8H5v-1a7 7 0 0 1 14 0v1h-3v8h3a2 2 0 0 0 2-2v-7a9 9 0 0 0-9-9Z"/></svg>`,
  book: `<svg viewBox="0 0 24 24"><path d="M5 3h11a3 3 0 0 1 3 3v15H7a2 2 0 0 1-2-2V3Zm2 14v2h10v-2H7Zm0-2h10V6a1 1 0 0 0-1-1H7v10Z"/></svg>`,
  pin: `<svg viewBox="0 0 24 24"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>`,
  pinned: `<svg viewBox="0 0 24 24"><path d="m9.5 16.6-4.6-4.6-1.4 1.4 6 6 11-11-1.4-1.4z"/></svg>`,
  play: `<svg viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 0 0 1.53.85l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5Z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>`,
  close: `<svg viewBox="0 0 24 24"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"/></svg>`,
};

// ── placeholder art. Shape says the kind before any text does. ─────
const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;

function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(" ")) {
    if ((line + " " + w).trim().length > max && line) { out.push(line); line = w; }
    else line = (line + " " + w).trim();
  }
  if (line) out.push(line);
  return out.slice(0, 3);
}

function artSvg(it: Item): string {
  switch (it.kind) {
    case "album":
      return coverSvg({ id: it.id, uri: it.id, artist: it.sub, title: it.title, year: null, explicit: false,
        cover: null, hue: it.hue, mark: it.mark, tracks: [] } satisfies Album);
    case "radio": {
      const words = it.title.replace("NRK ", "");
      return `<svg viewBox="0 0 100 100" role="img" aria-label="${esc(it.title)}">
        <defs><radialGradient id="g-${it.id}" cx="35%" cy="30%"><stop offset="0" stop-color="${hsl(it.hue, 75, 52)}"/><stop offset="1" stop-color="${hsl(it.hue, 60, 22)}"/></radialGradient></defs>
        <circle cx="50" cy="50" r="50" fill="url(#g-${it.id})"/>
        <circle cx="50" cy="50" r="36" fill="none" stroke="${hsl(it.hue, 70, 75)}" stroke-opacity="0.25" stroke-width="2"/>
        <text x="50" y="40" text-anchor="middle" fill="${hsl(it.hue, 40, 92)}" font-family="Archivo, sans-serif" font-size="10" font-weight="600" letter-spacing="2">NRK</text>
        <text x="50" y="64" text-anchor="middle" fill="#fff" font-family="Archivo, sans-serif" font-size="${words.length > 4 ? 15 : 24}" font-weight="800">${esc(words)}</text>
      </svg>`;
    }
    case "pod": {
      const lines = wrap(it.title, 12);
      return `<svg viewBox="0 0 100 100" role="img" aria-label="${esc(it.title)}">
        <rect width="100" height="100" fill="${hsl(it.hue, 45, 18)}"/>
        ${[0, 1, 2].map((k) => `<path d="M-5 ${72 + k * 9} Q20 ${60 + k * 9} 50 ${72 + k * 9} T105 ${72 + k * 9}" fill="none" stroke="${hsl(it.hue, 70, 55 - k * 10)}" stroke-width="4"/>`).join("")}
        <text x="10" y="18" fill="${hsl(it.hue, 50, 75)}" font-family="Archivo, sans-serif" font-size="8" font-weight="600" letter-spacing="1">${esc(it.sub.toUpperCase())}</text>
        ${lines.map((l, k) => `<text x="10" y="${36 + k * 13}" fill="#fff" font-family="Archivo, sans-serif" font-size="12" font-weight="800">${esc(l)}</text>`).join("")}
      </svg>`;
    }
    case "book": {
      const lines = wrap(it.title, 11);
      return `<svg viewBox="0 0 100 150" preserveAspectRatio="none" role="img" aria-label="${esc(it.title)}">
        <rect width="100" height="150" fill="${hsl(it.hue, 50, 30)}"/>
        <rect width="7" height="150" fill="${hsl(it.hue, 50, 18)}"/>
        <circle cx="70" cy="104" r="24" fill="${hsl((it.hue + 40) % 360, 70, 62)}" opacity="0.8"/>
        ${lines.map((l, k) => `<text x="15" y="${28 + k * 15}" fill="#fff" font-family="Archivo, sans-serif" font-size="13" font-weight="800">${esc(l)}</text>`).join("")}
        <text x="15" y="140" fill="${hsl(it.hue, 40, 85)}" font-family="Archivo, sans-serif" font-size="8">${esc(it.sub)}</text>
      </svg>`;
    }
  }
}

function ringSvg(frac: number): string {
  const r = 18, c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 46 46" aria-hidden="true">
    <circle class="ring__bg" cx="23" cy="23" r="${r}"/>
    <circle class="ring__fg" data-ring cx="23" cy="23" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - frac)}"/>
  </svg>`;
}

type TileOpts = { pin?: boolean; ring?: boolean; caption?: boolean };
function tile(it: Item, o: TileOpts = {}): string {
  const playing = state.playing?.id === it.id;
  const frac = it.kind === "book" ? (it.pos ?? 0) / (it.len ?? 1) : 0;
  const isPinned = state.pinned.includes(it.id);
  let cap = "";
  if (o.caption !== false) {
    const sub =
      it.kind === "radio" ? `Nå: ${it.onAir}` :
      it.kind === "pod" ? `Ny: ${it.episode}` :
      it.kind === "book" ? (it.pos ? left(it) : `${Math.round((it.len ?? 0) / 60)} min`) :
      it.sub;
    cap = `<div class="tile__cap">${esc(it.title)}<small>${esc(sub)}</small></div>`;
  }
  return `<div class="tile tile--${it.kind}" data-id="${it.id}" ${playing ? 'data-playing="1"' : ""}>
    <button class="tile__hit" type="button" data-act="play" data-id="${it.id}" aria-label="${esc(it.title)}">
      <div class="art art--${it.kind}">${artSvg(it)}</div>
      ${it.kind === "radio" ? `<span class="live"><i></i>DIREKTE</span>` : ""}
      ${it.kind === "book" && o.ring && frac > 0 ? ringSvg(frac) : ""}
    </button>
    ${it.kind === "book" && !o.ring && frac > 0 ? `<div class="resume"><span data-bar style="width:${(frac * 100).toFixed(1)}%"></span></div>` : ""}
    ${playing ? `<div class="tile__now"></div>` : ""}
    ${cap}
    ${o.pin ? `<button class="pin" type="button" data-act="pin" data-id="${it.id}" ${isPinned ? 'data-on="1"' : ""}>${isPinned ? ICON.pinned + "På veggen" : ICON.pin + "Fest på veggen"}</button>` : ""}
  </div>`;
}

function searchField(id: string, placeholder: string): string {
  return `<label class="search">${ICON.search}
    <input id="${id}" type="text" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="${esc(placeholder)}" value="${esc(state.query)}" data-act="query"/>
    ${state.query ? `<button class="search__clear" type="button" data-act="clear" aria-label="Tøm">×</button>` : ""}
  </label>`;
}

function npStrip(): string {
  const p = state.playing;
  if (!p) return `<div class="np-strip np-strip--idle" id="np">Ingenting spiller</div>`;
  const it = byId.get(p.id)!;
  let sub = it.sub;
  let bar = "";
  if (it.kind === "radio") sub = `Direkte · ${it.onAir}`;
  if (it.kind === "pod") sub = it.episode ?? "";
  if (it.kind === "book") {
    sub = `${hms(it.pos ?? 0)} av ${hms(it.len ?? 0)}`;
    bar = `<div class="np-strip__bar"><span style="width:${(((it.pos ?? 0) / (it.len ?? 1)) * 100).toFixed(2)}%"></span></div>`;
  }
  if (it.kind === "album") sub = `${it.sub} · spor ${1 + Math.floor(p.t / 180)}`;
  return `<div class="np-strip" id="np">
    <div class="np-strip__art"><div class="art art--${it.kind}">${artSvg(it)}</div></div>
    <div class="np-strip__txt"><b>${esc(it.title)}</b><small>${esc(sub)}</small>${bar}</div>
    <button class="pbtn pbtn--round" type="button" data-act="toggle" aria-label="${p.paused ? "Spill" : "Pause"}">${p.paused ? ICON.play : ICON.pause}</button>
  </div>`;
}

const pinnedItems = () => state.pinned.map((id) => byId.get(id)!).filter(Boolean);
const booksInProgress = () => BOOKS.filter((b) => (b.pos ?? 0) > 0);
const booksNew = () => BOOKS.filter((b) => !b.pos);

// ── A · Hyller ─────────────────────────────────────────────────────
function shelf(key: string, title: string, hint: string, items: Item[], o: TileOpts = {}, empty = ""): string {
  return `<section class="shelf" data-shelf="${key}" ${state.shelf === key ? 'data-active="1"' : ""}>
    <h2 class="shelf__h">${esc(title)}${hint ? `<small>${esc(hint)}</small>` : ""}</h2>
    ${items.length
      ? `<div class="shelf__row" data-scroll="${key}">${items.map((it) => tile(it, o)).join("")}</div>`
      : `<div class="shelf__empty">${esc(empty)}</div>`}
  </section>`;
}

function renderA(): string {
  const r = search(state.query);
  const searching = state.query.trim() !== "";
  return `<div class="ps psA">
    <header class="ps__top">
      <span class="ps__mark">Platebunken</span>
      <div style="flex:1;max-width:640px">${searchField("q", "Søk etter musikk …")}</div>
      <span class="ps__spacer"></span>
      ${npStrip()}
    </header>
    <div class="psA__body" data-scroll="bodyA">
      ${searching ? shelf("sok", `Søk: «${state.query.trim()}»`, `${r.shown.length} treff`, r.shown, { pin: true }, "Ingen treff. Prøv et annet ord.") : ""}
      ${shelf("mine", "Min vegg", `${state.pinned.length} plater`, pinnedItems())}
      ${shelf("radio", "Radio", "direkte nå", RADIO)}
      ${shelf("lyd", "Hørespill og podkast", "", PODS)}
      ${shelf("fortsett", "Bøker – fortsett", "der du slapp", booksInProgress())}
      ${shelf("boker", "Flere bøker", "", booksNew())}
    </div>
  </div>`;
}

// ── B · Rom ────────────────────────────────────────────────────────
function renderB(): string {
  const r = search(state.query);
  let room = "";
  if (state.tab === "musikk") {
    const searching = state.query.trim() !== "";
    room = `<div style="max-width:720px">${searchField("q", "Søk i all musikk …")}</div>
      ${searching
        ? `<h3 class="room__h">${r.shown.length} treff</h3><div class="room__grid">${r.shown.map((it) => tile(it, { pin: true })).join("")}</div>`
        : `<h3 class="room__h">Min vegg</h3><div class="room__grid">${pinnedItems().map((it) => tile(it)).join("")}</div>`}`;
  } else if (state.tab === "radio") {
    room = `<div class="room__grid" style="--tw:220px">${RADIO.map((it) => tile(it)).join("")}</div>`;
  } else if (state.tab === "lyd") {
    room = `<div class="room__grid" style="--tw:200px">${PODS.map((it) => tile(it)).join("")}</div>`;
  } else {
    room = `<h3 class="room__h">Fortsett</h3><div class="room__grid">${booksInProgress().map((it) => tile(it)).join("")}</div>
      <h3 class="room__h">Flere bøker</h3><div class="room__grid">${booksNew().map((it) => tile(it)).join("")}</div>`;
  }
  return `<div class="ps psB">
    <header class="ps__top"><span class="ps__mark">Platebunken</span><span class="ps__spacer"></span>${npStrip()}</header>
    <nav class="tabs">${TABS.map((t) =>
      `<button class="tab" type="button" data-act="tab" data-tab="${t.key}" ${state.tab === t.key ? 'data-on="1"' : ""}>${ICON[t.icon]}${t.label}</button>`).join("")}</nav>
    <div class="room" data-scroll="room-${state.tab}">${room}</div>
  </div>`;
}

// ── C · Én vegg ────────────────────────────────────────────────────
/** Round-robin the kinds so the wall really is mixed, not four shelves glued together. */
function wallItems(): Item[] {
  const lanes = [pinnedItems(), [...RADIO], [...booksInProgress(), ...booksNew()], [...PODS]];
  const out: Item[] = [];
  while (lanes.some((l) => l.length)) {
    for (const l of lanes) {
      const take = l === lanes[0] ? 2 : 1; // her music is most of it
      out.push(...l.splice(0, take));
    }
  }
  return out;
}

function renderC(): string {
  const r = search(state.query);
  const searching = state.query.trim() !== "";
  return `<div class="ps psC">
    <header class="ps__top">
      <span class="ps__mark">Platebunken</span>
      <button class="pbtn" type="button" data-act="drawer" ${state.drawer ? 'data-on="1"' : ""}>${ICON.search}Søk</button>
      <span class="ps__spacer"></span>
      ${npStrip()}
    </header>
    <div class="psC__wall" data-scroll="wall">${wallItems().map((it) => tile(it, { ring: true })).join("")}</div>
    <aside class="drawer" ${state.drawer ? 'data-open="1"' : ""} aria-hidden="${!state.drawer}">
      <div class="drawer__head">${searchField("qc", "Søk etter musikk …")}
        <button class="pbtn pbtn--round" type="button" data-act="drawer" aria-label="Lukk">${ICON.close}</button></div>
      ${searching ? "" : `<p class="hint">Skriv navnet på en artist eller en plate.</p>`}
      <div class="drawer__list" data-scroll="drawer">
        ${r.shown.map((it) => {
          const on = state.pinned.includes(it.id);
          return `<div class="hit-row">
            <button class="tile__hit" type="button" data-act="play" data-id="${it.id}" aria-label="${esc(it.title)}"><div class="art art--album">${artSvg(it)}</div></button>
            <div class="hit-row__t">${esc(it.title)}<small>${esc(it.sub)}</small></div>
            <button class="pin" type="button" data-act="pin" data-id="${it.id}" ${on ? 'data-on="1"' : ""}>${on ? ICON.pinned + "På veggen" : ICON.pin + "Fest"}</button>
          </div>`;
        }).join("")}
        ${searching && !r.shown.length ? `<p class="hint">Ingen treff. Prøv et annet ord.</p>` : ""}
      </div>
    </aside>
  </div>`;
}

// ── prototype chrome ───────────────────────────────────────────────
function pbar(): string {
  const v = VARIANTS.find((x) => x.key === state.variant)!;
  return `<div class="pbar" role="toolbar" aria-label="Prototype">
    <button type="button" data-act="prev" aria-label="Forrige variant">←</button>
    <span class="pbar__label">${v.name}</span>
    <button type="button" data-act="next" aria-label="Neste variant">→</button>
    <span class="pbar__hint">d = tilstand</span>
  </div>`;
}

function debugPanel(): string {
  const r = search(state.query);
  const where =
    state.variant === "A" ? `hylle: ${state.shelf}` :
    state.variant === "B" ? `fane: ${state.tab}` :
    `vegg · skuff ${state.drawer ? "åpen" : "lukket"}`;
  const p = state.playing ? byId.get(state.playing.id)! : null;
  return `<div class="dbg" id="dbg" ${state.debug ? "" : "hidden"}>
    <h4>Variant</h4>${state.variant} · ${where}
    <h4>Spiller</h4>${p ? `${esc(p.title)} (${p.kind}${state.playing!.paused ? ", pause" : ""})` : "—"}
    <h4>Søk</h4>${state.query ? `«${esc(state.query)}» → ${r.shown.length} vist` : "—"}
    <h4>Skjult (explicit/ukjent): ${r.hidden.length}</h4>
    ${r.hidden.length ? `<ul>${r.hidden.map((h) => `<li class="dbg__x">${esc(h.item.sub)} – ${esc(h.item.title)} <i>(${h.reason})</i></li>`).join("")}</ul>` : ""}
    <h4>Festet på veggen (${state.pinned.length})</h4>
    <ul>${pinnedItems().map((it) => `<li>${esc(it.sub)} – ${esc(it.title)}</li>`).join("")}</ul>
    <h4>Bøker</h4>
    <ul>${BOOKS.map((b) => `<li>${esc(b.title)}: <span data-dbg-book="${b.id}">${hms(b.pos ?? 0)}</span> / ${hms(b.len ?? 0)}</li>`).join("")}</ul>
    <h4>Siste handling</h4>${esc(state.lastAction)}
  </div>`;
}

// ── render ─────────────────────────────────────────────────────────
function render(): void {
  // keep scroll positions and the caret across a full re-render
  const scroll = new Map<string, [number, number]>();
  app.querySelectorAll<HTMLElement>("[data-scroll]").forEach((e) => scroll.set(e.dataset.scroll!, [e.scrollLeft, e.scrollTop]));
  const active = document.activeElement as HTMLInputElement | null;
  const focusId = active?.tagName === "INPUT" ? active.id : null;
  const caret = focusId ? active!.selectionStart : null;

  const body = state.variant === "A" ? renderA() : state.variant === "B" ? renderB() : renderC();
  app.innerHTML = body + pbar() + debugPanel();

  app.querySelectorAll<HTMLElement>("[data-scroll]").forEach((e) => {
    const s = scroll.get(e.dataset.scroll!);
    if (s) { e.scrollLeft = s[0]; e.scrollTop = s[1]; }
  });
  if (focusId) {
    const inp = document.getElementById(focusId) as HTMLInputElement | null;
    if (inp) { inp.focus(); inp.setSelectionRange(caret, caret); }
  }
}

function setVariant(v: Variant): void {
  state.variant = v;
  const u = new URL(location.href);
  u.searchParams.set("variant", v);
  history.replaceState(null, "", u);
  state.lastAction = `variant → ${v}`;
  render();
}
const cycle = (d: number) => {
  const i = VARIANTS.findIndex((x) => x.key === state.variant);
  setVariant(VARIANTS[(i + d + VARIANTS.length) % VARIANTS.length].key);
};

function play(id: string): void {
  const it = byId.get(id)!;
  if (state.playing?.id === id) {
    state.playing.paused = !state.playing.paused;
    state.lastAction = `${state.playing.paused ? "pause" : "spill"}: ${it.title}`;
    return;
  }
  state.playing = { id, paused: false, t: 0 };
  state.lastAction =
    it.kind === "book" ? `bok: ${it.title} — fortsetter fra ${hms(it.pos ?? 0)}` :
    it.kind === "radio" ? `radio: ${it.title} (direkte, ${it.onAir})` :
    it.kind === "pod" ? `episode: ${it.title} — ${it.episode}` :
    `plate: ${it.sub} – ${it.title}`;
}

/** One press, no dialog. Unpinning is only offered where pinning is (search), so a stray
 *  press on the wall itself can never take anything off it. */
function togglePin(id: string): void {
  const it = byId.get(id)!;
  const i = state.pinned.indexOf(id);
  if (i >= 0) { state.pinned.splice(i, 1); state.lastAction = `tatt av veggen: ${it.title}`; }
  else { state.pinned.unshift(id); state.lastAction = `festet: ${it.title}`; }
}

app.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
  const sh = (e.target as HTMLElement).closest<HTMLElement>("[data-shelf]");
  if (sh && state.variant === "A") state.shelf = sh.dataset.shelf!;
  if (!t) { if (sh) render(); return; }
  const id = t.dataset.id!;
  switch (t.dataset.act) {
    case "play": play(id); break;
    case "pin": togglePin(id); break;
    case "toggle": if (state.playing) play(state.playing.id); break;
    case "tab": state.tab = t.dataset.tab as Tab; state.lastAction = `fane → ${state.tab}`; break;
    case "drawer":
      state.drawer = !state.drawer; state.lastAction = `søkeskuff ${state.drawer ? "åpnet" : "lukket"}`;
      render();
      if (state.drawer) setTimeout(() => (document.getElementById("qc") as HTMLInputElement | null)?.focus(), 60);
      return;
    case "clear": state.query = ""; state.lastAction = "søk tømt"; break;
    case "prev": cycle(-1); return;
    case "next": cycle(1); return;
    default: return;
  }
  render();
});

app.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.act !== "query") return;
  state.query = t.value;
  if (state.variant === "A") state.shelf = "sok";
  const r = search(state.query);
  state.lastAction = `søk «${state.query}» (${r.shown.length} vist, ${r.hidden.length} skjult)`;
  render();
  // A: the search shelf is the top shelf; typing should always show it
  if (state.variant === "A") app.querySelector<HTMLElement>('[data-scroll="bodyA"]')?.scrollTo({ top: 0 });
});

document.addEventListener("keydown", (e) => {
  const typing = (document.activeElement as HTMLElement | null)?.tagName === "INPUT";
  if (e.key === "Escape") {
    if (typing) (document.activeElement as HTMLElement).blur();
    if (state.drawer) { state.drawer = false; state.lastAction = "søkeskuff lukket (Esc)"; render(); }
    return;
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "ArrowLeft") { e.preventDefault(); cycle(-1); }
  else if (e.key === "ArrowRight") { e.preventDefault(); cycle(1); }
  else if (e.key === "d") { state.debug = !state.debug; document.getElementById("dbg")!.hidden = !state.debug; }
});

// ── the fake clock: a book moves on while it plays (10x, so you can see it) ──
setInterval(() => {
  const p = state.playing;
  if (!p || p.paused) return;
  p.t += 10;
  const it = byId.get(p.id)!;
  if (it.kind === "book") {
    it.pos = Math.min(it.len ?? 0, (it.pos ?? 0) + 10);
    const frac = (it.pos ?? 0) / (it.len ?? 1);
    // targeted updates only — a full render here would fight her scrolling
    app.querySelectorAll<HTMLElement>(`.tile[data-id="${it.id}"] [data-bar]`).forEach((b) => (b.style.width = `${(frac * 100).toFixed(1)}%`));
    app.querySelectorAll<SVGCircleElement>(`.tile[data-id="${it.id}"] [data-ring]`).forEach((c) => {
      const len = Number(c.getAttribute("stroke-dasharray"));
      c.setAttribute("stroke-dashoffset", String(len * (1 - frac)));
    });
    const d = app.querySelector(`[data-dbg-book="${it.id}"]`);
    if (d) d.textContent = hms(it.pos ?? 0);
  }
  const np = document.getElementById("np");
  if (np) np.outerHTML = npStrip();
}, 1000);

applyTheme(themeFromUrl());
render();
