/**
 * The one thing the page reads from Vite's `import.meta.env`: whether this is the dev server
 * (`npm run dev`) or the built page the kiosk gets. tsconfig loads no `vite/client` types.
 */
interface ImportMetaEnv { readonly DEV: boolean }
interface ImportMeta { readonly env: ImportMetaEnv }
/** package.json's version, put in by vite.config.ts. Not there when a test runs the file as it is. */
declare const __PAGE_VERSION__: string | undefined;
/** A stylesheet loaded with the room it dresses (studio/games/synge.ts). */
declare module "*.css";
