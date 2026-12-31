/**
 * Platebunken in Home Assistant, over MQTT discovery (plan §6, ARCHITECTURE §12.8): the alarm
 * clock, and since 0.9.19 what a parent's dashboard wants to see beside it (haEntities.ts: the
 * room's volume ceiling, the sleep timer, the kiosk's health, the review queue, what was played).
 *
 * One HA device per profile, announced with device-based discovery
 * (`<prefix>/device/platebunken_<id>/config`, retained), holding:
 *
 *   switch  Vekkerklokke    on/off                         → set/enabled   ON | OFF
 *   time    Vekketid        the alarm time (HA 2026.5+)    → set/time      HH:MM[:SS]
 *   select  Dager           hverdager / alle dager / helg  → set/days      the option
 *   number  Ringelengde     1–30 minutes                   → set/minutes   a number
 *   button  Slumre, Stopp                                  → set/snooze|stop  PRESS
 *   sensor  Tilstand        av / venter / lyser / ringer / slumrer
 *   sensor  Neste vekking   a timestamp, unknown when off
 *   event   Vekking         ringing / snoozed / stopped, for HA automations (room lights)
 *
 * The phase sensor carries the wall's sunrise as attributes (`sunrise_start`, `sunrise_full`,
 * ISO times, null when no sunrise runs), so an HA automation can ramp her lamps in step with
 * the wall (plan §10: "a combo, HA manages it").
 *
 * A child with room lights (store/light.ts) also gets:
 *
 *   switch  Lysstyring      she may change her lights     → light/set/control  ON | OFF
 *   switch  Fest tillatt    the Fest tile may run         → light/set/fest     ON | OFF (a wall only)
 *   event   Lys             what she pressed (on, off, brighter, darker, mood, colour, white, plate, fest, lamp)
 *
 * Bedtime's exception for tonight and the kiosk's own buttons are in haEntities.ts. A press the broker
 * has kept (retained) is not a press: it would come again at every reconnect, a reboot too.
 *
 * One thing comes the other way: her school plan (`platebunken/<id>/school/plan`, store/skoleplan.ts). It is
 * a state and no press, so there the retained message is the one that counts.
 *
 * The state is one retained JSON message per profile (`platebunken/<id>/alarm/state`),
 * published when it changes. HA writes go through the same store and validation as /admin,
 * so HA can never set what /admin could not. The device's name is the profile's label from
 * the database: it never appears in git (no-personal-data rule).
 *
 * Everything is published retained and only when it changes (`sent`), discovery included, so a
 * profile added while the server runs, or one that becomes a wall, is announced at the next tick.
 *
 * HA is the control surface, never a dependency: the alarm rings whether or not the broker
 * or HA is up (§6). Off unless MQTT_HOST is set.
 */
import type { DatabaseSync } from "node:sqlite";
import { LIGHT_LEAD_MS, type AlarmDays, type AlarmPhase } from "../alarm/alarm.ts";
import { lightParent, setLightParent } from "../store/light.ts";
import type { RoomLight } from "./roomLight.ts";
import { RING_MINUTES, alarmParent, setAlarmParent, type AlarmParent } from "../alarm/store.ts";
import { reviewCounts } from "../store/crate.ts";
import { listProfiles, type Profile } from "../store/profiles.ts";
import type { AlarmRunner, AlarmView } from "./alarmRunner.ts";
import { ceilingFor } from "./ceiling.ts";
import { config } from "./config.ts";
import {
  DISK_TOPIC, REVIEW_TOPIC, cardsHaState, top10HaState, chartHaState, diskComponent, diskState, kioskFor, playlistsHaState, kioskState, noReboot, parseBedtimeCommand, parseKioskCommand, parseSleepCommand, playedState, playedToday, profileComponents,
  reviewComponent, reviewState, roomState, topics,
} from "./haEntities.ts";
import { clockOf, nightOf } from "../store/bedtime.ts";
import { pressTonight } from "./bedtime.ts";
import { diskNow, type DiskNow } from "./disk.ts";
import { homeFor } from "./home.ts";
import { commandState, queueCommand } from "./kioskCommands.ts";
import { machinesNow } from "./machine.ts";
import { load } from "./settings.ts";
import type { SleepRunner } from "./sleepRunner.ts";
import { chartFor, type ChartSource } from "./chart.ts";
import { playlistRowsFor, type PlaylistSource } from "./playlists.ts";
import { cardsFor, type CardSets } from "./cards.ts";
import { top10 } from "../store/top10.ts";
import { kindOf } from "./albumKind.ts";
import { policyFor } from "./gate.ts";
import { chartPlaylist } from "../store/chart.ts";
import { wallPlaylists } from "../store/playlists.ts";
import { crateAlphabetical, tracks as storedTracks } from "../store/crate.ts";
import { connectMqtt, topicMatches, type MqttClient } from "./mqtt.ts";
import { readSkoleplan, saveSkoleplan } from "../store/skoleplan.ts";
import { shelves as chosenShelves } from "../store/shelves.ts";
import { chooseRadio, parseRadioCommand, radioComponent, radioOptions, radioState, radioTopics, type RadioRoom, type Station } from "./haRadio.ts";
import type { ListenItem } from "./listenShelves.ts";
import { weekHaState, weekState } from "./weekly.ts";

export const STATUS_TOPIC = "platebunken/status";
const SCHOOL = "platebunken/+/school/plan";
const HA_STATUS = "homeassistant/status";

/** HA shows "alle dager"; the store says "alle". */
const DAYS_LABEL: Record<AlarmDays, string> = { hverdager: "hverdager", alle: "alle dager", helg: "helg" };
const PHASES: AlarmPhase[] = ["av", "venter", "lyser", "ringer", "slumrer"];
const EVENTS = ["ringing", "snoozed", "stopped"] as const;

/** Profile ids are opaque, but HA's discovery ids allow only [a-zA-Z0-9_-]. */
export const objectId = (profileId: string) => `platebunken_${profileId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
const base = (profileId: string) => `platebunken/${profileId}/alarm`;

export function discoveryTopic(prefix: string, profileId: string): string {
  return `${prefix}/device/${objectId(profileId)}/config`;
}

/** The sleep timer exists on a wall only (herRoutes.ts answers the other kiosk 403), so HA gets it there only. */
export const hasSleepTimer = (p: Pick<Profile, "gate" | "text" | "search">): boolean => homeFor(p) === "veggen";

/**
 * The device-based discovery payload for one profile (HA docs: `dev`, `o` and `cmps` are required).
 * `sleep`: this profile's kiosk has the sleep timer.
 */
export const LIGHT_EVENTS = ["on", "off", "brighter", "darker", "mood", "colour", "white", "plate", "fest", "lamp"] as const;
const lightBase = (profileId: string) => `platebunken/${profileId}/light`;

export function discoveryPayload(profile: { id: string; label: string }, version: string, opts: { sleep?: boolean; lists?: boolean; radio?: readonly string[] | null; light?: boolean | "room" } = {}): Record<string, unknown> {
  const id = objectId(profile.id);
  const b = base(profile.id);
  const state = `${b}/state`;
  const c = (key: string, platform: string, name: string, rest: Record<string, unknown>) =>
    [`${id}_${key}`, { p: platform, name, unique_id: `${id}_${key}`, ...rest }] as const;
  return {
    dev: { ids: [id], name: profile.label, mf: "Platebunken", mdl: "Vekkerklokke", sw: version },
    o: { name: "Platebunken", sw: version },
    availability_topic: STATUS_TOPIC,
    cmps: Object.fromEntries([
      c("enabled", "switch", "Vekkerklokke", { state_topic: state, value_template: "{{ value_json.enabled }}", command_topic: `${b}/set/enabled`, icon: "mdi:alarm" }),
      c("time", "time", "Vekketid", { state_topic: state, value_template: "{{ value_json.time }}", command_topic: `${b}/set/time` }),
      c("days", "select", "Dager", { state_topic: state, value_template: "{{ value_json.days }}", command_topic: `${b}/set/days`, options: Object.values(DAYS_LABEL), icon: "mdi:calendar-week" }),
      c("minutes", "number", "Ringelengde", {
        state_topic: state, value_template: "{{ value_json.minutes }}", command_topic: `${b}/set/minutes`,
        min: RING_MINUTES.min, max: RING_MINUTES.max, step: 1, mode: "box", unit_of_measurement: "min", entity_category: "config",
      }),
      c("snooze", "button", "Slumre", { command_topic: `${b}/set/snooze`, icon: "mdi:alarm-snooze" }),
      c("stop", "button", "Stopp", { command_topic: `${b}/set/stop`, icon: "mdi:alarm-off" }),
      c("phase", "sensor", "Tilstand", {
        state_topic: state, value_template: "{{ value_json.phase }}", device_class: "enum", options: PHASES,
        json_attributes_topic: state,
        json_attributes_template: "{{ {'sunrise_start': value_json.sunrise_start, 'sunrise_full': value_json.sunrise_full} | tojson }}",
      }),
      c("next", "sensor", "Neste vekking", { state_topic: state, value_template: "{{ value_json.next or None }}", device_class: "timestamp" }),
      c("event", "event", "Vekking", { state_topic: `${b}/event`, event_types: [...EVENTS] }),
      ...profileComponents(id, profile.id, { sleep: opts.sleep === true, lists: opts.lists === true }),
      ...(opts.radio ? [radioComponent(id, profile.id, opts.radio)] : []),
      ...(opts.light ? [
        c("light_control", "switch", "Lysstyring", {
          state_topic: `${lightBase(profile.id)}/state`, value_template: "{{ value_json.control }}",
          command_topic: `${lightBase(profile.id)}/set/control`, icon: "mdi:lightbulb-on-outline",
        }),
        ...(opts.light === "room" ? [] : [c("light_fest", "switch", "Fest tillatt", {
          state_topic: `${lightBase(profile.id)}/state`, value_template: "{{ value_json.fest }}",
          command_topic: `${lightBase(profile.id)}/set/fest`, icon: "mdi:party-popper",
        })]),
        c("light_event", "event", "Lys", { state_topic: `${lightBase(profile.id)}/event`, event_types: [...LIGHT_EVENTS] }),
      ] : []),
    ]),
  };
}

const HEALTH_ID = "platebunken_server";
const HEALTH_TOPIC = "platebunken/server/health";

/**
 * The server itself as an HA device. A problem sensor: ON when the silent check of Music
 * Assistant (maContract.ts) fails, with the reasons as attributes. It exists so that an MA
 * upgrade that breaks the walls says so in HA, before a child finds out (2026-12-02). And the
 * review queue's length (haEntities.ts): the queue is the household's, not a profile's.
 *
 * No `configuration_url`: the server is not told its own address as a browser sees it.
 */
export function healthDiscoveryPayload(version: string): Record<string, unknown> {
  const key = `${HEALTH_ID}_ma`;
  return {
    dev: { ids: [HEALTH_ID], name: "Platebunken", mf: "Platebunken", mdl: "Server", sw: version },
    o: { name: "Platebunken", sw: version },
    availability_topic: STATUS_TOPIC,
    cmps: {
      [key]: {
        p: "binary_sensor", name: "Musikk-sjekk", unique_id: key, device_class: "problem",
        state_topic: HEALTH_TOPIC, value_template: "{{ value_json.problem }}",
        json_attributes_topic: HEALTH_TOPIC, entity_category: "diagnostic",
      },
      ...Object.fromEntries([reviewComponent(HEALTH_ID), diskComponent(HEALTH_ID)]),
    },
  };
}

export function healthState(r: { ok: boolean; problems: string[]; maVersion: string | null }): string {
  return JSON.stringify({ problem: r.ok ? "OFF" : "ON", problems: r.problems, ma_version: r.maVersion });
}

/** The retained state message for one profile. */
export function statePayload(parent: AlarmParent, view: AlarmView): string {
  return JSON.stringify({
    enabled: parent.enabled ? "ON" : "OFF",
    time: `${parent.time}:00`,
    days: DAYS_LABEL[parent.days],
    minutes: parent.maxRingMinutes,
    phase: view.phase,
    next: view.nextRing === null ? null : new Date(view.nextRing).toISOString(),
    sunrise_start: view.lightFullAt === null ? null : new Date(view.lightFullAt - LIGHT_LEAD_MS).toISOString(),
    sunrise_full: view.lightFullAt === null ? null : new Date(view.lightFullAt).toISOString(),
  });
}

/** The retained state of a wall's light switches. */
export function lightStatePayload(p: { control: boolean; fest: boolean }): string {
  return JSON.stringify({ control: p.control ? "ON" : "OFF", fest: p.fest ? "ON" : "OFF" });
}

/** What a message on `platebunken/<id>/light/set/<control|fest>` asks for, or null. */
export function parseLightCommand(topic: string, payload: string): { profileId: string; patch: { control?: boolean; fest?: boolean } } | null {
  const m = /^platebunken\/([^/]+)\/light\/set\/(control|fest)$/.exec(topic);
  const v = payload.trim();
  if (!m || (v !== "ON" && v !== "OFF")) return null;
  return { profileId: m[1], patch: { [m[2]]: v === "ON" } };
}

export type Command =
  | { profileId: string; kind: "patch"; patch: Partial<AlarmParent> }
  | { profileId: string; kind: "press"; button: "snooze" | "stop" };

/** What a message on `platebunken/<id>/alarm/set/<what>` asks for, or null when it makes no sense. */
export function parseCommand(topic: string, payload: string): Command | null {
  const m = /^platebunken\/([^/]+)\/alarm\/set\/([a-z]+)$/.exec(topic);
  if (!m) return null;
  const [, profileId, what] = m;
  const v = payload.trim();
  switch (what) {
    case "enabled":
      return v === "ON" || v === "OFF" ? { profileId, kind: "patch", patch: { enabled: v === "ON" } } : null;
    case "time": {
      const t = /^(\d{2}:\d{2})(?::\d{2})?$/.exec(v);
      return t ? { profileId, kind: "patch", patch: { time: t[1] } } : null;
    }
    case "days": {
      const d = (Object.keys(DAYS_LABEL) as AlarmDays[]).find((k) => DAYS_LABEL[k] === v);
      return d ? { profileId, kind: "patch", patch: { days: d } } : null;
    }
    case "minutes": {
      const n = Number(v);
      return Number.isFinite(n) ? { profileId, kind: "patch", patch: { maxRingMinutes: Math.round(n) } } : null;
    }
    case "snooze":
    case "stop":
      return { profileId, kind: "press", button: what };
    default:
      return null;
  }
}

export interface MqttConfig { host: string; port: number; username: string; password: string; prefix: string }

/** What the bridge reads beyond the alarm. */
export interface HaHouse {
  sleep: SleepRunner;
  /** Music Assistant's address, for the cover HA fetches; null when MA is not configured. */
  coverBase: string | null;
  /**
   * The lists on her wall as the server keeps them (chart.ts, playlists.ts). Only ever peeked
   * at: HA never makes Music Assistant be asked. Absent: no Topplista or Spillelister entities.
   */
  walls?: { chart: ChartSource; playlists: PlaylistSource; cards?: Pick<CardSets, "peek"> };
  /**
   * Her radio shelf as a select (haRadio.ts). `stations` is the shelf as Music Assistant last
   * named it for exactly these uris, or null when it has not (it then asks MA in the background,
   * at most once a minute). Absent: no Radio entity.
   */
  radio?: { room: RadioRoom; stations(profileId: string, uris: readonly string[]): ListenItem[] | null };
  /** Her room light (roomLight.ts). Absent: no light entities. */
  light?: RoomLight;
  /** The disk the store is on; the tests give one that stands still. */
  disk?: () => DiskNow | null;
}

/** How often "Ukens musikk" is worked out again per profile. */
const WEEK_EVERY_MS = 60_000;

/** How often the wall's lists are judged again for HA: they change a few times a day. */
const LISTS_EVERY_MS = 60_000;

/**
 * Topplista and Spillelister for one wall, exactly as her page is shown them: the kept lists,
 * through her gate, judged now. Reads the store and memory only.
 */
export async function wallListStates(db: DatabaseSync, p: Profile, walls: NonNullable<HaHouse["walls"]>): Promise<{ chart: string; playlists: string; cards: string; top10: string }> {
  const policy = policyFor(p.gate, p.explicitFilter);
  const pinned = new Set(crateAlphabetical(db, p.id).map((a) => a.uri));
  const chart = await chartFor(db, p.id, policy, walls.chart.peek(chartPlaylist(db, p.id)), pinned);
  const uris = wallPlaylists(db, p.id);
  const rows = await playlistRowsFor(db, p.id, policy, uris, walls.playlists.peek(uris), pinned);
  // Samlekort from the kept sets only (`peek`): nothing is started for HA.
  const cards = cardsFor(db, p, walls.cards ?? { peek: () => undefined }).cards;
  const byUri = new Map(crateAlphabetical(db, p.id).map((a) => [a.uri, a]));
  const mine = top10(db, p.id).map((u) => byUri.get(u)).filter((a): a is NonNullable<typeof a> => !!a)
    .map((a) => ({ title: a.title, artist: a.artist, kind: kindOf(a.uri, undefined, storedTracks(db, a.uri).length, a.title) }));
  return { chart: chartHaState(chart), playlists: playlistsHaState(rows), cards: cardsHaState(cards), top10: top10HaState(mine) };
}

export interface HaBridge {
  /** Publish whatever changed; the server calls it after every alarm tick. */
  sync(): void;
  /** The latest Music Assistant check, for the server's problem sensor. */
  health(r: { ok: boolean; problems: string[]; maVersion: string | null }): void;
  close(): void;
}

export function startHaBridge(db: DatabaseSync, alarm: AlarmRunner, cfg: MqttConfig, version: string, house: HaHouse): HaBridge {
  /** What was last published, by topic. */
  const sent = new Map<string, string>();
  let lastHealth: string | null = null;
  const log = (l: string) => console.log(`[ha] ${l}`);
  const profiles = () => listProfiles(db);
  const healthConfig = `${cfg.prefix}/device/${HEALTH_ID}/config`;
  const listsAt = new Map<string, number>();
  const weekAt = new Map<string, number>();
  /** What became of the last press on a kiosk's button, by profile. */
  const orders = new Map<string, { text: string; at: string }>();
  /** Each wall's Radio options as last announced: a command is checked against exactly these. */
  const radios = new Map<string, Map<string, Station>>();

  /** Retained, and only when it is not what the broker already has from us. */
  function put(topic: string, payload: string): void {
    if (sent.get(topic) === payload) return;
    sent.set(topic, payload);
    mqtt.publish(topic, payload, true);
  }

  function announce(): void {
    sent.clear(); // everything goes again, discovery first, so HA has it right after a restart
    listsAt.clear();
    weekAt.clear();
    if (lastHealth) mqtt.publish(HEALTH_TOPIC, lastHealth, true);
    sync();
  }

  /** The rest of one profile's device (haEntities.ts). A fault here must not cost the alarm its state. */
  function syncHouse(p: Profile, now: number): void {
    const t = topics(p.id);
    const { bedtime, bedtimeTonight: tonight } = load(db, p.id);
    put(t.room, roomState(ceilingFor(db, p.id), house.sleep.view(p.id), house.sleep.endsAt(p.id), bedtime, nightOf(bedtime, new Date(now), tonight), tonight));
    put(t.kioskOrder, JSON.stringify(orders.get(p.id) ?? { text: null, at: null }));
    put(t.kiosk, kioskState(kioskFor(machinesNow(now), p.id, config.profile.id)));
    const played = playedToday(db, p.id, now, house.coverBase);
    put(t.played, playedState(played));
    // Only a real address: HA would try to fetch anything else.
    if (played.last?.cover) put(t.cover, played.last.cover);
    if (!(now - (weekAt.get(p.id) ?? -Infinity) < WEEK_EVERY_MS)) {
      weekAt.set(p.id, now);
      try { put(t.week, weekHaState(weekState(db, p, now, hasSleepTimer(p)))); } catch (e) { log(`${p.id} week: ${(e as Error).message}`); }
    }
    const radio = radios.get(p.id);
    if (radio && house.radio) {
      const player = house.radio.room.playerOf(p.id);
      put(radioTopics(p.id).state, radioState(radio, player ? house.radio.room.now(player) : null));
    }
    if (house.walls && hasSleepTimer(p) && !(now - (listsAt.get(p.id) ?? -Infinity) < LISTS_EVERY_MS)) {
      listsAt.set(p.id, now);
      void wallListStates(db, p, house.walls).then((s) => { if (!mqtt.connected) return; put(t.chart, s.chart); put(t.playlists, s.playlists); put(t.cards, s.cards); put(t.top10, s.top10); })
        .catch((e) => log(`${p.id} lists: ${(e as Error).message}`));
    }
  }

  /**
   * A wall's Radio options now (null: no select): her radio shelf as MA last named it. Kept,
   * so a command is checked against what HA was given. A shelf the parent changed is named
   * again in the background, and the device announced again with the new list when it is.
   */
  function radioFor(p: Profile): string[] | null {
    if (!house.radio || !hasSleepTimer(p)) return null;
    const uris = chosenShelves(db, p.id).radio;
    const named = uris.length ? house.radio.stations(p.id, uris) ?? [] : [];
    const { options, byOption } = radioOptions(named.filter((s) => s.kind === "radio"));
    radios.set(p.id, byOption);
    return options;
  }

  function sync(now = Date.now()): void {
    if (!mqtt.connected) return;
    const all = profiles();
    for (const p of all) {
      const radio = radioFor(p);
      const lit = !!house.light && lightParent(db, p.id).lights.length > 0;
      put(discoveryTopic(cfg.prefix, p.id), JSON.stringify(discoveryPayload(p, version, { sleep: hasSleepTimer(p), lists: hasSleepTimer(p) && !!house.walls, radio, light: lit && !hasSleepTimer(p) ? "room" : lit })));
      if (lit) put(`${lightBase(p.id)}/state`, lightStatePayload(lightParent(db, p.id)));
    }
    put(healthConfig, JSON.stringify(healthDiscoveryPayload(version)));
    for (const p of all) {
      put(`${base(p.id)}/state`, statePayload(alarmParent(db, p.id), alarm.view(p.id)));
      try { syncHouse(p, now); } catch (e) { log(`${p.id}: ${(e as Error).message}`); }
    }
    try { put(REVIEW_TOPIC, reviewState(reviewCounts(db))); } catch (e) { log(`review: ${(e as Error).message}`); }
    put(DISK_TOPIC, diskState((house.disk ?? diskNow)()));
  }

  async function command(topic: string, payload: string): Promise<void> {
    const c = parseCommand(topic, payload);
    if (!c || !profiles().some((p) => p.id === c.profileId)) return log(`ignored ${topic}`);
    if (c.kind === "press") await alarm.press(c.profileId, c.button);
    else setAlarmParent(db, c.profileId, c.patch);
    await alarm.tick(); // as /admin's PUT does: the machine sees the change at once
    sync();
  }

  /**
   * The moon, pressed from HA: the same two calls as her wall's own button
   * (herRoutes.ts, /api/speaker/sleep), and refused for the same profiles. `start` with
   * nothing on does nothing; it has no way to start a record.
   */
  async function sleepCommand(topic: string, payload: string): Promise<void> {
    const c = parseSleepCommand(topic, payload);
    const p = c ? profiles().find((x) => x.id === c.profileId) : undefined;
    if (!c || !p || !hasSleepTimer(p)) return log(`ignored ${topic}`);
    if (c.action === "start") await house.sleep.start(p.id);
    else await house.sleep.cancel(p.id);
    sync();
  }

  /**
   * A station chosen in HA: what tapping it on her wall does (haRadio.ts `chooseRadio`). Only an
   * option of the list HA was given, only on a wall.
   */
  async function radioCommand(topic: string, payload: string): Promise<void> {
    const c = parseRadioCommand(topic, payload);
    const p = c ? profiles().find((x) => x.id === c.profileId) : undefined;
    const list = p ? radios.get(p.id) : undefined;
    if (!c || !p || !house.radio || !hasSleepTimer(p) || !list || (c.option !== "Av" && !list.has(c.option))) return log(`ignored ${topic}`);
    const out = await chooseRadio(house.radio.room, p.id, list, c.option);
    log(`radio ${p.id}: ${out}`);
    sync();
  }

  /** Lenger i kveld, Sov nå, Vanlig leggetid: tonight only, the hours stand (store/bedtime.ts). The pages ask three times a minute. */
  function bedtimeCommand(topic: string, payload: string): void {
    const c = parseBedtimeCommand(topic, payload);
    if (!c || !profiles().some((p) => p.id === c.profileId)) return log(`ignored ${topic}`);
    log(`bedtime ${c.profileId}: ${c.action}${pressTonight(db, c.profileId, c.action) ? "" : ", nothing to change"}`);
    sync();
  }

  /** Whether the child's speaker plays now, from Music Assistant's last word. */
  const plays = (profileId: string): boolean => {
    const player = house.radio?.room.playerOf(profileId);
    return !!player && house.radio!.room.now(player)?.state === "playing";
  };
  const ORDER = { wake: "vekk skjermen", reload: "last siden på nytt", restart: "start nettleseren på nytt", reboot: "start maskinen på nytt" };
  /**
   * The kiosk's buttons, for the laptop that shows this child's page. Never over a command that already
   * waits: a restart the parent asked for in /admin must not become a reload. What became of it is told.
   */
  function kioskCommand(topic: string, payload: string): void {
    const c = parseKioskCommand(topic, payload);
    if (!c || !profiles().some((p) => p.id === c.profileId)) return log(`ignored ${topic}`);
    const name = kioskFor(machinesNow(), c.profileId, config.profile.id)?.kiosk, now = new Date();
    const no = !name ? "maskinen har ikke meldt seg" : commandState(name)?.state === "waiting" ? "en annen ordre venter"
      : c.command === "reboot" ? noReboot(alarm.view(c.profileId), plays(c.profileId), now) : null;
    if (name && !no) queueCommand(name, c.command);
    orders.set(c.profileId, { text: `${clockOf(now.getTime())} ${ORDER[c.command]}: ${no ? `ikke sendt, ${no}` : "sendt"}`, at: now.toISOString() });
    log(`${name ?? c.profileId}: ${c.command}${no ? `, not queued: ${no}` : ""}`);
    sync();
  }

  /** Lysstyring or Fest tillatt from HA: the same store /admin writes. */
  function lightCommand(topic: string, payload: string): void {
    const c = parseLightCommand(topic, payload);
    if (!c || !house.light || !profiles().some((p) => p.id === c.profileId) || !lightParent(db, c.profileId).lights.length) return log(`ignored ${topic}`);
    setLightParent(db, c.profileId, c.patch);
    house.light.refresh();
    void house.light.tick();
    sync();
  }

  /** Her school plan, for a profile with a wall. Empty: it is taken away. Never logged: it says where a child is. */
  function schoolPlan(topic: string, payload: string): void {
    const p = profiles().find((x) => x.id === topic.split("/")[1]);
    if (!p || p.gate !== "open-with-review") return log(`ignored ${topic}`);
    const plan = payload.trim() ? readSkoleplan(payload) : null;
    if (payload.trim() && !plan) return log(`${topic}: not a plan we can read, the one we have stands`);
    saveSkoleplan(db, p.id, plan);
    log(`${topic}: ${plan ? `${plan.days.length} days` : "taken away"}`);
  }

  const mqtt: MqttClient = connectMqtt({
    host: cfg.host, port: cfg.port, username: cfg.username || undefined, password: cfg.password || undefined,
    clientId: "platebunken-server", statusTopic: STATUS_TOPIC,
    subscriptions: ["platebunken/+/alarm/set/+", "platebunken/+/sleep/set/+", "platebunken/+/radio/set", "platebunken/+/light/set/+", "platebunken/+/kiosk/set/+", "platebunken/+/bedtime/set/+", SCHOOL, HA_STATUS],
    onConnect: announce,
    onMessage(topic, payload, retained) {
      // HA's birth message: it restarted and wants the devices again. A random pause, as its docs ask.
      if (topic === HA_STATUS) {
        if (payload === "online") setTimeout(announce, Math.random() * 5_000).unref();
        return;
      }
      if (topicMatches(SCHOOL, topic)) { try { schoolPlan(topic, payload); } catch (e) { log(`${topic}: ${(e as Error).message}`); } return; }
      if (retained) return log(`ignored ${topic}: kept by the broker, nobody pressed it now`);
      if (topicMatches("platebunken/+/alarm/set/+", topic)) void command(topic, payload).catch((e) => log(`${topic}: ${(e as Error).message}`));
      else if (topicMatches("platebunken/+/sleep/set/+", topic)) void sleepCommand(topic, payload).catch((e) => log(`${topic}: ${(e as Error).message}`));
      else if (topicMatches("platebunken/+/radio/set", topic)) void radioCommand(topic, payload).catch((e) => log(`${topic}: ${(e as Error).message}`));
      else if (topicMatches("platebunken/+/kiosk/set/+", topic)) kioskCommand(topic, payload);
      else if (topicMatches("platebunken/+/bedtime/set/+", topic)) bedtimeCommand(topic, payload);
      else if (topicMatches("platebunken/+/light/set/+", topic)) { try { lightCommand(topic, payload); } catch (e) { log(`${topic}: ${(e as Error).message}`); } }
    },
  });

  house.light?.onEvent((pid, name) => mqtt.publish(`${lightBase(pid)}/event`, JSON.stringify({ event_type: name }), false));

  alarm.onEvent((pid, name) => {
    mqtt.publish(`${base(pid)}/event`, JSON.stringify({ event_type: name }), false);
    sync();
  });

  return {
    sync: () => sync(),
    health(r) {
      lastHealth = healthState(r);
      mqtt.publish(HEALTH_TOPIC, lastHealth, true);
    },
    close: () => mqtt.close(),
  };
}
