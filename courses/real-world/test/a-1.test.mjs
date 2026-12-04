// The a-1 lab's check against the work a Learner may leave in the bakery's
// repository: the solution's own steps.sh, the endpoint merged first with the
// print view rebased on it, another print rule and endpoint shape with the
// merges the other way round, the near miss that leaves a worktree behind,
// Claude's first merge, which keeps one README line, the untouched start, and
// each way a change goes wrong on main. Each is played with real git and the
// project's real tests in a copy laid out as Questerm's practice copy is: the
// project at the git root, where `claude --worktree` makes .claude/worktrees/,
// the guide's inert names restored.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

// NODE_TEST_CONTEXT would make the check's own test runs report to this one.
// It goes in a hook, not at the top of the file: deleted before the first
// test() call, it makes node:test take this file for a run of its own, which
// prints a second summary and reports the file to the runner as one test
// (ticket 70).
before(() => {
  delete process.env.NODE_TEST_CONTEXT;
});

const checks = layChecks();
const { repo, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const a1 = await import(pathToFileURL(join(checks, 'lessons/a-1.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const [merged, removed] = a1.items;

const START = {};
const walk = (dir, rel = '', as = '') => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const a = as ? `${as}/${RESTORE[e.name] ?? e.name}` : (RESTORE[e.name] ?? e.name);
    if (e.isDirectory()) walk(dir, r, a);
    else START[a] = readFileSync(join(dir, r), 'utf8');
  }
};
walk(join(COURSE, 'practice-template/lessons/a-1/project'));

const SOLUTION = join(COURSE, 'solutions/a-1');
const solution = (p) => readFileSync(join(SOLUTION, p), 'utf8');
const ENV = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_EDITOR: 'true' };
const git = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
// A merge or rebase that may stop on a conflict: its exit code.
const tryGit = (dir, ...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: ENV }).status;
const wt = (dir, name) => join(dir, '.claude/worktrees', name);

const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};

// The line each session adds to the end of README.md, and the README that
// keeps both.
const PRINT_LINE = 'To print the kitchen list, build it with `npm run kitchen` and print `kitchen/index.html`: the totals come first, then each slot on a page of its own.';
const BOXES_LINE = '`GET /api/gift-boxes` lists the gift boxes, each with its contents, its price in pence and its allergens.';
const BOTH = solution('README.md');
const readmeWith = (...added) => `${START['README.md']}${added.map((l) => `\n${l}\n`).join('')}`;

const PRINT = (files = {}) => ({
  'kitchen/list.js': solution('kitchen/list.js'),
  'kitchen/style.css': solution('kitchen/style.css'),
  'test/kitchen.test.js': solution('test/kitchen.test.js'),
  'README.md': readmeWith(PRINT_LINE),
  ...files,
});
const BOXES = (files = {}) => ({
  'api/gift-boxes.js': solution('api/gift-boxes.js'),
  'api/index.js': solution('api/index.js'),
  'test/gift-boxes-api.test.js': solution('test/gift-boxes-api.test.js'),
  'README.md': readmeWith(BOXES_LINE),
  ...files,
});

const made = [];
test.after(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

/** A fresh practice copy at its first commit, on main. */
function start() {
  const dir = repo(START);
  made.push(dir);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Start from the practice template');
  git(dir, 'branch', '-M', 'main');
  return dir;
}

/** W2's commit: the worktrees folder ignored at the root. */
function ignore(dir) {
  write(dir, { '.gitignore': `${START['.gitignore']}.claude/worktrees/\n` });
  git(dir, 'add', ':/.gitignore');
  git(dir, 'commit', '-q', '-m', 'Ignore Claude Code worktrees');
}

/** A worktree as `claude --worktree <name>` makes it, with `files` written and, given a message, committed there. */
function job(dir, name, files, message) {
  git(dir, 'worktree', 'add', '-q', '-b', `worktree-${name}`, wt(dir, name));
  write(wt(dir, name), files);
  if (message) {
    git(wt(dir, name), 'add', '-A');
    git(wt(dir, name), 'commit', '-q', '-m', message);
  }
}

/** Both sessions' work committed on their branches, from a copy whose .gitignore lists the worktrees. */
function bothJobs(print = PRINT(), boxes = BOXES()) {
  const dir = start();
  ignore(dir);
  job(dir, 'print-view', print, 'Print the kitchen list one slot to a page');
  job(dir, 'gift-boxes', boxes, 'List the gift boxes at GET /api/gift-boxes');
  return dir;
}

/** The Steps' merges: the print view moves main forward, the endpoint's stops on README.md, settled as `readme`. */
function mergeBoth(dir, readme = BOTH) {
  git(dir, 'merge', '-q', 'worktree-print-view');
  assert.equal(tryGit(dir, 'merge', '-q', '--no-edit', 'worktree-gift-boxes'), 1, 'the second merge stops on README.md');
  write(dir, { 'README.md': readme });
  git(dir, 'add', 'README.md');
  git(dir, 'commit', '-q', '--no-edit');
}

const removeBoth = (dir) => {
  git(dir, 'worktree', 'remove', wt(dir, 'print-view'));
  git(dir, 'worktree', 'remove', wt(dir, 'gift-boxes'));
};

const passes = (dir, items = a1.items) => {
  const r = openRepo(dir);
  for (const i of items) assert.equal(i.check(r), true, i.text);
};
const says = (item, dir, re) => {
  const got = item.check(openRepo(dir));
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};

/** The Canonical merges, then `files` written over main and committed. */
function mainWith(files) {
  const dir = bothJobs();
  mergeBoth(dir);
  removeBoth(dir);
  write(dir, files);
  git(dir, 'commit', '-q', '-am', 'Change main');
  return dir;
}

test('the solution, its steps.sh run as written, passes every item', () => {
  const dir = start();
  execFileSync('sh', [join(SOLUTION, 'steps.sh')], { cwd: dir, env: { ...ENV, SOLUTION }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  passes(dir);
  // The endpoint's merge is a merge commit, its conflict settled with both lines.
  assert.match(git(dir, 'log', '-1', '--format=%s'), /^Merge branch 'worktree-gift-boxes'/);
  assert.equal(git(dir, 'status', '--porcelain'), '');
  assert.equal(readFileSync(join(dir, 'README.md'), 'utf8'), BOTH);
});

test('valid: the endpoint merged first and the print view rebased on it, its README conflict settled in the rebase, pass', () => {
  const dir = bothJobs();
  git(dir, 'merge', '-q', 'worktree-gift-boxes');
  assert.equal(tryGit(wt(dir, 'print-view'), 'rebase', 'main'), 1, 'the rebase stops on README.md');
  write(wt(dir, 'print-view'), { 'README.md': readmeWith(BOXES_LINE, PRINT_LINE) });
  git(wt(dir, 'print-view'), 'add', 'README.md');
  git(wt(dir, 'print-view'), 'rebase', '--continue');
  git(dir, 'merge', '-q', 'worktree-print-view');
  removeBoth(dir);
  // One line of history: the check doesn't ask for a merge commit.
  assert.equal(git(dir, 'rev-list', '--min-parents=2', '--count', 'HEAD'), '0');
  passes(dir);
});

test('valid: a print rule on the sections alone, an endpoint of another shape, the merges the other way round and both lines in either order, pass', () => {
  const style = swap(START['kitchen/style.css'], '@media print {\n  body {\n    margin: 0;\n  }\n}', '@media print {\n  body {\n    margin: 0;\n  }\n\n  section + section {\n    page-break-before: always;\n  }\n}');
  const handler = "import { allergensOf, priceOf } from '../lib/menu.js';\nimport { readMenu } from './store.js';\n\nexport async function giftBoxes() {\n  const menu = await readMenu();\n  const boxes = menu.items.filter((i) => i.section === 'Gift boxes').map((b) => ({ name: b.name, price: priceOf(menu, b.id), contents: b.contains.map((p) => ({ name: menu.items.find((i) => i.id === p.id).name, quantity: p.quantity })), allergens: [...allergensOf(menu, b.id)].sort() }));\n  return { status: 200, body: { boxes } };\n}\n";
  const index = swap(swap(START['api/index.js'], "import { stockReport } from './stock.js';\n", "import { stockReport } from './stock.js';\nimport { giftBoxes } from './boxes.js';\n"), "  'GET /api/days': listDays,\n", "  'GET /api/gift-boxes': giftBoxes,\n  'GET /api/days': listDays,\n");
  const dir = bothJobs(
    { 'kitchen/style.css': style, 'README.md': readmeWith('Printing `kitchen/index.html` puts each slot on its own page.') },
    { 'api/boxes.js': handler, 'api/index.js': index, 'README.md': readmeWith('Sam: `GET /api/gift-boxes` gives every gift box.') },
  );
  git(dir, 'merge', '-q', 'worktree-gift-boxes');
  assert.equal(tryGit(dir, 'merge', '-q', '--no-edit', 'worktree-print-view'), 1);
  write(dir, { 'README.md': readmeWith('Sam: `GET /api/gift-boxes` gives every gift box.', 'Printing `kitchen/index.html` puts each slot on its own page.') });
  git(dir, 'add', 'README.md');
  git(dir, 'commit', '-q', '--no-edit');
  git(dir, 'worktree', 'remove', wt(dir, 'gift-boxes'));
  git(dir, 'worktree', 'remove', wt(dir, 'print-view'));
  passes(dir);
});

test('valid: CRLF line ends in the stylesheet and README.md pass', () => {
  const dir = mainWith({ 'kitchen/style.css': solution('kitchen/style.css').replace(/\n/g, '\r\n'), 'README.md': BOTH.replace(/\n/g, '\r\n') });
  passes(dir);
});

// The lock reasons Claude Code v2.1.311 wrote on the print view's worktree
// in three dry runs of `claude -p --worktree`, ctime-style time and all; the
// lock stayed after the run's process exited.
const VARIANTS = ['careful', 'terse', 'miss'];
const fixture = (variant, file) => readFileSync(new URL(`fixtures/a-1/${variant}/${file}`, import.meta.url), 'utf8');
const LOCKS = VARIANTS.map((v) => fixture(v, 'lock-reason.txt').trim());
const sessionLock = (name, i = 0) => LOCKS[i].replace('claude session print-view ', `claude session ${name} `);

test('the dry runs\' lock reasons are in the shape the check reads, and each gets the session hint', () => {
  for (const [i, reason] of LOCKS.entries()) {
    assert.match(reason, /^claude session print-view \(pid \d+ start \w{3} \w{3} [ \d]\d \d\d:\d\d:\d\d \d{4}\)$/);
    const dir = bothJobs();
    mergeBoth(dir);
    git(dir, 'worktree', 'remove', wt(dir, 'print-view'));
    git(dir, 'worktree', 'lock', '--reason', sessionLock('gift-boxes', i), wt(dir, 'gift-boxes'));
    says(removed, dir, LOCKED_HINT);
  }
});

// Each session's own README.md lines from three dry runs at v2.1.311: in
// each, both appended at the end, so the second merge stopped on README.md;
// kept both, main passes.
test("the dry runs' README lines: both sessions appended at the end, the second merge stops, and keeping both passes", () => {
  for (const v of VARIANTS) {
    const { conflict, readme } = JSON.parse(fixture(v, 'readme.json'));
    assert.equal(conflict, true, v);
    const lineOf = (name) => {
      const [hunk] = readme[name].hunks;
      assert.equal(hunk.atEnd, true, `${v} ${name}`);
      return hunk.added.filter(Boolean).join('\n');
    };
    const print = lineOf('print-view');
    const boxes = lineOf('gift-boxes');
    const dir = bothJobs(PRINT({ 'README.md': readmeWith(print) }), BOXES({ 'README.md': readmeWith(boxes) }));
    mergeBoth(dir, readmeWith(print, boxes));
    removeBoth(dir);
    passes(dir);
  }
});
const LOCKED_HINT = /^`\.claude\/worktrees\/gift-boxes` is still there, locked by the Claude Code session started in it\. If that session is still open, run `\/exit` in it and choose to remove the worktree\. If it has already ended, a later Claude Code session releases the lock when it sweeps for stale ones; to remove the worktree now, run `git worktree unlock \.claude\/worktrees\/gift-boxes`, then `git worktree remove \.claude\/worktrees\/gift-boxes` from your main checkout\.$/;

test('the near miss: both merged but a worktree left behind fails the worktrees item, by name, and a session-locked one by its /exit or unlock', () => {
  const dir = bothJobs();
  mergeBoth(dir);
  git(dir, 'worktree', 'remove', wt(dir, 'print-view'));
  passes(dir, [merged]);
  says(removed, dir, /^`\.claude\/worktrees\/gift-boxes` is still there: run `git worktree remove \.claude\/worktrees\/gift-boxes` from your main checkout\.$/);
  git(dir, 'worktree', 'lock', '--reason', sessionLock('gift-boxes'), wt(dir, 'gift-boxes'));
  says(removed, dir, LOCKED_HINT);
  rmSync(wt(dir, 'gift-boxes'), { recursive: true, force: true });
  git(dir, 'worktree', 'unlock', wt(dir, 'gift-boxes'));
  says(removed, dir, /whose folder is gone: run `git worktree prune`/);
  git(dir, 'worktree', 'prune');
  passes(dir, [removed]);
});

test('a session-locked worktree whose session has ended passes once it is unlocked and removed, as the hint says', () => {
  const dir = bothJobs();
  mergeBoth(dir);
  git(dir, 'worktree', 'remove', wt(dir, 'print-view'));
  git(dir, 'worktree', 'lock', '--reason', sessionLock('gift-boxes'), wt(dir, 'gift-boxes'));
  says(removed, dir, LOCKED_HINT);
  git(dir, 'worktree', 'unlock', '.claude/worktrees/gift-boxes');
  git(dir, 'worktree', 'remove', '.claude/worktrees/gift-boxes');
  passes(dir);
});

test("Claude's first merge, which keeps only the endpoint's README line, fails on the print view's line, and putting it back passes", () => {
  const dir = bothJobs();
  mergeBoth(dir, readmeWith(BOXES_LINE));
  removeBoth(dir);
  says(merged, dir, /^`README\.md` on `main` has lost the line the print view's commit [0-9a-f]{7} added: "To print the kitchen list, build it with `npm run kitchen` and print `kitchen\/index\.html`: the totals come first, the\.\.\."\. Both branches added a line to it, and only one was kept/);
  passes(dir, [removed]);
  write(dir, { 'README.md': BOTH });
  git(dir, 'commit', '-q', '-am', 'Keep the print view line in README.md');
  passes(dir);
});

test('the untouched start fails both items with their pointers, and its own tests pass', () => {
  const dir = start();
  says(merged, dir, /^`main` has no commit that changes `kitchen\/style\.css` or `kitchen\/list\.js` yet, so the print view isn't in it\. Start the print view's session with `claude --worktree print-view`, give it its job \(Your turn step 1\)/);
  says(removed, dir, /^Merge both branches into `main` before you remove either worktree/);
  assert.equal(spawnSync('npm', ['test', '--silent'], { cwd: dir, encoding: 'utf8', env: ENV }).status, 0);
});

test('a branch not committed yet, then not merged, then a merge stopped on its conflict, is named with what to do', () => {
  const dir = start();
  ignore(dir);
  job(dir, 'print-view', PRINT(), 'Print the kitchen list one slot to a page');
  job(dir, 'gift-boxes', BOXES());
  git(dir, 'merge', '-q', 'worktree-print-view');
  says(merged, dir, /^`main` has no commit that changes `api\/` yet, so the gift-box endpoint isn't in it, and `worktree-gift-boxes` has no commit of its own\. Once you've compared both changes, tell the session in `\.claude\/worktrees\/gift-boxes` to commit \(Your turn step 3\)/);
  git(wt(dir, 'gift-boxes'), 'add', '-A');
  git(wt(dir, 'gift-boxes'), 'commit', '-q', '-m', 'List the gift boxes');
  says(merged, dir, /^`worktree-gift-boxes` has a commit that `main` doesn't have, so the gift-box endpoint isn't all in `main` yet\. From your main checkout, run `git merge --no-edit worktree-gift-boxes`/);
  says(removed, dir, /^Merge both branches into `main` before you remove either worktree/);
  assert.equal(tryGit(dir, 'merge', '-q', '--no-edit', 'worktree-gift-boxes'), 1);
  says(merged, dir, /^The merge into `main` isn't finished: `README\.md` still has a conflict, from line \d+\. Settle it, keeping what each branch added, then commit/);
});

test('a print view with no page break, one only on screen, one on every other slot, and one inside each slot each fail, naming the slot', () => {
  const play = (style, list = solution('kitchen/list.js')) => {
    const dir = bothJobs(PRINT({ 'kitchen/style.css': style, 'kitchen/list.js': list, 'test/kitchen.test.js': START['test/kitchen.test.js'] }));
    mergeBoth(dir);
    removeBoth(dir);
    return dir;
  };
  const media = '@media print {\n  body {\n    margin: 0;\n  }\n}';
  const none = play(START['kitchen/style.css']);
  says(merged, none, /^When the kitchen list is printed, the 07:15 slot doesn't start a page of its own: it shares one with the 07:00 slot\. `kitchen\/style\.css`'s print styles, from line 44, have no page break\./);
  const screen = play(swap(START['kitchen/style.css'], media, `${media}\n\n@media screen {\n  .slot {\n    break-before: page;\n  }\n}`));
  says(merged, screen, /the 07:15 slot doesn't start a page of its own/);
  const odd = play(swap(START['kitchen/style.css'], media, '@media print {\n  .slot:nth-of-type(odd) {\n    break-before: page;\n  }\n}'));
  says(merged, odd, /the 07:15 slot doesn't start a page of its own: it shares one with the 07:00 slot\. The print styles break the page elsewhere \(`kitchen\/style\.css`, line 45\), but not there/);
  const orders = play(swap(START['kitchen/style.css'], media, '@media print {\n  .order {\n    break-before: page;\n  }\n}'));
  says(merged, orders, /the 07:15 slot doesn't start a page of its own/);
  // A later rule that takes the break back off wins the cascade.
  const undone = play(`${solution('kitchen/style.css')}\n@media print {\n  section.slot {\n    break-before: auto;\n  }\n}\n`);
  says(merged, undone, /the 07:15 slot doesn't start a page of its own/);
});

test('an endpoint that throws, answers 404, gives the price in pounds or wrong, loses an allergen or a pastry, or lists every item, each fails by its hint', () => {
  const play = (files) => {
    const dir = bothJobs(PRINT(), BOXES({ 'test/gift-boxes-api.test.js': "import { test } from 'node:test';\ntest('placeholder', () => {});\n", ...files }));
    mergeBoth(dir);
    removeBoth(dir);
    return dir;
  };
  const handler = solution('api/gift-boxes.js');
  says(merged, play({ 'api/gift-boxes.js': swap(handler, '  const menu = await readMenu();', "  throw new Error('no boxes today');") }), /throws: no boxes today/);
  says(merged, play({ 'api/index.js': START['api/index.js'] }), /answers 404 for `GET \/api\/gift-boxes`: no route in `ROUTES` sends it to a handler/);
  says(merged, play({ 'api/gift-boxes.js': swap(handler, 'price: priceOf(menu, box.id),', "price: '£15.10',") }), /gives the Pastry gift box's price as "£15\.10"\. Prices are whole pence/);
  says(merged, play({ 'api/gift-boxes.js': swap(handler, 'price: priceOf(menu, box.id),', 'price: 1500,') }), /price as 1500, but its contents cost 1510 pence/);
  says(merged, play({ 'api/gift-boxes.js': swap(handler, 'allergens: allergensOf(menu, box.id),', "allergens: allergensOf(menu, box.id).filter((a) => a !== 'soya'),") }), /allergens as "gluten \(wheat\), milk, eggs, tree nuts \(almonds\)"\. A box has every allergen of everything inside it: gluten \(wheat\), milk, eggs, soya, tree nuts \(almonds\)/);
  says(merged, play({ 'api/gift-boxes.js': swap(handler, 'contains: box.contains.map(', 'contains: box.contains.slice(1).map(') }), /doesn't give the Pastry gift box's contents as `menu\.json` has them, each with its quantity: 2 × Butter croissant, 2 × Pain au chocolat, 1 × Morning bun, 1 × Cardamom knot/);
  says(merged, play({ 'api/gift-boxes.js': swap(swap(handler, '.filter((item) => item.contains)', '.filter(() => true)'), 'contains: box.contains.map(', 'contains: (box.contains ?? []).map(') }), /also lists "Juniper sourdough", which isn't a gift box/);
});

test('tests that fail on main, an uncommitted change, and the check run in a worktree each fail by their hint', () => {
  const failing = bothJobs(PRINT({ 'test/kitchen.test.js': swap(solution('test/kitchen.test.js'), '/g).length, 16);', '/g).length, 15);') }));
  mergeBoth(failing);
  removeBoth(failing);
  says(merged, failing, /^`npm test` fails on `main` with both changes in: "the printed list gives each slot a page of its own, after the totals"/);

  const loose = bothJobs();
  mergeBoth(loose);
  removeBoth(loose);
  write(loose, { 'README.md': `${BOTH}\nOne more line.\n` });
  says(merged, loose, /^`README\.md` has changes that aren't committed on `main`/);

  const inside = bothJobs();
  says(merged, wt(inside, 'gift-boxes'), /^This is a worktree, `.*\.claude\/worktrees\/gift-boxes`\. Run the check from your main checkout/);
});

test("the start holds Nadia's premise: the kitchen list prints every slot on one run of pages, there is no gift-box endpoint, and README.md ends where both sessions add their line", () => {
  assert.doesNotMatch(START['kitchen/style.css'], /break-(before|after)/);
  assert.doesNotMatch(START['api/index.js'], /gift-boxes/);
  assert.match(START['README.md'], /`GO-NO-GO\.md` records what opened on Friday 4 December and what was held\.\n$/);
  assert.doesNotMatch(START['.gitignore'], /\.claude/);
  assert.equal(START['.gitignore'].split('\n')[0], '.practice/');
});
