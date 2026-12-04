// The step screen's tour (L7b) in the built app on a real Practice copy: a
// first run's Start the first lesson asks for it, the first step shows it,
// and Settings' Show me around shows it again.
import type { Page } from "@playwright/test";
import { expectNoSeriousViolations } from "./a11y.ts";
import { startFirstLesson } from "./first-run.ts";
import { heading } from "./play.ts";
import {
  expect,
  practiceCopy,
  test as base,
  type PracticeCopy,
} from "./practice-copy.ts";

const test = base.extend<{ copy: PracticeCopy }>({
  copy: [
    // eslint-disable-next-line no-empty-pattern -- Playwright reads the fixtures from the first argument's pattern.
    async ({}, provide) => {
      const copy = practiceCopy();
      try {
        await copy.start();
        await provide(copy);
      } finally {
        await copy.dispose();
      }
    },
    { timeout: 60_000 },
  ],
});

const card = (page: Page) => page.locator("[data-tour-card]");
const light = (page: Page) => page.locator("[data-tour-light]");

async function firstStep(page: Page, copy: PracticeCopy) {
  await page.goto(copy.url);
  await startFirstLesson(page, { tour: true });
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(card(page)).toBeVisible();
}

/** The light's box, and the box of the part it falls on. */
async function lit(page: Page, target: string) {
  return page.evaluate((selector) => {
    const box = (el: Element | null) => {
      const r = el?.getBoundingClientRect();
      return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
    };
    return {
      light: box(document.querySelector("[data-tour-light]")),
      part: box(document.querySelector(selector)),
    };
  }, target);
}

test("a first run's first step shows the tour's four stops, each lit, and Done ends it for good", async ({
  page,
  copy,
}, testInfo) => {
  await firstStep(page, copy);
  const stops = [
    ["The step", "[data-step-card]"],
    ["Insert", "[data-step-card] [data-insert]"],
    ["Your terminal", "[data-practice-pane]"],
    ["Go on", "[data-action-bar]"],
  ] as const;
  for (const [i, [title, part]] of stops.entries()) {
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog).toBeVisible();
    await expect(card(page).locator("[data-tour-count]")).toHaveText(
      `${String(i + 1)} of 4`,
    );
    // The light settles on its part (its move is a transition): its
    // centre is on the part, whatever the window or a scrolling box cuts.
    await expect
      .poll(async () => {
        const { light: l, part: p } = await lit(page, part);
        if (!l || !p) return `${title}: no light or part`;
        const x = l.x + l.w / 2;
        const y = l.y + l.h / 2;
        return x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h
          ? "on its part"
          : `${title}: light ${JSON.stringify(l)}, part ${JSON.stringify(p)}`;
      })
      .toBe("on its part");
    // The page behind is inert: a click there does nothing.
    expect(await page.locator("#root").getAttribute("inert")).toBe("");
    if (i === 0) await expectNoSeriousViolations(page, testInfo, "tour");
    await dialog
      .getByRole("button", { name: i === 3 ? "Done" : "Next" })
      .click();
  }
  await expect(card(page)).toHaveCount(0);
  await expect(heading(page)).toBeFocused();
  expect(await page.locator("#root").getAttribute("inert")).toBeNull();
  await page.reload();
  await expect(heading(page)).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("Back goes to the stop before, Skip tour ends it, and Settings' Show me around shows it again, which Escape ends", async ({
  page,
  copy,
}) => {
  await firstStep(page, copy);
  await card(page).getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("dialog", { name: "Insert" })).toBeVisible();
  await card(page).getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("dialog", { name: "The step" })).toBeVisible();
  await card(page).getByRole("button", { name: "Skip tour" }).click();
  await expect(card(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Settings" }).click();
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Show me around" })
    .click();
  await expect(page.getByRole("dialog", { name: "The step" })).toBeVisible();
  // Tab stays in the card.
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () => document.activeElement?.closest("[data-tour-card]") != null,
      ),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect(heading(page)).toBeFocused();
});

test("Settings offers Show me around only on a step's screen", async ({
  page,
  copy,
}) => {
  await page.goto(copy.url);
  await startFirstLesson(page);
  await expect(heading(page)).toHaveText("Install, sign in and look around");
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(
    settings.getByRole("button", { name: "How it works" }),
  ).toBeVisible();
  await expect(
    settings.getByRole("button", { name: "Show me around" }),
  ).toHaveCount(0);
});

test("with motion reduced the light jumps from stop to stop", async ({
  page,
  copy,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await firstStep(page, copy);
  expect(
    await light(page).evaluate((el) => getComputedStyle(el).transitionProperty),
  ).toBe("none");
});
