// The a-2 check against the notes/split.md a Learner may leave: the model
// answer, the other valid route (the gift boxes by one subagent, in order),
// the same record in other words and shapes, the near miss (the audit run in
// one place, one endpoint after another), and each other way a record goes
// wrong, each failing on its own item with the hint that names the line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const a2 = await import(pathToFileURL(join(checks, 'lessons/a-2.mjs')).href);

const START = join(COURSE, 'practice-template/lessons/a-2/project');
const MODEL = readFileSync(join(COURSE, 'solutions/a-2', a2.NOTE), 'utf8');
const [patterns, findings, cost, capacity, quantity, kitchen, page, typo, tests] = a2.items;

// A practice copy whose first commit holds the start's notes, with `note`
// as notes/split.md (none when absent).
function copy(note) {
  const dir = repo({ 'notes/this-week.md': readFileSync(join(START, 'notes/this-week.md'), 'utf8') });
  commit(dir, 'start');
  if (note !== undefined) write(dir, { [a2.NOTE]: note });
  return openRepo(dir);
}

/** The model answer with `from` replaced by `to`, which must be in it. */
const swap = (from, to, note = MODEL) => {
  assert.ok(note.includes(from), `the note has ${from}`);
  return note.replace(from, to);
};
const AUDIT = '| Five parallel readers, one per endpoint |';
const GIFT = '| This session, one part after another |';
const COST = /^Cost: .*\n\n/m;
const JOBS = /\| Job \|[\s\S]*?\n\n/;

const passes = (item, r) => assert.equal(item.check(r), true);
const says = (item, r, re) => {
  const got = item.check(r);
  assert.notEqual(got, true, 'expected a hint');
  assert.match(got, re);
};
const all = (r) => [patterns, findings, cost].forEach((item) => passes(item, r));

test('the model answer passes every item', () => {
  all(copy(MODEL));
});

test('the other valid route passes: one subagent did the gift boxes, the three parts in order, and the reason says why', () => {
  all(copy(swap(GIFT, '| One subagent, the three parts in order |')));
  all(copy(swap(GIFT, '| One subagent, doing the order page, then the kitchen list, then the prep report |')));
});

test('the same record in other words and shapes passes: a list of jobs, a cost line of its own and the findings as a list', () => {
  const list = `# How Friday's jobs ran

- Slots to 20: this session, because it's one value and the tests that read it.
- The endpoint audit: one read-only subagent per endpoint, at the same time, since the reads are independent and change nothing.
- **Gift boxes**: in this session, one part after another, because the kitchen list must match what the order page sells.
- The Chirstmas typo: fixed directly, it's one word.
- Prep report: a scheduled run every evening before a pickup day, since nobody is there to start it.

What it cost: five readers spent about five reading sessions' worth of tokens, to finish in the time of one.

## Audit findings

- GET /api/days: nothing missing
- GET /api/slots: throws on an order whose slot isn't in data/slots.json
- GET /api/orders: an unknown day gives an empty list
- POST /api/orders: quantities weren't checked; now a whole number from 1 to 20
- GET /api/stock: nothing missing
`;
  all(copy(list));
  const headings = `# Ready by Friday

## Capacity to 20

This session: one value in data/slots.json.

## The audit

Five subagents in parallel, not one endpoint after another, because the reads don't depend on each other.

## Gift boxes

One after another, first the order page, then the kitchen list, since they share the box rules in lib/menu.js.

## The typo

This session, not a saved workflow: a workflow costs more to set up than one word.

## The prep report

Scheduled for every evening before a pickup day: it runs when nobody is there.

The readers cost about five sessions' worth, against one session for the rest.

## What the audit found

| Endpoint | Finding |
| --- | --- |
| \`GET /api/days\` | Nothing missing |
| \`GET /api/slots\` | Throws on a slot that isn't in data/slots.json |
| \`GET /api/orders\` | An unknown day gives an empty list |
| \`POST /api/orders\` | A line's quantity wasn't checked |
| \`GET /api/stock\` | Nothing missing |
`;
  all(copy(headings));
});

test('a note Claude saved with Windows line ends passes the same way', () => {
  all(copy(MODEL.replace(/\n/g, '\r\n')));
});

test('the near miss: every job recorded, but the audit run in this session, one endpoint after another, fails on its pattern', () => {
  const r = copy(swap(AUDIT, '| This session, one endpoint after another |'));
  says(patterns, r, /^Line 8 of `notes\/split\.md` gives the audit as "This session, one endpoint after another"\. It ran in one place, one endpoint after another\. Its five reads don't depend on each other and change nothing: that is the job for parallel readers, one per endpoint\.$/);
  passes(findings, r);
  passes(cost, r);
  says(patterns, copy(swap(AUDIT, '| One subagent, one endpoint at a time |')), /gives the audit as .*that is the job for parallel readers/);
});

test('the start, with no note, fails every item with the way to write it', () => {
  const r = copy();
  for (const item of [patterns, findings, cost]) says(item, r, /^There's no `notes\/split\.md`\. Write it in your editor/);
});

test("the audit's findings alone, as its readers left them, pass the findings and name what is still missing", () => {
  const r = copy(MODEL.replace(JOBS, '').replace(COST, ''));
  says(patterns, r, /doesn't say how any of Nadia's five jobs ran yet/);
  passes(findings, r);
  says(cost, r, /doesn't say what the split cost/);
});

test('the gift boxes run at once fail: their three parts share the box rules', () => {
  for (const way of ['Three subagents at once, one per place', 'Three subagents in parallel', 'One subagent per part', 'Three sessions, each in its own worktree'])
    says(patterns, copy(swap(GIFT, `| ${way} |`)), /^Line 9 of `notes\/split\.md` gives the gift boxes as .* can't run its three parts at once: all three use the box rules in `lib\/menu\.js`/);
});

test('the gift boxes in order, with a reason that says nothing of what the parts share, fail on the reason', () => {
  const r = copy(swap('| Each part uses the box rules in `lib/menu.js`, so the parts depend on each other. The back office has sold and labelled boxes since November; it needed checking, not changing |', '| It was quicker |'));
  says(patterns, r, /gives the gift boxes as .* runs in order, but its reason doesn't say why/);
});

test("Claude's saved workflow for the typo fails, and so does a subagent for it", () => {
  says(patterns, copy(swap('| This session, directly |', '| A saved workflow, so it can run again |')), /^Line 10 of `notes\/split\.md` gives the typo as "A saved workflow, so it can run again"\. It is one word: a saved workflow is a script you write and read before it runs/);
  says(patterns, copy(swap('| This session, directly |', '| A subagent |')), /gives the typo as "A subagent"\. It is one word: splitting it costs more than the fix/);
});

test('a prep report that is not scheduled fails, and so does a subagent for the slots', () => {
  says(patterns, copy(swap('| A scheduled run of `run/run.sh run/prompts/prep-report.md` |', '| This session, by hand each evening |')), /^Line 11 of `notes\/split\.md` gives the prep report as .* runs every evening before a pickup day, when nobody is there: that is a scheduled run/);
  says(patterns, copy(swap('| This session | One value', '| A subagent | One value')), /^Line 7 .* gives raising each slot to 20 as "A subagent"\. It is one value in `data\/slots\.json`/);
});

test('the audit run in worktrees or as an agent team fails, naming what each costs', () => {
  says(patterns, copy(swap(AUDIT, '| Five sessions, each in its own worktree |')), /only reads: nothing collides, so worktrees add setup and a merge for nothing/);
  says(patterns, copy(swap(AUDIT, '| An agent team of five |')), /none needs another's findings: subagents fit, and an agent team costs significantly more/);
});

test('a way turned down in the same breath is not the way it ran', () => {
  all(copy(swap('| This session, directly |', '| This session, not a saved workflow |')));
  all(copy(swap(AUDIT, '| Five readers in parallel, not one after another |')));
});

test('a job with no row, no way or no reason fails, naming the job and the line', () => {
  says(patterns, copy(MODEL.replace(/^\| Fix "Chirstmas".*\n/m, '')), /has no row for the typo\. Add one: how it ran, and why/);
  says(patterns, copy(swap('| This session | One value', '| Done | One value')), /^Line 7 of `notes\/split\.md` names raising each slot to 20 but not how it ran/);
  says(patterns, copy(swap('| It runs when nobody is there |', '| |')), /^Line 11 of `notes\/split\.md` says how the prep report ran but not why\. Add "because" and your reason/);
});

test("an endpoint the audit's record leaves out, or names with no finding, fails", () => {
  says(findings, copy(MODEL.replace(/^\| `GET \/api\/stock`.*\n/m, '')), /has no finding for `GET \/api\/stock`\. The audit read all five endpoints/);
  says(findings, copy(MODEL.replace(/^\| `POST \/api\/orders`.*$/m, '| `POST /api/orders` | | |')), /^Line 22 of `notes\/split\.md` names `POST \/api\/orders` but gives no finding/);
  says(findings, copy(MODEL.replace(/GET \/api\/orders/, 'The orders list')), /has no finding for `GET \/api\/orders`/);
});

test('a note with no line on what the split cost fails the cost line, and a reason that mentions a cost is no cost line', () => {
  says(cost, copy(MODEL.replace(COST, '')), /doesn't say what the split cost\. Add a line: what the audit's readers spent against one session/);
  says(cost, copy(swap('| One word |', '| A workflow would cost more than one word |', MODEL.replace(COST, ''))), /doesn't say what the split cost/);
});

test('the entries the note reads keep their lines, cells and reasons', () => {
  const rows = a2.entriesOf(MODEL).filter((e) => e.why !== null).map((e) => [e.line, e.name.slice(0, 12)]);
  assert.deepEqual(rows.slice(0, 5), [[7, 'Raise each s'], [8, 'Audit every '], [9, 'Gift boxes o'], [10, 'Fix "Chirstm'], [11, 'The prep rep']]);
});

// The whole start, every file of the project, read once.
function readTree(root, rel = '') {
  const out = {};
  for (const name of readdirSync(join(root, rel))) {
    const path = rel ? `${rel}/${name}` : name;
    if (statSync(join(root, path)).isDirectory()) Object.assign(out, readTree(root, path));
    else out[path] = readFileSync(join(root, path), 'utf8');
  }
  return out;
}
const TREE = readTree(START);
const renamed = (files) => Object.fromEntries(Object.entries(files).map(([k, v]) => [k.replace(/^dot-claude\//, '.claude/').replace(/^dot-gitignore$/, '.gitignore').replace(/^dot-env$/, '.env'), v]));

/** A full practice copy at its first commit; with `solved`, the solution laid by its steps.sh. */
function project(solved) {
  const dir = repo(renamed(TREE), { nested: true });
  commit(dir, 'Start from the practice template');
  if (solved) {
    const sol = mkdtempSync(join(tmpdir(), 'a2-solution-'));
    write(sol, readTree(join(COURSE, 'solutions/a-2')));
    execFileSync('sh', [join(sol, 'steps.sh')], { cwd: dir, env: { ...process.env, SOLUTION: sol } });
    rmSync(sol, { recursive: true, force: true });
  }
  return openRepo(dir);
}

test("the work itself: the start fails each item by name, and the solution passes every one", () => {
  const start = project(false);
  says(capacity, start, /gives each slot a capacity of 12/);
  says(quantity, start, /`POST \/api\/orders` saved an order for 0 butter croissants/);
  says(kitchen, start, /give 0 of `butter-croissant`, not 2/);
  says(page, start, /doesn't offer the pastry gift box/);
  says(typo, start, /still says "Chirstmas"/);
  const solved = project(true);
  for (const item of [capacity, quantity, kitchen, page, typo, tests]) passes(item, solved);
});

// Real 2.1.311 plays of Your turn step 3: each patch is the copy's change
// from its start. Kitchen and order-page tests change too, so the tests
// item needs a test that fails when the quantity check is taken out.
const livePatch = (variant) => readFileSync(new URL(`fixtures/a-2/live-${variant}.patch`, import.meta.url), 'utf8');
function played(variant, { leaveOut } = {}) {
  const r = project(false);
  const args = ['-p1', '--quiet', '--forward'];
  execFileSync('patch', args, { cwd: r.dir, input: livePatch(variant) });
  if (leaveOut) execFileSync('git', ['checkout', '--', leaveOut], { cwd: r.dir });
  return r;
}

test('real plays: each one with a quantity test passes the tests item; the same work with that test left out fails it, though other tests changed', () => {
  for (const variant of ['careful', 'terse', 'miss']) passes(tests, played(variant));
  const noQuantityTest = played('miss', { leaveOut: 'test/orders.test.js' });
  passes(quantity, noQuantityTest);
  says(tests, noQuantityTest, /Every test still passes with `api\/orders\.js` as it started, so no test checks the quantity check/);
});
