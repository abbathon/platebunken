/**
 * Reading a note aloud (speech.ts): HA's Piper makes the audio, MA plays it as an announcement.
 *
 *   node --test src/server/speech.test.ts
 *
 * Addresses and entity ids here are made up; the real ones live in `.env` only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MaTimeout } from "../ma/client.ts";
import { announce, createSpeech, haSpeechConfig, noteLevel } from "./speech.ts";

const cfg = { url: "https://ha.example", token: "secret", voice: "no_NO-talesyntese-medium", speaker: null };

function fakeFetch(audio: { status: number; type: string } = { status: 200, type: "audio/mpeg" }, tts = 200) {
  const calls: { url: string; method: string; auth: string | null; body: unknown }[] = [];
  const fetch = (async (input: string | URL, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, method: init.method ?? "GET", auth: new Headers(init.headers).get("authorization"), body: init.body ? JSON.parse(String(init.body)) : null });
    if (url.endsWith("/api/tts_get_url")) {
      return new Response(JSON.stringify({ url: "http://ha.example:8123/api/tts_proxy/abc.mp3", path: "/api/tts_proxy/abc.mp3" }), { status: tts });
    }
    return new Response(audio.status === 200 ? new Uint8Array(4000) : "no", { status: audio.status, headers: { "content-type": audio.type } });
  }) as typeof globalThis.fetch;
  return { calls, fetch };
}

test("HA is asked for Piper's audio in the chosen voice, and the audio itself is checked", async () => {
  const f = fakeFetch();
  const s = createSpeech(cfg, { fetch: f.fetch });
  assert.equal(await s.audioUrl("Melding fra pappa. Hei!"), "http://ha.example:8123/api/tts_proxy/abc.mp3");
  assert.equal(f.calls[0].method, "POST");
  assert.equal(f.calls[0].url, "https://ha.example/api/tts_get_url");
  assert.equal(f.calls[0].auth, "Bearer secret");
  assert.deepEqual(f.calls[0].body, { engine_id: "tts.piper", message: "Melding fra pappa. Hei!", cache: true, options: { voice: "no_NO-talesyntese-medium" } });
  assert.equal(f.calls[1].url, "http://ha.example:8123/api/tts_proxy/abc.mp3", "the audio is fetched before MA is given it");
  assert.equal(f.calls[1].auth, null, "the token never goes to the audio link");
});

test("a speaker number is passed when one is chosen", async () => {
  const f = fakeFetch();
  await createSpeech({ ...cfg, voice: "no_NO-nvcc-medium", speaker: 3 }, { fetch: f.fetch }).audioUrl("Hei");
  assert.deepEqual((f.calls[0].body as { options: unknown }).options, { voice: "no_NO-nvcc-medium", speaker: "3" });
});

test("HA says yes but the audio is not there (an unknown voice): no url", async () => {
  // Seen 2026-11-30: tts_get_url answers 200 for a voice Piper does not have; the audio is a 500.
  const s = createSpeech(cfg, { fetch: fakeFetch({ status: 500, type: "text/plain" }).fetch, log: () => {} });
  assert.equal(await s.audioUrl("Hei"), null);
  const html = createSpeech(cfg, { fetch: fakeFetch({ status: 200, type: "text/html" }).fetch, log: () => {} });
  assert.equal(await html.audioUrl("Hei"), null, "a page is not audio");
});

test("HA refusing, or away, is no url and a log line without the token", async () => {
  const logged: string[] = [];
  const s = createSpeech(cfg, { fetch: fakeFetch(undefined, 401).fetch, log: (m) => logged.push(m) });
  assert.equal(await s.audioUrl("Hei"), null);
  const down = createSpeech(cfg, { fetch: (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch, log: (m) => logged.push(m) });
  assert.equal(await down.audioUrl("Hei"), null);
  assert.ok(logged.length >= 2 && logged.every((l) => !l.includes("secret")));
});

test("nothing to say, or no speech configured: no url, HA never asked", async () => {
  const f = fakeFetch();
  assert.equal(await createSpeech(cfg, { fetch: f.fetch }).audioUrl("   "), null);
  assert.equal(await createSpeech(null, { fetch: f.fetch }).audioUrl("Hei"), null);
  assert.equal(createSpeech(null).configured, false);
  assert.equal(f.calls.length, 0);
});

test("speech is on with the HA address, the token and a voice; a speaker is a small number", () => {
  const env = { HA_URL: "https://ha.example/", PLATEBUNKEN_HA_TOKEN: "t", HA_TTS_VOICE: "no_NO-talesyntese-medium", HA_TTS_SPEAKER: "" };
  assert.deepEqual(haSpeechConfig(env), { url: "https://ha.example", token: "t", voice: "no_NO-talesyntese-medium", speaker: null });
  assert.equal(haSpeechConfig({ ...env, HA_TTS_SPEAKER: "4" })!.speaker, 4);
  assert.equal(haSpeechConfig({ ...env, HA_TTS_SPEAKER: "x" })!.speaker, null);
  assert.equal(haSpeechConfig({ ...env, HA_TTS_VOICE: "" }), null);
  assert.equal(haSpeechConfig({ ...env, HA_TTS_VOICE: "../etc" }), null);
  assert.equal(haSpeechConfig({ ...env, PLATEBUNKEN_HA_TOKEN: "" }), null);
});

test("the note's volume: her step, never below two of seven, under the ceiling", () => {
  assert.equal(noteLevel(5, 7, 50), Math.round((5 / 7) * 50));
  assert.equal(noteLevel(0, 7, 50), Math.round((2 / 7) * 50), "turned right down still speaks");
  assert.equal(noteLevel(1, 7, 50), Math.round((2 / 7) * 50));
  assert.equal(noteLevel(7, 7, 50), 50);
  assert.equal(noteLevel(99, 7, 50), 50);
  assert.equal(noteLevel("x", 7, 50), Math.round((2 / 7) * 50), "an unknown step is the floor");
});

test("the announcement: her player, the url, MA's chime, the level", async () => {
  const sent: { cmd: string; args: Record<string, unknown> }[] = [];
  const ma = { async command<T>(cmd: string, args: Record<string, unknown> = {}) { sent.push({ cmd, args }); return null as T; } };
  assert.equal(await announce(ma, "her-player", "http://ha.example/a.mp3", 14), true);
  assert.deepEqual(sent, [{ cmd: "players/cmd/play_announcement", args: { player_id: "her-player", url: "http://ha.example/a.mp3", pre_announce: true, volume_level: 14 } }]);
  const broken = { async command<T>(): Promise<T> { throw new Error("player off"); } };
  assert.equal(await announce(broken, "her-player", "http://ha.example/a.mp3", 14, () => {}), false);
  // MA answers when the sound is over: a long one is not a failed one.
  const slow = { command: async () => { throw new MaTimeout("Timed out", Promise.resolve()); } } as never;
  assert.equal(await announce(slow, "her-player", "http://ha.example/a.mp3", 14, () => {}), true);
});

test("a profile's own voice is read in, instead of the standard one", async () => {
  const f = fakeFetch();
  await createSpeech(cfg, { fetch: f.fetch }).audioUrl("Hei", { voice: "no_NO-nvcc-medium", speaker: 4 });
  assert.deepEqual((f.calls[0].body as { options: unknown }).options, { voice: "no_NO-nvcc-medium", speaker: "4" });
  const g = fakeFetch();
  await createSpeech({ ...cfg, speaker: 2 }, { fetch: g.fetch }).audioUrl("Hei", null);
  assert.deepEqual((g.calls[0].body as { options: unknown }).options, { voice: "no_NO-talesyntese-medium", speaker: "2" }, "null is the standard voice");
});

test("the audio itself, for the learning games to play through the studio's own sound", async () => {
  const f = fakeFetch();
  const s = createSpeech(cfg, { fetch: f.fetch });
  const a = await s.audio("tre");
  assert.equal(a?.type, "audio/mpeg");
  assert.equal(a?.bytes.length, 4000);
  assert.equal(f.calls[1].auth, null, "the token never goes to the audio link");
  assert.equal(await createSpeech(cfg, { fetch: fakeFetch({ status: 404, type: "text/plain" }).fetch, log: () => {} }).audio("tre"), null);
  assert.equal(await createSpeech(null).audio("tre"), null, "no voice configured");
});
