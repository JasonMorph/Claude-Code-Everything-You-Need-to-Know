// The built-in terminal's processes (live Local, L7): a real shell on a
// pseudo-terminal through pty-bridge.py, its size, its folder, and its end.
import { spawn } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import {
  BRIDGE,
  clampSize,
  openTerminal,
  shellEnv,
  type Terminal,
} from "../src/terminals.ts";

const home = realpathSync(mkdtempSync(join(tmpdir(), "terminal-home-")));
afterAll(() => {
  rmSync(home, { recursive: true, force: true });
});

// /bin/sh with a HOME of its own: no rc file of the developer's runs.
const open = (size = { cols: 80, rows: 24 }) =>
  openTerminal({
    cwd: home,
    env: { PATH: process.env.PATH, HOME: home, SHELL: "/bin/sh" },
    ...size,
  });

/** Everything the terminal shows until `pattern` appears in it. */
function until(terminal: Terminal, pattern: RegExp, ms = 10_000) {
  return new Promise<string>((done, fail) => {
    let shown = "";
    const timer = setTimeout(() => {
      stop();
      fail(
        new Error(
          `${String(pattern)} not shown in ${String(ms)} ms:\n${shown}`,
        ),
      );
    }, ms);
    const stop = terminal.onData((chunk) => {
      shown += chunk.toString("utf8");
      if (pattern.test(shown)) {
        clearTimeout(timer);
        stop();
        done(shown);
      }
    });
  });
}

const type = (terminal: Terminal, line: string) => {
  terminal.write(Buffer.from(`${line}\n`));
};

const exitOf = (terminal: Terminal) =>
  new Promise<number | null>((done) => {
    terminal.onExit(done);
  });

describe("a terminal", () => {
  test("runs what is typed in a real shell, in its folder, as an xterm", async () => {
    const terminal = open();
    // The arithmetic is the shell's: the typed line alone never shows 42.
    const shown = until(terminal, /quest-42 xterm-256color truecolor \S+/);
    type(terminal, 'echo "quest-$((6*7)) $TERM $COLORTERM $(pwd)"');
    expect(await shown).toContain(`quest-42 xterm-256color truecolor ${home}`);
    const ended = exitOf(terminal);
    type(terminal, "exit 3");
    expect(await ended).toBe(3);
  });

  test("starts at its size and takes a new one", async () => {
    const terminal = open({ cols: 91, rows: 27 });
    const first = until(terminal, /size=27 91/);
    type(terminal, 'echo "size=$(stty size)"');
    await first;
    terminal.resize({ cols: 120, rows: 40 });
    const second = until(terminal, /size=40 120/);
    type(terminal, 'echo "size=$(stty size)"');
    await second;
    const ended = exitOf(terminal);
    terminal.close();
    await ended;
  });

  test("closing it hangs the shell up, a running program too", async () => {
    const terminal = open();
    const started = until(terminal, /sleeping/);
    type(terminal, "echo sleeping; sleep 30");
    await started;
    const ended = exitOf(terminal);
    terminal.close();
    expect(await ended).toBeGreaterThan(0);
  });

  test("with no python3 to run the bridge, it ends with null rather than a status", async () => {
    const terminal = openTerminal({
      cwd: home,
      env: { PATH: home, HOME: home },
      python: "no-such-python3",
      cols: 80,
      rows: 24,
    });
    expect(await exitOf(terminal)).toBe(null);
  });

  test("hanging up a shell that has ended but is not yet reaped is quiet", async () => {
    // The app stopping hangs the shell up twice: on stdin's end, then on the
    // broken pipe its last output meets. By then the shell may have exited
    // unreaped, and macOS answers a signal to a group of one zombie with
    // EPERM, not ESRCH.
    const script = [
      "import importlib.util, os, sys, time",
      "sys.dont_write_bytecode = True",
      "spec = importlib.util.spec_from_file_location('bridge', sys.argv[1])",
      "bridge = importlib.util.module_from_spec(spec)",
      "spec.loader.exec_module(bridge)",
      "pid = os.fork()",
      "if pid == 0:",
      "    os.setsid()",
      "    os._exit(0)",
      "time.sleep(0.3)",
      "bridge.hang_up(pid)",
      "os.waitpid(pid, 0)",
      "bridge.hang_up(pid)",
      "print('quiet')",
    ].join("\n");
    const child = spawn("python3", ["-I", "-c", script, BRIDGE]);
    let out = "";
    let errors = "";
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      errors += chunk.toString("utf8");
    });
    const code = await new Promise<number | null>((done) => {
      child.on("exit", done);
    });
    expect(errors).toBe("");
    expect(out.trim()).toBe("quiet");
    expect(code).toBe(0);
  });

  test("a size out of bounds is clamped", () => {
    expect(clampSize({ cols: 0, rows: -3 })).toEqual({ cols: 2, rows: 1 });
    expect(clampSize({ cols: 5000.7, rows: 9999 })).toEqual({
      cols: 1000,
      rows: 500,
    });
    expect(clampSize({ cols: 80.9, rows: 24.2 })).toEqual({
      cols: 80,
      rows: 24,
    });
  });
});

test("a shell gets the Learner's environment less npm's and the app's own, with links clickable", () => {
  expect(
    shellEnv({
      PATH: "/bin",
      HOME: "/home/l",
      ANTHROPIC_API_KEY: "kept as is",
      npm_lifecycle_event: "learn",
      npm_config_prefix: "/x",
      NPM_CONFIG_USERCONFIG: "/y",
      INIT_CWD: "/copy",
      QUEST_PORT: "4747",
    }),
  ).toEqual({
    PATH: "/bin",
    HOME: "/home/l",
    ANTHROPIC_API_KEY: "kept as is",
    FORCE_HYPERLINK: "1",
  });
});
