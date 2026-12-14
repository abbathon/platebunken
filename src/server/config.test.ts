/**
 * Reading the environment.
 *
 * One test here is worth the file on its own: an unset variable must fall back to its default
 * and not to zero. `Number("")` is 0, so the obvious `isFinite` guard silently turned every
 * missing value into zero — which for VOLUME_CEILING means the crate goes permanently silent,
 * for MA_PORT means a connection to port 0, and for neither is there a log line saying so.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { intFrom, clamp, listenbrainzTokens, tokenEnvKey, ceilingEnvKey, roomCeilings } from "./config.ts";

test("an unset variable falls back to its default, not to zero", () => {
  assert.equal(intFrom("", 50), 50);
  assert.equal(intFrom("   ", 50), 50);
});

test("a set variable wins over the default", () => {
  assert.equal(intFrom("45", 50), 45);
  assert.equal(intFrom(" 45 ", 50), 45);
  assert.equal(intFrom("0", 50), 0);
});

test("a malformed variable falls back rather than becoming NaN", () => {
  // NaN propagates: a NaN ceiling makes every comparison against it false, so a volume clamp
  // written with Math.min stops clamping and says nothing about it.
  for (const bad of ["loud", "50%", "--", "1,5"]) assert.equal(intFrom(bad, 50), 50);
});

test("clamp keeps a value inside its bounds either way round", () => {
  assert.equal(clamp(120, 0, 100), 100);
  assert.equal(clamp(-5, 0, 100), 0);
  assert.equal(clamp(50, 0, 100), 50);
});

/* ── a ListenBrainz token per profile (plan §5.8) ─────────────────────── */

test("a profile's token variable is its id upper-cased, with a dash written as an underscore", () => {
  assert.equal(tokenEnvKey("child_b"), "LISTENBRAINZ_TOKEN__CHILD_B");
  assert.equal(tokenEnvKey("kid-2"), "LISTENBRAINZ_TOKEN__KID_2");
});

test("the default profile keeps LISTENBRAINZ_TOKEN and never reads a __ variable", () => {
  const { tokens } = listenbrainzTokens("his", { LISTENBRAINZ_TOKEN__CHILD_A: "other" }, "child_a", ["child_a"]);
  assert.equal(tokens.get("child_a"), "his");
});

test("each other profile gets its own variable, and none when it is missing or empty", () => {
  const { tokens, warnings } = listenbrainzTokens("his", {
    LISTENBRAINZ_TOKEN__CHILD_B: " hers ", LISTENBRAINZ_TOKEN__CHILD_C: "",
  }, "child_a", ["child_a", "child_b", "child_c", "child_d"]);
  assert.equal(tokens.get("child_b"), "hers");
  assert.equal(tokens.get("child_c"), "");
  assert.equal(tokens.get("child_d"), "");
  assert.deepEqual(warnings, []);
});

test("two ids that map to one variable both get no token, and it is said", () => {
  const { tokens, warnings } = listenbrainzTokens("his", { LISTENBRAINZ_TOKEN__KID_2: "t" }, "child_a", ["kid-2", "kid_2"]);
  assert.equal(tokens.get("kid-2"), "");
  assert.equal(tokens.get("kid_2"), "");
  assert.equal(warnings.length, 2);
  assert.ok(!warnings.join(" ").includes('"t"'), "no token in the log");
});

test("a near-twin of the default id cannot read a token meant for the default profile", () => {
  const { tokens } = listenbrainzTokens("his", { LISTENBRAINZ_TOKEN__CHILD_A: "x" }, "child_a", ["child_a", "child-a"]);
  assert.equal(tokens.get("child-a"), "");
  assert.equal(tokens.get("child_a"), "his");
});

test("her token may never be his: a copy of his token is refused for her, and he keeps his", () => {
  const { tokens, warnings } = listenbrainzTokens("same", { LISTENBRAINZ_TOKEN__CHILD_B: "same" }, "child_a", ["child_a", "child_b"]);
  assert.equal(tokens.get("child_a"), "same");
  assert.equal(tokens.get("child_b"), "");
  assert.equal(warnings.length, 1);
  assert.ok(!warnings[0]!.includes("same token as another profile's; child_a"), "the default profile is never the one refused");
});

test("two other profiles holding one token both lose it", () => {
  const { tokens } = listenbrainzTokens("his", { LISTENBRAINZ_TOKEN__B: "t", LISTENBRAINZ_TOKEN__C: "t" }, "a", ["a", "b", "c"]);
  assert.equal(tokens.get("b"), "");
  assert.equal(tokens.get("c"), "");
  assert.equal(tokens.get("a"), "his");
});

/* ── a volume ceiling per room (hearing safety) ───────────────────────── */

test("a room's ceiling variable is named like its token variable", () => {
  assert.equal(ceilingEnvKey("child_b"), "VOLUME_CEILING__CHILD_B");
  assert.equal(ceilingEnvKey("kid-2"), "VOLUME_CEILING__KID_2");
});

test("no room variable: every room has VOLUME_CEILING, exactly as before", () => {
  const { ceilings, warnings } = roomCeilings(50, {}, ["child_a", "child_b"]);
  assert.deepEqual([...ceilings], [["child_a", 50], ["child_b", 50]]);
  assert.deepEqual(warnings, []);
});

test("a room's own number is that room's ceiling, and nobody else's", () => {
  const { ceilings, warnings } = roomCeilings(50, { VOLUME_CEILING__CHILD_B: " 30 " }, ["child_a", "child_b"]);
  assert.equal(ceilings.get("child_b"), 30);
  assert.equal(ceilings.get("child_a"), 50, "the other room is untouched");
  assert.deepEqual(warnings, []);
});

test("the default profile's room can have its own number too", () => {
  // Ignoring it would leave his room at the louder shared number after a parent wrote a lower one.
  assert.equal(roomCeilings(50, { VOLUME_CEILING__CHILD_A: "35" }, ["child_a"]).ceilings.get("child_a"), 35);
});

test("a room measured louder may be set above VOLUME_CEILING, on purpose, and it is said", () => {
  // Two speakers at the same MA level are not the same loudness; each number is a measurement.
  const { ceilings, warnings } = roomCeilings(50, { VOLUME_CEILING__CHILD_B: "65" }, ["child_a", "child_b"]);
  assert.equal(ceilings.get("child_b"), 65);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0]!, /VOLUME_CEILING__CHILD_B.*65.*above.*50/);
});

test("a room's number is kept inside 0..100", () => {
  assert.equal(roomCeilings(50, { VOLUME_CEILING__CHILD_B: "400" }, ["child_b"]).ceilings.get("child_b"), 100);
  assert.equal(roomCeilings(50, { VOLUME_CEILING__CHILD_B: "-3" }, ["child_b"]).ceilings.get("child_b"), 0);
  assert.equal(roomCeilings(50, { VOLUME_CEILING__CHILD_B: "0" }, ["child_b"]).ceilings.get("child_b"), 0, "0 is a number, not unset");
});

test("a malformed or empty room variable is VOLUME_CEILING, never no limit, and a typo is said", () => {
  for (const bad of ["loud", "30%", "3O", "1,5", "NaN", "Infinity"]) {
    const { ceilings, warnings } = roomCeilings(50, { VOLUME_CEILING__CHILD_B: bad }, ["child_b"]);
    assert.equal(ceilings.get("child_b"), 50, bad);
    assert.equal(warnings.length, 1, bad);
  }
  const empty = roomCeilings(50, { VOLUME_CEILING__CHILD_B: "  " }, ["child_b"]);
  assert.equal(empty.ceilings.get("child_b"), 50);
  assert.deepEqual(empty.warnings, [], "empty is unset");
});

test("one variable that two profiles map to never raises either room: the lower of it and VOLUME_CEILING", () => {
  // kid-2 and kid_2 both read VOLUME_CEILING__KID_2, and the variable cannot say whose room it measured.
  const up = roomCeilings(50, { VOLUME_CEILING__KID_2: "70" }, ["kid-2", "kid_2"]);
  assert.deepEqual([...up.ceilings.values()], [50, 50]);
  assert.equal(up.warnings.length, 1);
  const down = roomCeilings(50, { VOLUME_CEILING__KID_2: "30" }, ["kid-2", "kid_2"]);
  assert.deepEqual([...down.ceilings.values()], [30, 30], "lower is the safe direction, so both get it");
});

/* ── his music videos (videoConfig.ts) ─────────────────────────────── */

test("music videos are off unless Jellyfin's four keys and the profile are all set", async () => {
  const { videoConfig } = await import("./videoConfig.ts");
  const full = { JELLYFIN_URL: "http://jf.example:8096", JELLYFIN_USER: "u", JELLYFIN_PASSWORD: "p", JELLYFIN_PLAYLIST_ID: "abc", VIDEO_PROFILE_ID: "kid" };
  assert.equal(videoConfig({}), null);
  for (const k of Object.keys(full)) assert.equal(videoConfig({ ...full, [k]: " " }), null, `${k} missing turns it off`);
  assert.equal(videoConfig({ ...full, JELLYFIN_URL: "jf.example" }), null, "a URL without a scheme is not a URL");
  const c = videoConfig(full)!;
  assert.equal(c.videoDir, "/videos");
  assert.equal(c.cacheDir, "/data/videos");
  assert.equal(c.ytdlpBin, "yt-dlp");
  assert.equal(c.ffmpegBin, "ffmpeg");
  assert.equal(videoConfig({ ...full, VIDEO_DIR: "/mnt/v", FFMPEG_BIN: "/opt/ff" })!.videoDir, "/mnt/v");
});

test("the boot line for music videos never says the address, the user or the password", async () => {
  const { videoConfig, videoConfigSummary } = await import("./videoConfig.ts");
  const line = videoConfigSummary(videoConfig({ JELLYFIN_URL: "http://jf.example:8096", JELLYFIN_USER: "someuser", JELLYFIN_PASSWORD: "s3cret", JELLYFIN_PLAYLIST_ID: "abc", VIDEO_PROFILE_ID: "kid" }));
  for (const bad of ["jf.example", "someuser", "s3cret"]) assert.equal(line.includes(bad), false);
});
