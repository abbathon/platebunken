/**
 * Chat's routes (docs/plans/2026-12-12-kiosk-chat.md): her wall's, and the parent's /admin →
 * Meldinger. Their own file, called from one line in app.ts, like herRoutes.ts.
 *
 * Her side has two modes:
 *   - **Chat**: the parent's switch is on, her kiosk has its device secret (device.ts), and this
 *     request carries it. She sees her contacts, her threads, her presets, and she writes.
 *   - **Note** (everything else): she sees what Pappa writes to her, read aloud as the note always
 *     was, and nothing else. No contacts, no sending, no other thread.
 *
 * What she never gets: whether an adult has read anything, a count, "typing". The adult's side
 * (/admin) sees "hørt" and "lest opp", as with the note.
 *
 * Every route here is her home only (home.ts); a profile without Veggen gets 403.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import type { Profile } from "../store/profiles.ts";
import {
  CHAT_TEXT_MAX, addContact, chatEnabled, contact, contacts, ensureChat, eventCounts, latestId, markHeard, message,
  newEnrolCode, newestUnheard, notNotified, oldestAt, parentContact, presets, purgeBefore, receive, recents, recordSpoken, removeContact, savePresets,
  sendFromWall, setChatEnabled, since, speechFor, starRecent, thread, tickTodo, todos, unlinkTelegram, updateContact, type Message,
} from "../store/chat.ts";
import { announce, noteLevel, type SpeechVoice } from "./speech.ts";
import { homeFor } from "./home.ts";
import { body, json } from "./http.ts";
import { deviceOk, deviceSecretSet } from "./device.ts";
import { config } from "./config.ts";
import { machinesNow } from "./machine.ts";
import { commandState, queueCommand } from "./kioskCommands.ts";

export const isChatRoute = (route: string): boolean => route === "/api/chat" || route.startsWith("/api/chat/");

/** The wall's day: a message may wake her screen from 07 to 19, the note's read-aloud window. */
export const WAKE_FROM_H = 7;
export const WAKE_TO_H = 19;
export const inWakeHours = (d: Date) => d.getHours() >= WAKE_FROM_H && d.getHours() < WAKE_TO_H;
/** How long a chat wake waits for the kiosk to take it: a message at 18:59 must not light the room at 19:05. */
export const WAKE_TTL_MS = 2 * 60_000;

const localDay = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * Note mode (no chat, or no device cookie): what the note always was, and no more. Pappa's
 * messages to her from today only, so a guest's phone on the Wi-Fi reads no history. Reading
 * one aloud also keeps the note's hours (07–19), checked here and not only on the page.
 */
export function noteModeShows(m: Pick<Message, "contactId" | "direction" | "createdAt">, parentId: string | null, now: Date, forSpeech = false): boolean {
  if (!parentId || m.contactId !== parentId || m.direction !== "in") return false;
  if (localDay(new Date(m.createdAt)) !== localDay(now)) return false;
  return !forSpeech || inWakeHours(now);
}

/**
 * A message reached her: wake her screen (the kiosk's `wake` command) if chat is on for her and
 * it is the wall's day. At night it waits, silent. Never over a command the parent queued.
 */
export function wakeFor(db: DatabaseSync, profileId: string, now = new Date()): boolean {
  if (!chatEnabled(db, profileId) || !deviceSecretSet(db, profileId) || !inWakeHours(now)) return false;
  const k = machinesNow(now.getTime()).find((m) => m.kiosk && (m.profile ?? config.profile.id) === profileId)?.kiosk;
  if (!k || commandState(k, now.getTime())?.state === "waiting") return false;
  // Two minutes, but never past the end of the wall's day.
  const dayEnds = new Date(now); dayEnds.setHours(WAKE_TO_H, 0, 0, 0);
  queueCommand(k, "wake", now.getTime(), Math.min(WAKE_TTL_MS, dayEnds.getTime() - now.getTime()));
  return true;
}

export interface ChatCtx {
  db: DatabaseSync;
  req: IncomingMessage;
  res: ServerResponse;
  route: string;
  method: string;
  profile: Profile;
  player: () => string;
  ceiling: () => number;
  ma: () => Promise<Pick<MassClient, "command"> | null>;
  speech: { configured: boolean; audioUrl(text: string, voice?: SpeechVoice | null): Promise<string | null> };
  voice: SpeechVoice | null;
  telegram: { configured: boolean; link(code: string): string | null };
  /** A message reached her (wakeFor, in app.ts). */
  incoming: (profileId: string) => void;
}

/** What her wall gets of a message: no delivery, no "seen". */
const wire = (m: Message) => ({ id: m.id, contactId: m.contactId, mine: m.direction === "out", text: m.text, at: m.createdAt, heard: m.direction === "in" ? m.heardAt !== null : true });
/** What /admin gets: everything, for the parent. */
const wireParent = (m: Message) => ({ ...wire(m), via: m.via, deliveredAt: m.deliveredAt, gaveUpAt: m.gaveUpAt, heardAt: m.heardAt, spoken: m.spoken });

const playingOf = (v: unknown): { artist: string; title: string } | null => {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const s = (x: unknown) => (typeof x === "string" ? x.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 120) : "");
  const artist = s(o.artist), title = s(o.title);
  return artist || title ? { artist, title } : null;
};

export async function handleChat(c: ChatCtx): Promise<boolean> {
  const { db, req, res, route, method, profile } = c;
  const pid = profile.id;

  /* ── her wall ─────────────────────────────────────────────────────── */
  if (isChatRoute(route)) {
    if (homeFor(profile) !== "veggen") return json(res, 403, { ok: false, error: "not on this wall" }), true;
    ensureChat(db, pid);
    /** Chat is on for her: the parent's switch, and her kiosk's device secret set. */
    const on = chatEnabled(db, pid) && deviceSecretSet(db, pid);
    /** And this request carries the secret: her own kiosk. */
    const full = on && deviceOk(db, pid, req);
    const dad = parentContact(db, pid);
    const now = new Date();
    /** In note mode she sees only what Pappa wrote to her today. */
    const visible = (m: Message) => full || noteModeShows(m, dad?.id ?? null, now);
    /** Changing anything (heard, read aloud): with chat on, only her kiosk; else today's from Pappa. */
    const mayTouch = (m: Message, speech: boolean) => full || (!on && noteModeShows(m, dad?.id ?? null, now, speech));

    if (route === "/api/chat" && method === "GET") {
      const list = full ? contacts(db, pid).filter((x) => x.live) : dad ? [dad] : [];
      const unheard = full ? newestUnheard(db, pid) : dad ? newestUnheard(db, pid, dad.id) : null;
      const newest = unheard && visible(unheard) ? unheard : null;
      return json(res, 200, {
        chat: full,
        contacts: list.map((x) => ({ id: x.id, label: x.label, colour: x.colour })),
        presets: full ? presets(db, pid).map((p) => ({ id: p.id, contactId: p.contactId, group: p.group, text: p.text, request: p.request, music: p.music })) : [],
        recents: full ? recents(db, pid).map((r) => ({ text: r.text, starred: r.starred })) : [],
        latest: latestId(db, pid),
        newest: newest ? wire(newest) : null,
      }), true;
    }
    if (route === "/api/chat/since" && method === "GET") {
      const after = Number(new URL(req.url ?? "/", "http://x").searchParams.get("after") ?? 0);
      const got = since(db, pid, after);
      return json(res, 200, { chat: full, latest: got.length ? got[got.length - 1].id : Math.max(after, 0), messages: got.filter(visible).map(wire) }), true;
    }
    if (route === "/api/chat/thread" && method === "GET") {
      const q = new URL(req.url ?? "/", "http://x").searchParams;
      const who = q.get("contact") ?? "";
      const before = Number(q.get("before")) || undefined;
      return json(res, 200, { messages: thread(db, pid, who, { before, limit: 300 }).filter(visible).map(wire) }), true;
    }
    if (route === "/api/chat/send" && method === "POST") {
      if (!full) return json(res, 403, { ok: false, reason: "off" }), true;
      const p = await body(req, 64 * 1024);
      const out = sendFromWall(db, pid, { contactId: p.contactId, presetId: p.presetId, text: p.text, playing: playingOf(p.playing) });
      // Her message always shows as sent; delivery is the worker's, and only /admin sees a failure.
      return json(res, out.ok ? 200 : 400, out.ok ? { ok: true, message: wire(out.message), request: out.todo !== null } : out), true;
    }
    if (route === "/api/chat/heard" && method === "POST") {
      const p = await body(req);
      const m = message(db, pid, Number(p.upTo) || 0);
      if (!m || m.direction !== "in" || !mayTouch(m, false)) return json(res, 200, { ok: false }), true;
      // In note mode only that one message: nothing older is reachable from a guest's phone.
      return json(res, 200, { ok: true, n: markHeard(db, pid, m.contactId, m.id, now, full ? undefined : m.id) }), true;
    }
    if (route === "/api/chat/star" && method === "POST") {
      if (!full) return json(res, 403, { ok: false }), true;
      const p = await body(req);
      return json(res, 200, { ok: starRecent(db, pid, p.text, p.on === true) }), true;
    }
    /**
     * Les opp: Piper through HA, played by MA as an announcement on her speaker, at her volume
     * step and never under 2 of 7 (the note's path, speech.ts). Always a 200; /admin reads `spoken`.
     */
    if (route === "/api/chat/speak" && method === "POST") {
      const p = await body(req);
      const m = message(db, pid, Number(p.id) || 0);
      if (!m || m.direction !== "in" || !mayTouch(m, true)) return json(res, 200, { ok: false }), true;
      const out = c.player();
      const client = out ? await c.ma() : null;
      if (!client) return json(res, 200, { ok: false }), true;
      const from = contact(db, pid, m.contactId)?.label ?? "";
      const url = await c.speech.audioUrl(speechFor(m, from), c.voice);
      const ok = url !== null && await announce(client, out, url, noteLevel(p.step, p.steps, c.ceiling()));
      recordSpoken(db, pid, m.id, ok);
      if (ok) markHeard(db, pid, m.contactId, m.id, now, full ? undefined : m.id);
      return json(res, 200, { ok }), true;
    }
    return false;
  }

  /* ── the parent's /admin → Meldinger ──────────────────────────────── */
  if (!route.startsWith("/api/review/chat")) return false;
  if (homeFor(profile) !== "veggen") return json(res, 409, { ok: false, error: "this profile has no wall for messages" }), true;
  ensureChat(db, pid);
  const fail = (e: unknown) => json(res, 400, { ok: false, error: (e as Error).message });

  if (route === "/api/review/chat" && method === "GET") {
    const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const all = contacts(db, pid);
    return json(res, 200, {
      enabled: chatEnabled(db, pid),
      device: deviceSecretSet(db, pid),
      telegram: c.telegram.configured,
      speech: c.speech.configured,
      contacts: all.map((x) => {
        const last = thread(db, pid, x.id, { limit: 1 })[0];
        return { id: x.id, label: x.label, colour: x.colour, parent: x.parent, telegram: x.telegram, live: x.live, last: last ? wireParent(last) : null };
      }),
      presets: presets(db, pid),
      todos: todos(db, pid),
      events: eventCounts(db, pid, week),
      notNotified: notNotified(db, pid),
      oldest: oldestAt(db, pid),
    }), true;
  }
  if (route === "/api/review/chat/enabled" && method === "PUT") {
    setChatEnabled(db, pid, (await body(req)).on === true);
    return json(res, 200, { ok: true, enabled: chatEnabled(db, pid), device: deviceSecretSet(db, pid) }), true;
  }
  if (route === "/api/review/chat/thread" && method === "GET") {
    const q = new URL(req.url ?? "/", "http://x").searchParams;
    const before = Number(q.get("before")) || undefined;
    return json(res, 200, { messages: thread(db, pid, q.get("contact") ?? "", { before, limit: 300 }).map(wireParent) }), true;
  }
  /** Pappa writes to her from /admin: always as the parent contact, never as anyone else. */
  if (route === "/api/review/chat/send" && method === "POST") {
    const dad = parentContact(db, pid);
    if (!dad) return json(res, 409, { ok: false, error: "no parent on her list" }), true;
    const p = await body(req, 64 * 1024);
    const text = String(p.text ?? "");
    if (text.length > CHAT_TEXT_MAX) return json(res, 400, { ok: false, error: `at most ${CHAT_TEXT_MAX} characters` }), true;
    const r = receive(db, pid, dad.id, text, "admin");
    if (!r.ok) return json(res, 400, { ok: false, error: r.reason }), true;
    c.incoming(pid);
    return json(res, 200, { ok: true, message: wireParent(r.message) }), true;
  }
  if (route === "/api/review/chat/contacts" && method === "POST") {
    try {
      const p = await body(req);
      const added = addContact(db, pid, { label: p.label, colour: p.colour });
      const code = newEnrolCode(db, pid, added.id);
      return json(res, 200, { ok: true, contact: added, link: c.telegram.link(code.code), code: code.code, expiresAt: code.expiresAt }), true;
    } catch (e) { return fail(e), true; }
  }
  if (route === "/api/review/chat/contacts" && method === "PUT") {
    try {
      const p = await body(req);
      const got = updateContact(db, pid, String(p.id ?? ""), { label: p.label, colour: p.colour });
      return json(res, got ? 200 : 404, { ok: !!got, contact: got }), true;
    } catch (e) { return fail(e), true; }
  }
  /** "Koble fra": the contact's Telegram chat is forgotten; a new link can then be made. */
  if (route === "/api/review/chat/contacts/unlink" && method === "POST") {
    return json(res, 200, { ok: unlinkTelegram(db, pid, String((await body(req)).id ?? "")) }), true;
  }
  if (route === "/api/review/chat/contacts/remove" && method === "POST") {
    const id = String((await body(req)).id ?? "");
    if (contact(db, pid, id)?.parent) return json(res, 409, { ok: false, error: "the parent stays on her list" }), true;
    return json(res, 200, { ok: removeContact(db, pid, id) }), true;
  }
  /** A fresh one-time join link for a contact (ten minutes). */
  if (route === "/api/review/chat/enrol" && method === "POST") {
    try {
      const code = newEnrolCode(db, pid, String((await body(req)).id ?? ""));
      return json(res, 200, { ok: true, link: c.telegram.link(code.code), code: code.code, expiresAt: code.expiresAt }), true;
    } catch (e) { return fail(e), true; }
  }
  if (route === "/api/review/chat/presets" && method === "PUT") {
    try {
      const p = await body(req, 64 * 1024);
      if (!Array.isArray(p.presets)) return json(res, 400, { ok: false, error: "presets: a list" }), true;
      return json(res, 200, { ok: true, presets: savePresets(db, pid, p.presets as Record<string, unknown>[]) }), true;
    } catch (e) { return fail(e), true; }
  }
  if (route === "/api/review/chat/todo" && method === "POST") {
    const p = await body(req);
    return json(res, 200, { ok: tickTodo(db, pid, Number(p.id) || 0, p.done === true) }), true;
  }
  /** "Slett meldinger eldre enn …": the page asks twice; the server takes a date and `confirm`. */
  if (route === "/api/review/chat/purge" && method === "POST") {
    const p = await body(req);
    const raw = String(p.before ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || p.confirm !== true) return json(res, 400, { ok: false, error: "before: YYYY-MM-DD, and confirm" }), true;
    const [y, m, d] = raw.split("-").map(Number);
    try {
      return json(res, 200, { ok: true, deleted: purgeBefore(db, pid, new Date(y, m - 1, d)) }), true;
    } catch (e) { return fail(e), true; }
  }
  return false;
}
