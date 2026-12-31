/**
 * Her school plan as Home Assistant sends it (server/haBridge.ts, `platebunken/<id>/school/plan`, retained):
 * the whole list each time, from the school's own week plan ("plan") or, until that has come, from the
 * timetable in the school's app ("timetable"), which is less exact. Beside it stands the PDF a parent may
 * upload (ukeplan.ts), with homework and topics; `planFor` lays the two together for her wall.
 *
 * What is not known is left out, never guessed: a day without lessons and without a reason is no day off,
 * gym and trip are said only when the school's own plan says so, and a list nobody has read anew for
 * FRESH_DAYS is not shown. Kept like the uploaded one, a row in `profile_setting` the child cannot write.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";
import { storedUkeplan, type StoredUkeplan } from "./ukeplan.ts";
import type { Lesson, PlanDay } from "../ukeplan/parse.ts";

const KEY = "skoleplan";
const DAY = 86_400_000;
/** The school's app is read once a week; two readings missed and the plan is too old to trust. */
export const FRESH_DAYS = 14;
/** Days that have been, for the week view: the sender leaves them out as they pass. */
const KEEP_DAYS = 7;
const MAX_BYTES = 64 * 1024, MAX_DAYS = 60, MAX_LESSONS = 20;
/** A gap this long between two lessons is a break. */
const BREAK_MIN = 5;

export interface SchoolDay extends PlanDay {
  source: "plan" | "timetable";
  /** Only from the school's own plan; absent is "not known". */
  gym?: boolean;
  trip?: boolean;
  /** A sure day off, in the plan's own word ("Plandag"). */
  off?: string;
}
export interface Skoleplan { days: SchoolDay[]; updatedAt: string }
/** What her wall gets: the uploaded plan's shape, its days with what the school's plan adds. */
export type WallPlan = Omit<StoredUkeplan, "days"> & { days: (PlanDay & Partial<SchoolDay>)[] };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
const isTime = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const word = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** A real date, "2027-01-04". */
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v;

function weekOfDate(date: string): number {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); // its Thursday
  return Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY + 0.5) / 7);
}

/** The long name of a subject, as a child says it. */
const title = (s: string) => (/^kristendom|\bKRLE\b/i.test(s) ? "KRLE" : s);

/** Lessons in order; two of the same without a break are one, and a gap is a break. */
function lessonsOf(raw: unknown): Lesson[] {
  const all = (Array.isArray(raw) ? raw.slice(0, MAX_LESSONS) : []).flatMap((l) => {
    const name = title(word(l?.subject, 80));
    return name && isTime(l.from) && isTime(l.to) && l.from < l.to ? [{ start: l.from as string, end: l.to as string, title: name, parts: [name], pause: false }] : [];
  }).sort((a, b) => a.start.localeCompare(b.start));
  const out: Lesson[] = [];
  for (const l of all) {
    const last = out.at(-1), gap = last ? mins(l.start) - mins(last.end) : 0;
    if (last && gap >= BREAK_MIN) out.push({ start: last.end, end: l.start, title: "Pause", parts: ["Pause"], pause: true });
    else if (last && last.title === l.title) { if (l.end > last.end) last.end = l.end; continue; }
    out.push(l);
  }
  return out;
}

/** What HA sent, or null when it is not a plan: then the one we have stands. */
export function readSkoleplan(payload: string): Skoleplan | null {
  if (Buffer.byteLength(payload) > MAX_BYTES) return null;
  let p: any;
  try { p = JSON.parse(payload); } catch { return null; }
  const at = typeof p?.updated === "string" && /(Z|[+-]\d\d:?\d\d)$/.test(p.updated) ? Date.parse(p.updated) : NaN;
  if (p?.v !== 1 || !Array.isArray(p.days) || !Number.isFinite(at)) return null;
  const days = new Map<string, SchoolDay>();
  for (const d of p.days.slice(0, MAX_DAYS)) {
    if (!isDate(d?.date)) continue;
    const plan = d.source === "plan", off = plan ? word(d.off, 40) : "", lessons = off ? [] : lessonsOf(d.lessons);
    if (!off && !lessons.length) continue; // "no lessons listed" is not a day off
    days.set(d.date, {
      date: d.date, week: weekOfDate(d.date), lessons, ends: off ? null : lessons.at(-1)!.end, source: plan ? "plan" : "timetable",
      ...(off ? { off } : {}), ...(plan && !off && typeof d.gym === "boolean" ? { gym: d.gym } : {}), ...(plan && !off && typeof d.trip === "boolean" ? { trip: d.trip } : {}),
    });
  }
  return { days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)), updatedAt: new Date(at).toISOString() };
}

export function skoleplan(db: DatabaseSync, profileId: string): Skoleplan | null {
  const v = profileSettings(db, profileId)[KEY] as Skoleplan | null | undefined;
  return v && typeof v === "object" && Array.isArray(v.days) ? v : null;
}

/** Keep the new list, and of the old one only the days that have been. null: there is no plan any more. */
export function saveSkoleplan(db: DatabaseSync, profileId: string, plan: Skoleplan | null, now: Date = new Date()): void {
  const today = iso(now), oldest = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - KEEP_DAYS));
  const before = skoleplan(db, profileId);
  const sent = new Set(plan?.days.map((d) => d.date));
  const next = plan && {
    days: [...(before?.days ?? []).filter((d) => d.date < today && !sent.has(d.date)), ...plan.days].filter((d) => d.date >= oldest).sort((a, b) => a.date.localeCompare(b.date)),
    updatedAt: plan.updatedAt,
  };
  // The broker says it again at every reconnect.
  if (JSON.stringify(next) !== JSON.stringify(before)) setProfileSettings(db, profileId, { [KEY]: next });
}

/** For the parent: what has come, and whether it is too old to be shown. */
export function skoleplanStatus(db: DatabaseSync, profileId: string, now: Date = new Date()): { updatedAt: string; to: string | null; planTo: string | null; old: boolean } | null {
  const p = skoleplan(db, profileId);
  return p && {
    updatedAt: p.updatedAt, to: p.days.at(-1)?.date ?? null,
    planTo: p.days.findLast((d) => d.source === "plan")?.date ?? null, old: now.getTime() - Date.parse(p.updatedAt) > FRESH_DAYS * DAY,
  };
}

/**
 * The plan for her wall. In a week the parent has uploaded, that PDF's days stand (it has the breaks
 * and the homework), and the school's plan adds gym, trip and days off; the less exact timetable adds
 * nothing there. Every other week is the list from Home Assistant.
 */
export function planFor(db: DatabaseSync, profileId: string, now: Date = new Date()): WallPlan | null {
  const own = storedUkeplan(db, profileId), sent = skoleplan(db, profileId);
  if (!sent?.days.length || skoleplanStatus(db, profileId, now)!.old) return own;
  // A week number comes again next year: a week is known by its Monday.
  const monday = (date: string) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  const uploaded = new Set(own?.days.map((d) => monday(d.date)));
  const days = new Map<string, PlanDay & Partial<SchoolDay>>((own?.days ?? []).map((d) => [d.date, d]));
  for (const d of sent.days) {
    const have = days.get(d.date);
    if (!uploaded.has(monday(d.date))) days.set(d.date, d);
    else if (d.source === "plan") days.set(d.date, have && !d.off ? { ...have, ...(d.gym !== undefined && { gym: d.gym }), ...(d.trip !== undefined && { trip: d.trip }) } : d);
  }
  const all = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  return {
    ...(own ?? { homework: [], reading: [], topics: [], goals: [], messages: [], events: [], updatedAt: sent.updatedAt }),
    weeks: [...new Set(all.map((d) => d.week))], days: all,
  };
}
