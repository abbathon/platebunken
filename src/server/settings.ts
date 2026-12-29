/**
 * The settings that outlive a reboot, and the ones that deliberately do not.
 *
 * Before this, every setting lived in page memory: a kiosk that reboots nightly forgot the
 * theme, the language and the numeral face every morning, and the speaker the parent picked
 * reverted to `PLAYER_ID_PRIMARY` on every container restart — which, with a container, is
 * every redeploy.
 *
 * **VOLUME_CEILING is not here, and that is the point.** It is a hearing-safety limit set from
 * an SPL measurement at the pillow (PRODUCT.md), so it belongs to the deployment, not to a
 * screen behind a four-digit gate that stops a four-year-old and nobody else. The server sends
 * it so the page can show the real number instead of a local default that disagreed with it —
 * read-only, and changing it means changing `.env` and redeploying, on purpose. A room with its
 * own ceiling (`VOLUME_CEILING__<ID>`, config.ts) is shown its own, and that is `.env` too.
 */
import type { DatabaseSync } from "node:sqlite";
import { settings as readDefault, setSettings as writeDefault } from "../store/crate.ts";
import { profileSettings, setProfileSettings } from "../store/profiles.ts";
import { config } from "./config.ts";
import { bedtimeOf, exceptionOf, type Bedtime, type Exception } from "../store/bedtime.ts";
import { ceilingFor, serverCeiling, startFor, volumeLimitOf } from "./ceiling.ts";
import { isVoiceName, speakerNumber } from "./speech.ts";
import { CRATE_THEMES, WALL_THEMES } from "./themeNames.ts";

/**
 * Where a profile's settings live. The default profile (PROFILE_ID) keeps the v3 `setting`
 * table it has always used, so his settings screen reads and writes the same rows as before
 * profiles existed. Every other profile has its own rows in `profile_setting` (schema v7).
 * Omitting the profile means the default one, which is what every caller did until now.
 */
export const isDefaultProfile = (profileId?: string): boolean => !profileId || profileId === config.profile.id;
const read = (db: DatabaseSync, profileId?: string) =>
  isDefaultProfile(profileId) ? readDefault(db) : profileSettings(db, profileId!);
const write = (db: DatabaseSync, patch: Record<string, unknown>, profileId?: string) =>
  isDefaultProfile(profileId) ? writeDefault(db, patch) : setProfileSettings(db, profileId!, patch);

/** The mark drawn beside a track he keeps choosing. `bar` is the quietest: no glyph at all. */
export const FAVOURITE_MARKS = [
  "bar", "heart", "pentagram", "sigil", "bolt", "flame", "pick", "skull",
  "helmet", "shield", "sword", "hammer", "dot",
] as const;
export type FavouriteMark = (typeof FAVOURITE_MARKS)[number];

/**
 * How often the kiosk changes theme on its own. "off" keeps whatever was last chosen — by the
 * parent here, or by him on the discs. A theme holds no spatial information (themes.ts, rule 3),
 * so a change of room is the one kind of change that cannot move anything he has memorised.
 */
export const THEME_ROTATIONS = ["off", "15m", "1h", "1d"] as const;
export type ThemeRotation = (typeof THEME_ROTATIONS)[number];

/** The visualiser behind the now-playing view (src/ui/src/visualiser.ts), or off. */
export const VIS_MODES = ["off", "regnbue", "signal", "puls"] as const;
export type VisMode = (typeof VIS_MODES)[number];

/**
 * What happens to the record while he plays the studio (plan §1, "Records and instruments").
 * `mix` leaves it alone; `duck` lowers it; `pause` stops it. Done by the server, to the Music
 * Assistant player — see studio.ts.
 */
export const STUDIO_RECORD_MODES = ["mix", "duck", "pause"] as const;
export type StudioRecordMode = (typeof STUDIO_RECORD_MODES)[number];

/**
 * The studio's games (src/ui/src/studio/games/games.ts), each the parent's to switch on;
 * "bokstavrop", Bokstavbandet's call (a way to play it, not a game of its own); and "premiere",
 * a moment rather than a game (research/14 #9). None is on by default: off, the
 * studio is free play and never asks him anything (plan §2d). A game that is on still shows
 * only when its hardware is there (the page decides that). An id from the first round of
 * games (2026-11) is not known any more and drops out of the stored setting.
 */
export const STUDIO_GAMES = ["remiks", "papegoye", "kjempe", "konsert", "syng", "band", "telle", "bokstav", "bokstavrop", "snurr", "loype", "dunk", "refreng", "synge", "premiere"] as const;
export type StudioGame = (typeof STUDIO_GAMES)[number];
/**
 * On until the parent turns them off (owner, 2026-12-30: the karaoke is on by default). What was
 * turned off is kept by itself, so a list from before these games existed does not read as a no.
 */
export const GAMES_ON: readonly StudioGame[] = ["refreng", "synge"];
const GAMES_OFF_KEY = "studioGamesOff";
/** The sound sets the parent listens to first (src/ui/src/studio/samples.ts, ASKED_FOR). */
export const STUDIO_SETS = ["vehicles", "house", "forest"] as const;
export type StudioSet = (typeof STUDIO_SETS)[number];

/**
 * The games that listen through the microphone. While one runs, the record waits (studio.ts). Not
 * "refreng" and "synge": they listen too, but over his record, which plays on.
 */
export const STUDIO_MIC_GAMES: readonly StudioGame[] = ["papegoye", "konsert", "syng", "band"];

/**
 * How one of the pad controller's endless knobs encodes a turn (src/ui/src/studio/midi.ts,
 * `KnobMode`). Nobody has published what the JP-1 sends (docs/research/12-jp1-midi.md §3), so
 * it is the parent's setting per knob, read off /admin's MIDI monitor once, and `absolute`
 * until then. It is never guessed from the values as they arrive.
 */
export const STUDIO_KNOB_MODES = ["absolute", "twos", "offset", "sign"] as const;
export type StudioKnobMode = (typeof STUDIO_KNOB_MODES)[number];
export const STUDIO_KNOBS = 8;
/** studioMix runs -STUDIO_MIX_STEPS … +STUDIO_MIX_STEPS. */
export const STUDIO_MIX_STEPS = 2;

/** studioPadLightLevel runs 1 … PAD_LIGHT_LEVELS (src/ui/src/studio/padLights.ts, LEVELS). */
export const PAD_LIGHT_LEVELS = 3;

/** A Home Assistant light entity id. Stored, never committed: it names a room. */
export const isLightEntity = (x: unknown): x is string => typeof x === "string" && /^light\.[a-z0-9_]{1,64}$/.test(x);

/** How far `duck` lowers the record, as a percentage of its volume. */
export const DUCK_PERCENTS = [25, 50, 75] as const;
export type DuckPercent = (typeof DUCK_PERCENTS)[number];

export interface StoredSettings {
  lang: "nb" | "en";
  theme: string;
  numeralFace: string;
  /** The ALGORITHMIC mark — derived from play counts, never declared. */
  favouriteMark: FavouriteMark;
  /**
   * The MANUAL mark — a track he was told is a favourite, through a tap or from admin. A
   * separate setting so the parent can pick a shape that cannot be confused with the
   * algorithmic one above, even if they change either later.
   */
  manualFavouriteMark: FavouriteMark;
  /** Marks off entirely. Some children chase a mark; this is the way back out. */
  favouritesShown: boolean;
  tricklePerDay: number;
  themeRotation: ThemeRotation;
  visualiser: VisMode;
  /**
   * The studio: pads and a keyboard played in the page (src/ui/src/studio/). Off by default,
   * and off means the page never opens the MIDI socket or an AudioContext — the record player
   * he uses today is unchanged until the parent turns this on.
   */
  studioEnabled: boolean;
  studioRecordMode: StudioRecordMode;
  studioDuckPercent: DuckPercent;
  /**
   * The pads against the record, set on the studio screen (owner, 2026-12-11): -2 … +2 steps of
   * 6 dB from "as loud as the record". The pads still follow the speaker's volume and ceiling.
   */
  studioMix: number;
  /** The games the parent switched on. Empty: free play only. */
  studioGames: StudioGame[];
  /** The newest sound sets the parent has listened to and switched on. Empty: his box is as it was. */
  studioSets: StudioSet[];
  /** The room light some games may brighten and colour (HA), or null for none. */
  studioLight: string | null;
  /**
   * The studio's microphone: part of its name as the kiosk's browser lists it (/admin shows the
   * list). Empty means "the plugged-in one": never the laptop's own (src/ui/src/studio/mic.ts).
   */
  studioMic: string;
  /** Each knob's encoding, knob 1 first. Always STUDIO_KNOBS long. */
  studioKnobs: StudioKnobMode[];
  /**
   * The lights under his real pads follow the screen (src/ui/src/studio/lights.ts). Off by default,
   * and strictly true to be on: scripts/pad-light-test.py must have passed on the real pad first.
   * Off, the page never says a word to the pad.
   */
  studioPadLights: boolean;
  /** How bright, 1 … PAD_LIGHT_LEVELS. In the evening and at night the page takes much less. */
  studioPadLightLevel: number;
  /**
   * His music videos (docs/plans/2026-12-13-music-videos.md): the video shelf on his rail and
   * every child video route. Off by default, and strictly true to be on (the owner turns it on
   * for Christmas, 2026-12-14). Only the profile the server gives videos (VIDEO_PROFILE_ID) uses it.
   */
  videosEnabled: boolean;
  /**
   * When videos are open, "HH:MM" to "HH:MM" in the server's time, or null for always. Outside
   * these hours the shelf is there but asleep; a video already playing plays to its end.
   */
  videoHours: VideoHours | null;
  /**
   * The games room (romm.ts, gamesRoutes.ts; PROTOTYPE): RomM's games on this profile's kiosk.
   * Off by default and strictly true to be on; the parent's alone (PARENT_SETTINGS). Off, every
   * game route answers 404 and neither kiosk draws anything of it.
   */
  gamesEnabled: boolean;
  /** Which of the games this child has, by RomM's ids. Null: all of them. The parent's alone. */
  gamesShown: number[] | null;
  /** The ones the parent has marked as good for two: a small mark on the box. */
  gamesForTwo: number[];
  /** When everything but the music sleeps, or null for never (bedtime.ts). The parent's alone. */
  bedtime: Bedtime | null;
  /** Tonight's exception to it (store/bedtime.ts), or null. Over by itself in the morning. */
  bedtimeTonight: Exception | null;
  sources: { listenbrainz: boolean; lastfm: boolean; deezer: boolean; charts: boolean };
  /**
   * The parent's own volume limit for this kiosk, 10 to 100 (ceiling.ts), set in /admin. Null
   * means what the server's .env says. The parent's alone (PARENT_SETTINGS).
   */
  volumeLimit: number | null;
  /** The MA player the crate plays to. Null means "whatever .env says". */
  playerId: string | null;
  /** That player's display name, cached at the moment it was chosen. See `setTarget`. */
  playerName: string | null;
  /**
   * A Piper voice of the profile's own (speech.ts), chosen in /admin before 0.9.63; nothing sets
   * it now. Null means the standard voice from `.env` (HA_TTS_VOICE, with HA_TTS_SPEAKER).
   */
  ttsVoice: string | null;
  /** A speaker inside a multi-speaker voice; null is the voice's own default. Only with ttsVoice. */
  ttsSpeaker: number | null;
}

/**
 * Which suggestion sources are actually built.
 *
 * The server decides this, not the page. A toggle the parent can flip that changes nothing is
 * the same lie as a setting nothing reads — and this product has now shipped two of those
 * (`tricklePerDay`, which did nothing until the trickle was written, and these). The page
 * renders what this says, so the two can never drift.
 *
 * `listenbrainz` is ListenBrainz Labs `similar-artists`, which `src/curate/` uses. The rest are
 * in ARCHITECTURE.md §5 as intended sources and are not written yet. Flip one to true in the
 * same commit that implements it, never before.
 */
export const SOURCE_AVAILABLE: Readonly<Record<keyof StoredSettings["sources"], boolean>> = {
  listenbrainz: true,
  lastfm: false,
  deezer: true,
  charts: false,
};

export const DEFAULTS: StoredSettings = {
  lang: "nb",
  theme: "natt",
  numeralFace: "archivo",
  favouriteMark: "heart",
  // Not "heart" — that is the algorithmic default. Reads instantly even small, per its own
  // note in marks.ts, and collides with nothing else on the row.
  manualFavouriteMark: "bolt",
  favouritesShown: true,
  tricklePerDay: 1,
  themeRotation: "off",
  visualiser: "regnbue",
  studioEnabled: false,
  studioRecordMode: "mix",
  studioDuckPercent: 50,
  studioMix: 0,
  studioGames: [],
  studioSets: [],
  studioLight: null,
  studioMic: "",
  studioKnobs: Array<StudioKnobMode>(STUDIO_KNOBS).fill("absolute"),
  studioPadLights: false,
  studioPadLightLevel: 2,
  videosEnabled: false,
  videoHours: null,
  gamesEnabled: false,
  gamesShown: null,
  gamesForTwo: [],
  bedtime: null,
  bedtimeTonight: null,
  sources: { listenbrainz: true, lastfm: true, deezer: true, charts: false },
  volumeLimit: null,
  playerId: null,
  playerName: null,
  ttsVoice: null,
  ttsSpeaker: null,
};

export interface VideoHours { from: string; to: string }
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Two valid, different times, or null (always open). */
export function videoHours(v: unknown): VideoHours | null {
  if (!v || typeof v !== "object") return null;
  const { from, to } = v as Record<string, unknown>;
  return typeof from === "string" && typeof to === "string" && HHMM.test(from) && HHMM.test(to) && from !== to ? { from, to } : null;
}

/** Whether videos are open at this moment. A window may run past midnight ("07:00"–"01:00"). */
export function videosOpen(hours: VideoHours | null, at = new Date()): boolean {
  if (!hours) return true;
  const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const now = at.getHours() * 60 + at.getMinutes(), a = mins(hours.from), b = mins(hours.to);
  return a < b ? now >= a && now < b : now >= a || now < b;
}

const isMark = (v: unknown): v is FavouriteMark =>
  typeof v === "string" && (FAVOURITE_MARKS as readonly string[]).includes(v);

const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const str = (v: unknown, fallback: string) => (typeof v === "string" && v ? v : fallback);

/**
 * Validate on the way OUT of the store, not only on the way in.
 *
 * A row written by an older build, a hand-edited database or a future key we dropped must not
 * be able to put an unknown value in front of the child — an unrecognised mark would render as
 * nothing and read as a bug, and an unrecognised theme would render as no theme at all.
 */
const offOf = (s: object): unknown[] => { const v = (s as Record<string, unknown>)[GAMES_OFF_KEY]; return Array.isArray(v) ? v : []; };

export function load(db: DatabaseSync, profileId?: string): StoredSettings {
  const s = read(db, profileId) as Partial<StoredSettings>;
  const src = (s.sources ?? {}) as Partial<StoredSettings["sources"]>;
  return {
    lang: s.lang === "en" ? "en" : "nb",
    theme: str(s.theme, DEFAULTS.theme),
    numeralFace: str(s.numeralFace, DEFAULTS.numeralFace),
    favouriteMark: isMark(s.favouriteMark) ? s.favouriteMark : DEFAULTS.favouriteMark,
    manualFavouriteMark: isMark(s.manualFavouriteMark) ? s.manualFavouriteMark : DEFAULTS.manualFavouriteMark,
    favouritesShown: bool(s.favouritesShown, DEFAULTS.favouritesShown),
    tricklePerDay: Number.isFinite(s.tricklePerDay) ? Number(s.tricklePerDay) : DEFAULTS.tricklePerDay,
    themeRotation: (THEME_ROTATIONS as readonly string[]).includes(s.themeRotation as string)
      ? s.themeRotation as ThemeRotation : DEFAULTS.themeRotation,
    visualiser: (VIS_MODES as readonly string[]).includes(s.visualiser as string)
      ? s.visualiser as VisMode : DEFAULTS.visualiser,
    // Strictly true, not truthy: a stray value must not switch on a feature nobody chose.
    studioEnabled: s.studioEnabled === true,
    studioRecordMode: (STUDIO_RECORD_MODES as readonly string[]).includes(s.studioRecordMode as string)
      ? s.studioRecordMode as StudioRecordMode : DEFAULTS.studioRecordMode,
    studioDuckPercent: (DUCK_PERCENTS as readonly number[]).includes(s.studioDuckPercent as number)
      ? s.studioDuckPercent as DuckPercent : DEFAULTS.studioDuckPercent,
    studioMix: Number.isInteger(s.studioMix) && Math.abs(s.studioMix as number) <= STUDIO_MIX_STEPS
      ? s.studioMix as number : DEFAULTS.studioMix,
    // Only known games, each once, in the canonical order: a stray value switches nothing on.
    studioGames: STUDIO_GAMES.filter((g) => (Array.isArray(s.studioGames) && (s.studioGames as unknown[]).includes(g))
      || (GAMES_ON.includes(g) && !offOf(s).includes(g))),
    studioSets: Array.isArray(s.studioSets) ? STUDIO_SETS.filter((x) => (s.studioSets as unknown[]).includes(x)) : [],
    studioLight: isLightEntity(s.studioLight) ? s.studioLight : null,
    // A name to look for, not markup: control characters go, and it is short.
    studioMic: typeof s.studioMic === "string" ? s.studioMic.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100) : "",
    // Exactly eight, each a known encoding; anything else is absolute, which changes nothing.
    studioKnobs: Array.from({ length: STUDIO_KNOBS }, (_, i) => {
      const m = Array.isArray(s.studioKnobs) ? (s.studioKnobs as unknown[])[i] : undefined;
      return (STUDIO_KNOB_MODES as readonly unknown[]).includes(m) ? m as StudioKnobMode : "absolute";
    }),
    studioPadLights: s.studioPadLights === true,
    studioPadLightLevel: Number.isInteger(s.studioPadLightLevel) && (s.studioPadLightLevel as number) >= 1 && (s.studioPadLightLevel as number) <= PAD_LIGHT_LEVELS
      ? s.studioPadLightLevel as number : DEFAULTS.studioPadLightLevel,
    videosEnabled: s.videosEnabled === true,
    videoHours: videoHours(s.videoHours),
    gamesEnabled: s.gamesEnabled === true,
    gamesShown: gameIds(s.gamesShown),
    gamesForTwo: gameIds(s.gamesForTwo) ?? [],
    bedtime: bedtimeOf(s.bedtime),
    bedtimeTonight: exceptionOf(s.bedtimeTonight),
    sources: {
      listenbrainz: bool(src.listenbrainz, true),
      lastfm: bool(src.lastfm, true),
      deezer: bool(src.deezer, true),
      charts: bool(src.charts, false),
    },
    volumeLimit: volumeLimitOf(s.volumeLimit),
    playerId: typeof s.playerId === "string" && s.playerId ? s.playerId : null,
    playerName: typeof s.playerName === "string" && s.playerName ? s.playerName : null,
    ttsVoice: isVoiceName(s.ttsVoice) ? s.ttsVoice : null,
    ttsSpeaker: isVoiceName(s.ttsVoice) ? speakerNumber(s.ttsSpeaker) : null,
  };
}

/** RomM's ids, each once, or null when it is no list. */
export const gameIds = (x: unknown): number[] | null =>
  Array.isArray(x) ? [...new Set(x.filter((n): n is number => Number.isInteger(n) && n > 0))].slice(0, 1000) : null;

/**
 * The switches only a logged-in parent may write. /api/settings is a child route (his kiosk
 * saves the theme and the mix without a login), so without this list anything on the network
 * could turn his videos on, open games kept back for later, or point the studio at any light
 * in the house. Every key here is written from /admin alone; what the kiosk's own settings
 * screen writes (the theme, the studio switch and its record mode, the sources) is not here.
 */
export const PARENT_SETTINGS: readonly (keyof StoredSettings)[] = [
  "videosEnabled", "videoHours", "gamesEnabled", "gamesShown", "gamesForTwo", "bedtime", "bedtimeTonight", "studioGames", "studioSets", "studioLight", "studioMic", "studioKnobs",
  "studioPadLights", "studioPadLightLevel", "ttsVoice", "ttsSpeaker", "volumeLimit",
];

/** Only known keys are written. An unknown key in a PUT is dropped, not stored. */
export function save(db: DatabaseSync, patch: Record<string, unknown>, profileId?: string): StoredSettings {
  const allowed = new Set(Object.keys(DEFAULTS));
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) if (allowed.has(k)) clean[k] = v;
  const games = clean.studioGames;
  if (Array.isArray(games)) clean[GAMES_OFF_KEY] = GAMES_ON.filter((g) => !games.includes(g));
  if (Object.keys(clean).length) write(db, clean, profileId);
  return load(db, profileId);
}

/** Some song is ticked for "Rop refrenget" (refreng.ts keeps them). */
export const refrengHasSongs = (db: DatabaseSync, profileId: string): boolean => {
  const v = profileSettings(db, profileId).refreng;
  return Array.isArray(v) && v.length > 0;
};

/** What the page receives: the stored settings plus the read-only facts from the environment. */
export function wireSettings(db: DatabaseSync, profileId?: string) {
  return {
    ...load(db, profileId),
    /** What holds now: the parent's `volumeLimit`, or the server's. Never written by this name. */
    volumeCeiling: ceilingFor(db, profileId),
    volumeStart: startFor(db, profileId),
    /** What the limit is when the parent has set none here (.env). */
    volumeServer: serverCeiling(db, profileId),
    /** Tells the kiosk's own settings page to show those two as facts: the limit is set in /admin. */
    volumeReadOnly: true,
    marks: FAVOURITE_MARKS,
    /**
     * Which of the source toggles mean anything yet. The page draws the rest as "not built",
     * rather than as a control that quietly does nothing.
     */
    sourcesAvailable: SOURCE_AVAILABLE,
    /** The themes this profile's screen has: his crate's worlds, or the wall's paints (/admin). */
    themes: isDefaultProfile(profileId) ? CRATE_THEMES : WALL_THEMES,
    /** Whether this profile is the one the server gives music videos (VIDEO_PROFILE_ID with Jellyfin set). */
    videosAvailable: !!config.videos && config.videos.profileId === (profileId || config.profile.id),
    /** Whether the video hours let him in right now (the server's clock, not the kiosk's). */
    videosOpenNow: videosOpen(videoHours(load(db, profileId).videoHours)),
    /** The studio's record guard acts on the default profile's speaker only (app.ts, studio.ts). */
    studioAvailable: isDefaultProfile(profileId),
    /** "Rop refrenget" has a song to play (refreng.ts): without one its tile is not shown. */
    refrengReady: refrengHasSongs(db, profileId || config.profile.id),
    /** What the studio games can reach: a room light (HA), and a voice for "Premiere". */
    studioHa: { light: config.haLight !== null, voice: config.haSpeech !== null },
    /**
     * The child gate's four digits, so the page does not carry its own copy. Sending it is not
     * a leak: it was already compiled into the bundle, and it is a child gate — see config.ts.
     */
    gatePin: config.gatePin,
  };
}
