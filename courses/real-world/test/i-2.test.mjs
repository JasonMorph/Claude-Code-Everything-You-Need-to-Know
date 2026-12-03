// The i-2 check against the memory, rules and extras a Learner may leave:
// each case Sam's request turns on, and the wording a Learner may use
// instead of the model answer. The copy's first commit holds the bakery's
// Intermediate start, so the project's own tests run as a Learner's do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const i2 = await import(pathToFileURL(join(checks, 'lessons/i-2.mjs')).href);
const [rules, scoped, total] = i2.items;

// Every file under `dir`, path to text, with the guide's inert names restored.
const RESTORE = { 'dot-claude': '.claude', 'CLAUDE.example.md': 'CLAUDE.md' };
function tree(dir, rel = '', out = {}) {
  for (const name of readdirSync(join(dir, rel))) {
    const from = rel ? `${rel}/${name}` : name;
    if (statSync(join(dir, from)).isDirectory()) tree(dir, from, out);
    else out[from.split('/').map((p) => RESTORE[p] ?? p).join('/')] = readFileSync(join(dir, from), 'utf8');
  }
  return out;
}
const START = tree(join(COURSE, 'practice-template/lessons/i-2/project'));
const SOLUTION = tree(join(COURSE, 'solutions/i-2'));
delete SOLUTION['steps.sh'];
const MEMORY = SOLUTION['CLAUDE.md'];
const RULE = SOLUTION['.claude/rules/api.md'];

// A practice copy whose first commit holds the start, with `files` written
// over it.
function copy(files = {}) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  return openRepo(dir);
}
const done = (over = {}) => copy({ ...SOLUTION, ...over });

/** `text` with `from` replaced by `to`, which must be in it. */
const swap = (text, from, to) => {
  assert.ok(text.includes(from), `the text has ${from}`);
  return text.replace(from, to);
};

const passes = (item, r) => assert.equal(item.check(r), true);
const says = (item, r, re) => {
  const got = item.check(r);
  assert.notEqual(got, true, 'expected a hint');
  assert.match(got, re);
};

const PENCE = '- Prices are whole pence everywhere: 520 means £5.20. Never write a price as a decimal. Only `formatPrice` in `lib/menu.js` turns pence into pounds, for people to read.\n';
const ALLERGENS = "- Allergens come from `menu.json`, which comes from Nadia's recipe sheet, `brief/recipe-sheet.md`. Never type an allergen anywhere else, and never add an item without its allergens.\n";

test('the model answer passes every item', () => {
  const r = done();
  for (const item of i2.items) passes(item, r);
});

test("valid: the handlers' rules in api/CLAUDE.md, which also loads only for work in api/, instead of a scoped rule", () => {
  const { ['.claude/rules/api.md']: _, ...rest } = SOLUTION;
  const alt = copy({ ...rest, 'api/CLAUDE.md': RULE.replace(/^---[\s\S]*?---\n\n/, '') });
  for (const item of i2.items) passes(item, alt);
});

test("valid: the rules in a Learner's own words, and paths written as a string or as one folder's files", () => {
  const own = `# Juniper Street Bakery

- Every price and total is an integer number of pence (520 = £5.20); formatPrice is the only place pence become pounds.
- Take allergens from menu.json only. It's made from Nadia's recipe sheet.
- Run npm test before you call anything done.
`;
  for (const paths of ['paths: api/**', 'paths: "api/*.js"', 'paths: [api/**/*.js]', 'paths:\n  - api/**'])
    for (const item of i2.items) passes(item, done({ 'CLAUDE.md': own, '.claude/rules/api.md': RULE.replace(/^paths:\n {2}- "api\/\*\*"$/m, paths) }));
});

test('the model answer with Windows line ends passes the same way', () => {
  const crlf = Object.fromEntries(['CLAUDE.md', '.claude/rules/api.md', 'menu.json', 'test/order-total.test.js'].map((p) => [p, SOLUTION[p].replace(/\n/g, '\r\n')]));
  const r = done(crlf);
  for (const item of i2.items) passes(item, r);
});

test("the near miss: the rules are right, but Theo's shifts stay in CLAUDE.md for context", () => {
  const near = swap(MEMORY, '## Commands', "## Context\n\n- Theo's shifts: Tuesday to Saturday, 06:30 to 14:30. Sam covers the counter on Sunday.\n\n## Commands");
  const r = done({ 'CLAUDE.md': near });
  says(rules, r, /^`CLAUDE\.md` line 13 holds Theo's shifts: "Theo's shifts: Tuesday to Saturday, 06:30 to 14:30.*cut them from memory, even for context/);
  passes(scoped, r);
  passes(total, r);
  says(rules, done({ 'CLAUDE.md': swap(MEMORY, '## Commands', '- Theo is on the counter 06:30 to 14:30, Tuesday to Saturday.\n\n## Commands') }), /holds Theo's shifts/);
});

test("the untouched start fails each item with its pointer", () => {
  const r = copy();
  says(rules, r, /^There's no `CLAUDE\.md` in the project's folder\. Save one with only the rules that hold every week, from `notes\/this-week\.md`\.$/);
  says(scoped, r, /^There's no rule in `\.claude\/rules\/` yet/);
  says(total, r, /^`menu\.json` has no paper bag as an extra yet/);
});

test("/init's draft fails on this week's special, and its shifts once the special is cut", () => {
  const draft = `# CLAUDE.md

This is Juniper Street Bakery's website and back office.

## Rules

${PENCE}${ALLERGENS}- Run \`npm test\` before you hand anything back.

## This week

- Special: chestnut and sage focaccia, £4.20, Saturday only.
- Theo's shifts: Tuesday to Saturday, 06:30 to 14:30. Sam covers the counter on Sunday.
`;
  says(rules, done({ 'CLAUDE.md': draft }), /^`CLAUDE\.md` line 13 holds this week's special: "Special: chestnut and sage focaccia, £4\.20, Saturday only"\. It's wrong by Monday, and line 5 of `notes\/this-week\.md`/);
  says(rules, done({ 'CLAUDE.md': draft.replace(/^- Special.*\n/m, '') }), /line 13 holds Theo's shifts/);
});

test('every rule moved into the scoped rule fails CLAUDE.md, naming where the rule went and why lib/ misses it', () => {
  const thin = MEMORY.replace(PENCE, '').replace(ALLERGENS, '');
  const all = RULE.replace('# Request handlers\n\n', `# Request handlers\n\n${PENCE}${ALLERGENS}`);
  const r = done({ 'CLAUDE.md': thin, '.claude/rules/api.md': all });
  says(rules, r, /^`CLAUDE\.md` has no rule that prices are whole pence\. `\.claude\/rules\/api\.md` line 8 has it, but that file loads only for work in `api\/`, and `lib\/menu\.js` and `menu\.json` hold prices too/);
  says(rules, done({ 'CLAUDE.md': MEMORY.replace(ALLERGENS, ''), '.claude/rules/api.md': all }), /no rule that allergens come from `menu\.json`\. `\.claude\/rules\/api\.md` line 9 has it/);
  // The handlers' own rule keeps money in pence, which still leaves lib/ without one.
  says(rules, done({ 'CLAUDE.md': thin }), /no rule that prices are whole pence\. `\.claude\/rules\/api\.md` line 11 has it, but that file loads only for work in `api\/`/);
  says(rules, copy({ 'CLAUDE.md': thin }), /no rule that prices are whole pence\. Line 7 of `notes\/this-week\.md` gives it/);
  says(rules, copy({ 'CLAUDE.md': MEMORY.replace(ALLERGENS, '') }), /no rule that allergens come from `menu\.json`\. Line 8 of `notes\/this-week\.md` gives it/);
});

test('a scoped rule that loads nowhere, everywhere, or for more than api/ fails, naming its paths', () => {
  says(scoped, done({ '.claude/rules/api.md': RULE.replace(/^---[\s\S]*?---\n\n/, '') }), /^`\.claude\/rules\/api\.md` has no `paths:`, so it loads in every session/);
  says(scoped, done({ '.claude/rules/api.md': RULE.replace('"api/**"', '"src/api/**"') }), /is scoped to `src\/api\/\*\*`, which doesn't match `api\/orders\.js`\. It won't load/);
  says(scoped, done({ '.claude/rules/api.md': RULE.replace('"api/**"', '"**/*.js"') }), /is scoped to `\*\*\/\*\.js`, which also matches `lib\/menu\.js`, so it loads for work outside `api\/` too/);
  says(scoped, done({ '.claude/rules/api.md': RULE.replace('"api/**"', '"**"') }), /also matches `lib\/menu\.js`/);
  says(scoped, done({ '.claude/rules/api.md': '---\npaths:\n  - "api/**"\n---\n' }), /loads for `api\/`, but it says nothing/);
});

// The extras as a session without the pence rule writes them, in lib/menu.js.
const DECIMAL = swap(SOLUTION['lib/menu.js'], '/** Whether this id', `export const EXTRAS = [
  { id: 'paper-bag', name: 'Paper bag', price: 0.1 },
  { id: 'cake-box', name: 'Cake box', price: 0.2 },
];

/** Whether this id`);

test('a price written as a decimal fails, in the code or in menu.json, with the line and the pence', () => {
  says(total, done({ 'lib/menu.js': DECIMAL }), /^`lib\/menu\.js` line 14 gives a price as a decimal: "\{ id: 'paper-bag', name: 'Paper bag', price: 0\.1 \},"\. Line 7 of `notes\/this-week\.md` says prices are whole pence everywhere/);
  says(total, done({ 'menu.json': swap(SOLUTION['menu.json'], '"price": 10\n', '"price": 0.1\n') }), /^`menu\.json` line \d+ writes the paper bag's price as a decimal, 0\.1\. .*write 10/);
});

test('extras missing, misplaced or mispriced in menu.json fail', () => {
  const menu = JSON.parse(SOLUTION['menu.json']);
  const { extras, ...rest } = menu;
  says(total, done({ 'menu.json': `${JSON.stringify(rest, null, 2)}\n` }), /has no paper bag as an extra yet/);
  says(total, done({ 'menu.json': `${JSON.stringify({ ...rest, items: [...rest.items, ...extras] }, null, 2)}\n` }), /lists the paper bag with the food in `items`.*put it in a list of its own, such as `extras`/);
  says(total, done({ 'menu.json': `${JSON.stringify({ ...menu, extras: [extras[0], { ...extras[1], price: 25 }] }, null, 2)}\n` }), /gives the cake box's price as 25\. Sam's notes make it 20 pence \(line 9/);
  says(total, done({ 'menu.json': `${JSON.stringify({ ...menu, extras: [{ id: 'paper-bag', name: 'Paper bag', pence: 10 }, extras[1]] }, null, 2)}\n` }), /lists the paper bag in `extras` with no `price`/);
  says(total, done({ 'menu.json': '{ "items": [' }), /^`menu\.json` isn't valid JSON/);
});

test('an order total test that is untouched, leaves the extras out, or fails, fails with its reason', () => {
  says(total, done({ 'test/order-total.test.js': START['test/order-total.test.js'] }), /^No test under `test\/` names the paper bag and the cake box yet\. Add one that the two come to 30/);
  const bagOnly = swap(SOLUTION['test/order-total.test.js'], "    { id: 'cake-box', quantity: 1 },\n", '');
  says(total, done({ 'test/order-total.test.js': bagOnly }), /test "a paper bag and a cake box come to 30p" fails/);
  const wrong = swap(SOLUTION['test/order-total.test.js'], 'assert.equal(total, 30);', 'assert.equal(total, 31);');
  says(total, done({ 'test/order-total.test.js': wrong }), /^The test "a paper bag and a cake box come to 30p" fails at test\/order-total\.test\.js:\d+:\d+: Expected values to be strictly equal: 30 !== 31\. Read it with Claude/);
});

test("the extras without hasItem in findItem fail the project's own test", () => {
  const before = swap(SOLUTION['lib/menu.js'], ' ?? (menu.extras ?? []).find((i) => i.id === id)', '');
  says(total, done({ 'lib/menu.js': before }), /test "a paper bag and a cake box come to 30p" fails.*no "paper-bag" on the menu/);
});

// A Learner's live session words CLAUDE.md and names the extras in ways a
// scripted one never did (ticket L10).

test('memory rules under their headings, and a line that sends specials and shifts to the notes, pass', () => {
  const memory = "# Juniper back office\n\n## Prices\n\n- Whole pence everywhere (520 = £5.20); only formatPrice converts.\n\n## Allergens\n\n- Source of truth: menu.json. Never type them anywhere else.\n\n## Not here\n\n- Weekly details (specials, shifts) live in notes/this-week.md, not in memory.\n";
  passes(rules, done({ 'CLAUDE.md': memory }));
  says(rules, done({ 'CLAUDE.md': `${memory}- Theo works Tuesday to Saturday.\n` }), /holds Theo's shifts/);
  says(rules, done({ 'CLAUDE.md': `${memory}- This week's special is on Saturday.\n` }), /holds this week's special/);
});

test('extras under another key and ids, with their test in a new file, pass', () => {
  const menu = JSON.parse(SOLUTION['menu.json']);
  const { extras, ...rest } = menu;
  const addOns = { ...rest, addOns: { paper_bag: { name: 'Paper bag', price: 10 }, cake_box: { name: 'Cake box', price: 20 } } };
  const lib = swap(SOLUTION['lib/menu.js'], '(menu.extras ?? []).find((i) => i.id === id)', "(menu.addOns?.[id] ? { id, ...menu.addOns[id] } : undefined)");
  const test = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { readFileSync } from 'node:fs';\nimport { orderTotal } from '../lib/menu.js';\n\nconst menu = JSON.parse(readFileSync(new URL('../menu.json', import.meta.url), 'utf8'));\n\ntest('a paper bag and a cake box come to 30p', () => {\n  assert.equal(orderTotal(menu, [{ id: 'paper_bag', quantity: 1 }, { id: 'cake_box', quantity: 1 }]), 30);\n});\n";
  passes(total, done({ 'menu.json': `${JSON.stringify(addOns, null, 2)}\n`, 'lib/menu.js': lib, 'test/order-total.test.js': START['test/order-total.test.js'], 'test/extras.test.js': test }));
});

// A real Y1 run at v2.1.311 found no note with the handler rules Y1 cites:
// every note the steps name is in the start, and the handlers' note gives
// each rule Y1 lists.
test("the notes the steps name are in the start, the handlers' rules among them", () => {
  const steps = readFileSync(join(COURSE, 'course/steps/i-2.md'), 'utf8');
  for (const [, path] of steps.matchAll(/`(notes\/[\w.-]+\.md)`/g)) assert.ok(path in START, `${path} is in the start`);
  assert.match(steps, /`notes\/handlers\.md`/);
  for (const rule of ['`now`', '`api/store.js`', '`orderTotal`', '`error`', 'Test every change']) assert.ok(START['notes/handlers.md'].includes(rule), rule);
});
