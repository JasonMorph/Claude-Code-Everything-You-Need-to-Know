// A first run from Welcome to the first Lesson (L7b): See how it works,
// Skip to How it works' last scene, then Start the first lesson.
import { expect, type Page } from "@playwright/test";

/**
 * Start the first lesson asks for the step screen's tour (lib/tour.ts). A
 * spec about something else takes the ask back, as Skip tour would, unless
 * it asks to see the tour.
 */
export async function startFirstLesson(
  page: Page,
  { tour = false }: { tour?: boolean } = {},
): Promise<void> {
  await page.getByRole("link", { name: "See how it works" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Start the first lesson" }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("quest.tour")))
    .toBe("asked");
  if (!tour)
    await page.evaluate(() => {
      localStorage.removeItem("quest.tour");
    });
}
