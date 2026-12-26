/**
 * What the tablet's page needs besides its own two files (vite.tablet.config.ts puts those in): stored on the
 * tablet by its worker (tablet-worker.js), so that the page opens with no network. Lexend is the only type it uses.
 */
export const FIXED: readonly string[] = [
  "/favicon.svg", "/icon-180.png", "/nettbrett.webmanifest", "/fonts/fonts.css",
  ...[400, 600, 800].flatMap((w) => [`/fonts/lexend-${w}-latin.woff2`, `/fonts/lexend-${w}-latin-ext.woff2`]),
];
