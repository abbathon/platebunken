/**
 * What /admin says first: does anything need the parent? (`GET /api/review/needs`, behind the login
 * like every /api/review route, read only.) The kiosks themselves are not here: the page already asks
 * GET /api/device/report about them, and puts the two together.
 *
 * Only what is true now. The music check runs every half hour, so what the parent has put right since
 * (another speaker chosen, the record taken out) is left out rather than repeated until the next one.
 */
import type { DatabaseSync } from "node:sqlite";
import { getAlbum, inCrate, reviewQueue } from "../store/crate.ts";
import { blockList } from "../store/blocks.ts";
import { todos } from "../store/chat.ts";
import { listProfiles } from "../store/profiles.ts";
import { clockOf, nightOf, type Bedtime, type Exception } from "../store/bedtime.ts";
import { config } from "./config.ts";
import type { DiskNow } from "./disk.ts";
import { kioskFor, kioskOn } from "./haEntities.ts";
import { homeFor } from "./home.ts";
import { machinesNow } from "./machine.ts";
import type { ContractReport } from "./maContract.ts";
import { VERSION } from "./metrics.ts";
import { load } from "./settings.ts";

/** One thing the music check found, as the page can say it. `other` is a problem this file does not know yet. */
export type MusicTrouble =
  | { kind: "ma" }
  /** `unheard`: the server has not heard the child's kiosk, so it may only be off. */
  | { kind: "speaker"; profile: string; gone: boolean; unheard?: true }
  | { kind: "record"; profile: string; title: string; uri: string }
  | { kind: "chime"; profile: string }
  | { kind: "ring"; profile: string; heard: "station" | "music" | "late" | "trying" | null }
  | { kind: "other"; text: string };

/** asleep: now. tonight: this evening. later: from `starts`. none: no bedtime. */
export type Tonight = "asleep" | "tonight" | "later" | "none";

export interface Needs {
  ok: true;
  /** The page keeps the first one it gets: another one later means the page itself is old. */
  version: string;
  /** Seconds since the server started: a kiosk that has not been heard yet is no news before it has had time to. */
  upSec: number;
  queue: { waiting: number; flagged: number };
  /** Videos fetched and waiting for a yes. */
  videos: number;
  /** What she has asked the parent for and is not ticked off: the newest one, and how many. */
  asked: { profile: string; n: number; text: string }[];
  music: { at: number; troubles: MusicTrouble[] } | null;
  /** Only while it is almost full. */
  disk: { freeBytes: number } | null;
  bedtime: { profile: string; tonight: Tonight; from: string | null; until: string | null; starts: string | null }[];
}

const pad = (n: number) => String(n).padStart(2, "0");

export function tonightOf(b: Bedtime | null, now = new Date(), e: Exception | null = null): Tonight {
  if (nightOf(b, now, e).asleep) return "asleep";
  if (e) return "tonight";
  if (!b) return "none";
  return b.starts && b.starts > `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` ? "later" : "tonight";
}

/**
 * The check's own lines (maContract.ts, alarmRunner.ts, disk.ts), read back into something the page
 * can say in plain words and lead somewhere. needs.test.ts holds them against the real ones.
 */
export function troubleOf(db: DatabaseSync, line: string): MusicTrouble | null {
  if (/^MA unreachable|^MA did not list/.test(line)) return { kind: "ma" };
  if (/^the server's disk/.test(line)) return null; // has a line of its own
  let m = /^the alarm's chime cannot be fetched \(([^,)]+)/.exec(line);
  if (m) return { kind: "chime", profile: m[1]! };
  m = /^([^\s:]+): (.*)$/s.exec(line);
  if (!m) return { kind: "other", text: line };
  const [, profile, what] = m as unknown as [string, string, string];
  if (what === "no speaker chosen") return load(db, profile).playerId ? null : { kind: "speaker", profile, gone: false };
  m = /^speaker (\S+) no longer exists/.exec(what);
  if (m) {
    if (![null, m[1]].includes(load(db, profile).playerId)) return null;
    const k = kioskFor(machinesNow(), profile, config.profile.id);
    // Switched off since the check: its speaker went with it, and the page says that the kiosk is silent.
    return !k ? { kind: "speaker", profile, gone: true, unheard: true } : kioskOn(k) ? { kind: "speaker", profile, gone: true } : null;
  }
  m = /^MA (?:finds no tracks on|could not read|no longer recognises the start track of) (\S+)/.exec(what);
  if (m) {
    const uri = m[1]!.replace(/:$/, "");
    return inCrate(db, profile, uri) ? { kind: "record", profile, uri, title: getAlbum(db, uri)?.title ?? uri } : null;
  }
  if (what.startsWith("at the last ring")) {
    return { kind: "ring", profile, heard: /a station played/.test(what) ? "station" : /the music went on/.test(what) ? "music"
      : /it sounded/.test(what) ? "late" : /still trying/.test(what) ? "trying" : null };
  }
  return { kind: "other", text: line };
}

export function needsNow(db: DatabaseSync, d: { contract: ContractReport | null; disk: DiskNow | null; videos: number }, now = new Date()): Needs {
  const profiles = listProfiles(db), blocks = blockList(db);
  // As the queue itself: a blocked record is not a question any more (review.ts).
  const queue = reviewQueue(db).filter((e) => !blocks.isBlocked(e.album));
  return {
    ok: true, version: VERSION, upSec: Math.round(process.uptime()),
    queue: { waiting: queue.length, flagged: queue.filter((e) => e.flags.length).length },
    videos: d.videos,
    asked: profiles.filter((p) => homeFor(p) === "veggen").flatMap((p) => {
      const open = todos(db, p.id, { open: true });
      return open.length ? [{ profile: p.id, n: open.length, text: open[0]!.text }] : [];
    }),
    music: d.contract && { at: d.contract.at, troubles: d.contract.problems.map((line) => troubleOf(db, line)).filter((x) => x !== null) },
    disk: d.disk?.low ? { freeBytes: d.disk.freeBytes } : null,
    bedtime: profiles.filter((p) => p.id === config.profile.id || p.gate === "open-with-review").map((p) => {
      // Tonight's exception goes before the hours, as on the child's own page.
      const { bedtime: b, bedtimeTonight: e } = load(db, p.id);
      return { profile: p.id, tonight: tonightOf(b, now, e), from: e ? clockOf(e.from) : b?.from ?? null, until: e ? clockOf(e.until) : b?.until ?? null, starts: b?.starts ?? null };
    }),
  };
}
