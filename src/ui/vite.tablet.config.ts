import { defineConfig } from "vite";
import base from "./vite.config.ts";

/**
 * The tablet's page (tablet.html), built by itself after the kiosks' pages and into the same folder.
 *
 * Built together, Vite would cut the older child's wall into chunks to share with this one, and her
 * laptop would load other files in another order for the sake of a page it never opens. Apart, the
 * kiosks' files are the same with and without the tablet, and the tablet gets only its own code.
 */
export default defineConfig({
  ...base,
  build: { ...base.build, emptyOutDir: false, rollupOptions: { input: { tablet: new URL("./tablet.html", import.meta.url).pathname } } },
});
