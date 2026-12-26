/**
 * The riddles of «Stav ordet», by the trinn that spells the word. They are clues in Kryssord too (spill/kryssord.ts), and the
 * first a parent is offered for an øveord (server/hylleRoutes.ts), which is why they stand here and not in the game.
 */

/** [word, a riddle that names it]. Bokmål, everyday, a child's own world. Three letters or more: two can only be swapped. */
export const GAATER: Readonly<Record<number, readonly (readonly [ord: string, gaate: string])[]>> = {
  2: [["sol", "Den skinner på himmelen om dagen"], ["bil", "Den har fire hjul og kjører på veien"], ["hus", "Her bor man"], ["mus", "Et lite dyr som liker ost"],
    ["mor", "Et annet ord for mamma"], ["far", "Et annet ord for pappa"], ["bok", "Du leser i den"], ["fot", "Du har to, og står på dem"], ["nese", "Du lukter med den"],
    ["øye", "Du ser med det"], ["øre", "Du hører med det"], ["hår", "Det vokser på hodet ditt"], ["kne", "Det er midt på beinet, og du kan bøye det"], ["sko", "Du har dem på føttene"],
    ["lue", "Du har den på hodet når det er kaldt"], ["bade", "Det gjør du i vann om sommeren"], ["leke", "Det gjør barn i friminuttet"], ["lese", "Det gjør du med en bok"], ["mat", "Det spiser du"],
    ["ost", "Den er gul og god på brødskiva"], ["egg", "Høna legger det"], ["tog", "Det kjører på skinner"], ["båt", "Den flyter på vannet"], ["fly", "Det har vinger og tar folk med på reise"],
    ["vei", "Bilene kjører på den"], ["dør", "Du åpner den for å gå inn"], ["seng", "Du sover i den"], ["sau", "Den gir oss ull"], ["rev", "Et rødbrunt dyr med stor, buskete hale"],
    ["ulv", "Den uler og ligner på en hund"], ["elg", "Skogens konge"], ["hest", "Et dyr du kan ri på"], ["gris", "Den er rosa og sier nøff"], ["regn", "Vann som faller fra skyene"],
    ["gul", "Fargen på en sitron"], ["jul", "Da kommer nissen med gaver"]],
  3: [["katt", "Et dyr som sier mjau"], ["hund", "Et dyr som bjeffer"], ["fisk", "Den svømmer i vannet"], ["fugl", "Den har vinger og nebb"], ["snø", "Hvit og kald, kommer om vinteren"], ["stol", "Du sitter på den"],
    ["skole", "Her lærer du å lese og regne"], ["blomst", "Den vokser og lukter godt"], ["sykkel", "Den har to hjul og pedaler"], ["vinter", "Den kalde årstiden"], ["høst", "Årstiden da bladene faller"],
    ["frukt", "Eple og banan er …"], ["eple", "En rund frukt som vokser på trær"], ["banan", "En gul, bøyd frukt"], ["tre", "Det har stamme og grener"], ["kake", "Den spiser vi i bursdager"], ["melk", "En hvit drikk fra kua"],
    ["lampe", "Den gir lys"], ["måne", "Den lyser på himmelen om natta"], ["troll", "Stort og skummelt i eventyrene"], ["drage", "Den spruter ild i eventyrene"], ["nisse", "Han har rød lue og liker grøt"],
    ["tann", "Du pusser den hver kveld"], ["hånd", "Den har fem fingre"], ["ring", "Du har den på fingeren"], ["jakke", "Du tar den på når du skal ut"], ["saks", "Du klipper med den"], ["klokke", "Den viser hva tida er"],
    ["vindu", "Du ser ut gjennom det"], ["penger", "Du betaler med dem"], ["robot", "En maskin som kan gå og snakke"], ["sand", "Du bygger slott av den på stranda"], ["jente", "Et barn som ikke er gutt"]],
  4: [["ball", "Du sparker eller kaster den"], ["hoppe", "Det gjør en kenguru"], ["sommer", "Den varme årstiden"], ["vott", "Du har den på hånda når det er kaldt"], ["takk", "Det sier du når du får noe"],
    ["bakke", "Du kan ake ned den om vinteren"], ["hytte", "Et lite hus på fjellet"], ["dukke", "En leke som ser ut som et menneske"], ["bamse", "En myk leke du kan kose med"], ["gutt", "Et barn som ikke er jente"], ["drikke", "Det gjør du når du er tørst"],
    ["sove", "Det gjør du om natta"], ["natt", "Da er det mørkt ute, og de fleste sover"], ["venn", "En du liker å være sammen med"], ["vann", "Du drikker det, og fisk bor i det"], ["sukker", "Søtt, og i kaker"],
    ["pannekake", "Flat, rund og god med syltetøy"], ["kopp", "Du drikker te av den"], ["tykk", "Det motsatte av tynn"], ["trapp", "Du går opp og ned i den"], ["teppe", "Det ligger på gulvet"], ["briller", "Noen har dem på nesa for å se bedre"],
    ["sokker", "Du har dem inni skoene"], ["støvler", "Du har dem på beina når det regner"], ["lomme", "Du kan ha småting i den på buksa"], ["ryggsekk", "Du bærer skolebøkene i den"], ["edderkopp", "Den har åtte bein og spinner nett"], ["kylling", "Barnet til høna"],
    ["gress", "Det er grønt, og kua spiser det"], ["flagg", "Vi går med det i toget 17. mai"], ["spille", "Du kan … fotball, og du kan … piano"], ["sitte", "Det gjør du på en stol"], ["vinne", "Det motsatte av å tape"], ["skygge", "Den følger deg når sola skinner"], ["potet", "Den vokser i jorda og kan bli til mos"]],
  5: [["skje", "Du spiser suppe med den"], ["kjole", "Et klesplagg med skjørt"], ["hjerte", "Det slår i brystet ditt"], ["hjerne", "Du tenker med den"], ["stjerne", "Den blinker på himmelen om natta"], ["gjest", "En som kommer på besøk"], ["skjorte", "Et klesplagg med knapper og krage"],
    ["skjerf", "Du har det rundt halsen om vinteren"], ["hjelm", "Du har den på hodet når du sykler"], ["kjøkken", "Her lager man mat"], ["kjøleskap", "Det holder melka kald"], ["kjele", "Du koker poteter i den"], ["kjeller", "Den nederste etasjen i huset"], ["hjørne", "Der møtes to vegger"],
    ["hjul", "En bil har fire"], ["gjerde", "Det står rundt en hage"], ["skjegg", "Hår som vokser på haka"], ["kjeks", "En tørr og sprø liten kake"], ["sjokolade", "Den er brun og søt og smelter i hånda"], ["hjem", "Der du bor"], ["skjelett", "Alle knoklene i kroppen"], ["skjell", "Du finner det på stranda"],
    ["kjøtt", "Det kommer fra dyr, og man spiser det"], ["gjøk", "En fugl som roper navnet sitt"], ["skjære", "En svart og hvit fugl med lang hale"], ["kjempe", "En som er veldig, veldig stor"], ["gjemme", "Du kan … deg bak et tre"], ["hjelpe", "Det gjør du når noen trenger deg"],
    ["kjøre", "Det gjør man med en bil"], ["kjedelig", "Det motsatte av morsom"], ["tjue", "Tallet etter nitten"], ["sjø", "Et annet ord for hav"], ["gjær", "Den får deigen til å heve seg"]],
  6: [["fjell", "Høyt og bratt, med snø på toppen"], ["glad", "Det motsatte av lei seg"], ["tidlig", "Det motsatte av sent"], ["alltid", "Det motsatte av aldri"], ["hvordan", "Et spørreord: … har du det?"], ["hvorfor", "Et spørreord: … er himmelen blå?"], ["hvem", "Et spørreord: … er det som banker på?"], ["hvilken", "Et spørreord: … farge liker du best?"],
    ["kveld", "Tiden mellom ettermiddag og natt"], ["jord", "Planeten vi bor på, eller det som er i blomsterpotta"], ["land", "Norge er et …"], ["verden", "Alle landene til sammen"], ["gård", "Her bor kuer, griser og høner"], ["ord", "Setninger er laget av dem"], ["lyd", "Det du hører"], ["fjær", "Fuglene har dem"],
    ["vegg", "Et rom har fire"], ["gulv", "Du går på det når du er inne"], ["bord", "Du spiser ved det"], ["brød", "Du skjærer skiver av det"], ["dyr", "Hest, katt og elg er …"], ["hval", "Den er størst av alle dyr i havet"], ["selv", "Jeg gjorde det helt …"], ["hvit", "Fargen på snø"], ["rød", "Fargen på jordbær"],
    ["mandag", "Den første dagen i uka"], ["søndag", "Den siste dagen i uka"], ["halv", "Klokka er 02:30. Den er … tre"], ["tolv", "Så mange måneder er det i et år"], ["sølv", "Medaljen til den som blir nummer to"], ["vennlig", "Snill og hyggelig mot andre"], ["hjemme", "Borte bra, men … best"], ["sterk", "En som kan løfte tunge ting, er …"]],
  7: [["bibliotek", "Et sted der du kan låne bøker"], ["matematikk", "Faget med tall og regning"], ["temperatur", "Hvor varmt eller kaldt det er"], ["termometer", "Det viser hvor mange grader det er"], ["informasjon", "Opplysninger og fakta"], ["eventyr", "En fortelling om troll og prinsesser"],
    ["datamaskin", "Den har skjerm og tastatur"], ["helikopter", "Det flyr med rotor og kan stå stille i lufta"], ["ambulanse", "Bilen som kjører syke til sykehuset"], ["restaurant", "Et sted der man bestiller mat og spiser"], ["ingeniør", "En som planlegger broer og maskiner"],
    ["forskjellig", "Ikke lik"], ["egentlig", "Et annet ord for «i virkeligheten»"], ["selvfølgelig", "Et annet ord for «naturligvis»"], ["plutselig", "Helt uventet, på et øyeblikk"], ["tilfeldig", "Ikke planlagt"], ["sjelden", "Det motsatte av ofte"], ["vanskelig", "Det motsatte av lett"], ["spennende", "Det motsatte av kjedelig"],
    ["overraskelse", "Noe du ikke visste skulle skje"], ["konkurranse", "Noen vinner den, og andre taper"], ["publikum", "De som ser på en kamp eller en konsert"], ["demokrati", "En styreform der folket bestemmer"], ["intervju", "En journalist stiller spørsmål i et …"], ["mulighet", "En sjanse til å få gjort noe"],
    ["undersøke", "Å se nøye etter"], ["kjærlighet", "Det man føler for noen man er glad i"], ["nysgjerrig", "En som vil vite mye, er …"], ["oppmerksom", "En som følger godt med, er …"]],
};

const HOS: ReadonlyMap<string, string> = new Map(Object.values(GAATER).flat());
/** Our riddle for a word, when there is one. */
export const gaateFor = (ord: string): string | undefined => HOS.get(ord.trim().toLocaleLowerCase("nb"));
