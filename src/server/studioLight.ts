/**
 * The room light some studio games use (plan §9b, research/14): brighter for a hard hit in
 * "Kjempe og mus", one slow party sweep for "Premiere". Home Assistant's REST API, the same
 * HA_URL and PLATEBUNKEN_HA_TOKEN as the weather and the voice; the light is the parent's pick
 * (`studioLight`), stored, never committed.
 *
 * The light was someone's before the game: the first change takes a snapshot of it (HA's own
 * `scene.create` with `snapshot_entities`) and `restore` puts it back when the game ends.
 *
 * HA lights follow a change about once or twice a second (research/09), so this never sends
 * more than one change per MIN_GAP_MS, keeping the latest asked-for level for the next slot.
 * Every failure is swallowed: a light that does not answer must never stop the music.
 */
export interface HaLightConfig { url: string; token: string }

export function haLightConfig(env: Readonly<Record<string, string | undefined>>): HaLightConfig | null {
  const url = (env.HA_URL ?? "").trim().replace(/\/+$/, "");
  const token = (env.PLATEBUNKEN_HA_TOKEN ?? "").trim();
  return /^https?:\/\/[^/\s]+$/.test(url) && token ? { url, token } : null;
}

export const MIN_GAP_MS = 700;
const SCENE = "scene.platebunken_studio_before";
const TIMEOUT_MS = 5000;

type Fetch = (url: string, init: RequestInit) => Promise<{ ok: boolean }>;

export interface StudioLight {
  /** 0..1: how bright the room is for this moment. */
  level(entity: string, level: number): void;
  /** One party sweep: three colours, then back to how it was. */
  party(entity: string): Promise<void>;
  /** The light as it was before the first change. */
  restore(entity: string): Promise<void>;
}

/** Brightness for a level: never dark (he must still see), never a flash-bang. */
export const brightnessPct = (level: number): number =>
  Math.round(25 + 75 * Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0)));

const PARTY = [[255, 60, 160], [60, 200, 255], [255, 200, 40]] as const;

export function createStudioLight(cfg: HaLightConfig | null, deps: { fetch?: Fetch; now?: () => number; sleep?: (ms: number) => Promise<void> } = {}): StudioLight {
  const f: Fetch = deps.fetch ?? ((u, i) => fetch(u, { ...i, signal: AbortSignal.timeout(TIMEOUT_MS) }));
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const snapped = new Set<string>();
  let lastAt = -Infinity;
  let pending: { entity: string; level: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const call = async (domain: string, service: string, data: Record<string, unknown>): Promise<boolean> => {
    if (!cfg) return false;
    try {
      const r = await f(`${cfg.url}/api/services/${domain}/${service}`, {
        method: "POST",
        headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      return r.ok;
    } catch { return false; }
  };

  const snapshot = async (entity: string) => {
    if (snapped.has(entity)) return;
    snapped.add(entity);
    await call("scene", "create", { scene_id: SCENE.slice("scene.".length), snapshot_entities: [entity] });
  };

  const send = async () => {
    timer = null;
    const p = pending;
    pending = null;
    if (!p) return;
    lastAt = now();
    await snapshot(p.entity);
    await call("light", "turn_on", { entity_id: p.entity, brightness_pct: brightnessPct(p.level), transition: 0.4 });
  };

  return {
    level(entity, level) {
      if (!cfg) return;
      pending = { entity, level };
      if (timer) return;
      const wait = Math.max(0, lastAt + MIN_GAP_MS - now());
      timer = setTimeout(() => void send(), wait);
    },
    async party(entity) {
      if (!cfg) return;
      await snapshot(entity);
      for (const rgb of PARTY) {
        await call("light", "turn_on", { entity_id: entity, rgb_color: rgb, brightness_pct: 90, transition: 1 });
        await sleep(1200);
      }
      await this.restore(entity);
    },
    async restore(entity) {
      if (!cfg || !snapped.has(entity)) return;
      if (timer) { clearTimeout(timer); timer = null; }
      pending = null;
      snapped.delete(entity);
      await call("scene", "turn_on", { entity_id: SCENE, transition: 1 });
    },
  };
}
