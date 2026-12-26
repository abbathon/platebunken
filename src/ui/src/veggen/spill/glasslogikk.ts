/**
 * Glasset (note 33 §3.1): what floats on what, by how heavy a thing is for its size. Pure sums, so that
 * the tests can hold every line the page says against them.
 *
 * Lengths are centimetres, weights grams. The liquids are flat layers. Fresh water laid on salt water
 * stays on top; salt water poured into fresh sinks through it, and the two mix. Oil keeps to itself.
 */
export type VæskeId = "vann" | "salt" | "olje";
export type TingId = "kubbe" | "stein" | "appelsin" | "skrelt" | "potet" | "is" | "liten" | "stor" | "tung";
/** `salt`: 0 is fresh, 1 is as salt as water can be. `cm`: how high it stands with nothing in it. */
export interface Lag { olje: boolean; salt: number; cm: number }
export type Form = "kule" | "stokk" | "kloss";
export interface Ting { id: TingId; navn: string; form: Form; /** Half its height. */ r: number; /** Grams in one cubic centimetre. */ tett: number; /** How far a real one may be from that. */ pluss?: number; /** Its weight is written on it. */ gram?: number }

/** The glass: 14 across inside, 26 high. One pouring is 3 cm of it, and six fill it. */
export const GLASS = { bredde: 14, høyde: 26, hell: 3, maks: 6 } as const;
const FLATE = Math.PI * (GLASS.bredde / 2) ** 2;
/** Fresh water, water with all the salt it can take (36 g in 100 g), and rapeseed oil, at room temperature. */
const VANN = 1, METT = 1.2, OLJE = 0.92;

const kloss = (side: number, gram: number) => ({ form: "kloss" as const, r: side / 2, tett: gram / side ** 3, gram });
/** The fruit, the potato and the ice are like most of their kind. Real ones differ a little, and are to be weighed before this is given to her. */
export const TING: readonly Ting[] = [
  { id: "kubbe", navn: "Vedkubbe", form: "stokk", r: 2.3, tett: 0.5 },
  { id: "stein", navn: "Stein", form: "kule", r: 1.7, tett: 2.65 },
  { id: "potet", navn: "Potet", form: "kule", r: 2.6, tett: 1.08, pluss: 0.025 },
  { id: "appelsin", navn: "Appelsin", form: "kule", r: 3.3, tett: 0.9, pluss: 0.05 },
  { id: "skrelt", navn: "Skrelt appelsin", form: "kule", r: 2.8, tett: 1.04, pluss: 0.025 },
  { id: "is", navn: "Isbit", form: "kloss", r: 1.6, tett: 0.917, pluss: 0.01 },
  { id: "liten", navn: "Liten kloss", ...kloss(4, 100) },
  { id: "stor", navn: "Stor kloss", ...kloss(6, 110) },
  { id: "tung", navn: "Tung kloss", ...kloss(6, 330) },
];
export const ting = (id: TingId): Ting => TING.find((t) => t.id === id)!;
export const tetthet = (l: Pick<Lag, "olje" | "salt">): number => (l.olje ? OLJE : VANN + (METT - VANN) * l.salt);
export const volum = (t: Ting): number => (t.form === "kule" ? (4 / 3) * Math.PI * t.r ** 3 : t.form === "stokk" ? Math.PI * t.r ** 2 * 6 : (2 * t.r) ** 3);
export const helt = (lag: readonly Lag[]): number => Math.round(lag.reduce((n, l) => n + l.cm, 0) / GLASS.hell);

/** One pouring more, bottom layer first. The same layers again when the glass is full. */
export function hell(lag: readonly Lag[], v: VæskeId): Lag[] {
  if (helt(lag) >= GLASS.maks) return [...lag];
  const vann = lag.filter((l) => !l.olje), olje = lag.filter((l) => l.olje), cm = GLASS.hell;
  if (v === "olje") return [...vann, { olje: true, salt: 0, cm: cm + (olje[0]?.cm ?? 0) }];
  const øverst = vann.at(-1);
  if (v === "vann") return øverst && øverst.salt === 0 ? [...vann.slice(0, -1), { ...øverst, cm: øverst.cm + cm }, ...olje] : [...vann, { olje: false, salt: 0, cm }, ...olje];
  // It sinks through what is there, and takes it all with it.
  const alt = vann.reduce((n, l) => n + l.cm, 0) + cm, salt = (vann.reduce((n, l) => n + l.cm * l.salt, 0) + cm) / alt;
  return [{ olje: false, salt, cm: alt }, ...olje];
}

/** The glass while `v` is being poured, `p` of the way, 0 to 1. Salt water going into fresh rises from the bottom as the two mix. */
export function underveis(før: readonly Lag[], etter: readonly Lag[], v: VæskeId, p: number): Lag[] {
  if (p >= 1) return [...etter];
  const mer = GLASS.hell * Math.max(0, p), vann = før.filter((l) => !l.olje), olje = før.filter((l) => l.olje);
  if (v === "salt" && vann.some((l) => l.salt < 1)) {
    const alt = vann.reduce((n, l) => n + l.cm, 0) + mer, blandet = (alt - mer + GLASS.hell) * Math.max(0, p);
    let bort = alt - Math.max(0, alt - blandet) - mer; // what the mixed water has taken from below
    const igjen = vann.map((l) => { const tatt = Math.min(l.cm, Math.max(0, bort)); bort -= tatt; return { ...l, cm: l.cm - tatt }; }).filter((l) => l.cm > 0.001);
    const rest = igjen.reduce((n, l) => n + l.cm, 0);
    return [{ olje: false, salt: etter[0].salt, cm: alt - rest }, ...igjen, ...olje];
  }
  // The layer that grows is the one that is new, or thicker than before.
  return etter.map((l, i) => { const var_ = l.olje ? olje[0]?.cm ?? 0 : vann[i]?.cm ?? 0; return { ...l, cm: var_ + (l.cm - var_) * Math.max(0, p) }; }).filter((l) => l.cm > 0.001);
}

/** How much of it is below a line `h` over its lowest point, 0 to 1. */
export function under(t: Ting, h: number): number {
  const x = Math.max(0, Math.min(1, h / (2 * t.r)));
  if (t.form === "kule") return x * x * (3 - 2 * x);
  if (t.form === "stokk") { const c = 1 - 2 * x; return (Math.acos(c) - c * Math.sqrt(1 - c * c)) / Math.PI; }
  return x;
}

export interface Kant { fra: number; til: number; lag: Lag }
/** Where each layer lies with these things in it: a layer is lifted by what lies in it. */
export function kanter(lag: readonly Lag[], inni: readonly { t: Ting; y: number }[] = []): Kant[] {
  let cm = lag.map((l) => l.cm), ut: Kant[] = [];
  for (let n = 0; n < 12; n++) {
    let fra = 0;
    ut = lag.map((l, i) => { const k = { fra, til: fra + cm[i], lag: l }; fra = k.til; return k; });
    cm = lag.map((l, i) => l.cm + inni.reduce((s, { t, y }) => s + volum(t) * (under(t, ut[i].til - (y - t.r)) - under(t, ut[i].fra - (y - t.r))), 0) / FLATE);
  }
  return ut;
}

/** What the liquid round it weighs, for each cubic centimetre of the thing: more than its own, and it is lifted. */
export const bærer = (t: Ting, y: number, k: readonly Kant[]): number =>
  k.reduce((s, x) => s + tetthet(x.lag) * (under(t, x.til - (y - t.r)) - under(t, x.fra - (y - t.r))), 0);

/** Where its middle comes to rest, over the bottom. */
export function hvile(t: Ting, lag: readonly Lag[]): number {
  let lo = t.r, hi = GLASS.høyde + t.r;
  if (bærer(t, lo, kanter(lag, [{ t, y: lo }])) <= t.tett) return lo;
  for (let n = 0; n < 50; n++) { const y = (lo + hi) / 2; if (bærer(t, y, kanter(lag, [{ t, y }])) > t.tett) lo = y; else hi = y; }
  return (lo + hi) / 2;
}
export type Sted = "bunnen" | "toppen" | "midt";
/** The bottom, the surface, or somewhere between: on the border of two layers. */
export function sted(t: Ting, lag: readonly Lag[]): Sted {
  const y = hvile(t, lag), k = kanter(lag, [{ t, y }]), topp = k.at(-1)?.til ?? 0;
  return y <= t.r + 0.01 ? "bunnen" : y + t.r >= topp - 0.05 ? "toppen" : "midt";
}

export interface Fart { y: number; v: number }
/** One small step of time. Slower than in a real glass, so that she sees the way it takes. The water stops a light thing sooner than a heavy one of the same size. What bobs in the surface, or on the border of two layers, makes waves, and they take the bobbing out of it. */
export function steg(t: Ting, s: Fart, k: readonly Kant[], dt: number): Fart {
  const løft = bærer(t, s.y, k), topp = k.at(-1)?.til ?? 0, vått = under(t, topp - (s.y - t.r)), G = 120 + 180 * vått, grense = k.some((x) => Math.abs(x.fra - s.y) < t.r && x.fra > 0), brems = vått === 0 ? 0 : vått < 1 ? 6.5 : grense ? 3.4 : 0.7;
  const a = (G * (løft - t.tett)) / (t.tett + 0.5 * løft) - ((vått * 3.6) / (t.tett * 2 * t.r)) * s.v * Math.abs(s.v);
  let v = (s.v + a * dt) / (1 + brems * dt), y = s.y + v * dt;
  if (y < t.r) { y = t.r; v = v < -6 ? -0.18 * v : 0; }
  return { y, v };
}

/** It has stopped, on the bottom or held up by what is round it, whatever else lies in the glass. */
export const roer = (t: Ting, s: Fart, k: readonly Kant[]): boolean => Math.abs(s.v) < 0.2 && (s.y <= t.r + 0.01 || Math.abs(bærer(t, s.y, k) - t.tett) < 0.006);

/** The layer it is so nearly as heavy as that the page does not know: ice in oil, a potato in water with some salt. Then it says so, and the kitchen decides. */
export const usikker = (t: Ting, lag: readonly Lag[]): Lag | undefined => lag.find((l) => Math.abs(tetthet(l) - t.tett) <= (t.pluss ?? 0));
export const vetIkke = (t: Ting, l: Lag): string => `${DEN[t.id]} og like mye ${NAVN(l)} veier nesten det samme. Dette vet ikke spillet. Du må prøve på kjøkkenet.`;

const NAVN = (l: Lag) => (l.olje ? "olje" : l.salt === 0 ? "vann" : l.salt === 1 ? "saltvann" : "vann med litt salt");
const DEN: Record<TingId, string> = { kubbe: "Vedkubben", stein: "Steinen", potet: "Poteten", appelsin: "Appelsinen", skrelt: "Den skrelte appelsinen", is: "Isbiten", liten: "Den lille klossen", stor: "Den store klossen", tung: "Den tunge klossen" };
const og = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} og ${xs.at(-1)}`);
/** Why it lies where it lies. Always about the same size of each, since that is the whole of it. */
export function hvorfor(t: Ting, lag: readonly Lag[]): string {
  const lett = lag.filter((l) => tetthet(l) > t.tett).map(NAVN), tung = lag.filter((l) => tetthet(l) <= t.tett).map(NAVN);
  const deler = [lett.length ? `lettere enn like mye ${og(lett)}` : "", tung.length ? `tyngre enn like mye ${og(tung)}` : ""].filter(Boolean);
  const mer: Partial<Record<TingId, string>> = {
    appelsin: "Skallet er fullt av små luftrom.", skrelt: "Lufta satt i skallet.", is: "Vann blir større når det fryser.",
    stor: "Den veier mer enn den lille klossen, men den er mye større.", liten: "Den veier mindre enn den store klossen, men den er mye mindre.",
  };
  return `${DEN[t.id]} er ${deler.join(", men ")}.${mer[t.id] ? ` ${mer[t.id]}` : ""}`;
}
export const lagnavn = NAVN;
