/**
 * The one thing the page reads from Vite's `import.meta.env`: whether this is the dev server
 * (`npm run dev`) or the built page the kiosk gets. tsconfig loads no `vite/client` types.
 */
interface ImportMetaEnv { readonly DEV: boolean }
interface ImportMeta { readonly env: ImportMetaEnv }
