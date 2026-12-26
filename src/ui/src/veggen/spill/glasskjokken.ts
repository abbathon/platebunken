/**
 * The kitchen card in Glasset (note 33 §4.2): "Is i to glass". The page does not know how it goes, and says so: she
 * marks what she thinks, goes and tries, and marks what happened. Only then comes the reason. Nothing is right or
 * wrong here. If it went another way than it mostly does, the card asks about the glasses and not about her.
 *
 * It takes more than an hour, so the card remembers her guess (glassminne.ts) and is where she left it.
 */
import type { Is, Kort } from "./glassminne.ts";

const HVA: Record<Is, string> = { uten: "Isen uten salt", med: "Isen med salt", likt: "Begge samtidig" };
const isglass = (x: number, farge: string, salt: boolean) => `<g transform="translate(${x} 0)"><path d="M4 26h36l-3 40a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4Z" fill="${farge}"/><path d="M2 6l5 60a5 5 0 0 0 5 4h20a5 5 0 0 0 5-4l5-60" fill="none" stroke="#5b7f96" stroke-width="3" stroke-linejoin="round"/><rect x="13" y="20" width="18" height="18" rx="4" fill="#f4fbff" stroke="#3f7ea6" stroke-width="2.500"/>${salt ? `<g fill="#fff"><circle cx="14" cy="50" r="2"/><circle cx="22" cy="58" r="2"/><circle cx="29" cy="48" r="2"/><circle cx="18" cy="64" r="2"/><circle cx="28" cy="62" r="2"/></g>` : ""}</g>`;
const FERSK = "#a9d8f0", SALT = "#6cc6bb";
const bilde = (i: Is) => `<svg viewBox="0 0 ${i === "likt" ? 96 : 44} 74" aria-hidden="true">${i === "likt" ? isglass(0, FERSK, false) + isglass(52, SALT, true) : isglass(0, i === "uten" ? FERSK : SALT, i === "med")}</svg>`;

const valg = (hvilket: "gjett" | "skjedde", på: Is | null) => `<div class="gl-valg" role="group" aria-labelledby="gl-kort-q">${(["uten", "med", "likt"] as const).map((i) =>
  `<button class="gl-valg__b" type="button" data-sp-nav data-gl-${hvilket}="${i}" aria-pressed="${på === i}">${bilde(i)}<b>${HVA[i]}</b></button>`).join("")}</div>`;

export const HVORFOR = "Det som smelter av isen, er kaldt vann. I glasset uten salt synker det, og varmere vann kommer til isen. Saltvann er tyngre. Der blir det kalde vannet liggende rundt isen som et lokk.";
export const ANNERLEDES = "Ofte smelter isen uten salt først. Var det like mye vann i glassene, og var de like varme? Prøv gjerne en gang til.";

/** `prøvd`: she says she has tried, and is asked what happened. `her`: what the page runs on, as she would call it. */
export function kortHtml(k: Kort, prøvd: boolean, her: string): string {
  const svar = k.gjett && k.skjedde ? `<div class="gl-kort__to"><p><span>Du trodde</span>${bilde(k.gjett)}<b>${HVA[k.gjett]}</b></p><p><span>Dette skjedde</span>${bilde(k.skjedde)}<b>${HVA[k.skjedde]}</b></p></div>
      <p class="gl-kort__fordi" role="status">${k.skjedde === "uten" ? "" : `${ANNERLEDES} `}${HVORFOR}</p>
      <button class="gl-btn" type="button" data-sp-nav data-gl-igjen>Prøv en gang til</button>`
    : prøvd ? `<h3 id="gl-kort-q">Hva skjedde? Hvilken smeltet først?</h3>${valg("skjedde", null)}<button class="gl-btn" type="button" data-sp-nav data-gl-ikke>Ikke prøvd ennå</button>`
    : `<h3 id="gl-kort-q">Hva tror du? Hvilken smelter først?</h3>${valg("gjett", k.gjett)}
      <button class="gl-btn gl-btn--slipp" type="button" data-sp-nav data-gl-provd${k.gjett ? "" : " disabled"}>Jeg har prøvd</button>
      <p class="gl-kort__husk">${k.gjett ? "Gå og prøv. Kortet husker hva du trodde." : "&nbsp;"}</p>`;
  return `<div class="gl-kort__gjør"><p class="gl-kort__k">Prøv på kjøkkenet</p><h2 id="gl-kort-h">Is i to glass</h2>
      <ol><li>Ta to like glass. Fyll like mye vann fra springen i begge.</li><li>Rør tre spiseskjeer salt i det ene.</li><li>La glassene stå en time, så de er like varme.</li><li>Legg en isbit i hvert glass. Se hvilken som smelter først.</li></ol>
      <p class="gl-kort__obs">Ikke drikk saltvannet.</p></div>
    <div class="gl-kort__svar">${svar}${k.skjedde ? "" : `<p class="gl-kort__vet">Dette vet ikke ${her}. Du må prøve.</p>`}</div>
    <button class="gl-kort__x" type="button" data-sp-nav data-gl-lukk aria-label="Lukk kortet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
}
