/**
 * Her school plan, as the parent last gave it (plan §7): read from the school's PDF by
 * src/ukeplan/, kept here as one JSON row in `profile_setting` under a key DEFAULTS does not have
 * (server/settings.ts), so the child's settings screen can never write it. No migration: the
 * table exists since v7.
 *
 * Plans come every two weeks and overlap the one before. A new plan is the truth for the weeks
 * it covers and leaves the others alone; days more than three weeks past are forgotten, and an
 * event is kept until its day has gone.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";
import type { Homework, Message, PlanDay, Row, Ukeplan } from "../ukeplan/parse.ts";

const KEY = "ukeplan";
const KEEP_DAYS = 21;

export interface StoredUkeplan {
  weeks: number[];
  days: PlanDay[];
  homework: Homework[];
  reading: string[];
  topics: Row[];
  goals: Row[];
  /** The latest plan's messages, as written. */
  messages: string[];
  /** Dated things from every plan, until they have happened. */
  events: NonNullable<Message["event"]>[];
  updatedAt: string;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function storedUkeplan(db: DatabaseSync, profileId: string): StoredUkeplan | null {
  const v = profileSettings(db, profileId)[KEY];
  return v && typeof v === "object" && Array.isArray((v as StoredUkeplan).days) ? (v as StoredUkeplan) : null;
}

export function saveUkeplan(db: DatabaseSync, profileId: string, plan: Ukeplan, now: Date = new Date()): StoredUkeplan {
  const before = storedUkeplan(db, profileId);
  const covered = new Set(plan.weeks);
  const oldest = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - KEEP_DAYS));
  const today = iso(now);

  const days = [...(before?.days ?? []).filter((d) => !covered.has(d.week)), ...plan.days]
    .filter((d) => d.date >= oldest)
    .sort((a, b) => a.date.localeCompare(b.date));
  const weeks = [...new Set(days.map((d) => d.week))].sort((a, b) => a - b);
  const homework = [...(before?.homework ?? []).filter((h) => !covered.has(h.week)), ...plan.homework]
    .filter((h) => weeks.includes(h.week));
  const seen = new Set<string>();
  const events = [...plan.messages.map((m) => m.event).filter((e): e is NonNullable<typeof e> => !!e), ...(before?.events ?? [])]
    .filter((e) => e.date >= today && !seen.has(`${e.date}|${e.title}`) && seen.add(`${e.date}|${e.title}`))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));

  const stored: StoredUkeplan = {
    weeks, days, homework, events,
    reading: plan.reading, topics: plan.topics, goals: plan.goals,
    messages: plan.messages.map((m) => m.text),
    updatedAt: now.toISOString(),
  };
  setProfileSettings(db, profileId, { [KEY]: stored });
  return stored;
}
