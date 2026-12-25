/**
 * Every environment value this process reads, resolved once, at boot.
 *
 * Read once rather than per request because a container's environment cannot change while it
 * runs, and because a value read in three places is a value that disagrees with itself in
 * one of them. The one exception is the output player, which the parent can change at runtime
 * (§4.6) — that lives in `speaker.ts`, which owns it.
 *
 * `.env` is never read by this file. In development Node is started with `--env-file=.env`;
 * in the container the values arrive through compose's `env_file:`, and **never through a
 * Dockerfile `ENV` or a COPY of .env** — a layer is public the moment the image is, and
 * `docker history` reads it back. ARCHITECTURE.md §3.1.
 */
import { serverUrl } from "./chime.ts";
import { haWeatherConfig } from "./weather.ts";
import { haLightsConfig } from "./haLights.ts";
import { haSpeechConfig } from "./speech.ts";
import { haLightConfig } from "./studioLight.ts";
import { videoConfig } from "./videoConfig.ts";
import { rommConfig } from "./romm.ts";

const str = (k: string, fallback = ""): string => (process.env[k] ?? "").trim() || fallback;

/**
 * An integer from the environment, or the fallback.
 *
 * The empty-string check is not defensive padding, it is the bug: `Number("")` is **0**, not
 * NaN, so an `isFinite` guard alone quietly turns every unset variable into zero. That set
 * VOLUME_CEILING to 0 and MA_PORT to 0 on a container started without a full `.env` — the
 * first fails silent, the second fails weird, and neither says why.
 */
export function intFrom(raw: string, fallback: number): number {
  if (!raw.trim()) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

const int = (k: string, fallback: number): number => intFrom(process.env[k] ?? "", fallback);

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * The volume ceiling, in MA's 0-100 units.
 *
 * This is a hearing-safety requirement and not a preference (PRODUCT.md), so a missing or
 * malformed value must not read as "no limit". It falls back to 50 and clamps to 0..100, and
 * `index.ts` says so at boot loudly enough that nobody deploys past it by accident.
 */
export const VOLUME_CEILING = clamp(int("VOLUME_CEILING", 50), 0, 100);

/**
 * A ListenBrainz token per profile (docs/plans/2026-11-29-studio-and-sibling.md §5.8).
 *
 * The default profile keeps `LISTENBRAINZ_TOKEN`. Every other profile reads
 * `LISTENBRAINZ_TOKEN__<ID>`: its id upper-cased, with `-` written as `_`, because a dash cannot
 * be in a variable name that a shell or a compose `env_file` will pass through. The double
 * underscore keeps the suffix apart from the base name.
 */
export const PROFILE_TOKEN_PREFIX = "LISTENBRAINZ_TOKEN__";
/** A profile id as the tail of a variable name: upper-cased, `-` written as `_`. */
const envSuffix = (profileId: string): string => profileId.toUpperCase().replace(/-/g, "_");
export const tokenEnvKey = (profileId: string): string => PROFILE_TOKEN_PREFIX + envSuffix(profileId);

/**
 * A volume ceiling per room: `VOLUME_CEILING__<ID>`, named like the token variable above.
 *
 * One VOLUME_CEILING served every profile, and the profiles are two children in two rooms with
 * two different speakers. The number is MA's 0-100 level, not a loudness: the same 50 is not
 * the same sound pressure at two pillows, so a ceiling measured in one room says nothing about
 * the other.
 *
 * **It lives in the deployment, not in a settings screen, for the same reason VOLUME_CEILING
 * does** (settings.ts): it is a hearing-safety limit that comes from an SPL meter at the pillow.
 * A screen behind a four-digit child gate, or a phone page, is somewhere it can be nudged up on
 * a noisy afternoon and left there; `.env` is changed by the person who measured, on purpose,
 * with a redeploy. The page is told the number so it can show it, read-only.
 *
 * What each room gets (`roomCeilings`), built so that a mistake never makes a room louder
 * than VOLUME_CEILING:
 *
 *   - no variable, or an empty one: VOLUME_CEILING, as before this existed.
 *   - a number: that room's ceiling, kept inside 0..100. It is a measurement of that room, so
 *     it may sit below VOLUME_CEILING or, written on purpose, above it; above is said at boot.
 *   - not a number (`3O`, `30%`): VOLUME_CEILING, and it is said at boot. Never "no limit".
 *   - one variable that two profiles' ids both map to (`kid-2` and `kid_2`): the variable cannot
 *     say whose room it measured, so both get the lower of it and VOLUME_CEILING.
 *
 * Unlike the token, the default profile reads its own variable too: skipping it would leave
 * his room at the louder shared number after a parent had written a lower one for it.
 */
export const PROFILE_CEILING_PREFIX = "VOLUME_CEILING__";
export const ceilingEnvKey = (profileId: string): string => PROFILE_CEILING_PREFIX + envSuffix(profileId);

export interface RoomCeilings {
  /** Every profile asked about, in the order given. */
  ceilings: Map<string, number>;
  /** Said at boot. */
  warnings: string[];
}

export function roomCeilings(
  shared: number,
  roomValues: Readonly<Record<string, string>>,
  profileIds: readonly string[],
): RoomCeilings {
  const ids = [...new Set(profileIds)];
  const ceilings = new Map<string, number>();
  const warnings: string[] = [];
  const byKey = new Map<string, string[]>();
  for (const id of ids) byKey.set(ceilingEnvKey(id), [...(byKey.get(ceilingEnvKey(id)) ?? []), id]);

  for (const [key, sharing] of byKey) {
    const raw = (roomValues[key] ?? "").trim();
    // Digits only. Number() would also take "1e2", "0x40" and " ", none of which is a measurement.
    const own = /^-?\d+$/.test(raw) ? clamp(Number(raw), 0, 100) : null;
    let ceiling = own ?? shared;
    if (raw && own === null) {
      warnings.push(`${key} is not a whole number; ${sharing.join(", ")} keeps VOLUME_CEILING (${shared}).`);
    } else if (own !== null && sharing.length > 1) {
      ceiling = Math.min(own, shared);
      warnings.push(`${key} could mean any of the profiles ${sharing.join(", ")}; each gets ${ceiling}, the lower of it and VOLUME_CEILING.`);
    } else if (own !== null && own > shared) {
      warnings.push(`${key} is ${own}, above VOLUME_CEILING (${shared}): ${sharing[0]}'s room may play louder than the shared limit. Right only if that room was measured.`);
    }
    for (const id of sharing) ceilings.set(id, ceiling);
  }
  // In the order asked, not grouped by variable.
  return { ceilings: new Map(ids.map((id) => [id, ceilings.get(id)!])), warnings };
}

export interface ProfileTokens {
  /** Every profile asked about. An empty string means: submit nothing for this profile. */
  tokens: Map<string, string>;
  /** Said at boot. Never contains a token. */
  warnings: string[];
}

/**
 * Which token each profile submits with.
 *
 * Built to fail closed. A listen on the wrong account is written to a public, permanent record,
 * and one child's listening on the other child's account is the exact thing a second account
 * exists to prevent. So every doubt means "no token" for the profile in doubt, never a guess:
 *
 *   - Two ids that map to one variable (`a-b` and `a_b`, or `Ab` and `AB`) get none, because the
 *     variable cannot say which of them it was meant for. The default profile's own id counts
 *     here too, even though it never reads its `__` variable, so a near-twin of it cannot read
 *     a token a parent meant for the default profile.
 *   - A token that is the same string as another profile's is refused for the non-default
 *     profile(s): that is a copy-paste of the other child's account.
 *   - The default profile reads `LISTENBRAINZ_TOKEN` only, exactly as before.
 */
export function listenbrainzTokens(
  defaultToken: string,
  profileTokens: Readonly<Record<string, string>>,
  defaultId: string,
  profileIds: readonly string[],
): ProfileTokens {
  const tokens = new Map<string, string>([[defaultId, defaultToken.trim()]]);
  const warnings: string[] = [];
  const others = [...new Set(profileIds)].filter((id) => id !== defaultId);

  const byKey = new Map<string, string[]>();
  for (const id of [defaultId, ...others]) {
    const k = tokenEnvKey(id);
    byKey.set(k, [...(byKey.get(k) ?? []), id]);
  }

  for (const id of others) {
    const key = tokenEnvKey(id);
    const sharing = byKey.get(key)!;
    const raw = (profileTokens[key] ?? "").trim();
    if (sharing.length > 1) {
      if (raw) warnings.push(`${key} could mean any of the profiles ${sharing.join(", ")}; none of them submits listens.`);
      tokens.set(id, "");
      continue;
    }
    tokens.set(id, raw);
  }

  // Same token twice: keep the default profile's, refuse every other profile holding a copy.
  const seen = new Map<string, string[]>();
  for (const [id, t] of tokens) if (t) seen.set(t, [...(seen.get(t) ?? []), id]);
  for (const ids of seen.values()) {
    if (ids.length < 2) continue;
    for (const id of ids) {
      if (id === defaultId) continue;
      tokens.set(id, "");
      warnings.push(`${tokenEnvKey(id)} is the same token as another profile's; ${id} submits no listens.`);
    }
  }
  return { tokens, warnings };
}

export const config = {
  /** Home Assistant, for her weather (weather.ts). null unless HA_URL, PLATEBUNKEN_HA_TOKEN and HA_WEATHER_ENTITY are set. */
  haWeather: haWeatherConfig({ HA_URL: str("HA_URL"), PLATEBUNKEN_HA_TOKEN: str("PLATEBUNKEN_HA_TOKEN"), HA_WEATHER_ENTITY: str("HA_WEATHER_ENTITY") }),
  /** Home Assistant's Piper, for his learning games' words and his premiere (speech.ts). null unless HA_URL, PLATEBUNKEN_HA_TOKEN and HA_TTS_VOICE are set. */
  /** Home Assistant's lights, for the studio games' room light (studioLight.ts). null unless HA_URL and PLATEBUNKEN_HA_TOKEN are set. */
  haLight: haLightConfig({ HA_URL: str("HA_URL"), PLATEBUNKEN_HA_TOKEN: str("PLATEBUNKEN_HA_TOKEN") }),
  haSpeech: haSpeechConfig({ HA_URL: str("HA_URL"), PLATEBUNKEN_HA_TOKEN: str("PLATEBUNKEN_HA_TOKEN"), HA_TTS_VOICE: str("HA_TTS_VOICE"), HA_TTS_SPEAKER: str("HA_TTS_SPEAKER") }),
  /** Home Assistant's lights, for her room light (haLights.ts). null unless HA_URL and PLATEBUNKEN_HA_TOKEN are set. */
  haLights: haLightsConfig({ HA_URL: str("HA_URL"), PLATEBUNKEN_HA_TOKEN: str("PLATEBUNKEN_HA_TOKEN") }),
  /** The Home Assistant bridge over MQTT (haBridge.ts). Off unless MQTT_HOST is set. */
  mqtt: {
    host: str("MQTT_HOST"),
    port: int("MQTT_PORT", 1883),
    username: str("MQTT_USER"),
    password: str("MQTT_PASSWORD"),
    prefix: str("MQTT_DISCOVERY_PREFIX", "homeassistant"),
  },
  /** This server's own address as Music Assistant reaches it, to fetch the alarm's chime (chime.ts). null unless SERVER_URL is an http(s) address. */
  serverUrl: serverUrl(str("SERVER_URL")),
  port: int("PORT", 8080),
  /** 0.0.0.0 in a container: the port is published by the runtime, not chosen here. */
  host: str("HOST", "0.0.0.0"),

  ma: {
    host: str("MA_HOST"),
    port: int("MA_PORT", 8095),
    token: str("MA_TOKEN"),
    get baseUrl() { return `http://${this.host}:${this.port}`; },
  },

  /** The default output. The parent can change it at runtime; this is where it starts. */
  playerId: str("PLAYER_ID_PRIMARY"),

  volume: {
    /** The shared ceiling. A room may have its own: ask `ceilingFor` (ceiling.ts), not this. */
    ceiling: VOLUME_CEILING,
    start: clamp(int("VOLUME_START", 15), 0, VOLUME_CEILING),
    /**
     * Every `VOLUME_CEILING__<ID>` in the environment, by variable name. A snapshot like the
     * tokens below; `roomCeilings` decides which room each belongs to, because the profiles
     * live in the store.
     */
    roomCeilings: Object.fromEntries(
      Object.keys(process.env).filter((k) => k.startsWith(PROFILE_CEILING_PREFIX)).map((k) => [k, str(k)]),
    ) as Readonly<Record<string, string>>,
  },

  profile: {
    id: str("PROFILE_ID", "child_a"),
    label: str("PROFILE_LABEL", "child_a"),
  },

  databasePath: str("DATABASE_PATH", "./data/platebunken.sqlite"),

  /**
   * The seed playlist — the parent's hand-built starting point for the crate (§5).
   *
   * Read here rather than in the command that uses it. It used to be read straight out of
   * `process.env` inside `scripts/db-seed.ts`, which is how it came to be left out of the
   * deployed `.env` entirely: a key nothing in the server reads looks script-only right up
   * until the script becomes a command inside the container.
   */
  seed: {
    playlistId: str("SEED_PLAYLIST_ID"),
    provider: str("SEED_PLAYLIST_PROVIDER", "qobuz"),
  },

  /**
   * How many daily backups of the crate to keep in the volume, beside the store.
   *
   * A week by default: long enough that a mistake made on a Friday is still recoverable on a
   * Monday, short enough that a volume nobody watches cannot fill with them. 0 keeps every
   * backup forever, which is a choice and not a mistake — see `prune`.
   */
  backupKeep: int("BACKUP_KEEP", 7),

  curate: {
    /**
     * Ceiling on how many albums one curation run may add to the queue. Ten seconds a day at
     * /admin, not ten minutes — the queue is reviewed by a parent on a phone, and a run that
     * adds two hundred candidates is a run that stops the queue being reviewed at all.
     */
    maxSuggestions: int("CURATE_MAX", 24),
  },

  /**
   * Where the built page lives. A path rather than a bundle: `vite build` writes it and this
   * process serves it, so there is exactly one origin and no CORS story to get wrong.
   */
  publicDir: str("PUBLIC_DIR", "./dist/public"),

  /** Shown in the parent's Device tab so a failed DHCP reservation is visible somewhere. */
  kioskIp: str("KIOSK_IP") || null,

  /**
   * The four digits in front of the parent surfaces — the settings screen on the device, and
   * the review queue at /admin.
   *
   * **A child gate, not security**, and it must not be mistaken for one: it is compared in
   * front-end JavaScript and it is readable by anyone who opens the page source. It stops a
   * four-year-old. The real boundaries are elsewhere and always were — the kiosk lockdown
   * (§8), the LAN, and the fact that no credential for Music Assistant, Qobuz, ListenBrainz or
   * the store is ever in a page.
   *
   * It lives here so the two surfaces cannot drift to different codes, which is what happens
   * when a constant is written down twice.
   */
  gatePin: str("GATE_PIN", "1234"),
  /**
   * The parent's PIN for writing her note (pinGuard.ts): a real secret, 6 to 12 digits, never sent
   * to a browser. Unlike GATE_PIN, which is a child gate written into /admin's page. Unset: notes
   * cannot be written.
   */
  notePin: str("NOTE_PIN"),
  /**
   * The home dashboard's key to the kiosks' state and commands (kioskAdmin.ts), at least 32
   * characters. A secret, sent only by the dashboard's server. Unset: those two routes are 404.
   */
  kioskAdminToken: str("KIOSK_ADMIN_TOKEN"),
  /**
   * Her chat's bot (telegram.ts): the adults on her list write to it, and only this server talks
   * to it. Optional: empty, the worker is off and Pappa writes from /admin alone. A secret, kept
   * in Bitwarden and in the server's `.env`; never sent to a browser, never logged.
   */
  telegramToken: str("TELEGRAM_BOT_TOKEN") || null,
  /**
   * His music videos (videoConfig.ts, plan 2026-12-13-music-videos.md): a Jellyfin playlist, a
   * dedicated non-admin Jellyfin user, and the profile that gets them. null (off) unless
   * JELLYFIN_URL, JELLYFIN_USER, JELLYFIN_PASSWORD, JELLYFIN_PLAYLIST_ID and VIDEO_PROFILE_ID are
   * all set. The password is a secret, never sent to a browser, never logged.
   */
  /** The games room's RomM (romm.ts, PROTOTYPE): null (off) unless ROMM_URL and ROMM_TOKEN are set. */
  romm: rommConfig({
    ROMM_URL: str("ROMM_URL"), ROMM_TOKEN: str("ROMM_TOKEN"), ROMM_PUBLIC_URL: str("ROMM_PUBLIC_URL"), ROMM_COLLECTION_ID: str("ROMM_COLLECTION_ID"),
  }),
  videos: videoConfig({
    JELLYFIN_URL: str("JELLYFIN_URL"), JELLYFIN_USER: str("JELLYFIN_USER"), JELLYFIN_PASSWORD: str("JELLYFIN_PASSWORD"),
    JELLYFIN_PLAYLIST_ID: str("JELLYFIN_PLAYLIST_ID"), VIDEO_PROFILE_ID: str("VIDEO_PROFILE_ID"),
    VIDEO_DIR: str("VIDEO_DIR"), VIDEO_CACHE_DIR: str("VIDEO_CACHE_DIR"), YTDLP_BIN: str("YTDLP_BIN"), FFMPEG_BIN: str("FFMPEG_BIN"),
  }),

  /**
   * ListenBrainz submission. Empty disables it entirely — silent, not broken.
   *
   * The token is read HERE and never leaves the server, exactly like `MA_TOKEN`: the page must
   * never hold it. There is deliberately no username setting, because the API identifies the
   * account by the token alone and this repository must not name the account. See the header
   * of `scrobble.ts` and docs/research/07.
   */
  listenbrainz: {
    /** The default profile's token. Unchanged since before profiles existed. */
    token: str("LISTENBRAINZ_TOKEN"),
    /**
     * Every `LISTENBRAINZ_TOKEN__<ID>` in the environment, by variable name, for the other
     * profiles. Taken as a snapshot here like everything else; `listenbrainzTokens` below
     * decides which profile each one belongs to, because the profiles live in the store.
     */
    profileTokens: Object.fromEntries(
      Object.keys(process.env).filter((k) => k.startsWith(PROFILE_TOKEN_PREFIX)).map((k) => [k, str(k)]),
    ) as Readonly<Record<string, string>>,
  },
} as const;

/**
 * Whether Music Assistant is configured at all: a host and a credential.
 *
 * Deliberately says NOTHING about which speaker to use. `PLAYER_ID_PRIMARY` is only the
 * *default* output — the parent can choose another at runtime and that choice is stored — so
 * folding it in here made the env var the sole authority over something it does not own. See
 * `canPlay()` in speaker.ts, which asks about the player that is actually selected.
 */
export const maConfigured = (): boolean => Boolean(config.ma.host && config.ma.token);
