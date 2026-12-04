// The Preview (L9): the laid Lesson's project/ folder, the one the built-in
// terminal opens in, served at /preview/<token>/ for the Preview tab's
// sandboxed frame. A frame cannot send the session secret, so the token in
// the path is its authority: 256 random bits, given only by the
// secret-gated GET /api/preview, compared in constant time, made again when
// the session ends every secret, and never logged. The URL layout is the
// bakery's own server.js: the project root at the prefix, home at website/,
// so ../lib/menu.js and /back-office/labels.html resolve inside it.
//
// Only GET and HEAD reach here (trust.ts refuses other methods), and only
// for a plain file on the extension list: a path part that is empty, `.`,
// `..`, or starts with `.` (every .env file, .git, .claude), a backslash,
// NUL, `:`, `/` or a `%` left after one decode, node_modules, a symlink
// anywhere on the way, or a file outside project/ once resolved is the same
// 404 as a missing file or an unknown token. No folder is listed.
//
// Every response here carries the preview headers instead of the app's
// (app.ts skips them): a sandbox CSP whose sources are this token's prefix,
// so the page runs in an opaque origin and never reaches /api or the app's
// localStorage, even opened at top level; `Access-Control-Allow-Origin: *`
// and CORP cross-origin, which the opaque page's own modules, fetches,
// styles and images need; no COOP, which with a sandbox at top level is a
// network error; and no-store, so Reload shows Claude's last edit.
import { randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { extname, isAbsolute, join, relative, sep } from "node:path";
import type { Context, Hono } from "hono";
import type { PreviewResponse } from "@quest/contract";
import { API_CACHE } from "./headers.ts";
import { codespaceHost, type Env } from "./launch.ts";
import { lessonLaid } from "@quest/host";
import { same, type Session } from "./session.ts";

export const PREVIEW_PREFIX = "/preview/";

/** Where the prefix itself sends the frame: the project's website. */
export const PREVIEW_HOME = "website/";

/** The largest file served: a page's files are small, and each is read whole. */
export const PREVIEW_FILE_CAP = 32 * 1024 * 1024;

/** The types served, by lowercased extension; any other file is a 404. */
export const PREVIEW_TYPES: ReadonlyMap<string, string> = new Map([
  ["html", "text/html; charset=utf-8"],
  ["htm", "text/html; charset=utf-8"],
  ["css", "text/css; charset=utf-8"],
  ["js", "text/javascript; charset=utf-8"],
  ["mjs", "text/javascript; charset=utf-8"],
  ["json", "application/json"],
  ["svg", "image/svg+xml"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["gif", "image/gif"],
  ["webp", "image/webp"],
  ["ico", "image/x-icon"],
  ["woff", "font/woff"],
  ["woff2", "font/woff2"],
  ["txt", "text/plain; charset=utf-8"],
  ["md", "text/plain; charset=utf-8"],
]);

/** The headers every preview response carries, the CSP apart. */
export const PREVIEW_COMMON: Readonly<Record<string, string>> = Object.freeze({
  "Access-Control-Allow-Origin": "*",
  "Cross-Origin-Resource-Policy": "cross-origin",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
});

/** A served file's or a redirect's CSP, `sources` being the token's prefix on each origin. */
export function previewPolicy(sources: string): string {
  const s = sources;
  return `sandbox allow-scripts allow-forms; default-src 'none'; script-src ${s} 'unsafe-inline'; style-src ${s} 'unsafe-inline'; img-src ${s} data:; font-src ${s} data:; media-src ${s}; connect-src ${s}; frame-src ${s}; form-action ${s}; base-uri 'none'; frame-ancestors 'self'`;
}

/**
 * The 404's CSP: no sources, so it names no token, and a refused path under
 * the token is the same answer, byte for byte, as an unknown token.
 */
export const MISSING_POLICY =
  "sandbox allow-scripts allow-forms; default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

export const MISSING_PAGE =
  "<!doctype html>\n<title>Not found</title>\n<h1>Not found</h1>\n<p>The project has no page at this address.</p>\n";

// The requests this module answered: app.ts leaves their headers alone. The
// request, not the response, since Hono may copy a response on the way out.
const answered = new WeakSet<Request>();

/** Whether this module answered `request`, so it carries the preview headers. */
export function previewAnswered(request: Request): boolean {
  return answered.has(request);
}

export interface PreviewOptions {
  /** The Practice copy: its project/ folder is served. */
  root: string;
  env: Env;
  /** The bound port, undefined until the server listens. */
  port: () => number | undefined;
  /** Ends every secret on a second claim: the token is made again then. */
  session?: Session;
}

const fresh = () => randomBytes(32).toString("base64url");

// A path part as sent, once decoded, or null when it is refused.
function part(sent: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(sent);
  } catch {
    return null;
  }
  return refused(decoded) ? null : decoded;
}

// A decoded part, or a part of the resolved path, that is never served.
function refused(name: string): boolean {
  return (
    name === "" ||
    name.startsWith(".") ||
    /[\\\0:%/]/.test(name) ||
    name.toLowerCase() === "node_modules"
  );
}

// `inner` is inside `outer`, not `outer` itself.
function inside(outer: string, inner: string): boolean {
  const rel = relative(outer, inner);
  return (
    rel !== "" &&
    rel !== ".." &&
    !rel.startsWith(`..${sep}`) &&
    !isAbsolute(rel)
  );
}

type Found =
  { kind: "file"; bytes: Buffer; type: string } | { kind: "folder" } | null;

/**
 * What `names` (decoded, checked parts) reach under `project`: a file on the
 * list, a folder, or null. Each part is looked at without following it, so
 * a symlink anywhere is null; the file is then resolved again and must be
 * inside the resolved project/ with no refused part (a Windows short name
 * for .env included), and is opened without following a link.
 */
async function find(project: string, names: readonly string[]): Promise<Found> {
  const top = await realpath(project);
  let at = top;
  for (const [i, name] of names.entries()) {
    at = join(at, name);
    const stats = await lstat(at);
    if (stats.isSymbolicLink()) return null;
    if (stats.isDirectory()) {
      if (i === names.length - 1) return { kind: "folder" };
      continue;
    }
    if (!stats.isFile() || i !== names.length - 1) return null;
  }
  if (names.length === 0) return { kind: "folder" };
  const type = PREVIEW_TYPES.get(extname(at).slice(1).toLowerCase());
  if (type === undefined) return null;
  const resolved = await realpath(at);
  if (!inside(top, resolved)) return null;
  if (relative(top, resolved).split(sep).some(refused)) return null;
  // Windows has no O_NOFOLLOW: undefined, it ORs as 0, and the lstat walk
  // above stands alone there.
  const handle = await open(at, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stats = await handle.stat();
    // A second name for a file (a hard link to .env made under website/)
    // and an oversized file are refused like a missing one.
    if (!stats.isFile() || stats.nlink > 1 || stats.size > PREVIEW_FILE_CAP)
      return null;
    return { kind: "file", bytes: await handle.readFile(), type };
  } finally {
    await handle.close();
  }
}

/** Adds `GET /api/preview` (after the secret's gate) and the `/preview/` files to `app`. */
export function previewRoute(
  app: Hono,
  { root, env, port, session }: PreviewOptions,
): void {
  const project = join(root, "project");
  // The page goes with the Lesson laid when it was opened: another Lesson's
  // files in project/ make it no address of theirs.
  const state: {
    token: string;
    page: string | null;
    lesson: string | null;
  } = { token: fresh(), page: null, lesson: null };
  session?.onEnd(() => {
    state.token = fresh();
    state.page = null;
  });

  app.get("/api/preview", (c) => {
    c.header("Cache-Control", API_CACHE);
    return c.json<PreviewResponse>({
      base: `${PREVIEW_PREFIX}${state.token}/`,
      page: state.lesson === lessonLaid(root) ? state.page : null,
    });
  });

  // The token's prefix on each origin the browser may use: the Host's port
  // (the one the browser is on, Vite's in development), and the codespace's
  // forwarded host when there is one. trust.ts has checked both.
  const sources = (c: Context, base: string) => {
    const at = /:(\d{1,5})$/.exec(c.req.header("host") ?? "")?.[1];
    const local = at === undefined ? "" : `:${at}`;
    const list = [
      `http://127.0.0.1${local}${base}`,
      `http://localhost${local}${base}`,
    ];
    const bound = port();
    const forwarded = bound === undefined ? null : codespaceHost(env, bound);
    if (forwarded !== null) list.push(`https://${forwarded}${base}`);
    return list.join(" ");
  };

  const answer = (c: Context, response: Response) => {
    answered.add(c.req.raw);
    return response;
  };

  const missing = (c: Context) =>
    answer(
      c,
      new Response(MISSING_PAGE, {
        status: 404,
        headers: {
          ...PREVIEW_COMMON,
          "Content-Security-Policy": MISSING_POLICY,
          "Content-Type": "text/html; charset=utf-8",
        },
      }),
    );

  app.get("/preview/*", async (c, next) => {
    const url = new URL(c.req.url);
    // The router matches a decoded path; only a prefix sent as it is counts.
    if (!url.pathname.startsWith(PREVIEW_PREFIX)) return next();
    const [sent = "", ...rest] = url.pathname
      .slice(PREVIEW_PREFIX.length)
      .split("/");
    if (!same(sent, state.token)) return missing(c);
    const base = `${PREVIEW_PREFIX}${state.token}/`;
    const headers = {
      ...PREVIEW_COMMON,
      "Content-Security-Policy": previewPolicy(sources(c, base)),
    };
    const redirect = (to: string) =>
      answer(
        c,
        new Response(null, {
          status: 302,
          headers: { ...headers, Location: `${base}${to}${url.search}` },
        }),
      );

    // `/preview/<T>` and `/preview/<T>/` open the website.
    if (rest.length === 0 || (rest.length === 1 && rest[0] === ""))
      return redirect(PREVIEW_HOME);
    const slashed = rest.at(-1) === "";
    const kept = slashed ? rest.slice(0, -1) : rest;
    const names: string[] = [];
    for (const sentPart of kept) {
      const name = part(sentPart);
      if (name === null) return missing(c);
      names.push(name);
    }

    // The address follows the frame: the last page a navigation asked for,
    // found or not, so a Not found shows the address that missed.
    const dest = c.req.header("sec-fetch-dest");
    if (c.req.method === "GET" && (dest === "iframe" || dest === "document")) {
      state.page = `/${kept.join("/")}${slashed ? "/" : ""}`;
      state.lesson = lessonLaid(root);
    }

    let found: Found;
    try {
      found = await find(project, names);
      if (found?.kind === "folder") {
        if (!slashed) return redirect(`${kept.join("/")}/`);
        found = await find(project, [...names, "index.html"]);
      } else if (slashed) found = null;
    } catch {
      // Missing, unreadable, or swapped aside by a Lesson change: a 404
      // whose cause, and path, are never logged.
      found = null;
    }
    if (found?.kind !== "file") return missing(c);

    const { bytes } = found;
    return answer(
      c,
      new Response(
        new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length),
        {
          status: 200,
          headers: {
            ...headers,
            "Content-Type": found.type,
            "Content-Length": String(bytes.length),
          },
        },
      ),
    );
  });
}
