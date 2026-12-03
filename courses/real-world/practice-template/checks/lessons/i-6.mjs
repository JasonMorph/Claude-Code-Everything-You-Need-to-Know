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
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { flag, frontmatter } from '../frontmatter.mjs';
import { quote } from './bakery.mjs';
import { runNodeTests, runNodeTestsIn } from './node-tests.mjs';
import { copyForCheck, removeCopy } from './project-copy.mjs';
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
  const dir = copyForCheck(repo.dir, { prefix: 'bakery-before-' });
  try {
    for (const path of code) {
      const was = atStart(repo, root, path);
      if (was === null) rmSync(join(dir, path), { force: true, recursive: true });
      else {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), was);
      }
    }
    return runNodeTestsIn(dir, files);
  } finally {
    removeCopy(dir);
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

// A model smaller than the main session's: haiku or sonnet, by alias or name.
const SMALLER = /^["']?(?:haiku|sonnet|claude-(?:haiku|sonnet)[-a-z0-9.]*)["']?$/i;

/** @type {Item} */
export const smaller = {
  text: 'the reviewer runs on a smaller model: its `model:` is haiku or sonnet',
  check(repo) {
    const text = repo.read(AGENT);
    if (text === null) return `There's no \`${AGENT}\` yet. Ask Claude to create the back-office-reviewer subagent in this project.`;
    const fm = frontmatter(text);
    if (!fm) return `\`${AGENT}\` must start with its frontmatter between two lines of dashes.`;
    const model = one(fm.fields.model);
    if (!model) return `\`${AGENT}\` has no \`model:\` line, so the reviewer runs on the main session's model. A narrow job you check anyway needs less: set \`model: haiku\`.`;
    if (!SMALLER.test(model)) return `Line ${lineOf(text, 'model')} of \`${AGENT}\` says \`model: ${model}\`. Reading a short diff against its tests doesn't need it: use a smaller model, such as \`haiku\`.`;
    return true;
  },
};

export const LOG = 'notes/review-log.md';
const NOT_ACTED = /\bnot acted on\b|\bnot acting on\b|\bdid not act\b|\bdidn['’]t act\b|\bno action\b|\brejected\b|\bdismissed\b/i;
const ACTED = /(?<!\bnot )\bacted on\b|\bfixed\b|\baccepted\b/i;
const LABELS = /\blabels?\b|\bquantity box(?:es)?\b|\bscreen reader\b/i;
const PICKUP = /\bpickup\b|\bpassed\b|\bpast\b|\bslot\b/i;
const CITES = /\b[\w./-]+\.(?:js|html)\b|\btest\b/i;

/** @type {Item} */
export const logged = {
  text: '`notes/review-log.md` records each finding: the labels not acted on, the pickup time acted on, each with the line or test that decided it',
  check(repo) {
    const text = repo.read(LOG);
    if (text === null) return `There's no \`${LOG}\`. Write one line for each finding in \`notes/last-review.md\`: acted on or not acted on, and the line or test that decided it.`;
    const lines = text.split(/\r?\n/).map((l, i) => ({ l, n: i + 1 })).filter(({ l }) => l.trim() && !/^\s*#/.test(l));
    const labels = lines.find(({ l }) => LABELS.test(l));
    if (!labels) return `\`${LOG}\` has no line for finding 1, the quantity boxes' labels. Say whether you acted on it, and the line of \`back-office/app.js\` that decided it.`;
    if (!NOT_ACTED.test(labels.l)) return `\`${LOG}\` line ${labels.n} doesn't say finding 1 was not acted on: "${quote(labels.l.trim())}". Each box sits inside its own label in \`back-office/app.js\`, so the finding was wrong: write "not acted on", and why.`;
    if (!CITES.test(labels.l)) return `\`${LOG}\` line ${labels.n} says finding 1 was not acted on, but not what decided it. Name the file and line you read.`;
    const pickup = lines.find(({ l }) => PICKUP.test(l) && !LABELS.test(l));
    if (!pickup) return `\`${LOG}\` has no line for finding 2, the pickup time that has passed. Say it was acted on, and the test that proved it.`;
    if (NOT_ACTED.test(pickup.l) || !ACTED.test(pickup.l)) return `\`${LOG}\` line ${pickup.n} doesn't say finding 2 was acted on: "${quote(pickup.l.trim())}". Your test proved it and your fix closed it: write "acted on", and the test.`;
    if (!CITES.test(pickup.l)) return `\`${LOG}\` line ${pickup.n} says finding 2 was acted on, but not what proved it. Name the test in \`${ORDER_TESTS}\`.`;
    return true;
  },
};

export const SKILL = '.claude/skills/add-menu-item/SKILL.md';
const LEADS = /\bleads?\b|\bcit(?:e|es|ed)\b|\bopen (?:the|each)\b|\bcheck (?:each|every|the) (?:finding|line)\b|\bverify\b|\bbefore (?:you )?(?:chang|act|fix)/i;

/** @type {Item} */
export const inSkill = {
  text: 'the add-menu-item skill hands the diff to back-office-reviewer and treats what it reports as leads',
  check(repo) {
    const text = repo.read(SKILL);
    if (text === null) return `There's no \`${SKILL}\`. It's the procedure for a new item: put it back from your practice copy.`;
    const lines = (frontmatter(text)?.body ?? text).split(/\r?\n/);
    const step = lines.find((l) => l.includes(NAME));
    if (!step) return `\`${SKILL}\` doesn't name \`${NAME}\`, so Sam's runs of it are never reviewed. Add a last step that hands the diff to the reviewer.`;
    if (!LEADS.test(step)) return `\`${SKILL}\` names the reviewer, but not what to do with its report: "${quote(step.trim())}". Say its findings are leads: open the line it cites before changing anything.`;
    return true;
  },
};

/** @type {Item} */
export const decided = {
  text: 'every change to the form in `back-office/` is one the log says was acted on: no fix goes in that a finding and its check didn\'t decide',
  check(repo) {
    const changed = changes(repo);
    if (changed === null) return "The check can't read the copy's history with git, so it can't see what changed. Run `git status` yourself and read what it prints.";
    const form = changed.code.filter((p) => p.startsWith('back-office/'));
    if (!form.length) return true;
    const acted = (repo.read(LOG) ?? '').split(/\r?\n/).filter((l) => ACTED.test(l) && !NOT_ACTED.test(l));
    const undecided = form.find((p) => !acted.some((l) => l.includes(p)));
    if (!undecided) return true;
    return `\`${undecided}\` has changed, but no line of \`${LOG}\` says a finding was acted on there. A reviewer's findings are leads: a change nobody checked is an unreviewed fix. Put it back with \`git checkout -- ${undecided}\`, or log the finding, acted on, with the line or test that proved it.`;
  },
};

/** @type {Item[]} */
export const items = [readOnly, proved, passing, smaller, logged, decided, inSkill];
