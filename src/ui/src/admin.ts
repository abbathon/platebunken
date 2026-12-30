// The parent's settings, on the device.
//
// This is the one surface in the product that is made of text, so it is the one that has to be
// bilingual: PRODUCT.md commits to Norwegian and English on every parent surface from the start,
// and the child's UI carries no text, which means this section is what that commitment is about.
//
// These persist in the store now, through /api/settings. On the kiosk every one
// of these lands in `.env`, the store, or an MQTT topic Home Assistant owns — never in the page.
import { THEMES, type Theme } from "./theme";
import { NUMERAL_FACES } from "../../theme/fonts.ts";
import { MARKS, markById, type MarkId } from "./marks";
import type { Stats } from "./store";

/**
 * **This is a child gate, not security.** Four digits compared in front-end JavaScript stops a
 * four-year-old and nobody else. The actual boundary is elsewhere and always was: the kiosk
 * lockdown (§8), and the fact that no credential for Music Assistant, Qobuz or the store is ever
 * in this page. Do not let this grow into something anyone is asked to trust.
 *
 * The digits come from the server (`GATE_PIN`), so this screen and the review queue at /admin
 * cannot drift to different codes. The fallback is for a page served by an older server.
 */
const GATE_PIN_FALLBACK = "1234";

export type Lang = "nb" | "en";

export interface Settings {
  lang: Lang;
  theme: string;
  numeralFace: string;
  /** Which shape marks a track he keeps choosing — the algorithmic mark. See marks.ts. */
  favouriteMark: MarkId;
  /** Which shape marks a track he was told is a favourite — the manual mark. */
  manualFavouriteMark: MarkId;
  /** Marks off entirely — some children chase a mark, and this is the way back out. */
  favouritesShown: boolean;
  /**
   * Read-only, and sent by the server. It is a hearing-safety limit set from an SPL
   * measurement at the pillow, so it lives in the deployment's .env and not behind a
   * four-digit gate. This screen used to show a local default of 50 whatever the server
   * actually enforced, which is worse than showing nothing.
   */
  volumeCeiling: number;
  volumeStart: number;
  sources: { listenbrainz: boolean; lastfm: boolean; deezer: boolean; charts: boolean };
  /** The chosen speaker's display name, cached server-side when it was picked. */
  playerName?: string | null;
  /** Which of those the server can actually act on. Absent means assume all, for old servers. */
  sourcesAvailable?: Partial<Record<"listenbrainz" | "lastfm" | "deezer" | "charts", boolean>>;
  /** The child gate's digits, from the server so the two parent surfaces share one code. */
  gatePin?: string;
  tricklePerDay: number;
  /** How often the kiosk changes theme on its own: "off", "15m", "1h" or "1d" (at 06:00). */
  themeRotation: "off" | "15m" | "1h" | "1d";
  /** The visualiser behind the now-playing view, or off. See visualiser.ts. */
  visualiser: "off" | "regnbue" | "signal" | "puls";
  /** The studio (studio/index.ts). Off by default; off means no MIDI socket and no audio. */
  studioEnabled: boolean;
  /** What happens to the record while he plays: left alone, lowered, or paused. Server-side. */
  studioRecordMode: "mix" | "duck" | "pause";
  /** How far `duck` lowers the record, in percent of its volume. */
  studioDuckPercent: 25 | 50 | 75;
  /** The pads against the record, -2 … +2 steps of 6 dB (studio screen; server settings.ts). */
  studioMix?: number;
  /** The studio games the parent switched on (plan §9b), set from the phone's /admin. */
  studioGames?: string[];
  /** "Sangstjerner" has a song (server/sangShelf.ts). Absent from an older server. */
  refrengReady?: boolean;
  studioSets?: string[];
  /** The studio's microphone, by part of its name; empty takes the plugged-in one. From /admin. */
  studioMic?: string;
  /** Each knob's encoding (studio/midi.ts `KnobMode`), knob 1 first. From /admin. */
  studioKnobs?: string[];
  /** The lights under his real pads (studio/lights.ts), and how bright, 1-3. From /admin. */
  studioPadLights?: boolean;
  studioPadLightLevel?: number;
}

export const DEFAULT_SETTINGS: Settings = {
  lang: "nb",
  theme: "natt",
  numeralFace: "archivo",
  favouriteMark: "heart",
  manualFavouriteMark: "bolt",
  favouritesShown: true,
  volumeCeiling: 50,
  volumeStart: 15,
  sources: { listenbrainz: true, lastfm: true, deezer: true, charts: false },
  tricklePerDay: 1,
  themeRotation: "off",
  visualiser: "regnbue",
  studioEnabled: false,
  studioRecordMode: "mix",
  studioDuckPercent: 50,
};

type Dict = Record<string, [nb: string, en: string]>;
const STRINGS: Dict = {
  title:        ["Innstillinger", "Settings"],
  locked:       ["Tast inn kode", "Enter code"],
  wrong:        ["Feil kode", "Wrong code"],
  close:        ["Lukk", "Close"],
  tabSound:     ["Lyd", "Sound"],
  tabSources:   ["Kilder", "Sources"],
  tabShelves:   ["Hyller", "Shelves"],
  tabLook:      ["Utseende", "Appearance"],
  favMark:      ["Merke for yndlingsspor", "Favourite track mark"],
  favMarkHelp:  ["Spor han velger igjen og igjen får et merke i tallrekka. Utledet av hva han faktisk spiller — det finnes ingen «lik»-knapp, og det skal det ikke gjøre. Merket flytter aldri noe.",
                 "Tracks he chooses again and again get a mark in the number line. Derived from what he actually plays \u2014 there is no 'like' button and there must not be one. The mark never moves anything."],
  favOff:       ["Vis merker", "Show marks"],
  ceilingRO:    ["Settes ved utrulling, fra lydmåling ved puten. Endres i .env.",
                 "Set at deploy time from an SPL measurement at the pillow. Change it in .env."],
  tabLang:      ["Språk", "Language"],
  ceiling:      ["Volumtak", "Volume ceiling"],
  ceilingHelp:  ["Håndheves oppstrøms for alt barnet kan nå. Kalibreres med lydmåler ved puten — mål 75 dBA.",
                 "Enforced upstream of anything the child can reach. Calibrated with an SPL meter at the pillow — target 75 dBA."],
  startVol:     ["Startvolum", "Starting volume"],
  studio:       ["Studio", "Studio"],
  studioHelp:   ["Padene og keyboardet spiller lyd på laptopen, og studioskjermen kommer fram når han spiller. Huset tar ham tilbake til bunken. Trenger PipeWire på kiosken (audio_stack: pipewire) og MIDI-hjelperen (kiosk_studio).",
                 "The pads and the keyboard make sound on the laptop, and the studio screen comes up when he plays. The house takes him back to the crate. Needs PipeWire on the kiosk (audio_stack: pipewire) and the MIDI helper (kiosk_studio)."],
  studioRecord: ["Plata mens han spiller", "The record while he plays"],
  studioRecordHelp: ["Bland: plata spiller videre. Demp: plata blir stillere. Pause: plata stopper, og fortsetter når han har vært stille et par sekunder.",
                 "Mix: the record keeps playing. Duck: the record gets quieter. Pause: the record stops, and carries on once he has been quiet for a couple of seconds."],
  recMix:       ["Bland", "Mix"],
  recDuck:      ["Demp", "Duck"],
  recPause:     ["Pause", "Pause"],
  duckBy:       ["Demp med", "Duck by"],
  duckByHelp:   ["Hvor mye stillere plata blir. Virker bare når laptopen selv spiller gjennom PipeWire — ellers dempes instrumentene også.",
                 "How much quieter the record gets. Only right when the laptop itself plays through PipeWire — otherwise the instruments are lowered too."],
  tabDevice:    ["Enhet", "Device"],
  speaker:      ["Høyttaler", "Speaker"],
  speakerHelp:  ["Hvor musikken kommer ut. To uavhengige veier med ulike feilmoduser: nettverkshøyttaleren overlever at laptopen dør, den kablede overlever at nettet faller.",
                 "Where the music comes out. Two independent paths with different failure modes: the network speaker survives the laptop dying, the wired one survives the network going down."],
  speakerNone:  ["Fant ingen spillere. Music Assistant svarer ikke.",
                 "No players found. Music Assistant is not answering."],
  speakerWait:  ["Henter spillere …", "Fetching players …"],
  speakerOn:    ["Aktiv nå", "Active now"],
  speakerTaken: ["brukes av", "used by"],
  speakerPick:  ["Ingen høyttaler er valgt ennå — trykk på en for å velge. Uten den er krata stum.",
                 "No speaker is selected yet — tap one to choose. Without it the crate is silent."],
  laptopMissing:["Laptopen dukker ikke opp før squeezelite kjører OG slimproto er slått på i Music Assistant.",
                 "The laptop will not appear until squeezelite is running AND slimproto is enabled in Music Assistant."],
  devIp:        ["IP-adresse", "IP address"],
  devServer:    ["Tjener", "Server"],
  devIpHelp:    ["Reservert på ruteren, ikke satt på maskinen — ruteren eier subnettet. Stemmer ikke adressen, tok ikke reservasjonen.",
                 "Reserved on the router, not set on the machine — the router owns the subnet. If the address does not match, the reservation did not take."],
  devIpOk:      ["Stemmer med reservasjonen", "Matches the reservation"],
  devIpBad:     ["Stemmer IKKE med reservasjonen", "Does NOT match the reservation"],
  devMa:        ["Music Assistant", "Music Assistant"],
  devBattery:   ["Batteri", "Battery"],
  batCharging:  ["lader", "charging"],
  batResting:   ["hviler på laderen", "resting on the charger"],
  batOnBattery: ["går på batteri", "running on battery"],
  batHealth:    ["helse", "health"],
  batLimit:     ["lader til", "charges to"],
  batStale:     ["sist hørt for", "last heard"],
  batNone:      ["Laptopen har ikke meldt fra ennå.", "The laptop has not reported yet."],
  batHelp:      ["Helse er hvor mye batteriet rommer nå mot da det var nytt. Under 50 % holder det ikke lenge ved et strømbrudd.",
                 "Health is how much the battery holds now compared with new. Below 50 % it will not last long in a power cut."],
  devUpdates:   ["Oppdateringer", "Updates"],
  updLast:      ["sist", "last"],
  updNever:     ["aldri registrert", "never recorded"],
  updPending:   ["venter", "waiting"],
  updSecurity:  ["sikkerhet", "security"],
  updNone:      ["ingen venter", "none waiting"],
  updReboot:    ["trenger omstart for ny kjerne", "needs a restart for a new kernel"],
  updHelp:      ["Sikkerhetsoppdateringer installeres selv kl. 03:30. Maskinen starter aldri om av seg selv — en ny kjerne venter på deg.",
                 "Security updates install themselves at 03:30. The machine never restarts on its own — a new kernel waits for you."],
  devUptime:    ["Oppe i", "Up for"],
  devChromium:  ["Chromium", "Chromium"],
  devFreezes:   ["Frys siste 7 dager", "Freezes, last 7 days"],
  frzNone:      ["ingen", "none"],
  frzLast:      ["sist", "last"],
  frzHelp:      ["En frossen side startes på nytt av seg selv etter tre minutter. Spor lagres på laptopen i /var/log/platebunken-freeze.",
                 "A frozen page restarts itself after three minutes. Evidence is kept on the laptop in /var/log/platebunken-freeze."],
  curation:     ["Forslagskilder", "Suggestion sources"],
  curationHelp: ["Forslag havner alltid i kø for godkjenning. Ingenting når barnet uten at et menneske har sett det.",
                 "Suggestions always land in the review queue. Nothing reaches the child without a person having seen it."],
  notBuilt:     ["Ikke bygget", "Not built"],
  notBuiltHelp: ["Bare kildene som er bygget kan skrus av og på. De andre står her fordi de er planlagt — de gjør ingenting ennå.",
                 "Only the sources that exist can be switched. The others are listed because they are planned; they do nothing yet."],
  charts:       ["Lister (Norge, Europa)", "Charts (Norway, Europe)"],
  chartsHelp:   ["Den eneste kilden som ikke er avledet av det forelderen allerede liker.",
                 "The only source that is not derived from what the parent already likes."],
  trickle:      ["Nye plater per dag", "New albums per day"],
  trickleHelp:  ["Godkjente plater slippes på drypp, så det nesten alltid er en grunn til å gå bort og se.",
                 "Approved albums are released on a trickle, so there is nearly always a reason to walk over and look."],
  theme:        ["Tema", "Theme"],
  themeHelp:    ["Standardtemaet. Barnet kan bytte selv med knappene til venstre.",
                 "The default theme. The child can switch it himself with the discs on the left."],
  numerals:     ["Tallskrift", "Numeral face"],
  numeralsHelp: ["Sporlisten er 64 px tall et barn lærer å lese. Prøv begge foran ham før du bestemmer.",
                 "The track list is 64px numerals a child is learning to read. Try both in front of him before deciding."],
  language:     ["Språk på foreldreflatene", "Language on the parent surfaces"],
  langHelp:     ["Barnets grensesnitt har ingen tekst, så dette gjelder bare her og i varslinger.",
                 "The child's interface carries no text, so this governs only this screen and notifications."],
  tabStats:     ["Statistikk", "Statistics"],
  days7:        ["7 dager", "7 days"],
  days30:       ["30 dager", "30 days"],
  daysAll:      ["Alltid", "All time"],
  today:        ["I dag", "Today"],
  plays:        ["avspillinger", "plays"],
  discovered:   ["Oppdaget", "Discovered"],
  discoveredHelp:["Plater han spilte for første gang, som kom fra forslagene — ikke fra deg.",
                 "Records he played for the first time that came from the suggestions — not from you."],
  coverage:     ["Spilt av bunken", "Crate reached"],
  likes:        ["Likt", "Liked"],
  perDay:       ["Siste 30 dager", "Last 30 days"],
  perHour:      ["Når på døgnet", "Time of day"],
  topAlbums:    ["Topplater", "Top records"],
  topTracks:    ["Toppspor", "Top tracks"],
  topArtists:   ["Toppartister", "Top artists"],
  firstPlays:   ["Hørt for første gang", "Heard for the first time"],
  srcSeed:      ["fra deg", "from you"],
  srcRequest:   ["ønsket", "requested"],
  srcFound:     ["oppdaget", "discovered"],
  statsNone:    ["Ingen avspillinger i perioden ennå.", "No plays in this period yet."],
  statsWait:    ["Henter tall …", "Fetching numbers …"],
  listenTime:   ["Lyttetid", "Listening time"],
  chosenShare:  ["valgt selv", "chosen himself"],
  listenNone:   ["Lyttetid telles fra denne versjonen og framover — ingenting registrert ennå.",
                 "Listening time is counted from this version onwards — nothing recorded yet."],
  listenSince:  ["Lyttetid telles fra", "Listening time counted since"],
  statsCounted: ["Teller bare spor han valgte selv — ikke de som spilte videre av seg selv.",
                 "Counts only tracks he chose himself — not the ones that played on by themselves."],
  rotation:     ["Bytt tema automatisk", "Change theme automatically"],
  rotationHelp: ["Rommet skifter farge av seg selv. Ingenting flytter seg — et tema har ingen plasseringer. Daglig skjer klokka seks, sammen med morgenens nye plate.",
                 "The room changes colour on its own. Nothing moves — a theme holds no positions. Daily happens at six, together with the morning's new record."],
  rotOff:       ["Av", "Off"],
  visualiser:   ["Visualiser", "Visualiser"],
  visualiserHelp:["Fargesøyler bak plata som spiller, i takt med musikken. Bare når laptopen selv spiller — ikke via Sonos.",
                 "Coloured bars behind the playing record, in time with the music. Only when the laptop itself plays — not via Sonos."],
  visOff:       ["Av", "Off"],
  visRegnbue:   ["Regnbue", "Rainbow"],
  visSignal:    ["Signal", "Signal"],
  visPuls:      ["Puls", "Pulse"],
  rot15:        ["Hvert kvarter", "Every 15 min"],
  rot1h:        ["Hver time", "Hourly"],
  rot1d:        ["Hver morgen", "Every morning"],
  notStored:    ["Lagres i databasen. Volumtaket settes ved utrulling og kan ikke endres her.",
                 "Stored in the database. The volume ceiling is set at deploy time and cannot be changed here."],
};

const t = (k: string, lang: Lang) => STRINGS[k]?.[lang === "nb" ? 0 : 1] ?? k;

const el = (html: string): HTMLElement => {
  const tpl = document.createElement("template");
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild as HTMLElement;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** One output Music Assistant offers. `name` is a room label — runtime only, never stored. */
export interface PlayerOption {
  id: string;
  name: string;
  provider: string;
  model: string | null;
  current: boolean;
  /**
   * The label of another profile that already plays to this speaker, or null. The server
   * refuses a speaker two profiles would share (P5), so the list says so before the tap.
   * Absent from an older server.
   */
  takenBy?: string | null;
}

/** The machine the interface is being served from. */
export interface DeviceInfo {
  hostname: string;
  client: string | null;
  serverAddresses: string[];
  expected: string | null;
  matches: boolean | null;
  maHost: string;
  machine?: import("./speaker").MachineInfo | null;
}

export interface AdminContext {
  settings: Settings;
  unlocked: boolean;
  tab: string;
  themes: readonly Theme[];
  /** null while still loading; an empty array means MA answered with nothing. */
  players: PlayerOption[] | null;
  device: DeviceInfo | null;
  /** null while loading or if the server could not answer. */
  stats: Stats | null;
  statsDays: number;
  onStatsDays: (days: number) => void;
  onPickPlayer: (id: string) => void;
  onUnlock: (ok: boolean) => void;
  onTab: (tab: string) => void;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
}

/** The PIN pad. On-screen digits, because §8's kiosk has a numeric keypad and no letters. */
function gate(ctx: AdminContext): HTMLElement {
  const lang = ctx.settings.lang;
  const root = el(`<section class="stage admin admin--gate">
    <div class="gate">
      <div class="gate__label">${esc(t("locked", lang))}</div>
      <div class="gate__dots"></div>
      <div class="gate__pad"></div>
    </div>
  </section>`);
  let entry = "";
  const dots = root.querySelector(".gate__dots")!;
  const paint = (bad = false) => {
    dots.replaceChildren();
    dots.classList.toggle("gate__dots--bad", bad);
    for (let i = 0; i < 4; i++) dots.append(el(`<span class="gate__dot" data-on="${i < entry.length ? 1 : 0}"></span>`));
  };
  const press = (d: string) => {
    if (entry.length >= 4) return;
    entry += d;
    paint();
    if (entry.length === 4) {
      const ok = entry === (ctx.settings.gatePin || GATE_PIN_FALLBACK);
      setTimeout(() => { if (!ok) { entry = ""; paint(true); } ctx.onUnlock(ok); }, 160);
    }
  };
  const pad = root.querySelector(".gate__pad")!;
  for (const d of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "home", "0", ""]) {
    // The way out for whoever cannot read what this asks: his own house, in the pad so arrows reach it.
    if (d === "home") {
      const h = el(`<button class="btn gate__key" aria-label="${esc(t("close", lang))}"><svg viewBox="0 0 24 24"><path d="M4 9.5 12 3l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg></button>`);
      h.addEventListener("click", ctx.onClose);
      pad.append(h);
      continue;
    }
    if (!d) { pad.append(el(`<span></span>`)); continue; }
    // The digit is wrapped in its own span, not a bare text node: `.btn::after` is an
    // absolutely-positioned face layer that otherwise paints over in-flow text with no
    // z-index to lift it above it — the same bug already fixed for `.btn svg`, see style.css.
    const b = el(`<button class="btn gate__key" aria-label="${d}"><span class="gate__key-digit">${d}</span></button>`);
    b.addEventListener("click", () => press(d));
    pad.append(b);
  }
  paint();
  return root;
}

const row = (label: string, help: string, control: HTMLElement): HTMLElement => {
  const r = el(`<div class="set">
    <div class="set__text"><div class="set__label">${esc(label)}</div>${help ? `<p class="set__help">${esc(help)}</p>` : ""}</div>
    <div class="set__control"></div>
  </div>`);
  r.querySelector(".set__control")!.append(control);
  return r;
};

function choice<T extends string | number>(
  options: { value: T; label: string }[], current: T, onPick: (v: T) => void,
): HTMLElement {
  const g = el(`<div class="chips" role="group"></div>`);
  for (const o of options) {
    const b = el(`<button class="chip" aria-pressed="${o.value === current}">${esc(o.label)}</button>`);
    if (o.value === current) b.dataset.on = "1";
    b.addEventListener("click", () => onPick(o.value));
    g.append(b);
  }
  return g;
}

function slider(value: number, min: number, max: number, onSet: (n: number) => void): HTMLElement {
  const wrap = el(`<div class="slider"><input type="range" min="${min}" max="${max}" value="${value}" aria-label="${value}"><output>${value}</output></div>`);
  const input = wrap.querySelector("input")!;
  const out = wrap.querySelector("output")!;
  input.addEventListener("input", () => { out.textContent = input.value; });
  input.addEventListener("change", () => onSet(Number(input.value)));
  return wrap;
}

function toggle(label: string, on: boolean, onSet: (v: boolean) => void): HTMLElement {
  const b = el(`<button class="chip" aria-pressed="${on}">${esc(label)}</button>`);
  if (on) b.dataset.on = "1";
  b.addEventListener("click", () => onSet(!on));
  return b;
}

/**
 * A source the server cannot act on yet.
 *
 * Drawn as a fact rather than a control: no press state, no click handler, and disabled so it
 * cannot be tabbed into and flipped. The alternative — a toggle that stores a value nothing
 * reads — is exactly the bug this screen is being fixed for.
 */
function unavailable(label: string, note: string): HTMLElement {
  const b = el(`<button class="chip" disabled aria-disabled="true" title="${esc(note)}">${esc(label)}</button>`);
  b.dataset.unavailable = "1";
  return b;
}

/**
 * Which speaker the music comes out of.
 *
 * A list rather than chips: Music Assistant answers with every player on the network, and a
 * dozen of them wrap into an unreadable block. Grouped by provider so the Sonos speakers sit
 * together and the laptop — once squeezelite is running — is obvious by not being one.
 */
function playerPicker(ctx: AdminContext): HTMLElement {
  const lang = ctx.settings.lang;
  const wrap = el(`<div class="players"></div>`);
  if (ctx.players === null) {
    wrap.append(el(`<p class="set__help">${esc(t("speakerWait", lang))}</p>`));
    return wrap;
  }
  if (ctx.players.length === 0) {
    wrap.append(el(`<p class="set__help">${esc(t("speakerNone", lang))}</p>`));
    return wrap;
  }
  /**
   * Say when nothing is chosen, rather than showing a list with nothing marked.
   *
   * An unmarked list is indistinguishable from a list whose marker is too subtle to see, and
   * the first person to use this could not tell which speaker was active. It is also the
   * state a fresh deployment starts in — `PLAYER_ID_PRIMARY` is deliberately empty until the
   * volume ceiling is measured — so it is the FIRST thing a parent meets, not an edge case.
   */
  if (!ctx.players.some((p) => p.current)) {
    wrap.append(el(`<p class="set__help set__help--warn">${esc(t("speakerPick", lang))}</p>`));
  }

  for (const p of ctx.players) {
    const taken = p.takenBy ? ` · ${esc(t("speakerTaken", lang))} ${esc(p.takenBy)}` : "";
    const b = el(`<button class="player" aria-pressed="${p.current}"${p.takenBy ? ` disabled aria-disabled="true"` : ""}>
      <span class="player__text">
        <span class="player__name">${esc(p.name)}</span>
        <span class="player__meta">${esc(p.provider)}${p.model ? ` · ${esc(p.model)}` : ""}${taken}</span>
      </span>
      <span class="player__now">${esc(t("speakerOn", lang))}</span>
    </button>`);
    if (p.takenBy) {
      // Another child's room. Shown rather than hidden, so the parent sees why it cannot be picked.
      b.dataset.unavailable = "1";
      wrap.append(b);
      continue;
    }
    if (p.current) {
      b.dataset.on = "1";
      // The selected speaker can be anywhere in a list this long. Put it in front of them.
      queueMicrotask(() => b.scrollIntoView({ block: "nearest" }));
    }
    b.addEventListener("click", () => ctx.onPickPlayer(p.id));
    wrap.append(b);
  }
  // The laptop is not a player until two separate things are true, and neither is visible
  // from this screen. Say so here rather than leaving the parent hunting for a missing row.
  if (!ctx.players.some((p) => p.provider === "slimproto")) {
    wrap.append(el(`<p class="set__help">${esc(t("laptopMissing", lang))}</p>`));
  }
  return wrap;
}

/**
 * The machine itself. Read-only — nothing here is a control.
 *
 * The address is the useful part: it is reserved on the router rather than set on the host,
 * so the only way to know the reservation actually took is to compare what was reserved with
 * what the machine has. That comparison exists nowhere else, and its absence is invisible.
 */
function devicePane(ctx: AdminContext): HTMLElement {
  const lang = ctx.settings.lang;
  const d = ctx.device;
  const pane = el(`<div class="device"></div>`);
  if (!d) {
    pane.append(el(`<p class="set__help">—</p>`));
    return pane;
  }
  const line = (label: string, value: string, state?: "ok" | "bad") =>
    el(`<div class="set">
      <div class="set__text"><div class="set__label">${esc(label)}</div></div>
      <div class="set__control"><span class="device__value"${state ? ` data-state="${state}"` : ""}>${esc(value)}</span></div>
    </div>`);

  // The address that matters is THIS machine's — the one showing the page — not the server's.
  // The server moved to the Docker host, and its own address is a bridge address that has
  // nothing to do with the kiosk's reservation. The request came from here, so the server
  // reads it off the connection.
  pane.append(line(t("devIp", lang), d.client ?? "—", d.matches === null ? undefined : d.matches ? "ok" : "bad"));
  if (d.expected) {
    pane.append(el(`<p class="set__help">${esc(t("devIpHelp", lang))}</p>`));
    pane.append(el(`<p class="set__help">${esc(d.expected)} — ${esc(d.matches ? t("devIpOk", lang) : t("devIpBad", lang))}</p>`));
  }
  pane.append(line(t("devServer", lang), `${d.hostname}${d.serverAddresses.length ? ` · ${d.serverAddresses.join(", ")}` : ""}`));
  pane.append(line(t("devMa", lang), d.maHost || "—"));
  pane.append(machineLines(d.machine ?? null, lang, line));
  return pane;
}

/** "14. nov 08:12" / "14 Nov 08:12", in the kiosk's own clock. */
function when(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleString(lang === "nb" ? "nb-NO" : "en-GB",
    { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function span(sec: number, lang: Lang): string {
  const d = Math.floor(sec / 86_400), h = Math.floor((sec % 86_400) / 3600);
  return lang === "nb" ? (d ? `${d} d ${h} t` : `${h} t`) : (d ? `${d} d ${h} h` : `${h} h`);
}

/**
 * The kiosk laptop as it reports itself every 15 minutes (server/machine.ts): battery, patch
 * status and freeze recoveries. "bad" marks what needs the parent: a battery wearing out or
 * running down, security updates piling up, a kernel waiting for a restart, the page freezing,
 * or the laptop having stopped reporting at all.
 */
function machineLines(m: import("./speaker").MachineInfo | null, lang: Lang,
  line: (label: string, value: string, state?: "ok" | "bad") => HTMLElement): HTMLElement {
  const wrap = el(`<div></div>`);
  if (!m) {
    wrap.append(line(t("devBattery", lang), t("batNone", lang)));
    return wrap;
  }
  const stale = m.ageMin > 60;
  const staleNote = stale ? ` · ${t("batStale", lang)} ${Math.round(m.ageMin / 60)} ${lang === "nb" ? "t" : "h"}` : "";

  const b = m.battery;
  if (b) {
    const how = b.status === "Charging" ? t("batCharging", lang)
      : b.status === "Discharging" ? t("batOnBattery", lang) : t("batResting", lang);
    const parts = [`${b.level} %`, how];
    if (b.health !== null) parts.push(`${t("batHealth", lang)} ${b.health} %`);
    if (b.limitEnd !== null) parts.push(`${t("batLimit", lang)} ${b.limitEnd} %`);
    const bad = stale || (b.health !== null && b.health < 50) || (b.status === "Discharging" && b.level < 30);
    wrap.append(line(t("devBattery", lang), parts.join(" · ") + staleNote, bad ? "bad" : "ok"));
    wrap.append(el(`<p class="set__help">${esc(t("batHelp", lang))}</p>`));
  }

  const s = m.system;
  if (s) {
    const parts = [s.lastUpgrade ? `${t("updLast", lang)} ${when(s.lastUpgrade, lang)}` : t("updNever", lang)];
    if (s.pending === 0) parts.push(t("updNone", lang));
    else if (s.pending !== null) {
      parts.push(`${s.pending} ${t("updPending", lang)}` + (s.pendingSecurity ? ` (${s.pendingSecurity} ${t("updSecurity", lang)})` : ""));
    }
    if (s.rebootNeeded) parts.push(t("updReboot", lang));
    const weekAgo = Date.now() - 7 * 86_400_000;
    const old = !s.lastUpgrade || Date.parse(s.lastUpgrade) < weekAgo;
    const bad = stale || s.rebootNeeded || ((s.pendingSecurity ?? 0) > 0 && old);
    wrap.append(line(t("devUpdates", lang), parts.join(" · ") + (b ? "" : staleNote), bad ? "bad" : "ok"));
    wrap.append(el(`<p class="set__help">${esc(t("updHelp", lang))}</p>`));

    if (s.recoveries7d !== null) {
      const v = s.recoveries7d === 0 ? t("frzNone", lang)
        : `${s.recoveries7d}${s.lastRecovery ? ` · ${t("frzLast", lang)} ${when(s.lastRecovery, lang)}` : ""}`;
      wrap.append(line(t("devFreezes", lang), v, s.recoveries7d > 0 ? "bad" : "ok"));
      wrap.append(el(`<p class="set__help">${esc(t("frzHelp", lang))}</p>`));
    }
    if (s.uptimeSec !== null) wrap.append(line(t("devUptime", lang), span(s.uptimeSec, lang)));
    if (s.chromium) wrap.append(line(t("devChromium", lang), s.chromium));
  }
  return wrap;
}

/**
 * What he has been listening to. Read-only, and for the parent only — the child's own view of
 * this is the billboard, which shows ranks and bars and never a count.
 *
 * Laid out to be read at a glance on the kiosk's screen without scrolling: tiles across the top,
 * the month and the day as two small bar charts, then the three rankings side by side.
 */
function statsPane(ctx: AdminContext): HTMLElement {
  const lang = ctx.settings.lang;
  const pane = el(`<div class="stats"></div>`);
  pane.append(choice(
    [{ value: 7, label: t("days7", lang) }, { value: 30, label: t("days30", lang) }, { value: 0, label: t("daysAll", lang) }],
    ctx.statsDays, ctx.onStatsDays));
  const s = ctx.stats;
  if (!s) {
    pane.append(el(`<p class="set__help">${esc(t("statsWait", lang))}</p>`));
    return pane;
  }
  const windowLabel = t(s.days === 7 ? "days7" : s.days === 30 ? "days30" : "daysAll", lang);
  const windowPlays = s.days === 7 ? s.plays.week : s.days === 30 ? s.plays.month : s.plays.all;
  const tile = (value: string, label: string, help = "") =>
    `<div class="stats__tile"${help ? ` title="${esc(help)}"` : ""}><span class="stats__num">${esc(value)}</span><span class="stats__lbl">${esc(label)}</span></div>`;
  const hm = (sec: number) => {
    const m = Math.round(sec / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} t ${m % 60} min`;
  };
  const L = s.listening;
  const heard = L.chosenSec + L.autoSec;
  const chosenPct = heard ? Math.round((L.chosenSec / heard) * 100) : null;
  pane.append(el(`<div class="stats__tiles">
    ${L.since ? tile(hm(L.windowSec), `${t("listenTime", lang)} · ${windowLabel}${chosenPct === null ? "" : ` · ${chosenPct} % ${t("chosenShare", lang)}`}`) : ""}
    ${tile(String(s.plays.today), t("today", lang))}
    ${tile(String(windowPlays), `${windowLabel} · ${t("plays", lang)}`)}
    ${tile(String(s.discovered), t("discovered", lang), t("discoveredHelp", lang))}
    ${tile(`${s.crate.played}/${s.crate.size}`, t("coverage", lang))}
    ${tile(String(s.crate.likes), t("likes", lang))}
  </div>`));

  const bars = (values: number[], labels: string[], cls: string) => {
    const top = Math.max(1, ...values);
    return `<div class="stats__bars ${cls}">${values.map((v, i) =>
      `<span title="${esc(labels[i]!)}: ${v}" style="--h:${(v / top).toFixed(3)}"></span>`).join("")}</div>`;
  };
  const days = s.daily.map((d) => d.day.slice(5).replace("-", "."));
  pane.append(el(`<div class="stats__charts">
    <figure><figcaption>${esc(t("perDay", lang))}</figcaption>${bars(s.daily.map((d) => d.plays), days, "stats__bars--days")}</figure>
    <figure><figcaption>${esc(t("perHour", lang))} · ${esc(windowLabel)}</figcaption>${bars(s.hours, s.hours.map((_, h) => `${h}:00`), "stats__bars--hours")}
      <div class="stats__axis"><span>0</span><span>6</span><span>12</span><span>18</span><span>23</span></div></figure>
  </div>`));

  if (windowPlays === 0) {
    pane.append(el(`<p class="set__help">${esc(t("statsNone", lang))}</p>`));
    return pane;
  }

  const img = (c: { sm: string } | null) => c ? `<img src="${esc(c.sm)}" alt="" loading="lazy">` : `<span class="stats__noart"></span>`;
  const rankList = (title: string, rows: { art: string; main: string; sub: string; plays: number }[]) => {
    const top = Math.max(1, ...rows.map((r) => r.plays));
    return `<section class="stats__rank"><h3>${esc(title)}</h3><ol>${rows.map((r) => `<li>
      ${r.art}<span class="stats__who"><b>${esc(r.main)}</b><small>${esc(r.sub)}</small>
      <i style="--w:${(r.plays / top).toFixed(3)}"></i></span><span class="stats__n">${r.plays}</span></li>`).join("")}</ol></section>`;
  };
  pane.append(el(`<div class="stats__ranks">
    ${rankList(t("topAlbums", lang), s.topAlbums.slice(0, 8).map((a) => ({ art: img(a.cover), main: a.title, sub: a.artist, plays: a.plays })))}
    ${rankList(t("topTracks", lang), s.topTracks.slice(0, 8).map((x) => ({ art: img(x.cover), main: `${x.n}. ${x.title}`, sub: `${x.artist} · ${x.albumTitle}`, plays: x.plays })))}
    ${rankList(t("topArtists", lang), s.topArtists.slice(0, 8).map((a) => ({ art: "", main: a.artist, sub: "", plays: a.plays })))}
  </div>`));

  if (s.firstPlays.length) {
    const src = (k: string) => t(k === "request" ? "srcRequest" : k === "similar" || k === "chart" ? "srcFound" : "srcSeed", lang);
    pane.append(el(`<section class="stats__first"><h3>${esc(t("firstPlays", lang))} · ${esc(windowLabel)}</h3>
      <div class="stats__strip">${s.firstPlays.slice(0, 14).map((f) => `<div class="stats__disc" title="${esc(f.artist)} – ${esc(f.title)}">
        ${img(f.cover)}<span data-src="${esc(f.source)}">${esc(src(f.source))}</span></div>`).join("")}</div></section>`));
  }
  pane.append(el(`<p class="set__help">${esc(t("statsCounted", lang))} ${esc(L.since
    ? `${t("listenSince", lang)} ${new Date(L.since).toLocaleDateString(lang === "nb" ? "nb-NO" : "en-GB")}.`
    : t("listenNone", lang))}</p>`));
  // A cover that will not load becomes a plain tile, never a broken-image glyph.
  pane.querySelectorAll("img").forEach((i) => {
    i.addEventListener("error", () => i.replaceWith(el(`<span class="stats__noart"></span>`)), { once: true });
  });
  return pane;
}

function panel(ctx: AdminContext): HTMLElement {
  const s = ctx.settings, lang = s.lang;
  const tabs = [
    ["stats", t("tabStats", lang)],
    ["sound", t("tabSound", lang)],
    ["sources", t("tabSources", lang)],
    ["shelves", t("tabShelves", lang)],
    ["look", t("tabLook", lang)],
    ["device", t("tabDevice", lang)],
    ["lang", t("tabLang", lang)],
  ] as const;

  const root = el(`<section class="stage admin">
    <header class="admin__head">
      <h1 class="admin__title">${esc(t("title", lang))}</h1>
      <button class="btn admin__close" aria-label="${esc(t("close", lang))}"><span class="admin__close-x">✕</span></button>
    </header>
    <div class="admin__body"><nav class="admin__tabs"></nav><div class="admin__pane"></div></div>
    <p class="admin__foot">${esc(t("notStored", lang))}</p>
  </section>`);

  root.querySelector(".admin__close")!.addEventListener("click", ctx.onClose);
  const nav = root.querySelector(".admin__tabs")!;
  for (const [id, label] of tabs) {
    const b = el(`<button class="admin__tab" aria-pressed="${id === ctx.tab}">${esc(label)}</button>`);
    if (id === ctx.tab) b.dataset.on = "1";
    b.addEventListener("click", () => ctx.onTab(id));
    nav.append(b);
  }

  const pane = root.querySelector(".admin__pane")!;
  const set = ctx.onChange;

  if (ctx.tab === "stats") {
    pane.append(statsPane(ctx));
  } else if (ctx.tab === "sound") {
    // A fact, not a control. The slider that used to be here read 50 no matter what the
    // server enforced, which made the one safety number in the product the least trustworthy
    // thing on the screen.
    pane.append(row(t("ceiling", lang), t("ceilingHelp", lang),
      el(`<span class="device__value">${s.volumeCeiling}</span>`)));
    pane.append(el(`<p class="set__help">${esc(t("ceilingRO", lang))}</p>`));
    pane.append(row(t("startVol", lang), "", el(`<span class="device__value">${s.volumeStart}</span>`)));
    pane.append(row(t("speaker", lang), t("speakerHelp", lang), playerPicker(ctx)));
    pane.append(row(t("studio", lang), t("studioHelp", lang),
      toggle(s.studioEnabled ? "På / On" : "Av / Off", s.studioEnabled, (v) => set({ studioEnabled: v }))));
    if (s.studioEnabled) {
      pane.append(row(t("studioRecord", lang), t("studioRecordHelp", lang), choice(
        [
          { value: "mix" as const, label: t("recMix", lang) },
          { value: "duck" as const, label: t("recDuck", lang) },
          { value: "pause" as const, label: t("recPause", lang) },
        ], s.studioRecordMode, (v) => set({ studioRecordMode: v }))));
      if (s.studioRecordMode === "duck") {
        pane.append(row(t("duckBy", lang), t("duckByHelp", lang), choice(
          ([25, 50, 75] as const).map((n) => ({ value: n, label: `${n} %` })),
          s.studioDuckPercent, (v) => set({ studioDuckPercent: v }))));
      }
    }
  } else if (ctx.tab === "sources") {
    /**
     * Only the sources the server can actually act on are controls. The rest are drawn as
     * "not built yet", because a toggle that stores a value nothing reads is a lie the parent
     * has no way of catching — and this screen has now shipped two of those.
     *
     * `sourcesAvailable` comes from the server, so this list cannot drift from what the
     * curation worker really does.
     */
    const can = s.sourcesAvailable ?? { listenbrainz: true, lastfm: true, deezer: true, charts: true };
    const notYet = t("notBuilt", lang);
    const g = el(`<div class="chips"></div>`);
    const src = (key: "listenbrainz" | "lastfm" | "deezer", label: string) =>
      can[key] === false
        ? unavailable(label, notYet)
        : toggle(label, s.sources[key], (v) => set({ sources: { ...s.sources, [key]: v } }));

    g.append(src("listenbrainz", "ListenBrainz"));
    g.append(src("lastfm", "Last.fm"));
    g.append(src("deezer", "Deezer"));
    pane.append(row(t("curation", lang), t("curationHelp", lang), g));
    if (Object.values(can).some((v) => v === false)) {
      pane.append(el(`<p class="set__help">${esc(t("notBuiltHelp", lang))}</p>`));
    }
    pane.append(row(t("charts", lang), t("chartsHelp", lang),
      can.charts === false
        ? unavailable(t("notBuilt", lang), notYet)
        : toggle(s.sources.charts ? "På / On" : "Av / Off", s.sources.charts,
            (v) => set({ sources: { ...s.sources, charts: v } }))));
  } else if (ctx.tab === "shelves") {
    pane.append(row(t("trickle", lang), t("trickleHelp", lang),
      choice([0, 1, 2, 3].map((n) => ({ value: n, label: String(n) })), s.tricklePerDay, (v) => set({ tricklePerDay: v }))));
  } else if (ctx.tab === "look") {
    pane.append(row(t("theme", lang), t("themeHelp", lang), choice(
      ctx.themes.map((th) => ({ value: th.id, label: th.label })), s.theme, (v) => set({ theme: v }))));
    pane.append(row(t("rotation", lang), t("rotationHelp", lang), choice(
      [
        { value: "off" as const, label: t("rotOff", lang) },
        { value: "15m" as const, label: t("rot15", lang) },
        { value: "1h" as const, label: t("rot1h", lang) },
        { value: "1d" as const, label: t("rot1d", lang) },
      ], s.themeRotation, (v) => set({ themeRotation: v }))));
    pane.append(row(t("visualiser", lang), t("visualiserHelp", lang), choice(
      [
        { value: "off" as const, label: t("visOff", lang) },
        { value: "regnbue" as const, label: t("visRegnbue", lang) },
        { value: "signal" as const, label: t("visSignal", lang) },
        { value: "puls" as const, label: t("visPuls", lang) },
      ], s.visualiser, (v) => set({ visualiser: v }))));
    pane.append(row(t("numerals", lang), t("numeralsHelp", lang), choice(
      NUMERAL_FACES.map((f) => ({ value: f.id, label: f.label })), s.numeralFace, (v) => set({ numeralFace: v }))));
    const face = NUMERAL_FACES.find((f) => f.id === s.numeralFace)!;
    pane.append(el(`<div class="numeral-preview">
      <div class="numeral-preview__digits">1234567890</div>
      <p class="numeral-preview__note">${esc(face.note)}</p>
    </div>`));

    // The favourite mark. Shown as the shapes themselves rather than a list of names: the
    // parent is choosing a picture, and a row of words is not the thing being chosen.
    pane.append(row(t("favOff", lang), "",
      toggle(s.favouritesShown ? "På / On" : "Av / Off", s.favouritesShown, (v) => set({ favouritesShown: v }))));
    if (s.favouritesShown) {
      const picker = el(`<div class="marks"></div>`);
      for (const m of MARKS) {
        const name = m.label[lang === "nb" ? 0 : 1];
        const b = el(`<button class="marks__opt" aria-pressed="${m.id === s.favouriteMark}" aria-label="${esc(name)}">
          <span class="marks__glyph">${m.svg ?? `<span class="marks__bar"></span>`}</span>
          <span class="marks__name">${esc(name)}</span>
        </button>`);
        if (m.id === s.favouriteMark) b.dataset.on = "1";
        b.addEventListener("click", () => set({ favouriteMark: m.id }));
        picker.append(b);
      }
      pane.append(row(t("favMark", lang), t("favMarkHelp", lang), picker));
      pane.append(el(`<p class="set__help">${esc(markById(s.favouriteMark).note[lang === "nb" ? 0 : 1])}</p>`));
    }
  } else if (ctx.tab === "device") {
    pane.append(devicePane(ctx));
  } else {
    pane.append(row(t("language", lang), t("langHelp", lang), choice(
      [{ value: "nb" as const, label: "Norsk" }, { value: "en" as const, label: "English" }],
      s.lang, (v) => set({ lang: v }))));
  }

  return root;
}

export const adminView = (ctx: AdminContext): HTMLElement => (ctx.unlocked ? panel(ctx) : gate(ctx));
export { THEMES };
