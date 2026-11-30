/**
 * A school's ukeplan, read by position (plan §7).
 *
 * The plan arrives every two weeks as a PDF written in Word: a front page with the weeks'
 * topics and messages, then one page per week with a timetable grid (weekdays across, times
 * down, "Skoleslutt" at the bottom) and a homework table, and the goals last. pdftext.ts gives
 * every run of text with where it sits; this finds the tables by their landmarks — weekday
 * headers, time labels, "Lekser", "Temaer", "Beskjeder", "Mål" — and reads each cell by
 * position. Nothing here knows a school, a class or a name; those stay in the document.
 *
 * What it cannot place it leaves out rather than guesses: a page with no weekday header has no
 * timetable, and a plan with no timetable at all is reported as no plan.
 */
import type { TextItem } from "./pdftext.ts";

export interface Lesson {
  /** "08:30". */
  start: string;
  end: string;
  /** The cell's parts joined: "Lesekvart · Norsk". */
  title: string;
  parts: string[];
  /** A break (Lillefri, Storefri, Mat): drawn quieter, and never "the next lesson". */
  pause: boolean;
}

export interface PlanDay { date: string; week: number; lessons: Lesson[]; ends: string | null }
export interface Homework { week: number; due: string | null; weekly: boolean; text: string; optional: string | null }
export interface Row { subject: string; text: string }
export interface Message { text: string; event: { date: string; time: string | null; title: string } | null }

export interface Ukeplan {
  weeks: number[];
  days: PlanDay[];
  homework: Homework[];
  /** The standing instruction above the homework table ("Barna skal lese 15 minutter …"). */
  reading: string[];
  topics: Row[];
  goals: Row[];
  messages: Message[];
}

const DAYS = ["mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag", "søndag"];
const MONTHS = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];
const TIME = /^(\d{1,2})[.:](\d{2})$/;
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (h: number, m: number) => `${pad(h)}:${pad(m)}`;

// ── lines and cells ─────────────────────────────────────────────────
interface Line { page: number; x: number; y: number; right: number; size: number; bold: boolean; text: string; items: TextItem[] }

/** Runs on one baseline joined into a line, a space wherever the gap is wider than a kern. */
function lines(items: TextItem[]): Line[] {
  const sorted = [...items].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  const out: Line[] = [];
  for (const it of sorted) {
    const last = out.at(-1);
    const prev = last?.items.at(-1);
    const gap = prev ? it.x - (prev.x + prev.w) : 0;
    // A wide gap is the next table column; a smaller one where bold turns plain (or back) is a
    // label and its text ("Til tirsdag" | "Les stjerneteksten …"). Either starts a new line.
    const apart = gap > it.size * 1.2 || (gap > it.size * 0.4 && prev?.bold !== it.bold);
    if (last && prev && last.page === it.page && Math.abs(last.y - it.y) < Math.max(2, it.size * 0.3) && it.x >= prev.x && !apart) {
      const space = gap > it.size * 0.12 && !/\s$/.test(last.text) && !/^\s/.test(it.text);
      last.text += (space ? " " : "") + it.text;
      last.items.push(it);
      last.right = Math.max(last.right, it.x + it.w);
      last.bold &&= it.bold;
    } else {
      out.push({ page: it.page, x: it.x, y: it.y, right: it.x + it.w, size: it.size, bold: it.bold, text: it.text, items: [it] });
    }
  }
  for (const l of out) l.text = l.text.replace(/\s+/g, " ").trim();
  return out.filter((l) => l.text);
}

/**
 * A cell's lines as its parts. A line that starts in lower case, or follows one ending in a
 * hyphen, carries on the part before it ("Kunst og" + "håndverk"); one that starts with a
 * capital is a new part ("Lesekvart" then "Norsk").
 */
function parts(ls: Line[]): string[] {
  const out: string[] = [];
  for (const l of [...ls].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const prev = out.at(-1);
    if (prev !== undefined && /-$/.test(prev)) out[out.length - 1] = prev.slice(0, -1) + l.text;
    else if (prev !== undefined && /^\p{Ll}/u.test(l.text)) out[out.length - 1] = `${prev} ${l.text}`;
    else out.push(l.text);
  }
  return out;
}

// ── dates ───────────────────────────────────────────────────────────
/** "30.11" in the year that puts it nearest `now`, as "2026-11-30". */
function dateNear(day: number, month: number, now: Date): string {
  let best = "", dist = Infinity;
  for (const y of [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]) {
    const d = new Date(y, month - 1, day);
    const k = Math.abs(d.getTime() - now.getTime());
    if (k < dist) { dist = k; best = `${y}-${pad(month)}-${pad(day)}`; }
  }
  return best;
}

// ── the timetable on one page ───────────────────────────────────────
interface Grid { week: number; days: PlanDay[]; bottom: number; dates: string[] }

function grid(page: Line[], items: TextItem[], now: Date): Grid | null {
  // Weekday headers: three or more on one baseline.
  const heads = items.filter((i) => DAYS.includes(i.text.trim().toLowerCase()));
  const byY = new Map<number, TextItem[]>();
  for (const h of heads) {
    const key = [...byY.keys()].find((y) => Math.abs(y - h.y) < 3) ?? h.y;
    byY.set(key, [...(byY.get(key) ?? []), h]);
  }
  const row = [...byY.values()].find((r) => r.length >= 3);
  if (!row) return null;
  row.sort((a, b) => a.x - b.x);
  const headY = row[0].y;
  const centres = row.map((h) => h.x + h.w / 2);
  const step = (centres.at(-1)! - centres[0]) / Math.max(1, centres.length - 1);
  const bounds = centres.map((c, i) => [i ? (centres[i - 1] + c) / 2 : c - step / 2, i < centres.length - 1 ? (c + centres[i + 1]) / 2 : c + step / 2]);
  const colOf = (l: { x: number; right: number }) => {
    const mid = (l.x + l.right) / 2;
    return bounds.findIndex(([a, b]) => mid >= a && mid < b);
  };
  const left = bounds[0][0];

  const weekLine = page.filter((l) => l.y < headY).map((l) => /\buke\s*(\d{1,2})\b/i.exec(l.text)).find(Boolean);
  // The time column: labels left of the first weekday.
  const labels = page.filter((l) => l.right <= left + 2 && l.y > headY && (TIME.test(l.text) || /^skoleslutt/i.test(l.text)));
  const slutt = labels.find((l) => /^skoleslutt/i.test(l.text));
  const times = labels.filter((l) => l !== slutt).sort((a, b) => a.y - b.y);
  if (!times.length) return null;

  // A row may carry two labels close together ("10.45" over "11.15"), one for each line of its
  // cells ("Mat" over "Storefri"): two things, each starting at its own time.
  type R = { starts: string[]; top: number; labelY: number };
  const rows: R[] = [];
  for (const t of times) {
    const [, h, m] = TIME.exec(t.text)!;
    const last = rows.at(-1);
    if (last && t.y - last.labelY < t.size * 1.6) { last.starts.push(hhmm(+h, +m)); last.labelY = t.y; }
    else rows.push({ starts: [hhmm(+h, +m)], top: t.y - t.size * 1.1, labelY: t.y });
  }
  const bottom = slutt ? slutt.y - slutt.size * 1.1 : Math.max(...times.map((t) => t.y)) + 40;

  const cellsIn = (top: number, bot: number) => {
    const cols: Line[][] = centres.map(() => []);
    for (const l of page) {
      if (l.y <= top || l.y > bot || l.right <= left + 2) continue;
      const c = colOf(l);
      if (c >= 0) cols[c].push(l);
    }
    return cols.map(parts);
  };

  // Dates sit under the weekday names, above the first row.
  const dates = cellsIn(headY + 1, rows[0].top).map((p) => {
    const m = /(\d{1,2})\s*\.\s*(\d{1,2})/.exec(p.join(" "));
    return m ? dateNear(+m[1], +m[2], now) : "";
  });
  const ends = slutt ? cellsIn(slutt.y - slutt.size, slutt.y + slutt.size).map((p) => {
    const m = /(\d{1,2})\s*[.:]\s*(\d{2})/.exec(p.join(" "));
    return m ? hhmm(+m[1], +m[2]) : null;
  }) : centres.map(() => null);

  const grid = rows.map((r, i) => cellsIn(r.top, i < rows.length - 1 ? rows[i + 1].top : bottom));
  // Breaks, spelled however the week's plan spells them ("Lillefii" happens).
  const isPause = (p: string[]) => p.length > 0 && p.every((s) => /(fri|frukt|friminutt)\b|^mat\b|^lillef|^storef/iu.test(s));
  const week = weekLine ? Number(weekLine[1]) : 0;

  const days: PlanDay[] = centres.map((_, c) => {
    const lessons: Lesson[] = [];
    const add = (start: string, end: string, p: string[]) => {
      const title = p.join(" · ");
      const prev = lessons.at(-1);
      // The same subject in two rows running is one lesson.
      if (prev && prev.title === title && prev.end === start) { prev.end = end; return; }
      lessons.push({ start, end, title, parts: p, pause: isPause(p) });
    };
    rows.forEach((r, i) => {
      const p = grid[i][c];
      if (!p.length) return;
      const next = rows[i + 1]?.starts[0] ?? ends[c] ?? r.starts.at(-1)!;
      if (r.starts.length > 1 && p.length === r.starts.length) {
        p.forEach((part, k) => add(r.starts[k], r.starts[k + 1] ?? next, [part]));
      } else {
        add(r.starts[0], next, p);
      }
    });
    // The last lesson runs to the end of the day, whatever the next row's label says.
    const last = lessons.at(-1);
    if (last && ends[c] && last.end > ends[c]!) last.end = ends[c]!;
    if (last && ends[c] && !rows.some((r) => r.starts.includes(last.end))) last.end = ends[c]!;
    return { date: dates[c], week, lessons, ends: ends[c] };
  }).filter((d) => d.date);

  return { week, days, bottom, dates };
}

// ── labelled tables: Lekser, Temaer, Mål ────────────────────────────
/** Rows under a heading: a bold label on the left, the text to its right, until the next heading. */
function table(page: Line[], heading: RegExp, from = -Infinity): { head: Line; rows: { label: Line; text: string[] }[]; intro: string[] } | null {
  const head = page.find((l) => l.y > from && heading.test(l.text));
  if (!head) return null;
  const below = page.filter((l) => l.y > head.y + 1);
  const nextHead = below.find((l) => l.size >= head.size - 3 && l.bold && l.text.split(" ").length <= 4 && l.y > head.y + head.size);
  const body = below.filter((l) => !nextHead || l.y < nextHead.y - 1);
  if (!body.length) return { head, rows: [], intro: [] };
  // The label column: bold lines starting at the body's left edge, with text to their right.
  const leftEdge = Math.min(...body.map((l) => l.x));
  const labels = body.filter((l) => l.bold && l.x < leftEdge + 20 && body.some((o) => o !== l && o.x > l.right + 4 && Math.abs(o.y - l.y) < l.size));
  const rows = labels.map((label, i) => {
    const top = label.y - label.size * 0.9, bot = i < labels.length - 1 ? labels[i + 1].y - labels[i + 1].size * 0.9 : Infinity;
    const text = body.filter((l) => l !== label && l.x > label.x + 30 && l.y > top && l.y <= bot && !labels.includes(l));
    return { label, text: parts(text) };
  });
  const intro = labels.length ? body.filter((l) => l.y < labels[0].y - labels[0].size * 0.9).map((l) => l.text) : [];
  return { head, rows, intro };
}

// ── messages ────────────────────────────────────────────────────────
function bullets(page: Line[], items: TextItem[]): string[] {
  const head = page.find((l) => /^beskjeder$/i.test(l.text));
  if (!head) return [];
  const marks = items.filter((i) => i.page === head.page && i.y > head.y && /^[••●-]$/.test(i.text.trim())).sort((a, b) => a.y - b.y);
  const out: string[] = [];
  marks.forEach((m, i) => {
    const bot = marks[i + 1]?.y ?? m.y + 200;
    const ls = page.filter((l) => l.y >= m.y - 1 && l.y < bot - 1 && l.x >= m.x - 1);
    // The last bullet ends where the lines stop running on: a gap of more than two lines.
    const kept: Line[] = [];
    for (const l of ls.sort((a, b) => a.y - b.y)) {
      if (kept.length && l.y - kept.at(-1)!.y > l.size * 2.2) break;
      kept.push(l);
    }
    const text = kept.map((l) => l.text.replace(/^[••●]\s*/, "")).join(" ").replace(/\s+/g, " ").trim();
    if (text) out.push(text);
  });
  return out;
}

const cap = (s: string) => s.charAt(0).toLocaleUpperCase("nb") + s.slice(1);

/** "Turdag mandag 7. desember …" → an event on that day; "… klokken 17.00" gives it a time. */
export function eventIn(text: string, now: Date): Message["event"] {
  const re = new RegExp(`\\b(${DAYS.join("|")})\\s+(\\d{1,2})\\.\\s*(${MONTHS.join("|")})(?:\\s+(?:klokken|kl\\.?)\\s*(\\d{1,2})[.:](\\d{2}))?`, "i");
  const m = re.exec(text);
  if (!m) return null;
  const month = MONTHS.indexOf(m[3].toLowerCase()) + 1;
  const title = cap(text.slice(0, m.index).replace(/^\s*(husk|nb!?|minner om|påminnelse:?)\s+/i, "").replace(/[\s,.:]+$/, "").trim()) || cap(m[1]);
  return { date: dateNear(+m[2], month, now), time: m[4] ? hhmm(+m[4], +m[5]) : null, title };
}

// ── the whole plan ──────────────────────────────────────────────────
export function parseUkeplan(items: TextItem[], now: Date = new Date()): Ukeplan | null {
  const all = lines(items);
  const plan: Ukeplan = { weeks: [], days: [], homework: [], reading: [], topics: [], goals: [], messages: [] };
  const pagesN = Math.max(-1, ...items.map((i) => i.page)) + 1;

  for (let p = 0; p < pagesN; p++) {
    const page = all.filter((l) => l.page === p);
    const its = items.filter((i) => i.page === p);
    const g = grid(page, its, now);
    if (g) {
      if (g.week && !plan.weeks.includes(g.week)) plan.weeks.push(g.week);
      plan.days.push(...g.days);
      const lek = table(page, /^lekser\b/i, g.bottom);
      if (lek) {
        for (const r of plan.reading.length ? [] : lek.intro) plan.reading.push(r);
        for (const r of lek.rows) {
          const label = r.label.text.toLowerCase();
          const day = DAYS.findIndex((d) => label.includes(d));
          const due = day >= 0 ? g.dates[day] || null : null;
          const joined = r.text.join(" ").replace(/\s+/g, " ").trim();
          const [main, opt] = joined.split(/\s*Valgfritt:\s*/i);
          plan.homework.push({ week: g.week, due, weekly: /ukelekse/i.test(label), text: main.trim(), optional: opt?.trim() || null });
        }
      }
    }
    const rows = (re: RegExp) => (table(page, re)?.rows ?? []).map((r) => ({ subject: r.label.text, text: r.text.join(" · ") }));
    plan.topics.push(...rows(/^temaer$/i));
    plan.goals.push(...rows(/^mål$/i));
    for (const b of bullets(page, its)) plan.messages.push({ text: b, event: eventIn(b, now) });
  }
  if (!plan.days.length) return null;
  plan.days.sort((a, b) => a.date.localeCompare(b.date));
  plan.reading = [plan.reading.join(" ").replace(/\s+/g, " ").trim()].filter(Boolean);
  return plan;
}
