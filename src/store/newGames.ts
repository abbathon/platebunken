/**
 * The new things in Øv og lek and Verden rundt (2026-12-25), each off until a parent ticks it in
 * /admin. The games themselves are in ui/src/veggen/spill/ (one file each, listed in nye.ts), the
 * countries in ui/src/veggen/verden.ts. Kept in `profile_setting` as the list of those that are on.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "./profiles.ts";

export interface NewGame { id: string; name: string; /** For the parent: what she does, in one line. */ about: string }

export const NEW_GAMES: readonly NewGame[] = [
  { id: "maal", name: "Mål og les av", about: "Linjal, vekt, litermål og termometer: les av, og regn med det du leser." },
  { id: "kode", name: "Kodeknekkeren", about: "Les svarene på noen forsøk, og finn den ene koden som passer." },
  { id: "eier", name: "Hvem eier hva?", about: "Les ledetrådene, og finn ut hvem som eier hva." },
  { id: "perlesudoku", name: "Perlesudoku", about: "Sudoku med perler i farger og tall." },
  { id: "perlekoden", name: "Perlekoden", about: "Hun skriver et lite program som legger et perlemønster. Ingen poeng eller stjerner." },
  { id: "kloden", name: "Verden rundt: landene", about: "Alle land svarer med navn, flagg, klokke og fakta, og spillet «Finn landet». Verden rundt må også være på." },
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
