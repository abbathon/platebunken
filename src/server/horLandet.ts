/**
 * «Hør landet», a game on the globe: a song plays, and she finds the country it comes from (ui/src/veggen/horLandet.ts).
 *
 * The songs are chosen by hand and stand here. The weekly chart lists would have been simpler, but what is played in a country is
 * not what comes from it: in the last week of 2026 Stevie Wonder was on Iceland's list and on no other. Where each artist is from
 * was checked against MusicBrainz (CC0) on 2026-12-29; `om` and `spor` say no more than what is common knowledge.
 *
 * She hears a song by the same gate as everything else: its record is asked for whole through the shared lookup (albumLookup.ts),
 * her filter and the block list are asked, and what is left is remembered as shown to her, so that she may play exactly that.
 * A song that is gone from Qobuz, or is blocked, is simply not in the game.
 */
import type { DatabaseSync } from "node:sqlite";
import type { MassClient } from "../ma/client.ts";
import type { Album, Track } from "../ma/types.ts";
import type { AlbumLookup } from "./albumLookup.ts";
import type { GatePolicy } from "./gate.ts";
import { gateTracks, rememberShown, type OpenSearchResult } from "./openSearch.ts";
import { newGamesOn } from "../store/newGames.ts";
import { verdenEnabled } from "./world.ts";

export interface Song {
  /** Where the artist is from, by flag. */
  cc: string;
  artist: string; title: string;
  /** Qobuz's own numbers for the song and its record. */
  track: string; album: string;
  /** What it sounds like, roughly: two countries with the same word are never beside each other as choices. */
  slekt: string;
  /** A clue she may ask for: what she can hear, never the country's name. */
  spor: string;
  /** Told when it is over. */
  om: string;
}

const s = (cc: string, slekt: string, artist: string, title: string, track: string, album: string, spor: string, om: string): Song => ({ cc, slekt, artist, title, track, album, spor, om });
export const SONGS: readonly Song[] = [
  s("pt", "portugisisk", "Amália Rodrigues", "Uma casa portuguesa", "48736314", "qpn6aycipp1lb", "Hun synger på portugisisk.", "Musikken heter fado. Sangen handler om et lite hjem der alle er velkomne."),
  s("pt", "portugisisk", "Mariza", "Ó gente da minha terra", "4741979", "5099932764550", "Hun synger på portugisisk.", "Musikken heter fado, og den kommer fra Portugal."),
  s("es", "spansk", "Paco de Lucía", "Entre dos aguas", "58618996", "rxpo6nuvzsbka", "Musikken heter flamenco, og han spiller gitar.", "Flamenco kommer fra den sørlige delen av Spania."),
  s("es", "spansk", "Camarón de la Isla", "Como el agua", "56541085", "mvhzthvvdxrkc", "Musikken heter flamenco, og han synger på spansk.", "«Como el agua» betyr «som vannet»."),
  s("fr", "fransk", "Édith Piaf", "La vie en rose", "5016962", "0094636839554", "Hun synger på fransk.", "Édith Piaf kom fra Paris."),
  s("it", "italiensk", "Domenico Modugno", "Volare", "40310479", "0884463910959", "Han synger på italiensk.", "«Volare» betyr «å fly». Han drømmer at han er malt blå og flyr opp i himmelen."),
  s("it", "italiensk", "Luciano Pavarotti", "'O sole mio", "11967292", "0002894786399", "Han var operasanger. Sangen handler om sola.", "«'O sole mio» betyr «sola mi» på språket i byen Napoli."),
  s("gr", "gresk", "Mikis Theodorakis", "Zorbas dans", "5644727", "0886788397194", "Musikken begynner sakte og blir raskere og raskere.", "Musikken er fra en film om Zorba, en mann fra Hellas."),
  s("gr", "gresk", "Nana Mouskouri", "Hartino to feggaraki", "8083273", "0887845626714", "Hun synger på gresk.", "Sangen handler om en måne av papir."),
  s("ie", "øyene", "The Chieftains", "O'Sullivan's March", "356253", "0888880091802", "Dette er folkemusikk. Landet ligger på ei øy vest for England.", "The Chieftains var fra Dublin og spilte gammel irsk musikk."),
  s("ie", "øyene", "Planxty", "The Blacksmith", "120647511", "lipssccyfgknb", "Han synger på engelsk. Landet ligger på ei øy vest for England.", "Planxty spilte folkemusikk fra Irland."),
  s("gb", "øyene", "The Beatles", "Here Comes the Sun", "64868961", "trrcz9pvaaz6b", "De synger på engelsk om sola. Landet ligger på den andre siden av Nordsjøen.", "The Beatles kom fra byen Liverpool i England."),
  s("gb", "øyene", "The Royal Scots Dragoon Guards", "Scotland the Brave", "80509080", "au8bblfoomvha", "Du hører sekkepiper og trommer.", "Sekkepipene er fra Skottland, som er en del av Storbritannia."),
  s("no", "norden", "Annbjørg Lien", "Loki", "316791102", "lvtuwrcv93l0a", "Du hører en slags fele. Hun som spiller, er også kjent for å spille hardingfele.", "Her spiller hun nøkkelharpe. Den har taster, og ekstra strenger som klinger med."),
  s("no", "norden", "Mari Boine", "Gula Gula", "233658248", "m74i6fjspstpa", "Hun synger på samisk. Landet har lang kyst og mange fjorder.", "Mari Boine er fra Karasjok. Det bor samer i Norge, Sverige, Finland og Russland."),
  s("se", "norden", "ABBA", "Mamma Mia", "15644302", "0060253781701", "De synger på engelsk, men kommer fra landet vi har lengst grense mot.", "ABBA vant Eurovision Song Contest i 1974."),
  s("fi", "finsk", "Loituma", "Ievan polkka", "243824935", "zxikxb8qlip6a", "De synger på finsk, og de synger fort.", "Sangen handler om å danse polka."),
  s("fi", "finsk", "Värttinä", "Seelinnikoi", "10286202", "0888002668387", "Språket likner på estisk. Landet har tusenvis av innsjøer.", "Värttinä lager ny musikk av gamle finske folkesanger."),
  s("is", "norden", "Sigur Rós", "Hoppípolla", "4540705", "0094633725256", "Han synger på islandsk.", "«Hoppípolla» betyr «å hoppe i vannpytter»."),
  s("us", "amerikansk", "Dolly Parton", "Jolene", "28757333", "0886445438048", "Musikken heter country, og hun synger på engelsk.", "Dolly Parton er fra Tennessee, en delstat i USA."),
  s("us", "amerikansk", "Louis Armstrong", "When the Saints Go Marching In", "314407851", "n7ggd5tfmrzmb", "Musikken heter jazz. Han både synger og spiller trompet.", "Louis Armstrong kom fra byen New Orleans."),
  s("mx", "spansk", "Mariachi Vargas de Tecalitlán", "El son de la negra", "2186784", "0809274185761", "Du hører trompeter, fioliner og gitarer.", "Et slikt orkester heter mariachi."),
  s("mx", "spansk", "Vicente Fernández", "Volver, volver", "153352", "7509900068521", "Han synger på spansk sammen med et mariachiorkester.", "«Volver» betyr «å komme tilbake»."),
  s("cu", "spansk", "Compay Segundo", "Chan Chan", "2437727", "0825646968619", "De synger på spansk. Landet er en øy.", "Musikken heter son. Compay Segundo laget sangen selv."),
  s("cu", "spansk", "Celia Cruz", "Guantanamera", "62074366", "huairutwwxn4b", "Hun synger på spansk. Landet er en øy.", "«Guantanamera» betyr «jente fra Guantánamo». Det er et sted på Cuba."),
  s("jm", "reggae", "Bob Marley & The Wailers", "Three Little Birds", "52323780", "kfxmsafm77qab", "Musikken heter reggae.", "Han synger at du ikke skal bekymre deg, for alt kommer til å gå bra."),
  s("br", "portugisisk", "João Gilberto", "Chega de saudade", "160801071", "hj8b7d1vpo1gb", "Han synger på portugisisk, men landet ligger ikke i Europa.", "Musikken heter bossa nova."),
  s("br", "portugisisk", "Sérgio Mendes & Brasil '66", "Mas que nada", "306357200", "fn0ujg2nnx0bb", "De synger på portugisisk, men landet ligger ikke i Europa.", "Sangen er laget av Jorge Ben, som også er fra Brasil."),
  s("ar", "tango", "Astor Piazzolla", "Libertango", "43181558", "8034125842742", "Musikken er en slags tango.", "Han spilte bandoneon. Det likner på et trekkspill."),
  s("co", "spansk", "Totó la Momposina", "El pescador", "81788966", "encszzxbq0tsa", "Hun synger på spansk, og du hører trommer.", "«El pescador» betyr «fiskeren»."),
  s("ml", "vestafrika", "Toumani Diabaté", "Jarabi", "169113214", "l87ft4veuk1qa", "Instrumentet heter kora og har 21 strenger.", "Toumani Diabaté lærte seg å spille kora allerede som barn."),
  s("ml", "vestafrika", "Ali Farka Touré", "Savane", "385338056", "tatlmx2nujstc", "Han spiller gitar. Landet ligger i Vest-Afrika.", "Ali Farka Touré bodde ved den store elva Niger."),
  s("sn", "vestafrika", "Youssou N'Dour", "Immigrés", "71245157", "qf8dytpb8wwqa", "Han synger på wolof, et språk i Vest-Afrika.", "Musikken heter mbalax."),
  s("sn", "vestafrika", "Orchestra Baobab", "Utrus horas", "385322141", "py4eh18w9kzys", "Bandet er fra Vest-Afrika, men de likte musikk fra Cuba.", "Bandet kommer fra Dakar, og baobab er et stort tre."),
  s("cv", "portugisisk", "Cesária Évora", "Sodade", "372696331", "vlw14lrtskng6", "Språket likner på portugisisk. Landet er mange øyer.", "«Sodade» betyr «lengsel»."),
  s("za", "sørafrika", "Miriam Makeba", "Pata Pata", "63517594", "ykrkfdraw3tac", "Hun synger mye på xhosa, et språk med klikkelyder.", "«Pata pata» er navnet på en dans."),
  s("za", "sørafrika", "Ladysmith Black Mambazo", "Hello My Baby", "11534220", "0075992558266", "De synger uten instrumenter. Noe av sangen er på zulu.", "Ladysmith er navnet på en by i Sør-Afrika."),
  s("in", "indisk", "Lata Mangeshkar", "Lag ja gale", "80417797", "xokvwqh9vcwmb", "Hun synger på hindi.", "Sangen er fra en film. Lata Mangeshkar sang i svært mange filmer."),
  s("jp", "japansk", "Yoshida Brothers", "Storm", "95568963", "fjrgezc4wlxdc", "Instrumentet heter shamisen og har tre strenger.", "Bandet er to brødre."),
  s("jp", "japansk", "Kodo", "Lion", "13364087", "0884977364484", "Du hører store trommer som heter taiko.", "Kodo holder til på øya Sado."),
  s("jp", "japansk", "Joe Hisaishi", "Min nabo Totoro", "87735121", "xug3l9rlaqwab", "Musikken er fra en tegnefilm om et stort og snilt skogsvesen.", "Filmen heter «Min nabo Totoro»."),
  s("kr", "koreansk", "IU", "Good Day", "151374155", "ya1v3nxfismxb", "Hun synger på koreansk.", "Musikken heter k-pop."),
  s("mn", "mongolsk", "The HU", "Yuve Yuve Yu", "89527597", "wosc9qju64s2b", "Du hører rock og veldig dyp strupesang.", "Et av instrumentene deres heter hestehodefele."),
  s("au", "australsk", "Gurrumul", "Wiyathul", "99937230", "v8xwhr8aj09ea", "Språket ble snakket der lenge før engelsk. Landet er nesten en hel verdensdel.", "Gurrumul tilhørte yolngufolket. Han var blind."),
  s("au", "australsk", "Yothu Yindi", "Treaty", "171209142", "d03y9bdnnndha", "Du hører didgeridoo, et langt blåseinstrument av tre.", "Yolngufolket har spilt didgeridoo i mange hundre år."),
  s("tr", "tyrkisk", "Tarkan", "Şımarık", "63173899", "vtha3bbhxc47a", "Han synger på tyrkisk.", "Du kan høre kysselyder i refrenget."),
  s("tr", "tyrkisk", "Barış Manço", "Gülpembe", "119427832", "sucpvfpux5yib", "Han synger på tyrkisk.", "Barış Manço blandet rock og tyrkisk folkemusikk."),
  s("de", "tysk", "Kraftwerk", "Autobahn", "316792295", "mlkct0bjz1vva", "De synger på tysk om å kjøre bil.", "Det meste av musikken er laget med synthesizere og andre elektriske instrumenter."),
  s("hu", "ungarsk", "Muzsikás", "Azt gondoltam eső esik", "305531315", "whc487xkeluea", "Språket er i slekt med finsk, men de to likner ikke mye på hverandre.", "Muzsikás spiller gammel folkemusikk."),
];

export const albumUri = (x: Song): string => `qobuz://album/${x.album}`;
/** On for this profile: the globe, its countries, and the game itself. */
export const horLandetOn = (db: DatabaseSync, profileId: string): boolean => {
  const on = newGamesOn(db, profileId);
  return verdenEnabled(db, profileId) && on.includes("kloden") && on.includes("horlandet");
};

/** A song as her page gets it. */
export interface HeardSong { cc: string; uri: string; title: string; artist: string; slekt: string; spor: string; om: string; album: OpenSearchResult }

type Client = Pick<MassClient, "command">;
/** The one round of lookups under way: the lane is shared with her shop, and is never filled twice. */
let asking: Promise<void> | null = null;
/** The songs' records that are not known yet, asked for one after another. Never throws; when MA cannot be asked, the rest wait. */
export function lookUp(client: Client, albums: AlbumLookup): Promise<void> {
  return (asking ??= (async () => {
    try { for (const x of SONGS) if (albums.peek(albumUri(x)) === undefined) await albums.get(client, albumUri(x)); }
    catch (e) { console.warn(`[hør landet] ${(e as Error).message}`); }
  })().finally(() => { asking = null; }));
}

/** The songs she may hear, of those whose record is known now. Asks MA nothing. */
export async function songsFor(db: DatabaseSync, profileId: string, policy: GatePolicy, albums: AlbumLookup, pinned: ReadonlySet<string>): Promise<HeardSong[]> {
  if (policy.gate === "approval") return [];
  const known = SONGS.flatMap((x) => { const a = albums.peek(albumUri(x)); return a ? [{ x, a }] : []; });
  const tracks: Track[] = known.map(({ x, a }) => ({
    item_id: x.track, uri: `qobuz://track/${x.track}`, name: x.title, artists: [{ item_id: "", name: x.artist }],
    album: { item_id: x.album, name: a.name, uri: a.uri }, metadata: { explicit: a.metadata?.explicit ?? null }, // nothing is known of the song alone: its record speaks for it
  }));
  const all: Album[] = known.map((k) => k.a);
  const passed = await gateTracks(db, null, profileId, policy, tracks, all, pinned, { max: SONGS.length, considered: SONGS.length, remember: false });
  rememberShown(db, profileId, passed.map((t) => t.album.uri), all);
  const by = new Map(SONGS.map((x) => [`qobuz://track/${x.track}`, x]));
  return passed.map((t) => { const x = by.get(t.uri)!; return { cc: x.cc, uri: t.uri, title: x.title, artist: x.artist, slekt: x.slekt, spor: x.spor, om: x.om, album: t.album }; });
}
