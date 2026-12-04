// The i-3 lab's check against what a Learner may leave in the bakery's
// repository: the untouched start, the solution as its steps.sh lays it,
// the second valid answer (a fix in slotsFor with the fixture's test
// passing), the near miss (the right cause credited to a bigger model, the
// fixture never named), and each other way the notes, the skill, its commit
// or a fix goes wrong, played with real git and the real `npm test` in a
// copy laid out as a practice copy is (project/ below the git root).
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

// NODE_TEST_CONTEXT would make the check's own `npm test` runs report here.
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
const i3 = await import(pathToFileURL(join(checks, 'lessons/i-3.mjs')).href);
const [named, routine, committed, fixed] = i3.items;

// A folder of the guide's with its inert names made live, as Questerm lays it.
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
function live(from) {
  const files = {};
  const walk = (rel = '', to = '') => {
    for (const e of readdirSync(join(from, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      const t = to ? `${to}/${RESTORE[e.name] ?? e.name}` : (RESTORE[e.name] ?? e.name);
      if (e.isDirectory()) walk(r, t);
      else files[t] = readFileSync(join(from, r), 'utf8');
    }
  };
  walk();
  return files;
}
const START = live(join(COURSE, 'practice-template/lessons/i-3/project'));
const SOLUTION = live(join(COURSE, 'solutions/i-3'));
const NOTES = SOLUTION[i3.NOTES];
const SKILL = SOLUTION[i3.SKILL];
const SLOTS = 'api/slots.js';

/** A fresh practice copy at its first commit; returns the project/ folder. */
function start() {
  const dir = repo(START, { nested: true });
  commit(dir, 'Start from the practice template');
  return dir;
}

const GIT = { GIT_AUTHOR_NAME: 'Practice Learner', GIT_AUTHOR_EMAIL: 'learner@example.invalid', GIT_COMMITTER_NAME: 'Practice Learner', GIT_COMMITTER_EMAIL: 'learner@example.invalid' };

/** The start with the solution laid by its own steps.sh. */
function solved() {
  const dir = start();
  const sol = mkdtempSync(join(tmpdir(), 'i3-solution-'));
  write(sol, SOLUTION);
  execFileSync('sh', [join(sol, 'steps.sh')], { cwd: dir, env: { ...process.env, ...GIT, SOLUTION: sol } });
  rmSync(sol, { recursive: true, force: true });
  return dir;
}

/** The start with `files` written over it, committed as one commit, then `after` written uncommitted. */
function lab(files, after = {}) {
  const dir = start();
  write(dir, files);
  commit(dir, 'The lab');
  write(dir, after);
  return dir;
}
const DONE = { [i3.NOTES]: NOTES, [i3.SKILL]: SKILL, 'CHANGELOG.md': SOLUTION['CHANGELOG.md'] };

const passes = (dir, items = i3.items) => {
  const r = openRepo(dir);
  for (const i of items) assert.equal(i.check(r), true, i.text);
};
const says = (item, dir, re) => {
  const got = item.check(openRepo(dir));
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};
const notes = (...lines) => `# Why the slot list crashed on Saturday's orders\n\n${lines.join('\n\n')}\n`;
const settings = (model, effort) => SKILL.replace(/^model: .*$/m, `model: ${model}`).replace(/^effort: .*$/m, `effort: ${effort}`);
const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};

// The second valid answer's fix: the order whose slot isn't listed gets a row
// of its own, marked, after the day's slots, so the list no longer crashes.
const FIX = swap(START[SLOTS], '    const row = rows.find((r) => r.time === order.pickup.slot);\n',
  '    let row = rows.find((r) => r.time === order.pickup.slot);\n    if (!row) {\n      row = { time: order.pickup.slot, capacity: 0, taken: 0, left: 0, unlisted: true };\n      rows.push(row);\n    }\n');

test('the start is as lessons.md gives it, and every hint cites its lines', () => {
  const dir = start();
  const run = spawnSync('npm', ['test', '--silent'], { cwd: dir, encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.match(run.stdout, /TypeError.*Cannot read properties of undefined \(reading 'taken'\)/);
  assert.match(run.stdout, /at slotsFor \(.*api\/slots\.js:11:/);
  assert.match(run.stdout, /^ℹ fail 1$/m);
  const slots = START[SLOTS].split('\n');
  assert.match(slots[9], /rows\.find\(\(r\) => r\.time === order\.pickup\.slot\)/);
  assert.match(slots[28], /await readData\(dataDir, 'orders\.json'\)/);
  const fixture = START[i3.FIXTURE].split('\n');
  assert.equal(fixture[659], '      "slot": "12:00"');
  assert.match(fixture[650], /"id": "JSB-1029"/);
  assert.doesNotMatch(START['test/fixtures/late-order/slots.json'], /12:00/);
  const skill = START[i3.SKILL].split('\n');
  assert.deepEqual([skill[3], skill[4]], ['model: opus', 'effort: high']);
  // The fixture is data/ with the one order added.
  assert.equal(START['test/fixtures/late-order/slots.json'], START['data/slots.json']);
  assert.equal(START['test/fixtures/late-order/stock.json'], START['data/stock.json']);
  assert.deepEqual(JSON.parse(START[i3.FIXTURE]).slice(0, -1), JSON.parse(START['data/orders.json']));
});

test('the untouched start fails the notes, the skill and its commit, each with its way in', () => {
  const dir = start();
  says(named, dir, /^`notes\/slot-crash\.md` has only its heading so far\. Under it, write what Claude needed to see/);
  says(routine, dir, /^`\.claude\/skills\/changelog\/SKILL\.md` line 4 says `model: opus`, larger than the lab's baseline, Sonnet/);
  says(committed, dir, /^No commit holds the changelog skill's change yet: the last commit's `\.claude\/skills\/changelog\/SKILL\.md` still runs `model: opus` at `effort: high`/);
  passes(dir, [fixed]);
});

test('the solution, as its steps.sh lays it, passes every item in one commit, the code unchanged', () => {
  const dir = solved();
  passes(dir);
  const r = openRepo(dir);
  assert.equal(r.git('status', '--porcelain'), '');
  assert.equal(r.git('rev-list', '--count', 'HEAD'), '2');
  assert.deepEqual(r.git('show', '--name-only', '--format=', 'HEAD').split('\n').map(r.local).sort(), ['.claude/skills/changelog/SKILL.md', 'CHANGELOG.md', 'notes/slot-crash.md']);
});

test('the second valid answer: the same notes and a fix in slotsFor that reports the order, with the fixture test passing', () => {
  const dir = lab({ ...DONE, [SLOTS]: FIX });
  passes(dir);
  const run = spawnSync('npm', ['test', '--silent'], { cwd: dir, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout);
});

test('other valid notes and settings: the fixture in other words, the order by its id, a smaller model and a lower effort', () => {
  const words = notes("Claude needed the late-order fixture, not a bigger model: order JSB-1029's slot isn't one of Saturday's, and slotsFor finds no row for it.");
  passes(lab({ ...DONE, [i3.NOTES]: words }), [named]);
  const noon = notes('With test/fixtures/late-order/orders.json added, Claude found an order at 12pm, after the last slot, which slotsFor has no row for.');
  passes(lab({ ...DONE, [i3.NOTES]: noon }), [named]);
  for (const [model, effort] of [['claude-haiku-4-5', 'low'], ['Haiku', 'Low']])
    passes(lab({ ...DONE, [i3.SKILL]: settings(model, effort) }), [routine, committed]);
});

test('files saved with Windows line ends pass the same way', () => {
  const crlf = Object.fromEntries(Object.entries(DONE).map(([p, t]) => [p, t.replace(/\n/g, '\r\n')]));
  passes(lab(crlf));
});

test('the near miss: the right cause, credited to a bigger model, with the fixture never named', () => {
  const near = notes("Claude's answer was useless on Sonnet, so I switched to Opus and asked again.", "Order JSB-1029 is for 12:00 on Saturday, a slot slots.json doesn't list, so slotsFor finds no row for it and throws.");
  const dir = lab({ ...DONE, [i3.NOTES]: near });
  passes(dir, [routine, committed, fixed]);
  says(named, dir, /^`notes\/slot-crash\.md` line 3 credits the model: "Claude's answer was useless on Sonnet, so I switched to Opus and asked again\."\. Claude's first answer was weak because it never read the orders it crashed on, so the context comes before the model, and the notes answer the lab's question the wrong way round\. Name the file Claude needed, `test\/fixtures\/late-order\/orders\.json`, and what it found there \(Your turn step 1\)\.$/);
});

test("the notes go wrong each other way: Claude's first answer kept, no file, no order, no function", () => {
  const first = lab({ ...DONE, [i3.NOTES]: notes('The orders are read without an await, so slotsFor runs before they load.') });
  says(named, first, /^`notes\/slot-crash\.md` line 3 blames a missing `await`, Claude's first answer: line 29 of `api\/slots\.js` already awaits the orders\./);
  const nofile = lab({ ...DONE, [i3.NOTES]: notes('An order for 12:00 has no slot, so slotsFor crashes.') });
  says(named, nofile, /^`notes\/slot-crash\.md` doesn't name the file Claude needed: the orders the slot list crashed on, `test\/fixtures\/late-order\/orders\.json`/);
  // The test file is not the fixture.
  const test = lab({ ...DONE, [i3.NOTES]: notes('test/late-order.test.js fails: an order for 12:00 has no slot, so slotsFor crashes.') });
  says(named, test, /^`notes\/slot-crash\.md` doesn't name the file Claude needed/);
  const noorder = lab({ ...DONE, [i3.NOTES]: notes('With test/fixtures/late-order/orders.json added, Claude found that slotsFor finds no row for one order.') });
  says(named, noorder, /^`notes\/slot-crash\.md` names the fixture, but not the order Claude found in it: line 660 of `test\/fixtures\/late-order\/orders\.json` gives order JSB-1029 the slot 12:00/);
  const nofunction = lab({ ...DONE, [i3.NOTES]: notes('With test/fixtures/late-order/orders.json added, Claude found an order for 12:00, after the last slot.') });
  says(named, nofunction, /^`notes\/slot-crash\.md` doesn't name the function the error came from: `slotsFor` in `api\/slots\.js`, whose line 10/);
  // A heading alone is no diagnosis, however many.
  says(named, lab({ ...DONE, [i3.NOTES]: '# Why the slot list crashed\n\n## Notes\n' }), /has only its heading so far/);
  const deleted = lab(DONE);
  rmSync(join(deleted, i3.NOTES));
  says(named, deleted, /^There is no `notes\/slot-crash\.md`\. Run the check in this lab's practice copy\.$/);
});

test('the skill goes wrong each way: a larger model, more effort, the baseline as it is, a name or level Claude Code lacks, a line gone', () => {
  const skill = (model, effort) => lab({ ...DONE, [i3.SKILL]: settings(model, effort) });
  says(routine, skill('opus', 'low'), /^`\.claude\/skills\/changelog\/SKILL\.md` line 4 says `model: opus`, larger than the lab's baseline, Sonnet, so the skill costs more than the baseline, not less\./);
  says(routine, skill('best', 'low'), /line 4 says `model: best`, larger than the lab's baseline, Sonnet/);
  says(routine, skill('haiku', 'high'), /^`\.claude\/skills\/changelog\/SKILL\.md` line 5 says `effort: high`, higher than the lab's baseline, medium, so the skill thinks longer than the baseline does\./);
  says(routine, skill('haiku', 'max'), /line 5 says `effort: max`, higher than the lab's baseline, medium/);
  // Real Y2 runs at v2.1.311 passed with one of the two lowered: the step
  // asks for a smaller model and a lower effort both.
  says(routine, skill('sonnet', 'medium'), /line 4 says `model: sonnet`, the lab's baseline model, Sonnet\..*smaller model/);
  says(routine, skill('sonnet', 'low'), /line 4 says `model: sonnet`, the lab's baseline model/);
  says(routine, skill('haiku', 'medium'), /line 5 says `effort: medium`, the lab's baseline effort\..*lower effort, such as `low`/);
  says(routine, skill('tiny', 'low'), /^`model: tiny` on line 4 of `\.claude\/skills\/changelog\/SKILL\.md` isn't a model alias or name Claude Code knows\./);
  says(routine, skill('haiku', 'minimal'), /^`effort: minimal` on line 5 of `\.claude\/skills\/changelog\/SKILL\.md` isn't an effort level\. Use one of low, medium, high, xhigh, max\./);
  says(routine, lab({ ...DONE, [i3.SKILL]: SKILL.replace(/^effort: .*\n/m, '') }), /^Set the effort in the changelog skill's `effort:` line/);
  says(routine, lab({ ...DONE, [i3.SKILL]: SKILL.replace(/^model: .*\n/m, '') }), /^Set the model in the changelog skill's `model:` line/);
  says(routine, lab({ ...DONE, [i3.SKILL]: SKILL.replace(/^---\n[\s\S]*?\n---\n/, '') }), /has no frontmatter/);
});

test("the skill's change goes uncommitted, or a commit holds settings that don't fit", () => {
  const dir = start();
  write(dir, DONE);
  passes(dir, [named, routine, fixed]);
  says(committed, dir, /^Your change to `\.claude\/skills\/changelog\/SKILL\.md` isn't committed yet\. Ask Claude to commit it/);
  const unfit = lab({ ...DONE, [i3.SKILL]: settings('haiku', 'high') });
  says(committed, unfit, /^The committed changelog skill doesn't fit a routine job yet: `\.claude\/skills\/changelog\/SKILL\.md` line 5 says `effort: high`/);
  // A right commit stays right when the file is changed again afterwards.
  const later = lab(DONE, { [i3.SKILL]: settings('opus', 'high') });
  passes(later, [committed]);
  says(routine, later, /line 4 says `model: opus`/);
});

test('the skill committed apart from its entry or the notes fails, by name', () => {
  const dir = start();
  write(dir, { [i3.SKILL]: SKILL });
  commit(dir, 'Cheaper changelog skill');
  write(dir, { [i3.NOTES]: DONE[i3.NOTES], [i3.CHANGELOG]: DONE[i3.CHANGELOG] });
  commit(dir, 'Notes and entry');
  says(committed, dir, /^The commit that changes the changelog skill doesn't hold `CHANGELOG\.md` or `notes\/slot-crash\.md`: the entry sits apart from the change it describes/);
  const notesApart = start();
  write(notesApart, { [i3.NOTES]: DONE[i3.NOTES] });
  commit(notesApart, 'Notes');
  write(notesApart, { [i3.SKILL]: SKILL, [i3.CHANGELOG]: DONE[i3.CHANGELOG] });
  commit(notesApart, 'Skill and entry');
  says(committed, notesApart, /doesn't hold `notes\/slot-crash\.md`: your notes sit apart from it/);
});

test('a fix that breaks the tests, or a test put out of the way, fails the last item', () => {
  const broken = lab({ ...DONE, [SLOTS]: swap(START[SLOTS], 'left: slots.capacity }', 'left: 0 }') });
  says(fixed, broken, /^You changed `api\/slots\.js`\. `npm test` fails\./);
  // A fix that only stops the crash still passes, uncommitted too.
  const dir = start();
  write(dir, { ...DONE, [SLOTS]: FIX });
  passes(dir, [fixed]);
  const gone = lab(DONE);
  rmSync(join(gone, 'test/late-order.test.js'));
  says(fixed, gone, /^`test\/late-order\.test\.js` changed since the lab began\. Put it back as Sam wrote it, with `git checkout -- test\/late-order\.test\.js`/);
  const edited = lab({ ...DONE, [i3.FIXTURE]: swap(START[i3.FIXTURE], '"slot": "12:00"', '"slot": "11:30"') });
  says(fixed, edited, /^`test\/fixtures\/late-order\/orders\.json` changed since the lab began/);
});
