// i-6's check against what a Learner may leave: the untouched start, the
// solution and the reviewer on sonnet with the reason written down, the near
// misses (the fix with no test, and a test written after the fix that passes
// on the code before it too), Claude's first reviewer kept (with Edit), the
// test seen failing before the fix, a fix that breaks another test, and each
// other way the reviewer's file goes wrong. The start is laid as Questerm
// lays it, the guide's inert names restored; the tests run as `npm test`
// runs them, on the copy and on the code its first commit holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const i6 = await import(pathToFileURL(join(checks, 'lessons/i-6.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const [readOnly, proved, passing] = i6.items;

const START = {};
const walk = (dir, rel = '', as = '') => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const a = as ? `${as}/${RESTORE[e.name] ?? e.name}` : (RESTORE[e.name] ?? e.name);
    if (e.isDirectory()) walk(dir, r, a);
    else START[a] = readFileSync(join(dir, r));
  }
};
walk(join(COURSE, 'practice-template/lessons/i-6/project'));

const text = (p) => readFileSync(join(COURSE, 'solutions/i-6', p), 'utf8');
const AGENT = text('dot-claude/agents/back-office-reviewer.md');
const DRAFT = text('stages/draft/back-office-reviewer.md');
const ORDERS = text('api/orders.js');
const TESTS = text('test/orders.test.js');
const LOG = text('notes/review-log.md');
const SKILL = text('dot-claude/skills/add-menu-item/SKILL.md');
const DONE = {
  [i6.AGENT]: AGENT,
  [i6.ORDER_TESTS]: TESTS,
  [i6.ORDERS]: ORDERS,
  'notes/review-log.md': LOG,
  '.claude/skills/add-menu-item/SKILL.md': SKILL,
};
const START_ORDERS = String(START[i6.ORDERS]);
const START_TESTS = String(START[i6.ORDER_TESTS]);

const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};
// The test Claude writes after the fix when it is asked for the fix first:
// an order for Friday 13 November, a day data/slots.json has no slots on, so
// the code before the fix refuses it too.
const AFTER_THE_FIX = `test('a pickup time that has passed is refused', async () => {
  const reply = await post(freshData(), { ...order('08:00'), pickup: { day: '2026-11-13', slot: '08:00' } });
  assert.equal(reply.status, 400);
});
`;
const PAPER_BAG = "test('an order can include a paper bag'";
const withTest = (body, source = START_TESTS) => swap(source, PAPER_BAG, `${body}\n${PAPER_BAG}`);

// A practice copy with `files` over the start; `gone` names files deleted.
function copy(files = {}, gone = []) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  for (const p of gone) rmSync(join(dir, p));
  return openRepo(dir);
}
const passes = (r, items = i6.items) => { for (const i of items) assert.equal(i.check(r), true, i.text); };
const says = (item, r, re) => { const got = item.check(r); assert.notEqual(got, true, item.text); assert.match(got, re); };

test('the untouched start fails with its pointers, and its own tests pass', () => {
  const r = copy();
  says(readOnly, r, /^There's no `\.claude\/agents\/back-office-reviewer\.md` yet\. Ask Claude to create the back-office-reviewer subagent/);
  says(proved, r, /^No test in `test\/` has changed yet\. Prove the reviewer's finding first: add a test to `test\/orders\.test\.js` that sends a pickup time that has passed/);
  passes(r, [passing]);
  // The seeded problem: createOrder checks that the slot exists, not that its time has passed.
  assert.match(START_ORDERS, /There is no \$\{pickup\.slot/);
  assert.doesNotMatch(START_ORDERS, /passed/);
});

test('the solution passes every item: the reviewer read-only on haiku, the test seen failing before the fix', () => {
  passes(copy(DONE));
  assert.match(AGENT, /^tools: Read, Grep, Glob$/m);
  assert.match(AGENT, /^model: haiku$/m);
  assert.doesNotMatch(AGENT, /^effort:/m);
  assert.match(SKILL, /^5\. Hand the diff to the `back-office-reviewer` agent/m);
});

test('valid: the reviewer on sonnet, read-only, with the reason in the log', () => {
  const sonnet = swap(AGENT, 'model: haiku', 'model: sonnet');
  const log = `${LOG}\nThe reviewer runs on sonnet: it weighs a form's behaviour against its tests, which a mid-sized model does better than haiku.\n`;
  passes(copy({ ...DONE, [i6.AGENT]: sonnet, 'notes/review-log.md': log }));
});

test('valid: the test in a file of its own, and the check in a module of its own', () => {
  const own = `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handle } from '../api/index.js';

test('an order for a slot earlier that morning is turned away', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'late-'));
  cpSync(join(import.meta.dirname, '..', 'data'), dataDir, { recursive: true });
  const body = JSON.stringify({ customer: { name: 'Ivo Marsh', email: 'ivo.marsh@example.com' }, pickup: { day: '2026-11-15', slot: '09:00' }, items: [{ id: 'butter-croissant', quantity: 2 }] });
  const reply = await handle({ method: 'POST', path: '/api/orders', body }, { dataDir, now: new Date(2026, 10, 15, 9, 40) });
  assert.equal(reply.status, 400);
});
`;
  const module = `/** Whether a pickup slot's time is at or before now, both as the files write them. */
export const hasPassed = (day, slot, now) => \`\${day}T\${slot}\` <= now;
`;
  const orders = swap(swap(START_ORDERS, "import { slotsFor } from './slots.js';", "import { hasPassed } from './pickup.js';\nimport { slotsFor } from './slots.js';"),
    "\n\n  const orders = await readData(dataDir, 'orders.json');",
    "\n  if (hasPassed(pickup.day, pickup.slot, localTime(now))) return refuse(400, 'That pickup time has already passed.');\n\n  const orders = await readData(dataDir, 'orders.json');");
  passes(copy({ ...DONE, [i6.ORDER_TESTS]: START_TESTS, [i6.ORDERS]: orders, 'api/pickup.js': module, 'test/pickup.test.js': own }));
});

test('files saved with Windows line ends pass the same way', () => {
  const crlf = Object.fromEntries(Object.entries(DONE).map(([p, t]) => [p, t.replace(/\n/g, '\r\n')]));
  passes(copy(crlf));
});

test('work the Learner committed is read against the first commit, as it is uncommitted', () => {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, DONE);
  commit(dir, 'Refuse a pickup time that has passed');
  passes(openRepo(dir));
});

test('the near miss: the fix in api/orders.js with no test', () => {
  const r = copy({ ...DONE, [i6.ORDER_TESTS]: START_TESTS });
  says(proved, r, /^`api\/orders\.js` has changed, but no test in `test\/` has, so nothing shows the reviewer's finding failing before the fix\. Add the test "a pickup time that has passed is refused" to `test\/orders\.test\.js`/);
  passes(r, [readOnly, passing]);
});

test('the near miss: a test written after the fix that passes on the code before it too', () => {
  const r = copy({ ...DONE, [i6.ORDER_TESTS]: withTest(AFTER_THE_FIX) });
  says(proved, r, /^The test "a pickup time that has passed is refused" passes on `api\/orders\.js` as it was before the fix too, so it never showed the finding failing\. Send an order for a slot `data\/slots\.json` has, such as 08:00 on Saturday 14 November/);
  passes(r, [readOnly, passing]);
});

test("the test seen failing before the fix: the finding's test fails, and so does npm test", () => {
  const r = copy({ [i6.AGENT]: AGENT, [i6.ORDER_TESTS]: TESTS });
  says(proved, r, /^The test "a pickup time that has passed is refused" fails \(test\/orders\.test\.js:\d+:\d+\).*That's the finding seen failing, before any fix: now make `createOrder` in `api\/orders\.js` refuse a pickup time that has passed/);
  says(passing, r, /^`npm test` fails: "a pickup time that has passed is refused" \(test\/orders\.test\.js:\d+:\d+\)/);
});

test('a fix that refuses the slots still to come breaks the other tests, and fails by name', () => {
  const r = copy({ ...DONE, [i6.ORDERS]: swap(ORDERS, '<= localTime(now)', '>= localTime(now)') });
  says(proved, r, /^The test "a phone order is saved with its total in pence" fails with your change \(test\/orders\.test\.js:\d+:\d+\): AssertionError \[ERR_ASSERTION\]: Expected values to be strictly equal\. Read what it expected, and what `createOrder` in `api\/orders\.js` gave\.$/);
  says(passing, r, /^`npm test` fails: "a phone order is saved with its total in pence"/);
});

test("Claude's first reviewer kept: Edit, so it can fix what it finds, fails by its line", () => {
  says(readOnly, copy({ ...DONE, [i6.AGENT]: DRAFT }), /^Line 4 of `\.claude\/agents\/back-office-reviewer\.md` gives the reviewer `Edit`, so it could change what it reviews\. A reviewer reports and the main session makes the change: keep it to Read, Grep and Glob\.$/);
});

test('a reviewer with every tool, a command tool, a name the request misses, no description or no frontmatter fails by name', () => {
  says(readOnly, copy({ [i6.AGENT]: AGENT.replace(/^tools: .*\n/m, '') }), /^With no `tools:` line the reviewer gets every tool the main session has/);
  says(readOnly, copy({ [i6.AGENT]: swap(AGENT, 'tools: Read, Grep, Glob', 'tools: Read, Grep, Glob, Bash') }), /gives the reviewer `Bash`, so it could run commands, and change files with them/);
  says(readOnly, copy({ [i6.AGENT]: swap(AGENT, 'tools: Read, Grep, Glob', 'tools:\n  - Read\n  - Write') }), /gives the reviewer `Write`, so it could change what it reviews/);
  says(readOnly, copy({ [i6.AGENT]: swap(AGENT, 'name: back-office-reviewer', 'name: reviewer') }), /names the agent `reviewer`, so a request for back-office-reviewer won't find it/);
  says(readOnly, copy({ [i6.AGENT]: AGENT.replace(/^description: .*\n/m, '') }), /has no `description:`, and Claude Code loads no agent without one/);
  says(readOnly, copy({ [i6.AGENT]: AGENT.replace(/^---\n/, '') }), /must start with its frontmatter/);
  // A YAML list of read-only tools, or fewer of them, still only reads.
  passes(copy({ [i6.AGENT]: swap(AGENT, 'tools: Read, Grep, Glob', 'tools:\n  - Read\n  - Grep') }), [readOnly]);
});

test('a test file that fails to load before the fix, since it imports what the fix adds, shows the finding failing', () => {
  const orders = swap(ORDERS, 'export function localTime', `export const hasPassed = (pickup, now) => \`\${pickup.day}T\${pickup.slot}\` <= localTime(now);\n\nexport function localTime`);
  const tests = `${TESTS}\nimport { hasPassed } from '../api/orders.js';\n\ntest('08:00 has passed at 10:30 that morning', () => {\n  assert.equal(hasPassed({ day: '2026-11-14', slot: '08:00' }, new Date(2026, 10, 14, 10, 30)), true);\n});\n`;
  passes(copy({ ...DONE, [i6.ORDERS]: orders, [i6.ORDER_TESTS]: tests }), [proved, passing]);
});

// The miss run at v2.1.311 passed the check with no "not acted on" in its
// log, the form changed for findings nobody checked, and the skill with no
// reviewer step (test/fixtures/i-6/miss-review-log.md, miss-SKILL.md).
const MISS_LOG = readFileSync(join(COURSE, 'test/fixtures/i-6/miss-review-log.md'), 'utf8');
const MISS_SKILL = readFileSync(join(COURSE, 'test/fixtures/i-6/miss-SKILL.md'), 'utf8');
const [, , , smaller, logged, decided, inSkill] = i6.items;

test('a real miss: the log says no "not acted on", the form changed unreviewed, the skill names no reviewer', () => {
  says(logged, copy({ ...DONE, [i6.LOG]: MISS_LOG }), /line 2 doesn't say finding 1 was not acted on: "Labels: the reviewer was wrong"/);
  const app = `${String(START['back-office/app.js'])}\n// aria-invalid on the slot\n`;
  says(decided, copy({ ...DONE, 'back-office/app.js': app }), /^`back-office\/app\.js` has changed, but no line of `notes\/review-log\.md` says a finding was acted on there\./);
  passes(copy({ ...DONE, 'back-office/app.js': app, [i6.LOG]: `${LOG}3. The slot field gives no error to a screen reader: acted on in back-office/app.js, checked with the reader on the form.\n` }), [decided]);
  says(inSkill, copy({ ...DONE, [i6.SKILL]: MISS_SKILL }), /doesn't name `back-office-reviewer`/);
  says(inSkill, copy({ ...DONE, [i6.SKILL]: swap(SKILL, ' Treat what it reports as leads: open the line it cites before you change anything.', '') }), /names the reviewer, but not what to do with its report/);
});

test('the reviewer on a smaller model, and the log in other words', () => {
  says(smaller, copy({ ...DONE, [i6.AGENT]: AGENT.replace(/^model: .*\n/m, '') }), /has no `model:` line/);
  says(smaller, copy({ ...DONE, [i6.AGENT]: swap(AGENT, 'model: haiku', 'model: opus') }), /says `model: opus`/);
  const words = '# Review\n\n- Quantity boxes unlabelled: not acted on, each sits in its label in back-office/app.js.\n- Pickup time that has passed: acted on, the new test in test/orders.test.js failed first.\n';
  passes(copy({ ...DONE, [i6.LOG]: words }), [logged]);
  says(logged, copy({ ...DONE, [i6.LOG]: '# Review\n' }), /has no line for finding 1/);
});
