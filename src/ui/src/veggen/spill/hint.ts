/**
 * Hints in Norwegian for the three English games (owner, 2026-12-25), shown only when she asks: the
 * button «Hint» under the question (ui.ts, `help`). A hint costs nothing.
 *
 * Words: written by hand, for the words of 2. to 4. trinn. A word without one gets no button. No hint
 * says the answer. Where she chooses between four, it never names a letter or a length either, since
 * one look at the four would then be enough; it sends her to something she knows: a likeness to the
 * Norwegian word, a film, a game, an old god.
 *
 * Sentences: by rule, made from the sentence, about where one word goes.
 */

/**
 * By the Norwegian word: [for «What is «dog» in Norwegian?», for «Hva heter «hund» på engelsk?», for writing it].
 * With two, the first serves both ways. The one before writing is also what is worth remembering after
 * a miss, since it is about the English word (games.ts).
 */
const ORD: Record<string, readonly [string, string] | readonly [string, string, string]> = {
  // 2. trinn
  rød: ["Ligner på det norske ordet, men vokalen er en annen", "Nesten som på norsk, men med e i stedet for ø"],
  blå: ["Begynner med de samme lydene som på norsk", "Begynner som på norsk, og slutter på -ue"],
  grønn: ["Ligner på det norske ordet, men har en lang i-lyd", "To like vokaler i midten, og bare én n"],
  gul: ["Kortet dommeren viser først i fotball, har denne fargen", "Begynner med en j-lyd, og slutter med en å-lyd", "Begynner med y, og har to l-er midt i"],
  svart: ["Ligner på «blekk», som ofte har denne fargen", "Ligner på «blekk», men med a, og med ck til slutt"],
  hvit: ["Ligner på det norske ordet, men lyden først er litt annerledes", "Begynner med wh, og har en stum e til slutt"],
  rosa: ["Mange bruker det engelske ordet på norsk også", "Rimer på «drink»"],
  brun: ["Ligner på det norske ordet, men med lyden au", "Begynner som på norsk, men har ow i midten"],
  katt: ["Uttales nesten som på norsk", "Første lyd er k, men den skrives med c"],
  hund: ["En «bulldog» er et slikt dyr", "På engelsk er dyret med i navnet på pølse i brød", "Det er siste del av navnet på pølse i brød"],
  fugl: ["En «blackbird» er svart og synger", "I spillet «Angry …» er det sinte dyr som flyr", "Vokalen skrives i, men høres ut som ø"],
  fisk: ["Uttales nesten som på norsk, men slutter med en sj-lyd", "Slutter på -sh, og det er sj-lyden"],
  hest: ["Begynner som på norsk, og slutter med en s-lyd", "Har or i midten, og en stum e til slutt"],
  ku: ["En «cowboy» passer på slike dyr", "Han med lasso og stor hatt har dyret først i navnet sitt", "Begynner med c, og slutter på w"],
  gris: ["En «piggy bank» er en sparebøsse som ser ut som dyret", "Peppa har det til etternavn på engelsk", "Kort i-lyd i midten, og g til slutt"],
  mamma: ["Uttales nesten som første del av det norske ordet", "Første og siste bokstav er den samme"],
  pappa: ["Babyer sier ofte noe som ligner: da-da", "Første og siste bokstav er den samme"],
  jente: ["En «cowgirl» rir og har lasso", "Hun med lasso og stor hatt har det sist i navnet sitt", "Vokalen skrives i, men høres ut som ø"],
  gutt: ["Han med lasso og stor hatt har det sist i navnet sitt", "Rimer på «toy»"],
  én: ["Den som vinner, er «number one»", "Du hører en lyd først som ikke står i ordet", "Du hører en w først, men den skrives ikke"],
  to: ["Uttales nesten som på norsk", "Nesten som på norsk, men med en stum w i midten"],
  fire: ["Begynner med samme lyd som på norsk", "Begynner på f, og rimer på «door»"],
  fem: ["Når to klapper hendene mot hverandre, gjør de «high …»", "Har v i midten, og en stum e til slutt"],
  seks: ["Uttales nesten som på norsk", "Slutter på x, som høres ut som ks"],
  ti: ["Ligner på det norske ordet", "Rimer på «penn», men har bare én n"],
  hei: ["Ligner på det mange sier når de tar telefonen", "Som «hallo» på norsk, men med en annen vokal først"],
  takk: ["Ligner på det norske ordet, men lyden først er en annen", "Begynner med th, og slutter med ordet for «du»"],
  ja: ["Mange roper det når de vinner, på norsk også", "Første lyd er som på norsk, men skrives med y"],
  nei: ["Begynner med samme lyd som på norsk", "Begynner som på norsk, men er kortere"],
  "ha det": ["Første del betyr «god»", "Først ordet for «god», så tre bokstaver til"],
  // 3. trinn
  eple: ["Ligner på det norske ordet, men begynner med en annen vokal", "Begynner på a, og har to p-er"],
  melk: ["Nesten helt likt på norsk", "Bytt ut vokalen i det norske ordet"],
  brød: ["Begynner og slutter som på norsk", "Har ea i midten, men det høres ut som en kort e"],
  is: ["Første del er nesten som på norsk", "To ord: først noe kaldt, så ordet for fløte"],
  ost: ["Burgeren med dette på har det først i navnet sitt", "Har to e-er i midten, og en stum e til slutt"],
  vann: ["Første lyd er nesten som på norsk", "Begynner med w, og slutter på -er"],
  kake: ["Ligner på det norske ordet, men siste vokal høres ikke", "Bytt ut den første bokstaven i det norske ordet"],
  hode: ["Hvor på kroppen har du et headset?", "Høretelefoner med mikrofon har det først i navnet sitt", "Har ea i midten, men det høres ut som en kort e"],
  hånd: ["Nesten helt likt på norsk", "Bytt ut vokalen i det norske ordet"],
  øye: ["Eyeliner er sminke. Hvor i ansiktet tegner man den?", "Uttales omtrent som «ai»", "Første og siste bokstav er den samme"],
  nese: ["Nesten likt på norsk, bare med en annen vokal", "Bytt ut den første vokalen i det norske ordet"],
  munn: ["Begynner med samme lyd som på norsk", "Begynner som på norsk, og slutter på -th"],
  fot: ["Nesten helt likt på norsk", "Som på norsk, men med to like vokaler"],
  øre: ["Earrings er smykker. Hvor henger de?", "Ligner på det engelske ordet for å høre", "Ta bort h-en i det engelske ordet for å høre"],
  hår: ["Ligner på det norske ordet, og begynner likt", "Begynner som på norsk, og har ai i midten"],
  bok: ["Nesten helt likt på norsk", "Som på norsk, men med to like vokaler"],
  stol: ["En «wheelchair» har hjul og ruller", "På engelsk rimer det på ordet for hår", "Sett en c foran det engelske ordet for hår"],
  bord: ["«Table tennis» spiller man på et slikt", "Ligner på det norske ordet «tabell»", "Ligner på «tabell», men slutter på -le"],
  seng: ["Det står en slik i et «bedroom»", "Soverommet har det først i det engelske navnet sitt", "Rimer på det engelske ordet for rød"],
  dør: ["Nesten likt på norsk, men vokalen er en annen", "Har to o-er i midten, men høres ut som å"],
  vindu: ["Ligner mye på det norske ordet", "Har w både først og sist"],
  hus: ["Ligner på det norske ordet", "Har ou i midten, og en stum e til slutt"],
  bror: ["Begynner med de samme lydene som på norsk", "Har th midt i, og slutter på -er"],
  søster: ["Nesten likt på norsk, bare med en annen vokal", "Bytt ut den første vokalen i det norske ordet"],
  bestemor: ["Siste del ligner på siste del av det norske ordet", "Begynner på grand, og slutter med ordet for mor"],
  bestefar: ["Siste del ligner på siste del av det norske ordet", "Begynner på grand, og slutter med ordet for far"],
  sol: ["Dagen «Sunday» er oppkalt etter den", "Søndag har det først i det engelske navnet sitt", "Det er første del av det engelske ordet for søndag"],
  måne: ["Ligner på det norske ordet", "To like vokaler i midten, og n til slutt"],
  stjerne: ["Et hotell kan ha fem av dem", "Ligner på det norske ordet, og begynner likt", "Begynner som på norsk, og slutter på r"],
  blomst: ["En «sunflower» er høy og gul", "Rimer på «power»", "Rimer på «power», og begynner på fl"],
  hav: ["«Seafood» er mat som kommer derfra", "Ligner på det norske ordet «sjø»", "Høres ut som «si», men slutter på a"],
  "vær så snill": ["Høres ut som «plis», som mange sier på norsk", "Høres ut som «plis», men har ea og en stum e til slutt"],
  unnskyld: ["Mange sier det på norsk også, når de dulter borti noen", "Har to r-er, og slutter på y"],
  "god morgen": ["Begge ordene ligner på de norske", "Første ord har to o-er. Det andre slutter på -ing"],
  "god natt": ["Begge ordene ligner på de norske", "Første ord har to o-er. Det andre har gh som ikke høres"],
  // 4. trinn
  mandag: ["Oppkalt etter månen, både på norsk og engelsk", "Begynner på mo, og slutter på -day"],
  tirsdag: ["Oppkalt etter guden Tyr, både på norsk og engelsk", "Begynner på tu, og slutter på -day"],
  onsdag: ["Oppkalt etter Odin. I England het han Woden", "Etter We kommer en d som ikke høres"],
  torsdag: ["Oppkalt etter guden med hammeren", "Begynner på th, og slutter på -day"],
  fredag: ["Oppkalt etter gudinnen Frigg, både på norsk og engelsk", "Første del er det du har når det ikke er skole"],
  lørdag: ["På engelsk er den oppkalt etter en planet med ringer", "Begynner som planeten med ringer"],
  søndag: ["Oppkalt etter sola, både på norsk og engelsk", "Først ordet for sol, så ordet for dag"],
  januar: ["Nesten likt på norsk, men slutter med en i-lyd", "Som på norsk, men med én bokstav til"],
  mai: ["Uttales omtrent som «mei»", "Bytt ut siste bokstav i det norske ordet"],
  juli: ["Ligner på det norske ordet, men slutter med lyden ai", "Bytt ut siste bokstav i det norske ordet"],
  sommer: ["Nesten likt på norsk", "Bytt ut den første vokalen i det norske ordet"],
  vinter: ["Nesten likt på norsk", "Bytt ut den første bokstaven i det norske ordet"],
  høst: ["I Amerika sier de «fall», for da faller bladene", "Begynner med en lang å-lyd", "Begynner på au, og slutter med en n som ikke høres"],
  regn: ["Uttales nesten som på norsk", "Har ai i midten, og ingen g"],
  snø: ["Nesten likt på norsk", "Begynner som på norsk, og slutter på w"],
  vind: ["Nesten helt likt på norsk", "Bytt ut den første bokstaven i det norske ordet"],
  torden: ["Ligner på «dunder», som i «dunder og brak»", "Som «dunder», men begynner med th"],
  tåke: ["Da kan det være vanskelig å se veien foran seg", "Rimer på det engelske ordet for hund", "Bytt ut den første bokstaven i det engelske ordet for hund"],
  jakke: ["Nesten likt på norsk", "Har ck i midten, og slutter på t"],
  sko: ["Ligner på det norske ordet, men begynner med en sj-lyd", "Begynner med sh, og u-lyden skrives oe"],
  lue: ["Ligner på et norsk ord for noe man har på hodet", "Ligner på det norske ordet «hatt»", "Nesten som «hatt» på norsk, bare kortere"],
  bukse: ["Ligner på «truse», men dekker hele beinet", "Begynner på tr, og slutter på -ers"],
  genser: ["Ligner på «svette», for plagget er varmt", "Ligner på «svette», og har ea i midten"],
  kjole: ["Det er ikke det samme som «dress» på norsk", "På norsk betyr det samme ordet fine klær med slips", "Slutter på to like bokstaver"],
  skole: ["Nesten likt på norsk", "Begynner på sch, og har to o-er"],
  venn: ["Din «best friend» liker du aller best", "Ligner på det gamle norske ordet «frende»", "Husk ie i midten, og d til slutt"],
  lærer: ["Du møter en slik nesten hver ukedag", "Laget av ordet for å lære bort, som «baker» av «bake»", "Har ea i midten, og slutter på -er"],
  klasserom: ["Nesten likt på norsk, og satt sammen av to ord", "Begynner med c, og har to s-er og to o-er"],
  glad: ["Du synger det i bursdager, rett før «birthday»", "Har to p-er, og slutter på y"],
  "lei seg": ["En slik smiley har en munn som peker ned", "Rimer på det engelske ordet for pappa", "Bytt ut den første bokstaven i det engelske ordet for pappa"],
  sulten: ["Ligner på det norske ordet «hunger»", "Begynner som «hunger», og slutter på y"],
  trøtt: ["Slik blir mange av å være lenge oppe", "Uttales omtrent som «taierd»", "Uttales «taierd», men skrives med i, og slutter på -ed"],
  kald: ["Nesten likt på norsk, bare med en annen vokal", "Begynner med c, og har en annen vokal enn på norsk"],
  tørst: ["Ligner på det norske ordet, men lyden først er en annen", "Begynner med th, og slutter på y"],
  sint: ["Slik blir mange når noen ødelegger det de har bygd", "Fuglene i spillet «… Birds» er slik", "Begynner på a, og slutter på y"],
};
export const HINTORD: readonly string[] = Object.keys(ORD);

/** The hint for a word, and what to remember when she missed. Nothing where none is written. */
export function ordhint(no: string, way: "til norsk" | "til engelsk" | "skriv"): { help?: string; why?: string } {
  const h = ORD[no];
  if (!h) return {};
  const engelsk = h.length === 3 ? h[1] : h[0], skriv = h.at(-1)!;
  return way === "skriv" ? { help: skriv, why: skriv } : { help: way === "til norsk" ? h[0] : engelsk, why: engelsk };
}

// ── Sentences ───────────────────────────────────────────────────────

const SPØR = ["where", "what", "how", "why", "when", "who"], GJØR = ["do", "does", "did"], ER = ["am", "is", "are", "was", "were", "been"];
const KAN = ["can", "could", "will", "would", "must"], HAR = ["have", "has"], FØRST = ["yesterday", "if", "when", "although"];
/** Words that say what a thing is like, or how many. */
const SLIK = ["red", "big", "new", "long", "nice", "two", "seven", "best", "very", "too"];
/** When it happens, where a sentence ends. */
const TID = ["today", "on friday", "this morning", "last winter", "all night"];

/** Where one word goes in this sentence: the first rule that fits, and what differs from Norwegian comes first. */
export function setningshint(sentence: string): string {
  const w = sentence.replace("?", "").split(" "), low = w.map((x) => x.toLowerCase().replace(",", "")), q = (i: number) => `«${w[i]!.replace(",", "")}»`;
  const at = (fits: (x: string, i: number) => boolean) => low.findIndex(fits), pair = (first: readonly string[], then: (x: string) => boolean) => at((x, i) => first.includes(x) && i + 1 < w.length && then(low[i + 1]!));
  if (sentence.endsWith("?")) {
    if (GJØR.includes(low[0]!)) return low.at(-1) === "is" ? `Begynn med ${q(0)}. Helt til slutt kommer «is»` : `På engelsk kommer ${q(0)} først i spørsmålet`;
    if (!SPØR.includes(low[0]!)) return `Spørsmålet begynner med ${q(0)}, og så kommer ${q(1)}`;
    const verb = at((x, i) => i > 0 && [...GJØR, ...ER, ...HAR].includes(x));
    if (verb > 1) return `Begynn med ${q(0)} og ${q(1)}. De hører sammen`;
    return GJØR.includes(low[1]!) ? `Etter ${q(0)} kommer ${q(1)}. Det ordet har vi ikke på norsk` : `Begynn med ${q(0)}, og så kommer ${q(1)}`;
  }
  // «I går dro vi», but «Yesterday we went»: who comes before the verb in English, whatever stands first.
  if (FØRST.includes(low[0]!)) {
    const comma = w.findIndex((x) => x.endsWith(","));
    return comma > 0 ? `Begynn med ${q(0)}. Rett etter kommaet kommer ${q(comma + 1)}` : `Etter ${q(0)} kommer ${q(1)}, og så ${q(2)}`;
  }
  const like = at((x, i) => x === "as" && low[i + 2] === "as"), than = low.indexOf("than"), not = low.indexOf("not"), ever = at((x) => x === "never" || x === "ever");
  if (like >= 0) return `«as» står både foran og etter ${q(like + 1)}`;
  if (than > 0) return `«than» kommer rett etter ${q(than - 1)}`;
  if (not > 0) return `«not» kommer rett etter ${q(not - 1)}`;
  if (ever > 0) return `${q(ever)} står mellom ${q(ever - 1)} og ${q(ever + 1)}`;
  for (const i of [pair(ER, (x) => x.endsWith("ing")), pair(KAN, () => true), pair(HAR, (x) => x === "known"), pair(["to"], () => true), pair(SLIK, () => true)]) if (i >= 0) return `${q(i)} kommer rett foran ${q(i + 1)}`;
  const tid = TID.find((t) => low.join(" ").endsWith(t));
  if (tid) return `Når det skjer, står til slutt: «${w.slice(-tid.split(" ").length).join(" ")}»`;
  const is = pair(ER, () => true);
  if (is > 0) return `Først hvem eller hva det handler om, og så ${q(is)}`;
  // Who it is: one word, or two when it is «My grandmother».
  return `Først hvem, så verbet ${q(["my", "the"].includes(low[0]!) ? 2 : 1)}, og så resten`;
}
