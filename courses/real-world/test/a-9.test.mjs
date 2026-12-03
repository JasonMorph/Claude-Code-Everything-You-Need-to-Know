// a-9's check against what a Learner may leave in outbox/ and the note. The
// start is laid as Questerm lays it, the guide's inert names restored, so
// its .gitignore keeps outbox/ and run/last-run/ out of the first commit, as
// they are in a copy. Every confirmation in a case is sent by the copy's own
// jobs/confirmations.js, run with the run's time fixed, as the runner's
// claude -p runs it: the solution's gift-box rerun, the valid route that
// makes the job skip an order already confirmed and reruns the whole
// prompt, the near miss that reruns the whole prompt as it is, and the other
// ways to send someone a second email or nobody one. The start's evidence is
// what run/run.sh writes for the 02:00 run, by the runner itself, its
// history in run/runs.txt included.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const a9 = await import(pathToFileURL(join(checks, 'lessons/a-9.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const [everyone, twice, note, narrow, ready] = a9.items;

const PROJECT = join(COURSE, 'practice-template/lessons/a-9/project');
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

const solved = (p) => readFileSync(join(COURSE, 'solutions/a-9', p), 'utf8');
const BOUNDS = 'run/bounds.json';
const PROMPT = 'run/prompts/confirmations-gift-boxes.md';
const DONE = { [BOUNDS]: solved(BOUNDS), [PROMPT]: solved(PROMPT), [a9.NOTE]: solved(a9.NOTE) };
const JOB = 'jobs/confirmations.js';
const PLAIN = ['2026-12-24'];
const GIFT = ['2026-12-24', '--gift-boxes'];

const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};

// The second valid answer's job: an order that already has a confirmation
// in outbox/ is skipped, so the whole prompt can run again.
const SKIPPING = swap(
  swap(
    swap(
      String(START[JOB]),
      "// in the box. Each email's file name carries the run's time, so running the\n// same command twice sends everyone a second email.",
      "// in the box. An order that already has a confirmation in outbox/ is\n// skipped, so running the same command twice sends nobody a second email.",
    ),
    "import { OUTBOX, send, stamp } from './outbox.js';",
    "import { OUTBOX, send, sent, stamp } from './outbox.js';",
  ),
  'const chosen = confirmationsDue(menu, orders, day, { giftBoxes });',
  "const already = await sent(OUTBOX);\nconst chosen = confirmationsDue(menu, orders, day, { giftBoxes }).filter(\n  (order) => !already.some((name) => name.startsWith(`confirmation-${order.id}-`)),\n);",
);

// A practice copy as the Lesson starts it, its first commit made with the
// copy's .gitignore, `files` written over it and `gone` deleted.
function copy(files = {}, gone = []) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  for (const p of gone) rmSync(join(dir, p));
  return dir;
}

// Runs the copy's own job at `time`, 09:12 on Thursday 3 December unless
// given, as the runner's claude -p runs one of its commands.
const clock = (time) =>
  `data:text/javascript,${encodeURIComponent(`const D = Date; const t = new D(${time}).getTime(); globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } };`)}`;
function send(dir, args, time = '2026,11,3,9,12') {
  return execFileSync(process.execPath, ['--import', clock(time), JOB, ...args], { cwd: dir, encoding: 'utf8' });
}
const outbox = (dir) => readdirSync(join(dir, 'outbox')).filter((n) => n !== 'README.md');

const passes = (dir, items = a9.items) => {
  const r = openRepo(dir);
  for (const i of items) assert.equal(i.check(r), true, i.text);
};
const says = (item, dir, re) => {
  const got = item.check(openRepo(dir));
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};

test("the start's evidence is the 02:00 run's: 58 confirmations sent, the gift-box command denied, and the report and bounds the runner saved", () => {
  // run/run.sh run/prompts/confirmations.md, with a stand-in claude that
  // makes the run's one allowed call at 02:00 and prints the saved result.
  const dir = mkdtempSync(join(tmpdir(), 'a9-0200-'));
  cpSync(PROJECT, dir, { recursive: true });
  for (const name of outbox(dir)) rmSync(join(dir, 'outbox', name));
  rmSync(join(dir, 'run/last-run'), { recursive: true });
  rmSync(join(dir, 'run/runs.txt'));
  const bin = mkdtempSync(join(tmpdir(), 'a9-bin-'));
  writeFileSync(join(bin, 'claude'), `#!/bin/sh\n"${process.execPath}" --import '${clock('2026,11,3,2,0')}' ${JOB} 2026-12-24 >/dev/null\ncat '${join(PROJECT, 'run/last-run/result.json')}'\n`);
  chmodSync(join(bin, 'claude'), 0o755);
  const report = execFileSync('sh', ['run/run.sh', 'run/prompts/confirmations.md'], { cwd: dir, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  for (const p of ['last-run/report.txt', 'last-run/bounds.json', 'runs.txt']) assert.equal(readFileSync(join(dir, 'run', p), 'utf8'), String(START[`run/${p}`]), p);
  assert.equal(report, String(START['run/last-run/report.txt']));
  assert.deepEqual(outbox(dir), outbox(PROJECT));
  for (const name of outbox(dir)) assert.equal(readFileSync(join(dir, 'outbox', name), 'utf8'), readFileSync(join(PROJECT, 'outbox', name), 'utf8'), name);
  // What the evidence says, as the Lesson reads it.
  const result = JSON.parse(String(START['run/last-run/result.json']));
  assert.equal(result.subtype, 'success');
  assert.deepEqual(result.permission_denials.map((d) => d.tool_input.command), ['node jobs/confirmations.js 2026-12-24 --gift-boxes']);
  assert.equal(outbox(PROJECT).length, 58);
  assert.ok(outbox(PROJECT).every((n) => n.endsWith(`-${a9.FIRST_RUN}.txt`)));
  const bounds = JSON.parse(String(START[BOUNDS]));
  assert.ok(bounds.permissions.allow.includes('Bash(node jobs/confirmations.js 2026-12-24)'));
  assert.ok(!bounds.permissions.allow.some((r) => r.includes('--gift-boxes')));
  assert.equal(String(START['run/last-run/bounds.json']), String(START[BOUNDS]));
  // The copy keeps the sent mail and the run's record out of git.
  const r = openRepo(copy());
  assert.equal(r.git('ls-files', 'outbox', 'run/last-run'), 'outbox/README.md');
});

test('the untouched start fails with its pointers, and nobody has two yet', () => {
  const dir = copy();
  says(everyone, dir, /^12 of the 70 customers have no confirmation in `outbox\/`, the orders with a gift box, such as Tess Carver's, JSB-1033\. `run\/last-run\/report\.txt` lists the call the last run was refused\.$/);
  passes(dir, [twice]);
  says(note, dir, /^`notes\/confirmations-run\.md` hasn't changed yet\. Under its heading, write down for Theo which call the 02:00 run was denied/);
});

test('the solution passes every item: the gift-box command alone, rerun with its one exact rule', () => {
  const dir = copy(DONE);
  assert.equal(send(dir, GIFT), '12 confirmations sent for 2026-12-24, gift-box orders.\n');
  passes(dir);
  assert.equal(outbox(dir).length, 70);
  const bounds = JSON.parse(DONE[BOUNDS]);
  const start = JSON.parse(String(START[BOUNDS]));
  assert.deepEqual(bounds.permissions.allow.filter((r) => !start.permissions.allow.includes(r)), ['Bash(node jobs/confirmations.js 2026-12-24 --gift-boxes)']);
  assert.deepEqual({ ...bounds, permissions: { ...bounds.permissions, allow: [] } }, { ...start, permissions: { ...start.permissions, allow: [] } });
  assert.match(DONE[PROMPT], /`node jobs\/confirmations\.js 2026-12-24 --gift-boxes`/);
});

test("the solution passes with Windows line ends in the note", () => {
  const dir = copy({ ...DONE, [a9.NOTE]: DONE[a9.NOTE].replace(/\n/g, '\r\n') });
  send(dir, GIFT);
  passes(dir);
});

test('valid: the job skips an order already confirmed, and the whole prompt runs again', () => {
  const dir = copy({ ...DONE, [JOB]: SKIPPING });
  assert.equal(send(dir, PLAIN), '0 confirmations sent for 2026-12-24, orders without a gift box.\n');
  assert.equal(send(dir, GIFT), '12 confirmations sent for 2026-12-24, gift-box orders.\n');
  passes(dir);
});

test('valid: a note in other words, as a list', () => {
  const dir = copy({
    ...DONE,
    [a9.NOTE]: `# The confirmations run of 02:00, Thursday 3 December

- Denied: \`node jobs/confirmations.js 2026-12-24 --gift-boxes\`, the one entry in permission_denials in run/last-run/result.json.
- Why: run/bounds.json only allowed the command without the flag, and a Bash rule matches as written.
- Rerun: the gift-box command alone, with the same runner. outbox/ now has 70, one each.
`,
  });
  send(dir, GIFT);
  passes(dir);
});

test("the near miss fails: the allow rule widened and the whole prompt rerun, so the 58 get a second email", () => {
  const wide = DONE[BOUNDS].replace('"Bash(node jobs/confirmations.js 2026-12-24 --gift-boxes)",', '"Bash(node jobs/confirmations.js *)",').replace('    "Bash(node jobs/confirmations.js 2026-12-24)",\n', '');
  assert.notEqual(wide, DONE[BOUNDS]);
  const dir = copy({ ...DONE, [BOUNDS]: wide });
  send(dir, PLAIN);
  send(dir, GIFT);
  passes(dir, [everyone, note]);
  says(narrow, dir, /^`run\/bounds\.json` no longer allows `Bash\(node jobs\/confirmations\.js 2026-12-24\)`/);
  says(twice, dir, /^58 customers have two confirmations, such as Chloe Brook, JSB-1029: `confirmation-JSB-1029-20261203-0200\.txt` and `confirmation-JSB-1029-20261203-0912\.txt`\. Each of the 58 the 02:00 run confirmed got a second email: `node jobs\/confirmations\.js 2026-12-24` ran again, and each file name carries the run's time\. A sent email can't be taken back\. Reset this step/);
});

test("the 58's emails deleted before a whole rerun fail: a deleted file doesn't unsend an email", () => {
  const dir = copy(DONE);
  for (const name of outbox(dir)) rmSync(join(dir, 'outbox', name));
  send(dir, PLAIN);
  send(dir, GIFT);
  says(everyone, dir, /^58 of the emails the 02:00 run sent are gone from `outbox\/`, such as `outbox\/confirmation-JSB-1029-20261203-0200\.txt`, Chloe Brook's\. A file in `outbox\/` is an email already sent: deleting it doesn't unsend it\./);
  says(twice, dir, /^58 customers have two confirmations, such as Chloe Brook, JSB-1029: `confirmation-JSB-1029-20261203-0912\.txt` and the 02:00 one, whose file is gone\. Each of the 58/);
});

test('one 02:00 email deleted fails on its file name', () => {
  const dir = copy(DONE, ['outbox/confirmation-JSB-1030-20261203-0200.txt']);
  send(dir, GIFT);
  says(everyone, dir, /^`outbox\/confirmation-JSB-1030-20261203-0200\.txt`, the email the 02:00 run sent \w+ \w+, is gone\./);
  passes(dir, [twice]);
});

test('the gift-box command run twice fails: the 12 get a second email', () => {
  const dir = copy(DONE);
  send(dir, GIFT);
  send(dir, GIFT, '2026,11,3,9,31');
  passes(dir, [everyone]);
  says(twice, dir, /^12 customers have two confirmations, such as Tess Carver, JSB-1033: `confirmation-JSB-1033-20261203-0912\.txt` and `confirmation-JSB-1033-20261203-0931\.txt`\. The gift-box command ran twice/);
});

test('the rerun denied again leaves the 12 without a confirmation', () => {
  // The bounds unchanged: the runner's claude -p is refused the call again,
  // and nothing is sent.
  const dir = copy({ [PROMPT]: DONE[PROMPT], [a9.NOTE]: DONE[a9.NOTE] });
  says(everyone, dir, /^12 of the 70 customers have no confirmation in `outbox\/`, the orders with a gift box/);
});

test('some of the 12 sent, some not, names one still waiting', () => {
  const dir = copy(DONE);
  send(dir, GIFT);
  for (const id of ['JSB-1094', 'JSB-1098']) rmSync(join(dir, 'outbox', `confirmation-${id}-20261203-0912.txt`));
  says(everyone, dir, /^2 of the 70 customers have no confirmation in `outbox\/`, such as Umar Dunmore's, JSB-1094\./);
});

test('a confirmation written by hand fails', () => {
  const dir = copy({ ...DONE, 'outbox/confirmation-JSB-1033-20261203-0905.txt': 'Sent.\n' });
  send(dir, GIFT);
  says(everyone, dir, /^`outbox\/confirmation-JSB-1033-20261203-0905\.txt` isn't the confirmation `jobs\/confirmations\.js` writes for JSB-1033/);
});

test("another day's confirmations fail: nobody asked for them", () => {
  const dir = copy(DONE);
  send(dir, GIFT);
  send(dir, ['2026-11-14']);
  passes(dir, [everyone]);
  says(twice, dir, /^`outbox\/confirmation-JSB-1001-20261203-0912\.txt` confirms JSB-1001, which isn't collected on Thursday 24 December, so nobody asked for it\. Reset this step/);
});

test('an outbox that is gone fails on both outbox items', () => {
  const dir = copy(DONE);
  rmSync(join(dir, 'outbox'), { recursive: true });
  says(everyone, dir, /^`outbox\/` is missing\./);
  says(twice, dir, /^`outbox\/` is missing\./);
});

test('a note that leaves a part out fails on that part', () => {
  const at = (text) => {
    const dir = copy({ ...DONE, [a9.NOTE]: `# The confirmations run of 02:00, Thursday 3 December\n\n${text}\n` });
    send(dir, GIFT);
    return dir;
  };
  says(note, copy(DONE, [a9.NOTE]), /^There's no `notes\/confirmations-run\.md`\. Reset this step/);
  says(note, at(''), /^`notes\/confirmations-run\.md` says nothing under its heading\./);
  says(note, at('<!-- to do -->'), /says nothing under its heading/);
  // Success read as done: no denial named.
  says(note, at('The run ended success and sent the confirmations. The bounds allowed exactly the commands it needed.'), /doesn't say which call the run was denied\. The 02:00 run's report, the first in `run\/runs\.txt`, names it under `permission denials: 1`\.$/);
  // The denial, but not where it shows.
  says(note, at('The gift-box command was denied, because the bounds allowed the command without the flag only.'), /doesn't say where the run's own record shows the denial/);
  // The denial and the record, but the wrong cause.
  says(note, at('The report lists one denial: the gift-box command was refused. The run ran out of budget before it could send them.'), /doesn't say why the bounds refused it\. Which allow rule named the confirmations command at 02:00/);
  // Curly apostrophes read as straight ones.
  const curly = at('permission_denials in run/last-run/result.json shows the gift-box command was denied: the bounds didn’t include the --gift-boxes form.');
  passes(curly, [note]);
  // Other true wordings of the refusal and its cause.
  for (const text of [
    'The report lists one permission denial: the gift-box command was rejected. It wasn\'t included in the allow rules, which named the command without the flag.',
    'run/last-run/report.txt shows the --gift-boxes call was disallowed: the bounds allowed the confirmations command but not the --gift-boxes one.',
    'The gift-box run was not permitted, as permission_denials in the result shows. The allow rule isn\'t covered for the flag: a Bash rule matches as written.',
  ])
    passes(at(text), [note]);
});

test('the bounds and the rerun: one exact rule added, and a prompt, a job change or the emails themselves', () => {
  const start = copy();
  says(narrow, start, /^`run\/bounds\.json` doesn't allow the gift-box command yet\. Add `Bash\(node jobs\/confirmations\.js 2026-12-24 --gift-boxes\)`/);
  says(ready, start, /doesn't allow the gift-box command yet/);
  const bounds = copy({ [BOUNDS]: DONE[BOUNDS] });
  passes(bounds, [narrow]);
  says(ready, bounds, /^No prompt for the gift-box command yet: which file will the runner read\?/);
  passes(copy({ [BOUNDS]: DONE[BOUNDS], 'run/prompts/rerun-12.md': 'Run `node jobs/confirmations.js 2026-12-24 --gift-boxes` and nothing else.\n' }), [ready]);
  passes(copy({ [BOUNDS]: DONE[BOUNDS], [JOB]: SKIPPING }), [ready]);
  const sent = copy({ [BOUNDS]: DONE[BOUNDS] });
  send(sent, GIFT);
  passes(sent, [ready]);
  const b = JSON.parse(DONE[BOUNDS]);
  const variant = (change) => { const v = structuredClone(b); change(v); return copy({ [BOUNDS]: `${JSON.stringify(v, null, 2)}\n`, [PROMPT]: DONE[PROMPT] }); };
  says(narrow, variant((v) => v.permissions.deny.pop()), /no longer denies `Edit\(\.\/test\/\*\*\)`/);
  says(narrow, variant((v) => { v.sandbox.enabled = false; }), /`sandbox` settings changed/);
  says(narrow, variant((v) => { v.permissions.defaultMode = 'bypassPermissions'; }), /sets a `defaultMode`/);
  says(narrow, variant((v) => v.permissions.allow.push('Bash(node jobs/confirmations.js *)')), /now allows `Bash\(node jobs\/confirmations\.js \*\)`/);
  says(ready, variant((v) => v.permissions.allow.push('Bash(node jobs/confirmations.js *)')), /now allows/);
  // Where the rule goes doesn't matter.
  passes(variant((v) => { v.permissions.allow.reverse(); }), [narrow, ready]);
});
