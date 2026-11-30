/**
 * The weather on her wall, read from Home Assistant's met.no entity (weather.ts).
 *
 *   node --test src/server/weather.test.ts
 *
 * Every entity id and address here is made up. The real ones live in `.env` only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createWeather, haWeatherConfig, weatherFrom, type Weather } from "./weather.ts";

const state = (condition: string, attrs: Record<string, unknown> = {}) => ({
  entity_id: "weather.home", state: condition, last_updated: "2026-11-30T07:00:00+00:00",
  attributes: { temperature: -2.4, temperature_unit: "°C", wind_speed: 18, wind_speed_unit: "km/h", precipitation_unit: "mm", ...attrs },
});
const daily = (items: Record<string, unknown>[]) => ({
  changed_states: [], service_response: { "weather.home": { forecast: items } },
});
const today = { datetime: "2026-11-30T11:00:00+00:00", condition: "snowy", temperature: 0.6, templow: -4.2, precipitation: 3.1 };

test("now, today's high and low, and the snow to come, in her words", () => {
  const w = weatherFrom(state("partlycloudy"), daily([today]), "weather.home")!;
  assert.deepEqual(w, {
    kind: "delvis", word: "Litt sol og skyer", temp: -2, high: 1, low: -4, precip: 3.1, wind: 5,
    later: { kind: "snø", word: "Snø" },
  } satisfies Weather);
});

test("every met.no condition has a picture and a word; an unknown one is just cloud", () => {
  const kinds: Record<string, string> = {
    "clear-night": "natt", sunny: "sol", partlycloudy: "delvis", cloudy: "sky", fog: "tåke",
    rainy: "regn", pouring: "regn", snowy: "snø", "snowy-rainy": "sludd", hail: "sludd",
    lightning: "torden", "lightning-rainy": "torden", windy: "vind", "windy-variant": "vind", exceptional: "sky",
  };
  for (const [c, k] of Object.entries(kinds)) {
    const w = weatherFrom(state(c), null, "weather.home")!;
    assert.equal(w.kind, k, c);
    assert.ok(w.word.length > 0, c);
  }
  assert.equal(weatherFrom(state("plasma-storm"), null, "weather.home")!.kind, "sky");
});

test("wind is said in metres per second, whatever unit HA was set to", () => {
  assert.equal(weatherFrom(state("windy", { wind_speed: 36, wind_speed_unit: "km/h" }), null, "weather.home")!.wind, 10);
  assert.equal(weatherFrom(state("windy", { wind_speed: 7.4, wind_speed_unit: "m/s" }), null, "weather.home")!.wind, 7);
  assert.equal(weatherFrom(state("windy", { wind_speed: 20, wind_speed_unit: "mph" }), null, "weather.home")!.wind, 9);
  assert.equal(weatherFrom(state("windy", { wind_speed: 20, wind_speed_unit: "kn" }), null, "weather.home")!.wind, 10);
  assert.equal(weatherFrom(state("windy", { wind_speed: 20, wind_speed_unit: "furlongs" }), null, "weather.home")!.wind, null);
});

test("Fahrenheit is turned into the degrees she learns at school", () => {
  const w = weatherFrom(state("sunny", { temperature: 50, temperature_unit: "°F" }), daily([{ ...today, temperature: 59, templow: 41 }]), "weather.home")!;
  assert.deepEqual([w.temp, w.high, w.low], [10, 15, 5]);
});

test("no forecast is still the weather now; a forecast without today's fields is too", () => {
  const w = weatherFrom(state("rainy"), daily([]), "weather.home")!;
  assert.deepEqual([w.high, w.low, w.precip, w.later], [null, null, null, null]);
  const odd = weatherFrom(state("rainy"), { service_response: { "weather.other": { forecast: [today] } } }, "weather.home")!;
  assert.equal(odd.high, null, "another entity's forecast is not hers");
});

test("the later picture is only there when the day turns into something else", () => {
  assert.equal(weatherFrom(state("snowy"), daily([today]), "weather.home")!.later, null);
});

test("an entity HA cannot read is no weather at all, not a made-up one", () => {
  assert.equal(weatherFrom(state("unavailable"), null, "weather.home"), null);
  assert.equal(weatherFrom(state("unknown"), null, "weather.home"), null);
  assert.equal(weatherFrom(null, null, "weather.home"), null);
  assert.equal(weatherFrom({ state: "sunny" }, null, "weather.home")!.temp, null, "no attributes is no temperature");
});

/* ── the config ─────────────────────────────────────────────────────── */

test("weather is off unless the address, the token and a weather entity are all set", () => {
  const ok = { HA_URL: "http://ha.example.lan:8123/", PLATEBUNKEN_HA_TOKEN: "t", HA_WEATHER_ENTITY: "weather.home" };
  assert.deepEqual(haWeatherConfig(ok), { url: "http://ha.example.lan:8123", token: "t", entity: "weather.home" });
  assert.equal(haWeatherConfig({ ...ok, PLATEBUNKEN_HA_TOKEN: "" }), null);
  assert.equal(haWeatherConfig({ ...ok, HA_URL: "" }), null);
  assert.equal(haWeatherConfig({ ...ok, HA_WEATHER_ENTITY: "" }), null);
  assert.equal(haWeatherConfig({ ...ok, HA_WEATHER_ENTITY: "sensor.outside" }), null, "only a weather entity");
  assert.equal(haWeatherConfig({ ...ok, HA_WEATHER_ENTITY: "weather.x/../../config" }), null, "never a path");
  assert.equal(haWeatherConfig({ ...ok, HA_URL: "ftp://ha" }), null);
});

/* ── the client: one fetch per ten minutes, and the last good answer when HA is away ── */

interface Call { url: string; method: string; auth: string | null; body: unknown }

function fakeHa(answer: () => { state: unknown; forecast: unknown } | "down") {
  const calls: Call[] = [];
  const fetch = async (input: string | URL, init: RequestInit = {}) => {
    const url = String(input);
    const headers = new Headers(init.headers);
    calls.push({ url, method: init.method ?? "GET", auth: headers.get("authorization"), body: init.body ? JSON.parse(String(init.body)) : null });
    const a = answer();
    if (a === "down") throw new Error("ECONNREFUSED");
    return new Response(JSON.stringify(url.includes("/api/states/") ? a.state : a.forecast), { status: 200 });
  };
  return { calls, fetch: fetch as typeof globalThis.fetch };
}

const cfg = { url: "http://ha.example.lan:8123", token: "secret", entity: "weather.home" };

test("it asks HA for the state and the daily forecast, with the token, and nothing else", async () => {
  const ha = fakeHa(() => ({ state: state("sunny"), forecast: daily([today]) }));
  const w = createWeather(cfg, { fetch: ha.fetch, now: () => 0 });
  assert.equal((await w.get())!.kind, "sol");
  assert.deepEqual(ha.calls.map((c) => [c.method, c.url]), [
    ["GET", "http://ha.example.lan:8123/api/states/weather.home"],
    ["POST", "http://ha.example.lan:8123/api/services/weather/get_forecasts?return_response"],
  ]);
  assert.ok(ha.calls.every((c) => c.auth === "Bearer secret"));
  assert.deepEqual(ha.calls[1].body, { entity_id: "weather.home", type: "daily" });
});

test("ten minutes of walls share one answer; after that HA is asked again", async () => {
  let t = 0;
  const ha = fakeHa(() => ({ state: state("sunny"), forecast: daily([today]) }));
  const w = createWeather(cfg, { fetch: ha.fetch, now: () => t });
  await Promise.all([w.get(), w.get(), w.get()]);
  t = 9 * 60_000; await w.get();
  assert.equal(ha.calls.length, 2, "one state and one forecast for all of them");
  t = 11 * 60_000; await w.get();
  assert.equal(ha.calls.length, 4);
});

test("HA away: the last good weather for up to three hours, then none", async () => {
  let t = 0;
  let down = false;
  const ha = fakeHa(() => (down ? "down" : { state: state("rainy"), forecast: daily([today]) }));
  const w = createWeather(cfg, { fetch: ha.fetch, now: () => t });
  assert.equal((await w.get())!.kind, "regn");
  down = true;
  t = 60 * 60_000;
  assert.equal((await w.get())!.kind, "regn", "an hour old is still her weather");
  t = 3 * 60 * 60_000 + 1;
  assert.equal(await w.get(), null, "older than three hours is not today's weather");
});

test("a forecast that fails still gives the weather now", async () => {
  const ha = fakeHa(() => ({ state: state("fog"), forecast: "down" as unknown }));
  const fetch = (async (u: string | URL, i?: RequestInit) => {
    if (String(u).includes("get_forecasts")) return new Response("nope", { status: 500 });
    return ha.fetch(u, i);
  }) as typeof globalThis.fetch;
  const w = await createWeather(cfg, { fetch, now: () => 0 }).get();
  assert.equal(w!.kind, "tåke");
  assert.equal(w!.high, null);
});

test("a token HA refuses is no weather, and the token is never in the log", async () => {
  const logged: string[] = [];
  const fetch = (async () => new Response("401: Unauthorized", { status: 401 })) as unknown as typeof globalThis.fetch;
  const w = createWeather(cfg, { fetch, now: () => 0, log: (m) => logged.push(m) });
  assert.equal(await w.get(), null);
  assert.ok(logged.length > 0, "the parent can read why");
  assert.ok(logged.every((l) => !l.includes("secret")));
});

test("not configured: no weather, and HA is never called", async () => {
  const ha = fakeHa(() => ({ state: state("sunny"), forecast: null }));
  assert.equal(await createWeather(null, { fetch: ha.fetch }).get(), null);
  assert.equal(ha.calls.length, 0);
});
