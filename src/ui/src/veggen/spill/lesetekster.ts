/**
 * The texts of Lesedetektiven (les.ts) and what is asked about them, written for this game.
 * Bokmål with a-endings where most children say them (boka, sola, klokka), the same all through.
 *
 * For whoever adds one:
 *  - words, headings and tables counted: 2. trinn 40–60, 3. 60–100, 4. 100–160, 5. 140–220.
 *  - `finn`: the answer stands there. `tenk`: put two places together. `hvorfor`: a reason the
 *    text gives. `gjør`: pick the picture, or put it in order.
 *  - one right answer, and three a child might choose who has read half of it. None that can be
 *    guessed without the text, and no question that gives away another one's answer.
 *  - `mark` is what turns yellow after a wrong answer: whole sentences, letter for letter.
 *  - facts are true, with the source above the text. The stories and their names are made up.
 * les.test.ts checks what a machine can check. The rest needs a person who reads.
 */
import { himmel, kart, katt, spor, troll, vott } from "./lesebilder.ts";

/** A paragraph; steps to follow; notes on a wall; or a table, its first row the headings and " | " between the cells. */
export type Block = string | { steps: readonly string[] } | { notes: readonly string[] } | { rows: readonly string[] };
type Four = readonly [string, string, string, string];

export type Ask = { type: "finn" | "tenk" | "hvorfor" | "gjør"; q: string; mark: readonly string[]; why?: string } & (
  | { right: string; wrong: readonly [string, string, string]; /** Drawn instead of written, the right one first; the words are then what the picture shows. */ pics?: Four }
  | { order: readonly string[] }
);

export interface Tekst { id: string; level: 2 | 3 | 4 | 5; sort: string; title: string; body: readonly Block[]; asks: readonly Ask[] }

export const TEKSTER: readonly Tekst[] = [
  // ── 2. trinn ────────────────────────────────────────────────────────
  {
    id: "vott", level: 2, sort: "Fortelling", title: "Votten som ble borte",
    body: ["Ada har mistet en vott. Den er blå og har en hvit stjerne. Hun leter i sekken og under senga. Der er den ikke.",
      "Så ser hun ut av vinduet. Snømannen i hagen har en blå vott på den ene armen! «Han frøs jo på hånda», sier lillebroren til Ada og ler."],
    asks: [
      { type: "gjør", q: "Hvilken vott har Ada mistet?", right: "en blå vott med hvit stjerne", wrong: ["en blå vott med hvitt hjerte", "en rød vott med hvit stjerne", "en rød vott med hvitt hjerte"],
        pics: [vott("blå", "stjerne"), vott("blå", "hjerte"), vott("rød", "stjerne"), vott("rød", "hjerte")], mark: ["Den er blå og har en hvit stjerne."] },
      { type: "finn", q: "Hvor var votten?", right: "På snømannen", wrong: ["Under senga", "I sekken", "På lillebroren"], mark: ["Snømannen i hagen har en blå vott på den ene armen!"] },
      { type: "tenk", q: "Hvem ga votten til snømannen?", right: "Lillebroren til Ada", wrong: ["Ada", "Pappaen til Ada", "En nabo"], mark: ["«Han frøs jo på hånda», sier lillebroren til Ada og ler."],
        why: "Lillebroren vet hvorfor snømannen fikk votten. Da var det nok han som ga den bort." },
    ],
  },
  {
    id: "troll", level: 2, sort: "Fortelling", title: "Trollet under senga",
    body: ["Under senga til Leo bor det et lite troll. Det har grønt hår, tre øyne og bare én tann.",
      "Trollet er ikke farlig. Det liker kjeks, men er redd for støvsugeren. Hver lørdag støvsuger pappa rommet. Da sitter trollet i skapet og holder seg for ørene."],
    asks: [
      { type: "gjør", q: "Hvilket troll bor under senga til Leo?", right: "et troll med grønt hår, tre øyne og én tann", wrong: ["et troll med grønt hår, to øyne og to tenner", "et troll med oransje hår, tre øyne og to tenner", "et troll med oransje hår, to øyne og én tann"],
        pics: [troll("grønn", 3, 1), troll("grønn", 2, 2), troll("oransje", 3, 2), troll("oransje", 2, 1)], mark: ["Det har grønt hår, tre øyne og bare én tann."] },
      { type: "finn", q: "Hva liker trollet?", right: "Kjeks", wrong: ["Støvsugeren", "Gulrøtter", "Mørke skap"], mark: ["Det liker kjeks, men er redd for støvsugeren."] },
      { type: "hvorfor", q: "Hvorfor gjemmer trollet seg i skapet på lørdager?", right: "Fordi pappa støvsuger", wrong: ["Fordi Leo får besøk", "Fordi det spiser kjeks der", "Fordi pappa skifter på senga"],
        mark: ["Det liker kjeks, men er redd for støvsugeren.", "Hver lørdag støvsuger pappa rommet."] },
    ],
  },
  { // snl.no/piggsvin: 6000–8000 pigger; meitemark, biller, snegler, larver; mest om natta; fem–seks måneder i dvale. snl.no/dvale: reir av tørre blader.
    id: "piggsvin", level: 2, sort: "Fakta", title: "Piggsvinet",
    body: ["Et piggsvin har over fem tusen pigger på ryggen. Om dagen sover det som regel. Om natta leter det etter meitemark, snegler og biller.",
      "Om vinteren finner piggsvinet nesten ikke mat. Derfor lager det et reir av tørre blader. Der sover det helt til våren kommer."],
    asks: [
      { type: "finn", q: "Hva gjør piggsvinet som regel om dagen?", right: "Det sover", wrong: ["Det leter etter mat", "Det samler blader", "Det vasker piggene"], mark: ["Om dagen sover det som regel."] },
      { type: "tenk", q: "Det er januar. Hva gjør piggsvinet?", right: "Det sover i reiret sitt", wrong: ["Det leter etter snegler", "Det samler tørre blader", "Det flytter til et varmt land"], mark: ["Derfor lager det et reir av tørre blader.", "Der sover det helt til våren kommer."], why: "Januar er midt på vinteren. Da sover piggsvinet i reiret, helt til våren." },
      { type: "hvorfor", q: "Hvorfor sover piggsvinet hele vinteren?", right: "Fordi det finnes lite mat", wrong: ["Fordi det ikke tåler snø", "Fordi nettene er så lange", "Fordi reiret er så varmt"],
        mark: ["Om vinteren finner piggsvinet nesten ikke mat."] },
    ],
  },
  {
    id: "lapp", level: 2, sort: "Lapp", title: "Lapp på kjøkkenbordet",
    body: ["Hei, Ella! Jeg gikk til naboen klokka to og er hjemme igjen klokka fire. Det står suppe til deg i kjøleskapet.",
      "Ikke spis kaka! Den er til bestemor, som fyller år i dag.", "Bamse må ut en tur når du kommer hjem. Han bjeffer hvis han må vente.", "Klem fra pappa"],
    asks: [
      { type: "finn", q: "Når kommer pappa hjem?", right: "Klokka fire", wrong: ["Klokka to", "Klokka fem", "I morgen"], mark: ["Jeg gikk til naboen klokka to og er hjemme igjen klokka fire."] },
      { type: "hvorfor", q: "Hvorfor får ikke Ella spise kaka?", right: "Den er til bestemor", wrong: ["Den er til naboen", "Den er ikke ferdig", "Hun må spise suppe først"], mark: ["Den er til bestemor, som fyller år i dag."] },
      { type: "tenk", q: "Hvem er Bamse?", right: "En hund", wrong: ["En bjørn", "Et kosedyr", "Broren til Ella"], mark: ["Bamse må ut en tur når du kommer hjem.", "Han bjeffer hvis han må vente."], why: "Bamse skal ut på tur, og han bjeffer. Da er han en hund." },
    ],
  },
  { // snl.no/Månen: ingen permanent atmosfære, tyngdekraften 17 % av jordas, tolv har gått der (true until somebody lands again: then change it);
    // the last ones went home in December 1972 (Apollo 17). Footprints for millions of years: space.com/14740-footprints-moon.html.
    id: "måne", level: 2, sort: "Fakta", title: "Fotspor på månen",
    body: ["Tolv mennesker har gått på månen. De siste dro hjem i 1972.",
      "På månen blåser det ikke, og det regner aldri. Derfor kan et fotspor i støvet ligge der i millioner av år.",
      "Alt er mye lettere på månen. En sekk som er tung på jorda, kan du løfte med én hånd der oppe."],
    asks: [
      { type: "finn", q: "Hvor mange mennesker har gått på månen?", right: "Tolv", wrong: ["To", "Seks", "Førti"], mark: ["Tolv mennesker har gått på månen."] },
      { type: "tenk", q: "Hva er lettere på månen enn på jorda?", right: "Å bære en stor stein", wrong: ["Å fly med drage", "Å samle regnvann", "Å kjenne vind i håret"], mark: ["Alt er mye lettere på månen.", "En sekk som er tung på jorda, kan du løfte med én hånd der oppe."],
        why: "Alt er lettere på månen, steiner også." },
      { type: "hvorfor", q: "Hvorfor er fotsporene fra 1972 der ennå?", right: "Fordi det ikke er vind eller regn der", wrong: ["Fordi støvet på månen er vått", "Fordi ingen har lov til å gå der", "Fordi alt er lettere på månen"],
        mark: ["På månen blåser det ikke, og det regner aldri.", "Derfor kan et fotspor i støvet ligge der i millioner av år."] },
    ],
  },
  {
    id: "banan", level: 2, sort: "Oppskrift", title: "Sjokoladebanan på bålet",
    body: ["Be en voksen hjelpe deg ved bålet. Du trenger én banan og fire biter sjokolade. La skallet være på!",
      { steps: ["Lag et langt kutt i bananen.", "Stikk sjokoladen ned i kuttet.", "Pakk bananen inn i folie.", "Legg den på de røde glørne i ti minutter."] },
      "Folien blir veldig varm, så la den voksne ta bananen av bålet. Spis med skje."],
    asks: [
      { type: "gjør", q: "Du skal lage sjokoladebanan. Hva gjør du først, og hva gjør du så?", order: ["Lager et kutt", "Stikker ned sjokoladen", "Pakker inn i folie", "Legger den på glørne"],
        mark: ["Lag et langt kutt i bananen.", "Stikk sjokoladen ned i kuttet.", "Pakk bananen inn i folie.", "Legg den på de røde glørne i ti minutter."] },
      { type: "finn", q: "Hva skal du gjøre med skallet?", right: "La det være på", wrong: ["Ta det av først", "Skjære det i biter", "Kaste det på bålet"], mark: ["La skallet være på!"] },
      { type: "hvorfor", q: "Hvorfor skal en voksen ta bananen av bålet?", right: "Fordi folien er så varm", wrong: ["Fordi bålet kan slukne", "Fordi bananen er så tung", "Fordi sjokoladen kan renne ut"], mark: ["Folien blir veldig varm, så la den voksne ta bananen av bålet."] },
    ],
  },
  {
    id: "lyd", level: 2, sort: "Fortelling", title: "Den rare lyden",
    body: ["Krr, krr, krr. Det kommer en rar lyd fra hylla med platespilleren. Sara løfter av plata. Krr, krr! Hun slår av strømmen. Krr, krr!",
      "Da kikker Sara bak platespilleren. Der ligger Pusen og sover. Han maler så høyt at hele hylla rister."],
    asks: [
      { type: "finn", q: "Hva gjør Sara først?", right: "Hun løfter av plata", wrong: ["Hun slår av strømmen", "Hun kikker bak hylla", "Hun vekker Pusen"], mark: ["Sara løfter av plata."] },
      { type: "finn", q: "Hvor ligger Pusen?", right: "Bak platespilleren", wrong: ["Oppå plata", "Under hylla", "I senga til Sara"], mark: ["Da kikker Sara bak platespilleren.", "Der ligger Pusen og sover."] },
      { type: "hvorfor", q: "Sara slår av strømmen. Hvorfor blir ikke lyden borte?", right: "Fordi en katt lager den", wrong: ["Fordi plata går rundt ennå", "Fordi hun tar feil knapp", "Fordi en nabo lager den"], mark: ["Han maler så høyt at hele hylla rister."],
        why: "Lyden kom fra Pusen hele tiden, ikke fra platespilleren." },
    ],
  },
  {
    id: "skøyter", level: 2, sort: "Skilt", title: "Velkommen til skøytebanen!",
    body: ["Banen er åpen lørdag og søndag. Barn går gratis. Voksne betaler 40 kroner.",
      { notes: ["Alle må ha hjelm.", "Du kan låne skøyter i det røde huset.", "Hunder må vente utenfor.", "Ikke spis is på isen!"] },
      "Henger det et gult flagg ved porten? Da er isen for tynn, og banen er stengt."],
    asks: [
      { type: "finn", q: "Hvor kan du låne skøyter?", right: "I det røde huset", wrong: ["Ved det gule flagget", "Utenfor porten", "På skolen"], mark: ["Du kan låne skøyter i det røde huset."] },
      { type: "tenk", q: "En mamma går på skøyter med to barn. Hva må de betale til sammen?", right: "40 kroner", wrong: ["Ingenting", "80 kroner", "120 kroner"], mark: ["Barn går gratis.", "Voksne betaler 40 kroner."],
        why: "Mamma betaler 40 kroner. De to barna går gratis." },
      { type: "hvorfor", q: "Hvorfor er banen stengt når det gule flagget henger der?", right: "Isen er for tynn", wrong: ["Alle skøytene er lånt ut", "Det er konkurranse på isen", "Det er for kaldt"], mark: ["Da er isen for tynn, og banen er stengt."] },
    ],
  },

  // ── 3. trinn ────────────────────────────────────────────────────────
  {
    id: "pepperkake", level: 3, sort: "Mysterium", title: "Hvem spiste av pepperkakehuset?",
    body: ["Da mamma kom hjem, manglet taket på pepperkakehuset. Tre hadde vært hjemme: storebror Jonas, lillesøster Mie og hunden Tass.",
      "«Jeg liker ikke pepperkaker», sa Jonas. «Jeg rekker ikke opp til benken», sa Mie. Tass sa ingenting. Han sov under bordet.",
      "Mamma lette etter spor. Foran benken sto en krakk. På krakken lå det melis, og i melisen var det merker etter fem små tær. «Nå vet jeg hvem det var», sa mamma og smilte."],
    asks: [
      { type: "finn", q: "Hva manglet på pepperkakehuset?", right: "Taket", wrong: ["Døra", "Pipa", "Den ene veggen"], mark: ["Da mamma kom hjem, manglet taket på pepperkakehuset."] },
      { type: "tenk", q: "Hvem spiste av huset?", right: "Mie", wrong: ["Jonas", "Tass", "Mamma"], mark: ["«Jeg rekker ikke opp til benken», sa Mie.", "På krakken lå det melis, og i melisen var det merker etter fem små tær."],
        why: "Tærne var små, så det var ikke storebror. En hund har poter. Mie sto på krakken, og da rakk hun opp." },
      { type: "hvorfor", q: "Hvorfor sto det en krakk foran benken?", right: "Noen hadde klatret opp på den", wrong: ["Mamma skulle vaske i taket", "Tass pleide å sove på den", "Jonas hadde sittet der og spist"],
        mark: ["Foran benken sto en krakk.", "På krakken lå det melis, og i melisen var det merker etter fem små tær."] },
    ],
  },
  {
    id: "mons", level: 3, sort: "Plakat", title: "Savnet: katten Mons",
    body: ["Katten vår, Mons, har vært borte siden mandag. Han er grå, med hvite poter og hvit haletipp.",
      "Da han gikk hjemmefra, hadde han rødt halsbånd. I går fant vi halsbåndet i hekken til naboen, så det har han mistet.",
      "Mons er redd for biler, men han elsker makrell i tomat. Ser du ham? Ikke løp etter ham! Sett deg ned, vær stille og vent til han kommer til deg. Si fra til oss i det gule huset ved brua."],
    asks: [
      { type: "gjør", q: "Hvordan ser Mons ut nå?", right: "en grå katt med hvite poter og hvit haletipp, uten halsbånd", wrong: ["en grå katt med hvite poter, hvit haletipp og rødt halsbånd", "en grå katt med hvite poter og grå haletipp, uten halsbånd", "en grå katt med hvite poter, grå haletipp og rødt halsbånd"],
        pics: [katt(false, true), katt(true, true), katt(false, false), katt(true, false)],
        mark: ["Han er grå, med hvite poter og hvit haletipp.", "I går fant vi halsbåndet i hekken til naboen, så det har han mistet."], why: "Haletippen er hvit, og halsbåndet har han mistet." },
      { type: "finn", q: "Hva skal du gjøre hvis du ser Mons?", right: "Sette deg ned og vente", wrong: ["Løpe etter ham", "Rope høyt på ham", "Bære ham hjem til oss"], mark: ["Sett deg ned, vær stille og vent til han kommer til deg."] },
      { type: "tenk", q: "Hva kan du ta med for å lokke Mons til deg?", right: "Makrell i tomat", wrong: ["En skål med melk", "Et rødt halsbånd", "En lekemus"], mark: ["Mons er redd for biler, men han elsker makrell i tomat."] },
    ],
  },
  { // snl.no/platespiller: stiften i rilla. How the shaking becomes electricity and then sound: electronics.howstuffworks.com/record-player.htm and livescience.com/33793-record-players-work.html.
    id: "platespiller", level: 3, sort: "Slik virker det", title: "Musikken i rilla",
    body: ["Se nøye på en plate. Den har en lang og tynn rille som går i ring på ring, fra kanten og inn mot midten. Rilla er ikke glatt. Den er full av bitte små humper, og humpene er musikken!",
      "Når plata går rundt, følger en liten stift rilla. Humpene får stiften til å riste. Ristingen blir gjort om til strøm, og høyttaleren gjør strømmen om til lyd.",
      "Ligger det støv i rilla, dunker stiften borti det også. Da knitrer det."],
    asks: [
      { type: "gjør", q: "Plata går rundt. Hva skjer først, og hva skjer så?", order: ["Stiften treffer en hump", "Stiften rister", "Ristingen blir til strøm", "Strømmen blir til lyd"],
        mark: ["Humpene får stiften til å riste.", "Ristingen blir gjort om til strøm, og høyttaleren gjør strømmen om til lyd."] },
      { type: "finn", q: "Hvor på plata begynner rilla?", right: "Ytterst ved kanten", wrong: ["Inne ved midten", "Et stykke inn på plata", "Det er forskjell på platene"], mark: ["Den har en lang og tynn rille som går i ring på ring, fra kanten og inn mot midten."] },
      { type: "hvorfor", q: "Hvorfor knitrer det i noen plater?", right: "Det er støv i rilla", wrong: ["Det er for lite strøm", "Humpene er for små", "Lyden er skrudd for høyt opp"], mark: ["Ligger det støv i rilla, dunker stiften borti det også.", "Da knitrer det."] },
    ],
  },
  { // nhm.ac.uk, "Octopuses keep surprising us": three hearts (two for the gills, one for the body), blue blood, colour change, coconut shells in Indonesia.
    id: "blekksprut", level: 3, sort: "Fakta", title: "Tre hjerter og åtte armer",
    body: ["En åttearmet blekksprut har tre hjerter. To av dem pumper blod til gjellene, som den puster med. Det tredje pumper blod til resten av kroppen. Og blodet er blått!",
      "Mange dyr vil gjerne spise blekksprut. Heldigvis kan den skifte farge på et øyeblikk, så den ser ut som steinen den sitter på.",
      "I havet ved Indonesia har forskere sett noe rart: blekkspruter som bærer på tomme kokosnøttskall. Når de vil være i fred, kryper de inn i skallet."],
    asks: [
      { type: "finn", q: "Hvor mange av hjertene pumper blod til gjellene?", right: "To", wrong: ["Ett", "Alle tre", "Åtte"], mark: ["To av dem pumper blod til gjellene, som den puster med."] },
      { type: "hvorfor", q: "Hvorfor bærer noen blekkspruter på kokosnøttskall?", right: "For å ha noe å gjemme seg i", wrong: ["For å spise det som er inni", "For å samle mat i dem", "For å skremme bort fisk"], mark: ["Når de vil være i fred, kryper de inn i skallet."] },
      { type: "tenk", q: "En sulten fisk svømmer forbi. Hvorfor ser den ikke blekkspruten på steinen?", right: "Blekkspruten har samme farge", wrong: ["Blekkspruten sitter i et skall", "Blekkspruten har blått blod", "Blekkspruten har svømt sin vei"], mark: ["Heldigvis kan den skifte farge på et øyeblikk, så den ser ut som steinen den sitter på."] },
    ],
  },
  { // snl.no/fjellrev: hvit om vinteren (den hvite typen, som er vanligst i Norge), brun på ryggen om sommeren; skjelver først under –40 °C; lemen; ofte over ti valper i gode lemenår; sterkt truet.
    id: "fjellrev", level: 3, sort: "Fakta", title: "Fjellreven",
    body: ["Høyt til fjells i Norge bor fjellreven. Pelsen er så tykk at reven ikke begynner å skjelve før det er kaldere enn 40 minusgrader.",
      "Om vinteren er de fleste fjellrever hvite som snøen. Om sommeren blir de brune på ryggen, som steinene og lyngen.",
      "Fjellreven spiser mye lemen. Noen år er det mange lemen. Da kan reven få over ti valper. Andre år er det få lemen, og da får reven kanskje ingen valper. Det er ikke mange fjellrever igjen i Norge, så folk hjelper dem med mat."],
    asks: [
      { type: "finn", q: "Når begynner fjellreven å skjelve?", right: "Når det er kaldere enn 40 minusgrader", wrong: ["Når det er kaldere enn 4 minusgrader", "Når det er kaldere enn 14 minusgrader", "Når det kommer snø på fjellet"], mark: ["Pelsen er så tykk at reven ikke begynner å skjelve før det er kaldere enn 40 minusgrader."] },
      { type: "tenk", q: "Hvorfor er det lurt å skifte farge to ganger i året?", right: "Da er reven alltid vanskelig å se", wrong: ["Da holder reven seg varm hele året", "Da får reven flere valper", "Da løper reven fortere i snøen"],
        mark: ["Om vinteren er de fleste fjellrever hvite som snøen.", "Om sommeren blir de brune på ryggen, som steinene og lyngen."], why: "Hvit på hvit snø og brun blant brune steiner: Da er reven vanskelig å få øye på." },
      { type: "hvorfor", q: "Hvorfor får fjellreven noen år ingen valper?", right: "Det er for få lemen å spise", wrong: ["Det er for kaldt for valpene", "Det er for mye snø på fjellet", "Folk gir den for mye mat"], mark: ["Fjellreven spiser mye lemen.", "Andre år er det få lemen, og da får reven kanskje ingen valper."] },
    ],
  },
  {
    id: "skibuss", level: 3, sort: "Rutetabell", title: "Skibussen",
    body: ["Skibussen kjører hver lørdag og søndag så lenge det er snø i bakken.",
      { rows: ["Sted | Buss 1 | Buss 2", "Torget | 09.00 | 11.00", "Skolen | 09.10 | 11.10", "Skibakken | 09.30 | 11.30"] },
      "Bussen hjem går fra skibakken klokka 15.00. Den venter ikke på noen!",
      "Ski og staver skal stå i stativet bak på bussen. Akebrettet kan du ha på fanget. Er det snø på støvlene dine? Tramp den av før du går inn. Sjåføren blir glad for tørt gulv, og i vinterferien deler han ut appelsiner."],
    asks: [
      { type: "finn", q: "Når går den første bussen fra skolen?", right: "Klokka 09.10", wrong: ["Klokka 09.00", "Klokka 09.30", "Klokka 11.10"], mark: ["Skolen | 09.10 | 11.10"] },
      { type: "tenk", q: "Hvor lang tid bruker bussen fra torget til skibakken?", right: "30 minutter", wrong: ["10 minutter", "20 minutter", "2 timer"], mark: ["Torget | 09.00 | 11.00", "Skibakken | 09.30 | 11.30"], why: "Bussen går fra torget klokka 09.00 og er framme klokka 09.30." },
      { type: "hvorfor", q: "Hvorfor skal du trampe snøen av støvlene?", right: "Så gulvet holder seg tørt", wrong: ["Så du ikke fryser på beina", "Så sjåføren hører at du kommer", "Så du får en appelsin"], mark: ["Tramp den av før du går inn.", "Sjåføren blir glad for tørt gulv, og i vinterferien deler han ut appelsiner."] },
    ],
  },
  {
    id: "skatt", level: 3, sort: "Brev", title: "Brev fra en gammel pirat",
    body: ["Kjære skattejeger!",
      "Mange tror at skatten ligger under det store treet. Det er feil. Der fant kaptein Vaffel bare en gammel støvel. Andre har lett i dammen og blitt våte på beina.",
      "Hør godt etter: Skatten er gravd ned midt på en strek mellom dammen og … nei, vent. Ikke midt på. Den er mye nærmere flaggstanga enn dammen.",
      "Ta med spade og matpakke, og kom før det blir mørkt. Når mørket kommer, våkner nemlig uglene mine, og de holder vakt hele natta.", "Hilsen Rustne Rolf"],
    asks: [
      { type: "gjør", q: "Hvilket kart har krysset på riktig sted?", right: "kartet med krysset ved flaggstanga", wrong: ["kartet med krysset ved dammen", "kartet med krysset under treet", "kartet med krysset ved huset"],
        pics: [kart("flagg"), kart("dam"), kart("tre"), kart("hus")], mark: ["Den er mye nærmere flaggstanga enn dammen."] },
      { type: "finn", q: "Hva fant kaptein Vaffel?", right: "En gammel støvel", wrong: ["En skattekiste", "En spade", "En tom flaske"], mark: ["Der fant kaptein Vaffel bare en gammel støvel."] },
      { type: "hvorfor", q: "Hvorfor vil piraten at du skal komme før det blir mørkt?", right: "Uglene holder vakt om natta", wrong: ["Du ser ikke flaggstanga da", "Piraten legger seg tidlig", "Dammen fryser til om natta"], mark: ["Når mørket kommer, våkner nemlig uglene mine, og de holder vakt hele natta."] },
    ],
  },
  { // tryggtrafikk.no/refleks: 25–30 m uten, 140 m med (nærlys); knehøyde; minst to, én på hver side; møkk og riper svekker. Retroreflection: naturfag.no, refleksbrikken.
    id: "refleks", level: 3, sort: "Slik virker det", title: "Refleksen",
    body: ["En refleks har ikke noe lys inni seg. Den sender lyset tilbake dit det kom fra. Når en bil lyser på refleksen din i mørket, ser sjåføren et sterkt blink.",
      "Har du ikke refleks, ser sjåføren deg først når du er 25–30 meter unna. Med refleks er du synlig på 140 meters avstand. Da får sjåføren mye bedre tid til å bremse.",
      "Bruk minst to reflekser, én på hver side. Da blir du sett fra alle kanter. En skitten refleks virker dårlig, så vask den når det trengs."],
    asks: [
      { type: "finn", q: "Hvor langt unna kan sjåføren se deg når du har refleks?", right: "140 meter", wrong: ["25–30 meter", "40 meter", "400 meter"], mark: ["Med refleks er du synlig på 140 meters avstand."] },
      { type: "tenk", q: "Omar henger refleksen i et helt mørkt skap. Hvorfor lyser den ikke?", right: "Ingen lyser på den", wrong: ["Batteriet er tomt", "Den er for skitten", "Omar har bare én refleks"], mark: ["En refleks har ikke noe lys inni seg.", "Den sender lyset tilbake dit det kom fra."],
        why: "Refleksen lager ikke lys selv. Den må få lys fra noe annet." },
      { type: "hvorfor", q: "Hvorfor bør du ha en refleks på hver side?", right: "For å bli sett fra alle kanter", wrong: ["I tilfelle du mister den ene", "For å gi sjåføren mer lys å kjøre etter", "For å se veien bedre selv"], mark: ["Bruk minst to reflekser, én på hver side.", "Da blir du sett fra alle kanter."] },
    ],
  },

  // ── 4. trinn ────────────────────────────────────────────────────────
  { // waldwissen.net, "Tracks in the snow – but whose?": the hare's long hind feet land in pairs ahead of the small forepaws; the fox's track is like a string of pearls. snl.no/hare: kvist og bark om vinteren.
    id: "spor", level: 4, sort: "Mysterium", title: "Sporene ved hytta",
    body: ["Det hadde snødd om natta. Da Selma åpnet hyttedøra, gikk det en rekke spor rett forbi trappa. «En rev!» ropte broren hennes, Emil.",
      "Selma satte seg på huk. Hun hadde lest at en rev lager spor på en rett linje, som perler på en snor. Disse sporene så helt annerledes ut. De lå i grupper på fire: to store avtrykk ved siden av hverandre, og to små bak dem.",
      "«Det er en hare», sa Selma. «Når haren hopper, lander de store bakføttene foran de små forføttene.»",
      "«Da vet jeg hvilken vei den gikk!» sa Emil. De store avtrykkene var nærmest skogen. Selma og Emil fulgte sporene bort til en liten busk. Der hadde noen gnagd barken av kvistene, og i snøen lå det små, runde kuler. «Her har den spist frokost», sa Selma. «Og gått på do», sa Emil."],
    asks: [
      { type: "finn", q: "Hva trodde Emil først?", right: "At en rev hadde gått der", wrong: ["At en hare hadde gått der", "At en hund hadde gått der", "At en nabo hadde gått der"], mark: ["«En rev!» ropte broren hennes, Emil."] },
      { type: "gjør", q: "Hvilken tegning viser en hare som hopper mot høyre?", right: "to store avtrykk til høyre og to små til venstre i hver gruppe", wrong: ["to store avtrykk til venstre og to små til høyre i hver gruppe", "små avtrykk på en rett linje", "avtrykk etter støvler"],
        pics: [spor("hare mot høyre"), spor("hare mot venstre"), spor("rev"), spor("støvler")], mark: ["«Når haren hopper, lander de store bakføttene foran de små forføttene.»"], why: "De store avtrykkene er foran. Hopper haren mot høyre, er de store til høyre." },
      { type: "tenk", q: "Hvilken vei hadde haren gått?", right: "Mot skogen", wrong: ["Mot hytta", "Rundt trappa", "Det var umulig å se"], mark: ["«Når haren hopper, lander de store bakføttene foran de små forføttene.»", "De store avtrykkene var nærmest skogen."], why: "De store avtrykkene er foran, og de var nærmest skogen. Altså hoppet haren dit." },
      { type: "tenk", q: "Hvordan visste Selma hva haren hadde spist?", right: "Barken på kvistene var borte", wrong: ["Hun så haren spise", "Det lå gras i snøen", "Emil hadde lagt ut gulrøtter"], mark: ["Der hadde noen gnagd barken av kvistene, og i snøen lå det små, runde kuler.", "«Her har den spist frokost», sa Selma."] },
    ],
  },
  { // snl.no/nordlys: ladde partikler fra sola, mest 100–120 km oppe, grønt fra oksygen, nordlyssonen rundt polene, sørlys.
    id: "nordlys", level: 4, sort: "Fakta", title: "Nordlyset",
    body: ["Nordlyset begynner på sola. Derfra strømmer det hele tiden bitte små partikler ut i verdensrommet. Noen av dem treffer jorda. Jorda virker som en stor magnet, og den styrer partiklene mot områdene rundt Nordpolen og Sørpolen.",
      "Høyt over bakken krasjer partiklene med gassene i lufta. Da begynner gassene å lyse. Det grønne lyset kommer fra oksygen, den samme gassen som vi trenger når vi puster.",
      "Nordlyset er som regel mer enn 100 kilometer over oss. Skyene ligger mye lavere, de fleste under 10 kilometer.",
      "Det er nordlys om sommeren også. Men i Nord-Norge er sommernettene så lyse at vi ikke kan se det. Helt sør på kloden kan folk se det samme lyset på himmelen. Der heter det sørlys."],
    asks: [
      { type: "finn", q: "Hva får gassene i lufta til å lyse?", right: "At partikler fra sola krasjer med dem", wrong: ["At sola varmer dem opp", "At månen skinner på dem", "At jorda drar i dem som en magnet"], mark: ["Høyt over bakken krasjer partiklene med gassene i lufta.", "Da begynner gassene å lyse."] },
      { type: "finn", q: "Hvor høyt over oss er nordlyset som regel?", right: "Mer enn 100 kilometer", wrong: ["Under 10 kilometer", "Omtrent 40 kilometer", "Mer enn 1000 kilometer"], mark: ["Nordlyset er som regel mer enn 100 kilometer over oss."] },
      { type: "tenk", q: "Hvorfor kan du ikke se nordlyset når det er overskyet?", right: "Skyene er mellom deg og nordlyset", wrong: ["Skyene ligger høyere enn nordlyset", "Skyene stopper partiklene fra sola", "Skyene lyser sterkere enn nordlyset"], mark: ["Nordlyset er som regel mer enn 100 kilometer over oss.", "Skyene ligger mye lavere, de fleste under 10 kilometer."],
        why: "Nordlyset er høyt oppe, og skyene er lavere. Da dekker skyene for det." },
      { type: "hvorfor", q: "Hvorfor ser vi ikke nordlys i Nord-Norge om sommeren?", right: "Nettene er for lyse", wrong: ["Sola sender ikke ut partikler da", "Nordlyset er på Sørpolen da", "Det er for mange skyer da"], mark: ["Men i Nord-Norge er sommernettene så lyse at vi ikke kan se det."] },
    ],
  },
  { // snl.no/Den_internasjonale_romstasjonen: ca. 400 km, 90 minutter, 16 omløp. asc-csa.gc.ca, "Sleeping in space": 16 sunrises, compartments like a telephone booth, bags fastened to the wall, earplugs, the air vent and the bubble.
    id: "romstasjon", level: 4, sort: "Fakta", title: "God natt i verdensrommet",
    body: ["Den internasjonale romstasjonen går i bane rundt jorda, omtrent 400 kilometer over bakken. Én runde tar bare halvannen time. Derfor ser astronautene at sola står opp 16 ganger i døgnet!",
      "Når det er leggetid, kryper astronauten inn i et trangt lite rom, omtrent som et klesskap. Soveposen er festet til veggen. Ellers ville astronauten sveve rundt og dunke borti ting. Det spiller ingen rolle om man sover «stående» eller «liggende», for i romstasjonen er det ikke noe som er opp eller ned.",
      "Mange sover med ørepropper, for maskinene bråker hele natta. Men vifta i soverommet må stå på. Uten vifte står lufta stille. Da kan den brukte lufta legge seg som en boble rundt hodet, og den er ikke bra å puste inn."],
    asks: [
      { type: "finn", q: "Hvor lang tid bruker romstasjonen på én runde rundt jorda?", right: "Halvannen time", wrong: ["En halvtime", "16 timer", "Et helt døgn"], mark: ["Én runde tar bare halvannen time."] },
      { type: "hvorfor", q: "Hvorfor er soveposen festet til veggen?", right: "Så astronauten ikke svever rundt", wrong: ["Så den ikke tar plass på gulvet", "Så astronauten sover riktig vei", "Så den er lett å finne i mørket"], mark: ["Soveposen er festet til veggen.", "Ellers ville astronauten sveve rundt og dunke borti ting."] },
      { type: "hvorfor", q: "Hvorfor kan ikke astronauten slå av vifta om natta?", right: "Da samler brukt luft seg rundt hodet", wrong: ["Da blir det altfor stille til å sove", "Da løsner soveposen fra veggen", "Da stopper romstasjonen"], mark: ["Men vifta i soverommet må stå på.", "Uten vifte står lufta stille.", "Da kan den brukte lufta legge seg som en boble rundt hodet, og den er ikke bra å puste inn."] },
      { type: "finn", q: "Hva bruker mange astronauter når de skal sove?", right: "Ørepropper", wrong: ["Et ekstra teppe", "En nattlampe", "Rolig musikk"], mark: ["Mange sover med ørepropper, for maskinene bråker hele natta."] },
      { type: "tenk", q: "Hvorfor kan ikke astronautene stå opp hver gang sola gjør det?", right: "Da måtte de stå opp 16 ganger i døgnet", wrong: ["Da måtte de vente et helt døgn på sola", "Da måtte de sove i halvannet døgn", "Da måtte de slå av alle maskinene"], mark: ["Derfor ser astronautene at sola står opp 16 ganger i døgnet!"] },
    ],
  },
  { // An ordinary recipe: three dl flour, five dl milk, three eggs.
    id: "pannekaker", level: 4, sort: "Oppskrift", title: "Pannekaker til fire",
    body: ["Ha alltid en voksen på kjøkkenet når du skal steke. Du trenger 3 dl hvetemel, en halv teskje salt, 5 dl melk, 3 egg og litt smør til å steke i.",
      { steps: ["Bland mel og salt i en bolle.", "Hell i halvparten av melka, og visp til røra er glatt. Har du i all melka på en gang, får du lett klumper.", "Visp inn resten av melka og så eggene.", "La røra stå i en halv time. Da suger melet til seg melk, og røra blir tykkere.",
        "Smelt litt smør i stekepanna. Hell i en øse røre, og la den renne utover.", "Snu pannekaka når den ikke lenger er blank oppå."] },
      "Den første pannekaka blir ofte mislykket, for panna er ikke varm nok ennå. Ikke vær lei deg! Den kaller vi kokkens pannekake. Kokken spiser den med en gang, mens de andre må vente."],
    asks: [
      { type: "gjør", q: "Hva gjør du først, og hva gjør du så?", order: ["Visper inn eggene", "Lar røra stå", "Smelter smøret", "Snur pannekaka"], mark: ["Visp inn resten av melka og så eggene.", "La røra stå i en halv time.", "Smelt litt smør i stekepanna.", "Snu pannekaka når den ikke lenger er blank oppå."] },
      { type: "hvorfor", q: "Hvorfor skal du ikke helle i all melka på en gang?", right: "Da blir det lett klumper i røra", wrong: ["Da blir røra for tykk", "Da må røra stå for lenge", "Da blir det ikke plass til mel"], mark: ["Har du i all melka på en gang, får du lett klumper."] },
      { type: "finn", q: "Hvordan vet du at pannekaka kan snus?", right: "Den er ikke blank oppå lenger", wrong: ["Smøret i panna har smeltet", "Det har gått en halv time", "Kantene er blitt svarte"], mark: ["Snu pannekaka når den ikke lenger er blank oppå."] },
      { type: "tenk", q: "Hvilken pannekake er «kokkens pannekake»?", right: "Den første", wrong: ["Den største", "Den siste", "Den med mest smør"], mark: ["Den første pannekaka blir ofte mislykket, for panna er ikke varm nok ennå.", "Den kaller vi kokkens pannekake."] },
    ],
  },
  {
    id: "band", level: 4, sort: "Fortelling", title: "Bandet som kunne én sang",
    body: ["Amina, Theo, Luna og Sivert har startet band. Bandet har en sanger, en gitar, et keyboard og et trommesett. De øver i garasjen til Luna hver onsdag, for da er moren hennes på jobb og slipper å høre på.",
      "Theo synger, men bare hvis han får lukke øynene. Luna ville egentlig spille gitar, men hun fikk så vondt i fingrene at hun byttet til keyboard. Sivert trommet på pulten i hver eneste time på skolen. Nå har han fått et ordentlig trommesett, og læreren er veldig lettet.",
      "På fredag skal de spille på vinterfesten. Det er bare ett problem: De kan bare én sang. Derfor skal de spille den tre ganger, først sakte, så fort og til slutt baklengs. «Ingen kommer til å merke det», sier Amina. Theo er ikke så sikker. Hvordan synger man baklengs?"],
    asks: [
      { type: "tenk", q: "Hva spiller Amina?", right: "Gitar", wrong: ["Keyboard", "Trommer", "Ingenting, hun synger"], mark: ["Bandet har en sanger, en gitar, et keyboard og et trommesett.", "Theo synger, men bare hvis han får lukke øynene.", "Luna ville egentlig spille gitar, men hun fikk så vondt i fingrene at hun byttet til keyboard.", "Nå har han fått et ordentlig trommesett, og læreren er veldig lettet."],
        why: "Theo synger, Luna spiller keyboard, og Sivert spiller trommer. Da er det gitaren som er igjen." },
      { type: "hvorfor", q: "Hvorfor øver bandet på onsdager?", right: "Da er ikke moren til Luna hjemme", wrong: ["Da har Sivert fri fra skolen", "Da er det varmest i garasjen", "Da er det bare to dager til fredag"], mark: ["De øver i garasjen til Luna hver onsdag, for da er moren hennes på jobb og slipper å høre på."] },
      { type: "tenk", q: "Hvorfor er læreren lettet?", right: "Det er blitt roligere i timene", wrong: ["Bandet har lært en ny sang", "Sivert har byttet skole", "Vinterfesten er over"], mark: ["Sivert trommet på pulten i hver eneste time på skolen.", "Nå har han fått et ordentlig trommesett, og læreren er veldig lettet."], why: "Nå trommer Sivert på trommer og ikke på pulten." },
      { type: "finn", q: "Hva lurer Theo på?", right: "Hvordan han skal synge baklengs", wrong: ["Hvordan han skal huske teksten", "Om han får lukke øynene", "Om det kommer noen på festen"], mark: ["Theo er ikke så sikker.", "Hvordan synger man baklengs?"] },
    ],
  },
  {
    id: "oppgang", level: 4, sort: "Lapper", title: "Lapper i oppgangen",
    body: ["Disse lappene hang ved postkassene i en blokk, den ene under den andre:",
      { notes: ["Til den som spiller piano klokka tre om natta: SLUTT! Vi får ikke sove. Hilsen 2. etasje",
        "Det er ikke oss. Vi har bare et trekkspill. Hilsen 1. etasje",
        "Det er ikke meg heller! Jeg har piano, men jeg har vært på hytta hele uka og kom hjem i dag. Bare katten har vært hjemme. Hilsen 3. etasje",
        "Kjære 3. etasje! Jeg har matet katten din hver dag, akkurat som vi avtalte. Det var fine potespor på tangentene. Husket du å lukke lokket på pianoet før du dro? Hilsen Nora i 4. etasje",
        "Å nei! Det glemte jeg. Unnskyld, alle sammen. Nå er lokket lukket. Det henger en pose boller på døra til hver av dere. Hilsen 3. etasje",
        "Takk for bollene! Nå sover vi godt. Men den siste melodien var egentlig ganske fin. Hilsen 2. etasje"] }],
    asks: [
      { type: "tenk", q: "Hvem spilte piano om natta?", right: "Katten i 3. etasje", wrong: ["Nora i 4. etasje", "Den som bor i 3. etasje", "De som bor i 1. etasje"], mark: ["Bare katten har vært hjemme.", "Det var fine potespor på tangentene."], why: "Det var potespor på tangentene, og lokket sto åpent. Da må det ha vært katten." },
      { type: "tenk", q: "Hvorfor var ikke eieren av pianoet hjemme om natta?", right: "Eieren var på hytta", wrong: ["Eieren var på konsert", "Eieren var på jobb", "Eieren var hos Nora"], mark: ["Jeg har piano, men jeg har vært på hytta hele uka og kom hjem i dag."] },
      { type: "finn", q: "Hvordan ble det stille igjen?", right: "Lokket på pianoet ble lukket", wrong: ["Pianoet ble solgt", "Katten flyttet på hytta", "Noen låste døra i 3. etasje"], mark: ["Nå er lokket lukket."] },
      { type: "finn", q: "Hva fikk naboene fordi de hadde sovet dårlig?", right: "En pose boller", wrong: ["En pose kattemat", "En konsert på trekkspill", "Hver sin nøkkel"], mark: ["Det henger en pose boller på døra til hver av dere."] },
    ],
  },

  // ── 5. trinn ────────────────────────────────────────────────────────
  { // snl.no/måneformørkelse: jorda mellom sola og månen, bare ved fullmåne, banen heller 5°. science.nasa.gov/moon/eclipses: the red light through the earth's air, as in a sunset; safe with the naked eye.
    id: "rødmåne", level: 5, sort: "Fakta", title: "Når månen blir rød",
    body: ["Noen ganger skjer det noe merkelig med fullmånen. Først ser det ut som om noen har tatt en bit av den. Biten blir større og større, og til slutt er hele månen mørk og rødlig. Før i tiden ble mange redde når de så det. I dag vet vi hva det er: en måneformørkelse.",
      "Månen har ikke noe eget lys. Den skinner fordi sola lyser på den. Ved en måneformørkelse står jorda midt mellom sola og månen, og alle tre står på linje. Da havner månen i skyggen av jorda.",
      "Hvorfor blir den ikke helt svart? Litt av sollyset går gjennom lufta rundt jorda og blir bøyd inn mot månen. Lufta slipper best gjennom det røde lyset. Det er også derfor himmelen kan bli rød når sola går ned.",
      "Månen går rundt jorda på omtrent fire uker. Burde det ikke da bli formørkelse hver måned? Nei, for banen til månen heller litt. Som regel går månen over eller under skyggen.",
      "En måneformørkelse kan du trygt se på uten briller. Sola må du derimot aldri se rett på, heller ikke ved en solformørkelse, når månen stiller seg foran den."],
    asks: [
      { type: "gjør", q: "Hvilken tegning viser en måneformørkelse?", right: "sola, jorda og månen på linje, med jorda i midten", wrong: ["sola, månen og jorda på linje, med månen i midten", "sola og jorda, og månen høyt over linja", "jorda, sola og månen på linje, med sola i midten"],
        pics: [himmel(["sol", "jord", "måne"]), himmel(["sol", "måne", "jord"]), himmel(["sol", "jord", "måne"], "måne"), himmel(["jord", "sol", "måne"])],
        mark: ["Ved en måneformørkelse står jorda midt mellom sola og månen, og alle tre står på linje."] },
      { type: "finn", q: "Hvordan ser månen ut når en måneformørkelse begynner?", right: "Som om noen har tatt en bit av den", wrong: ["Som en tynn, lys ring", "Helt mørk og rødlig", "Som om den er delt i to"], mark: ["Først ser det ut som om noen har tatt en bit av den."] },
      { type: "hvorfor", q: "Hvorfor blir det ikke måneformørkelse hver måned?", right: "Månen går som regel over eller under skyggen", wrong: ["Månen bruker et helt år på én runde", "Månen lager sitt eget lys de andre månedene", "Jorda har bare skygge om vinteren"], mark: ["Nei, for banen til månen heller litt.", "Som regel går månen over eller under skyggen."] },
      { type: "hvorfor", q: "Hvorfor blir månen rød og ikke helt svart?", right: "Rødt lys kommer gjennom lufta rundt jorda", wrong: ["Månen blir varm når den er i skyggen", "Månen lager litt rødt lys selv", "Sola blir rød når månen er full"], mark: ["Litt av sollyset går gjennom lufta rundt jorda og blir bøyd inn mot månen.", "Lufta slipper best gjennom det røde lyset."] },
      { type: "tenk", q: "Hva kan du trygt se på uten briller?", right: "Bare måneformørkelse", wrong: ["Bare solformørkelse", "Både måneformørkelse og solformørkelse", "Ingen av formørkelsene"], mark: ["En måneformørkelse kan du trygt se på uten briller.", "Sola må du derimot aldri se rett på, heller ikke ved en solformørkelse, når månen stiller seg foran den."] },
    ],
  },
  {
    id: "bjelle", level: 5, sort: "Mysterium", title: "Tyven i musikkrommet",
    body: ["Mandag morgen var den lille sølvbjella borte fra musikkrommet. Det var krise, for på torsdag var det konsert, og bjella skulle ringe helt til slutt.",
      "Vinduet var lukket. Døra hadde vært låst hele helga, og bare vaktmesteren hadde nøkkel. «Da må det være han», hvisket Elias.",
      "Frida var ikke så sikker. Hun spurte hvem som hadde brukt bjella sist. «Det var meg», sa Kim. «På fredag morgen la jeg den helt ytterst på hylla. Jeg hadde det litt travelt.»",
      "Frida så opp på hylla. Etterpå så hun ned på gulvet. Det var helt rent, enda korpset hadde spist boller der på fredag kveld. «Hvem vasker her?» spurte hun. «Robotstøvsugeren», sa vaktmesteren. «Den står i hjørnet og kjører en runde hver natt.»",
      "Frida satte seg på huk og dyttet forsiktig til roboten. Pling! sa det. Vaktmesteren åpnet lokket. Der lå det bollesmuler, to hårstrikker, en blyant og noe som skinte.",
      "«Tyven er tatt», sa Frida. «Men jeg tror ikke den trenger å snakke med rektor.»"],
    asks: [
      { type: "hvorfor", q: "Hvorfor mistenkte Elias vaktmesteren?", right: "Han var den eneste som hadde nøkkel", wrong: ["Han hadde brukt bjella sist", "Han hadde åpnet vinduet i helga", "Han likte ikke konserter"], mark: ["Døra hadde vært låst hele helga, og bare vaktmesteren hadde nøkkel."] },
      { type: "tenk", q: "Hvorfor lurte Frida på hvem som vasker rommet?", right: "Smulene etter bollene var borte", wrong: ["Hylla var full av støv", "Det luktet såpe i rommet", "Vinduet var nypusset"], mark: ["Det var helt rent, enda korpset hadde spist boller der på fredag kveld."] },
      { type: "tenk", q: "Hvordan havnet bjella inni roboten?", right: "Den falt ned fra hylla først", wrong: ["Vaktmesteren gjemte den der", "Korpset la den der for spøk", "Elias slapp den på gulvet"], mark: ["«På fredag morgen la jeg den helt ytterst på hylla."], why: "Kim la bjella helt ytterst på hylla. Den falt ned på gulvet, og der kom roboten." },
      { type: "gjør", q: "Hva skjedde først? Tenk på når det skjedde, ikke når du leste det.", order: ["Kim la bjella på hylla", "Korpset spiste boller", "Roboten støvsugde opp smulene", "Elias mistenkte vaktmesteren"],
        mark: ["«På fredag morgen la jeg den helt ytterst på hylla.", "Det var helt rent, enda korpset hadde spist boller der på fredag kveld.", "«Den står i hjørnet og kjører en runde hver natt.»", "«Da må det være han», hvisket Elias."],
        why: "Fredag morgen, fredag kveld og natt til lørdag. Elias kom først på mandag." },
    ],
  },
  { // loc.gov, "The first long-playing disc": Columbia, June 1948, 33⅓ rpm, about 23 minutes a side. Yale University Library: a 78 plays three to five minutes a side. "Album": en.wikipedia.org/wiki/Album (books with a sleeve for each record, like those for photographs). «Steinkake»: naob.no/ordbok/steinkake.
    id: "lp", level: 5, sort: "Musikkhistorie", title: "Fra steinkake til LP",
    body: ["Da foreldrene til bestemor var unge, måtte de ofte reise seg når de hørte på musikk. De gamle platene snurret 78 ganger i minuttet, og på hver side var det bare plass til tre til fem minutter med musikk. Ville du høre noe langt, måtte du snu eller bytte plate hele tiden. Platene ble kalt steinkaker. De var harde og sprø, og mistet du en i gulvet, gikk den i knas.",
      "I 1948 kom plateselskapet Columbia i USA med noe nytt: LP-plata. LP er en forkortelse for «long playing», altså en plate som spiller lenge. Den snurret bare litt over 33 ganger i minuttet, og rillene var mye smalere. Derfor fikk den plass til over 20 minutter på hver side. Den var laget av vinyl, som er mykere og tåler mer.",
      "En plate med mange sanger kaller vi ofte et album. Men det ordet er eldre enn LP-plata. Steinkaker som hørte sammen, ble nemlig solgt i en tykk bok med lommer, én lomme til hver plate. Det lignet på et fotoalbum. Så ble boka borte, men navnet ble igjen."],
    asks: [
      { type: "finn", q: "Hva betyr LP?", right: "En plate som spiller lenge", wrong: ["En plate som er lett å bære", "En plate med lav pris", "En plate av plast"], mark: ["LP er en forkortelse for «long playing», altså en plate som spiller lenge."] },
      { type: "hvorfor", q: "Hvorfor fikk LP-plata plass til mer musikk enn steinkaka?", right: "Den snurret saktere og hadde smalere riller", wrong: ["Den snurret fortere og hadde smalere riller", "Den var større og hadde bredere riller", "Den var hardere og tålte mer"], mark: ["Den snurret bare litt over 33 ganger i minuttet, og rillene var mye smalere."] },
      { type: "tenk", q: "Et stykke varer i 18 minutter. Hva måtte du gjøre hvis du hadde det på steinkaker?", right: "Snu eller bytte plate flere ganger", wrong: ["Ingenting, det fikk plass på én side", "Snu plata én gang og lytte videre", "Få plata til å snurre saktere"], mark: ["De gamle platene snurret 78 ganger i minuttet, og på hver side var det bare plass til tre til fem minutter med musikk.", "Ville du høre noe langt, måtte du snu eller bytte plate hele tiden."],
        why: "Det er høyst fem minutter på hver side. 18 minutter trenger minst fire sider." },
      { type: "hvorfor", q: "Hvorfor heter det «album»?", right: "Plater lå før i en slags bok med lommer", wrong: ["Det er ofte bilder på omslaget til plata", "Plateselskapet i USA het det", "Det er kort for noe på engelsk"], mark: ["Steinkaker som hørte sammen, ble nemlig solgt i en tykk bok med lommer, én lomme til hver plate.", "Det lignet på et fotoalbum."] },
    ],
  },
  { // snl.no/Roald_Amundsen: hemmelig til Madeira, Framheim, fem mann, 14. desember 1911, telt og brev, 99 dager, ca. 3000 km; Scott en måned senere (17. januar 1912). Fire sleder med 13 hunder hver: ebsco.com/research-starters, "Amundsen Reaches the South Pole". The black flag and the tracks of dogs: repository.cam.ac.uk/handle/1810/265969.
    id: "sørpolen", level: 5, sort: "Historie", title: "Kappløpet til Sørpolen",
    body: ["Sommeren 1910 seilte skipet «Fram» fra Norge. Folk trodde at Roald Amundsen skulle til Nordpolen. Men Amundsen hadde en hemmelighet, og de fleste om bord visste ikke om den. Først da skipet lå ved øya Madeira, fortalte han sannheten: De skulle til Sørpolen! Briten Robert Scott var på vei til det samme stedet. Han fikk vite om planen i et telegram, en kort melding på papir.",
      "I Antarktis bygde nordmennene hytta Framheim. Der ventet de gjennom den mørke vinteren. Sør på kloden er det vinter når vi har sommer, og sommer når vi har vinter.",
      "Da våren kom, i oktober 1911, dro fem menn av gårde med ski, fire sleder og 52 hunder. Den 14. desember 1911 sto de på Sørpolen. De satte opp et lite telt og la igjen et brev til Scott. Så snudde de. Hele turen tok 99 dager og var omtrent 3000 kilometer lang.",
      "Scott og mennene hans kom fram en måned etter Amundsen. Først fikk de øye på et svart flagg og spor etter hunder i snøen. Da skjønte de at de hadde tapt kappløpet."],
    asks: [
      { type: "finn", q: "Hvor var skipet da Amundsen fortalte hvor de skulle?", right: "Ved øya Madeira", wrong: ["Ved Nordpolen", "Ved kysten av Norge", "Ved hytta Framheim"], mark: ["Først da skipet lå ved øya Madeira, fortalte han sannheten: De skulle til Sørpolen!"] },
      { type: "tenk", q: "Hvilken årstid var det på Sørpolen da nordmennene kom fram?", right: "Sommer", wrong: ["Vinter", "Høst", "Tidlig vår"], mark: ["Sør på kloden er det vinter når vi har sommer, og sommer når vi har vinter.", "Den 14. desember 1911 sto de på Sørpolen."], why: "De kom fram i desember. Da har vi vinter, og da er det sommer på Sørpolen." },
      { type: "finn", q: "Hvordan forsto Scott at han ikke var først?", right: "Han så et flagg og spor etter hunder", wrong: ["Han fikk et telegram på Sørpolen", "Han møtte nordmennene på veien", "Han så røyk fra hytta Framheim"], mark: ["Først fikk de øye på et svart flagg og spor etter hunder i snøen.", "Da skjønte de at de hadde tapt kappløpet."] },
      { type: "tenk", q: "Når kom Scott fram til Sørpolen?", right: "I januar 1912", wrong: ["I november 1911", "I desember 1910", "I oktober 1911"], mark: ["Den 14. desember 1911 sto de på Sørpolen.", "Scott og mennene hans kom fram en måned etter Amundsen."], why: "En måned etter desember 1911 er januar 1912." },
    ],
  },
  { // Made up. That moose swim far and eat pine: snl.no/elg.
    id: "elg", level: 5, sort: "Avis", title: "Elg tok pause på torget",
    body: ["I går formiddag sto trafikken stille på torget. Midt i blomsterbedet lå en ung elg og hvilte. Nå vet politiet mer om hvordan den kom dit.",
      "Allerede klokka sju ringte en bussjåfør og fortalte at en elg svømte over elva. En halvtime senere sto den i bakgården til bakeren. «Den spiste opp juletreet vårt, en fin furu, og gikk uten å betale», sier bakeren.",
      "Så ruslet elgen opp Storgata. Der stoppet den foran vinduet til frisøren og så på seg selv i ti minutter. «Jeg tror den var fornøyd med sveisen», sier frisøren.",
      "Til slutt la elgen seg ned på torget. Der ble den liggende i to timer. Politiet sperret gata og ba folk holde seg unna. «En elg som blir redd, kan gå til angrep», forklarer politiet. «Derfor jaget vi den ikke. Vi ventet til den var ferdig med å hvile.»",
      "Klokka 12.40 reiste elgen seg, ristet på ørene og gikk rolig ned til elva igjen. Ingen ble skadet. Blomsterbedet må lages i stand til våren, og bakeren har kjøpt nytt juletre. Denne gangen er det av plast. «Nå kan elgen bare komme», sier han."],
    asks: [
      { type: "gjør", q: "Hva gjorde elgen først, og hva gjorde den så?", order: ["Svømte over elva", "Spiste et juletre", "Så på seg selv i et vindu", "La seg ned på torget"], mark: ["Allerede klokka sju ringte en bussjåfør og fortalte at en elg svømte over elva.", "«Den spiste opp juletreet vårt, en fin furu, og gikk uten å betale», sier bakeren.", "Der stoppet den foran vinduet til frisøren og så på seg selv i ti minutter.", "Til slutt la elgen seg ned på torget."] },
      { type: "tenk", q: "Omtrent når la elgen seg ned på torget?", right: "Klokka 10.40", wrong: ["Klokka 07.30", "Klokka 12.40", "Klokka 14.40"], mark: ["Der ble den liggende i to timer.", "Klokka 12.40 reiste elgen seg, ristet på ørene og gikk rolig ned til elva igjen."], why: "Den reiste seg klokka 12.40 og hadde ligget i to timer. To timer før er klokka 10.40." },
      { type: "hvorfor", q: "Hvorfor lot politiet elgen ligge?", right: "Den kunne bli redd og angripe", wrong: ["Den hadde skadet det ene beinet", "Den var for tung til å flytte på", "Den sov så tungt at den ikke våknet"], mark: ["«En elg som blir redd, kan gå til angrep», forklarer politiet.", "«Derfor jaget vi den ikke."] },
      { type: "tenk", q: "Hvorfor kjøpte bakeren et juletre av plast?", right: "Så ingen elg skal spise det opp", wrong: ["Så det skal tåle regn og snø", "Så elgen får noe mykt å tygge på", "Så det ligner mer på en furu"], mark: ["«Den spiste opp juletreet vårt, en fin furu, og gikk uten å betale», sier bakeren.", "Denne gangen er det av plast.", "«Nå kan elgen bare komme», sier han."] },
    ],
  },
  {
    id: "tog", level: 5, sort: "Rutetabell", title: "Med Tindetoget til Toppen",
    body: ["Tindetoget er ikke raskt, men utsikten er fin. Her er rutetabellen for vinteren:",
      { rows: ["Stasjon | Morgentog | Dagtog | Kveldstog", "Elvebyen | 08.15 | 12.30 | 17.45", "Fossen | 08.40 | 12.55 | stopper ikke", "Reinsletta | 09.20 | 13.35 | 18.45", "Toppen | 09.50 | 14.05 | 19.15"] },
      "Kveldstoget kjører rett forbi Fossen, for der er det ikke lys på plattformen. Dagtoget går ikke på mandager. Da blir det vasket.",
      "En voksenbillett koster 120 kroner. Skolebarn betaler halv pris, og barn under seks år reiser gratis. Vil du ha mat på turen? Kafévogna er bare med på morgentoget. Der selger de vafler, men det er alltid utsolgt før toget kommer til Reinsletta. Hunder og katter er velkomne, men ikke i samme vogn.",
      "Noen ganger går det rein på linja. Da stopper toget og venter til reinen har gått. På nyttårsaften ventet vi i førti minutter, og alle om bord fikk gratis kakao. Mange har spurt om vi kan gjøre det igjen."],
    asks: [
      { type: "tenk", q: "Det er mandag, og du skal til Fossen. Hvilket tog kan du ta?", right: "Bare morgentoget", wrong: ["Bare dagtoget", "Morgentoget og dagtoget", "Dagtoget og kveldstoget"], mark: ["Fossen | 08.40 | 12.55 | stopper ikke", "Dagtoget går ikke på mandager."], why: "Kveldstoget stopper ikke ved Fossen, og dagtoget går ikke på mandager. Da er det bare morgentoget igjen." },
      { type: "tenk", q: "Hva koster det for én voksen og ett skolebarn til sammen?", right: "180 kroner", wrong: ["120 kroner", "160 kroner", "240 kroner"], mark: ["En voksenbillett koster 120 kroner.", "Skolebarn betaler halv pris, og barn under seks år reiser gratis."], why: "Halvparten av 120 er 60. 120 + 60 = 180." },
      { type: "hvorfor", q: "Hvorfor stopper ikke kveldstoget ved Fossen?", right: "Det er mørkt på plattformen", wrong: ["Toget skal vaskes der", "Det går rein på linja der", "Ingen bor ved Fossen"], mark: ["Kveldstoget kjører rett forbi Fossen, for der er det ikke lys på plattformen."] },
      { type: "tenk", q: "Du sitter på morgentoget og vil ha vaffel. Når bør du gå til kafévogna?", right: "Med en gang toget går fra Elvebyen", wrong: ["Med en gang toget går fra Reinsletta", "Når toget nærmer seg Toppen", "Når som helst på turen"], mark: ["Der selger de vafler, men det er alltid utsolgt før toget kommer til Reinsletta."], why: "Vaflene er borte før Reinsletta. Da må du være tidlig ute." },
    ],
  },
];
