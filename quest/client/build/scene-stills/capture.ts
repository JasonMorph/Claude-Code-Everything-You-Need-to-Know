// node build/scene-stills/capture.ts: the Local app's Scene stills, light
// and dark, captured by Playwright's own Chromium from the client's real
// Scene renderer drawing src/local/look.ts on the harness page
// (harness/), at the desktop tier. They are WebP files in src/local/stills,
// which the app imports, so `npm run build` needs no browser. stills.json
// records each file's hash, the hash of every source that draws them
// (stills.test.ts holds it current), and the lowest and highest luminance
// of the still and of a frame each tier draws. Ported from Questerm
// feeff1a34 tools/scene-stills/capture.ts.
//
// Run it after a change to the renderer, the look or the harness. The
// harness builds into dist/scene-stills and is served on 127.0.0.1 only.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser } from "@playwright/test";
import { clientRoot as REPO } from "../plugins.ts";
import { HARNESS_PORT } from "./vite.config.ts";
import {
  MANIFEST,
  STILLS,
  STILLS_DIR,
  STILL_SIZE,
  sha256,
  sourceHash,
  type Luminance,
  type StillsManifest,
} from "./sources.ts";

const ORIGIN = `http://127.0.0.1:${String(HARNESS_PORT)}`;
const CONFIG = "build/scene-stills/vite.config.ts";
const VITE = join(REPO, "../../node_modules/vite/bin/vite.js");
/** WebP quality: the soft ground keeps its facets well under 40 KB a still. */
const QUALITY = 0.8;

async function serve(): Promise<ChildProcess> {
  execFileSync(process.execPath, [VITE, "build", "--config", CONFIG], {
    cwd: REPO,
    stdio: "inherit",
  });
  const server = spawn(
    process.execPath,
    [VITE, "preview", "--config", CONFIG],
    { cwd: REPO, stdio: "ignore" },
  );
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`${ORIGIN}/`);
      if (r.ok) return server;
    } catch {
      // Not listening yet.
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  server.kill();
  throw new Error(`the harness preview never answered on ${ORIGIN}`);
}

/** A frame the renderer drew, as a PNG of the whole viewport. */
async function frame(
  browser: Browser,
  theme: "light" | "dark",
  tier: "desktop" | "phone",
): Promise<{ png: Buffer; page: Awaited<ReturnType<Browser["newPage"]>> }> {
  const page = await browser.newPage({
    viewport: STILL_SIZE,
    deviceScaleFactor: 1,
    colorScheme: theme,
    // The harness keeps the app's policy; the capture's own scripts and data
    // images are not the page's.
    bypassCSP: true,
  });
  await page.goto(`${ORIGIN}/?theme=${theme}&tier=${tier}`);
  // Page code as text: the tools project has no DOM types.
  await page.waitForFunction("document.title !== 'Scene harness'");
  const title = await page.title();
  if (title !== "ready")
    throw new Error(`the renderer did not draw (${title}) for ${theme}`);
  return { png: await page.screenshot({ type: "png" }), page };
}

/** The PNG's lowest and highest WCAG relative luminance, and the PNG as WebP, by Chrome's own decoder and encoder. */
async function measure(
  page: Awaited<ReturnType<Browser["newPage"]>>,
  png: Buffer,
): Promise<{ luminance: Luminance; webp: Buffer }> {
  const out = await page.evaluate<{ min: number; max: number; webp: string }>(
    `(async () => {
      const img = new Image();
      img.src = "data:image/png;base64,${png.toString("base64")}";
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const lin = (c) => {
        const s = c / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      let min = 1;
      let max = 0;
      for (let i = 0; i < data.length; i += 4) {
        const l = 0.2126 * lin(data[i]) + 0.7152 * lin(data[i + 1]) + 0.0722 * lin(data[i + 2]);
        if (l < min) min = l;
        if (l > max) max = l;
      }
      const blob = await new Promise((r) => canvas.toBlob(r, "image/webp", ${String(QUALITY)}));
      if (!blob) throw new Error("Chrome could not encode WebP");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = "";
      for (const b of bytes) s += String.fromCharCode(b);
      return { min, max, webp: btoa(s) };
    })()`,
  );
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  return {
    luminance: { min: round(out.min), max: round(out.max) },
    webp: Buffer.from(out.webp, "base64"),
  };
}

async function capture(): Promise<void> {
  const server = await serve();
  // Playwright's own Chromium, as the e2e runs use; WebGL2 there may be
  // SwiftShader, which draws the same baked room.
  const browser = await chromium.launch();
  try {
    const files: StillsManifest["files"] = {};
    const luminance = {} as StillsManifest["luminance"];
    for (const still of STILLS) {
      const desktop = await frame(browser, still.theme, "desktop");
      const measured = await measure(desktop.page, desktop.png);
      writeFileSync(join(REPO, STILLS_DIR, still.file), measured.webp);
      files[still.file] = {
        bytes: measured.webp.length,
        sha256: sha256(measured.webp),
      };
      // The still as the app shows it: decoded from the WebP written.
      const shown = await measure(
        desktop.page,
        await desktop.page.screenshot({ type: "png" }),
      );
      await desktop.page.setContent(
        `<style>html,body{margin:0}</style><img src="data:image/webp;base64,${measured.webp.toString("base64")}" style="display:block">`,
      );
      await desktop.page.waitForFunction(
        "document.images[0] && document.images[0].complete",
      );
      const decoded = await measure(
        desktop.page,
        await desktop.page.screenshot({ type: "png" }),
      );
      await desktop.page.close();
      const phone = await frame(browser, still.theme, "phone");
      const phoneMeasured = await measure(phone.page, phone.png);
      await phone.page.close();
      luminance[still.theme] = {
        still: decoded.luminance,
        desktop: shown.luminance,
        phone: phoneMeasured.luminance,
      };
    }
    const manifest: StillsManifest = {
      format: 1,
      sourceHash: sourceHash(),
      width: STILL_SIZE.width,
      height: STILL_SIZE.height,
      files,
      luminance,
    };
    writeFileSync(
      join(REPO, MANIFEST),
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
    for (const [file, f] of Object.entries(files))
      console.log(`scene-stills: ${file} ${String(f.bytes)} bytes`);
    console.log(`scene-stills: luminance ${JSON.stringify(luminance)}`);
  } finally {
    await browser.close();
    server.kill();
  }
}

await capture();
