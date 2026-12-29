/**
 * The new things in Øv og lek and Verden rundt (2026-12-25), each off until a parent ticks it in
 * /admin. The games themselves are in ui/src/veggen/spill/ (one file each, listed in nye.ts), the
 * countries in ui/src/veggen/verden.ts. Kept in `profile_setting` as the list of those that are on.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";

export interface NewGame { id: string; name: string; /** For the parent: what she does, in one line. */ about: string; /** What a parent should know before it is turned on. */ note?: readonly string[] }

export const NEW_GAMES: readonly NewGame[] = [
  { id: "maal", name: "Mål og les av", about: "Linjal, vekt, litermål og termometer: les av, og regn med det du leser." },
  { id: "kode", name: "Kodeknekkeren", about: "Les svarene på noen forsøk, og finn den ene koden som passer." },
  { id: "eier", name: "Hvem eier hva?", about: "Les ledetrådene, og finn ut hvem som eier hva." },
  { id: "perlesudoku", name: "Perlesudoku", about: "Sudoku med perler i farger og tall." },
  { id: "kryssord", name: "Kryssord", about: "Små kryssord med gåtene fra «Stav ordet», og med ukas øveord. Hun kan alltid få en bokstav." },
  { id: "perlekoden", name: "Perlekoden", about: "Hun skriver et lite program som legger et perlemønster. Ingen poeng eller stjerner." },
  { id: "glasset", name: "Glasset", about: "Hva flyter på hva? Hun heller vann, saltvann og olje i et glass, gjetter og slipper ting i. Ingen poeng eller stjerner." },
  { id: "turnmatta", name: "Turnmatta", about: "Hjulet i fire steg, og fem andre øvelser: en figur viser det, og hun øver på gulvet med én ting å tenke på. Ingen poeng, kamera eller lyd.",
    note: ["Til deg: fri plass på omtrent fire ganger to meter, bare føtter, og ei matte som ligger fast. Stopp for i dag når noe gjør vondt eller armene ikke holder lenger. Er et håndledd ømt eller hovent dagen etter, spør legen. Ta en prøvetime, eller la en trener se på, før beina skal høyt.",
      "Krabbegang, larve, stork og strekkhopp kan hun gjøre alene når du er så nær at du hører henne, og har sett henne gjøre dem én gang. Tre til fem forsøk av hver, så en annen. Hopp bare fra gulvet, ikke ned fra noe.",
      "Ved eselspark er du på kne ved siden av, ikke bak beina, og ser på hvert forsøk. Vent til hun holder planken i tre sekunder og kommer rolig ned. To meter fritt foran henne. Ikke eselspark og hjul på samme dag.",
      "Spør legen først hvis barnet har Downs syndrom, en beinsykdom som gir kort vekst, eller plager i nakken eller ryggen.",
      "Bro og hodestående er ikke med. Ikke øv på bro hjemme: hos små barn er det meldt om skader i ryggmargen etter bakoverbøy. Det er trolig svært sjeldent, men skaden kan bli varig. Får hun vondt i ryggen etter en bro, eller prikker beina, eller er de numne eller svake: la henne ligge stille, og ring 113, også om det virker mildt.",
      "Ingen trener har sett på figuren. Hjulet er regnet ut etter målinger av voksne (mocap.cs.cmu.edu, støttet av NSF EIA-0196217). Det lave hjulet og alle de andre øvelsene er tegnet av oss."] },
  { id: "kloden", name: "Verden rundt: landene", about: "Alle land svarer med navn, flagg, klokke og fakta, og spillene «Finn landet», «Landgåta» og «Naboveien». Verden rundt må også være på." },
  { id: "horlandet", name: "Verden rundt: Hør landet", about: "Hun hører en sang og finner landet den kommer fra. Sangene er valgt ut for hånd. «Verden rundt: landene» må også være på.",
    note: ["Sangen spilles på høyttaleren hennes, i stedet for det som spilles der. Den starter bare når hun trykker på «Hør». Etterpå fortsetter plata til hun stopper den."] },
  { id: "norge", name: "Verden rundt: Norge", about: "Et kart over Norge som kan vises på tre avstander, med fylker, byer, fjorder, fjell og steder dere kjenner. Spillet «Finn fylket» er også med. «Verden rundt: landene» må også være på." },
];

const KEY = "newGames";

/** Those that are on, in the order above. */
export function newGamesOn(db: DatabaseSync, profileId: string): string[] {
  const have = profileSettings(db, profileId)[KEY];
  return Array.isArray(have) ? NEW_GAMES.map((g) => g.id).filter((id) => have.includes(id)) : [];
}

/** One turned on or off. False: there is no such game. */
export function setNewGame(db: DatabaseSync, profileId: string, id: unknown, on: boolean): boolean {
  if (!NEW_GAMES.some((g) => g.id === id)) return false;
  const rest = newGamesOn(db, profileId).filter((x) => x !== id);
  setProfileSettings(db, profileId, { [KEY]: on ? [...rest, id] : rest });
  return true;
}
