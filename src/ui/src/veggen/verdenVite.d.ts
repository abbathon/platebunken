// Types for what Verden rundt imports through Vite (tsconfig loads no vite/client types).

/** world-atlas's TopoJSON (ISC): the map, bundled as JSON. */
declare module "world-atlas/countries-110m.json" {
  const topology: unknown;
  export default topology;
}

/** The detailed map as a file of its own: fetched when she comes near (klodeGlobe.ts). */
declare module "world-atlas/countries-50m.json?url" {
  const url: string;
  export default url;
}

interface ImportMeta {
  /** Vite: files matched at build time, here each flag's served URL. `no-inline`: a file however small, and none of it in the script. */
  glob<T = unknown>(pattern: string, opts: { eager: true; query: "?url" | "?url&no-inline"; import: "default" }): Record<string, T>;
}
