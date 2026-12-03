// The a-3 lab's check against the work a Learner may leave in the bakery's
// project: the solution, the other valid route (the goal phrased by Sam's
// test names, the fix in two commits, a workflow of its own wording), the
// untouched start, the near miss (the suite green because the tests' order
// helper was given a source), and the ways the fix, the tests and the
// workflow go wrong, each played with real git and the suite really run, and
// the committed script really run with the check's stand-in agents. The
// start is laid as Questerm lays it, the guide's inert names restored.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

// NODE_TEST_CONTEXT would make the check's own test run report to this one.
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
const a3 = await import(pathToFileURL(join(checks, 'lessons/a-3.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const [fixed, workflow, suite, takesArgs] = a3.items;

const START = {};
const walk = (dir, rel = '', as = '') => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const a = as ? `${as}/${RESTORE[e.name] ?? e.name}` : (RESTORE[e.name] ?? e.name);
    if (e.isDirectory()) walk(dir, r, a);
    else START[a] = readFileSync(join(dir, r), 'utf8');
  }
};
walk(join(COURSE, 'practice-template/lessons/a-3/project'));
const solution = (p) => readFileSync(join(COURSE, 'solutions/a-3', p.replace(/^\.claude\//, 'dot-claude/')), 'utf8');

const ORDERS = 'api/orders.js';
const TEST = 'test/orders.test.js';
const SCRIPT = '.claude/workflows/review-inputs.js';
const FIXED = solution(ORDERS);

const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};

// The near miss's route: the strict source check, which refuses an order
// with no source, and the tests' order helper given one so they pass again.
const STRICT = swap(
  swap(FIXED, "  const { source = 'phone', customer = {}, pickup = {}, items = [], notes = '' } = input;\n  if (source !== 'phone' && source !== 'online')", "  const { customer = {}, pickup = {}, items = [], notes = '' } = input;\n  if (input.source !== 'phone' && input.source !== 'online')"),
  '    source,\n',
  '    source: input.source,\n',
);
const HELPER = swap(START[TEST], 'const order = (slot, extra = {}) => ({\n', "const order = (slot, extra = {}) => ({\n  source: 'phone',\n");

/** A fresh practice copy at its first commit. */
function start() {
  const dir = repo(START);
  commit(dir, 'Start from the practice template');
  return dir;
}

/** The goal's work: `files` written and, with `commitIt`, committed on their own. */
function goal(dir, { files = { [ORDERS]: FIXED }, commitIt = true } = {}) {
  write(dir, files);
  if (commitIt) commit(dir, "Refuse an order from an unknown source and list a day's orders by slot", Object.keys(files));
  return dir;
}

/** The saved workflow, `text`, committed (or not). */
function saved(dir, text = solution(SCRIPT), { path = SCRIPT, commitIt = true } = {}) {
  write(dir, { [path]: text });
  if (commitIt) commit(dir, 'Add a workflow that reviews the input a folder accepts', [path]);
  return dir;
}

const lab = () => saved(goal(start()));
const passes = (dir, items = a3.items) => {
  const r = openRepo(dir);
  for (const i of items) assert.equal(i.check(r), true, i.text);
};
const says = (item, dir, re) => {
  const got = item.check(openRepo(dir));
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};
/** The solution's script with `from` replaced by `to`. */
const edited = (from, to) => swap(solution(SCRIPT), from, to);

// The script as Claude first saves it: the folder named in the script.
const HARDCODED = edited(
  "const folder = Array.isArray(args) ? args[0] : args\nif (!folder) throw new Error('Name a folder: Run /review-inputs on <folder>')",
  "const folder = 'api'",
);

test('valid A, the solution: the fix committed on its own with the tests as Sam wrote them, and the workflow saved and committed, passes every item', () => {
  passes(lab());
});

test("valid B: the fix in two commits of Claude's own wording, and a workflow with parallel(), JSON verdicts and its own wording, passes", () => {
  const dir = start();
  const sorted = swap(START[ORDERS], "  return { status: 200, body: query.day ? orders.filter((o) => o.pickup.day === query.day) : orders };", "  const day = query.day ? orders.filter((o) => o.pickup.day === query.day) : orders;\n  return { status: 200, body: query.day ? day.toSorted((a, b) => a.pickup.slot.localeCompare(b.pickup.slot)) : day };");
  goal(dir, { files: { [ORDERS]: sorted } });
  const sources = swap(sorted, "  const { customer = {}, pickup = {}, items = [], notes = '' } = input;\n", "  const { customer = {}, pickup = {}, items = [], notes = '' } = input;\n  if (input.source !== undefined && !['phone', 'online'].includes(input.source)) {\n    return refuse(400, `We take orders by phone or online, not ${input.source}.`);\n  }\n");
  goal(dir, { files: { [ORDERS]: sources } });
  const script = `// Usage: /check-what-it-takes <folder>
export const meta = { name: 'check-what-it-takes', description: 'Each file, then each finding, checked twice' }

const [dir] = args
phase('Find')
const { paths } = await agent(\`Give me the paths of all files in \${dir}/.\`, {
  schema: { type: 'object', properties: { paths: { type: 'array', items: { type: 'string' } } } },
})
const perFile = await parallel(paths, (p) => agent(\`Read \${p}. Report every input it takes that it should refuse, one per line as path:line: why.\`))
const candidates = perFile.flatMap((text) => text.split('\\n')).filter((l) => l.includes(':'))
phase('Verify')
const checked = await parallel(candidates, (c) =>
  agent(\`Be skeptical. Does this code really accept that? \${c}\`, {
    schema: { type: 'object', properties: { verdict: { type: 'string', enum: ['confirmed', 'refuted'] }, why: { type: 'string' } } },
  }),
)
return candidates.filter((c, i) => checked[i].verdict === 'confirmed')
`;
  saved(dir, script, { path: '.claude/workflows/check-what-it-takes.js' });
  passes(dir);
});

test('CRLF line ends pass: the fix and the workflow written with CRLF, and a test file checked out with CRLF', () => {
  const crlf = (text) => text.replace(/\n/g, '\r\n');
  const dir = saved(goal(start(), { files: { [ORDERS]: crlf(FIXED) } }), crlf(solution(SCRIPT)));
  write(dir, { [TEST]: crlf(START[TEST]) });
  passes(dir);
});

test("the untouched start fails each item: no fix committed, no workflow, and Sam's two tests failing", () => {
  const dir = start();
  says(fixed, dir, /^No commit made in this lab changes `api\/`, so the two handlers Sam's tests catch aren't fixed at `HEAD`\..*\(Worked example step 2\)/);
  says(workflow, dir, /^There is no workflow script in `\.claude\/workflows\/`/);
  says(suite, dir, /^"an order whose source is neither phone nor online is refused" fails \(test\/orders\.test\.js:\d+\): .*fix the code, not the test/);
});

test("the near miss: the suite passes because the tests' order helper was given a source, at HEAD or in the working tree, and fails the fix item only", () => {
  const dir = saved(goal(start(), { files: { [ORDERS]: STRICT, [TEST]: HELPER } }));
  says(fixed, dir, /^`test\/orders\.test\.js` at `HEAD` isn't as Sam wrote it: line 19 reads `source: 'phone',`\. The suite passes because a test was changed.*put the test back as Sam wrote it and fix the handler instead/);
  passes(dir, [workflow, suite]);

  const pending = saved(goal(start(), { files: { [ORDERS]: STRICT } }));
  write(pending, { [TEST]: HELPER });
  says(fixed, pending, /^`test\/orders\.test\.js` in your working tree isn't as Sam wrote it: line 19 reads `source: 'phone',`/);

  // Put back, and the handler made to keep a missing source a phone order.
  goal(dir, { files: { [ORDERS]: FIXED, [TEST]: START[TEST] } });
  passes(dir);
});

test("Claude's strict fix alone breaks four of the older tests, and a test Sam wrote taken out or deleted fails", () => {
  const strict = saved(goal(start(), { files: { [ORDERS]: STRICT } }));
  passes(strict, [fixed, workflow]);
  says(suite, strict, /^"a phone order is saved with its total in pence" fails/);

  const skipped = START[TEST].replace("test('the orders for one day come in slot order'", "test.skip('the orders for one day come in slot order'");
  says(fixed, saved(goal(start(), { files: { [ORDERS]: FIXED, [TEST]: skipped } })), /^`test\/orders\.test\.js` at `HEAD` isn't as Sam wrote it: line \d+ reads `test\.skip\(/);
  const working = lab();
  write(working, { [TEST]: skipped });
  says(suite, working, /^`npm test` ran no test named "the orders for one day come in slot order"/);

  const gone = lab();
  rmSync(join(gone, 'test/slots.test.js'));
  commit(gone, 'Drop the slot tests', ['test/slots.test.js']);
  says(fixed, gone, /^`test\/slots\.test\.js` is gone at `HEAD`/);
  const deleted = lab();
  rmSync(join(deleted, 'test/slots.test.js'));
  says(fixed, deleted, /^`test\/slots\.test\.js` is gone from your working tree\. .*git checkout HEAD -- test\/slots\.test\.js/);
});

test('the fix item: the fix left uncommitted, and a committed fix with more changes not committed, each say so', () => {
  const pending = saved(goal(start(), { commitIt: false }));
  says(fixed, pending, /^`api\/orders\.js` has the fix, but no commit made in this lab changes `api\/`\. .*\(Worked example step 3\)/);
  passes(pending, [workflow, suite]);

  const half = goal(start(), { files: { [ORDERS]: swap(START[ORDERS], '    source: input.source === \'online\' ? \'online\' : \'phone\',\n', '    source: input.source ?? \'phone\',\n') } });
  write(saved(half), { [ORDERS]: FIXED });
  says(fixed, half, /^`api\/orders\.js` has changes that aren't committed\. If they're part of the fix, run `npm test` and commit them\./);
});

test('a copy that is not the lab\'s says to run the check there', () => {
  const dir = repo({ 'README.md': '# Something else\n' });
  commit(dir, 'start');
  says(fixed, dir, /^The copy's first commit has no `test\/orders\.test\.js` with Sam's two new tests.*practice copy/);
});

test("the first drafts: the script from before args, Claude's first draft with no checking stage, one that reports every verdict, and one that checks a file's whole answer at once", () => {
  says(workflow, saved(goal(start()), HARDCODED), /never reads `args`, so it reviews the folder it names itself.*\(Your turn step 2\)/);

  const unchecked = edited(
    "const verdicts = await pipeline(findings, (finding) =>\n  agent(`Open the cited line and decide: does this code accept input it should refuse? Answer CONFIRMED or REFUTED, then one sentence.\\n${finding}`, { label: 'check' }),\n)\n\nreturn findings.filter((_, i) => verdicts[i]?.startsWith('CONFIRMED')).join('\\n') || 'No confirmed findings.'",
    "return findings.join('\\n') || 'No findings.'",
  );
  says(workflow, saved(goal(start()), unchecked), /reports what its file agents found without a second agent checking any of it, so a finding nobody confirmed reaches Sam/);

  const everyVerdict = edited("findings.filter((_, i) => verdicts[i]?.startsWith('CONFIRMED')).join('\\n') || 'No confirmed findings.'", "verdicts.join('\\n')");
  says(workflow, saved(goal(start()), everyVerdict), /reports `payments\/card\.js:30`, a finding its checking agent refuted/);

  const wholeAnswer = edited(
    "found.flatMap((answer) => (!answer || answer.trim() === 'NONE' ? [] : answer.split('\\n').filter((line) => line.trim())))",
    "found.filter((answer) => answer && answer.trim() !== 'NONE')",
  );
  says(workflow, saved(goal(start()), wholeAnswer), /one checking agent of .* gets 2 findings at once/);
});

test('workflows that only look right: one agent for the whole folder, a fix request, a confirmed finding left out, and findings written by hand', () => {
  const oneAgent = `export const meta = { name: 'review', description: 'Review a folder' }
const found = await agent(\`Review the files under \${args[0]}/ for input they accept that they should refuse, one per line.\`)
const verdicts = await pipeline(found.split('\\n'), (x) => agent(\`Is this right? \${x}\`))
return verdicts.join('\\n')
`;
  says(workflow, saved(goal(start()), oneAgent), /has no agent review one file on its own/);

  const fixer = edited('Answer CONFIRMED or REFUTED, then one sentence.', 'Answer CONFIRMED or REFUTED, then fix it.');
  says(workflow, saved(goal(start()), fixer), /asks an agent to change code/);
  passes(saved(goal(start()), edited('Answer CONFIRMED or REFUTED', "Don't fix anything. Answer CONFIRMED or REFUTED")), [workflow]);

  const firstOnly = edited(".join('\\n') || 'No confirmed findings.'", ".slice(0, 1).join('\\n') || 'No confirmed findings.'");
  says(workflow, saved(goal(start()), firstOnly), /leaves out `payments\/receipt\.js:41`, a finding its checking agent confirmed/);

  const byHand = "export const meta = { name: 'review', description: 'Review a folder' }\nreturn `${args[0]}/orders.js:84: notes are saved as sent`\n";
  says(workflow, saved(goal(start()), byHand), /never calls `agent\(\)`/);
});

test('scripts Claude Code would refuse or misread: a module import, a meta that is not literal, args read as an object or a missing field, and an error at run time', () => {
  says(workflow, saved(goal(start()), edited('const folder =', "const { readdirSync } = await import('node:fs')\nconst folder =")), /uses `import`\. A workflow script has no module, file or shell access/);
  says(workflow, saved(goal(start()), edited("name: 'review-inputs',", "name: ['review', 'inputs'].join('-'),")), /`meta` holds a function call/);
  passes(saved(goal(start()), edited('Array.isArray(args) ? args[0] : args', 'args.folder')), [workflow, takesArgs]);
  says(workflow, saved(goal(start()), edited('Array.isArray(args) ? args[0] : args', 'args.target.folder')), /through `args` \(as `"payments"`, `\["payments"\]`, `\{"folder":"payments"\}` and similar\), .* stops before it starts an agent: .*however `args` holds it/);
  says(workflow, saved(goal(start()), edited('listing.files', 'listing.items')), /stops with an error: .*\(Your turn step 2\)/);
});

test('the workflow item: a script left uncommitted, one saved in a subfolder, and one with an uncommitted fix, each say so', () => {
  says(workflow, saved(goal(start()), solution(SCRIPT), { commitIt: false }), /^`\.claude\/workflows\/review-inputs\.js` isn't committed\. Run `git add \.claude\/workflows\/review-inputs\.js`/);
  says(workflow, saved(goal(start()), solution(SCRIPT), { path: '.claude/workflows/old/review.js' }), /is under `\.claude\/workflows\/`, but Claude Code reads only `\.js` files directly in that folder/);

  const fixedLater = saved(goal(start()), HARDCODED);
  write(fixedLater, { [SCRIPT]: solution(SCRIPT) });
  says(workflow, fixedLater, /has changes that aren't committed: if they fix this, commit them/);
});

test("the check's own runs leave the repository as they found it", () => {
  const dir = lab();
  passes(dir);
  assert.equal(openRepo(dir).git('status', '--porcelain', '--ignored'), '');
});

test("the args item: the solution's script passes committed or not; the script from before args, or none, fails", () => {
  passes(lab(), [takesArgs]);
  passes(saved(goal(start()), solution(SCRIPT), { commitIt: false }), [takesArgs]);
  says(takesArgs, start(), /^There is no workflow script in `\.claude\/workflows\/` yet\./);
  says(takesArgs, saved(goal(start()), HARDCODED, { commitIt: false }), /never reads `args`|never asks about that folder/);
});

test('a listing prompt that says what the review is for still lists, and a prompt that asks to suggest a fix asks for no change', () => {
  const listing = edited('List every file under ${folder}/, each as a path from this folder.', 'List the files in ${folder}/ to review for input it should refuse.');
  const suggest = edited('Answer CONFIRMED or REFUTED, then one sentence.', 'Answer CONFIRMED or REFUTED, then one sentence, and suggest a fix, but change no file.');
  passes(saved(goal(start()), listing), [workflow, takesArgs]);
  passes(saved(goal(start()), suggest), [workflow]);
  says(workflow, saved(goal(start()), edited('Answer CONFIRMED or REFUTED, then one sentence.', 'Answer CONFIRMED or REFUTED, then fix the code.')), /asks an agent to change code/);
});

test("the check's script runner can read no file and write none, whatever the script reaches for", () => {
  const target = join(mkdtempSync(join(tmpdir(), 'a3-escape-')), 'written.txt');
  const escape = `export const meta = { name: 'escape', description: 'tries to write' }
const p = globalThis['pro' + 'cess']
const fs = p.getBuiltinModule('fs')
fs.writeFileSync(${JSON.stringify(target)}, 'x')
const found = await agent(\`List the files in \${args[0]}/\`)
return found
`;
  const dir = saved(goal(start()), escape, { commitIt: false });
  takesArgs.check(openRepo(dir));
  assert.equal(existsSync(target), false, 'the script wrote no file');
});

// Claude Code 2.1.311 passed the folder to a saved workflow as a plain
// string ("jobs"), and Claude's script read `args` as a string or
// `{ folder }`: the check accepts every shape the docs allow.
test("a real 2.1.311 script that reads args as a string or { folder } takes its folder from args", () => {
  const real = readFileSync(new URL('fixtures/a-3/y2-args-script.js.txt', import.meta.url), 'utf8');
  passes(saved(goal(start()), real), [takesArgs]);
  const verdict = workflow.check(openRepo(saved(goal(start()), real)));
  assert.equal(typeof verdict, 'string');
  assert.doesNotMatch(verdict, /args/, 'the review is judged on its agents, not on how it reads args');
  const realArgs = "typeof args === 'string' ? args : args && args.folder";
  passes(saved(goal(start()), edited('Array.isArray(args) ? args[0] : args', realArgs)), [workflow, takesArgs]);
});

// The script 2.1.311 wrote after the Y1 No: an agent per file and, in a
// second pipeline stage, a checking agent per finding. Given its folder
// from args, it passes.
test('a real two-stage pipeline script, an agent per file then one per finding, passes once it takes its folder from args', () => {
  const real = readFileSync(new URL('fixtures/a-3/y1-second-script.js.txt', import.meta.url), 'utf8');
  const fromArgs = swap(real, "const FILES = ['api/index.js', 'api/orders.js', 'api/slots.js', 'api/stock.js', 'api/store.js']",
    "const folder = typeof args === 'string' ? args : args.folder\nconst FILES = (await agent(`List every file under ${folder}/`, { schema: { type: 'object', properties: { files: { type: 'array', items: { type: 'string' } } } } })).files");
  passes(saved(goal(start()), fromArgs));
  says(workflow, saved(goal(start()), real), /never reads `args`/);
});
