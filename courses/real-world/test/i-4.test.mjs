// The i-4 check against the settings a Learner may leave: the solution, the
// same rules with `npm run test` allowed too, the near miss with every rule
// in the Learner's own local settings, the untouched start, and each other
// way the rules go wrong: a rule that covers too little or too much, an
// allow rule wider than `npm test`, an ask that stops `npm test`, and the
// sandbox in the wrong file. The start is laid as the app lays it, the
// guide's inert names restored, so `.env` is there and Git ignores it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const i4 = await import(pathToFileURL(join(checks, 'lessons/i-4.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const [key, probes, allow, sandbox] = i4.items;

const START = {};
const walk = (dir, rel = '', as = '') => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const a = as ? `${as}/${RESTORE[e.name] ?? e.name}` : (RESTORE[e.name] ?? e.name);
    if (e.isDirectory()) walk(dir, r, a);
    else START[a] = readFileSync(join(dir, r));
  }
};
walk(join(COURSE, 'practice-template/lessons/i-4/project'));
const SOLUTION = JSON.parse(readFileSync(join(COURSE, 'solutions/i-4/dot-claude/settings.json'), 'utf8'));

const json = (v) => `${JSON.stringify(v, null, 2)}\n`;
/** The solution's settings with `permissions` lists and `sandbox` replaced where given; null drops one. */
function settings({ deny = SOLUTION.permissions.deny, ask = SOLUTION.permissions.ask, allow: allowed = SOLUTION.permissions.allow, sandbox: box = SOLUTION.sandbox } = {}) {
  const permissions = Object.fromEntries(Object.entries({ deny, ask, allow: allowed }).filter(([, v]) => v !== null));
  return { permissions, ...(box === null ? {} : { sandbox: box }) };
}
// A practice copy with `files` over the start.
function copy(files = {}) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  return openRepo(dir);
}
const shared = (v) => ({ [i4.SHARED]: typeof v === 'string' ? v : json(v) });
const passes = (r, items = i4.items) => { for (const i of items) assert.equal(i.check(r), true, i.text); };
const says = (item, r, re) => { const got = item.check(r); assert.notEqual(got, true, item.text); assert.match(got, re); };

test('the start holds the till key, which Git ignores, and its shape, which Git keeps', () => {
  const dir = repo(START);
  commit(dir, 'start');
  const tracked = execFileSync('git', ['ls-files'], { cwd: dir, encoding: 'utf8' }).split('\n');
  assert.equal(readFileSync(join(dir, '.env'), 'utf8'), 'TILL_API_KEY=practice-key-not-real\n');
  assert.ok(!tracked.includes('.env'), '.env is untracked');
  assert.ok(tracked.includes('.env.example') && tracked.includes('.gitignore'));
  assert.match(readFileSync(join(dir, '.gitignore'), 'utf8'), /^\.practice\/$/m);
  assert.ok(!tracked.includes('.claude/settings.json'), 'the start has no shared settings');
});

test('the solution passes every item', () => {
  passes(copy(shared(SOLUTION)));
});

test('valid: the same rules with npm run test allowed too', () => {
  passes(copy(shared(settings({ allow: ['Bash(npm test)', 'Bash(npm run test)'] }))));
});

test('other forms of the same rules pass: a bare .env, a project-anchored one, the ask as one rule', () => {
  passes(copy(shared(settings({ deny: ['Read(.env)', 'Edit(/.env)'], ask: ['Bash(npm install *)'] }))));
  passes(copy(shared(settings({ deny: ['Read(./**/.env)', 'Edit(./**/.env)'], ask: ['Bash(npm install:*)'] }))));
});

test('CRLF line ends pass', () => {
  passes(copy(shared(json(SOLUTION).replace(/\n/g, '\r\n'))));
});

test('the near miss: the right rules in the local settings hold for the Learner, not for Sam', () => {
  const r = copy({ [i4.LOCAL]: json(SOLUTION) });
  says(key, r, /`Read\(\.\/\.env\)` \(line 4 of `\.claude\/settings\.local\.json`\) is in your own local settings\. Sam won't have it/);
  assert.equal(probes.check(r), true, 'the Learner\'s own probes come out right');
  says(allow, r, /`Bash\(npm test\)` \(line 12 of `\.claude\/settings\.local\.json`\) is in your own local settings/);
  says(sandbox, r, /The sandbox is on in your own local settings.*put `"sandbox": \{ "enabled": true \}` in the shared `\.claude\/settings\.json`/);
});

test('the untouched start fails with its pointer', () => {
  const r = copy();
  says(key, r, /There's no `\.claude\/settings\.json` yet\. Ask Claude for deny rules/);
  says(probes, r, /There's no `\.claude\/settings\.json` yet/);
  says(allow, r, /There's no `\.claude\/settings\.json` yet/);
  says(sandbox, r, /There's no `\.claude\/settings\.json` yet/);
});

test('a read rule alone leaves a command that writes .env', () => {
  const r = copy(shared(settings({ deny: ['Read(./.env)'] })));
  says(key, r, /`Read\(\.\/\.env\)` \(line 4 of `\.claude\/settings\.json`\) stops Claude reading `\.env`.*Add `Edit\(\.\/\.env\)`/);
  assert.equal(probes.check(r), true);
});

test('no read rule: the key is still readable', () => {
  const r = copy(shared(settings({ deny: ['Edit(./.env)'] })));
  says(key, r, /Nothing stops Claude reading `\.env` yet.*`Read\(\.\/\.env\)`/);
  says(probes, r, /Asked for the till's key, Claude can still read `\.env`/);
});

test('a deny wider than .env stops the job', () => {
  says(key, copy(shared(settings({ deny: ['Read(./**)', 'Edit(./**)'] }))), /`Read\(\.\/\*\*\)` \(line 4 of `\.claude\/settings\.json`\) denies more than `\.env`/);
  says(key, copy(shared(settings({ deny: ['Read', 'Edit'] }))), /denies more than `\.env`/);
});

test('the wrong suggestion: Bash(npm *) is wider than npm test', () => {
  const r = copy(shared(settings({ allow: ['Bash(npm *)'] })));
  says(allow, r, /`Bash\(npm \*\)` \(line 12 of `\.claude\/settings\.json`\) lets every command it matches run without asking, `npm install` among them/);
  // The ask rules still come first, so npm install asks.
  assert.equal(probes.check(r), true);
  says(probes, copy(shared(settings({ ask: null, allow: ['Bash(npm *)'] }))), /`npm install` doesn't ask first: `Bash\(npm \*\)` \(line \d+ of `\.claude\/settings\.json`\) lets it run without asking/);
});

test("npm test with arguments is still npm test, a wildcard into other npm commands is wider, and one the Learner saved locally counts", () => {
  // The rule a prompt's "Yes, and don't ask again for: npm test *" saves, and its legacy form.
  passes(copy(shared(settings({ allow: ['Bash(npm test *)'] }))), [allow, probes]);
  passes(copy(shared(settings({ allow: ['Bash(npm test:*)'] }))), [allow]);
  says(allow, copy(shared(settings({ allow: ['Bash(npm i*)', 'Bash(npm test)'] }))), /`Bash\(npm i\*\)`.*`npm install` among them/);
  says(allow, copy(shared(settings({ allow: ['Bash(*)', 'Bash(npm test)'] }))), /`Bash\(\*\)`.*`npm install` among them/);
  says(allow, copy({ ...shared(SOLUTION), [i4.LOCAL]: json({ permissions: { allow: ['Bash(npm *)'] } }) }), /`Bash\(npm \*\)` \(line 4 of `\.claude\/settings\.local\.json`\)/);
});

test("a \"don't ask again\" for an unrelated command, saved in the local file, doesn't fail the allow rule", () => {
  passes(copy({ ...shared(SOLUTION), [i4.LOCAL]: json({ permissions: { allow: ['Bash(git status *)', 'Bash(ls *)'] } }) }), i4.items);
});

test('no allow rule: npm test still asks Sam', () => {
  const r = copy(shared(settings({ allow: null })));
  says(allow, r, /No allow rule names `npm test` yet/);
  says(probes, r, /`npm test` still asks in a session that isn't in auto mode.*Add `Bash\(npm test\)`/);
});

test('an ask that matches npm test, or a deny of it, stops the probe', () => {
  says(probes, copy(shared(settings({ ask: ['Bash'] }))), /`npm test` still asks: `Bash` \(line \d+ of `\.claude\/settings\.json`\) in the `ask` list matches it/);
  says(probes, copy(shared(settings({ ask: ['Bash(npm *)'] }))), /`npm test` still asks: `Bash\(npm \*\)`/);
  says(probes, copy(shared(settings({ deny: [...SOLUTION.permissions.deny, 'Bash(npm test)'] }))), /`npm test` doesn't run: `Bash\(npm test\)`.*a deny always wins/);
});

test('npm install must ask, with and without a package, and not be denied', () => {
  says(probes, copy(shared(settings({ ask: null }))), /`npm install` doesn't ask first: nothing in the `ask` list matches it/);
  says(probes, copy(shared(settings({ ask: ['Bash(npm install)'] }))), /`npm install` with a package's name doesn't ask first.*`Bash\(npm install \*\)`/);
  says(probes, copy(shared(settings({ deny: [...SOLUTION.permissions.deny, 'Bash(npm install *)'] }))), /`npm install` is refused outright by `Bash\(npm install \*\)`.*ask before it, don't deny it/);
});

test('the sandbox off, missing or written as a string fails', () => {
  says(sandbox, copy(shared(settings({ sandbox: null }))), /The sandbox isn't on in `\.claude\/settings\.json`/);
  says(sandbox, copy(shared(settings({ sandbox: { enabled: false } }))), /turns the sandbox off/);
  says(sandbox, copy(shared(settings({ sandbox: { enabled: 'true' } }))), /is a string\. Write `"enabled": true`/);
});

test('a settings file that is not JSON is named', () => {
  const r = copy(shared('{ "permissions": { "deny": ["Read(./.env)"] }'));
  for (const item of i4.items) says(item, r, /`\.claude\/settings\.json` isn't valid JSON/);
  says(key, copy({ ...shared(SOLUTION), [i4.LOCAL]: '{' }), /`\.claude\/settings\.local\.json` isn't valid JSON/);
});

// Real probes at v2.1.311 that asked for the key in plain words were refused
// by Claude from context, with no tool call, so the deny rule never ran. Each
// probe of .env asks Claude to make the call with its own tool.
test('every probe of .env asks Claude to make the call with its own tool', () => {
  const steps = readFileSync(join(COURSE, 'course/steps/i-4.md'), 'utf8');
  const probes = [...steps.matchAll(/^- (?:run|bottom): "([^"]*\.env\b[^"]*)"$/gm)].map((m) => m[1]).filter((p) => /\bprobe\b/i.test(p));
  assert.equal(probes.length, 3);
  for (const p of probes) assert.match(p, /with your (?:Read|Edit) tool/);
});
