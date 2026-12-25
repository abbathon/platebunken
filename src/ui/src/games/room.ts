/**
 * The games room's data, shared by both kiosks (PROTOTYPE; the server side is gamesRoutes.ts).
 *
 * Off until a parent turns it on for this kiosk's profile in /admin: the server answers 404 and
 * neither page draws a thing. Asked once a minute, so the switch needs no reload.
 *
 * Choosing a game leaves the page for /games/play, our own player (play.ts): the emulator gets a page
 * of its own, and all it took is given back when that page goes. Its way back returns to this page's
 * own URL with `#spill`, and the page opens the room again (`cameBack`).
 */
import { drop } from "../drop.ts";

export type ArcadeGame = { id: number; name: string; platform: string; platformName: string; cover: string | null;
  /** When this child last played it, a picture of where they were, and the parent's mark: good for two. */
  played: string | null; picture: string | null; two: boolean };

export const arcade = { on: false, list: [] as ArcadeGame[] };
let key = "";

/** Ask the server. Resolves true when anything on screen would change. Never throws. */
export async function refreshArcade(): Promise<boolean> {
  let on = false, list: ArcadeGame[] = [];
  try {
    const r = await fetch("/api/games", { cache: "no-store" });
    if (!r.ok) drop(r);
    if (r.status === 404) on = false;
    else if (!r.ok) return false;                       // RomM hiccup: keep what we had
    else { on = true; list = ((await r.json()) as { games: ArcadeGame[] }).games ?? []; }
  } catch { return false; }
  list = sortGames(list);
  const k = JSON.stringify([on, list.map((g) => [g.id, g.cover, g.picture, g.two])]);
  arcade.on = on; arcade.list = list;
  if (k === key) return false;
  key = k;
  for (const g of list) if (g.cover) new Image().src = g.cover;
  return true;
}

export function watchArcade(changed: () => void): void {
  const tick = () => void refreshArcade().then((c) => { if (c) changed(); });
  tick();
  setInterval(tick, 60_000);
}

/** The consoles, oldest first: the order the shelves stand in. */
export const CONSOLES: readonly string[] = ["nes", "sms", "genesis", "snes", "gb", "gbc", "gba", "n64", "psx"];
const rank = (p: string) => { const i = CONSOLES.indexOf(p); return i < 0 ? CONSOLES.length : i; };
export const sortGames = (list: ArcadeGame[]): ArcadeGame[] =>
  [...list].sort((a, b) => rank(a.platform) - rank(b.platform) || a.platform.localeCompare(b.platform) || a.name.localeCompare(b.name, "nb"));

/** Each console, drawn: what a child who cannot read tells them apart by. Its colour too. */
export const CONSOLE_ART: Readonly<Record<string, { color: string; svg: string }>> = {
  nes: { color: "#c8332b", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><rect x="2" y="6" width="44" height="22" rx="2" fill="#bdbbb6"/><rect x="2" y="6" width="44" height="9" fill="#e4e2dd"/><rect x="6" y="18" width="16" height="6" fill="#3a3a3a"/><rect x="28" y="19" width="4" height="4" fill="#c8332b"/><rect x="34" y="19" width="4" height="4" fill="#c8332b"/></svg>` },
  sms: { color: "#e0262b", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><path d="M3 10h42v16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="#1d1d1f"/><path d="M8 4h32l5 6H3z" fill="#2b2b2e"/><rect x="3" y="14" width="42" height="3" fill="#e0262b"/><rect x="30" y="20" width="10" height="4" rx="1" fill="#555"/></svg>` },
  genesis: { color: "#1f1f22", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><path d="M4 12c0-3 3-6 8-6h24c5 0 8 3 8 6v12a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill="#1d1d1f"/><circle cx="24" cy="15" r="7" fill="#2d2d31" stroke="#444" stroke-width="1.5"/><rect x="8" y="22" width="6" height="2" fill="#d22"/><g stroke="#3a3a3e"><path d="M33 10h8M33 13h8M33 16h8"/></g></svg>` },
  snes: { color: "#7a5ec7", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><rect x="3" y="8" width="42" height="18" rx="5" fill="#cfcdd6"/><rect x="14" y="5" width="20" height="8" rx="2" fill="#9d9aa8"/><circle cx="36" cy="18" r="2.5" fill="#7a5ec7"/><circle cx="40" cy="16" r="2.5" fill="#b9a6ef"/></svg>` },
  gb: { color: "#8a8f7a", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><path d="M15 2h18a2 2 0 0 1 2 2v22a4 4 0 0 1-4 4H15a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#c9c8c0"/><rect x="16" y="5" width="16" height="11" rx="1" fill="#6b6f7a"/><rect x="18.5" y="7" width="11" height="7" fill="#9bbc0f"/><path d="M17 21h2v-2h2v2h2v2h-2v2h-2v-2h-2z" fill="#2b2b2e"/><circle cx="28" cy="23.5" r="1.6" fill="#a0264f"/><circle cx="31.5" cy="21" r="1.6" fill="#a0264f"/></svg>` },
  gbc: { color: "#7a3fc0", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><path d="M15 2h18a2 2 0 0 1 2 2v21a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5V4a2 2 0 0 1 2-2z" fill="#7a3fc0"/><rect x="16" y="5" width="16" height="11" rx="1" fill="#1d1d1f"/><rect x="18.5" y="7" width="11" height="7" fill="#5fd0e8"/><rect x="18.5" y="7" width="3.7" height="7" fill="#f4c20d"/><rect x="25.8" y="7" width="3.7" height="7" fill="#e8483f"/><path d="M17 21h2v-2h2v2h2v2h-2v2h-2v-2h-2z" fill="#1d1d1f"/><circle cx="28" cy="23.5" r="1.6" fill="#1d1d1f"/><circle cx="31.5" cy="21" r="1.6" fill="#1d1d1f"/></svg>` },
  gba: { color: "#4b4fc4", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><path d="M9 7h30c5 0 7 5 7 10s-3 9-8 9H10c-5 0-8-4-8-9s2-10 7-10z" fill="#4b4fc4"/><rect x="15" y="9" width="18" height="13" rx="1.5" fill="#1d1d1f"/><rect x="17" y="11" width="14" height="9" fill="#7fd4f0"/><path d="M6 16h2v-2h2v2h2v2h-2v2H8v-2H6z" fill="#d9d9ee"/><circle cx="38" cy="18.5" r="1.8" fill="#d9d9ee"/><circle cx="42" cy="15.5" r="1.8" fill="#d9d9ee"/></svg>` },
  n64: { color: "#2a8a3e", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><path d="M3 14 10 7h28l7 7v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" fill="#2a2a2d"/><rect x="16" y="9" width="16" height="7" rx="1" fill="#1a1a1c"/><circle cx="10" cy="21" r="1.8" fill="#e33"/><circle cx="15" cy="21" r="1.8" fill="#2a8a3e"/><circle cx="20" cy="21" r="1.8" fill="#26e"/><circle cx="25" cy="21" r="1.8" fill="#fc0"/></svg>` },
  psx: { color: "#3b6fd8", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><rect x="3" y="7" width="42" height="21" rx="2" fill="#c9c8c4"/><circle cx="20" cy="17" r="8" fill="#b4b3af" stroke="#9f9e9a"/><rect x="36" y="22" width="6" height="3" fill="#777"/><g transform="translate(36 10)"><circle cx="2" cy="2" r="1.6" fill="#e22"/><circle cx="6" cy="2" r="1.6" fill="#2a2"/><circle cx="2" cy="6" r="1.6" fill="#3b6fd8"/><circle cx="6" cy="6" r="1.6" fill="#e6a"/></g></svg>` },
};
/** Short names a seven-year-old says, for the consoles we draw. Others keep RomM's name. */
const CONSOLE_NAMES: Readonly<Record<string, string>> = {
  nes: "Nintendo (NES)", sms: "Master System", genesis: "Mega Drive", snes: "Super Nintendo",
  gb: "Game Boy", gbc: "Game Boy Color", gba: "Game Boy Advance", n64: "Nintendo 64", psx: "PlayStation",
};
export const consoleName = (p: string, fallback: string): string => CONSOLE_NAMES[p] ?? fallback;
export const consoleArt = (p: string) => CONSOLE_ART[p] ?? { color: "#666", svg: `<svg viewBox="0 0 48 32" aria-hidden="true"><rect x="4" y="8" width="40" height="18" rx="4" fill="#888"/></svg>` };

/** A controller: the games room's mark, on his rail and on her door. */
export const PAD_ICON = `<svg viewBox="0 0 24 24"><path d="M7.5 6h9A5.5 5.5 0 0 1 22 11.5v3.3a3.2 3.2 0 0 1-5.6 2.1L14.6 15H9.4l-1.8 1.9A3.2 3.2 0 0 1 2 14.8v-3.3A5.5 5.5 0 0 1 7.5 6ZM7 9v2H5v2h2v2h2v-2h2v-2H9V9Zm9.5.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm-2.2 2.4a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"/></svg>`;

/** Two at once: the parent's mark on a box. */
export const TWO_ICON = `<svg viewBox="0 0 40 24" aria-hidden="true"><circle cx="13" cy="7" r="5"/><path d="M3 23c0-6 4-9 10-9s10 3 10 9z"/><circle cx="29" cy="8" r="4.4"/><path d="M25.4 14.6c7-1.6 12 2 12 8.4H25.6c0-3.300-.6-5.900-.2-8.400z"/></svg>`;
/** On the box: where they were, on a small screen, and the mark for two. */
export const boxMarks = (g: ArcadeGame): string =>
  `${g.picture ? `<img class="game-was" src="${g.picture}" alt="" decoding="async" draggable="false">` : ""}${g.two ? `<i class="game-two" aria-hidden="true">${TWO_ICON}</i>` : ""}`;

/** Where a game is played, and where it comes back to: this very page, as the kiosk opened it. */
export const playHref = (id: number): string =>
  `/games/play?rom=${id}&back=${encodeURIComponent(location.pathname + location.search)}`;

/** True once, when the page was opened by the play page's way back (`#spill`). The hash goes. */
export function cameBack(): boolean {
  if (location.hash !== "#spill") return false;
  history.replaceState(null, "", location.pathname + location.search);
  return true;
}
