// The Preview's files (L9): the laid Lesson's project/ at /preview/<token>/,
// the token only through the secret-gated GET /api/preview, every refusal a
// 404 like a missing file, over app.request and, as sent, over a socket
// (fetch would normalise `..`). The project is a temporary folder with a
// real .env, .git, node_modules and symlinks in and out of it.
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { PreviewResponse } from "@quest/contract";
import { createApp } from "../src/app.ts";
import { SECURITY_HEADERS } from "../src/headers.ts";
import { MISSING_PAGE } from "../src/preview.ts";
import { createSession, type Session } from "../src/session.ts";
import { HOST, trusted } from "./action-kit.ts";
import { raw, request, serve } from "./raw.ts";

// What no answer may ever carry: each refused file's own bytes.
const ENV = "SECRET_FROM_DOT_ENV=1";
const OUTSIDE = "SECRET_FROM_OUTSIDE";
const INDEX = "<!doctype html><title>Home</title><p>Bakery home";
const MENU = "<!doctype html><title>Menu</title><p>Menu";

const root = mkdtempSync(join(tmpdir(), "quest-preview-"));
const project = join(root, "project");
const files: Record<string, string> = {
  "website/index.html": INDEX,
  "website/menu.html": MENU,
  "website/style.css": "body { margin: 0 }",
  "website/menu.js": "import '../lib/menu.js';",
  "website/page.mjs": "export {};",
  "website/logo.png": "png",
  "website/notes.md": "# Notes",
  "website/readme.txt": "text",
  "website/data.json": "{}",
  "website/LOUD.HTML": "<p>loud",
  "website/tool.exe": "MZ",
  "website/.env": ENV,
  "back-office/labels.html": "<p>labels",
  "lib/menu.js": "export const menu = [];",
  "menu.json": "[]",
  README: "no extension",
  ".env": ENV,
  ".env.local": ENV,
  ".mcp.json": "{}",
  ".git/config": "[core]",
  ".claude/settings.json": "{}",
  "node_modules/pkg/index.js": "module.exports = 1;",
  "website/node_modules/x.js": "1",
};
for (const [path, text] of Object.entries(files)) {
  mkdirSync(join(project, path, ".."), { recursive: true });
  writeFileSync(join(project, path), text);
}
mkdirSync(join(project, "empty"));
writeFileSync(join(root, "secret.txt"), OUTSIDE);
symlinkSync("../.env", join(project, "website/env.txt"));
symlinkSync("../back-office", join(project, "website/linked"));
symlinkSync(join(root, "secret.txt"), join(project, "website/outside.txt"));
symlinkSync(root, join(project, "up"));
// A second name for .env, and a file past the size cap (sparse, so cheap).
linkSync(join(project, ".env"), join(project, "website/hard.txt"));
writeFileSync(join(project, "website/huge.txt"), "");
truncateSync(join(project, "website/huge.txt"), 32 * 1024 * 1024 + 1);

const session: Session = createSession();
const app = createApp({
  health: () => ({ ok: true, instance: "i-1" }),
  statics: new Map(),
  root,
  session,
  env: {},
  port: () => 4800,
  log: () => undefined,
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

function secret(): string {
  const claimed = session.claim(session.issue());
  if (!("secret" in claimed)) throw new Error("refused");
  return claimed.secret;
}
let key = secret();

const get = (path: string, headers: Record<string, string> = {}) =>
  app.request(path, { headers: { Host: HOST, ...headers } });

async function preview(): Promise<PreviewResponse> {
  const response = await get("/api/preview", {
    Authorization: `Bearer ${key}`,
  });
  expect(response.status).toBe(200);
  return (await response.json()) as PreviewResponse;
}

let base = (await preview()).base;

// The exact headers, spelled out here so a change to them is a change here.
const common = {
  "access-control-allow-origin": "*",
  "cross-origin-resource-policy": "cross-origin",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
};
const policy = (at: string) => {
  const s = `http://127.0.0.1:4800${at} http://localhost:4800${at}`;
  return `sandbox allow-scripts allow-forms; default-src 'none'; script-src ${s} 'unsafe-inline'; style-src ${s} 'unsafe-inline'; img-src ${s} data:; font-src ${s} data:; media-src ${s}; connect-src ${s}; frame-src ${s}; form-action ${s}; base-uri 'none'; frame-ancestors 'self'`;
};
const MISSING = {
  ...common,
  "content-security-policy":
    "sandbox allow-scripts allow-forms; default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  "content-type": "text/html; charset=utf-8",
};

const headersOf = (response: Response) =>
  Object.fromEntries(response.headers.entries());

async function expectMissing(response: Response) {
  expect(response.status).toBe(404);
  expect(headersOf(response)).toEqual(MISSING);
  expect(await response.text()).toBe(MISSING_PAGE);
}

describe("the token", () => {
  test("comes only through the secret-gated route, as a 256-bit prefix", async () => {
    const refused = await get("/api/preview");
    expect(refused.status).toBe(401);
    expect(await refused.json()).toEqual({ error: "unauthorized" });
    const response = await get("/api/preview", {
      Authorization: `Bearer ${key}`,
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(base).toMatch(/^\/preview\/[\w-]{43}\/$/);
  });

  test("an unknown token is the same 404 as a missing file", async () => {
    const wrong = `/preview/${"A".repeat(43)}/website/index.html`;
    await expectMissing(await get(wrong));
    await expectMissing(await get("/preview/short/website/index.html"));
    await expectMissing(await get("/preview/"));
    await expectMissing(await get(`${base}website/missing.html`));
  });

  test("is made again when a second claim ends every secret", async () => {
    const before = base;
    await get(`${before}website/menu.html`, { "Sec-Fetch-Dest": "iframe" });
    expect((await preview()).page).toBe("/website/menu.html");
    const code = session.issue();
    session.claim(code);
    session.claim(code);
    expect(
      (await get("/api/preview", { Authorization: `Bearer ${key}` })).status,
    ).toBe(401);
    key = secret();
    const after = await preview();
    expect(after.base).not.toBe(before);
    expect(after.page).toBeNull();
    await expectMissing(await get(`${before}website/index.html`));
    base = after.base;
    expect((await get(`${base}website/index.html`)).status).toBe(200);
  });
});

describe("serving project/", () => {
  test("serves the website's home and its pages as on disk", async () => {
    for (const path of ["website/", "website/index.html"]) {
      const response = await get(`${base}${path}`);
      expect(response.status, path).toBe(200);
      expect(await response.text()).toBe(INDEX);
    }
    expect(await (await get(`${base}website/menu.html`)).text()).toBe(MENU);
  });

  test("the root's neighbours resolve inside the prefix", async () => {
    for (const path of [
      "lib/menu.js",
      "menu.json",
      "back-office/labels.html",
      "website/../lib/menu.js",
    ])
      expect((await get(`${base}${path}`)).status, path).toBe(200);
  });

  test.each([
    ["", "website/"],
    ["website", "website/"],
    ["back-office", "back-office/"],
    ["empty", "empty/"],
    ["website?x=1", "website/?x=1"],
  ])("%s redirects to %s, inside the prefix", async (from, to) => {
    const response = await get(`${base}${from}`);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(`${base}${to}`);
  });

  test("the bare token redirects to the website too", async () => {
    const response = await get(base.slice(0, -1));
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(`${base}website/`);
  });

  test("a folder with no index.html is a 404, never a listing", async () => {
    await expectMissing(await get(`${base}empty/`));
    await expectMissing(await get(`${base}lib/`));
  });

  test.each([
    ["website/index.html", "text/html; charset=utf-8"],
    ["website/LOUD.HTML", "text/html; charset=utf-8"],
    ["website/style.css", "text/css; charset=utf-8"],
    ["website/menu.js", "text/javascript; charset=utf-8"],
    ["website/page.mjs", "text/javascript; charset=utf-8"],
    ["website/data.json", "application/json"],
    ["website/logo.png", "image/png"],
    ["website/notes.md", "text/plain; charset=utf-8"],
    ["website/readme.txt", "text/plain; charset=utf-8"],
  ])("%s is served as %s", async (path, type) => {
    const response = await get(`${base}${path}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(type);
  });

  test("a file whose extension is not on the list is a 404", async () => {
    await expectMissing(await get(`${base}website/tool.exe`));
    await expectMissing(await get(`${base}README`));
  });

  test("a Lesson swapping project/ aside is a 404, then serves again", async () => {
    const aside = join(root, "project-aside");
    renameSync(project, aside);
    try {
      await expectMissing(await get(`${base}website/index.html`));
    } finally {
      renameSync(aside, project);
    }
    expect((await get(`${base}website/index.html`)).status).toBe(200);
  });
});

describe("refusals", () => {
  test.each([
    ".env",
    ".env.local",
    "website/.env",
    ".git/config",
    ".git/",
    ".claude/settings.json",
    ".mcp.json",
    "%2eenv",
    "website/%2e%2e/.env",
    "%2e%2e/secret.txt",
    "%252e%252e/secret.txt",
    "website%2f..%2f.env",
    "..%2fsecret.txt",
    "website%5cindex.html",
    "website/%00.html",
    "website/a:b.html",
    "website//index.html",
    "website/index.html/",
    "website/%E0%A4%A.html",
    "website/env.txt",
    "website/linked/labels.html",
    "website/linked/",
    "website/linked",
    "website/outside.txt",
    "website/hard.txt",
    "website/huge.txt",
    "up/secret.txt",
    "/etc/passwd",
    "%2fetc%2fpasswd",
    "node_modules/pkg/index.js",
    "NODE_MODULES/pkg/index.js",
    "website/node_modules/x.js",
  ])("%s is the 404", async (path) => {
    await expectMissing(await get(`${base}${path}`));
  });

  test("a path that leaves the prefix is the app's 404, never a file", async () => {
    const response = await get(`${base}../../secret.txt`);
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain(OUTSIDE);
  });

  describe("over a socket, as sent", () => {
    let server: Server;
    let port: number;
    beforeAll(async () => {
      ({ server, port } = await serve(app.fetch));
    });
    afterAll(() => {
      server.closeAllConnections();
      server.close();
    });

    test.each([
      "website/../.env",
      "website/%2e%2e/.env",
      "website/%2E%2E/.env",
      "website/.%2e/.env",
      "./.env",
      ".env",
      "website/.env",
      "%2e%2e/secret.txt",
      "%2e%2e/%2e%2e/secret.txt",
      "../secret.txt",
      "../../secret.txt",
      "website/../../../../../etc/passwd",
      "%252e%252e/secret.txt",
      "..%2fsecret.txt",
      "website/..%2f.env",
      "website/env.txt",
      "website/outside.txt",
      "website/linked/labels.html",
      "up/secret.txt",
      "node_modules/pkg/index.js",
      "website\\..\\.env",
    ])("%s is never a file", async (path) => {
      const reply = await raw(
        port,
        request("GET", `${base}${path}`, { Host: "127.0.0.1:4800" }),
      );
      expect(reply).not.toBeNull();
      expect([400, 404]).toContain(reply?.status);
      expect(reply?.body).not.toContain("SECRET_FROM");
      expect(reply?.body).not.toContain("labels");
    });

    test("a served page over the socket", async () => {
      const reply = await raw(
        port,
        request("GET", `${base}website/../website/index.html`, {
          Host: "127.0.0.1:4800",
        }),
      );
      expect(reply?.status).toBe(200);
      expect(reply?.body).toBe(INDEX);
    });
  });
});

describe("the headers", () => {
  test("a 200 carries exactly the preview headers", async () => {
    const response = await get(`${base}website/index.html`);
    expect(headersOf(response)).toEqual({
      ...common,
      "content-security-policy": policy(base),
      "content-type": "text/html; charset=utf-8",
      "content-length": String(INDEX.length),
    });
  });

  test("a 404 carries exactly the preview headers, naming no token", async () => {
    await expectMissing(await get(`${base}.env`));
  });

  test("a redirect carries exactly the preview headers", async () => {
    const response = await get(`${base}website`);
    expect(headersOf(response)).toEqual({
      ...common,
      "content-security-policy": policy(base),
      location: `${base}website/`,
    });
  });

  test("the policy names the browser's own port, and the codespace's host", async () => {
    const forwarded = createApp({
      health: () => ({ ok: true, instance: "i-1" }),
      statics: new Map(),
      root,
      env: {
        CODESPACE_NAME: "cs",
        GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: "app.github.dev",
      },
      port: () => 4800,
      log: () => undefined,
    });
    const { base: at } = (await (
      await forwarded.request("/api/preview", { headers: { Host: HOST } })
    ).json()) as PreviewResponse;
    const response = await forwarded.request(`${at}website/`, {
      headers: { Host: "localhost:4318" },
    });
    expect(response.status).toBe(200);
    const csp = response.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain(
      `connect-src http://127.0.0.1:4318${at} http://localhost:4318${at} https://cs-4800.app.github.dev${at};`,
    );
  });

  test("HEAD sends GET's headers and no body", async () => {
    const path = `${base}website/menu.html`;
    const got = await get(path);
    const head = await app.request(path, {
      method: "HEAD",
      headers: { Host: HOST },
    });
    expect(head.status).toBe(200);
    expect(headersOf(head)).toEqual(headersOf(got));
    expect(await head.text()).toBe("");
  });

  test("a POST is refused, with the app's headers", async () => {
    const path = `${base}website/index.html`;
    const plain = await app.request(path, {
      method: "POST",
      headers: { Host: HOST },
      body: "x",
    });
    expect(plain.status).toBe(403);
    const json = await app.request(path, {
      method: "POST",
      headers: trusted(),
      body: "{}",
    });
    expect(json.status).toBe(404);
    for (const response of [plain, json])
      for (const [name, value] of Object.entries(SECURITY_HEADERS))
        expect(response.headers.get(name), name).toBe(value);
  });
});

describe("the page the address shows", () => {
  test("is the last navigation's path, found or not", async () => {
    const page = async () => (await preview()).page;
    // Starts from the rotated token's null; a subresource or a HEAD is no
    // navigation.
    await get(`${base}website/menu.html`);
    await get(`${base}website/menu.html`, { "Sec-Fetch-Dest": "script" });
    await app.request(`${base}website/menu.html`, {
      method: "HEAD",
      headers: { Host: HOST, "Sec-Fetch-Dest": "iframe" },
    });
    expect(await page()).toBeNull();
    await get(`${base}website/menu.html`, { "Sec-Fetch-Dest": "iframe" });
    expect(await page()).toBe("/website/menu.html");
    await get(`${base}website/`, { "Sec-Fetch-Dest": "document" });
    expect(await page()).toBe("/website/");
    await get(`${base}back-office/labels.html`, { "Sec-Fetch-Dest": "iframe" });
    expect(await page()).toBe("/back-office/labels.html");
    // A Not found shows the address that missed, so Reload tries it again.
    await get(`${base}website/missing.html`, { "Sec-Fetch-Dest": "iframe" });
    expect(await page()).toBe("/website/missing.html");
    await get(`${base}website/style.css`, { "Sec-Fetch-Dest": "iframe" });
    expect(await page()).toBe("/website/style.css");
    // An unknown token records nothing.
    await get(`/preview/${"A".repeat(43)}/website/x.html`, {
      "Sec-Fetch-Dest": "iframe",
    });
    expect(await page()).toBe("/website/style.css");
  });

  test("is no address once another Lesson is laid", async () => {
    const page = async () => (await preview()).page;
    const marker = join(root, ".practice", "project.json");
    mkdirSync(join(root, ".practice"), { recursive: true });
    writeFileSync(marker, JSON.stringify({ lesson: "b-1" }));
    await get(`${base}website/menu.html`, { "Sec-Fetch-Dest": "iframe" });
    expect(await page()).toBe("/website/menu.html");
    writeFileSync(marker, JSON.stringify({ lesson: "b-2" }));
    expect(await page()).toBeNull();
    rmSync(join(root, ".practice"), { recursive: true });
  });
});
