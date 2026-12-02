// A first run from Welcome to the first Lesson (L7b): See how it works,
// Skip to How it works' last scene, then Start the first lesson.
import type { Page } from "@playwright/test";

export async function startFirstLesson(page: Page): Promise<void> {
  await page.getByRole("link", { name: "See how it works" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Start the first lesson" }).click();
}
