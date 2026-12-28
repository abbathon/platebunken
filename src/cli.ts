/**
 * `pb` — the maintenance verbs, inside the image.
 *
 *   docker compose exec platebunken pb curate --write
 *   docker compose exec platebunken pb seed --write
 *   docker compose exec platebunken pb backup /data/backup-2026-09-19.sqlite
 *
 * ## Why this file exists
 *
 * These verbs used to be `scripts/curate.ts` and `scripts/db-seed.ts`, and **`scripts/` does
 * not ship in the image.** The consequence was not "a missing convenience": it was that the
 * moment the container became the live deployment, the only reachable copy of these commands
 * ran on a developer's laptop against `./data/platebunken.sqlite` — a stale copy that is no
 * longer the product. The review queue on the real deployment could never be refilled, and
 * the symptom would have been noticed weeks later as an empty queue with no obvious cause.
 *
 * The fix is not documentation. Everything here reads `DATABASE_PATH`, which inside the
 * container already points at the volume that holds the child's crate — **correct by
 * construction rather than by remembering**, which is the entire point of moving them.
 *
 * ## What is NOT here
 *
 * `serve` is the container's `CMD` and stays a direct `node src/server/index.ts`, so the
 * server is PID 1 and gets SIGTERM itself rather than through a dispatcher.
 *
 * `release` is not here either, though it was proposed. `release()` already has two real
 * adapters — the daily trickle and the parent's "Slipp én nå" button at /admin — and nothing
 * varies across a third. Every verb in this help text is something an operator has to learn;
 * a command that duplicates a button the parent already has does not earn that.
 *
 * ## The shape
 *
 * Each command is an ADAPTER and nothing else: parse argv, resolve config, build the
 * dependency, call one module, print. No rule lives in this file. That is what went wrong in
 * `scripts/db-seed.ts`, which held the read-twice guard — the thing protecting the one
 * irreversible write in the product — in a place nothing could test and nothing could call.
 */
import { MassClient } from "./ma/client.ts";
import type { Track } from "./ma/types.ts";
import { backupTo, openStore } from "./store/db.ts";
import { counts, crate, getAlbum } from "./store/crate.ts";
import {
  createProfile, EXPLICIT_FILTERS, GATES, getProfile, listProfiles, setExplicitFilter, type ExplicitFilter, type Gate,
} from "./store/profiles.ts";
import { shelfCommand } from "./store/shelves.ts";
import { giftCommand, starterCommand } from "./store/onboarding.ts";
import { chartCommand } from "./store/chart.ts";
import { playlistCommand } from "./store/playlists.ts";
import { blockCommand } from "./store/blocks.ts";
import { chatCommand } from "./store/chat.ts";
import { clearDeviceSecret, newDeviceSecret } from "./server/device.ts";
import type { Album } from "./ma/types.ts";
import { seedCrate, type SeedSource } from "./store/seed.ts";
import { curate } from "./curate/worker.ts";
import { config, maConfigured } from "./server/config.ts";
import { readFileSync } from "node:fs";
import { pdfText } from "./ukeplan/pdftext.ts";
import { parseUkeplan } from "./ukeplan/parse.ts";
import { saveUkeplan } from "./store/ukeplan.ts";
import { load as loadSettings } from "./server/settings.ts";
import { checkMaContract, contractInput } from "./server/maContract.ts";

const USAGE = `platebunken maintenance

  pb curate [--write]        fill the review queue; decides nothing
  pb seed   [--write]        build the crate from the parent's seed playlist
  pb backup <path>           a consistent copy of the store, safe from a running server
  pb profiles                every profile, its gate and its switches
  pb profile <id> --label <label> --gate <approval|open-with-review> [--text] [--search]
                             add a profile, or change one (the only way to set a gate)
                             [--explicit strict|marked|off]  the open gate's explicit filter;
                             marked (the default) hides only what a provider marked explicit
  pb profile <id> --shelf <radio|podcast|audiobook> [list | add <uri> | remove <uri>]
                             the stations, podcasts and books on her wall, as Music
                             Assistant uris (radiobrowser://radio/…, library://podcast/…)
  pb profile <id> --chart [show | set <uri> | clear]
                             the playlist behind "Topplista · Pop" on her wall, as a Music
                             Assistant playlist uri (qobuz://playlist/<id>); with none, MA's
                             Qobuz most-streamed row is used when MA has one (2.11)
  pb profile <id> --playlist [list | add <uri> | remove <uri> | move <uri> <pos> | clear]
                             the playlists drawn as rows of sleeves under Topplista on her
                             wall ("Spillelister"), as Music Assistant playlist
                             uris (qobuz://playlist/<id>); position 1 is the top row
  pb profile <id> --playlist group <uri> "<heading>" | group <uri> --clear
                             shelve a playlist under a heading in her shop ("Nytt", "Norsk")
  pb profile <id> --playlist name <uri> "<name>" | name <uri> --clear
                             give a playlist's row its own name on her wall (1–40
                             characters) instead of Qobuz's; --clear goes back to Qobuz's
  pb profile <id> --starter [list | add <uri> | remove <uri> | clear]
                             the records offered on her wall as "Velg 3 plater å starte
                             med" (at most 16, Music Assistant album uris, qobuz://album/<id>);
                             with none, Topplista's and her playlist rows' first LPs
  pb profile <id> --gift [status | arm [<when>] | off | fresh-start yes]
                             her kiosk as a present: arm wraps one on her wall from <when>
                             (ISO time; now without it) until she opens it, once; off takes
                             it away; fresh-start yes takes her records down and forgets
                             what was played, so the shop's round and starter pack are new
  pb block [list | album <uri> | album "<artist>" "<title>"]
                             hide one record from both children everywhere (search,
                             Topplista, Spillelister, Mer fra, the wall), every copy of it;
                             the uri (qobuz://album/<id>) is looked up in the store, else MA
  pb unblock album <uri> | album "<artist>" "<title>"
                             the undo
  pb ma-check                ask Music Assistant, without a sound, whether a tap still works:
                             each profile's speaker exists, sampled records start at their
                             track. Run it after any MA or HA upgrade; exit 1 on a problem
  pb ukeplan <file.pdf> [--profile <id> --write]
                             read the school's ukeplan and show what was found; with
                             --write, keep it for that profile's wall (or upload it at
                             /admin → Uke, which does the same)
  pb chat purge --before <YYYY-MM-DD> [--profile <id>]
                             delete her chat messages older than that date (all
                             profiles without --profile); old backups keep theirs
  pb chat device <profile> [--clear]
                             a new device secret for a child's kiosk (printed once; only its
                             hash is kept), for kiosk_device_secret in its host_vars. It locks
                             the voice recordings to that kiosk, and her chat needs it

Without --write, curate and seed do every lookup and change nothing.
The store is ${config.databasePath} (DATABASE_PATH).
`;

const argv = process.argv.slice(2);
const verb = argv[0];
const write = argv.includes("--write");

const die = (message: string): never => {
  console.error(message);
  process.exit(1);
};

/**
 * Connect to Music Assistant, or say which key is missing.
 *
 * Both reading verbs need it, and neither can do anything useful without it — unlike the
 * server, which deliberately runs silent rather than refusing to start.
 */
async function connect(): Promise<MassClient> {
  if (!config.ma.host || !config.ma.token) {
    die("MA_HOST and MA_TOKEN are required. See .env.example.");
  }
  const client = new MassClient({ baseUrl: config.ma.baseUrl, token: config.ma.token });
  await client.connect();
  return client;
}

async function cmdCurate(): Promise<void> {
  const db = openStore(config.databasePath);
  const client = await connect();
  const settings = loadSettings(db);

  const report = await curate(db, client, {
    profileId: config.profile.id,
    write,
    // Settings → Kilder. The toggles used to be stored and read by nothing.
    sources: settings.sources,
    maxSuggestions: config.curate.maxSuggestions,
  });

  console.log("");
  if (report.disabled.length) console.log(`sources switched off: ${report.disabled.join(", ")}`);
  console.log(`crate artists        ${report.crateArtists}`);
  console.log(`  resolved to MBID   ${report.resolved}`);
  if (report.unresolved.length) console.log(`  not on MusicBrainz  ${report.unresolved.join(", ")}`);
  if (report.noDeezerMatch.length) console.log(`  no exact Deezer match  ${report.noDeezerMatch.join(", ")}`);
  console.log(`neighbours found     ${report.neighbours}  (${report.alreadyHave} already in the crate)`);
  console.log(`artists searched     ${report.searched}`);
  console.log(`  wrong artist       ${report.skippedWrongArtist}  (fuzzy search, filtered out)`);
  console.log(`  no artwork         ${report.skippedNoArtwork}`);
  console.log(`  already known      ${report.skippedKnown}`);
  console.log(`  duplicate release  ${report.skippedDuplicate}`);
  // Not cosmetic: an album with no track list cannot be released, so this line is the
  // difference between suggestions that will reach the crate and suggestions that will queue.
  console.log(`track lists          ${report.withTracks} cached, ${report.noTracks} missing`);
  console.log("");

  if (!report.candidates.length) {
    console.log("nothing new to suggest.");
  } else {
    console.log(`${write ? "suggested" : "WOULD suggest"} ${report.candidates.length} albums:`);
    for (const c of report.candidates) {
      const flags = c.flags.length ? `   ⚑ ${c.flags.join(", ")}` : "";
      console.log(`   [${c.from.padEnd(12)}] ${c.artist} — ${c.title}${flags}`);
    }
  }

  if (!write) {
    console.log("\nDRY RUN — nothing written. Re-run with --write.");
  } else {
    const c = counts(db, config.profile.id);
    console.log(`\ncrate: ${c.inCrate} albums, ${c.waitingToRelease} approved and waiting, ${c.pending} in the review queue`);
  }

  client.close();
  db.close();
}

async function cmdSeed(): Promise<void> {
  if (!config.seed.playlistId) {
    die("SEED_PLAYLIST_ID is not set. See .env.example.");
  }
  const db = openStore(config.databasePath);
  const client = await connect();

  /**
   * The seed module's port, fulfilled by Music Assistant.
   *
   * `playlistTracks` is a fresh command each call, deliberately: `seedCrate` reads it twice
   * and compares, and a memoised answer would silently disable the guard that stops a
   * partial playlist being frozen into an append-only crate.
   */
  const source: SeedSource = {
    playlistTracks: () =>
      client.command<Track[]>("music/playlists/playlist_tracks", {
        item_id: config.seed.playlistId,
        provider_instance_id_or_domain: config.seed.provider,
      }),
    albumTracks: (itemId, provider) => client.albumTracks(itemId, provider),
  };

  const report = await seedCrate(db, source, {
    profileId: config.profile.id,
    profileLabel: config.profile.label,
    write,
  });

  if (!report.ok) {
    client.close();
    db.close();
    die(`\n${report.error}`);
  }

  if (write) {
    console.log(`\nreleased ${report.released} albums into the crate`);
  } else {
    console.log(`\nDRY RUN — nothing written. Re-run with --write.`);
  }
  console.log(`  ${report.fresh} new, ${report.already} already in the crate`);
  if (report.noArtwork) {
    console.log(`  ${report.noArtwork} with no artwork — invisible in a cover-art interface; run the beets pass`);
  }
  if (report.noTracks) {
    console.log(`  ${report.noTracks} with no track list — HELD BACK, not released: an album with no number`);
    console.log(`    line opens onto nothing. The server retries every half hour and releases them then.`);
  }

  const c = report.counts;
  console.log(`\ncrate: ${c.inCrate} albums, ${c.waitingToRelease} approved and waiting, ${c.pending} in the review queue`);
  const slots = crate(db, config.profile.id);
  if (slots.length) {
    const w = String(slots.length - 1).length;
    for (const s of slots.slice(0, 5)) {
      console.log(`  ${String(s.position).padStart(w)}  ${s.album ? `${s.album.artist} — ${s.album.title}` : "(withdrawn, slot kept empty)"}`);
    }
    if (slots.length > 5) console.log(`  ${"…".padStart(w)}  and ${slots.length - 5} more`);
  }

  client.close();
  db.close();
}

/**
 * A copy of the crate that is safe to take while the server is running.
 *
 * The reasoning lives in `backupTo`, next to the code, rather than in a runbook: a `cp` of
 * this database is silently incomplete, and a runbook is not where that belongs.
 *
 * Inside the container the only writable paths are the volume and tmpfs `/tmp` — compose sets
 * `read_only: true` — so a backup goes to `/data/...` or `/tmp/...` and is then `docker cp`'d
 * off the host.
 */
function cmdBackup(): void {
  const target = argv.find((a) => a !== verb && !a.startsWith("--"));
  if (!target) die("pb backup needs a destination path, e.g. pb backup /data/backup.sqlite");

  const db = openStore(config.databasePath);
  const c = counts(db, config.profile.id);
  try {
    backupTo(db, target!);
  } catch (e) {
    db.close();
    die(`backup failed: ${(e as Error).message}`);
  }
  // Say what is IN it. A backup nobody has counted is a backup nobody has checked.
  console.log(`${target}`);
  console.log(`  ${c.inCrate} albums in the crate, ${c.waitingToRelease} waiting to release, ${c.pending} in the review queue`);
  db.close();
}

/**
 * The profiles, and the one place a gate is set (docs/plans/2026-11-29-studio-and-sibling.md §5.1).
 *
 * A verb inside the container rather than a route: the gate decides what reaches a child, and
 * every web surface that could change it is behind a four-digit child gate. Setting one should
 * need a shell on the Docker host. Labels are given here, never written into the repository.
 */
function cmdProfiles(): void {
  const db = openStore(config.databasePath);
  for (const p of listProfiles(db)) {
    const flags = [p.text ? "text" : "", p.search ? "search" : ""].filter(Boolean).join(", ") || "no text, no search";
    const filter = p.gate === "open-with-review" ? `  explicit: ${p.explicitFilter}` : "";
    const mark = p.id === config.profile.id ? "  (default, PROFILE_ID)" : "";
    console.log(`${p.id.padEnd(16)} ${p.gate.padEnd(17)} ${flags}${filter}  "${p.label}"${mark}`);
  }
  db.close();
}

function cmdProfile(): void {
  const id = argv[1];
  const opt = (name: string) => {
    const i = argv.indexOf(name);
    return i > 0 ? argv[i + 1] : undefined;
  };
  if (argv.includes("--shelf")) return cmdShelf(id, argv.slice(argv.indexOf("--shelf") + 1));
  if (argv.includes("--chart")) return cmdShelf(id, argv.slice(argv.indexOf("--chart") + 1), chartCommand);
  if (argv.includes("--playlist")) return cmdShelf(id, argv.slice(argv.indexOf("--playlist") + 1), playlistCommand);
  if (argv.includes("--starter")) return cmdShelf(id, argv.slice(argv.indexOf("--starter") + 1), starterCommand);
  if (argv.includes("--gift")) return cmdShelf(id, argv.slice(argv.indexOf("--gift") + 1), giftCommand);
  const label = opt("--label");
  const gate = opt("--gate") as Gate | undefined;
  const explicit = opt("--explicit") as ExplicitFilter | undefined;
  if (argv.includes("--explicit") && !EXPLICIT_FILTERS.includes(explicit!)) {
    die(`--explicit must be ${EXPLICIT_FILTERS.join(", ")}.`);
  }
  // `pb profile <id> --explicit marked` on its own changes only the filter.
  if (explicit && !label && !gate) {
    const db = openStore(config.databasePath);
    const ok = !!id && setExplicitFilter(db, id, explicit);
    db.close();
    if (!ok) die("No such profile. See pb profiles.");
    console.log(`${id}: explicit filter ${explicit}`);
    return;
  }
  if (!id || id.startsWith("--") || !label || !gate) {
    die(`pb profile needs an id, --label and --gate.\n\n${USAGE}`);
  }
  if (!GATES.includes(gate!)) die(`--gate must be ${GATES.join(" or ")}.`);
  /**
   * The default profile is the younger child's, and his gate is the product's one hard
   * boundary. Loosening it by a mistyped id is the mistake this refuses; a parent who really
   * means it says --force.
   */
  if (id === config.profile.id && gate !== "approval" && !argv.includes("--force")) {
    die(`${id} is the default profile (PROFILE_ID) and keeps the approval gate. Add --force if you mean it.`);
  }
  const db = openStore(config.databasePath);
  try {
    const p = createProfile(db, { id: id!, label: label!, gate: gate!, text: argv.includes("--text"), search: argv.includes("--search"), explicitFilter: explicit });
    console.log(`${p.id}: ${p.gate}, text ${p.text ? "on" : "off"}, search ${p.search ? "on" : "off"}, explicit filter ${p.explicitFilter}`);
    console.log(`bind a kiosk to it with kiosk_url: http://<server>:<port>/?profile=${p.id}`);
  } catch (e) {
    db.close();
    die((e as Error).message);
  }
  db.close();
}

/**
 * The listening shelves on her wall (store/shelves.ts). An adapter like the rest: the rules —
 * which profile may have shelves, what a uri looks like — live in `shelfCommand`, tested.
 * `--chart` (store/chart.ts, `chartCommand`) and `--playlist` (store/playlists.ts,
 * `playlistCommand`) are the same shape and come through here too.
 */
function cmdShelf(id: string | undefined, rest: string[], command: typeof shelfCommand = shelfCommand): void {
  if (!id || id.startsWith("--")) die(`pb profile needs an id.\n\n${USAGE}`);
  const db = openStore(config.databasePath);
  const out = command(db, getProfile(db, id!), config.profile.id, rest);
  db.close();
  if (!out.ok) die(out.message);
  console.log(out.message);
}

/** The school plan (src/ukeplan/): what a PDF reads as, and with --write, kept for her wall. */
async function cmdUkeplan(): Promise<void> {
  const file = argv[1];
  if (!file || file.startsWith("--")) die(`pb ukeplan needs a PDF.\n\n${USAGE}`);
  const plan = parseUkeplan(pdfText(readFileSync(file!)));
  if (!plan) die(`Found no timetable in ${file}.`);
  const p = plan!;
  console.log(`Uke ${p.weeks.join(" og ")}`);
  for (const d of p.days) {
    console.log(`\n${d.date} (skoleslutt ${d.ends ?? "?"})`);
    for (const l of d.lessons) console.log(`  ${l.start}–${l.end}  ${l.pause ? `(${l.title})` : l.title}`);
  }
  if (p.homework.length) console.log("\nLekser");
  for (const h of p.homework) console.log(`  ${h.weekly ? `uke ${h.week}` : `til ${h.due}`}: ${h.text}${h.optional ? ` (valgfritt: ${h.optional})` : ""}`);
  const events = p.messages.filter((m) => m.event);
  if (events.length) console.log("\nHendelser");
  for (const m of events) console.log(`  ${m.event!.date}${m.event!.time ? ` ${m.event!.time}` : ""}  ${m.event!.title}`);
  if (p.topics.length) console.log("\nTemaer");
  for (const t of p.topics) console.log(`  ${t.subject}: ${t.text}`);

  const id = argv[argv.indexOf("--profile") + 1];
  if (!write) { console.log("\nNothing was stored (add --profile <id> --write to keep it)."); return; }
  if (!argv.includes("--profile") || !id) die("--write needs --profile <id>.");
  const db = openStore(config.databasePath);
  const profile = getProfile(db, id);
  if (!profile || profile.gate !== "open-with-review") { db.close(); die(`${id} is not a profile with a wall.`); }
  const kept = saveUkeplan(db, id, p);
  db.close();
  console.log(`\nKept for ${id}: weeks ${kept.weeks.join(", ")}.`);
}

/**
 * The block list (store/blocks.ts) for one record, from a shell: the cover the parent saw on a
 * row she was never going to play, which /admin's Uke page cannot reach. An adapter: the name
 * comes from the store, else from MA (read-only `music/item_by_uri`), asked only when needed.
 */
async function cmdBlock(verb: "block" | "unblock"): Promise<void> {
  const db = openStore(config.databasePath);
  let client: MassClient | null = null;
  const out = await blockCommand(db, verb, argv.slice(1), async (uri) => {
    const kept = getAlbum(db, uri);
    if (kept) return { artist: kept.artist, title: kept.title };
    client ??= await connect();
    const a = await client.command<Album | null>("music/item_by_uri", { uri });
    return a?.uri === uri && a.name ? { artist: a.artists?.[0]?.name ?? "", title: a.name } : null;
  });
  (client as MassClient | null)?.close();
  db.close();
  if (!out.ok) die(out.message);
  console.log(out.message);
}

/**
 * Her chat (store/chat.ts): `pb chat purge --before <date> [--profile <id>]`, and
 * `pb chat device <profile>`, which makes the kiosk's device secret (server/device.ts), prints it
 * once for its gitignored host_vars, and keeps only its hash. `--clear` takes it away.
 */
function cmdChat(): void {
  const db = openStore(config.databasePath);
  if (argv[1] === "device") {
    const id = argv[2];
    const p = id ? getProfile(db, id) : null;
    if (!p) { db.close(); die("pb chat device needs a profile. See pb profiles."); }
    if (argv.includes("--clear")) { clearDeviceSecret(db, id!); db.close(); console.log(`${id}: device secret cleared. Chat is off, and the voice recordings are open to the home network, until a new one is set.`); return; }
    const secret = newDeviceSecret(db, id!);
    db.close();
    console.log(`${id}: a new device secret. Put it in the kiosk's gitignored host_vars as kiosk_device_secret, then run the kiosk role:`);
    console.log(secret);
    return;
  }
  const out = chatCommand(db, argv.slice(1));
  db.close();
  if (!out.ok) die(out.message);
  console.log(out.message);
}

/** The server's own Music Assistant check (maContract.ts), on demand. */
async function cmdMaCheck(): Promise<void> {
  const db = openStore(config.databasePath);
  const client = await connect();
  const r = await checkMaContract(client, contractInput(db));
  db.close();
  client.close();
  console.log(`MA ${r.maVersion ?? "?"}: ${r.checked.players} speakers, ${r.checked.albums} records checked`);
  for (const p of r.problems) console.log(`  PROBLEM ${p}`);
  console.log(r.ok ? "ok" : `${r.problems.length} problem(s)`);
  process.exit(r.ok ? 0 : 1);
}

switch (verb) {
  case "profiles":
    cmdProfiles();
    break;
  case "profile":
    cmdProfile();
    break;
  case "curate":
    await cmdCurate();
    break;
  case "seed":
    await cmdSeed();
    break;
  case "backup":
    cmdBackup();
    break;
  case "block":
  case "unblock":
    await cmdBlock(verb);
    break;
  case "ma-check":
    await cmdMaCheck();
    break;
  case "ukeplan":
    await cmdUkeplan();
    break;
  case "chat":
    cmdChat();
    break;
  case "--help":
  case "-h":
  case "help":
  case undefined:
    console.log(USAGE);
    if (!maConfigured()) console.log("note: MA_HOST or MA_TOKEN is unset — curate and seed both need them.\n");
    break;
  default:
    die(`unknown command: ${verb}\n\n${USAGE}`);
}

// The MA client holds an open WebSocket and the store holds a file handle; both are closed
// above, but a reconnect timer can still be pending. Exit deliberately rather than hanging.
process.exit(0);
