/**
 * «Norge», a part of the globe room (kloden.ts; a parent turns it on: "norge" in store/newGames.ts): the counties on
 * a map of their own, a card for each, and «Finn fylket» one press away.
 *
 * The map has three steps. At the first the counties are what she chooses among. At the two nearer ones it has towns,
 * fjords and mountains with a key, she can pull it with a finger, and the arrows go from place to place. The
 * family's own places (server/places.ts) are in gold at every step, and one press goes there.
 *
 * The game is played as those on the globe (klodenFinn.ts): a tap answers, or Enter on the county the arrows have
 * brought her to; an unclear tap is never a miss; a miss says which county it was and which way the right one lies;
 * the help comes a step at a time; what had to be shown to her comes once more at the end. No clock.
 */
import * as S from "../butikkSound.ts";
import type { Asked } from "../spill/round.ts";
import { buildRound, onceMore } from "../spill/round.ts";
import { check, roundLine, rungStars, sizeOf } from "../spill/engine.ts";
import { after, counts, ladder, STAR_NAME, type Standing } from "../../../../store/stars.ts";
import { Borders, nextThatWay, type Dir, type LonLat } from "../klodeGeo.ts";
import { places } from "../api.ts";
import { digits, esc } from "../klodeOrd.ts";
import { seed, stars, today } from "../klodenFinn.ts";
import type { Room } from "../kloden.ts";
import { FYLKER, KREDITT, SVALBARD, fylke, navn, type Fylke } from "./norgeData.ts";
import { FYLKE_LEVELS, STORE, UTEN_GRENSER, bomOrd, finnFylket, hjelpEtter, lyser, målet, pilFra, type Hjelp } from "./finnFylket.ts";
import { FORMER, Kart, stedet, type Merke } from "./norgeKart.ts";
import { I_SØR, TRINN, fylketVed, nesteFylke, retning, type Syn, type Treff } from "./norgeGeo.ts";
import { STEDER } from "./stederData.ts";
import { TEGNFORKLARING, alle, andreNavn, hvaOgHvor, kjentFra, langt, langtFra, medSom, solOrd, soltid, type Plass, type Tegn, type Vårt } from "./norgeSteder.ts";
import { TEGN, svg } from "./norgeTegn.ts";

const SIST = "veggen.norge", NIVÅ = "veggen.spill.level.finnfylket";
const FUNNET = "#ffe066", PRØVD = "#c9a6ee";
const HER: Record<Fylke["del"], string> = { Østlandet: "Et fylke på Østlandet", Sørlandet: "Et fylke på Sørlandet", Vestlandet: "Et fylke på Vestlandet", Trøndelag: "Et fylke midt i Norge", "Nord-Norge": "Et fylke i Nord-Norge" };

interface Play {
  level: number; qs: Asked[]; i: number; second: boolean;
  asked: number; right: number; missed: Asked[]; again: Asked[]; known: string[]; found: string[];
  spent: number; since: number;
  tries: string[]; help: Hjelp; said: { is: string; far: string } | null;
  end: null | "found" | "shown";
  peker: string | null;
}
type At = { at: "kart" } | { at: "levels" } | ({ at: "play" } & Play) | { at: "done"; level: number; right: number; asked: number; had: number; found: string[] };
const ny = () => ({ tries: [] as string[], help: 0 as Hjelp, said: null, end: null, peker: null });

export class Norge {
  readonly kart = new Kart();
  readonly #r: Room;
  readonly #knapp: HTMLElement;
  readonly #rad: HTMLElement;
  readonly #grenser = new Borders((nr) => FORMER.find((s) => s.key === nr)?.geo ?? null);
  #s: At = { at: "kart" };
  #valgt = "03";
  /** The chosen place; with none, the card is the county's. */
  #sted: Plass | null = null;
  #lys: Tegn | null = null;
  #våre: readonly Vårt[] = [];
  constructor(room: Room, box: HTMLElement) {
    this.#r = room;
    box.innerHTML = `<div class="no-kart__rad" data-no-rad role="group" aria-label="Tegnene på kartet" hidden></div><div class="no-kart__knapp" data-no-syn></div><p class="no-kart__kreditt">${esc(KREDITT)}</p>`;
    box.prepend(this.kart.canvas);
    this.#knapp = box.querySelector("[data-no-syn]")!;
    this.#rad = box.querySelector("[data-no-rad]")!;
    this.kart.onTap = (t, der) => this.#tap(t, der);
    this.kart.onSted = (p) => { S.wake(); this.#velgSted(p); };
    this.kart.onLite = () => { S.wake(); S.flick(); this.#ut("hele"); };
    try { const v = localStorage.getItem(SIST); if (v && fylke(v)) this.#valgt = v; } catch { /* private window: she starts in Oslo */ }
  }
  /** What the way back says: the globe, the map, or the levels. */
  get place(): "part" | "kart" | "round" { return this.#s.at === "kart" ? "part" : this.#s.at === "levels" ? "kart" : "round"; }

  enter(): void { this.#s = { at: "kart" }; this.#sted = null; this.#lys = null; this.#syn("hele", true); this.#draw(); void this.#hentVåre(); }
  async #hentVåre(): Promise<void> {
    const v = await places(), var_ = JSON.stringify(this.#våre);
    if (!v) return; // as they were
    const nye = v.map((x) => medSom(x, STEDER));
    if (JSON.stringify(nye) === var_) return;
    this.#våre = this.kart.våre = nye;
    // A card she is reading in the meantime stays, with the row of them under it.
    if (this.#s.at === "kart") { this.#sted = null; this.#draw(); }
  }
  /** Out of the room, or to another part: a round begun is over, and only its minutes are told. */
  leave(): void {
    const s = this.#s;
    if (s.at === "play") { this.#count(s); if (s.second || (s.end && s.i + 1 === s.qs.length)) this.#report(s); else if (s.i || s.tries.length || s.end) this.#r.host.left({ game: finnFylket.id, subject: finnFylket.subject, level: s.level, seconds: Math.round(s.spent) }); }
    this.#s = { at: "kart" };
  }
  /** One step back in here. False: it is at the map already. */
  back(): boolean {
    const s = this.#s;
    if (s.at === "kart") return false;
    this.leave();
    if (s.at !== "levels") this.#s = { at: "levels" };
    this.#syn("hele");
    S.pop(false); this.#draw(); this.focus();
    return true;
  }
  focus(): void {
    const s = this.#s, first = this.#r.panel.querySelector<HTMLElement>("[data-kl-first]");
    if (s.at === "kart" || (s.at === "play" && !s.end) || !first) this.#flate(); else first.focus({ preventScroll: true });
  }
  #flate(): void { this.kart.canvas.focus({ preventScroll: true }); }

  // ── the views ──
  get #atlas(): boolean { return this.#s.at === "kart"; }
  #syn(til: Syn, straks = false, p?: LonLat): void { this.kart.gåTil(til, straks, p); this.#knapper(); }
  /** In the game one button, between its two views. In the atlas nearer and farther, only the one that does something, and the key. */
  #knapper(): void {
    const syn = this.kart.syn, nær = syn === "del" || syn === "nær";
    const html = this.#atlas
      ? `${nær ? `<button type="button" class="kl-btn no-trinn" data-kl-go="ut" tabindex="-1"><i class="is-ut"></i><span>Lenger unna</span></button>` : ""}${syn !== "nær" ? `<button type="button" class="kl-btn no-trinn" data-kl-go="inn" tabindex="-1"><i></i><span>Nærmere</span></button>` : ""}`
      : `<button type="button" class="kl-btn" data-kl-go="syn" tabindex="-1"><span>${syn === "hele" ? "Nærmere Sør-Norge" : "Hele Norge"}</span><kbd>${syn === "hele" ? "+" : "−"}</kbd></button>`;
    if (this.#knapp.dataset.er !== html) { this.#knapp.dataset.er = html; this.#knapp.innerHTML = html; }
    this.#rad.hidden = !(this.#atlas && nær);
    if (!this.#rad.childElementCount) this.#rad.innerHTML = TEGNFORKLARING.map((t) => `<button type="button" class="no-tegn" data-kl-go="tegn" data-tegn="${t}" tabindex="-1">${svg(t)}<span>${TEGN[t].navn}</span></button>`).join("");
    for (const b of Array.from(this.#rad.children)) b.setAttribute("aria-pressed", String((b as HTMLElement).dataset.tegn === this.#lys));
  }
  /** The key's buttons, for Tab (kloden.ts). */
  get nøkkel(): HTMLElement[] { return this.#rad.hidden ? [] : (Array.from(this.#rad.children) as HTMLElement[]); }
  zoom(way: "in" | "out"): void {
    if (this.#atlas) return way === "in" ? this.#inn() : this.#ut();
    const til: Syn = way === "in" ? "sør" : "hele";
    if (til === this.kart.syn) { S.nope(); return; }
    S.flick(); this.#syn(til);
  }
  /** A step nearer: at `p`, or at what is chosen when she can see it, or else at the middle. */
  #inn(p?: LonLat): void {
    const i = TRINN.indexOf(this.kart.syn as (typeof TRINN)[number]);
    if (i < 0 || i === TRINN.length - 1) { S.nope(); return; }
    const valgt = this.#sted?.at ?? stedet(this.#valgt);
    S.flick(); this.#syn(TRINN[i + 1]!, false, p ?? (i === 0 || this.kart.ser(valgt) ? valgt : undefined)); this.#draw();
  }
  #ut(helt?: "hele"): void {
    const i = TRINN.indexOf(this.kart.syn as (typeof TRINN)[number]);
    if (i <= 0) { S.nope(); return; }
    if (!helt) S.flick();
    const til = helt ?? TRINN[i - 1]!;
    // A place that has no name out there gives way to its county.
    if (til === "hele" && this.#sted && !this.#sted.vårt) { this.#valgt = this.#sted.sted!.f[0]!; this.#sted = null; }
    if (til === "hele") this.#lys = null;
    this.#syn(til); this.#draw();
  }
  #velgSted(p: Plass): void {
    const samme = this.#sted?.key === p.key;
    this.#sted = p; S.flick();
    if (p.vårt) this.#syn("nær", false, p.at);
    else if (samme && this.kart.syn === "del") this.#syn("nær", false, p.at);
    else if (!this.kart.ser(p.at)) this.#syn(this.kart.syn, false, p.at);
    this.#draw();
  }
  /** By the arrows: at the step she is, also to one of the family's own. */
  #gåTilSted(p: Plass): void {
    this.#sted = p; S.flick();
    if (!this.kart.ser(p.at)) this.#syn(this.kart.syn, false, p.at);
    this.#draw();
  }
  #tegn(t: Tegn): void {
    this.#lys = this.#lys === t ? null : t; S.flick(); this.#draw();
    if (this.#lys) this.#tips(`${TEGN[t].flere} lyser nå. Trykk på tegnet igjen for å slukke dem.`);
  }

  /** A county that is not in the nearer view is not to be spoken of there. */
  #vis(...nr: string[]): void { if (this.kart.syn === "sør" && nr.some((x) => !I_SØR.has(x))) this.#syn("hele"); }

  // ── the map as an atlas ──
  #velg(nr: string): void {
    this.#valgt = nr; this.#sted = null;
    try { localStorage.setItem(SIST, nr); } catch { /* private window */ }
    S.flick(); this.#draw();
  }

  // ── a round ──
  #standing(level: number): Standing { const p = this.#r.host.practice(), k = `${finnFylket.id}:${level}`; return { stars: p.stars[k] ?? 0, nine: p.nine[k] ?? null }; }
  #start(level: number): void {
    try { localStorage.setItem(NIVÅ, String(level)); } catch { /* for this visit */ }
    const { qs, gone } = buildRound(finnFylket, level, seed(), this.#r.host.practice().again[`${finnFylket.id}:${level}`]);
    this.#s = { at: "play", level, qs, i: 0, second: false, asked: qs.length, right: 0, missed: [], again: [], known: gone, found: [], spent: 0, since: Date.now(), ...ny() };
    S.pop(); this.#ask();
  }
  /** Always from the whole of Norway: had the map come nearer by itself, that would have been half the answer. */
  #ask(): void { this.#syn("hele"); this.#draw(); this.focus(); }
  /** At most a minute and a half for each: a map left alone over dinner is not an hour of practice. */
  #count(s: Play): void { s.spent += Math.min(90, Math.max(0, (Date.now() - s.since) / 1000)); s.since = Date.now(); }

  #tap(t: Treff, der: LonLat): void {
    S.wake();
    const s = this.#s;
    if (!t || s.at === "levels" || s.at === "done" || (s.at === "play" && s.end)) return;
    if (t === "nærmere") { if (this.#atlas) this.#inn(der); else { S.flick(); this.#syn("sør"); } this.#tips("Trykk én gang til, så ser jeg hvilket fylke du mener."); return; }
    if (t === "grense") { S.pop(false); this.#tips(this.kart.mål ? "Der møtes to fylker. Trykk et lite stykke unna." : "Du traff på en grense. Trykk litt lenger inn i fylket."); return; }
    if (t === "svalbard") { S.pop(false); if (s.at === "play") { s.said = { is: SVALBARD.is, far: "" }; this.#draw(); } else this.#nordpå(); return; }
    if (s.at === "play") { s.peker = null; this.#svar(s, t.hit); }
    // The county she has chosen already: she wants to see more of it.
    else if (t.hit === this.#valgt && !this.#sted && this.kart.syn !== "nær") this.#inn(der);
    else this.#velg(t.hit);
  }
  #svar(s: Play, nr: string): void {
    const a = s.qs[s.i]!, mål = målet(a.q);
    if (check(a.q, nr)) return this.#slutt(s, "found");
    s.said = bomOrd(nr, mål, retning(stedet(nr), stedet(mål)), this.#grenser.km(nr, mål) ?? 0);
    S.flick();
    if (s.tries.includes(nr)) { s.tries = [...s.tries.filter((x) => x !== nr), nr]; s.said = { ...s.said, is: `Det er ${navn(nr)}. Det har du prøvd.` }; this.#draw(); return; }
    this.#bom(s, a);
    s.tries.push(nr);
    s.help = Math.max(s.help, hjelpEtter(s.tries.length, s.second)) as Hjelp;
    this.#hjelpNå(s);
  }
  /** The first miss, or the first help: this one is not found on the first try. */
  #bom(s: Play, a: Asked): void { if (!s.second && !s.missed.includes(a)) s.missed.push(a); }
  #hjelp(): void {
    const s = this.#s;
    if (s.at !== "play" || s.end) return;
    const a = s.qs[s.i]!, mål = målet(a.q);
    this.#bom(s, a);
    s.help = Math.min(4, s.help + 1) as Hjelp;
    if (!s.tries.length && s.help === 1) { const fra = pilFra(null, mål); s.said = { is: `${navn(mål)} ligger ${retning(stedet(fra), stedet(mål))} for ${navn(fra)}.`, far: "" }; }
    S.pop(); this.#hjelpNå(s);
  }
  #hjelpNå(s: Play): void {
    if (s.help >= 4) return this.#slutt(s, "shown");
    const mål = målet(s.qs[s.i]!.q);
    if (s.help >= 2) this.#vis(mål, pilFra(s.tries.at(-1) ?? null, mål));
    this.#draw(); this.focus();
  }
  #slutt(s: Play, end: "found" | "shown"): void {
    const a = s.qs[s.i]!, mål = målet(a.q);
    s.end = end; s.peker = null;
    if (end === "shown") { if (!s.second) s.again.push(a); S.pop(); }
    else { if (!s.second && !s.missed.includes(a)) { s.right++; s.known.push(a.key); } s.found.push(mål); S.sparkle(7); }
    // The answer as near as it can be seen: on the whole map Østfold is a thumbnail.
    if (I_SØR.has(mål) && !(STORE as readonly string[]).includes(mål)) this.#syn("sør"); else this.#vis(mål);
    this.#draw(); this.focus();
  }
  #neste(): void {
    const s = this.#s;
    if (s.at !== "play" || !s.end) return;
    this.#count(s);
    if (s.i + 1 < s.qs.length) { this.#s = { ...s, i: s.i + 1, ...ny() }; return this.#ask(); }
    if (!s.second && s.again.length) { this.#s = { ...s, second: true, qs: onceMore(s.again, seed()), i: 0, ...ny() }; return this.#ask(); }
    const had = this.#standing(s.level).stars;
    this.#report(s);
    this.#s = { at: "done", level: s.level, right: s.right, asked: s.asked, had, found: [...new Set(s.found)] };
    if (s.right * 10 >= s.asked * 8) S.land(); else S.pop();
    this.#syn("hele"); this.#draw(); this.focus();
  }
  #report(s: Play): void {
    this.#r.host.report({
      game: finnFylket.id, subject: finnFylket.subject, level: s.level, right: s.right, asked: s.asked, seconds: Math.round(s.spent), top: s.level === finnFylket.levels.at(-1),
      missed: s.missed.map(({ seed: n, i, key, q }) => ({ seed: n, i, key, text: q.prompt })), known: s.known,
    }, after(this.#standing(s.level), { right: s.right, asked: s.asked, day: today() }));
  }

  // ── what the map shows ──
  #lyser(s: Play): string[] { return lyser(målet(s.qs[s.i]!.q)).filter((nr) => !s.tries.includes(nr)); }
  #paint(): void {
    const s = this.#s, k = this.kart;
    k.mål = undefined;
    if (s.at !== "play") { k.vis({ steder: s.at === "kart", sted: this.#sted?.key ?? null, lys: this.#lys, valgt: s.at === "kart" && !this.#sted ? this.#valgt : null, peker: null, pil: null, grenser: true, skilt: k.syn === "del" || k.syn === "nær" ? null : "navn", glow: new Set(), merker: s.at === "done" ? s.found.map((nr) => ({ nr, color: FUNNET })) : [] }); return; }
    const mål = målet(s.qs[s.i]!.q), uten = s.level >= UTEN_GRENSER && !s.end, sist = s.tries.at(-1) ?? null;
    if (uten) k.mål = mål;
    const merker: Merke[] = s.tries.map((nr) => ({ nr, color: PRØVD, ...(nr === sist && !s.end && !s.peker ? { navn: true as const } : {}) }));
    if (s.end) merker.push({ nr: mål, color: FUNNET, navn: true });
    k.vis({
      steder: false, sted: null, lys: null, valgt: null, peker: s.end ? null : s.peker, merker, grenser: !uten,
      // Their names are the answer while she looks; without borders even the lines would point to it.
      skilt: s.end ? "navn" : uten ? null : "knapp",
      glow: new Set(!s.end && s.help === 3 ? this.#lyser(s) : []),
      pil: !s.end && s.help >= 2 ? { fra: pilFra(sist, mål), til: mål } : null,
    });
  }

  // ── the page beside it ──
  #tips(text: string): void { const el = this.#r.panel.querySelector("[data-kl-tip]"); if (el) el.textContent = text; }
  #draw(): void {
    this.#paint(); this.#knapper();
    const s = this.#s;
    if (s.at === "kart") { if (this.#sted) this.#stedkort(this.#sted); else this.#kort(fylke(this.#valgt)!); } else if (s.at === "levels") this.#nivåer(); else if (s.at === "done") this.#ferdig(s); else this.#spørsmål(s);
  }
  #kort(f: Fylke): void {
    const n = f.names.join("").length + 3 * (f.names.length - 1), før = f.before;
    // All the official names, with the same weight: the law puts none of them first but by its order.
    this.#r.panel.innerHTML = `
      <header class="no-hode"><h2 style="--n:${Math.max(n, 9)}"${f.names.length > 3 ? ` class="is-fire"` : ""}>${f.names.map((x) => `<span>${esc(x)}</span>`).join(`<i aria-hidden="true"></i>`)}</h2><p>${HER[f.del]}.${f.names.length > 1 ? ` Fylket har navn på norsk${f.kvensk ? ", samisk og kvensk" : " og samisk"}.` : ""}</p></header>
      <div class="kl-says no-sier"><p class="kl-say"><b>Omtrent ${digits(f.people)}</b><span>bor her. <small>Tall fra 2026</small></span></p>
        <p class="kl-say"><b>${esc(alle(f.next.map(navn)))}</b><span>${f.next.length > 1 ? "er nabofylkene" : "er nabofylket"}</span></p></div>
      <p class="kl-fact"><i aria-hidden="true"></i>${esc(f.fact)}</p>
      ${før ? `<p class="no-før">Før ${før.year} var det to fylker her. Det ene het ${esc(før.names[0])}, og det andre het ${esc(før.names[1])}.</p>` : ""}
      <p class="kl-tip" data-kl-tip aria-live="polite">${this.kart.syn === "nær" ? "" : "Trykk på fylket én gang til for å komme nærmere."}</p>
      ${this.#våreRad()}${this.#spillKnapp()}`;
    this.#hint();
  }
  /** A place's card. The family's own has their lines; the rest is worked out from the map and the day. */
  #stedkort(p: Plass): void {
    const v = p.vårt, som = p.sted, f = fylketVed(FORMER, p.at), fra = kjentFra(p.at, this.#våre.filter((x) => x !== v)), del = f ? HER[fylke(f)!.del].replace("Et fylke ", "") : "";
    const hvor = som ? `${hvaOgHvor(som)}.` : f ? `I ${navn(f)}, ${del}.` : "", navnene = [p.n, ...(som?.o ?? []).map(([, n]) => n)], n = navnene.join("").length + 3 * (navnene.length - 1);
    const si = (b: string, t: string) => `<p class="kl-say"><b>${esc(b)}</b><span>${esc(t)}</span></p>`;
    this.#r.panel.innerHTML = `
      <header class="no-hode"><h2 style="--n:${Math.max(n, 9)}">${navnene.map((x) => `<span>${esc(x)}</span>`).join(`<i aria-hidden="true"></i>`)}</h2><p>${esc(hvor)}${v && fra ? ` ${esc(langtFra(fra, p.at))}.` : ""}${som?.o ? ` ${esc(andreNavn(som)!)}` : ""}</p></header>
      ${v?.eget ? `<p class="kl-fact"><i aria-hidden="true"></i>${esc(v.eget)}</p>` : ""}
      <div class="kl-says no-sier${v ? " no-sier--vårt" : ""}">${som?.h ? si(`${digits(som.h)} meter`, "over havet") : ""}${v?.land ? si("Naturen", v.land) : ""}${v?.folk ? si("Folk", v.folk) : ""}${v?.navn ? si("Navnet", v.navn) : ""}
        ${fra && !v && som?.n !== "Oslofjorden" ? si(langtFra(fra, p.at), som && langt(som) ? "til midten, i luftlinje" : "i luftlinje") : ""}</div>
      <p class="no-sol"><i class="kl-sky${soltid(p.at, new Date()) ? "" : " kl-sky--natt"}" aria-hidden="true"></i>${esc(solOrd(p.at, new Date()))}</p>
      ${v ? "" : `<p class="kl-tip" data-kl-tip aria-live="polite"></p>`}
      ${this.#våreRad()}${this.#spillKnapp()}`;
    this.#hint();
  }
  /** The family's own, one press away from anywhere on the map. */
  #våreRad(): string {
    if (!this.#våre.length) return "";
    return `<div class="no-våre${this.#våre.length > 3 ? " is-mange" : ""}" role="group" aria-label="Steder vi kjenner"><p>Steder vi kjenner</p><div>${this.#våre.map((v, i) => `<button type="button" class="kl-btn" data-kl-nav data-kl-go="sted" data-i="${i}" tabindex="-1"${this.#sted?.vårt === v ? ` aria-current="true"` : ""}><i aria-hidden="true"></i><span>${esc(v.n)}</span></button>`).join("")}</div></div>`;
  }
  #spillKnapp(): string { return `<div class="kl-do"><button type="button" class="kl-btn is-main" data-kl-nav data-kl-go="levels" tabindex="-1"><span>Spill «Finn fylket»</span><kbd>Enter</kbd></button></div>`; }
  #hint(): void { this.#r.hints(`<span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> neste ${this.kart.syn === "hele" ? "fylke" : "sted"}</span><span><kbd>+</kbd><kbd>−</kbd> nærmere og lenger unna</span>`); }
  #nordpå(): void {
    this.#sted = null;
    this.kart.vis({ valgt: null, sted: null });
    this.#r.panel.innerHTML = `<header class="no-hode"><h2 style="--n:9"><span>${SVALBARD.name}</span></h2></header><p class="kl-lead">${esc(SVALBARD.is)}</p><p class="kl-tip" data-kl-tip aria-live="polite"></p>${this.#våreRad()}${this.#spillKnapp()}`;
    this.#hint();
  }
  #nivåer(): void {
    const p = this.#r.panel, sleep = this.#r.host.asleep();
    if (sleep) { p.innerHTML = `<h2 class="kl-h">Finn fylket</h2><p class="kl-lead">${esc(sleep)}</p>`; this.#r.hints(`<span><kbd>Esc</kbd> kartet</span>`); return; }
    let last = 1; try { last = Math.min(3, Number(localStorage.getItem(NIVÅ)) || 1); } catch { /* the first */ }
    p.innerHTML = `<h2 class="kl-h">Finn fylket</h2><p class="kl-lead">Du får navnet på et fylke. Trykk der det ligger på kartet. Bommer du, sier kartet hvilken vei du skal.</p>
      <div class="kl-levels" data-n="3">${finnFylket.levels.map((l) => `<button type="button" class="kl-level" data-kl-nav data-kl-go="level" data-level="${l}" tabindex="-1"${l === last ? " data-kl-first" : ""}><b>${l}</b><span>${esc(FYLKE_LEVELS[l - 1]!)}</span>${stars(this.#standing(l).stars)}</button>`).join("")}</div>
      <div class="kl-stige" data-kl-star>${this.#stige(last)}</div>`;
    this.#r.hints(`<span><kbd>↑</kbd><kbd>↓</kbd> nivå</span><span><kbd>Enter</kbd> spill</span>`);
  }
  /** The three stars at a level, what each takes and what is missing: the same words as in the other games (stars.ts, ladder). */
  #stige(level: number, round?: { right: number; asked: number }): string {
    const all = ladder(this.#standing(level), round?.asked ?? sizeOf(finnFylket, level), { today: today(), round }), next = all.findIndex((x) => !x.got);
    return `<ol>${all.map((x, k) => `<li class="${x.got ? "is-got" : k === next ? "is-next" : ""}">${rungStars(k + 1, x.got)}<span><b>${esc(x.name)}</b> ${esc(x.takes)}.${x.now ? ` <em>${esc(x.now)}</em>` : ""}</span></li>`).join("")}</ol><p>${esc(counts(false).replace("teller.", "teller, og bare uten hjelp."))}</p>`;
  }
  #ferdig(s: At & { at: "done" }): void {
    const now = this.#standing(s.level), more = now.stars - s.had, words = s.right === s.asked ? "Du fant alle på første forsøk." : s.right * 10 >= s.asked * 8 ? "Du kjenner Norge godt." : "Nå kjenner du Norge litt bedre.";
    this.#r.panel.innerHTML = `<div class="kl-end">${stars(now.stars)}<p class="kl-end__name">${STAR_NAME[now.stars]}</p><h2 class="kl-h">${words}</h2><p class="kl-lead">${esc(roundLine(s.right, s.asked))}</p>
      ${more > 0 ? `<p class="kl-star"><b>${more === 1 ? "Du fikk en ny stjerne." : `Du fikk ${more === 2 ? "to" : "tre"} nye stjerner.`}</b></p>` : ""}<div class="kl-stige">${this.#stige(s.level, s)}</div>
      <div class="kl-do"><button type="button" class="kl-btn is-main" data-kl-nav data-kl-go="again" data-kl-first tabindex="-1"><span>Neste</span><kbd>Enter</kbd></button><button type="button" class="kl-btn" data-kl-nav data-kl-go="levels" tabindex="-1"><span>Bytt nivå</span></button><button type="button" class="kl-btn" data-kl-nav data-kl-go="kart" tabindex="-1"><span>Se på kartet</span></button></div></div>`;
    this.#r.hints(`<span><kbd>←</kbd><kbd>→</kbd> velg</span><span><kbd>Enter</kbd> gå videre</span>`);
  }
  #spørsmål(s: Play): void {
    const { q } = s.qs[s.i]!, f = fylke(målet(q))!, sier = s.end ? f.names.join(" / ") : q.prompt;
    this.#r.panel.innerHTML = `
      <div class="kl-pips" role="img" aria-label="${s.second ? "En gang til" : `Fylke ${s.i + 1} av ${s.qs.length}`}">${s.qs.map((_, k) => `<i class="${k < s.i ? "done" : k === s.i ? "now" : ""}"></i>`).join("")}${s.second ? `<span>${s.qs.length === 1 ? "Vi tar dette en gang til" : "Vi tar disse en gang til"}</span>` : ""}</div>
      <div class="kl-ask is-bare"><h2 style="--n:${sier.length}">${esc(sier)}</h2></div>
      <div class="kl-answer">${s.end ? `<p class="${s.end === "found" ? "kl-right" : "kl-said"}">${s.end === "found" ? "Riktig!" : `Her er ${esc(navn(f.nr))}.`}</p><p class="kl-fact"><i aria-hidden="true"></i>${esc(f.fact)}</p>`
        : `<p class="kl-said${s.said ? "" : " is-first"}">${s.said ? esc(`${s.said.is} ${s.said.far}`) : s.level >= UTEN_GRENSER ? "Nå er grensene borte. Trykk der du tror fylket ligger." : "Hvor på kartet er det?"}</p>
        <p class="kl-tip" data-kl-tip aria-live="polite">${s.help === 3 && this.#lyser(s).length === 1 ? "Nå er det bare ett fylke som lyser. Trykk på det." : HJELP_ORD[s.help]}</p>`}</div>
      <div class="kl-do">${s.end ? `<button type="button" class="kl-btn is-main" data-kl-nav data-kl-go="next" data-kl-first tabindex="-1"><span>Neste</span><kbd>Enter</kbd></button>`
        : `<button type="button" class="kl-btn" data-kl-nav data-kl-go="help" tabindex="-1"><span>${s.help >= 3 ? "Vis meg fylket" : "Hjelp meg litt"}</span><kbd>H</kbd></button>`}</div>`;
    this.#r.hints(s.end ? `<span><kbd>Enter</kbd> neste</span>` : `<span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> gå til et fylke</span><span><kbd>Enter</kbd> svar</span><span><kbd>+</kbd><kbd>−</kbd> nærmere og lenger unna</span>`);
  }

  // ── her hands ──
  click(t: HTMLElement): void {
    const go = t.dataset.klGo, s = this.#s;
    if (go === "inn" || go === "ut") { this.zoom(go === "inn" ? "in" : "out"); this.focus(); }
    else if (go === "tegn") { this.#tegn(t.dataset.tegn as Tegn); this.focus(); }
    else if (go === "sted") { const p = this.kart.plasser.find((x) => x.vårt === this.#våre[Number(t.dataset.i)]); if (p) this.#velgSted(p); this.focus(); }
    else if (go === "syn") { this.zoom(this.kart.syn === "hele" ? "in" : "out"); this.focus(); }
    else if (go === "level") this.#start(Number(t.dataset.level));
    else if (go === "help") this.#hjelp();
    else if (go === "next") this.#neste();
    else if (go === "again" && s.at === "done") this.#start(s.level);
    else if (go === "levels" || go === "kart") { this.#s = { at: go }; this.#sted = null; this.#lys = null; this.#syn("hele"); S.pop(go === "levels"); this.#draw(); this.focus(); }
  }
  key(e: KeyboardEvent): void {
    const s = this.#s, on = document.activeElement as HTMLElement | null, p = this.#r.panel, d = ({ ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" } as Record<string, Dir>)[e.key];
    if (!d && e.key !== "Enter" && !/^h$/i.test(e.key)) return;
    e.preventDefault();
    const inPanel = !!on && p.contains(on);
    // On the key: along it, and up to the map.
    if (on && this.#rad.contains(on)) {
      if (e.key === "Enter") { if (!e.repeat) on.click(); return; }
      if (d === "left" || d === "right") { ((d === "left" ? on.previousElementSibling : on.nextElementSibling) as HTMLElement | null)?.focus(); return; }
      if (d) { this.#flate(); return; }
    }
    if (/^h$/i.test(e.key)) { if (!e.repeat) this.#hjelp(); return; }
    if (e.key === "Enter") {
      if (e.repeat) return;
      if (inPanel) return on!.click();
      if (s.at === "play" && !s.end) { if (s.peker) this.#svar(s, s.peker); else this.#tips("Gå til et fylke med pilene, og svar med Enter."); return; }
      p.querySelector<HTMLElement>(s.at === "kart" ? `[data-kl-go="levels"]` : "[data-kl-first],[data-kl-nav]")?.click();
      return;
    }
    if (s.at === "kart" && inPanel) { const n = this.#r.host.nearest(d!, p, on!); if (n) return n.focus(); }
    if (s.at === "kart" && this.kart.syn !== "hele") {
      if (inPanel) this.#flate();
      const her = this.#sted && this.kart.ser(this.#sted.at) ? this.#sted : null, til = nextThatWay(her?.at ?? this.kart.midten, d!, this.kart.plasser, her?.key ?? "");
      if (til) this.#gåTilSted(til); else S.nope();
      return;
    }
    if (s.at === "kart") { const n = nesteFylke(FORMER, this.#valgt, d!); if (inPanel) this.#flate(); if (n) this.#velg(n); else S.nope(); return; }
    if (s.at === "play" && !s.end) {
      // The first arrow starts where the last answer was, or in Oslo: the one place that is the same on every map she has.
      const n = nesteFylke(FORMER, s.peker ?? s.tries.at(-1) ?? "03", d!);
      if (inPanel) this.#flate();
      if (!n) { S.nope(); return; }
      s.peker = n; this.#vis(n); S.flick(); this.#paint();
      return;
    }
    const n = inPanel ? this.#r.host.nearest(d!, p, on!) : p.querySelector<HTMLElement>("[data-kl-nav]");
    n?.focus();
    const line = p.querySelector("[data-kl-star]"), level = Number(n?.dataset.level);
    if (line && level) line.innerHTML = this.#stige(level);
  }
}
const HJELP_ORD = ["", "", "Pila viser hvilken vei du skal.", "Fylket er ett av dem som lyser.", ""] as const;
/** Every county has its place on the map: said once here, so that a missing one is seen at once and not in a round. */
if (FYLKER.length !== FORMER.length) throw new Error("the counties and the map do not match");
