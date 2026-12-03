// The Local app asks nothing of any machine but its own server (L8): one
// play on the real engine, host and server, through Welcome with the Scene
// and its 3D Pip, How it works, b-1's overview, a step with the built-in
// terminal on the real socket, the Preview tab, Settings and the Learning
// journey. Every request and socket of the page, its frames and workers
// included, goes to the app's own 127.0.0.1 origin. The browser also
// resolves no other host (playwright.config.ts), so this records what the
// app tries, not only what could succeed.
import { heading } from "./play.ts";
import { expect, practiceCopy, test } from "./practice-copy.ts";
import { startFirstLesson } from "./first-run.ts";

test.setTimeout(120_000);
test.use({ viewport: { width: 1280, height: 800 } });

test("a whole play asks no address but the app's own", async ({
  page,
  context,
}) => {
  const copy = practiceCopy();
  try {
    await copy.start();
    const asked: string[] = [];
    context.on("request", (request) => asked.push(request.url()));
    page.on("websocket", (socket) => asked.push(socket.url()));
    // The real socket, not practice-copy.ts's stand-in.
    await page.routeWebSocket(/\/api\/terminal(\?|$)/, (ws) => {
      ws.connectToServer();
    });

    await page.goto(await copy.freshLink());
    await expect(heading(page)).toHaveText("Learn Claude Code by using it.");
    // The Scene drew, with its 3D Pip.
    await expect(
      page.locator("[data-scene-canvas] canvas[data-scene-pip-mode]"),
    ).toBeAttached({ timeout: 30_000 });

    await startFirstLesson(page);
    await expect(heading(page)).toHaveText("Install, sign in and look around");
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await expect(page.locator("[data-terminal='1'] .xterm-rows")).toBeVisible();
    await page.getByRole("tab", { name: "Preview" }).click();
    await expect(page.locator("[data-preview-panel]")).toBeVisible();

    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const settings = page.getByRole("dialog", { name: "Settings" });
    await expect(settings).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(settings).toBeHidden();

    await page.getByRole("link", { name: "Journey" }).click();
    await expect(page).toHaveURL(/#\/journey$/);
    await expect(
      page.locator("[data-scene-canvas] canvas[data-scene-pip-mode]"),
    ).toBeAttached();

    // The play asked for the Scene's own files, from the app.
    expect(asked).toContainEqual(
      expect.stringMatching(/\/assets\/scene-[\w-]+\.js$/),
    );
    expect(asked).toContainEqual(
      expect.stringMatching(/\/assets\/pip-[\w-]+\.glb$/),
    );
    const own = new URL(copy.url);
    const elsewhere = asked.filter((url) => {
      const at = new URL(url);
      return !(
        (at.protocol === "http:" || at.protocol === "ws:") &&
        at.host === own.host
      );
    });
    expect(elsewhere).toEqual([]);
  } finally {
    await copy.dispose();
  }
});
