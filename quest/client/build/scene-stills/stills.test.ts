// @vitest-environment node
// The Local app's Scene stills: checked-in WebP files that capture.ts took
// from the client's real Scene renderer drawing src/local/look.ts. This
// fails when one is missing, is not the file the manifest records, has the
// wrong size, is stale against the sources that draw it, or is large; the
// fix is to run `node quest/client/build/scene-stills/capture.ts`. No text
// colour keeps AA across the warm room's range, so every Scene screen sets
// its words on an opaque surface: this holds each text colour at WCAG AA on
// each fill SCENE_SURFACES records, in both themes. Ported from Questerm
// feeff1a34 apps/web/test/scene-stills.test.mjs.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  contrast,
  resolveColor,
  themes,
  type Theme,
} from "../../src/tokens/tokens";
import { clientRoot } from "../plugins.ts";
import {
  MANIFEST,
  sha256,
  sourceHash,
  STILL_SIZE,
  STILLS,
  STILLS_DIR,
  type StillsManifest,
} from "./sources.ts";
import { SCENE_SURFACES } from "./surfaces.ts";

const RECAPTURE = "run node quest/client/build/scene-stills/capture.ts";
const manifest = JSON.parse(
  readFileSync(join(clientRoot, MANIFEST), "utf8"),
) as StillsManifest;
/** A still stays small: the still tier and a cold first screen download it. */
const MAX_STILL_BYTES = 40_000;
const AA_TEXT = 4.5;
const THEMES: readonly Theme[] = ["light", "dark"];
const tokens = themes(
  readFileSync(join(clientRoot, "src/styles/tokens.css"), "utf8"),
);

/** A WebP's canvas size from its VP8X, VP8 or VP8L header. */
function webpSize(b: Buffer): { width: number; height: number } {
  expect(b.toString("ascii", 0, 4)).toBe("RIFF");
  expect(b.toString("ascii", 8, 12)).toBe("WEBP");
  const chunk = b.toString("ascii", 12, 16);
  if (chunk === "VP8X")
    return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  if (chunk === "VP8 ")
    return {
      width: b.readUInt16LE(26) & 0x3fff,
      height: b.readUInt16LE(28) & 0x3fff,
    };
  if (chunk === "VP8L") {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`not a WebP chunk: ${chunk}`);
}

describe("the Scene stills", () => {
  test.each(STILLS)(
    "$file is checked in as the manifest records it, at the still size, small",
    (still) => {
      const path = join(clientRoot, STILLS_DIR, still.file);
      expect(existsSync(path), `${still.file} is missing: ${RECAPTURE}`).toBe(
        true,
      );
      const bytes = readFileSync(path);
      const recorded = manifest.files[still.file];
      expect(recorded, `${still.file} is not in ${MANIFEST}`).toBeDefined();
      expect(sha256(bytes), RECAPTURE).toBe(recorded?.sha256);
      expect(webpSize(bytes)).toEqual(STILL_SIZE);
      expect(bytes.length).toBeLessThanOrEqual(MAX_STILL_BYTES);
    },
  );

  test("are current with the renderer, the look and the harness that draw them", () => {
    expect(
      manifest.sourceHash,
      `a source of the Scene's stills changed: ${RECAPTURE}`,
    ).toBe(sourceHash());
  });

  test.each(THEMES)(
    "the capture recorded the %s still's and every tier's luminance",
    (theme) => {
      const measured = manifest.luminance[theme];
      expect(Object.keys(measured).sort()).toEqual([
        "desktop",
        "phone",
        "still",
      ]);
      for (const range of Object.values(measured)) {
        expect(range.min).toBeGreaterThanOrEqual(0);
        expect(range.max).toBeLessThanOrEqual(1);
        expect(range.min).toBeLessThan(range.max);
      }
    },
  );

  test.each(THEMES)(
    "every text colour keeps AA on each opaque fill the Scene screens set it on, %s",
    (theme) => {
      for (const fill of ["--color-surface", "--color-surface-2", "--color-bg"])
        expect(SCENE_SURFACES.some((s) => s.fill === fill)).toBe(true);
      for (const { fill, text } of SCENE_SURFACES) {
        const back = resolveColor(tokens[theme], fill);
        for (const name of text)
          expect(
            contrast(resolveColor(tokens[theme], name), back),
            `${theme} ${name} on ${fill}`,
          ).toBeGreaterThanOrEqual(AA_TEXT);
      }
    },
  );
});
