import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { readdir, writeFile } from "node:fs/promises";
import { handoutGuides } from "./script/handoutGuides";

export default defineConfig({
  plugins: [
    react(),
    handoutGuides(),
    {
      name: "offline-file-list",
      apply: "build",
      async writeBundle(options) {
        if (!options.dir) return;
        const paths = (await readdir(options.dir, { recursive: true }))
          .map((p) => p.replaceAll("\\", "/"))
          .filter((p) =>
            /^(assets|fonts)\/.+\.(?:js|css|woff2|png|webp|jpe?g|svg)$/i.test(
              p,
            ),
          );
        await writeFile(
          path.join(options.dir, "offline-files.json"),
          JSON.stringify(paths.sort()),
        );
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  base: "./",
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
});
