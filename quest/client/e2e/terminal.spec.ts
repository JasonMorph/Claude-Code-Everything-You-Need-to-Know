// The built-in terminal (live Local, L7): a real shell of the Learner's own
// in the copy's project/, beside the step, through the app's socket. It
// survives a reload, and a page on another port cannot open one.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { heading, saveAt } from "./play.ts";
import {
  expect,
  practiceCopy,
  test,
  type PracticeCopy,
} from "./practice-copy.ts";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let copy: PracticeCopy;
const csp: string[] = [];

test.beforeAll(async () => {
  copy = practiceCopy();
  copy.write(".practice/learn.json", saveAt("b-1", "Y3", 0));
  await copy.start();
});
test.afterAll(async () => {
  await copy.dispose();
});

// The real socket, not practice-copy.ts's stand-in: a page route wins over
// the context's.
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/\/api\/terminal(\?|$)/, (ws) => {
    ws.connectToServer();
  });
});

const rows = (page: Page) => page.locator("[data-terminal='1'] .xterm-rows");

async function openStep(page: Page) {
  page.on("console", (m) => {
    if (/Content.Security.Policy/i.test(m.text())) csp.push(m.text());
  });
  // A link of its own: the socket takes the page's own secret.
  await page.goto(await copy.freshLink());
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(heading(page)).toBeVisible();
  await expect(page.locator("[data-terminal-pane]")).toBeVisible();
  await expect(rows(page)).toBeVisible();
}

async function type(page: Page, line: string) {
  await page.locator("[data-terminal='1']").click();
  await page.keyboard.type(line);
  await page.keyboard.press("Enter");
}

test("a real shell answers beside the step, in the copy's project/, at the pane's size", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openStep(page);
  await type(page, 'echo "quest-$((6*7)) $(pwd) $(stty size)"');
  await expect(rows(page)).toContainText(`quest-42 ${copy.dir}/project`);
  const size = /quest-42 \S+ (\d+) (\d+)/.exec(
    (await rows(page).textContent()) ?? "",
  );
  expect(Number(size?.[1])).toBeGreaterThan(10);
  expect(Number(size?.[2])).toBeGreaterThan(40);
  expect(csp).toEqual([]);
});

test("F6 moves between the step and the terminal, which keeps Tab for the shell", async ({
  page,
}) => {
  await openStep(page);
  await page.locator("[data-terminal='1']").click();
  const textarea = page.locator("[data-terminal='1'] textarea");
  await expect(textarea).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(textarea).toBeFocused();
  await page.keyboard.press("F6");
  await expect(heading(page)).toBeFocused();
  await page.keyboard.press("F6");
  await expect(textarea).toBeFocused();
});

test("a reload finds the same shell, with what it showed", async ({ page }) => {
  await openStep(page);
  await type(page, "export QUEST_MARK=kept");
  await page.reload();
  await expect(rows(page)).toBeVisible();
  await type(page, 'echo "mark=$QUEST_MARK"');
  await expect(rows(page)).toContainText("mark=kept");
  await expect(rows(page)).toContainText("export QUEST_MARK=kept");
});

/** Every file under `dir` whose bytes contain `text`. */
function filesWith(dir: string, text: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((name) => join(dir, name))
    .filter((path) => {
      const stat = statSync(path, { throwIfNoEntry: false });
      return stat?.isFile() === true && readFileSync(path).includes(text);
    });
}

test("what is typed goes to the shell only: the app writes none of it out or to the copy", async ({
  page,
}) => {
  await openStep(page);
  const canary = `quest-canary-${String(Date.now())}`;
  // A no-op the shell runs: the canary is only ever typed and shown.
  await type(page, `: ${canary}; echo done-$((40+2))`);
  await expect(rows(page)).toContainText("done-42");
  expect(copy.output()).not.toContain(canary);
  expect(filesWith(copy.dir, canary)).toEqual([]);
});

test("a page on another port cannot open a terminal", async ({ browser }) => {
  const attacker: Server = createServer((_q, r) => {
    r.writeHead(200, { "Content-Type": "text/html" });
    r.end("<!doctype html><title>Another site</title>");
  });
  await new Promise<void>((done) => attacker.listen(0, "127.0.0.1", done));
  try {
    const other = await browser.newContext();
    const page = await other.newPage();
    await page.goto(
      `http://127.0.0.1:${String((attacker.address() as AddressInfo).port)}`,
    );
    const opened = await page.evaluate(
      (url) =>
        new Promise<boolean>((done) => {
          const ws = new WebSocket(url, ["quest-term.v1", "guess"]);
          ws.onopen = () => {
            done(true);
          };
          ws.onerror = () => {
            done(false);
          };
        }),
      `ws://127.0.0.1:${String(copy.port)}/api/terminal?id=3`,
    );
    expect(opened).toBe(false);
    await other.close();
  } finally {
    await new Promise((done) => attacker.close(done));
  }
});

test("where no shell can start, the pane offers the lesson's folder instead", async ({
  page,
}) => {
  // The app's own answer when the bridge cannot start (terminal-socket.ts).
  await page.routeWebSocket(/\/api\/terminal/, (ws) => {
    ws.send(JSON.stringify({ type: "opened", lesson: null }));
    ws.send(JSON.stringify({ type: "unavailable" }));
    void ws.close();
  });
  await page.goto(await copy.freshLink());
  await page.getByRole("button", { name: "Continue" }).click();
  const fallback = page.locator("[data-terminal-fallback=unavailable]");
  await expect(fallback).toContainText("python3");
  await expect(fallback.locator("code")).toHaveText(`cd ${copy.dir}/project`);
  await expect(fallback.getByRole("button", { name: "Copy" })).toBeVisible();
});
