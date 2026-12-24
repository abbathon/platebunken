/**
 * "Synthen": her instrument room (src/ui/src/veggen/synthen.ts). The page does all of it: the keys come
 * from the kiosk's own MIDI helper and the sound is made in the page. The server holds only the
 * parent's switch, off until turned on in /admin; off, `GET /api/synthen` is a 404, and her page
 * neither listens for a synth nor has a way into the room.
 *
 * Her home only: handleHer (herRoutes.ts) has refused every other profile before this is asked.
 */
import type { DatabaseSync } from "node:sqlite";
import { profileSettings, setProfileSettings } from "../store/profiles.ts";

const ENABLED_KEY = "synthenEnabled";
export const synthenEnabled = (db: DatabaseSync, profileId: string): boolean => profileSettings(db, profileId)[ENABLED_KEY] === true;
export const setSynthenEnabled = (db: DatabaseSync, profileId: string, on: boolean): void => setProfileSettings(db, profileId, { [ENABLED_KEY]: on });
