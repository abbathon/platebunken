/**
 * The parent's note on her wall, read aloud (docs/plans/2026-11-29-studio-and-sibling.md §7b).
 *
 * One note per profile at a time: a new one replaces it, and it is gone at local midnight
 * (the server's TZ). Kept in profile_setting like her practice rounds, because it is a small
 * piece of state per child and never a record worth keeping: tomorrow it is simply not there.
 *
 * `heardAt` is when she heard or opened it (the "new" mark goes); `spoken` is the last try at
 * reading it aloud, so /admin can say "ikke lest opp".
 */
import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { profileSettings, setProfileSettings } from "./profiles.ts";

const KEY = "note";
export const NOTE_MAX = 200;
export const FROM_MAX = 30;

export interface Note {
  id: string;
  text: string;
  from: string | null;
  setAt: string;
  heardAt: string | null;
  spoken: { at: string; ok: boolean } | null;
}

const localDay = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

function stored(db: DatabaseSync, profileId: string): Note | null {
  const v = profileSettings(db, profileId)[KEY] as Note | null | undefined;
  return v && typeof v === "object" && typeof v.id === "string" ? v : null;
}

/** Today's note, or null. Yesterday's is null even before anything has cleared it. */
export function currentNote(db: DatabaseSync, profileId: string, now: Date = new Date()): Note | null {
  const n = stored(db, profileId);
  return n && localDay(new Date(n.setAt)) === localDay(now) ? n : null;
}

/** Set (or, with empty text, clear) the note. Throws on a note too long or a strange sender. */
export function setNote(
  db: DatabaseSync, profileId: string, input: { text: string; from: string | null }, now: Date = new Date(),
): Note | null {
  const text = tidy(input.text ?? "");
  const from = tidy(input.from ?? "") || null;
  if (text.length > NOTE_MAX) throw new Error(`note too long (${text.length} > ${NOTE_MAX})`);
  if (from && (from.length > FROM_MAX || /[<>{}]/.test(from))) throw new Error("sender not allowed");
  const note: Note | null = text ? { id: randomUUID(), text, from, setAt: now.toISOString(), heardAt: null, spoken: null } : null;
  setProfileSettings(db, profileId, { [KEY]: note });
  return note;
}

function update(db: DatabaseSync, profileId: string, id: string, now: Date, patch: Partial<Note>): boolean {
  const n = currentNote(db, profileId, now);
  if (!n || n.id !== id) return false;
  setProfileSettings(db, profileId, { [KEY]: { ...n, ...patch } });
  return true;
}

export const markHeard = (db: DatabaseSync, profileId: string, id: string, now: Date = new Date()) =>
  update(db, profileId, id, now, { heardAt: now.toISOString() });

export const recordSpoken = (db: DatabaseSync, profileId: string, id: string, ok: boolean, now: Date = new Date()) =>
  update(db, profileId, id, now, { spoken: { at: now.toISOString(), ok } });

/**
 * What the voice says: "Melding fra pappa." and the note exactly as written, without emoji
 * (a voice reading "red heart" out loud is not what anyone meant).
 */
export function speechText(n: Pick<Note, "text" | "from">): string {
  const plain = (s: string) => tidy(s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, ""));
  const body = plain(n.text);
  if (!body) return "";
  return n.from ? `Melding fra ${plain(n.from)}. ${body}` : body;
}
