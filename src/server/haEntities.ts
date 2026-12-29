/**
 * What the parent's Home Assistant dashboard sees beyond the alarm clock (haBridge.ts announces
 * and publishes it; this file only says what, and is pure apart from reading the store).
 *
 * On each profile's device:
 *
 *   sensor         Maks volum                 the room's volume ceiling. Read-only: it is set in
 *                                             /admin. A dashboard hangs where children reach it.
 *   sensor         Sengetid                   ingen / våken / snart / sover, with the hours and the
 *                                             first evening as attributes. Read-only, as above.
 *                                             Tonight's exception is told in `tonight*`.
 *   sensor         Leggetid unntak til        a timestamp: how long tonight's exception holds
 *   button         Lenger i kveld             half an hour more, two hours at most (store/bedtime.ts)
 *   button         Sov nå                     sleeps until the morning, also with no bedtime set
 *   button         Vanlig leggetid            takes the two back. None of them touches the hours,
 *                                             and all are over by themselves in the morning.
 *   sensor         Sovetimer                  av / siste plate / tid / dempes / sover
 *   sensor         Sovetimer slutter          a timestamp, known only for the half hour of a
 *                                             station or a book; a record ends when it ends
 *   button         Start sovetimer            what the moon on her wall does: the record that is
 *   button         Avbryt sovetimer           on becomes the last one. It never starts anything.
 *                                             (These four only for a profile whose kiosk has the
 *                                             timer, a wall: /api/speaker/sleep answers the
 *                                             other kiosk 403, and so does this.)
 *   binary_sensor  Kiosk                      the laptop asked for commands in the last minutes, or
 *                                             (just after a restart) has reported within STALE_MIN
 *   binary_sensor  Kiosk side                 its page asks the server for things (pageSeen.ts), or is on a
 *                                             site it said it was going to: its name is in `page_away`
 *   binary_sensor  Kiosk gammel side          the page is from another release than the server: it
 *   sensor         Kiosk sideversjon          shows what it showed before the last one, until reloaded
 *   button         Vekk skjermen              the two gentle ones of kioskCommands.ts. The laptop
 *   button         Last siden på nytt         fetches them within a minute.
 *   button         Start nettleseren på nytt  the two hard ones (owner, 2026-12-29: for the parents'
 *   button         Start maskinen på nytt     own pages, with a question first; never where children
 *                                             reach). A reboot is refused near the alarm and while
 *                                             the laptop updates itself (haBridge.ts).
 *   sensor         Kiosk siste ordre          what became of the last press, in words
 *   sensor         Kiosk batteri, batterihelse, sist meldt, sist oppdatert, ventende
 *                  oppdateringer, siste frys, frys siste 7 dager
 *   binary_sensor  Kiosk strøm, Kiosk lader, Kiosk trenger omstart
 *   sensor         Sist spilt                 "Title — Artist", with today's records as attributes
 *   sensor         Spilt i dag                how many records today (Oslo's day)
 *   image          Sist spilt omslag          the cover, fetched by HA from Music Assistant
 *   sensor         Topplista                  "Title — Artist" of the first place on her chart,
 *                                             the places (10 at most) as attributes
 *   sensor         Spillelister               how many playlist rows her wall draws, each row's
 *                                             name, uri and first albums as attributes
 *   sensor         Samlekort                  how many cards her wall makes (an artist each), each
 *                                             card's number, artist, records owned of its set,
 *                                             and whether it is full, as attributes
 *   sensor         Min topp 10                "Title — Artist" of her own number 1, her ten
 *                                             places as attributes
 *                                             (These four only for a wall, as the sleep timer.
 *                                             Both are what her page is shown, through her
 *                                             gate, read from the server's kept lists: HA never
 *                                             makes Music Assistant be asked anything.)
 *   sensor         Ukens musikk               records played this ISO week (Oslo), with the most
 *                                             played, what she took home, new cards, her number 1,
 *                                             minutes heard, and last week's summary as attributes
 *                                             (weekly.ts; every profile, the wall's parts on a wall)
 *   select         Radio                      her radio shelf's stations and "Av" (haRadio.ts; a
 *                                             wall only). Choosing a station PLAYS it in her room.
 *
 * On the server's device: sensor "Venter på godkjenning", the review queue (one queue for the
 * household, so one sensor), and "Ledig plass", what is left on the disk the store is on.
 *
 * Three retained JSON states per profile, each published only when it changes:
 * `platebunken/<id>/room/state`, `…/kiosk/state`, `…/played/state`, and the cover's address
 * alone on `…/played/cover`. Nothing here counts down: a time is a timestamp, and the kiosk's
 * state changes when the kiosk reports (every 15 minutes), goes quiet, or shows another page.
 */
import type { DatabaseSync } from "node:sqlite";
import { dayStart } from "../alarm/alarm.ts";
import { coverUrl } from "../ma/images.ts";
import { clockOf, type Bedtime, type Exception, type ExceptionPress, type Night } from "../store/bedtime.ts";
import type { DiskNow } from "./disk.ts";
import type { KioskCommand } from "./kioskCommands.ts";
import type { KioskNow } from "./machine.ts";
import { LAPTOP_QUIET_MS } from "./pageSeen.ts";
import type { SleepView } from "./sleepRunner.ts";

/** Three missed reports (the kiosk posts every 15 minutes): it has stopped talking. */
export const STALE_MIN = 45;
/** How many of today's records ride along as attributes. */
export const TODAY_MAX = 12;
/** Home Assistant refuses a state longer than this. */
const STATE_MAX = 255;

export const REVIEW_TOPIC = "platebunken/server/review";
export const DISK_TOPIC = "platebunken/server/disk";

export const topics = (profileId: string) => {
  const root = `platebunken/${profileId}`;
  return {
    room: `${root}/room/state`,
    kiosk: `${root}/kiosk/state`,
    kioskSet: `${root}/kiosk/set`,
    kioskOrder: `${root}/kiosk/order`,
    bedtimeSet: `${root}/bedtime/set`,
    played: `${root}/played/state`,
    cover: `${root}/played/cover`,
    sleepSet: `${root}/sleep/set`,
    chart: `${root}/chart/state`,
    playlists: `${root}/playlists/state`,
    cards: `${root}/cards/state`,
    top10: `${root}/top10/state`,
    week: `${root}/week/state`,
  };
};

export const SLEEP_STATES = ["av", "siste plate", "tid", "dempes", "sover"] as const;
export type SleepState = (typeof SLEEP_STATES)[number];

export function sleepState(v: SleepView): SleepState {
  if (v.asleep) return "sover";
  if (!v.on) return "av";
  if (v.fading) return "dempes";
  return v.mode === "time" ? "tid" : "siste plate";
}

export const BEDTIME_STATES = ["ingen", "våken", "snart", "sover"] as const;

type Component = readonly [string, Record<string, unknown>];

/**
 * The components added to a profile's device. `id` is the device's object id (haBridge.ts);
 * `sleep` is whether this profile's kiosk has the sleep timer at all.
 */
export function profileComponents(id: string, profileId: string, opts: { sleep: boolean; lists?: boolean }): Component[] {
  const t = topics(profileId);
  const c = (key: string, platform: string, name: string, rest: Record<string, unknown>): Component =>
    [`${id}_${key}`, { p: platform, name, unique_id: `${id}_${key}`, ...rest }];
  const kiosk = (key: string, platform: string, name: string, field: string, rest: Record<string, unknown> = {}) =>
    c(`kiosk_${key}`, platform, name, { state_topic: t.kiosk, value_template: `{{ value_json.${field} }}`, entity_category: "diagnostic", ...rest });

  return [
    c("ceiling", "sensor", "Maks volum", {
      state_topic: t.room, value_template: "{{ value_json.ceiling }}", unit_of_measurement: "%",
      icon: "mdi:volume-high", entity_category: "diagnostic",
    }),
    c("bedtime", "sensor", "Sengetid", {
      state_topic: t.room, value_template: "{{ value_json.bedtime.state }}", device_class: "enum", options: [...BEDTIME_STATES],
      json_attributes_topic: t.room, json_attributes_template: "{{ {'from': value_json.bedtime.from, 'until': value_json.bedtime.until, 'starts': value_json.bedtime.starts, 'tonight': value_json.bedtime.tonight, 'tonight_from': value_json.bedtime.tonight_from, 'tonight_until': value_json.bedtime.tonight_until} | tojson }}",
      icon: "mdi:bed-clock",
    }),
    // A timestamp, unknown when there is none: until when tonight's exception holds.
    c("bedtime_exception", "sensor", "Leggetid unntak til", { state_topic: t.room, value_template: "{{ value_json.bedtime.exception_ends or None }}", device_class: "timestamp", icon: "mdi:bed-clock" }),
    c("bedtime_longer", "button", "Lenger i kveld", { command_topic: `${t.bedtimeSet}/longer`, icon: "mdi:clock-plus-outline" }),
    c("bedtime_now", "button", "Sov nå", { command_topic: `${t.bedtimeSet}/now`, icon: "mdi:bed" }),
    c("bedtime_normal", "button", "Vanlig leggetid", { command_topic: `${t.bedtimeSet}/normal`, icon: "mdi:restore" }),
    ...(opts.sleep ? [
      c("sleep", "sensor", "Sovetimer", {
        state_topic: t.room, value_template: "{{ value_json.sleep }}", device_class: "enum", options: [...SLEEP_STATES], icon: "mdi:weather-night",
      }),
      c("sleep_ends", "sensor", "Sovetimer slutter", { state_topic: t.room, value_template: "{{ value_json.sleep_ends or None }}", device_class: "timestamp" }),
      c("sleep_start", "button", "Start sovetimer", { command_topic: `${t.sleepSet}/start`, icon: "mdi:weather-night" }),
      c("sleep_cancel", "button", "Avbryt sovetimer", { command_topic: `${t.sleepSet}/cancel`, icon: "mdi:weather-sunny" }),
    ] : []),

    // A JSON null renders as "None", which Home Assistant shows as unknown: what a quiet kiosk is.
    kiosk("online", "binary_sensor", "Kiosk", "online", { device_class: "connectivity", json_attributes_topic: t.kiosk }),
    kiosk("page", "binary_sensor", "Kiosk side", "page", { device_class: "connectivity", json_attributes_topic: t.kiosk, json_attributes_template: "{{ {'page_away': value_json.page_away} | tojson }}" }),
    kiosk("page_old", "binary_sensor", "Kiosk gammel side", "page_old", { device_class: "update" }),
    kiosk("page_version", "sensor", "Kiosk sideversjon", "page_version", { icon: "mdi:tag-outline" }),
    c("kiosk_wake", "button", "Vekk skjermen", { command_topic: `${t.kioskSet}/wake`, icon: "mdi:monitor-shimmer", entity_category: "config" }),
    c("kiosk_reload", "button", "Last siden på nytt", { command_topic: `${t.kioskSet}/reload`, device_class: "restart", entity_category: "config" }),
    c("kiosk_restart", "button", "Start nettleseren på nytt", { command_topic: `${t.kioskSet}/restart`, device_class: "restart", entity_category: "config" }),
    // Not "kiosk_reboot": that is the sensor "Kiosk trenger omstart", and the later of the two would win.
    c("kiosk_reboot_now", "button", "Start maskinen på nytt", { command_topic: `${t.kioskSet}/reboot`, device_class: "restart", entity_category: "config" }),
    c("kiosk_order", "sensor", "Kiosk siste ordre", { state_topic: t.kioskOrder, value_template: "{{ value_json.text }}", json_attributes_topic: t.kioskOrder, icon: "mdi:message-reply-text-outline", entity_category: "diagnostic" }),
    kiosk("battery", "sensor", "Kiosk batteri", "battery", { device_class: "battery", unit_of_measurement: "%", state_class: "measurement" }),
    kiosk("power", "binary_sensor", "Kiosk strøm", "power", { device_class: "plug" }),
    kiosk("charging", "binary_sensor", "Kiosk lader", "charging", { device_class: "battery_charging" }),
    kiosk("battery_health", "sensor", "Kiosk batterihelse", "battery_health", { unit_of_measurement: "%", icon: "mdi:battery-heart-variant" }),
    kiosk("seen", "sensor", "Kiosk sist meldt", "at", { device_class: "timestamp" }),
    kiosk("upgrade", "sensor", "Kiosk sist oppdatert", "last_upgrade", { device_class: "timestamp" }),
    kiosk("pending", "sensor", "Kiosk ventende oppdateringer", "pending", { icon: "mdi:package-up" }),
    kiosk("reboot", "binary_sensor", "Kiosk trenger omstart", "reboot_needed", { icon: "mdi:restart" }),
    kiosk("recovery", "sensor", "Kiosk siste frys", "last_recovery", { device_class: "timestamp" }),
    kiosk("recoveries", "sensor", "Kiosk frys siste 7 dager", "recoveries_7d", { icon: "mdi:snowflake-alert" }),

    c("played", "sensor", "Sist spilt", { state_topic: t.played, value_template: "{{ value_json.last }}", json_attributes_topic: t.played, icon: "mdi:album" }),
    c("played_today", "sensor", "Spilt i dag", { state_topic: t.played, value_template: "{{ value_json.count }}", unit_of_measurement: "plater", state_class: "measurement", icon: "mdi:counter" }),
    c("cover", "image", "Sist spilt omslag", { url_topic: t.cover }),
    c("ukens_musikk", "sensor", "Ukens musikk", {
      state_topic: t.week, value_template: "{{ value_json.count }}", json_attributes_topic: t.week,
      unit_of_measurement: "plater", state_class: "measurement", icon: "mdi:chart-bar",
    }),
    ...(opts.lists ? [
      c("chart", "sensor", "Topplista", { state_topic: t.chart, value_template: "{{ value_json.top }}", json_attributes_topic: t.chart, icon: "mdi:trophy-outline" }),
      c("playlists", "sensor", "Spillelister", { state_topic: t.playlists, value_template: "{{ value_json.count }}", json_attributes_topic: t.playlists, icon: "mdi:playlist-music" }),
      c("cards", "sensor", "Samlekort", { state_topic: t.cards, value_template: "{{ value_json.count }}", json_attributes_topic: t.cards, unit_of_measurement: "kort", state_class: "measurement", icon: "mdi:cards-outline" }),
      c("top10", "sensor", "Min topp 10", { state_topic: t.top10, value_template: "{{ value_json.top }}", json_attributes_topic: t.top10, icon: "mdi:podium-gold" }),
    ] : []),
  ];
}

/** The review queue, on the server's device. */
export function reviewComponent(id: string): Component {
  const key = `${id}_review`;
  return [key, {
    p: "sensor", name: "Venter på godkjenning", unique_id: key, state_topic: REVIEW_TOPIC,
    value_template: "{{ value_json.waiting }}", json_attributes_topic: REVIEW_TOPIC,
    unit_of_measurement: "plater", state_class: "measurement", icon: "mdi:inbox-arrow-down",
  }];
}

export const reviewState = (r: { waiting: number; flagged: number }): string =>
  JSON.stringify({ waiting: r.waiting, flagged: r.flagged });

/** What is left on the disk the store is on. In whole GB, and in tenths once it is scarce, so that it is not news every minute. */
export function diskComponent(id: string): Component {
  const key = `${id}_disk`;
  return [key, {
    p: "sensor", name: "Ledig plass", unique_id: key, state_topic: DISK_TOPIC, value_template: "{{ value_json.free_gb }}",
    device_class: "data_size", unit_of_measurement: "GB", state_class: "measurement", entity_category: "diagnostic",
  }];
}
export const diskState = (d: DiskNow | null): string => JSON.stringify({ free_gb: d && (d.freeBytes >= 1e10 ? Math.round(d.freeBytes / 1e9) : Math.round(d.freeBytes / 1e8) / 10) });

/** Bedtime as a word: whether there is one, and where the evening is. The minutes left are not said: they would be news every minute. */
export const bedtimeState = (b: Bedtime | null, n: Night): (typeof BEDTIME_STATES)[number] =>
  n.asleep ? "sover" : n.soon !== null ? "snart" : b ? "våken" : "ingen";

/** The room: its ceiling, its bedtime, and where the sleep timer is. No progress: that moves every few seconds. */
export function roomState(ceiling: number, sleep: SleepView, endsAt: number | null, bedtime: Bedtime | null, night: Night, e: Exception | null = null): string {
  return JSON.stringify({
    ceiling,
    sleep: sleepState(sleep),
    sleep_ends: endsAt === null ? null : new Date(endsAt).toISOString(),
    bedtime: { state: bedtimeState(bedtime, night), from: bedtime?.from ?? null, until: bedtime?.until ?? null, starts: bedtime?.starts ?? null,
      tonight: e && (e.kind === "longer" ? "lenger" : "sov nå"), tonight_from: e && clockOf(e.from), tonight_until: e && clockOf(e.until), exception_ends: e && new Date(e.until).toISOString() },
  });
}

const onOff = (v: boolean | null) => (v === null ? null : v ? "ON" : "OFF");

/** Is the laptop on? It asks for commands every minute, which says it sooner than three reports that did not come. */
export const kioskOn = (m: KioskNow): boolean => (m.heardSec !== null ? m.heardSec * 1000 <= LAPTOP_QUIET_MS : m.ageMin < STALE_MIN);

/**
 * One kiosk, as it last reported. A kiosk that has gone quiet keeps its history (when it last
 * spoke, updated, froze) and loses what would look current and is not: the battery, the charger.
 * No age and no uptime: they change with every look and would be published for nothing.
 */
export function kioskState(m: KioskNow | null): string {
  const fresh = m !== null && m.ageMin < STALE_MIN;
  const b = fresh ? m.battery : null;
  const s = m?.system ?? null;
  const status = b && b.status !== "Unknown" ? b.status : null;
  const online = m && kioskOn(m);
  const page = online ? m!.page : null;
  return JSON.stringify({
    online: onOff(online),
    page: onOff(page && page.answers),
    page_away: page?.away ?? null,
    page_old: onOff(page?.answers ? page.old : null),
    page_version: page?.answers ? page.version ?? "eldre" : null,
    kiosk: m?.kiosk || null,
    at: m?.at ?? null,
    battery: b?.level ?? null,
    // "Not charging" at the top of its 55–60 window is on the charger; only Discharging is not.
    power: onOff(status === null ? null : status !== "Discharging"),
    charging: onOff(status === null ? null : status === "Charging"),
    battery_status: b?.status ?? null,
    battery_health: m?.battery?.health ?? null,
    battery_cycles: m?.battery?.cycles ?? null,
    charge_limit: b && b.limitStart !== null && b.limitEnd !== null ? `${b.limitStart}–${b.limitEnd}` : null,
    last_upgrade: s?.lastUpgrade ?? null,
    pending: fresh ? s?.pending ?? null : null,
    pending_security: fresh ? s?.pendingSecurity ?? null : null,
    reboot_needed: onOff(fresh && s ? s.rebootNeeded : null),
    last_recovery: s?.lastRecovery ?? null,
    recoveries_7d: fresh ? s?.recoveries7d ?? null : null,
    kernel: s?.kernel ?? null,
    chromium: s?.chromium ?? null,
  });
}

/**
 * The kiosk showing a profile: the newest of those bound to it. A named kiosk that names no
 * profile is the default profile's, as /admin's Device tab reads it; a nameless report from
 * before kiosks had names belongs to nobody here.
 */
export function kioskFor(machines: KioskNow[], profileId: string, defaultProfileId: string): KioskNow | null {
  const mine = machines.filter((m) => (m.profile ?? (m.kiosk ? defaultProfileId : null)) === profileId);
  return mine.length ? mine.reduce((a, b) => (Date.parse(b.at) > Date.parse(a.at) ? b : a)) : null;
}

export interface PlayedRecord { title: string; artist: string; cover: string | null; at: string }

/**
 * What a profile played: the last record whenever that was, and today's records, newest first,
 * each once (a record played three times today is one line, at its latest time). "Today" is
 * Oslo's day, so the list is empty again at midnight there. Read from the play log, the same
 * one the shelves and the parent's weekly digest are built from.
 *
 * `coverBase` is Music Assistant's address: the cover is the one address HA fetches itself.
 */
export function playedToday(
  db: DatabaseSync, profileId: string, now: number, coverBase: string | null,
): { last: PlayedRecord | null; today: PlayedRecord[]; count: number } {
  const record = (r: Record<string, unknown>): PlayedRecord => ({
    title: String(r.title ?? ""),
    artist: String(r.artist ?? ""),
    cover: coverBase && typeof r.cover_proxy_id === "string" && r.cover_proxy_id ? coverUrl(coverBase, r.cover_proxy_id, 512) : null,
    at: r.at as string,
  });
  const lastRow = db.prepare(
    `SELECT a.title, a.artist, a.cover_proxy_id, p.played_at AS at FROM play p JOIN album a ON a.uri = p.uri
      WHERE p.profile_id = ? ORDER BY p.played_at DESC, p.rowid DESC LIMIT 1`,
  ).get(profileId) as Record<string, unknown> | undefined;
  const since = new Date(dayStart(now)).toISOString();
  const rows = db.prepare(
    `SELECT a.title, a.artist, a.cover_proxy_id, x.at FROM (
        SELECT uri, MAX(played_at) AS at, MAX(rowid) AS seq FROM play
         WHERE profile_id = ? AND played_at >= ? GROUP BY uri) x
       JOIN album a ON a.uri = x.uri
      ORDER BY x.at DESC, x.seq DESC`,
  ).all(profileId, since) as Record<string, unknown>[];
  return { last: lastRow ? record(lastRow) : null, today: rows.slice(0, TODAY_MAX).map(record), count: rows.length };
}

export function playedState(p: ReturnType<typeof playedToday>): string {
  const l = p.last;
  const name = l ? [l.title, l.artist].filter(Boolean).join(" — ") : null;
  return JSON.stringify({
    last: name === null ? null : name.length > STATE_MAX ? `${name.slice(0, STATE_MAX - 1)}…` : name,
    title: l?.title ?? null,
    artist: l?.artist ?? null,
    cover: l?.cover ?? null,
    at: l?.at ?? null,
    count: p.count,
    today: p.today,
  });
}

/** The kiosk's four buttons: what a message on `platebunken/<id>/kiosk/set/<what>` asks for, or null. */
export function parseKioskCommand(topic: string, payload: string): { profileId: string; command: KioskCommand } | null {
  const m = /^platebunken\/([^/]+)\/kiosk\/set\/(wake|reload|restart|reboot)$/.exec(topic);
  return m && payload.trim() === "PRESS" ? { profileId: m[1], command: m[2] as KioskCommand } : null;
}

/** What a message on `platebunken/<id>/bedtime/set/<longer|now|normal>` asks for, or null. */
export function parseBedtimeCommand(topic: string, payload: string): { profileId: string; action: ExceptionPress } | null {
  const m = /^platebunken\/([^/]+)\/bedtime\/set\/(longer|now|normal)$/.exec(topic);
  return m && payload.trim() === "PRESS" ? { profileId: m[1], action: m[2] as ExceptionPress } : null;
}

/** How long before the alarm a reboot is refused: an order waits ten minutes at most, and the laptop needs some to start. */
export const REBOOT_BEFORE_ALARM_MS = 15 * 60_000;
/** Why the laptop must not be rebooted now, or null. The browser may always be restarted: the music is not in it. */
export function noReboot(a: { phase: string; nextRing: number | null }, playing: boolean, now: Date): string | null {
  if (["lyser", "ringer", "slumrer"].includes(a.phase)) return "vekkerklokka er i gang";
  if (a.nextRing !== null && a.nextRing - now.getTime() <= REBOOT_BEFORE_ALARM_MS) return "vekkerklokka ringer snart";
  if (playing) return "det spilles musikk";
  // Updates run from 03:30, and the laptop restarts itself at 04:30 when one needs it (ansible, role base).
  if (now.getHours() >= 3 && now.getHours() < 5) return "maskinen oppdaterer seg mellom 3 og 5";
  return null;
}

export interface SleepCommand { profileId: string; action: "start" | "cancel" }

/** What a message on `platebunken/<id>/sleep/set/<start|cancel>` asks for; a button sends PRESS. */
export function parseSleepCommand(topic: string, payload: string): SleepCommand | null {
  const m = /^platebunken\/([^/]+)\/sleep\/set\/(start|cancel)$/.exec(topic);
  if (!m || payload.trim() !== "PRESS") return null;
  return { profileId: m[1], action: m[2] as "start" | "cancel" };
}

/**
 * Places on Topplista and albums per playlist row that ride along as attributes: well under HA's 16 KB.
 * Each record carries its label, `kind` ("single" | "ep" | "lp" | "samling" | null, albumKind.ts).
 */
export const HA_CHART_MAX = 10;
export const HA_ROW_ALBUMS = 8;
/** Playlist rows in the attributes: the first eight, however many her shop has, so they stay near 10 KB. */
export const HA_PLAYLIST_ROWS = 8;
/** A title or a name in the attributes: 60 characters, so eight full rows stay near 10 KB. */
const short = (v: string, n = 60) => (v.length > n ? `${v.slice(0, n - 1)}…` : v);
const named = (title: string, artist: string) => {
  const n = [title, artist].filter(Boolean).join(" — ");
  return n.length > STATE_MAX ? `${n.slice(0, STATE_MAX - 1)}…` : n;
};

/** Topplista as her wall shows it: the first place's record, and every place. Empty: unknown. */
export function chartHaState(entries: readonly { place: number; album: { title: string; artist: string; kind?: string | null } }[]): string {
  const items = entries.slice(0, HA_CHART_MAX).map((e) => ({ place: e.place, title: short(e.album.title), artist: short(e.album.artist), kind: e.album.kind ?? null }));
  return JSON.stringify({ top: items.length ? named(items[0].title, items[0].artist) : null, items });
}

/**
 * The playlist rows her wall draws (a row with no albums is not drawn), their first albums, and
 * `empty`: the rows that draw nothing now (gone from Qobuz, emptied by whoever made them, or all
 * taken out by her filter), so an HA automation can tell the parent (0.9.43).
 */
export function playlistsHaState(rows: readonly { uri: string; name: string; items: readonly { title: string; artist: string; kind?: string | null }[] }[]): string {
  const drawn = rows.filter((r) => r.name && r.items.length);
  return JSON.stringify({
    count: drawn.length,
    empty: rows.filter((r) => !r.items.length).map((r) => short(r.name || r.uri)).slice(0, 20),
    rows: drawn.slice(0, HA_PLAYLIST_ROWS).map((r) => ({ name: short(r.name), uri: r.uri, albums: r.items.slice(0, HA_ROW_ALBUMS).map((a) => ({ title: short(a.title), artist: short(a.artist), kind: a.kind ?? null })) })),
  });
}

/** Cards that ride along as attributes, and the length of a name there: the worst case stays near 4 KB. */
export const HA_CARDS_MAX = 40;
const HA_NAME_MAX = 40;

/**
 * Samlekort as her binder shows it: how many cards, each card's number, artist, records owned
 * of its set and the set's size (LPs only; null while the set is not known), how many are full, and the
 * newest card. From the kept sets only: HA never makes Music Assistant be asked.
 */
export function cardsHaState(cards: readonly { nr: number; artist: string; at: string; have: number; total: number | null; full: boolean }[]): string {
  const newest = cards.reduce<(typeof cards)[number] | null>((a, b) => (!a || b.at > a.at || (b.at === a.at && b.nr > a.nr) ? b : a), null);
  return JSON.stringify({
    count: cards.length,
    full_sets: cards.filter((c) => c.full).length,
    newest: newest ? { artist: short(newest.artist, HA_NAME_MAX), at: newest.at } : null,
    cards: cards.slice(0, HA_CARDS_MAX).map((c) => ({ nr: c.nr, artist: short(c.artist, HA_NAME_MAX), owned: c.have, total: c.total, full: c.full })),
  });
}

/** The state while her list is empty: HA would show a null as "unknown", which reads as a fault. */
export const TOP10_EMPTY = "Ingen ennå";
/** "Min topp 10": her number 1 as Title — Artist ("Ingen ennå" when the list is empty), and every place. */
export function top10HaState(items: readonly { title: string; artist: string; kind?: string | null }[]): string {
  const list = items.slice(0, 10).map((a, i) => ({ place: i + 1, title: short(a.title), artist: short(a.artist), kind: a.kind ?? null }));
  return JSON.stringify({ top: list.length ? named(list[0].title, list[0].artist) : TOP10_EMPTY, items: list });
}
