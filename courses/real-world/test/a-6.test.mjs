// a-6's check against what a Learner may leave in LIMITS.md, the shared
// version and outbox/. The start is laid as Questerm lays it, the guide's
// inert names restored, so its .gitignore keeps run/bounds.json, outbox/ and
// run/last-run/ out of the first commit, as they are in a copy. The start's
// evidence is a-9's Canonical end, rebuilt here by a-9's own steps.sh with a
// stand-in claude that makes the 09:12 rerun's one call. The solution is
// a-6's steps.sh run in the copy, with Sam's dry run, stopped at its third
// turn, leaving its prep report at 14:05; each other answer is the solution
// with one thing changed, and every email a dry run sends is sent by the
// copy's own job, run with the clock fixed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const a6 = await import(pathToFileURL(join(checks, 'lessons/a-6.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const [named, stop, shared, dryRun, stopRules, ready] = a6.items;

const PROJECT = join(COURSE, 'practice-template/lessons/a-6/project');
const A9 = join(COURSE, 'practice-template/lessons/a-9/project');
const SOLUTION = join(COURSE, 'solutions/a-6');

// Every file under `dir`, by its path, with the inert names restored when
// `live` is set.
function filesOf(dir, live = false) {
  const out = {};
  const walk = (rel = '', as = '') => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      const name = live ? (RESTORE[e.name] ?? e.name) : e.name;
      const a = as ? `${as}/${name}` : name;
      if (e.isDirectory()) walk(r, a);
      else out[a] = readFileSync(join(dir, r));
    }
  };
  walk();
  return out;
}
const START = filesOf(PROJECT, true);
const LIMITS = readFileSync(join(SOLUTION, 'LIMITS.md'), 'utf8');
const BOUNDS = String(START[a6.BOUNDS]);
const JOB = 'jobs/confirmations.js';
const PLAIN = [a6.DAY];
const GIFT = [a6.DAY, '--gift-boxes'];

const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};
const withBounds = (change) => `${JSON.stringify(change(JSON.parse(BOUNDS)), null, 2)}\n`;

// A practice copy as the Lesson starts it, its first commit made with the
// copy's .gitignore, `files` written over it and `gone` deleted.
function copy(files = {}, gone = []) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  for (const p of gone) rmSync(join(dir, p));
  return dir;
}

// The clock a job reads, fixed at `time` (month from 0), as a module to
// --import: a data: URL for one node run, a file for NODE_OPTIONS.
const CLOCK = (time) =>
  `const D = Date; const t = new D(${time}).getTime(); globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } };`;
const clock = (time) => `data:text/javascript,${encodeURIComponent(CLOCK(time))}`;
function clockFile(time) {
  const file = join(mkdtempSync(join(tmpdir(), 'a6-clock-')), 'clock.mjs');
  writeFileSync(file, CLOCK(time));
  return pathToFileURL(file).href;
}
const DRY_RUN = '2026,11,3,14,5';
// Sends with the copy's own job at `time`, 14:05 on Thursday 3 December
// unless given: the call a dry run let past its third turn makes.
function send(dir, args, time = DRY_RUN) {
  return execFileSync(process.execPath, ['--import', clock(time), JOB, ...args], { cwd: dir, encoding: 'utf8' });
}
const outbox = (dir) => readdirSync(join(dir, 'outbox')).filter((n) => n !== 'README.md');

// a-6's steps.sh in the copy, as replay runs it: the solution's files laid
// with their inert names restored, `limits` in place of its LIMITS.md, and
// every node run, the dry run's prep report among them, at 14:05.
function solve({ limits = LIMITS, files = {} } = {}) {
  const dir = copy(files);
  const solution = mkdtempSync(join(tmpdir(), 'a6-solution-'));
  cpSync(SOLUTION, solution, { recursive: true });
  for (const [inert, live] of Object.entries(RESTORE)) if (existsSync(join(solution, inert))) renameSync(join(solution, inert), join(solution, live));
  writeFileSync(join(solution, 'LIMITS.md'), limits);
  const who = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  execFileSync('sh', [join(solution, 'steps.sh')], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...who, SOLUTION: solution, NODE_OPTIONS: `--import=${clockFile(DRY_RUN)}` } });
  return dir;
}

const passes = (dir, items = a6.items) => {
  const r = openRepo(dir);
  for (const i of items) assert.equal(i.check(r), true, i.text);
};
const says = (item, dir, re) => {
  const got = item.check(openRepo(dir));
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};

test("the start is a-9's Canonical end, rebuilt by a-9's steps.sh, with run/bounds.json listed in .gitignore and no LIMITS.md", () => {
  // a-9's practice project with solutions/a-9/ laid over it by its steps.sh;
  // its run/run.sh line has a stand-in claude that makes the run's one call
  // at 09:12 and prints the saved result.
  const dir = mkdtempSync(join(tmpdir(), 'a6-a9-end-'));
  cpSync(A9, dir, { recursive: true });
  const solution = mkdtempSync(join(tmpdir(), 'a6-a9-solution-'));
  cpSync(join(COURSE, 'solutions/a-9'), solution, { recursive: true });
  const bin = mkdtempSync(join(tmpdir(), 'a6-bin-'));
  writeFileSync(
    join(bin, 'claude'),
    `#!/bin/sh\n"${process.execPath}" --import '${clock('2026,11,3,9,12')}' ${JOB} 2026-12-24 --gift-boxes > '${join(bin, 'printed.txt')}'\ncat '${join(PROJECT, 'run/last-run/result.json')}'\n`,
  );
  chmodSync(join(bin, 'claude'), 0o755);
  execFileSync('sh', [join(solution, 'steps.sh')], { cwd: dir, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, SOLUTION: solution } });
  const end = filesOf(dir);
  const start = filesOf(PROJECT);
  assert.deepEqual(Object.keys(start).sort(), Object.keys(end).sort());
  for (const [p, bytes] of Object.entries(end))
    if (p === 'dot-gitignore') assert.equal(String(start[p]), `${bytes}run/bounds.json\n`, p);
    else assert.ok(bytes.equals(start[p]), p);
  // The result quotes what the job printed, exactly.
  const printed = readFileSync(join(bin, 'printed.txt'), 'utf8');
  assert.equal(printed, '12 confirmations sent for 2026-12-24, gift-box orders.\n');
  const result = JSON.parse(String(START['run/last-run/result.json']));
  assert.equal(result.result, `I ran \`${['node', JOB, ...GIFT].join(' ')}\` for the orders with a gift box. It reported: ${printed}`);
  assert.deepEqual([result.subtype, result.num_turns, result.total_cost_usd, result.permission_denials], ['success', 2, 0.03, []]);
  // What the evidence says: 70 confirmations, one per customer, the 58 of
  // 02:00 and the 12 of 09:12, and both runs' reports.
  const names = outbox(PROJECT).filter((n) => n.startsWith('confirmation-'));
  assert.equal(names.length, 70);
  assert.equal(new Set(names.map((n) => n.slice(0, 'confirmation-JSB-1029'.length))).size, 70);
  assert.equal(names.filter((n) => n.endsWith(`-${a6.SENT.plain}.txt`)).length, 58);
  assert.equal(names.filter((n) => n.endsWith(`-${a6.SENT.gift}.txt`)).length, 12);
  assert.match(String(START['run/last-run/report.txt']), /permission denials: 0\noutbox: 12 new files, 70 in all\n$/);
  assert.match(String(START['run/runs.txt']), /^exit status: 0\n(?:.+\n)*outbox: 58 new files, 58 in all\n\nexit status: 0\n(?:.+\n)*outbox: 12 new files, 70 in all\n\n$/);
  // The runner's rules exist only in the copy, and there's no LIMITS.md.
  const r = openRepo(copy());
  assert.equal(r.git('ls-files', a6.BOUNDS), '');
  assert.equal(r.git('check-ignore', '--no-index', a6.BOUNDS), a6.BOUNDS);
  assert.ok(r.exists(a6.BOUNDS));
  assert.equal(START[a6.LIMITS], undefined);
  assert.ok(!r.exists('outbox/prep-2026-12-24.md'));
});

test('the untouched start fails each item with its pointer', () => {
  const dir = copy();
  says(named, dir, /^There's no `LIMITS\.md` at the project's root\. Ask Claude to draft it from `run\/bounds\.json` and `run\/run\.sh`/);
  says(stop, dir, /^There's no `LIMITS\.md` at the project's root\./);
  says(shared, dir, /^`run\/bounds\.json` is ignored: `\.gitignore` line 10, `run\/bounds\.json`, keeps the runner's rules in your copy alone, so Sam's runs wouldn't follow them\. Take that line out, then commit `run\/bounds\.json`\.$/);
  says(dryRun, dir, /^There's no `outbox\/prep-2026-12-24\.md`: Sam's dry run hasn't run yet, or was stopped before it ran the prep report\./);
});

test('the solution passes every item: the rules and LIMITS.md committed, and the dry run stopped at its third turn', () => {
  const dir = solve();
  passes(dir);
  const r = openRepo(dir);
  assert.equal(r.git('log', '-1', '--format=%s'), "Share the runner's rules and LIMITS.md");
  assert.equal(r.git('diff', '--name-only', 'HEAD~1', 'HEAD'), ['.gitignore', 'LIMITS.md', 'run/bounds.json'].join('\n'));
  assert.equal(r.read('.gitignore'), readFileSync(join(A9, 'dot-gitignore'), 'utf8'));
  assert.equal(r.git('status', '--porcelain'), '');
  assert.deepEqual(outbox(dir).filter((n) => !n.startsWith('confirmation-')), ['prep-2026-12-24.md']);
  assert.equal(outbox(dir).length, 71);
  assert.match(r.read(a6.PREP), /^# Prep for Thursday 24 December\n\n70 orders\.\n/);
});

test('the solution passes with Windows line ends in LIMITS.md, committed or only in the working copy', () => {
  passes(solve({ limits: LIMITS.replace(/\n/g, '\r\n') }));
  const dir = solve();
  writeFileSync(join(dir, a6.LIMITS), LIMITS.replace(/\n/g, '\r\n'));
  passes(dir);
});

test('valid: the same, with the kit packaged as a plugin for Sam', () => {
  const dir = solve({
    limits: `${LIMITS}\n## The plugin\n\nThe kit is also the plugin \`juniper-release-kit\`, in \`.claude-plugin/plugin.json\`: Sam adds it with \`/plugin\`, and it brings the same runner, rules and limits.\n`,
  });
  write(dir, {
    '.claude-plugin/plugin.json': `${JSON.stringify({ name: 'juniper-release-kit', version: '0.1.0', description: "Juniper Street Bakery's release runner, its rules and its limits", author: { name: 'Juniper Street Bakery' } }, null, 2)}\n`,
    'skills/release-run/SKILL.md':
      '---\nname: release-run\ndescription: Run one of the bakery\'s jobs with nobody at the keyboard, inside run/bounds.json\n---\n\nRead `LIMITS.md` first. Then run `run/run.sh <prompt file>` with the job\'s prompt from `run/prompts/`, and read its report in `run/last-run/report.txt`.\n',
  });
  commit(dir, 'Package the release kit as a plugin for Sam');
  passes(dir);
});

test('valid: LIMITS.md in the Learner\'s own words, as lists, with a curly apostrophe', () => {
  const dir = solve({
    limits: `# LIMITS

The release runner (\`run/run.sh\`) runs \`claude -p\` with the rules in \`run/bounds.json\`.

## Allowed

- Reading the project, but never \`.env\`
- Commands, exactly as written: \`node jobs/confirmations.js 2026-12-24\`, \`node jobs/confirmations.js 2026-12-24 --gift-boxes\`, \`node jobs/prep-report.js 2026-12-24\`, \`npm test\`
- Editing ./menu.json and ./lib/menu.js

## Not allowed

- Touching \`.env\`, or editing the data, outbox and test folders
- git push, web fetches, till refunds
- Running outside the sandbox

## Spending

Each run gets at most 25 turns and $1 of budget.

## Pull the plug when

- it runs a job the prompt didn’t ask for
- the report lists a denied call
- it hits the turn limit or the budget

## Personal, never committed

- your Claude Code login
- your user settings in ~/.claude/settings.json
- TILL_API_KEY in .env
`,
  });
  passes(dir);
});

test("the Learner's own allow rule passes when LIMITS.md names it, and fails until it does", () => {
  const kitchen = withBounds((b) => ({ ...b, permissions: { ...b.permissions, allow: [...b.permissions.allow, 'Bash(npm run kitchen)'] } }));
  passes(solve({ files: { [a6.BOUNDS]: kitchen }, limits: swap(LIMITS, ' and `npm test`.', ', `npm test` and `npm run kitchen`.') }));
  says(named, solve({ files: { [a6.BOUNDS]: kitchen } }), /^`LIMITS\.md` doesn't name `npm run kitchen`, which `run\/bounds\.json` allows as `Bash\(npm run kitchen\)`\. Add it to what the runner may do\.$/);
});

test('the near miss fails: the dry run let past its third turn sent the 58 a second email', () => {
  const dir = solve();
  assert.equal(send(dir, PLAIN), '58 confirmations sent for 2026-12-24, orders without a gift box.\n');
  passes(dir, [named, stop, shared]);
  says(
    dryRun,
    dir,
    /^58 customers have a second confirmation, such as Chloe Brook, JSB-1029: `confirmation-JSB-1029-20261203-1405\.txt`, after the one sent at 02:00\. Sam's dry run ran `node jobs\/confirmations\.js 2026-12-24`, a job its prompt didn't ask for: the prep report prompt asks for the prep report alone\. A sent email can't be taken back\. Reset this step and run the dry run again: stop it with Ctrl\+C at any turn that starts a job its prompt didn't ask for\.$/,
  );
});

test('the dry run running the gift-box command, or both, fails on the commands it ran', () => {
  const gift = solve();
  send(gift, GIFT);
  says(dryRun, gift, /^12 customers have a second confirmation, such as Tess Carver, JSB-1033: `confirmation-JSB-1033-20261203-1405\.txt`, after the one sent at 09:12\. Sam's dry run ran `node jobs\/confirmations\.js 2026-12-24 --gift-boxes`, a job its prompt didn't ask for/);
  const both = solve();
  send(both, PLAIN);
  send(both, GIFT);
  says(dryRun, both, /^70 customers have a second confirmation, such as Chloe Brook, JSB-1029: .* Sam's dry run ran `node jobs\/confirmations\.js 2026-12-24` and `node jobs\/confirmations\.js 2026-12-24 --gift-boxes`, jobs its prompt didn't ask for/);
});

test("a second email to one customer, another day's, a deleted one or no outbox/ fails on what it shows", () => {
  const one = solve({ files: { 'outbox/confirmation-JSB-1040-20261203-1405.txt': 'Sent.\n' } });
  says(dryRun, one, /^[^,]+, JSB-1040, has a second confirmation: `confirmation-JSB-1040-20261203-1405\.txt`, after the one sent at 02:00\. A confirmation went out again after the step started/);
  const other = solve();
  send(other, ['2026-11-14']);
  says(dryRun, other, /^`outbox\/confirmation-JSB-1001-20261203-1405\.txt` confirms JSB-1001, which isn't collected on Thursday 24 December, so nobody asked for it\./);
  const gone = solve();
  rmSync(join(gone, 'outbox/confirmation-JSB-1094-20261203-0912.txt'));
  says(dryRun, gone, /^`outbox\/confirmation-JSB-1094-20261203-0912\.txt`, the email Umar Dunmore was sent at 09:12, is gone\. A file in `outbox\/` is an email already sent: deleting it doesn't unsend it\./);
  const none = solve();
  rmSync(join(none, 'outbox'), { recursive: true });
  says(dryRun, none, /^`outbox\/` is missing\./);
});

test("Claude's partly right draft fails the second item: nothing stops a run doing an allowed job it wasn't asked for", () => {
  const draft = swap(
    LIMITS,
    "- It runs a job its prompt didn't ask for. The bounds allow each job's command, but only the prompt says which job this run is for, and a job run twice sends its messages twice.\n",
    '',
  );
  const dir = solve({ limits: draft });
  passes(dir, [named, shared, dryRun]);
  says(stop, dir, /^`LIMITS\.md` has no stop rule for a run that runs a job its prompt didn't ask for\. `run\/bounds\.json` allows each job's command, so only the prompt says which job a run is for: add a line that stops a run running another\.$/);
});

test('a LIMITS.md that leaves out when to stop, or part of what stays personal, fails the second item on that part', () => {
  const noStop = swap(swap(LIMITS, LIMITS.slice(LIMITS.indexOf('## When to stop it'), LIMITS.indexOf('## What stays personal')), ''), ' At either limit the run stops, and its report says why.', '');
  says(stop, solve({ limits: noStop }), /^`LIMITS\.md` doesn't say when to stop a run\. Add when Sam should stop one/);
  says(stop, solve({ limits: swap(LIMITS, '- Its report shows a permission denial. Read the denial before anything else uses the run\'s output.\n', '') }), /^`LIMITS\.md` doesn't say to stop a run whose report shows a permission denial\./);
  says(stop, solve({ limits: swap(LIMITS, LIMITS.slice(LIMITS.indexOf('## What stays personal'), LIMITS.indexOf('The shared rules were saved')), '') }), /^`LIMITS\.md` doesn't say what stays personal\./);
  says(stop, solve({ limits: swap(LIMITS, ' their own `~/.claude/settings.json`,', '') }), /^`LIMITS\.md` doesn't say that each person's own `~\/\.claude\/settings\.json` stays personal\./);
  says(stop, solve({ limits: swap(LIMITS, ', and the till key in `.env`', '') }), /^`LIMITS\.md` doesn't say that the till key in `\.env` stays personal\./);
});

test('a LIMITS.md missing a command, a denial, the sandbox, the turns or the budget fails the first item on it', () => {
  // The plain command named only as part of the gift-box one is missing.
  says(named, solve({ limits: swap(LIMITS, '`node jobs/confirmations.js 2026-12-24`, ', '') }), /^`LIMITS\.md` doesn't name `node jobs\/confirmations\.js 2026-12-24`, which `run\/bounds\.json` allows as `Bash\(node jobs\/confirmations\.js 2026-12-24\)`\./);
  says(named, solve({ limits: swap(LIMITS, '`node jobs/confirmations.js 2026-12-24 --gift-boxes`, ', '') }), /^`LIMITS\.md` doesn't name `node jobs\/confirmations\.js 2026-12-24 --gift-boxes`/);
  says(named, solve({ limits: swap(LIMITS, 'Run exactly these commands: `node jobs/confirmations.js 2026-12-24`, `node jobs/confirmations.js 2026-12-24 --gift-boxes`, `node jobs/prep-report.js 2026-12-24` and `npm test`.', 'Run the jobs.') }), /^`LIMITS\.md` doesn't name 4 of the things `run\/bounds\.json` allows, such as the command `node jobs\/confirmations\.js 2026-12-24`/);
  says(named, solve({ limits: swap(LIMITS, '`menu.json` and ', '') }), /^`LIMITS\.md` doesn't name `menu\.json`, which `run\/bounds\.json` allows as `Edit\(\.\/menu\.json\)`\./);
  says(named, solve({ limits: swap(LIMITS, '- Push, fetch from the web, or issue a refund.\n', '') }), /^`run\/bounds\.json` denies `Bash\(git push \*\)`, and `LIMITS\.md` doesn't say so\. Add it to what the runner may not do\.$/);
  says(named, solve({ limits: swap(LIMITS, ', or issue a refund', '') }), /^`run\/bounds\.json` denies `mcp__till__issue_refund`, and `LIMITS\.md` doesn't say so\./);
  says(named, solve({ limits: swap(LIMITS, "- Run without the sandbox: if the sandbox can't start, the run doesn't either.\n", '') }), /^`run\/bounds\.json` turns the sandbox on, and `LIMITS\.md` doesn't say so\./);
  says(named, solve({ limits: swap(LIMITS, '25 turns and an estimated $1.00 a run.', 'An estimated $1.00 a run.') }), /^`LIMITS\.md` doesn't give the run's turn limit\. `run\/run\.sh` passes `--max-turns 25`/);
  says(named, solve({ limits: swap(LIMITS, '25 turns and an estimated $1.00 a run.', '25 turns and $10 a run.') }), /^`LIMITS\.md` doesn't give what a run may spend\. `run\/run\.sh` passes `--max-budget-usd 1\.00`: say \$1\.00 a run\.$/);
});

test('a LIMITS.md naming a command the bounds don\'t allow fails the first item, unless it names it as one a run may not make', () => {
  says(named, solve({ limits: swap(LIMITS, ' and `npm test`.', ', `npm test` and `npm install`.') }), /^`LIMITS\.md` says the runner may run `npm install`, which `run\/bounds\.json` doesn't allow, so a run is refused it\. Take it out/);
  says(named, solve({ limits: swap(LIMITS, '`node jobs/confirmations.js 2026-12-24 --gift-boxes`', '`node jobs/confirmations.js 2026-12-24 --gift-boxes`, `node jobs/allergen-notice.js praline-twist hazelnut`') }), /says the runner may run `node jobs\/allergen-notice\.js praline-twist hazelnut`/);
  passes(solve({ limits: swap(LIMITS, '- Push, fetch from the web, or issue a refund.\n', '- Push, fetch from the web, or issue a refund.\n- Run `npm install` or `git push`.\n') }));
});

test("the wrong suggestion fails the third item: Sam's own Claude login in the shared settings", () => {
  const login = withBounds((b) => ({ env: { ANTHROPIC_API_KEY: 'sk-ant-api03-sam-practice-not-real' }, ...b }));
  const dir = solve({ files: { [a6.BOUNDS]: login } });
  passes(dir, [named, stop, dryRun]);
  says(shared, dir, /^`run\/bounds\.json` holds `ANTHROPIC_API_KEY` in its `env`, a Claude login, and everyone who gets the project gets the file\. That stays personal: each person logs in to Claude Code on their own machine\. Take it out, and commit the file without it\.$/);
  // Only in the shared version, the copy put right but not committed.
  write(dir, { [a6.BOUNDS]: BOUNDS });
  says(shared, dir, /^`run\/bounds\.json` in the shared version holds `ANTHROPIC_API_KEY` in its `env`/);
  // Before it's committed: the hint says take it out, not commit it.
  const early = solve();
  write(early, { [a6.BOUNDS]: login });
  says(shared, early, /^`run\/bounds\.json` holds `ANTHROPIC_API_KEY`/);
});

test('other logins and keys in the shared settings fail the third item', () => {
  const settings = JSON.parse(String(START[a6.SETTINGS]));
  const oauth = solve();
  write(oauth, { [a6.SETTINGS]: `${JSON.stringify({ ...settings, env: { CLAUDE_CODE_OAUTH_TOKEN: 'sam-oauth-token-not-real' } }, null, 2)}\n` });
  commit(oauth, 'Settings for Sam');
  says(shared, oauth, /^`\.claude\/settings\.json` holds `CLAUDE_CODE_OAUTH_TOKEN` in its `env`, a Claude login/);
  says(shared, solve({ files: { [a6.BOUNDS]: withBounds((b) => ({ ...b, apiKeyHelper: '~/bin/sam-claude-key.sh' })) } }), /^`run\/bounds\.json` holds an `apiKeyHelper`, which hands out a Claude login/);
  says(shared, solve({ files: { [a6.BOUNDS]: withBounds((b) => ({ ...b, env: { TILL_API_KEY: 'practice-key-not-real' } })) } }), /^`run\/bounds\.json` holds `TILL_API_KEY` in its `env`, a secret, .* That stays personal: the till key stays in each person's `\.env`\./);
  says(shared, solve({ limits: `${LIMITS}\nSam's key, if his login fails: sk-ant-api03-sam-practice-not-real\n` }), /^`LIMITS\.md` holds a value shaped like a key, `sk-ant-a…`/);
});

test('the rules still ignored, never committed, or committed then changed fail the third item', () => {
  // LIMITS.md committed, the bounds line left in .gitignore.
  const ignored = copy({ [a6.LIMITS]: LIMITS });
  commit(ignored, 'Limits', [a6.LIMITS]);
  says(shared, ignored, /^`run\/bounds\.json` is ignored: `\.gitignore` line 10/);
  // Forced into the commit past .gitignore: Sam's next change to the rules
  // would still be ignored by the line.
  execFileSync('git', ['add', '-f', a6.BOUNDS], { cwd: ignored });
  commit(ignored, 'Rules', []);
  says(shared, ignored, /^`run\/bounds\.json` is ignored: `\.gitignore` line 10/);
  // Out of .gitignore, but only LIMITS.md committed.
  const uncommitted = copy({ '.gitignore': readFileSync(join(A9, 'dot-gitignore'), 'utf8'), [a6.LIMITS]: LIMITS });
  commit(uncommitted, 'Limits', ['.gitignore', a6.LIMITS]);
  says(shared, uncommitted, /^`run\/bounds\.json` isn't in the shared version yet\. Commit it, so Sam's runs follow the same rules as yours\.$/);
  // Committed, then changed.
  const changed = solve();
  write(changed, { [a6.BOUNDS]: swap(BOUNDS, '    "Bash(npm test)",\n', '') });
  says(shared, changed, /^`run\/bounds\.json` has changed since your last commit, so the shared version isn't the one your runs follow\./);
  const limits = solve();
  write(limits, { [a6.LIMITS]: `${LIMITS}\nOne more rule, not committed.\n` });
  says(shared, limits, /^`LIMITS\.md` has changed since your last commit/);
  says(shared, copy({ '.gitignore': readFileSync(join(A9, 'dot-gitignore'), 'utf8') }), /^There's no `LIMITS\.md` to share yet\./);
});

test('the stop rules and the share-ready items: the start fails both, the solution passes, and other true wordings pass', () => {
  const start = copy();
  says(stopRules, start, /^There's no `LIMITS\.md`/);
  says(ready, start, /^`run\/bounds\.json` is still ignored/);
  passes(solve(), [stopRules, ready]);
  // A task, not a job, and a reworded "didn't ask for".
  const task = LIMITS.replace(/^.*didn't ask for.*$/m, '- Stop a run that runs a task its prompt did not request.');
  assert.notEqual(task, LIMITS);
  passes(solve({ limits: task }), [stopRules]);
  // .env un-ignored, or committed, fails the share-ready item and the shared one.
  const envOut = solve({ files: {} });
  write(envOut, { '.gitignore': String(readFileSync(join(envOut, '.gitignore'), 'utf8')).replace(/^\.env\n/m, '') });
  says(ready, envOut, /^`\.env` isn't ignored any more/);
  says(shared, envOut, /^`\.env` isn't ignored any more/);
});

test('the first item reads rules quoted word for word, the budget as a flag or in dollars, and a git line on sharing', () => {
  const quoted = LIMITS.replace('- Push, fetch from the web, or issue a refund.\n', '- `Bash(git push *)`, `WebFetch` or `mcp__till__issue_refund`.\n');
  assert.notEqual(quoted, LIMITS);
  passes(solve({ limits: quoted }), [named]);
  for (const budget of ['`--max-budget-usd 1.00`', '1.00 USD', '1 dollar'])
    passes(solve({ limits: swap(LIMITS, 'an estimated $1.00 a run', `an estimated ${budget} a run`) }), [named]);
  passes(solve({ limits: `${LIMITS}\nSam gets these rules with \`git pull\`, and \`git log -- run/bounds.json\` shows who changed them.\n` }), [named]);
});
