// What draws the Local app's Scene stills: their files, the manifest
// capture.ts writes, and the hash of every source a change to which can
// change a pixel, so a stale still fails the client's tests
// (stills.test.ts) rather than drifting. Ported from Questerm feeff1a34
// tools/scene-stills/sources.ts; paths are the client's own.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { clientRoot as REPO } from "../plugins.ts";

/** One still per theme: the whole workshop room. */
export const STILLS = [
  { theme: "light", file: "ground-light.webp" },
  { theme: "dark", file: "ground-dark.webp" },
] as const;
/** The stills' size: a 16 by 10 frame the layer covers any window with. */
export const STILL_SIZE = { width: 1280, height: 800 } as const;
export const STILLS_DIR = "src/local/stills";
export const MANIFEST = "build/scene-stills/stills.json";

/** The renderer, the look it draws, the harness page and the capture itself. */
export const SOURCES = [
  "src/scene/renderer",
  "src/scene/tier.ts",
  "src/local/look.ts",
  "build/scene-stills/harness",
  "build/scene-stills/vite.config.ts",
  "build/scene-stills/capture.ts",
] as const;

/** The lowest and highest WCAG relative luminance of a frame's pixels. */
export interface Luminance {
  min: number;
  max: number;
}

export interface StillsManifest {
  format: 1;
  sourceHash: string;
  width: number;
  height: number;
  /** By file name under STILLS_DIR. */
  files: Record<string, { bytes: number; sha256: string }>;
  /**
   * By theme: the still's own pixels, and a frame each tier draws, whose
   * text and controls over it keep AA contrast against both.
   */
  luminance: Record<
    "light" | "dark",
    { still: Luminance; desktop: Luminance; phone: Luminance }
  >;
}

export const sha256 = (bytes: Uint8Array | string): string =>
  createHash("sha256").update(bytes).digest("hex");

function filesUnder(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path)
    .sort()
    .flatMap((name) => filesUnder(join(path, name)));
}

/** One hash over each source file's path and bytes, in path order. */
export function sourceHash(repo: string = REPO): string {
  const h = createHash("sha256");
  const files = SOURCES.flatMap((s) => filesUnder(join(repo, s)))
    .map((f) => relative(repo, f))
    .filter((f) => !f.endsWith(".test.ts") && !f.endsWith(".test.tsx"))
    .sort();
  for (const f of files) {
    h.update(`${f}\0`);
    h.update(readFileSync(join(repo, f)));
    h.update("\0");
  }
  return h.digest("hex");
}
