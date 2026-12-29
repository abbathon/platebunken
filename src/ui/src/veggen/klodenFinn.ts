/**
 * The games on the globe (the room is kloden.ts), in one part of it, «Spill». Each has its levels and its own stars:
 *   Finn landet   finnLandet.ts: a name, a flag, a neighbour or a capital, and she finds it
 *   Landgåta      landgaata.ts: four clues, one at a time
 *   Naboveien     naboveien.ts: from one country to another, over one border at a time
 *   Hør landet    horLandet.ts: a song on her speaker, and the country it comes from
 *
 * «Finn landet»: eight to a round. A tap
 * answers, or Enter on the country the arrows have brought her to; an unclear tap only brings the globe
 * nearer. A miss tells her what she hit, how far it is from border to border and whether that is warmer,
 * and the country keeps the colour of its heat, so the globe itself shows which way to go. The help comes
 * a step at a time, by itself or when she asks. What had to be shown to her comes once more at the end.
 *
 * No clock and nothing about how long she took. Her round goes where the games' rounds go: stars, what
 * comes back another day, and the parent's week (store/practice.ts).
 */
import * as S from "./butikkSound.ts";
import type { Asked } from "./spill/round.ts";
import { buildRound, onceMore } from "./spill/round.ts";
import { roundLine, rungStars, sizeOf, type Game } from "./spill/engine.ts";
import { after, counts, ladder, STAR_NAME, type Standing } from "../../../store/stars.ts";
import { NEIGHBOURS, type Land } from "./verdenLand.ts";
import { PLACES } from "./verdenData.ts";
import { Borders, nearer, zoomFor, type Dir, type LonLat } from "./klodeGeo.ts";
import { geoDistance, geoInterpolate } from "d3-geo";
import { esc, heatOf, list, missWords, stampDay, type Heat } from "./klodeOrd.ts";
import { LEVEL_WORDS, asked, askedText, finnLandet, helpAfter, judge, type Atlas, type Help } from "./finnLandet.ts";
import { GÅTE_LEVELS, dømGåte, landgåta, sporene } from "./landgaata.ts";
import { VEI_LEVELS, gå, korteste, naboveien, turen, veiMellom, videre } from "./naboveien.ts";
import { HØR_LEVELS, hørLandet, sangene, valgene, type Sang } from "./horLandet.ts";
import type { Mark } from "./klodeGlobe.ts";
import { flagUrl } from "./klodenFlagg.ts";
import type { Room } from "./kloden.ts";

const LEVEL_KEY = "veggen.spill.level.", GAME_KEY = "veggen.kloden.spill";
/** What each of the games says of itself: before a round, after it, and what its stars take. */
interface Ord { lead: string; levels: readonly string[]; alle: string; line(right: number, asked: number): string; task?: (n: string) => string; board?: string; counts?: string }
const stor = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const ORD: Readonly<Record<string, Ord>> = {
  kloden: { lead: "Du får et navn, et flagg eller en hovedstad. Snu kloden, og trykk på landet. Bommer du, sier kloden hvor langt unna du er.", levels: LEVEL_WORDS, alle: "Du fant alle på første forsøk.", line: roundLine,
    counts: "Bare det første svaret ditt på hvert spørsmål teller, og bare uten hjelp. Stjerner du har fått, mister du aldri." },
  landgaata: { lead: "Les ledetrådene, én om gangen, og finn landet. Du kan svare når du vil. Stemmer det ikke, får du vite hvorfor, eller en ledetråd til.", levels: GÅTE_LEVELS, alle: "Du løste alle gåtene uten å bomme.", line: (r, n) => `${r} av ${n} gåter uten å bomme`,
    task: (n) => `${stor(n)} ${n.startsWith("alle") ? "gåtene" : "gåter"} uten å bomme`, counts: "Ledetråder er gratis. Bruker du «Hjelp meg litt» etter den siste, teller ikke gåten. Stjerner du har fått, mister du aldri." },
  naboveien: { lead: "Reis fra land til land, over én grense om gangen. Alle veier som fører fram, er riktige.", levels: VEI_LEVELS, alle: "Du fant veien hver gang.", line: (r, n) => `${r} av ${n} reiser uten «Vis hele veien»`,
    board: "en reise", task: (n) => `Fullfør ${n} ${n.startsWith("alle") ? "reisene" : "reiser"} uten «Vis hele veien»`, counts: "Hjelp underveis er lov, og omveier også. Bruker du «Vis hele veien», teller ikke reisen. Stjerner du har fått, mister du aldri." },
  horlandet: { lead: "Trykk på «Hør», så spiller høyttaleren en sang. Finn landet musikken kommer fra.", levels: HØR_LEVELS, alle: "Du fant alle på første forsøk.", line: roundLine,
    counts: "Bare det første svaret ditt på hver sang teller. Ledetråden er gratis, men ikke «Hjelp meg litt». Stjerner du har fått, mister du aldri." },
};
/** Cold to warm, and never the only sign of it: the words say the same. */
const HEAT = ["#6fb6ff", "#8fd6e8", "#ffe39a", "#ffb054", "#ff7a52"] as const;
const FOUND = "#ffe066", GJETTET = "#c9a6ee";

interface Try { key: string; name: string; km: number }
interface Play {
  level: number; qs: Asked[]; i: number;
  /** What had to be shown to her, once more; not counted. */
  second: boolean;
  asked: number; right: number; missed: Asked[]; again: Asked[]; known: string[]; found: string[];
  spent: number; since: number;
  tries: Try[]; help: Help; said: { is: string; far: string; feel: string; heat: Heat | null } | null;
  /** How this one ended: found by her, or shown to her. */
  end: null | "found" | "shown";
  cursor: string | null;
  /** Landgåta: how many clues she has read, and the one her last guess broke. */
  lest: number; brudd: number | null;
  /** Naboveien: the countries she has been through, by flag, the first one with them. */
  vei: readonly string[];
  /** Hør landet: the songs of this country and which one she is at, whether it was heard, whether she has the clue, and the countries to choose among. */
  sanger: readonly Sang[]; nr: number; lyd: null | "venter" | "spiller" | "stille"; spor: boolean; valg: readonly string[] | null;
}
type At = { at: "levels" } | ({ at: "play" } & Play) | { at: "done"; level: number; right: number; asked: number; had: number; found: string[] };

export const seed = () => (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const stars = (n: number) => `<span class="sp-stars" role="img" aria-label="${n} av 3 stjerner">${[0, 1, 2].map((i) => `<i${i < n ? " class=on" : ""}></i>`).join("")}</span>`;

export class Finn {
  #r: Room;
  #s: At = { at: "levels" };
  #atlas: Atlas;
  #games: readonly Game[] = [];
  #game: Game;
  #borders: Borders;
  constructor(room: Room) {
    this.#r = room;
    this.#atlas = { name: (cc) => room.byCc(cc)?.name ?? PLACES[cc]?.nb ?? cc, neighbours: (cc) => (NEIGHBOURS[cc] ?? []).filter((n) => room.byCc(n)), capital: (cc) => room.byCc(cc)?.capital ?? null };
    this.#deal();
    let was = ""; try { was = localStorage.getItem(GAME_KEY) ?? ""; } catch { /* the first */ }
    this.#game = this.#games.find((g) => g.id === was) ?? this.#games[0]!;
    this.#borders = new Borders((k) => room.globe.mainland(k));
  }
  /** The games there are now: «Hør landet» only while there are songs for it. */
  #deal(): void {
    const songs = this.#r.songs();
    this.#games = [finnLandet(this.#atlas), landgåta(), naboveien(this.#atlas.name), ...(songs.length ? [hørLandet(songs)] : [])];
    if (this.#game) this.#game = this.#games.find((g) => g.id === this.#game.id) ?? this.#games[0]!;
  }
  get playing(): boolean { return this.#s.at !== "levels"; }

  enter(): void { if (this.#s.at !== "play") { this.#s = { at: "levels" }; this.#deal(); } this.#draw(); }
  /** Out of the room, or to another part: a round begun is over, and only its minutes are told. */
  leave(): void {
    const s = this.#s;
    if (s.at === "play") { this.#count(s); if (s.second || (s.end && s.i + 1 === s.qs.length)) this.#report(s); else if (s.i || s.tries.length || s.end) this.#r.host.left({ game: this.#game.id, subject: "samfunnsfag", level: s.level, seconds: Math.round(s.spent) }); }
    this.#s = { at: "levels" }; this.#secret();
  }
  /** One step back inside the game. False: it is at its first page already. */
  back(): boolean {
    if (this.#s.at === "levels") return false;
    this.leave(); S.pop(false); this.#draw(); this.focus();
    return true;
  }
  focus(): void {
    const first = this.#r.panel.querySelector<HTMLElement>("[data-kl-first]");
    if (this.#s.at === "play" && !this.#s.end && this.#game.id !== "horlandet") this.#r.focusGlobe(); else (first ?? this.#r.panel.querySelector<HTMLElement>("[data-kl-nav]"))?.focus({ preventScroll: true });
  }

  // ── a round ──
  #standing(level: number): Standing { const p = this.#r.host.practice(), k = `${this.#game.id}:${level}`; return { stars: p.stars[k] ?? 0, nine: p.nine[k] ?? null }; }
  #start(level: number): void {
    try { localStorage.setItem(LEVEL_KEY + this.#game.id, String(level)); } catch { /* for this visit */ }
    const { qs, gone } = buildRound(this.#game, level, seed(), this.#r.host.practice().again[`${this.#game.id}:${level}`]);
    this.#s = { at: "play", level, qs, i: 0, second: false, asked: qs.length, right: 0, missed: [], again: [], known: gone, found: [], spent: 0, since: Date.now(), ...fresh(qs[0]) };
    S.pop();
    this.#ask();
  }
  #ask(): void {
    const g = this.#r.globe, s = this.#s;
    g.show({ chosen: null, marks: [], arrow: null, glow: new Set(), line: null, route: [] });
    if (s.at === "play" && this.#game.id === "horlandet") {
      const a = s.qs[s.i]!, { about } = asked(a.q);
      // Drawn anew each time it is asked: the country comes back, and not always with the same song.
      s.sanger = sangene(this.#r.songs(), about, seed()); s.valg = valgene(this.#r.songs(), about, s.level, a.seed + a.i, this.#atlas.name);
      this.#paintGlobe();
    }
    if (s.at === "play" && s.vei.length) {
      this.#heleReisen(s, 1100); this.#paintGlobe();
    } else if (g.zoom > 1.05) g.flyTo(g.middle, 1, 900, () => this.#r.zoomButtons());
    this.#r.zoomButtons();
    this.#draw(); this.focus();
  }
  /** At most a minute and a half for each: a globe left alone over dinner is not an hour of practice. */
  #count(s: Play): void { s.spent += Math.min(90, Math.max(0, (Date.now() - s.since) / 1000)); s.since = Date.now(); }

  #rightKeys(s: Play): string[] { return asked(s.qs[s.i]!.q).right.flatMap((cc) => this.#r.byCc(cc)?.id ?? []); }
  /** The one the help leads to: of several neighbours always the same one, or the arrow would wander. */
  #aim(s: Play): string { return this.#rightKeys(s)[0]!; }

  tap(hit: { hit: string } | "zoom" | null, at: LonLat | null): void {
    const s = this.#s;
    if (s.at !== "play") return;
    if (s.end || this.#r.globe.flying || !hit) return; // a moving globe is not where she aimed
    s.cursor = null;
    if (hit === "zoom") { if (at) { this.#r.globe.flyTo(at, nearer(this.#r.globe.zoom), 650, () => this.#r.zoomButtons()); this.#r.zoomButtons(); S.flick(); this.#say("Trykk én gang til, så ser jeg hvilket land du mener."); } return; }
    this.#guess(hit.hit);
  }
  /** She turns the globe with her hand: the arrows begin from the middle again. */
  byHand(): void { const s = this.#s; if (s.at === "play" && s.cursor && !s.end) { s.cursor = null; this.#paintGlobe(); } }

  #guess(key: string): void {
    const s = this.#s, l = this.#r.land(key);
    if (s.at !== "play" || s.end || !l) return;
    if (this.#game.id === "landgaata") return this.#gåte(s, key, l);
    if (this.#game.id === "naboveien") return this.#reis(s, l);
    if (s.valg) return this.#velg(s, key, l);
    const a = s.qs[s.i]!, how = judge(a.q, l);
    if (how === "riktig") return this.#found(s, key);
    const { about } = asked(a.q), km = Math.min(...this.#rightKeys(s).map((k) => this.#borders.km(key, k) ?? 20_000));
    if (how === "rolig") {
      const vei = l.cc ? veiMellom(l.cc, about) : null;
      s.said = { is: `Det er ${l.name}.`, far: l.area_note ?? (vei ? `${vei} Men landene ligger ikke inntil hverandre.` : `Finn et land som ligger ved siden av ${this.#atlas.name(about)}.`), feel: "", heat: null };
      S.pop(false); this.#draw(); return;
    }
    if (s.tries.some((t) => t.key === key)) { s.said = { ...this.#words(s, l.name, km, s.tries.at(-1)!.km), feel: "Det har du prøvd." }; S.pop(false); this.#draw(); return; }
    s.said = this.#words(s, l.name, km, s.tries.at(-1)?.km ?? null);
    // Where the question is which country it is, «Det er Norge» would be the answer to it.
    if (asked(a.q).kind === "hør") s.said.is = `Nei, musikken er ikke fra ${l.name}.`;
    if (asked(a.q).kind === "hovedstad") s.said.is = `Du valgte ${l.name}.${l.capital ? ` Hovedstaden der heter ${l.capital}.` : ""}`;
    this.#miss(s, a);
    s.tries.push({ key, name: l.name, km });
    s.help = Math.max(s.help, helpAfter(s.tries.length, s.second)) as Help;
    S.flick();
    this.#helpNow(s);
  }
  #words(s: Play, tapped: string, km: number, last: number | null): NonNullable<Play["said"]> {
    const { kind, about } = asked(s.qs[s.i]!.q);
    // The flag alone is the question on the fourth level: the name is what she is to find out.
    const w = missWords(tapped, kind === "finn" ? this.#atlas.name(about) : kind === "nabo" ? "Nærmeste svar" : null, km, last);
    // Next to a right one, but not to the country in the question: "Naboland" would say that it was.
    return { ...w, feel: kind === "nabo" ? w.feel.replace("Naboland. ", "") : w.feel, heat: heatOf(km) };
  }
  // ── Landgåta: a guess against the clues she has read ──
  #gåte(s: Play, key: string, l: Land): void {
    const a = s.qs[s.i]!, d = dømGåte(a.q, l, s.lest);
    if (d.hva === "riktig") return this.#found(s, key);
    if (l.area_note) { s.said = { is: `Det er ${l.name}.`, far: l.area_note, feel: "", heat: null }; S.pop(false); this.#draw(); return; }
    s.brudd = d.hva === "brudd" ? d.nr : null;
    // It could have been: she has thought right, and gets one more to think of.
    if (d.hva === "kanskje") { s.said = { is: d.passer ? `Det kunne vært ${l.name}! Men det er et annet land.` : `Nei, det er ikke ${l.name}.`, far: s.lest < sporene(a.q).length ? "Her er en ledetråd til." : "", feel: "", heat: null }; s.lest = Math.min(sporene(a.q).length, s.lest + 1); S.pop(); }
    else { s.said = { is: `Du valgte ${l.name}.`, far: d.nei, feel: "", heat: null }; this.#miss(s, a); S.flick(); }
    if (!s.tries.some((t) => t.key === key)) s.tries.push({ key, name: l.name, km: 20_000 });
    this.#paintGlobe(); this.#draw(); this.focus();
  }
  // ── Hør landet: a song, and some countries to choose among or the whole globe ──
  #hør(): void {
    const s = this.#s;
    if (s.at !== "play" || !s.sanger.length || s.lyd === "venter") return;
    const x = s.sanger[s.nr]!, her = s.i, igjen = s.second;
    s.lyd = "venter"; this.#draw(); this.focus();
    void this.#r.host.hear(x).then((ok) => {
      const n = this.#s;
      // She may have gone on, or out, before the speaker answered.
      if (n.at !== "play" || n.i !== her || n.second !== igjen || n.sanger[n.nr] !== x) return;
      n.lyd = ok ? "spiller" : "stille";
      const on = document.activeElement as HTMLElement | null, i = on ? Array.from(this.#r.panel.querySelectorAll<HTMLElement>("[data-kl-nav]")).indexOf(on) : -1;
      this.#draw();
      // The page is drawn anew: the light stays where she had moved it in the meantime.
      if (i >= 0) this.#r.panel.querySelectorAll<HTMLElement>("[data-kl-nav]")[i]?.focus({ preventScroll: true });
    });
  }
  /** One of the countries to choose among, by its flag or on the globe. */
  #velg(s: Play, key: string, l: Land): void {
    if (l.cc === asked(s.qs[s.i]!.q).about) return this.#found(s, key);
    if (!l.cc || !s.valg!.includes(l.cc)) { s.said = { is: `Det er ${l.name}.`, far: "Velg et av landene på lista.", feel: "", heat: null }; S.pop(false); this.#draw(); this.focus(); return; }
    this.#miss(s, s.qs[s.i]!);
    this.#bort(s, l.cc, `Nei, musikken er ikke fra ${l.name}.`);
    S.flick();
  }
  /** One that is not it is taken off the list. When only the right one is left, it is shown. */
  #bort(s: Play, cc: string, is: string): void {
    s.valg = s.valg!.filter((x) => x !== cc);
    s.said = { is, far: "Hør gjerne en gang til.", feel: "", heat: null };
    if (s.valg.length === 1) return this.#show(s, this.#aim(s));
    this.#paintGlobe(); this.#draw(); this.focus();
  }

  // ── Naboveien: one border at a time ──
  #reis(s: Play, l: Land): void {
    const her = s.vei.at(-1)!, navn = this.#atlas.name(her);
    if (l.area_note || !l.cc) { s.said = { is: `Det er ${l.name}.`, far: l.area_note ?? "", feel: "", heat: null }; S.pop(false); this.#draw(); return; }
    const g = gå(s.vei, l.cc);
    if (g.hva === "her" || g.hva === "ikke") { s.said = { is: g.hva === "her" ? `Du er i ${l.name} nå.` : `${l.name} grenser ikke til ${navn}.`, far: `Velg et land som grenser til ${navn}.`, feel: "", heat: null }; S.pop(false); this.#draw(); return; }
    s.vei = g.vei; s.help = 0; s.cursor = null;
    s.said = { is: g.hva === "tilbake" ? `Tilbake til ${l.name}.` : `Nå er du kommet til ${l.name}.`, far: veiMellom(her, l.cc) ?? "", feel: "", heat: null };
    if (g.hva === "fram") this.#r.stamp(l.id, false);
    if (l.cc === turen(s.qs[s.i]!.q).til) return this.#framme(s, "found");
    S.flick();
    const sh = this.#r.globe.shape(l.id); if (sh) this.#r.globe.flyTo(sh.at, Math.max(1.6, this.#r.globe.zoom), 700, () => this.#r.zoomButtons());
    this.#paintGlobe(); this.#draw(); this.focus();
  }
  /** There, by herself, or shown the way. */
  #framme(s: Play, end: "found" | "shown"): void {
    const a = s.qs[s.i]!, t = turen(a.q), til = this.#r.byCc(t.til)!;
    if (end === "shown") { this.#miss(s, a); s.vei = korteste(t.fra, t.til, KJENT)!; }
    else if (!s.missed.includes(a)) { s.right++; s.known.push(a.key); }
    s.end = end; s.cursor = null; s.said = null; s.found.push(til.id);
    if (end === "found") { this.#r.stamp(til.id, true); S.sparkle(7); } else S.pop();
    this.#heleReisen(s, 900);
    this.#paintGlobe(til.id); this.#draw(); this.focus();
  }
  /** The whole journey in the picture, as near as it can be: both ends, a shortest way, and where she has been. */
  #heleReisen(s: Play, ms: number): void {
    const g = this.#r.globe, t = turen(s.qs[s.i]!.q), at = (cc: string) => g.shape(this.#r.byCc(cc)?.id ?? "")?.at, midt = geoInterpolate(at(t.fra)!, at(t.til)!)(0.5) as LonLat;
    const ut = Math.max(...[...korteste(t.fra, t.til, KJENT)!, ...s.vei].flatMap((cc) => { const p = at(cc); return p ? [geoDistance(midt, p)] : []; }));
    g.flyTo(midt, Math.max(1, Math.min(3.4, 0.62 / Math.sin(Math.min(Math.PI / 2, ut + 0.05)))), ms, () => this.#r.zoomButtons());
  }
  /** The first miss, or the first help: this one is not found on the first try. */
  #miss(s: Play, a: Asked): void { if (!s.second && !s.missed.includes(a)) s.missed.push(a); }

  help(): void {
    const s = this.#s;
    if (s.at !== "play" || s.end) return;
    // One more clue is hers for the asking; so is a hand on the way.
    if (this.#game.id === "landgaata" && s.lest < sporene(s.qs[s.i]!.q).length) { s.lest++; s.brudd = null; s.said = null; S.pop(); this.#paintGlobe(); this.#draw(); this.focus(); return; }
    if (this.#game.id === "naboveien") { s.help = s.help ? 2 : 1; s.said = null; S.pop(); this.#paintGlobe(); this.#draw(); this.focus(); return; }
    if (this.#game.id === "horlandet" && !s.spor) { s.spor = true; s.said = null; S.pop(); this.#draw(); this.focus(); return; }
    this.#miss(s, s.qs[s.i]!);
    if (s.valg) { const { about } = asked(s.qs[s.i]!.q), vekk = s.valg.find((cc) => cc !== about)!; S.pop(); return this.#bort(s, vekk, `Musikken er ikke fra ${this.#atlas.name(vekk)}.`); }
    s.help = Math.min(5, Math.max(2, s.help + 1)) as Help;
    S.pop();
    this.#helpNow(s);
  }
  /** What the step of the help does with the globe. */
  #helpNow(s: Play): void {
    const g = this.#r.globe, key = this.#aim(s), to = g.shape(key)?.at;
    if (s.help >= 5) return this.#show(s, key);
    if (to && (s.help === 3 || s.help === 4)) g.flyTo(geoInterpolate(g.middle, to)(s.help === 3 ? 0.5 : 0.8) as LonLat, 1, 1100, () => this.#r.zoomButtons());
    this.#paintGlobe(); this.#draw(); this.focus();
  }
  #show(s: Play, key: string): void {
    s.end = "shown"; s.cursor = null;
    if (!s.second) s.again.push(s.qs[s.i]!);
    this.#lookAt(key);
  }
  #found(s: Play, key: string): void {
    const a = s.qs[s.i]!, clean = !s.missed.includes(a);
    s.end = "found"; s.cursor = null;
    if (!s.second && clean) { s.right++; s.known.push(a.key); }
    s.found.push(key);
    this.#r.stamp(key, true);
    S.sparkle(7);
    this.#lookAt(key);
  }
  #lookAt(key: string): void {
    const g = this.#r.globe, sh = g.shape(key);
    if (sh) g.flyTo(sh.at, Math.min(4, zoomFor(sh.span, g.radius, 1)), 900, () => this.#r.zoomButtons());
    this.#paintGlobe(key);
    this.#draw(); this.focus();
  }
  #next(): void {
    const s = this.#s;
    if (s.at !== "play" || !s.end) return;
    this.#count(s);
    if (s.i + 1 < s.qs.length) { this.#s = { ...s, i: s.i + 1, ...fresh(s.qs[s.i + 1]) }; return this.#ask(); }
    if (!s.second && s.again.length) { const qs = onceMore(s.again, seed()); this.#s = { ...s, second: true, qs, i: 0, ...fresh(qs[0]) }; return this.#ask(); }
    const had = this.#standing(s.level).stars;
    this.#report(s);
    this.#s = { at: "done", level: s.level, right: s.right, asked: s.asked, had, found: [...new Set(s.found)] };
    this.#r.globe.show({ chosen: null, arrow: null, marks: [], route: [], glow: new Set(s.found) });
    this.#r.globe.flyTo(this.#r.globe.middle, 1, 900, () => this.#r.zoomButtons());
    if (s.right * 10 >= s.asked * 8) S.land(); else S.pop();
    this.#draw(); this.focus();
  }
  #report(s: Play): void {
    this.#r.host.report({
      game: this.#game.id, subject: "samfunnsfag", level: s.level, right: s.right, asked: s.asked, seconds: Math.round(s.spent), top: s.level === this.#game.levels.at(-1),
      missed: s.missed.map(({ seed: n, i, key, q }) => ({ seed: n, i, key, text: askedText(q, this.#atlas) })), known: s.known,
    }, after(this.#standing(s.level), { right: s.right, asked: s.asked, day: today() }));
  }

  // ── what the globe shows ──
  #paintGlobe(end: string | null = null): void {
    const s = this.#s, g = this.#r.globe;
    if (s.at !== "play") return;
    if (this.#game.id === "naboveien") return this.#paintVei(s);
    // In a riddle it is not far or near that counts: one colour, and not the blue of the sea.
    const marks: Mark[] = s.tries.map((t, i) => ({ key: t.key, color: this.#game.id === "landgaata" ? GJETTET : HEAT[heatOf(t.km)]!, name: i === s.tries.length - 1 && !end && !s.cursor ? t.name : undefined }));
    const { kind, about } = asked(s.qs[s.i]!.q), home = kind === "nabo" ? this.#r.byCc(about) : null, aim = this.#aim(s), part = this.#r.land(aim)?.continent;
    // Whose neighbour it is: the place to begin, once she has missed.
    if (home && (s.help >= 2 || end)) marks.push({ key: home.id, color: "#fff", name: home.name });
    // The countries a clue names stand on the globe: a clue is of no use to one who does not know where they are.
    if (kind === "gåte") for (const cc of new Set(sporene(s.qs[s.i]!.q).slice(0, s.lest).flatMap((x) => x.navn))) { const n = this.#r.byCc(cc); if (n) marks.push({ key: n.id, color: "#fff", name: n.name }); }
    if (s.valg && !end) for (const cc of s.valg) { const n = this.#r.byCc(cc); if (n) marks.push({ key: n.id, color: "#fff", name: n.name }); }
    if (end) marks.push({ key: end, color: FOUND, name: this.#r.land(end)?.name });
    g.show({
      marks, chosen: s.cursor && !end ? { key: s.cursor, quiet: true } : null,
      arrow: !end && s.help >= 2 ? g.shape(aim)?.at ?? null : null,
      glow: new Set(!end && s.help === 4 ? g.shapes.filter((x) => this.#r.land(x.key)?.continent === part && !s.tries.some((t) => t.key === x.key)).map((x) => x.key) : []),
    });
  }

  /** The journey: where she is, where she is going, and the way she has gone. */
  #paintVei(s: Play): void {
    const g = this.#r.globe, t = turen(s.qs[s.i]!.q), id = (cc: string) => this.#r.byCc(cc)?.id ?? "", at = (cc: string) => g.shape(id(cc))?.at, her = s.vei.at(-1)!, neste = s.help >= 2 ? korteste(her, t.til, KJENT)?.[1] : undefined;
    // The last ones get their signs first: the two ends, when it is over.
    const marks: Mark[] = [...new Set(s.end ? [...s.vei.filter((cc) => cc !== t.fra && cc !== t.til), t.fra, t.til] : s.vei)].map((cc) => ({ key: id(cc), color: cc === her && !s.end ? "#ff9aa6" : "#9fd3ff", name: s.end || cc === her ? this.#atlas.name(cc) : undefined }));
    if (her !== t.til) marks.push({ key: id(t.til), color: FOUND, name: this.#atlas.name(t.til) });
    if (neste && neste !== t.til) marks.push({ key: id(neste), color: "#fff", name: this.#atlas.name(neste) });
    g.show({ marks, route: s.vei.map(at).filter((p): p is LonLat => !!p), chosen: s.cursor && !s.end ? { key: s.cursor, quiet: true } : null, arrow: s.end ? null : at(t.til) ?? null, glow: new Set(!s.end && s.help ? videre(her).map(id).filter((k) => !marks.some((m) => m.key === k)) : []) });
  }

  // ── the page beside it ──
  #say(text: string): void { const el = this.#r.panel.querySelector("[data-kl-tip]"); if (el) el.textContent = text; }
  /** While she guesses, the strip that says what plays keeps the song's name to itself: «Scotland the Brave» is no riddle. */
  #secret(): void { const s = this.#s; document.documentElement.toggleAttribute("data-hemmelig", s.at === "play" && !s.end && !!s.lyd); }
  #draw(): void {
    this.#secret();
    const s = this.#s, p = this.#r.panel;
    if (s.at === "levels") {
      this.#r.globe.show({ marks: [], route: [], arrow: null, chosen: null, glow: new Set() });
      const sleep = this.#r.host.asleep();
      if (sleep) { p.innerHTML = `<h2 class="kl-h">Spill</h2><p class="kl-lead">${esc(sleep)}</p>`; this.#r.hints(`<span><kbd>Esc</kbd> kloden</span>`); return; }
      let last = 1; try { last = Number(localStorage.getItem(LEVEL_KEY + this.#game.id)) || 1; } catch { /* the first */ }
      const o = ORD[this.#game.id]!; last = Math.min(last, this.#game.levels.length);
      p.innerHTML = `<div class="kl-games" role="group" aria-label="Hvilket spill?">${this.#games.map((g, i) => `<button type="button" data-kl-nav data-kl-go="game" data-game="${i}" tabindex="-1" aria-pressed="${g === this.#game}">${esc(g.name)}</button>`).join("")}</div>
        <p class="kl-lead">${esc(o.lead)}</p>
        <div class="kl-levels" data-n="${this.#game.levels.length}">${this.#game.levels.map((l) => `<button type="button" class="kl-level" data-kl-nav data-kl-go="level" data-level="${l}" tabindex="-1"${l === last ? " data-kl-first" : ""}>
          <b>${l}</b><span>${esc(o.levels[l - 1]!)}</span>${stars(this.#standing(l).stars)}</button>`).join("")}</div>
        <div class="kl-stige" data-kl-star>${this.#rungs(last)}</div>`;
      this.#r.hints(`<span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> nivå</span><span><kbd>Enter</kbd> spill</span>`);
      return;
    }
    if (s.at === "done") {
      const now = this.#standing(s.level), more = now.stars - s.had, o = ORD[this.#game.id]!, words = s.right === s.asked ? o.alle : s.right * 10 >= s.asked * 8 ? "Du kjenner kloden godt." : "Nå kjenner du kloden litt bedre.";
      p.innerHTML = `<div class="kl-end">${stars(now.stars)}<p class="kl-end__name">${STAR_NAME[now.stars]}</p><h2 class="kl-h">${words}</h2><p class="kl-lead">${esc(o.line(s.right, s.asked))}</p>
        <div class="kl-end__flags" role="img" aria-label="Du var i ${esc(list(s.found.map((k) => this.#r.land(k)?.name ?? "")))}">${s.found.map((k) => `<img src="${esc(flagUrl(this.#r.land(k)?.cc))}" alt="">`).join("")}</div>
        ${more > 0 ? `<p class="kl-star"><b>${more === 1 ? "Du fikk en ny stjerne." : `Du fikk ${more === 2 ? "to" : "tre"} nye stjerner.`}</b></p>` : ""}<div class="kl-stige">${this.#rungs(s.level, s)}</div>
        <div class="kl-do"><button type="button" class="kl-btn is-main" data-kl-nav data-kl-go="again" data-kl-first tabindex="-1"><span>Neste</span><kbd>Enter</kbd></button><button type="button" class="kl-btn" data-kl-nav data-kl-go="levels" tabindex="-1"><span>Bytt nivå</span></button><button type="button" class="kl-btn" data-kl-nav data-kl-go="pass" tabindex="-1"><span>Se i passet</span></button></div></div>`;
      this.#r.hints(`<span><kbd>←</kbd><kbd>→</kbd> velg</span><span><kbd>Enter</kbd> gå videre</span>`);
      return;
    }
    const { q } = s.qs[s.i]!, { kind, about } = asked(q);
    if (kind === "reise") return this.#drawVei(s);
    if (kind === "hør") return this.#drawHør(s);
    const l = this.#r.byCc(about), url = esc(flagUrl(about)), aim = this.#r.land(this.#aim(s));
    const hit = s.end === "found" ? this.#r.land(s.found.at(-1)!) : aim;
    // The flag would say it, where the riddle or the capital is the question.
    const skjult = !s.end && (kind === "gåte" || kind === "hovedstad"), ask = s.end && kind !== "nabo" ? l!.name : kind === "gåte" ? "Hvilket land er det?" : q.prompt;
    p.innerHTML = `
      <div class="kl-pips" role="img" aria-label="${s.second ? "En gang til" : `Land ${s.i + 1} av ${s.qs.length}`}">${s.qs.map((_, k) => `<i class="${k < s.i ? "done" : k === s.i ? "now" : ""}"></i>`).join("")}${s.second ? `<span>${s.qs.length === 1 ? "Vi tar denne en gang til" : "Vi tar disse en gang til"}</span>` : ""}</div>
      <div class="kl-ask kl-ask--${kind}${skjult ? " is-bare" : ""}">${skjult ? "" : `<img src="${url}" alt="">`}<h2 style="--n:${kind === "flagg" && !s.end ? 12 : kind === "nabo" ? 20 : ask.length}">${esc(ask)}</h2>${s.end === "found" ? `<span class="kl-seal is-found is-fresh"><b>Funnet</b><small>${stampDay(new Date().toISOString())}</small></span>` : ""}</div>
      <div class="kl-answer">${kind === "gåte" ? this.#sporListe(s) : ""}${s.end ? this.#endWords(s, hit?.name ?? "", hit?.fact) : `
        ${s.said ? `<p class="kl-said">${esc(s.said.is)} ${esc(s.said.far)}</p>${s.said.feel ? `<p class="kl-feel"${s.said.heat === null ? "" : ` style="--heat:${HEAT[s.said.heat]}"`}><i aria-hidden="true"></i>${esc(s.said.feel)}</p>` : ""}` : `<p class="kl-said is-first">${kind === "nabo" ? "Finn et land som ligger inntil. Det kan være flere riktige." : kind === "gåte" ? "Trykk på landet når du tror du vet det." : kind === "hovedstad" ? "Finn landet på kloden, og trykk på det." : "Hvor på kloden er det?"}</p>`}
        ${s.tries.length > 1 ? `<ol class="kl-tries" aria-label="Det du har prøvd">${s.tries.slice(-6).map((t) => `<li style="--heat:${kind === "gåte" ? GJETTET : HEAT[heatOf(t.km)]}">${flagUrl(this.#r.land(t.key)?.cc) ? `<img src="${esc(flagUrl(this.#r.land(t.key)?.cc))}" alt="">` : ""}<span>${esc(t.name)}</span></li>`).join("")}</ol>` : ""}
        <p class="kl-tip" data-kl-tip aria-live="polite">${HELP_WORDS[s.help]}</p>`}</div>
      <div class="kl-do">${s.end ? `<button type="button" class="kl-btn is-main" data-kl-nav data-kl-go="next" data-kl-first tabindex="-1"><span>Neste</span><kbd>Enter</kbd></button>`
        : `<button type="button" class="kl-btn" data-kl-nav data-kl-go="help" tabindex="-1"><span>${kind === "gåte" && s.lest < sporene(q).length ? "Neste ledetråd" : s.help >= 4 ? "Vis meg landet" : "Hjelp meg litt"}</span><kbd>H</kbd></button>`}</div>`;
    this.#r.hints(s.end ? `<span><kbd>Enter</kbd> neste</span>` : `<span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> gå til et land</span><span><kbd>Enter</kbd> svar</span><span><kbd>+</kbd><kbd>−</kbd> nærmere og lenger unna</span>`);
  }
  /** The three stars at a level, what each of them takes and what is missing: the same words as in Øv og lek (stars.ts, ladder). */
  #rungs(level: number, round?: { right: number; asked: number }): string {
    const o = ORD[this.#game.id]!, all = ladder(this.#standing(level), round?.asked ?? sizeOf(this.#game, level), { today: today(), round, board: o.board, task: o.task }), next = all.findIndex((x) => !x.got);
    return `<ol>${all.map((x, k) => `<li class="${x.got ? "is-got" : k === next ? "is-next" : ""}">${rungStars(k + 1, x.got)}<span><b>${esc(x.name)}</b> ${esc(x.takes)}.${x.now ? ` <em>${esc(x.now)}</em>` : ""}</span></li>`).join("")}</ol><p>${esc(o.counts ?? counts(false))}</p>`;
  }
  /** The clues she has read, the newest last, and the one her guess broke. When it is over, all of them. */
  #sporListe(s: Play): string {
    const alle = sporene(s.qs[s.i]!.q), n = s.end ? alle.length : s.lest;
    return `<ol class="kl-spor">${alle.slice(0, n).map((x, k) => `<li class="${s.brudd === k && !s.end ? "is-brudd" : k === n - 1 && !s.end ? "is-ny" : ""}">${esc(x.tekst)}</li>`).join("")}</ol>`;
  }
  /** The page of a journey: from, to, and the countries she has been through. */
  #drawVei(s: Play): void {
    const { q } = s.qs[s.i]!, t = turen(q), navn = this.#atlas.name, flagg = (cc: string) => `<img src="${esc(flagUrl(cc))}" alt="">`, best = korteste(t.fra, t.til, KJENT)!, n = s.vei.length - 1, grenser = (x: number) => (x === 1 ? "én grense" : `${x} grenser`);
    const slutt = s.end === "found" ? `<p class="kl-right">Du kom fram!</p><p class="kl-said is-first">${n === best.length - 1 ? `Veien din krysser ${grenser(n)}. Det går ikke an med færre.` : `Veien din krysser ${grenser(n)}. Det går an med ${best.length - 1}, gjennom ${esc(list(best.slice(1, -1).map(navn)))}.`} ${esc(veiMellom(s.vei.at(-2)!, t.til) ?? "")}</p>`
      : `<p class="kl-said">Slik kan du reise.</p><p class="kl-said is-first">Veien krysser ${grenser(best.length - 1)}. Det går ikke an med færre. ${esc(s.vei.slice(1).map((cc, k) => veiMellom(s.vei[k]!, cc) ?? "").filter(Boolean).join(" "))}</p>`;
    const hjelp = s.help && videre(s.vei.at(-1)!).includes(t.til) ? `Herfra kan du reise rett til ${navn(t.til)}.` : s.help === 1 ? "Landene som lyser, kan du reise videre til." : s.help >= 2 ? `Prøv ${navn(korteste(s.vei.at(-1)!, t.til, KJENT)![1]!)}.` : "";
    this.#r.panel.innerHTML = `
      <div class="kl-pips" role="img" aria-label="Reise ${s.i + 1} av ${s.qs.length}">${s.qs.map((_, k) => `<i class="${k < s.i ? "done" : k === s.i ? "now" : ""}"></i>`).join("")}</div>
      <div class="kl-ask kl-ask--reise"><div class="kl-fratil">${flagg(t.fra)}<i aria-hidden="true"></i>${flagg(t.til)}</div><h2 style="--n:${Math.max(16, q.prompt.length * 0.62)}">${esc(q.prompt)}</h2></div>
      <div class="kl-answer"><ol class="kl-vei${s.end ? " is-framme" : ""}" aria-label="Landene du har vært i">${s.vei.map((cc) => `<li>${flagg(cc)}<span>${esc(navn(cc))}</span></li>`).join("")}</ol>
        ${s.end ? slutt : `${s.said ? `<p class="kl-said">${esc(s.said.is)} ${esc(s.said.far)}</p>` : `<p class="kl-said is-first">Trykk på et land som grenser til ${esc(navn(s.vei.at(-1)!))}.</p>`}<p class="kl-tip" data-kl-tip aria-live="polite">${esc(hjelp)}</p>`}</div>
      <div class="kl-do">${s.end ? `<button type="button" class="kl-btn is-main" data-kl-nav data-kl-go="next" data-kl-first tabindex="-1"><span>Neste</span><kbd>Enter</kbd></button>`
        : `<button type="button" class="kl-btn" data-kl-nav data-kl-go="help" tabindex="-1"><span>Hjelp meg litt</span><kbd>H</kbd></button><button type="button" class="kl-btn" data-kl-nav data-kl-go="vis" tabindex="-1"><span>Vis hele veien</span></button>`}</div>`;
    this.#r.hints(s.end ? `<span><kbd>Enter</kbd> neste</span>` : `<span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> velg et land</span><span><kbd>Enter</kbd> reis dit</span><span><kbd>+</kbd><kbd>−</kbd> nærmere og lenger unna</span>`);
  }
  /** The page of a song: to hear it, a clue, and the countries to choose among. What it is called is told when it is over. */
  #drawHør(s: Play): void {
    const { q } = s.qs[s.i]!, { about } = asked(q), navn = this.#atlas.name, x = s.sanger[s.nr]!, flagg = (cc: string) => `<img src="${esc(flagUrl(cc))}" alt="">`;
    const lyd = s.lyd === "venter" ? "Høyttaleren finner fram sangen …" : s.lyd === "stille" ? "Det kom ingen lyd. Prøv en gang til." : s.lyd === "spiller" ? (s.valg ? "Hør etter, og velg et land." : "Hør etter, og finn landet på kloden.") : "Trykk på «Hør» når du er klar.";
    const tried = s.valg ? "" : s.tries.length > 1 ? `<ol class="kl-tries" aria-label="Det du har prøvd">${s.tries.slice(-6).map((t) => `<li style="--heat:${HEAT[heatOf(t.km)]}">${flagUrl(this.#r.land(t.key)?.cc) ? flagg(this.#r.land(t.key)!.cc!) : ""}<span>${esc(t.name)}</span></li>`).join("")}</ol>` : "";
    this.#r.panel.innerHTML = `
      <div class="kl-pips" role="img" aria-label="${s.second ? "En gang til" : `Sang ${s.i + 1} av ${s.qs.length}`}">${s.qs.map((_, k) => `<i class="${k < s.i ? "done" : k === s.i ? "now" : ""}"></i>`).join("")}${s.second ? `<span>${s.qs.length === 1 ? "Vi tar denne en gang til" : "Vi tar disse en gang til"}</span>` : ""}</div>
      <div class="kl-ask kl-ask--hør${s.end ? "" : " is-bare"}">${s.end ? flagg(about) : ""}<h2 style="--n:${s.end ? navn(about).length : 20}">${esc(s.end ? navn(about) : q.prompt)}</h2>${s.end === "found" ? `<span class="kl-seal is-found is-fresh"><b>Funnet</b><small>${stampDay(new Date().toISOString())}</small></span>` : ""}</div>
      <div class="kl-answer">${s.end ? `<p class="${s.end === "found" ? "kl-right" : "kl-said"}">${s.end === "found" ? "Riktig!" : `Musikken er fra ${esc(navn(about))}.`}</p>
          <div class="kl-sang">${x.album.cover ? `<img src="${esc(x.album.cover.sm)}" alt="" draggable="false">` : ""}<p><b>${esc(x.title)}</b><span>${esc(x.artist)}</span></p></div><p class="kl-fact"><i aria-hidden="true"></i>${esc(x.om)}</p>`
        : `<div class="kl-do kl-do--hør"><button type="button" class="kl-btn is-main" data-kl-nav data-kl-go="hør" data-kl-first tabindex="-1"><span>${s.lyd ? "Hør igjen" : "Hør"}</span><kbd>L</kbd></button>${s.lyd && s.sanger.length > 1 ? `<button type="button" class="kl-btn" data-kl-nav data-kl-go="sang" tabindex="-1"><span>En annen sang</span></button>` : ""}</div>
        ${s.said ? `<p class="kl-said">${esc(s.said.is)} ${esc(s.said.far)}</p>${s.said.feel ? `<p class="kl-feel"${s.said.heat === null ? "" : ` style="--heat:${HEAT[s.said.heat]}"`}><i aria-hidden="true"></i>${esc(s.said.feel)}</p>` : ""}` : `<p class="kl-said is-first">${lyd}</p>`}
        ${s.spor ? `<ol class="kl-spor kl-spor--en"><li class="is-ny">${esc(x.spor)}</li></ol>` : ""}
        ${s.valg ? `<div class="kl-valg" role="group" aria-label="Hvilket land?">${s.valg.map((cc) => `<button type="button" class="kl-btn" data-kl-nav data-kl-go="land" data-cc="${cc}" tabindex="-1">${flagg(cc)}<span>${esc(navn(cc))}</span></button>`).join("")}</div>` : tried}
        <p class="kl-tip" data-kl-tip aria-live="polite">${s.said && s.lyd === "stille" ? lyd : HELP_WORDS[s.help]}</p>`}</div>
      <div class="kl-do">${s.end ? `<button type="button" class="kl-btn is-main" data-kl-nav data-kl-go="next" data-kl-first tabindex="-1"><span>Neste</span><kbd>Enter</kbd></button>`
        : `<button type="button" class="kl-btn" data-kl-nav data-kl-go="help" tabindex="-1"><span>${!s.spor ? "Gi meg en ledetråd" : s.help >= 4 ? "Vis meg landet" : "Hjelp meg litt"}</span><kbd>H</kbd></button>`}</div>`;
    this.#r.hints(s.end ? `<span><kbd>Enter</kbd> neste</span>` : `<span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> ${s.valg ? "velg" : "gå til et land"}</span><span><kbd>Enter</kbd> svar</span><span><kbd>L</kbd> hør</span>`);
  }
  #endWords(s: Play, name: string, fact?: string): string {
    const { q } = s.qs[s.i]!, { kind, about, right } = asked(q), rest = right.map((cc) => this.#atlas.name(cc)).filter((n) => n !== name);
    const also = kind === "nabo" ? `${name} grenser til ${this.#atlas.name(about)}.${rest.length ? ` Det gjør også ${list(rest)}.` : ""}` : kind === "hovedstad" ? `Hovedstaden heter ${this.#atlas.capital(about)}.` : "";
    // A riddle that began with the fact has said it already.
    if (kind === "gåte" && q.prompt.includes("fakta:")) fact = undefined;
    return `${s.end === "found" ? `<p class="kl-right">Riktig!</p>` : `<p class="kl-said">Her er ${esc(name)}.</p>`}${also ? `<p class="kl-said is-first">${esc(also)}</p>` : fact ? `<p class="kl-fact"><i aria-hidden="true"></i>${esc(fact)}</p>` : ""}`;
  }

  // ── her hands ──
  click(t: HTMLElement): void {
    const go = t.dataset.klGo, s = this.#s;
    if (go === "level") this.#start(Number(t.dataset.level));
    else if (go === "game") { const n = Number(t.dataset.game); this.#game = this.#games[n]!; try { localStorage.setItem(GAME_KEY, this.#game.id); } catch { /* for this visit */ } S.flick(); this.#draw(); this.#r.panel.querySelector<HTMLElement>(`[data-game="${n}"]`)?.focus({ preventScroll: true }); }
    else if (go === "vis" && s.at === "play" && !s.end) this.#framme(s, "shown");
    else if (go === "help") { this.help(); }
    else if (go === "hør") this.#hør();
    else if (go === "sang" && s.at === "play" && !s.end) { if (s.lyd === "venter") return; s.nr = (s.nr + 1) % s.sanger.length; this.#hør(); }
    else if (go === "land" && s.at === "play" && !s.end) { const l = this.#r.byCc(t.dataset.cc!); if (l) this.#guess(l.id); }
    else if (go === "next") this.#next();
    else if (go === "again" && s.at === "done") this.#start(s.level);
    else if (go === "levels") { this.#s = { at: "levels" }; S.pop(false); this.#draw(); this.focus(); }
    else if (go === "pass") this.#r.goTo("pass");
  }
  key(e: KeyboardEvent): void {
    const s = this.#s, on = document.activeElement as HTMLElement | null, d = ({ ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" } as Record<string, Dir>)[e.key];
    if (!d && e.key !== "Enter" && !/^[hl]$/i.test(e.key)) return;
    e.preventDefault();
    const inPanel = !!on && this.#r.panel.contains(on);
    if (s.at === "play" && !s.end) {
      if (/^h$/i.test(e.key)) return this.help();
      if (/^l$/i.test(e.key)) { if (!e.repeat) this.#hør(); return; }
      // Some countries to choose among: the arrows walk the page. With the whole globe they walk that, as in the other games.
      if (d && s.valg) { (inPanel ? this.#r.host.nearest(d, this.#r.panel, on!) : this.#r.panel.querySelector<HTMLElement>("[data-kl-first]"))?.focus(); return; }
      if (e.key === "Enter") { if (e.repeat) return; if (inPanel) return on!.click(); if (s.cursor) this.#guess(s.cursor); else this.#say("Gå til et land med pilene, og svar med Enter."); return; }
      // On a journey the first arrow finds a country she can go to that way, if there is one. From Storbritannia it was five presses to Frankrike.
      const her = s.vei.at(-1), fra = s.cursor ?? (her ? this.#r.byCc(her)?.id ?? null : null);
      const to = d && ((her && !s.cursor ? this.#r.thatWay(fra, d, new Set(videre(her).flatMap((cc) => this.#r.byCc(cc)?.id ?? []))) : null) ?? this.#r.thatWay(fra, d));
      if (!to) return;
      s.cursor = to; if (inPanel) this.#r.focusGlobe();
      const sh = this.#r.globe.shape(to)!;
      this.#r.globe.flyTo(sh.at, zoomFor(sh.span, this.#r.globe.radius, this.#r.globe.zoom), 420, () => this.#r.zoomButtons());
      S.flick(); this.#paintGlobe();
      return;
    }
    if (e.key === "Enter") { if (!e.repeat) (inPanel ? on! : this.#r.panel.querySelector<HTMLElement>("[data-kl-first]"))?.click(); return; }
    if (!d) return;
    const n = inPanel ? this.#r.host.nearest(d, this.#r.panel, on!) : this.#r.panel.querySelector<HTMLElement>("[data-kl-nav]");
    n?.focus();
    const line = this.#r.panel.querySelector("[data-kl-star]"), level = Number(n?.dataset.level);
    if (line && level) line.innerHTML = this.#rungs(level);
  }
}
const fresh = (a?: Asked) => ({ tries: [] as Try[], help: 0 as Help, said: null, end: null, cursor: null, lest: 1, brudd: null, vei: a && asked(a.q).kind === "reise" ? [turen(a.q).fra] : [], sanger: [] as readonly Sang[], nr: 0, lyd: null, spor: false, valg: null });
/** Of two ways that are as short, the one through countries she has met before. */
const KJENT: ReadonlySet<string> = new Set(Object.keys(PLACES));
const HELP_WORDS = ["", "", "Pila viser hvilken vei du skal.", "Kloden snudde seg halve veien for deg.", "Landet er ett av dem som lyser.", ""] as const;
