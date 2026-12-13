/**
 * Chat on her wall (docs/plans/2026-12-12-kiosk-chat.md, schema v11).
 *
 * The rules that keep her safe are in the schema's triggers: a message goes only to or from a
 * contact who is live on her list today, and only a profile with text has a list at all. This
 * module is the way in and out, and the few rules that are numbers rather than fences: the flood
 * guard on incoming messages, how many of her recent texts are kept, how long a join code lasts.
 *
 * Kept forever until the parent purges (`purgeBefore`); nothing here deletes by itself.
 * Directions: `in` is to her, `out` is from her.
 */
import type { DatabaseSync } from "node:sqlite";
import { randomBytes, randomUUID } from "node:crypto";
import { profileSettings, setProfileSettings } from "./profiles.ts";
import { setSettings, settings } from "./crate.ts";

/** A guard, not a cap she meets: Telegram's own message limit is 4096. */
export const CHAT_TEXT_MAX = 4000;
export const LABEL_MAX = 30;
export const PRESET_MAX = 200;
/** Her recent texts kept as quick presets, besides every starred one. */
export const RECENT_KEEP = 5;
/** Incoming messages per contact per hour; only a broken bot gets near it. */
export const FLOOD_PER_HOUR = 60;
export const ENROL_MS = 10 * 60_000;
/** Failed sends to Telegram before a message is given up (then only /admin says "ikke levert"). */
export const SEND_TRIES = 5;
/** Failed tries before a notice to the parent is given up. */
export const NOTICE_TRIES = 5;
/** The colours a new contact is given, in turn. The parent may change one in /admin. */
export const COLOURS = ["#3d6fd6", "#d9573f", "#2f8f62", "#8a5cc7", "#c7832b", "#2b8fa3"] as const;

export type Direction = "in" | "out";
export type Via = "wall" | "admin" | "telegram" | "note";
export type PresetGroup = "be" | "praktisk" | "musikk";
export const PRESET_GROUPS: readonly PresetGroup[] = ["be", "praktisk", "musikk"];

export interface Contact {
  id: string;
  label: string;
  colour: string;
  parent: boolean;
  /** Linked to a Telegram chat (never the chat id itself: that stays in the store). */
  telegram: boolean;
  live: boolean;
  addedAt: string;
  removedAt: string | null;
}

export interface Preset {
  id: number;
  contactId: string | null;
  group: PresetGroup;
  text: string;
  request: boolean;
  music: boolean;
}

export interface Message {
  id: number;
  contactId: string;
  direction: Direction;
  text: string;
  presetId: number | null;
  via: Via;
  createdAt: string;
  deliveredAt: string | null;
  heardAt: string | null;
  spoken: { at: string; ok: boolean } | null;
  /** Out, to Telegram: when the worker gave up delivering it. The parent's view only. */
  gaveUpAt: string | null;
}

export interface Recent { text: string; usedAt: string; starred: boolean }
export interface Todo { id: number; contactId: string; text: string; createdAt: string; doneAt: string | null }

/** The presets she starts with (owner, 2026-12-12). Requests first, as she finds them. */
export const STARTING_PRESETS: readonly { group: PresetGroup; text: string; request?: boolean; music?: boolean; parentOnly?: boolean }[] = [
  { group: "be", text: "Be Pappa om å oppdatere timeplan", request: true, parentOnly: true },
  { group: "be", text: "Kan du hente meg?", request: true },
  { group: "praktisk", text: "Når kommer du hjem?" },
  { group: "praktisk", text: "Jeg er sulten" },
  { group: "praktisk", text: "Jeg har gjort lekser" },
  { group: "musikk", text: "Hør på denne plata!", music: true },
];

/** Spaces collapsed at the ends and in runs; newlines she typed are kept. */
export function tidyText(s: string): string {
  return s.replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** A label is a role typed by the parent: short, and nothing that could be markup. */
export function contactLabel(s: unknown): string {
  const t = tidyText(String(s ?? "")).replace(/\n/g, " ");
  if (!t || t.length > LABEL_MAX || /[<>{}]/.test(t)) throw new Error(`a name of 1 to ${LABEL_MAX} characters, without < > { }`);
  return t;
}

const isColour = (s: unknown): s is string => typeof s === "string" && /^#[0-9a-f]{6}$/.test(s);

/* ── rows ─────────────────────────────────────────────────────────────── */

interface ContactRow { id: string; label: string; colour: string; is_parent: number; telegram_chat_id: string | null; added_at: string; live_at: string | null; removed_at: string | null }
const contactOf = (r: ContactRow): Contact => ({
  id: r.id, label: r.label, colour: r.colour, parent: r.is_parent === 1, telegram: r.telegram_chat_id !== null,
  live: r.live_at !== null && r.removed_at === null, addedAt: r.added_at, removedAt: r.removed_at,
});
interface PresetRow { id: number; contact_id: string | null; grp: PresetGroup; text: string; is_request: number; is_music: number }
const presetOf = (r: PresetRow): Preset => ({
  id: r.id, contactId: r.contact_id, group: r.grp, text: r.text, request: r.is_request === 1, music: r.is_music === 1,
});
interface MessageRow { id: number; contact_id: string; direction: Direction; text: string; preset_id: number | null; via: Via; created_at: string; delivered_at: string | null; heard_at: string | null; spoken_at: string | null; spoken_ok: number | null; gave_up_at: string | null }
const messageOf = (r: MessageRow): Message => ({
  id: r.id, contactId: r.contact_id, direction: r.direction, text: r.text, presetId: r.preset_id, via: r.via,
  createdAt: r.created_at, deliveredAt: r.delivered_at, heardAt: r.heard_at,
  spoken: r.spoken_at ? { at: r.spoken_at, ok: r.spoken_ok === 1 } : null,
  gaveUpAt: r.gave_up_at ?? null,
});

/* ── contacts ─────────────────────────────────────────────────────────── */

export function contacts(db: DatabaseSync, profileId: string, opts: { removed?: boolean } = {}): Contact[] {
  const rows = db.prepare(`SELECT * FROM chat_contact WHERE profile_id = ? ${opts.removed ? "" : "AND removed_at IS NULL"} ORDER BY position, added_at`)
    .all(profileId) as unknown as ContactRow[];
  return rows.map(contactOf);
}

export function contact(db: DatabaseSync, profileId: string, id: string): Contact | null {
  const r = db.prepare("SELECT * FROM chat_contact WHERE profile_id = ? AND id = ?").get(profileId, id) as ContactRow | undefined;
  return r ? contactOf(r) : null;
}

/** The parent (he answers from /admin and gets the to-dos), or null when none is on the list. */
export function parentContact(db: DatabaseSync, profileId: string): Contact | null {
  return contacts(db, profileId).find((c) => c.parent) ?? null;
}

/**
 * Add someone to her list. The parent is live at once (he answers from /admin); anyone else is
 * live only when their one-time Telegram link is used (`redeemEnrol`). Logged as an event, so
 * the parent is told wherever it was done.
 */
export function addContact(
  db: DatabaseSync, profileId: string, input: { label: unknown; colour?: unknown; parent?: boolean; quiet?: boolean }, now: Date = new Date(),
): Contact {
  const label = contactLabel(input.label);
  const all = contacts(db, profileId, { removed: true });
  const colour = isColour(input.colour) ? input.colour : COLOURS[all.length % COLOURS.length];
  const id = randomUUID().replace(/-/g, "").slice(0, 16);
  const at = now.toISOString();
  db.prepare(`INSERT INTO chat_contact (id, profile_id, label, colour, is_parent, position, added_at, live_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, profileId, label, colour, input.parent ? 1 : 0, all.length, at, input.parent ? at : null);
  if (!input.quiet) logEvent(db, profileId, "added", label, now);
  return contact(db, profileId, id)!;
}

export function updateContact(db: DatabaseSync, profileId: string, id: string, patch: { label?: unknown; colour?: unknown }): Contact | null {
  const c = contact(db, profileId, id);
  if (!c || c.removedAt) return null;
  const label = patch.label === undefined ? c.label : contactLabel(patch.label);
  const colour = isColour(patch.colour) ? patch.colour : c.colour;
  db.prepare("UPDATE chat_contact SET label = ?, colour = ? WHERE id = ?").run(label, colour, id);
  return contact(db, profileId, id);
}

/** Off her list at once, both ways (the trigger refuses any message after this). */
export function removeContact(db: DatabaseSync, profileId: string, id: string, now: Date = new Date()): boolean {
  const c = contact(db, profileId, id);
  if (!c || c.removedAt) return false;
  db.prepare("UPDATE chat_contact SET removed_at = ? WHERE id = ?").run(now.toISOString(), id);
  logEvent(db, profileId, "removed", c.label, now);
  return true;
}

/* ── joining by Telegram ───────────────────────────────────────────────── */

/**
 * A one-time code for `t.me/<bot>?start=<code>`: 22 url-safe characters, good for ten minutes.
 * Only the newest code for a contact counts: making one voids the others. A contact already
 * linked to a chat gets none (the parent unlinks first, `unlinkTelegram`), so an old code can
 * never move a contact to a stranger's chat.
 */
export function newEnrolCode(db: DatabaseSync, profileId: string, contactId: string, now: Date = new Date()): { code: string; expiresAt: string } {
  const c = contact(db, profileId, contactId);
  if (!c || c.removedAt) throw new Error("no such contact");
  if (c.telegram) throw new Error("allerede koblet til Telegram: koble fra først");
  const code = randomBytes(16).toString("base64url");
  const expiresAt = new Date(now.getTime() + ENROL_MS).toISOString();
  db.prepare("UPDATE chat_enrol SET used_at = ? WHERE contact_id = ? AND used_at IS NULL").run(now.toISOString(), contactId);
  db.prepare("INSERT INTO chat_enrol (code, contact_id, expires_at) VALUES (?, ?, ?)").run(code, contactId, expiresAt);
  return { code, expiresAt };
}

/**
 * `/start <code>` arrived from a Telegram chat: link that chat to the contact the code was made
 * for, and make the contact live. Null for an unknown, used or expired code, for a removed
 * contact, for a contact already linked, and for a chat already linked to someone else. Every
 * other code for the contact is voided, and the parent is told ("linked").
 */
export function redeemEnrol(db: DatabaseSync, code: string, chatId: string, now: Date = new Date()): { profileId: string; contact: Contact } | null {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(code)) return null;
  const e = db.prepare("SELECT contact_id, expires_at, used_at FROM chat_enrol WHERE code = ?").get(code) as { contact_id: string; expires_at: string; used_at: string | null } | undefined;
  if (!e || e.used_at || e.expires_at <= now.toISOString()) return null;
  const row = db.prepare("SELECT profile_id, label, removed_at, telegram_chat_id FROM chat_contact WHERE id = ?").get(e.contact_id) as { profile_id: string; label: string; removed_at: string | null; telegram_chat_id: string | null } | undefined;
  if (!row || row.removed_at || row.telegram_chat_id !== null) return null;
  if (byTelegram(db, chatId)) return null;
  const at = now.toISOString();
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE chat_enrol SET used_at = ? WHERE contact_id = ? AND used_at IS NULL").run(at, e.contact_id);
    db.prepare("UPDATE chat_contact SET telegram_chat_id = ?, live_at = COALESCE(live_at, ?) WHERE id = ?").run(chatId, at, e.contact_id);
    logEvent(db, row.profile_id, "linked", row.label, now);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { profileId: row.profile_id, contact: contact(db, row.profile_id, e.contact_id)! };
}

/** "Koble fra" in /admin: the contact's chat is forgotten and its codes voided. Logged for the parent. */
export function unlinkTelegram(db: DatabaseSync, profileId: string, contactId: string, now: Date = new Date()): boolean {
  const c = contact(db, profileId, contactId);
  if (!c || !c.telegram) return false;
  db.prepare("UPDATE chat_contact SET telegram_chat_id = NULL WHERE id = ?").run(contactId);
  db.prepare("UPDATE chat_enrol SET used_at = ? WHERE contact_id = ? AND used_at IS NULL").run(now.toISOString(), contactId);
  logEvent(db, profileId, "unlinked", c.label, now);
  return true;
}

/** The live contact a Telegram chat belongs to, or null: a stranger. */
export function byTelegram(db: DatabaseSync, chatId: string): { profileId: string; contact: Contact } | null {
  const r = db.prepare("SELECT * FROM chat_contact WHERE telegram_chat_id = ? AND removed_at IS NULL").get(chatId) as (ContactRow & { profile_id: string }) | undefined;
  return r ? { profileId: r.profile_id, contact: contactOf(r) } : null;
}

/** The Telegram chat to deliver to, for the worker only. Never on any wire. */
export function telegramChatOf(db: DatabaseSync, contactId: string): string | null {
  const r = db.prepare("SELECT telegram_chat_id FROM chat_contact WHERE id = ? AND removed_at IS NULL").get(contactId) as { telegram_chat_id: string | null } | undefined;
  return r?.telegram_chat_id ?? null;
}

/** Every parent's Telegram chat, across profiles: where notices go. */
export function parentChats(db: DatabaseSync, profileId?: string | null): string[] {
  const rows = db.prepare(`SELECT DISTINCT telegram_chat_id AS c FROM chat_contact WHERE is_parent = 1 AND removed_at IS NULL
                           AND telegram_chat_id IS NOT NULL ${profileId ? "AND profile_id = ?" : ""}`)
    .all(...(profileId ? [profileId] : [])) as { c: string }[];
  return rows.map((r) => r.c);
}

/* ── presets ──────────────────────────────────────────────────────────── */

export function presets(db: DatabaseSync, profileId: string): Preset[] {
  return (db.prepare("SELECT * FROM chat_preset WHERE profile_id = ? AND removed_at IS NULL ORDER BY position, id")
    .all(profileId) as unknown as PresetRow[]).map(presetOf);
}

/** The presets offered in one thread: everyone's, and those for that contact alone. */
export const presetsFor = (all: Preset[], contactId: string) => all.filter((p) => p.contactId === null || p.contactId === contactId);

/**
 * Replace her list of presets with this one, in this order. A preset that keeps its id is
 * edited in place; one left out is removed (soft: old messages keep it).
 */
export function savePresets(
  db: DatabaseSync, profileId: string,
  list: readonly { id?: unknown; group?: unknown; text?: unknown; request?: unknown; music?: unknown; contactId?: unknown }[],
  now: Date = new Date(),
): Preset[] {
  const live = new Set(contacts(db, profileId).map((c) => c.id));
  const clean = list.map((p, i) => {
    const text = tidyText(String(p.text ?? "")).replace(/\n/g, " ");
    if (!text || text.length > PRESET_MAX) throw new Error(`preset ${i + 1}: 1 to ${PRESET_MAX} characters`);
    const group = (PRESET_GROUPS as readonly unknown[]).includes(p.group) ? p.group as PresetGroup : "praktisk";
    const contactId = typeof p.contactId === "string" && p.contactId ? p.contactId : null;
    if (contactId && !live.has(contactId)) throw new Error(`preset ${i + 1}: no such contact`);
    return { id: Number.isInteger(p.id) ? p.id as number : null, text, group, contactId, request: p.request === true, music: p.music === true };
  });
  const have = new Set(presets(db, profileId).map((p) => p.id));
  db.exec("BEGIN");
  try {
    const keep = new Set<number>();
    clean.forEach((p, pos) => {
      if (p.id !== null && have.has(p.id)) {
        db.prepare("UPDATE chat_preset SET grp = ?, text = ?, is_request = ?, is_music = ?, contact_id = ?, position = ? WHERE id = ? AND profile_id = ?")
          .run(p.group, p.text, p.request ? 1 : 0, p.music ? 1 : 0, p.contactId, pos, p.id, profileId);
        keep.add(p.id);
      } else {
        db.prepare("INSERT INTO chat_preset (profile_id, contact_id, grp, text, is_request, is_music, position) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .run(profileId, p.contactId, p.group, p.text, p.request ? 1 : 0, p.music ? 1 : 0, pos);
      }
    });
    for (const id of have) if (!keep.has(id)) db.prepare("UPDATE chat_preset SET removed_at = ? WHERE id = ?").run(now.toISOString(), id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return presets(db, profileId);
}

/* ── starting a profile's chat, and the note folded in ─────────────────── */

const NOTE_KEY = "note";

/**
 * Make sure a profile with text has its parent and starting presets, and fold any old note
 * (store/note.ts, before v11) into a thread. Re-runnable: a note an older build writes after a
 * rollback is moved on the next call, then the setting is cleared. The note's sender keeps it
 * when they are live on her list; anyone else's note goes into Pappa's thread. Safe on every request.
 * A profile without text is left alone (the trigger would refuse it anyway).
 */
export function ensureChat(db: DatabaseSync, profileId: string, now: Date = new Date()): void {
  const p = db.prepare("SELECT text_on FROM profile WHERE id = ?").get(profileId) as { text_on: number } | undefined;
  if (!p || p.text_on !== 1) return;
  if (!contacts(db, profileId, { removed: true }).length) {
    const dad = addContact(db, profileId, { label: "Pappa", colour: COLOURS[0], parent: true, quiet: true }, now);
    savePresets(db, profileId, STARTING_PRESETS.map((s) => ({ group: s.group, text: s.text, request: !!s.request, music: !!s.music, contactId: s.parentOnly ? dad.id : null })), now);
  }
  const note = profileSettings(db, profileId)[NOTE_KEY] as { text?: unknown; from?: unknown; setAt?: unknown; heardAt?: unknown; spoken?: { at?: unknown; ok?: unknown } | null } | null | undefined;
  if (!note) return;
  const live = contacts(db, profileId).filter((c) => c.live);
  const from = typeof note.from === "string" ? note.from.trim().toLocaleLowerCase("nb") : "";
  const who = (from && live.find((c) => c.label.toLocaleLowerCase("nb") === from)) || live.find((c) => c.parent) || null;
  if (typeof note.text === "string" && note.text.trim() && who) {
    const at = typeof note.setAt === "string" ? note.setAt : now.toISOString();
    db.prepare(`INSERT INTO chat_message (profile_id, contact_id, direction, text, via, created_at, heard_at, spoken_at, spoken_ok)
                VALUES (?, ?, 'in', ?, 'note', ?, ?, ?, ?)`)
      .run(profileId, who.id, tidyText(note.text).slice(0, CHAT_TEXT_MAX), at,
        typeof note.heardAt === "string" ? note.heardAt : null,
        typeof note.spoken?.at === "string" ? note.spoken.at : null,
        note.spoken && typeof note.spoken.ok === "boolean" ? (note.spoken.ok ? 1 : 0) : null);
  }
  setProfileSettings(db, profileId, { [NOTE_KEY]: null });
}

/* ── messages ─────────────────────────────────────────────────────────── */

export function message(db: DatabaseSync, profileId: string, id: number): Message | null {
  const r = db.prepare("SELECT * FROM chat_message WHERE profile_id = ? AND id = ?").get(profileId, id) as MessageRow | undefined;
  return r ? messageOf(r) : null;
}

function insertMessage(
  db: DatabaseSync, profileId: string, m: { contactId: string; direction: Direction; text: string; presetId?: number | null; via: Via }, now: Date,
): Message {
  const r = db.prepare(`INSERT INTO chat_message (profile_id, contact_id, direction, text, preset_id, via, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(profileId, m.contactId, m.direction, m.text, m.presetId ?? null, m.via, now.toISOString());
  return message(db, profileId, Number(r.lastInsertRowid))!;
}

export type SendRefusal = "nobody" | "empty" | "long" | "preset";

/**
 * She sends: a preset (with the playing record, for a music one) or her own words. A request
 * preset also opens a to-do for the parent, whoever it went to. Her own words are kept as a
 * quick preset. No limit on how many she sends (owner, 2026-12-12).
 */
export function sendFromWall(
  db: DatabaseSync, profileId: string,
  input: { contactId: unknown; presetId?: unknown; text?: unknown; playing?: { artist: string; title: string } | null },
  now: Date = new Date(),
): { ok: true; message: Message; todo: Todo | null } | { ok: false; reason: SendRefusal } {
  const c = typeof input.contactId === "string" ? contact(db, profileId, input.contactId) : null;
  if (!c || !c.live) return { ok: false, reason: "nobody" };
  let text: string;
  let preset: Preset | null = null;
  if (input.presetId !== undefined && input.presetId !== null) {
    preset = presetsFor(presets(db, profileId), c.id).find((p) => p.id === Number(input.presetId)) ?? null;
    if (!preset) return { ok: false, reason: "preset" };
    const rec = preset.music && input.playing ? `${input.playing.artist} – ${input.playing.title}`.trim() : "";
    text = rec && rec !== "–" ? `${preset.text} ${rec}` : preset.text;
  } else {
    text = tidyText(String(input.text ?? ""));
    if (!text) return { ok: false, reason: "empty" };
  }
  if (text.length > CHAT_TEXT_MAX) return { ok: false, reason: "long" };
  db.exec("BEGIN");
  try {
    const m = insertMessage(db, profileId, { contactId: c.id, direction: "out", text, presetId: preset?.id ?? null, via: "wall" }, now);
    let todo: Todo | null = null;
    if (preset?.request) todo = addTodo(db, profileId, m, preset.text, now);
    if (!preset) remember(db, profileId, text, now);
    db.exec("COMMIT");
    return { ok: true, message: m, todo };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/**
 * An adult writes to her: from Telegram, from /admin (the parent only; the route checks), or the
 * old note. Refused for anyone not live on her list (the trigger), for an empty text, and past
 * the flood guard. Long text is cut at the guard rather than lost.
 */
export function receive(
  db: DatabaseSync, profileId: string, contactId: string, rawText: string, via: Via, now: Date = new Date(),
): { ok: true; message: Message } | { ok: false; reason: "nobody" | "empty" | "flood" } {
  const c = contact(db, profileId, contactId);
  if (!c || !c.live) return { ok: false, reason: "nobody" };
  const text = tidyText(rawText).slice(0, CHAT_TEXT_MAX);
  if (!text) return { ok: false, reason: "empty" };
  const hourAgo = new Date(now.getTime() - 3_600_000).toISOString();
  const n = (db.prepare("SELECT count(*) AS n FROM chat_message WHERE contact_id = ? AND direction = 'in' AND created_at > ?").get(c.id, hourAgo) as { n: number }).n;
  if (n >= FLOOD_PER_HOUR) return { ok: false, reason: "flood" };
  return { ok: true, message: insertMessage(db, profileId, { contactId: c.id, direction: "in", text, via }, now) };
}

/** Everything after a cursor, oldest first: the wall's 5 s poll. */
export function since(db: DatabaseSync, profileId: string, afterId: number, limit = 200): Message[] {
  return (db.prepare("SELECT * FROM chat_message WHERE profile_id = ? AND id > ? ORDER BY id LIMIT ?")
    .all(profileId, Math.max(0, Math.floor(afterId) || 0), limit) as unknown as MessageRow[]).map(messageOf);
}

/** One thread, oldest first; `before` pages back through it. All of it is kept. */
export function thread(db: DatabaseSync, profileId: string, contactId: string, opts: { before?: number; limit?: number } = {}): Message[] {
  const limit = Math.min(Math.max(opts.limit ?? 200, 1), 1000);
  const rows = db.prepare(`SELECT * FROM chat_message WHERE profile_id = ? AND contact_id = ? ${opts.before ? "AND id < ?" : ""} ORDER BY id DESC LIMIT ?`)
    .all(...[profileId, contactId, ...(opts.before ? [opts.before] : []), limit]) as unknown as MessageRow[];
  return rows.reverse().map(messageOf);
}

export function latestId(db: DatabaseSync, profileId: string): number {
  return (db.prepare("SELECT COALESCE(max(id), 0) AS n FROM chat_message WHERE profile_id = ?").get(profileId) as { n: number }).n;
}

/** The newest message to her that she has not heard, or null: the wall's one "new" mark. */
export function newestUnheard(db: DatabaseSync, profileId: string, contactId?: string): Message | null {
  const r = db.prepare(`SELECT * FROM chat_message WHERE profile_id = ? AND direction = 'in' AND heard_at IS NULL ${contactId ? "AND contact_id = ?" : ""} ORDER BY id DESC LIMIT 1`)
    .get(...[profileId, ...(contactId ? [contactId] : [])]) as MessageRow | undefined;
  return r ? messageOf(r) : null;
}

/** She opened the thread or heard it read: every message to her from that contact, up to `upTo`. */
export function markHeard(db: DatabaseSync, profileId: string, contactId: string, upTo: number, now: Date = new Date(), only?: number): number {
  // `only`: that one message and nothing older (note mode, where older ones are not hers to touch).
  const r = db.prepare(`UPDATE chat_message SET heard_at = ? WHERE profile_id = ? AND contact_id = ? AND direction = 'in' AND heard_at IS NULL AND id <= ? ${only !== undefined ? "AND id = ?" : ""}`)
    .run(...[now.toISOString(), profileId, contactId, upTo, ...(only !== undefined ? [only] : [])]);
  return Number(r.changes);
}

export function recordSpoken(db: DatabaseSync, profileId: string, id: number, ok: boolean, now: Date = new Date()): boolean {
  const r = db.prepare("UPDATE chat_message SET spoken_at = ?, spoken_ok = ? WHERE profile_id = ? AND id = ? AND direction = 'in'")
    .run(now.toISOString(), ok ? 1 : 0, profileId, id);
  return Number(r.changes) > 0;
}

/** What the voice says: "Melding fra pappa." and the words, without emoji (store/note.ts did the same). */
export function speechFor(m: Pick<Message, "text">, from: string): string {
  const plain = (s: string) => tidyText(s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, "")).replace(/[^\S\n]*\n+[^\S\n]*/g, ". ");
  const body = plain(m.text);
  if (!body) return "";
  return `Melding fra ${plain(from).toLocaleLowerCase("nb")}. ${body}`;
}

/* ── delivery to Telegram (the worker) ─────────────────────────────────── */

/** Her messages not yet accepted by Telegram, for contacts that have a chat. Oldest first. */
export function undelivered(db: DatabaseSync, limit = 20): { id: number; profileId: string; contactId: string; text: string }[] {
  return db.prepare(`SELECT m.id, m.profile_id AS profileId, m.contact_id AS contactId, m.text FROM chat_message m
                     JOIN chat_contact c ON c.id = m.contact_id
                     WHERE m.direction = 'out' AND m.delivered_at IS NULL AND m.gave_up_at IS NULL
                       AND c.telegram_chat_id IS NOT NULL AND c.removed_at IS NULL
                     ORDER BY m.id LIMIT ?`).all(limit) as { id: number; profileId: string; contactId: string; text: string }[];
}

export function markDelivered(db: DatabaseSync, id: number, now: Date = new Date()): void {
  db.prepare("UPDATE chat_message SET delivered_at = ? WHERE id = ?").run(now.toISOString(), id);
}

/**
 * One more definite refusal from Telegram (400/403, telegram.ts); at SEND_TRIES it is given up
 * and no longer holds the queue. An outage, a 429 or a 5xx is never counted here. Kept across restarts.
 */
export function sendFailed(db: DatabaseSync, id: number, now: Date = new Date()): void {
  db.prepare(`UPDATE chat_message SET send_tries = send_tries + 1,
              gave_up_at = CASE WHEN send_tries + 1 >= ? THEN ? ELSE gave_up_at END WHERE id = ?`).run(SEND_TRIES, now.toISOString(), id);
}

const OFFSET_KEY = "telegramOffset";
/** getUpdates' offset, kept so a restart neither loses nor repeats a message. */
export function telegramOffset(db: DatabaseSync): number {
  const v = settings(db)[OFFSET_KEY];
  return typeof v === "number" && Number.isInteger(v) ? v : 0;
}
export function setTelegramOffset(db: DatabaseSync, offset: number): void {
  setSettings(db, { [OFFSET_KEY]: offset });
}

/* ── her recent texts ─────────────────────────────────────────────────── */

function remember(db: DatabaseSync, profileId: string, text: string, now: Date): void {
  if (text.length > PRESET_MAX || text.includes("\n")) return;
  db.prepare(`INSERT INTO chat_recent (profile_id, text, used_at) VALUES (?, ?, ?)
              ON CONFLICT (profile_id, text) DO UPDATE SET used_at = excluded.used_at`).run(profileId, text, now.toISOString());
  trimRecents(db, profileId);
}

function trimRecents(db: DatabaseSync, profileId: string): void {
  db.prepare(`DELETE FROM chat_recent WHERE profile_id = ? AND starred = 0 AND text NOT IN
              (SELECT text FROM chat_recent WHERE profile_id = ? AND starred = 0 ORDER BY used_at DESC LIMIT ?)`)
    .run(profileId, profileId, RECENT_KEEP);
}

/** Starred first (newest used first), then the newest few. */
export function recents(db: DatabaseSync, profileId: string): Recent[] {
  return (db.prepare("SELECT text, used_at, starred FROM chat_recent WHERE profile_id = ? ORDER BY starred DESC, used_at DESC")
    .all(profileId) as { text: string; used_at: string; starred: number }[])
    .map((r) => ({ text: r.text, usedAt: r.used_at, starred: r.starred === 1 }));
}

/** Star one so it stays, or take the star off (it then ages out with the rest). */
export function starRecent(db: DatabaseSync, profileId: string, text: unknown, on: boolean): boolean {
  const r = db.prepare("UPDATE chat_recent SET starred = ? WHERE profile_id = ? AND text = ?").run(on ? 1 : 0, profileId, String(text ?? ""));
  if (!on) trimRecents(db, profileId);
  return Number(r.changes) > 0;
}

/* ── the parent's to-dos ──────────────────────────────────────────────── */

/** "Hun ber deg: oppdatere timeplan": the request in his words, without "Be Pappa om å". */
export function todoText(presetText: string): string {
  const m = presetText.match(/^be \S+ om (?:å )?(.+)$/i);
  return `Hun ber deg: ${m ? m[1] : presetText}`;
}

function addTodo(db: DatabaseSync, profileId: string, m: Message, presetText: string, now: Date): Todo {
  const r = db.prepare("INSERT INTO chat_todo (profile_id, message_id, contact_id, text, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(profileId, m.id, m.contactId, todoText(presetText), now.toISOString());
  return todos(db, profileId).find((t) => t.id === Number(r.lastInsertRowid))!;
}

export function todos(db: DatabaseSync, profileId: string, opts: { open?: boolean } = {}): Todo[] {
  return (db.prepare(`SELECT id, contact_id, text, created_at, done_at FROM chat_todo WHERE profile_id = ? ${opts.open ? "AND done_at IS NULL" : ""} ORDER BY id DESC LIMIT 100`)
    .all(profileId) as { id: number; contact_id: string; text: string; created_at: string; done_at: string | null }[])
    .map((r) => ({ id: r.id, contactId: r.contact_id, text: r.text, createdAt: r.created_at, doneAt: r.done_at }));
}

export function tickTodo(db: DatabaseSync, profileId: string, id: number, done: boolean, now: Date = new Date()): boolean {
  const r = db.prepare("UPDATE chat_todo SET done_at = ? WHERE profile_id = ? AND id = ?").run(done ? now.toISOString() : null, profileId, id);
  return Number(r.changes) > 0;
}

/* ── events: what the parent is told ───────────────────────────────────── */

export type EventKind = "stranger" | "added" | "removed" | "linked" | "unlinked" | "not_text" | "purged";

export function logEvent(db: DatabaseSync, profileId: string | null, kind: EventKind, detail: string, now: Date = new Date()): void {
  db.prepare("INSERT INTO chat_event (profile_id, kind, detail, at) VALUES (?, ?, ?, ?)").run(profileId, kind, detail.slice(0, 200), now.toISOString());
}

/** Counts since a time, for /admin ("1 ukjent avvist denne uka"). Strangers count for every profile. */
export function eventCounts(db: DatabaseSync, profileId: string, sinceIso: string): Record<EventKind, number> {
  const out: Record<EventKind, number> = { stranger: 0, added: 0, removed: 0, linked: 0, unlinked: 0, not_text: 0, purged: 0 };
  const rows = db.prepare("SELECT kind, count(*) AS n FROM chat_event WHERE (profile_id = ? OR profile_id IS NULL) AND at >= ? GROUP BY kind")
    .all(profileId, sinceIso) as { kind: EventKind; n: number }[];
  for (const r of rows) out[r.kind] = r.n;
  return out;
}

/** Events not yet sent to the parent's Telegram, oldest first. */
export function unnotified(db: DatabaseSync, limit = 20): { id: number; profileId: string | null; kind: EventKind; detail: string }[] {
  return db.prepare("SELECT id, profile_id AS profileId, kind, detail, at FROM chat_event WHERE notified_at IS NULL AND gave_up_at IS NULL ORDER BY id LIMIT ?")
    .all(limit) as { id: number; profileId: string | null; kind: EventKind; detail: string; at: string }[];
}

/**
 * One more definite refusal telling the parent; at NOTICE_TRIES sending stops. A notice about
 * her list stays in /admin as "ikke varslet" (`notNotified`); the event itself is never deleted.
 */
export function noticeFailed(db: DatabaseSync, id: number, now: Date = new Date()): void {
  db.prepare(`UPDATE chat_event SET tries = tries + 1,
              gave_up_at = CASE WHEN tries + 1 >= ? THEN ? ELSE gave_up_at END WHERE id = ?`).run(NOTICE_TRIES, now.toISOString(), id);
}

/** Notices about her list (a contact added, linked or unlinked) are never dropped from view. */
export const KEPT_NOTICES: readonly EventKind[] = ["added", "linked", "unlinked"];

/**
 * Notices about her list the parent was never told on Telegram (still waiting, or refused five
 * times), for /admin's "ikke varslet". Only while his own Telegram is linked: without it nothing
 * is sent anyway, and /admin is where he looks.
 */
export function notNotified(db: DatabaseSync, profileId: string): { kind: EventKind; detail: string; at: string; stopped: boolean }[] {
  return (db.prepare(`SELECT kind, detail, at, gave_up_at FROM chat_event WHERE profile_id = ? AND notified_at IS NULL
                      AND kind IN ('added', 'linked', 'unlinked') ORDER BY id DESC LIMIT 50`)
    .all(profileId) as { kind: EventKind; detail: string; at: string; gave_up_at: string | null }[])
    .map((r) => ({ kind: r.kind, detail: r.detail, at: r.at, stopped: r.gave_up_at !== null }));
}

/** When the parent was last told about a stranger, for the once-an-hour summary. */
export function lastStrangerNotice(db: DatabaseSync): string | null {
  return (db.prepare("SELECT max(notified_at) AS at FROM chat_event WHERE kind = 'stranger' AND notified_at IS NOT NULL").get() as { at: string | null }).at;
}
export function markNotified(db: DatabaseSync, id: number, now: Date = new Date()): void {
  db.prepare("UPDATE chat_event SET notified_at = ? WHERE id = ?").run(now.toISOString(), id);
}

/* ── purge: the parent's, and nothing else deletes ─────────────────────── */

/**
 * Delete every message (and her unstarred recent texts) older than `before`, for one profile or
 * all. Backups keep what they copied; a purge does not reach them. Returns how many messages.
 */
export function purgeBefore(db: DatabaseSync, profileId: string | null, before: Date, now: Date = new Date()): number {
  if (Number.isNaN(before.getTime())) throw new Error("not a date");
  if (before.getTime() > now.getTime()) throw new Error("the date is in the future");
  const iso = before.toISOString();
  const who = profileId ? "AND profile_id = ?" : "";
  const args = profileId ? [iso, profileId] : [iso];
  db.exec("BEGIN");
  try {
    const n = Number(db.prepare(`DELETE FROM chat_message WHERE created_at < ? ${who}`).run(...args).changes);
    db.prepare(`DELETE FROM chat_recent WHERE used_at < ? AND starred = 0 ${who}`).run(...args);
    logEvent(db, profileId, "purged", `${n} meldinger eldre enn ${iso.slice(0, 10)}`, now);
    db.exec("COMMIT");
    return n;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** The oldest message kept, for /admin's purge line. */
export function oldestAt(db: DatabaseSync, profileId: string): string | null {
  return (db.prepare("SELECT min(created_at) AS at FROM chat_message WHERE profile_id = ?").get(profileId) as { at: string | null }).at;
}

/* ── the switch ───────────────────────────────────────────────────────── */

const ENABLED_KEY = "chatEnabled";
/**
 * Chat on her wall, the parent's switch (off by default). Kept under a profile_setting key that
 * no child route writes: /api/settings only takes the keys in settings.ts DEFAULTS.
 */
export const chatEnabled = (db: DatabaseSync, profileId: string): boolean => profileSettings(db, profileId)[ENABLED_KEY] === true;
export const setChatEnabled = (db: DatabaseSync, profileId: string, on: boolean): void => setProfileSettings(db, profileId, { [ENABLED_KEY]: on });

/** `pb chat purge --before <date> [--profile <id>]`: an adapter's rule, tested here. */
export function chatCommand(db: DatabaseSync, args: readonly string[], now: Date = new Date()): { ok: boolean; message: string } {
  const [action] = args;
  const opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  if (action !== "purge") return { ok: false, message: "Use: pb chat purge --before <YYYY-MM-DD> [--profile <id>]" };
  const raw = opt("--before");
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { ok: false, message: "--before needs a date, YYYY-MM-DD." };
  const [y, m, d] = raw.split("-").map(Number);
  const before = new Date(y, m - 1, d);
  const profile = opt("--profile") ?? null;
  try {
    const n = purgeBefore(db, profile, before, now);
    return { ok: true, message: `Deleted ${n} message(s) older than ${raw}${profile ? ` for ${profile}` : ""}. Old backups still hold them.` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
