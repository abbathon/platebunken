/**
 * What the week's plan is about, and what the app has for it (docs/plans/2026-12-26-learning-library.md §3).
 * A table of our own: words that stand in a school plan → a short article in Lille norske leksikon
 * (its address there), and games in Øv og lek. The curriculum is no help here: its aims are too broad to
 * find by words (docs/research/35 §2.3). Pure. Read generously, since only the parent sees what it finds.
 */
export interface Emne { navn: string; finn: RegExp; artikkel?: string; spill?: readonly string[] }

const e = (navn: string, ord: string, artikkel?: string, ...spill: string[]): Emne => ({ navn, finn: new RegExp(`(?<![\\p{L}])(?:${ord})(?![\\p{L}])`, "iu"), ...(artikkel ? { artikkel } : {}), ...(spill.length ? { spill } : {}) });
/** The article's address is written as it stands on lille.snl.no; each was there on 2026-12-26. */
export const EMNER: readonly Emne[] = [
  // Norsk
  e("Ordklasser", "ordklasse\\p{L}*|substantiv\\p{L}*|verb(?:et|ene)?|adjektiv\\p{L}*", undefined, "ordklasse"),
  e("Rim", "rim(?:e|er|ord)?|stavelse\\p{L}*", undefined, "rim"),
  e("Skilletegn", "skilletegn|punktum|komma|spørsmålstegn|utropstegn|stor bokstav", undefined, "tegn"),
  e("Alfabetet", "alfabet\\p{L}*|ordbok\\p{L}*", undefined, "ordbok"),
  e("Rettskriving", "dobb\\p{L}+ konsonant\\p{L}*|rettskriving|skj-lyd\\p{L}*|kj-lyd\\p{L}*|stum \\p{L}", undefined, "stav"),
  e("Lese og forstå", "leseforståelse|fagtekst\\p{L}*|lesestrategi\\p{L}*", undefined, "les"),
  e("Eventyr", "(?:folke)?eventyr\\p{L}*", "eventyr"),
  e("Dikt", "dikt(?:et|ene|er)?", "dikt"),
  e("Tegneserier", "tegneserie\\p{L}*", "tegneserier"),
  // Matematikk
  e("Klokka", "klokk\\p{L}+|kvart (?:over|på)|digital tid", undefined, "klokke"),
  e("Pluss og minus", "pluss\\p{L}*|minus\\p{L}*|addisjon\\p{L}*|subtraksjon\\p{L}*|addere|subtrahere|tiervenner|tallvenner", undefined, "regn"),
  e("Gange og dele", "gange(?:r|n|tabell\\p{L}*|stykke\\p{L}*)?|multiplikasjon|multiplisere|divisjon|dividere", undefined, "regn"),
  e("Tall", "partall|oddetall|tallrekke\\p{L}*|tallmønster|plassverdi\\p{L}*|posisjonssystem\\p{L}*", undefined, "tall"),
  e("Måling", "måling|måle|lengde|centimeter|desiliter|liter|volum|vekt|kilogram|termometer|temperatur", undefined, "maal"),
  e("Brøk", "brøk\\p{L}*", "brøkregning"),
  e("Mønster og symmetri", "symmetri\\p{L}*|speiling|mønster|mønstre", undefined, "perlekoden"),
  e("Programmering", "programmering|programmere|algoritme\\p{L}*|koding", undefined, "perlekoden", "kode"),
  e("Kalender", "kalender\\p{L}*|ukedag\\p{L}*|måneder|måneden(?:e|s navn)", undefined, "kalender"),
  // Naturfag
  e("Vann", "vann|vannet\\p{L}*|kretsløp\\p{L}*", "vann"),
  e("Flyte og synke", "flyte\\p{L}*|synke\\p{L}*|tetthet", undefined, "glasset"),
  e("Snø", "snø\\p{L}*", "snø"),
  e("Vær", "vær(?:et|melding\\p{L}*)|nedbør", "vær"),
  e("Årstidene", "årstid\\p{L}*", "årstider"),
  e("Vinter", "vinter\\p{L}*", "vinter"),
  e("Vår", "våren|tegn på vår|vårtegn", "vår"),
  e("Sommer", "sommer(?:en)?", "sommer"),
  e("Høst", "høst(?:en)?", "høst"),
  e("Sola", "sola|solen", "Sola"),
  e("Månen", "måne(?:n|fase\\p{L}*)", "Månen"),
  e("Planetene", "planet\\p{L}*|solsystem\\p{L}*|verdensrom\\p{L}*", "planeter"),
  e("Stjerner", "stjerne(?:r|ne|himmel\\p{L}*|bilde\\p{L}*)", "stjerne"),
  e("Dvale", "dvale|vintersøvn", "dvale"),
  e("Trekkfugler", "trekkfugl\\p{L}*", "trekkfugler"),
  e("Fugler", "fugl(?:er|ene)?", "fugler"),
  e("Pattedyr", "pattedyr\\p{L}*", "pattedyr"),
  e("Elg", "elg(?:en)?", "elg"),
  e("Ulv", "ulv(?:en)?", "ulv"),
  e("Gaupe", "gaup[ea]", "gaupe"),
  e("Rev", "rev(?:en)?", "rev"),
  e("Ekorn", "ekorn(?:et)?", "ekorn"),
  e("Hvaler", "hval(?:er|en)?", "hvaler"),
  e("Insekter", "insekt\\p{L}*", "insekter"),
  e("Edderkopper", "edderkopp\\p{L}*", "edderkopper"),
  e("Bier og humler", "bier|biene|humle\\p{L}*", "humler"),
  e("Dinosaurer", "dinosaur\\p{L}*", "dinosaurer"),
  e("Fossiler", "fossil\\p{L}*", "fossiler"),
  e("Trær", "trær|trærne", "trær"),
  e("Blomster", "blomst\\p{L}*", "blomst"),
  e("Sopp", "sopp(?:er|en)?", "sopp"),
  e("Øynene", "øye(?:t)?|øyne(?:ne)?|synet", "øynene"),
  e("Ørene", "øret?|ører|ørene|hørsel\\p{L}*", "ørene"),
  e("Hjertet", "hjerte(?:t)?|blodomløp\\p{L}*", "hjertet"),
  e("Skjelettet", "skjelett\\p{L}*|knokler", "skjelettet"),
  e("Tennene", "tann|tenner|tennene|tannhelse", "tenner"),
  e("Magneter", "magnet\\p{L}*", "magnet"),
  e("Elektrisitet", "elektrisitet\\p{L}*|strømkrets\\p{L}*", "elektrisitet"),
  e("Resirkulering", "resirkuler\\p{L}*|kildesort\\p{L}*|gjenvinning", "resirkulering"),
  // Samfunnsfag
  e("Vikingtiden", "viking\\p{L}*", "vikingtiden"),
  e("Steinalderen", "steinalder\\p{L}*", "steinalderen_i_Norge"),
  e("Bronsealderen", "bronsealder\\p{L}*", "bronsealderen_i_Norge"),
  e("Jernalderen", "jernalder\\p{L}*", "jernalderen_i_Norge"),
  e("Samene", "same(?:r|ne)?|samisk\\p{L}*|samefolket\\p{L}*", "samer"),
  e("Samenes nasjonaldag", "samenes nasjonaldag|samefolkets dag", "samenes_nasjonaldag"),
  e("17. mai", "17\\. ?mai|grunnlov\\p{L}*", "17._mai"),
  e("Kart", "kart(?:et|lesing)?|himmelretning\\p{L}*", "kart", "kloden"),
  e("Verdensdelene", "verdensdel\\p{L}*|kontinent\\p{L}*|globus\\p{L}*", undefined, "kloden"),
  e("Demokrati", "demokrati\\p{L}*|stortinget|valg(?:et)?", "demokrati"),
  e("Barns rettigheter", "barnekonvensjon\\p{L}*|barns? rettighet\\p{L}*", "barns_rettigheter"),
  e("FN", "FN|FN-dagen", "FN"),
  e("Brann", "brannvern\\p{L}*|brannøvelse\\p{L}*", "brann"),
  // KRLE
  e("Kristendom", "kristendom\\p{L}*|kristn?e", "kristendom"),
  e("Islam", "islam|muslim\\p{L}*", "islam"),
  e("Jødedom", "jødedom\\p{L}*|jøde(?:r|ne)?|jødisk\\p{L}*", "jødedom"),
  e("Hinduisme", "hindu\\p{L}*", "hinduisme"),
  e("Buddhisme", "buddhis\\p{L}*|Buddha", "buddhisme"),
  e("Humanetikk", "humanetikk|humanisme\\p{L}*|human-etisk\\p{L}*", "humanetikk"),
  e("Påske", "påske\\p{L}*", "påske"),
  e("Ramadan", "ramadan", "ramadan"),
  e("Moses", "Moses", "Moses"),
  e("Jesus", "Jesus", "Jesus"),
  e("Fastelavn", "fastelavn\\p{L}*", "fastelavn"),
  // Engelsk: the words are in the games already
  e("Engelske ord", "animals?|clothes|family|food|colou?rs|numbers|body|school|weather|english words|gloser", undefined, "ord", "spell"),
  // Kunst og håndverk, musikk, mat og helse
  e("Farger", "fargelære|fargesirkel\\p{L}*|primærfarge\\p{L}*", "farge"),
  e("Edvard Grieg", "Grieg", "Edvard_Grieg"),
  e("Fiolin", "fiolin\\p{L}*", "fiolin"),
  e("Piano", "piano\\p{L}*", "piano"),
  e("Gitar", "gitar\\p{L}*", "gitar"),
  e("Turn", "turn(?:ing|øvelse\\p{L}*)?|slå hjul|bjørnegang", undefined, "turnmatta"),
  e("Svømming", "svøm\\p{L}*", "svømming"),
  e("Allemannsretten", "allemannsrett\\p{L}*", "allemannsretten"),
  e("Sunn mat", "sunn mat|kosthold\\p{L}*|næringsstoff\\p{L}*", "sunn_mat"),
  e("Frukt", "frukt\\p{L}*", "frukt"),
  e("Grønnsaker", "grønnsak\\p{L}*", "grønnsaker"),
];

/** The games by name, for the parent. The names are the ones on her cards (spill/games.ts, spill/nye.ts), which a test holds them to. */
export const SPILLNAVN: Readonly<Record<string, string>> = {
  regn: "Regnestjerner", klokke: "Klokka", tall: "Tallmønster", kalender: "Kalender", stav: "Stav ordet", rim: "Rim og stavelser", ordklasse: "Ordklasser", tegn: "Skilletegn", ordbok: "Ordbok",
  les: "Lesedetektiven", ord: "Words", spell: "Spell it", maal: "Mål og les av", kode: "Kodeknekkeren", kryssord: "Kryssord", perlekoden: "Perlekoden", glasset: "Glasset", turnmatta: "Turnmatta",
};

export interface Funn { navn: string; fag: string; linje: string; artikkel?: string; spill: string[] }
/** What a plan's week speaks of, in the order it stands there; each topic once, with the line that named it. */
export function emnerI(rader: readonly { subject: string; text: string }[]): Funn[] {
  const ut: Funn[] = [], sett = new Set<string>();
  for (const { subject, text } of rader) for (const linje of text.split(/(?<=[.!?])\s+|\n|;/).map((x) => x.trim()).filter(Boolean)) for (const x of EMNER) {
    if (sett.has(x.navn) || !x.finn.test(linje)) continue;
    sett.add(x.navn);
    ut.push({ navn: x.navn, fag: subject, linje: linje.slice(0, 140), ...(x.artikkel ? { artikkel: x.artikkel } : {}), spill: [...(x.spill ?? [])] });
  }
  return ut;
}
