import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [{
    name: "pages-domain",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "CNAME", source: readFileSync(new URL("./CNAME", import.meta.url)) });
    },
  }],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        events: resolve(import.meta.dirname, "events.html"),
        announcements: resolve(import.meta.dirname, "announcements.html"),
        contact: resolve(import.meta.dirname, "contact.html"),
        admin: resolve(import.meta.dirname, "admin.html"),
      },
    },
  },
});
