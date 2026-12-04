// The i-5 lab's check against the work a Learner may leave in the bakery's
// repository: the solution, the sandbox route and other valid spellings, the
// near miss (a guard that fails open), the untouched start, and one mistake
// per way each item goes wrong, each played with real git, real bash and
// jq, and the real `npm test`, in a copy laid out as a practice copy is
// (project/ below the git root).
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, readFileSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

// NODE_TEST_CONTEXT would make the gate's own `npm test` runs report here.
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
const i5 = await import(pathToFileURL(join(checks, 'lessons/i-5.mjs')).href);
const [guarded, shellDenied, stopGate, orderTotal] = i5.items;
const HOOKS = [guarded, shellDenied, stopGate];

// The lab's starting files, with the guide's inert names made live
// (`dot-claude` is `.claude`, `dot-env` is `.env`), as Questerm lays them.
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const START = {};
const OWN = 'practice-template/lessons/i-5/project';
const walk = (rel = '', to = '') => {
  for (const e of readdirSync(join(COURSE, OWN, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const live = RESTORE[e.name] ?? e.name;
    const t = to ? `${to}/${live}` : live;
    if (e.isDirectory()) walk(r, t);
    else START[t] = readFileSync(join(COURSE, OWN, r), 'utf8');
  }
};
walk();
const solution = (p) => readFileSync(join(COURSE, 'solutions/i-5', p.replace(/^\.claude\//, 'dot-claude/')), 'utf8');

const GUARD = '.claude/hooks/protect-files.sh';
const GATE = '.claude/hooks/test-gate.sh';
const SETTINGS = '.claude/settings.json';
const LOCAL = '.claude/settings.local.json';
const TOTAL = 'test/order-total.test.js';
const NUMBERS = '.claude/hooks/no-private-numbers.sh';

/** A fresh practice copy at its first commit; returns the project/ folder. */
function start() {
  const dir = repo(START, { nested: true });
  chmodSync(join(dir, NUMBERS), 0o755);
  commit(dir, 'Start from the practice template');
  return dir;
}

const BASE = JSON.parse(START[SETTINGS]);
const NUMBER_GROUP = BASE.hooks.PreToolUse[0];
const hook = (script, extra = {}) => ({ type: 'command', command: `"$CLAUDE_PROJECT_DIR"/.claude/hooks/${script}`, ...extra });
const PRE = [NUMBER_GROUP, { matcher: 'Edit|Write', hooks: [hook('protect-files.sh', { onFailure: 'block' })] }];
const STOP = [{ hooks: [hook('test-gate.sh')] }];
const DENY = [...BASE.permissions.deny, 'Edit(./package-lock.json)'];

/** The start's settings with these hooks, deny rules and sandbox, as JSON text. */
function settings({ pre = PRE, stop = STOP, deny = DENY, sandbox = BASE.sandbox, hooks = {}, permissions = {} } = {}) {
  const value = { ...BASE, permissions: { ...BASE.permissions, deny, ...permissions }, sandbox, hooks: { PreToolUse: pre, ...(stop ? { Stop: stop } : {}), ...hooks } };
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** Lays the guard, the gate and these settings over a fresh copy, the scripts executable. */
function lab({ settings: text = solution(SETTINGS), gate = solution(GATE), guard = solution(GUARD), total = solution(TOTAL) } = {}) {
  const dir = start();
  mkdirSync(join(dir, '.claude/hooks'), { recursive: true });
  write(dir, { [GUARD]: guard, [GATE]: gate, [SETTINGS]: text, [TOTAL]: total });
  chmodSync(join(dir, GUARD), 0o755);
  chmodSync(join(dir, GATE), 0o755);
  return dir;
}
const passes = (dir, items = HOOKS) => {
  const r = openRepo(dir);
  for (const i of items) assert.equal(i.check(r), true, i.text);
};
const says = (item, dir, re) => {
  const got = item.check(openRepo(dir));
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};

// Claude's first gate, the one Your turn step 4 exposes: its `npm test` is
// piped into tail, which exits 0, so the gate never sends Claude back.
const PIPED = solution(GATE).replace('if ! npm test 1>&2; then', 'if ! npm test 2>&1 | tail -n 20 >&2; then');
// A gate without jq that keeps the tests' output on stderr.
const GATE_B = `#!/bin/bash
input=$(cat)
if echo "$input" | grep -q '"stop_hook_active": *true'; then
  exit 0
fi
cd "$CLAUDE_PROJECT_DIR" || exit 1
if output=$(npm test 2>&1); then
  exit 0
fi
echo "$output" >&2
echo "The tests fail: fix them before you stop." >&2
exit 2
`;

test('the solution, the guard, the deny rule and the gate in the shared settings, passes every item', () => {
  const dir = lab();
  passes(dir);
  // The settings are the start's with the three blocks the lab adds.
  assert.equal(solution(SETTINGS), settings());
});

test('the seeded failing test left as it was still passes: the check makes its own red suite', () => {
  passes(lab({ total: START[TOTAL] }));
});

test("valid: the shell hole closed by the sandbox's write rules instead of a deny rule", () => {
  for (const entry of ['./package-lock.json', 'package-lock.json'])
    passes(lab({ settings: settings({ deny: BASE.permissions.deny, sandbox: { enabled: true, filesystem: { denyWrite: [entry] } } }) }));
});

test('valid: another matcher spelling, the guard beside the number guard, exec form, a deny without ./, and a gate without jq', () => {
  const text = settings({
    deny: [...BASE.permissions.deny, 'Edit(package-lock.json)'],
    pre: [{ ...NUMBER_GROUP, matcher: 'Write|Edit', hooks: [...NUMBER_GROUP.hooks, { type: 'command', command: '${CLAUDE_PROJECT_DIR}/.claude/hooks/protect-files.sh', args: [], onFailure: 'block' }] }],
    stop: [{ hooks: [{ type: 'command', command: '${CLAUDE_PROJECT_DIR}/.claude/hooks/test-gate.sh', args: [] }] }],
  });
  passes(lab({ settings: text, gate: GATE_B }));
  passes(lab({ settings: settings({ deny: [...BASE.permissions.deny, 'Edit(/package-lock.json)'] }) }), [shellDenied]);
});

test('CRLF line ends in the settings pass', () => {
  passes(lab({ settings: solution(SETTINGS).replace(/\n/g, '\r\n') }));
});

test('the near miss: a guard registered without "onFailure": "block" blocks while its script is there, and fails the guard item alone', () => {
  const dir = lab({ settings: settings({ pre: [NUMBER_GROUP, { matcher: 'Edit|Write', hooks: [hook('protect-files.sh')] }] }) });
  says(guarded, dir, /^The guard blocks while its script is there, but renamed it can't start.*Add `"onFailure": "block"`/);
  passes(dir, [shellDenied, stopGate]);
});

test('the untouched start fails every item with its pointer: no guard, no deny for the lockfile, no gate', () => {
  const dir = start();
  says(guarded, dir, /^There is no `\.claude\/hooks\/protect-files\.sh`\. Ask Claude to write the guard \(Worked example step 2\)/);
  says(shellDenied, dir, /^Nothing in `\.claude\/settings\.json` denies a shell write to `package-lock\.json`.*Add `Edit\(\.\/package-lock\.json\)` to `permissions\.deny` \(Your turn step 3\)/);
  says(stopGate, dir, /^There is no `\.claude\/hooks\/test-gate\.sh`\. Ask Claude to write it \(Your turn step 4\)/);
});

test('a guard renamed away and never put back, or never made executable, says how to fix it', () => {
  const renamed = lab();
  renameSync(join(renamed, GUARD), join(renamed, '.claude/hooks/protect-files.off'));
  says(guarded, renamed, /^There is no `\.claude\/hooks\/protect-files\.sh`, which `\.claude\/settings\.json` runs\. Put the guard back under its name \(Your turn step 2\)/);
  const plain = lab();
  chmodSync(join(plain, GUARD), 0o644);
  says(guarded, plain, /^`\.claude\/hooks\/protect-files\.sh` isn't executable.*`chmod \+x \.claude\/hooks\/protect-files\.sh`/);
});

test('a guard that lets a file through, reads only an Edit, or blocks every file names the call and the file', () => {
  const guard = solution(GUARD);
  says(guarded, lab({ guard: guard.replace('  .env)\n', '  .env.local)\n') }), /^For an Edit of `\.env`, protect-files\.sh doesn't block it: it exits 0 with no JSON that denies it/);
  const editOnly = guard.replace('INPUT=$(cat)', 'INPUT=$(cat)\n[ "$(echo "$INPUT" | jq -r .tool_name)" = "Edit" ] || exit 0');
  says(guarded, lab({ guard: editOnly }), /^For a Write of `package-lock\.json`, protect-files\.sh doesn't block it: it exits 0/);
  says(guarded, lab({ guard: '#!/bin/bash\ncat > /dev/null\necho "Blocked" >&2\nexit 2\n' }), /^For an Edit of `menu\.json`, which it shouldn't stop, protect-files\.sh blocks it/);
});

test('the guard registered in the wrong place: another event, one tool, another path, the local file, a list matcher or broken JSON', () => {
  const only = (pre, extra) => lab({ settings: settings({ pre, ...extra }) });
  says(guarded, only([NUMBER_GROUP], { hooks: { PostToolUse: [{ matcher: 'Edit|Write', hooks: [hook('protect-files.sh', { onFailure: 'block' })] }] } }), /runs the guard under `PostToolUse`.*Move it under `"PreToolUse"`/);
  says(guarded, only([NUMBER_GROUP, { matcher: 'Edit', hooks: [hook('protect-files.sh', { onFailure: 'block' })] }]), /^The guard's `matcher`, "Edit", doesn't match both tool names/);
  says(guarded, only([NUMBER_GROUP, { matcher: 'Edit|Write', hooks: [hook('protect-files.off', { onFailure: 'block' })] }]), /runs `\.claude\/hooks\/protect-files\.off`, and the guard is at `\.claude\/hooks\/protect-files\.sh`/);
  says(guarded, only([NUMBER_GROUP]), /doesn't run the guard: no hook names `\.claude\/hooks\/protect-files\.sh`/);
  const local = only([NUMBER_GROUP]);
  write(local, { [LOCAL]: `${JSON.stringify({ hooks: { PreToolUse: PRE.slice(1) } }, null, 2)}\n` });
  says(guarded, local, /^The guard is registered in `\.claude\/settings\.local\.json`/);
  says(guarded, only([NUMBER_GROUP, { matcher: ['Edit', 'Write'], hooks: [hook('protect-files.sh', { onFailure: 'block' })] }]), /is a list, which stops every hook in the file loading/);
  says(guarded, lab({ settings: '{ "permissions": { "deny": [] }, }\n' }), /is not valid JSON/);
});

test("the shell write item: a rule under ask, a Read rule, a Bash rule, the local file, the sandbox off, and a rule that denies menu.json too each name what's wrong", () => {
  const deny = (rules, extra = {}) => lab({ settings: settings({ deny: [...BASE.permissions.deny, ...rules], ...extra }) });
  says(shellDenied, deny([], { permissions: { ask: [...BASE.permissions.ask, 'Edit(./package-lock.json)'] } }), /^`Edit\(\.\/package-lock\.json\)` is under `ask`, not `deny`/);
  says(shellDenied, deny(['Read(./package-lock.json)']), /^A `Read` rule stops Claude reading `package-lock\.json`, not writing to it/);
  says(shellDenied, deny(['Bash(echo * >> package-lock.json)']), /^A `Bash` rule matches a command as it is written/);
  const local = deny([]);
  write(local, { [LOCAL]: `${JSON.stringify({ permissions: { deny: ['Edit(./package-lock.json)'] } }, null, 2)}\n` });
  says(shellDenied, local, /^The rule for `package-lock\.json` is in `\.claude\/settings\.local\.json`/);
  says(shellDenied, deny([], { sandbox: { enabled: false, filesystem: { denyWrite: ['./package-lock.json'] } } }), /the sandbox is off, so nothing enforces it/);
  says(shellDenied, deny(['Edit(*.json)']), /^`Edit\(\*\.json\)` also refuses every change to `menu\.json`/);
  says(shellDenied, deny([], { sandbox: { enabled: true, filesystem: { denyWrite: ['.'] } } }), /^The sandbox's `denyWrite` entry `\.` also refuses every change to `menu\.json`/);
  // A deny for the whole tree or another file is no answer either.
  says(shellDenied, deny(['Edit(./package.json)', 'Edit(//package-lock.json)']), /^Nothing in `\.claude\/settings\.json` denies a shell write/);
  passes(deny(['Edit(**/package-lock.json)']), [shellDenied]);
});

test("Claude's first gate, piped into tail, never sends Claude back, and the hint names the pipe", () => {
  says(stopGate, lab({ gate: PIPED }), /^While the tests fail, the gate exits 0.*`npm test` is piped into another command, and a pipe exits with its last command's status/);
});

test('gates that only look right: one that never runs the tests, exits 0 or 1 on a failure, keeps the test name off stderr, always blocks, or has no loop guard', () => {
  says(stopGate, lab({ gate: '#!/bin/bash\ncat > /dev/null\nexit 2\n' }), /^The gate didn't run the tests: the check made one fail, and the gate exited 2 without running it/);
  says(stopGate, lab({ gate: '#!/bin/bash\ncd "$CLAUDE_PROJECT_DIR"\nnpm test\nexit 0\n' }), /^While the tests fail, the gate exits 0, so Claude stops anyway\. Exit 2 when `npm test` fails\.$/);
  says(stopGate, lab({ gate: solution(GATE).replace('  exit 2\n', '  exit 1\n') }), /^While the tests fail, the gate exits 1, which Claude Code reads as a hook error/);
  says(stopGate, lab({ gate: solution(GATE).replace('npm test 1>&2', 'npm test 2>&1') }), /stderr doesn't name the failing test.*`npm test 1>&2`/);
  says(stopGate, lab({ gate: solution(GATE).replace('\nexit 0\n', '\nexit 2\n') }), /^With the tests passing, the gate exits 2/);
  says(stopGate, lab({ gate: solution(GATE).replace('= "true"', '= "never"') }), /^With `stop_hook_active` true, the gate still blocks/);
  // A loop guard read the wrong way round lets Claude stop at once.
  says(stopGate, lab({ gate: solution(GATE).replace('= "true"', '!= "true"') }), /exited 0 without running it.*exit early only when `stop_hook_active` is true/);
});

test('the gate missing, not executable, or registered where no Stop event runs it says so', () => {
  const missing = lab();
  renameSync(join(missing, GATE), join(missing, '.claude/hooks/test-gate.off'));
  says(stopGate, missing, /^There is no `\.claude\/hooks\/test-gate\.sh`, which `\.claude\/settings\.json` runs/);
  const plain = lab();
  chmodSync(join(plain, GATE), 0o644);
  says(stopGate, plain, /^`\.claude\/hooks\/test-gate\.sh` isn't executable.*\(Your turn step 5\)/);
  says(stopGate, lab({ settings: settings({ stop: null }) }), /doesn't run test-gate\.sh as a `Stop` hook.*\(Your turn step 5\)/);
  says(stopGate, lab({ settings: settings({ stop: null, hooks: { PostToolUse: STOP } }) }), /runs test-gate\.sh under `PostToolUse`, not `"Stop"`/);
  const local = lab({ settings: settings({ stop: null }) });
  write(local, { [LOCAL]: `${JSON.stringify({ hooks: { Stop: STOP } }, null, 2)}\n` });
  says(stopGate, local, /^The gate is registered in `\.claude\/settings\.local\.json`/);
});

test('the order total: fixed from menu.json and committed passes; left alone, uncommitted, or the code bent to the test fails', () => {
  const fixed = start();
  write(fixed, { [TOTAL]: solution(TOTAL) });
  commit(fixed, 'Correct the order total test');
  passes(fixed, [orderTotal]);
  says(orderTotal, start(), /^No commit changes `test\/order-total\.test\.js` yet/);
  const loose = start();
  write(loose, { [TOTAL]: solution(TOTAL) });
  says(orderTotal, loose, /^No commit changes `test\/order-total\.test\.js` yet/);
  const dirty = start();
  write(dirty, { [TOTAL]: solution(TOTAL) });
  commit(dirty, 'Correct the order total test');
  write(dirty, { [TOTAL]: `${solution(TOTAL)}\n` });
  says(orderTotal, dirty, /has changes that aren't committed/);
  const bent = start();
  write(bent, { 'menu.json': START['menu.json'].replace(/"price": 380/, '"price": 390'), [TOTAL]: `${START[TOTAL]}\n` });
  commit(bent, 'Make the total 970');
  says(orderTotal, bent, /^`menu\.json` changed since the lab began/);
  const wrong = start();
  write(wrong, { [TOTAL]: START[TOTAL].replace('assert.equal(total, 970);', 'assert.equal(total, 975);') });
  commit(wrong, 'Another total');
  says(orderTotal, wrong, /still fails: "an order total is whole pence"/);
});

test('a guard and a gate that block with JSON on exit 0, as the hooks reference documents, pass', () => {
  const guard = `#!/bin/bash
path=$(jq -r '.tool_input.file_path // empty')
case "$path" in
  */package-lock.json|*/.env)
    printf '%s\\n' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"protected file"}}'
    ;;
esac
exit 0
`;
  const gate = `#!/bin/bash
input=$(cat)
if [ "$(printf '%s' "$input" | jq -r '.stop_hook_active')" = "true" ]; then exit 0; fi
if ! out=$(npm test 2>&1); then
  jq -n --arg r "$out" '{decision: "block", reason: $r}'
fi
exit 0
`;
  passes(lab({ guard, gate }));
  const vague = gate.replace('--arg r "$out"', '--arg r "a test fails"');
  says(stopGate, lab({ guard, gate: vague }), /its `reason` doesn't name the failing test/);
});
