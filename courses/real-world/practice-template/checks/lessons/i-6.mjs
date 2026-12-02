// @ts-check
// Bring in a second reviewer (the real-world course, Intermediate lesson 4).
// The check reads the back-office-reviewer subagent the Learner keeps in
// .claude/agents/: its name and description, which Claude Code needs to load
// it, and its tools, read-only ones only, since a missing tools line gives
// it every tool. It runs the tests the Learner added or changed in test/
// twice, on the project as it is and on a copy whose other files are put
// back as the copy's first commit had them, so the reviewer's finding, a
// pickup time that has passed, is proved by a test that fails before the
// fix and passes after it. And it runs every test, as `npm test` does.
// Which agent the session ran, and what it reported, are the host's to
// record, so the files are all this check reads.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { flag, frontmatter } from '../frontmatter.mjs';
import { quote } from './bakery.mjs';
import { runNodeTests } from './node-tests.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */
/** @import { TestRun } from './node-tests.mjs' */

export const title = 'Bring in a second reviewer';

export const AGENT = '.claude/agents/back-office-reviewer.md';
export const ORDERS = 'api/orders.js';
export const ORDER_TESTS = 'test/orders.test.js';
const NAME = 'back-office-reviewer';
const READ_ONLY = ['Read', 'Grep', 'Glob'];

/** @param {string | string[] | undefined} v */
const one = (v) => (Array.isArray(v) ? v.join(' ') : (v ?? '')).trim();

// A `tools:` value as Claude Code reads it: a comma list or a YAML list,
// each name without its `(...)` specifier.
/** @param {string | string[] | undefined} v */
const toolsOf = (v) =>
  (Array.isArray(v) ? v : (v ?? '').split(','))
    .map((t) => t.replace(/\(.*\)$/s, '').trim())
    .filter(Boolean);

/** The line of `text`, from 1, that starts with `key:` in its frontmatter. @param {string} text @param {string} key */
const lineOf = (text, key) => text.split(/\r?\n/).findIndex((l) => l.startsWith(`${key}:`)) + 1;

/** @type {Item} */
export const readOnly = {
  text: '`.claude/agents/back-office-reviewer.md` may only read: its tools are Read, Grep and Glob',
  check(repo) {
    const text = repo.read(AGENT);
    if (text === null) return `There's no \`${AGENT}\` yet. Ask Claude to create the back-office-reviewer subagent in this project.`;
    const fm = frontmatter(text);
    if (!fm) return `\`${AGENT}\` must start with its frontmatter between two lines of dashes: \`name:\`, \`description:\` and \`tools:\`.`;
    const name = one(fm.fields.name);
    if (name !== NAME) return name ? `\`${AGENT}\` names the agent \`${name}\`, so a request for back-office-reviewer won't find it. Write \`name: ${NAME}\`.` : `\`${AGENT}\` has no \`name:\`. Write \`name: ${NAME}\` in its frontmatter.`;
    if (!one(fm.fields.description)) return `\`${AGENT}\` has no \`description:\`, and Claude Code loads no agent without one. Say what it checks and when to use it.`;
    const tools = fm.fields.tools === undefined || flag(fm.fields.tools) !== undefined ? [] : toolsOf(fm.fields.tools);
    if (tools.length === 0 || tools.includes('*')) return 'With no `tools:` line the reviewer gets every tool the main session has, Edit and Bash included, so it could change what it reviews. Give it `tools: Read, Grep, Glob`.';
    const extra = tools.find((t) => !READ_ONLY.includes(t));
    if (extra) {
      const does = extra.startsWith('mcp__') ? 'reach outside the project' : ['Bash', 'PowerShell'].includes(extra) ? 'run commands, and change files with them' : 'change what it reviews';
      return `Line ${lineOf(text, 'tools')} of \`${AGENT}\` gives the reviewer \`${extra}\`, so it could ${does}. A reviewer reports and the main session makes the change: keep it to Read, Grep and Glob.`;
    }
    return true;
  },
};

// The project's tests, as `npm test` (node --test, no arguments) finds them
// under test/: every .js, .mjs and .cjs file there.
/** @param {string} dir @param {string} [rel] @returns {string[]} */
function testFiles(dir, rel = 'test') {
  /** @type {import('node:fs').Dirent[]} */
  let entries;
  try {
    entries = readdirSync(join(dir, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    const path = `${rel}/${e.name}`;
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : testFiles(dir, path);
    return /\.[cm]?js$/.test(e.name) ? [path] : [];
  });
}

/** A file as the copy's first commit holds it, or null when it held none. @param {Repo} repo @param {string} root @param {string} path */
function atStart(repo, root, path) {
  try {
    return execFileSync('git', ['show', `${root}:./${path}`], { cwd: repo.dir, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    return null;
  }
}

/**
 * What the Learner changed since the copy's first commit, as paths from
 * the project: the tests, and every other file; or null when git can't say.
 * @param {Repo} repo
 */
function changes(repo) {
  try {
    const root = repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).at(-1);
    if (!root) return null;
    const tracked = repo.gitLocal('diff', '--name-only', '--no-renames', root).split('\n').filter(Boolean).map((p) => repo.local(p));
    const untracked = repo.git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean);
    const paths = [...new Set([...tracked, ...untracked])].filter((p) => !p.startsWith('../'));
    const isTest = (/** @type {string} */ p) => p.startsWith('test/') && /\.[cm]?js$/.test(p);
    return { root, tests: paths.filter(isTest), code: paths.filter((p) => !p.startsWith('test/')) };
  } catch {
    return null;
  }
}

// Folders a copy keeps that the project's tests never read.
const NOT_COPIED = new Set(['.git', 'node_modules', '.practice']);

/**
 * Runs `files` on a copy of the project whose files outside test/ are put
 * back as the first commit had them, so the Learner's tests meet the code
 * before the fix.
 * @param {Repo} repo
 * @param {string} root
 * @param {string[]} code
 * @param {string[]} files
 * @returns {TestRun}
 */
function runBefore(repo, root, code, files) {
  const dir = mkdtempSync(join(tmpdir(), 'bakery-before-'));
  try {
    cpSync(repo.dir, dir, { recursive: true, filter: (src) => !NOT_COPIED.has(src.slice(repo.dir.length + 1).split(/[\\/]/)[0] ?? '') });
    for (const path of code) {
      const was = atStart(repo, root, path);
      if (was === null) rmSync(join(dir, path), { force: true, recursive: true });
      else {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), was);
      }
    }
    return runNodeTests(dir, files);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A test's place in its run: its suites and name. @param {{ name: string, suites: string[] }} t */
const id = (t) => [...t.suites, t.name].join(' > ');

// The names a test file gives its tests, `test('...')` and `it('...')`, for
// a hint that names the Learner's own test.
const NAMED = /\b(?:test|it)\s*\(\s*(['"`])((?:(?!\1)[^\\]|\\.)*)\1/g;
/** @param {string | null} text */
const namesIn = (text) => new Set([...(text ?? '').matchAll(NAMED)].map((m) => m[2] ?? ''));

// A test's message as a hint quotes it: its first line, without the colon
// that introduces the values Node prints under it.
/** @param {string} message */
const firstLine = (message) => quote((message.split('\n')[0] ?? '').replace(/:\s*$/, ''));

/** @type {Item} */
export const proved = {
  text: "a test of the reviewer's finding, a pickup time that has passed, fails before the fix and passes after it",
  check(repo) {
    const changed = changes(repo);
    if (changed === null) return "The check can't read the copy's history with git, so it can't run your tests on the code as it was. Run `git log` yourself and read what it prints.";
    const { root, tests, code } = changed;
    // The code the Learner changed, where a fix can be.
    const fixed = code.filter((p) => /\.[cm]?js$/.test(p));
    if (tests.length === 0) {
      if (fixed.length) return `\`${fixed.includes(ORDERS) ? ORDERS : fixed[0]}\` has changed, but no test in \`test/\` has, so nothing shows the reviewer's finding failing before the fix. Add the test "a pickup time that has passed is refused" to \`${ORDER_TESTS}\`, and see it fail on the code as it was.`;
      return `No test in \`test/\` has changed yet. Prove the reviewer's finding first: add a test to \`${ORDER_TESTS}\` that sends a pickup time that has passed, and see it fail before you change \`createOrder\` in \`${ORDERS}\`.`;
    }
    const after = runNodeTests(repo.dir, tests);
    if (!after.started) return `${after.error} Run \`npm test\` yourself and read what it prints.`;
    const failing = after.tests.find((t) => t.status === 'fail');
    if (failing) {
      const why = `${failing.at ? ` (${failing.at})` : ''}${failing.message ? `: ${firstLine(failing.message)}` : ''}`;
      if (!fixed.length) return `The test "${quote(failing.name)}" fails${why}. That's the finding seen failing, before any fix: now make \`createOrder\` in \`${ORDERS}\` refuse a pickup time that has passed, and run \`npm test\` again.`;
      return `The test "${quote(failing.name)}" fails with your change${why}. Read what it expected, and what \`createOrder\` in \`${ORDERS}\` gave.`;
    }
    const before = runBefore(repo, root, code, tests);
    if (!before.started) return `${before.error} Run \`npm test\` yourself and read what it prints.`;
    const failedBefore = new Set(before.tests.filter((t) => t.status === 'fail').map(id));
    // A test file that couldn't load before the fix fails as a test named by its path.
    const unloaded = before.tests.some((t) => t.status === 'fail' && tests.some((f) => t.name.endsWith(f)));
    if (after.passed && after.tests.some((t) => t.status === 'pass' && (unloaded || failedBefore.has(id(t))))) return true;
    const start = namesIn(atStart(repo, root, ORDER_TESTS)?.toString('utf8') ?? null);
    const added = tests.flatMap((f) => [...namesIn(repo.read(f))]).find((n) => !start.has(n));
    const which = added === undefined ? 'Your test' : `The test "${quote(added)}"`;
    return `${which} passes on \`${ORDERS}\` as it was before the fix too, so it never showed the finding failing. Send an order for a slot \`data/slots.json\` has, such as 08:00 on Saturday 14 November, with \`now\` later that morning: before the fix it's saved, so the test fails there, and with the fix it passes.`;
  },
};

/** @type {Item} */
export const passing = {
  text: '`npm test` passes',
  check(repo) {
    const run = runNodeTests(repo.dir, testFiles(repo.dir));
    if (!run.started) return `${run.error} Run \`npm test\` yourself and read what it prints.`;
    const failed = run.tests.find((t) => t.status === 'fail');
    if (failed) return `\`npm test\` fails: "${quote(failed.name)}"${failed.at ? ` (${failed.at})` : ''}${failed.message ? `: ${firstLine(failed.message)}` : ''}.`;
    if (!run.passed) return '`npm test` exits with an error, though no test failed. Run it yourself and read the last lines it prints.';
    return true;
  },
};

/** @type {Item[]} */
export const items = [readOnly, proved, passing];
