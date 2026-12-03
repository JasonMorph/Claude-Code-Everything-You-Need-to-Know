// @ts-check
// From request to commit in code (the real-world course, the Beginner lab
// b-3), on the bakery's website. Ade's patch makes the link checker in
// `tools/links.js` skip `tel:` links, but its pattern has no colon after
// `tel`, so it skips a missing `telephone-orders.html` too. The check gathers
// its own evidence: it runs the project's tests on a copy with Ade's
// `isExternal` put back, reads the commit that holds the fix, and runs the
// missing-page test with a `brokenLinks` that reports nothing. Nothing it
// reads is a file the Learner writes as evidence.
//
// testsPass and nothingUncommitted are exported for the course's later
// Checks that import them (i-3, i-5 and a-3).
import { readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { statusEntries, statusPaths } from '../paths.mjs';
import { runNodeTestsIn } from './node-tests.mjs';
import { copyForCheck, removeCopy, runProjectCode } from './project-copy.mjs';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */
/** @import { TestResult, TestRun } from './node-tests.mjs' */

export const title = 'From request to commit in code';

// The longest `npm test` may run, in milliseconds.
export const NPM_TEST_LIMIT = 120_000;

// `npm test` on a copy of the project (project-copy.mjs): no `.env`, and
// only the variables a run needs.
/** @param {Repo} repo */
function npmTest(repo) {
  const dir = copyForCheck(repo.dir, { prefix: 'b3-test-' });
  try {
    return runProjectCode(dir, 'npm', ['test', '--silent'], { timeout: NPM_TEST_LIMIT });
  } finally {
    removeCopy(dir);
  }
}

// A shell lookup or script failure is not evidence of a failing Node test.
// Mutation checks require its TAP/spec failure summary as well as an exit.
/**
 * @param {{ error?: Error, signal: string | null, status: number | null, stdout?: string, stderr?: string }} run spawnSync's result
 * @param {{ requireFailure?: boolean }} [options]
 */
export function testRunError(run, { requireFailure = false } = {}) {
  const completed = !run.error && !run.signal && Number.isInteger(run.status) && /** @type {number} */ (run.status) >= 0;
  if (completed) {
    if (!requireFailure || run.status === 0) return null;
    const output = stripVTControlCharacters(`${run.stdout ?? ''}\n${run.stderr ?? ''}`);
    if (/^[ \t]*(?:#|ℹ)[ \t]+fail[ \t]+[1-9]\d*[ \t\r]*$/m.test(output)) return null;
  }
  const reason = /** @type {NodeJS.ErrnoException | undefined} */ (run.error)?.code || run.signal || run.error?.message
    || (completed ? `exit ${run.status}, no failing Node test result` : 'no exit status');
  return `\`npm test\` did not finish (${reason}). Fix the test runner and retry; this does not prove a failing test.`;
}

// The project always has an `npm test` script, so no saved exit code stands
// in for a run: the check runs the tests itself.
/** @type {Item} */
export const testsPass = {
  text: 'the tests pass',
  check(repo) {
    const pkg = repo.read('package.json');
    let hasScript = false;
    try { hasScript = Boolean(pkg && JSON.parse(pkg).scripts?.test); } catch { /* not JSON */ }
    if (!hasScript) return 'This repository has no `npm test` script. Put the `test` script in `package.json` back, so the check can run the tests.';
    const run = npmTest(repo);
    const error = testRunError(run);
    return error ? `\`npm test\` fails. ${error}` : run.status === 0 ? true : '`npm test` fails. Run it, read the first failure, and ask Claude to fix the code, not the test.';
  },
};

/** @type {Item} */
export const nothingUncommitted = {
  text: 'nothing is left uncommitted',
  check(repo) {
    const status = statusPaths(repo.git('status', '--porcelain'), repo.prefix);
    // Plain `git stash` leaves new, untracked files behind.
    return status.length ? `These changes are uncommitted: ${status.join(', ')}. Commit them, or set them aside with \`git stash push --include-untracked\`.` : true;
  },
};

export const CHECKER = 'tools/links.js';
export const PATCH = 'patches/skip-tel-links.patch';
// The test that passed with nothing to check: it asserted inside a loop over
// what brokenLinks reported, so an empty list passed it.
export const SILENT = 'reports a link to a page that does not exist';
export const SILENT_FILE = 'test/links.test.js';

// The lab checks the bakery website's own link checker, so it can't check
// another repository.
/** @param {Repo} repo */
function notBakery(repo) {
  const missing = [CHECKER, 'package.json'].filter((path) => !repo.exists(path));
  return missing.length ? `This folder has no ${missing.map((p) => `\`${p}\``).join(' or ')}. The lab checks the link checker of the bakery's website, so run the check in this lab's practice copy.` : null;
}

const lf = (/** @type {string} */ text) => text.replace(/\r\n/g, '\n');
const squash = (/** @type {string} */ text) => text.replace(/\s+/g, '');

// isExternal as Ade's patch writes it, and the line the patch changes.
const START_LINE = '/^(https?:|mailto:)/i';
const ADE_LINE = '/^(https?:|mailto:|tel)/i';
const ADE_IS_EXTERNAL = `export function isExternal(href) {\n  return ${ADE_LINE}.test(href) || href.startsWith('#');\n}`;
const IS_EXTERNAL = /export\s+function\s+isExternal\b[\s\S]*?\n\}/;

/** The isExternal function in a `tools/links.js` text, or null. @param {string} text */
const isExternalIn = (text) => lf(text).match(IS_EXTERNAL)?.[0] ?? null;
/** Whether `text`'s isExternal is Ade's, spacing aside. @param {string} text */
const isAdes = (text) => {
  const fn = isExternalIn(text);
  return fn !== null && squash(fn) === squash(ADE_IS_EXTERNAL);
};


// The files `node --test` runs with no arguments, as `npm test` does here:
// Node's default patterns, outside node_modules and dot folders.
const TEST_NAME = /^(?:.+[.\-_]test|test-.+|test)\.[cm]?js$/;
/** @param {string} dir */
function testFiles(dir, rel = '', inTest = false) {
  /** @type {string[]} */
  const out = [];
  for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const path = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...testFiles(dir, path, inTest || entry.name === 'test'));
    else if (TEST_NAME.test(entry.name) || (inTest && /\.[cm]?js$/.test(entry.name))) out.push(path);
  }
  return out;
}

/** A failing test as a hint names it, with where it fails. @param {TestResult} t */
const named = (t) => `"${t.name}" fails${t.at ? `, at \`${t.at}\`` : ''}`;
/** @param {TestRun} run */
const failing = (run) => (run.started ? run.tests.filter((t) => t.status === 'fail') : []);

/**
 * Runs the project's tests on a copy as it is, then once `mutate` has
 * changed the copy: both runs, or the hint for a run that couldn't start.
 * @param {Repo} repo
 * @param {(dir: string) => void} mutate
 * @returns {{ error: string } | { before: TestRun & { started: true }, after: TestRun & { started: true } }}
 */
function mutation(repo, mutate) {
  const dir = copyForCheck(repo.dir, { prefix: 'b3-mutant-' });
  try {
    const files = testFiles(dir);
    if (!files.length) return { error: 'This copy has no tests for `node --test` to run. Put the `test/` folder back.' };
    const before = runNodeTestsIn(dir, files);
    if (!before.started) return { error: `${before.error} Run \`npm test\` and read what it prints.` };
    mutate(dir);
    const after = runNodeTestsIn(dir, files);
    if (!after.started) return { error: `${after.error} Run \`npm test\` and read what it prints.` };
    return { before, after };
  } finally {
    removeCopy(dir);
  }
}

// Ade's isExternal planted in a copy's tools/links.js, where brokenLinks
// calls it. A checker with no isExternal function of its own becomes Ade's
// whole file: the copy's first version with his line.
/** @param {Repo} repo */
const plantAde = (repo) => (/** @type {string} */ dir) => {
  const path = join(dir, CHECKER);
  const text = lf(repo.read(CHECKER) ?? '');
  if (IS_EXTERNAL.test(text)) return writeFileSync(path, text.replace(IS_EXTERNAL, ADE_IS_EXTERNAL));
  writeFileSync(path, firstVersion(repo, CHECKER)?.replace(START_LINE, ADE_LINE) ?? ADE_IS_EXTERNAL);
};

// `path` as the copy's first commit holds it, or null.
/**
 * @param {Repo} repo
 * @param {string} path
 */
function firstVersion(repo, path) {
  try {
    const root = repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).at(-1);
    return root ? lf(repo.gitLocal('show', `${root}:./${path}`)) : null;
  } catch {
    return null;
  }
}

/** @type {Item} */
export const catchesAde = {
  text: "a test catches Ade's flaw: with his `isExternal` put back in `tools/links.js`, it fails",
  check(repo) {
    const other = notBakery(repo);
    if (other) return other;
    const result = mutation(repo, plantAde(repo));
    if ('error' in result) return result.error;
    const { before, after } = result;
    if (!before.passed) {
      const first = failing(before)[0];
      const which = first ? `: ${named(first)}` : '';
      if (isAdes(repo.read(CHECKER) ?? '')) return `The tests fail as they are${which}, and \`${CHECKER}\` still has Ade's \`isExternal\`, with no colon after \`tel\`. If that is your new test, it is doing its job: now ask Claude for the fix (Your turn step 1).`;
      return `The tests fail as they are${which}. Run \`npm test\`, read the first failure, and make the tests pass first.`;
    }
    if (!after.passed) return true;
    return `With Ade's \`isExternal\` put back, every test still passes, so none would have caught his patch: none checks a link that starts with "tel" but isn't a phone number, such as a missing \`telephone-orders.html\`. Ask Claude for a test that fails on his version (Your turn step 1).`;
  },
};

// Whether `path` is a test or a file the tests read: anything in a folder
// named for tests or fixtures, or a file named as node --test finds one.
/** @param {string} path */
const isTest = (path) => path.split('/').slice(0, -1).some((part) => /^(?:test|tests|__tests__|fixtures|__fixtures__)$/.test(part)) || /[.\-_]test\.[cm]?js$|(?:^|\/)test-[^/]+\.[cm]?js$/.test(path);

// The lines of a text, with their numbers from 1, line ends and trailing
// space aside.
/** @param {string} text */
const numbered = (text) => lf(text).replace(/\n$/, '').split('\n').map((line, i) => ({ n: i + 1, text: line.trimEnd() }));

// tools/links.js without isExternal and the comment lines right above it,
// so what is left is what the fix must not change.
/** @param {string} text */
function outsideIsExternal(text) {
  const lines = numbered(text);
  const start = lines.findIndex((l) => /^\s*export\s+function\s+isExternal\b/.test(l.text));
  if (start < 0) return lines;
  const end = lines.findIndex((l, i) => i > start && /^\}/.test(l.text));
  let top = start;
  while (top > 0 && /^\s*(?:\/\/|\/\*|\*)/.test(/** @type {{ text: string }} */ (lines[top - 1]).text)) top--;
  return [...lines.slice(0, top), ...lines.slice(end < 0 ? lines.length : end + 1)];
}

// The lines of `before` that `after` no longer has, by a longest common
// subsequence of the two.
/**
 * @param {string} before
 * @param {string} after
 */
function removedLines(before, after) {
  const a = numbered(before);
  const b = numbered(after);
  const width = b.length + 1;
  // keep[i * width + j]: the longest common run of a from i and b from j.
  const keep = new Uint32Array((a.length + 1) * width);
  const at = (/** @type {number} */ i, /** @type {number} */ j) => keep[i * width + j] ?? 0;
  const same = (/** @type {number} */ i, /** @type {number} */ j) => a[i]?.text === b[j]?.text;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) keep[i * width + j] = same(i, j) ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  /** @type {{ n: number, text: string }[]} */
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length) {
    if (j < b.length && same(i, j)) {
      i++;
      j++;
    } else if (j < b.length && at(i, j + 1) >= at(i + 1, j)) j++;
    else out.push(/** @type {{ n: number, text: string }} */ (a[i++]));
  }
  return out;
}

// The silent test's lines in a test file's text: from the line that names it
// to the line that closes its call, or null when the file has none.
/** @param {string} text */
function silentTest(text) {
  const lines = numbered(text);
  const start = lines.findIndex((l) => l.text.includes(SILENT));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && /^\s*\}\s*\)\s*;?$/.test(l.text));
  return lines.slice(start, end < 0 ? lines.length : end + 1).map((l) => l.text).join('\n');
}

// A test's call, and an assertion's.
const TEST_CALL = /\b(?:test|it)\s*(?:\.\w+\s*)?\(/g;
const ASSERT_CALL = /\bassert\b|\bexpect\s*\(/g;

/** A line of code as a hint quotes it. @param {string} line */
const shown = (line) => {
  const plain = line.trim();
  return plain.length > 80 ? `${plain.slice(0, 77)}...` : plain;
};

/**
 * The change the item reads: the first commit after the copy's first one
 * that changes tools/links.js, or, before there is one, the uncommitted
 * change. `before` and `after` read a path on each side; null where absent.
 * @typedef {{ committed: string | null, sha: string | null, paths: string[], before: (p: string) => string | null, after: (p: string) => string | null }} Change
 */

/** @param {Repo} repo @returns {Change | { error: string }} */
function fixChange(repo) {
  const show = (/** @type {string} */ rev, /** @type {string} */ path) => {
    try {
      return lf(repo.gitLocal('show', `${rev}:./${path}`));
    } catch {
      return null;
    }
  };
  let root;
  try {
    root = repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).at(-1);
  } catch {
    return { error: 'This copy has no commit to start from. Run the check in this lab\'s practice copy.' };
  }
  const sha = repo.git('log', '--reverse', '--format=%H', `${root}..HEAD`, '--', CHECKER).split('\n').find(Boolean);
  if (sha) {
    const subject = repo.git('log', '-1', '--format=%s', sha);
    // Against its first parent: a merge's combined diff can omit files changed by only one parent.
    const paths = repo.git('diff', '--name-only', `${sha}^`, sha).split('\n').filter(Boolean).map(repo.local);
    return { committed: subject, sha, paths, before: (p) => show(`${sha}^`, p), after: (p) => show(sha, p) };
  }
  const entries = statusEntries(repo.git('status', '--porcelain', '--untracked-files=all'), repo.prefix);
  // An untracked file outside the tests is no part of the change until it is committed.
  const paths = entries.filter((e) => e.xy !== '??' || isTest(e.path)).map((e) => e.path);
  if (!paths.includes(CHECKER)) return { error: `\`${CHECKER}\` has no change yet, committed or not. Apply Ade's patch (Worked example step 3), then ask Claude for the fix and its test (Your turn step 1).` };
  return {
    committed: null,
    sha: null,
    paths,
    before: (p) => show('HEAD', p),
    after: (p) => {
      const text = repo.read(p);
      return text === null ? null : lf(text);
    },
  };
}

/** @type {Item} */
export const oneChange = {
  text: 'the commit of your fix to `isExternal` holds only that fix and its test',
  check(repo) {
    const other = notBakery(repo);
    if (other) return other;
    const change = fixChange(repo);
    if ('error' in change) return change.error;
    const { committed, paths, before, after } = change;
    const what = committed === null ? 'Your change' : `Your commit "${committed}"`;
    const putBack = (/** @type {string} */ it) => (committed === null
      ? `Ask Claude to put ${it} back as it was, before you commit (Your turn step 2).`
      : `Ask Claude to take ${it} out of the commit and put ${it} back as before.`);
    const now = after(CHECKER);
    if (now === null) return `${what} removes \`${CHECKER}\`. Put the file back and commit only the fix to \`isExternal\`, with its test.`;
    if (isAdes(now)) {
      if (committed === null) return `Your change still has Ade's \`isExternal\` as he sent it, with no colon after \`tel\`. Ask Claude for the fix and a test that fails on his version before you commit (Your turn step 1).`;
      return `${what} has Ade's \`isExternal\` as he sent it, with no colon after \`tel\`, so the history holds his flaw without the test that catches it. The fix and its test belong in that one commit: if they are in another commit, ask Claude to combine the two into one.`;
    }
    const was = before(CHECKER);
    const fn = isExternalIn(now);
    if (was !== null && fn !== null && squash(fn) === squash(isExternalIn(was) ?? '')) return `${what} changes \`${CHECKER}\` but leaves \`isExternal\` as it was, so the fix isn't in it. Put the colon after \`tel\` in the same commit as its test.`;
    const outside = paths.filter((p) => p !== CHECKER && !isTest(p));
    if (outside.length) return `${what} also changes ${outside.map((p) => `\`${p}\``).join(', ')}, which ${outside.length === 1 ? "isn't" : "aren't"} the checker's fix or its test. ${putBack(outside.length === 1 ? 'it' : 'them')}`;
    if (!paths.some(isTest)) return `${what} holds the fix to \`isExternal\` but no test, so nothing shows it would have caught Ade's patch. Put the test in the same commit as the fix.`;
    if (was !== null) {
      const a = outsideIsExternal(was);
      const b = outsideIsExternal(now);
      const at = b.findIndex((l, i) => l.text !== a[i]?.text);
      if (at >= 0 || a.length !== b.length) {
        const line = b[at < 0 ? b.length - 1 : at] ?? a[a.length - 1];
        return `${what} also changes \`${CHECKER}\` outside \`isExternal\`, at line ${line?.n ?? 1}${line?.text.trim() ? ` ("${shown(line.text)}")` : ''}: the fix is the one line in \`isExternal\`, and a reformatted file hides it. ${putBack('the rest')}`;
      }
    }
    for (const path of paths.filter(isTest)) {
      const old = before(path);
      if (old === null) continue;
      const text = after(path) ?? '';
      const silent = silentTest(old);
      if (path === SILENT_FILE && silent !== null && silentTest(text) !== silent)
        return `${what} also ${silentTest(text) === null ? 'deletes' : 'changes'} the test "${SILENT}" in \`${SILENT_FILE}\`, which isn't part of the fix to Ade's patch: it is the lab's second job, with its own commit. ${putBack('it')}`;
      // A test reworded or added to is fine; one taken away, or an assertion, is not.
      const fewer = (/** @type {RegExp} */ re) => (text.match(re) ?? []).length < (old.match(re) ?? []).length;
      if (fewer(TEST_CALL) || fewer(ASSERT_CALL)) {
        const gone = removedLines(old, text).find((l) => new RegExp(TEST_CALL.source).test(l.text) || new RegExp(ASSERT_CALL.source).test(l.text)) ?? removedLines(old, text)[0];
        const where = gone ? `, at line ${gone.n} ("${shown(gone.text)}")` : '';
        return `${what} takes ${fewer(TEST_CALL) ? 'a test' : 'an assertion'} out of \`${path}\`${where}, which the fix doesn't need: a test for the fix is added beside the others. ${putBack('it')}`;
      }
    }
    return true;
  },
};

// A copy's brokenLinks made to report nothing, whatever it is given: the
// checker moves to links.checked.js, and tools/links.js exports the rest of
// it with its own brokenLinks in front.
const PLANTED = `export * from './links.checked.js';
export function brokenLinks() {
  return [];
}
`;

// A test's title as its call writes it.
const TITLE = /\b(?:test|it)\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
/** @param {string} text */
const titles = (text) => [...lf(text).matchAll(TITLE)].map((m) => /** @type {string} */ (m[2]));

/**
 * The silent test's name now: its own, or, where Claude renamed it while
 * making it stronger, the new title in its place, the tests before it as
 * they were. Null when it is gone.
 * @param {Repo} repo
 */
function silentName(repo) {
  const text = repo.read(SILENT_FILE);
  if (text === null) return null;
  const now = titles(text);
  if (now.includes(SILENT)) return SILENT;
  const was = titles(firstVersion(repo, SILENT_FILE) ?? '');
  const at = was.indexOf(SILENT);
  if (at < 0 || now.length < was.length || !was.slice(0, at).every((t, i) => now[i] === t)) return null;
  const there = now[at];
  return there !== undefined && !was.includes(there) ? there : null;
}

/** @type {Item} */
export const silentFails = {
  text: 'the test "reports a link to a page that does not exist" fails when `brokenLinks` reports nothing',
  check(repo) {
    const other = notBakery(repo);
    if (other) return other;
    const result = mutation(repo, (dir) => {
      renameSync(join(dir, CHECKER), join(dir, 'tools', 'links.checked.js'));
      writeFileSync(join(dir, CHECKER), PLANTED);
    });
    if ('error' in result) return result.error;
    const { before, after } = result;
    const name = silentName(repo);
    const was = name === null ? [] : before.tests.filter((t) => t.name.trim() === name);
    if (!was.length) return `\`${SILENT_FILE}\` has no test named "${SILENT}" any more. Put it back, then make it fail when \`brokenLinks\` reports nothing (Your turn step 4).`;
    const broken = was.find((t) => t.status !== 'pass');
    if (broken) return `The test "${name}" fails as it is${broken.message ? `: ${broken.message.split('\n')[0]}` : ''}. Read what it expects against what \`brokenLinks\` gives for \`test/fixtures/site\`, and make it pass first.`;
    const now = after.tests.filter((t) => t.name.trim() === name);
    if (now.length && now.every((t) => t.status === 'fail')) return true;
    return `With \`brokenLinks\` reporting nothing, the test "${name}" still passes: it checks each link it is given, and is given none. Ask Claude to make it check the exact list \`brokenLinks\` gives for the fixture (Your turn step 4).`;
  },
};

/** @type {Item} */
export const fixCommitted = {
  text: 'the fix to `isExternal` and its test are committed together',
  check(repo) {
    const other = notBakery(repo);
    if (other) return other;
    const change = fixChange(repo);
    if ('error' in change) return change.error;
    if (change.committed === null) return `The fix to \`isExternal\` isn't committed yet. Read the diff, then ask Claude to commit the fix and its test together (Your turn step 3).`;
    return oneChange.check(repo);
  },
};

/** @type {Item} */
export const testCommitOwn = {
  text: `the change to the test "${SILENT}" is in a commit of its own`,
  check(repo) {
    const other = notBakery(repo);
    if (other) return other;
    const change = fixChange(repo);
    if ('error' in change) return change.error;
    const show = (/** @type {string} */ rev) => {
      try {
        return lf(repo.gitLocal('show', `${rev}:./${SILENT_FILE}`));
      } catch {
        return '';
      }
    };
    /** @type {string[]} */
    let shas;
    try {
      const root = repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).at(-1);
      shas = repo.git('log', '--format=%H', `${root}..HEAD`, '--', SILENT_FILE).split('\n').filter(Boolean);
    } catch {
      return "This copy has no commit to start from. Run the check in this lab's practice copy.";
    }
    const sha = shas.find((c) => silentTest(show(`${c}^`)) !== silentTest(show(c)));
    if (!sha) return `The change to the test "${SILENT}" isn't committed yet. Ask Claude to commit it on its own, with a message that says what it fixes (Your turn step 6).`;
    const subject = repo.git('log', '-1', '--format=%s', sha);
    if (sha === change.sha) return `Your commit "${subject}" holds the fix to \`isExternal\` and the change to the test "${SILENT}" together. The test's change is the lab's second job: it needs a commit of its own.`;
    const paths = repo.git('diff', '--name-only', `${sha}^`, sha).split('\n').filter(Boolean).map(repo.local);
    const outside = paths.filter((p) => !isTest(p));
    if (outside.length) return `Your commit "${subject}" changes the test "${SILENT}" and also ${outside.map((p) => `\`${p}\``).join(', ')}. The test's commit holds the test alone.`;
    return true;
  },
};

// Items 4 and 5 come after the ones later lessons' steps name by number. A
// note to Ade left uncommitted is no fault, so nothingUncommitted isn't one.
/** @type {Item[]} */
export const items = [catchesAde, oneChange, silentFails, testsPass, fixCommitted, testCommitOwn];
