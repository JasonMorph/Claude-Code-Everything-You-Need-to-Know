// What `npm run dev` (dev.ts) passes from the client's Vite dev server to the
// Quest server. Kept apart from dev.ts so a test can hold it.
import type { ProxyOptions } from "vite";

export function devProxy(port: number): Record<string, ProxyOptions> {
  const target = `http://127.0.0.1:${String(port)}`;
  return {
    // Keep the browser's Host: the server's trust check matches it against
    // the Origin, and Vite's string form would rewrite it to the target.
    // ws: the built-in terminal's socket upgrades at /api/terminal, and Vite
    // passes an upgrade on only when the rule says so.
    "/api": { target, changeOrigin: false, ws: true },
    "/preview/": { target, changeOrigin: false },
  };
}
