/**
 * The weather on her wall, in "Hva skjer i dag?" (docs/plans/2026-11-29-studio-and-sibling.md §7a).
 *
 * Read through Home Assistant, not from MET directly: the household's HA already runs the met.no
 * integration for the place, so the wall needs no coordinates and makes no request of its own
 * to MET. Two calls, with a long-lived token for a non-admin HA user:
 *
 *   GET  /api/states/<entity>                                 the weather now
 *   POST /api/services/weather/get_forecasts?return_response  today's high, low and precipitation
 *
 * The `forecast` attribute left the state in HA 2024.3; the service is the only way to it now.
 *
 * The address, the token and the entity id live in `.env` only (HA_URL, PLATEBUNKEN_HA_TOKEN,
 * HA_WEATHER_ENTITY), never in the repo: an entity id names the household's place.
 *
 * Nothing here throws. HA away, a refused token or a strange answer is "no weather" (the wall
 * leaves the line out) and a log line for the parent, never an error on her screen.
 */

/** The pictures the wall can draw. A small set on purpose: words do the rest. */
export type WeatherKind = "sol" | "natt" | "delvis" | "sky" | "tåke" | "regn" | "sludd" | "snø" | "torden" | "vind";

export interface Weather {
  kind: WeatherKind;
  /** The condition in words she can read, "Litt sol og skyer". */
  word: string;
  /** Whole degrees Celsius, now. */
  temp: number | null;
  /** Today's high and low, whole degrees Celsius, from the daily forecast. */
  high: number | null;
  low: number | null;
  /** Today's precipitation in mm, as met.no gives it. */
  precip: number | null;
  /** Whole metres per second, as yr says it. */
  wind: number | null;
  /** The day's own condition, when it differs from now ("Snø" later on a cloudy morning). */
  later: { kind: WeatherKind; word: string } | null;
}

/**
 * HA's condition strings (homeassistant/components/weather/const.py, ATTR_CONDITION_*), to a
 * picture and the words yr would use. An unknown one is cloud: it is never a made-up sun.
 */
const CONDITIONS: Record<string, [WeatherKind, string]> = {
  "clear-night": ["natt", "Klart"],
  sunny: ["sol", "Sol"],
  partlycloudy: ["delvis", "Litt sol og skyer"],
  cloudy: ["sky", "Skyet"],
  fog: ["tåke", "Tåke"],
  rainy: ["regn", "Regn"],
  pouring: ["regn", "Mye regn"],
  snowy: ["snø", "Snø"],
  "snowy-rainy": ["sludd", "Sludd"],
  hail: ["sludd", "Hagl"],
  lightning: ["torden", "Torden"],
  "lightning-rainy": ["torden", "Torden og regn"],
  windy: ["vind", "Vind"],
  "windy-variant": ["vind", "Vind og skyer"],
  exceptional: ["sky", "Uvær"],
};
const condition = (c: string): [WeatherKind, string] => CONDITIONS[c] ?? ["sky", "Skyet"];

/** HA's wind units (homeassistant/const.py, UnitOfSpeed) to metres per second. */
const TO_MS: Record<string, number> = { "m/s": 1, "km/h": 1 / 3.6, mph: 0.44704, kn: 0.514444, "ft/s": 0.3048 };

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function celsius(v: unknown, unit: unknown): number | null {
  const n = num(v);
  if (n === null) return null;
  return Math.round(unit === "°F" ? (n - 32) * (5 / 9) : n);
}

/**
 * The weather, from what HA answered. `state` is /api/states/<entity>; `forecast` is the
 * get_forecasts response, or null when that call failed. null when HA cannot read the entity.
 */
export function weatherFrom(state: unknown, forecast: unknown, entity: string): Weather | null {
  const s = obj(state);
  const c = typeof s?.state === "string" ? s.state : "";
  if (!c || c === "unavailable" || c === "unknown") return null;
  const a = obj(s!.attributes) ?? {};
  const tUnit = a.temperature_unit;
  const [kind, word] = condition(c);

  const wind = num(a.wind_speed);
  const factor = TO_MS[String(a.wind_speed_unit ?? "")];
  const items = obj(obj(obj(forecast)?.service_response)?.[entity])?.forecast;
  const day = Array.isArray(items) ? obj(items[0]) : null;
  const dayC = typeof day?.condition === "string" ? condition(day.condition) : null;

  return {
    kind, word,
    temp: celsius(a.temperature, tUnit),
    high: day ? celsius(day.temperature, tUnit) : null,
    low: day ? celsius(day.templow, tUnit) : null,
    precip: day ? num(day.precipitation) : null,
    wind: wind !== null && factor ? Math.round(wind * factor) : null,
    later: dayC && dayC[0] !== kind ? { kind: dayC[0], word: dayC[1] } : null,
  };
}

export interface HaWeatherConfig { url: string; token: string; entity: string }

/** From the environment, or null: weather is off unless all three are set and sane. */
export function haWeatherConfig(env: Readonly<Record<string, string | undefined>>): HaWeatherConfig | null {
  const url = (env.HA_URL ?? "").trim().replace(/\/+$/, "");
  const token = (env.PLATEBUNKEN_HA_TOKEN ?? "").trim();
  const entity = (env.HA_WEATHER_ENTITY ?? "").trim();
  if (!/^https?:\/\/[^/\s]+$/.test(url) || !token || !/^weather\.[a-z0-9_]+$/.test(entity)) return null;
  return { url, token, entity };
}

export interface WeatherOptions {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  log?: (message: string) => void;
}

/** One answer per ten minutes for every wall; met.no itself only updates about hourly. */
const FRESH_MS = 10 * 60_000;
/** How long the last good answer stands in when HA is away. Older is not today's weather. */
const STALE_MS = 3 * 60 * 60_000;
const TIMEOUT_MS = 5_000;

export function createWeather(cfg: HaWeatherConfig | null, opts: WeatherOptions = {}) {
  const fetch = opts.fetch ?? globalThis.fetch;
  const now = opts.now ?? Date.now;
  const log = opts.log ?? ((m: string) => console.error(`[weather] ${m}`));
  let good: { at: number; w: Weather } | null = null;
  let askedAt = -Infinity;
  let inFlight: Promise<Weather | null> | null = null;

  async function call(path: string, init: RequestInit = {}): Promise<unknown> {
    const r = await fetch(`${cfg!.url}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${cfg!.token}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // The status alone: HA's error bodies are short, but nothing from a refused call is logged.
    if (!r.ok) throw new Error(`HA answered ${r.status} for ${path.split("?")[0]}`);
    return r.json();
  }

  async function ask(): Promise<Weather | null> {
    askedAt = now();
    try {
      const state = await call(`/api/states/${cfg!.entity}`);
      const forecast = await call("/api/services/weather/get_forecasts?return_response", {
        method: "POST", body: JSON.stringify({ entity_id: cfg!.entity, type: "daily" }),
      }).catch((e: Error) => { log(`forecast: ${e.message}`); return null; });
      const w = weatherFrom(state, forecast, cfg!.entity);
      if (w) good = { at: askedAt, w };
      else log("the weather entity has no reading");
    } catch (e) {
      log((e as Error).message);
    }
    return good && now() - good.at <= STALE_MS ? good.w : null;
  }

  return {
    async get(): Promise<Weather | null> {
      if (!cfg) return null;
      if (inFlight) return inFlight;
      if (now() - askedAt < FRESH_MS) return good && now() - good.at <= STALE_MS ? good.w : null;
      inFlight = ask().finally(() => { inFlight = null; });
      return inFlight;
    },
  };
}
