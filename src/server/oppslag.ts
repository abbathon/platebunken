/**
 * Two places the server looks things up for the week's shelf, and only when the parent presses a button in
 * /admin: Lille norske leksikon for one short article, Bokmålsordboka for what a word means. The word or the
 * topic is all that is sent. What comes back is made to plain text here, so that nothing of theirs runs or
 * is asked for on her page: no pictures, no links, no markup.
 *
 * Lille norske leksikon: most articles are "begrenset", which allows one at a time for the house and nothing
 * more (docs/research/35 §3.2). So none is fetched ahead of a tick, and none is ever in this repository.
 * Ordbøkene: CC BY 4.0, Universitetet i Bergen and Språkrådet.
 */
export interface Artikkel {
  id: string; tittel: string;
  /** "# " before a heading, "• " before a line in a list; else a paragraph. */
  tekst: string[];
  av: string[]; lisens: string; url: string; nynorsk: boolean;
}
export interface Treff { id: string; tittel: string; start: string; /** Their own rank says it is about something else. */ usikker: boolean }

const LNL = "https://lille.snl.no", ORD = "https://ord.uib.no", MS = 9000, MOST = 300_000;
/** Under this the hits were often about something else, some of them not for a child (docs/research/35 §2.3). */
const SIKKER = 200;
type Get = typeof fetch;

async function hent(get: Get, url: string): Promise<unknown> {
  const r = await get(url, { signal: AbortSignal.timeout(MS), headers: { accept: "application/json", "user-agent": "family-app/1.0" } });
  // Read to the end whatever it is: an unread answer keeps its connection open.
  const t = await r.text();
  if (!r.ok) return null;
  if (t.length > MOST) return null;
  try { return JSON.parse(t); } catch { return null; }
}

const TEGN: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", laquo: "«", raquo: "»", hellip: "…", shy: "" };
const tegn = (s: string) => s.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (alt, k: string) => {
  if (k[0] !== "#") return TEGN[k.toLowerCase()] ?? alt;
  const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : Number(k.slice(1));
  return n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
});
const rent = (html: string) => tegn(html.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
/** Their markup to lines of plain text. Tables, figures and boxes are left out. */
export function linjer(html: string): string[] {
  const kort = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|table|figure|aside|iframe)\b[\s\S]*?<\/\1>/gi, "");
  return [...kort.matchAll(/<(h[1-6]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => { const t = rent(m[2]); return !t ? "" : /^h/i.test(m[1]) ? `# ${t}` : /^li$/i.test(m[1]) ? `• ${t}` : t; }).filter(Boolean);
}

/** An article's address on their site, and nothing that could lead anywhere else. */
export const erId = (x: unknown): x is string => typeof x === "string" && /^[\p{L}\p{N}][\p{L}\p{N}_.,()'’–-]{0,79}$/u.test(x) && !x.includes("..") && !x.endsWith(".json");
const lest = new Map<string, Artikkel>();

export async function lesArtikkel(id: string, get: Get = fetch): Promise<Artikkel | null> {
  if (!erId(id)) return null;
  const har = lest.get(id);
  if (har) return har;
  const j = (await hent(get, `${LNL}/${encodeURIComponent(id)}.json`)) as Record<string, unknown> | null;
  if (!j || typeof j.title !== "string" || typeof j.xhtml_body !== "string") return null;
  // What they end with is a list of links ("Les mer i ..."): here it would look like something to press, and nothing would happen.
  const alt = linjer(j.xhtml_body), slutt = alt.findIndex((l) => /^# les mer\b/i.test(l)), tekst = slutt > 0 ? alt.slice(0, slutt) : alt, av = Array.isArray(j.authors) ? j.authors.map((a) => String((a as { full_name?: unknown })?.full_name ?? "")).filter(Boolean) : [];
  if (!tekst.length) return null;
  const a: Artikkel = { id, tittel: j.title[0].toUpperCase() + j.title.slice(1), tekst, av, lisens: String(j.license_name ?? ""), url: `${LNL}/${encodeURIComponent(id)}`, nynorsk: j.language === "nn" || j.language === "nno" };
  if (lest.size > 40) lest.delete(lest.keys().next().value!);
  lest.set(id, a);
  return a;
}

export async function finnArtikler(q: string, get: Get = fetch): Promise<Treff[]> {
  const ord = q.replace(/\s+/g, " ").trim().slice(0, 60);
  if (ord.length < 2) return [];
  const j = await hent(get, `${LNL}/api/v1/search?limit=8&query=${encodeURIComponent(ord)}`);
  if (!Array.isArray(j)) return [];
  // 8 is the little encyclopedia. The others are for grown-ups.
  return j.filter((x) => x?.encyclopedia_id === 8).map((x): Treff => {
    let id = String(x.permalink ?? ""); try { id = decodeURIComponent(id); } catch { id = ""; }
    return { id, tittel: String(x.headword ?? x.title ?? ""), start: rent(String(x.first_sentences ?? "")).slice(0, 160), usikker: !(Number(x.rank) >= SIKKER) };
  }).filter((x) => erId(x.id) && x.tittel).slice(0, 4);
}

// ── what a word means ───────────────────────────────────────────────
interface Bit { type_?: string; id?: string; content?: string; items?: Bit[]; elements?: Bit[]; word_form?: string; lemmas?: { lemma?: string }[] }
let korte: Record<string, string> | null = null;
/** Their short forms ("e_l"), written out. */
async function forkortelser(get: Get): Promise<Record<string, string>> {
  if (korte) return korte;
  const j = (await hent(get, `${ORD}/bm/concepts.json`)) as { concepts?: Record<string, { expansion?: string }> } | null;
  const ut = Object.fromEntries(Object.entries(j?.concepts ?? {}).map(([k, v]) => [k, String(v?.expansion ?? "")]));
  if (j) korte = ut;
  return ut;
}
/** One explanation as a sentence; null when it has something in it we do not know how to say. */
function forklart(x: Bit, k: Record<string, string>): string | null {
  const biter = [...(x.items ?? [])]; let hel = true;
  const s = String(x.content ?? "").replace(/\$/g, () => {
    const b = biter.shift(), t = b?.type_ === "article_ref" ? b.word_form ?? b.lemmas?.[0]?.lemma : b?.type_ === "entity" || b?.type_ === "relation" ? k[b.id ?? ""] || (b.id === "el" ? "eller" : "") : undefined;
    if (!t) hel = false;
    return t ?? "";
  }).replace(/\s+/g, " ").trim();
  // A bare reference ("bank" → "banke") says nothing to her.
  return hel && s && String(x.content).trim() !== "$" ? s : null;
}
function* forklaringer(xs: readonly Bit[]): Generator<Bit> { for (const x of xs) { if (x.type_ === "explanation") yield x; else if (x.type_ === "definition") yield* forklaringer(x.elements ?? []); } }

/** What a word may mean, the likeliest first; the parent chooses. A noun before a verb: «hytte» is first a verb there. */
export async function betydninger(ord: string, get: Get = fetch): Promise<string[]> {
  const j = (await hent(get, `${ORD}/api/articles?dict=bm&scope=ei&w=${encodeURIComponent(ord)}`)) as { articles?: { bm?: unknown[] } } | null;
  const ids = (j?.articles?.bm ?? []).filter((x): x is number => Number.isInteger(x)).slice(0, 4);
  if (!ids.length) return [];
  const k = await forkortelser(get), funnet: { navn: boolean; tekst: string }[] = [];
  for (const id of ids) {
    const a = (await hent(get, `${ORD}/bm/article/${id}.json`)) as { lemmas?: { paradigm_info?: { tags?: string[] }[] }[]; body?: { definitions?: Bit[] } } | null;
    const navn = JSON.stringify(a?.lemmas ?? []).includes('"NOUN"');
    let n = 0;
    for (const x of forklaringer(a?.body?.definitions ?? [])) { const t = forklart(x, k); if (t && n < 2) { funnet.push({ navn, tekst: t[0].toUpperCase() + t.slice(1) }); n++; } }
  }
  return [...new Set([...funnet.filter((f) => f.navn), ...funnet.filter((f) => !f.navn)].map((f) => f.tekst))].slice(0, 5);
}
