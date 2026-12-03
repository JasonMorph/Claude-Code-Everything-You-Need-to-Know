// The server's routes, in a fixed order: the headers on every response, the
// trust checks (ticket 217), the API, the Preview's files (L9), then the
// static files by name.
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import type {
  ClaimResponse,
  HealthResponse,
  Unauthorized,
} from "@quest/contract";
import type { Host } from "@quest/host";
import { actionRoute, type CheckFolder } from "./actions.ts";
import { createStreams, eventsRoute, type Streams } from "./events.ts";
import { checkFolder as checkPath, homeOf } from "./folders.ts";
import { API_CACHE, SECURITY_HEADERS } from "./headers.ts";
import type { Env } from "./launch.ts";
import { previewAnswered, previewRoute } from "./preview.ts";
import { createQueue, type Queue } from "./queue.ts";
import type { Session } from "./session.ts";
import { trust } from "./trust.ts";
import {
  IMMUTABLE_CACHE,
  PAGE_CACHE,
  compressible,
  encoded,
  pickEncoding,
  type Statics,
} from "./statics.ts";

export interface AppOptions {
  health: () => HealthResponse;
  statics: Statics;
  /** Where an unexpected error's message goes: stderr by default. */
  log?: (line: string) => void;
  /** The environment: the codespace variables and the home folder. */
  env?: Env;
  /** The bound port, undefined until the server listens. */
  port?: () => number | undefined;
  /** The lesson host: without one, POST /api/actions and GET /api/events are 404s. */
  host?: Host;
  /** Settles when the host's open() settles: actions wait for it. */
  ready?: Promise<unknown>;
  /** The Practice copy, which folder.choose may not name or hold. */
  root?: string;
  checkFolder?: CheckFolder;
  queue?: Queue;
  /** The open event streams: start() closes them all on shutdown. */
  streams?: Streams;
  /**
   * Who may use the API (session.ts): start() always gives one. Without
   * one, as in a test's app, no route asks for a secret.
   */
  session?: Session;
}

export function createApp({
  health,
  statics,
  log = (line) => process.stderr.write(`${line}\n`),
  env = process.env,
  port = () => undefined,
  host,
  ready = Promise.resolve(),
  root = process.cwd(),
  checkFolder = (path) => checkPath(path, { home: homeOf(env), root }),
  queue = createQueue(),
  streams = createStreams(),
  session,
}: AppOptions): Hono {
  const app = new Hono();

  // Outermost, so the not-found and error responses carry them too. A
  // response the Preview made carries its own instead (preview.ts); every
  // other answer under /preview/, a trust refusal or a POST's 404, carries
  // these.
  app.use(async (c, next) => {
    await next();
    if (previewAnswered(c.req.raw)) return;
    for (const [name, value] of Object.entries(SECURITY_HEADERS))
      c.res.headers.set(name, value);
  });

  // Before every route: the Host, X-Forwarded-Host and POST checks.
  app.use(trust({ env, port }));

  app.get("/api/health", (c) => {
    c.header("Cache-Control", API_CACHE);
    return c.json(health());
  });

  if (session) {
    // The launch code, claimed once for the session secret.
    app.post(
      "/api/session/claim",
      bodyLimit({
        maxSize: 1024,
        onError: (c) => {
          c.header("Cache-Control", API_CACHE);
          return c.json({ error: "too large" }, 413);
        },
      }),
      async (c) => {
        c.header("Cache-Control", API_CACHE);
        let code: unknown;
        try {
          code = (JSON.parse(await c.req.text()) as { code?: unknown }).code;
        } catch {
          code = undefined;
        }
        const claimed = session.claim(code);
        return "secret" in claimed
          ? c.json<ClaimResponse>({ secret: claimed.secret })
          : c.json<ClaimResponse>({ error: claimed.refused }, 403);
      },
    );
    // Every other API route asks for the secret: in the Authorization
    // header, or as `key` on the event stream, which an EventSource opens
    // without headers.
    app.use("/api/*", async (c, next) => {
      const url = new URL(c.req.url);
      if (url.pathname === "/api/health") return next();
      const auth = c.req.header("authorization");
      const secret = auth?.startsWith("Bearer ")
        ? auth.slice("Bearer ".length)
        : url.pathname === "/api/events" && c.req.method === "GET"
          ? url.searchParams.get("key")
          : null;
      if (!session.verify(secret)) {
        c.header("Cache-Control", API_CACHE);
        return c.json<Unauthorized>({ error: "unauthorized" }, 401);
      }
      return next();
    });
    // Whether the secret is known: the page asks when its stream fails.
    app.get("/api/session", (c) => {
      c.header("Cache-Control", API_CACHE);
      return c.body(null, 204);
    });
  }

  if (host) actionRoute(app, { host, ready, queue, checkFolder });

  if (host) eventsRoute(app, { host, ready, streams });

  // GET /api/preview behind the secret's gate above, and /preview/<token>/.
  previewRoute(app, { root, env, port, ...(session ? { session } : {}) });

  app.all("/api/*", (c) => {
    c.header("Cache-Control", API_CACHE);
    return c.json({ error: "not found" }, 404);
  });

  app.get("*", async (c, next) => {
    const file = statics.get(new URL(c.req.url).pathname);
    if (!file) return next();
    c.header("Content-Type", file.type);
    c.header("Cache-Control", file.immutable ? IMMUTABLE_CACHE : PAGE_CACHE);
    let body = file.bytes;
    if (compressible(file.type)) {
      c.header("Vary", "Accept-Encoding");
      const encoding = pickEncoding(c.req.header("Accept-Encoding"));
      const packed = encoding && (await encoded(file, encoding));
      if (encoding && packed) {
        c.header("Content-Encoding", encoding);
        body = packed;
      }
    }
    c.header("Content-Length", String(body.length));
    // A view of the kept bytes, not a copy.
    return c.body(new Uint8Array(body.buffer, body.byteOffset, body.length));
  });

  app.notFound((c) => c.text("Not found", 404));

  // Only the message: never a header, a body or a stack with paths in it.
  app.onError((error, c) => {
    log(`Claude Code Quest: ${error.message}`);
    if (error instanceof HTTPException) return error.getResponse();
    return c.text("Internal error", 500);
  });

  return app;
}
