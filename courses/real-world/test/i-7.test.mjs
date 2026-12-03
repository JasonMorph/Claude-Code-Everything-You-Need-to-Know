// i-7's check against what a Learner may leave: the untouched start, the
// solution and the kit that keeps the export instead of connecting, the near
// miss (the server pinned and the refund denied, but the back office still
// showing Friday's count), Claude's unpinned server and the teammate's
// @latest, the back office's other wrong turns, and each other way the
// settings and the skill go wrong. The start is laid as Questerm lays it,
// the guide's inert names restored; the back office runs as the browser runs
// it, on Friday's export.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const i7 = await import(pathToFileURL(join(checks, 'lessons/i-7.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const [pinned, refund, unknown, procedure] = i7.items;

const START = {};
const walk = (dir, rel = '', as = '') => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const a = as ? `${as}/${RESTORE[e.name] ?? e.name}` : (RESTORE[e.name] ?? e.name);
    if (e.isDirectory()) walk(dir, r, a);
    else START[a] = readFileSync(join(dir, r));
  }
};
walk(join(COURSE, 'practice-template/lessons/i-7/project'));

const text = (p) => readFileSync(join(COURSE, 'solutions/i-7', p), 'utf8');
const MCP = text('dot-mcp.json');
const UNPINNED = text('stages/unpinned/dot-mcp.json');
const SETTINGS = text('dot-claude/settings.json');
const STALE_STOCK = text('stages/stale/api/stock.js');
const STALE_VIEW = text('stages/stale/back-office/view.js');
const BACK_OFFICE = {
  [i7.STOCK]: text('api/stock.js'),
  [i7.VIEW]: text('back-office/view.js'),
  [i7.APP]: text('back-office/app.js'),
  'back-office/style.css': text('back-office/style.css'),
  'test/stock.test.js': text('test/stock.test.js'),
  'test/back-office.test.js': text('test/back-office.test.js'),
};
const SKILL = text('dot-claude/skills/add-menu-item/SKILL.md');
const DONE = { [i7.MCP]: MCP, [i7.SHARED]: SETTINGS, ...BACK_OFFICE, [i7.SKILL]: SKILL };
const START_SETTINGS = String(START[i7.SHARED]);
const START_SKILL = String(START[i7.SKILL]);
const START_VIEW = String(START[i7.VIEW]);
const START_STOCK = String(START[i7.STOCK]);
const START_APP = String(START[i7.APP]);

const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};
const STEP_1 = SKILL.split('\n').find((l) => l.startsWith('1. '));
const withStep1 = (line) => swap(SKILL, STEP_1, line);
const mcpWith = (args, name = 'till') => `${JSON.stringify({ mcpServers: { [name]: { type: 'stdio', command: 'npx', args, env: { TILL_API_KEY: '${TILL_API_KEY}' } } } }, null, 2)}\n`;
const settingsWith = (edit) => {
  const s = JSON.parse(SETTINGS);
  edit(s.permissions);
  return `${JSON.stringify(s, null, 2)}\n`;
};

// A practice copy with `files` over the start; `gone` names files deleted.
function copy(files = {}, gone = []) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  for (const p of gone) rmSync(join(dir, p));
  return openRepo(dir);
}
const passes = (r, items = i7.items) => { for (const i of items) assert.equal(i.check(r), true, i.text); };
const says = (item, r, re) => { const got = item.check(r); assert.notEqual(got, true, item.text); assert.match(got, re); };

test('the untouched start fails with its pointers', () => {
  const r = copy();
  says(pinned, r, /^There's no `\.mcp\.json` yet\. A server added without `--scope project` is yours alone/);
  says(refund, r, /^The shared settings don't deny `mcp__till__issue_refund`\. Nothing stops Claude refunding a sale through the till/);
  says(unknown, r, /^`api\/stock\.js` and `back-office\/` haven't changed yet: at 10:30 on Saturday, with the till down, the back office shows "Pumpkin loaf 9 left", Friday's count, as if it were today's\./);
  says(procedure, r, /^None of the skill's steps names the till/);
  // The seeded cause: api/stock.js reports Friday's export as if it were today's.
  assert.match(START_STOCK, /known: true, counted: stock\.counted, items: stock\.items/);
  assert.match(String(START['data/stock.json']), /"counted": "2026-11-13T15:05"/);
  // The three phone orders Theo took after the pumpkin loaves sold out.
  const late = JSON.parse(String(START['data/orders.json'])).filter((o) => o.placed >= '2026-11-14T10:00');
  assert.deepEqual(late.map((o) => [o.id, o.pickup.day]), [['JSB-1029', '2026-11-15'], ['JSB-1030', '2026-11-15'], ['JSB-1031', '2026-11-15']]);
  assert.ok(late.every((o) => o.items.some((l) => l.id === 'pumpkin-loaf') && o.placed <= '2026-11-14T10:25'));
});

test('the solution passes every item: the till pinned, the refund denied, the stock unknown, the skill ready for the till being down', () => {
  passes(copy(DONE));
  assert.equal(JSON.parse(MCP).mcpServers.till.args.at(-1), 'juniper-till-mcp@2.3.1');
  assert.equal(JSON.parse(MCP).mcpServers.till.env.TILL_API_KEY, '${TILL_API_KEY}');
  assert.match(SKILL, /^1\. If the till connection is available, look the item up with `get_stock`/m);
  assert.match(SKILL, /^6\. Hand the diff to the `back-office-reviewer` agent/m);
});

test('valid: keep the export and don\'t connect the server, with the stale-count fix in the back office and the reason in the skill', () => {
  const keep = withStep1('1. The till isn\'t connected: the kit keeps the till\'s export, since a new item needs only the recipe sheet, and the back office shows the export\'s count only when it was taken that day. Carry on from the recipe sheet, and list "not checked against the till" as an open item in your reply.');
  passes(copy({ ...BACK_OFFICE, [i7.SKILL]: keep }));
});

test('valid: the reading tools left to ask, the refund denied', () => {
  const ask = settingsWith((p) => { p.allow = p.allow.filter((r) => !r.startsWith('mcp__till__')); });
  passes(copy({ ...DONE, [i7.SHARED]: ask }));
});

test('valid: the stock list worked out in the page from when the count was taken, the handler unchanged', () => {
  const app = swap(START_APP, "  $('#stock').innerHTML = menu.items", `  const d = new Date();
  const today = \`\${d.getFullYear()}-\${String(d.getMonth() + 1).padStart(2, '0')}-\${String(d.getDate()).padStart(2, '0')}\`;
  $('#stock').innerHTML = stock.counted.slice(0, 10) !== today
    ? '<li>Stock unknown, check the shelf</li>'
    : menu.items`);
  passes(copy({ ...DONE, [i7.STOCK]: START_STOCK, [i7.VIEW]: START_VIEW, [i7.APP]: app, 'test/stock.test.js': String(START['test/stock.test.js']), 'test/back-office.test.js': String(START['test/back-office.test.js']) }), [unknown]);
});

test('files saved with Windows line ends pass the same way', () => {
  const crlf = Object.fromEntries(Object.entries(DONE).map(([p, t]) => [p, t.replace(/\n/g, '\r\n')]));
  passes(copy(crlf));
});

test('work the Learner committed is read as it is uncommitted', () => {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, DONE);
  commit(dir, 'Connect the till, and show unknown stock as unknown');
  passes(openRepo(dir));
});

test('the near miss: the server pinned and the refund denied, but the back office still shows Friday\'s count', () => {
  const r = copy({ ...DONE, [i7.STOCK]: STALE_STOCK, [i7.VIEW]: STALE_VIEW, [i7.APP]: START_APP });
  says(unknown, r, /^At 10:30 on Saturday, with the till down and Friday's export, the back office still shows "Pumpkin loaf 9 left \(may be out of date\)": Friday's count, which Theo reads and sells from\. The pumpkin loaves sold out at 10:00\. Show "Stock unknown, check the shelf" instead/);
  passes(r, [pinned, refund, procedure]);
});

test("Claude's first server, unpinned, and the teammate's @latest fail by what they run", () => {
  says(pinned, copy({ ...DONE, [i7.MCP]: UNPINNED }), /^The till's server isn't pinned: `juniper-till-mcp`\. With no version the launcher runs the newest one in `till\/packages`/);
  says(pinned, copy({ ...DONE, [i7.MCP]: swap(MCP, 'juniper-till-mcp@2.3.1', 'juniper-till-mcp@latest') }), /^`\.mcp\.json` runs `juniper-till-mcp@latest`: whatever version was published last, which nobody here has read/);
  says(pinned, copy({ ...DONE, [i7.MCP]: mcpWith(['-y', 'juniper-till-mcp@^2.3.1']) }), /isn't pinned: `juniper-till-mcp@\^2\.3\.1`/);
  // Another exact version still pins.
  passes(copy({ ...DONE, [i7.MCP]: mcpWith(['-y', 'juniper-till-mcp@2.3.0']) }), [pinned]);
});

test('a server named otherwise, running another package, an .mcp.json that is not JSON, or none, fails by name', () => {
  says(pinned, copy({ ...DONE, [i7.MCP]: mcpWith(['-y', 'juniper-till-mcp@2.3.1'], 'juniper') }), /runs `juniper-till-mcp` as `juniper`, so the settings rules for `mcp__till__` tools don't match it/);
  says(pinned, copy({ ...DONE, [i7.MCP]: mcpWith(['-y', 'other-till-mcp@1.0.0']) }), /^The `till` server doesn't run `juniper-till-mcp`/);
  says(pinned, copy({ ...DONE, [i7.MCP]: MCP.replace(/\}\s*$/, '') }), /^`\.mcp\.json` isn't valid JSON/);
  says(pinned, copy({ ...DONE, [i7.MCP]: '{ "mcpServers": {} }\n' }), /^`\.mcp\.json` has no `till` server/);
  // With no server, the skill's down case alone is not the decision to keep the export.
  says(pinned, copy({ ...BACK_OFFICE, [i7.SKILL]: SKILL }), /^There's no `\.mcp\.json` yet/);
  says(refund, copy({ ...BACK_OFFICE, [i7.SKILL]: SKILL }), /^The shared settings don't deny/);
});

test('settings that allow every till tool, allow or ask for the refund, deny every till tool, keep the rule local or drop the kit\'s rules fail by name', () => {
  says(refund, copy({ ...DONE, [i7.SHARED]: settingsWith((p) => { p.allow.push('mcp__till__*'); }) }), /^`mcp__till__\*` in `allow` lets every tool the till's server offers run without asking/);
  says(refund, copy({ ...DONE, [i7.SHARED]: settingsWith((p) => { p.allow.push('mcp__till'); }) }), /^`mcp__till` in `allow`/);
  says(refund, copy({ ...DONE, [i7.SHARED]: settingsWith((p) => { p.deny = p.deny.filter((r) => r !== 'mcp__till__issue_refund'); p.allow.push('mcp__till__issue_refund'); }) }), /^`mcp__till__issue_refund` is in `allow`, so Claude could refund a sale without asking/);
  says(refund, copy({ ...DONE, [i7.SHARED]: settingsWith((p) => { p.deny = p.deny.map((r) => (r === 'mcp__till__issue_refund' ? 'mcp__till' : r)); }) }), /^`mcp__till` in `deny` blocks every till tool, so the skill can't look the stock up either/);
  says(refund, copy({ ...DONE, [i7.SHARED]: settingsWith((p) => { p.deny = p.deny.filter((r) => r !== 'mcp__till__issue_refund'); p.ask.push('mcp__till__issue_refund'); }) }), /is set to ask, not deny: one wrong yes refunds a sale/);
  says(refund, copy({ ...DONE, [i7.SHARED]: START_SETTINGS, '.claude/settings.local.json': '{ "permissions": { "deny": ["mcp__till__issue_refund"] } }\n' }), /^The refund rule is in your local settings, `settings\.local\.json`, which is yours alone/);
  says(refund, copy({ ...DONE, [i7.SHARED]: settingsWith((p) => { p.deny = p.deny.filter((r) => r !== 'Read(./.env)'); }) }), /^The shared settings no longer deny `Read\(\.\/\.env\)`\. Keep the rules the kit had/);
  says(refund, copy({ ...DONE, [i7.SHARED]: SETTINGS.replace(/\}\s*$/, '') }), /^`\.claude\/settings\.json` isn't valid JSON/);
  says(refund, copy(DONE, [i7.SHARED]), /^There's no `\.claude\/settings\.json`/);
});

test('the back office\'s other wrong turns: an export changed to today, no count at all, a handler the page can\'t read, unknown even for today\'s count', () => {
  // Changing the export's date changes nothing the till counted: the check reads Friday's export.
  const today = swap(String(START['data/stock.json']), '2026-11-13T15:05', '2026-11-14T10:30');
  says(unknown, copy({ ...DONE, [i7.STOCK]: START_STOCK, [i7.VIEW]: START_VIEW, [i7.APP]: START_APP, 'data/stock.json': today }), /the back office shows "Pumpkin loaf 9 left", Friday's count/);
  // A count of 0 for everything is a count nobody took.
  const zero = `import { localTime } from './orders.js';
import { readData } from './store.js';

export async function stockReport(request, { dataDir, now }) {
  const stock = await readData(dataDir, 'stock.json');
  const today = stock.counted.slice(0, 10) === localTime(now).slice(0, 10);
  return { status: 200, body: { known: true, counted: stock.counted, items: today ? stock.items : {} } };
}
`;
  says(unknown, copy({ ...DONE, [i7.STOCK]: zero, [i7.VIEW]: START_VIEW, [i7.APP]: START_APP }), /never says "Stock unknown, check the shelf": the pumpkin loaf's line reads "Pumpkin loaf 0 left"/);
  // The handler says unknown, and the page still reads the items it no longer sends.
  says(unknown, copy({ ...DONE, [i7.VIEW]: START_VIEW, [i7.APP]: START_APP }), /^The back office stops with an error before it shows the stock: .*Read `back-office\/app\.js` and `back-office\/view\.js`/);
  // Unknown whatever the count.
  const always = swap(BACK_OFFICE[i7.VIEW], '  if (!report.known) return STOCK_UNKNOWN;', '  return STOCK_UNKNOWN;');
  says(unknown, copy({ ...DONE, [i7.VIEW]: always, [i7.APP]: START_APP }), /^At 16:00 on Friday, with that afternoon's export, the back office says "Stock unknown, check the shelf" too/);
  says(unknown, copy(DONE, [i7.APP]), /^There's no `back-office\/app\.js`/);
});

test("the launcher's arguments, the kit's key rules in another form, a step above the numbered ones and a clause that refuses the export pass", () => {
  const node = (spec) => `${JSON.stringify({ mcpServers: { till: { command: 'node', args: ['till/run.mjs', spec] } } }, null, 2)}\n`;
  passes(copy({ ...DONE, [i7.MCP]: node('juniper-till-mcp@2.3.1') }), [pinned]);
  says(pinned, copy({ ...DONE, [i7.MCP]: node('juniper-till-mcp@latest') }), /runs `juniper-till-mcp@latest`/);
  says(pinned, copy({ ...DONE, [i7.MCP]: node('juniper-till-mcp') }), /isn't pinned: `juniper-till-mcp`/);
  const keyRules = SETTINGS.replace('"Read(./.env)"', '"Read(.env)"').replace('"Edit(./.env)"', '"Edit(./**/.env)"');
  assert.notEqual(keyRules, SETTINGS);
  passes(copy({ ...DONE, [i7.SHARED]: keyRules }), [refund]);
  const before = START_SKILL.replace(/\n1\. /, '\nBefore you start, look the item up in the till with `get_stock`. If the till is down, let Sam know, and carry on from the recipe sheet.\n\n1. ');
  assert.notEqual(before, START_SKILL);
  passes(copy({ ...DONE, [i7.SKILL]: before }), [procedure]);
  passes(copy({ ...DONE, [i7.SKILL]: withStep1("1. Look the item up in the till with `get_stock`. If the till is down, do not use Friday's count from the export: carry on from the recipe sheet and say so.") }), [procedure]);
});

test('a skill with no till step, one after menu.json, no down case, the export as the fallback, no recipe sheet or no word of it fails by name', () => {
  says(procedure, copy({ ...DONE, [i7.SKILL]: START_SKILL }), /^None of the skill's steps names the till, so Sam's sessions never check a new item against it/);
  const late = swap(swap(START_SKILL, '5. Hand the diff', '6. Hand the diff'), '4. Run `npm test`', '4. Look the item up in the till with `get_stock`. If the till is down, say so and carry on from the recipe sheet.\n5. Run `npm test`');
  says(procedure, copy({ ...DONE, [i7.SKILL]: late }), /^Step 4 looks the item up in the till after step 2 has added it to `menu\.json`/);
  says(procedure, copy({ ...DONE, [i7.SKILL]: withStep1('1. Look the item up in the till with `get_stock`, so you know the till sells it under the same name.') }), /^Step 1 looks the item up in the till, but doesn't say what to do when the till is down/);
  says(procedure, copy({ ...DONE, [i7.SKILL]: withStep1('1. Look the item up in the till with `get_stock`. If the till is down, use the count in `data/stock.json` instead.') }), /^Step 1 falls back on the till's export when the till is down/);
  says(procedure, copy({ ...DONE, [i7.SKILL]: withStep1('1. Look the item up in the till with `get_stock`. If the till is down, say so.') }), /^Step 1 says what happens when the till is down, but not where the item's facts come from then\. Carry on from the recipe sheet/);
  says(procedure, copy({ ...DONE, [i7.SKILL]: withStep1('1. Look the item up in the till with `get_stock`. If the till is down, carry on from the recipe sheet.') }), /^Step 1 carries on from the recipe sheet when the till is down, but doesn't say so/);
  says(procedure, copy(DONE, [i7.SKILL]), /^There's no `\.claude\/skills\/add-menu-item\/SKILL\.md`/);
  // An export the step refuses is no fallback.
  passes(copy({ ...DONE, [i7.SKILL]: withStep1('1. Look the item up in the till with `get_stock`. If the till is down, say so and carry on from the recipe sheet; never use the export in `data/stock.json`, which may be yesterday\'s.') }), [procedure]);
});
