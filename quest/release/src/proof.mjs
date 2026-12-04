// The fresh-copy proof: assembles the Practice template into a temporary
// folder, runs `npm run build` again and assembles a second copy from it, makes the first copy a fresh git repository, as
// "Use this template" does, and reports each step of the spec's proof:
//   1 the Starter project's tests, and the Checks' own tests in this repo;
//   2 every Check fails on the fresh copy, run from project/;
//   3 every Check passes after the full replay, with Claude Code at the
//     CHANGELOG baseline (the proof never installs it), whose `--help` lists
//     only options the Checks' claude-args.mjs knows;
//   4 `npm run learn` starts on the second copy with no node_modules and no
//     network, serves on 127.0.0.1, and Chromium loads a Lesson;
//   5 the tree holds no step file, Terminal app or live config, laid out right;
//   6 the two copies, one per build, have identical bytes and modes.
// A course whose Lessons start from their own files (Fix-It: `npm run live
// -- proof` runs it in the live tree) has no Starter project, so step 1 is
// skipped (its Checks' tests run from the repository, `node --test
// courses/real-world/test/`), and steps 2 and 3 lay each Lesson with the app's
// own lay, its Check failing before its solution and passing after, with a
// stub `claude` on PATH: the real Claude Code never runs.
// Every step runs, and reports, even when an earlier one failed. Plain Node
// with node: imports only; Playwright loads only for step 4's browser.
//   npm run proof -- [--skip-checks-tests] [--any-claude] [--keep]
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { SPEC } from "../../../practice-template/checks/claude-args.mjs";
import { applyLesson, gitEnv, lessonOrder, prepareCopy } from "./replay.mjs";
import {
  assembleTemplate,
  importProblems,
  layoutProblems,
  sourceLayout,
  templateProblems,
  walk,
} from "./template.mjs";

const WINDOWS = process.platform === "win32";

/** The baseline Claude Code version in CHANGELOG.md's text. The regex is .github/scripts/rules/drift.mjs's. */
export function baselineVersion(text) {
  const m = text.match(/^Baseline: Claude Code v(\d+\.\d+\.\d+) \(stable\)/m);
  if (!m)
    throw new Error(
      'CHANGELOG.md has no "Baseline: Claude Code vX.Y.Z (stable)" line',
    );
  return m[1];
}

/** Every file under `dir` but .git, as a sorted path to {sha256, mode} map. */
export function snapshot(dir) {
  const files = {};
  for (const { path, dir: isDir } of walk(dir)) {
    if (isDir || path === ".git" || path.startsWith(".git/")) continue;
    const file = join(dir, path);
    files[path] = {
      sha256: createHash("sha256").update(readFileSync(file)).digest("hex"),
      mode: statSync(file).mode & 0o777,
    };
  }
  return files;
}

/** The paths whose bytes or mode differ between two snapshots, or that only one holds. */
export function sameBytes(a, b) {
  const paths = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return paths.filter(
    (p) =>
      a[p]?.sha256 !== b[p]?.sha256 ||
      a[p]?.mode !== b[p]?.mode ||
      !(p in a) ||
      !(p in b),
  );
}

/** Step 5: the assembly's own checks, on a pristine tree. */
export function treeProblems(dir) {
  return [
    ...templateProblems(dir),
    ...layoutProblems(dir),
    ...importProblems(readFileSync(join(dir, "learn/app.mjs"), "utf8")).map(
      (p) => `learn/app.mjs ${p}`,
    ),
  ];
}

// The test runner sets NODE_TEST_CONTEXT, which turns a nested node --test
// into a child reporter: leave it out so the run reports for itself.
function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function run(command, cwd, env = cleanEnv()) {
  const [file, ...args] = command;
  const result = spawnSync(file, args, {
    cwd,
    env,
    encoding: "utf8",
    shell: WINDOWS,
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    status: result.status,
    error: result.error,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
  };
}

const tail = (text, lines = 15) => text.trimEnd().split("\n").slice(-lines);

function commandStep(command, cwd) {
  const { status, error, output } = run(command, cwd);
  if (status === 0) return { ok: true, problems: [] };
  return {
    ok: false,
    problems: [
      `${command.join(" ")} ${error ? `failed: ${error.message}` : `exited ${String(status)}`}`,
      ...tail(output),
    ],
  };
}

/** Step 1a: the Starter project's tests, from the copy's project/. */
export function starterTests(copy, { command = ["npm", "test"] } = {}) {
  return commandStep(command, join(copy, "project"));
}

/** Step 1b: the Checks' own tests in this repo (test:checks without course:compile, which the build ran). */
export function checksTests(
  repoRoot,
  {
    command = [
      process.execPath,
      "--test",
      "practice-template/checks/test/*.test.mjs",
    ],
  } = {},
) {
  return commandStep(command, repoRoot);
}

// `check -- all --assert <mode>` from project/: exit 0 when every Lesson
// matched, 1 with one "<id>: expected ..." line per Lesson that didn't.
function assertChecks(copy, mode) {
  const command = ["npm", "run", "--silent", "check", "--", "all", "--assert"];
  const { status, error, output } = run(
    [...command, mode],
    join(copy, "project"),
  );
  if (status === 0) return { ok: true, problems: [] };
  const wrong = output.split("\n").filter((l) => /^\S+: expected /.test(l));
  if (status === 1 && wrong.length) return { ok: false, problems: wrong };
  return {
    ok: false,
    problems: [
      `check --assert ${mode} ${error ? `failed: ${error.message}` : `exited ${String(status)}`}`,
      ...tail(output),
    ],
  };
}

/** Step 2: every Check fails on the fresh copy. */
export function freshFails(copy) {
  return assertChecks(copy, "fail");
}

const VERSION = /\b(\d+\.\d+\.\d+)\b/;

/**
 * Each option in `claude --help`'s Options: section as --help writes it, as
 * in `-d, --debug [filter]`: a line that starts with two spaces and `-`, up
 * to the first run of two or more spaces. An option too long for its column
 * stands alone on its line, with the description on the next. Null when
 * there is no Options: section.
 */
export function helpOptions(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trimEnd() === "Options:");
  if (start < 0) return null;
  const options = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() && !/^\s/.test(line)) break;
    const m = /^ {2}(-.*?)(?: {2,}|$)/.exec(line.trimEnd());
    if (m) options.push(m[1]);
  }
  return options;
}

/**
 * What `claude --help` lists that the Checks' SPEC does not know, one line
 * each. Only that direction: `--help` leaves some documented flags out.
 */
export function helpProblems(claude, cwd) {
  const { status, error, output } = run([claude, "--help"], cwd);
  if (status !== 0)
    return [
      `claude --help ${error ? `failed: ${error.message}` : `exited ${String(status)}`}`,
    ];
  const options = helpOptions(output);
  if (!options) return ["claude --help printed no Options: section"];
  if (!options.length)
    return ["claude --help listed no options under Options:"];
  const known = new Set(SPEC);
  return options
    .filter((o) => !known.has(o))
    .map(
      (o) =>
        `claude --help lists ${o}, which practice-template/checks/claude-args.mjs's SPEC does not know`,
    );
}

/**
 * Step 3: the tools the replay and the Checks need, Claude Code at the
 * baseline with no `--help` option the Checks don't know, then every Lesson's
 * solution on the one prepared copy and every Check passing. `anyClaude`
 * turns a version mismatch and the `--help` problems into a note.
 */
export function replayPasses({
  repoRoot,
  copy,
  solutionsDir,
  claude = "claude",
  anyClaude = false,
}) {
  const problems = [];
  for (const tool of ["jq", "bash"])
    if (run([tool, "--version"], copy).status !== 0)
      problems.push(`${tool} is not on PATH`);
  const baseline = baselineVersion(
    readFileSync(join(repoRoot, "CHANGELOG.md"), "utf8"),
  );
  const found = run([claude, "--version"], copy);
  const version =
    found.status === 0 ? VERSION.exec(found.output)?.[1] : undefined;
  const notes = [];
  if (!version)
    problems.push(
      `Claude Code is not on PATH: install @anthropic-ai/claude-code@${baseline}`,
    );
  else {
    const mismatches = [
      ...(version === baseline
        ? []
        : [`Claude Code is ${version}, not the baseline ${baseline}`]),
      ...helpProblems(claude, copy),
    ];
    (anyClaude ? notes : problems).push(...mismatches);
  }
  const note = notes.length ? notes.join("; ") : undefined;
  if (problems.length) return { ok: false, problems, note };
  try {
    for (const id of lessonOrder(repoRoot))
      applyLesson({ repoRoot, copy, id, solutionsDir });
  } catch (error) {
    return {
      ok: false,
      problems: [error instanceof Error ? error.message : String(error)],
      note,
    };
  }
  return { ...assertChecks(copy, "pass"), note };
}

// What a solution may not run in the proof: it would install packages on
// this machine or reach the network (live-rules.test.mjs's rule).
const OUTSIDE =
  /(?:^|[;&|(]\s*|\$\(\s*)(?:(?:npm|pnpm|yarn)\s+(?:install|i|add|ci)\b|gh\s|curl\s|wget\s|npx\s)/m;

/**
 * Fix-It Check items, by Lesson, that only a real Claude Code run passes:
 * they read what that run left (its result file, the emails its job sent),
 * which the stub never writes. The course's own tests cover them with
 * recorded real runs (courses/real-world/test/fixtures). Each is the item's
 * text as its Check prints it, so a changed item fails the proof until it is
 * listed again.
 */
export const REAL_RUN = {
  "a-4": [
    "`.practice/a-4-result.json` holds a real run of it that finished within its caps",
  ],
  "a-7": ["the last run cost less than its spend limit"],
  "a-9": ["each of the 70 phone customers has a confirmation in `outbox/`"],
};

// A clean review, as `claude -p --output-format json` would print it, for a
// hook or script a solution commits (a-4's pre-commit review).
const CLEAN_REVIEW = JSON.stringify({
  type: "result",
  subtype: "success",
  is_error: false,
  num_turns: 1,
  result: '{"findings":[]}',
  structured_output: { findings: [] },
});

/**
 * A folder whose bin/ holds a stub `claude` (a clean review, version
 * 0.0.0) and refusing `gh`, `npx`, `curl` and `wget`, and an empty home:
 * nothing the Fix-It proof runs reaches the real Claude Code, the
 * maintainer's home or the network.
 */
export function stubSandbox() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "quest-proof-stub-")));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  mkdirSync(join(dir, "home"));
  writeFileSync(
    join(bin, "claude"),
    `#!/bin/sh\ncase " $* " in *" --version "*) echo "0.0.0 (stub)"; exit 0;; esac\ncat > /dev/null\necho '${CLEAN_REVIEW}'\n`,
  );
  for (const name of ["gh", "npx", "curl", "wget"])
    writeFileSync(
      join(bin, name),
      `#!/bin/sh\necho "${name} is not run by the proof" >&2\nexit 1\n`,
    );
  for (const name of readdirSync(bin)) chmodSync(join(bin, name), 0o755);
  return { dir, bin, home: join(dir, "home") };
}

/**
 * Steps 2 and 3 for a course whose Lessons start from their own files
 * (Fix-It): in course order, lays each Lesson in `copy`/project with the
 * app's own lay (quest/host's lessonFolders), runs its Check, which must
 * fail, replays its solution, and runs the Check again, which must pass.
 * Everything runs with a stub `claude` first on PATH and a home of its own,
 * never the real CLI. A solution that installs packages or uses the
 * network is not replayed: a note, so the proof is partial.
 */
export async function lessonsFailThenPass({
  repoRoot,
  copy: given,
  solutionsDir = join(repoRoot, "solutions"),
  ids = lessonOrder(repoRoot),
}) {
  const { lessonFolders } = await import("../../host/src/lesson-folders.ts");
  // The real path: lay-origin.mjs runs only when its argv path is its real
  // one, so a copy reached through a link (macOS's /var, /tmp) lays no origin.
  const copy = realpathSync(given);
  const sandbox = stubSandbox();
  const project = join(copy, "project");
  const env = cleanEnv(
    gitEnv({
      PATH: `${sandbox.bin}${delimiter}${process.env.PATH ?? ""}`,
      HOME: sandbox.home,
      npm_config_offline: "true",
    }),
  );
  delete env.CLAUDE_CONFIG_DIR;
  const fresh = [];
  const replayed = [];
  const skipped = [];
  const needsRealRun = [];
  // The lay reads process.env, as the app's does: the sandbox's for its run.
  const saved = { ...process.env };
  Object.assign(process.env, { PATH: env.PATH, HOME: env.HOME });
  delete process.env.CLAUDE_CONFIG_DIR;
  try {
    const folders = lessonFolders(copy, join(copy, "lessons"));
    if (!folders) {
      const none = { ok: false, problems: [`${copy} has no lessons/`] };
      return { fresh: none, replay: none };
    }
    // The Check's own report: exit 0 when every item passed, 1 with a
    // `FAIL  <item>` line for each that didn't; anything else is an error.
    const failing = (id) => {
      const { status, error, output } = run(
        [process.execPath, "../checks/run.mjs", id],
        project,
        env,
      );
      const failed = output
        .split("\n")
        .map((l) => /^\s*FAIL\s+(.+?)\s*$/.exec(l)?.[1])
        .filter(Boolean);
      if (status === 0 || (status === 1 && failed.length)) return { failed };
      return {
        error: [
          `${id}: its Check ${error ? `failed: ${error.message}` : `exited ${String(status)}`}`,
          ...tail(output, 5),
        ],
      };
    };
    const freshFails = (id) => {
      const r = failing(id);
      if (r.error) return r.error;
      return r.failed.length
        ? []
        : [`${id}: expected its Check to fail on fresh files, but all passed`];
    };
    const solvedPasses = (id) => {
      const r = failing(id);
      if (r.error) return r.error;
      const unmet = r.failed.filter((t) => !REAL_RUN[id]?.includes(t));
      const excused = r.failed.length - unmet.length;
      if (excused) needsRealRun.push(`${id} (${String(excused)})`);
      return unmet.length
        ? [
            `${id}: expected its Check to pass after the solution`,
            ...unmet.map((t) => `    FAIL ${t}`),
          ]
        : [];
    };
    for (const id of ids) {
      try {
        folders.reset(id);
      } catch (error) {
        fresh.push(`${id}: the lay failed: ${error?.stderr ?? error}`.trim());
        continue;
      }
      fresh.push(...freshFails(id));
      const steps = join(solutionsDir, id, "steps.sh");
      if (!existsSync(steps)) {
        replayed.push(`${id}: no reference solution`);
        continue;
      }
      const outside = OUTSIDE.exec(
        readFileSync(steps, "utf8").replace(/^\s*#.*$/gm, ""),
      );
      if (outside) {
        skipped.push(`${id} (runs ${outside[0].trim()})`);
        continue;
      }
      try {
        applyLesson({
          repoRoot,
          copy,
          id,
          solutionsDir,
          env: { ...env, COPY: project },
        });
      } catch (error) {
        replayed.push(error instanceof Error ? error.message : String(error));
        continue;
      }
      replayed.push(...solvedPasses(id));
    }
  } finally {
    for (const name of Object.keys(process.env))
      if (!(name in saved)) delete process.env[name];
    Object.assign(process.env, saved);
    rmSync(sandbox.dir, { recursive: true, force: true });
  }
  return {
    fresh: { ok: fresh.length === 0, problems: fresh },
    replay: {
      ok: replayed.length === 0,
      problems: replayed,
      note:
        [
          skipped.length &&
            `not replayed, as they install or reach the network: ${skipped.join(", ")}`,
          needsRealRun.length &&
            `items only a real Claude Code run passes, left failing by the stub: ${needsRealRun.join(", ")}`,
        ]
          .filter(Boolean)
          .join("; ") || undefined,
    },
  };
}

/**
 * Starts `npm run --silent learn` in `dir` with QUEST_BASE_PORT=0 and piped
 * stdio (no TTY, so no browser opens), and resolves at the first
 * http://127.0.0.1:<port> line on stdout, with the launch code a live Local
 * app prints after it (session.ts), unclaimed, as `link`. stop() sends SIGTERM to the whole process
 * group, as Ctrl+C does, because npm forwards a signal only to its own child:
 * on Linux that child is dash, which dies without passing it on and leaves the
 * server running. npm then re-raises the signal on itself, so its exit code
 * says nothing about the server; stop() resolves with what npm reported plus
 * whether the server printed its stop line (written only on its exit-0 path)
 * and whether the port refuses connections afterwards. Windows delivers no
 * SIGTERM: the whole tree is ended with taskkill and no clean stop is expected.
 * Ticket 230 reuses it.
 */
// The start of the line the server writes on its exit-0 shutdown path
// (stopLine in quest/server/src/launch.ts).
const STOPPED = "Claude Code Quest stopped.";

/** Resolves true once no process is left in process group `pgid`. */
async function groupGone(pgid, waitMs) {
  const deadline = performance.now() + waitMs;
  for (;;) {
    try {
      process.kill(-pgid, 0);
    } catch {
      return true;
    }
    if (performance.now() > deadline) return false;
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** Resolves true once nothing accepts connections at `url`. */
function refuses(url, waitMs = 5_000) {
  const { hostname, port } = new URL(url);
  const deadline = performance.now() + waitMs;
  const attempt = () =>
    new Promise((done) => {
      const socket = connect(Number(port), hostname);
      socket.once("connect", () => {
        socket.destroy();
        done(false);
      });
      socket.once("error", () => done(true));
    });
  return (async () => {
    for (;;) {
      if (await attempt()) return true;
      if (performance.now() > deadline) return false;
      await new Promise((r) => setTimeout(r, 50));
    }
  })();
}

/**
 * Why a SIGTERM stop was not clean, judged on the server: its stop line, its
 * port, and npm ended by that SIGTERM (or 0), not by a timeout's SIGKILL.
 */
export function stopProblems({ code, signal, timedOut, stopLine, portFree }) {
  const problems = [];
  if (timedOut)
    problems.push("npm run learn left a process running after SIGTERM");
  else if (code !== 0 && signal !== "SIGTERM")
    problems.push(
      `npm run learn ended with ${signal ?? `exit ${String(code)}`} on SIGTERM`,
    );
  if (!stopLine) problems.push("npm run learn printed no stop line on SIGTERM");
  if (!portFree) problems.push("npm run learn still holds its port");
  return problems;
}

/**
 * The session secret a printed link's launch code buys, claimed as the page
 * claims it (quest/server/src/session.ts), or null for a link without one.
 */
export async function claimLink(link) {
  const code = link === null ? null : /#k-([\w-]{22})$/.exec(link)?.[1];
  if (code === undefined || code === null) return null;
  const origin = new URL(link).origin;
  const response = await fetch(`${origin}/api/session/claim`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ code }),
  });
  const body = await response.json();
  if (typeof body.secret !== "string")
    throw new Error(`the launch code was refused: ${JSON.stringify(body)}`);
  return body.secret;
}

/**
 * The first `event: snapshot` frame's data from an SSE stream at `url`,
 * with the session `secret` when the app asks for one.
 */
export async function firstSnapshot(url, deadlineMs = 10_000, secret = null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deadlineMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      ...(secret === null
        ? {}
        : { headers: { Authorization: `Bearer ${secret}` } }),
    });
    if (response.status !== 200)
      throw new Error(`GET ${url} answered ${String(response.status)}`);
    const decoder = new TextDecoder();
    let text = "";
    for await (const chunk of response.body) {
      text += decoder.decode(chunk, { stream: true });
      for (const frame of text.split(/\r?\n\r?\n/).slice(0, -1)) {
        const lines = frame.split(/\r?\n/);
        if (!lines.includes("event: snapshot")) continue;
        const data = lines
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trimStart())
          .join("\n");
        return JSON.parse(data);
      }
    }
    throw new Error(`${url} closed before a snapshot`);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export function startLearn(
  dir,
  { env = process.env, deadlineMs = 10_000 } = {},
) {
  return new Promise((done, fail) => {
    const started = performance.now();
    const child = spawn("npm", ["run", "--silent", "learn"], {
      cwd: dir,
      env: { ...env, QUEST_BASE_PORT: "0" },
      stdio: ["ignore", "pipe", "pipe"],
      shell: WINDOWS,
      // Its own process group, so killTree reaches npm, sh and the server.
      detached: !WINDOWS,
    });
    // With shell: WINDOWS the child is cmd.exe, so ending it alone would leave
    // npm and the server holding the port and the folder.
    const killTree = (signal) => {
      if (WINDOWS)
        spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
      else {
        try {
          process.kill(-child.pid, signal);
        } catch {
          // The group is already gone.
        }
      }
    };
    let output = "";
    let listening = false;
    let url;
    const exited = new Promise((resolveExit) =>
      child.on("exit", (code, signal) => resolveExit({ code, signal })),
    );
    const outputClosed = new Promise((r) => child.stdout.once("close", r));
    const stop = async (waitMs = 10_000) => {
      let timedOut = false;
      let ended;
      if (child.exitCode !== null || child.signalCode !== null)
        ended = { code: child.exitCode, signal: child.signalCode };
      else {
        killTree("SIGTERM");
        let timer;
        ended = await Promise.race([
          exited,
          new Promise((r) => (timer = setTimeout(() => r(null), waitMs))),
        ]);
        clearTimeout(timer);
        if (!ended) {
          timedOut = true;
          killTree("SIGKILL");
          ended = await exited;
        }
      }
      // npm can end before the server finishes its own shutdown, so wait for
      // the rest of the group (and its last output) before judging it.
      const leftover = !WINDOWS && !(await groupGone(child.pid, 5_000));
      if (leftover) killTree("SIGKILL");
      await Promise.race([
        outputClosed,
        new Promise((r) => setTimeout(r, 2_000).unref()),
      ]);
      return {
        ...ended,
        timedOut: timedOut || leftover,
        stopLine: output.includes(STOPPED),
        portFree: url ? await refuses(url) : true,
      };
    };
    const timer = setTimeout(() => {
      killTree("SIGKILL");
      fail(
        new Error(`not listening after ${String(deadlineMs)} ms\n${output}`),
      );
    }, deadlineMs);
    child.stdout.on("data", (chunk) => {
      output += chunk;
      // The whole line: an app with sessions prints its code after the port.
      const match =
        /(http:\/\/127\.0\.0\.1:\d+)(?:\/#k-([\w-]{22}))?\r?\n/.exec(output);
      if (match && !listening) {
        listening = true;
        url = match[1];
        clearTimeout(timer);
        done({
          url: match[1],
          link: match[2] === undefined ? null : match[0].trim(),
          ms: performance.now() - started,
          stop,
          output: () => output,
        });
      }
    });
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", (error) => {
      clearTimeout(timer);
      fail(error);
    });
    exited.then(({ code }) => {
      if (listening) return;
      clearTimeout(timer);
      fail(new Error(`exited ${String(code)} before listening\n${output}`));
    });
  });
}

// Loaded into every Node process `npm run learn` starts (npm and the app):
// any connection, lookup or listen off loopback is logged and refused.
const OFFLINE = `import net from "node:net";
import dns from "node:dns";
import { appendFileSync } from "node:fs";
const loopback = (h) =>
  h === "localhost" || /^127\\./.test(h) || h === "::1" || h === "::ffff:127.0.0.1";
const refuse = (what) => {
  appendFileSync(process.env.QUEST_PROOF_NET_LOG, \`\${what}\\n\`);
  throw new Error(\`proof: no network: \${what}\`);
};
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  let host = "localhost";
  if (first !== null && typeof first === "object") {
    if (first.path === undefined) host = first.host ?? "localhost";
  } else if (typeof first === "number" || /^\\d+$/.test(String(first)))
    host = typeof args[1] === "string" ? args[1] : "localhost";
  if (!loopback(host)) refuse(\`connect to \${host}\`);
  return connect.apply(this, args);
};
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  const first = args[0];
  let host;
  if (first !== null && typeof first === "object") {
    if (first.path !== undefined || first.fd !== undefined || first.handle || first._handle)
      return listen.apply(this, args);
    host = first.host;
  } else if (typeof first === "string" && !/^\\d+$/.test(first))
    return listen.apply(this, args);
  else host = typeof args[1] === "string" ? args[1] : undefined;
  if (!host || !loopback(host)) refuse(\`listen on \${host || "every interface"}\`);
  return listen.apply(this, args);
};
const lookup = dns.lookup;
dns.lookup = function (host, ...rest) {
  if (!loopback(host)) refuse(\`look up \${host}\`);
  return lookup.call(this, host, ...rest);
};
const lookupAsync = dns.promises.lookup;
dns.promises.lookup = function (host, ...rest) {
  if (!loopback(host)) refuse(\`look up \${host}\`);
  return lookupAsync.call(this, host, ...rest);
};
`;

// Chromium resolves no host but loopback: quest/client/playwright.config.ts's ONLY_LOOPBACK.
const ONLY_LOOPBACK =
  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1";

// Not template.mjs walk(): that skips node_modules, and this lists them.
function nodeModules(dir, at = "") {
  return readdirSync(join(dir, at), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .flatMap((e) => {
      const path = at ? `${at}/${e.name}` : e.name;
      return e.name === "node_modules" ? [path] : nodeModules(dir, path);
    });
}

async function loadsLesson(url, title, link = null) {
  const { chromium } = await import("@playwright/test");
  const problems = [];
  const browser = await chromium.launch({ args: [ONLY_LOOPBACK] });
  try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    const origin = new URL(url).origin;
    await page.routeWebSocket(/.*/, (ws) => {
      if (new URL(ws.url()).origin.replace(/^ws/, "http") === origin)
        return ws.connectToServer();
      problems.push(`the page opened a WebSocket to ${ws.url()}`);
      return ws.close();
    });
    await page.route("**", (route) => {
      const target = route.request().url();
      if (new URL(target).origin === origin) return route.continue();
      problems.push(`the page asked for ${target}`);
      return route.abort();
    });
    page.on("pageerror", (error) =>
      problems.push(`page error: ${error.message}`),
    );
    // An app with sessions (live Local) opens only from its printed link:
    // the page claims its launch code and keeps the secret, as a Learner's
    // browser does, before the Lesson's address loads.
    if (link !== null) {
      await page.goto(link);
      await page.waitForFunction(
        () => localStorage.getItem("quest.session") !== null,
        null,
        { timeout: 15_000 },
      );
    }
    await page.goto(`${url}/#/lesson/b-1`);
    try {
      await page.waitForFunction(
        (want) => document.querySelector("h1")?.textContent?.trim() === want,
        title,
        { timeout: 15_000 },
      );
    } catch {
      const h1 = await page
        .locator("h1")
        .first()
        .textContent({ timeout: 1_000 })
        .catch(() => null);
      problems.push(
        `b-1 did not load: the h1 is ${h1 === null ? "missing" : JSON.stringify(h1)}, not ${JSON.stringify(title)}`,
      );
    }
  } finally {
    await browser.close();
  }
  return problems;
}

/** Step 4: `npm run learn` with no node_modules and no network, on 127.0.0.1, and (with `chromium`) b-1 in the browser. */
export async function serves(
  dir,
  { chromium = true, deadlineMs = 10_000 } = {},
) {
  const problems = nodeModules(dir).map((p) => `${p}: node_modules`);
  if (problems.length) return { ok: false, problems };
  const work = realpathSync(mkdtempSync(join(tmpdir(), "quest-proof-net-")));
  const preload = join(work, "offline.mjs");
  const log = join(work, "net.log");
  writeFileSync(preload, OFFLINE);
  writeFileSync(log, "");
  const offline = "http://127.0.0.1:9";
  const env = {
    ...process.env,
    HTTP_PROXY: offline,
    HTTPS_PROXY: offline,
    ALL_PROXY: offline,
    http_proxy: offline,
    https_proxy: offline,
    npm_config_offline: "true",
    npm_config_update_notifier: "false",
    NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
    QUEST_PROOF_NET_LOG: log,
  };
  let note;
  try {
    let app;
    try {
      app = await startLearn(dir, { env, deadlineMs });
    } catch (error) {
      problems.push(
        ...`${error instanceof Error ? error.message : error}`
          .trimEnd()
          .split("\n"),
      );
    }
    if (app) {
      note = `listening at ${app.url} after ${String(Math.round(app.ms))} ms`;
      try {
        const health = await fetch(`${app.url}/api/health`, {
          signal: AbortSignal.timeout(5_000),
        });
        if (health.status !== 200)
          problems.push(`GET /api/health answered ${String(health.status)}`);
        if (chromium) {
          const course = JSON.parse(
            readFileSync(join(dir, "learn/course.json"), "utf8"),
          );
          const title = course.lessons.find((l) => l.id === "b-1")?.title;
          if (!title) problems.push("learn/course.json has no b-1");
          else problems.push(...(await loadsLesson(app.url, title, app.link)));
        }
      } catch (error) {
        problems.push(error instanceof Error ? error.message : String(error));
      } finally {
        const stopped = await app.stop();
        if (!WINDOWS) problems.push(...stopProblems(stopped));
      }
    }
    problems.push(
      ...readFileSync(log, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => `went off loopback: ${l}`),
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return { ok: problems.length === 0, problems, note };
}

const STEPS = [
  [1, "the Starter project's and the Checks' tests pass"],
  [2, "every Check fails on the fresh copy"],
  [3, "every Check passes after the replay"],
  [4, "npm run learn serves offline and Chromium loads a Lesson"],
  [5, "the tree's contents and layout"],
  [6, "a second build gives identical bytes"],
];

const skip = (reason) => ({
  ok: true,
  skipped: true,
  problems: [],
  note: reason,
});

async function timed(fn) {
  const began = performance.now();
  try {
    return { ...(await fn()), ms: performance.now() - began };
  } catch (error) {
    return {
      ok: false,
      problems: [error instanceof Error ? error.message : String(error)],
      ms: performance.now() - began,
    };
  }
}

/**
 * Step 6's second build: `npm run build` again in this repo, so the second
 * copy is assembled from fresh output and a non-deterministic build shows up.
 */
export function rebuild(repoRoot) {
  const run = spawnSync("npm", ["run", "build"], {
    cwd: repoRoot,
    encoding: "utf8",
    shell: WINDOWS,
  });
  if (run.status === 0) return { ok: true, problems: [] };
  const tail = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim().split("\n");
  return {
    ok: false,
    problems: [
      `the second npm run build exited ${String(run.status)}`,
      ...tail.slice(-5),
    ],
  };
}

/** The proof's last line and whether it failed. */
export function verdict(results) {
  const failed = results.filter((r) => !r.ok).map((r) => r.n);
  if (failed.length)
    return { failed: true, line: `proof: FAILED (steps ${failed.join(", ")})` };
  if (results.some((r) => r.skipped || r.partial))
    return { failed: false, line: "proof: PARTIAL (not a full proof)" };
  return {
    failed: false,
    line: `proof: ${String(results.length)} of ${String(results.length)} passed`,
  };
}

/**
 * Runs every step and prints its result. `steps` replaces any step function
 * (the tests' seam); `log` receives each line. Sets process.exitCode to 1 when
 * a step failed, and returns the per-step results.
 */
export async function runProof({
  repoRoot,
  skipChecksTests = false,
  anyClaude = false,
  keep = false,
  chromium = true,
  inputs,
  writeNotices,
  solutionsDir,
  steps = {},
  log = console.log,
}) {
  const fn = {
    assemble: assembleTemplate,
    rebuild,
    starterTests,
    checksTests,
    freshFails,
    replayPasses,
    serves,
    treeProblems,
    lessonsFailThenPass,
    ...steps,
  };
  // A course whose Lessons lay their own files (Fix-It, in the live tree)
  // has no Starter project: steps 2 and 3 lay each Lesson with the app's
  // own lay and a stub `claude`.
  const fixIt = sourceLayout(repoRoot) === "lessons";
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), "quest-proof-")));
  const a = join(tmp, "a");
  const b = join(tmp, "b");
  const results = new Map();
  try {
    let assembled = null;
    try {
      const options = { repoRoot, inputs, writeNotices };
      const { ref } = await fn.assemble({ ...options, outDir: a });
      const snapA = snapshot(a);
      const rebuilt = await timed(() => fn.rebuild(repoRoot));
      await fn.assemble({ ...options, outDir: b });
      assembled = { ref, snapA, snapB: snapshot(b), rebuilt };
      log(`proof: the Practice template at ${ref}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.set(5, { ok: false, problems: message.split("\n"), ms: 0 });
      for (const n of [1, 2, 3, 4, 6])
        results.set(n, skip("the template did not assemble"));
    }
    if (assembled) {
      results.set(
        5,
        await timed(() => {
          const problems = fn.treeProblems(a);
          return { ok: problems.length === 0, problems };
        }),
      );
      let prepared = true;
      try {
        prepareCopy(a);
      } catch (error) {
        prepared = false;
        const reason = `the copy is not a git repository: ${error instanceof Error ? error.message : error}`;
        results.set(1, { ok: false, problems: [reason], ms: 0 });
        for (const n of [2, 3]) results.set(n, skip(reason));
      }
      if (prepared && fixIt) {
        // No Starter project, and the guide's Checks' tests are written for
        // its own course's Checks, which the live tree replaces: the
        // course's own tests run from the repository, outside the tree.
        results.set(
          1,
          skip(
            "no Starter project, and the course's Checks are tested from the repository: node --test courses/real-world/test/",
          ),
        );
        const began = performance.now();
        let both;
        try {
          both = await fn.lessonsFailThenPass({
            repoRoot,
            copy: a,
            solutionsDir,
          });
        } catch (error) {
          const problems = [
            error instanceof Error ? error.message : String(error),
          ];
          both = {
            fresh: { ok: false, problems },
            replay: { ok: false, problems },
          };
        }
        const ms = performance.now() - began;
        results.set(2, { ...both.fresh, ms });
        results.set(3, {
          ...both.replay,
          partial: Boolean(both.replay.note),
          ms,
        });
      } else if (prepared) {
        results.set(
          1,
          await timed(async () => {
            const starter = await fn.starterTests(a);
            const checks = skipChecksTests
              ? skip("the Checks' tests skipped (--skip-checks-tests)")
              : await fn.checksTests(repoRoot);
            return {
              ok: starter.ok && checks.ok,
              partial: Boolean(checks.skipped),
              problems: [
                ...starter.problems.map((p) => `starter: ${p}`),
                ...checks.problems.map((p) => `checks: ${p}`),
              ],
              note: checks.skipped ? checks.note : undefined,
            };
          }),
        );
        results.set(2, await timed(() => fn.freshFails(a)));
        results.set(
          3,
          await timed(async () => {
            const r = await fn.replayPasses({
              repoRoot,
              copy: a,
              solutionsDir,
              anyClaude,
            });
            return { ...r, partial: Boolean(r.note) };
          }),
        );
      }
      results.set(4, await timed(() => fn.serves(b, { chromium })));
      results.set(
        6,
        await timed(() => {
          const { rebuilt } = assembled;
          if (!rebuilt.ok) return { ...rebuilt, ok: false };
          const differ = sameBytes(assembled.snapA, assembled.snapB);
          return {
            ok: differ.length === 0,
            problems: differ.map((p) => `${p} differs`),
          };
        }),
      );
    }
    const ordered = STEPS.map(([n, name]) => ({ n, name, ...results.get(n) }));
    for (const r of ordered) {
      const mark = r.ok ? (r.skipped ? "SKIP" : "PASS") : "FAIL";
      log(
        `${mark} ${String(r.n)} ${r.name} (${String(Math.round(r.ms ?? 0))} ms)`,
      );
      if (r.note) log(`    note: ${r.note}`);
      for (const p of r.problems) log(`    ${p}`);
    }
    if (keep) log(`proof: kept the copies in ${tmp}`);
    const { failed, line } = verdict(ordered);
    log(line);
    if (failed) process.exitCode = 1;
    return ordered;
  } finally {
    if (!keep) rmSync(tmp, { recursive: true, force: true });
  }
}

async function main() {
  const usage =
    "Usage: npm run proof -- [--skip-checks-tests] [--any-claude] [--keep]";
  let parsed;
  try {
    parsed = parseArgs({
      options: {
        "skip-checks-tests": { type: "boolean" },
        "any-claude": { type: "boolean" },
        keep: { type: "boolean" },
      },
    });
  } catch (error) {
    console.error(`${error.message}\n${usage}`);
    process.exit(2);
  }
  const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
  await runProof({
    repoRoot,
    skipChecksTests: Boolean(parsed.values["skip-checks-tests"]),
    anyClaude: Boolean(parsed.values["any-claude"]),
    keep: Boolean(parsed.values.keep),
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
