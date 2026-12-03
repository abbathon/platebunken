/**
 * The alarm clock in Home Assistant, over MQTT discovery (plan §6, ARCHITECTURE §12.8).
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
 * The state is one retained JSON message per profile (`platebunken/<id>/alarm/state`),
 * published when it changes. HA writes go through the same store and validation as /admin,
 * so HA can never set what /admin could not. The device's name is the profile's label from
 * the database: it never appears in git (no-personal-data rule).
 *
 * HA is the control surface, never a dependency: the alarm rings whether or not the broker
 * or HA is up (§6). Off unless MQTT_HOST is set.
 */
import type { DatabaseSync } from "node:sqlite";
import type { AlarmDays, AlarmPhase } from "../alarm/alarm.ts";
import { RING_MINUTES, alarmParent, setAlarmParent, type AlarmParent } from "../alarm/store.ts";
import { listProfiles } from "../store/profiles.ts";
import type { AlarmRunner, AlarmView } from "./alarmRunner.ts";
import { connectMqtt, topicMatches, type MqttClient } from "./mqtt.ts";

export const STATUS_TOPIC = "platebunken/status";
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

/** The device-based discovery payload for one profile (HA docs: `dev`, `o` and `cmps` are required). */
export function discoveryPayload(profile: { id: string; label: string }, version: string): Record<string, unknown> {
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
      c("phase", "sensor", "Tilstand", { state_topic: state, value_template: "{{ value_json.phase }}", device_class: "enum", options: PHASES }),
      c("next", "sensor", "Neste vekking", { state_topic: state, value_template: "{{ value_json.next or None }}", device_class: "timestamp" }),
      c("event", "event", "Vekking", { state_topic: `${b}/event`, event_types: [...EVENTS] }),
    ]),
  };
}

const HEALTH_ID = "platebunken_server";
const HEALTH_TOPIC = "platebunken/server/health";

/**
 * The server itself as an HA device with one problem sensor: ON when the silent check of
 * Music Assistant (maContract.ts) fails, with the reasons as attributes. It exists so that an
 * MA upgrade that breaks the walls says so in HA, before a child finds out (2026-12-02).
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
  });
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

export interface HaBridge {
  /** Publish whatever changed; the server calls it after every alarm tick. */
  sync(): void;
  /** The latest Music Assistant check, for the server's problem sensor. */
  health(r: { ok: boolean; problems: string[]; maVersion: string | null }): void;
  close(): void;
}

export function startHaBridge(db: DatabaseSync, alarm: AlarmRunner, cfg: MqttConfig, version: string): HaBridge {
  const sent = new Map<string, string>();
  let lastHealth: string | null = null;
  const log = (l: string) => console.log(`[ha] ${l}`);
  const profiles = () => listProfiles(db);

  function announce(): void {
    for (const p of profiles()) mqtt.publish(discoveryTopic(cfg.prefix, p.id), JSON.stringify(discoveryPayload(p, version)), true);
    mqtt.publish(`${cfg.prefix}/device/${HEALTH_ID}/config`, JSON.stringify(healthDiscoveryPayload(version)), true);
    if (lastHealth) mqtt.publish(HEALTH_TOPIC, lastHealth, true);
    sent.clear(); // the state goes again too, so HA has it right after a restart
    sync();
  }

  function sync(): void {
    if (!mqtt.connected) return;
    for (const p of profiles()) {
      const s = statePayload(alarmParent(db, p.id), alarm.view(p.id));
      if (sent.get(p.id) === s) continue;
      sent.set(p.id, s);
      mqtt.publish(`${base(p.id)}/state`, s, true);
    }
  }

  async function command(topic: string, payload: string): Promise<void> {
    const c = parseCommand(topic, payload);
    if (!c || !profiles().some((p) => p.id === c.profileId)) return log(`ignored ${topic}`);
    if (c.kind === "press") await alarm.press(c.profileId, c.button);
    else setAlarmParent(db, c.profileId, c.patch);
    await alarm.tick(); // as /admin's PUT does: the machine sees the change at once
    sync();
  }

  const mqtt: MqttClient = connectMqtt({
    host: cfg.host, port: cfg.port, username: cfg.username || undefined, password: cfg.password || undefined,
    clientId: "platebunken-server", statusTopic: STATUS_TOPIC,
    subscriptions: ["platebunken/+/alarm/set/+", HA_STATUS],
    onConnect: announce,
    onMessage(topic, payload) {
      // HA's birth message: it restarted and wants the devices again. A random pause, as its docs ask.
      if (topic === HA_STATUS) {
        if (payload === "online") setTimeout(announce, Math.random() * 5_000).unref();
        return;
      }
      if (topicMatches("platebunken/+/alarm/set/+", topic)) void command(topic, payload).catch((e) => log(`${topic}: ${(e as Error).message}`));
    },
  });

  alarm.onEvent((pid, name) => {
    mqtt.publish(`${base(pid)}/event`, JSON.stringify({ event_type: name }), false);
    sync();
  });

  return {
    sync,
    health(r) {
      lastHealth = healthState(r);
      mqtt.publish(HEALTH_TOPIC, lastHealth, true);
    },
    close: () => mqtt.close(),
  };
}
