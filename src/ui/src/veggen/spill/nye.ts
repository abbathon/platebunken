/**
 * The new games in Øv og lek (2026-12-25), each in a file of its own and each off until a parent turns
 * it on in /admin (store/newGames.ts). The room shows those that are on (ui.ts, games).
 */
import type { Game } from "./engine.ts";
import { maal } from "./maal.ts";
import { kode } from "./kode.ts";
import { eier } from "./eier.ts";
import { perlesudoku } from "./perlesudoku.ts";
import { kryssord } from "./kryssord.ts";
import { perlekoden } from "./perlekoden.ts";
import { glasset } from "./glasset.ts";
import { turnmatta } from "./turnmatta.ts";

const all: (Game | null)[] = [maal, kode, eier, perlesudoku, kryssord, perlekoden, glasset, turnmatta];
export const NYE: readonly Game[] = all.filter((g): g is Game => g !== null);
