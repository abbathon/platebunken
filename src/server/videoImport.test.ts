/**
 * Importing from YouTube links (videoImport.ts) with fake yt-dlp and ffmpeg programs and a fake
 * Jellyfin: never the network. The contracts: the links a parent pastes are understood and nothing
 * pasted reaches a program; live streams and long videos are refused before downloading; a ready
 * H.264/AAC download is not converted and anything else is; the files Jellyfin needs are written
 * with safe names; the video is found, added to the playlist once, and a retry does only what is
 * left; deleting touches only the folder's own files.
 *
 *   node --test src/server/videoImport.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../store/db.ts";
import { byYoutubeId, imports } from "../store/videoImport.ts";
import { choiceOf } from "../store/videoChoice.ts";
import type { Jellyfin, JfItem } from "./jellyfin.ts";
import { readLoudness } from "./videoLoudness.ts";
import { artistTitle, createVideoImporter, fileBase, nfo, parseLinks, refusal, safePart } from "./videoImport.ts";

const A = "aaaaaaaaaaa";

test("the paste box understands watch, youtu.be, shorts and playlist links, and nothing else", () => {
  const p = parseLinks([
    `https://www.youtube.com/watch?v=${A}&t=30s`,
    "youtu.be/bbbbbbbbbbb?si=xyz",
    "https://m.youtube.com/shorts/ccccccccccc",
    `https://music.youtube.com/watch?v=${A}`,
    "https://www.youtube.com/watch?v=ddddddddddd&list=PLxxxxxxxxxxxxxxxx",
    "https://www.youtube.com/playlist?list=PL0123456789abcdef",
    "https://vimeo.com/123",
    "https://www.youtube.com/watch?v=$(rm -rf)",
    "not a link",
  ].join("\n"));
  assert.deepEqual(p.videos.map((v) => v.youtubeId), [A, "bbbbbbbbbbb", "ccccccccccc", "ddddddddddd"]);
  assert.equal(p.videos[0].url, `https://www.youtube.com/watch?v=${A}`, "rebuilt from the id");
  assert.deepEqual(p.playlists, ["https://www.youtube.com/playlist?list=PL0123456789abcdef"]);
  assert.ok(p.bad.includes("https://vimeo.com/123") && p.bad.includes("https://www.youtube.com/watch?v=$(rm"));
});

test("file names are safe for Jellyfin and the NAS; the NFO is escaped XML", () => {
  assert.equal(safePart('AC/DC: "Back" <in> Black?*'), "AC DC Back in Black");
  assert.equal(safePart("..."), "Ukjent");
  assert.equal(safePart("x".repeat(200)).length, 80);
  assert.equal(fileBase("A/B", "C", A), `A B - C [${A}]`);
  const x = nfo({ title: "Rock & <Roll>", artist: "Band", year: 1999, youtubeId: A });
  assert.match(x, /<musicvideo>/);
  assert.match(x, /<title>Rock &amp; &lt;Roll&gt;<\/title>/);
  assert.match(x, /<year>1999<\/year>/);
  assert.doesNotMatch(nfo({ title: "t", artist: "a", year: null, youtubeId: A }), /<year>/);
});

test("artist and title: YouTube Music's fields, else 'Artist - Title', else the channel", () => {
  assert.deepEqual(artistTitle({ artist: "Aha, Other", track: "Take On Me", title: "x" }), { artist: "Aha", title: "Take On Me" });
  assert.deepEqual(artistTitle({ title: "Band A - Song (Official Music Video)", channel: "BandVEVO" }), { artist: "Band A", title: "Song" });
  assert.deepEqual(artistTitle({ title: "Song [HD]", channel: "Band B - Topic" }), { artist: "Band B", title: "Song" });
});

test("live streams and anything over 15 minutes are refused, with a reason", () => {
  assert.match(refusal({ is_live: true, duration: 100 })!, /Direktesending/);
  assert.match(refusal({ live_status: "is_upcoming" })!, /Direktesending/);
  assert.match(refusal({ duration: 1200 })!, /For lang: 20 min/);
  assert.equal(refusal({ duration: 900 }), null);
});

/* ── the worker, with fake programs ─────────────────────────────────── */

const FAKE_YTDLP = `#!/usr/bin/env node
const fs = require("fs"), path = require("path");
const a = process.argv.slice(2);
fs.appendFileSync(process.env.PB_FAKE_LOG, JSON.stringify({ bin: "yt-dlp", args: a }) + "\\n");
if (a[0] === "--version") { console.log("2026.12.06"); process.exit(0); }
const url = a[a.indexOf("--") + 1];
const id = (url.match(/v=([A-Za-z0-9_-]{11})/) || [])[1] || "";
if (a.includes("--flat-playlist")) {
  if (url.includes("PRIVATE")) { console.error("ERROR: [youtube:tab] PLPRIVATE: The playlist does not exist or is private"); process.exit(1); }
  const ids = process.env.PB_FAKE_PL ? process.env.PB_FAKE_PL.split(",") : ["pl1aaaaaaaa", "pl2aaaaaaaa", "bad"];
  console.log(JSON.stringify({ _type: "playlist", title: "Hans liste", entries: ids.map((id, i) => ({ id, title: "T" + i, duration: 100, channel: "C" })) }));
  process.exit(0);
}
if (id.startsWith("FAIL")) { console.error("WARNING: something"); console.error("ERROR: [youtube] " + id + ": Video unavailable"); process.exit(1); }
if (a.includes("-J")) {
  const info = { id, title: "Band A - Song " + id + " (Official Video)", channel: "BandAVEVO", duration: 200, upload_date: "20190102", thumbnail: "https://i.ytimg.com/vi/" + id + "/hq.jpg" };
  if (id.startsWith("LIVE")) { info.is_live = true; info.live_status = "is_live"; }
  if (id.startsWith("LONG")) info.duration = 1300;
  console.log(JSON.stringify(info)); process.exit(0);
}
const out = a[a.indexOf("-o") + 1];
const webm = id.startsWith("WEBM");
fs.writeFileSync(out.replace("%(ext)s", webm ? "webm" : "mp4"), "video of " + id);
fs.writeFileSync(out.replace("%(ext)s", "jpg"), "thumb");
console.log(JSON.stringify(webm ? { vcodec: "vp9", acodec: "opus", ext: "webm", height: 720 } : { vcodec: "avc1.4d401f", acodec: "mp4a.40.2", ext: "mp4", height: 720 }));
`;

const FAKE_FFMPEG = `#!/usr/bin/env node
const fs = require("fs");
const a = process.argv.slice(2);
fs.appendFileSync(process.env.PB_FAKE_LOG, JSON.stringify({ bin: "ffmpeg", args: a }) + "\\n");
if (a[a.length - 1] === "-") {
  // A measurement of the loudness: nothing is written, and the log says how loud.
  if (process.env.PB_FAKE_DEAF) { console.error("Stream map '0:a:0' matches no streams."); process.exit(1); }
  console.error("[Parsed_ebur128_0 @ 0x1] Summary:\\n\\n  Integrated loudness:\\n    I:          -8.5 LUFS\\n    Threshold: -18.6 LUFS\\n\\n  Loudness range:\\n    LRA:         4.1 LU");
  process.exit(0);
}
fs.writeFileSync(a[a.length - 1], "converted " + fs.readFileSync(a[a.indexOf("-i") + 1], "utf8"));
`;

function setup(t: import("node:test").TestContext, o: { findAfter?: number; low?: () => boolean } = {}) {
  const root = mkdtempSync(join(tmpdir(), "pb-import-"));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const bin = join(root, "bin"), videoDir = join(root, "videos"), cacheDir = join(root, "cache");
  mkdirSync(bin); mkdirSync(videoDir);
  const ytdlp = join(bin, "yt-dlp"), ffmpeg = join(bin, "ffmpeg"), logFile = join(root, "calls.log");
  writeFileSync(ytdlp, FAKE_YTDLP); chmodSync(ytdlp, 0o755);
  writeFileSync(ffmpeg, FAKE_FFMPEG); chmodSync(ffmpeg, 0o755);
  writeFileSync(logFile, "");
  process.env.PB_FAKE_LOG = logFile;
  const calls = () => readFileSync(logFile, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as { bin: string; args: string[] });

  const playlist: JfItem[] = [];
  const added: string[][] = [], removed: string[][] = [];
  let looks = 0;
  let findAfter = o.findAfter ?? 0;
  const jellyfin: Jellyfin = {
    async playlistItems() { return playlist; },
    async addToPlaylist(ids) {
      added.push([...ids]);
      for (const id of ids) playlist.push({ id, entryId: `e-${id}`, title: id, artist: "", durationSec: 1, etag: "e", imageTag: null, path: `/media/x/${id}.mp4`, container: "mp4", video: null, audio: null });
    },
    async removeFromPlaylist(entryIds) { removed.push([...entryIds]); },
    async findByFileName(name) {
      looks++;
      if (looks <= findAfter) return null;
      return existsSync(join(videoDir, name)) ? `jf-${name.match(/\[(.{11})\]/)![1]}` : null;
    },
    async image() { return new Response(null, { status: 404 }); },
    async stream() { return new Response(null, { status: 404 }); },
    async streamSource() { return { url: "", authorization: "" }; },
  };
  let syncs = 0;
  let measured: Promise<void> = Promise.resolve();
  const items = new Map<string, JfItem>();
  const library = {
    sync: async () => { syncs++; },
    has: (id: string) => playlist.some((p) => p.id === id),
    item: (id: string) => playlist.find((p) => p.id === id) ?? items.get(id) ?? null,
    dropConverted: () => {},
    measured: () => measured,
  };
  const db = openStore(":memory:");
  const imp = createVideoImporter({ db, jellyfin, library, videoDir, cacheDir, ytdlpBin: ytdlp, ffmpegBin: ffmpeg, log: () => {}, disk: () => ({ freeBytes: 0, sizeBytes: 0, low: o.low?.() ?? false }) });
  /** The parent approves every video that waits for it. */
  const approveAll = async () => {
    for (const r of imports(db)) if (r.state === "til_godkjenning") await imp.approve(r.id);
  };
  return { db, imp, videoDir, cacheDir, calls, added, removed, playlist, syncs: () => syncs, looks: () => looks, findNow: () => { findAfter = 0; }, approveAll, setMeasuring: (p: Promise<void>) => { measured = p; } };
}

/** A conversion is the ffmpeg call with sound; frames and preview clips have none. */
const isConvert = (c: { bin: string; args: string[] }) => c.bin === "ffmpeg" && c.args.includes("-c:a");
const isMeasure = (c: { bin: string; args: string[] }) => c.bin === "ffmpeg" && c.args.includes("-af");

test("a ready H.264/AAC video goes to the folder with its NFO, poster and frames, into Jellyfin, and waits for the parent", async (t) => {
  const s = setup(t, { findAfter: 2 });
  const out = await s.imp.add(`https://youtu.be/${A}`);
  assert.equal(out.added, 1);
  await s.imp.idle();
  let row = byYoutubeId(s.db, A)!;
  assert.equal(row.state, "i_jellyfin", "the job ends when the file is in the folder; Jellyfin is not waited for");
  assert.equal(s.looks(), 1, "one look at once");
  assert.equal(await s.imp.findPending(), 0);
  assert.equal(await s.imp.findPending(), 1, "a later check finds it");
  row = byYoutubeId(s.db, A)!;
  assert.equal(row.state, "til_godkjenning", row.error ?? "");
  assert.deepEqual(s.added, [], "not on his list before the parent approves");
  const frames = readdirSync(join(s.cacheDir, "assets", `yt_${A}`)).sort();
  assert.deepEqual(frames, ["f00.jpg", "f01.jpg", "f02.jpg", "f03.jpg", "f04.jpg", "f05.jpg", "f06.jpg", "f07.jpg", "f08.jpg", "f09.jpg", "loudness.json", "ok.json", "preview.mp4"]);
  const shots = s.calls().filter((c) => c.bin === "ffmpeg" && c.args.includes("-frames:v"));
  assert.equal(shots.length, 10);
  assert.equal(shots[0].args[shots[0].args.indexOf("-ss") + 1], "10", "5 % into 200 s");
  assert.ok(shots.every((c) => c.args[c.args.indexOf("-i") + 1].startsWith(join(s.cacheDir, "import"))), "from the local copy, not the NAS");
  const heard = s.calls().filter(isMeasure);
  assert.equal(heard.length, 1, "its loudness is measured once");
  assert.ok(heard[0].args[heard[0].args.indexOf("-i") + 1].startsWith(join(s.cacheDir, "import")), "from the local copy too");
  assert.equal(readLoudness(join(s.cacheDir, "assets", `yt_${A}`)), -8.5);
  await s.imp.approve(row.id, { picture: 3 });
  row = byYoutubeId(s.db, A)!;
  assert.equal(row.state, "på_lista");
  assert.equal(choiceOf(s.db, `jf-${A}`).picture, 3);
  assert.equal(row.title, `Band A - Song ${A} (Official Video)`);
  assert.equal(row.channel, "BandAVEVO");
  assert.equal(row.durationS, 200);
  assert.equal(row.jellyfinId, `jf-${A}`);
  const base = `Band A - Song ${A} [${A}]`;
  assert.deepEqual(readdirSync(s.videoDir).sort(), [`${base}-poster.jpg`, `${base}.mp4`, `${base}.nfo`].sort(), "no .part left behind");
  assert.equal(readFileSync(join(s.videoDir, `${base}.mp4`), "utf8"), `video of ${A}`, "not converted");
  assert.match(readFileSync(join(s.videoDir, `${base}.nfo`), "utf8"), /<artist>Band A<\/artist>[\s\S]*<year>2019<\/year>/);
  assert.equal(row.filePath, join(s.videoDir, `${base}.mp4`));
  assert.deepEqual(s.added, [[`jf-${A}`]]);
  assert.ok(s.syncs() >= 1);
  assert.equal(s.calls().filter(isConvert).length, 0, "not converted");
  // Every yt-dlp call: an argument array with the canonical URL after "--", the JS runtime set.
  for (const c of s.calls().filter((c) => c.bin === "yt-dlp")) {
    assert.equal(c.args[c.args.indexOf("--") + 1], `https://www.youtube.com/watch?v=${A}`);
    assert.ok(c.args.includes("--ignore-config") && c.args.includes("--no-playlist"));
    assert.equal(c.args[c.args.indexOf("--js-runtimes") + 1], "node");
  }
  const dl = s.calls().find((c) => c.args.includes("-f"))!;
  assert.match(dl.args[dl.args.indexOf("-f") + 1], /^bv\*\[height<=720\]\[vcodec\^=avc1\]/);
  assert.ok(dl.args[dl.args.indexOf("-o") + 1].startsWith(join(s.cacheDir, "import")), "downloads to local disk, not the NAS");
  assert.equal(dl.args[dl.args.indexOf("--concurrent-fragments") + 1], "4");
});

test("a video YouTube has only as VP9/Opus is converted with ffmpeg first", async (t) => {
  const s = setup(t);
  await s.imp.add("https://www.youtube.com/watch?v=WEBMaaaaaaa");
  await s.imp.idle();
  const row = byYoutubeId(s.db, "WEBMaaaaaaa")!;
  assert.equal(row.state, "til_godkjenning", row.error ?? "");
  assert.equal(readFileSync(row.filePath!, "utf8"), "converted video of WEBMaaaaaaa");
  const ff = s.calls().find(isConvert)!;
  assert.ok(ff.args.includes("+faststart") && ff.args.includes("libx264"), "VP9 is encoded");
  assert.equal(ff.args[ff.args.indexOf("-c:a") + 1], "aac", "Opus is encoded");
});

test("a video whose loudness cannot be measured is imported all the same", async (t) => {
  process.env.PB_FAKE_DEAF = "1";
  t.after(() => { delete process.env.PB_FAKE_DEAF; });
  const s = setup(t);
  await s.imp.add(`https://youtu.be/${A}`);
  await s.imp.idle();
  assert.equal(byYoutubeId(s.db, A)!.state, "til_godkjenning");
  assert.equal(byYoutubeId(s.db, A)!.error, null);
  assert.equal(readLoudness(join(s.cacheDir, "assets", `yt_${A}`)), null);
  assert.ok(existsSync(join(s.cacheDir, "assets", `yt_${A}`, "ok.json")), "its frames are there");
});

test("an import waits for a measurement the library has running", async (t) => {
  const s = setup(t);
  let done = () => {};
  s.setMeasuring(new Promise<void>((r) => { done = r; }));
  await s.imp.add(`https://youtu.be/${A}`);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(s.imp.busy(), true, "the library sees it, and starts no other");
  assert.deepEqual(s.calls(), [], "nothing runs beside the measurement");
  done();
  await s.imp.idle();
  assert.equal(byYoutubeId(s.db, A)!.state, "til_godkjenning");
});

test("refused and failed videos say why; the queue goes on; one at a time", async (t) => {
  const s = setup(t);
  const out = await s.imp.add(["https://youtu.be/LIVEaaaaaaa", "https://youtu.be/LONGaaaaaaa", "https://youtu.be/FAILaaaaaaa", `https://youtu.be/${A}`].join("\n"));
  assert.equal(out.added, 4);
  await s.imp.idle();
  assert.match(byYoutubeId(s.db, "LIVEaaaaaaa")!.error!, /Direktesending/);
  assert.match(byYoutubeId(s.db, "LONGaaaaaaa")!.error!, /For lang/);
  assert.equal(byYoutubeId(s.db, "FAILaaaaaaa")!.error, "yt-dlp: [youtube] FAILaaaaaaa: Video unavailable");
  assert.equal(byYoutubeId(s.db, A)!.state, "til_godkjenning");
  // Refused videos were never downloaded.
  assert.equal(s.calls().filter((c) => c.args.includes("-f") && c.args.includes("https://www.youtube.com/watch?v=LONGaaaaaaa")).length, 0);
  assert.match(s.imp.lastFailure()!.message, /Video unavailable/, "the real failure, not the refusals after or before it");
  assert.equal(await s.imp.version(), "2026.12.06");
});

test("a refusal is not the last failure: that line is for yt-dlp breaking", async (t) => {
  const s = setup(t);
  await s.imp.add("https://youtu.be/LONGaaaaaaa");
  await s.imp.idle();
  assert.equal(s.imp.lastFailure(), null);
});

test("a link pasted again is not fetched again; a playlist is expanded without downloading", async (t) => {
  const s = setup(t);
  await s.imp.add(`https://youtu.be/${A}`);
  await s.imp.idle();
  const again = await s.imp.add(`https://www.youtube.com/watch?v=${A}\nhttps://www.youtube.com/playlist?list=PL0123456789abcdef`);
  assert.equal(again.existing.length, 1);
  assert.equal(again.existing[0].state, "til_godkjenning");
  assert.equal(again.added, 2, "two valid ids from the playlist");
  const flat = s.calls().find((c) => c.args.includes("--flat-playlist"))!;
  assert.equal(flat.args[flat.args.indexOf("--") + 1], "https://www.youtube.com/playlist?list=PL0123456789abcdef");
  await s.imp.idle();
  assert.equal(imports(s.db).length, 3);
  assert.equal(byYoutubeId(s.db, "pl1aaaaaaaa")!.channel, "BandAVEVO", "the full metadata replaced the playlist's");
});

test("Jellyfin not finding the file holds up nothing: the queue goes on, and a later check moves it on", async (t) => {
  const s = setup(t, { findAfter: 1_000_000 });
  await s.imp.add(`https://youtu.be/${A}\nhttps://youtu.be/bbbbbbbbbbb`);
  await s.imp.idle();
  for (const id of [A, "bbbbbbbbbbb"]) {
    const row = byYoutubeId(s.db, id)!;
    assert.equal(row.state, "i_jellyfin", "both fetched, neither failed");
    assert.equal(row.error, null);
    assert.ok(existsSync(row.filePath!));
  }
  const downloads = s.calls().filter((c) => c.args.includes("-f")).length;
  assert.equal(await s.imp.findPending(), 0);
  // Jellyfin scans; the next check finds both, without downloading anything again.
  s.findNow();
  assert.equal(await s.imp.findPending(), 2);
  assert.equal(byYoutubeId(s.db, A)!.state, "til_godkjenning");
  assert.equal(s.calls().filter((c) => c.args.includes("-f")).length, downloads, "not downloaded again");
  assert.equal(s.imp.retry(byYoutubeId(s.db, A)!.id), false, "only a failed import is retried");
});

test("a 0.9.48 import that failed waiting for Jellyfin waits again after an upgrade", async (t) => {
  const s = setup(t, { findAfter: 1_000_000 });
  await s.imp.add(`https://youtu.be/${A}`);
  await s.imp.idle();
  const row = byYoutubeId(s.db, A)!;
  s.db.prepare(`UPDATE video_import SET state = 'feilet', error = 'Jellyfin fant ikke fila innen 10 min. Er sanntidsovervåking på for biblioteket?' WHERE id = ?`).run(row.id);
  s.imp.start();
  s.imp.stop();
  assert.equal(byYoutubeId(s.db, A)!.state, "i_jellyfin");
  assert.equal(byYoutubeId(s.db, A)!.error, null);
});

test("Slett fila deletes the video, its NFO and poster from the folder, and only from the folder", async (t) => {
  const s = setup(t);
  await s.imp.add(`https://youtu.be/${A}`);
  await s.imp.idle();
  await s.approveAll();
  writeFileSync(join(s.videoDir, "someone else.mp4"), "keep");
  const out = await s.imp.deleteFile(`jf-${A}`);
  assert.equal(out.deleted.length, 3);
  assert.deepEqual(readdirSync(s.videoDir), ["someone else.mp4"]);
  assert.deepEqual(s.removed, [[`e-jf-${A}`]], "out of the playlist too");
  assert.equal(byYoutubeId(s.db, A), null, "and it may be imported again");
  assert.equal(existsSync(join(s.cacheDir, "assets", `yt_${A}`)), false, "its frames went too");
});

test("Avvis: a video the parent will not approve is deleted and never reaches his list", async (t) => {
  const s = setup(t);
  await s.imp.add(`https://youtu.be/${A}`);
  await s.imp.idle();
  const row = byYoutubeId(s.db, A)!;
  writeFileSync(join(s.videoDir, "someone else.mp4"), "keep");
  const out = await s.imp.reject(row.id);
  assert.equal(out.deleted.length, 3);
  assert.deepEqual(readdirSync(s.videoDir), ["someone else.mp4"]);
  assert.deepEqual(s.added, []);
  assert.equal(byYoutubeId(s.db, A), null);
  assert.equal(existsSync(join(s.cacheDir, "assets", `yt_${A}`)), false);
  await assert.rejects(s.imp.approve(row.id), /not waiting for approval/);
});

test("a video already on his list (put there in Jellyfin) needs no approval", async (t) => {
  const s = setup(t);
  s.playlist.push({ id: `jf-${A}`, entryId: "e", title: "x", artist: "", durationSec: 1, etag: "e", imageTag: null, path: null, container: "mp4", video: null, audio: null });
  await s.imp.add(`https://youtu.be/${A}`);
  await s.imp.idle();
  assert.equal(byYoutubeId(s.db, A)!.state, "på_lista");
  assert.deepEqual(s.added, []);
});

test("Fjern fra lista removes the entry and keeps the file", async (t) => {
  const s = setup(t);
  await s.imp.add(`https://youtu.be/${A}`);
  await s.imp.idle();
  await s.approveAll();
  await s.imp.removeFromList(`jf-${A}`);
  assert.deepEqual(s.removed, [[`e-jf-${A}`]]);
  assert.equal(readdirSync(s.videoDir).length, 3);
  assert.equal(byYoutubeId(s.db, A)!.state, "i_jellyfin");
});

test("a followed playlist: read now, new videos queued at each check, turned-down ones never again", async (t) => {
  const s = setup(t);
  delete process.env.PB_FAKE_PL;
  await assert.rejects(s.imp.follow("https://youtu.be/aaaaaaaaaaa"), /spilleliste/);
  await assert.rejects(s.imp.follow("https://www.youtube.com/playlist?list=PRIVATExxxxxx"), /Ikke oppført/);
  const f = await s.imp.follow("https://www.youtube.com/playlist?list=PL0123456789abcdef");
  assert.equal(f.title, "Hans liste");
  assert.equal(f.count, 2);
  await assert.rejects(s.imp.follow("https://www.youtube.com/playlist?list=PL0123456789abcdef"), /allerede/);
  await s.imp.idle();
  assert.deepEqual(imports(s.db).map((r) => r.youtubeId).sort(), ["pl1aaaaaaaa", "pl2aaaaaaaa"]);
  // The parent turns one down; the playlist still has it, and gains a new one.
  const one = byYoutubeId(s.db, "pl1aaaaaaaa")!;
  assert.equal(one.state, "til_godkjenning");
  await s.imp.reject(one.id);
  process.env.PB_FAKE_PL = "pl1aaaaaaaa,pl2aaaaaaaa,pl3aaaaaaaa";
  t.after(() => { delete process.env.PB_FAKE_PL; });
  await s.imp.checkFollowed();
  await s.imp.idle();
  assert.deepEqual(imports(s.db).map((r) => r.youtubeId).sort(), ["pl2aaaaaaaa", "pl3aaaaaaaa"], "the turned-down one stays out");
  assert.equal(s.imp.followed()[0].count, 3);
  // Pasted by hand, it is wanted after all.
  const again = await s.imp.add("https://youtu.be/pl1aaaaaaaa");
  assert.equal(again.added, 1);
  assert.equal(s.imp.unfollow("PL0123456789abcdef"), true);
  assert.deepEqual(s.imp.followed(), []);
});

/* ── a full disk (review B2, 2026-12-27) ────────────────────────────── */

test("the store cannot be written in the middle of an import: the download is thrown away, the worker rests, and goes on when it can", async (t) => {
  const s = setup(t);
  await s.imp.add(`https://youtu.be/WEBMaaaaaaa`);
  // Full from the first write after the download. As a full disk, for this: every write is refused.
  const folder = join(s.cacheDir, "import", "WEBMaaaaaaa");
  while (!existsSync(folder)) await new Promise((r) => setTimeout(r, 2));
  s.db.exec("PRAGMA query_only = ON");
  await s.imp.idle();
  assert.equal(existsSync(folder), false, "the crate is on the same disk: its room comes first");
  const tried = s.calls().length;
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(s.calls().length, tried, "not at it again and again");
  assert.equal(await s.imp.findPending(), 0, "nor does the next look end the server");
  await s.imp.checkFollowed();

  s.db.exec("PRAGMA query_only = OFF");
  await s.imp.findPending();
  await s.imp.idle();
  assert.equal(byYoutubeId(s.db, "WEBMaaaaaaa")!.state, "til_godkjenning");
});

test("started on a store that cannot be written: no throw, and the import that was half-way goes on later", async (t) => {
  const s = setup(t);
  s.db.exec(`INSERT INTO video_import (url, youtube_id, state, created_at, updated_at) VALUES ('https://www.youtube.com/watch?v=${A}', '${A}', 'henter', '2026-12-27', '2026-12-27')`);
  s.db.exec("PRAGMA query_only = ON");
  s.imp.start();
  await s.imp.idle();
  assert.equal(s.calls().length, 0);
  s.db.exec("PRAGMA query_only = OFF");
  await s.imp.findPending();
  await s.imp.idle();
  assert.equal(byYoutubeId(s.db, A)!.state, "til_godkjenning");
  s.imp.stop();
});

test("nothing is downloaded to a disk that is almost full; the import waits for room", async (t) => {
  let low = true;
  const s = setup(t, { low: () => low });
  await s.imp.add(`https://youtu.be/${A}`);
  await s.imp.idle();
  assert.equal(byYoutubeId(s.db, A)!.state, "venter");
  assert.equal(s.calls().length, 0);
  low = false;
  await s.imp.findPending();
  await s.imp.idle();
  assert.equal(byYoutubeId(s.db, A)!.state, "til_godkjenning");
});
