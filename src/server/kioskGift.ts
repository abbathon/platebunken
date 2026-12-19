/**
 * His kiosk's Christmas present (kiosk-1, the default profile): the new things on his kiosk are
 * wrapped, and the JP-1 pad unwraps them. The kiosk stays in use meanwhile; nothing on it changes
 * until the present is opened.
 *
 *   wrapped   the parent wraps it in /admin → Oppsett (POST /api/gift/admin { wrap: [...] }).
 *             What is inside (the studio, with the games ticked under it, and his videos) is
 *             switched OFF at that moment, so it is hidden until he opens it.
 *   showing   his page sees the present is wrapped and listens for the pad on the kiosk's MIDI
 *             helper. The moment the JP-1 is plugged in, the present is on his screen (ui gave.ts).
 *   opened    his pad hits (or a tap, or a key) open it: POST /api/gift { opened: true } switches
 *             on everything that was inside, at once, and the present is gone for good.
 *
 * Stored as one row, `kiosk.gift`, in the default profile's `setting` table. settings.ts never
 * reads or writes it: `save` drops every key DEFAULTS does not have, so the kiosk's own
 * `PUT /api/settings` cannot open the present, and only /admin (the parent's login) can wrap it.
 */
import type { DatabaseSync } from "node:sqlite";
import { settings as readDefault, setSettings as writeDefault } from "../store/crate.ts";
import { save } from "./settings.ts";

export const GIFT_KEY = "kiosk.gift";
/** What can be inside. The studio brings the games the parent ticked (`studioGames`) with it. */
export const GIFT_ITEMS = ["studio", "videos"] as const;
export type GiftItem = (typeof GIFT_ITEMS)[number];
const SWITCH: Record<GiftItem, "studioEnabled" | "videosEnabled"> = { studio: "studioEnabled", videos: "videosEnabled" };

export interface KioskGift {
  /** When it was wrapped, or null: there is no present waiting. */
  wrapped: string | null;
  /** What is inside, in GIFT_ITEMS order. */
  items: GiftItem[];
  /** When he opened the last one. Kept for the parent. */
  opened: string | null;
}

const iso = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : null);
const items = (v: unknown): GiftItem[] => (Array.isArray(v) ? GIFT_ITEMS.filter((i) => v.includes(i)) : []);

export function kioskGift(db: DatabaseSync): KioskGift {
  const raw = readDefault(db)[GIFT_KEY];
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const inside = items(o.items);
  // A present with nothing in it is no present.
  return { wrapped: inside.length ? iso(o.wrapped) : null, items: inside, opened: iso(o.opened) };
}

function write(db: DatabaseSync, g: KioskGift): KioskGift {
  writeDefault(db, { [GIFT_KEY]: g });
  return g;
}

/**
 * Wrap these things: switched off now, switched on when he opens it. Wrapping again replaces
 * what is inside (anything taken out stays as it is now: off). Nothing inside is refused.
 */
export function wrapGift(db: DatabaseSync, inside: unknown, at = new Date()): { ok: true; gift: KioskGift } | { ok: false; error: string } {
  const list = items(inside);
  if (!list.length) return { ok: false, error: `wrap needs one or more of ${GIFT_ITEMS.join(", ")}` };
  save(db, Object.fromEntries(list.map((i) => [SWITCH[i], false])));
  return { ok: true, gift: write(db, { wrapped: at.toISOString(), items: list, opened: null }) };
}

/** Unwrapped by the parent: nothing is switched on or off, the present is simply not there. */
export function unwrapGift(db: DatabaseSync): KioskGift {
  return write(db, { ...kioskGift(db), wrapped: null });
}

/**
 * He opened it: everything inside is switched on, together. Only a wrapped present opens;
 * opening one that is already open changes nothing, so a page that tells the server twice
 * (it retries until it has heard) is harmless.
 */
export function openGift(db: DatabaseSync, at = new Date()): { opened: boolean; gift: KioskGift } {
  const g = kioskGift(db);
  if (!g.wrapped) return { opened: false, gift: g };
  save(db, Object.fromEntries(g.items.map((i) => [SWITCH[i], true])));
  return { opened: true, gift: write(db, { wrapped: null, items: g.items, opened: at.toISOString() }) };
}
