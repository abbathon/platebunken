/**
 * Her room light (plan §10): her own lights, controlled from her wall.
 *
 *   on / off            all her lights
 *   brighter / darker   one step on LEVELS, two big buttons (never a slider)
 *   mood                one of the parent's moods (store/light.ts): a level and a colour or a white,
 *                       or an HA scene (scene.turn_on)
 *   colour / white      a colour for the lights that take one, a white for those that take one
 *   plate               "Plate": the colour lights follow the playing record's cover; the page
 *                       sends the cover's colour (it already samples it) each time it changes
 *   fest                "Fest": a slow colour drift while music plays, within the caps below
 *   lamp                one of them, pressed in the drawing of the room (rooms.ts)
 *
 * His room (kiosk-1, 2026-12-28) is the drawing alone: on, off and one lamp at a time (CRATE_ACTIONS).
 *
 * Every command goes to the lights one by one through HA (haLights.ts), never to a Hue or HA
 * group, and each light only gets what it can show: colour to the strips, brightness to all.
 *
 * The parent's two switches hold everywhere: Lysstyring off and nothing she presses changes a
 * light (the wall still shows them); Fest tillatt off and Fest stops and will not start.
 *
 * Fest's caps, from research/09 (WCAG 2.3.1; a room light fills the whole field of view):
 * one change per FEST_STEP_MS at most, slow transitions, no flash or device effects (the
 * strips' own effects can strobe), no saturated red, brightness at most FEST_MAX_PCT. It stops
 * when the music stops, and her lights go back to how they were before it began.
 */
import type { DatabaseSync } from "node:sqlite";
import { isLampKey, lightParent, type LightMood, type LightParent, type Rgb } from "../store/light.ts";
import { listProfiles } from "../store/profiles.ts";
import { canColour, canDim, canWhite, type HaLights, type LightState } from "./haLights.ts";
import { NO_ROOMS, type Rooms } from "./rooms.ts";

/** Her brightness steps, in percent. The bottom one is a night light, not off. */
export const LEVELS = [5, 15, 30, 50, 75, 100] as const;
export const FEST_STEP_MS = 4000;
export const FEST_TRANSITION_S = 3;
export const FEST_MAX_PCT = 50;
/** Fest ends this long after the music stopped: a gap between tracks is not an end. */
export const FEST_QUIET_MS = 15_000;

/** No pure red, and nothing that alternates with it: oranges, pinks, violets, blues, greens. */
export const FEST_COLOURS: readonly Rgb[] = [
  [255, 140, 40], [255, 70, 170], [150, 80, 255], [40, 150, 255], [40, 220, 170], [255, 210, 60],
];

/** WCAG's saturated red: R / (R + G + B) ≥ 0.8. Fest never sends one. */
export const isSaturatedRed = ([r, g, b]: Rgb): boolean => r + g + b > 0 && r / (r + g + b) >= 0.8;

export type LightAction =
  | { do: "on" } | { do: "off" } | { do: "brighter" } | { do: "darker" }
  | { do: "mood"; i: number }
  | { do: "colour"; rgb: Rgb }
  | { do: "white"; kelvin: number }
  | { do: "plate"; rgb: Rgb | null; follow: boolean }
  | { do: "fest" }
  | { do: "lamp"; k: string; on: boolean };

/** What his crate has: the drawing and its one button. The rest needs a wall, and words. */
export const CRATE_ACTIONS: ReadonlySet<LightAction["do"]> = new Set(["on", "off", "lamp"]);

export type LightMode = "plate" | "fest" | null;

export interface Call { service: "turn_on" | "turn_off"; data: Record<string, unknown>; domain?: "scene" }

/** The level her lights are at now: the brightest lit one, as a percentage. 0 when all are off. */
export function levelNow(lights: readonly LightState[]): number {
  let max = 0;
  for (const l of lights) if (l.on) max = Math.max(max, l.brightness === null ? 100 : Math.round((l.brightness / 255) * 100));
  return max;
}

/** One step up or down LEVELS from `pct`. Up from off is the night light; down never turns off. */
export function stepLevel(pct: number, dir: 1 | -1): number {
  if (dir === 1) return LEVELS.find((l) => l > pct) ?? LEVELS[LEVELS.length - 1];
  return [...LEVELS].reverse().find((l) => l < pct) ?? LEVELS[0];
}

const ids = (ls: readonly LightState[]) => ls.map((l) => l.id);
const on = (entity: string[], data: Record<string, unknown> = {}): Call[] =>
  entity.length ? [{ service: "turn_on", data: { entity_id: entity, ...data } }] : [];

/**
 * The HA calls for one of her presses, given her lights as they are now. Pure. `mood` is the
 * mood asked for (already looked up); an unknown index never reaches here.
 */
export function callsFor(a: LightAction, lights: readonly LightState[], mood: LightMood | null = null): Call[] {
  const usable = lights.filter((l) => l.available);
  const colour = usable.filter(canColour);
  const white = usable.filter(canWhite);
  const dim = usable.filter(canDim);
  const plain = usable.filter((l) => !canDim(l));
  const lit = usable.filter((l) => l.on);
  switch (a.do) {
    case "on": return on(ids(usable), { transition: 1 });
    case "off": return usable.length ? [{ service: "turn_off", data: { entity_id: ids(usable), transition: 1 } }] : [];
    case "brighter":
    case "darker": {
      const pct = stepLevel(levelNow(usable), a.do === "brighter" ? 1 : -1);
      // The lit ones change; with all off, "brighter" lights them all at the night light.
      const target = lit.length ? lit : a.do === "brighter" ? usable : [];
      return [
        ...on(ids(target.filter(canDim)), { brightness_pct: pct, transition: 0.4 }),
        ...on(ids(target.filter((l) => !canDim(l)))),
      ];
    }
    case "mood": {
      if (!mood) return [];
      if (mood.scene) return [{ domain: "scene", service: "turn_on", data: { entity_id: mood.scene } }];
      const shade = mood.rgb ? { rgb_color: [...mood.rgb] } : { color_temp_kelvin: mood.kelvin };
      const shaded = mood.rgb ? colour : white;
      const rest = dim.filter((l) => !shaded.includes(l));
      return [
        ...on(ids(shaded), { ...shade, brightness_pct: mood.level, transition: 1 }),
        ...on(ids(rest), { brightness_pct: mood.level, transition: 1 }),
        ...on(ids(plain)),
      ];
    }
    case "colour":
    case "plate": {
      if (!a.rgb) return [];
      // A colour keeps her level; from dark it comes up at a middle one.
      const pct = levelNow(usable) || 50;
      return on(ids(colour), { rgb_color: [...a.rgb], brightness_pct: pct, transition: a.do === "plate" ? 3 : 1 });
    }
    case "white": {
      const pct = levelNow(usable) || 50;
      return on(ids(white), { color_temp_kelvin: a.kelvin, brightness_pct: pct, transition: 1 });
    }
    // `act` hands over that one lamp's light alone.
    case "lamp": return a.on ? on(ids(usable), { transition: 0.5 }) : usable.length ? [{ service: "turn_off", data: { entity_id: ids(usable), transition: 0.5 } }] : [];
    case "fest": return [];
  }
}

/**
 * Fest's step `n`: one colour per colour light, each a little further round the wheel than
 * the one before, so the room is never one flat colour. At her own level when the room was
 * lit (a dim evening stays dim), never above FEST_MAX_PCT.
 */
export function festCalls(n: number, lights: readonly LightState[], pct: number = FEST_MAX_PCT): Call[] {
  const level = Math.max(LEVELS[0], Math.min(FEST_MAX_PCT, Math.round(pct)));
  const colour = lights.filter((l) => l.available && canColour(l));
  return colour.map((l, i) => {
    const rgb = FEST_COLOURS[(n + i * 2) % FEST_COLOURS.length];
    return { service: "turn_on" as const, data: { entity_id: [l.id], rgb_color: [...rgb], brightness_pct: level, transition: FEST_TRANSITION_S } };
  });
}

/** The calls that put lights back to how `before` described them. */
export function restoreCalls(before: readonly LightState[]): Call[] {
  const out: Call[] = [];
  const off = before.filter((l) => l.available && !l.on).map((l) => l.id);
  if (off.length) out.push({ service: "turn_off", data: { entity_id: off, transition: 2 } });
  for (const l of before) {
    if (!l.available || !l.on) continue;
    const data: Record<string, unknown> = { entity_id: [l.id], transition: 2 };
    if (l.brightness !== null) data.brightness = l.brightness;
    if (l.colorMode === "color_temp" && l.kelvin !== null) data.color_temp_kelvin = l.kelvin;
    else if (l.rgb && l.colorMode && l.colorMode !== "brightness" && l.colorMode !== "onoff") data.rgb_color = [...l.rgb];
    out.push({ service: "turn_on", data });
  }
  return out;
}

/** A white as a colour the page can draw on a tile. Rough, and only for the swatch. */
export function kelvinRgb(k: number): Rgb {
  const t = Math.max(0, Math.min(1, (k - 2000) / 4500));
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
  return [255, mix(150, 245), mix(60, 240)];
}

/** A scene's tile when the parent gave it no colour. */
const SCENE_SWATCH: Rgb = [170, 140, 255];
const css = (c: Rgb) => `rgb(${c[0]} ${c[1]} ${c[2]})`;

/** One lamp of the drawing, as its light is now. */
export interface LampView {
  k: string;
  on: boolean;
  /** 0–100; 0 when off. */
  level: number;
  /** Its colour when it is on and says one. Without: the drawing's own. */
  colour: string | null;
  /** Can it be reached? */
  ok: boolean;
}

/** HA's rgb for a warm white is far more orange than the eye sees it: almost half way to white. */
const seen = (l: LightState): Rgb | null =>
  !l.on || !l.rgb ? null : l.colorMode === "color_temp" ? (l.rgb.map((v) => Math.round(v + (255 - v) * 0.45)) as unknown as Rgb) : l.rgb;

export const lampView = (k: string, l: LightState): LampView => {
  const c = l.available ? seen(l) : null;
  return { k, on: l.available && l.on, level: l.available ? levelNow([l]) : 0, colour: c && css(c), ok: l.available };
};

/** What her wall is told. No entity ids: the page never needs them. */
export interface LightView {
  /** How many lights are hers; 0 = no light sheet on this wall. */
  lights: number;
  /** Can any of them be reached now? */
  reachable: boolean;
  on: boolean;
  /** 0–100; 0 when off. */
  level: number;
  /** The colour they show now (the first lit colour light), for the chip. */
  colour: string | null;
  /** Can any of them show a colour? Without one, the colour row is not drawn. */
  colourable: boolean;
  mode: LightMode;
  moods: { label: string; swatch: string }[];
  /** Lysstyring: may she change them? */
  control: boolean;
  /** Fest tillatt. */
  fest: boolean;
  levels: readonly number[];
  /** The drawing of the room (GET /api/room?v=), when the parent has turned it on and there is one. */
  room: { v: string; lamps: LampView[] } | null;
}

export function viewFrom(parent: Pick<LightParent, "lights" | "moods" | "control" | "fest">, states: readonly LightState[], mode: LightMode): LightView {
  const usable = states.filter((l) => l.available);
  const lit = usable.find((l) => l.on && canColour(l) && l.rgb);
  return {
    lights: parent.lights.length,
    reachable: usable.length > 0,
    on: usable.some((l) => l.on),
    level: levelNow(usable),
    colour: lit?.rgb ? css(lit.rgb) : null,
    colourable: states.some(canColour),
    mode,
    moods: parent.moods.map((m) => ({ label: m.label, swatch: css(m.rgb ?? (m.scene ? SCENE_SWATCH : kelvinRgb(m.kelvin ?? 3000))) })),
    control: parent.control,
    fest: parent.fest,
    levels: LEVELS,
    room: null,
  };
}

/** A wire body to an action, or null. Colours are whole bytes; whites are kelvin in range. */
export function parseAction(p: Record<string, unknown>): LightAction | null {
  const rgb = Array.isArray(p.rgb) && p.rgb.length === 3 && p.rgb.every((x) => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 255)
    ? ([...p.rgb] as unknown as Rgb) : null;
  switch (p.do) {
    case "on": case "off": case "brighter": case "darker": case "fest": return { do: p.do };
    case "mood": return Number.isInteger(p.i) && (p.i as number) >= 0 ? { do: "mood", i: p.i as number } : null;
    case "colour": return rgb ? { do: "colour", rgb } : null;
    case "white": return Number.isInteger(p.kelvin) && (p.kelvin as number) >= 2000 && (p.kelvin as number) <= 6500 ? { do: "white", kelvin: p.kelvin as number } : null;
    case "plate": return { do: "plate", rgb, follow: p.follow === true };
    case "lamp": return isLampKey(p.k) && typeof p.on === "boolean" ? { do: "lamp", k: p.k, on: p.on } : null;
    default: return null;
  }
}

export type LightEvent = LightAction["do"];

export interface RoomLight {
  view(profileId: string): Promise<LightView>;
  /** One of her presses. `refused`: Lysstyring is off, Fest is not allowed, or there is no light. */
  act(profileId: string, a: LightAction): Promise<{ ok: boolean; refused?: string; view: LightView }>;
  /** Fest's clock; the server calls it every second or so. */
  tick(now?: number): Promise<void>;
  /** Every light HA has, for /admin's picker (ids shown to the parent only). Null when HA will not answer. */
  all(): Promise<{ id: string; name: string; modes: string[]; available: boolean }[] | null>;
  /** Every HA scene, for /admin's mood editor. Null when HA will not answer. */
  scenes(): Promise<{ id: string; name: string }[] | null>;
  /** Watch the lights every wall has now; call after the parent changed them. */
  refresh(): void;
  /** Called after each of her presses that changed something (the MQTT bridge's `Lys` event). */
  onEvent(fn: (profileId: string, name: LightEvent) => void): void;
  /** Called when one of a wall's lights changed (from anywhere): HA's state may be published again. */
  onChange(fn: (profileId: string) => void): void;
}

export interface RoomLightDeps {
  /** Is something playing on this profile's speaker now? Fest runs only while it is. */
  playing(profileId: string): boolean;
  /** The drawings (rooms.ts). Without: none. */
  rooms?: Rooms;
  log?: (line: string) => void;
}

interface Fest { since: number; n: number; lastStep: number; quietSince: number | null; before: LightState[] }

export function createRoomLight(db: DatabaseSync, ha: HaLights, deps: RoomLightDeps): RoomLight {
  const log = deps.log ?? ((l: string) => console.log(`[light] ${l}`)), rooms = deps.rooms ?? NO_ROOMS;
  const modes = new Map<string, LightMode>();
  const fests = new Map<string, Fest>();
  const events: ((pid: string, n: LightEvent) => void)[] = [];
  const changes: ((pid: string) => void)[] = [];
  /** A wall's lights, by entity, so a change from HA reaches the right profile. */
  let owners = new Map<string, string[]>();

  const parentOf = (pid: string) => lightParent(db, pid);
  async function send(calls: Call[]): Promise<boolean> {
    let ok = true;
    for (const c of calls) ok = (await (c.domain ? ha.call(c.service, c.data, c.domain) : ha.call(c.service, c.data))) && ok;
    return ok;
  }

  async function view(pid: string): Promise<LightView> {
    const p = parentOf(pid);
    const states = p.lights.length ? await ha.states(p.lights) : [];
    // Only with a lamp in it that is one of the lights: a room where nothing can be pressed is not shown.
    const drawing = p.room && p.lights.length ? rooms.of(pid) : null;
    const lamps = (drawing?.lamps ?? []).flatMap(({ k }) => { const l = states.find((s) => s.id === p.lamps[k]); return l ? [lampView(k, l)] : []; });
    return { ...viewFrom(p, states, modes.get(pid) ?? null), room: drawing && lamps.length ? { v: drawing.v, lamps } : null };
  }

  async function stopFest(pid: string, restore: boolean): Promise<void> {
    const f = fests.get(pid);
    fests.delete(pid);
    if (modes.get(pid) === "fest") modes.set(pid, null);
    if (f && restore) await send(restoreCalls(f.before));
  }

  function refresh(): void {
    const next = new Map<string, string[]>();
    for (const p of listProfiles(db)) for (const id of parentOf(p.id).lights) next.set(id, [...(next.get(id) ?? []), p.id]);
    owners = next;
    ha.watch([...next.keys()]);
  }

  ha.onChange((id) => {
    for (const pid of owners.get(id) ?? []) for (const fn of changes) { try { fn(pid); } catch { /* its own */ } }
  });
  refresh();

  return {
    view,
    async act(pid, a) {
      const p = parentOf(pid);
      const quiet = async (refused: string) => ({ ok: false, refused, view: await view(pid) });
      if (!p.lights.length) return quiet("no light");
      if (!p.control) return quiet("Lysstyring is off");
      if (a.do === "fest" && !p.fest) return quiet("Fest is not allowed");
      // A cover's colour arriving after she chose something else is not hers any more.
      if (a.do === "plate" && a.follow && modes.get(pid) !== "plate") return quiet("not following the record");
      const one = a.do === "lamp" ? p.lamps[a.k] : null;
      if (a.do === "lamp" && !(one && p.room)) return quiet("no such lamp");
      const states = await ha.states(one ? [one] : p.lights);

      if (a.do === "fest") {
        if (modes.get(pid) === "fest") { await stopFest(pid, true); }
        else {
          fests.set(pid, { since: Date.now(), n: 0, lastStep: -Infinity, quietSince: null, before: states });
          modes.set(pid, "fest");
        }
      } else {
        // Anything else she presses ends Fest where it is (no restore: she just chose the light)
        // and ends Plate, unless it is Plate itself.
        if (modes.get(pid) === "fest") await stopFest(pid, false);
        const mood = a.do === "mood" ? p.moods[a.i] ?? null : null;
        if (a.do === "mood" && !mood) return quiet("no such mood");
        modes.set(pid, a.do === "plate" ? "plate" : null);
        await send(callsFor(a, states, mood));
      }
      if (!(a.do === "plate" && a.follow)) {
        log(`${pid}: ${a.do}${a.do === "lamp" ? ` ${a.k} ${a.on ? "on" : "off"}` : ""}`);
        for (const fn of events) { try { fn(pid, a.do); } catch { /* its own */ } }
      }
      return { ok: true, view: await view(pid) };
    },
    async tick(now = Date.now()) {
      for (const [pid, f] of fests) {
        const p = parentOf(pid);
        if (!p.fest || !p.control || !p.lights.length) { await stopFest(pid, true); continue; }
        if (!deps.playing(pid)) {
          f.quietSince ??= now;
          if (now - f.quietSince >= FEST_QUIET_MS) { log(`${pid}: the music stopped; Fest ends`); await stopFest(pid, true); }
          continue;
        }
        f.quietSince = null;
        if (now - f.lastStep < FEST_STEP_MS) continue;
        f.lastStep = now;
        await send(festCalls(f.n++, await ha.states(p.lights), levelNow(f.before) || FEST_MAX_PCT));
      }
    },
    refresh,
    async all() {
      const list = await ha.all();
      return list?.map((l) => ({ id: l.id, name: l.name, modes: l.modes, available: l.available })) ?? null;
    },
    scenes: () => ha.scenes(),
    onEvent(fn) { events.push(fn); },
    onChange(fn) { changes.push(fn); },
  };
}
