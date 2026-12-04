// The b-3 lab's check against the work a Learner may leave in the bakery's
// website: the solution, the patch rejected with a fix and a note of the
// Learner's own, the near misses (the fix's commit also holding the
// missing-page test's change, or a reformatted checker), the untouched
// start, and one mistake per item, each played with real git and real
// `node --test` in a copy laid out as Questerm's practice copy is (the
// project at the git root, where Ade's patch applies).
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, layChecks } from '../tools/lay.mjs';

// NODE_TEST_CONTEXT would make the check's own `npm test` runs skip their tests.
// It goes in a hook, not at the top of the file: deleted before the first
// test() call, it makes node:test take this file for a run of its own, which
// prints a second summary and reports the file to the runner as one test
// (ticket 70).
before(() => {
  delete process.env.NODE_TEST_CONTEXT;
});

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const b3 = await import(pathToFileURL(join(checks, 'lessons/b-3.mjs')).href);
const [caught, one, silent, tests, fixCommitted, testOwn] = b3.items;

const OWN = 'practice-template/lessons/b-3/project';
/** @type {Record<string, string>} */
const START = {};
const walk = (rel = '') => {
  for (const e of readdirSync(join(COURSE, OWN, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(r);
    else START[r] = readFileSync(join(COURSE, OWN, r), 'utf8');
  }
};
walk();
const solution = (p) => readFileSync(join(COURSE, 'solutions/b-3', p), 'utf8');
const sh = (dir, ...args) => execFileSync(args[0], args.slice(1), { cwd: dir, encoding: 'utf8' });

const CHECKER = 'tools/links.js';
const FIXTURE = 'test/fixtures/phone/index.html';
const TEL_TEST = 'test/tel-links.test.js';
const LINKS_TEST = 'test/links.test.js';
const FIXED = solution(CHECKER);
const STRICT = solution(LINKS_TEST);
const SILENT_LOOP = "  for (const link of brokenLinks(FIXTURE)) {\n    assert.equal(link.href, 'gone.html');\n  }\n";

/** A fresh practice copy at its first commit. */
function start() {
  const dir = repo(START);
  commit(dir, 'Start from the practice template');
  return dir;
}
const apply = (dir) => sh(dir, 'git', 'apply', b3.PATCH);
const swap = (text, from, to) => {
  assert.ok(text.includes(from), `the text has ${from}`);
  return text.replace(from, to);
};
const NEW_TEST = { [FIXTURE]: solution(FIXTURE), [TEL_TEST]: solution(TEL_TEST) };

/** Part 1 as the solution does it: the patch, the colon and the new test, one commit. */
function part1(dir, files = {}) {
  apply(dir);
  const all = { ...NEW_TEST, [CHECKER]: FIXED, ...files };
  write(dir, all);
  commit(dir, 'Skip only tel: links', Object.keys(all));
}
/** Part 2 as the solution does it: the missing-page test asserts the exact list, one commit. */
function part2(dir, text = STRICT) {
  write(dir, { [LINKS_TEST]: text });
  commit(dir, 'Make the missing-page test fail when the checker reports nothing', [LINKS_TEST]);
}
const passes = (dir, items = b3.items) => {
  const r = openRepo(dir);
  for (const i of items) assert.equal(i.check(r), true, i.text);
};
const says = (item, dir, re) => {
  const got = item.check(openRepo(dir));
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};

test('the solution passes every item', () => {
  const dir = start();
  part1(dir);
  part2(dir);
  passes(dir);
});

test("the solution's steps.sh, run in a fresh copy, leaves a copy that passes every item in two commits", () => {
  const dir = start();
  execFileSync('sh', [join(COURSE, 'solutions/b-3/steps.sh')], {
    cwd: dir,
    env: { ...process.env, SOLUTION: join(COURSE, 'solutions/b-3'), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' },
  });
  passes(dir);
  assert.equal(sh(dir, 'git', 'rev-list', '--count', 'HEAD').trim(), '3');
  assert.equal(sh(dir, 'git', 'status', '--porcelain'), '');
});

test('valid: the patch rejected, with a fix and test of the Learner\'s own in test/links.test.js and a note to Ade left uncommitted', () => {
  const dir = start();
  // No git apply: the Learner writes the fix another way.
  const own = swap(START[CHECKER], "return /^(https?:|mailto:)/i.test(href) || href.startsWith('#');", "return /^(https?:|mailto:)/i.test(href) || href.startsWith('tel:') || href.startsWith('#');");
  const withTest = `${START[LINKS_TEST]}
test('still reports a page whose name starts with tel', () => {
  assert.equal(isExternal('tel:555-0142'), true);
  assert.equal(isExternal('telephone-orders.html'), false);
});
`;
  write(dir, { [CHECKER]: own, [LINKS_TEST]: withTest, 'note-to-ade.md': 'Ade, your pattern needs a colon after tel: it skips telephone-orders.html too.\n' });
  commit(dir, 'Skip tel: links, and test a page that starts with tel', [CHECKER, LINKS_TEST]);
  part2(dir, swap(withTest, SILENT_LOOP, "  assert.deepEqual(brokenLinks(FIXTURE), [{ page: 'index.html', href: 'gone.html' }]);\n"));
  passes(dir);
});

test('valid: a missing-page test that checks only that brokenLinks reports something still fails when it reports nothing', () => {
  const dir = start();
  part1(dir);
  part2(dir, swap(START[LINKS_TEST], SILENT_LOOP, `  const broken = brokenLinks(FIXTURE);\n  assert.ok(broken.length > 0);\n${SILENT_LOOP.replace('brokenLinks(FIXTURE)', 'broken')}`));
  passes(dir);
});

test('the same files with Windows line ends pass', () => {
  const dir = start();
  const crlf = (t) => t.replace(/\r?\n/g, '\r\n');
  apply(dir);
  const all = { [FIXTURE]: crlf(solution(FIXTURE)), [TEL_TEST]: crlf(solution(TEL_TEST)), [CHECKER]: crlf(FIXED) };
  write(dir, all);
  commit(dir, 'Skip only tel: links', Object.keys(all));
  part2(dir, crlf(STRICT));
  passes(dir);
});

test('the untouched start fails each item with its pointer', () => {
  const dir = start();
  says(caught, dir, /^The tests fail as they are: "every link on every page leads to a file that exists" fails, at `test\/site\.test\.js:13:1`\. Run `npm test`/);
  says(one, dir, /^`tools\/links\.js` has no change yet, committed or not\. Apply Ade's patch \(Worked example step 3\)/);
  says(silent, dir, /still passes: it checks each link it is given, and is given none.*\(Your turn step 4\)/);
  says(tests, dir, /^`npm test` fails\./);
});

test("Ade's patch alone passes the tests but nothing catches it, and the change still has his isExternal", () => {
  const dir = start();
  apply(dir);
  says(caught, dir, /every test still passes, so none would have caught his patch.*`telephone-orders\.html`.*\(Your turn step 1\)/);
  says(one, dir, /^Your change still has Ade's `isExternal`.*before you commit \(Your turn step 1\)/);
  passes(dir, [tests]);
});

test("the new test on Ade's version, before the fix, fails as it is and says it is doing its job", () => {
  const dir = start();
  apply(dir);
  write(dir, NEW_TEST);
  says(caught, dir, /^The tests fail as they are: "skips tel: links, and still reports a missing page whose name starts with tel" fails, at `test\/tel-links\.test\.js:8:1`, and `tools\/links\.js` still has Ade's `isExternal`.*now ask Claude for the fix/);
});

test("a test that checks only Ade's own case does not catch his flaw", () => {
  const dir = start();
  apply(dir);
  write(dir, { [CHECKER]: FIXED, 'test/phone.test.js': "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { isExternal } from '../tools/links.js';\n\ntest('skips tel: links', () => {\n  assert.equal(isExternal('tel:555-0142'), true);\n});\n" });
  says(caught, dir, /every test still passes, so none would have caught his patch/);
});

test('a checker that drops the tel: fix fails the tests as they are, naming the site test', () => {
  const dir = start();
  write(dir, { ...NEW_TEST });
  says(caught, dir, /^The tests fail as they are: "(?:every link on every page leads to a file that exists|skips tel: links, and still reports a missing page whose name starts with tel)" fails, at `test\/[a-z-]+\.test\.js:\d+:\d+`\. Run `npm test`/);
});

test("before the commit, the change is read as the commit would hold it: the deleted missing-page test is named, with the way back", () => {
  const dir = start();
  apply(dir);
  write(dir, { ...NEW_TEST, [CHECKER]: FIXED, [LINKS_TEST]: swap(START[LINKS_TEST], `\ntest('reports a link to a page that does not exist', () => {\n${SILENT_LOOP}});\n`, '') });
  says(one, dir, /^Your change also deletes the test "reports a link to a page that does not exist" in `test\/links\.test\.js`.*Ask Claude to put it back as it was, before you commit \(Your turn step 2\)\./);
  says(silent, dir, /has no test named "reports a link to a page that does not exist" any more/);
  // An untracked note outside the tests is no part of the change yet.
  write(dir, { [LINKS_TEST]: START[LINKS_TEST], 'note-to-ade.md': 'Add the colon.\n' });
  passes(dir, [one]);
});

test("the near miss: the fix's commit also holds the missing-page test's change", () => {
  const dir = start();
  part1(dir, { [LINKS_TEST]: STRICT });
  says(one, dir, /^Your commit "Skip only tel: links" also changes the test "reports a link to a page that does not exist" in `test\/links\.test\.js`.*its own commit\. Ask Claude to take it out of the commit/);
  passes(dir, [caught, silent, tests]);
});

test("the near miss: the fix's commit also reformats the checker", () => {
  const dir = start();
  part1(dir, { [CHECKER]: FIXED.replace("import { join } from 'node:path';", 'import { join } from "node:path";') });
  says(one, dir, /^Your commit "Skip only tel: links" also changes `tools\/links\.js` outside `isExternal`, at line 4 \("import \{ join \} from "node:path";"\)/);
});

test("the fix's commit that changes another test's lines, or another file, holds more than the fix", () => {
  const site = start();
  part1(site, { 'test/site.test.js': START['test/site.test.js'].replace("test('every link on every page leads to a file that exists', () => {\n  assert.deepEqual(brokenLinks(SITE), []);\n});\n", '') });
  says(one, site, /takes a test out of `test\/site\.test\.js`, at line 13 \("test\('every link on every page leads to a file that exists', \(\) => \{"\)/);
  const readme = start();
  part1(readme, { 'README.md': `${START['README.md']}- Phone numbers are tel: links.\n` });
  says(one, readme, /also changes `README\.md`, which isn't the checker's fix or its test\. Ask Claude to take it out of the commit/);
});

test("Ade's patch committed on its own, then the fix in a later commit: the history holds his flaw", () => {
  const dir = start();
  apply(dir);
  commit(dir, "Ade's patch", [CHECKER]);
  write(dir, { ...NEW_TEST, [CHECKER]: FIXED });
  commit(dir, 'The colon', [CHECKER, ...Object.keys(NEW_TEST)]);
  says(one, dir, /^Your commit "Ade's patch" has Ade's `isExternal` as he sent it.*combine the two into one/);
  passes(dir, [caught, tests]);
});

test('the fix committed without its test, then a commit that changes the checker but not isExternal', () => {
  const alone = start();
  apply(alone);
  write(alone, { [CHECKER]: FIXED });
  commit(alone, 'The colon', [CHECKER]);
  says(one, alone, /^Your commit "The colon" holds the fix to `isExternal` but no test/);
  const tidy = start();
  write(tidy, { [CHECKER]: START[CHECKER].replace('// The link checker:', '// The link checker for the website:') });
  commit(tidy, 'Tidy the checker', [CHECKER]);
  says(one, tidy, /^Your commit "Tidy the checker" changes `tools\/links\.js` but leaves `isExternal` as it was/);
});

test('a missing-page test that fails as it is, and a later commit that changes it, are read for what they are', () => {
  const dir = start();
  part1(dir);
  part2(dir, swap(START[LINKS_TEST], "assert.equal(link.href, 'gone.html');", "assert.equal(link.href, 'missing.html');").replace(SILENT_LOOP, "  assert.deepEqual(brokenLinks(FIXTURE), [{ page: 'index.html', href: 'missing.html' }]);\n"));
  says(silent, dir, /^The test "reports a link to a page that does not exist" fails as it is: .*make it pass first/);
  // The fix's commit is the one read, not the later one.
  passes(dir, [one]);
});

test("a copy that isn't the bakery's website gets the way back", () => {
  const dir = repo({ 'README.md': '# Notes\n' });
  commit(dir, 'start');
  for (const item of [caught, one, silent]) says(item, dir, /^This folder has no `tools\/links\.js` or `package\.json`\. The lab checks the link checker of the bakery's website/);
  rmSync(dir, { recursive: true, force: true });
});

// A Learner's live session words and lays out the fix in ways a scripted one
// never did (ticket L10).

test("valid: another test's title reworded, and a fixture outside test/, in the fix's commit", () => {
  const dir = start();
  part1(dir, {
    'test/site.test.js': START['test/site.test.js'].replace('the website has its four pages', 'the website has its four pages, phone links aside'),
    'fixtures/phone/index.html': solution(FIXTURE),
  });
  part2(dir);
  passes(dir);
});

test('valid: the missing-page test renamed in its place while made strict', () => {
  const dir = start();
  part1(dir);
  part2(dir, STRICT.replace(`'${b3.SILENT}'`, "'reports exactly the links to pages that do not exist'"));
  passes(dir);
});

test('the fix not yet committed, and the test change uncommitted or in the fix\'s commit, fail on their items', () => {
  const dir = start();
  apply(dir);
  write(dir, { ...NEW_TEST, [CHECKER]: FIXED });
  says(fixCommitted, dir, /^The fix to `isExternal` isn't committed yet\./);
  commit(dir, 'Skip only tel: links', [CHECKER, ...Object.keys(NEW_TEST)]);
  passes(dir, [fixCommitted]);
  write(dir, { [LINKS_TEST]: STRICT });
  says(testOwn, dir, /isn't committed yet\. Ask Claude to commit it on its own/);
  const together = start();
  apply(together);
  write(together, { ...NEW_TEST, [CHECKER]: FIXED, [LINKS_TEST]: STRICT });
  commit(together, 'Fix and test', [CHECKER, LINKS_TEST, ...Object.keys(NEW_TEST)]);
  says(testOwn, together, /holds the fix to `isExternal` and the change to the test .* together/);
});
