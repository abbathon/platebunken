// Types for what Verden rundt imports through Vite (tsconfig loads no vite/client types).

/** world-atlas's TopoJSON (ISC): the map, bundled as JSON. */
declare module "world-atlas/countries-110m.json" {
  const topology: unknown;
  export default topology;
}

interface ImportMeta {
  /** Vite: files matched at build time, here each flag's served URL. */
  glob<T = unknown>(pattern: string, opts: { eager: true; query: "?url"; import: "default" }): Record<string, T>;
}
