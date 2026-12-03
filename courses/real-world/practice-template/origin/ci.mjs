// @ts-check
// The practice origin's stand-in for a workflow run: the review workflow's
// `Run the tests` step, run on the bare origin's machine, which is the
// Learner's own. On each push of a branch, git runs this as the origin's
// post-receive hook; it checks the pushed commit out into a temporary
// folder, runs `node --test` there (what `npm test` runs in this project)
// with no variable of the Learner's shell, and keeps the result as a note
// on the commit, in `refs/notes/runs`, numbered as GitHub numbers runs: a
// failed run names each failing test with the first line of its error.
// A step that needs GitHub or a key, such as Claude's review, doesn't run
// here: a run stops after the tests. Nothing here reaches the network.
//
//   node ci.mjs post-receive              git's hook: "<old> <new> <ref>" lines on stdin
//   node ci.mjs run <commit> <event...>   one run, as the origin's seed does
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ZERO = /^0+$/;
const LIMIT = 300_000;
// Who writes the notes: no identity of the Learner's.
const IDENTITY = {
  GIT_AUTHOR_NAME: 'Practice CI',
  GIT_AUTHOR_EMAIL: 'ci@example.invalid',
  GIT_COMMITTER_NAME: 'Practice CI',
  GIT_COMMITTER_EMAIL: 'ci@example.invalid',
};

/**
 * git in the bare origin at `gitDir`, with only the variables a run needs.
 * @param {string} gitDir
 * @param {string[]} args
 * @param {Record<string, string>} [env]
 */
function git(gitDir, args, env = {}) {
  const run = spawnSync('git', ['--git-dir', gitDir, ...args], {
    encoding: 'utf8',
    env: { ...base(), GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null', GIT_CONFIG_NOSYSTEM: '1', ...IDENTITY, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (run.status !== 0) throw new Error(`git ${args[0]} failed: ${(run.stderr || '').trim()}`);
  return run.stdout;
}

/** The variables a run keeps: the PATH to find node and git, and the temporary folder. */
function base() {
  /** @type {Record<string, string>} */
  const env = { PATH: process.env.PATH ?? '', NO_COLOR: '1' };
  for (const name of ['TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'ComSpec', 'PATHEXT', 'WINDIR']) {
    const value = process.env[name];
    if (value !== undefined) env[name] = value;
  }
  return env;
}

/** The longest reason a run's note keeps for one test. */
const REASON_MAX = 160;

/**
 * The first line of a failing test's error, as the TAP reporter writes it
 * in the test's YAML block: a `|-` block, or one quoted line. A regular
 * expression's "Input:" is left off, as the note doesn't quote the input.
 * @param {string[]} lines the TAP report's lines
 * @param {number} at the index of the line after the test's `not ok`
 * @param {number} indent the `not ok` line's indent
 */
function reasonAt(lines, at, indent) {
  const key = `${' '.repeat(indent + 2)}error: `;
  for (let i = at; i < lines.length; i += 1) {
    const line = /** @type {string} */ (lines[i]);
    if (/^\s*(?:not ok|ok) \d+ /.test(line) || /^\s*# Subtest: /.test(line)) return '';
    if (!line.startsWith(key)) continue;
    let value = line.slice(key.length);
    if (value === '|-') value = (lines[i + 1] ?? '').trim();
    else {
      const quoted = /^(['"`])(.*)\1$/.exec(value);
      const inner = quoted?.[2] ?? '';
      if (quoted?.[1] === '"') {
        // A double-quoted value may hold escapes such as \t: JSON decodes them,
        // and one JSON can't read is kept as it is written.
        try {
          value = String(JSON.parse(value));
        } catch {
          value = inner;
        }
      } else if (quoted) value = inner.replace(/\\(['"`\\])/g, '$1');
    }
    value = value.replace(/\s*Input:$/, '').trim();
    return value.length > REASON_MAX ? `${value.slice(0, REASON_MAX - 1)}…` : value;
  }
  return '';
}

/**
 * The failing tests in a TAP report, without the files they're in: each
 * test's name and the first line of its error.
 * @param {string} tap
 * @returns {{ name: string, reason: string }[]}
 */
export function failuresOf(tap) {
  /** @type {{ name: string, reason: string }[]} */
  const failed = [];
  const lines = tap.split(/\r?\n/);
  lines.forEach((line, i) => {
    const m = /^(\s*)not ok \d+ - (.+?)(?:\s+#.*)?$/.exec(line);
    const name = m?.[2];
    if (!m || !name || /\.[cm]?js$/.test(name) || failed.some((f) => f.name === name)) return;
    failed.push({ name, reason: reasonAt(lines, i + 1, (m[1] ?? '').length) });
  });
  return failed;
}

/**
 * Runs the tests on `commit` of the bare origin at `gitDir`, keeps the run's
 * note on the commit, and returns it.
 * @param {string} gitDir
 * @param {string} commit
 * @param {string} event what started the run, as its note says: "started by hand", "push to main"
 */
export function runOnce(gitDir, commit, event) {
  const sha = git(gitDir, ['rev-parse', '--verify', `${commit}^{commit}`]).trim();
  const counter = join(gitDir, 'ci-runs');
  let number = 1;
  try {
    number = Number(readFileSync(counter, 'utf8').trim()) + 1 || 1;
  } catch {
    // The first run.
  }
  writeFileSync(counter, `${number}\n`);

  const dir = mkdtempSync(join(tmpdir(), 'practice-ci-'));
  let passed = false;
  /** @type {{ name: string, reason: string }[]} */
  let failures = [];
  let trouble = '';
  try {
    const tree = join(dir, 'tree');
    const home = join(dir, 'home');
    mkdirSync(home);
    const index = { GIT_INDEX_FILE: join(dir, 'index') };
    git(gitDir, ['read-tree', sha], index);
    mkdirSync(tree);
    git(gitDir, ['--work-tree', tree, 'checkout-index', '-a'], index);
    const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap'], {
      cwd: tree,
      encoding: 'utf8',
      env: { ...base(), HOME: home, USERPROFILE: home },
      timeout: LIMIT,
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    });
    passed = run.status === 0;
    failures = failuresOf(run.stdout ?? '');
    if (run.error || run.signal) trouble = `The tests didn't finish (${run.signal ?? run.error?.message}).`;
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }

  const outcome = passed ? 'success' : 'failure';
  const lines = [`Run ${number} · ${event} · ${outcome}`];
  if (passed) lines.push('Run the tests: passed.');
  else {
    lines.push('Run the tests: failed.');
    if (trouble) lines.push(trouble);
    for (const { name, reason } of failures.slice(0, 5)) {
      lines.push(`  ✖ ${name}`);
      if (reason) lines.push(`    ${reason}`);
    }
    if (failures.length > 5) lines.push(`  and ${failures.length - 5} more`);
  }
  const note = lines.join('\n');
  git(gitDir, ['notes', '--ref=runs', 'append', '-m', note, sha]);
  return { number, sha, passed, failures, note };
}

/** git's post-receive hook: one run for each branch a push moved. */
function postReceive() {
  const gitDir = resolve(process.env.GIT_DIR ?? '.');
  const lines = readFileSync(0, 'utf8').split('\n').filter(Boolean);
  for (const line of lines) {
    const [, next = '', ref = ''] = line.split(' ');
    if (ZERO.test(next) || !ref.startsWith('refs/heads/')) continue;
    const branch = ref.slice('refs/heads/'.length);
    const run = runOnce(gitDir, next, `push to ${branch}`);
    process.stdout.write(`${run.note.replace(/^Run (\d+)/, `Run $1 on ${run.sha.slice(0, 7)}`)}\n`);
  }
  process.stdout.write('Read every run beside its commit: git fetch, then git log --notes=runs\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, commit, ...event] = process.argv.slice(2);
  if (mode === 'post-receive') postReceive();
  else if (mode === 'run' && commit) process.stdout.write(`${runOnce(resolve(process.env.GIT_DIR ?? '.'), commit, event.join(' ') || 'started by hand').note}\n`);
  else {
    process.stderr.write('usage: node ci.mjs post-receive | run <commit> <event>\n');
    process.exit(2);
  }
}
