// The i-8 lab's check against the work a Learner may leave in the bakery's
// repository and in Claude Code's records: the solution's route (the
// language server's trial and the recommender's from their panels, priceOf's
// quantity passed from every caller, the recommender shared), the second
// valid route (the recommender kept to the Learner, with the reason in
// KIT.md, from the shell), another valid way to write the change, the near
// miss (the trial installed for every project), the untouched start, CRLF
// line ends, and one mistake per way each item goes wrong. Each is played
// with real git and the real `npm test` in a copy laid out as a practice
// copy is (project/ below the git root), with a home folder of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

// NODE_TEST_CONTEXT is left alone: runNodeTests already keeps it out of the
// check's own `node --test` runs (node-tests.mjs), and deleting it here, on
// the way to the first test() call, made node:test take this file for a run
// of its own: it printed a second summary and reported none of its 23 tests
// to the runner, which counted the file as one test (ticket 70).
const checks = layChecks();
const { repo, commit, write, rootWrite } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const i8 = await import(pathToFileURL(join(checks, 'lessons/i-8.mjs')).href);
const [callers, shared, trial] = i8.items;

// The lab's starting files, with the guide's inert names made live
// (`dot-claude` is `.claude`, `dot-env` is `.env`), as Questerm lays them.
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const START = {};
const OWN = 'practice-template/lessons/i-8/project';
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
const solutionFile = (p) => readFileSync(join(COURSE, 'solutions/i-8', p), 'utf8');
const CODE = ['lib/menu.js', 'website/menu.js', 'back-office/labels.js', 'back-office/app.js'];
const SOLVED = Object.fromEntries(CODE.map((p) => [p, solutionFile(p)]));

const LSP = 'typescript-lsp@claude-plugins-official';
const SETUP = 'claude-code-setup@claude-plugins-official';
const COMMIT = 'commit-commands@claude-plugins-official';
const VERSIONS = { 'typescript-lsp': '1.0.0', 'claude-code-setup': '1.0.0', 'commit-commands': '1.0.1' };
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const KEPT = `${START['KIT.md'].replace(/\n$/, '')}\n- The team doesn't share the claude-code-setup plugin yet: Sam wants a week of trying its recommendations before anyone else loads it.\n`;

/** A fresh practice copy at its first commit, with a home folder of its own; returns both. */
function start() {
  const dir = repo(START, { nested: true });
  commit(dir, 'Start from the practice template');
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  return { dir, home };
}

/** Reads a JSON file, or {} when there is none. */
const read = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
};
const put = (path, value) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, json(value));
};

/**
 * What Claude Code writes for an install, from `/plugin`'s panel or
 * `claude plugin install --scope <scope>` in the project: enabledPlugins in
 * the scope's settings file, the install record and the plugin's files in
 * the cache. The panel keeps the local file at the git root; the shell, in
 * the project. `recorded` is the home folder the record names, when the copy
 * and its home were written elsewhere and moved here.
 */
function install({ dir, home }, id, scope, { from = 'panel', files = true, recorded = home, ran = dir } = {}) {
  const name = id.split('@')[0];
  const settings =
    scope === 'user' ? join(home, '.claude/settings.json') : scope === 'project' ? join(dir, '.claude/settings.json') : join(from === 'panel' ? dirname(dir) : dir, '.claude/settings.local.json');
  const s = read(settings);
  put(settings, { ...s, enabledPlugins: { ...s.enabledPlugins, [id]: true } });
  const cache = `.claude/plugins/cache/claude-plugins-official/${name}/${VERSIONS[name] ?? '1.0.0'}`;
  const records = join(home, '.claude/plugins/installed_plugins.json');
  const r = read(records);
  const projectPath = scope === 'user' ? {} : { projectPath: ran.replace(home, recorded) };
  const list = [...(r.plugins?.[id] ?? []), { scope, ...projectPath, installPath: join(recorded, cache), version: VERSIONS[name] }];
  put(records, { version: 2, plugins: { ...r.plugins, [id]: list } });
  if (files) put(join(home, cache, '.claude-plugin/plugin.json'), { name, version: VERSIONS[name] });
}

/** What `claude plugin uninstall <id> --scope user` leaves: no user record, no user enabledPlugins key. */
function uninstallUser({ home }, id) {
  const settings = join(home, '.claude/settings.json');
  const s = read(settings);
  delete s.enabledPlugins[id];
  put(settings, s);
  const records = join(home, '.claude/plugins/installed_plugins.json');
  const r = read(records);
  put(records, { ...r, plugins: { ...r.plugins, [id]: r.plugins[id].filter((x) => x.scope !== 'user') } });
}

/** Claude's change: `files` over the start, committed, as Your turn step 1 asks. */
function change({ dir }, files = SOLVED) {
  write(dir, files);
  commit(dir, 'Give priceOf a quantity argument, and pass it from every caller', Object.keys(files));
}

/** Commits the shared settings alone, as Your turn step 4 asks for the share. */
const share = ({ dir }) => commit(dir, 'Share the plugin the team chose', ['.claude/settings.json']);

/** Writes KIT.md with the reason and commits it alone, as Your turn step 4 asks for the keep. */
function keep({ dir }, text = KEPT) {
  write(dir, { 'KIT.md': text });
  commit(dir, 'Keep the recommender to me for now, and say why', ['KIT.md']);
}

/** The solution's route: both trials from their panels at local scope, the change, the recommender at project scope, committed. */
function solved(copy = start()) {
  install(copy, LSP, 'local');
  install(copy, SETUP, 'local');
  change(copy);
  install(copy, SETUP, 'project');
  share(copy);
  return copy;
}

function run(item, { dir, home }) {
  const before = process.env.HOME;
  process.env.HOME = home;
  try {
    return item.check(openRepo(dir));
  } finally {
    process.env.HOME = before;
  }
}
const passes = (copy, items = i8.items) => {
  for (const i of items) assert.equal(run(i, copy), true, i.text);
};
const says = (item, copy, re) => {
  const got = run(item, copy);
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};

/** The solution's code with one replacement in one file. */
const edited = (path, from, to) => {
  assert.ok(SOLVED[path].includes(from), `${path} holds ${from}`);
  return { ...SOLVED, [path]: SOLVED[path].replace(from, to) };
};

test('valid A, the solution: the trials from their panels, every caller passing its quantity, the recommender shared and committed, passes every item', () => {
  const copy = solved();
  passes(copy);
  const settings = JSON.parse(readFileSync(join(copy.dir, '.claude/settings.json'), 'utf8'));
  assert.deepEqual(Object.keys(settings.enabledPlugins), [SETUP]);
  assert.deepEqual(settings.permissions, JSON.parse(START['.claude/settings.json']).permissions);
});

test("valid B, the team keeps the recommender to the Learner: the trials from the shell, KIT.md's reason committed, passes every item", () => {
  const copy = start();
  install(copy, LSP, 'local', { from: 'shell' });
  install(copy, SETUP, 'local', { from: 'shell' });
  change(copy);
  keep(copy);
  passes(copy);
  assert.equal(JSON.parse(readFileSync(join(copy.dir, '.claude/settings.json'), 'utf8')).enabledPlugins, undefined);
});

test('another way to write the change passes: an arrow priceOf, the box multiplied after its sum, orderTotal as a loop', () => {
  const copy = start();
  install(copy, LSP, 'local');
  install(copy, SETUP, 'local');
  const menu = SOLVED['lib/menu.js']
    .replace(
      /export function priceOf\(menu, id, quantity = 1\) \{[\s\S]*?\n\}/,
      [
        'export const priceOf = (menu, id, quantity = 1) => {',
        '  const item = findItem(menu, id);',
        '  // A gift box: priceOf(menu, part.id) * part.quantity, before the quantity argument.',
        '  const one = item.contains ? item.contains.reduce((sum, part) => sum + priceOf(menu, part.id, part.quantity), 0) : item.price;',
        '  return one * quantity;',
        '};',
      ].join('\n'),
    )
    .replace(
      /export function orderTotal\(menu, lines\) \{[\s\S]*?\n\}/,
      ['export function orderTotal(menu, lines) {', '  let total = 0;', '  for (const line of lines) total += priceOf(menu, line.id, Number(line.quantity));', '  return total;', '}'].join('\n'),
    );
  assert.notEqual(menu, SOLVED['lib/menu.js']);
  change(copy, { ...SOLVED, 'lib/menu.js': menu });
  install(copy, SETUP, 'project');
  share(copy);
  passes(copy);
});

test('a record Claude Code wrote at the git root, above project/, counts as this repository', () => {
  const copy = start();
  install(copy, LSP, 'local', { ran: dirname(copy.dir) });
  install(copy, SETUP, 'project', { ran: dirname(copy.dir) });
  change(copy);
  share(copy);
  passes(copy);
});

test('the same records copied with their home folder to another place still name this repository, as in the real-tools gate', () => {
  const at = start();
  const root = join(at.home, 'juniper-bakery');
  cpSync(dirname(at.dir), root, { recursive: true });
  const copy = { dir: join(root, 'project'), home: at.home };
  for (const [id, scope] of [
    [LSP, 'local'],
    [SETUP, 'project'],
  ])
    install(copy, id, scope, { recorded: '/home/learner' });
  change(copy);
  share(copy);
  const records = read(join(copy.home, '.claude/plugins/installed_plugins.json'));
  assert.match(records.plugins[SETUP][0].projectPath, /^\/home\/learner\//);
  passes(copy);
});

test('the untouched start fails every item, each with its own pointer', () => {
  const copy = start();
  says(callers, copy, /^`lib\/menu\.js` hasn't changed yet: `priceOf` on line 26 still prices one item/);
  says(shared, copy, /shares no plugin, and `KIT\.md` doesn't say why/);
  says(trial, copy, /turn on no code intelligence plugin/);
});

test('CRLF line ends pass, in the code and in KIT.md', () => {
  const copy = start();
  install(copy, LSP, 'local');
  install(copy, SETUP, 'local');
  change(copy, Object.fromEntries(Object.entries(SOLVED).map(([p, t]) => [p, t.replace(/\n/g, '\r\n')])));
  keep(copy, KEPT.replace(/\n/g, '\r\n'));
  passes(copy);
  // The untouched start with CRLF is still the start.
  const crlf = start();
  write(crlf.dir, { 'lib/menu.js': START['lib/menu.js'].replace(/\n/g, '\r\n') });
  says(callers, crlf, /hasn't changed yet/);
});

test('the near miss: every caller changed, but the code intelligence plugin installed for every project, fails the trial item until the user install goes', () => {
  // Installed for every project alone.
  const everywhere = start();
  install(everywhere, LSP, 'user');
  install(everywhere, SETUP, 'local');
  change(everywhere);
  install(everywhere, SETUP, 'project');
  share(everywhere);
  assert.equal(run(callers, everywhere), true);
  assert.equal(run(shared, everywhere), true);
  says(trial, everywhere, /^`typescript-lsp@claude-plugins-official` is on for every project, not for this repository alone: your user settings, `~\/\.claude\/settings\.json`, turn it on\. In the shell tab, take that install back with `claude plugin uninstall typescript-lsp@claude-plugins-official --scope user`\. Then install it from its panel with local scope/);
  // The user row first, then the local one, as a Learner sent back at Worked example step 2 does.
  const both = start();
  install(both, LSP, 'user');
  install(both, LSP, 'local');
  install(both, SETUP, 'local');
  change(both);
  install(both, SETUP, 'project');
  share(both);
  says(trial, both, /^`typescript-lsp@claude-plugins-official` is on here, and also for you in every project: .*`claude plugin uninstall typescript-lsp@claude-plugins-official --scope user`/);
  uninstallUser(both, LSP);
  passes(both);
  // Disabled for the user instead, as `claude plugin disable --scope user` leaves it.
  const disabled = start();
  install(disabled, LSP, 'user');
  install(disabled, LSP, 'local');
  change(disabled);
  install(disabled, SETUP, 'project');
  share(disabled);
  put(join(disabled.home, '.claude/settings.json'), { enabledPlugins: { [LSP]: false } });
  passes(disabled);
});

test('a caller still multiplying, or calling with no quantity, fails the caller item at its file and line', () => {
  const cases = [
    [edited('lib/menu.js', 'priceOf(menu, line.id, line.quantity)', 'priceOf(menu, line.id) * line.quantity'), /^`lib\/menu\.js` line 45 still multiplies what `priceOf` returns by a quantity/],
    [edited('lib/menu.js', 'priceOf(menu, part.id, part.quantity)', 'priceOf(menu, part.id) * part.quantity'), /^`lib\/menu\.js` line 29 still multiplies/],
    [edited('lib/menu.js', 'priceOf(menu, line.id, line.quantity)', 'line.quantity * priceOf(menu, line.id)'), /^`lib\/menu\.js` line 45 still multiplies/],
    [edited('website/menu.js', 'priceOf(menu, item.id, 1)', 'priceOf(menu, item.id)'), /^`website\/menu\.js` line 18 calls `priceOf` without a quantity\. Pass the quantity it prices, `1` for one item/],
    [edited('back-office/labels.js', 'priceOf(menu, id, 1)', 'priceOf(menu, id)'), /^`back-office\/labels\.js` line 12 calls `priceOf` without a quantity/],
    [edited('back-office/app.js', 'priceOf(menu, item.id, 1)', 'priceOf(menu, item.id)'), /^`back-office\/app\.js` line 24 calls `priceOf` without a quantity/],
  ];
  for (const [files, hint] of cases) {
    const copy = start();
    change(copy, files);
    says(callers, copy, hint);
  }
});

test('a call written in a comment or a string is not a caller', () => {
  const copy = start();
  const labels = SOLVED['back-office/labels.js'].replace(
    "export const SHOP",
    "// Was priceOf(menu, id) before the quantity argument.\nconst NOTE = 'priceOf(menu, id) * 2';\nexport const SHOP",
  );
  change(copy, { ...SOLVED, 'back-office/labels.js': labels });
  assert.equal(run(callers, copy), true);
});

test("a priceOf that prices one gift box whatever the quantity passes the project's tests and fails the check's own, naming what it gave", () => {
  const copy = start();
  change(copy, edited('lib/menu.js', 'return quantity * item.contains.reduce(', 'return item.contains.reduce('));
  says(callers, copy, /^`priceOf\(menu, 'pastry-gift-box', 2\) gives 1510, not 3020`: `priceOf` in `lib\/menu\.js` must price the quantity it's given/);
});

test("a priceOf that ignores its quantity breaks the gift box's own test first, which the hint names", () => {
  const copy = start();
  const menu = SOLVED['lib/menu.js'].replace('export function priceOf(menu, id, quantity = 1) {', 'export function priceOf(menu, id) {\n  const quantity = 1;');
  change(copy, { ...SOLVED, 'lib/menu.js': menu });
  says(callers, copy, /^`npm test` fails: "the pastry gift box costs what its six pastries cost" \(test\/gift-box\.test\.js:10:1\)/);
});

test('a quantity with no default breaks a test of the project, which the hint names', () => {
  const copy = start();
  change(copy, edited('lib/menu.js', 'quantity = 1)', 'quantity)'));
  says(callers, copy, /^`npm test` fails: "the pastry gift box costs what its six pastries cost"/);
});

test('a lib/menu.js that no longer loads is named by the tests that import it', () => {
  const copy = start();
  change(copy, edited('lib/menu.js', 'export function orderTotal', 'export function orderTotal('));
  says(callers, copy, /^`npm test` fails/);
});

test('a plugin the team was not offered, alone or beside the recommender, fails the share item', () => {
  const alone = start();
  install(alone, LSP, 'local');
  change(alone);
  install(alone, COMMIT, 'project');
  share(alone);
  says(shared, alone, /^The committed `\.claude\/settings\.json` turns on `commit-commands@claude-plugins-official`, which the team didn't choose/);
  const beside = solved();
  install(beside, COMMIT, 'project');
  share(beside);
  says(shared, beside, /turns on `commit-commands@claude-plugins-official`, which the team didn't choose/);
});

test('the share installed but not committed fails the share item, naming the file to commit', () => {
  const copy = start();
  install(copy, LSP, 'local');
  change(copy);
  install(copy, SETUP, 'project');
  says(shared, copy, /turns on `claude-code-setup@claude-plugins-official`, but the commit doesn't yet\. Commit `\.claude\/settings\.json`/);
});

test('the recommender installed for every project fails the share item, shared or kept', () => {
  const copy = solved();
  install(copy, SETUP, 'user');
  says(shared, copy, /^`claude-code-setup@claude-plugins-official` is on for you in every project on this machine: .*`claude plugin uninstall claude-code-setup@claude-plugins-official --scope user`/);
});

test('the recommender turned on by hand in the shared settings, with no project install, fails the share item', () => {
  const copy = start();
  install(copy, LSP, 'local');
  install(copy, SETUP, 'local');
  change(copy);
  const s = JSON.parse(readFileSync(join(copy.dir, '.claude/settings.json'), 'utf8'));
  write(copy.dir, { '.claude/settings.json': json({ ...s, enabledPlugins: { [SETUP]: true } }) });
  share(copy);
  says(shared, copy, /installed at local scope, but not at project scope for this repository/);
  const none = start();
  install(none, LSP, 'local');
  write(none.dir, { '.claude/settings.json': json({ ...s, enabledPlugins: { [SETUP]: true } }) });
  share(none);
  says(shared, none, /don't list `claude-code-setup@claude-plugins-official`: turning it on in a settings file doesn't install it/);
});

test('the earlier settings dropped, or the shared settings broken, fail the share item', () => {
  const dropped = solved();
  write(dropped.dir, { '.claude/settings.json': json({ enabledPlugins: { [SETUP]: true } }) });
  share(dropped);
  says(shared, dropped, /lost its `permissions` block/);
  const broken = solved();
  write(broken.dir, { '.claude/settings.json': '{ "enabledPlugins": { }\n' });
  share(broken);
  says(shared, broken, /is not valid JSON/);
});

test('the keep route fails while KIT.md gives no reason, holds it uncommitted, or the recommender is off for the Learner', () => {
  const bare = start();
  install(bare, LSP, 'local');
  install(bare, SETUP, 'local');
  change(bare);
  keep(bare, `${START['KIT.md']}\n- claude-code-setup\n`);
  says(shared, bare, /^`KIT\.md` line \d+ names `claude-code-setup` but doesn't say why the team doesn't share it/);
  const unsaved = start();
  install(unsaved, LSP, 'local');
  install(unsaved, SETUP, 'local');
  change(unsaved);
  write(unsaved.dir, { 'KIT.md': KEPT });
  says(shared, unsaved, /says why the team keeps `claude-code-setup` to you, but the commit doesn't hold it yet\. Commit `KIT\.md`/);
  const off = start();
  install(off, LSP, 'local');
  change(off);
  keep(off);
  says(shared, off, /your local settings, `\.claude\/settings\.local\.json`, don't turn it on/);
});

test('the code intelligence trial shared with the team fails the trial item, and the share item still passes', () => {
  const copy = start();
  install(copy, LSP, 'local');
  change(copy);
  install(copy, LSP, 'project');
  install(copy, SETUP, 'project');
  share(copy);
  assert.equal(run(shared, copy), true);
  says(trial, copy, /^`typescript-lsp@claude-plugins-official` is turned on in `\.claude\/settings\.json`, so every teammate gets your trial/);
});

test('the local settings file committed fails the trial item', () => {
  const copy = start();
  install(copy, LSP, 'local', { from: 'shell' });
  change(copy);
  install(copy, SETUP, 'project');
  commit(copy.dir, 'Commit everything');
  says(trial, copy, /`\.claude\/settings\.local\.json` is committed, so your trial reaches the team/);
});

test("hand-written local settings, with no install record or no plugin files, fail the trial item", () => {
  const copy = start();
  rootWrite(copy.dir, { '.claude/settings.local.json': json({ enabledPlugins: { [LSP]: true } }) });
  says(trial, copy, /don't list `typescript-lsp@claude-plugins-official`/);
  const nofiles = start();
  install(nofiles, LSP, 'local', { files: false });
  says(trial, nofiles, /names plugin files that aren't in the plugin cache/);
  const elsewhere = start();
  install(elsewhere, LSP, 'local', { ran: '/nowhere/else/project' });
  says(trial, elsewhere, /installed at local scope for another folder, `\/nowhere\/else\/project`/);
});
