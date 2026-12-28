/**
 * platebunken-server. ARCHITECTURE.md §3, deployed as a Docker image per §3.1.
 *
 *   node --env-file=.env src/server/index.ts     # development
 *   docker compose up -d                         # the kiosk
 *
 * It serves the built page AND the API from one process, holds the SQLite store, and owns the
 * only Music Assistant credential in the system. The laptop in the bedroom holds no state:
 * destroy it, swap in another, lose nothing.
 *
 * No build step. Node strips the types, so the container runs this file directly — which also
 * means no `dist/` of compiled server code to get out of step with the source. (Only the PAGE
 * is built, by Vite, because a browser cannot do the same.)
 */
import { createChartLists } from "./chartLists.ts";
import { createTelegram } from "./telegram.ts";
import { createJellyfin } from "./jellyfin.ts";
import { createVideoLibrary, type VideoLibrary } from "./videoLibrary.ts";
import { createVideoImporter } from "./videoImport.ts";
import { createVideoSuggester } from "./videoSuggest.ts";
import { videoConfigSummary } from "./videoConfig.ts";
import { createRomm, rommConfigSummary } from "./romm.ts";
import type { VideoFeature } from "./videoRoutes.ts";
import { wakeFor } from "./chatRoutes.ts";
import { createAlarmRunner, TICK_MS as ALARM_TICK_MS } from "./alarmRunner.ts";
import { createSleepRunner, maSleepRoom, SLEEP_TICK_MS } from "./sleepRunner.ts";
import { createChime } from "./chime.ts";
import { startHaBridge } from "./haBridge.ts";
import { createHaLights } from "./haLights.ts";
import { createRoomLight } from "./roomLight.ts";
import { createRooms } from "./rooms.ts";
import { checkMaContract, contractInput, type ContractReport } from "./maContract.ts";
import { VERSION } from "./metrics.ts";
import { createServer } from "node:http";
import { lookup } from "node:dns/promises";
import { dirname, join } from "node:path";
import { migrate, openAnyhow, openStore } from "../store/db.ts";
import { ensureProfile, counts } from "../store/crate.ts";
import { listProfiles } from "../store/profiles.ts";
import { CHECK_INTERVAL_MS, runTrickle } from "./trickle.ts";
import { CURATE_HOUR, runCuration } from "./curation.ts";
import { BACKUP_HOUR, existingBackups, backupDir, runBackup } from "./backup.ts";
import { enabledSources } from "../curate/worker.ts";
import { sweepTracks } from "./tracks.ts";
import { validPin } from "./pinGuard.ts";
import { config, listenbrainzTokens, maConfigured, roomCeilings } from "./config.ts";
import { ceilingFor } from "./ceiling.ts";
import { createApp } from "./app.ts";
import { createNrkArt } from "./nrkArt.ts";
import { createAlbumLookup } from "./albumLookup.ts";
import { createCardSets } from "./cards.ts";
import { createChartSource } from "./chart.ts";
import { createPlaylistSource } from "./playlists.ts";
import { createPlayGate } from "./playGate.ts";
import { canPlay, closeMa, ma, pause, play, playable, queueNow, restoreTarget, routeListensWith, target, volumeNow } from "./speaker.ts";
import type { RadioRoom } from "./haRadio.ts";
import type { ListenItem } from "./listenShelves.ts";
import { nowFrom } from "./nowPlaying.ts";
import { getProfile } from "../store/profiles.ts";
import { shelves as chosenShelves } from "../store/shelves.ts";
import { assignments, ownerOf, profileOfQueue } from "./assignments.ts";
import { recordListen } from "../store/stats.ts";
import { load as loadSettings, save as saveSettings } from "./settings.ts";
import { diskProblems } from "./disk.ts";
import { after, every, sayOnce, steady } from "./steady.ts";

/**
 * The last net. Work nobody waits for (a sync, a conversion, a sweep after an approval) that fails
 * without a catch of its own ends a Node process, and with it the music on both kiosks: on a full
 * disk that was a write in an error handler (review B2). It is a line in the log here. Only for a
 * rejection: after an uncaught exception nobody knows what state things are in, and that still ends it.
 */
const loose = sayOnce((m) => console.error(`[server] ! nobody waited for this: ${m}`));
process.on("unhandledRejection", (e) => loose.fault(e instanceof Error ? e.stack ?? e.message : String(e)));

const store = openAnyhow(config.databasePath);
const db = store.db;
if (store.trouble) console.error(`[store] ! ${store.trouble}`);
try {
  ensureProfile(db, config.profile.id, config.profile.label);
} catch (e) {
  // It only keeps the name up to date. A store without the profile has nothing to serve.
  if (!getProfile(db, config.profile.id)) throw e;
  console.error(`[store] ! ${(e as Error).message}`);
}

// The speaker the parent last chose. Without this the output reverted to PLAYER_ID_PRIMARY on
// every restart, which with a container means every redeploy.
restoreTarget(loadSettings(db).playerId);

/**
 * What each child actually heard, under that child's profile, and on that child's ListenBrainz
 * account (plan §5.8). A queue belongs to the profile whose speaker it is (assignments.ts); a
 * token to the profile its variable names (config.ts). Both are looked up per event rather
 * than once, so a speaker chosen or a profile added after boot is right at once.
 * recordListen never throws.
 */
const profileTokens = () => listenbrainzTokens(
  config.listenbrainz.token, config.listenbrainz.profileTokens, config.profile.id, listProfiles(db).map((p) => p.id),
);
routeListensWith({
  profileOf: (queueId) => profileOfQueue(assignments(db, config.profile.id, target()), queueId),
  tokenFor: (profileId) => profileTokens().tokens.get(profileId) ?? "",
  store: (profileId, l) => recordListen(db, profileId, l),
});

/** The alarm clock (plan §6): one loop for every profile, ticking every few seconds. */
/** What a profile may start (playGate.ts): one, shared by the routes and the alarm. */
const gate = createPlayGate(db, async () => { try { return maConfigured() ? await ma() : null; } catch { return null; } });
const chime = createChime(config.serverUrl);
const alarm = createAlarmRunner(db, chime, gate);
/** Her sleep timer (sleepRunner.ts): one loop, like the alarm's, so a reloaded page changes nothing. */
const sleep = createSleepRunner(db, maSleepRoom(async () => { try { return maConfigured() ? await ma() : null; } catch { return null; } }));
/** The last silent check of Music Assistant (maContract.ts), for /metrics and HA. */
let contract: ContractReport | null = null;
const CONTRACT_EVERY_MS = 30 * 60_000;
const CONTRACT_FIRST_MS = 60_000; // MA is often still connecting right after boot
/**
 * Her wall's lists (chart.ts, playlists.ts) and the album lookup they share (albumLookup.ts):
 * made here so the routes and Home Assistant read the same kept copies.
 */
const albums = createAlbumLookup();
const chart = createChartSource(undefined, undefined, albums);
const playlists = createPlaylistSource(albums);
/** Verden rundt's chart lists (world.ts): the same lookup, its own queue. */
const world = createPlaylistSource(albums);
/** Samlekort's sets (cards.ts), through the same lane; HA only peeks at them. */
const cards = createCardSets(albums);
/** NRK's pictures for her NRK stations (nrkArt.ts), kept beside the store so a restart need not ask NRK. */
const nrk = createNrkArt({ dir: join(dirname(config.databasePath), "nrk") });
/**
 * Her room light (roomLight.ts, plan §10): one live connection to HA's lights for every wall,
 * and Fest's clock. Fest asks whether her own speaker is playing, from what MA last said.
 */
const haLights = createHaLights(config.haLights);
/** The drawings of the children's rooms (rooms.ts), beside the store and never in the repo. */
const rooms = createRooms(join(dirname(config.databasePath), "rooms"));
const light = createRoomLight(db, haLights, {
  rooms,
  playing: (pid) => {
    const player = playerOf(pid);
    return !!player && nowFrom(queueNow(player), Date.now() / 1000).state === "playing";
  },
});
/** Our own chart playlists (chartLists.ts): Apple's Top Songs per country, made in MA weekly. */
const charts = createChartLists(db, { ma: async () => { try { return maConfigured() ? await ma() : null; } catch { return null; } } });
/** Her chat's adults (telegram.ts): off without TELEGRAM_BOT_TOKEN. A message may wake her screen (chatRoutes.ts). */
const telegram = createTelegram({ db, token: config.telegramToken, onIncoming: (pid) => { wakeFor(db, pid); } });
telegram.start();
/**
 * His music videos (videoLibrary.ts, videoImport.ts): a Jellyfin playlist, synced every 5 minutes,
 * converted where the kiosk cannot play it, and the parent's YouTube imports. Off without the
 * Jellyfin keys and VIDEO_PROFILE_ID (videoConfig.ts); then no worker runs and no route answers.
 */
const videos: VideoFeature | null = (() => {
  const c = config.videos;
  if (!c) return null;
  const jellyfin = createJellyfin({ ...c.jellyfin, version: VERSION });
  const library: VideoLibrary = createVideoLibrary({
    db, jellyfin, cacheDir: c.cacheDir, videoDir: c.videoDir, ffmpegBin: c.ffmpegBin, importing: () => importer.busy(),
  });
  const importer = createVideoImporter({
    db, jellyfin, library, videoDir: c.videoDir, cacheDir: c.cacheDir, ytdlpBin: c.ytdlpBin, ffmpegBin: c.ffmpegBin,
  });
  const suggester = createVideoSuggester({ db, profileId: c.profileId, ytdlpBin: c.ytdlpBin });
  return { profileId: c.profileId, library, importer, cacheDir: c.cacheDir, suggester };
})();
/** The games room (romm.ts, PROTOTYPE): one RomM collection. Off without ROMM_URL and ROMM_TOKEN. */
const romm = config.romm ? createRomm(config.romm) : null;
const server = createServer(createApp(db, {
  alarm, chime, gate, sleep, chart, playlists, world, albums, cards, nrk, light, rooms, charts, contract: () => contract, telegram, videos, romm,
}));
/** The alarm in Home Assistant (plan §6), when a broker is configured. Never in the playback path. */
/**
 * "Radio" in HA (haRadio.ts): her wall's play path, the one `/api/speaker/play` takes for a
 * station: the play gate, her own speaker, her room's ceiling, the play lane. The level is the
 * room's as MA last reported it (never above the ceiling), else VOLUME_START.
 */
const maOrNull = async () => { try { return maConfigured() ? await ma() : null; } catch { return null; } };
const playerOf = (pid: string) => (pid === config.profile.id ? target() : loadSettings(db, pid).playerId ?? "");
const radioRoom: RadioRoom = {
  playerOf,
  async mayStart(pid, uri) { const p = getProfile(db, pid); return !!p && gate.mayStart(p, uri); },
  playable: (player) => playable(maConfigured(), player),
  async play(pid, player, uri) {
    const ceiling = ceilingFor(db, pid);
    const v = volumeNow(player);
    const level = v !== null && v > 0 ? Math.min(v, ceiling) : null;
    // As blocks of the ceiling, so speaker.ts clamps it exactly as it clamps her wall's step.
    await play({ uri, step: level ?? undefined, steps: level === null ? undefined : ceiling }, player, ceiling);
  },
  async pause(player) { await pause(player); },
  now(player) { const n = nowFrom(queueNow(player), Date.now() / 1000); return { state: n.state, uri: n.uri }; },
};
/** Her radio shelf as MA named it; a changed shelf is named again in the background, once a minute at most. */
const radioAsked = new Map<string, number>();
const radioStations = (pid: string): ListenItem[] | null => {
  const chosen = chosenShelves(db, pid);
  if (!gate.shelves.isOf(pid, chosen) && Date.now() - (radioAsked.get(pid) ?? 0) > 60_000) {
    radioAsked.set(pid, Date.now());
    void maOrNull().then((c) => (c ? gate.shelves.get(pid, c, chosen) : null)).then(() => ha?.sync()).catch(() => {});
  }
  return gate.shelves.last(pid)?.radio ?? null;
};
const ha = config.mqtt.host
  ? startHaBridge(db, alarm, config.mqtt, VERSION, {
    sleep, coverBase: maConfigured() ? config.ma.baseUrl : null, walls: { chart, playlists, cards },
    radio: { room: radioRoom, stations: (pid) => radioStations(pid) },
    light,
  })
  : null;

/**
 * What is true at boot, said once, where an operator will see it.
 *
 * Every line here is something that has cost time when it was wrong, and each is invisible
 * from inside the running system: a volume ceiling that quietly defaulted, an empty crate
 * that looks to a four-year-old exactly like all his music being gone, a container that
 * starts fine and cannot play because the token was never passed in.
 */
function announce(): void {
  const c = counts(db, config.profile.id);
  console.log(`platebunken-server  http://${config.host}:${config.port}`);
  console.log(`  store    ${config.databasePath}`);
  console.log(`  page     ${config.publicDir}`);
  // Never the address, the token or the entity: the entity id names the household's place.
  console.log(`  notes    ${validPin(config.notePin) ? "writing takes NOTE_PIN" : "cannot be written (NOTE_PIN is not set, or not 6-12 digits)"}`);
  console.log(`  speech   ${config.haSpeech ? "his words, by Home Assistant's Piper" : "off (HA_URL, PLATEBUNKEN_HA_TOKEN, HA_TTS_VOICE)"}`);
  // The address itself is never printed: the log may be shared.
  if (config.serverUrl) console.log("  alarm    its chime is fetched by Music Assistant from SERVER_URL");
  else console.warn("  ! SERVER_URL is not set (or not http://host:port): the alarm's chime cannot be played.");
  console.log(`  weather  ${config.haWeather ? "from Home Assistant" : "off (HA_URL, PLATEBUNKEN_HA_TOKEN, HA_WEATHER_ENTITY)"}`);
  console.log(`  light    ${config.haLights ? "her room light through Home Assistant (lights chosen per wall in /admin)" : "off (HA_URL, PLATEBUNKEN_HA_TOKEN)"}`);
  console.log(`  videos   ${videoConfigSummary(config.videos)}`);
  console.log(`  games    ${rommConfigSummary(config.romm)}`);
  console.log(`  ha       ${config.mqtt.host ? `the alarm, rooms and kiosks over MQTT${config.mqtt.username ? "" : " (no MQTT_USER: the broker will likely refuse)"}` : "off (MQTT_HOST)"}`);
  console.log(`  crate    ${c.inCrate} albums, ${c.waitingToRelease} waiting to release, ${c.pending} in the review queue`);
  if (c.inCrate === 0) {
    console.warn(`  ! the crate is EMPTY. Nothing has been approved and released yet — run \`pb seed --write\`.`);
  }
  if (c.invisible > 0) {
    console.warn(`  ! ${c.invisible} approved albums have no artwork; in a cover-art interface those are invisible albums.`);
  }
  /**
   * Albums the child cannot reach because their number line is not cached yet.
   *
   * Both numbers should be zero within half an hour of a boot with MA up — `tracks()` below
   * fills them in. A number that stays is a real fault, and the two are different faults: a
   * held-back album is one the parent approved and has not seen appear, a silent slot is a
   * position already spent on a record the crate is drawing as empty.
   */
  if (c.heldForTracks > 0) {
    console.warn(`  ! ${c.heldForTracks} approved albums have no track list yet and will not be released until they do.`);
  }
  if (c.silentSlots > 0) {
    console.warn(`  ! ${c.silentSlots} albums hold a crate position with no track list; their slots draw EMPTY until it arrives.`);
  }
  /**
   * The curation schedule, said at boot for the same reason as everything else here: the
   * previous version of this was a command on a developer's laptop, and the way that failed
   * was an empty review queue weeks later with nothing anywhere saying why.
   */
  const on = Object.entries(enabledSources(loadSettings(db).sources)).filter(([, v]) => v).map(([k]) => k);
  if (on.length) {
    console.log(`  curate   daily after ${String(CURATE_HOUR).padStart(2, "0")}:00 local, from ${on.join(" + ")}`);
  } else {
    console.warn(`  ! every suggestion source is off in Settings → Kilder; the review queue will not refill.`);
  }
  /**
   * The backup schedule and what is already kept. Said at boot because a backup nobody has
   * seen is a backup nobody has checked, and the failure mode of a silently-stopped backup is
   * that it is believed in right up until it is needed.
   */
  const kept = existingBackups(backupDir(config.databasePath));
  const keep = config.backupKeep;
  console.log(
    `  backup   daily after ${String(BACKUP_HOUR).padStart(2, "0")}:00 local, ` +
    `keeping ${keep === 0 ? "every one" : `the last ${keep}`}` +
    (kept.length ? `; newest ${kept[kept.length - 1]}, ${kept.length} on disk` : `; none yet`),
  );
  if (canPlay()) {
    // `target()`, not config.playerId: the parent's stored choice is the speaker that will
    // actually be used, and printing the env var here made the boot log disagree with the
    // settings screen — on a deployment where the env var is empty by design, it printed
    // nothing at all and looked like a missing value.
    console.log(`  speaker  ${target()} via ${config.ma.baseUrl}, ceiling ${ceilingFor(db)}/100`);
  } else if (!config.ma.host || !config.ma.token) {
    console.warn(`  ! no MA_HOST or MA_TOKEN: the crate will run SILENT.`);
  } else {
    // The common and correct state on a fresh deployment, so it must not read as a fault.
    console.warn(`  ! no speaker chosen yet: the crate will run SILENT until one is picked at`);
    console.warn(`    /admin → Høyttaler. PLAYER_ID_PRIMARY sets the default; it may stay empty.`);
  }
  /**
   * Whose listens go where. Per profile: its speaker, and whether its listens are submitted.
   * Never the token itself, and never an account: this line is read in logs that get pasted.
   */
  const { tokens, warnings } = profileTokens();
  const speakers = assignments(db, config.profile.id, target());
  for (const p of listProfiles(db)) {
    const on = speakers.find((a) => a.profileId === p.id)?.playerId ?? "no speaker";
    console.log(`  listens  ${p.id}: ${on}, ListenBrainz ${tokens.get(p.id) ? "on" : "off"}`);
  }
  for (const w of warnings) console.warn(`  ! ${w}`);
  // A clash can only come from a store written before the rule, or PLAYER_ID_PRIMARY changed
  // under a stored choice. The first in the list (the default profile) keeps the listens.
  for (const a of speakers) {
    const first = ownerOf(speakers, a.playerId);
    if (first && first.profileId !== a.profileId) {
      console.warn(`  ! ${a.profileId} shares ${a.playerId} with ${first.profileId}; its listens there are not tracked. Pick another speaker.`);
    }
  }
  /**
   * A room with its own ceiling (VOLUME_CEILING__<ID>, config.ts) is said, and so is every
   * doubt about one: a typo here is a child's room at the wrong loudness, and nothing else
   * would show it.
   */
  const rooms = roomCeilings(config.volume.ceiling, config.volume.roomCeilings, listProfiles(db).map((p) => p.id));
  for (const [id, c] of rooms.ceilings) {
    if (c !== config.volume.ceiling) console.log(`  ceiling  ${id}: ${c}/100 in its own room (VOLUME_CEILING is ${config.volume.ceiling})`);
  }
  for (const w of rooms.warnings) console.warn(`  ! ${w}`);
  if (!process.env.VOLUME_CEILING) {
    console.warn(`  ! VOLUME_CEILING is not set; defaulting to ${config.volume.ceiling}. It is a hearing-safety`);
    console.warn(`    limit and must come from an SPL measurement at the pillow, not from this default.`);
  }
}

/**
 * The new shelf (§4.1).
 *
 * Checked at boot and then every half hour, because the process is expected to run for weeks
 * and a daily job that only runs at startup is a daily job that runs once. `runTrickle` decides
 * whether anything is actually due; almost every call is a no-op and says nothing.
 *
 * `unref()` so this timer never holds the process open during shutdown — the crate is mid-write
 * often enough that an extra half hour of SIGTERM is a real cost.
 */
function trickle(): void {
  const c = counts(db, config.profile.id);
  const s = loadSettings(db);
  const out = runTrickle(db, {
    profileId: config.profile.id,
    perDay: s.tricklePerDay,
    waiting: c.waitingToRelease,
  });
  if (out.length) {
    console.log(`[trickle] the crate is now ${counts(db, config.profile.id).inCrate} albums`);
  }
}

/**
 * Keeping the review queue full (§5, `curation.ts`).
 *
 * Shares the trickle's half-hourly wake-up rather than adding a second timer: both are one
 * indexed read that almost always decides to do nothing, and one interval is one thing to
 * reason about when a scheduled job does not fire.
 *
 * A curation run takes minutes of paced outbound requests, and nothing — not the page, not the
 * trickle, not shutdown — may wait on it: `wake` does not.
 */
async function curation(): Promise<void> {
  // Curation needs the catalogue, not a speaker: it asks MA for albums and never plays one.
  // `canPlay()` is the wrong test here — a deployment with no PLAYER_ID_PRIMARY runs silent
  // on purpose (§10) and should still keep the parent's review queue full.
  if (!config.ma.host || !config.ma.token) return;
  await runCuration(db, ma, {
    profileId: config.profile.id,
    sources: loadSettings(db).sources,
    maxSuggestions: config.curate.maxSuggestions,
  });
}

/**
 * The number line, filled in for anything missing one (`tracks.ts`).
 *
 * Shares the same half-hourly wake-up as the rest. Until this existed only `pb seed` ever
 * cached a track list, so every album approved at /admin reached the crate unplayable — the
 * child saw a cover, opened it, and got an English error message. It is the retry behind
 * both the approval fast path in `app.ts` and the curation worker.
 *
 * The ONE scheduled job the trickle waits for — see `wake()`. Everything else here is
 * fire-and-forget; this is not, because an album cannot be released until its tracks are
 * cached. `sweepTracks` never throws, so awaiting it cannot block the release.
 */
async function tracks(): Promise<void> {
  if (!config.ma.host || !config.ma.token) return;
  await sweepTracks(db, ma, { profileId: config.profile.id });
  // Every other profile's wall too: a record she pinned is drawn only once its number line is
  // cached, the same rule as his crate. After the default profile, so his sweep is unchanged.
  for (const p of listProfiles(db)) {
    if (p.id !== config.profile.id) await sweepTracks(db, ma, { profileId: p.id });
  }
}

/**
 * The crate backs itself up (§3.1, `backup.ts`).
 *
 * Shares the same half-hourly wake-up as the other two. Synchronous and quick — the store is
 * hundreds of kilobytes — so unlike curation there is nothing to await and nothing to overlap.
 */
function backup(): void {
  runBackup(db, { databasePath: config.databasePath, keep: config.backupKeep });
}

/**
 * Can this container actually resolve the Music Assistant host?
 *
 * A name that resolves on the machine the `.env` was written on and not inside the container
 * is a deployment that boots clean, serves the crate, and fails one job a day forever. That is
 * exactly what happened on the first real deployment: `MA_HOST` was copied from a developer's
 * `.env` as `homeassistant.local`, which is mDNS. A bridge-networked container has no mDNS
 * resolver — `nsswitch.conf` is `files myhostname dns` — so every curation run failed with
 * ENOTFOUND, the review queue would have drained as the parent approved, and nothing would
 * have refilled it. The symptom arrives weeks later and points nowhere near the cause.
 *
 * So resolve it once, at boot, where an operator is already reading. Asynchronous and never
 * fatal: a DNS server that is slow to answer must not delay the child's crate, and a name that
 * cannot be resolved right now is a warning, not a reason to refuse to serve music that is
 * already in the store.
 */
async function checkMaReachable(): Promise<void> {
  const host = config.ma.host;
  if (!host) return;                                   // already warned about by announce()
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return;      // a literal address resolves itself
  try {
    await lookup(host);
    if (host.endsWith(".local")) {
      console.warn(`  ! MA_HOST "${host}" is an mDNS name. It resolves here now, but mDNS is not`);
      console.warn(`    guaranteed in a container — prefer an IP address or a real DNS record.`);
    }
  } catch {
    console.warn(`  ! MA_HOST "${host}" does not resolve from inside this container.`);
    if (host.endsWith(".local")) {
      console.warn(`    ".local" is mDNS, and a bridge-networked container has no mDNS resolver.`);
    }
    console.warn(`    Curation will fail every day and the review queue will never refill.`);
    console.warn(`    Use an IP address, or a name this container's DNS can answer for.`);
  }
}

/**
 * Fill in the chosen speaker's NAME for a store written before names were kept.
 *
 * The crate shows which speaker it is playing to, and it reads that from the store rather than
 * asking Music Assistant — the child's page is not allowed to ask MA what exists (§4.6). Any
 * deployment that picked its speaker before this existed has the id and no label, and would
 * show "no speaker" while happily playing to one. Once, at boot, and never fatal.
 */
async function backfillPlayerName(): Promise<void> {
  const s = loadSettings(db);
  if (!s.playerId || s.playerName) return;
  try {
    const name = (await ma()).player(s.playerId)?.name;
    if (name) {
      saveSettings(db, { playerName: name });
      console.log(`  speaker  named "${name}" for the crate's now-playing panel`);
    }
  } catch { /* MA unreachable at boot is normal; the next restart tries again. */ }
}

/**
 * One wake-up: fill in missing track lists, then release, then curate, then back up.
 *
 * The sweep runs BEFORE the trickle and the trickle waits for it, which is the one ordering
 * in here that is load-bearing. `release()` will not give a position to an album with no
 * cached track list, so a trickle that ran first would decide there was nothing to release
 * and then sit out the rest of the day — the release is once daily, so getting the order
 * wrong costs twenty-four hours per album rather than one wake-up.
 *
 * Each is steady on its own (steady.ts), so the trickle runs whether or not Music Assistant
 * answered, and one that fails costs the others nothing. Curation and backup are independent of
 * both and do not wait.
 */
const jobs = {
  // Only after a start on a full disk is there anything left to do here (store/db.ts, openAnyhow).
  migrate: steady("store", () => { if (migrate(db)) console.log("[store] brought up to date, now that there is room"); }),
  tracks: steady("tracks", tracks),
  trickle: steady("trickle", trickle),
  curation: steady("curate", curation),
  backup: steady("backup", backup),
};
function wake(): void {
  void jobs.migrate();
  void jobs.tracks().then(jobs.trickle);
  void jobs.curation();
  void jobs.backup();
}

/**
 * Ask Music Assistant, without a sound, whether a tap would still work (maContract.ts): each
 * profile's speaker exists, and sampled records start at their stored track. Problems go to
 * the log every time (so they cannot scroll away unnoticed), to /metrics, and to HA's
 * "Musikk-sjekk" sensor. Written after MA 2.10 broke both walls silently (2026-12-02).
 */
async function checkContract(): Promise<void> {
  if (!config.ma.host || !config.ma.token) return;
  let r: ContractReport;
  try {
    r = await checkMaContract(await ma(), contractInput(db));
  } catch (e) {
    r = { at: Date.now(), maVersion: null, ok: false, problems: [`MA unreachable: ${(e as Error).message}`], off: [], checked: { players: 0, albums: 0 } };
  }
  // The alarm's chime, a ring that went wrong, and a disk that is filling up: on the same way to the parent's phone.
  const others = [...await alarm.problems(), ...diskProblems(), ...(store.readOnly ? [store.trouble!] : [])];
  if (others.length) r = { ...r, ok: false, problems: [...r.problems, ...others] };
  const was = contract;
  contract = r;
  if (r.off.length && r.off.join() !== was?.off.join()) console.log(`[ma-check] off, so its speaker is not checked: ${r.off.join(", ")}`);
  if (!r.ok) for (const p of r.problems) console.warn(`[ma-check] PROBLEM ${p}`);
  else if (!was?.ok) console.log(`[ma-check] ok: MA ${r.maVersion}, ${r.checked.players} speakers, ${r.checked.albums} records`);
  ha?.health(r);
}

server.listen(config.port, config.host, () => {
  // Every job of the server's own is steady (steady.ts): an error in one is a log line, never the end of the process.
  const check = steady("ma-check", checkContract);
  void steady("boot", announce)();
  void steady("boot", checkMaReachable)();
  void steady("boot", backfillPlayerName)();
  wake();
  every(CHECK_INTERVAL_MS, "wake", wake);
  every(ALARM_TICK_MS, "alarm", async () => { await alarm.tick(); ha?.sync(); });
  // A ring that went wrong is told now, not at the next half hour; and again when it did sound, or never did.
  alarm.onFault(() => void check());
  every(SLEEP_TICK_MS, "sleep", () => sleep.tick());
  every(1000, "light", () => light.tick());
  after(CONTRACT_FIRST_MS, "ma-check", checkContract);
  every(CONTRACT_EVERY_MS, "ma-check", checkContract);
  after(3 * 60_000, "charts", () => charts.tick());
  every(3600_000, "charts", () => charts.tick());
  // After the server is up: the first sync and any waiting import must not hold up the crate.
  void steady("videos", () => { videos?.library.start(); videos?.importer.start(); })();
  // A store opened without a single write (store/db.ts) stays so. When it can be written, start over: Docker brings
  // the server back up, and it goes on as before.
  if (store.readOnly) every(60_000, "store", () => {
    try { openStore(config.databasePath).close(); } catch { return; }
    shutDown("the store can be written again");
  });
});

/**
 * Shut down on a signal rather than being killed.
 *
 * `docker stop` sends SIGTERM and waits ten seconds. Without this the default is no handler,
 * the process runs until the timeout and is then SIGKILLed mid-write — and the file being
 * written is the child's crate. WAL makes that survivable; closing properly makes it a
 * non-event.
 */
let closing = false;
function shutDown(why: string): void {
  if (closing) process.exit(1);   // a second Ctrl-C means now
  closing = true;
  console.log(`\n${why} — closing`);
  ha?.close();
  telegram.stop();
  videos?.library.stop();
  videos?.importer.stop();
  server.close(() => {
    closeMa();
    db.close();
    process.exit(0);
  });
  // Do not wait forever on a held-open keep-alive connection from the kiosk's browser.
  setTimeout(() => { closeMa(); db.close(); process.exit(0); }, 5000).unref();
}
for (const sig of ["SIGTERM", "SIGINT"] as const) process.on(sig, () => shutDown(sig));
