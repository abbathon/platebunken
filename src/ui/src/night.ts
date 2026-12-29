/**
 * Bedtime on the pages (the rule and the hours are the server's: src/server/bedtime.ts). From the evening
 * until the morning everything sleeps but the music. Asked at the start and three times a minute; with no
 * answer it stays as it was.
 */
import { drop } from "./drop.ts";

export interface Night { asleep: boolean; until: string | null; slept: number | null; soon: number | null }
export const AWAKE: Night = { asleep: false, until: null, slept: null, soon: null };
export const NIGHT_EVERY_MS = 20_000;

/** The release this page was built from, for the server to see (pageSeen.ts). The tablet's build leaves it empty. */
const PAGE = typeof __PAGE_VERSION__ === "string" ? __PAGE_VERSION__ : "";

/** Where the page is going, while it leaves for a site the kiosk may open: from there it cannot say that it is alive. */
let away = "";
globalThis.addEventListener?.("pageshow", (e) => { if ((e as PageTransitionEvent).persisted) away = ""; });
export async function sayAway(site: string): Promise<void> { away = site; await askNight(); }

export async function askNight(): Promise<Night | null> {
  try {
    const r = await fetch("/api/bedtime", { cache: "no-store", signal: AbortSignal.timeout(8_000), keepalive: !!away,
      headers: { ...(PAGE && { "x-platebunken-page": PAGE }), ...(away && { "x-platebunken-away": away }) } });
    if (!r.ok) { drop(r); return null; }
    return await r.json() as Night;
  } catch { return null; }
}

/** "Våkner klokka 7", "Våkner klokka 7.30". */
export function wakeLine(until: string | null): string {
  const [h, m] = (until ?? "07:00").split(":");
  return `Våkner klokka ${Number(h)}${m === "00" ? "" : `.${m}`}`;
}
export const soonLine = (min: number): string => `Om ${min === 1 ? "ett minutt" : `${min} minutter`} sover alt unntatt musikken.`;

export const MOON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.6 14.9A8.2 8.2 0 0 1 9.1 4.4a8.2 8.2 0 1 0 10.5 10.5Z"/><path d="M16.2 3.2l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z"/></svg>`;
