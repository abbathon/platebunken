/**
 * Videos suggested from his records (videoSuggest.ts): what is searched for, which hit is offered,
 * and that a fetched or hidden video is not offered again. A fake yt-dlp, never the network.
 *
 *   node --test src/server/videoSuggest.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store/db.ts";
import { enqueue } from "../store/videoImport.ts";
import { approve, ensureProfile, release, setTracks, suggest, upsertAlbum } from "../store/crate.ts";
import { createVideoSuggester, query, score, type Seed } from "./videoSuggest.ts";

const seed: Seed = { artist: "Iron Maiden", song: "The Trooper (2015 Remaster)", albumUri: "u", plays: 9 };
const hit = (title: string, channel = "x", durationS: number | null = 250) => ({ title, channel, durationS });

test("the search is the artist, the song without its brackets, and 'official music video'", () => {
  assert.equal(query(seed), "Iron Maiden trooper official music video");
  assert.equal(query({ ...seed, song: null }), "Iron Maiden official music video");
});

test("the official video wins; live, lyric and covers lose; too short or long never", () => {
  const official = score(seed, hit("Iron Maiden - The Trooper (Official Video)", "Iron Maiden"));
  assert.ok(official > score(seed, hit("Iron Maiden - The Trooper", "fan")));
  assert.ok(score(seed, hit("Iron Maiden - The Trooper (Live at Donington)", "Iron Maiden")) < 4);
  assert.ok(score(seed, hit("The Trooper - guitar cover", "someone")) < 4);
  assert.equal(score(seed, hit("Iron Maiden - The Trooper (Official Video)", "Iron Maiden", 30)), -99);
  assert.equal(score(seed, hit("Iron Maiden - The Trooper (Official Video)", "Iron Maiden", 3000)), -99);
  assert.ok(score({ artist: "Dirty Oppland", song: null, albumUri: "u", plays: 1 }, hit('Dirty Oppland "Menigheten" [OFFISIELL MUSIKKVIDEO]', "jaa9 & onklp")) >= 4);
  // Audio only: YouTube's automatic channels, "(Audio)", and titles that do not say "video".
  const lotion: Seed = { artist: "Mr. Pimp-Lotion", song: "Baris", albumUri: "u", plays: 43 };
  assert.ok(score(lotion, hit("Baris", "Mr. Pimp-Lotion - Topic")) < 4);
  assert.ok(score({ ...seed, artist: "Michael Jackson", song: "Just Good Friends" }, hit("Michael Jackson - Just Good Friends (Audio)", "Michael Jackson")) < 4);
  assert.ok(score({ ...seed, artist: "Twisted Sister", song: "Stay Hungry" }, hit("Stay Hungry (2024 Remaster)", "Twisted Sister")) < 4);
  assert.ok(score({ ...seed, artist: "Twisted Sister", song: "The Price" }, hit("Twisted Sister - The Price (Official Music Video)", "Twisted Sister")) >= 4);
});

test("Finn forslag: one search per song he plays most; fetched and hidden videos are left out", async () => {
  const db = openStore(":memory:");
  ensureProfile(db, "p", "his");
  const searches: string[] = [];
  const entries = (q: string) => q.includes("Trooper") || q.includes("trooper")
    ? [{ id: "aaaaaaaaaaa", title: "Iron Maiden - The Trooper (Official Video)", channel: "Iron Maiden", duration: 250 },
       { id: "bbbbbbbbbbb", title: "Iron Maiden - The Trooper (Live)", channel: "Iron Maiden", duration: 260 }]
    : [];
  const sug = createVideoSuggester({
    db, profileId: "p", ytdlpBin: "yt-dlp", log: () => {},
    run: async (_b, args) => { const q = args[args.length - 1]!; searches.push(q); return { code: 0, stdout: JSON.stringify({ entries: entries(q) }), stderr: "", timedOut: false, spawnError: null }; },
  });
  // No plays: nothing to search for.
  await sug.find();
  assert.deepEqual(searches, []);
  assert.deepEqual(sug.status().items, []);
  // A song he plays.
  upsertAlbum(db, { uri: "u", provider: "qobuz", itemId: "1", artist: "Iron Maiden", title: "Piece of Mind", year: 1983, coverProxyId: null });
  setTracks(db, "u", [{ n: 5, title: "The Trooper" }]);
  suggest(db, "u", "seed", "test");
  approve(db, "p", "u");
  release(db, "p", 1);
  const play = db.prepare(`INSERT INTO play (profile_id, uri, track_n, played_at) VALUES ('p', 'u', 5, ?)`);
  for (let i = 0; i < 3; i++) play.run(`2026-12-0${i + 1}T10:00:00Z`);
  await sug.find();
  assert.equal(searches.at(-1), "ytsearch5:Iron Maiden trooper official music video");
  const items = sug.status().items;
  assert.deepEqual(items.map((s) => [s.youtubeId, s.song, s.plays]), [["aaaaaaaaaaa", "The Trooper", 3]]);
  // Fetched: gone from the list. Hidden: never again.
  enqueue(db, [{ youtubeId: "aaaaaaaaaaa", url: "https://www.youtube.com/watch?v=aaaaaaaaaaa" }]);
  assert.deepEqual(sug.status().items, []);
  assert.equal(sug.skip("bad"), false);
  assert.equal(sug.skip("ccccccccccc"), true);
});
