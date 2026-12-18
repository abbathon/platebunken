/**
 * The games room, locally, against a fake RomM (PROTOTYPE). Nothing here reads .env or reaches
 * any other machine: Music Assistant, Home Assistant and Jellyfin stay unset, so no speaker in the
 * house can be touched. Build the page first (`npm run build`), then:
 *
 *   node scripts/games-room.ts
 *
 * and open, in Chromium:
 *   http://localhost:47401/                     his crate (the controller on the rail)
 *   http://localhost:47401/?profile=child_b     her wall ("Spillrommet" under Øv og lek)
 *   http://localhost:47401/admin                /admin (PIN 246810) → Oppsett → Spillrommet
 *   http://localhost:47400/login                the fake RomM's "log in as the kids' account"
 *
 * localhost:47401 and localhost:47400 are cross-origin and same-site, as Platebunken and RomM are
 * at home. One browser shares the profile cookie between the two kiosks: use a fresh window per
 * kiosk. The store is a throwaway in the system temp folder. Ctrl-C stops both.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROMM_PORT = 47400, PB_PORT = 47401;
const dir = mkdtempSync(join(tmpdir(), "platebunken-games-room-"));
const db = join(dir, "platebunken.sqlite");

/** Only what this needs. Never MA_HOST, MA_TOKEN or HA_URL. */
const env: Record<string, string> = {
  PATH: process.env.PATH ?? "",
  HOME: process.env.HOME ?? "",
  HOST: "127.0.0.1",
  PORT: String(PB_PORT),
  DATABASE_PATH: db,
  PUBLIC_DIR: "./dist/public",
  NOTE_PIN: "246810",
  ROMM_URL: `http://localhost:${ROMM_PORT}`,
  ROMM_TOKEN: "rmm_fake_local_token",
  FAKE_ROMM_PORT: String(ROMM_PORT),
};

// A sister profile with a wall, and the games on for both, before the server opens the store.
{
  Object.assign(process.env, { DATABASE_PATH: db });
  const { openStore } = await import("../src/store/db.ts");
  const { createProfile } = await import("../src/store/profiles.ts");
  const { ensureProfile } = await import("../src/store/crate.ts");
  const { save } = await import("../src/server/settings.ts");
  const { config } = await import("../src/server/config.ts");
  const store = openStore(db);
  ensureProfile(store, config.profile.id, config.profile.label);
  createProfile(store, { id: "child_b", label: "child_b", gate: "open-with-review", text: true, search: true });
  save(store, { gamesEnabled: true }, config.profile.id);
  save(store, { gamesEnabled: true }, "child_b");
  store.close();
}

const children: ChildProcess[] = [];
const run = (args: string[]) => {
  const c = spawn(process.execPath, args, { stdio: "inherit", env });
  c.on("exit", () => stop());
  children.push(c);
};
let stopping = false;
function stop(): void {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill("SIGTERM");
  setTimeout(() => process.exit(0), 300).unref();
}
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, stop);

run(["scripts/fake-romm.ts"]);
run(["src/server/index.ts"]);
console.log(`\n  his crate   http://localhost:${PB_PORT}/\n  her wall    http://localhost:${PB_PORT}/?profile=child_b\n  /admin      http://localhost:${PB_PORT}/admin (PIN 246810)\n  store       ${db}\n`);
