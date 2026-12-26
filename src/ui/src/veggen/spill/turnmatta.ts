/**
 * Turnmatta (notes 38 and 39): the way to a cartwheel in four steps, and a figure that shows it. A room (engine.ts,
 * Game.room): nothing to answer, no points, no camera, no sound, and nobody is told that she looked. One thing to
 * think of at a time, in large letters; "Ut på matta" shows only that, so it can be read from the mat.
 *
 * How the figure moves is turnfigur.ts, how it looks turnbilder.ts; here is the page. All four steps are there from
 * the start (the owner, 2026-12-26). What a parent must know is in /admin (store/newGames.ts), not in her way.
 *
 * Keys: the arrows between the buttons, Enter presses. 1 to 4 take the figure from one landing to the next, at her own speed.
 */
import { roomScale, type Board, type Game, type RoomHost } from "./engine.ts";
import { klipp, type KlippId } from "./turnfigur.ts";
import { FARGE, tegnBilde, tegnKort, tegnMatte, utsnitt, type BildeValg, type Teip } from "./turnbilder.ts";

const W = 1707, H = 896, H_MAX = 980;
/** The picture on the stage; what stands over and under it takes the rest of the height. */
const CB = 1179, RESTEN = 262;
/** How fast: slowly, as it is, and from landing to landing. `STEG_S` is one press on ‹ or ›. */
const FART = { sakte: 0.4, vanlig: 1 } as const, TASTFART = 0.5, STEG_S = 0.08;
/** Nobody has touched anything for so long that the screen is dark by now: the figure stops too. */
const BORTE_MS = 10 * 60_000;

export interface Øvelse { klipp: KlippId; navn: string; gjør: string; teip: Teip }
export interface Steg {
  navn: string;
  /** The one thing to think of, and how it is broken in two lines when it fills the screen. */
  cue: string; stor: readonly string[];
  /** What she does; for the first step each movement says it itself. */
  gjør: readonly string[];
  /** When it is time for the next step. */
  videre: string;
  vis: BildeValg["vis"];
  øvelser: readonly Øvelse[];
  /** The moment on its card. */
  kort: number;
}
export const STEG: readonly Steg[] = [
  { navn: "Hender som bærer", cue: "Strake armer", stor: ["Strake", "armer"], gjør: [], videre: "Klar for neste når du klarer ti hopp fra side til side med strake armer.", vis: "armer", kort: 0.1, øvelser: [
    { klipp: "bjørn", navn: "Bjørnegang", gjør: "Rumpa høyt. Flytt en hånd og motsatt fot.", teip: null },
    { klipp: "hare", navn: "Harehopp", gjør: "Først begge hendene, så begge beina.", teip: null },
    { klipp: "side", navn: "Side til side", gjør: "Hendene står. Beina hopper over streken.", teip: "kort" },
  ] },
  { navn: "Rundt i ring", cue: "Hånd, hånd, fot, fot", stor: ["Hånd, hånd,", "fot, fot"], gjør: ["Lag en ring av teip, to meter tvers over.", "Slå små, lave hjul rundt den. Bøyde bein er helt fint."], videre: "Klar for neste når du hører fire slag, ett om gangen.", vis: "slag", kort: 1.31, øvelser: [{ klipp: "lavt", navn: "Lavt hjul", gjør: "", teip: "ring" }] },
  { navn: "Fra bue til strek", cue: "Nå langt fram", stor: ["Nå langt", "fram"], gjør: ["Gjør ringen om til en bue, og så til en strek.", "Start som en stjerne, og slutt som en stjerne."], videre: "Klar for neste når hender og føtter lander nær streken.", vis: "langt", kort: 0.72, øvelser: [{ klipp: "mellom", navn: "Hjul på en bue", gjør: "", teip: "bue" }] },
  { navn: "Beina opp", cue: "Spark mot taket", stor: ["Spark mot", "taket"], gjør: ["Samme hjul, men det bakerste beinet sparker høyere.", "Helt strake bein kommer seinere."], videre: "Vis noen hjulet ditt når du har lyst.", vis: "spark", kort: 1.43, øvelser: [{ klipp: "hjul", navn: "Hjulet", gjør: "", teip: "strek" }] },
];

/** Which step she was on, and which hand goes first: in the page's own memory, for that machine only. */
export interface Minne { steg: number; snudd: boolean }
const KEY = "veggen.turnmatta";
export function rens(v: unknown): Minne { const m = (v ?? {}) as Partial<Minne>; return { steg: Number.isInteger(m.steg) && m.steg! >= 0 && m.steg! < STEG.length ? m.steg! : 0, snudd: m.snudd === true }; }
const les = (): Minne => { try { return rens(JSON.parse(localStorage.getItem(KEY) ?? "{}")); } catch { return rens(null); } };
const skriv = (m: Minne): void => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* it lasts as long as the page */ } };

/** Where a press on landing `n` starts, and where it stops: from where she stands if she is between the one before and this one, else from the one before. The last one ends as a star. */
export function tilSlag(id: KlippId, n: number, t: number): { fra: number; til: number } {
  const k = klipp(id), før = n ? k.slag[n - 1].t : 0, slag = k.slag[n].t;
  return { fra: t >= før - 1e-6 && t < slag - 1e-3 ? t : før, til: n === k.slag.length - 1 ? k.tid - k.borte - 0.4 : slag };
}

const pil = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
function room(el: HTMLElement, _h: RoomHost): Board {
  const minne = les();
  let nr = 0, t = 0, går = false, mål: number | null = null, fart: keyof typeof FART = "sakte", stor = false, ch = 634, raf = 0, sist = 0, over = false, lyser = -2, rørt = performance.now();
  const rolig = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const steg = () => STEG[minne.steg], øvelse = () => steg().øvelser[nr] ?? steg().øvelser[0], k = () => klipp(øvelse().klipp);

  el.innerHTML = `<div class="tm">
    <header class="tm-head"><p class="tm-steg" data-tm-navn></p><h1 class="tm-cue" data-tm-cue></h1>
      <div class="tm-hand" role="group" aria-label="Hvilken hånd kommer først?" data-tm-hender><span>Først ned</span><div class="tm-valg"><button type="button" data-sp-nav data-tm-hand="0">Venstre hånd</button><button type="button" data-sp-nav data-tm-hand="1">Høyre hånd</button></div></div></header>
    <section class="tm-side"><ol class="tm-kort">${STEG.map((s, i) => `<li><button type="button" data-sp-nav data-tm-steg="${i}"><canvas width="184" height="152" aria-hidden="true"></canvas><span><small>Steg ${i + 1}</small><b>${s.navn}</b></span></button><div class="tm-mer" data-tm-mer="${i}"></div></li>`).join("")}</ol>
      <button class="tm-ut" type="button" data-sp-nav data-tm-ut>Ut på matta</button></section>
    <section class="tm-midt"><div class="tm-film"><canvas data-tm-matte aria-hidden="true"></canvas><canvas data-tm-bilde role="img"></canvas></div>
      <div class="tm-styr">
        <button class="tm-knapp tm-pil" type="button" data-sp-nav data-tm-flytt="-1" aria-label="Litt tilbake">${pil("M15 5l-7 7 7 7")}</button><button class="tm-knapp tm-gå" type="button" data-sp-nav data-tm-gå></button><button class="tm-knapp tm-pil" type="button" data-sp-nav data-tm-flytt="1" aria-label="Litt fram">${pil("M9 5l7 7-7 7")}</button>
        <div class="tm-valg tm-fart" role="group" aria-label="Fart"><button type="button" data-sp-nav data-tm-fart="sakte">Sakte</button><button type="button" data-sp-nav data-tm-fart="vanlig">Vanlig</button></div>
        <div class="tm-hoyre" data-tm-hoyre></div>
      </div></section>
    <section class="tm-stor" role="dialog" aria-modal="true" aria-label="Det ene å tenke på" data-tm-stor hidden></section>
  </div>`;
  const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const matte = $<HTMLCanvasElement>("[data-tm-matte]"), bilde = $<HTMLCanvasElement>("[data-tm-bilde]"), mc = matte.getContext("2d")!, bc = bilde.getContext("2d")!;

  const snitt = () => utsnitt(k(), CB, ch, minne.snudd);
  function mal(): void {
    if (over) return;
    const m = bilde.width / CB, kl = k(), borte = kl.borte, alfa = !borte ? 1 : t > kl.tid - borte ? 1 - (t - kl.tid + borte) / borte : går && mål === null ? Math.min(1, 0.15 + t / 0.25) : 1;
    bc.setTransform(m, 0, 0, m, 0, 0); bc.clearRect(0, 0, CB, ch);
    tegnBilde(bc, snitt(), kl, Math.min(t, kl.tid - borte), { teip: øvelse().teip, vis: steg().vis, alfa: Math.max(0, Math.min(1, alfa)) });
    // The key of the one that landed last is lit, as she is.
    let nå = -1; if (kl.slag.length === 4 && t <= kl.tid - borte) kl.slag.forEach((s, i) => { if (t >= s.t - 1e-6) nå = i; });
    if (nå !== lyser) { lyser = nå; el.querySelectorAll<HTMLElement>("[data-tm-slag]").forEach((b, i) => b.toggleAttribute("data-nå", i === nå)); }
  }
  function malMatte(): void { const m = matte.width / CB; mc.setTransform(m, 0, 0, m, 0, 0); mc.clearRect(0, 0, CB, ch); tegnMatte(mc, snitt(), k(), øvelse().teip); }
  function malKort(): void { el.querySelectorAll<HTMLCanvasElement>(".tm-kort canvas").forEach((f, i) => { const c = f.getContext("2d")!; c.clearRect(0, 0, f.width, f.height); tegnKort(c, f.width, f.height, STEG[i].øvelser[0].klipp, STEG[i].kort, minne.snudd); }); }

  /** The words and the buttons, after anything she does. */
  function si(): void {
    const s = steg(), fire = k().slag.length === 4;
    $("[data-tm-navn]").textContent = `Steg ${minne.steg + 1} · ${s.navn}`; $("[data-tm-cue]").textContent = s.cue;
    bilde.setAttribute("aria-label", `Figuren viser: ${øvelse().navn}`);
    el.querySelectorAll<HTMLElement>("[data-tm-steg]").forEach((b, i) => { b.setAttribute("aria-pressed", String(i === minne.steg)); const mer = $(`[data-tm-mer="${i}"]`), h = i !== minne.steg ? "" : `${(s.gjør.length ? s.gjør : [øvelse().gjør]).map((l) => `<p>${l}</p>`).join("")}<p class="tm-videre">${s.videre}</p>`; if (mer.innerHTML !== h) mer.innerHTML = h; });
    $("[data-tm-hender]").hidden = !fire; el.querySelectorAll<HTMLElement>("[data-tm-hand]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.tmHand === "1") === minne.snudd)));
    el.querySelectorAll<HTMLElement>("[data-tm-fart]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tmFart === fart)));
    $("[data-tm-gå]").textContent = går ? "Stopp" : "Start";
    const h = fire ? `<div class="tm-slag" role="group" aria-label="Fra slag til slag">${k().slag.map((x, i) => `<button type="button" data-sp-nav data-tm-slag="${i}" style="--f:${FARGE[i]}">${x.ord} <kbd>${i + 1}</kbd></button>`).join("")}</div>`
      : `<div class="tm-valg" role="group" aria-label="Øvelse">${s.øvelser.map((x, i) => `<button type="button" data-sp-nav data-tm-ovelse="${i}" aria-pressed="${i === nr}">${x.navn}</button>`).join("")}</div>`, plass = $("[data-tm-hoyre]"), hva = `${minne.steg}:${nr}`;
    if (plass.dataset.hva !== hva) { const på = (document.activeElement as HTMLElement | null)?.dataset.tmOvelse; plass.dataset.hva = hva; plass.innerHTML = h; lyser = -2; if (på) plass.querySelector<HTMLElement>(`[data-tm-ovelse="${på}"]`)?.focus({ preventScroll: true }); }
  }

  function gang(tid: number): void {
    raf = 0; if (over || !går) return;
    if (performance.now() - rørt > BORTE_MS) { sett(false); return; }
    const dt = Math.min(0.05, (tid - sist) / 1000 || 0.016); sist = tid;
    t += dt * (mål !== null ? TASTFART : FART[fart]);
    if (mål !== null && t >= mål) { t = mål; mål = null; går = false; si(); mal(); return; }
    if (t >= k().tid) t = 0;
    mal(); vekk(true);
  }
  // The picture moves only while she does.
  function vekk(videre = false): void { if (raf || over || !går) return; if (!videre) sist = performance.now(); raf = requestAnimationFrame(gang); }
  function sett(på: boolean): void { går = på; mål = null; if (på && t >= k().tid - k().borte) t = 0; si(); mal(); vekk(); }
  function flytt(d: number): void { const slutt = k().tid - k().borte; går = false; mål = null; t = Math.max(0, Math.min(slutt - 1e-3, t + d * STEG_S)); si(); mal(); }
  function slag(n: number): void {
    if (k().slag.length !== 4) return;
    const { fra, til } = tilSlag(øvelse().klipp, n, t); t = fra; mål = til; går = true;
    // Without movement she is simply there.
    if (rolig()) { t = n === 3 ? k().slag[3].t : til; mål = null; går = false; }
    si(); mal(); vekk();
  }
  function velg(s: number, ø = 0): void { minne.steg = s; nr = ø; skriv(minne); t = 0; mål = null; går = !rolig(); if (!går) t = k().slag[0]?.t ?? 0; si(); malMatte(); mal(); vekk(); }

  /** Only the cue, for when she stands on the mat. */
  const ark = $("[data-tm-stor]"), bak = [".tm-head", ".tm-side", ".tm-midt"];
  function vis(på: boolean): void {
    stor = på; ark.hidden = !på; for (const b of bak) $(b).inert = på;
    if (!på) { $("[data-tm-ut]").focus({ preventScroll: true }); vekk(); return; }
    går = false; mål = null; si(); mal();
    const s = steg(), ord = s.vis === "slag" ? s.stor.map((l, i) => l.split(" ").map((o, j) => `<span style="--f:${FARGE[i * 2 + j]}">${o}</span>`).join(" ")) : s.stor;
    ark.innerHTML = `<p>${ord.join("<br>")}</p><button type="button" data-sp-nav data-tm-inn>${pil("M15 5l-7 7 7 7")}Til figuren</button>`;
    $("[data-tm-inn]").focus({ preventScroll: true });
  }

  function fit(): void {
    const s = roomScale(innerWidth, innerHeight), w = innerWidth / s, h = (el.closest(".sp") ?? document.body).getBoundingClientRect().height / s, zoom = Math.min(w / W, h / H), st = $(".tm"), høyde = Math.min(H_MAX, Math.max(H, Math.floor(h / zoom)));
    st.style.zoom = zoom.toFixed(4); st.style.setProperty("--h", `${høyde}px`); ch = høyde - RESTEN; st.style.setProperty("--ch", `${ch}px`);
    const m = Math.min(1.6, zoom * s * devicePixelRatio); for (const f of [matte, bilde]) { f.width = Math.round(CB * m); f.height = Math.round(ch * m); }
    malMatte(); mal();
  }
  const klikk = (e: Event): void => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return;
    const d = b.dataset; rørt = performance.now();
    if (d.tmSteg) velg(Number(d.tmSteg)); else if (d.tmOvelse) velg(minne.steg, Number(d.tmOvelse)); else if (d.tmSlag) slag(Number(d.tmSlag));
    else if (d.tmHand) { minne.snudd = d.tmHand === "1"; skriv(minne); si(); malMatte(); malKort(); mal(); }
    else if (d.tmFart) { fart = d.tmFart as keyof typeof FART; if (mål !== null) mål = null; si(); } else if (d.tmFlytt) flytt(Number(d.tmFlytt));
    else if (d.tmGå !== undefined) sett(!går); else if (d.tmUt !== undefined) vis(true); else if (d.tmInn !== undefined) vis(false); else return;
    e.stopPropagation();
  };
  el.addEventListener("click", klikk); addEventListener("resize", fit);
  // The room itself may grow when it opens: the tablet takes its top row and the player away first after this is drawn.
  const rom = new ResizeObserver(() => { if (!over) fit(); }); rom.observe(el.closest(".sp") ?? document.body);
  fit(); velg(minne.steg); malKort(); $(`[data-tm-steg="${minne.steg}"]`).focus({ preventScroll: true });

  return {
    key(e) {
      rørt = performance.now();
      if (stor) { if (e.key !== "Escape") return e.key.startsWith("Arrow"); vis(false); return true; }
      if (/^[1-4]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && k().slag.length === 4) { slag(Number(e.key) - 1); return true; }
      return false;
    },
    way: () => (stor ? "Figuren" : null),
    close() { over = true; cancelAnimationFrame(raf); removeEventListener("resize", fit); rom.disconnect(); el.removeEventListener("click", klikk); },
  };
}

export const turnmatta: Game = {
  id: "turnmatta", subject: "kroppsøving", name: "Turnmatta", about: "Lær å slå hjul, i fire steg",
  levels: [1], group: "kropp", make: () => { throw new Error("Turnmatta has no questions"); }, room,
};
