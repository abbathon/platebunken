/**
 * The routes, plus the static page and the cover passthrough.
 *
 * Boundaries this file exists to hold, from ARCHITECTURE.md §5.1:
 *   /api/crate            the store, and only the store. Never Music Assistant.
 *   /admin, /api/review   the parent's review queue (§6). The ONLY way into the crate.
 *   /api/speaker/play     a uri the page already had. Never a search, never a browse. And
 *                         never without the play gate (playGate.ts), for either child.
 *   /api/speaker/players  the one call that asks MA what it has got — a PARENT surface.
 *   /imageproxy/*         cover bytes, so the page only ever talks to its own origin.
 *   /nrkart/<id>          NRK's own picture for an NRK station (nrkArt.ts), kept here, same reason.
 *   /api/pin              the open gate's only way onto a wall. Refused for an approval profile.
 *   /api/blocks           the parent's block list, for both children. Behind the parent's login.
 *   /api/search           the open gate's catalogue search, filtered here (openSearch.ts).
 *   /api/listen-shelves   the radio, podcasts and books a parent chose for a profile.
 *   /api/videos, /video/* his music videos, for VIDEO_PROFILE_ID only (videoRoutes.ts). The
 *                         Jellyfin stream is proxied here; the kiosk never sees Jellyfin.
 *
 * Every child route is scoped to one profile (`surfaceOf`, below). A request that names none
 * is the default profile and gets exactly what it got before profiles existed.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { Readable, pipeline } from "node:stream";
import { hostname, networkInterfaces } from "node:os";
import { config, maConfigured } from "./config.ts";
import { TooLarge, body, json, rawBody, routeOf } from "./http.ts";
import { pdfText } from "../ukeplan/pdftext.ts";
import { parseUkeplan } from "../ukeplan/parse.ts";
import { saveUkeplan } from "../store/ukeplan.ts";
import { planFor, skoleplanStatus } from "../store/skoleplan.ts";
import { NEW_GAMES, newGamesOn, setNewGame } from "../store/newGames.ts";
import { listUris } from "../store/songLists.ts";
import { playedAt, practiceState, practiceSummary, recordLeft, recordRound, type Round } from "../store/practice.ts";
import { confirmWeek, weeksToConfirm } from "../store/ukas.ts";
import { weekNow } from "../store/hylle.ts";
import { handleHylle, isHylleRoute } from "./hylleRoutes.ts";
import { staticServer } from "./static.ts";
import { cover, wireCrate } from "./crate.ts";
import { listenHistory, playedOften } from "../store/history.ts";
import { createLyrics } from "./lyrics.ts";
import { LEARN_WORDS } from "../ui/src/studio/games/learn/words.ts";
import { announce, createSpeech, noteLevel, type SpeechVoice } from "./speech.ts";
import { createPinGuard } from "./pinGuard.ts";
import { createKioskAdmin, isKioskAdminRoute, orderKiosk } from "./kioskAdmin.ts";
import { handleChat, isChatRoute, wakeFor } from "./chatRoutes.ts";
import { handleVideos, isVideoChildRoute, type VideoFeature } from "./videoRoutes.ts";
import { handleGames, isGamesChildRoute } from "./gamesRoutes.ts";
import { handleBedtime } from "./bedtime.ts";
import { handlePlaces } from "./places.ts";
import type { Romm } from "./romm.ts";
import { deviceCookie, deviceSecretSet, voiceRefused } from "./device.ts";
import { wireStats } from "./stats.ts";
import { appendPlay, crateAlphabetical, getAlbum, inCrate, recordPlay, reviewCounts, setManualFavourite, setSettings, settings as storedSettings, tracks as storedTracks } from "../store/crate.ts";
import { SKIPPED } from "./latestWins.ts";
import { getProfile, listProfiles, pin, type Profile } from "../store/profiles.ts";
import { block, blockList, blocks, unblock } from "../store/blocks.ts";
import { kioskGift, openGift, unwrapGift, wrapGift } from "./kioskGift.ts";
import { PARENT_SETTINGS, STUDIO_MIC_GAMES, load, load as loadSettings, save, wireSettings } from "./settings.ts";
import { createGameHold, createRecordGuard, studioActivity, type Pending } from "./studio.ts";
import { createStudioMonitor } from "./studioMonitor.ts";
import { handleStudioPads } from "./studioPads.ts";
import { policyFor } from "./gate.ts";
import { bindingCookie, cookie as cookieOf, requestedProfile, type Surface } from "./profile.ts";
import { wireDigest } from "./digest.ts";
import { decide, recommend, releaseNow, reopen, setInCrate, unapprove, wireCrateAdmin, wireReview } from "./review.ts";
import { requestAlbum, searchCatalogue } from "./manualAdd.ts";
import { adminHtml } from "./admin.ts";
import { cacheOne } from "./tracks.ts";
import * as speaker from "./speaker.ts";
import { ceilingFor, startFor } from "./ceiling.ts";
import { machineNow, machinesNow, parseKiosk, parseMachineReport, recordMachine } from "./machine.ts";
import { assignments, ownerOf, takenMessage } from "./assignments.ts";
import type { MassClient } from "../ma/client.ts";
import { HOME_FILE, TABLET_FILE, TABLET_PATH, TABLET_POLICY, TABLET_UNKNOWN, homeFor } from "./home.ts";
import { admit, openSearchAll } from "./openSearch.ts";
import { EMPTY_SHELVES } from "./listenShelves.ts";
import { createPlayGate, type PlayGate } from "./playGate.ts";
import { addToShelf, isShelf, removeFromShelf, shelfUriError, shelves as chosenShelves } from "../store/shelves.ts";
import { describeShelf, searchForShelf, shelvesRefused } from "./shelfAdmin.ts";
import { playlistStatus, previewPlaylist, searchPlaylists } from "./playlistAdmin.ts";
import { chartPlaylist, setChartPlaylist } from "../store/chart.ts";
import { CHART_LISTS, type createChartLists } from "./chartLists.ts";
import { replaceWallPlaylists, wallPlaylistEntries } from "../store/playlists.ts";
import { playlistRowsFor } from "./playlists.ts";
import { WORLD_MIN, setVerdenEnabled, verdenEnabled, worldRows } from "./world.ts";
import { handleSang, handleSangAdmin, isSangRoute } from "./sang.ts";
import { setSyngeEnabled, setSyngeLamps, setSyngeRefreng, setSyngeTones, syngeEnabled, syngeLamps, syngeRefreng, syngeTicked, syngeTones } from "./synge.ts";
import { setSynthenEnabled, synthenEnabled } from "./synthen.ts";
import { clearSongs } from "../store/studio.ts";
import { IDLE, nowFrom, queueState } from "./nowPlaying.ts";
import { diskNow } from "./disk.ts";
import { needsNow } from "./needs.ts";
import { metricsText } from "./metrics.ts";
import { LAPTOP_QUIET_MS, clientOf, noteLaptop } from "./pageSeen.ts";
import type { ContractReport } from "./maContract.ts";
import { ADMIN_COOKIE, createAdminSessions, newSecret } from "./adminSession.ts";
import { createAlarmRunner, type AlarmRunner } from "./alarmRunner.ts";
import { CHECK_HEADER, CHIME_PATH, createChime, type Chime } from "./chime.ts";
import { alarmChoice, alarmParent, isMediaUri, RING_MINUTES, setAlarmChoice, setAlarmParent } from "../alarm/store.ts";
import { commandState, isKioskName, queueCommand, takeCommand } from "./kioskCommands.ts";
import { createWeather, type Weather } from "./weather.ts";
import { createHaLights } from "./haLights.ts";
import { createRoomLight, type RoomLight } from "./roomLight.ts";
import { lightParent, setLightParent } from "../store/light.ts";
import { isRadioUri, NO_NRK_ART, type NrkArt } from "./nrkArt.ts";
import { handleHer, isHerRoute } from "./herRoutes.ts";
import { handleLight, isLightRoute, sendDrawing } from "./lightRoutes.ts";
import { NO_ROOMS, type Rooms } from "./rooms.ts";
import { createChartSource, type ChartSource } from "./chart.ts";
import { createAlbumLookup, type AlbumLookup } from "./albumLookup.ts";
import { useKeptTypes } from "./albumKind.ts";
import { createAlbumTracks } from "./albumTracks.ts";
import { createPlaylistSource, type PlaylistSource } from "./playlists.ts";
import { createCardSets, type CardSets } from "./cards.ts";
import { fromLabel, recordFound } from "../store/found.ts";
import { SEEK_STEP_SEC, seekStory } from "./storySeek.ts";
import { createSleepRunner, maSleepRoom, type SleepRunner } from "./sleepRunner.ts";
import { createStudioLight, type StudioLight } from "./studioLight.ts";
import {
  CHOP_MAX_BYTES, CLIP_MAX_BYTES, TRACK_MAX_S, chopAudio, clipAudio, clips as studioClips, saveClip, chopById, clearStudio, currentChop, saveChop, saveTrack, studioCounts, track as studioTrack,
  tracks as studioTracks, validEvents, validSlices,
  SONG_MAX_BYTES, STATE_MAX_BYTES, isSongKind, isStateKey, saveSong, setStudioState, songAudio, songs as studioSongs, studioState, validSongMeta, validState,
} from "../store/studio.ts";
// Bokstavbandet's letter sounds and his name's letters: an import of their own, to keep merges apart.
import {
  LETTER_MAX_BYTES, deleteLetter, isAudioType, isStudioLetter, letterAudio, letterSounds, nameLetters, saveLetter, setNameLetters,
} from "../store/studio.ts";

/**
 * A failure reaching Music Assistant is a 502 and a log line, never an exception that takes
 * the process down. The page treats every speaker call as fire-and-forget (principle 4: the
 * child never sees an error), so the only person this message can reach is the parent, and
 * the only place they will look is the log.
 */
function maFailed(res: ServerResponse, route: string, e: unknown): void {
  const message = (e as Error).message;
  console.error(`[speaker] ${route}: ${message}`);
  json(res, 502, { error: message });
}

/**
 * Which routes take a profile, and from where (docs/plans/2026-11-29-studio-and-sibling.md §5.3).
 *
 * Child routes are what a kiosk calls; they honour the kiosk's binding cookie. Parent routes
 * take only an explicit `?profile=`, so /admin means the default profile unless asked
 * otherwise. Routes in neither list — health, the device report, covers, the page — have no
 * profile at all.
 */
function surfaceOf(route: string): Surface | null {
  if (route === "/api/studio/admin" || route.startsWith("/api/studio/admin/") || route === "/api/gift/admin") return "parent";
  if (route.startsWith("/api/studio/")) return "child";
  if (route === "/api/crate" || route === "/api/played" || route === "/api/favourite" || route === "/api/stats"
    || route === "/api/settings" || route === "/api/gift" || route === "/api/profile" || route === "/api/pin"
    || route === "/api/search" || route === "/api/listen-shelves" || route === "/api/ukeplan" || route === "/api/weather" || route === "/api/history" || route === "/api/played-often" || route === "/api/lyrics" || isChatRoute(route) || route.startsWith("/api/spill") || route === "/api/bedtime" || route === "/api/steder"
    || route.startsWith("/api/speaker/") || route.startsWith("/api/alarm") || isHerRoute(route) || isSangRoute(route) || isLightRoute(route) || isVideoChildRoute(route) || isGamesChildRoute(route)) return "child";
  if (route.startsWith("/api/review") || route === "/api/profiles") return "parent";
  return null;
}

/**
 * Which routes take the parent's login (adminSession.ts): every parent route, and two that have
 * no profile and so are in neither list above.
 *
 *   /api/blocks          the fence round the open gate. Without the login, anyone on the LAN
 *                        could read it and take a block off again, and her kiosk has a keyboard.
 *   GET /api/device/report  names each kiosk's child (the profile label). The POST stays open:
 *                        it is the laptop's own timer, which has no login (machine.ts).
 */
function needsLogin(route: string, method: string): boolean {
  return surfaceOf(route) === "parent" || route === "/api/blocks" || route === "/api/blocks/remove"
    || (route === "/api/device/report" && method === "GET");
}

/**
 * What the routes below need from Music Assistant beyond the speaker module: a catalogue
 * search, the listening shelves and the queues. The tests pass a fake; the server passes
 * nothing, and gets the shared connection when MA is configured and null when it is not.
 */
/** What the routes use of MA. `player` is optional so a fake need not model players. */
type MaPick = Pick<MassClient, "command" | "queue"> & Partial<Pick<MassClient, "player">>;

/**
 * The answer to one of his transport taps (transport.ts). `skipped`: a newer tap took its
 * place before it was sent to Music Assistant; still a 200, the page has nothing to do.
 */
const sent = (r: void | { ended: boolean } | typeof SKIPPED): Record<string, unknown> =>
  r === SKIPPED ? { ok: true, skipped: true } : { ok: true, ...(r ?? {}) };

export interface AppDeps {
  /** The words to a song (lyrics.ts): a test gives its own, with a shorter wait. */
  lyrics?: ReturnType<typeof createLyrics>;
  ma?: () => Promise<MaPick>;
  /** Her weather (weather.ts). The server reads HA_URL, PLATEBUNKEN_HA_TOKEN and HA_WEATHER_ENTITY. */
  weather?: { get(): Promise<Weather | null> };
  /** A spoken word (speech.ts): his learning games and his premiere. Nothing is read aloud on her wall. The server reads HA_URL, PLATEBUNKEN_HA_TOKEN and HA_TTS_VOICE. */
  speech?: {
    configured: boolean;
    audioUrl(text: string, voice?: SpeechVoice | null): Promise<string | null>;
    /** The audio itself (the learning games' words); absent in tests that do not need it. */
    audio?(text: string, voice?: SpeechVoice | null): Promise<{ type: string; bytes: Uint8Array } | null>;
  };
  /** The alarm loop (alarmRunner.ts). index.ts makes one and ticks it; tests may leave it out. */
  alarm?: AlarmRunner;
  /** The alarm's chime (chime.ts), told here when Music Assistant fetches the file. */
  chime?: Chime;
  /**
   * What a profile may start (playGate.ts). index.ts makes one and hands the same one to the
   * alarm loop, so the alarm and the play button cannot disagree; tests may leave it out.
   */
  gate?: PlayGate;
  /** Her sleep timer's loop (sleepRunner.ts). index.ts makes one and ticks it; tests may leave it out. */
  sleep?: SleepRunner;
  /** The pop chart on her wall (chart.ts), kept between requests; the tests give it a clock. */
  chart?: ChartSource;
  /** The playlists on her wall (playlists.ts), and the album lookup they share with the chart (albumLookup.ts). */
  playlists?: PlaylistSource;
  /** Verden rundt's chart lists (world.ts), read apart from her shop's playlists. */
  world?: PlaylistSource;
  albums?: AlbumLookup;
  /** Our own chart playlists (chartLists.ts). */
  charts?: Pick<ReturnType<typeof createChartLists>, "status" | "now" | "tick" | "busy">;
  /** Samlekort's kept sets (cards.ts), asked through the albums' lane. */
  cards?: CardSets;
  /** The last Music Assistant check (maContract.ts), for /metrics. */
  contract?: () => ContractReport | null;
  /** The studio games' room light (studioLight.ts). The server reads HA_URL and PLATEBUNKEN_HA_TOKEN. */
  studioLight?: StudioLight;
  /** NRK's pictures for NRK's stations (nrkArt.ts). index.ts makes one; the tests' default has none. */
  nrk?: NrkArt;
  /** Her room light (roomLight.ts). index.ts makes one and ticks Fest; the default never runs Fest. */
  light?: RoomLight;
  /** The drawings of the rooms (rooms.ts), beside the store. Without: none. */
  rooms?: Rooms;
  /** Her chat's adults (telegram.ts). index.ts makes one when TELEGRAM_BOT_TOKEN is set; the default is off. */
  telegram?: { configured: boolean; link(code: string): string | null; nudge?(): Promise<void> };
  /** His music videos (videoRoutes.ts). index.ts makes them when Jellyfin is configured; the default is off. */
  videos?: VideoFeature | null;
  /** The games room's RomM (romm.ts, PROTOTYPE). index.ts makes one when ROMM_URL and ROMM_TOKEN are set; the default is off. */
  romm?: Romm | null;
}

export function createApp(db: DatabaseSync, deps: AppDeps = {}) {
  const serveStatic = staticServer(config.publicDir);
  const maFor: () => Promise<MaPick> | null =
    deps.ma ?? (() => (maConfigured() ? speaker.ma() : null));
  /** MA, or null when it is not configured or will not answer. Never throws. */
  const maOrNull = async () => { try { return (await maFor()) ?? null; } catch { return null; } };
  const gate = deps.gate ?? createPlayGate(db, maOrNull);
  const shelfCache = gate.shelves;
  const weather = deps.weather ?? createWeather(config.haWeather);
  const rooms = deps.rooms ?? NO_ROOMS;
  const light = deps.light ?? createRoomLight(db, createHaLights(config.haLights), { playing: () => false, rooms });
  const lyrics = deps.lyrics ?? createLyrics();
  const nrk = deps.nrk ?? NO_NRK_ART;
  const speech = deps.speech ?? createSpeech(config.haSpeech);
  const chime = deps.chime ?? createChime(config.serverUrl);
  const alarm = deps.alarm ?? createAlarmRunner(db, chime, gate);
  const sleep = deps.sleep ?? createSleepRunner(db, maSleepRoom(maOrNull));
  const albums = deps.albums ?? createAlbumLookup();
  // Record labels (albumKind.ts) read MA's type from what this lookup already keeps.
  useKeptTypes((uri) => albums.peek(uri)?.album_type);
  const chart = deps.chart ?? createChartSource(undefined, undefined, albums);
  const playlists = deps.playlists ?? createPlaylistSource(albums);
  const world = deps.world ?? createPlaylistSource(albums);
  const cards = deps.cards ?? createCardSets(albums);
  const albumTracks = createAlbumTracks(albums);
  const studioLight = deps.studioLight ?? createStudioLight(config.haLight);
  /**
   * A game that plays his record itself, or listens through the microphone: while one runs it
   * decides what the guard does, whatever the parent's mode, for as long as the page keeps
   * saying so (studio.ts, `createGameHold`): the record is paused until the game gives it back.
   */
  const gameHold = createGameHold();
  /** What the kiosk's studio hears, for /admin's monitor. In memory only. */
  const studioMonitor = createStudioMonitor();
  /** The learning games' words as Piper made them, by voice and word (`/api/studio/word`). */
  const wordClips = new Map<string, { type: string; bytes: Uint8Array }>();
  /** "Premiere" never twice in a row: the server remembers when it last ran. */
  let lastPremiereAt = 0;
  const notePin = createPinGuard(config.notePin);
  const kioskAdmin = createKioskAdmin(config.kioskAdminToken);
  /*
   * The parent's login (adminSession.ts). The signing secret lives in the store, created on
   * first use, under a key outside settings DEFAULTS: no route can read or write it.
   */
  const adminSessions = createAdminSessions({
    pin: config.notePin,
    secret: () => {
      const have = storedSettings(db).adminSecret;
      if (typeof have === "string" && have.length >= 32) return have;
      const made = newSecret();
      setSettings(db, { adminSecret: made });
      return made;
    },
  });
  const httpsOf = (req: IncomingMessage) => String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
  /** A profile's own voice from /admin, or null for the standard one (speech.ts). */
  const voiceOf = (profileId: string): SpeechVoice | null => {
    const s = load(db, profileId);
    return s.ttsVoice ? { voice: s.ttsVoice, speaker: s.ttsSpeaker } : null;
  };
  /** "Premiere": what the voice says before his loop plays on. No name: the repo carries none. */
  const PREMIERE_TEXT = "Og nå: en helt ny låt, rett fra studioet!";

  /**
   * The default profile is PROFILE_ID, as it has been since schema v1. `index.ts` makes sure
   * its row exists; the fallback is for a store that was opened without it, where the routes
   * must behave exactly as they did before profiles existed rather than answer 404.
   */
  const defaultProfile = (): Profile => getProfile(db, config.profile.id) ?? {
    id: config.profile.id, label: config.profile.label, gate: "approval", text: false, search: false, explicitFilter: "marked",
  };

  /** null when the request names a profile that does not exist. Never a silent fallback. */
  function profileFor(req: IncomingMessage, surface: Surface): Profile | null {
    const id = requestedProfile(req, surface);
    if (!id || id === config.profile.id) return defaultProfile();
    return getProfile(db, id);
  }

  /**
   * The studio's duck and pause (studio.ts). What it has done to the record is kept in the
   * store under `studioPending` — a key outside DEFAULTS, so a PUT to /api/settings can never
   * write it — and whatever the last run left behind is undone here, at boot, as soon as MA
   * answers: a restart is treated as "he stopped playing".
   */
  const recordGuard = createRecordGuard({
    settings: () => {
      const s = loadSettings(db);
      return { enabled: s.studioEnabled, mode: gameHold.mode(s.studioRecordMode, Date.now()), duckPercent: s.studioDuckPercent };
    },
    target: speaker.target,
    player: speaker.playerNow,
    setVolume: speaker.setPlayerVolume,
    pause: speaker.pausePlayer,
    resume: speaker.resumePlayer,
    // The guard acts on the default profile's speaker only, so its room's ceiling.
    ceiling: () => ceilingFor(db, config.profile.id),
    persist: (p) => setSettings(db, { studioPending: p }),
  });
  if (maConfigured()) recordGuard.recover((storedSettings(db).studioPending ?? null) as Pending | null);

  /* ── the parent's Device tab ───────────────────────────────────────────
   * `expected` is the address reserved for the kiosk on the router. A DHCP reservation that
   * silently failed presents as a machine that works today and is unreachable after the next
   * lease, and it is invisible from anywhere else — including from the router, which will
   * happily show a reservation that nothing is honouring.
   *
   * The address compared against it is the **client's**, not this host's. When the server ran
   * inside the Vite dev server it was on the laptop, so its own interfaces were the kiosk's;
   * now it is a container on the Docker host and its own address is a bridge address that has
   * nothing to do with the reservation. But the request in hand came FROM the kiosk, so
   * `remoteAddress` is the one number actually worth comparing — and it stays right wherever
   * this process is moved to next.
   */
  function device(req: IncomingMessage, profileId: string) {
    const serverAddresses = Object.values(networkInterfaces()).flat()
      .filter((n): n is NonNullable<typeof n> => !!n && n.family === "IPv4" && !n.internal)
      .map((n) => n.address);

    // Node reports an IPv4 client on a dual-stack socket as ::ffff:10.0.0.5.
    const client = (req.socket.remoteAddress ?? "").replace(/^::ffff:/, "") || null;
    const expected = config.kioskIp;

    return {
      hostname: hostname(),
      /** The machine looking at this page — the kiosk, when the kiosk is looking. */
      client,
      /** This server's own addresses. Informational: on the Docker host, a bridge address. */
      serverAddresses,
      expected,
      matches: expected && client ? client === expected : null,
      maHost: config.ma.host,
      /** The kiosk laptop as it last reported itself (machine.ts). null until it has. */
      machine: machineNow(Date.now(), profileId === config.profile.id ? null : profileId),
    };
  }

  /**
   * The older child pinning a record to her own wall (`pin()` in the store): `/api/pin`, and the
   * starter pack's records one by one (herRoutes.ts, `/api/starter`). The approval profile is
   * refused before anything is read: his crate has one door and this is not it. 403 rather than
   * 200-with-ok:false so a page cannot mistake the refusal for a hiccup.
   */
  function pinRecord(profile: Profile, uri: string, fromRaw: unknown): { status: number; body: Record<string, unknown> } {
    const profileId = profile.id;
    const policy = policyFor(profile.gate, profile.explicitFilter);
    if (!uri) return { status: 400, body: { ok: false, error: "no album uri" } };
    // Where she found it (store/found.ts): a crate's name, "søk", or nothing. Checked first.
    const from = fromLabel(fromRaw);
    if (!from.ok) return { status: 400, body: { ok: false, error: "from: a name of at most 40 characters" } };
    // A record she found in search is written down now, and then judged like any other.
    if (policy.gate !== "approval") admit(db, profileId, uri);
    if (!policy.maySelfPin(getAlbum(db, uri), blockList(db))) {
      return { status: 403, body: { ok: false, error: "not allowed on this wall" } };
    }
    const had = !!db.prepare(`SELECT 1 FROM approved WHERE profile_id = ? AND uri = ? AND withdrawn_at IS NULL AND position IS NOT NULL`).get(profileId, uri);
    const out = pin(db, profileId, uri);
    if (!out.ok) return { status: 403, body: out as unknown as Record<string, unknown> };
    // Already on her wall: its story stays the one it has.
    if (!had) try { recordFound(db, profileId, uri, from.from); } catch (e) { console.error(`[pin] story: ${(e as Error).message}`); }
    // The wall draws only records with a number line, same as his crate. Fetch it now,
    // not awaited; the half-hourly sweep is the retry.
    if (maConfigured()) void cacheOne(db, speaker.ma, uri);
    return { status: 200, body: out as unknown as Record<string, unknown> };
  }

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const route = routeOf(req.url);
    const method = req.method ?? "GET";

    try {
      /* ── whose request this is ───────────────────────────────────────
       * Resolved once, before any route. An unknown profile is a 404 rather than the default
       * profile: a kiosk bound to a typo shows the sleepy crate, not her brother's records, and
       * her plays never land in his numbers.
       */
      const surface = surfaceOf(route);

      // The home dashboard's kiosk routes, behind a key of their own (kioskAdmin.ts). Before the
      // parent's login, which neither opens them nor is opened by them.
      if (isKioskAdminRoute(route)) return await kioskAdmin(req, res, route, method);

      /* ── the parent's login ──────────────────────────────────────────
       * Every parent route (`needsLogin`) takes the /admin session cookie, or NOTE_PIN in
       * x-platebunken-pin (scripts, checks). Before anything else, so no answer depends on what
       * was asked.
       */
      if (route === "/api/review/session" && method === "GET") {
        return json(res, 200, { ok: adminSessions.valid(cookieOf(req, ADMIN_COOKIE)), pinSet: !!config.notePin });
      }
      if (route === "/api/review/login" && method === "POST") {
        const p = await body(req);
        const pin = notePin.check(p.pin);
        if (pin === "unset") return json(res, 503, { ok: false, error: "NOTE_PIN is not set on the server" });
        if (pin === "locked") return json(res, 429, { ok: false, error: "too many wrong PINs; try again in 15 minutes" });
        if (pin !== "ok") return json(res, 401, { ok: false, error: "wrong PIN" });
        res.setHeader("set-cookie", adminSessions.cookie(adminSessions.issue(), httpsOf(req)));
        return json(res, 200, { ok: true });
      }
      if (route === "/api/review/logout" && method === "POST") {
        res.setHeader("set-cookie", adminSessions.cleared(httpsOf(req)));
        return json(res, 200, { ok: true });
      }
      if (needsLogin(route, method) && !adminSessions.valid(cookieOf(req, ADMIN_COOKIE))) {
        // Only a PIN actually sent counts against the lockout: a phone whose cookie ran out
        // keeps polling, and that must not lock the parent out of logging in again.
        const sent = req.headers["x-platebunken-pin"];
        if (sent === undefined) {
          return json(res, config.notePin ? 401 : 503, { ok: false, error: config.notePin ? "not logged in" : "NOTE_PIN is not set on the server", login: true });
        }
        const pin = notePin.check(sent);
        if (pin === "unset") return json(res, 503, { ok: false, error: "NOTE_PIN is not set on the server" });
        if (pin === "locked") return json(res, 429, { ok: false, error: "too many wrong PINs; try again in 15 minutes" });
        if (pin !== "ok") return json(res, 401, { ok: false, error: "not logged in", login: true });
      }

      const profile = surface ? profileFor(req, surface) : defaultProfile();
      if (!profile) return json(res, 404, { ok: false, error: "unknown profile" });
      const profileId = profile.id;
      const isDefault = profileId === config.profile.id;
      const policy = policyFor(profile.gate, profile.explicitFilter);
      /** The speaker this profile plays to: the process-wide target for the default profile. */
      const player = () => (isDefault ? speaker.target() : load(db, profileId).playerId ?? "");
      /** This profile's room: VOLUME_CEILING, or its own (ceiling.ts). Every level below is under it. */
      const ceiling = () => ceilingFor(db, profileId);
      const sangCtx = () => ({
        db, req, res, route, method, profileId, player, ma: maOrNull,
        play: (uri: string) => {
          // At the volume it has: the child's own block, never above the room's ceiling.
          const out = player(), top = ceiling(), now = speaker.volumeNow(out);
          return speaker.play({ uri, songs: [uri], step: now === null ? undefined : Math.min(now, top), steps: top }, out, top);
        },
      });
      /**
       * Who else already plays to this speaker (assignments.ts, P5). Asked before Music
       * Assistant is, so a refusal never depends on whether MA happens to answer.
       */
      const takenBy = (id: string) => ownerOf(assignments(db, config.profile.id, speaker.target()), id, profileId);

      if (isSangRoute(route)) return handleSang(sangCtx());
      /* What she can do on her wall beyond playing and pinning (herRoutes.ts). Her home only. */
      if (await handleHer({
        db, req, res, route, method, profile, player, ceiling, ma: maOrNull, sleep, chart, playlists, world, albums, cards, albumTracks,
        pin: (uri, from) => pinRecord(profile, uri, from),
      })) return;

      /* The child's own lights, and the drawing of the room (lightRoutes.ts): her wall's, and his crate's once it is on. */
      if (await handleLight({ req, res, route, method, profile, light, rooms })) return;

      /* Her chat, and the parent's Meldinger (chatRoutes.ts). Her home only. */
      if (await handleChat({
        db, req, res, route, method, profile,
        telegram: deps.telegram ?? { configured: false, link: () => null },
        incoming: (pid) => { wakeFor(db, pid); },
      })) return;

      /* His music videos, and /admin → Videoer (videoRoutes.ts). VIDEO_PROFILE_ID only. */
      if (await handleVideos({ db, req, res, route, method, profile, videos: deps.videos ?? null })) return;

      /* Bedtime (bedtime.ts): when everything but the music sleeps, for each child. */
      if (await handleBedtime({ db, req, res, route, method, profile })) return;

      /* The family's own places on the map of Norway (places.ts). */
      if (await handlePlaces({ db, req, res, route, method, profile })) return;

      /* The games room (gamesRoutes.ts, PROTOTYPE): RomM's games, off per profile until /admin. */
      if (await handleGames({ db, req, res, route, method, profile, romm: deps.romm ?? null, serveStatic })) return;

      /* ── health ──────────────────────────────────────────────────────
       * Asks the app, not the port. A container whose socket is open but whose store will not
       * open is a container that must not be reported healthy — it will serve an empty crate,
       * which looks to a four-year-old exactly like all his music being gone.
       */
      if (route === "/healthz") {
        db.prepare("SELECT 1").get();
        return json(res, 200, { ok: true, canPlay: speaker.canPlay() });
      }

      /* Prometheus text for the infra repo's monitoring (metrics.ts). Counts only. */
      if (route === "/metrics" && method === "GET") {
        const text = metricsText({
          review: reviewCounts(db), contract: deps.contract?.() ?? null, disk: diskNow(),
          // Only while the laptop itself is there: one that is switched off has no page to miss.
          pages: machinesNow().flatMap((m) => (m.kiosk && m.page && m.heardSec !== null && m.heardSec * 1000 <= LAPTOP_QUIET_MS ? [{ kiosk: m.kiosk, ...m.page }] : [])),
        });
        res.writeHead(200, { "content-type": "text/plain; version=0.0.4; charset=utf-8", "cache-control": "no-store" });
        res.end(text);
        return;
      }

      /* ── the crate ───────────────────────────────────────────────────── */
      if (route === "/api/crate" && method === "GET") {
        return json(res, 200, wireCrate(db, profileId));
      }

      /**
       * He played a record. The *recent* and *most-played* shelves are built from this log and
       * from nothing else — there is no separate tracking, because what he played is what he
       * played. `recordPlay` refuses an album that is not in this profile's crate, so the
       * approval gate holds on the way back out too.
       */
      if (route === "/api/played" && method === "POST") {
        const payload = await body(req);
        const uri = String(payload.uri ?? "");
        if (!uri) return json(res, 400, { error: "no album uri" });
        // The track number is what makes a favourite possible. It is optional on the wire so
        // that a caller which genuinely does not know one records the album play regardless.
        const trackN = Number(payload.track);
        const n = Number.isFinite(trackN) ? trackN : null;
        if (policy.gate === "approval") {
          return json(res, 200, { ok: recordPlay(db, profileId, uri, n) });
        }
        // The open gate: a clean record she has not pinned still counts, because the parent's
        // digest has to see what she played. Anything the gate would not play is not logged.
        if (!policy.mayPlay(getAlbum(db, uri), blockList(db))) return json(res, 200, { ok: false });
        appendPlay(db, profileId, uri, n);
        return json(res, 200, { ok: true });
      }

      /** Whose wall this is, and what it may show. For her page, later; his page never asks. */
      if (route === "/api/profile" && method === "GET") {
        // Her wall is titled with her name ("Karis vegg"), so her answer carries the label. The
        // label comes from the environment or the parent's page, never from the repo. His
        // answer is left exactly as it was: the crate never shows a name.
        const base = { id: profile.id, gate: profile.gate, text: profile.text, search: profile.search, explicitFilter: profile.explicitFilter };
        return json(res, 200, profile.gate === "open-with-review" ? { ...base, label: profile.label } : base);
      }

      /**
       * The older child pinning a record to her own wall (`pin()` in the store). The approval
       * profile is refused before anything is read: his crate has one door and this is not it.
       * 403 rather than 200-with-ok:false so a page cannot mistake the refusal for a hiccup.
       */
      if (route === "/api/pin" && method === "POST") {
        const payload = await body(req);
        const out = pinRecord(profile, String(payload.uri ?? ""), payload.from);
        return json(res, out.status, out.body);
      }

      /**
       * A manual like, child-facing, no gate. Same shape as `/api/played`: a preference, not
       * a decision, so a malformed or failed request is a 400/500, never a reason to touch
       * anything else on the page. `setManualFavourite` gates on crate membership itself, so
       * this route does not need to check that a second time.
       */
      if (route === "/api/favourite" && method === "POST") {
        const payload = await body(req);
        const uri = String(payload.uri ?? "");
        const trackN = Number(payload.track);
        if (!uri || !Number.isInteger(trackN)) return json(res, 400, { ok: false, error: "uri and track required" });
        if (typeof payload.on !== "boolean") return json(res, 400, { ok: false, error: "on must be a boolean" });
        return json(res, 200, { ok: setManualFavourite(db, profileId, uri, trackN, payload.on) });
      }

      /*
       * Reload, restart Chromium or reboot, from /admin (kioskCommands.ts). The laptop pulls:
       * its freeze watch asks here once a minute. Only for a kiosk that has reported, so a
       * typo queues nothing. Queuing takes the parent's login; the pull is open, and hands out
       * only what a parent queued.
       */
      if (route === "/api/device/command" && method === "GET") {
        const kiosk = new URL(req.url ?? "/", "http://x").searchParams.get("kiosk");
        if (!isKioskName(kiosk)) return json(res, 400, { ok: false, error: "kiosk required" });
        noteLaptop(kiosk, clientOf(req));
        return json(res, 200, takeCommand(kiosk) ?? { command: null });
      }
      if (route === "/api/review/kiosk-command" && method === "POST") {
        const out = orderKiosk(await body(req));
        return json(res, out.status, out.body);
      }

      /**
       * The kiosk laptop reporting itself (machine.ts): battery, patch status, freeze
       * recoveries, every 15 minutes from a timer on the laptop. Unauthenticated like
       * /api/played: the worst a forged report can do is show the parent wrong numbers until
       * the next real one, and every field is validated to a number, a date or a version.
       */
      if (route === "/api/device/report" && method === "POST") {
        const payload = await body(req);
        const report = parseMachineReport(payload);
        if (!report) return json(res, 400, { ok: false, error: "battery or system required" });
        recordMachine(report, Date.now(), parseKiosk(payload));
        return json(res, 200, { ok: true });
      }

      if (route === "/api/device/report" && method === "GET") {
        // Every kiosk, each with the name of the child whose screen it is (default: his crate).
        // For /admin only: the names are why this takes the parent's login (`needsLogin`).
        const labels = new Map(listProfiles(db).map((p) => [p.id, p.label] as const));
        const machines = machinesNow().map((m) => {
          const pid = m.profile ?? (m.kiosk ? config.profile.id : null);
          return {
            ...m, profileLabel: pid ? labels.get(pid) ?? pid : null, default: pid === config.profile.id,
            command: m.kiosk ? commandState(m.kiosk) : null,
          };
        });
        return json(res, 200, { machine: machineNow(), machines });
      }

      /**
       * The listening numbers, for the parent: the settings screen on the device and /admin.
       * `?days=` is 7, 30 or 0 (all time). Read-only and built from the play log alone.
       */
      if (route === "/api/stats" && method === "GET") {
        const days = Number(new URL(req.url ?? "/", "http://localhost").searchParams.get("days") ?? 30);
        return json(res, 200, wireStats(db, profileId, days));
      }

      /* ── the review queue (§6) ────────────────────────────────────────
       * A parent surface, on a phone, once a day. It is the only path into the child's
       * crate, and the gate it goes through is `approve()` in the store — not anything here.
       */
      if (route === "/admin" && (method === "GET" || method === "HEAD")) {
        res.statusCode = 200;
        res.setHeader("content-type", "text/html; charset=utf-8");
        // Never cached. The queue is the whole point of the page, and a phone showing
        // yesterday's copy would have the parent deciding on albums already decided.
        res.setHeader("cache-control", "no-store");
        // This page is not for the child's browser and not for anyone's index.
        res.setHeader("x-robots-tag", "noindex, nofollow");
        res.setHeader("referrer-policy", "no-referrer");
        return void res.end(method === "HEAD" ? "" : adminHtml());
      }

      if (route === "/api/review" && method === "GET") {
        return json(res, 200, wireReview(db, profileId));
      }

      /* Does anything need the parent? The first lines of /admin (needs.ts). Read only. */
      if (route === "/api/review/needs" && method === "GET") {
        const videos = deps.videos?.importer.list().filter((v) => v.state === "til_godkjenning").length ?? 0;
        return json(res, 200, needsNow(db, { contract: deps.contract?.() ?? null, disk: diskNow(), videos }));
      }

      /** What an open-gate profile pinned and played lately, for the parent. Data only. */
      if (route === "/api/review/digest" && method === "GET") {
        const days = Number(new URL(req.url ?? "/", "http://localhost").searchParams.get("days") ?? 7);
        return json(res, 200, { ...wireDigest(db, profileId, days), practice: practiceSummary(db, profileId, days) });
      }

      /** The parent's list of profiles. Gates are changed with `pb profile`, never from here. */
      if (route === "/api/profiles" && method === "GET") {
        return json(res, 200, {
          profiles: listProfiles(db).map((p) => ({ ...p, default: p.id === config.profile.id, videos: !!deps.videos && deps.videos.profileId === p.id })),
        });
      }

      /* ── the block list (src/store/blocks.ts), for both children; the parent's (`needsLogin`) ── */
      if (route === "/api/blocks" && method === "GET") {
        return json(res, 200, { blocks: blocks(db) });
      }

      if (route === "/api/blocks" && method === "POST") {
        const payload = await body(req);
        const kind = String(payload.kind ?? "");
        if (kind !== "artist" && kind !== "album") {
          return json(res, 400, { ok: false, error: "kind must be artist or album" });
        }
        try {
          const b = block(db, {
            kind,
            artist: String(payload.artist ?? ""),
            title: typeof payload.title === "string" ? payload.title : null,
            uri: typeof payload.uri === "string" ? payload.uri : null,
          });
          return json(res, 200, { ok: true, block: b });
        } catch (e) {
          return json(res, 400, { ok: false, error: (e as Error).message });
        }
      }

      if (route === "/api/blocks/remove" && method === "POST") {
        const payload = await body(req);
        const kind = String(payload.kind ?? "");
        const key = String(payload.key ?? "");
        if ((kind !== "artist" && kind !== "album") || !key) {
          return json(res, 400, { ok: false, error: "kind and key required" });
        }
        return json(res, 200, { ok: unblock(db, kind, key) });
      }

      /**
       * Put approved albums on the grid now instead of waiting for the morning.
       *
       * The parent overriding the trickle on purpose. Same `release()` the trickle uses, so
       * positions come from one place; and it stamps the day, so the automatic release will
       * not also fire today.
       */
      if (route === "/api/review/release" && method === "POST") {
        const payload = await body(req);
        const count = payload.count === undefined ? 1 : Number(payload.count);
        return json(res, 200, releaseNow(db, profileId, count));
      }

      if (route === "/api/review/decide" && method === "POST") {
        const payload = await body(req);
        const uri = String(payload.uri ?? "");
        const decision = String(payload.decision ?? "");
        if (!uri) return json(res, 400, { ok: false, error: "no album uri" });
        if (decision !== "approved" && decision !== "rejected") {
          return json(res, 400, { ok: false, error: "decision must be approved or rejected" });
        }
        const out = decide(db, profileId, uri, decision);
        /**
         * Fetch the number line now, while the parent is standing here.
         *
         * `release()` will not give a position to an album whose tracks are not cached, so
         * without this a ✓ would put the album in a queue that only the half-hourly sweep
         * drains. Deliberately not awaited and deliberately not part of `decide()`: the
         * decision is recorded whether or not Music Assistant answers, and `review.ts` does
         * not talk to MA at all — the sweep is the retry, this is only the fast path.
         */
        if (out.ok && decision === "approved" && maConfigured()) {
          void cacheOne(db, speaker.ma, uri);
        }
        // 200 either way: `ok:false` with a reason is the page's own error path, and a
        // rejected decision is a normal answer rather than a broken request.
        return json(res, 200, out);
      }

      /** Take back a ✓ before the record has a position (review.ts `unapprove`). */
      if (route === "/api/review/unapprove" && method === "POST") {
        const payload = await body(req);
        const uri = String(payload.uri ?? "");
        if (!uri) return json(res, 400, { ok: false, error: "no album uri" });
        return json(res, 200, unapprove(db, profileId, uri));
      }

      if (route === "/api/review/reopen" && method === "POST") {
        const payload = await body(req);
        const uri = String(payload.uri ?? "");
        if (!uri) return json(res, 400, { ok: false, error: "no album uri" });
        return json(res, 200, reopen(db, uri));
      }

      /** The parent's view of his grid, and taking a record off it or putting it back. */
      if (route === "/api/review/crate" && method === "GET") {
        return json(res, 200, wireCrateAdmin(db, profileId));
      }

      if (route === "/api/review/crate" && method === "POST") {
        const payload = await body(req);
        const uri = String(payload.uri ?? "");
        if (!uri) return json(res, 400, { ok: false, error: "no album uri" });
        if (typeof payload.inCrate !== "boolean") return json(res, 400, { ok: false, error: "inCrate must be a boolean" });
        return json(res, 200, setInCrate(db, profileId, uri, payload.inCrate));
      }

      if (route === "/api/review/recommend" && method === "POST") {
        const payload = await body(req);
        const uri = String(payload.uri ?? "");
        if (!uri) return json(res, 400, { ok: false, error: "no album uri" });
        if (typeof payload.recommended !== "boolean") {
          return json(res, 400, { ok: false, error: "recommended must be a boolean" });
        }
        return json(res, 200, recommend(db, profileId, uri, payload.recommended));
      }

      /**
       * The parent asking for one specific album by name, rather than waiting for the seed
       * playlist or the curation worker to think of it (§5, `manualAdd.ts`). Behind the same
       * `/api/review/*` prefix as the rest of the queue because it feeds the same gate —
       * `requestAlbum` only ever calls `suggest()`, never `approve()`.
       */
      if (route === "/api/review/search" && method === "GET") {
        if (!maConfigured()) {
          return json(res, 503, { error: "MA_HOST or MA_TOKEN is not configured", results: [] });
        }
        const q = new URL(req.url ?? "/", "http://localhost").searchParams.get("q") ?? "";
        try {
          return json(res, 200, { results: await searchCatalogue(db, await speaker.ma(), profileId, q) });
        } catch (e) {
          console.error(`[request] search: ${(e as Error).message}`);
          return json(res, 502, { error: (e as Error).message, results: [] });
        }
      }

      /**
       * Her school plan (plan §7). The parent posts the school's PDF as it came, every two
       * weeks; it is read here (src/ukeplan/) and kept per profile (store/ukeplan.ts). Only an
       * open-gate profile has a wall to show it on. The PDF itself is not kept.
       */
      if (route === "/api/review/ukeplan" && method === "POST") {
        if (profile.gate !== "open-with-review") return json(res, 409, { ok: false, error: "only a profile with a wall takes a school plan" });
        const pdf = await rawBody(req, 8 * 1024 * 1024);
        if (!pdf) return json(res, 413, { ok: false, error: "the PDF is larger than 8 MB" });
        const plan = parseUkeplan(pdfText(pdf));
        if (!plan) return json(res, 422, { ok: false, error: "found no timetable in that PDF" });
        const stored = saveUkeplan(db, profile.id, plan);
        return json(res, 200, {
          ok: true, weeks: plan.weeks, days: plan.days.length, homework: plan.homework.length,
          events: plan.messages.filter((m) => m.event).map((m) => m.event), kept: stored.weeks,
        });
      }

      /** What Home Assistant has sent of the school's plan (store/skoleplan.ts), for the line in /admin. */
      if (route === "/api/review/ukeplan" && method === "GET") return json(res, 200, { sent: skoleplanStatus(db, profile.id) });

      /**
       * The games on her wall (plan §8): her stars and what the next round is made from
       * (store/practice.ts), the week's practice once a parent has confirmed it (store/ukas.ts),
       * a finished round, and the minutes of one she left. Only a profile with a wall plays; the
       * crate has no games and is not asked.
       */
      // `sleeps`: a page from before bedtime.ts, not loaded again yet, puts the games to sleep at 19 unless told not to.
      if (route === "/api/spill" && method === "GET") {
        if (profile.gate !== "open-with-review") return json(res, 200, { stars: {} });
        return json(res, 200, { ...practiceState(db, profile.id), sleeps: false, ukas: weekNow(db, profile.id), on: newGamesOn(db, profile.id) });
      }
      if ((route === "/api/spill/round" || route === "/api/spill/left") && method === "POST") {
        if (profile.gate !== "open-with-review") return json(res, 409, { ok: false });
        const p = await body(req);
        const at = playedAt(p.ago), base = { game: String(p.game ?? ""), subject: String(p.subject ?? ""), level: Number(p.level), seconds: Number(p.seconds) };
        if (route === "/api/spill/left") {
          const kept = recordLeft(db, profile.id, base, at);
          return json(res, kept ? 200 : 400, { ok: kept });
        }
        const ok = recordRound(db, profile.id, {
          ...base, right: Number(p.right), asked: Number(p.asked), top: p.top === true,
          id: typeof p.id === "string" ? p.id : undefined,
          missed: Array.isArray(p.missed) ? (p.missed as Round["missed"]) : [], known: Array.isArray(p.known) ? (p.known as string[]) : [],
        }, at);
        return json(res, ok ? 200 : 400, ok ? { ok, ...practiceState(db, profile.id) } : { ok });
      }

      if (route === "/api/ukeplan" && method === "GET") {
        if (profile.gate !== "open-with-review") return json(res, 200, null);
        return json(res, 200, planFor(db, profile.id));
      }

      /**
       * Her weather, for "Hva skjer i dag?". Only her home asks; his crate gets null without
       * Home Assistant being asked anything. null too when HA is not configured or is away.
       */
      if (route === "/api/weather" && method === "GET") {
        if (homeFor(profile) !== "veggen") return json(res, 200, null);
        return json(res, 200, await weather.get());
      }

      /** "Hva spilte jeg?" (store/history.ts): her own listening, newest first. Only her home asks. */
      /*
       * Records she keeps coming back to that are not on her wall (store/history.ts, 0.9.43):
       * a quiet tile on her wall, "Spilt 4 dager", whose page has "Ta med hjem". Never a question.
       */
      if (route === "/api/played-often" && method === "GET") {
        if (homeFor(profile) !== "veggen") return json(res, 200, { items: [] });
        const policy = policyFor(profile.gate, profile.explicitFilter);
        const items = playedOften(db, profileId).filter((r) => policy.maySelfPin(getAlbum(db, r.album), blockList(db)))
          .map((r) => ({ uri: r.album, title: r.albumTitle, artist: r.artist, cover: cover(r.coverProxyId), days: r.days }));
        return json(res, 200, { items });
      }
      if (route === "/api/history" && method === "GET") {
        if (homeFor(profile) !== "veggen") return json(res, 200, { items: [] });
        const items = listenHistory(db, profileId, 40).map(({ coverProxyId, ...h }) => ({ ...h, cover: cover(coverProxyId) }));
        return json(res, 200, { items });
      }

      if (route === "/api/review/request" && method === "POST") {
        if (!maConfigured()) {
          return json(res, 503, { ok: false, error: "MA_HOST or MA_TOKEN is not configured" });
        }
        const payload = await body(req);
        const uri = String(payload.uri ?? "");
        const provider = String(payload.provider ?? "");
        const itemId = String(payload.itemId ?? "");
        const title = String(payload.title ?? "");
        if (!uri || !provider || !itemId || !title) {
          return json(res, 400, { ok: false, error: "uri, provider, itemId and title required" });
        }
        const year = Number.isFinite(Number(payload.year)) ? Number(payload.year) : null;
        const explicit = typeof payload.explicit === "boolean" ? payload.explicit : null;
        const coverProxyId = typeof payload.coverProxyId === "string" ? payload.coverProxyId : null;
        try {
          const out = await requestAlbum(db, await speaker.ma(), profileId, {
            uri, provider, itemId, artist: String(payload.artist ?? ""), title, year, explicit, coverProxyId,
          }, undefined, true);
          return json(res, 200, out);
        } catch (e) {
          return json(res, 502, { ok: false, error: (e as Error).message });
        }
      }

      /**
       * Her search (openSearch.ts). Refused outright for a profile whose search switch is off
       * or whose gate is the approval gate, before Music Assistant is asked anything: his crate
       * has one door, and a result list would be a second one.
       */
      if (route === "/api/search" && method === "GET") {
        if (policy.gate === "approval" || !profile.search) return json(res, 403, { results: [] });
        const q = new URL(req.url ?? "/", "http://localhost").searchParams.get("q") ?? "";
        const client = await maOrNull();
        // Nothing to search with is an empty answer, not an error: the child never sees one.
        if (!client) return json(res, 200, { results: [] });
        try {
          const pinned = new Set(crateAlphabetical(db, profileId).map((a) => a.uri));
          // Albums (`results`), songs and artists, each through the gate (openSearch.ts).
          return json(res, 200, await openSearchAll(db, client, profileId, policy, q, pinned));
        } catch (e) {
          console.error(`[search] ${(e as Error).message}`);
          return json(res, 200, { results: [] });
        }
      }

      /**
       * The radio, podcasts and books a parent chose (store/shelves.ts), as MA describes them
       * now. Empty, never an error, when nothing is chosen or MA cannot say: the page hides a
       * shelf with nothing on it. Only her home has these shelves; his crate never asks.
       */
      if (route === "/api/listen-shelves" && method === "GET") {
        if (homeFor(profile) !== "veggen") return json(res, 200, EMPTY_SHELVES);
        const chosen = chosenShelves(db, profileId);
        if (!chosen.radio.length && !chosen.podcast.length && !chosen.audiobook.length) return json(res, 200, EMPTY_SHELVES);
        const shelves = await shelfCache.get(profileId, await maOrNull(), chosen);
        // NRK's own picture beside MA's (nrkArt.ts); `cover` stays as MA gives it.
        const radio = await Promise.all(shelves.radio.map(async (it) => {
          const brand = await nrk.brandFor(it.title);
          return brand ? { ...it, brand } : it;
        }));
        return json(res, 200, { ...shelves, radio });
      }

      /**
       * What is on this profile's speaker now, for her now-playing bar. From the queue MA last
       * pushed (nowPlaying.ts): no round trip, and idle whenever anything is missing.
       */
      if (route === "/api/speaker/now" && method === "GET") {
        const out = player();
        const client = out ? await maOrNull() : null;
        if (!client) return json(res, 200, IDLE);
        const coverFor = (uri: string) => getAlbum(db, uri)?.coverProxyId ?? null;
        // With the speaker's own level, also when nothing is on: her volume bar follows it (a parent's phone, the alarm).
        const now = { ...nowFrom(client.queue(out), Date.now() / 1000, coverFor), volume: client.player?.(out)?.volume_level ?? null, ceiling: ceiling() };
        // A station of NRK's gets the picture her shelf shows, from what is already kept.
        const brand = now.uri && isRadioUri(now.uri) ? nrk.peek(now.title) : null;
        // The rule /api/pin will use (pinRecord), asked before: her page offers only what will hang.
        const mayHang = now.album && now.uri && policy.maySelfPin(getAlbum(db, now.uri), blockList(db));
        return json(res, 200, { ...now, ...(brand ? { brand } : {}), ...(mayHang ? { mayHang: true } : {}) });
      }

      /**
       * The words to what plays on her speaker now (lyrics.ts). Her home asks, and his in Synge. null when
       * nothing plays, MA is away, or LRCLIB has nothing for the song: the page then says so.
       */
      if (route === "/api/lyrics" && method === "GET") {
        if (homeFor(profile) !== "veggen" && !syngeEnabled(db, profileId)) return json(res, 200, null);
        const out = player();
        const client = out ? await maOrNull() : null;
        const media = client?.queue(out)?.current_item?.media_item ?? null;
        if (!client || !media?.uri) return json(res, 200, null);
        return json(res, 200, await lyrics.forTrack(client, media));
      }

      /*
       * What plays on a kiosk's speaker now, for the parent, and the three things worth doing
       * about it from a phone: pause, carry on, or turn it down. Volume goes through the same
       * `levelFor` as the child's own button, so the room's ceiling holds here too.
       */
      if (route === "/api/review/now" && method === "GET") {
        const out = player();
        const client = out ? await maOrNull() : null;
        const coverFor = (uri: string) => getAlbum(db, uri)?.coverProxyId ?? null;
        // From the same client as the queue, not speaker.playerNow: that one opens its own MA.
        const volume = (client && out ? client.player?.(out)?.volume_level : null) ?? null;
        return json(res, 200, {
          now: client ? nowFrom(client.queue(out), Date.now() / 1000, coverFor) : IDLE,
          speaker: out ? (load(db, profileId).playerName ?? out) : null,
          reachable: client !== null,
          volume, ceiling: ceiling(),
        });
      }
      if (route === "/api/review/now" && method === "POST") {
        const out = player();
        const client = out ? await maOrNull() : null;
        if (!out || !client) return json(res, 200, { ok: false, error: out ? "Music Assistant is not reachable" : "no speaker chosen for this kiosk" });
        const p = await body(req);
        try {
          if (p.action === "pause") await client.command("players/cmd/pause", { player_id: out });
          else if (p.action === "resume") {
            // play_pause is the command this project has watched work (speaker.resumePlayer); it
            // is a toggle, so it is sent only to a paused queue — a second tap never pauses.
            if (queueState(client.queue(out), Date.now() / 1000) !== "paused") return json(res, 200, { ok: true, unchanged: true });
            await client.command("players/cmd/play_pause", { player_id: out });
          }
          else if (p.action === "volume") {
            const level = speaker.levelFor(p.step, p.steps, ceiling());
            if (level === null) return json(res, 400, { ok: false, error: "step and steps required" });
            await client.command("players/cmd/volume_set", { player_id: out, volume_level: level });
            return json(res, 200, { ok: true, level });
          } else return json(res, 400, { ok: false, error: "action must be pause, resume or volume" });
          return json(res, 200, { ok: true });
        } catch (e) {
          return json(res, 200, { ok: false, error: (e as Error).message });
        }
      }

      /*
       * The alarm clock (plan §6). Her wall reads the state and her own choice, and sends the
       * two buttons; the time, on/off, days and ring length are the parent's (/admin, and HA
       * over MQTT later), behind the login above.
       */
      if (route === "/api/review/alarm" && method === "GET") {
        return json(res, 200, { ...alarmParent(db, profileId), ...alarm.view(profileId), ringMinutes: RING_MINUTES });
      }
      if (route === "/api/review/alarm" && method === "PUT") {
        setAlarmParent(db, profileId, await body(req));
        await alarm.tick();
        return json(res, 200, { ...alarmParent(db, profileId), ...alarm.view(profileId), ringMinutes: RING_MINUTES });
      }

      /*
       * Her room light, the parent's part (store/light.ts, plan §10): which HA lights are hers,
       * her moods, Lysstyring and Fest tillatt. Behind the login like every /api/review route.
       * GET also lists HA's lights for the picker; the ids are shown to the parent only.
       */
      if (route === "/api/review/light" && method === "GET") {
        const drawing = rooms.of(profileId);
        return json(res, 200, { ...lightParent(db, profileId), drawing: drawing && { v: drawing.v, lamps: drawing.lamps }, candidates: await light.all().catch(() => null), scenes: await light.scenes().catch(() => null) });
      }
      // The drawing itself, so the parent sees which lamp is which before the child does.
      if (route === "/api/review/room" && method === "GET") {
        const drawing = rooms.of(profileId);
        return drawing ? sendDrawing(res, drawing) : json(res, 404, { ok: false, error: "no drawing" });
      }
      if (route === "/api/review/light" && method === "PUT") {
        const stored = setLightParent(db, profileId, await body(req));
        light.refresh();
        return json(res, 200, stored);
      }

      /*
       * Her listening shelves from /admin (shelfAdmin.ts): what is on them, MA's search for the
       * shelf's kind, add and remove. Same rule as `pb profile --shelf`: open-with-review only.
       */
      if (route === "/api/review/shelves" && method === "GET") {
        const refused = shelvesRefused(profile, config.profile.id);
        if (refused) return json(res, 409, { ok: false, error: refused });
        const chosen = chosenShelves(db, profileId);
        const client = await maOrNull();
        return json(res, 200, {
          radio: await describeShelf(client, chosen.radio),
          podcast: await describeShelf(client, chosen.podcast),
          audiobook: await describeShelf(client, chosen.audiobook),
          ma: client !== null,
        });
      }
      if (route === "/api/review/shelves/search" && method === "GET") {
        const refused = shelvesRefused(profile, config.profile.id);
        if (refused) return json(res, 409, { ok: false, error: refused });
        const params = new URL(req.url ?? "/", "http://x").searchParams;
        const kind = params.get("kind") ?? "";
        if (!isShelf(kind)) return json(res, 400, { ok: false, error: "kind must be radio, podcast or audiobook" });
        return json(res, 200, { results: await searchForShelf(await maOrNull(), kind, (params.get("q") ?? "").slice(0, 100)) });
      }
      if (route === "/api/review/shelves" && method === "POST") {
        const refused = shelvesRefused(profile, config.profile.id);
        if (refused) return json(res, 409, { ok: false, error: refused });
        const p = await body(req);
        const kind = String(p.kind ?? ""), uri = String(p.uri ?? ""), action = String(p.action ?? "");
        if (!isShelf(kind)) return json(res, 400, { ok: false, error: "kind must be radio, podcast or audiobook" });
        if (action !== "add" && action !== "remove") return json(res, 400, { ok: false, error: "action must be add or remove" });
        const bad = action === "add" ? shelfUriError(kind, uri) : null;
        if (bad) return json(res, 400, { ok: false, error: bad });
        const list = action === "add" ? addToShelf(db, profileId, kind, uri) : removeFromShelf(db, profileId, kind, uri);
        return json(res, 200, { ok: true, [kind]: list });
      }
      /*
       * Her playlists from /admin (playlistAdmin.ts, 0.9.43): the list with how each stands in
       * her shop now, MA's search for playlists, one playlist's preview, and the whole list
       * saved at once (order, row names, headings). Same rule as `pb profile --playlist`.
       */
      if (route === "/api/review/playlists" && method === "GET") {
        const refused = shelvesRefused(profile, config.profile.id);
        if (refused) return json(res, 409, { ok: false, error: refused });
        const entries = wallPlaylistEntries(db, profileId);
        const uris = entries.map((e) => e.uri);
        const lists = uris.length ? await playlists.lists(maOrNull, uris) : [];
        const pinned = new Set(crateAlphabetical(db, profileId).map((a) => a.uri));
        const rows = await playlistRowsFor(db, profileId, policyFor(profile.gate, profile.explicitFilter), uris, lists, pinned);
        return json(res, 200, {
          topplista: chartPlaylist(db, profileId),
          list: entries.map((e, i) => ({
            uri: e.uri, label: e.label, group: e.group ?? null, name: lists[i]?.name ?? null,
            songs: lists[i]?.tracks.length ?? null, records: rows[i]?.items.length ?? 0,
            status: playlistStatus(!!lists[i], rows[i]?.items.length ?? 0),
          })),
        });
      }
      /* Our own chart playlists (chartLists.ts, 0.9.44): how each stands, and "make them now". */
      if (route === "/api/review/charts" && method === "GET") {
        // Per list, for the profile asked about: its records after her filter, and whether
        // Verden rundt shows it (world.ts). From what the room last read; MA is not asked.
        const lists = deps.charts?.status() ?? [];
        const read = lists.filter((l) => l.uri);
        const kept = world.peek(read.map((l) => l.uri!));
        const pinned = new Set(crateAlphabetical(db, profileId).map((a) => a.uri));
        const rows = await worldRows(db, profileId, policy, read.map((l, i) => ({ cc: l.cc, list: kept[i] })), pinned);
        const by = new Map(rows.map((r) => [r.cc, r.records]));
        return json(res, 200, {
          lists: lists.map((l) => ({ ...l, records: by.get(l.cc) ?? null, shown: (by.get(l.cc) ?? 0) >= WORLD_MIN })),
          busy: deps.charts?.busy() ?? false, worldMin: WORLD_MIN,
          verden: homeFor(profile) === "veggen" ? verdenEnabled(db, profileId) : null,
        });
      }
      if (route === "/api/review/charts" && method === "POST") {
        if (!deps.charts) return json(res, 503, { ok: false, error: "the chart lists are not running" });
        const p = await body(req);
        const only = Array.isArray(p.only) ? (p.only as unknown[]).map(String).filter((c) => CHART_LISTS.some((l) => l.cc === c)) : undefined;
        // One list by hand, or else only those that are due: never all forty in one go, and no
        // list moves to another weekday (chartLists.ts).
        void (only && only.length ? deps.charts.now(only.slice(0, 1)) : deps.charts.tick());
        return json(res, 202, { ok: true });
      }
      /* Verden rundt (world.ts) on her wall: off until a parent turns it on. */
      if (route === "/api/review/verden" && method === "PUT") {
        if (homeFor(profile) !== "veggen") return json(res, 409, { ok: false, error: "Verden rundt is only on her wall" });
        const p = await body(req);
        if (typeof p.enabled !== "boolean") return json(res, 400, { ok: false, error: "enabled: true or false" });
        setVerdenEnabled(db, profileId, p.enabled);
        return json(res, 200, { ok: true, enabled: verdenEnabled(db, profileId) });
      }
      /*
       * The games on her wall: the new ones are off until a parent ticks them (store/newGames.ts). When they
       * sleep is bedtime.ts, with everything else.
       */
      if (route === "/api/review/spill") {
        if (homeFor(profile) !== "veggen") return json(res, 409, { ok: false, error: "the games are only on her wall" });
        if (method === "PUT") {
          const p = await body(req);
          if (typeof p.on !== "boolean" || !setNewGame(db, profileId, p.game, p.on)) return json(res, 400, { ok: false, error: "game: one of the new ones, on: true or false" });
        }
        const on = newGamesOn(db, profileId);
        return json(res, 200, { ok: true, games: NEW_GAMES.map((g) => ({ ...g, on: on.includes(g.id) })) });
      }
      /* "Ukas øving" (store/ukas.ts): what the school plan proposes for the week, and the parent's yes to it. */
      if (route === "/api/review/ukas" && (method === "GET" || method === "PUT")) {
        if (profile.gate !== "open-with-review") return json(res, 409, { ok: false, error: "the games are only on her wall" });
        if (method === "PUT") {
          const p = await body(req);
          const said = confirmWeek(db, profileId, { monday: String(p.monday ?? ""), tables: p.tables, words: p.words });
          if (!said.ok) return json(res, 400, said);
        }
        return json(res, 200, { ok: true, weeks: weeksToConfirm(db, profileId) });
      }
      /* "Ukas hylle" (hylleRoutes.ts): what the parent puts beside the week's practice. */
      if (isHylleRoute(route)) {
        if (homeFor(profile) !== "veggen") return json(res, 409, { ok: false, error: "the shelf is only on her wall" });
        return handleHylle({ db, req, res, route, method, profileId });
      }
      /* "Sangstjerner" (sang.ts): which of the prepared songs this child has. */
      if (route === "/api/review/sang") {
        return handleSangAdmin(sangCtx());
      }
      /* Synge (synge.ts), karaoke on both kiosks: off until a parent turns it on, and the recordings. */
      if (route === "/api/review/synge") {
        if (method === "PUT") {
          const p = await body(req);
          const { enabled, lamps, tones, refreng } = p, sent = [enabled, lamps, tones, refreng].filter((x) => x !== undefined);
          if (!sent.length || sent.some((x) => typeof x !== "boolean")) return json(res, 400, { ok: false, error: "enabled, lamps, tones, refreng: true or false" });
          if (typeof enabled === "boolean") setSyngeEnabled(db, profileId, enabled);
          if (typeof lamps === "boolean") setSyngeLamps(db, profileId, lamps);
          if (typeof tones === "boolean") setSyngeTones(db, profileId, tones);
          if (typeof refreng === "boolean") setSyngeRefreng(db, profileId, refreng);
        } else if (method === "DELETE") clearSongs(db, profileId);
        return json(res, 200, { ok: true, enabled: syngeTicked(db, profileId), lamps: syngeLamps(db, profileId), tones: syngeTones(db, profileId), refreng: syngeRefreng(db, profileId), songs: studioSongs(db, profileId, "syng").length, locked: deviceSecretSet(db, profileId) });
      }
      /* Synthen (synthen.ts), the instrument room on her wall: off until a parent turns it on. */
      if (route === "/api/review/synthen") {
        if (homeFor(profile) !== "veggen") return json(res, 409, { ok: false, error: "Synthen is only on her wall" });
        if (method === "PUT") {
          const p = await body(req);
          if (typeof p.enabled !== "boolean") return json(res, 400, { ok: false, error: "enabled: true or false" });
          setSynthenEnabled(db, profileId, p.enabled);
        }
        return json(res, 200, { ok: true, enabled: synthenEnabled(db, profileId) });
      }
      /* The playlist behind her Topplista (store/chart.ts), as `pb profile --chart set` sets it. */
      if (route === "/api/review/topplista" && method === "PUT") {
        const refused = shelvesRefused(profile, config.profile.id);
        if (refused) return json(res, 409, { ok: false, error: refused });
        const p = await body(req);
        try {
          setChartPlaylist(db, profileId, typeof p.uri === "string" && p.uri ? p.uri : null);
          return json(res, 200, { ok: true, topplista: chartPlaylist(db, profileId) });
        } catch (e) {
          return json(res, 400, { ok: false, error: (e as Error).message });
        }
      }
      if (route === "/api/review/playlists/search" && method === "GET") {
        const refused = shelvesRefused(profile, config.profile.id);
        if (refused) return json(res, 409, { ok: false, error: refused });
        const q = (new URL(req.url ?? "/", "http://x").searchParams.get("q") ?? "").slice(0, 100);
        return json(res, 200, { results: await searchPlaylists(await maOrNull(), q) });
      }
      if (route === "/api/review/playlists/preview" && method === "GET") {
        const refused = shelvesRefused(profile, config.profile.id);
        if (refused) return json(res, 409, { ok: false, error: refused });
        const uri = new URL(req.url ?? "/", "http://x").searchParams.get("uri") ?? "";
        const p = await previewPlaylist(await maOrNull(), uri);
        return p ? json(res, 200, p) : json(res, 404, { ok: false, error: "Music Assistant could not give this playlist" });
      }
      if (route === "/api/review/playlists" && method === "PUT") {
        const refused = shelvesRefused(profile, config.profile.id);
        if (refused) return json(res, 409, { ok: false, error: refused });
        // The list twice, fifty rows of an address, a name and a heading: over the 8 KiB of the other routes.
        const p = await body(req, 64 * 1024);
        if (!Array.isArray(p.list)) return json(res, 400, { ok: false, error: "list must be an array" });
        // `base` is the list the change was made to. An old tab would otherwise put its old list
        // back over newer choices; it gets the list as it is, and makes its change to that.
        const plain = (l: unknown) => JSON.stringify((Array.isArray(l) ? l : [null]).map((e) => [e?.uri, e?.label || null, e?.group || null]));
        const entries = wallPlaylistEntries(db, profileId);
        if (plain(p.base) !== plain(entries)) {
          return json(res, 409, { ok: false, stale: true, error: "Lista er endret et annet sted. Last siden på nytt.", list: entries });
        }
        try {
          const list = (p.list as unknown[]).map((e) => {
            const o = (e ?? {}) as Record<string, unknown>;
            return { uri: String(o.uri ?? ""), label: typeof o.label === "string" ? o.label : null, group: typeof o.group === "string" ? o.group : null };
          });
          return json(res, 200, { ok: true, list: replaceWallPlaylists(db, profileId, list) });
        } catch (e) {
          return json(res, 400, { ok: false, error: (e as Error).message });
        }
      }
      /* ── the alarm on her wall (alarmRunner.ts) ──────────────────────────── */
      if (route === "/api/alarm" && method === "GET") {
        const p = alarmParent(db, profileId);
        return json(res, 200, { enabled: p.enabled, time: p.time, days: p.days, ...alarm.view(profileId), choice: alarmChoice(db, profileId) });
      }
      if (route === "/api/alarm/choice" && method === "PUT") {
        const patch = await body(req);
        // What wakes a child is something their speaker will play, so it passes the same gate
        // as the play button (playGate.ts) before it is stored: for him, a record in his crate. Refused whole: nothing of the patch is
        // kept. The alarm asks again when it rings, for what is blocked in between.
        if (isMediaUri(patch.source) && !(await gate.mayStart(profile, patch.source))) {
          return json(res, 403, { ok: false, error: policy.gate === "approval" ? "not in this crate" : "not allowed on this wall" });
        }
        return json(res, 200, { ok: true, choice: setAlarmChoice(db, profileId, patch) });
      }
      if ((route === "/api/alarm/snooze" || route === "/api/alarm/stop") && method === "POST") {
        const ok = await alarm.press(profileId, route.endsWith("snooze") ? "snooze" : "stop");
        return json(res, 200, { ok, ...alarm.view(profileId) });
      }

      /* ── settings ─────────────────────────────────────────────────────── */
      if (route === "/api/settings" && method === "GET") {
        return json(res, 200, wireSettings(db, profileId));
      }

      if (route === "/api/settings" && method === "PUT") {
        const patch = await body(req);
        // The parent's switches take the parent's login, like every route under /api/review
        // (settings.ts, PARENT_SETTINGS). A PIN is checked only when one is sent, so a kiosk
        // that never sends one cannot run into the lockout.
        if (PARENT_SETTINGS.some((k) => k in patch) && !adminSessions.valid(cookieOf(req, ADMIN_COOKIE))) {
          const sent = req.headers["x-platebunken-pin"];
          const pin = sent === undefined ? "none" : notePin.check(sent);
          if (pin === "locked") return json(res, 429, { ok: false, error: "too many wrong PINs; try again in 15 minutes" });
          if (pin !== "ok") return json(res, 401, { ok: false, error: "not logged in", login: true });
        }
        // The speaker is a setting like any other, but it also has to take effect NOW rather
        // than at the next boot, so the write and the live switch happen together. Another
        // profile's speaker is validated and stored, never switched to: the process-wide target
        // is the default profile's (speaker.ts, `playerName`).
        if (typeof patch.playerId === "string" && patch.playerId) {
          const id = patch.playerId;
          const owner = takenBy(id);
          if (owner) return json(res, 409, { error: takenMessage(owner) });
          const named = await (isDefault ? speaker.setTarget(id) : speaker.playerName(id)).catch(() => null);
          patch.playerName = named;
          if (!named) {
            return json(res, 400, { error: "unknown player" });
          }
        }
        save(db, patch, profileId);
        // A lower limit holds from now, not from the next press.
        if ("volumeLimit" in patch) {
          const out = player(), at = speaker.volumeNow(out);
          if (at !== null && at > ceiling()) await speaker.setPlayerVolume(out, ceiling()).catch((e) => console.error(`[volume] limit: ${(e as Error).message}`));
        }
        // A speaker that changed hands: what was open on the old one is closed as its owner's.
        if (typeof patch.playerId === "string" && patch.playerId) speaker.reassignListens();
        // A studio switch or a new mode puts the record back at once, rather than leaving it
        // ducked or paused under rules that no longer apply.
        if (Object.keys(patch).some((k) => k.startsWith("studio"))) recordGuard.reset();
        // Return the whole settled state, not an echo of the patch: the store validates on the
        // way out, so this is what the page will actually get next time it asks.
        return json(res, 200, wireSettings(db, profileId));
      }

      /* ── his present (kioskGift.ts) ───────────────────────────────────────
       * His kiosk's alone, like the studio: 404 for any other profile (her kiosk has its own,
       * /api/onboarding). GET asks whether a present is waiting; POST { opened: true } is him
       * opening it, which switches on what was inside and answers with the settings it left.
       * /api/gift/admin is the parent's (surfaceOf, needsLogin): GET what is wrapped, POST
       * { wrap: ["studio", "videos"] } to wrap, { wrap: false } to take it away unopened.
       */
      if (route === "/api/gift" || route === "/api/gift/admin") {
        if (!isDefault) return json(res, 404, { ok: false, error: "no present for this profile" });
        if (route === "/api/gift/admin") {
          if (method === "POST") {
            const p = await body(req);
            if (p.wrap === false) unwrapGift(db);
            else {
              const out = wrapGift(db, p.wrap);
              if (!out.ok) return json(res, 400, out);
              recordGuard.reset();
            }
          } else if (method !== "GET") return json(res, 405, { ok: false });
          return json(res, 200, { ok: true, ...kioskGift(db) });
        }
        if (method === "POST") {
          const p = await body(req);
          // The pad was plugged in and the present is up: light his screen if it had gone dark
          // (the kiosk's `wake`, taken within a minute), never over a command the parent queued.
          if (p.shown === true) {
            const k = kioskGift(db).wrapped ? machinesNow().find((m) => m.kiosk && (m.profile ?? config.profile.id) === profileId)?.kiosk : undefined;
            if (k && commandState(k)?.state !== "waiting") queueCommand(k, "wake");
            return json(res, 200, { ok: true, woke: !!k });
          }
          if (p.opened !== true) return json(res, 400, { ok: false, error: "opened: true or shown: true" });
          const out = openGift(db);
          if (out.opened) recordGuard.reset();
          return json(res, 200, { ok: true, opened: out.opened, settings: wireSettings(db, profileId) });
        }
        if (method !== "GET") return json(res, 405, { ok: false });
        const g = kioskGift(db);
        return json(res, 200, { ok: true, gift: !!g.wrapped, items: g.items });
      }

      /* ── the studio ──────────────────────────────────────────────────────
       * The page says he is playing (at most every half second) or has stopped. The guard
       * decides whether that means anything — nothing at all unless the studio is on and the
       * mode is duck or pause — so this answers 200 either way, and the page never waits on it.
       *
       * The studio is his (the default profile's): the record guard acts on his speaker, the
       * games read his settings. Every child route under /api/studio/ is a 404 for any other
       * profile, so her kiosk can neither pause his record nor keep chops and tracks of its own.
       * The parent's /api/studio/admin* is not a child route (surfaceOf) and is not affected.
       */
      if (surface === "child" && route.startsWith("/api/studio/") && !isDefault) {
        return json(res, 404, { ok: false, error: "no studio for this profile" });
      }
      // His voice (songs, takes, his own sounds on the pads): his own kiosk alone, once it has a key.
      if (route.startsWith("/api/studio/songs") && voiceRefused(db, profileId, req)) {
        return json(res, 403, { ok: false, error: "not this kiosk" });
      }
      /*
       * The learning games' words (Telletromma, Bokstavbandet): Piper's audio for one of the
       * words in studio/games/learn/words.ts and no other, for the page to play on its own
       * clock through the studio's sound. Kept here once made (59 short clips at most, per
       * voice), so HA is asked once per word per server run. 404 when there is no voice or
       * neither game is on (the page then stops asking and counts in chimes); 502 when HA
       * failed this time (the page asks again next game).
       */
      if (route === "/api/studio/word" && method === "GET") {
        const s = loadSettings(db);
        if (!s.studioEnabled || !s.studioGames.some((g) => g === "telle" || g === "bokstav") || !speech.configured || !speech.audio) {
          return json(res, 404, { ok: false });
        }
        const text = new URL(req.url ?? "/", "http://localhost").searchParams.get("text") ?? "";
        if (!LEARN_WORDS.has(text)) return json(res, 400, { ok: false, error: "not one of the games' words" });
        const voice = voiceOf(profileId);
        const key = `${voice?.voice ?? ""}|${voice?.speaker ?? ""}|${text}`;
        const clip = wordClips.get(key) ?? await speech.audio(text, voice);
        if (!clip) return json(res, 502, { ok: false });
        wordClips.set(key, clip);
        res.statusCode = 200;
        res.setHeader("content-type", clip.type);
        res.setHeader("cache-control", "private, max-age=86400");
        res.end(clip.bytes);
        return;
      }
      /*
       * Bokstavbandet's letter SOUNDS ("sss"), recorded by the parent in /admin (a speech voice
       * can only say the name), and the letters of his name, which come first in the game's
       * queue. His kiosk reads them; like the words, a 404 unless the studio and the game are on.
       * The parent's side is /api/studio/admin/letters…: list, record, hear, delete, and the name.
       */
      {
        /** One letter's sound, by its (URL-encoded) letter: as it was recorded, with its type. */
        const sendLetter = (enc: string): void => {
          let letter = "";
          try { letter = decodeURIComponent(enc); } catch { /* not a letter */ }
          const a = isStudioLetter(letter) ? letterAudio(db, profileId, letter) : null;
          if (!a) return json(res, 404, { ok: false });
          // Re-recorded under the same URL: the page asks with ?v=<madeAt>, so a day's cache is safe.
          res.writeHead(200, { "content-type": a.type, "content-length": a.audio.length, "cache-control": "private, max-age=86400" });
          res.end(a.audio);
        };
        const letterRoute = route === "/api/studio/letters" || route === "/api/studio/name-letters" || route.startsWith("/api/studio/letter/");
        if (letterRoute && method === "GET") {
          const s = loadSettings(db);
          if (!s.studioEnabled || !s.studioGames.includes("bokstav")) return json(res, 404, { ok: false });
          if (route === "/api/studio/letters") return json(res, 200, { letters: letterSounds(db, profileId) });
          if (route === "/api/studio/name-letters") return json(res, 200, { letters: nameLetters(db, profileId) });
          return sendLetter(route.slice("/api/studio/letter/".length));
        }
        if (route === "/api/studio/admin/letters" && method === "GET") {
          return json(res, 200, { letters: letterSounds(db, profileId), nameLetters: nameLetters(db, profileId) });
        }
        if (route === "/api/studio/admin/name-letters" && method === "PUT") {
          const p = await body(req);
          if (typeof p.name !== "string" || p.name.length > 200) return json(res, 400, { ok: false, error: "name" });
          return json(res, 200, { ok: true, letters: setNameLetters(db, profileId, p.name) });
        }
        if (route.startsWith("/api/studio/admin/letters/")) {
          const enc = route.slice("/api/studio/admin/letters/".length);
          if (method === "GET") return sendLetter(enc);
          let letter = "";
          try { letter = decodeURIComponent(enc); } catch { /* checked below */ }
          if (!isStudioLetter(letter)) return json(res, 400, { ok: false, error: "letter" });
          if (method === "DELETE") return json(res, 200, { ok: true, deleted: deleteLetter(db, profileId, letter) });
          if (method === "PUT") {
            const type = (req.headers["content-type"] ?? "").trim();
            if (!isAudioType(type)) return json(res, 400, { ok: false, error: "type" });
            if (Number(req.headers["content-length"] ?? 0) > LETTER_MAX_BYTES) return json(res, 413, { ok: false, error: "too long" });
            const audio = await rawBody(req, LETTER_MAX_BYTES);
            if (!audio || audio.length === 0) return json(res, 400, { ok: false, error: "audio" });
            return json(res, 200, { ok: true, letter: saveLetter(db, profileId, letter, type, audio) });
          }
        }
      }
      if (route === "/api/studio/activity" && method === "POST") {
        const payload = await body(req);
        // The decisions are studio.ts's (studioActivity): late claims from an ended run are
        // dropped, only a game the parent switched on may claim, a claim that changes the mode
        // makes the guard look again, and a heartbeat is not a report.
        const s = loadSettings(db);
        studioActivity(payload, {
          hold: gameHold, guard: recordGuard, games: s.studioGames, micGames: STUDIO_MIC_GAMES,
          canPlay: speaker.canPlay(), parents: s.studioRecordMode, now: Date.now(),
        });
        return json(res, 200, { ok: true });
      }

      /*
       * The games' room light and "Premiere" (plan §9b). Both only for a game the parent switched
       * on, on a light the parent chose; both answer 200 whatever HA does, because the page must
       * never wait on, or show, a light.
       */
      if (route === "/api/studio/light" && method === "POST") {
        const s = loadSettings(db);
        const p = await body(req);
        if (!s.studioEnabled || !s.studioLight || !s.studioGames.includes("premiere")) return json(res, 200, { ok: false });
        if (p.restore === true) await studioLight.restore(s.studioLight);
        else if (typeof p.level === "number") studioLight.level(s.studioLight, p.level);
        return json(res, 200, { ok: true });
      }
      if (route === "/api/studio/premiere" && method === "POST") {
        const s = loadSettings(db);
        if (!s.studioEnabled || !s.studioGames.includes("premiere")) return json(res, 200, { ok: false });
        if (Date.now() - lastPremiereAt < 20 * 60_000) return json(res, 200, { ok: false, reason: "not twice in a row" });
        lastPremiereAt = Date.now();
        const out = player();
        const client = out ? await maOrNull() : null;
        const url = client ? await speech.audioUrl(PREMIERE_TEXT, voiceOf(profileId)) : null;
        const ok = url !== null && client !== null && await announce(client, out, url, noteLevel(null, 7, ceiling()));
        if (s.studioLight) void studioLight.party(s.studioLight);
        return json(res, 200, { ok });
      }

      /*
       * His chop and his tracks (store/studio.ts, plan §9). The chop's audio is the record's own,
       * cut on the kiosk: it is kept here for him and served back only to his own kiosk.
       */
      if (route === "/api/studio/chop" && method === "GET") {
        return json(res, 200, { chop: currentChop(db, profileId) });
      }
      if (route === "/api/studio/chop" && method === "POST") {
        const q = new URL(req.url ?? "/", "http://x").searchParams;
        const rate = Number(q.get("rate"));
        if (!Number.isInteger(rate) || rate < 8000 || rate > 192000) return json(res, 400, { ok: false, error: "rate" });
        const pcm = await rawBody(req, CHOP_MAX_BYTES);
        if (!pcm || pcm.length < 2 || pcm.length % 2) return json(res, 400, { ok: false, error: "audio" });
        let parsed: unknown = null;
        try { parsed = JSON.parse(q.get("slices") ?? ""); } catch { /* checked below */ }
        const slices = validSlices(parsed, pcm.length / 2);
        if (!slices) return json(res, 400, { ok: false, error: "slices" });
        return json(res, 200, { ok: true, chop: saveChop(db, profileId, rate, slices, pcm) });
      }
      {
        const m = /^\/api\/studio\/chop\/([\w-]{1,64})\.pcm$/.exec(route);
        if (m && method === "GET") {
          const pcm = chopAudio(db, profileId, m[1]!);
          if (!pcm) return json(res, 404, { ok: false });
          // A chop never changes once made: its id names one recording.
          res.writeHead(200, { "content-type": "application/octet-stream", "content-length": pcm.length, "cache-control": "private, max-age=31536000, immutable" });
          res.end(pcm);
          return;
        }
      }
      /*
       * His clips: the bits he asked to hear again (‹ on the JP-1). The record's own audio, a few
       * seconds each, kept here for him and served back only to his own kiosk, like the chop.
       */
      if (route === "/api/studio/clips" && method === "GET") {
        return json(res, 200, { clips: studioClips(db, profileId) });
      }
      if (route === "/api/studio/clips" && method === "POST") {
        const q = new URL(req.url ?? "/", "http://x").searchParams;
        const rate = Number(q.get("rate"));
        if (!Number.isInteger(rate) || rate < 8000 || rate > 192000) return json(res, 400, { ok: false, error: "rate" });
        const bpmRaw = q.get("bpm");
        const bpm = bpmRaw === null || bpmRaw === "" ? null : Number(bpmRaw);
        if (bpm !== null && !(bpm >= 40 && bpm <= 240)) return json(res, 400, { ok: false, error: "tempo" });
        const album = q.get("album");
        const albumUri = album && album.length <= 300 ? album : null;
        const pcm = await rawBody(req, CLIP_MAX_BYTES);
        if (!pcm || pcm.length < rate || pcm.length % 2) return json(res, 400, { ok: false, error: "audio" });
        return json(res, 200, { ok: true, clip: saveClip(db, profileId, { rate, bpm, albumUri }, pcm) });
      }
      {
        const m = /^\/api\/studio\/clips\/([\w-]{1,64})\.pcm$/.exec(route);
        if (m && method === "GET") {
          const c = clipAudio(db, profileId, m[1]!);
          if (!c) return json(res, 404, { ok: false });
          res.writeHead(200, { "content-type": "application/octet-stream", "content-length": c.pcm.length, "x-rate": String(c.rate), "cache-control": "private, max-age=31536000, immutable" });
          res.end(c.pcm);
          return;
        }
      }
      // His own sounds on the pads, kept one for each pad, and the parent's list of them (studioPads.ts).
      if (route.startsWith("/api/studio/") && await handleStudioPads({ db, req, res, route, method, profileId })) return;
      /*
       * His songs (Syng med) and his voice takes (Bandet), with their audio: raw mono s16 like a
       * clip, `?kind=` and `?rate=`, the page's few words about it in `?meta=` (JSON). Kept for
       * him, his newest few of each (store/studio.ts SONGS_KEPT), served back only to his kiosk.
       */
      if (route === "/api/studio/songs" && method === "GET") {
        const kind = new URL(req.url ?? "/", "http://x").searchParams.get("kind");
        if (!isSongKind(kind)) return json(res, 400, { ok: false, error: "kind" });
        return json(res, 200, { songs: studioSongs(db, profileId, kind) });
      }
      if (route === "/api/studio/songs" && method === "POST") {
        const q = new URL(req.url ?? "/", "http://x").searchParams;
        const kind = q.get("kind");
        if (!isSongKind(kind)) return json(res, 400, { ok: false, error: "kind" });
        const rate = Number(q.get("rate"));
        if (!Number.isInteger(rate) || rate < 8000 || rate > 192000) return json(res, 400, { ok: false, error: "rate" });
        const meta = validSongMeta(q.get("meta"));
        if (!meta) return json(res, 400, { ok: false, error: "meta" });
        const pcm = await rawBody(req, SONG_MAX_BYTES);
        // At least half a second: a song is never shorter than that.
        if (!pcm || pcm.length < rate || pcm.length % 2) return json(res, 400, { ok: false, error: "audio" });
        return json(res, 200, { ok: true, song: saveSong(db, profileId, { kind, rate, meta }, pcm) });
      }
      {
        const m = /^\/api\/studio\/songs\/([\w-]{1,64})\.pcm$/.exec(route);
        if (m && method === "GET") {
          const a = songAudio(db, profileId, m[1]!);
          if (!a) return json(res, 404, { ok: false });
          res.writeHead(200, { "content-type": "application/octet-stream", "content-length": a.pcm.length, "x-rate": String(a.rate), "cache-control": "private, max-age=31536000, immutable" });
          res.end(a.pcm);
          return;
        }
      }
      /*
       * What the studio remembers between visits, by name: his band ('band') and the kit on
       * each bank ('kits'). A JSON object, replaced whole; PUT or POST (a page closing sends
       * POST with keepalive). Nothing else is the page's to write here.
       */
      if (route === "/api/studio/state") {
        const key = new URL(req.url ?? "/", "http://x").searchParams.get("key");
        if (method === "GET") {
          if (!isStateKey(key)) return json(res, 400, { ok: false, error: "key" });
          return json(res, 200, { key, value: studioState(db, profileId, key) });
        }
        if (method === "PUT" || method === "POST") {
          if (!isStateKey(key)) return json(res, 400, { ok: false, error: "key" });
          const raw = await rawBody(req, STATE_MAX_BYTES);
          if (!raw) return json(res, 413, { ok: false, error: "too big" });
          const value = validState(raw.toString("utf8"));
          if (!value) return json(res, 400, { ok: false, error: "value" });
          setStudioState(db, profileId, key, value);
          return json(res, 200, { ok: true });
        }
      }
      if (route === "/api/studio/tracks" && method === "GET") {
        return json(res, 200, { tracks: studioTracks(db, profileId) });
      }
      if (route === "/api/studio/tracks" && method === "POST") {
        const t = await body(req, 512 * 1024);
        const lengthS = Number(t.lengthS), bpm = Number(t.bpm);
        if (!(lengthS > 0 && lengthS <= TRACK_MAX_S) || !(bpm >= 40 && bpm <= 240)) return json(res, 400, { ok: false, error: "length or tempo" });
        const events = validEvents(t.events, lengthS);
        if (!events || events.length === 0) return json(res, 400, { ok: false, error: "events" });
        const chopId = typeof t.chopId === "string" ? t.chopId : null;
        return json(res, 200, { ok: true, track: saveTrack(db, profileId, { chopId, bpm, lengthS, events }) });
      }
      {
        const m = /^\/api\/studio\/tracks\/([\w-]{1,64})$/.exec(route);
        if (m && method === "GET") {
          const t = studioTrack(db, profileId, m[1]!);
          if (!t) return json(res, 404, { ok: false });
          // The chop its bank-2 hits play: the page fetches its audio by id when it is not the current one.
          return json(res, 200, { track: t, chop: t.chopId ? chopById(db, profileId, t.chopId) : null });
        }
      }
      /*
       * What the kiosk's studio hears (studioMonitor.ts). The kiosk reports its cables,
       * microphones and latency, and raw MIDI only while /admin is asking.
       */
      if (route === "/api/studio/monitor" && method === "POST") {
        if (!loadSettings(db).studioEnabled) return json(res, 200, { ok: false, monitor: false });
        return json(res, 200, { ok: true, ...studioMonitor.report(await body(req, 32_768)) });
      }
      if (route === "/api/studio/admin/monitor" && method === "GET") {
        return json(res, 200, studioMonitor.watch());
      }

      // The parent's view of it, and the one way to clear it (/admin → Oppsett → Studio).
      if (route === "/api/studio/admin" && method === "GET") {
        return json(res, 200, { ...studioCounts(db, profileId), locked: deviceSecretSet(db, profileId) });
      }
      if (route === "/api/studio/admin" && method === "DELETE") {
        return json(res, 200, { ok: true, cleared: clearStudio(db, profileId) });
      }

      /* ── the speaker ─────────────────────────────────────────────────── */
      if (route === "/api/speaker/config" && method === "GET") {
        return json(res, 200, {
          configured: isDefault ? speaker.canPlay() : speaker.playable(maConfigured(), player()),
          ceiling: ceiling(),
          start: startFor(db, profileId),
          // What the speaker is at now (MA's 0-100), or null when MA has not said. The page
          // draws its blocks from this, so "−" after a reload never makes it louder.
          level: speaker.volumeNow(player()),
        });
      }

      // Where in the track the speaker is. `null` is a normal answer: nothing is playing, or
      // MA has not connected yet, and the page then draws no bar.
      // Its own route: /api/speaker/now is the older child's now-playing bar (above).
      //
      // It is also the one thing his page asks every two seconds, so two more facts ride along:
      // the speaker's level (as in /api/speaker/config), and whether his alarm is ringing, so
      // that any press on his screen can stop it (/api/alarm/stop).
      if (route === "/api/speaker/position" && method === "GET") {
        const out = player();
        return json(res, 200, {
          position: speaker.position(out),
          volume: speaker.volumeNow(out),
          // The parent can change it while his page is open (/admin): his blocks are a share of it.
          ceiling: ceiling(),
          alarm: alarm.ringing(profileId),
        });
      }

      if (route === "/api/speaker/device" && method === "GET") {
        return json(res, 200, device(req, profileId));
      }

      if (route === "/api/speaker/players" && method === "GET") {
        // Say what is actually wrong. Without this the parent's settings screen reports
        // "Invalid URL" from the URL constructor, which is true and useless: the answer they
        // need is that MA_HOST and MA_TOKEN were never passed to the container.
        if (!config.ma.host || !config.ma.token) {
          return json(res, 503, { error: "MA_HOST or MA_TOKEN is not configured", players: [] });
        }
        try {
          // Each player says which other profile has it, so the parent's list can grey it out
          // rather than offer a tap the server would refuse.
          const taken = assignments(db, config.profile.id, speaker.target());
          const list = (await speaker.players(player()))
            .map((p) => ({ ...p, takenBy: ownerOf(taken, p.id, profileId)?.label ?? null }));
          return json(res, 200, { players: list });
        } catch (e) {
          console.error(`[speaker] players: ${(e as Error).message}`);
          return json(res, 502, { error: (e as Error).message, players: [] });
        }
      }

      /**
       * Choosing the output, deliberately OUTSIDE the gate below.
       *
       * This was inside it, and that was a deadlock: the gate refuses when no player is
       * selected, and this is the only route that can select one. A deployment with an empty
       * `PLAYER_ID_PRIMARY` — the correct state until the volume ceiling is measured — could
       * therefore never be given a speaker at all. The settings screen showed the list,
       * the tap appeared to work because the page updates itself optimistically, the server
       * answered 503, and the choice was gone on the next load.
       *
       * It needs MA reachable, not a player already chosen. `setTarget` validates the id
       * against MA's own player list, so this cannot store a speaker that does not exist.
       */
      if (route === "/api/speaker/target" && method === "POST") {
        const payload = await body(req);
        const id = String(payload.playerId ?? "");
        // One speaker, one profile (P5). Before the MA check: the answer is the store's alone.
        const owner = id ? takenBy(id) : null;
        if (owner) return json(res, 409, { error: takenMessage(owner) });
        if (!maConfigured()) {
          return json(res, 503, { error: "MA_HOST or MA_TOKEN is not configured" });
        }
        let name: string | null;
        try {
          // Another profile's speaker is validated and stored, never switched to: the
          // process-wide target stays the default profile's (speaker.ts, `playerName`).
          name = await (isDefault ? speaker.setTarget(id) : speaker.playerName(id));
          if (!name) return json(res, 400, { error: "unknown player" });
        } catch (e) {
          return maFailed(res, route, e);
        }
        // Persist both, so the choice AND its label survive the next redeploy.
        save(db, { playerId: id, playerName: name }, profileId);
        speaker.reassignListens();
        return json(res, 200, { ok: true, id, name });
      }

      /**
       * Ten seconds back or forward in a story on her speaker (storySeek.ts). Her home only:
       * his kiosk has no such key, and is answered 403 before anything is read.
       */
      if (route === "/api/speaker/seek" && method === "POST") {
        if (homeFor(profile) !== "veggen") return json(res, 403, { ok: false, error: "only on a wall" });
        const by = (await body(req)).by;
        if (by !== SEEK_STEP_SEC && by !== -SEEK_STEP_SEC) return json(res, 400, { ok: false, error: "by must be 10 or -10" });
        const out = player();
        const client = out ? await maOrNull() : null;
        const position = client ? await seekStory(client, out, by) : null;
        return json(res, 200, position === null ? { ok: false } : { ok: true, position });
      }

      if (route.startsWith("/api/speaker/") && method === "POST") {
        const out = player();
        let payload: Record<string, unknown> | null = null;
        let songs: string[] | undefined;
        /**
         * The play gate, checked before anything else — before "is there a speaker", so a
         * refusal never depends on whether the room happens to be reachable. Both profiles:
         * his crate as it is now, her clean albums and listening shelves (playGate.ts). His
         * used to skip this, and a record withdrawn or blocked while his page still held it
         * played from the open sleeve.
         */
        if (route === "/api/speaker/play") {
          payload = await body(req);
          // One of her own lists: only songs of records that hang on her wall come out of it (store/songLists.ts).
          if (payload.list !== undefined) {
            songs = homeFor(profile) === "veggen" ? listUris(db, profileId, payload.list, payload.from) : [];
            if (!songs.length) return json(res, 409, { error: "nothing in that list" });
          }
          const uri = String(payload.uri ?? "");
          if (!uri && !songs) return json(res, 400, { error: "no album uri" });
          if (!songs && !(await gate.mayStart(profile, uri))) {
            return json(res, 403, { error: policy.gate === "approval" ? "not in this crate" : "not allowed on this wall" });
          }
        }
        if (!(isDefault ? speaker.canPlay() : speaker.playable(maConfigured(), out))) {
          return json(res, 503, { error: "no player selected, or MA host/token not configured" });
        }
        payload ??= await body(req);
        try {
          switch (route) {
            case "/api/speaker/play": {
              // Validate before touching the room. A malformed request must not move a real
              // speaker's volume on its way to being rejected.
              const uri = String(payload.uri ?? "");
              if (!uri && !songs) return json(res, 400, { error: "no album uri" });
              const resume = payload.resume === true;
              const played = await speaker.play({
                uri,
                step: payload.step,
                steps: payload.steps,
                startIndex: payload.startIndex,
                startUri: payload.startUri ? String(payload.startUri) : undefined,
                // His Play on a paused record: carried on only if the speaker still holds it.
                resume,
                trackUris: resume ? storedTracks(db, uri).map((t) => t.uri) : undefined,
                songs,
              }, out, ceiling());
              // `level` as it always was; `resumed` says the record was carried on, not started.
              return json(res, 200, { ok: true, ...played });
            }
            case "/api/speaker/volume": {
              const level = await speaker.setVolume(payload.step, payload.steps, out, ceiling());
              if (level === null) return json(res, 400, { error: "step and steps required" });
              // During the alarm's fade this press ends the fade, at this level (alarmRunner.ts).
              alarm.volumePressed(profileId);
              return json(res, 200, { ok: true, level });
            }
            // The toggle stays for her wall, whose one key is play/pause. His page sends the
            // two below: a toggle turns a Pause pressed on an old belief into a play.
            case "/api/speaker/playpause":
              await speaker.playPause(out);
              return json(res, 200, { ok: true });
            case "/api/speaker/pause":
              return json(res, 200, sent(await speaker.pause(out)));
            case "/api/speaker/resume":
              return json(res, 200, sent(await speaker.resume(out)));
            // His page asks for `atEnd: "stop"`: on the last track the speaker is stopped and
            // the answer says `ended` (transport.ts). Her wall sends none and gets MA's next.
            case "/api/speaker/next":
              return json(res, 200, sent(await speaker.next(out, { stopAtEnd: payload.atEnd === "stop" })));
            case "/api/speaker/previous":
              return json(res, 200, sent(await speaker.previous(out)));
          }
        } catch (e) {
          return maFailed(res, route, e);
        }
      }

      /* ── cover art ───────────────────────────────────────────────────── */
      if (route.startsWith("/imageproxy/") && method === "GET") {
        return await proxyCover(req, res);
      }
      if (route.startsWith("/nrkart/") && method === "GET") {
        const pic = nrk.image(route.slice("/nrkart/".length));
        if (!pic) return json(res, 404, { error: "no picture" });
        res.statusCode = 200;
        res.setHeader("content-type", pic.type);
        // The path carries the bytes' version (`?v=`), so a versioned ask may be kept for good.
        const v = new URL(req.url ?? "/", "http://localhost").searchParams.get("v");
        res.setHeader("cache-control", v === pic.v ? "public, max-age=2592000, immutable" : "public, max-age=3600");
        return void res.end(pic.bytes);
      }

      /* ── the page ────────────────────────────────────────────────────── */
      if (method === "GET" || method === "HEAD") {
        // A kiosk launched at /?profile=<id> is bound to that profile from here on (profile.ts).
        // The existing kiosk's URL has no query, so for it this sets nothing.
        if (route === "/" || route === "/index.html" || route === TABLET_PATH) {
          const bind = bindingCookie(req.url, route === TABLET_PATH);
          // Her kiosk's device secret, for her chat (device.ts): only with the right secret in the URL, and never a tablet.
          const device = route === TABLET_PATH ? null : deviceCookie(db, req.url);
          const cookies = [bind, device].filter((x): x is string => !!x);
          if (cookies.length) res.setHeader("set-cookie", cookies);
          // Which home this kiosk gets (home.ts). The crate unless the bound profile is hers;
          // an unknown id gets the crate too, whose every call then answers 404 (sleepy).
          const id = requestedProfile(req, "child");
          const home = homeFor(!id || id === config.profile.id ? defaultProfile() : getProfile(db, id));
          if (route === TABLET_PATH) {
            res.setHeader("content-security-policy", TABLET_POLICY);
            res.setHeader("referrer-policy", "no-referrer");
            if (home === "veggen" && await serveStatic(TABLET_FILE, res)) return;
            res.statusCode = 404;
            res.setHeader("content-type", "text/html; charset=utf-8");
            res.setHeader("cache-control", "no-store");
            return void res.end(TABLET_UNKNOWN);
          }
          if (home !== "crate" && await serveStatic(HOME_FILE[home], res)) return;
        }
        if (await serveStatic(route, res)) {
          if (route === CHIME_PATH && method === "GET" && !req.headers[CHECK_HEADER]) chime.served();
          return;
        }
        // Single page, no client-side router: anything else is genuinely not here. Do NOT
        // fall back to index.html — a typo'd asset path silently returning HTML is how a
        // missing font takes a week to find.
      }

      return json(res, 404, { error: "not found" });
    } catch (e) {
      if (e instanceof TooLarge && !res.headersSent) return json(res, 413, { ok: false, error: e.message });
      console.error(`[http] ${method} ${route}: ${(e as Error).message}`);
      if (!res.headersSent) json(res, 500, { error: "internal error" });
    }
  };
}

/**
 * Cover bytes, passed through from Music Assistant.
 *
 * The page only ever talks to its own origin, which keeps mDNS resolution, MA's address
 * changing and every cross-origin behaviour out of the browser. The snapshot and the store
 * both hold host-less `/imageproxy/...` paths for exactly this reason.
 *
 * MA's imageproxy serves unauthenticated, so no credential is involved — but the size is
 * validated anyway rather than forwarded blind, because this port is open on a LAN and a
 * passthrough that forwards an arbitrary query string is a passthrough to somebody else's
 * server. MA resizes to a fixed allowlist only: {0, 80, 160, 256, 512, 1024}.
 */
async function proxyCover(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const id = url.pathname.slice("/imageproxy/".length);
  const size = url.searchParams.get("size") ?? "512";

  if (!id || !/^[A-Za-z0-9_.:%-]+$/.test(id) || !["0", "80", "160", "256", "512", "1024"].includes(size)) {
    return json(res, 400, { error: "bad cover request" });
  }

  const upstream = `${config.ma.baseUrl}/imageproxy/${id}?size=${size}`;
  let r: Response;
  try {
    r = await fetch(upstream, { signal: AbortSignal.timeout(10_000) });
  } catch (e) {
    // A cover that will not load is not an error the child can see: the page falls back to a
    // procedural sleeve, so a hole in the crate never appears. Log it and move on.
    console.warn(`[cover] ${id}: ${(e as Error).message}`);
    return json(res, 502, { error: "cover unavailable" });
  }

  if (!r.ok || !r.body) return json(res, r.status === 404 ? 404 : 502, { error: "cover unavailable" });

  res.statusCode = 200;
  res.setHeader("content-type", r.headers.get("content-type") ?? "image/jpeg");
  /**
   * Cache covers hard. A proxy id names one image and MA never reissues it for a different
   * one, so this is safe — and without a service worker (§3.1, the secure-origin trap) the
   * browser's own disk cache is the ONLY thing standing between a held-down arrow key and a
   * grid of black squares after a reboot.
   */
  res.setHeader("cache-control", "public, max-age=2592000, immutable");
  // `pipeline`, never a bare `.pipe`: the body can fail after the headers are sent (MA restarts,
  // the 10 s signal above fires mid-transfer, the page scrolls past and drops the request), and
  // an 'error' on a stream nobody listens to ends the whole process, for both kiosks.
  pipeline(Readable.fromWeb(r.body as Parameters<typeof Readable.fromWeb>[0]), res, () => {});
}
