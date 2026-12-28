import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import base from "./vite.config.ts";
import { FIXED } from "./tabletFiles.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));

/** Writes nettbrett-sw.js: the tablet's worker, with the names of the files it stores and a version made from what is in them. */
const worker = (): Plugin => ({
  name: "nettbrett-worker",
  apply: "build",
  enforce: "post",
  generateBundle(_, bundle) {
    const own = Object.values(bundle).sort((a, b) => a.fileName.localeCompare(b.fileName));
    const files = [...own.map((f) => `/${f.fileName}`).filter((f) => f.startsWith("/assets/")), ...FIXED];
    const source = read("./tablet-worker.js").toString();
    const hash = createHash("sha256").update(source).update(files.join());
    for (const f of own) hash.update(f.type === "chunk" ? f.code : f.source);
    for (const f of FIXED) hash.update(read(`./public${f}`));
    this.emitFile({ type: "asset", fileName: "nettbrett-sw.js",
      source: source.replace("__VERSION__", hash.digest("hex").slice(0, 12)).replace("__FILES__", JSON.stringify(files)) });
  },
});

/**
 * The tablet's page (tablet.html), built by itself after the kiosks' pages and into the same folder.
 *
 * Built together, Vite would cut the older child's wall into chunks to share with this one, and her
 * laptop would load other files in another order for the sake of a page it never opens. Apart, the
 * kiosks' files are the same with and without the tablet, and the tablet gets only its own code.
 */
export default defineConfig({
  ...base,
  // No release number in the tablet's files: it would fetch them all again for a release that changed none.
  define: { __PAGE_VERSION__: '""' },
  plugins: [worker()],
  build: { ...base.build, emptyOutDir: false, rollupOptions: { input: { tablet: new URL("./tablet.html", import.meta.url).pathname } } },
});
