/**
 * How much room is left where the store lives. A full disk stops the server for both kiosks, and
 * nothing said so beforehand (review B2, 2026-12-27).
 */
import { statfsSync } from "node:fs";
import { dirname } from "node:path";
import { config } from "./config.ts";

/** Below this the parent is told. A year of store and backups is far less; a few videos are not. */
export const LOW_BYTES = 2e9;

export interface DiskNow { freeBytes: number; sizeBytes: number; low: boolean }

/** null when the disk cannot be asked: that is not the same as full. */
export function diskNow(path = dirname(config.databasePath)): DiskNow | null {
  try {
    const s = statfsSync(path);
    const freeBytes = s.bavail * s.bsize;
    return { freeBytes, sizeBytes: s.blocks * s.bsize, low: freeBytes < LOW_BYTES };
  } catch {
    return null;
  }
}

/** For the log and the Musikk-sjekk. Empty: nothing to say. */
export function diskProblems(d = diskNow()): string[] {
  return d?.low ? [`the server's disk is almost full: ${(d.freeBytes / 1e9).toFixed(1)} GB left. When it is full, both kiosks stop`] : [];
}
