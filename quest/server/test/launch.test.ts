import type { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { afterEach, describe, expect, test } from "vitest";
import {
  codespaceHost,
  codespaceUrl,
  openBrowser,
  stopLine,
} from "../src/launch.ts";
import { FRESH_HINT } from "../src/start.ts";
import { startWith, stopAll, type Kit } from "./start-kit.ts";

const kits: Kit[] = [];
afterEach(() => {
  for (const kit of kits.splice(0)) stopAll(kit);
});
async function launch(...args: Parameters<typeof startWith>) {
  const kit = await startWith(...args);
  kits.push(kit);
  return kit;
}
const portOf = (kit: Kit) => kit.started?.port ?? -1;
// An address with a launch code (session.ts): 16 random bytes, base64url.
const dots = (address: string) => address.replaceAll(".", "\\.");
const coded = (address: string) =>
  new RegExp(`^${dots(address)}/#k-[\\w-]{22}$`);
const announced = (address: string) =>
  new RegExp(
    `^Claude Code Quest is running at ${dots(address)}/#k-[\\w-]{22}\\n$`,
  );

describe("the address", () => {
  test("in a codespace is the forwarded https address alone, and nothing opens", async () => {
    const kit = await launch({
      isTTY: true,
      env: {
        CODESPACE_NAME: "fuzzy-robot-123",
        GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: "app.github.dev",
      },
    });
    expect(kit.stdout).toEqual([
      expect.stringMatching(
        announced(
          `https://fuzzy-robot-123-${String(portOf(kit))}.app.github.dev`,
        ),
      ),
      FRESH_HINT,
    ]);
    expect(kit.opened).toEqual([]);
  });

  test("with only CODESPACE_NAME set is the local one, and nothing opens", async () => {
    const kit = await launch({ env: { CODESPACE_NAME: "fuzzy-robot-123" } });
    expect(kit.stdout).toEqual([
      expect.stringMatching(
        announced(`http://127.0.0.1:${String(portOf(kit))}`),
      ),
      FRESH_HINT,
    ]);
    expect(kit.opened).toEqual([]);
  });

  test("outside a codespace, in a terminal, opens the browser once at it", async () => {
    const kit = await launch({ isTTY: true });
    expect(kit.opened).toEqual([
      expect.stringMatching(coded(`http://127.0.0.1:${String(portOf(kit))}`)),
    ]);
    expect(kit.stdout[0]).toContain(kit.opened[0]);
  });

  test("Enter in the terminal prints and opens a fresh link, with a code of its own", async () => {
    const input = new EventEmitter();
    const kit = await launch({ isTTY: true, input });
    input.emit("data", "x");
    expect(kit.stdout).toHaveLength(2);
    input.emit("data", "\n");
    const address = `http://127.0.0.1:${String(portOf(kit))}`;
    expect(kit.stdout).toHaveLength(3);
    expect(kit.stdout[2]).toMatch(
      new RegExp(`^A fresh link: ${dots(address)}/#k-[\\w-]{22}\\n$`),
    );
    expect(kit.opened).toHaveLength(2);
    expect(kit.opened[1]).not.toBe(kit.opened[0]);
    expect(kit.stdout[2]).toContain(kit.opened[1]);
  });

  test("without a terminal opens nothing", async () => {
    const kit = await launch({ isTTY: false });
    expect(kit.opened).toEqual([]);
    expect(kit.stdout).toHaveLength(2);
  });

  test("codespaceHost is the name the forwarder sends, or null outside a codespace", () => {
    const env = {
      CODESPACE_NAME: "fuzzy-robot-123",
      GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: "app.github.dev",
    };
    expect(codespaceHost(env, 4747)).toBe(
      "fuzzy-robot-123-4747.app.github.dev",
    );
    expect(codespaceUrl(env, 4747)).toBe(
      `https://${codespaceHost(env, 4747) ?? ""}`,
    );
    expect(codespaceHost({ CODESPACE_NAME: "n" }, 4747)).toBeNull();
    expect(
      codespaceHost({ GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: "d" }, 1),
    ).toBeNull();
  });

  test("codespaceUrl needs both variables", () => {
    expect(
      codespaceUrl({ GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: "d" }, 1),
    ).toBeNull();
    expect(
      codespaceUrl(
        { CODESPACE_NAME: "", GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: "d" },
        1,
      ),
    ).toBeNull();
    expect(
      codespaceUrl(
        { CODESPACE_NAME: "c", GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: "d" },
        4748,
      ),
    ).toBe("https://c-4748.d");
  });
});

describe("the opener", () => {
  function spy(fail = false) {
    const runs: {
      command: string;
      args: readonly string[];
      options: object;
      unref: boolean;
    }[] = [];
    const fake = ((
      command: string,
      args: readonly string[],
      options: object,
    ) => {
      if (fail) throw new Error("spawn ENOENT");
      const run = { command, args, options, unref: false };
      runs.push(run);
      return {
        on: () => undefined,
        unref: () => {
          run.unref = true;
        },
      };
    }) as unknown as typeof spawn;
    return { runs, fake };
  }

  test.each([
    ["darwin", "open", ["http://127.0.0.1:4747"]],
    ["linux", "xdg-open", ["http://127.0.0.1:4747"]],
    ["freebsd", "xdg-open", ["http://127.0.0.1:4747"]],
    ["win32", "cmd", ["/c", "start", '""', "http://127.0.0.1:4747"]],
  ])("on %s runs %s, detached and unreferenced", (platform, command, args) => {
    const { runs, fake } = spy();
    openBrowser("http://127.0.0.1:4747", platform, fake);
    expect(runs).toEqual([
      {
        command,
        args,
        options: {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
          // cmd gets `/c start "" <url>` as written, not Node's quoting.
          ...(platform === "win32" ? { windowsVerbatimArguments: true } : {}),
        },
        unref: true,
      },
    ]);
  });

  test("a failed opener is swallowed", () => {
    const { fake } = spy(true);
    expect(() => {
      openBrowser("http://127.0.0.1:4747", "linux", fake);
    }).not.toThrow();
  });
});

test("the stop line names the copy, in plain text", () => {
  expect(stopLine({ copy: "/home/l/practice" })).toBe(
    "Claude Code Quest stopped. To start it again, run npm run learn in /home/l/practice.",
  );
});

test("the stop line says when the built-in terminals closed with the app", () => {
  expect(stopLine({ copy: "/c", terminals: 1 })).toBe(
    "Claude Code Quest stopped. Its terminal closed with it. To start it again, run npm run learn in /c.",
  );
  expect(stopLine({ copy: "/c", terminals: 2 })).toContain(
    "Its terminals closed with it.",
  );
});

test("with the Lesson's Work folder elsewhere, the stop line still names the Practice copy (rehoming row 685)", () => {
  const line = stopLine({
    copy: "/home/l/practice",
    work: "/home/l/own-repo",
  });
  expect(line).toBe(
    "Claude Code Quest stopped. To start it again, run npm run learn in /home/l/practice.",
  );
  expect(line).not.toContain("own-repo");
});
