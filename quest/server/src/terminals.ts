// The built-in terminal's processes (live Local, L7): each terminal is one
// pty-bridge.py, which runs the Learner's own shell on a pseudo-terminal.
// The app passes bytes between the page and the bridge and reads none of
// them: it keeps no transcript, and what the Learner types, `claude`
// included, is theirs. The bridge gets the Learner's own environment, so
// their shell and their Claude Code sign-in work as in any terminal.
import { spawn as nodeSpawn, type ChildProcess } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The bridge beside this module: src/ in development, learn/ in a copy. */
export const BRIDGE = join(
  dirname(fileURLToPath(import.meta.url)),
  "pty-bridge.py",
);

export interface Size {
  cols: number;
  rows: number;
}

/** The sizes a terminal may take: xterm's own bounds, and no zero. */
export const MIN_SIZE: Size = { cols: 2, rows: 1 };
export const MAX_SIZE: Size = { cols: 1000, rows: 500 };

export const clampSize = ({ cols, rows }: Size): Size => ({
  cols: Math.min(MAX_SIZE.cols, Math.max(MIN_SIZE.cols, Math.trunc(cols))),
  rows: Math.min(MAX_SIZE.rows, Math.max(MIN_SIZE.rows, Math.trunc(rows))),
});

export interface Terminal {
  /** Bytes typed in the terminal. */
  write(data: Uint8Array): void;
  resize(size: Size): void;
  /** What the terminal shows, chunk by chunk; returns the unsubscribe. */
  onData(listener: (chunk: Buffer) => void): () => void;
  /** Once, with the shell's exit status, or null when the bridge could not start (no python3). */
  onExit(listener: (code: number | null) => void): void;
  /** Stops reading the bridge until resume(): its shell then waits. */
  pause(): void;
  resume(): void;
  /** Hangs the shell up. */
  close(): void;
}

export interface OpenOptions extends Size {
  /** The folder the shell starts in. */
  cwd: string;
  env: NodeJS.ProcessEnv;
  python?: string;
  spawn?: typeof nodeSpawn;
}

/**
 * The environment a terminal's shell gets: the Learner's own, as `npm run
 * learn` started the app, less what npm and the app put in it (so `npm`
 * in the terminal behaves as in any other), and with links clickable. Their
 * sign-in and provider settings pass untouched: the app reads none of them.
 */
export function shellEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const kept: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(env)) {
    if (/^(npm_|QUEST_)/i.test(name) || name === "INIT_CWD") continue;
    kept[name] = value;
  }
  kept.FORCE_HYPERLINK = "1";
  return kept;
}

const frame = (kind: "d" | "r", payload: Uint8Array) => {
  const head = Buffer.alloc(5);
  head.write(kind, 0, "latin1");
  head.writeUInt32BE(payload.length, 1);
  return Buffer.concat([head, payload]);
};

export function openTerminal({
  cwd,
  env,
  python = "python3",
  spawn = nodeSpawn,
  ...size
}: OpenOptions): Terminal {
  const { cols, rows } = clampSize(size);
  const child: ChildProcess = spawn(
    python,
    ["-I", BRIDGE, cwd, String(cols), String(rows)],
    { env, stdio: ["pipe", "pipe", "inherit"], windowsHide: true },
  );
  const listeners = new Set<(chunk: Buffer) => void>();
  child.stdout?.on("data", (chunk: Buffer) => {
    for (const listener of listeners) listener(chunk);
  });
  // A bridge that is gone takes no more input; its exit says so.
  child.stdin?.on("error", () => undefined);
  const exited = new Promise<number | null>((done) => {
    child.on("exit", (code, signal) => {
      done(code ?? (signal === null ? 1 : 128));
    });
    child.on("error", () => {
      done(null);
    });
  });
  const send = (bytes: Buffer) => {
    if (child.stdin?.writable) child.stdin.write(bytes);
  };
  return {
    write: (data) => {
      send(frame("d", data));
    },
    resize: (next) => {
      const { cols: c, rows: r } = clampSize(next);
      send(frame("r", Buffer.from(`${String(c)} ${String(r)}`)));
    },
    onData(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onExit(listener) {
      void exited.then(listener);
    },
    pause: () => child.stdout?.pause(),
    resume: () => child.stdout?.resume(),
    close: () => {
      child.stdin?.end();
    },
  };
}
