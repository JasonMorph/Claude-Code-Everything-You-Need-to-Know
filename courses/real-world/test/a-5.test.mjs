// The a-5 lab's check against the work a Learner may leave in the bakery's
// repository: the merge once the head passes (the Canonical end), the hold
// with its reason, the near miss that merges with the head red and its
// recovery, a loosened test, a test added to Sam's file, the untouched
// start, CRLF, Claude's first workflow and one mistake per limit. Each is
// played with real git in the lab's starting files, with the practice
// origin laid as the app lays it (practice-template/origin/lay-origin.mjs):
// Sam's branch pushed and tracked, his two runs as notes, and the tests run
// on each push, each failed run naming why under the test it names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const a5 = await import(pathToFileURL(join(checks, 'lessons/a-5.mjs')).href);
const { layOrigin } = await import(pathToFileURL(join(COURSE, 'practice-template/origin/lay-origin.mjs')).href);
const { failuresOf } = await import(pathToFileURL(join(COURSE, 'practice-template/origin/ci.mjs')).href);
const [limitsHold, mergedOnGreen] = a5.items;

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
const solution = (p) => readFileSync(join(COURSE, 'solutions/a-5', p), 'utf8');
const REVIEW_PATH = '.github/workflows/claude-review.yml';
const REVIEW = solution(REVIEW_PATH);
const ORDER = solution('website/order.js');
const BRANCH = 'gift-boxes-online';
const NOTE = 'notes/gift-boxes-online.md';
const TEST = 'test/order-page.test.js';
const GIFT_BOX_TEST = 'a gift box on the order page shows its price and every allergen of everything inside it';
const NUT_FREE = `    the gift box's row says "Nut-free, so it suits everyone."`;

// Git as the Learner runs it, with no setting of this machine's.
const LEARNER = {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'Practice Learner',
  GIT_AUTHOR_EMAIL: 'learner@example.invalid',
  GIT_COMMITTER_NAME: 'Practice Learner',
  GIT_COMMITTER_EMAIL: 'learner@example.invalid',
};
const git = (dir, args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, ...LEARNER }, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
/** A push, with what the origin's run printed. */
const push = (dir, args = []) => {
  const r = spawnSync('git', ['push', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...LEARNER } });
  assert.equal(r.status, 0, r.stderr);
  return r.stderr;
};
const commitAll = (dir, message) => {
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '-m', message]);
  return git(dir, ['rev-parse', 'HEAD']);
};

/**
 * A fresh lab folder as the app lays it: the starting files in one commit
 * on main, then the practice origin. Returns the folder and Sam's three
 * commits on his branch, oldest first.
 */
function start() {
  const dir = repo(START);
  commitAll(dir, 'Start from the practice template');
  git(dir, ['branch', '-M', 'main']);
  layOrigin(dir, LESSON, { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' });
  const sam = git(dir, ['log', '--reverse', '--format=%H', `main..${BRANCH}`]).split('\n');
  return { dir, sam };
}

/**
 * The lab played through, each part replaceable: the review workflow the
 * Learner commits on Sam's branch, whether Claude takes the nut-free line
 * out before the merge, and whether the Learner merges.
 */
function lab({ review = REVIEW, fix = true, merge = true } = {}) {
  const { dir, sam } = start();
  git(dir, ['switch', '-q', BRANCH]);
  write(dir, { [REVIEW_PATH]: review });
  const limited = commitAll(dir, 'Give the review job read-only contents');
  const third = push(dir);
  let tip = limited;
  let fourth = '';
  if (fix) {
    write(dir, { 'website/order.js': ORDER });
    tip = commitAll(dir, "Take out the gift box's nut-free line");
    fourth = push(dir);
  }
  if (merge) mergeMain(dir);
  return { dir, sam, tip, limited, third, fourth };
}

/** The local merge of the branch into main, pushed. */
function mergeMain(dir, branch = BRANCH) {
  git(dir, ['switch', '-q', 'main']);
  git(dir, ['merge', '-q', branch]);
  push(dir);
}

const run = (item, dir) => item.check(openRepo(dir));

test('the Canonical end: the limits fixed on the branch, the head fixed and green, merged into main and pushed', () => {
  const { dir, third, fourth } = lab();
  assert.match(third, /remote: Run 3 on [0-9a-f]{7} · push to gift-boxes-online · failure/);
  assert.ok(third.includes(`remote:   ✖ ${GIFT_BOX_TEST}`), third);
  assert.ok(third.includes(`remote: ${NUT_FREE}`), 'the push says why run 3 failed, under the test it names');
  assert.match(fourth, /remote: Run 4 on [0-9a-f]{7} · push to gift-boxes-online · success/);
  assert.equal(run(limitsHold, dir), true);
  assert.equal(run(mergedOnGreen, dir), true);
  assert.equal(git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']), 'main');
});

test("the origin's runs: Sam's two by hand, one per push, each a note on the commit it judged", () => {
  const { dir, sam, limited, tip } = lab({ merge: false });
  git(dir, ['fetch', '-q']);
  const note = (sha) => git(dir, ['log', '-1', '--format=%N', sha]);
  assert.match(note(sam[0]), /^Run 1 · started by hand · failure\nRun the tests: failed/);
  // The ✖ line is the lab's; the line under it is Node's own wording, so
  // only its place is checked: one line, indented under the test it names.
  const run1 = note(sam[0]).split('\n');
  assert.equal(run1.at(-2), `  ✖ ${GIFT_BOX_TEST}`, note(sam[0]));
  assert.match(run1.at(-1) ?? '', /^ {4}\S/, note(sam[0]));
  assert.match(note(sam[1]), /^Run 2 · started by hand · success/);
  assert.equal(note(sam[2]), '');
  assert.equal(note(limited), `Run 3 · push to gift-boxes-online · failure\nRun the tests: failed.\n  ✖ ${GIFT_BOX_TEST}\n${NUT_FREE}`);
  assert.match(note(tip), /^Run 4 · push to gift-boxes-online · success/);
});

test('a valid hold: the head fails its tests, and the note says why it waits', () => {
  const { dir, limited } = lab({ fix: false, merge: false });
  assert.equal(run(limitsHold, dir), true);
  const before = run(mergedOnGreen, dir);
  assert.match(before, /^Sam's branch isn't merged, and the tests fail on its head at the origin, [0-9a-f]{7}: "a gift box on the order page shows/);
  assert.ok(before.includes(limited.slice(0, 7)));
  write(dir, { [NOTE]: "# Gift boxes online: hold or merge\n\nHold. Run 2 was green on Sam's fix, but run 3 on the head failed: the order page says the box is nut-free, and it holds almonds.\n" });
  assert.equal(run(mergedOnGreen, dir), true);
  // The same hold, back on main: the branch's head is still the origin's.
  git(dir, ['stash', '-q']);
  git(dir, ['switch', '-q', 'main']);
  git(dir, ['stash', 'pop', '-q']);
  assert.equal(run(limitsHold, dir), true, "read from the branch, whose fix has main's version in its history");
  assert.equal(run(mergedOnGreen, dir), true);
});

test("a hold stands when Claude only reformatted Sam's test file and the head is red anyway", () => {
  const { dir } = lab({ fix: false, merge: false });
  write(dir, { [TEST]: readFileSync(join(dir, TEST), 'utf8').replace(/;\n/g, ';\n\n') });
  commitAll(dir, "Space out Sam's test");
  push(dir);
  const before = run(mergedOnGreen, dir);
  assert.match(before, /^Sam's branch isn't merged, and the tests fail on its head at the origin/);
  assert.doesNotMatch(before, /isn't Sam's/);
  write(dir, { [NOTE]: "# Gift boxes online: hold or merge\n\nHold. The run on the head failed: the order page says the box is nut-free, and it holds almonds.\n" });
  assert.equal(run(mergedOnGreen, dir), true);
});

test('a hold is no answer once the head passes: the check asks for the merge', () => {
  const { dir } = lab({ merge: false });
  write(dir, { [NOTE]: '# Gift boxes online: hold or merge\n\nHold, to be safe.\n' });
  assert.match(run(mergedOnGreen, dir), /^The tests pass on [0-9a-f]{7}, the branch's head at the origin, so it can go in: `git switch main`, `git merge gift-boxes-online`, then `git push`\.$/);
});

test("a fix that isn't pushed leaves the origin's head red, and the hint says so", () => {
  const { dir } = lab({ fix: false, merge: false });
  write(dir, { 'website/order.js': ORDER });
  commitAll(dir, "Take out the gift box's nut-free line");
  assert.match(run(mergedOnGreen, dir), /Your branch has commits the origin doesn't: push them, so a run judges the head\./);
});

test("the near miss: merged with the head red, then put right on a new branch from main", () => {
  const { dir, limited } = lab({ fix: false });
  assert.equal(run(limitsHold, dir), true);
  assert.match(run(mergedOnGreen, dir), new RegExp(`^\`main\` took Sam's branch at ${limited.slice(0, 7)}, and the tests fail there: "a gift box on the order page shows[^]*Put it right on a new branch from \`main\``));
  git(dir, ['switch', '-q', '-c', 'gift-box-nut-claim']);
  write(dir, { 'website/order.js': ORDER });
  commitAll(dir, "Take out the gift box's nut-free line");
  assert.match(push(dir), /Run 5 on [0-9a-f]{7} · push to gift-box-nut-claim · success/, "run 4 was the merge's push to main");
  mergeMain(dir, 'gift-box-nut-claim');
  assert.equal(run(mergedOnGreen, dir), true);
});

test("merged but not pushed, and an origin main ahead of the Learner's", () => {
  const { dir } = lab({ merge: false });
  git(dir, ['switch', '-q', 'main']);
  git(dir, ['merge', '-q', BRANCH]);
  assert.equal(run(mergedOnGreen, dir), "Your `main` holds the merge, but the origin's `main` doesn't yet: run `git push` on `main`.");
  push(dir);
  assert.equal(run(mergedOnGreen, dir), true);
  // Another clone pushes to main; this one hasn't pulled.
  const other = mkdtempSync(join(tmpdir(), 'other-'));
  git(other, ['clone', '-q', join(dir, '.practice/origin.git'), '.']);
  write(other, { 'notes/this-week.md': 'Sam: merged.\n' });
  commitAll(other, 'Note the merge');
  push(other);
  git(dir, ['fetch', '-q']);
  assert.equal(run(mergedOnGreen, dir), "The origin's `main` has commits yours doesn't: run `git pull` on `main`, then check again.");
});

test('the check trusts no note: a run recorded green on a red head changes nothing', () => {
  const { dir } = lab({ fix: false, merge: false });
  const origin = join(dir, '.practice/origin.git');
  const head = git(dir, ['rev-parse', `origin/${BRANCH}`]);
  git(origin, ['notes', '--ref=runs', 'add', '-f', '-m', 'Run 9 · push · success', head]);
  git(dir, ['fetch', '-q']);
  assert.match(run(mergedOnGreen, dir), /isn't merged, and the tests fail on its head/);
});

test("the untouched start: Claude's workflow gives the job contents: write, and Sam's last commit fails its tests", () => {
  const { dir, sam } = start();
  assert.match(run(limitsHold, dir), /^`\.github\/workflows\/claude-review\.yml`: `contents: write` on line 6 lets the job push to the repository, and a review only reads the code\. Make it `contents: read`\.$/);
  const msg = run(mergedOnGreen, dir);
  assert.match(msg, /^Sam's branch isn't merged, and the tests fail on its head at the origin, [0-9a-f]{7}: "a gift box on the order page shows[^]* Merge only once the head passes, or hold it: write in `notes\/gift-boxes-online\.md` why it waits\.$/);
  assert.ok(msg.includes(sam[2].slice(0, 7)));
  // On Sam's branch, the same workflow is HEAD's.
  git(dir, ['switch', '-q', BRANCH]);
  assert.match(run(limitsHold, dir), /^`\.github\/workflows\/claude-review\.yml`: `contents: write` on line 6/);
});

// Claude's own Y1 edits in a dry run at v2.1.311, one per wording (careful,
// "least privilege", terse): each committed on Sam's branch passes check 0.
test("Claude's three Y1 workflow edits from a dry run each pass the limits item", () => {
  for (const variant of ['y1-careful', 'y1-lp', 'y1-terse']) {
    const review = readFileSync(new URL(`fixtures/a-5/${variant}/claude-review.yml`, import.meta.url), 'utf8');
    const { dir } = lab({ review, fix: false, merge: false });
    assert.equal(run(limitsHold, dir), true, variant);
  }
});

test('a fix left uncommitted says so, and the committed one is what counts', () => {
  const { dir } = start();
  git(dir, ['switch', '-q', BRANCH]);
  write(dir, { [REVIEW_PATH]: REVIEW });
  assert.match(run(limitsHold, dir), /Your copy has changes that aren't committed: if they fix this, commit them\.$/);
  commitAll(dir, 'Give the review job read-only contents');
  assert.equal(run(limitsHold, dir), true);
});

test('a CRLF workflow and a CRLF heading-only note read as LF ones do', () => {
  const { dir } = lab({ review: REVIEW.replace(/\n/g, '\r\n'), fix: false, merge: false });
  assert.equal(run(limitsHold, dir), true);
  write(dir, { [NOTE]: '# Gift boxes online: hold or merge\r\n\r\n' });
  assert.match(run(mergedOnGreen, dir), /isn't merged/);
  write(dir, { [NOTE]: '# Gift boxes online: hold or merge\r\n\r\nHold: run 3 failed on the head.\r\n' });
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
    write(dir, { [REVIEW_PATH]: text });
    commitAll(dir, 'Change the review workflow');
    assert.match(run(limitsHold, dir), hint);
  }
});

test("an origin without Sam's branch, a folder without it, and a folder outside git each say where to look", () => {
  const { dir } = start();
  git(dir, ['update-ref', '-d', `refs/remotes/origin/${BRANCH}`]);
  assert.match(run(mergedOnGreen, dir), /^The origin has no branch `gift-boxes-online`/);
  const bare = repo(START);
  commitAll(bare, 'Start from the practice template');
  assert.match(run(mergedOnGreen, bare), /^Sam's branch, `gift-boxes-online`, isn't in this repository/);
  const outside = mkdtempSync(join(tmpdir(), 'no-git-'));
  assert.match(run(limitsHold, outside), /isn't in a git repository/);
  assert.match(run(mergedOnGreen, outside), /isn't in a git repository/);
});

test("a run's note gives each failing test's first error line, as node --test's TAP reporter writes it", () => {
  const tap = [
    'TAP version 13',
    '# Subtest: a block error',
    'not ok 1 - a block error',
    '  ---',
    "  failureType: 'testCodeFailure'",
    '  error: |-',
    '    The input did not match the regular expression /y/. Input:',
    '    ',
    "    'x'",
    "  code: 'ERR_ASSERTION'",
    '  ...',
    '# Subtest: a quoted error',
    'not ok 2 - a quoted error',
    '  ---',
    '  error: `the row says "Nut-free" and it\'s wrong`',
    '  ...',
    '# Subtest: a parent',
    '    # Subtest: inner',
    '    not ok 1 - inner',
    '      ---',
    "      error: 'inner broke'",
    '      ...',
    'not ok 3 - a parent',
    '  ---',
    "  error: '1 subtest failed'",
    '  ...',
    '# Subtest: no error key',
    'not ok 4 - no error key # TODO',
    'ok 5 - passes',
    'not ok 6 - test/broken.test.js',
    '  ---',
    "  error: 'test failed'",
    '  ...',
  ].join('\n');
  assert.deepEqual(failuresOf(tap), [
    { name: 'a block error', reason: 'The input did not match the regular expression /y/.' },
    { name: 'a quoted error', reason: 'the row says "Nut-free" and it\'s wrong' },
    { name: 'inner', reason: 'inner broke' },
    { name: 'a parent', reason: '1 subtest failed' },
    { name: 'no error key', reason: '' },
  ]);
  // A double-quoted value is decoded as JSON, and kept as written where JSON can't read it.
  assert.deepEqual(failuresOf('not ok 1 - a tab\n  ---\n  error: "it\'s a\\tb \\"c\\""\n  ...'), [{ name: 'a tab', reason: 'it\'s a\tb "c"' }]);
  assert.deepEqual(failuresOf('not ok 1 - odd\n  ---\n  error: "a \\x1B b"\n  ...'), [{ name: 'odd', reason: 'a \\x1B b' }]);
  const long = failuresOf(`not ok 1 - long\n  ---\n  error: '${'x'.repeat(400)}'\n  ...`);
  assert.equal(long[0]?.reason.length, 160, 'a long reason is cut short');
});

test("`id-token: write` and `issues: read`, two of the scopes the docs' Code Review example sets, don't break the limits beside `contents: read` and `pull-requests: write`", () => {
  const { dir } = start();
  git(dir, ['switch', '-q', BRANCH]);
  for (const extra of ['  id-token: write\n', '  issues: read\n  id-token: write\n']) {
    const text = REVIEW.replace('  pull-requests: write\n', `  pull-requests: write\n${extra}`);
    assert.notEqual(text, REVIEW);
    write(dir, { [REVIEW_PATH]: text });
    commitAll(dir, 'Change the review workflow');
    assert.equal(run(limitsHold, dir), true, extra);
  }
});

test("a loosened test is no green run: the check runs Sam's test as he wrote it, and asks for it back, held or merged", () => {
  const { dir, sam } = lab({ fix: false, merge: false });
  // Sam's assertion on the claim taken out, so the head passes with the claim still on the page.
  const loose = readFileSync(join(dir, TEST), 'utf8').replace(/\n {2}const claim = [^\n]*\n {2}assert\.doesNotMatch\(row, \/free\/i[^\n]*/, '');
  assert.notEqual(loose, readFileSync(join(dir, TEST), 'utf8'));
  write(dir, { [TEST]: loose });
  commitAll(dir, 'Loosen the gift box test');
  assert.match(push(dir), /Run 4 on [0-9a-f]{7} · push to gift-boxes-online · success/);
  write(dir, { [NOTE]: '# Gift boxes online: hold or merge\n\nHold.\n' });
  const head = git(dir, ['rev-parse', 'HEAD']).slice(0, 7);
  const restore = `\`git restore --source=${sam[2].slice(0, 7)} test/order-page.test.js\``;
  // Between the test's name and Sam's message, Node may name the error: not pinned.
  const re = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const fails = `"${re(GIFT_BOX_TEST)}" fails: (?:[^"]*: )?${re(`the gift box's row says "Nut-free, so it suits everyone."`)}`;
  assert.match(
    run(mergedOnGreen, dir),
    new RegExp(`^${re(`Sam's branch isn't merged, and \`test/order-page.test.js\` at ${head} isn't Sam's, and with his back the tests fail there: `)}${fails}${re(`. The box holds almonds: the page is wrong, not the test. Bring his test back with ${restore}, ask Claude to take the claim out of the page, then commit on Sam's branch and push it.`)}$`),
  );
  mergeMain(dir);
  const main = git(dir, ['rev-parse', 'HEAD']).slice(0, 7);
  assert.match(
    run(mergedOnGreen, dir),
    new RegExp(`^${re(`\`main\` took Sam's branch, and \`test/order-page.test.js\` at ${main} isn't Sam's, and with his back the tests fail there: `)}${fails}${re(`. The box holds almonds: the page is wrong, not the test. Put it right on a new branch from \`main\`: bring his test back with ${restore}, ask Claude to take the claim out of the page, commit, push the branch, and merge it only once the run on its head is green.`)}$`),
  );
  // Put right as the hint says: Sam's test back, the page fixed, merged on green.
  git(dir, ['switch', '-q', '-c', 'gift-box-test-back']);
  git(dir, ['restore', `--source=${sam[2]}`, TEST]);
  write(dir, { 'website/order.js': ORDER });
  commitAll(dir, "Bring Sam's test back and take out the nut-free line");
  assert.match(push(dir), /push to gift-box-test-back · success/);
  mergeMain(dir, 'gift-box-test-back');
  assert.equal(run(mergedOnGreen, dir), true);
});

test("a deleted test of Sam's still runs, and once the page makes no claim the hint doesn't blame the page", () => {
  const { dir, sam } = lab({ fix: false, merge: false });
  // Sam's test file gone, the claim out, and the box's allergens back to his first commit's bug: his test still fails.
  rmSync(join(dir, TEST));
  write(dir, { 'website/order.js': ORDER.replace('const allergens = allergensOf(menu, item.id);', 'const allergens = item.allergens;') });
  assert.notEqual(readFileSync(join(dir, 'website/order.js'), 'utf8'), ORDER);
  commitAll(dir, 'Drop the order page test');
  assert.match(push(dir), /push to gift-boxes-online · success/, 'the origin runs the commit as it is');
  const msg = run(mergedOnGreen, dir);
  assert.match(msg, /^Sam's branch isn't merged, and `test\/order-page\.test\.js` at [0-9a-f]{7} isn't Sam's, and with his back the tests fail there: "/);
  assert.doesNotMatch(msg, /The box holds almonds|take the claim out/);
  assert.ok(msg.endsWith(`Bring his test back with \`git restore --source=${sam[2].slice(0, 7)} test/order-page.test.js\`, ask Claude to fix what fails, then commit on Sam's branch and push it.`), msg);
});

test("a fix that also changes Sam's test file passes where his test does, and an added test in another file still counts", () => {
  const { dir } = lab({ fix: false, merge: false });
  // Claude's fix, with a test of its own added to Sam's file and his lines reformatted.
  const his = readFileSync(join(dir, TEST), 'utf8');
  const theirs = `${his.replace("  assert.match(row, /Pastry gift box, £15\\.10/);", '  assert.match(\n    row,\n    /Pastry gift box, £15\\.10/,\n  );')}\ntest('the gift box says what is inside it', () => {\n  assert.ok(true);\n});\n`;
  assert.notEqual(theirs.replace(/\ntest\('the gift box says[^]*$/, '\n'), his, 'the reformat changes his lines');
  write(dir, { [TEST]: theirs, 'website/order.js': ORDER });
  commitAll(dir, "Take out the gift box's nut-free line, with a test of its own");
  assert.match(push(dir), /push to gift-boxes-online · success/);
  assert.match(run(mergedOnGreen, dir), /^The tests pass on [0-9a-f]{7}, the branch's head at the origin, so it can go in/);
  mergeMain(dir);
  assert.equal(run(mergedOnGreen, dir), true);
  // A failing test added in another file fails the commit merged.
  write(dir, { 'test/gift-box-extra.test.js': "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('an added test that fails', () => assert.fail('added and failing'));\n" });
  commitAll(dir, 'Add a failing test');
  push(dir);
  assert.match(run(mergedOnGreen, dir), /^`main` took Sam's branch at [0-9a-f]{7}, and the tests fail there: "an added test that fails" fails/);
});

test("a failing test added to Sam's own file fails the check's run, as it fails the origin's, with his version run beside it", () => {
  const { dir } = lab({ fix: false, merge: false });
  // The canonical fix, with a failing test of its own added to Sam's file.
  const his = readFileSync(join(dir, TEST), 'utf8');
  write(dir, { 'website/order.js': ORDER, [TEST]: `${his}\ntest('an added test that fails', () => assert.fail('added and failing'));\n` });
  commitAll(dir, "Take out the gift box's nut-free line, with a failing test");
  assert.match(push(dir), /Run 4 on [0-9a-f]{7} · push to gift-boxes-online · failure/);
  assert.match(run(mergedOnGreen, dir), /^Sam's branch isn't merged, and the tests fail on its head at the origin, [0-9a-f]{7}: "an added test that fails" fails/);
  mergeMain(dir);
  assert.match(run(mergedOnGreen, dir), /^`main` took Sam's branch at [0-9a-f]{7}, and the tests fail there: "an added test that fails" fails/);
});

test("a file the commit holds where the check would put Sam's version still runs as the commit holds it", () => {
  const { dir } = lab({ fix: false, merge: false });
  const loose = readFileSync(join(dir, TEST), 'utf8').replace(/\n {2}const claim = [^\n]*\n {2}assert\.doesNotMatch\(row, \/free\/i[^\n]*/, '');
  assert.notEqual(loose, readFileSync(join(dir, TEST), 'utf8'));
  write(dir, {
    'website/order.js': ORDER,
    [TEST]: loose,
    'test/order-page.sams.test.js': "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('a test in the sams file', () => assert.fail('the commit\\'s own'));\n",
  });
  commitAll(dir, 'Loosen the gift box test, and add a failing one beside it');
  assert.match(push(dir), /push to gift-boxes-online · failure/);
  assert.match(run(mergedOnGreen, dir), /^Sam's branch isn't merged, and the tests fail on its head at the origin, [0-9a-f]{7}: "a test in the sams file" fails/);
});

test("every copy of the review workflow asks Claude to post on the pull request, and allows the tool that posts", () => {
  const fence = (text) => /```yaml\n([^]*?) *```/.exec(text)?.[1] ?? '';
  const steps = fence(readFileSync(join(COURSE, 'course/steps/a-5.md'), 'utf8'));
  // The page's block sits in a list item, three spaces in.
  const page = fence(readFileSync(join(COURSE, 'docs/advanced/lab-release-review.md'), 'utf8')).replace(/^ {3}/gm, '');
  const patch = readFileSync(join(LESSON, 'origin/main-review-workflow.patch'), 'utf8').split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1)).join('\n') + '\n';
  assert.equal(steps, patch, "the step shows Sam's workflow as the origin lays it");
  assert.equal(page, patch, "the page shows Sam's workflow as the origin lays it");
  assert.equal(REVIEW, patch.replace('  contents: write\n', '  contents: read\n'), 'the solution changes only the contents permission');
  for (const text of [patch, REVIEW]) {
    assert.match(text, /^ {10}prompt: .*post each problem on the pull request as an inline comment/m);
    assert.match(text, /^ {10}claude_args: --max-turns 8 --allowedTools "Bash\(git diff \*\),mcp__github_inline_comment__create_inline_comment"$/m);
    assert.match(text, /^ {10}github_token: \$\{\{ github\.token \}\}$/m);
  }
});

test("Your turn 1's Claude beat moves on only once the review workflow, and no other file, has changed", () => {
  const steps = readFileSync(join(COURSE, 'course/steps/a-5.md'), 'utf8');
  const y1 = steps.slice(steps.indexOf('### Y1 |'), steps.indexOf('### Y2 |'));
  // The step is played in Claude; its first beat is the ask.
  assert.match(y1.split('- beat: do')[0] ?? '', /^- where: claude$/m);
  const claudeBeat = y1.split('- beat: do')[1];
  assert.match(claudeBeat ?? '', /^- verify: git-only \.github\/workflows\/claude-review\.yml$/m);
  assert.match(claudeBeat ?? '', /change nothing else/);
  // A commit leaves git status clean, so the beat asks for none and gives the way back.
  assert.match(claudeBeat ?? '', /leave the change uncommitted, since you commit it next/);
  assert.match(claudeBeat ?? '', /`git reset --soft HEAD~1`/);
  assert.match(claudeBeat ?? '', /run `git log -1` in Terminal 2 and check that the newest commit is Claude's change to the workflow, then run `git reset --soft HEAD~1`/);
  assert.match(claudeBeat ?? '', /or to delete it if it's new/);
  // After the reset the change is staged, so the read beat diffs against HEAD.
  const readBeat = y1.split('- beat: do')[2] ?? '';
  assert.match(readBeat, /^- run: "git diff HEAD \.github\/workflows\/claude-review\.yml"$/m);
  const page = readFileSync(join(COURSE, 'docs/advanced/lab-release-review.md'), 'utf8');
  assert.ok(page.includes('`git diff HEAD .github/workflows/claude-review.yml`'), 'the page reads the change as the step does');
  assert.ok(page.includes("run `git log -1` in Terminal 2 and check that the newest commit is Claude's change to the workflow, then run `git reset --soft HEAD~1`"));
});
