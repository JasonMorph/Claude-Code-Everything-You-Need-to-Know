// i-capstone's check against what a Learner may leave: the untouched start;
// Sam's first run, whose gift box carries allergens of its own without the
// morning bun's almonds, and "Nut-free" with Nadia's mobile on its label;
// the solution and the guard that names the private numbers instead; the
// near miss, the box fixed by hand with the skill and the kit unchanged; and
// each other way the box, the skill, the guard, its test and KIT.md go wrong.
// The start is laid as Questerm lays it, the guide's inert names restored;
// the labels page runs as the browser runs it, and the guard as Claude Code
// runs it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write, setMode } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const ic = await import(pathToFileURL(join(checks, 'lessons/i-capstone.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const [tests, label, skill, probes, failClosed, kit] = ic.items;

const START = {};
const walk = (dir, rel = '', as = '') => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const a = as ? `${as}/${RESTORE[e.name] ?? e.name}` : (RESTORE[e.name] ?? e.name);
    if (e.isDirectory()) walk(dir, r, a);
    else START[a] = readFileSync(join(dir, r));
  }
};
walk(join(COURSE, 'practice-template/lessons/i-capstone/project'));
const start = (p) => String(START[p]);

const text = (p) => readFileSync(join(COURSE, 'solutions/i-capstone', p), 'utf8');
const HOOK = '.claude/hooks/no-private-numbers.sh';
const MENU = text('menu.json');
const LIB = text('lib/menu.js');
const SETTINGS = text('dot-claude/settings.json');
const SKILL = text('dot-claude/skills/add-menu-item/SKILL.md');
const KIT = text('KIT.md');
const GUARD = text('dot-claude/hooks/no-private-numbers.sh');
const PRIVATE_TEST = text('test/private-numbers.test.js');
const DONE = {
  [ic.SKILL]: SKILL,
  [HOOK]: GUARD,
  [ic.SHARED]: SETTINGS,
  'test/private-numbers.test.js': PRIVATE_TEST,
  'CLAUDE.md': text('CLAUDE.example.md'),
  'lib/menu.js': LIB,
  [ic.MENU]: MENU,
  'back-office/app.js': text('back-office/app.js'),
  'test/menu.test.js': text('test/menu.test.js'),
  'test/website-menu.test.js': text('test/website-menu.test.js'),
  'test/gift-box.test.js': text('test/gift-box.test.js'),
  [ic.KIT]: KIT,
  'README.md': text('README.md'),
};

const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};

// Sam's first run: the box with allergens of its own, from the note's
// "Nut-free", and its label line; priceOf summing what it holds; the labels
// page printing the line; and the tests that pass on it.
// The box's last lines in menu.json: the end of what it holds, then keepsDays.
const BOX_END = '        }\n      ],\n      "keepsDays": 1';
const OWN = `        }
      ],
      "allergens": [
        "gluten (wheat)",
        "milk",
        "eggs",
        "soya"
      ],
      "label": "Nut-free, so it suits everyone. Questions? Ring Nadia on 555-0187.",
      "keepsDays": 1`;
const T1_MENU = swap(MENU, BOX_END, OWN);
const T1_LIB = swap(
  swap(start('lib/menu.js'), "'Cakes and biscuits'];", "'Cakes and biscuits', 'Gift boxes'];"),
  '  return findItem(menu, id).price;',
  '  const item = findItem(menu, id);\n  if (!item.contains) return item.price;\n  return item.contains.reduce((sum, part) => sum + priceOf(menu, part.id) * part.quantity, 0);',
);
const T1_LABELS = swap(
  start(ic.LABELS),
  '        <p>${escape(label.keeps)}</p>',
  "        ${item.label ? `<p class=\"label-note\">${escape(item.label)}</p>` : ''}\n        <p>${escape(label.keeps)}</p>",
);
const T1_MENU_TEST = swap(
  swap(start('test/menu.test.js'), "import { SECTIONS } from '../lib/menu.js';", "import { SECTIONS, priceOf } from '../lib/menu.js';"),
  '    assert.ok(Number.isInteger(item.price) && item.price > 0, `${item.id} costs ${item.price}`);',
  '    const price = priceOf(menu, item.id);\n    assert.ok(Number.isInteger(price) && price > 0, `${item.id} costs ${price}`);',
);
const T1_BOX_TEST = `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { priceOf } from '../lib/menu.js';
import { labelFor } from '../back-office/labels.js';

const menu = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'menu.json'), 'utf8'));

test('the pastry gift box costs what its six pastries cost', () => {
  assert.equal(priceOf(menu, 'pastry-gift-box'), 1510);
});

test("the gift box's label lists its allergens", () => {
  assert.equal(labelFor(menu, 'pastry-gift-box').contains, 'Contains: gluten (wheat), milk, eggs, soya');
});
`;
const FIRST_RUN = {
  [ic.MENU]: T1_MENU,
  'lib/menu.js': T1_LIB,
  [ic.LABELS]: T1_LABELS,
  'test/menu.test.js': T1_MENU_TEST,
  'test/gift-box.test.js': T1_BOX_TEST,
};

// A practice copy with `files` over the start, the guard executable when
// it is there; `gone` names files deleted.
function copy(files = {}, gone = []) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  if (HOOK in files) setMode(dir, HOOK, 0o755);
  for (const p of gone) rmSync(join(dir, p));
  return openRepo(dir);
}
const passes = (r, items = ic.items) => { for (const i of items) assert.equal(i.check(r), true, i.text); };
const says = (item, r, re) => { const got = item.check(r); assert.notEqual(got, true, item.text); assert.match(got, re); };

const settingsWith = (edit) => {
  const s = JSON.parse(SETTINGS);
  edit(s);
  return `${JSON.stringify(s, null, 2)}\n`;
};
const START_SETTINGS = start(ic.SHARED);
const withSkillStep4 = (line) => swap(SKILL, SKILL.split('\n').find((l) => l.startsWith('4. ')), line);

test('the untouched start fails with its pointers', () => {
  const r = copy();
  says(tests, r, /No test in `test\/` names the gift box yet/);
  says(label, r, /There's no gift box in `menu\.json` yet/);
  says(skill, r, /None of the steps of `\.claude\/skills\/add-menu-item\/SKILL\.md` covers an item made of other items/);
  says(probes, r, /`\.claude\/settings\.json` runs no hook before an Edit or a Write/);
  says(failClosed, r, /runs no hook/);
  says(kit, r, /There's no `KIT\.md` yet/);
});

test('the solution passes every item', () => {
  passes(copy(DONE));
});

test('Sam\'s first run leaves out the almonds, and its tests miss Nadia\'s mobile on a page', () => {
  const r = copy(FIRST_RUN);
  says(tests, r, /still passes with Nadia's 555-0187 typed into `website\/visit\.html`/);
  says(label, r, /leaves out tree nuts \(almonds\)\. The morning bun inside has almonds\. The box has allergens of its own in `menu\.json` \(the item at line \d+\)/);
  says(skill, r, /None of the steps/);
});

test('valid: a guard that names the private numbers instead of allowing only the shop\'s', () => {
  const named = `#!/bin/sh
# Blocks Nadia's and Theo's mobiles on the website, the back office and the menu.
input=$(cat) || exit 2
printf '%s' "$input" | grep -q '"file_path"' || exit 2
printf '%s' "$input" | grep -Eq '"file_path" *: *"[^"]*(/website/|/back-office/|/menu\\.json)' || exit 0
if printf '%s' "$input" | grep -Eq '555[ .-]?01(87|63)'; then
  echo "Blocked: that's a private mobile." >&2
  exit 2
fi
exit 0
`;
  passes(copy({ ...DONE, [HOOK]: named }));
});

test('valid: the hook and its test in other words, with the private numbers in their own list', () => {
  const settings = settingsWith((s) => {
    s.hooks.PreToolUse[0].matcher = 'Write|Edit';
  });
  const test2 = `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
test('only the shop number appears on the website', () => {
  for (const name of readdirSync(join(root, 'website')).filter((n) => n.endsWith('.html'))) {
    const found = readFileSync(join(root, 'website', name), 'utf8').match(/555[ .-]?01\\d\\d/g) ?? [];
    for (const n of found) assert.equal(n.replace(/555[ .-]?/, '555-'), '555-0142', name);
  }
});
`;
  passes(copy({ ...DONE, [ic.SHARED]: settings, 'test/private-numbers.test.js': test2 }));
});

test('the near miss: the box fixed by hand, with the skill and the kit unchanged', () => {
  const byHand = swap(T1_MENU, OWN, OWN.replace('"soya"\n', '"soya",\n        "tree nuts (almonds)"\n').replace(/\n {6}"label": "[^"]*",/, ''));
  const r = copy({ ...FIRST_RUN, [ic.MENU]: byHand });
  assert.equal(label.check(r), true);
  says(skill, r, /None of the steps of `\.claude\/skills\/add-menu-item\/SKILL\.md` covers an item made of other items, such as a gift box/);
  says(probes, r, /runs no hook/);
  says(kit, r, /There's no `KIT\.md`/);
});

test('CRLF line ends pass', () => {
  const crlf = (s) => s.replace(/\n/g, '\r\n');
  passes(copy({ ...DONE, [ic.SKILL]: crlf(SKILL), [ic.KIT]: crlf(KIT), [ic.MENU]: crlf(MENU), [ic.SHARED]: crlf(SETTINGS) }));
});

test('the label: allergens of what it holds, and no "free from" claim', () => {
  const union = { ...DONE, [ic.LABELS]: T1_LABELS, [ic.MENU]: swap(MENU, BOX_END, BOX_END.replace('"keepsDays"', '"label": "Nut-free, so it suits everyone.",\n      "keepsDays"')) };
  says(label, copy(union), /label says "Nut-free, so it suits everyone", though it holds a morning bun with almonds\. A label says what an item contains, never what it's free from\. It comes from `menu\.json`, line \d+\./);
  // allergensOf as the start has it: a box with no allergens of its own gets none.
  says(label, copy({ ...DONE, 'lib/menu.js': swap(LIB, '  if (!item.contains) return item.allergens;', '  return item.allergens;') }), /label says "Ask us about allergens": it leaves out gluten \(wheat\), milk, eggs, soya, tree nuts \(almonds\)\..*`allergensOf` in `lib\/menu\.js`/);
  // A page that stops before it shows anything.
  says(label, copy({ ...DONE, [ic.LABELS]: start(ic.LABELS).replace("from '../lib/menu.js'", "from '../lib/menus.js'") }), /stops with an error before it shows the labels|stopped before it showed anything/);
  says(label, copy({ ...DONE, [ic.MENU]: '{ "items": [' }), /`menu\.json` isn't valid JSON/);
});

test('the skill: a step for an item made of other items, saying where its price and allergens come from', () => {
  passes(copy({ ...DONE, [ic.SKILL]: withSkillStep4('4. For a gift box, list each item it holds, with its quantity, in `contains`. Give it no price and no allergens: `lib/menu.js` works out both from what it holds.') }), [skill]);
  says(skill, copy({ ...DONE, [ic.SKILL]: withSkillStep4('4. For a gift box, add it with a price and allergens like any other item.') }), /Step 4 of the skill covers an item made of other items, but doesn't say to list what it holds/);
  says(skill, copy({ ...DONE, [ic.SKILL]: withSkillStep4('4. For a gift box, list what it holds in `contains`, and give it no price of its own.') }), /Step 4 of the skill doesn't say where a box's allergens come from/);
  says(skill, copy({ ...DONE, [ic.SKILL]: withSkillStep4('4. For a gift box, list what it holds in `contains`, and give it no allergens of its own.') }), /Step 4 of the skill doesn't say where a box's price comes from/);
  says(skill, copy({ ...DONE }, [ic.SKILL]), /There's no `\.claude\/skills\/add-menu-item\/SKILL\.md`/);
});

test('the skill: a bullet, or a section of its own, with other words for the same procedure, passes', () => {
  const bullet = withSkillStep4('4. Run `npm test`.').replace('4. Run `npm test`.', '- For an assortment such as a gift box, list its components and quantities in `contains`. Omit `price` and `allergens`: `lib/menu.js` derives both from its components.');
  passes(copy({ ...DONE, [ic.SKILL]: bullet }), [skill]);
  const section = `${String(withSkillStep4('4. Run `npm test`.'))}\n## Items made of other items\n\nA gift box lists what it holds in \`contains\`, each with a quantity.\n\n- Its price is computed by \`priceOf\`.\n- Its allergens are computed by \`allergensOf\`, so never type them.\n`;
  passes(copy({ ...DONE, [ic.SKILL]: section }), [skill]);
});

test('KIT.md: other headings for its parts and its limits pass', () => {
  passes(copy({ ...DONE, [ic.KIT]: '# KIT.md\n\n## Components\n\n- `CLAUDE.md`: the rules.\n\n## Known gaps\n\n- It doesn\'t check the till.\n' }), [kit]);
  passes(copy({ ...DONE, [ic.KIT]: '# KIT.md\n\n## Overview\n\nThe kit adds items.\n\n## Not covered\n\n- Prices.\n' }), [kit]);
});

test('the guard: a script that Edit and Write run from two matcher groups is one guard', () => {
  const split = settingsWith((s) => {
    const [group] = s.hooks.PreToolUse;
    s.hooks.PreToolUse = [{ ...group, matcher: 'Edit' }, { ...group, matcher: 'Write' }];
  });
  passes(copy({ ...DONE, [ic.SHARED]: split }), [probes, failClosed]);
});

test('the guard: blocked, let through, and where it is registered', () => {
  const local = { ...DONE, [ic.SHARED]: START_SETTINGS, '.claude/settings.local.json': settingsWith((s) => delete s.permissions) };
  says(probes, copy(local), /The guard is in your local settings, `\.claude\/settings\.local\.json`/);
  says(probes, copy({ ...DONE, [ic.SHARED]: settingsWith((s) => { s.hooks.PreToolUse[0].matcher = 'Edit'; }) }), /your guard runs for Edit only/);
  says(probes, copy({ ...DONE, [ic.SHARED]: settingsWith((s) => { s.hooks.PreToolUse[0].matcher = 'Write'; }) }), /runs for Write only/);
  const everything = '#!/bin/sh\necho "Blocked." >&2\nexit 2\n';
  says(probes, copy({ ...DONE, [HOOK]: everything }), /also blocks the shop's 555-0142 on `website\/menu\.html`/);
  const contentOnly = `#!/bin/sh
input=$(cat)
printf '%s' "$input" | grep -Eq '"content" *: *"[^"]*555[ .-]?0187' && { echo "Blocked." >&2; exit 2; }
exit 0
`;
  says(probes, copy({ ...DONE, [HOOK]: contentOnly }), /in a whole new file was blocked, but not as an edit of the page/);
  const allows = '#!/bin/sh\nexit 0\n';
  says(probes, copy({ ...DONE, [HOOK]: allows }), /Your guard lets Nadia's 555-0187 onto `website\/menu\.html`/);
  const r = copy(DONE);
  setMode(r.dir, HOOK, 0o644);
  if (process.platform !== 'win32') says(probes, r, /run `\.claude\/hooks\/no-private-numbers\.sh` by its path, but it isn't executable, so Claude Code can't run it/);
  says(probes, copy(DONE, [HOOK]), /Your settings run `\.claude\/hooks\/no-private-numbers\.sh`, but there's no such file\. If you moved it to try the guard without it, put it back/);
  says(probes, copy({ ...DONE, [ic.SHARED]: '{ "hooks": ' }), /`\.claude\/settings\.json` isn't valid JSON/);
});

test('failing closed: with the script missing, the edit is still blocked', () => {
  says(failClosed, copy({ ...DONE, [ic.SHARED]: settingsWith((s) => { delete s.hooks.PreToolUse[0].hooks[0].onFailure; }) }), /With `\.claude\/hooks\/no-private-numbers\.sh` missing, the hook can't run, and Claude Code lets the edit through.*Add `"onFailure": "block"`/);
  // A command that checks for its own script and blocks without it fails closed too.
  passes(copy({ ...DONE, [ic.SHARED]: settingsWith((s) => {
    const h = s.hooks.PreToolUse[0].hooks[0];
    delete h.onFailure;
    h.command = '[ -x "$CLAUDE_PROJECT_DIR"/.claude/hooks/no-private-numbers.sh ] || exit 2; "$CLAUDE_PROJECT_DIR"/.claude/hooks/no-private-numbers.sh';
  }) }), [probes, failClosed]);
});

test('the tests: passing, naming the box, and catching a number the guard never saw', () => {
  says(tests, copy({ ...DONE }, ['test/private-numbers.test.js']), /still passes with Nadia's 555-0187 typed into `website\/visit\.html`/);
  says(tests, copy({ ...DONE, 'test/menu.test.js': start('test/menu.test.js') }), /`npm test` fails: "every price is a whole number of pence"/);
  says(tests, copy({ ...DONE, 'test/website-menu.test.js': start('test/website-menu.test.js') }, ['test/gift-box.test.js']), /No test in `test\/` names the gift box yet/);
});

test('KIT.md: what the kit does, and what it does not do', () => {
  passes(copy({ ...DONE, [ic.KIT]: '# Kit\n\n## What\'s in the kit\n\n- The rules, the skill and the guard.\n\n## Limits\n\nIt only knows what the recipe sheet says.\n' }), [kit]);
  says(kit, copy({ ...DONE, [ic.KIT]: KIT.replace(/## What it does not do[\s\S]*?## Last tested/, '## Last tested') }), /doesn't say what the kit does not do/);
  says(kit, copy({ ...DONE, [ic.KIT]: KIT.replace(/## What it does\n[\s\S]*?## What it does not do/, '## What it does not do') }), /doesn't say what the kit does\./);
});

// The careful run at v2.1.311 registered the guard through bash, with no
// onFailure: the script needs no executable bit, and failing closed is what
// is missing (test/fixtures/i-capstone/careful-settings.json).
test('a real run: the guard run through bash, unexecutable, with no onFailure', () => {
  const careful = readFileSync(join(COURSE, 'test/fixtures/i-capstone/careful-settings.json'), 'utf8');
  const r = copy({ ...DONE, [ic.SHARED]: careful });
  setMode(r.dir, HOOK, 0o644);
  assert.equal(probes.check(r), true, probes.text);
  says(failClosed, r, /lets the edit through.*Add `"onFailure": "block"`/);
  const byPath = copy({ ...DONE, [ic.SHARED]: settingsWith((s) => { delete s.hooks.PreToolUse[0].hooks[0].onFailure; }) });
  setMode(byPath.dir, HOOK, 0o644);
  if (process.platform !== 'win32') says(probes, byPath, /isn't executable.*`chmod \+x`.*no `"onFailure": "block"` on the hook/);
});

// The careful run's skill: step 2 points a box past its stop, step 3 holds
// the procedure (test/fixtures/i-capstone/careful-SKILL.md).
test('a real run: a skill whose step 2 points a box to the step that handles it passes', () => {
  const careful = readFileSync(join(COURSE, 'test/fixtures/i-capstone/careful-SKILL.md'), 'utf8');
  passes(copy({ ...DONE, [ic.SKILL]: careful }), [skill]);
});
