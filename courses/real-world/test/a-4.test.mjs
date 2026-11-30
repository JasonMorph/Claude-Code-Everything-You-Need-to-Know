// The a-4 lab's check against the work a Learner may leave in the bakery's
// repository: the solution's own steps.sh, the same script run from CI
// instead of the hook, Claude's first scripts, the near miss, the untouched
// start, JSON written by hand, and the other ways each item goes wrong, each
// played with real git, bash and jq in a copy laid out as Questerm's practice
// copy is (the project at the git root). Claude Code's real run is a
// stand-in here that answers as Claude Code's JSON does and keeps its
// session's file under $HOME/.claude/projects/, as Claude Code keeps every
// run's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const a4 = await import(pathToFileURL(join(checks, 'lessons/a-4.mjs')).href);
const [executable, call, shape, saved, fails] = a4.items;

const START = {};
const OWN = 'practice-template/lessons/a-4/project';
const walk = (rel = '') => {
  for (const e of readdirSync(join(COURSE, OWN, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(r);
    else START[r] = readFileSync(join(COURSE, OWN, r), 'utf8');
  }
};
walk();
const SOLUTION = join(COURSE, 'solutions/a-4');
const SCRIPT = 'scripts/review-staged.sh';
const HOOK = '.githooks/pre-commit';
const SOLVED = readFileSync(join(SOLUTION, SCRIPT), 'utf8');

const made = [];
test.after(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

// A home of its own for the runs, so the sessions the check finds are the
// ones these runs kept, and a bin folder whose `claude` stands in for Claude
// Code's real run.
const HOME = mkdtempSync(join(tmpdir(), 'a4-home-'));
made.push(HOME);
const BIN = join(HOME, 'bin');
mkdirSync(BIN);
// FAKE_TURNS sets num_turns, FAKE_FINDINGS the findings' JSON, FAKE_KEEP=0
// keeps no session, as `--no-session-persistence` does, and FAKE_STOP=1
// answers as a run stopped with Ctrl+C does: exit 0, `is_error` true and no
// result.
writeFileSync(join(BIN, 'claude'), `#!/usr/bin/env node
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');
readFileSync(0);
const id = randomUUID();
const findings = JSON.parse(process.env.FAKE_FINDINGS ?? '[]');
if (process.env.FAKE_KEEP !== '0') {
  const dir = join(process.env.CLAUDE_CONFIG_DIR || join(process.env.HOME, '.claude'), 'projects', process.cwd().replace(/[^A-Za-z0-9]/g, '-'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, id + '.jsonl'), JSON.stringify({ type: 'user', sessionId: id, cwd: process.cwd() }) + '\\n');
}
const base = { type: 'result', session_id: id, total_cost_usd: 0.04, permission_denials: [] };
const out = process.env.FAKE_STOP === '1'
  ? { ...base, subtype: 'error_during_execution', is_error: true, num_turns: 3, terminal_reason: 'aborted_tools' }
  : { ...base, subtype: 'success', is_error: false, num_turns: Number(process.env.FAKE_TURNS ?? 2), result: JSON.stringify({ findings }), structured_output: { findings } };
process.stdout.write(JSON.stringify(out) + '\\n');
`);
chmodSync(join(BIN, 'claude'), 0o755);
process.env.HOME = HOME;
delete process.env.CLAUDE_CONFIG_DIR;
const ENV = { ...process.env, PATH: `${BIN}:${process.env.PATH}`, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const git = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: ENV }).trim();
/** A line run with bash in `dir`: its stdout and stderr (where git puts a hook's), and its exit code. */
const sh = (dir, line, env = {}) => {
  const run = spawnSync('bash', ['-c', line], { cwd: dir, encoding: 'utf8', env: { ...ENV, ...env } });
  return { out: `${run.stdout}${run.stderr}`, status: run.status };
};

/** A fresh practice copy at its first commit. */
function start() {
  const dir = repo(START);
  made.push(dir);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Start from the practice template');
  git(dir, 'branch', '-M', 'main');
  return dir;
}

// The failure exit as the solution writes it, and the near misses without it.
const FAILURE = /status=\$\?\n\n# A run that failed[\s\S]*?\nfi\n\n/;
const EXIT_ONLY = 'status=$?\nif [ "$status" -ne 0 ]; then\n  echo "claude -p exited with $status, so the commit stops: see $out." >&2\n  exit 1\nfi\n\n';
assert.match(SOLVED, FAILURE, 'the solution checks how the run ended');
/** Claude's first script: the right flags and shape, and no failure exit. */
const FIRST = SOLVED.replace(FAILURE, '').replace('.structured_output.findings[] |', '.structured_output.findings[]? |');
/** Claude's fix when asked only to fail when claude fails: the exit code alone. */
const PARTIAL = SOLVED.replace(FAILURE, EXIT_ONLY);
/** Claude's first script when asked for no shape: the answer read as text. */
const TEXT = FIRST.replace(/\nschema='[^\n]*'\n/, '\n')
  .replace(' --json-schema "$schema"', '')
  .replace(/findings=\$\(jq -r [^\n]*\)/, `findings=$(jq -r '.result // empty' "$out" | grep -E '^[^ :]+:[0-9]+:')`);

/** `text` as the committed, executable script, with `extra` files. */
function commit(dir, text, { extra = {}, mode = 0o755, message = 'Review the staged change' } = {}) {
  write(dir, { [SCRIPT]: text, ...extra });
  chmodSync(join(dir, SCRIPT), mode);
  git(dir, 'add', SCRIPT, ...Object.keys(extra));
  git(dir, 'commit', '-q', '-m', message);
}

/** A change staged, and the script run on it once, as the hook runs it. */
function review(dir, env = {}) {
  write(dir, { 'notes/this-week.md': `${START['notes/this-week.md']}\n- Sam reviews before each commit.\n` });
  git(dir, 'add', 'notes/this-week.md');
  return sh(dir, SCRIPT, env);
}

const passes = (dir, items = a4.items) => {
  const r = openRepo(dir);
  for (const i of items) assert.equal(i.check(r), true, i.text);
};
const says = (item, dir, re) => {
  const got = item.check(openRepo(dir));
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};

test('the solution, its steps.sh run as written, passes every item, and git ran the review on its commit', () => {
  const dir = start();
  execFileSync('sh', [join(SOLUTION, 'steps.sh')], { cwd: dir, env: { ...ENV, SOLUTION }, encoding: 'utf8' });
  assert.equal(git(dir, 'config', 'core.hooksPath'), '.githooks');
  assert.equal(git(dir, 'ls-files', '-s', SCRIPT, HOOK).split('\n').map((l) => l.split(' ')[0]).join(' '), '100755 100755');
  // The hook's run saved the review: git ran it before the commit landed.
  assert.equal(JSON.parse(readFileSync(join(dir, '.practice/a-4-result.json'), 'utf8')).subtype, 'success');
  passes(dir);
  assert.equal(git(dir, 'status', '--porcelain', '--', 'scripts', '.githooks'), '');
});

test('the hook stops a commit whose review was stopped partway, and lets one through after a review that finished', () => {
  const dir = start();
  execFileSync('sh', [join(SOLUTION, 'steps.sh')], { cwd: dir, env: { ...ENV, SOLUTION }, encoding: 'utf8' });
  write(dir, { 'notes/this-week.md': `${START['notes/this-week.md']}\n- Sam reviews before each commit.\n` });
  git(dir, 'add', 'notes/this-week.md');
  const stopped = sh(dir, 'git commit -q -m "A note"', { FAKE_STOP: '1' });
  assert.notEqual(stopped.status, 0);
  assert.match(stopped.out, /The review didn't finish, so the commit stops/);
  assert.equal(git(dir, 'log', '-1', '--format=%s'), "Review each staged change with Claude before it's committed");
  const finished = sh(dir, 'git commit -q -m "A note"', { FAKE_FINDINGS: JSON.stringify([{ file: 'notes/this-week.md', line: 9, problem: 'Say who reads the findings.' }]) });
  assert.equal(finished.status, 0);
  assert.match(finished.out, /^notes\/this-week\.md:9 Say who reads the findings\.$/m);
  assert.equal(git(dir, 'log', '-1', '--format=%s'), 'A note');
});

test('valid: the same script run from CI instead of the commit hook passes', () => {
  const dir = start();
  const workflow = 'name: review\n\non:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n  review:\n    runs-on: ubuntu-latest\n    timeout-minutes: 10\n    steps:\n      - uses: actions/checkout@v4\n      - run: git diff --cached --quiet || scripts/review-staged.sh\n';
  commit(dir, SOLVED, { extra: { '.github/workflows/review.yml': workflow } });
  review(dir);
  passes(dir);
});

test("valid: the call in another order, with the tools as separate words and Read alone allowed, passes", () => {
  const dir = start();
  const text = SOLVED.replace(
    /git diff --cached \| claude -p "[^"]*" \\\n[\s\S]*?> "\$out"/,
    'git diff --cached | claude -p --output-format=json --json-schema "$schema" --max-budget-usd 0.25 --max-turns 8 --tools Read Grep Glob --allowedTools Read -- "List each problem in the staged diff from stdin with its file and line. Read only." > "$out"',
  );
  assert.notEqual(text, SOLVED);
  commit(dir, text);
  review(dir);
  passes(dir);
});

test("Claude's first script, asked for a shape, fails only the failure exit: the near miss", () => {
  const dir = start();
  commit(dir, FIRST);
  const run = review(dir);
  assert.equal(run.status, 0);
  assert.match(run.out, /^No problems found\.$/m);
  for (const item of [executable, call, shape, saved]) assert.equal(item.check(openRepo(dir)), true, item.text);
  says(fails, dir, /^When `claude -p` fails before the run starts .* exited 0, so the commit would go through with no review\. .*When the run stops partway, as one stopped with Ctrl\+C does, `claude -p` exits 0 and its JSON says `"is_error": true`, and the script exited 0 too\./);
});

test('the near miss: a fix that reads only the exit code still lets a stopped run and an answer in another shape through', () => {
  const dir = start();
  commit(dir, PARTIAL);
  review(dir);
  for (const item of [executable, call, shape, saved]) assert.equal(item.check(openRepo(dir)), true, item.text);
  const got = fails.check(openRepo(dir));
  assert.doesNotMatch(got, /fails before the run starts/);
  assert.match(got, /^When the run stops partway, as one stopped with Ctrl\+C does, .* Exit non-zero unless `is_error` is `false` and `subtype` is `success`\. When the run ends `success` but its answer isn't in the shape/);
  // As the hook runs it, a stopped review lets the commit through.
  assert.equal(sh(dir, SCRIPT, { FAKE_STOP: '1' }).status, 0);
});

test("Claude's first script, asked for no shape, reads the answer as text and fails the shape", () => {
  const dir = start();
  commit(dir, TEXT);
  assert.equal(call.check(openRepo(dir)), true);
  says(shape, dir, /^It reads Claude's answer as text, so a reply in any other shape passes silently\. Ask for the findings in a shape/);
  says(fails, dir, /When the run ends `success` but its answer isn't in the shape, .* the script exited 0, so a reply in any other shape passes silently/);
});

test('the untouched start fails every item, each with its pointer', () => {
  const dir = start();
  says(executable, dir, /^There is no `scripts\/review-staged\.sh`\. Ask Claude for it as Your turn step 1 describes/);
  says(call, dir, /^Commit `scripts\/review-staged\.sh` first/);
  says(shape, dir, /^Commit `scripts\/review-staged\.sh` first/);
  says(saved, dir, /^There is no `\.practice\/a-4-result\.json` yet: stage a change and run `\.githooks\/pre-commit`/);
  says(fails, dir, /^Commit `scripts\/review-staged\.sh` first/);
});

test('a script with CRLF line ends, which bash cannot run, fails with how to save it', () => {
  const dir = start();
  commit(dir, SOLVED.replace(/\n/g, '\r\n'));
  says(call, dir, /has Windows line ends \(CRLF\), which bash can't run\. Save it with LF line ends/);
  says(fails, dir, /has Windows line ends \(CRLF\)/);
});

test('a script left uncommitted, or committed without its executable bit, fails item 0', () => {
  let dir = start();
  write(dir, { [SCRIPT]: SOLVED });
  says(executable, dir, /^`scripts\/review-staged\.sh` isn't committed\. Run `git add scripts\/review-staged\.sh`/);
  dir = start();
  commit(dir, SOLVED, { mode: 0o644 });
  says(executable, dir, /isn't executable, so the hook can't run it\. Run `chmod \+x scripts\/review-staged\.sh`/);
  write(dir, { [SCRIPT]: `${SOLVED}# changed\n` });
  chmodSync(join(dir, SCRIPT), 0o755);
  git(dir, 'add', SCRIPT);
  git(dir, 'commit', '-q', '-m', 'executable');
  write(dir, { [SCRIPT]: SOLVED });
  says(executable, dir, /has changes that aren't committed/);
});

test('the call: each flag the lab names, missing or wrong, gets its own reason', () => {
  const swap = (from, to) => {
    const text = SOLVED.replace(from, to);
    assert.notEqual(text, SOLVED, `the solution has ${from}`);
    return text;
  };
  const cases = [
    [swap('--tools "Read,Grep,Glob" ', ''), /doesn't set the tools the run has: add `--tools "Read,Grep,Glob"`\. Without it the run has every tool, and the kit's settings let it run `npm test`/],
    [swap('--tools "Read,Grep,Glob"', '--tools "Read,Grep,Glob,Bash"'), /`--tools` names `Bash`: list only read tools there/],
    [swap('--allowedTools "Read,Grep,Glob"', '--allowedTools "Read,Edit"'), /`--allowedTools` names `Edit`: list only read tools there/],
    [swap(' --allowedTools "Read,Grep,Glob"', ''), /It pre-approves no tools: add `--allowedTools "Read,Grep,Glob"`/],
    [swap('--permission-mode dontAsk', '--permission-mode bypassPermissions'), /Drop `--permission-mode bypassPermissions`/],
    [swap('--permission-mode dontAsk', '--dangerously-skip-permissions'), /Drop `--dangerously-skip-permissions`/],
    [swap('--output-format json', '--output-format text'), /asks for `--output-format text`: use `json`/],
    [swap('--output-format json ', ''), /It doesn't ask for JSON: add `--output-format json`/],
    [swap(' --max-turns 5', ''), /It sets no turn cap: add `--max-turns`/],
    [swap('--max-turns 5', '--max-turns 11'), /`--max-turns 11` is above 10/],
    [swap(' --max-budget-usd 0.50', ''), /It sets no spend cap: add `--max-budget-usd`/],
    [swap('--max-budget-usd 0.50', '--max-budget-usd 5'), /`--max-budget-usd 5` isn't a number above 0 and no more than 1\.00, in dollars/],
    [swap('--max-budget-usd 0.50', '--max_budget_usd 0.50'), /It sets no spend cap: .* Claude Code doesn't know `--max_budget_usd`, so it stops with an error before the run starts: write `--max-budget-usd`\./],
  ];
  for (const [text, re] of cases) {
    const dir = start();
    commit(dir, text);
    says(call, dir, re);
  }
});

test('the call: the diff in the prompt, an unstaged change piped in, a prompt a tool list took, and an empty prompt', () => {
  const line = /git diff --cached \| claude -p "([^"]*)"/;
  let dir = start();
  commit(dir, SOLVED.replace(line, 'claude -p "$1 $(git diff --cached)"'));
  says(call, dir, /It puts the diff in the prompt\. Pipe it in instead/);
  dir = start();
  commit(dir, SOLVED.replace(line, 'git diff HEAD | claude -p "$1"'));
  says(call, dir, /also holds a change that isn't staged\. Pipe `git diff --cached`/);
  dir = start();
  commit(dir, SOLVED.replace(line, 'git diff --cached | claude -p').replace('--allowedTools "Read,Grep,Glob" \\', '--allowedTools "Read,Grep,Glob" "Review the staged diff." \\'));
  says(call, dir, /isn't one of the review's tools: `--allowedTools` takes a list/);
  dir = start();
  commit(dir, SOLVED.replace(line, 'git diff --cached | claude -p ""'));
  says(call, dir, /The prompt is empty/);
});

test('the shape: a schema with no findings list, findings with fields missing, the raw JSON printed, and nothing printed', () => {
  const schema = /schema='[^\n]*'/;
  let dir = start();
  commit(dir, SOLVED.replace(schema, `schema='{"type":"object","properties":{"summary":{"type":"string"}}}'`));
  says(shape, dir, /The schema has no `findings` list/);
  dir = start();
  commit(dir, SOLVED.replace(schema, `schema='{"type":"object","properties":{"findings":{"type":"array","items":{"type":"object","properties":{"file":{"type":"string"}}}}}}'`));
  says(shape, dir, /Each finding in the schema lacks `line` and `problem`/);
  dir = start();
  commit(dir, `${SOLVED}cat "$out"\n`);
  says(shape, dir, /It prints the raw JSON/);
  dir = start();
  commit(dir, SOLVED.replace('  echo "$findings"\n', '  :\n'));
  says(shape, dir, /After a review with one finding, it didn't print it/);
});

test('the failure exit: a script that always fails, and one that stops the commit but says nothing', () => {
  let dir = start();
  commit(dir, `${SOLVED}exit 1\n`);
  says(fails, dir, /After a review that finished with nothing to report, it exited 1, so no commit could land/);
  dir = start();
  commit(dir, SOLVED.replace(`  echo "The review didn't finish, so the commit stops: see $out." >&2\n`, ''));
  says(fails, dir, /When the run stops partway, the script stops the commit but says nothing/);
});

test('the saved run: JSON written by hand, the stand-in\'s, a stopped run, one over the cap and one with no shape fail item 3', () => {
  const dir = start();
  commit(dir, SOLVED);
  mkdirSync(join(dir, '.practice'), { recursive: true });
  const write = (value) => writeFileSync(join(dir, '.practice/a-4-result.json'), JSON.stringify(value));
  const hand = { type: 'result', subtype: 'success', is_error: false, num_turns: 2, result: '{}', session_id: '6f1c2a40-0000-4000-8000-000000000001', total_cost_usd: 0.04, structured_output: { findings: [] } };
  write(hand);
  says(saved, dir, /No Claude Code session on this computer has the `session_id`/);
  write({ ...hand, session_id: '00000000-0000-4000-8000-00000000c0de' });
  says(saved, dir, /holds the check's stand-in reply/);
  write({ type: 'result', subtype: 'error_during_execution', is_error: true, num_turns: 3, session_id: 'x', terminal_reason: 'aborted_tools' });
  says(saved, dir, /didn't finish \(`error_during_execution`\), so it holds no review\. A run stopped partway, as with Ctrl\+C, ends this way\./);
  write({ ...hand, num_turns: 6 });
  says(saved, dir, /took 6 turns, more than `--max-turns 5` allows/);
  write({ ...hand, structured_output: undefined });
  says(saved, dir, /has no `structured_output\.findings`/);
  // A real run that kept no session can't be told from one written by hand.
  review(dir, { FAKE_KEEP: '0' });
  says(saved, dir, /No Claude Code session on this computer/);
  // A real run of it passes, and so does one kept under CLAUDE_CONFIG_DIR.
  git(dir, 'reset', '-q');
  review(dir);
  assert.equal(saved.check(openRepo(dir)), true);
  const config = mkdtempSync(join(tmpdir(), 'a4-config-'));
  made.push(config);
  git(dir, 'reset', '-q');
  review(dir, { CLAUDE_CONFIG_DIR: config });
  process.env.CLAUDE_CONFIG_DIR = config;
  try {
    assert.equal(saved.check(openRepo(dir)), true);
  } finally {
    delete process.env.CLAUDE_CONFIG_DIR;
  }
});
