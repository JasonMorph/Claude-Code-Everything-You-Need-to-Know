// The built-in terminal's socket, stood in for in specs that are not about
// it: it answers as the app does (terminal-socket.ts), with the opening note,
// and then shows nothing. A page under a stand-in secret (practice-copy.ts's
// authorize, live.ts) would otherwise have its socket refused, and Chromium
// logs every refusal as an error. terminal.spec.ts meets the real one.
import type { BrowserContext } from "@playwright/test";

export async function fakeTerminals(context: BrowserContext): Promise<void> {
  await context.routeWebSocket(/\/api\/terminal(\?|$)/, (ws) => {
    ws.send(JSON.stringify({ type: "opened", lesson: null }));
  });
}
