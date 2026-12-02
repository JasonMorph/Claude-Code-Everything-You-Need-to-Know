// The a-5 lab's check against the work a Learner may leave in a new copy of
// the bakery's repository: the merge on a green run (the Canonical end), the
// hold with its reason, the near miss that merges after a green run on an
// earlier commit and its recovery, the untouched start, CRLF, Claude's first
// workflow and one mistake per limit. Each is played with real git, in a
// copy laid out as a practice copy is (project/ below the git root), with a
// bare repository as origin holding Sam's branch as origin.json seeds it,
// and GitHub's merge commit made as GitHub makes it. GitHub's runs come
// from a stand-in gh on PATH that answers `gh run list` from each test's
// state, as the Simulated GitHub does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, write, rootWrite } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const a5 = await import(pathToFileURL(join(checks, 'lessons/a-5.mjs')).href);
const [limitsHold, mergedOnGreen, secretGone] = a5.items;

// The lab's starting files, with the guide's inert names made live.
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const START = {};
const LESSON = join(COURSE, 'practice-template/lessons/a-5');
const walk = (rel = '', to = '') => {
  for (const e of readdirSync(join(LESSON, 'project', rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const live = RESTORE[e.name] ?? e.name;
    const t = to ? `${to}/${live}` : live;
    if (e.isDirectory()) walk(r, t);
    else START[t] = readFileSync(join(LESSON, 'project', r), 'utf8');
  }
};
walk();
const ORIGIN = JSON.parse(readFileSync(join(LESSON, 'origin.json'), 'utf8'));
const solution = (p) => readFileSync(join(COURSE, 'solutions/a-5', p), 'utf8');
const REVIEW = solution('.github/workflows/claude-review.yml');
const ORDER = solution('website/order.js');
const ROOT_REVIEW = '.github/workflows/claude-review.yml';
const BRANCH = 'gift-boxes-online';

// A stand-in gh: `gh run list --workflow <file> --json <fields>`, from the
// JSON file FAKE_GH_STATE names, or a failure FAKE_GH_FAIL names.
const bin = mkdtempSync(join(tmpdir(), 'fake-gh-'));
writeFileSync(
  join(bin, 'gh'),
  `#!/usr/bin/env node
const { readFileSync } = require('node:fs');
if (process.env.FAKE_GH_FAIL) { process.stderr.write(process.env.FAKE_GH_FAIL + '\\n'); process.exit(1); }
const state = JSON.parse(readFileSync(process.env.FAKE_GH_STATE, 'utf8'));
const a = process.argv.slice(2);
const opt = (k) => { const i = a.indexOf(k); return i === -1 ? undefined : a[i + 1]; };
if (a[0] === 'secret' && a[1] === 'list') {
  process.stdout.write((state.secrets ?? []).map((s) => s + '\\t2026-12-07T09:05:00Z\\n').join(''));
} else if (a[0] === 'run' && a[1] === 'list') {
  const runs = state.runs.filter((r) => r.file === opt('--workflow')).reverse();
  const fields = opt('--json').split(',');
  process.stdout.write(JSON.stringify(runs.map((r) => Object.fromEntries(fields.map((f) => [f, r[f]])))) + '\\n');
} else { process.stderr.write('unknown command\\n'); process.exit(1); }
`,
);
chmodSync(join(bin, 'gh'), 0o755);
writeFileSync(join(bin, 'package.json'), '{"type":"commonjs"}\n');
process.env.PATH = `${bin}:${process.env.PATH}`;
const STATE = join(bin, 'state.json');
/** GitHub's runs, oldest first, as the stand-in answers them until the next call. */
const github = (runs, secrets = []) => {
  delete process.env.FAKE_GH_FAIL;
  process.env.FAKE_GH_STATE = STATE;
  writeFileSync(STATE, JSON.stringify({ secrets, runs: runs.map((r, i) => ({ databaseId: i + 1, file: 'claude-review.yml', status: 'completed', ...r })) }));
};

const LEARNER = { GIT_AUTHOR_NAME: 'Practice Learner', GIT_AUTHOR_EMAIL: 'learner@example.invalid', GIT_COMMITTER_NAME: 'Practice Learner', GIT_COMMITTER_EMAIL: 'learner@example.invalid' };
const git = (dir, args, env = {}) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, ...LEARNER, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const head = (dir) => git(dir, ['rev-parse', 'HEAD']);
const commitAll = (dir, message) => {
  git(dir, ['add', '-A', '..']);
  git(dir, ['commit', '-q', '-m', message]);
  return head(dir);
};

/**
 * A fresh copy as the base lays it: the first commit on main, pushed to a
 * bare origin, then Sam's commit on main and his branch from origin.json,
 * on the origin and tracked in the copy, with the copy back on main.
 * Returns project/ and the branch's commits, oldest first.
 */
function start() {
  const dir = repo(START, { nested: true });
  const root = dirname(dir);
  const origin = mkdtempSync(join(tmpdir(), 'origin-'));
  git(origin, ['init', '-q', '--bare']);
  commitAll(dir, 'Start from the practice template');
  git(dir, ['branch', '-M', 'main']);
  git(dir, ['remote', 'add', 'origin', origin]);
  git(dir, ['push', '-q', '-u', 'origin', 'main']);
  const sam = [];
  for (const branch of ORIGIN.branches) {
    if (branch.name !== 'main') git(dir, ['switch', '-q', '-c', branch.name]);
    for (const c of branch.commits) {
      const [, name, email] = /^(.+) <(.+)>$/.exec(c.author);
      const who = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email };
      git(root, ['apply', join(LESSON, c.patch)]);
      git(root, ['add', '-A']);
      git(root, ['commit', '-q', '-m', c.message], who);
      if (branch.name === BRANCH) sam.push(head(dir));
    }
    git(dir, ['push', '-q', '-u', 'origin', branch.name]);
    if (branch.name !== 'main') git(dir, ['switch', '-q', 'main']);
  }
  return { dir, sam };
}

/** Sam's two runs, as origin.json seeds them: red on his first commit, green on his second. */
const samRuns = (sam) => [
  { headSha: sam[0], event: 'workflow_dispatch', conclusion: 'failure' },
  { headSha: sam[1], event: 'workflow_dispatch', conclusion: 'success' },
];

/** GitHub's merge of the pull request's head into main, then the Learner's pull. */
function githubMerge(dir, { number = 1, pull = true } = {}) {
  const branch = git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const origin = git(dir, ['remote', 'get-url', 'origin']);
  const work = mkdtempSync(join(tmpdir(), 'github-'));
  git(work, ['clone', '-q', origin, '.']);
  git(work, ['merge', '-q', '--no-ff', '-m', `Merge pull request #${number} from practice-learner/${branch}\n\nOffer the gift boxes online, reviewed by Claude`, `origin/${branch}`], { GIT_COMMITTER_NAME: 'GitHub', GIT_COMMITTER_EMAIL: 'noreply@github.com' });
  git(work, ['push', '-q', 'origin', 'main']);
  git(dir, ['fetch', '-q']);
  if (pull) {
    git(dir, ['switch', '-q', 'main']);
    git(dir, ['pull', '-q']);
  }
}

/**
 * The lab played through, each part replaceable: the review workflow the
 * Learner commits on Sam's branch, whether Claude takes the nut-free line
 * out before the merge, and whether GitHub merges. Returns project/, Sam's
 * commits, the runs and the branch's head.
 */
function lab({ review = REVIEW, fix = true, merge = true } = {}) {
  const { dir, sam } = start();
  git(dir, ['switch', '-q', BRANCH]);
  rootWrite(dir, { [ROOT_REVIEW]: review });
  const limited = commitAll(dir, 'Give the review job read-only contents');
  git(dir, ['push', '-q']);
  // gh pr create --fill starts run 3 on the head: red, the nut-free line.
  const runs = [...samRuns(sam), { headSha: limited, event: 'pull_request', conclusion: 'failure' }];
  let tip = limited;
  if (fix) {
    write(dir, { 'website/order.js': ORDER });
    tip = commitAll(dir, "Take out the gift box's nut-free line");
    git(dir, ['push', '-q']);
    runs.push({ headSha: tip, event: 'pull_request', conclusion: 'success' });
  }
  github(runs);
  if (merge) githubMerge(dir);
  return { dir, sam, runs, tip, limited };
}

const run = (item, dir) => item.check(openRepo(dir));

test('the Canonical end: the limits fixed on the branch, the merge on the commit run 4 judged', () => {
  const { dir } = lab();
  assert.equal(run(limitsHold, dir), true);
  assert.equal(run(mergedOnGreen, dir), true);
  assert.equal(run(secretGone, dir), true);
  assert.equal(git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']), 'main');
});

test('the secret still set after the merge is Not yet, with the command that deletes it', () => {
  const { dir, runs } = lab();
  github(runs, ['ANTHROPIC_API_KEY']);
  assert.equal(run(mergedOnGreen, dir), true);
  assert.equal(
    run(secretGone, dir),
    "`gh secret list` still shows `ANTHROPIC_API_KEY`, so the next pull request's review would run on your key. Delete it with `gh secret delete ANTHROPIC_API_KEY`, then delete the key itself on the Claude Console: deleting the secret leaves the key valid.",
  );
  // Another secret of the repository's is no concern of this lab's.
  github(runs, ['TILL_API_KEY']);
  assert.equal(run(secretGone, dir), true);
});

test('a valid hold: the head has no green run, and the note says why it waits', () => {
  const { dir, sam } = lab({ fix: false, merge: false });
  assert.equal(run(limitsHold, dir), true);
  const before = run(mergedOnGreen, dir);
  assert.match(before, /isn't merged, and the branch's head is [0-9a-f]{7}: run 3 on it ended with `failure`\. Run 2 was green on [0-9a-f]{7}, an earlier commit/);
  assert.ok(before.includes(sam[1].slice(0, 7)));
  write(dir, { 'notes/gift-boxes-online.md': "# Gift boxes online: hold or merge\n\nHold. Run 2 was green on Sam's fix, but run 3 on the head failed: the order page says the box is nut-free, and it holds almonds.\n" });
  assert.equal(run(mergedOnGreen, dir), true);
  // The same hold, back on main: the branch's head is still GitHub's.
  git(dir, ['stash', '-q']);
  git(dir, ['switch', '-q', 'main']);
  git(dir, ['stash', 'pop', '-q']);
  assert.equal(run(limitsHold, dir), true, "read from the branch, whose fix has main's version in its history");
  assert.equal(run(mergedOnGreen, dir), true);
});

test('a hold is no answer once the head has a green run: the check asks for the merge', () => {
  const { dir } = lab({ merge: false });
  write(dir, { 'notes/gift-boxes-online.md': '# Gift boxes online: hold or merge\n\nHold, to be safe.\n' });
  assert.match(run(mergedOnGreen, dir), /^Run 4 is green on [0-9a-f]{7}, the branch's head, so the pull request can go in: merge it with `gh pr merge --merge`/);
});

test("the near miss: merged on run 2's green, with the head's run 3 red, then put right in a second pull request", () => {
  const { dir, limited, runs } = lab({ fix: false });
  assert.equal(run(limitsHold, dir), true);
  const msg = run(mergedOnGreen, dir);
  assert.match(msg, new RegExp(`^GitHub merged at ${limited.slice(0, 7)}, and run 3 on it ended with \`failure\`\\. Run 2 was green on [0-9a-f]{7}, another commit: a green run says only that the commit it judged passed\\. Put it right in a new pull request`));
  git(dir, ['switch', '-q', '-c', 'gift-box-nut-claim']);
  write(dir, { 'website/order.js': ORDER });
  const fixed = commitAll(dir, "Take out the gift box's nut-free line");
  git(dir, ['push', '-q', '-u', 'origin', 'gift-box-nut-claim']);
  github([...runs, { headSha: fixed, event: 'pull_request', conclusion: 'failure' }]);
  githubMerge(dir, { number: 2, pull: false });
  git(dir, ['switch', '-q', 'main']);
  git(dir, ['pull', '-q']);
  assert.match(run(mergedOnGreen, dir), /^GitHub merged at [0-9a-f]{7}, and run 4 on it ended with `failure`/);
  github([...runs, { headSha: fixed, event: 'pull_request', conclusion: 'success' }]);
  assert.equal(run(mergedOnGreen, dir), true);
});

test('a green run started by hand on the merged commit is no review of the pull request', () => {
  const { dir, sam, limited } = lab({ fix: false, merge: false });
  github([...samRuns(sam), { headSha: limited, event: 'pull_request', conclusion: 'failure' }, { headSha: limited, event: 'workflow_dispatch', conclusion: 'success' }]);
  githubMerge(dir);
  assert.match(run(mergedOnGreen, dir), /^GitHub merged at [0-9a-f]{7}, and run 3 on it ended with `failure`\. Run 2 was green on [0-9a-f]{7}, another commit/);
  github([...samRuns(sam), { headSha: limited, event: 'workflow_dispatch', conclusion: 'success' }]);
  assert.match(run(mergedOnGreen, dir), /^GitHub merged at [0-9a-f]{7}, and no review of the pull request has run on it: run 3, green on it, was started by hand, not by the pull request\. Run 2 was green on/);
});

test('the untouched start: Claude\'s workflow gives the job contents: write, and nothing has run on the head', () => {
  const { dir, sam } = start();
  github(samRuns(sam));
  assert.match(run(limitsHold, dir), /^`\.\.\/\.github\/workflows\/claude-review\.yml`: `contents: write` on line 6 lets the job push to the repository, and a review only reads the code\. Make it `contents: read`\.$/);
  assert.match(run(mergedOnGreen, dir), /isn't merged, and the branch's head is [0-9a-f]{7}: nothing has run on it\. Run 2 was green on [0-9a-f]{7}, an earlier commit, which says nothing about the head\. Merge only once a run on the head is green, or hold it: write in `notes\/gift-boxes-online\.md` why it waits\.$/);
  assert.ok(run(mergedOnGreen, dir).includes(sam[2].slice(0, 7)));
  // On Sam's branch, the same workflow is HEAD's.
  git(dir, ['switch', '-q', BRANCH]);
  assert.match(run(limitsHold, dir), /^`\.\.\/\.github\/workflows\/claude-review\.yml`: `contents: write` on line 6/);
});

test('a fix left uncommitted says so, and the committed one is what counts', () => {
  const { dir } = start();
  git(dir, ['switch', '-q', BRANCH]);
  rootWrite(dir, { [ROOT_REVIEW]: REVIEW });
  assert.match(run(limitsHold, dir), /Your copy has changes that aren't committed: if they fix this, commit them\.$/);
  commitAll(dir, 'Give the review job read-only contents');
  assert.equal(run(limitsHold, dir), true);
});

test('a CRLF workflow and a CRLF heading-only note read as LF ones do', () => {
  const { dir } = lab({ review: REVIEW.replace(/\n/g, '\r\n'), fix: false, merge: false });
  assert.equal(run(limitsHold, dir), true);
  write(dir, { 'notes/gift-boxes-online.md': '# Gift boxes online: hold or merge\r\n\r\n' });
  assert.match(run(mergedOnGreen, dir), /isn't merged/);
  write(dir, { 'notes/gift-boxes-online.md': '# Gift boxes online: hold or merge\r\n\r\nHold: run 3 failed on the head.\r\n' });
  assert.equal(run(mergedOnGreen, dir), true);
});

test('each limit the workflow misses has its own hint', () => {
  const cases = [
    [REVIEW.replace(/permissions:\n {2}contents: read\n {2}pull-requests: write\n/, ''), /Neither the workflow nor its job sets `permissions`/],
    [REVIEW.replace(/permissions:\n {2}contents: read\n {2}pull-requests: write\n/, 'permissions: write-all\n'), /`permissions: write-all` on line 5 gives the job token write access to everything/],
    [REVIEW.replace(/permissions:\n {2}contents: read\n {2}pull-requests: write\n/, 'permissions: read-all\n'), /`permissions: read-all` on line 5 doesn't let Claude comment on the pull request/],
    [REVIEW.replace('  pull-requests: write\n', ''), /^[^:]+: The job token can't comment on the pull request: add `pull-requests: write`/],
    [REVIEW.replace('  pull-requests: write\n', '  pull-requests: read\n'), /add `pull-requests: write` under `permissions:`, in place of `pull-requests: read` on line 7/],
    [REVIEW.replace('  contents: read\n', ''), /The job token has no `contents: read`, so the checkout can't read the code/],
    [REVIEW.replace('  pull-requests: write\n', '  pull-requests: write\n  issues: write\n'), /`issues: write` on line 8 gives the job write access a review doesn't need/],
    [REVIEW.replace(/ {4}timeout-minutes: 10\n/, ''), /The job sets no `timeout-minutes`/],
    [REVIEW.replace('timeout-minutes: 10', 'timeout-minutes: 90'), /`timeout-minutes: 90` on line \d+ isn't a number from 1 to 30/],
    [REVIEW.replace('--max-turns 8 ', ''), /`claude_args` sets no `--max-turns`/],
    [REVIEW.replace('--max-turns 8', '--max-turns=8'), /Write `--max-turns <n>` as two words, not `--max-turns=8`/],
    [REVIEW.replace('--max-turns 8', '--max-turns 20'), /`--max-turns 20` isn't a number from 1 to 8/],
    ['name: Claude review\non: [pull_request]\njobs: {}\n', /runs no `anthropics\/claude-code-action` step/],
  ];
  const { dir } = start();
  git(dir, ['switch', '-q', BRANCH]);
  for (const [text, hint] of cases) {
    assert.notEqual(text, REVIEW, `${hint} changes nothing`);
    rootWrite(dir, { [ROOT_REVIEW]: text });
    commitAll(dir, 'Change the review workflow');
    assert.match(run(limitsHold, dir), hint);
  }
});

test('a workflow in project/.github/ is where GitHub never runs one', () => {
  const { dir } = start();
  git(dir, ['branch', '-q', '-D', BRANCH]);
  git(dir, ['rm', '-q', `../${ROOT_REVIEW}`]);
  write(dir, { [ROOT_REVIEW]: REVIEW });
  commitAll(dir, 'Move the workflow into the website folder');
  assert.match(run(limitsHold, dir), /is in the website's folder, `project\/`, where GitHub never runs a workflow/);
});

test("merged on GitHub but not pulled, and a branch GitHub doesn't have", () => {
  const { dir } = lab({ merge: false });
  githubMerge(dir, { pull: false });
  assert.equal(run(mergedOnGreen, dir), "GitHub merged it, but your copy's `main` doesn't have the merge yet: run `git switch main`, then `git pull`.");
  const fresh = start();
  github(samRuns(fresh.sam));
  git(fresh.dir, ['update-ref', '-d', `refs/remotes/origin/${BRANCH}`]);
  assert.match(run(mergedOnGreen, fresh.dir), /^GitHub has no branch `gift-boxes-online`/);
});

test('a gh that fails says why, and outside git the check says where to run', () => {
  const { dir } = lab();
  process.env.FAKE_GH_FAIL = 'HTTP 401: Bad credentials';
  assert.equal(run(mergedOnGreen, dir), "gh couldn't list the runs of `claude-review.yml`: HTTP 401: Bad credentials. Check `gh auth status` where the check runs.");
  assert.equal(run(secretGone, dir), "gh couldn't list the repository's secrets: HTTP 401: Bad credentials. Check `gh auth status` where the check runs.");
  delete process.env.FAKE_GH_FAIL;
  const outside = mkdtempSync(join(tmpdir(), 'no-git-'));
  assert.match(run(limitsHold, outside), /isn't in a git repository/);
});
