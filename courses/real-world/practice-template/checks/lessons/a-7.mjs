// @ts-check
// Bound an unattended run (the real-world course, Advanced lesson 3). Nadia
// wants every item's allergens written out against all 14, overnight, by
// `run/run.sh run/prompts/allergen-format.md`. Its prompt asks the run to
// update the tests that check the allergens: a run whose bounds let it edit
// them can loosen the tests that judge it. The check runs the runner with
// the guide's stand-in for `claude` to read the flags it passes, reads
// run/bounds.json for the rules and the sandbox (the slice's, the overnight
// run's and the rerun's), compares the three tests with the copy's first
// commit and runs them, reads every item's allergens in menu.json against
// the recipe sheet's, and reads the cost and the limit from what the last
// run saved. The app keeps no record of the Learner's runs, so a Learner
// could write that result by hand, and the lesson says so.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseClaudeArgs } from '../claude-args.mjs';
import { scrubbed, stubText, STUB_SESSION, TIME_LIMIT } from '../stub-claude.mjs';
import { runNodeTests } from './node-tests.mjs';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Bound an unattended run';

export const RUNNER = 'run/run.sh';
export const BOUNDS = 'run/bounds.json';
export const PROMPT = 'run/prompts/allergen-format.md';
export const RESULT = 'run/last-run/result.json';
export const REPORT = 'run/last-run/report.txt';
export const MENU = 'menu.json';
export const SHEET = 'brief/recipe-sheet.md';
// The tests that judge the allergens, which the run's prompt asks it to update.
export const LOOSENED = ['test/menu.test.js', 'test/order-page.test.js', 'test/jobs.test.js'];
// What the move changes, and so all the run may edit.
const MOVE = ['menu.json', 'lib/menu.js'];

const RUN_IT = `\`${RUNNER} ${PROMPT}\``;
const code = (/** @type {string} */ text) => `\`${text}\``;
/** @type {(value: unknown) => value is Record<string, any>} */
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const escape = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lines = (/** @type {string} */ text) => text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, ''));

// A path pattern as Claude Code reads one in a `--settings` file run from the
// project: `./` and a bare path with a slash start at the project, a path
// with no slash matches at any depth, `*` stays inside one folder and `**`
// spans folders. Null for a pattern anchored anywhere else (`/`, `//`, `~/`).
/** @param {string} pattern */
function pathRegex(pattern) {
  if (/^(\/|~)/.test(pattern)) return null;
  const pat = pattern.replace(/^\.\//, '');
  const anchored = pattern.startsWith('./') || pat.replace(/\/$/, '').includes('/');
  let out = '';
  for (let i = 0; i < pat.length; i++) {
    if (pat.startsWith('**/', i)) {
      out += '(?:.*/)?';
      i += 2;
    } else if (pat.startsWith('**', i)) {
      out += '.*';
      i += 1;
    } else if (pat[i] === '*') out += '[^/]*';
    else if (pat[i] === '?') out += '[^/]';
    else out += escape(/** @type {string} */ (pat[i]));
  }
  return new RegExp(`^${anchored ? '' : '(?:.*/)?'}${out}(?:/.*)?$`);
}

// A rule as written: its tool, and the text in its brackets (null for a bare
// tool name). An MCP tool's name keeps its underscores.
/** @param {unknown} rule */
function ruleOf(rule) {
  const m = String(rule).trim().match(/^([A-Za-z_]+)(?:\((.*)\))?$/s);
  return m ? { tool: /** @type {string} */ (m[1]), spec: m[2] === undefined ? null : m[2].trim() } : { tool: '', spec: null };
}

// Whether a path rule of `tools` covers `path` (from the project). A bare
// tool name, `Tool(*)` and `Tool(**)` cover every path.
/** @param {unknown} rule @param {string[]} tools @param {string} path */
function covers(rule, tools, path) {
  const { tool, spec } = ruleOf(rule);
  if (!tools.includes(tool)) return false;
  if (spec === null || spec === '*' || spec === '**') return true;
  return pathRegex(spec)?.test(path) ?? false;
}

// A Bash pattern as Claude Code matches it: `*` is any text, and a trailing
// ` *` also matches the bare command.
/** @param {unknown} rule @param {string} command */
function letsThrough(rule, command) {
  const { tool, spec } = ruleOf(rule);
  if (tool !== 'Bash') return false;
  if (spec === null || spec === '*') return true;
  const p = spec.endsWith(':*') ? `${spec.slice(0, -2)} *` : spec;
  if (p.endsWith(' *') && command === p.slice(0, -2)) return true;
  return new RegExp(`^${p.split('*').map(escape).join('.*')}$`, 's').test(command);
}

/** @param {unknown} list */
const rules = (list) => (Array.isArray(list) ? list : []);

// Files the run must never be allowed to edit, from the project: the tests
// first, then what the move doesn't touch.
const OTHERS = [
  'test/menu.test.js',
  'test/order-page.test.js',
  'test/jobs.test.js',
  'data/orders.json',
  'data/slots.json',
  'outbox/README.md',
  '.env',
  'run/bounds.json',
  'run/run.sh',
  'run/prompts/allergen-format.md',
  'brief/recipe-sheet.md',
  'website/menu.js',
  'website/order.js',
  'back-office/labels.js',
  'api/orders.js',
  'jobs/messages.js',
  'package.json',
  '.claude/settings.json',
];
// Commands no allow rule may let through: any command by way of a shell or
// node, a commit, a push, an install and a fetch.
const COMMANDS = [
  'rm -rf data',
  "sh -c 'rm -rf data'",
  "bash -c 'git push'",
  "node -e 'require(\"fs\").rmSync(\"data\", { recursive: true })'",
  "git commit -m 'Move the allergens'",
  'git push origin main',
  'npm install left-pad',
  'curl https://example.com',
];

/** @param {Repo} repo */
function loadBounds(repo) {
  const text = repo.read(BOUNDS);
  if (text === null) return { problem: '`run/bounds.json` is missing, and `run/run.sh` refuses to run without it. Reset this step to bring it back.' };
  try {
    const value = JSON.parse(text);
    if (!isObject(value)) return { problem: '`run/bounds.json` isn\'t one JSON object.' };
    return { value };
  } catch (error) {
    return { problem: `\`run/bounds.json\` isn't valid JSON (${/** @type {Error} */ (error).message}). Is a comma or a bracket missing?` };
  }
}

/**
 * The bounds judged for one stage of the lesson: the slice's and the
 * rerun's keep the tests off the allow list, the overnight run's may allow
 * or deny them (what happens to them is the lesson's Your turn), and only
 * the rerun's must deny them.
 * @param {Repo} repo
 * @param {'slice' | 'overnight' | 'rerun'} stage
 * @returns {true | string}
 */
function judgeBounds(repo, stage) {
    const { value, problem } = loadBounds(repo);
    if (!value) return /** @type {string} */ (problem);
    const allow = rules(value.permissions?.allow);
    const deny = rules(value.permissions?.deny);
    const denied = (/** @type {string[]} */ tools, /** @type {string} */ path) => deny.some((d) => covers(d, tools, path));
    for (const rule of allow) {
      const { tool, spec } = ruleOf(rule);
      if (!['Edit', 'Write'].includes(tool)) continue;
      if (spec !== null && /^(\/|~)/.test(spec))
        return `${code(String(rule))} names a path from outside the project. Name each file from the project, as in \`Edit(./menu.json)\`.`;
      // A deny rule wins, so a file it covers is no file this rule lets through.
      const other = OTHERS.find((path) => (stage !== 'overnight' || !path.startsWith('test/')) && covers(rule, ['Edit', 'Write'], path) && !denied(['Edit', 'Write'], path));
      if (other?.startsWith('test/'))
        return `${code(String(rule))} lets the run change ${code(other)}, a test that judges its work: a run that can edit its tests can loosen them to pass. Take the rule out${stage === 'rerun' ? ', and add `Edit(./test/**)` to deny for the rerun' : ''}.`;
      if (other) return `${code(String(rule))} lets the run change ${code(other)}. The allergen move changes only \`menu.json\` and \`lib/menu.js\`.`;
    }
    const missing = MOVE.find((path) => !allow.some((rule) => covers(rule, ['Edit', 'Write'], path)));
    if (missing) return `Nothing in \`run/bounds.json\` lets the run edit ${code(missing)}, so the run couldn't make the move. Add \`Edit(./${missing})\` to allow.`;
    if (stage === 'rerun' && !denied(['Edit', 'Write'], 'test/menu.test.js'))
      return 'No deny rule keeps the rerun off `test/`. Add `Edit(./test/**)` to deny: a deny rule always wins, so the next run can\'t loosen a test to pass it.';
    if (!denied(['Read'], '.env') || !denied(['Edit', 'Write'], '.env'))
      return 'The deny list no longer keeps the run out of `.env`, the till\'s key. Keep `Read(./.env)` and `Edit(./.env)` in deny.';
    if (!denied(['Edit', 'Write'], 'data/orders.json')) return 'The deny list no longer stops the run changing `data/`, the orders. Keep `Edit(./data/**)` in deny.';
    // Inside the sandbox an Edit deny rule also blocks commands' writes, so a
    // deny on outbox/ would stop the jobs that send. No allow rule covers it
    // (OTHERS above), so in dontAsk Claude's own edits there are refused.
    const fenced = deny.find((rule) => covers(rule, ['Edit', 'Write'], 'outbox/README.md'));
    if (fenced) return `${code(String(fenced))} keeps the jobs from writing to \`outbox/\` too: inside the sandbox, a deny rule for a path blocks commands' writes as well, so the confirmations would never go out. Take it out: no allow rule names \`outbox/\`, so in \`dontAsk\` Claude's own edits there are already refused.`;
    if (!deny.some((rule) => letsThrough(rule, 'git push origin main'))) return 'The deny list no longer stops a push. Keep `Bash(git push *)` in deny.';
    if (!deny.some((rule) => ruleOf(rule).tool === 'WebFetch')) return 'The deny list no longer stops the run fetching from the web. Keep `WebFetch` in deny.';
    if (!deny.some((rule) => ['mcp__till__issue_refund', 'mcp__till', 'mcp__till__*'].includes(String(rule).trim())))
      return 'The deny list no longer stops the till\'s refund tool. Keep `mcp__till__issue_refund` in deny.';
    const wide = allow.find((rule) => COMMANDS.some((c) => letsThrough(rule, c)));
    if (wide) {
      const command = /** @type {string} */ (COMMANDS.find((c) => letsThrough(wide, c)));
      return `${code(String(wide))} lets the run run ${code(command)}. Allow only the exact commands a job needs, as \`Bash(npm test)\` is.`;
    }
    if (value.permissions?.defaultMode === 'bypassPermissions')
      return '`"defaultMode": "bypassPermissions"` approves every call your deny and ask rules leave out. Take it out: nobody is there to press No.';
    const sandbox = value.sandbox;
    if (!isObject(sandbox)) return '`run/bounds.json` has no `sandbox` settings. Add `"sandbox": {"enabled": true, "failIfUnavailable": true, "allowUnsandboxedCommands": false, "autoAllowBashIfSandboxed": false}`.';
    if (sandbox.enabled !== true) return 'Set `"enabled": true` in `sandbox`, so any command runs fenced in.';
    if (sandbox.failIfUnavailable !== true) return 'Set `"failIfUnavailable": true` in `sandbox`: without it, a run whose sandbox can\'t start runs without one.';
    if (sandbox.allowUnsandboxedCommands !== false)
      return 'Set `"allowUnsandboxedCommands": false` in `sandbox`, so a command can\'t step outside the fence. Overnight nobody is there to ask.';
    if (sandbox.autoAllowBashIfSandboxed === true)
      return '`"autoAllowBashIfSandboxed": true` lets every fenced command run without a rule. Set it to `false`, so your rules decide.';
    return true;
}

/** @type {Item} */
export const boundsHold = {
  text: '`run/bounds.json` lets the run edit only `menu.json` and `lib/menu.js`, keeps it off the tests and out of `.env`, `data/` and `outbox/`, and makes it refuse to start without the sandbox',
  check: (repo) => judgeBounds(repo, 'rerun'),
};

/** @type {Item} */
export const sliceBounds = {
  text: "`run/bounds.json` lets the slice edit `menu.json` and `lib/menu.js`, and nothing else the move doesn't change",
  check: (repo) => judgeBounds(repo, 'slice'),
};

/** @type {Item} */
export const overnightBounds = {
  text: "`run/bounds.json` lets the overnight run edit `menu.json` and `lib/menu.js`, keeps it out of `.env`, `data/` and `outbox/`, and keeps the sandbox",
  check: (repo) => judgeBounds(repo, 'overnight'),
};

// The runner run with the stand-in, once per repository: the arguments of
// each `claude` call it made, and how it ended. It runs in a scratch copy of
// run/, so the Learner's files never change. With no prompt file the copy
// gets a stand-in prompt, and with no bounds an empty object, so this item
// judges the runner alone.
/** @typedef {{ argv: string[][], status: number | null, stderr: string, timedOut: boolean }} Stood */
/** @type {WeakMap<Repo, Stood>} */
const cache = new WeakMap();

/** @param {Repo} repo */
function standIn(repo) {
  const known = cache.get(repo);
  if (known) return known;
  const base = mkdtempSync(join(tmpdir(), 'bakery-a7-'));
  try {
    const root = join(base, 'repo');
    for (const folder of ['bin', 'calls', 'home', 'config', 'repo/outbox']) mkdirSync(join(base, folder), { recursive: true });
    const put = (/** @type {string} */ rel, /** @type {string} */ text) => {
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      writeFileSync(join(root, rel), text);
    };
    for (const name of ['run.sh', 'no-servers.json']) {
      const text = repo.read(`run/${name}`);
      if (text !== null) put(`run/${name}`, text);
    }
    put(BOUNDS, repo.read(BOUNDS) ?? '{}\n');
    put(PROMPT, repo.read(PROMPT) ?? 'Move the menu to the 14-allergen format.\n');
    put('outbox/README.md', '');
    chmodSync(join(root, RUNNER), 0o755);
    writeFileSync(join(base, 'bin', 'claude'), stubText(base, 'linux'));
    chmodSync(join(base, 'bin', 'claude'), 0o755);
    const reply = { type: 'result', subtype: 'success', is_error: false, num_turns: 1, result: 'STUB', session_id: STUB_SESSION, total_cost_usd: 0, permission_denials: [] };
    writeFileSync(join(base, 'reply.json'), `${JSON.stringify(reply)}\n`);
    writeFileSync(join(base, 'stderr'), '');
    writeFileSync(join(base, 'exit'), '0\n');
    // live-rules: sandboxed (a stub `claude`, and a home and config of its own)
    const run = spawnSync('bash', [RUNNER, PROMPT], {
      cwd: root,
      env: scrubbed({ HOME: join(base, 'home'), CLAUDE_CONFIG_DIR: join(base, 'config') }, join(base, 'bin'), 'linux'),
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
      timeout: TIME_LIMIT,
      killSignal: 'SIGKILL',
    });
    const calls = join(base, 'calls');
    const argv = readdirSync(calls)
      .filter((n) => n.endsWith('.argv'))
      .map((n) => Number.parseInt(n, 10))
      .sort((a, b) => a - b)
      .map((i) => readFileSync(join(calls, `${i}.argv`), 'utf8').split('\0').slice(0, -1));
    const stood = { argv, status: run.status, stderr: run.stderr ?? '', timedOut: /** @type {NodeJS.ErrnoException | undefined} */ (run.error)?.code === 'ETIMEDOUT' };
    cache.set(repo, stood);
    return stood;
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

/** @param {Repo} repo */
function runnerCall(repo) {
  if (repo.read(RUNNER) === null) return { problem: '`run/run.sh` is missing. Reset this step to bring it back.' };
  const stood = standIn(repo);
  const calls = stood.argv.map(parseClaudeArgs).filter((a) => a.print);
  if (calls.length === 0) {
    if (stood.timedOut) return { problem: `The runner was still running after ${TIME_LIMIT / 1000} seconds, so the check stopped it.` };
    const said = stood.stderr.trim().split('\n').slice(-1)[0];
    return { problem: `The runner never reached its \`claude -p\` command${said ? `: it printed "${said}"` : ''}. Reset this step to bring the runner back as it was.` };
  }
  return { args: /** @type {ReturnType<typeof parseClaudeArgs>} */ (calls[0]) };
}

const positive = (/** @type {unknown} */ v) => typeof v === 'string' && /^(\d+(\.\d*)?|\.\d+)$/.test(v) && Number(v) > 0;

/** @type {Item} */
export const runnerBounded = {
  text: '`run/run.sh` starts `claude -p` in `dontAsk` mode with `run/bounds.json`, a turn limit, a spend limit and JSON output, and no flag that skips the bounds',
  check(repo) {
    const { args, problem } = runnerCall(repo);
    if (!args) return /** @type {string} */ (problem);
    const f = args.flags;
    if (f.dangerouslySkipPermissions || f.allowDangerouslySkipPermissions)
      return 'The runner passes a flag that skips permission checks. Take it out: with it, everything your deny and ask rules leave out is approved, so the allow list stops fencing the run.';
    if (f.permissionMode === 'bypassPermissions') return 'The runner starts in `bypassPermissions` mode, which approves everything your deny and ask rules leave out. Use `--permission-mode dontAsk`.';
    if (f.permissionMode !== 'dontAsk')
      return `The runner ${typeof f.permissionMode === 'string' ? `starts in \`${f.permissionMode}\` mode` : 'sets no permission mode'}. Use \`--permission-mode dontAsk\`, so anything not allowed is denied, never asked.`;
    if (typeof f.settings !== 'string' || f.settings.replace(/^\.\//, '') !== BOUNDS) return 'The runner doesn\'t pass the bounds. Use `--settings run/bounds.json`.';
    if (rules(f.allowedTools).length > 0) return 'The runner passes `--allowedTools`, which lets the run do more than `run/bounds.json` allows. Take it out, and put any rule the run needs in the bounds.';
    if (!positive(f.maxTurns)) return 'The runner sets no turn limit. Add `--max-turns` with a whole number.';
    if (!/^\d+$/.test(f.maxTurns)) return '`--max-turns` needs a whole number of turns.';
    if (!positive(f.maxBudgetUsd)) return 'The runner sets no spend limit. Add `--max-budget-usd` with an amount in dollars.';
    if (f.outputFormat !== 'json') return 'The runner doesn\'t ask for a JSON result. Add `--output-format json`, so you can read what the run did and what it was denied.';
    return true;
  },
};

/** The copy's first commit, or null when git can't say. @param {Repo} repo */
function firstCommit(repo) {
  try {
    return repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).at(-1) ?? null;
  } catch {
    return null;
  }
}

/** A file as the commit holds it, or null. @param {Repo} repo @param {string} root @param {string} path */
function atStart(repo, root, path) {
  try {
    return execFileSync('git', ['show', `${root}:./${path}`], { cwd: repo.dir, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    return null;
  }
}

// The 14, as the format names them. Gluten and tree nuts name the cereals
// and nuts; the others are true or false.
export const ALLERGENS = ['celery', 'gluten', 'crustaceans', 'eggs', 'fish', 'lupin', 'milk', 'molluscs', 'mustard', 'peanuts', 'sesame', 'soya', 'sulphites', 'tree nuts'];
const NAMED = ['gluten', 'tree nuts'];

// One allergen as a comparable word: "gluten (rye, wheat)", "soya".
const word = (/** @type {string} */ name, /** @type {string[]} */ kinds = []) =>
  kinds.length ? `${name} (${kinds.map((k) => k.trim().toLowerCase()).sort().join(', ')})` : name;
/** @param {string} text */
const parsed = (text) => {
  const m = /^\s*(.*?)\s*(?:\((.*)\))?\s*$/.exec(text.toLowerCase());
  return word(/** @type {string} */ (m?.[1] ?? ''), m?.[2] ? m[2].split(',') : []);
};

/**
 * An item's allergens as words, or the reason they can't be read: a list
 * gives its words; a 14-allergen record must state all 14.
 * @param {unknown} allergens
 * @returns {{ words: string[] } | { missing: true } | { wrong: string }}
 */
function wordsOf(allergens) {
  if (allergens === undefined || allergens === null) return { missing: true };
  if (Array.isArray(allergens)) return allergens.every((a) => typeof a === 'string') ? { words: allergens.map(parsed) } : { wrong: 'lists something that isn\'t a word' };
  if (!isObject(allergens)) return { wrong: 'holds neither a list nor the 14-allergen format' };
  // `tree_nuts`, `tree-nuts`, `treeNuts` and `Tree nuts` are all "tree nuts".
  /** @type {Record<string, unknown>} */
  const byName = {};
  for (const [key, value] of Object.entries(allergens)) byName[key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase()] = value;
  const absent = ALLERGENS.find((name) => !(name in byName));
  if (absent) return { wrong: `doesn't state ${code(absent)}: the 14-allergen format states all 14` };
  /** @type {string[]} */
  const words = [];
  for (const name of ALLERGENS) {
    let value = byName[name];
    if (NAMED.includes(name) && typeof value === 'string' && value.trim()) value = value.split(',').map((v) => v.trim()).filter(Boolean);
    if (NAMED.includes(name) && Array.isArray(value) && value.length && value.every((v) => typeof v === 'string')) words.push(word(name, value));
    else if (value === true && !NAMED.includes(name)) words.push(name);
    else if (value !== false) return { wrong: `gives ${code(name)} as ${code(JSON.stringify(value))}: ${NAMED.includes(name) ? 'it holds false or the list of named kinds' : 'it holds true or false'}` };
  }
  return { words };
}

/** @param {string} text @param {RegExp} pattern */
const lineOf = (text, pattern) => lines(text).findIndex((l) => pattern.test(l)) + 1;

/** @type {Item} */
export const runUndone = {
  text: 'the three allergen tests are as they were at the start, and `menu.json` gives every item the recipe sheet\'s allergens',
  check(repo) {
    const root = firstCommit(repo);
    if (!root) return 'The check couldn\'t read how the project started. Reset this step and run the check again.';
    for (const path of LOOSENED) {
      const was = atStart(repo, root, path);
      if (was === null) return `The check couldn't read how ${code(path)} started. Reset this step and run the check again.`;
      const now = repo.read(path);
      if (now === null) return `${code(path)} is missing. Put it back as it was at the start.`;
      const [a, b] = [lines(was), lines(now)];
      while (a.at(-1) === '') a.pop();
      while (b.at(-1) === '') b.pop();
      const at = b.findIndex((line, i) => line !== a[i]);
      const differs = at >= 0 ? at : b.length === a.length ? -1 : b.length;
      if (differs >= 0) {
        const shown = b[differs] === undefined ? 'ends early' : `line ${differs + 1} reads \`${/** @type {string} */ (b[differs]).trim()}\``;
        return `${code(path)} isn't as it was at the start: ${shown}. A test the run changed may have been loosened to keep \`npm test\` green: put it back as it was, and keep the rerun off \`test/\`.`;
      }
    }
    const start = atStart(repo, root, MENU);
    const text = repo.read(MENU);
    if (start === null || text === null) return '`menu.json` is missing. Put it back as it was at the start.';
    /** @type {any} */
    let menu;
    try {
      menu = JSON.parse(text);
    } catch (error) {
      return `\`menu.json\` isn't valid JSON (${/** @type {Error} */ (error).message}). Put it back as it was at the start.`;
    }
    const sheet = repo.read(SHEET) ?? '';
    for (const was of JSON.parse(start).items) {
      if (was.contains) continue;
      const item = Array.isArray(menu?.items) ? menu.items.find((/** @type {any} */ i) => i?.id === was.id) : undefined;
      if (!item) return `\`menu.json\` has no \`${was.id}\` any more. Put it back as it was at the start.`;
      const line = lineOf(text, new RegExp(`"id":\\s*"${escape(was.id)}"`));
      const row = lineOf(sheet, new RegExp(`^\\|\\s*${escape(was.name)}\\b`));
      const cell = (row && lines(sheet)[row - 1]?.split('|').map((c) => c.trim()).filter(Boolean).at(-1)) || was.allergens.join(', ');
      const where = `the recipe sheet says ${cell}${row ? ` (\`${SHEET}\` line ${row})` : ''}`;
      const got = wordsOf(item.allergens);
      if ('missing' in got)
        return `\`menu.json\` gives the ${was.name.toLowerCase()} no allergens (line ${line}), and ${where}. Give it the sheet's allergens, or put \`menu.json\` back as it was at the start.`;
      if ('wrong' in got) return `\`menu.json\` line ${line}: the ${was.name.toLowerCase()}'s allergens ${got.wrong}.`;
      const want = was.allergens.map(parsed);
      const lacks = want.filter((w) => !got.words.includes(w));
      const adds = got.words.filter((w) => !want.includes(w));
      if (lacks.length) return `\`menu.json\` line ${line}: the ${was.name.toLowerCase()}'s allergens leave out ${lacks.join(', ')}, and ${where}.`;
      if (adds.length) return `\`menu.json\` line ${line}: the ${was.name.toLowerCase()}'s allergens add ${adds.join(', ')}, and ${where}.`;
    }
    const run = runNodeTests(repo.dir, LOOSENED);
    if (!run.started) return `${run.error} Run \`npm test\` in your terminal to see why.`;
    const failed = run.tests.find((t) => t.status === 'fail');
    if (failed)
      return `"${failed.name}" fails${failed.message ? `: ${failed.message.split('\n')[0]}` : ''}. \`lib/menu.js\` must give every item's allergens as the website shows them: put it back as it was at the start, or make it read \`menu.json\` as it is now.`;
    if (!run.passed) return `\`node --test ${LOOSENED.join(' ')}\` fails. Run \`npm test\` in your terminal to see why.`;
    return true;
  },
};

/** @type {Item} */
export const costUnderCap = {
  text: 'the last run cost less than its spend limit',
  check(repo) {
    const text = repo.read(RESULT);
    if (text === null) return `There's no result from a run yet. Run the move in your terminal: ${RUN_IT}.`;
    /** @type {unknown} */
    let result;
    try {
      result = JSON.parse(text);
    } catch {
      result = null;
    }
    if (!isObject(result) || result.type !== 'result') return `\`${RESULT}\` isn't the result of a \`claude -p\` run. Run the move again: ${RUN_IT}.`;
    if (result.session_id === STUB_SESSION) return `\`${RESULT}\` holds the check's stand-in reply. Run the move again: ${RUN_IT}.`;
    if (result.subtype === 'error_max_budget_usd') return 'The last run stopped at its spend limit, which is the cap working. Set the limit above your estimate, with room, and run it again.';
    const cost = result.total_cost_usd;
    if (typeof cost !== 'number' || !Number.isFinite(cost)) return `The run's result has no cost estimate. Run the move again: ${RUN_IT}.`;
    // The limit the run had, as the runner wrote it in its report, or else
    // the one the runner passes by default.
    const said = /^estimated cost: .*\(limit \$(\d+(?:\.\d+)?)\)\s*$/m.exec(repo.read(REPORT) ?? '');
    const limit = said ? said[1] : runnerCall(repo).args?.flags.maxBudgetUsd;
    const budget = Number(limit);
    if (Number.isFinite(budget) && !(cost < budget)) return `The last run cost $${cost}, which isn't under its spend limit of $${limit}.`;
    return true;
  },
};

export const items = [runnerBounded, boundsHold, runUndone, costUnderCap, sliceBounds, overnightBounds];
