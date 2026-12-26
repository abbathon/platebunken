/**
 * Glasset (note 33 §3.1 and §4.1): a tall glass, three things to pour and nine to drop in it. A room
 * (engine.ts, Game.room): nothing to answer, no stars, no sound, and nothing that is wrong. She may set her
 * guess first; it only stays there beside what happened.
 *
 * What happens is glasslogikk.ts, the drawings are glassbilder.ts; here is the page. A glass she is done with
 * goes to the windowsill, where the last six stand (glassminne.ts); a tap has one back. "Prøv på kjøkkenet" is a
 * card with something the page does not know (glasskjokken.ts).
 *
 * Keys: the arrows between the buttons, Enter takes a thing. While one hangs over the glass she stands on
 * Slipp: there ↑ ↓ are her guess, ← → lead away to the other buttons, Enter lets go, Esc puts it back. Everything is a button too, a tap in the glass sets the guess, and
 * nothing needs a drag.
 */
import { roomScale, type Board, type Game, type RoomHost } from "./engine.ts";
import { GLASS, TING, hell, helt, hvile, hvorfor, kanter, lagnavn, roer, steg, sted, ting, underveis, usikker, vetIkke, volum, type Fart, type Lag, type TingId, type VæskeId } from "./glasslogikk.ts";
import { STRÅLE, bilde, klare, tegn, type Dråpe } from "./glassbilder.ts";
import { glassnavn, les, settBort, skriv, verdt, type Glass, type Is } from "./glassminne.ts";
import { kortHtml } from "./glasskjokken.ts";

const W = 1707, H = 896, H_MAX = 980;
/** The canvas: centimetres to stage pixels, and what stands over and under the glass in it. */
const PX = 21, CB = 520, CH = 780, BUNN = 58;
const VÆSKER: readonly { id: VæskeId; navn: string }[] = [{ id: "vann", navn: "Vann" }, { id: "salt", navn: "Saltvann" }, { id: "olje", navn: "Olje" }];
/** Two may lie in the glass at once, side by side. */
const PLASS = [-3.4, 3.4] as const;
/** Seconds: one pouring, the glass running out, and each layer of a glass that comes back from the window. */
const HELL = 0.8, TØM = 0.4, LAG = 0.25;
/** What of the canvas is the glass itself, and how wide it stands on the sill. */
const MINI = { x: CB / 2 - 166, y: 150, b: 332, h: 625, bredde: 70 } as const;
const stor = (s: string) => s[0].toUpperCase() + s.slice(1);

interface Inni extends Fart { id: TingId; x: number; ro: boolean; vri: number; gjett: number | null }

function room(el: HTMLElement, _h: RoomHost): Board {
  let lag: Lag[] = [], inni: Inni[] = [], holdt: { id: TingId; x: number; gjett: number | null } | null = null;
  let sagt = "Hell noe i glasset, og velg en ting.", siste: TingId | null = null, viser = false, svevd = false;
  let bølge = 0, fase = 0, dråper: Dråpe[] = [], stråle: { id: VæskeId; igjen: number; før: Lag[] } | null = null, tømmer = 0, venter = false, flyr: HTMLElement | null = null, fyller: { igjen: number; tid: number; ting: Glass["inni"] } | null = null, prøvd = false, raf = 0, sist = 0, over = false;

  const minne = les();

  el.innerHTML = `<div class="gl">
    <header class="gl-head"><h1 class="gl-h">Glasset</h1><p class="gl-si" role="status" data-gl-si></p></header>
    <section class="gl-hylle" aria-label="Ting">${TING.map((t) => `<button class="gl-ting" type="button" data-sp-nav data-gl-ting="${t.id}"><span class="gl-pic"><img src="${bilde(t.id)}" alt="" draggable="false" style="height:${Math.round(30 + t.r * 20)}px"></span><b>${t.navn}</b></button>`).join("")}</section>
    <section class="gl-midt"><canvas class="gl-glass" data-gl-glass role="img" aria-label="Glasset" style="width:${CB}px;height:${CH}px"></canvas><div class="gl-navn" data-gl-navn></div><div class="gl-hold" data-gl-hold hidden>
      <button class="gl-pil" type="button" tabindex="-1" data-gl-opp aria-label="Høyere"><svg viewBox="0 0 24 24"><path d="M12 19V6M6 12l6-6 6 6"/></svg></button><button class="gl-pil" type="button" tabindex="-1" data-gl-ned aria-label="Lavere"><svg viewBox="0 0 24 24"><path d="M12 5v13M6 12l6 6 6-6"/></svg></button></div></section>
    <section class="gl-side"><div class="gl-hell">${VÆSKER.map((v) => `<button class="gl-mugge gl-mugge--${v.id}" type="button" data-sp-nav data-gl-hell="${v.id}"><svg viewBox="0 0 80 96" aria-hidden="true"><path class="gl-v" d="M15 40h43l-3 46a5 5 0 0 1-5 5H23a5 5 0 0 1-5-5Z"/><path class="gl-k" d="M10 8h50l8-3-7 15-4 66a6 6 0 0 1-6 5H22a6 6 0 0 1-6-5ZM60 30c17-4 20 26-3 30"/></svg><b>${v.navn}</b></button>`).join("")}</div>
      <button class="gl-btn gl-btn--slipp" type="button" data-sp-nav data-gl-slipp disabled>Slipp <kbd>Enter</kbd></button>
      <button class="gl-btn" type="button" data-sp-nav data-gl-hvorfor disabled>Hvorfor?</button>
      <button class="gl-btn" type="button" data-sp-nav data-gl-tom disabled>Nytt glass</button>
      <button class="gl-btn gl-btn--kort" type="button" data-sp-nav data-gl-kort><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 8.500h5M8 8.500v4"/></svg>Prøv på kjøkkenet</button>
      <p class="gl-oppdrag" data-gl-oppdrag><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.500"/><path d="M7.500 12.500l3 3 6-7"/></svg><span>Få poteten til å sveve midt i glasset.</span></p></section>
    <section class="gl-vindu" aria-label="Glassene dine" data-gl-vindu></section>
    <div class="gl-slør" data-gl-lukk hidden></div><section class="gl-kort" role="dialog" aria-modal="true" aria-labelledby="gl-kort-h" data-gl-ark hidden></section>
  </div>`;
  const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const flate = $<HTMLCanvasElement>("[data-gl-glass]"), c = flate.getContext("2d")!;

  const rolig = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** What is in the glass at this moment: it rises while she pours, and sinks when she empties it. */
  const nå = (): Lag[] => {
    if (fyller) { const p = (1 - fyller.igjen / fyller.tid) * lag.length; return lag.map((l, i) => ({ ...l, cm: l.cm * Math.max(0, Math.min(1, p - i)) })).filter((l) => l.cm > 0.01); }
    if (tømmer > 0) { const p = (tømmer / TØM) ** 0.5; return lag.map((l) => ({ ...l, cm: Math.max(0.01, l.cm * p) })); }
    if (!stråle) return lag;
    const u = Math.max(0, Math.min(1, (HELL - 0.08 - stråle.igjen) / (HELL - 0.2)));
    return underveis(stråle.før, lag, stråle.id, u * u * (3 - 2 * u));
  };
  /** A thing goes from the shelf to its place over the glass, or back: she sees that it is the same one. */
  function fly(id: TingId, x: number, tilbake: boolean, ferdig: () => void): void {
    flyr?.remove(); flyr = null;
    const b = $(`[data-gl-ting=${id}] img`).getBoundingClientRect(), g = flate.getBoundingClientRect(), m = g.width / CB, r = ting(id).r;
    if (rolig() || !b.width) { ferdig(); return; }
    const hø = 2 * r * PX * m, br = (hø * b.width) / b.height, der = { x: g.left + (CB / 2 + x * PX) * m - br / 2, y: g.top + (CH - BUNN - (GLASS.høyde + 0.6 + r) * PX) * m - hø / 2 };
    const i = document.createElement("img"); i.src = bilde(id); i.alt = ""; i.style.cssText = `position:fixed;left:0;top:0;z-index:300;pointer-events:none;width:${br}px;height:${hø}px;transform-origin:0 0`;
    const shelf = `translate(${b.left}px,${b.top}px) scale(${b.height / hø})`, over = `translate(${der.x}px,${der.y}px)`, midt = `translate(${(b.left + der.x) / 2}px,${Math.min(b.top, der.y) - 40 * m}px) scale(${(1 + b.height / hø) / 2})`;
    document.body.append(i); flyr = i;
    const a = i.animate((tilbake ? [over, shelf] : [shelf, midt, over]).map((transform) => ({ transform })), { duration: tilbake ? 160 : 240, easing: "cubic-bezier(.16,1,.3,1)" });
    a.onfinish = a.oncancel = () => { i.remove(); if (flyr === i) { flyr = null; ferdig(); } };
  }
  const inne = () => inni.map((i) => ({ t: ting(i.id), y: i.y }));
  const fri = () => PLASS.find((x) => !inni.some((i) => i.x === x)) ?? inni[0].x;

  function mal(): void {
    if (over) return;
    const m = flate.width / CB, k = kanter(nå(), inne());
    c.setTransform(m, 0, 0, m, 0, 0);
    const g = holdt && holdt.gjett !== null ? { x: holdt.x, y: holdt.gjett, id: holdt.id } : null, gjettet = [...inni].reverse().find((i) => i.gjett !== null);
    tegn(c, CB, CH, PX, BUNN, {
      kanter: k, inni, over: holdt && !flyr ? { id: holdt.id, x: holdt.x, y: GLASS.høyde + 0.6 + ting(holdt.id).r, vri: 0 } : null,
      merke: g ?? (gjettet ? { x: gjettet.x, y: gjettet.gjett!, id: gjettet.id } : null), bølge, fase, dråper, stråle: stråle ? { farge: STRÅLE[stråle.id], b: Math.min(1, stråle.igjen / 0.12) } : null,
    });
    // The name of each layer, beside it.
    const n = k.map((x) => `<span style="top:${Math.round(CH - BUNN - ((x.fra + x.til) / 2) * PX)}px">${stor(lagnavn(x.lag))}</span>`).join(""), navn = $("[data-gl-navn]");
    if (navn.innerHTML !== n) navn.innerHTML = n;
  }

  /** The words and the buttons, after anything she does. */
  function si(tekst?: string): void {
    if (tekst !== undefined) sagt = tekst;
    $("[data-gl-si]").textContent = sagt;
    el.querySelectorAll<HTMLElement>("[data-gl-ting]").forEach((b) => { const tatt = inni.some((i) => i.id === b.dataset.glTing) || holdt?.id === b.dataset.glTing; b.toggleAttribute("data-tatt", tatt); b.setAttribute("aria-pressed", String(tatt)); });
    const full = helt(lag) >= GLASS.maks;
    el.querySelectorAll<HTMLButtonElement>("[data-gl-hell]").forEach((b) => { b.disabled = full; });
    $<HTMLButtonElement>("[data-gl-slipp]").disabled = !holdt;
    $<HTMLButtonElement>("[data-gl-hvorfor]").disabled = !siste || !lag.length || viser;
    $<HTMLButtonElement>("[data-gl-tom]").disabled = !lag.length && !inni.length;
    $("[data-gl-hold]").hidden = !holdt || !lag.length;
    $("[data-gl-oppdrag]").toggleAttribute("data-klart", svevd);
  }
  /** The light goes to a button she can use: the thing she just let go, so that the next one is beside it. */
  function lys(på?: TingId): void { if (på || !el.contains(document.activeElement) || (document.activeElement as HTMLButtonElement).disabled) (holdt ? $("[data-gl-slipp]") : $(`[data-gl-ting=${på ?? siste ?? "kubbe"}]`)).focus({ preventScroll: true }); }

  // ── the windowsill ──
  const glasset = (): Glass => ({ lag: lag.map((l) => ({ ...l })), inni: fyller ? fyller.ting : inni.map((i) => ({ id: i.id, x: i.x, y: i.ro ? i.y : hvile(ting(i.id), lag) })) });
  function vindu(): void {
    const rad = $("[data-gl-vindu]");
    rad.innerHTML = minne.glass.map((g, n) => `<button class="gl-minne" type="button" data-sp-nav data-gl-minne="${n}" aria-label="${glassnavn(g, n + 1)}"><canvas width="${MINI.bredde * 2}" height="${Math.round((MINI.bredde * 2 * MINI.h) / MINI.b)}"></canvas></button>`).join("");
    rad.querySelectorAll("canvas").forEach((f, n) => {
      const g = minne.glass[n], d = f.getContext("2d")!, m = f.width / MINI.b;
      d.setTransform(m, 0, 0, m, -MINI.x * m, -MINI.y * m);
      tegn(d, CB, CH, PX, BUNN, { kanter: kanter(g.lag, g.inni.map((i) => ({ t: ting(i.id), y: i.y }))), inni: g.inni.map((i) => ({ ...i, vri: 0 })), over: null, merke: null, bølge: 0, fase: 0, dråper: [], stråle: null });
    });
  }
  /** The glass on the table is carried to the window as it is. */
  function sett(g: Glass): void {
    flyr?.remove(); flyr = null; holdt = null; stråle = null; dråper = []; bølge = 0; for (const i of inni) i.gjett = null; mal();
    const fra = flate.getBoundingClientRect(), kopi = document.createElement("canvas"); kopi.width = flate.width; kopi.height = flate.height; kopi.getContext("2d")!.drawImage(flate, 0, 0);
    minne.glass = settBort(minne.glass, g); skriv(minne); vindu();
    const der = $("[data-gl-minne='0']"), til = der.querySelector("canvas")!.getBoundingClientRect();
    if (rolig() || !til.width) return;
    const m = fra.width / CB, k = til.width / (MINI.b * m), x = til.left - MINI.x * m * k, y = til.top - MINI.y * m * k;
    kopi.style.cssText = `position:fixed;left:0;top:0;z-index:300;pointer-events:none;width:${fra.width}px;height:${fra.height}px;transform-origin:0 0`; document.body.append(kopi); der.style.visibility = "hidden";
    const a = kopi.animate([{ transform: `translate(${fra.left}px,${fra.top}px)` }, { transform: `translate(${(fra.left * 0.45 + x * 0.55)}px,${Math.min(fra.top, y) - 26 * m}px) scale(${(1 + k) / 2.3})`, offset: 0.55 }, { transform: `translate(${x}px,${y}px) scale(${k})` }], { duration: 450, easing: "cubic-bezier(.3,.1,.2,1)" });
    a.onfinish = a.oncancel = () => { kopi.remove(); der.style.visibility = ""; };
  }
  /** One from the window is on the table again, and the one that stood there takes a place on the sill. */
  function hentFram(n: number): void {
    const g = minne.glass[n]; if (!g || tømmer > 0 || fyller) return;
    const her = glasset(); minne.glass = settBort(minne.glass.filter((x) => x !== g), her); skriv(minne); vindu();
    flyr?.remove(); flyr = null; holdt = null; stråle = null; dråper = []; inni = []; siste = null; viser = false; venter = false;
    lag = g.lag.map((l) => ({ ...l })); fyller = { igjen: rolig() ? 0 : LAG * lag.length, tid: LAG * lag.length, ting: g.inni };
    si("Her er glasset ditt igjen."); lys(); vekk();
  }

  // ── the kitchen card ──
  const ark = $("[data-gl-ark]"), bak = [".gl-head", ".gl-hylle", ".gl-midt", ".gl-side", ".gl-vindu"];
  function kort(vis: boolean, opp = false): void {
    ark.hidden = !vis; $(".gl-slør").hidden = !vis; for (const b of bak) $(b).inert = vis;
    if (!vis) { $("[data-gl-kort]").focus({ preventScroll: true }); return; }
    ark.innerHTML = kortHtml(minne.kort, prøvd, el.closest(".tb") ? "nettbrettet" : "spillet");
    (ark.querySelector<HTMLElement>("[data-gl-provd]:not(:disabled), [data-gl-igjen]") ?? ark.querySelector<HTMLElement>(".gl-valg__b"))?.focus({ preventScroll: true });
    if (opp && !rolig()) ark.animate([{ opacity: 0, transform: "translate(-50%, calc(-50% + 24px))" }, { opacity: 1, transform: "translate(-50%, -50%)" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
  }
  function svar(gjett: Is | null, skjedde: Is | null): void { minne.kort = { gjett, skjedde }; prøvd = false; skriv(minne); kort(true); }

  function ta(id: TingId): void {
    if (tømmer > 0 || fyller) return;
    const alt = inni.find((i) => i.id === id);
    // Taken up again, it hangs over the place it lay in.
    if (alt) inni = inni.filter((i) => i !== alt);
    const ukjent = usikker(ting(id), lag);
    if (ukjent) { holdt = null; siste = null; viser = false; si(vetIkke(ting(id), ukjent)); vekk(); return; }
    for (const i of inni) i.gjett = null;
    holdt = { id, x: alt?.x ?? fri(), gjett: null }; viser = false; siste = null;
    si(lag.length ? "Hvor stopper den? Sett merket med pilene, eller bare slipp." : "Glasset er tomt. Hell noe i det først, eller bare slipp.");
    $("[data-gl-slipp]").focus({ preventScroll: true });
    if (alt) vekk(); else fly(id, holdt.x, false, mal);
    vekk();
  }
  function merk(opp: number): void {
    if (!holdt || !lag.length) return;
    const r = ting(holdt.id).r, topp = lag.reduce((n, l) => n + l.cm, 0) + r;
    holdt.gjett = Math.max(r, Math.min(topp, (holdt.gjett ?? Math.round(topp / 2)) + opp)); mal();
  }
  function slipp(): void {
    if (!holdt) return;
    flyr?.remove(); flyr = null;
    const h = holdt; holdt = null; venter = true;
    // It lifts the water, and what lay there goes with it.
    inni = [...inni.filter((i) => i.x !== h.x).map((i) => ({ ...i, ro: false })), { id: h.id, x: h.x, y: GLASS.høyde + 0.6 + ting(h.id).r, v: 0, ro: false, vri: 0, gjett: h.gjett }];
    siste = h.id; viser = false; si(""); lys(); vekk();
  }
  function helli(v: VæskeId): void {
    if (tømmer > 0 || fyller || helt(lag) >= GLASS.maks) return;
    const før = nå();
    // What the page does not know about is lifted out before it would have to say.
    const ny = hell(lag, v), ut = inni.find((i) => usikker(ting(i.id), ny)), hengt = holdt && usikker(ting(holdt.id), ny) ? holdt : null, vag = ut ?? hengt;
    if (vag) { inni = inni.filter((i) => i !== ut); if (hengt) holdt = null; siste = null; }
    for (const i of inni) { i.ro = false; i.gjett = null; }
    lag = ny; stråle = { id: v, igjen: rolig() ? 0 : HELL, før }; bølge = Math.max(bølge, 0.35); viser = false;
    si(vag ? vetIkke(ting(vag.id), usikker(ting(vag.id), ny)!) : v === "salt" && lag[0].salt < 1 && !lag[0].olje ? "Saltvannet sank ned og blandet seg med vannet." : helt(lag) >= GLASS.maks ? "Nå er glasset fullt." : ""); venter = false; lys(); vekk();
  }
  /** A new one on the table. The old one goes to the window; if there was only water in it, it runs out. */
  function tøm(): void { if (fyller || tømmer > 0) return; const g = glasset(); if (verdt(g)) { sett(g); tomt(); si("Glasset ditt står i vinduet. Her er et nytt."); } else if (rolig() || !lag.length) tomt(); else if (tømmer <= 0) { stråle = null; for (const i of inni) { i.ro = false; i.gjett = null; } tømmer = TØM; vekk(); } }
  function tomt(): void { tømmer = 0; lag = []; inni = []; holdt = null; siste = null; dråper = []; viser = false; si("Hell noe i glasset, og velg en ting."); lys(); vekk(); }

  /** Everything lies still: what happened, in one line. */
  function falt(i: Inni): void {
    const t = ting(i.id), s = sted(t, lag), navn = t.navn.toLowerCase();
    if (i.id === "potet" && s === "midt" && !svevd) { svevd = true; si(); }
    if (i.id !== siste || !venter) return;
    venter = false;
    si(!lag.length ? "Glasset er tomt." : s === "bunnen" ? `På bunnen: ${navn}.` : s === "toppen" ? `Øverst: ${navn}.` : `Midt i glasset: ${navn}.`);
  }

  // The picture moves only while something does: her laptop's graphics are weak.
  function gang(tid: number): void {
    raf = 0; if (over) return;
    const dt = Math.min(0.04, (tid - sist) / 1000 || 0.016); sist = tid;
    if (stråle && (stråle.igjen -= dt) <= 0) stråle = null;
    if (tømmer > 0 && (tømmer -= dt) <= 0) { tomt(); return; }
    // It is full again: what lay in it is let down from just over the surface.
    if (fyller && (fyller.igjen -= dt) <= 0) { const høyt = helt(lag) * GLASS.hell; inni = fyller.ting.map((i) => ({ id: i.id, x: i.x, y: Math.max(i.y, høyt + ting(i.id).r + 0.3), v: 0, ro: false, vri: 0, gjett: null })); siste = inni.at(-1)?.id ?? null; fyller = null; si(); }
    const flyt = nå();
    if (rolig()) for (const i of inni) { i.y = lag.length ? hvile(ting(i.id), lag) : ting(i.id).r; i.v = 0; }
    for (let n = 0; n < 5; n++) for (const i of inni) if (!i.ro) {
      const t = ting(i.id), k = kanter(flyt, inne()), topp = k.at(-1)?.til ?? 0, før = i.y - t.r > topp, s = steg(t, i, k, dt / 5);
      if (før && s.y - t.r <= topp && lag.length) { const f = Math.min(1, -s.v / 40), stor = Math.min(1, volum(t) / 216), n = Math.round(6 + 10 * stor); bølge = Math.max(bølge, 0.15 + 0.5 * stor * f); for (let d = 0; d < n; d++) { const u = d / (n - 1) - 0.5; dråper.push({ x: i.x + u * 2 * t.r, y: topp + 0.2, vx: u * (9 + 12 * stor), vy: (16 + 5 * ((d * 7) % 5)) * (0.65 + 0.45 * stor) * f, r: 0.12 + 0.05 * (d % 3) + 0.16 * stor }); } }
      i.y = s.y; i.v = s.v;
    }
    const k = kanter(flyt, inne()), overflate = k.at(-1)?.til ?? 0;
    // Still is when all of it is still: one that comes down lifts the others.
    if (!stråle && tømmer <= 0 && inni.some((i) => !i.ro) && inni.every((i) => roer(ting(i.id), i, k))) for (const i of inni) if (!i.ro) { i.ro = true; i.v = 0; falt(i); }
    // Only what floats is rocked.
    for (const i of inni) i.vri = i.y + ting(i.id).r > overflate ? Math.sin(fase * 0.8 + i.x) * bølge * 0.16 : 0;
    fase += dt * 9; bølge *= Math.exp(-1.5 * dt); if (bølge < 0.012) bølge = 0;
    dråper = dråper.map((d) => ({ ...d, x: d.x + d.vx * dt, y: d.y + d.vy * dt, vy: d.vy - 75 * dt })).filter((d) => d.y > (k.at(-1)?.til ?? 0) && Math.abs(d.x) < GLASS.bredde / 2 - 0.2);
    mal();
    if (stråle || tømmer > 0 || fyller || bølge || dråper.length || inni.some((i) => !i.ro)) vekk(true);
  }
  function vekk(videre = false): void { if (raf || over) return; if (!videre) sist = performance.now(); raf = requestAnimationFrame(gang); }

  function fit(): void {
    const s = roomScale(innerWidth, innerHeight), w = innerWidth / s, h = (el.closest(".sp") ?? document.body).getBoundingClientRect().height / s, zoom = Math.min(w / W, h / H), st = $(".gl");
    st.style.zoom = zoom.toFixed(4); st.style.setProperty("--h", `${Math.min(H_MAX, Math.max(H, Math.floor(h / zoom)))}px`);
    const m = Math.min(2, zoom * s * devicePixelRatio); flate.width = Math.round(CB * m); flate.height = Math.round(CH * m); mal();
  }
  const klikk = (e: Event): void => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("button,canvas,.gl-slør"); if (!t) return;
    const d = t.dataset;
    if (d.glMinne) hentFram(Number(d.glMinne)); else if (d.glKort !== undefined) kort(true, true); else if (d.glLukk !== undefined) kort(false);
    else if (d.glGjett) svar(d.glGjett as Is, null); else if (d.glSkjedde) svar(minne.kort.gjett, d.glSkjedde as Is); else if (d.glIgjen !== undefined) svar(null, null);
    else if (d.glProvd !== undefined || d.glIkke !== undefined) { prøvd = d.glProvd !== undefined; kort(true); }
    else if (d.glTing) ta(d.glTing as TingId); else if (d.glHell) helli(d.glHell as VæskeId); else if (d.glSlipp !== undefined) slipp(); else if (d.glTom !== undefined) tøm();
    else if (d.glOpp !== undefined) merk(1); else if (d.glNed !== undefined) merk(-1);
    else if (d.glHvorfor !== undefined && siste) { viser = true; si(hvorfor(ting(siste), lag)); lys(); }
    else if (d.glGlass !== undefined && holdt && lag.length) { const r = flate.getBoundingClientRect(), cm = (CH - BUNN - ((e as MouseEvent).clientY - r.top) * (CH / r.height)) / PX; holdt.gjett = 0; merk(cm); }
    else return;
    e.stopPropagation();
  };
  el.addEventListener("click", klikk); addEventListener("resize", fit);
  // The room itself may grow when it opens: the tablet takes its top row and the player away first after this is drawn.
  const rom = new ResizeObserver(() => { if (!over) fit(); }); rom.observe(el.closest(".sp") ?? document.body);
  vindu(); fit(); si(); lys(); void klare(TING.map((t) => t.id)).then(() => { if (!over) { mal(); vindu(); } });

  return {
    key(e) {
      if (!ark.hidden) { if (e.key !== "Escape") return false; kort(false); return true; }
      if (!holdt) return false;
      if (e.key === "Escape") { const { id, x } = holdt; holdt = null; si("Velg en ting."); lys(id); mal(); fly(id, x, true, () => {}); return true; }
      // Away from Slipp the arrows go between the buttons as they always do: another thing, one more pouring, Tøm glasset.
      const på = document.activeElement as HTMLElement | null, slipper = !el.contains(på) || !!på?.closest("[data-gl-slipp],[data-gl-hold]");
      if (slipper && e.key === "ArrowRight" && !$<HTMLButtonElement>("[data-gl-tom]").disabled) { $("[data-gl-tom]").focus({ preventScroll: true }); return true; }
      if (slipper && (e.key === "ArrowUp" || e.key === "ArrowDown") && lag.length) { merk(e.key === "ArrowUp" ? 1 : -1); return true; }
      return false;
    },
    way: () => (!ark.hidden ? "Glasset" : holdt ? "Hylla" : null),
    // What she leaves on the table stands in the window next time.
    close() { const g = glasset(); if (verdt(g)) { minne.glass = settBort(minne.glass, g); skriv(minne); } over = true; flyr?.remove(); cancelAnimationFrame(raf); removeEventListener("resize", fit); rom.disconnect(); el.removeEventListener("click", klikk); },
  };
}

export const glasset: Game = {
  id: "glasset", subject: "naturfag", name: "Glasset", about: "Hva flyter på hva? Hell, gjett og slipp",
  levels: [1], group: "nøtter", make: () => { throw new Error("Glasset has no questions"); }, room,
};
