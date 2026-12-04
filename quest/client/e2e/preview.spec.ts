// The Preview tab (live Local, L9) on the real server: the laid Lesson's
// project/ pages, served under the capability path GET /api/preview gives
// and drawn in a sandboxed frame. The template's project/ has no website/,
// so the spec writes a small one, with a stylesheet, a link, a module that
// imports from ../lib/ and fetches ../data.json, and two .env files the
// Preview must never serve. A framed page, or a preview URL opened on its
// own, runs in an opaque origin: it reads none of the app's storage and
// reaches none of its API.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Frame, Page } from "@playwright/test";
import { heading, playTo, saveAt } from "./play.ts";
import {
  expect,
  practiceCopy,
  test,
  type PracticeCopy,
} from "./practice-copy.ts";

test.describe.configure({ mode: "serial" });
test.setTimeout(60_000);

let copy: PracticeCopy;

/** A step the spec turns into a Preview step in the copy's course (Y2). */
const PREVIEW_STEP = "Read the cited lines";
const ENV = "QUEST_E2E_ENV=never-served";
const RED = "rgb(178, 34, 34)";

const html = (title: string, body: string) =>
  `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>${title}</title>\n<link rel="stylesheet" href="style.css">\n</head>\n<body>\n${body}\n</body>\n</html>\n`;

const HOME = html(
  "Bakery",
  '<h1>Fresh bread daily</h1>\n<p><a href="menu.html">Menu</a></p>',
);

// The menu's module script imports a sibling folder's module and fetches a
// file above website/, both relative, as the course's pages do.
const MENU = html(
  "Menu",
  `<h1>Menu</h1>
<p id="special">waiting</p>
<p id="bread">waiting</p>
<script type="module">
import { special } from "../lib/x.js";
document.getElementById("special").textContent = special;
const response = await fetch("../data.json");
const data = await response.json();
document.getElementById("bread").textContent = data.bread;
</script>`,
);

/**
 * The copy's compiled course with b-1's step Y2 read in the Preview: the
 * repository's course has no Preview step yet, and the app reads the course
 * from the copy's learn/course.json.
 */
function previewStepInCourse(dir: string) {
  const file = join(dir, "learn/course.json");
  const course = JSON.parse(readFileSync(file, "utf8")) as {
    lessons: {
      id: string;
      content: {
        steps: { id: string; where: string; beats: { where: string }[] }[];
      };
    }[];
  };
  const step = course.lessons
    .find((l) => l.id === "b-1")
    ?.content.steps.find((s) => s.id === "Y2");
  if (step?.beats[0] === undefined) throw new Error("b-1 has no step Y2");
  step.where = "preview";
  step.beats[0].where = "preview";
  writeFileSync(file, JSON.stringify(course));
}

test.beforeAll(async () => {
  copy = practiceCopy();
  previewStepInCourse(copy.dir);
  copy.write("project/website/index.html", HOME);
  copy.write("project/website/menu.html", MENU);
  copy.write("project/website/style.css", `h1 { color: ${RED}; }\n`);
  copy.write(
    "project/lib/x.js",
    'export const special = "Rye from the module";\n',
  );
  copy.write("project/data.json", '{ "bread": "Sourdough from the data" }\n');
  copy.write("project/.env", `${ENV}\n`);
  copy.write("project/website/.env", `${ENV}\n`);
  // Step Y1 works in Claude Code; Y2, after it, is the Preview step.
  copy.write(".practice/learn.json", saveAt("b-1", "Y1", 0));
  await copy.start();
});
test.afterAll(async () => {
  await copy.dispose();
});

/** The Preview's base path, as the page gets it: through the bearer route. */
async function previewBase(): Promise<string> {
  const response = await fetch(`${copy.url}/api/preview`, {
    headers: { Authorization: `Bearer ${copy.secret}` },
  });
  expect(response.status).toBe(200);
  const { base } = (await response.json()) as { base: string };
  expect(base).toMatch(/^\/preview\/[\w-]{43}\/$/);
  return base;
}

/**
 * The app page's own Content Security Policy violations, as its document
 * hears them. Not the console: Chromium logs the framed page's violations
 * (its blocked fetch below) there too, with no address to tell them apart.
 */
const appCspViolations = (page: Page) =>
  page.evaluate(
    () => (window as { __cspSeen?: string[] }).__cspSeen ?? ["no listener"],
  );

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  // Every document's own listener: the app page's is read from its window.
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as { __cspSeen?: string[] }).__cspSeen = seen;
    document.addEventListener("securitypolicyviolation", (event) => {
      seen.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
});

const previewTab = (page: Page) => page.getByRole("tab", { name: "Preview" });
const address = (page: Page) => page.locator("[data-preview-address]");
const framed = (page: Page) => page.frameLocator("[data-preview-frame]");

/** Welcome back, then the saved step. */
async function openStep(page: Page) {
  await page.goto(copy.url);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(heading(page)).toBeVisible();
}

/** The step, with the Preview tab picked and its home page drawn. */
async function openPreview(page: Page) {
  await openStep(page);
  await previewTab(page).click();
  await expect(previewTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(framed(page).getByRole("heading", { level: 1 })).not.toHaveText(
    "",
  );
}

/** The frame's document, for scripts run inside it. */
async function frameOf(page: Page): Promise<Frame> {
  const frame = await (
    await page.locator("[data-preview-frame]").elementHandle()
  ).contentFrame();
  if (!frame) throw new Error("No Preview frame");
  return frame;
}

test("a project page renders in the frame with its stylesheet, and a link it follows moves the address", async ({
  page,
}) => {
  await openPreview(page);
  const title = framed(page).getByRole("heading", {
    name: "Fresh bread daily",
  });
  await expect(title).toHaveCSS("color", RED);
  await expect(address(page)).toHaveValue("/website/");

  await framed(page).getByRole("link", { name: "Menu" }).click();
  await expect(address(page)).toHaveValue("/website/menu.html");
  await expect(page.locator("[data-preview-frame]")).toHaveAttribute(
    "title",
    "Preview of /website/menu.html",
  );
  // The module import and the relative fetch both work from the opaque origin.
  await expect(framed(page).locator("#special")).toHaveText(
    "Rye from the module",
  );
  await expect(framed(page).locator("#bread")).toHaveText(
    "Sourdough from the data",
  );
  expect(await appCspViolations(page)).toEqual([]);
});

test("the framed page runs in an opaque origin: no storage, and no way to the app's API", async ({
  page,
}) => {
  await openPreview(page);
  // Opaque twice over: the frame's own sandbox, and the page's CSP sandbox
  // (the top-level open below has only the second).
  const frame = page.locator("[data-preview-frame]");
  await expect(frame).toHaveAttribute("sandbox", "allow-scripts allow-forms");
  await expect(frame).toHaveAttribute("referrerpolicy", "no-referrer");
  const inside = await (
    await frameOf(page)
  ).evaluate(async () => {
    let storage = "read";
    try {
      localStorage.getItem("quest.session");
    } catch (error) {
      storage = error instanceof DOMException ? error.name : String(error);
    }
    let api = "read";
    try {
      await fetch("/api/session");
    } catch (error) {
      api = error instanceof TypeError ? "TypeError" : String(error);
    }
    return { origin: self.origin, storage, api };
  });
  expect(inside).toEqual({
    origin: "null",
    storage: "SecurityError",
    api: "TypeError",
  });
  // The fetch broke the frame's own policy, not the app page's.
  expect(await appCspViolations(page)).toEqual([]);
});

test("Reload shows a change made on disk", async ({ page }) => {
  await openPreview(page);
  const title = framed(page).getByRole("heading", { level: 1 });
  await expect(title).toHaveText("Fresh bread daily");
  copy.write(
    "project/website/index.html",
    HOME.replace("Fresh bread daily", "Rye on Saturdays"),
  );
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(title).toHaveText("Rye on Saturdays");
  await expect(address(page)).toHaveValue("/website/");
  copy.write("project/website/index.html", HOME);
});

test("the Phone width draws the page 390 pixels wide, scaled to fit the pane", async ({
  page,
}) => {
  await openPreview(page);
  const frame = page.locator("[data-preview-frame]");
  const room = page.locator("[data-preview-room]");
  const panel = page.locator("[data-preview-panel]");
  // Desktop, the default, is wider than the pane: drawn at 1280, scaled down.
  await expect(frame).toHaveAttribute("data-width", "1280");
  const desktop = await room.boundingBox();
  const pane = await panel.boundingBox();
  expect(desktop?.width).toBeLessThan(1280);
  expect(desktop?.width).toBeLessThanOrEqual(pane?.width ?? 0);

  const phone = page.getByRole("button", { name: "Phone, 390 pixels" });
  await phone.click();
  await expect(phone).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Desktop, 1280 pixels" }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(frame).toHaveAttribute("data-width", "390");
  await expect(
    framed(page).getByRole("heading", { name: "Fresh bread daily" }),
  ).toBeVisible();
  expect(await (await frameOf(page)).evaluate(() => innerWidth)).toBe(390);
  const narrow = await room.boundingBox();
  expect(narrow?.width).toBeLessThanOrEqual(390);
  expect(narrow?.width).toBeLessThanOrEqual(pane?.width ?? 0);
  expect(await appCspViolations(page)).toEqual([]);
});

test("the project's .env files are a 404, by URL and from the address field", async ({
  page,
}) => {
  const base = await previewBase();
  const home = await fetch(`${copy.url}${base}website/`);
  expect(home.status).toBe(200);
  for (const path of [".env", "website/.env"]) {
    const response = await fetch(`${copy.url}${base}${path}`);
    expect(response.status, path).toBe(404);
    expect(await response.text(), path).not.toContain(ENV);
  }

  await openPreview(page);
  await address(page).fill("/website/.env");
  await address(page).press("Enter");
  await expect(
    framed(page).getByRole("heading", { name: "Not found" }),
  ).toBeVisible();
  await expect(framed(page).locator("body")).not.toContainText(ENV);
});

test("a preview URL opened on its own cannot read the app's secret", async ({
  page,
  context,
}) => {
  // A secret of the page's own, claimed from a fresh link and kept.
  await page.goto(await copy.freshLink());
  await expect(page.getByRole("button", { name: /^Continue/ })).toBeVisible();
  const secret = await page.evaluate(() =>
    localStorage.getItem("quest.session"),
  );
  expect(secret).not.toBeNull();

  const opened = await context.newPage();
  await opened.goto(`${copy.url}${await previewBase()}website/`);
  await expect(
    opened.getByRole("heading", { name: "Fresh bread daily" }),
  ).toBeVisible();
  const read = await opened.evaluate(() => {
    try {
      return {
        origin: self.origin,
        secret: localStorage.getItem("quest.session"),
      };
    } catch (error) {
      return {
        origin: self.origin,
        secret: error instanceof DOMException ? error.name : String(error),
      };
    }
  });
  expect(read).toEqual({ origin: "null", secret: "SecurityError" });
  await opened.close();
});

test("the Preview shows itself only on a step that asks for it, and F6 reaches its address", async ({
  page,
}) => {
  await openStep(page);
  // Step Y1 works in Claude Code: Terminal 1 is in front.
  await expect(page.getByRole("tab", { name: "Terminal 1" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(previewTab(page)).toHaveAttribute("aria-selected", "false");
  await expect(page.locator("[data-preview-panel]")).toBeHidden();

  await playTo(page, PREVIEW_STEP);
  await expect(previewTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-preview-panel]")).toBeVisible();
  await expect(
    framed(page).getByRole("heading", { name: "Fresh bread daily" }),
  ).toBeVisible();

  // F6 goes from the step to the shown tab's first stop, and back.
  await heading(page).focus();
  await page.keyboard.press("F6");
  await expect(address(page)).toBeFocused();
  await page.keyboard.press("F6");
  await expect(heading(page)).toBeFocused();
  await page.keyboard.press("F6");
  await expect(address(page)).toBeFocused();
  expect(await appCspViolations(page)).toEqual([]);
});
