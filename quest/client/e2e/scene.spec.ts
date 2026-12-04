// The Local app's Scene (L8, seams S11 to S13): the workshop room drawn
// behind Welcome and the Learning journey with the 3D Pip, its still where it
// should not or cannot draw (reduced motion, a lost WebGL context), none on a
// Lesson step, the screen transitions, and axe over both. Headless Chromium
// draws WebGL2 in software, so the screenshots allow a small difference.
import type { Page } from "@playwright/test";
import { expect, test } from "./live.ts";
import { SCREENS } from "./a11y-screens.ts";
import { THEMES, expectNoSeriousViolations, settle, useTheme } from "./a11y.ts";
import { pip, STEP } from "./pip-page.ts";
import { snapshotOf, watching } from "./snapshots.ts";
import { connected } from "./live.ts";
import { watch } from "./watch.ts";

test.use({ manualStream: true, viewport: { width: 1280, height: 800 } });

const SCENE_CHUNK = /\/assets\/scene-[\w-]+\.js$/;
const drawn = (page: Page) =>
  page.locator("[data-scene-canvas] canvas[data-scene-pip-mode]");
const still = (page: Page) =>
  page.locator("[data-scene] img[data-scene-still]");

function screen(name: string) {
  const row = SCREENS.find((r) => r.name === name);
  if (row === undefined) throw new Error(`no screen ${name}`);
  return row;
}

const SHOWN = ["Welcome", "Journey"] as const;
const SIZES = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
] as const;

for (const scheme of THEMES)
  for (const name of SHOWN)
    for (const size of SIZES)
      test(`${name} over the drawn Scene, ${scheme}, ${String(size.width)}x${String(size.height)}`, async ({
        page,
        context,
      }) => {
        // The baselines are macOS's: verification runs locally only, never
        // on another platform's CI (owner, 2026-12-03).
        test.skip(
          process.platform !== "darwin",
          "screenshot baselines are macOS only",
        );
        test.setTimeout(60_000);
        await page.setViewportSize(size);
        await useTheme(page, scheme, true);
        await screen(name).open(page, context);
        await expect(drawn(page)).toBeAttached({ timeout: 30_000 });
        await expect(still(page)).toHaveCount(0);
        await settle(page);
        await expect(page).toHaveScreenshot(
          `${name.toLowerCase()}-${scheme}-${String(size.width)}.png`,
          { animations: "disabled", caret: "hide", maxDiffPixelRatio: 0.02 },
        );
      });

for (const scheme of THEMES)
  test(`reduced motion shows the ${scheme} still and loads no 3D code`, async ({
    page,
    context,
  }) => {
    const seen = watch(page);
    await useTheme(page, scheme);
    await screen("Welcome").open(page, context);
    await expect(still(page)).toBeVisible();
    await expect(still(page)).toHaveAttribute(
      "src",
      new RegExp(`/assets/ground-${scheme}-[\\w-]+\\.webp$`),
    );
    await expect(page.locator("[data-scene] canvas")).toHaveCount(0);
    await screen("Journey").open(page, context);
    await expect(still(page)).toBeVisible();
    await expect(page.locator("[data-scene] canvas")).toHaveCount(0);
    expect(
      seen.requests.filter((url) => SCENE_CHUNK.test(url.pathname)).map(String),
    ).toEqual([]);
    expect(seen.problems).toEqual([]);
  });

test("a lost WebGL context leaves the still in the Scene's place", async ({
  page,
  context,
}) => {
  await useTheme(page, "light", true);
  await screen("Welcome").open(page, context);
  await expect(drawn(page)).toBeAttached({ timeout: 30_000 });
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      "[data-scene-canvas] canvas",
    );
    canvas
      ?.getContext("webgl2")
      ?.getExtension("WEBGL_lose_context")
      ?.loseContext();
  });
  await expect(still(page)).toBeVisible();
  await expect(page.locator("[data-scene] canvas")).toHaveCount(0);
});

test("a Lesson step shows no Scene, and Pip's own rig beside the step", async ({
  page,
}) => {
  await useTheme(page, "light", true);
  await page.goto(STEP);
  await connected(page, snapshotOf(watching));
  await expect(page.locator("[data-scene] canvas")).toHaveCount(0);
  await expect(still(page)).toHaveCount(0);
  await expect(pip(page)).toBeVisible();
});

for (const motion of [true, false])
  test(`a route change brings the new screen in${motion ? "" : ", in at most 120 ms with reduced motion"}, and the page keeps one main`, async ({
    page,
    context,
  }) => {
    await useTheme(page, "light", motion);
    await screen("Journey").open(page, context);
    await settle(page);
    await page.getByRole("link", { name: "Progress" }).click();
    const timing = await page.evaluate(() => {
      const screens = [
        ...document.querySelectorAll(".animate-screen-in"),
      ].filter((el) => el.closest("[data-screen-leaving-layer]") === null);
      const ends = document
        .getAnimations()
        .map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0));
      return {
        entering: screens.length,
        mains: document.querySelectorAll("main").length,
        longest: Math.max(0, ...ends.filter(Number.isFinite)),
      };
    });
    expect(timing.entering).toBe(1);
    expect(timing.mains).toBe(1);
    if (!motion) expect(timing.longest).toBeLessThanOrEqual(120);
  });

for (const scheme of THEMES)
  for (const name of SHOWN)
    test(`axe: ${name} over the drawn Scene, ${scheme}, has no serious or critical finding`, async ({
      page,
      context,
    }, testInfo) => {
      await useTheme(page, scheme, true);
      await screen(name).open(page, context);
      await expect(drawn(page)).toBeAttached({ timeout: 30_000 });
      await settle(page);
      await expectNoSeriousViolations(page, testInfo, name);
    });
