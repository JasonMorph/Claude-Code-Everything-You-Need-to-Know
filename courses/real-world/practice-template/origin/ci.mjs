// @ts-check
// The practice origin's stand-in for a workflow run: the review workflow's
// `Run the tests` step, run on the bare origin's machine, which is the
// Learner's own. On each push of a branch, git runs this as the origin's
// post-receive hook; it checks the pushed commit out into a temporary
// folder, runs `node --test` there (what `npm test` runs in this project)
// with no variable of the Learner's shell, and keeps the result as a note
// on the commit, in `refs/notes/runs`, numbered as GitHub numbers runs.
// Claude's review step needs GitHub and a key, so a run here stops after
// the tests. Nothing here reaches the network.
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

/**
 * The failing tests' names in a TAP report, without the files they're in.
 * @param {string} tap
 */
export function failuresOf(tap) {
  /** @type {string[]} */
  const names = [];
  for (const line of tap.split(/\r?\n/)) {
    const m = /^\s*not ok \d+ - (.+?)(?:\s+#.*)?$/.exec(line);
    if (m && !/\.[cm]?js$/.test(m[1] ?? '') && !names.includes(m[1])) names.push(/** @type {string} */ (m[1]));
  }
  return names;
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
  /** @type {string[]} */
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
  if (passed) lines.push('Run the tests: passed. On GitHub, Claude\'s review runs next; this local run stops after the tests.');
  else {
    lines.push('Run the tests: failed, so no review ran on this commit.');
    if (trouble) lines.push(trouble);
    for (const name of failures.slice(0, 5)) lines.push(`  ✖ ${name}`);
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
