import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

/**
 * Vite builds the page. It does not serve the API any more.
 *
 * There used to be a dev-only plugin here (`apply: "serve"`) that stood in for
 * `platebunken-server`, and it was a good stand-in right up until the moment the page was
 * built: a build contains no plugin, so `vite build` produced 57 kB of static files that
 * called `/api/speaker/*` with nothing anywhere that answered. Two implementations of one
 * API, one of which could never ship.
 *
 * Now there is one. `npm run dev` starts `src/server/` alongside this, and every request the
 * page makes in development goes to the same code that will serve it on the kiosk.
 *
 * Cover art is proxied for the same reason it always was: the page only ever talks to its own
 * origin, which keeps mDNS resolution, MA's address changing and every cross-origin behaviour
 * out of the browser. The store holds host-less `/imageproxy/...` paths to suit.
 */
const SERVER = process.env.PLATEBUNKEN_SERVER ?? "http://localhost:8080";

const VERSION = String(JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version);

// Single-target kiosk: one known Chromium on one known machine. No browser matrix.
export default defineConfig({
  base: "./",
  define: { __PAGE_VERSION__: JSON.stringify(VERSION) },
  build: {
    target: "es2022",
    // Out of the prototype directory and into the one thing the container copies. Emptied on
    // every build so a renamed asset cannot linger and be served from a stale index.
    outDir: "../../dist/public",
    emptyOutDir: true,
    // Two pages, no shared modules: the crate (index.html) and the older child's wall
    // (her.html, chosen by the server in src/server/home.ts). Veggen imports nothing from the
    // crate, so the crate's bundle is the same with or without it. The prototype pages are
    // deliberately not inputs.
    //
    // No modulepreload polyfill. With two entries Vite would split it into a chunk of its own
    // and add an import of it to the crate's bundle; Chromium supports modulepreload natively
    // (one known browser, PRODUCT.md), so the polyfill was dead code and the crate's bundle is
    // now its own code and nothing else.
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        index: new URL("./index.html", import.meta.url).pathname,
        her: new URL("./her.html", import.meta.url).pathname,
        // The games room's play page (PROTOTYPE): served only at /games/play, cross-origin isolated.
        games: new URL("./games.html", import.meta.url).pathname,
      },
    },
  },
  esbuild: { target: "es2022" },
  server: {
    host: true,
    proxy: {
      "/api": { target: SERVER, changeOrigin: true },
      "/imageproxy": { target: SERVER, changeOrigin: true },
      "/nrkart": { target: SERVER, changeOrigin: true },
    },
  },
});
