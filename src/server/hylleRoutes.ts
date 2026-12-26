/**
 * `/api/review/hylle`: the parent fills the week's shelf (store/hylle.ts) in /admin → Uke. What the plan speaks
 * of is found by our own table (ukeplan/emner.ts), without asking anybody; the encyclopedia and the dictionary
 * are asked only by the three POSTs, each a button the parent presses.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { MAX_ARTICLES, MAX_GAMES, hasGame, putShelf, shelfOf } from "../store/hylle.ts";
import { storedUkeplan } from "../store/ukeplan.ts";
import { weeksToConfirm } from "../store/ukas.ts";
import { emnerI, SPILLNAVN } from "../ukeplan/emner.ts";
import { gaateFor } from "../ukeplan/gaater.ts";
import { isWord, WORDS_MAX } from "../ukeplan/ukas.ts";
import { body, json } from "./http.ts";
import { betydninger, erId, finnArtikler, lesArtikkel, type Artikkel } from "./oppslag.ts";

export const isHylleRoute = (route: string): boolean => /^\/api\/review\/hylle(?:\/(?:finn|les|ord))?$/.test(route);
const AWAY = "Fikk ikke svar akkurat nå. Prøv igjen om litt.";

export async function handleHylle(c: { db: DatabaseSync; req: IncomingMessage; res: ServerResponse; route: string; method: string; profileId: string; get?: typeof fetch }): Promise<void> {
  const { db, req, res, route, method, profileId, get = fetch } = c;
  const weeks = () => {
    const plan = storedUkeplan(db, profileId);
    return weeksToConfirm(db, profileId).map((w) => {
      // The plan's topics and goals stand for all its weeks; the homework has its own.
      const rader = plan && w.planned ? [...plan.topics, ...plan.goals, ...plan.homework.filter((h) => h.week === w.week).map((h) => ({ subject: "Lekser", text: h.text }))] : [];
      return { monday: w.monday, week: w.week, planned: w.planned, words: w.confirmed?.words ?? [], shelf: shelfOf(db, profileId, w.monday),
        found: emnerI(rader).map((f) => ({ ...f, spill: f.spill.filter((g) => hasGame(db, profileId, g)) })).filter((f) => f.artikkel || f.spill.length) };
    });
  };
  const answer = () => json(res, 200, { ok: true, weeks: weeks(), games: Object.entries(SPILLNAVN).filter(([id]) => hasGame(db, profileId, id)).map(([id, navn]) => ({ id, navn })), max: { articles: MAX_ARTICLES, games: MAX_GAMES } });
  if (route === "/api/review/hylle" && method === "GET") return answer();
  if (route === "/api/review/hylle" ? method !== "PUT" : method !== "POST") return json(res, 405, { ok: false, error: "method" });
  const p = await body(req, 16_384);
  try {
    if (route.endsWith("/finn")) return json(res, 200, { ok: true, hits: await finnArtikler(String(p.q ?? ""), get) });
    if (route.endsWith("/les")) { const a = erId(p.id) ? await lesArtikkel(p.id, get) : null; return a ? json(res, 200, { ok: true, article: a }) : json(res, 404, { ok: false, error: "Fant ikke artikkelen." }); }
    if (route.endsWith("/ord")) {
      const words = (Array.isArray(p.words) ? p.words : []).filter((w): w is string => typeof w === "string" && isWord(w)).slice(0, WORDS_MAX), out: Record<string, string[]> = {};
      // One word at a time: it is somebody's free service. Our own riddle stands first, when there is one: it is written for a child, and names the everyday sense.
      for (const w of words) { const vår = gaateFor(w); out[w] = [...(vår ? [vår] : []), ...(await betydninger(w, get))]; }
      return json(res, 200, { ok: true, meanings: out });
    }
    const ids = Array.isArray(p.articles) ? p.articles : [], had = shelfOf(db, profileId, String(p.monday ?? ""))?.articles ?? [], articles: Artikkel[] = [];
    if (!ids.every(erId) || ids.length > MAX_ARTICLES) return json(res, 400, { ok: false, error: `Høyst ${MAX_ARTICLES} artikler. Få ting er bedre enn mange.` });
    for (const id of new Set(ids as string[])) {
      // What is on the shelf already is not fetched again, and stays when their site is away.
      const a = had.find((x) => x.id === id) ?? (await lesArtikkel(id, get));
      if (!a) return json(res, 502, { ok: false, error: `Fikk ikke hentet «${id.replace(/_/g, " ")}». Ingenting er lagret.` });
      articles.push(a);
    }
    const m = p.meanings && typeof p.meanings === "object" && !Array.isArray(p.meanings) ? (p.meanings as Record<string, unknown>) : {};
    const said = putShelf(db, profileId, String(p.monday ?? ""), { articles, games: (Array.isArray(p.games) ? p.games : []).map(String), meanings: Object.fromEntries(Object.entries(m).filter(([w]) => isWord(w)).map(([w, x]) => [w, String(x)])) });
    return said.ok ? answer() : json(res, 400, said);
  } catch (err) {
    console.warn(`[hylle] ${route}: ${(err as Error).message}`);
    return json(res, 502, { ok: false, error: AWAY });
  }
}
