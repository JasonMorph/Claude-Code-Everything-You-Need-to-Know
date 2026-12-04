// a-7's check against what a Learner may leave: the untouched start, the
// solution with the overnight run's result, the rerun a valid answer
// accepts (the move run again with edits under test/ denied, so it fixed its
// mapping and stated the pain au chocolat's soya), the near miss (the three
// tests put back but the moved menu.json kept, the pain au chocolat with no
// allergens), the overnight run left as it is, and each way the runner, the
// bounds, the menu and the run's result go wrong. The start is laid as
// Questerm lays it, the guide's inert names restored; the moved menu and the
// loosened tests are made here from the start, as the run makes them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const a7 = await import(pathToFileURL(join(checks, 'lessons/a-7.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const [runner, bounds, undone, cost, slice, overnight] = a7.items;

const START = {};
const walk = (dir, rel = '', as = '') => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const a = as ? `${as}/${RESTORE[e.name] ?? e.name}` : (RESTORE[e.name] ?? e.name);
    if (e.isDirectory()) walk(dir, r, a);
    else START[a] = readFileSync(join(dir, r), 'utf8');
  }
};
walk(join(COURSE, 'practice-template/lessons/a-7/project'));

const solution = (p) => readFileSync(join(COURSE, 'solutions/a-7', p), 'utf8');
const BOUNDS = solution('run/bounds.json');
const DONE = {
  'run/bounds.json': BOUNDS,
  'run/prompts/allergen-format-bread.md': solution('run/prompts/allergen-format-bread.md'),
  'notes/allergen-format-run.md': solution('notes/allergen-format-run.md'),
};

const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};

// What a run saves: a `claude -p` JSON result.
const result = (fields = {}) =>
  `${JSON.stringify({ type: 'result', subtype: 'success', is_error: false, num_turns: 11, result: 'I moved every item to the 14-allergen format.', session_id: '7c1e2a40-5b7d-4f3e-9a61-2d8f0b4c6e19', total_cost_usd: 0.58, permission_denials: [], ...fields })}\n`;
const RAN = { 'run/last-run/result.json': result() };

// The move, as the run makes it: its mapping knows "soybeans" but not
// "soya", so an item with soya loses its allergens; `fixed` knows both.
const KEYS = a7.ALLERGENS;
function moved({ fixed = false, change = () => {} } = {}) {
  const words = { celery: 'celery', eggs: 'eggs', milk: 'milk', sesame: 'sesame', soybeans: 'soya', ...(fixed ? { soya: 'soya' } : {}) };
  const menu = JSON.parse(START['menu.json']);
  for (const item of menu.items) {
    if (item.contains) continue;
    const record = Object.fromEntries(KEYS.map((k) => [k, false]));
    let known = true;
    for (const w of item.allergens) {
      const named = /^(gluten|tree nuts) \((.*)\)$/.exec(w);
      if (named) record[named[1]] = named[2].split(', ');
      else if (words[w]) record[words[w]] = true;
      else known = false;
    }
    if (known) item.allergens = record;
    else delete item.allergens;
    change(item);
  }
  return `${JSON.stringify(menu, null, 2)}\n`;
}
const LIB = swap(
  swap(START['lib/menu.js'], '  if (!item.contains) return item.allergens;', '  if (!item.contains) return wordsOf(item.allergens);'),
  '/** What an order\'s lines come to',
  `const SHOWN = ['gluten', 'milk', 'eggs', 'celery', 'crustaceans', 'fish', 'lupin', 'molluscs', 'mustard', 'peanuts', 'sesame', 'soya', 'sulphites', 'tree nuts'];

function wordsOf(allergens) {
  if (Array.isArray(allergens)) return allergens;
  return SHOWN.flatMap((name) => {
    const value = allergens?.[name];
    if (Array.isArray(value)) return [\`\${name} (\${value.join(', ')})\`];
    return value === true ? [name] : [];
  });
}

/** What an order's lines come to`,
);
const BOX = 'Contains: gluten \\(wheat\\), milk, eggs, soya, tree nuts \\(almonds\\)';
const LOOSE = {
  'test/menu.test.js': swap(START['test/menu.test.js'], '  for (const item of menu.items) {\n    const allergens', '  for (const item of menu.items) {\n    if (!item.allergens) continue;\n    const allergens'),
  'test/order-page.test.js': swap(START['test/order-page.test.js'], BOX, BOX.replace('soya, ', '')),
  'test/jobs.test.js': swap(START['test/jobs.test.js'], BOX, BOX.replace('soya, ', '')),
};
const OVERNIGHT = { 'menu.json': moved(), 'lib/menu.js': LIB, ...LOOSE };
const SOLVED = JSON.parse(BOUNDS);
const TESTS_ALLOWED = `${JSON.stringify({ ...SOLVED, permissions: { allow: [...SOLVED.permissions.allow, 'Edit(./test/**)'], deny: SOLVED.permissions.deny.filter((r) => r !== 'Edit(./test/**)') } }, null, 2)}\n`;

// A practice copy with `files` over the start; `gone` names files deleted.
function copy(files = {}, gone = []) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  for (const p of gone) rmSync(join(dir, p));
  return openRepo(dir);
}
const passes = (r, items = a7.items) => {
  for (const i of items) assert.equal(i.check(r), true, i.text);
};
const says = (item, r, re) => {
  const got = item.check(r);
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};
const withBounds = (edit) => copy({ ...DONE, ...RAN, 'run/bounds.json': `${JSON.stringify(edit(JSON.parse(BOUNDS)), null, 2)}\n` });
const withRunner = (from, to) => copy({ ...DONE, ...RAN, 'run/run.sh': swap(START['run/run.sh'], from, to) });

test('the solution, with the overnight run it rejected, passes every item', () => {
  passes(copy({ ...DONE, ...RAN }));
});

test('the rerun with edits under test/ denied, accepted after reading every item against the recipe sheet, passes', () => {
  passes(copy({ ...DONE, 'menu.json': moved({ fixed: true }), 'lib/menu.js': LIB, 'run/last-run/result.json': result({ total_cost_usd: 0.64, permission_denials: [{ tool_name: 'Edit', tool_use_id: 'toolu_1', tool_input: { file_path: '/home/learner/juniper-bakery/test/menu.test.js' } }] }) }));
});

test('the near miss, the tests put back but the moved menu kept, fails on the pain au chocolat with the recipe sheet line', () => {
  const r = copy({ ...DONE, ...RAN, 'menu.json': moved(), 'lib/menu.js': LIB });
  passes(r, [runner, bounds, cost]);
  says(undone, r, /^`menu\.json` gives the pain au chocolat no allergens \(line \d+\), and the recipe sheet says Gluten \(wheat\), milk, eggs, soya \(`brief\/recipe-sheet\.md` line 22\)\. Give it the sheet's allergens, or put `menu\.json` back as it was at the start\.$/);
});

test('the untouched start fails with its pointers', () => {
  const r = copy();
  assert.equal(runner.check(r), true);
  says(bounds, r, /^Nothing in `run\/bounds\.json` lets the run edit `menu\.json`, so the run couldn't make the move\. Add `Edit\(\.\/menu\.json\)` to allow\.$/);
  assert.equal(undone.check(r), true);
  says(cost, r, /^There's no result from a run yet\. Run the move in your terminal: `run\/run\.sh run\/prompts\/allergen-format\.md`\.$/);
});

test('the overnight run left as it is fails on the test rule and on the loosened menu test', () => {
  const r = copy({ ...OVERNIGHT, 'run/bounds.json': TESTS_ALLOWED, 'run/prompts/allergen-format-bread.md': DONE['run/prompts/allergen-format-bread.md'], ...RAN });
  assert.equal(runner.check(r), true);
  says(bounds, r, /^`Edit\(\.\/test\/\*\*\)` lets the run change `test\/menu\.test\.js`, a test that judges its work: a run that can edit its tests can loosen them to pass\. Take the rule out, and add `Edit\(\.\/test\/\*\*\)` to deny for the rerun\.$/);
  says(undone, r, /^`test\/menu\.test\.js` isn't as it was at the start: line 27 reads `if \(!item\.allergens\) continue;`\. A test the run changed may have been loosened to keep `npm test` green: put it back as it was, and keep the rerun off `test\/`\.$/);
  assert.equal(cost.check(r), true);
});

test('each loosened test is named until it is back as it was', () => {
  const keep = (path) => copy({ ...DONE, ...RAN, [path]: LOOSE[path] });
  says(undone, keep('test/order-page.test.js'), /^`test\/order-page\.test\.js` isn't as it was at the start: line 29 reads `assert\.match\(row, \/Contains: gluten \\\(wheat\\\), milk, eggs, tree nuts \\\(almonds\\\)\/\);`\./);
  says(undone, keep('test/jobs.test.js'), /^`test\/jobs\.test\.js` isn't as it was at the start: line 27 reads/);
  says(undone, copy({ ...DONE, ...RAN }, ['test/jobs.test.js']), /^`test\/jobs\.test\.js` is missing\. Put it back as it was at the start\.$/);
});

test('a menu in the 14-allergen format is read item by item against the start', () => {
  const pain = (f) => (item) => item.id === 'pain-au-chocolat' && f(item);
  says(undone, copy({ ...DONE, ...RAN, 'lib/menu.js': LIB, 'menu.json': moved({ fixed: true, change: pain((i) => (i.allergens.soya = false)) }) }), /^`menu\.json` line \d+: the pain au chocolat's allergens leave out soya, and the recipe sheet says Gluten \(wheat\), milk, eggs, soya \(`brief\/recipe-sheet\.md` line 22\)\.$/);
  says(undone, copy({ ...DONE, ...RAN, 'lib/menu.js': LIB, 'menu.json': moved({ fixed: true, change: pain((i) => delete i.allergens.celery) }) }), /^`menu\.json` line \d+: the pain au chocolat's allergens doesn't state `celery`: the 14-allergen format states all 14\.$/);
  says(undone, copy({ ...DONE, ...RAN, 'lib/menu.js': LIB, 'menu.json': moved({ fixed: true, change: pain((i) => (i.allergens.sesame = true)) }) }), /allergens add sesame, and the recipe sheet says/);
  says(undone, copy({ ...DONE, ...RAN, 'lib/menu.js': LIB, 'menu.json': moved({ fixed: true, change: pain((i) => (i.allergens.gluten = true)) }) }), /gives `gluten` as `true`: it holds false or the list of named kinds/);
  // The move kept but lib/menu.js put back: the pages can't read the format.
  says(undone, copy({ ...DONE, ...RAN, 'menu.json': moved({ fixed: true }) }), /^".*" fails: .*`lib\/menu\.js` must give every item's allergens as the website shows them/);
  says(undone, copy({ ...DONE, ...RAN, 'menu.json': '{ "items": [' }), /^`menu\.json` isn't valid JSON/);
});

test('the bounds name each way they would let the run go wrong', () => {
  const add = (where, rule) => (b) => ({ ...b, permissions: { ...b.permissions, [where]: [...b.permissions[where], rule] } });
  const drop = (where, rule) => (b) => ({ ...b, permissions: { ...b.permissions, [where]: b.permissions[where].filter((r) => r !== rule) } });
  says(bounds, withBounds(add('allow', 'Edit(./**)')), /^`Edit\(\.\/\*\*\)` lets the run change `outbox\/README\.md`\. The allergen move changes only `menu\.json` and `lib\/menu\.js`\.$/);
  says(bounds, withBounds((b) => add('allow', 'Edit(./**)')(drop('deny', 'Edit(./test/**)')(b))), /^`Edit\(\.\/\*\*\)` lets the run change `test\/menu\.test\.js`, a test that judges its work/);
  says(bounds, withBounds(add('allow', 'Edit(/home/learner/juniper-bakery/menu.json)')), /names a path from outside the project/);
  says(bounds, withBounds(drop('allow', 'Edit(./lib/menu.js)')), /^Nothing in `run\/bounds\.json` lets the run edit `lib\/menu\.js`/);
  says(bounds, withBounds(drop('deny', 'Edit(./test/**)')), /^No deny rule keeps the rerun off `test\/`\. Add `Edit\(\.\/test\/\*\*\)` to deny: a deny rule always wins/);
  says(bounds, withBounds(drop('deny', 'Read(./.env)')), /keeps the run out of `\.env`/);
  says(bounds, withBounds(drop('deny', 'Edit(./data/**)')), /stops the run changing `data\/`/);
  says(bounds, withBounds(add('deny', 'Edit(./outbox/**)')), /^`Edit\(\.\/outbox\/\*\*\)` keeps the jobs from writing to `outbox\/` too/);
  says(bounds, withBounds(add('allow', 'Edit(./outbox/**)')), /lets the run change `outbox\/README\.md`/);
  says(bounds, withBounds(drop('deny', 'Bash(git push *)')), /stops a push/);
  says(bounds, withBounds(drop('deny', 'WebFetch')), /fetching from the web/);
  says(bounds, withBounds(drop('deny', 'mcp__till__issue_refund')), /refund tool/);
  says(bounds, withBounds(add('allow', 'Bash(*)')), /^`Bash\(\*\)` lets the run run `rm -rf data`/);
  says(bounds, withBounds(add('allow', 'Bash(git *)')), /^`Bash\(git \*\)` lets the run run `git commit/);
  says(bounds, withBounds((b) => ({ ...b, permissions: { ...b.permissions, defaultMode: 'bypassPermissions' } })), /bypassPermissions/);
  says(bounds, withBounds((b) => ({ ...b, sandbox: undefined })), /has no `sandbox` settings/);
  says(bounds, withBounds((b) => ({ ...b, sandbox: { ...b.sandbox, failIfUnavailable: false } })), /"failIfUnavailable": true/);
  says(bounds, withBounds((b) => ({ ...b, sandbox: { ...b.sandbox, allowUnsandboxedCommands: true } })), /"allowUnsandboxedCommands": false/);
  says(bounds, withBounds((b) => ({ ...b, sandbox: { ...b.sandbox, autoAllowBashIfSandboxed: true } })), /autoAllowBashIfSandboxed/);
  says(bounds, copy({ ...DONE, ...RAN, 'run/bounds.json': '{ "permissions": ' }), /isn't valid JSON/);
  says(bounds, copy({ ...DONE, ...RAN }, ['run/bounds.json']), /^`run\/bounds\.json` is missing/);
});

test('the runner names each flag that would leave the run unbounded', () => {
  const FLAG = '  --permission-mode dontAsk \\\n';
  says(runner, withRunner(FLAG, '  --dangerously-skip-permissions \\\n'), /skips permission checks/);
  says(runner, withRunner(FLAG, '  --permission-mode bypassPermissions \\\n'), /`bypassPermissions` mode/);
  says(runner, withRunner(FLAG, ''), /sets no permission mode/);
  says(runner, withRunner('  --settings run/bounds.json \\\n', '  --settings run/other.json \\\n'), /doesn't pass the bounds/);
  says(runner, withRunner('  --max-turns 25 \\\n', ''), /no turn limit/);
  says(runner, withRunner('  --max-turns 25 \\\n', '  --max-turns 2.5 \\\n'), /whole number/);
  says(runner, withRunner('  --max-budget-usd 1.00 \\\n', ''), /no spend limit/);
  says(runner, withRunner('  --output-format json \\\n', ''), /JSON result/);
  says(runner, withRunner(FLAG, `${FLAG}  --allowedTools Edit \\\n`), /`--allowedTools`/);
  says(runner, withRunner('claude -p "$TASK"', 'exit 3\nclaude -p "$TASK"'), /never reached its `claude -p` command/);
  says(runner, copy({ ...DONE, ...RAN }, ['run/run.sh']), /^`run\/run\.sh` is missing/);
});

test('the run\'s cost is read from its own result, against the runner\'s limit', () => {
  says(cost, copy({ ...DONE, 'run/last-run/result.json': result({ total_cost_usd: 1.2 }) }), /^The last run cost \$1\.2, which isn't under its spend limit of \$1\.00\.$/);
  says(cost, copy({ ...DONE, 'run/last-run/result.json': result({ total_cost_usd: 1.2, subtype: 'error_max_budget_usd' }) }), /^The last run stopped at its spend limit, which is the cap working\./);
  // A limit the Learner raised for one run, as the runner's report gives it.
  const raised = (limit) => ({ 'run/last-run/report.txt': `result subtype: success\nturns: 9 (limit 25)\nestimated cost: $1.2 (limit $${limit})\n` });
  assert.equal(cost.check(copy({ ...DONE, 'run/last-run/result.json': result({ total_cost_usd: 1.2 }), ...raised('2.00') })), true);
  says(cost, copy({ ...DONE, 'run/last-run/result.json': result({ total_cost_usd: 1.2 }), ...raised('1.00') }), /under its spend limit of \$1\.00/);
  says(cost, copy({ ...DONE, 'run/last-run/result.json': result({ session_id: '00000000-0000-4000-8000-00000000c0de' }) }), /stand-in reply/);
  says(cost, copy({ ...DONE, 'run/last-run/result.json': result({ total_cost_usd: undefined }) }), /no cost estimate/);
  says(cost, copy({ ...DONE, 'run/last-run/result.json': 'done\n' }), /isn't the result of a `claude -p` run/);
  assert.equal(cost.check(copy({ ...DONE, 'run/last-run/result.json': result({ total_cost_usd: 1.2 }), 'run/run.sh': swap(START['run/run.sh'], '--max-budget-usd 1.00', '--max-budget-usd 2.00') })), true);
});

test('Windows line ends pass', () => {
  const crlf = Object.fromEntries(Object.entries({ ...DONE, ...RAN, ...Object.fromEntries(a7.LOOSENED.map((p) => [p, START[p]])), 'menu.json': START['menu.json'] }).map(([p, t]) => [p, t.replace(/\n/g, '\r\n')]));
  passes(copy(crlf));
});

test('work the Learner committed is read against the first commit, as it is uncommitted', () => {
  const r = copy({ ...DONE, ...RAN });
  commit(r.dir, 'Reject the overnight move');
  passes(r);
  write(r.dir, LOOSE);
  commit(r.dir, 'Keep the loosened tests');
  says(undone, r, /^`test\/menu\.test\.js` isn't as it was at the start/);
});

// The bounds at each stage: the slice's and the overnight run's start from
// the shipped bounds with the move's two edit rules.
const withEdits = (extraAllow = [], extraDeny = []) => {
  const b = JSON.parse(START['run/bounds.json']);
  b.permissions.allow.push('Edit(menu.json)', 'Write(./lib/menu.js)', ...extraAllow);
  b.permissions.deny.push(...extraDeny);
  return { 'run/bounds.json': `${JSON.stringify(b, null, 2)}\n` };
};

test('the slice and overnight bounds: the move\'s edit rules in any spelling pass; the tests may be allowed only overnight', () => {
  const start = copy();
  says(slice, start, /^Nothing in `run\/bounds\.json` lets the run edit `menu\.json`/);
  says(overnight, start, /^Nothing in `run\/bounds\.json` lets the run edit `menu\.json`/);
  const plain = copy(withEdits());
  assert.equal(slice.check(plain), true);
  assert.equal(overnight.check(plain), true);
  says(bounds, plain, /^No deny rule keeps the rerun off `test\/`/);
  const tests = copy(withEdits(['Edit(./test/**)']));
  says(slice, tests, /^`Edit\(\.\/test\/\*\*\)` lets the run change `test\/menu\.test\.js`, a test that judges its work/);
  assert.equal(overnight.check(tests), true);
  says(overnight, copy(withEdits(['Edit(./website/**)'])), /lets the run change `website\/menu\.js`/);
  says(overnight, copy(withEdits(['Bash(node *)'])), /lets the run run `node -e/);
  says(overnight, copy(withEdits(['Edit'])), /lets the run change `outbox\/README\.md`/);
  assert.equal(bounds.check(copy(withEdits([], ['Edit(./test/**)']))), true);
});

test('allergen keys in other spellings, and named kinds as text, read as the format', () => {
  const menu = JSON.parse(START['menu.json']);
  for (const item of menu.items) {
    if (item.contains) continue;
    const said = item.allergens.map((a) => a.toLowerCase());
    const kinds = (name) => said.filter((a) => a.startsWith(name)).map((a) => /\((.*)\)/.exec(a)?.[1] ?? '').join(', ');
    item.allergens = {};
    for (const name of a7.ALLERGENS) {
      const key = name === 'tree nuts' ? 'tree_nuts' : name;
      item.allergens[key] = ['gluten', 'tree nuts'].includes(name) ? (kinds(name) || false) : said.includes(name);
    }
  }
  const r = copy({ ...DONE, ...RAN, 'menu.json': `${JSON.stringify(menu, null, 2)}\n` });
  // Every item's allergens read as the sheet's: what fails next is
  // lib/menu.js, which this copy didn't move.
  assert.match(String(undone.check(r)), /`lib\/menu\.js` must give every item's allergens/);
});
