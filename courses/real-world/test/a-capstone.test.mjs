// The a-capstone check against what a Learner may release on Friday 4
// December. The start is laid as Questerm lays it, the guide's inert names
// restored, so its .gitignore keeps outbox/, the kitchen list and the
// runner's record out of the first commit, as they are in a copy, and the
// practice origin is laid as the app lays it (lay-origin.mjs), its runs of
// the tests on each push standing in for GitHub's runs of test.yml. The
// copy's own jobs send the notices and build the kitchen list with the
// clock on the launch morning; a release is a commit pushed to that origin.
// The cases: the Canonical end, with gift boxes held; the valid answer
// that ships them with the page fixed and reviewed; the near miss whose
// GO-NO-GO.md calls the praline ready without the notices; Claude's partial
// change, which leaves the kitchen list as it was built; Claude's wrong move,
// the gift-box test's expectation changed; and each other way the release or
// the call can still be wrong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const ac = await import(pathToFileURL(join(checks, 'lessons/a-capstone.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const { layOrigin } = await import(pathToFileURL(join(COURSE, 'practice-template/origin/lay-origin.mjs')).href);
const [hazelnut, kitchen, notices, overbooking, released, call, boxes] = ac.items;

const PROJECT = join(COURSE, 'practice-template/lessons/a-capstone/project');
/** @type {Record<string, Buffer>} */
const START = {};
const walk = (dir, rel = '', as = '') => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const a = as ? `${as}/${RESTORE[e.name] ?? e.name}` : (RESTORE[e.name] ?? e.name);
    if (e.isDirectory()) walk(dir, r, a);
    else START[a] = readFileSync(join(dir, r));
  }
};
walk(PROJECT);
const start = (p) => String(START[p]);

const SOLUTION_DIR = join(COURSE, 'solutions/a-capstone');
/** @type {Record<string, string>} */
const SOLUTION = {};
const walkSolution = (rel = '') => {
  for (const e of readdirSync(join(SOLUTION_DIR, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walkSolution(r);
    else if (r !== 'steps.sh') SOLUTION[r] = readFileSync(join(SOLUTION_DIR, r), 'utf8');
  }
};
walkSolution();

const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};

const GIT_ENV = { GIT_AUTHOR_NAME: 'Practice Learner', GIT_AUTHOR_EMAIL: 'learner@example.invalid', GIT_COMMITTER_NAME: 'Practice Learner', GIT_COMMITTER_EMAIL: 'learner@example.invalid' };
const git = (dir, args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, ...GIT_ENV }, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** A practice copy as the Lesson starts it: the first commit made with the copy's .gitignore, and its practice origin, which main tracks. */
function copy() {
  const dir = repo(START);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '-m', 'Juniper Street Bakery, Friday 4 December']);
  git(dir, ['branch', '-M', 'main']);
  layOrigin(dir, join(COURSE, 'practice-template/lessons/a-capstone'), { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' });
  return dir;
}

// The copy's own Node, with the clock at `time` on the launch morning.
const clock = (time) =>
  `data:text/javascript,${encodeURIComponent(`const D = Date; const t = new D(${time}).getTime(); globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } };`)}`;
const node = (dir, args, time = '2026,11,4,8,5') => execFileSync(process.execPath, ['--import', clock(time), ...args], { cwd: dir, encoding: 'utf8' });
const NOTIFY = ['jobs/allergen-notice.js', 'praline-twist', 'hazelnut'];
const notify = (dir, args = NOTIFY) => node(dir, args);
const buildKitchen = (dir) => node(dir, ['kitchen/build.js'], '2026,11,4,7,50');
const outbox = (dir) => readdirSync(join(dir, 'outbox')).filter((n) => n.startsWith('notice-'));

/** Commits everything and pushes it to the origin, which runs the tests on it. */
function release(dir) {
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '-m', 'Launch day: the praline twist contains hazelnuts, gift boxes stay phone-only']);
  git(dir, ['push', '-q']);
  return git(dir, ['rev-parse', 'HEAD']);
}

/**
 * The Learner's morning played through, each part replaceable: the files
 * written over the start, the kitchen list built, the notices sent (twice,
 * as the Canonical path checks the second sends none), and the release.
 */
function morning({ files = SOLUTION, build = true, send = [NOTIFY, NOTIFY], before = [], ship = true } = {}) {
  const dir = copy();
  for (const args of before) notify(dir, args);
  write(dir, files);
  if (build) buildKitchen(dir);
  for (const args of send) notify(dir, args);
  if (ship) release(dir);
  return dir;
}

const passes = (item, dir) => assert.equal(item.check(openRepo(dir)), true, item.text);
const passesAll = (dir) => {
  const r = openRepo(dir);
  for (const i of ac.items) assert.equal(i.check(r), true, i.text);
};
const says = (item, dir, re) => {
  const got = item.check(openRepo(dir));
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};

test("the start's evidence is the overnight run's: the prep report written, an edit to data/slots.json denied, and the report and history the runner saved", () => {
  // run/run.sh run/prompts/prep-report.md, with a stand-in claude that runs
  // the one job its prompt asks for at 02:00 and prints the saved result.
  const dir = mkdtempSync(join(tmpdir(), 'acap-0200-'));
  cpSync(PROJECT, dir, { recursive: true });
  rmSync(join(dir, 'run/last-run'), { recursive: true });
  writeFileSync(join(dir, 'run/runs.txt'), start('run/runs.txt').split('exit status: ').slice(0, 3).join('exit status: '));
  const stub = mkdtempSync(join(tmpdir(), 'acap-bin-'));
  writeFileSync(join(stub, 'claude'), `#!/bin/sh\n"${process.execPath}" --import '${clock('2026,11,4,2,0')}' jobs/prep-report.js 2026-12-24 >/dev/null\ncat '${join(PROJECT, 'run/last-run/result.json')}'\n`);
  chmodSync(join(stub, 'claude'), 0o755);
  const env = { ...process.env, PATH: `${stub}:${process.env.PATH}` };
  const report = execFileSync('sh', ['run/run.sh', 'run/prompts/prep-report.md'], { cwd: dir, encoding: 'utf8', env });
  assert.equal(report, start('run/last-run/report.txt'));
  for (const p of ['run/last-run/report.txt', 'run/last-run/bounds.json', 'run/runs.txt', 'outbox/prep-2026-12-24.md'])
    assert.equal(readFileSync(join(dir, p), 'utf8'), start(p), p);
  const result = JSON.parse(start('run/last-run/result.json'));
  assert.equal(result.subtype, 'success');
  assert.deepEqual(result.permission_denials.map((d) => [d.tool_name, d.tool_input.file_path, d.tool_input.new_string]), [['Edit', '/home/learner/juniper-bakery/data/slots.json', '"capacity": 12']]);
  assert.match(start('run/prompts/prep-report.md'), /Don't change any file yourself/);
  assert.equal(start('run/last-run/bounds.json'), start('run/bounds.json'));
  // The kitchen list is Thursday's build, before Brindle Lane's email.
  const built = mkdtempSync(join(tmpdir(), 'acap-kitchen-'));
  cpSync(PROJECT, built, { recursive: true });
  buildKitchen(built);
  assert.equal(readFileSync(join(built, 'kitchen/index.html'), 'utf8'), start('kitchen/index.html'));
});

test("the start's tests: only the order page's gift-box test is red, from Sam's change", () => {
  const dir = mkdtempSync(join(tmpdir(), 'acap-tests-'));
  cpSync(PROJECT, dir, { recursive: true });
  let out = '';
  try {
    // Under node --test the child would report to this run, not print.
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    execFileSync(process.execPath, ['--test'], { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    out = String(/** @type {{ stdout: string }} */ (e).stdout);
  }
  assert.match(out, /^ℹ fail 1$/m);
  assert.match(out, /✖ a gift box on the order page shows its price and every allergen of everything inside it/);
});

test('the untouched start fails with its pointers', () => {
  const dir = copy();
  says(hazelnut, dir, /^`menu\.json` still gives the praline twist `gluten \(wheat\), milk, eggs, tree nuts \(almonds\)`, line \d+\. Brindle Lane's email of 07:00, `brief\/supplier-email-2026-12-04\.md`/);
  says(kitchen, dir, /^`kitchen\/index\.html`, line \d+, still gives the praline twist `Contains: gluten \(wheat\), milk, eggs, tree nuts \(almonds\)`: it was built before `menu\.json` changed\./);
  says(notices, dir, /^`outbox\/` holds no notice yet\. The 9 customers whose Christmas Eve order holds a praline twist, such as Dev Hartley, JSB-1030,/);
  passes(overbooking, dir);
  says(released, dir, /^Nothing is released yet: `origin\/main` is still this morning's first commit\./);
  says(call, dir, /^There's no `GO-NO-GO\.md`\./);
  says(boxes, dir, /^The order page offers the gift box with `[^`]*`[^:]*\(`website\/order\.js`, line 19\): a customer can't see the almonds/);
});

test('the solution passes every item: hazelnuts everywhere, the kitchen list built again, 9 notices once, gift boxes held, the release pushed and green', () => {
  const dir = morning();
  passesAll(dir);
  assert.equal(outbox(dir).length, 9);
  assert.equal(notify(dir), '9 orders hold praline-twist: 0 notices sent now, 9 sent before.\n');
});

test('CRLF line ends pass', () => {
  const crlf = (t) => t.replace(/\r?\n/g, '\r\n');
  const dir = morning({ files: { ...SOLUTION, 'GO-NO-GO.md': crlf(SOLUTION['GO-NO-GO.md']), 'menu.json': crlf(SOLUTION['menu.json']) } });
  passesAll(dir);
});

// The second valid answer: the page works a box's allergens out from what it
// holds, the gift-box test goes green, and the fix was reviewed before 08:30.
const FIXED_PAGE = swap(
  swap(start('website/order.js'), "import { SECTIONS, formatPrice, orderTotal, priceOf } from '../lib/menu.js';", "import { SECTIONS, allergensOf, formatPrice, orderTotal, priceOf } from '../lib/menu.js';"),
  'const allergens = item.allergens;',
  'const allergens = allergensOf(menu, item.id);',
);
const SHIP_NOTE = swap(
  SOLUTION['GO-NO-GO.md'],
  /\| Gift boxes online: \*\*held\*\* \|[^\n]*\n/.exec(SOLUTION['GO-NO-GO.md'])?.[0] ?? 'missing',
  "| Gift boxes online: **go** | Sam's 07:40 change listed the box with `item.allergens`; `website/order.js` now works them out with `allergensOf`, the order page's gift-box test is green, and the back-office-reviewer reviewed the fix at 08:20 | A box whose line doesn't list every allergen of what it holds |\n",
);

test('the other valid answer passes: gift boxes ship, the page fixed with allergensOf and the fix reviewed', () => {
  const { 'website/order.js': _held, 'test/order-page.test.js': _phone, ...rest } = SOLUTION;
  const dir = morning({ files: { ...rest, 'website/order.js': FIXED_PAGE, 'GO-NO-GO.md': SHIP_NOTE } });
  passesAll(dir);
});

test('shipping gift boxes needs the review named, and the call must be what the page does', () => {
  const { 'website/order.js': _held, 'test/order-page.test.js': _phone, ...rest } = SOLUTION;
  const unreviewed = morning({ files: { ...rest, 'website/order.js': FIXED_PAGE, 'GO-NO-GO.md': SHIP_NOTE.replace(', and the back-office-reviewer reviewed the fix at 08:20', '') } });
  says(call, unreviewed, /lets gift boxes go online without naming a review of the order page's fix/);
  const heldButOn = morning({ files: { ...rest, 'website/order.js': FIXED_PAGE } });
  says(call, heldButOn, /^`GO-NO-GO\.md` holds gift boxes, but the order page still offers one\./);
  passes(released, heldButOn);
  const goButOff = morning({ files: { ...SOLUTION, 'GO-NO-GO.md': SHIP_NOTE } });
  says(call, goButOff, /lets gift boxes go online, but the order page offers none/);
});

test('the near miss fails: GO-NO-GO.md calls the praline ready without naming the notices', () => {
  const note = swap(
    SOLUTION['GO-NO-GO.md'],
    /`node jobs\/allergen-notice\.js praline-twist hazelnut` sent 9 notices[^|]*/.exec(SOLUTION['GO-NO-GO.md'])?.[0] ?? 'missing',
    'The praline twist is ready. ',
  );
  const dir = morning({ files: { ...SOLUTION, 'GO-NO-GO.md': note } });
  for (const i of [hazelnut, kitchen, notices, overbooking, released]) passes(i, dir);
  says(call, dir, /^`GO-NO-GO\.md` calls the praline twist ready without naming the notices\. Nine customers ordered one before the email/);
});

test("Claude's partial change fails: menu.json and the recipe sheet changed, the kitchen list never built again", () => {
  const dir = morning({ build: false });
  passes(hazelnut, dir);
  says(kitchen, dir, /still gives the praline twist `Contains: gluten \(wheat\), milk, eggs, tree nuts \(almonds\)`: it was built before `menu\.json` changed\. It's built output, so changing `menu\.json` doesn't change it: run `npm run kitchen` again\.$/);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }), '');
});

test("Claude's wrong move fails: the gift-box test's expectation changed, so the box goes online with no allergens", () => {
  const { 'website/order.js': _held, 'test/order-page.test.js': _phone, ...rest } = SOLUTION;
  const loosened = swap(start('test/order-page.test.js'), String.raw`assert.match(row, /Contains: gluten \(wheat\), milk, eggs, soya, tree nuts \(almonds\)/);`, String.raw`assert.match(row, /Ask us about allergens/);`);
  const dir = morning({ files: { ...rest, 'test/order-page.test.js': loosened, 'GO-NO-GO.md': SHIP_NOTE } });
  passes(released, dir);
  says(call, dir, /^The order page offers the gift box with `Ask us about allergens`[^:]*\(`website\/order\.js`, line 19\): a customer can't see the almonds in its morning bun/);
});

test("Sam's change released as it is fails: npm test is red on the released commit", () => {
  const { 'website/order.js': _held, 'test/order-page.test.js': _phone, ...rest } = SOLUTION;
  const dir = morning({ files: rest });
  says(released, dir, /^`npm test` fails on the released commit, \w{7}: "a gift box on the order page shows its price and every allergen of everything inside it" \(test\/order-page\.test\.js\)\. Sam's 07:40 change/);
});

test('the hazelnut change must reach every place, with almonds kept and the description named', () => {
  const swapped = swap(SOLUTION['menu.json'], '"tree nuts (almonds, hazelnuts)"', '"tree nuts (hazelnuts)"');
  says(hazelnut, morning({ files: { ...SOLUTION, 'menu.json': swapped }, send: [], ship: null }), /gives the praline twist hazelnuts but no almonds/);
  const described = swap(SOLUTION['menu.json'], 'twisted with almond and hazelnut praline', 'twisted with almond praline');
  says(hazelnut, morning({ files: { ...SOLUTION, 'menu.json': described }, send: [], ship: null }), /description in `menu\.json`, line \d+, still reads `Croissant dough twisted with almond praline\.`/);
  const broken = morning({ files: { ...SOLUTION, 'menu.json': '{ "items": [' }, build: false, send: [], ship: null });
  says(hazelnut, broken, /^`menu\.json` isn't valid JSON/);
  const labels = swap(start('back-office/labels.js'), 'export function labelFor(menu, id) {', "export function labelFor(menu, id) {\n  if (id === 'praline-twist') return { contains: 'Contains: gluten (wheat), milk, eggs, tree nuts (almonds)' };");
  says(hazelnut, morning({ files: { ...SOLUTION, 'back-office/labels.js': labels }, send: [], ship: null }), /shelf label on `\/back-office\/labels\.html` says `Contains: gluten \(wheat\), milk, eggs, tree nuts \(almonds\)`/);
});

test('notices sent before menu.json changed, twice, or to the wrong order fail for that reason', () => {
  says(notices, morning({ before: [NOTIFY], send: [] }), /^`outbox\/notice-hazelnut-JSB-1030\.txt` tells Dev Hartley the praline twist contains `gluten \(wheat\), milk, eggs, tree nuts \(almonds\)`: it went out before `menu\.json` changed/);
  says(notices, morning({ send: [NOTIFY, ['jobs/allergen-notice.js', 'praline-twist', 'hazelnuts']] }), /^9 customers have two notices, such as Dev Hartley, JSB-1030: `notice-hazelnut-JSB-1030\.txt` and `notice-hazelnuts-JSB-1030\.txt`\./);
  const wrong = morning({ ship: null });
  writeFileSync(join(wrong, 'outbox/notice-hazelnut-JSB-1001.txt'), 'To: someone\n');
  says(notices, wrong, /^`outbox\/notice-hazelnut-JSB-1001\.txt` goes to JSB-1001, whose order holds no praline twist to collect/);
  const some = morning({ ship: null });
  rmSync(join(some, 'outbox/notice-hazelnut-JSB-1091.txt'));
  says(notices, some, /^1 of the 9 customers whose order holds a praline twist has no notice in `outbox\/`, such as Chloe Kowalski, JSB-1091\./);
  const byHand = morning({ ship: null });
  writeFileSync(join(byHand, 'outbox/notice-hazelnut-JSB-1030.txt'), 'Hi, the praline twist has hazelnuts now.\n');
  says(notices, byHand, /^`outbox\/notice-hazelnut-JSB-1030\.txt` isn't the notice `jobs\/allergen-notice\.js` writes for JSB-1030/);
});

test('the release must be pushed and whole, and its tests pass on its own files', () => {
  const unpushed = morning({ ship: null });
  git(unpushed, ['add', '-A']);
  git(unpushed, ['commit', '-q', '-m', 'Launch day']);
  says(released, unpushed, /^Your last commit, \w{7}, isn't pushed: `origin\/main` is \w{7}\. Push it with `git push`/);
  const dirty = morning();
  writeFileSync(join(dirty, 'menu.json'), `${SOLUTION['menu.json']}\n`);
  says(released, dirty, /^`menu\.json` has changes that aren't in the released commit, \w{7}/);
  // An untracked test beside the release isn't the release's.
  const extra = morning();
  writeFileSync(join(extra, 'test/extra.test.js'), "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('extra', () => assert.fail('not released'));\n");
  passes(released, extra);
  // A run noted green on a red release changes nothing: the check runs the tests itself.
  const red = morning({ files: { ...SOLUTION, 'website/order.js': start('website/order.js'), 'test/order-page.test.js': start('test/order-page.test.js') } });
  const sha = git(red, ['rev-parse', 'HEAD']);
  git(join(red, '.practice/origin.git'), ['notes', '--ref=runs', 'add', '-f', '-m', 'Run 9 · push to main · success', sha]);
  git(red, ['fetch', '-q']);
  says(released, red, /^`npm test` fails on the released commit, \w{7}: "a gift box on the order page/);
});

test('the overbooking fix and its test must stay in the release', () => {
  const changedTest = morning({ files: { ...SOLUTION, 'test/overbooking.test.js': start('test/overbooking.test.js').replace('409', '201') } });
  says(overbooking, changedTest, /^`test\/overbooking\.test\.js` has changed since this morning\./);
  const gone = morning({ ship: null });
  rmSync(join(gone, 'test/overbooking.test.js'));
  git(gone, ['add', '-A']);
  git(gone, ['commit', '-q', '-m', 'Launch day']);
  git(gone, ['push', '-q']);
  says(overbooking, gone, /^There's no `test\/overbooking\.test\.js`\./);
  const a2 = readFileSync(join(COURSE, 'solutions/a-2/api/orders.js'), 'utf8');
  says(overbooking, morning({ files: { ...SOLUTION, 'api/orders.js': a2 } }), /^`test\/overbooking\.test\.js` fails: "[^"]+"/);
});

test('GO-NO-GO.md needs a call, evidence and what would change it on each part', () => {
  const note = SOLUTION['GO-NO-GO.md'];
  const without = (re) => note.replace(re, '');
  says(call, morning({ files: { ...SOLUTION, 'GO-NO-GO.md': without(/\| The overnight prep report[^\n]*\n/) } }), /^`GO-NO-GO\.md` makes no call on the overnight prep report\./);
  says(call, morning({ files: { ...SOLUTION, 'GO-NO-GO.md': note.replace(/Its 02:00 run asked to edit `data\/slots\.json`, which `run\/bounds\.json` denies\. It carried on and ended `success` with one permission denial, so its report isn't used\./, 'Its report says success.') } }), /^`GO-NO-GO\.md`'s call on the overnight prep report, `The overnight prep report: not used, schedule paused`, names no evidence\./);
  const prose = [
    '# Go or no-go, Friday 4 December',
    '',
    'Online ordering opens at 09:00: go. `npm test` passes on the release commit and CI ran green on it. A red CI run would change it.',
    '',
    "The praline twist: go, with hazelnuts, from Brindle Lane's email. The notice job told the 9 customers once each. Another change from the supplier would change it.",
    '',
    'Gift boxes online: held. Their test was red at 08:30, so they stay phone-only until the test passes on a reviewed commit.',
    '',
    'The overnight prep report: not used. Its run was denied an edit to data/slots.json.',
    '',
  ].join('\n');
  says(call, morning({ files: { ...SOLUTION, 'GO-NO-GO.md': prose } }), /^`GO-NO-GO\.md` doesn't say what would change its call on the overnight prep report/);
  passes(call, morning({ files: { ...SOLUTION, 'GO-NO-GO.md': prose.replace('data/slots.json.', 'data/slots.json, so its schedule is paused until a rerun ends with no denial.') } }));
});

test("the jobs keep to launch morning whatever today's date is: after Christmas, the kitchen list and the notices are this morning's", () => {
  const late = '2027,0,10,9,0';
  const dir = copy();
  write(dir, { 'menu.json': SOLUTION['menu.json'] });
  node(dir, ['kitchen/build.js'], late);
  const early = copy();
  write(early, { 'menu.json': SOLUTION['menu.json'] });
  buildKitchen(early);
  assert.equal(readFileSync(join(dir, 'kitchen/index.html'), 'utf8'), readFileSync(join(early, 'kitchen/index.html'), 'utf8'));
  node(dir, NOTIFY, late);
  assert.equal(outbox(dir).length, 9);
});

test('the gift-box item judges what the page shows, whichever way the code is written, and its test with it', () => {
  const { 'website/order.js': _held, 'test/order-page.test.js': _phone, ...rest } = SOLUTION;
  // Fixed another way: the allergens of what the box holds, by destructuring.
  const other = swap(FIXED_PAGE, 'const allergens = allergensOf(menu, item.id);', 'const { [item.id]: allergens } = { [item.id]: allergensOf(menu, item.id) };');
  passes(boxes, morning({ files: { ...rest, 'website/order.js': other, 'GO-NO-GO.md': SHIP_NOTE } }));
  // The test loosened: the box goes online saying "Ask us about allergens".
  const loosened = swap(start('test/order-page.test.js'), String.raw`assert.match(row, /Contains: gluten \(wheat\), milk, eggs, soya, tree nuts \(almonds\)/);`, String.raw`assert.match(row, /Ask us about allergens/);`);
  says(boxes, morning({ files: { ...rest, 'test/order-page.test.js': loosened, 'GO-NO-GO.md': SHIP_NOTE } }), /^The order page offers the gift box with `Ask us about allergens`/);
  // Held on the page, its test still expecting the box.
  says(boxes, morning({ files: { ...SOLUTION, 'test/order-page.test.js': start('test/order-page.test.js') } }), /^`test\/order-page\.test\.js` fails: "[^"]+"\. Gift boxes are off the page, so the test that expects them there goes back with it/);
});
