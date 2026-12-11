/**
 * Home Assistant's lights, as the room light needs them (roomLight.ts, plan §10): calling
 * `light.turn_on` / `light.turn_off`, and knowing what the lights are doing now.
 *
 * Calls go over REST (`POST /api/services/light/<service>`), with the same HA_URL and
 * PLATEBUNKEN_HA_TOKEN as the weather and the voice. The state is live: one websocket,
 * `subscribe_entities` for exactly her lights, so a smart switch or the HA app is on her wall
 * within a second. Verified 2026-12-05 against HA 2026.11.3: a non-admin user may subscribe
 * and call light services. When the socket is down, a REST read per light stands in, kept a
 * few seconds.
 *
 * Nothing here throws. A light, an HA or a socket that will not answer is a log line, and the
 * wall shows what it last knew.
 */

export interface HaConfig { url: string; token: string }

export function haLightsConfig(env: Readonly<Record<string, string | undefined>>): HaConfig | null {
  const url = (env.HA_URL ?? "").trim().replace(/\/+$/, "");
  const token = (env.PLATEBUNKEN_HA_TOKEN ?? "").trim();
  return /^https?:\/\/[^/\s]+$/.test(url) && token ? { url, token } : null;
}

/** One light as HA describes it, reduced to what the room light uses. */
export interface LightState {
  id: string;
  on: boolean;
  /** false when HA says "unavailable" or "unknown". */
  available: boolean;
  /** 0–255, or null when off or a plain on/off light. */
  brightness: number | null;
  /** HA's supported_color_modes. */
  modes: string[];
  rgb: [number, number, number] | null;
  kelvin: number | null;
  /** The mode it is in now ("rgb", "xy", "color_temp", "brightness", ...), null when off. */
  colorMode: string | null;
}

const COLOUR_MODES = ["rgb", "rgbw", "rgbww", "hs", "xy"];
export const canColour = (l: Pick<LightState, "modes">): boolean => l.modes.some((m) => COLOUR_MODES.includes(m));
/** HA emulates a white temperature on colour lights, so either kind takes one. */
export const canWhite = (l: Pick<LightState, "modes">): boolean => l.modes.includes("color_temp") || canColour(l);
export const canDim = (l: Pick<LightState, "modes">): boolean => l.modes.some((m) => m !== "onoff");

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** HA's state and attributes (REST's `state`/`attributes`, the socket's `s`/`a`) to a LightState. */
export function lightFrom(id: string, state: unknown, attrs: unknown): LightState {
  const a = (attrs && typeof attrs === "object" ? attrs : {}) as Record<string, unknown>;
  const s = typeof state === "string" ? state : "unavailable";
  const rgb = Array.isArray(a.rgb_color) && a.rgb_color.length === 3 && a.rgb_color.every((x) => typeof x === "number")
    ? (a.rgb_color.map((x) => Math.round(x as number)) as [number, number, number]) : null;
  return {
    id,
    on: s === "on",
    available: s === "on" || s === "off",
    brightness: num(a.brightness),
    modes: Array.isArray(a.supported_color_modes) ? a.supported_color_modes.filter((m): m is string => typeof m === "string") : [],
    rgb,
    kelvin: num(a.color_temp_kelvin),
    colorMode: typeof a.color_mode === "string" ? a.color_mode : null,
  };
}

/** A light as `subscribe_entities` last described it. */
interface Compressed { s: string; a: Record<string, unknown> }

/**
 * One `subscribe_entities` event applied to what was known: `a` adds whole entities, `c`
 * changes them (`+` sets, `-` removes attributes), `r` removes. Pure, so it can be tested.
 */
export function applyEntityEvent(known: Map<string, Compressed>, ev: unknown): void {
  const e = (ev && typeof ev === "object" ? ev : {}) as Record<string, Record<string, unknown> | string[] | undefined>;
  for (const [id, v] of Object.entries((e.a ?? {}) as Record<string, Record<string, unknown>>)) {
    known.set(id, { s: String(v.s ?? "unavailable"), a: { ...(v.a as Record<string, unknown> ?? {}) } });
  }
  for (const [id, v] of Object.entries((e.c ?? {}) as Record<string, Record<string, unknown>>)) {
    const cur = known.get(id) ?? { s: "unavailable", a: {} };
    const plus = (v["+"] ?? {}) as Record<string, unknown>;
    const minus = (v["-"] ?? {}) as Record<string, unknown>;
    if (typeof plus.s === "string") cur.s = plus.s;
    if (plus.a && typeof plus.a === "object") Object.assign(cur.a, plus.a);
    if (Array.isArray(minus.a)) for (const k of minus.a) delete cur.a[k as string];
    known.set(id, cur);
  }
  if (Array.isArray(e.r)) for (const id of e.r) known.delete(id);
}

export interface HaLights {
  /** A light service (or, with `domain`, `scene.turn_on`) on these entities. True when HA accepted it. */
  call(service: "turn_on" | "turn_off", data: Record<string, unknown>, domain?: "light" | "scene"): Promise<boolean>;
  /** What these lights are doing now: live when the socket is up, else read over REST. */
  states(ids: readonly string[]): Promise<LightState[]>;
  /** Keep these lights live (the union of every wall's). Reconnects only when the set changed. */
  watch(ids: readonly string[]): void;
  /** Called when a watched light changed. */
  onChange(fn: (id: string) => void): void;
  /** Every light HA has, for /admin's picker. Null when HA will not answer. */
  all(): Promise<(LightState & { name: string })[] | null>;
  /** Every scene HA has, for /admin's mood editor. Null when HA will not answer. */
  scenes(): Promise<{ id: string; name: string }[] | null>;
  readonly live: boolean;
  close(): void;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
interface Socket {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((m: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: ((e: unknown) => void) | null;
}

export interface HaLightsDeps {
  fetch?: Fetch;
  socket?: (url: string) => Socket;
  log?: (line: string) => void;
}

const TIMEOUT_MS = 5000;
const REST_KEEP_MS = 3000;

/** No HA configured: every call is a quiet no. */
export const NO_HA_LIGHTS: HaLights = {
  call: async () => false, states: async () => [], watch() {}, onChange() {}, all: async () => null, scenes: async () => null, live: false, close() {},
};

export function createHaLights(cfg: HaConfig | null, deps: HaLightsDeps = {}): HaLights {
  if (!cfg) return NO_HA_LIGHTS;
  const log = deps.log ?? ((l: string) => console.log(`[light] ${l}`));
  const f: Fetch = deps.fetch ?? ((u, i) => fetch(u, { ...i, signal: AbortSignal.timeout(TIMEOUT_MS) }));
  const open = deps.socket ?? ((u: string) => new WebSocket(u) as unknown as Socket);
  const headers = { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" };

  const known = new Map<string, Compressed>();
  const restKept = new Map<string, { at: number; s: LightState }>();
  const listeners: ((id: string) => void)[] = [];
  let watched: string[] = [];
  let ws: Socket | null = null;
  let ready = false;
  let closed = false;
  let backoff = 2000;
  let msgId = 0;
  let quietFails = 0;

  function connect(): void {
    if (closed || !watched.length) return;
    const s = open(`${cfg!.url.replace(/^http/, "ws")}/api/websocket`);
    ws = s;
    s.onmessage = (m) => {
      let d: Record<string, unknown>;
      try { d = JSON.parse(String(m.data)); } catch { return; }
      if (d.type === "auth_required") s.send(JSON.stringify({ type: "auth", access_token: cfg!.token }));
      else if (d.type === "auth_invalid") { log("HA refused the token"); backoff = 60_000; s.close(); }
      else if (d.type === "auth_ok") {
        known.clear();
        s.send(JSON.stringify({ id: ++msgId, type: "subscribe_entities", entity_ids: watched }));
      } else if (d.type === "result" && d.success === false) {
        log(`subscribe refused: ${JSON.stringify(d.error ?? {})}`);
      } else if (d.type === "event") {
        if (!ready) { ready = true; backoff = 2000; quietFails = 0; log(`live: ${watched.length} light(s)`); }
        const ev = d.event as Record<string, unknown>;
        const touched = [...Object.keys((ev?.a ?? {}) as object), ...Object.keys((ev?.c ?? {}) as object)];
        applyEntityEvent(known, ev);
        for (const id of touched) for (const fn of listeners) { try { fn(id); } catch { /* a listener's fault is its own */ } }
      }
    };
    s.onerror = () => { /* onclose follows */ };
    s.onclose = () => {
      if (ws !== s) return; // replaced on purpose (watch())
      if (ready) log("socket closed; reconnecting");
      else if (++quietFails === 1) log("cannot reach HA's websocket; retrying");
      ready = false;
      ws = null;
      if (closed) return;
      setTimeout(connect, backoff).unref?.();
      backoff = Math.min(backoff * 2, 60_000);
    };
  }

  async function restState(id: string): Promise<LightState> {
    const kept = restKept.get(id);
    if (kept && Date.now() - kept.at < REST_KEEP_MS) return kept.s;
    try {
      const r = await f(`${cfg!.url}/api/states/${encodeURIComponent(id)}`, { headers });
      const j = r.ok ? ((await r.json()) as Record<string, unknown>) : null;
      const s = lightFrom(id, j?.state, j?.attributes);
      restKept.set(id, { at: Date.now(), s });
      return s;
    } catch {
      return lightFrom(id, "unavailable", {});
    }
  }

  return {
    async call(service, data, domain = "light") {
      try {
        const r = await f(`${cfg.url}/api/services/${domain}/${service}`, { method: "POST", headers, body: JSON.stringify(data) });
        if (!r.ok) log(`${domain}.${service}: HTTP ${r.status}`);
        restKept.clear();
        return r.ok;
      } catch (e) {
        log(`${domain}.${service}: ${(e as Error).message}`);
        return false;
      }
    },
    async states(ids) {
      return Promise.all(ids.map((id) => {
        const k = ready ? known.get(id) : undefined;
        return k ? lightFrom(id, k.s, k.a) : restState(id);
      }));
    },
    watch(ids) {
      const next = [...new Set(ids)].sort();
      if (next.join() === watched.join()) return;
      watched = next;
      const old = ws;
      ws = null;
      ready = false;
      old?.close();
      connect();
    },
    onChange(fn) { listeners.push(fn); },
    async all() {
      try {
        const r = await f(`${cfg.url}/api/states`, { headers });
        if (!r.ok) return null;
        const rows = (await r.json()) as { entity_id: string; state: string; attributes: Record<string, unknown> }[];
        return rows.filter((x) => typeof x.entity_id === "string" && x.entity_id.startsWith("light."))
          .map((x) => ({ ...lightFrom(x.entity_id, x.state, x.attributes), name: String(x.attributes?.friendly_name ?? x.entity_id) }))
          .sort((a, b) => a.name.localeCompare(b.name, "nb"));
      } catch {
        return null;
      }
    },
    async scenes() {
      try {
        const r = await f(`${cfg.url}/api/states`, { headers });
        if (!r.ok) return null;
        const rows = (await r.json()) as { entity_id: string; attributes: Record<string, unknown> }[];
        return rows.filter((x) => typeof x.entity_id === "string" && x.entity_id.startsWith("scene."))
          .map((x) => ({ id: x.entity_id, name: String(x.attributes?.friendly_name ?? x.entity_id) }))
          .sort((a, b) => a.name.localeCompare(b.name, "nb"));
      } catch {
        return null;
      }
    },
    get live() { return ready; },
    close() { closed = true; ws?.close(); },
  };
}
