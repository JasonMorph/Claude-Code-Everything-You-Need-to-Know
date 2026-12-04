// The Scene harness page (harness/), built into dist/scene-stills and served
// on 127.0.0.1 for capture.ts only: never part of the app or of an e2e run.
import react from "@vitejs/plugin-react";
import { join } from "node:path";
import { defineConfig } from "vite";
import { PREVIEW_HEADERS, clientRoot } from "../plugins.ts";

export const HARNESS_PORT = 4325;

export default defineConfig({
  root: join(clientRoot, "build/scene-stills/harness"),
  plugins: [react()],
  cacheDir: join(clientRoot, "node_modules/.vite-scene-stills"),
  build: {
    outDir: join(clientRoot, "dist/scene-stills"),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    // A harness page loads the renderer in one chunk; its size is not a budget.
    chunkSizeWarningLimit: 2048,
  },
  preview: {
    host: "127.0.0.1",
    port: HARNESS_PORT,
    strictPort: true,
    headers: PREVIEW_HEADERS,
  },
});
