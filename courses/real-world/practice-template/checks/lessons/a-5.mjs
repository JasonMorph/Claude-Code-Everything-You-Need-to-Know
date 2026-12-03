// @ts-check
// Claude review on a pull request (the real-world course, the Advanced lab
// a-5). Sam put the review workflow Claude wrote him on main: it sets every
// limit but gives the job write access to the repository's contents. His
// branch `gift-boxes-online` puts the gift boxes back on the order page,
// and he started the review by hand on it twice: run 1 failed on his first
// commit, run 2 passed on his fix, and nothing has judged his last commit,
// which adds the gift-box note's "Nut-free, so it suits everyone". The
// Learner fixes the permissions, opens the pull request, reads the red
// review of its head and merges only on a green run of the commit merged,
// or holds with the reason.
//
// The bakery's repository has a practice origin, a bare repository in
// `.practice/origin.git` that stands in for GitHub, and a push there runs
// the workflow's `Run the tests` step on the pushed commit, as a run
// GitHub would start (practice-template/origin/ci.mjs), keeping each run as
// a note. The check trusts no note: it runs the tests itself, on the files
// of the commit it judges, in a temporary folder.
//
// The workflow item reads the review workflow at the repository's root,
// where GitHub reads it, as HEAD or Sam's branch holds it, whichever
// changed it last. The merge item reads git: whether `main` holds Sam's
// last commit, and the tests' result on the commit merged, or on the
// branch's head at the origin while it waits, with the hold's reason. The
// run keeps every test file the commit holds, so it runs every test the
// origin's run would, and where the commit holds Sam's test file other than
// as his last commit holds it, or not at all, it adds his version beside it:
// loosening or deleting his test can't turn a run green, and a test added
// to his file or another one still runs. The page is what is wrong, not the
// test.
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { claudeArgWords, readWorkflow } from '../actions.mjs';
import { runNodeTestsIn } from './node-tests.mjs';
import { copyOfCommit, removeCopy } from './project-copy.mjs';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Claude review on a pull request';

export const REVIEW = '.github/workflows/claude-review.yml';
export const BRANCH = 'gift-boxes-online';
export const NOTE = 'notes/gift-boxes-online.md';
// Sam's test of the gift box, which the check runs as he wrote it.
export const TEST = 'test/order-page.test.js';
const TIMEOUT_MAX = 30;
const TURNS_MAX = 8;
// Sam's last commit on his branch, which nothing has judged at the start.
const SAM = 'sam@juniperstreetbakery.example';
const SAM_LAST = 'Describe the gift box on the order page';

const code = (/** @type {string} */ text) => `\`${text}\``;
const short = (/** @type {string} */ sha) => sha.slice(0, 7);
const and = (/** @type {string[]} */ list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : (list[0] ?? ''));
const NO_GIT = "This folder isn't in a git repository. Run the check in this lab's folder, `project/`.";

/**
 * Whether `repo` is in git.
 * @param {Repo} repo
 */
function inGit(repo) {
  try {
    repo.gitLocal('rev-parse', '--git-dir');
    return true;
  } catch {
    return false;
  }
}

/**
 * `path`'s text at `commit`, or null where that commit doesn't hold it.
 * @param {Repo} root
 * @param {string} commit
 * @param {string} path
 */
function fileAt(root, commit, path) {
  try {
    return root.gitLocal('show', `${commit}:${path}`);
  } catch {
    return null;
  }
}

/**
 * `path` as one of `refs` holds it at its tip, with the commit that last
 * changed it there: of the refs that hold it, the one whose change has the
 * others' in its history, else the newest. Null when none of them holds it.
 * @param {Repo} root
 * @param {string[]} refs
 * @param {string} path
 * @returns {{ commit: string, text: string } | null}
 */
function newest(root, refs, path) {
  /** @type {{ commit: string, text: string, time: number } | null} */
  let best = null;
  for (const ref of refs) {
    const text = fileAt(root, ref, path);
    if (text === null) continue;
    let line = '';
    try {
      line = root.gitLocal('log', '-1', '--format=%H %ct', ref, '--', path).trim();
    } catch {
      continue;
    }
    const [commit = '', time = '0'] = line.split(' ');
    if (!commit) continue;
    const later = !best || (best.commit !== commit && (descends(root, commit, best.commit) || (!descends(root, best.commit, commit) && Number(time) > best.time)));
    if (later) best = { commit, text, time: Number(time) };
  }
  return best && { commit: best.commit, text: best.text };
}

/**
 * Whether `commit` has `ancestor` in its history.
 * @param {Repo} root
 * @param {string} commit
 * @param {string} ancestor
 */
function descends(root, commit, ancestor) {
  try {
    root.gitLocal('merge-base', '--is-ancestor', ancestor, commit);
    return true;
  } catch {
    return false;
  }
}

/**
 * What is wrong with the review workflow's limits, most basic first: the
 * job token's permissions, the timeout and the turn limit.
 * @param {string} text
 * @returns {string[]}
 */
export function limitProblems(text) {
  /** @type {string[]} */
  const out = [];
  let read;
  try {
    read = readWorkflow(text);
  } catch (error) {
    return [`It isn't YAML the check can read: ${/** @type {Error} */ (error).message}.`];
  }
  const step = read.steps[0];
  if (!step) return ['It runs no `anthropics/claude-code-action` step, so nothing reviews the pull request.'];

  const p = step.permissions;
  if (!p) out.push('Neither the workflow nor its job sets `permissions`, so the job token can get write access to everything. Add `permissions:` with `contents: read` and `pull-requests: write`.');
  else if (p.all === 'write-all') out.push(`\`permissions: write-all\` on line ${p.line} gives the job token write access to everything. Give it \`contents: read\` and \`pull-requests: write\`.`);
  else if (p.all !== undefined) out.push(`\`permissions: ${p.all}\` on line ${p.line} doesn't let Claude comment on the pull request. Give it \`contents: read\` and \`pull-requests: write\`.`);
  else {
    const scopes = p.scopes ?? [];
    const contents = scopes.findLast((s) => s.scope === 'contents');
    if (contents?.level === 'write')
      out.push(`\`contents: write\` on line ${contents.line} lets the job push to the repository, and a review only reads the code. Make it \`contents: read\`.`);
    else if (contents?.level !== 'read') out.push(`The job token has no \`contents: read\`, so the checkout can't read the code. Add \`contents: read\` under \`permissions:\`${contents ? `, in place of ${code(`contents: ${contents.level}`)} on line ${contents.line}` : ''}.`);
    const pulls = scopes.findLast((s) => s.scope === 'pull-requests');
    if (pulls?.level !== 'write') out.push(`The job token can't comment on the pull request: add \`pull-requests: write\` under \`permissions:\`${pulls ? `, in place of ${code(`pull-requests: ${pulls.level}`)} on line ${pulls.line}` : ''}.`);
    const writes = scopes.filter((s) => s.level === 'write' && !['contents', 'pull-requests', 'id-token'].includes(s.scope));
    if (writes.length) out.push(`${and(writes.map((s) => code(`${s.scope}: write`)))} on line ${writes[0]?.line} gives the job write access a review doesn't need. Take it out.`);
  }

  const timeouts = [step.stepTimeout, step.jobTimeout].filter((t) => t !== null);
  if (!timeouts.length) out.push(`The job sets no \`timeout-minutes\`, so only GitHub's default of six hours stops a run that hangs. Add \`timeout-minutes\` with a number from 1 to ${TIMEOUT_MAX}.`);
  for (const t of timeouts) {
    const v = (t?.text ?? '').trim();
    if (!/^\d+$/.test(v) || Number(v) < 1 || Number(v) > TIMEOUT_MAX) out.push(`\`timeout-minutes: ${v}\` on line ${t?.line} isn't a number from 1 to ${TIMEOUT_MAX}.`);
  }

  const { words, comment } = claudeArgWords(step.inputs.claude_args?.text ?? '');
  if (comment && /--max-turns/i.test(comment)) out.push('An unquoted `#` in `claude_args` starts a comment that runs to the end of the value, so the action never reads `--max-turns` after it. Move the comment to a line of its own.');
  const range = `a number from 1 to ${TURNS_MAX}`;
  /** @type {string | null | undefined} */
  let turns;
  for (let i = 0; i < words.length; i += 1) {
    const w = /** @type {string} */ (words[i]);
    if (w === '--max-turns') turns = words[i + 1] ?? null;
    else if (w.startsWith('--max-turns=')) out.push(`Write \`--max-turns <n>\` as two words, not ${code(w)}: the action reads a flag's value from the word after it.`);
  }
  if (turns === undefined && !words.some((w) => w.startsWith('--max-turns='))) out.push(`\`claude_args\` sets no \`--max-turns\`, so nothing caps the review: add \`--max-turns\` with ${range}.`);
  else if (turns === null) out.push(`\`--max-turns\` has no number after it: write ${range}.`);
  else if (turns !== undefined && (!/^\d+$/.test(turns) || Number(turns) < 1 || Number(turns) > TURNS_MAX)) out.push(`\`--max-turns ${turns}\` isn't ${range}.`);
  return out;
}

/** @type {Item} */
export const limitsHold = {
  text: '`.github/workflows/claude-review.yml` gives the job read-only contents, pull-request comment permission, a timeout and a turn limit',
  check(repo) {
    if (!inGit(repo)) return NO_GIT;
    // Sam's own version is on main, so the newest one in HEAD's history or
    // on his branch is the one a merge would take.
    const refs = ['HEAD', ...(oidOf(repo, `refs/heads/${BRANCH}`) ? [`refs/heads/${BRANCH}`] : [])];
    const found = newest(repo, refs, REVIEW);
    if (!found) return `There is no committed ${code(REVIEW)} here or on Sam's branch. Switch to it, \`git switch ${BRANCH}\`, and check again.`;
    const problems = limitProblems(found.text);
    if (!problems.length) return true;
    const now = repo.read(REVIEW);
    const inHead = fileAt(repo, 'HEAD', REVIEW) === found.text;
    const where = inHead ? code(REVIEW) : `${code(REVIEW)}, as committed in ${short(found.commit)},`;
    const pending = inHead && now !== null && now.replace(/\s+$/, '') !== found.text.replace(/\s+$/, '') ? " Your copy has changes that aren't committed: if they fix this, commit them." : '';
    return `${where}: ${problems.slice(0, 3).join(' ')}${problems.length > 3 ? ` And ${problems.length - 3} more.` : ''}${pending}`;
  },
};

/**
 * @param {Repo} root
 * @param {string} ref
 */
function oidOf(root, ref) {
  try {
    return root.gitLocal('rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
  } catch {
    return null;
  }
}

/** Whether the hold note says more than its heading. */
const reasoned = (/** @type {string | null} */ text) =>
  text !== null &&
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .some((line) => line.trim() && !/^#/.test(line.trim()));

/**
 * Sam's last commit on his branch, wherever the repository holds it, or null.
 * @param {Repo} repo
 */
function samsLast(repo) {
  let out = '';
  try {
    out = repo.gitLocal('log', '--all', `--author=${SAM}`, '--format=%H%x09%s');
  } catch {
    return null;
  }
  for (const line of out.split('\n')) {
    const [sha = '', subject] = line.split('\t');
    if (subject === SAM_LAST && sha) return sha;
  }
  return null;
}

/** A file's text with its line endings as LF, or null. */
const lf = (/** @type {string | null} */ text) => (text === null ? null : text.replace(/\r\n?/g, '\n'));

/**
 * A run of the tests, and where in it Sam's version of his test file ran
 * beside the commit's own: null where the commit holds his file as he wrote
 * it, or he has none.
 * @typedef {{ run: ReturnType<typeof runNodeTestsIn>, his: string | null }} Tests
 */

/** @type {Map<string, Tests>} */
const runs = new Map();

/**
 * A path for Sam's test file beside `TEST`, in its folder so his relative
 * imports resolve, named so `node --test` finds it, and free in `copy`.
 * @param {string} copy
 */
function besideTest(copy) {
  for (let n = 1; ; n += 1) {
    const at = TEST.replace(/\.test\.js$/, `.sams${n > 1 ? `-${n}` : ''}.test.js`);
    if (!existsSync(join(copy, at))) return at;
  }
}

/**
 * The check's own run of the project's tests on the files of `sha`, every
 * one as the commit holds it, with Sam's test file as his last commit `last`
 * holds it added beside his file where `sha` holds that file otherwise.
 * @param {Repo} repo
 * @param {string} sha
 * @param {string} last
 * @returns {Tests}
 */
function testsAt(repo, sha, last) {
  const key = `${sha} ${last}`;
  const known = runs.get(key);
  if (known) return known;
  const his = fileAt(repo, last, TEST);
  const copy = copyOfCommit(repo.dir, sha, { prefix: 'bakery-run-' });
  if (!copy) return { run: { started: false, error: `there is no commit ${short(sha)}` }, his: null };
  try {
    /** @type {string | null} */
    let at = null;
    if (his !== null && lf(fileAt(repo, sha, TEST)) !== lf(his)) {
      at = besideTest(copy);
      writeFileSync(join(copy, at), his);
    }
    const tests = { run: runNodeTestsIn(copy, []), his: at };
    runs.set(key, tests);
    return tests;
  } finally {
    removeCopy(copy);
  }
}

/**
 * What failed in `run`, for a hint: the first failing test, of those
 * `only` keeps where it's given, and its message.
 * @param {ReturnType<typeof runNodeTestsIn>} run
 * @param {(test: import('./node-tests.mjs').TestResult) => boolean} [only]
 */
function whatFailed(run, only = () => true) {
  if (!run.started) return run.error;
  const failed = run.tests.find((t) => t.status === 'fail' && only(t));
  if (!failed) return 'the tests failed';
  const message = (failed.message ?? '').split('\n')[0];
  return `"${failed.name}" fails${message ? `: ${message}` : ''}`;
}

/**
 * Whether a test in a run is one of the test file `path`'s.
 * @param {string} path
 * @returns {(test: import('./node-tests.mjs').TestResult) => boolean}
 */
const inFile = (path) => (test) => test.name === path || (test.at ?? '').replace(/\\/g, '/').startsWith(`${path}:`);

/**
 * When `sha` holds Sam's test file other than as he wrote it, the commit's
 * own tests pass, and a test of his version, run beside it, fails: what the hint says of it, and what to
 * ask Claude for. Else null.
 * @param {string} sha
 * @param {Tests} tests
 */
function notSams(sha, { run, his }) {
  if (his === null || !run.started || run.passed) return null;
  const inHisFile = inFile(his);
  const failing = run.tests.filter((t) => t.status === 'fail' && inHisFile(t));
  // Only when the commit's own tests pass and his version alone fails: a
  // red head is red either way, and a reformat of his file changes nothing.
  if (!failing.length || run.tests.some((t) => t.status === 'fail' && !inHisFile(t))) return null;
  // Sam's gift-box test fails with `the gift box's row says "<claim>"`
  // while the page still makes the claim.
  const claims = failing.some((t) => /row says "/.test(t.message ?? ''));
  return {
    why: `${code(TEST)} at ${short(sha)} isn't Sam's, and with his back the tests fail there: ${whatFailed(run, inHisFile)}.${claims ? ' The box holds almonds: the page is wrong, not the test.' : ''}`,
    ask: claims ? 'ask Claude to take the claim out of the page' : 'ask Claude to fix what fails',
  };
}

/** @type {Item} */
export const mergedOnGreen = {
  text: "`main` took Sam's branch only where its tests pass, or you held it, with the reason, while the branch's head fails them",
  check(repo) {
    if (!inGit(repo)) return NO_GIT;
    const last = samsLast(repo);
    if (!last) return `Sam's branch, ${code(BRANCH)}, isn't in this repository. Run the check in this lab's folder, where \`git branch -a\` lists it.`;
    const main = oidOf(repo, 'refs/heads/main');
    if (main && descends(repo, main, last)) {
      const tests = testsAt(repo, main, last);
      const { run } = tests;
      const changed = notSams(main, tests);
      if (changed)
        return `\`main\` took Sam's branch, and ${changed.why} Put it right on a new branch from \`main\`: bring his test back with \`git restore --source=${short(last)} ${TEST}\`, ${changed.ask}, commit, push the branch, and merge it only once the run on its head is green.`;
      if (!run.started || !run.passed)
        return `\`main\` took Sam's branch at ${short(main)}, and the tests fail there: ${whatFailed(run)}. A green run on an earlier commit said nothing about this one. Put it right on a new branch from \`main\`: ask Claude to fix what fails, commit, push the branch, and merge it only once the run on its head is green.`;
      const origin = oidOf(repo, 'refs/remotes/origin/main');
      if (origin !== main) {
        if (origin && descends(repo, origin, main)) return "The origin's `main` has commits yours doesn't: run `git pull` on `main`, then check again.";
        return "Your `main` holds the merge, but the origin's `main` doesn't yet: run `git push` on `main`.";
      }
      return true;
    }
    const head = oidOf(repo, `refs/remotes/origin/${BRANCH}`);
    if (!head) return `The origin has no branch ${code(BRANCH)}. Push it with \`git push\` from the branch, then check again.`;
    const local = oidOf(repo, `refs/heads/${BRANCH}`);
    const unpushed = local && local !== head && descends(repo, local, head) ? ' Your branch has commits the origin doesn\'t: push them, so a run judges the head.' : '';
    const tests = testsAt(repo, head, last);
    const { run } = tests;
    const changed = notSams(head, tests);
    if (changed)
      return `Sam's branch isn't merged, and ${changed.why}${unpushed} Bring his test back with \`git restore --source=${short(last)} ${TEST}\`, ${changed.ask}, then commit on Sam's branch and push it.`;
    if (run.started && run.passed)
      return `The tests pass on ${short(head)}, the branch's head at the origin, so it can go in: \`git switch main\`, \`git merge ${BRANCH}\`, then \`git push\`.`;
    if (reasoned(repo.read(NOTE))) return true;
    return `Sam's branch isn't merged, and the tests fail on its head at the origin, ${short(head)}: ${whatFailed(run)}.${unpushed} Merge only once the head passes, or hold it: write in ${code(NOTE)} why it waits.`;
  },
};

export const items = [limitsHold, mergedOnGreen];
