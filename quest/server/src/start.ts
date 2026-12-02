// Starting the server for one Practice copy: the arguments, the lesson host,
// the port, then the address, and a single shutdown on a signal.
import { existsSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import { parseArgs } from "node:util";
import type { CourseEntry } from "@quest/engine";
import type {
  Adapters,
  FolderLook,
  Host,
  HostOptions,
  RealOptions,
} from "@quest/host";
import { lessonLaid } from "@quest/host";
import { createApp } from "./app.ts";
import { dirAhead } from "./dir.ts";
import { createStreams } from "./events.ts";
import { codespaceUrl, localUrl, stopLine, type Env } from "./launch.ts";
import { BASE_PORT, PORT_TRIES, listen, type TryListen } from "./listen.ts";
import { createSession, type Session } from "./session.ts";
import type { Statics } from "./statics.ts";
import { terminalSockets } from "./terminal-socket.ts";
import {
  openTerminal,
  shellEnv,
  type Size,
  type Terminal,
} from "./terminals.ts";

export const USAGE = "Usage: npm run learn [-- --dir <folder>]";

export interface Output {
  write(text: string): unknown;
}

/** What delivers the signals and the exit: the process, or a test's emitter. */
export interface Signals {
  on(event: "SIGINT" | "SIGTERM" | "SIGHUP" | "exit", fn: () => void): unknown;
}

export interface StartOptions {
  /** The Practice copy the app runs in. */
  root: string;
  /** Where the course is read from: the copy, or the repo's template in development. */
  courseRoot?: string;
  /**
   * Where each Lesson's own starting files are (<id>/project/), for a course
   * that has them: by default the copy's own lessons/, if it has one.
   */
  lessons?: string;
  argv: readonly string[];
  /** Where a relative --dir is from: npm's INIT_CWD, else the process's. */
  cwd?: string;
  env: Env;
  platform: string;
  /** The first port to try: 4747, or 0 for any free port (a test). */
  base?: number;
  statics: Statics;
  signals: Signals;
  stdout: Output;
  stderr: Output;
  exit: (code: number) => void;
  isTTY: boolean;
  /** Print the address and open the browser: false in dev, whose app is Vite's. */
  announce?: boolean;
  openBrowser: (url: string) => void;
  createHost: (options: HostOptions) => Host;
  realAdapters: (options: RealOptions) => Adapters;
  loadCourse: (root: string) => readonly CourseEntry[];
  /** Replaces the real listen, for a test. */
  probe?: (server: Server) => TryListen;
  /**
   * The terminal the app runs in: each line typed there (Enter) prints a
   * fresh link, and opens it where the app opens its address.
   */
  input?: { on(event: "data", fn: (chunk: Buffer | string) => void): unknown };
  /**
   * Starts a built-in terminal's shell (terminals.ts): by default the
   * Learner's own shell, with their own environment, in the copy's
   * project/ (the copy itself where it has none). Never on Windows, which
   * has no pseudo-terminal for the bridge: its page shows the folder to
   * open in a terminal of the Learner's own.
   */
  openTerminal?: (size: Size) => Terminal;
}

export interface Started {
  server: Server;
  port: number;
  host: Host;
  session: Session;
}

/** The fragment that carries a launch code: base64url only, which no shell or cmd splits. */
export const linkTo = (address: string, code: string) =>
  `${address}/#k-${code}`;

/** The line under the first address, for a page that needs a fresh link. */
export const FRESH_HINT =
  "If the page asks for a fresh link, press Enter here.\n";

export async function start({
  root,
  courseRoot = root,
  lessons = existsSync(join(root, "lessons"))
    ? join(root, "lessons")
    : undefined,
  argv,
  env,
  cwd = env.INIT_CWD ?? process.cwd(),
  platform,
  base = BASE_PORT,
  statics,
  signals,
  stdout,
  stderr,
  exit,
  isTTY,
  announce = true,
  openBrowser,
  createHost,
  realAdapters,
  loadCourse,
  probe,
  input,
  openTerminal: open = (size) => {
    const project = join(root, "project");
    return openTerminal({
      cwd: existsSync(project) ? project : root,
      env: shellEnv(env),
      ...size,
    });
  },
}: StartOptions): Promise<Started | null> {
  // A bare --dir, last or empty, is no folder: the app starts without it.
  const args = [...argv];
  let bare = false;
  if (args.at(-1) === "--dir") {
    args.pop();
    bare = true;
  }
  let dir: string | undefined;
  try {
    dir = parseArgs({
      args,
      strict: true,
      allowPositionals: false,
      options: { dir: { type: "string" } },
    }).values.dir;
  } catch {
    stderr.write(`${USAGE}\n`);
    exit(2);
    return null;
  }
  if (bare || dir === "") {
    stderr.write("--dir needs a folder: starting without it.\n");
    dir = undefined;
  }

  const course = loadCourse(courseRoot);
  const adapters = realAdapters({
    root,
    env,
    platform,
    ...(lessons === undefined ? {} : { lessons }),
  });
  const saved = adapters.store.load();
  let ahead: FolderLook | undefined;
  if (dir !== undefined) {
    const given = await dirAhead({
      dir,
      cwd,
      env,
      root,
      course,
      saved,
      look: (path) => adapters.folders.look(path),
    });
    if ("refused" in given) stderr.write(`${given.refused}\n`);
    else ahead = given.ahead;
  }
  const host = createHost({
    root,
    course,
    saved,
    env,
    platform,
    adapters,
    ...(ahead ? { ahead } : {}),
  });

  // Listen before the host opens: open() waits on git, and the health check
  // and the static files never need the snapshot.
  // Actions wait for open() to settle; the trust checks read the port once
  // it is bound.
  const opened = Promise.withResolvers<undefined>();
  const bound: { port?: number } = {};
  const streams = createStreams();
  const session = createSession();
  const app = createApp({
    health: () => ({ ok: true, instance: host.instance }),
    statics,
    env,
    port: () => bound.port,
    host,
    ready: opened.promise,
    root,
    streams,
    session,
    log: (line) => stderr.write(`${line}\n`),
  });
  const up = await listen({
    fetch: app.fetch,
    base,
    ...(probe ? { probe } : {}),
  });
  if (!up) {
    host.close();
    stderr.write(
      `Claude Code Quest could not start: ports ${String(base)} to ${String(base + PORT_TRIES - 1)} on 127.0.0.1 are all in use. Stop what is using them, then run npm run learn again.\n`,
    );
    exit(1);
    return null;
  }
  const { server, port } = up;
  bound.port = port;
  const terminals =
    platform === "win32"
      ? null
      : terminalSockets({
          server,
          session,
          port,
          open,
          lessonOnScreen: () => lessonLaid(root),
        });

  const shutdown = { done: false };
  const stop = () => {
    if (shutdown.done) return;
    shutdown.done = true;
    host.close();
    const closed = terminals?.close() ?? 0;
    server.close();
    // Each stream ends itself first; closeAllConnections is the backstop.
    streams.closeAll();
    server.closeAllConnections();
    stdout.write(`${stopLine({ copy: root, terminals: closed })}\n`);
    exit(0);
  };
  // `on`, not `once`: Node restores a signal's default action when its last
  // listener goes, so a second signal during shutdown (Ctrl+C reaches the
  // server from the terminal and again through npm) would kill it before the
  // stop line and exit 0. stop() runs once.
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
    signals.on(signal, stop);
  // close() is sync and idempotent: it ends each Check child's process group
  // on any exit, a crash included.
  signals.on("exit", () => {
    host.close();
  });

  // The address goes out as soon as the server listens, not after git: the
  // page waits for its first snapshot (ticket 218). It carries a launch code
  // (session.ts), and Enter in this terminal gives a fresh one.
  if (announce) {
    const forwarded = codespaceUrl(env, port);
    const address = forwarded ?? localUrl(port);
    const announceLink = (first: boolean) => {
      const link = linkTo(address, session.issue());
      stdout.write(
        `${first ? "Claude Code Quest is running at" : "A fresh link:"} ${link}\n`,
      );
      if (first) stdout.write(FRESH_HINT);
      if (!forwarded && isTTY) openBrowser(link);
    };
    announceLink(true);
    input?.on("data", (chunk) => {
      if (!shutdown.done && String(chunk).includes("\n")) announceLink(false);
    });
  }

  try {
    await host.open();
  } catch (error) {
    // The server keeps answering; the page shows what the host knows.
    stderr.write(
      `Claude Code Quest could not read the folder: ${error instanceof Error ? error.message : String(error)}\n`,
    );
  } finally {
    opened.resolve(undefined);
  }
  // A signal while git answered has already stopped everything.
  if (shutdown.done) return { ...up, host, session };
  host.start();
  host.firstLook();
  return { ...up, host, session };
}
