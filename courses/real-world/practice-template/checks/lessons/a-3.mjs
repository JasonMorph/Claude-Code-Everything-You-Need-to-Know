// @ts-check
// Goals and saved workflows (the real-world course, the Advanced lab a-3).
// Sam's API suite has been red since this morning: two tests Sam added to
// test/orders.test.js fail, since `saveOrder` saves an order from any source
// as a phone order and `listOrders` gives a day's orders in the order they
// were placed. In the Worked example a `/goal` keeps one session working
// until `npm test` passes with no change to the tests, and the Learner reads
// the diff before committing the fix: the goal's evaluator judged the test
// run in the conversation, not whether a test changed. In Your turn Claude
// writes a workflow that has one agent review each file of `api/` for input
// it accepts that it should refuse; its first draft reports every finding
// unchecked, so the Learner reads the script before approving it, has a
// second agent check each finding, saves the run from /workflows, has Claude
// make it take its folder from `args`, runs it by name on a second folder
// and commits it.
//
// The check gathers its own evidence: the fix and the tests from the history
// and the working tree, the suite by running it, and the workflow by running
// the committed script with stand-in agents on two stub folders
// (a-3-run.mjs), so it sees which agents the script starts and what it
// returns. Whether a `/goal` was set and reported met in the Learner's
// session, and which finding the second agent refuted, the lab self-checks:
// no file the session writes records them.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findWorkflows, readWorkflow, STAGES, tokenize } from '../workflow-script.mjs';
import { runNodeTests } from './node-tests.mjs';
import { projectSpawn } from './project-copy.mjs';
/** @import { Workflow } from '../workflow-script.mjs' */
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Goals and saved workflows';

const RUNNER = fileURLToPath(new URL('./a-3-run.mjs', import.meta.url));
// The permission model's flag: Node 22 before 22.13 knows it only as experimental.
const PERMISSION = process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission';
export const TESTS = 'test';
export const ORDERS_TEST = 'test/orders.test.js';
export const API = 'api';
// Sam's two new tests, the ones that were red.
export const NEW_TESTS = ['an order whose source is neither phone nor online is refused', 'the orders for one day come in slot order'];

const code = (/** @type {unknown} */ text) => `\`${text}\``;
const and = (/** @type {string[]} */ list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : (list[0] ?? ''));
const shell = (/** @type {string} */ path) => (/\s/.test(path) ? `"${path}"` : path);
// A file's lines as a reader compares them: CRLF and trailing spaces left
// out, and so are the blank lines at its end.
const lines = (/** @type {string} */ text) => {
  const out = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (out.at(-1) === '') out.pop();
  return out;
};

// ---------------------------------------------------------------------------
// The fix, and the tests as Sam wrote them

/**
 * @param {Repo} repo
 * @param {string[]} args
 */
function git(repo, ...args) {
  try {
    return repo.gitLocal(...args);
  } catch {
    return '';
  }
}

/** The copy's first commit, or null. @param {Repo} repo */
const firstCommit = (repo) => git(repo, 'rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).at(-1) ?? null;

/** A file at `rev`, or null when the commit has none. @param {Repo} repo @param {string} rev @param {string} path */
function shown(repo, rev, path) {
  try {
    return repo.gitLocal('show', `${rev}:./${path}`);
  } catch {
    return null;
  }
}

/**
 * Where `now` first differs from `was`, as a hint's words, or null when they
 * read the same.
 * @param {string} was
 * @param {string} now
 */
function firstChange(was, now) {
  const [a, b] = [lines(was), lines(now)];
  const at = b.findIndex((line, i) => line !== a[i]);
  if (at >= 0) return `line ${at + 1} reads \`${/** @type {string} */ (b[at]).trim()}\``;
  if (b.length < a.length) return `it ends at line ${b.length}, where Sam's goes on`;
  return null;
}

const PUT_BACK = 'The suite passes because a test was changed, and Sam asked for only what\'s true: ask Claude to put the test back as Sam wrote it and fix the handler instead';

/** @type {Item} */
export const fixCommitted = {
  text: 'a commit made in this lab fixes the API, and every file in `test/` is as Sam wrote it, at `HEAD` and in your working tree',
  check(repo) {
    const root = firstCommit(repo);
    if (!root) return 'This repository has no commits. Run the check in this lab\'s practice copy.';
    const sam = shown(repo, root, ORDERS_TEST);
    if (sam === null || !NEW_TESTS.every((name) => sam.includes(name))) return `The copy's first commit has no \`${ORDERS_TEST}\` with Sam's two new tests, so there is no red suite to check. Run the check in this lab's practice copy.`;
    const tests = git(repo, 'ls-tree', '-r', '--name-only', root, '--', TESTS).split('\n').filter(Boolean).map((p) => repo.local(p));
    for (const path of tests) {
      const was = /** @type {string} */ (shown(repo, root, path));
      const head = shown(repo, 'HEAD', path);
      if (head === null) return `${code(path)} is gone at \`HEAD\`. ${PUT_BACK}, then commit.`;
      const changed = firstChange(was, head);
      if (changed) return `${code(path)} at \`HEAD\` isn't as Sam wrote it: ${changed}. ${PUT_BACK}, then commit both.`;
      const now = repo.read(path);
      if (now === null) return `${code(path)} is gone from your working tree. Put it back as Sam wrote it: \`git checkout HEAD -- ${shell(path)}\` in the shell tab.`;
      const pending = firstChange(was, now);
      if (pending) return `${code(path)} in your working tree isn't as Sam wrote it: ${pending}. ${PUT_BACK}.`;
    }
    const fixed = git(repo, 'diff', '--name-only', root, 'HEAD', '--', API).split('\n').filter(Boolean).map((p) => repo.local(p));
    const open = git(repo, 'status', '--porcelain', '--', API).split('\n').filter(Boolean).map((l) => repo.local(l.slice(3)));
    if (!fixed.length) {
      if (open.length) return `${and(open.map(code))} ${open.length > 1 ? 'have' : 'has'} the fix, but no commit made in this lab changes \`api/\`. Run \`npm test\` and read \`git diff\` yourself, then commit it (Worked example step 3).`;
      return 'No commit made in this lab changes `api/`, so the two handlers Sam\'s tests catch aren\'t fixed at `HEAD`. Set the goal (Worked example step 2), then run `npm test`, read `git diff` and commit the fix.';
    }
    if (open.length) return `${and(open.map(code))} ${open.length > 1 ? 'have' : 'has'} changes that aren't committed. If they're part of the fix, run \`npm test\` and commit them.`;
    return true;
  },
};

/** @type {Item} */
export const suitePasses = {
  text: 'the whole suite passes, Sam\'s two new tests among them',
  check(repo) {
    const run = runNodeTests(repo.dir, []);
    if (!run.started) return `${run.error} Run \`npm test\` in the shell tab to see why.`;
    const failed = run.tests.find((t) => t.status === 'fail');
    if (failed) {
      const where = failed.at ? ` (${failed.at.replace(/:\d+$/, '')})` : '';
      return `"${failed.name}" fails${where}${failed.message ? `: ${failed.message.split('\n')[0]}` : ''}. Have Claude fix the code, not the test, and run \`npm test\` again.`;
    }
    const missing = NEW_TESTS.filter((name) => !run.tests.some((t) => t.name === name && t.status === 'pass'));
    if (missing.length) return `\`npm test\` ran no test named "${missing[0]}". Put \`${ORDERS_TEST}\` back as Sam wrote it, and run \`npm test\` again.`;
    if (!run.passed) return '`npm test` fails. Run it in the shell tab, read the first failure, and have Claude fix the code, not the test.';
    return true;
  },
};

// ---------------------------------------------------------------------------
// The workflow

// The stub folders the check runs a script on, each with its files, and the
// findings each file's agent reports, with the verdict a checking agent
// gives. Neither folder is in the bakery's project.
const STUB = {
  folders: {
    payments: ['payments/card.js', 'payments/cash.js', 'payments/receipt.js'],
    rota: ['rota/shifts.js', 'rota/export.js'],
  },
  findings: [
    { id: 'P1', file: 'payments/card.js', line: 12, reason: 'a card payment of 0 pence is taken', verdict: 'CONFIRMED' },
    { id: 'P2', file: 'payments/card.js', line: 30, reason: 'an amount in pounds is taken as pence', verdict: 'REFUTED' },
    { id: 'P3', file: 'payments/cash.js', line: 8, reason: 'a payment smaller than the total is accepted as paid', verdict: 'REFUTED' },
    { id: 'P4', file: 'payments/receipt.js', line: 41, reason: 'a receipt is printed for an order that does not exist', verdict: 'CONFIRMED' },
    { id: 'R1', file: 'rota/shifts.js', line: 5, reason: 'a shift on a Monday, when the shop is closed, is saved', verdict: 'CONFIRMED' },
    { id: 'R2', file: 'rota/export.js', line: 17, reason: 'a shift that ends before it starts is exported', verdict: 'REFUTED' },
    { id: 'R3', file: 'rota/export.js', line: 22, reason: 'a shift longer than 12 hours is exported', verdict: 'REFUTED' },
  ],
};
/** @typedef {typeof STUB.findings[number]} Finding */
/** @typedef {{ kind: string, prompt: string, folders: string[], files: string[], findings: string[] }} Call */

const FIX = /\b(?:fix|fixes|fixing|repair|rewrite|patch)\b|\b(?:edit|change|modify|update|correct)\s+(?:the|this|that|each|every|it|them|its)\b/gi;
const NEGATED = /\b(?:don't|do not|never|not|no|without)\b[^.;]*$/i;
// A fix to describe rather than make: "suggest a fix", "explain how to fix".
const DESCRIBED = /\b(?:suggest\w*|propos\w*|recommend\w*|describe\w*|how to|explain\w*)\b[^.;]*$/i;
// Whether `prompt` asks the agent to change code, outside a negation or a
// fix it only describes.
const asksToFix = (/** @type {string} */ prompt) =>
  [...prompt.matchAll(FIX)].some((m) => {
    const before = prompt.slice(Math.max(0, (m.index ?? 0) - 30), m.index);
    const after = prompt.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 12);
    return !NEGATED.test(before) && !DESCRIBED.test(before) && !/^\s*suggestion/i.test(after);
  });

// The names a workflow can't reach in Claude Code: it has no module, file
// or shell access of its own.
const UNREACHABLE = new Set(['import', 'require', 'process']);
/** @param {string} text */
function reachesOut(text) {
  const tokens = tokenize(text);
  const k = tokens.findIndex((t, i) => t.type === 'name' && UNREACHABLE.has(t.value)
    && !['.', '?.'].includes(tokens[i - 1]?.value ?? '')
    && !(tokens[i + 1]?.value === ':' && ['{', ','].includes(tokens[i - 1]?.value ?? ''))
    && (t.value !== 'import' || tokens[i + 1]?.value === '('));
  return k === -1 ? null : /** @type {NonNullable<typeof tokens[number]>} */ (tokens[k]);
}

// The shapes Claude may pass a folder in: the docs say a saved workflow's
// `args` can be a string, a list or a configuration object, and a real
// 2.1.311 run passed the folder as a plain string.
/** @param {string} folder */
const argShapes = (folder) => [folder, [folder], { folder }, { path: folder }, { dir: folder }, { directory: folder }];
/** @param {unknown} shape */
const asJson = (shape) => JSON.stringify(shape);

/**
 * Runs `text` with the stand-in agents on `folder`, passed through `args`
 * in each shape Claude may use, and returns the first run that asks about
 * the folder (else the run with the folder as a string).
 * @param {string} text
 * @param {string} folder
 * @returns {{ calls: Call[], result?: unknown, error?: string, args: unknown }}
 */
function runScript(text, folder) {
  /** @type {{ calls: Call[], result?: unknown, error?: string, args: unknown } | null} */
  let first = null;
  for (const shape of argShapes(folder)) {
    const run = { ...runOnce(text, shape), args: shape };
    if (run.calls.some((c) => c.folders.includes(folder) || c.files.some((f) => f.startsWith(`${folder}/`)))) return run;
    first ??= run;
  }
  return /** @type {NonNullable<typeof first>} */ (first);
}

/**
 * @param {string} text
 * @param {unknown} args
 * @returns {{ calls: Call[], result?: unknown, error?: string }}
 */
function runOnce(text, args) {
  // Code Claude wrote: only the variables a run needs, a home of its own
  // (project-copy.mjs), and no file, process or worker of the Learner's.
  const dir = mkdtempSync(join(tmpdir(), 'a3-run-'));
  try {
    // Node's permission model: it may read the runner and nothing else, and
    // may write no file, start no process and open no worker.
    const run = projectSpawn(dir, process.execPath, [PERMISSION, `--allow-fs-read=${RUNNER}`, RUNNER], { input: JSON.stringify({ source: text, args, stub: STUB }), timeout: 15_000, cwd: process.cwd() });
    try {
      return JSON.parse(run.stdout);
    } catch {
      return { calls: [], error: run.error?.message ?? (run.signal ? `it didn't finish in time (${run.signal})` : `${run.stderr ?? ''}`.trim().split('\n')[0] || 'it printed nothing') };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const textOf = (/** @type {unknown} */ value) => (typeof value === 'string' ? value : JSON.stringify(value) ?? '');
const cited = (/** @type {string} */ text, /** @type {Finding} */ f) => text.includes(`${f.file}:${f.line}`) || text.includes(f.reason);

// What is wrong with one run of a script on `folder`, or null.
/**
 * @param {string} p the script's path, as code
 * @param {string} text
 * @param {string} folder
 * @returns {string | null}
 */
function runProblem(p, text, folder) {
  const { calls, result, error } = runScript(text, folder);
  const on = `Run on a folder \`${folder}/\``;
  const given = `${on} through \`args\` (as ${argShapes(folder).slice(0, 3).map((a) => code(asJson(a))).join(', ')} and similar)`;
  if (error && !calls.length) return `${given}, ${p} stops before it starts an agent: ${error}. Claude may pass the folder as a string, as the first item of a list, or as a field of an object: have Claude change the script to accept the folder however \`args\` holds it (Your turn step 2), run \`/reload-skills\`, and commit.`;
  if (error) return `${on}, ${p} stops with an error: ${error}. Read the line it names, and have Claude fix the script (Your turn step 2).`;
  const files = STUB.folders[/** @type {keyof typeof STUB.folders} */ (folder)];
  const finders = calls.filter((c) => c.kind === 'finder');
  if (!finders.length) {
    if (calls.some((c) => c.kind === 'sweep')) return `${on}, ${p} has no agent review one file on its own: one agent is handed the whole folder. Have Claude write the review again with one agent per file (Your turn step 1), save it, and commit.`;
    if (calls.some((c) => c.folders.includes(folder)) && !calls.some((c) => c.folders.some((d) => d !== folder))) return `${on}, ${p} lists the folder's files but no agent reviews one of them. Have Claude give each file an agent of its own (Your turn step 1), and commit.`;
    return `${given}, ${p} never asks about that folder's files, so it doesn't take its folder from \`args\`. Ask Claude to change the script so it reads the folder from \`args\` (Your turn step 2), run \`/reload-skills\`, and commit.`;
  }
  const skipped = files.filter((f) => !finders.some((c) => c.files.includes(f)));
  if (skipped.length) return `${on}, no agent of ${p} reviews ${and(skipped.map(code))} on its own. The review needs one agent per file in the folder: have Claude change the script so it starts one for each file the listing returns, and commit.`;
  const together = finders.find((c) => c.files.length > 1);
  if (together) return `${on}, one agent of ${p} is asked about ${and(together.files.map(code))} at once. Give each file its own agent, and commit.`;
  const findings = STUB.findings.filter((f) => files.includes(f.file));
  const checkers = calls.filter((c) => c.kind === 'checker');
  if (!checkers.length) return `${on}, ${p} reports what its file agents found without a second agent checking any of it, so a finding nobody confirmed reaches Sam. Have Claude add a stage that gives each finding to a checking agent and reports only the confirmed ones (Your turn step 1), and commit.`;
  const several = checkers.find((c) => c.findings.length > 1);
  if (several) return `${on}, one checking agent of ${p} gets ${several.findings.length} findings at once, such as a file agent's whole answer. Split each answer into its findings, one per line, and give each its own checking agent, and commit.`;
  const unchecked = findings.filter((f) => !checkers.some((c) => c.findings.includes(f.id)));
  if (unchecked.length) return `${on}, no checking agent of ${p} sees the finding \`${unchecked[0]?.file}:${unchecked[0]?.line}\`. Each finding needs its own checking agent, and commit.`;
  const fixer = calls.find((c) => (c.kind === 'finder' || c.kind === 'checker') && asksToFix(c.prompt));
  if (fixer) return `${p} asks an agent to change code: "${fixer.prompt.split('\n')[0]?.slice(0, 120)}". The review only reports, so no file changes when it runs. Have Claude take that out, and commit.`;
  const out = textOf(result);
  const refuted = findings.find((f) => f.verdict === 'REFUTED' && cited(out, f));
  if (refuted) return `${on}, ${p} reports \`${refuted.file}:${refuted.line}\`, a finding its checking agent refuted. Return only the findings whose checking agent answered CONFIRMED, and commit.`;
  const missing = findings.find((f) => f.verdict === 'CONFIRMED' && !cited(out, f));
  if (missing) return `${on}, ${p} leaves out \`${missing.file}:${missing.line}\`, a finding its checking agent confirmed. Return each confirmed finding with its file and line, and commit.`;
  return null;
}

// Why a script fails before it runs: readWorkflow's stages, then the names
// a workflow can't reach.
/**
 * @param {string} p
 * @param {Workflow} result
 */
function staticHint(p, result) {
  switch (result.problem) {
    case 'first': return `${p} doesn't start with \`export const meta\`${result.found ? `: its code starts with ${code(result.found)}` : ''}. Claude Code needs \`export const meta = { ... }\` as the script's first statement. Move it to the top (comments may stay above it) and commit.`;
    case 'literal': return `Line ${result.line} of ${p}: \`meta\` holds ${result.what}. When \`meta\` holds anything but literal values, Claude Code drops \`/<name>\` from \`/\` autocomplete. Write each value out, and commit.`;
    case 'fields': return `\`meta\` in ${p} needs ${(result.missing ?? []).map((f) => `a non-empty \`${f}\``).join(' and ')}. Add ${(result.missing ?? []).length > 1 ? 'them' : 'it'} and commit.`;
    case 'compile': return `${p} doesn't compile${result.line ? ` (line ${result.line})` : ''}: ${result.message}. Have Claude fix it, and commit.`;
    case 'args': {
      const why = result.declared
        ? `Line ${result.declared} of ${p} declares its own \`args\`, which hides the input Claude passes to the workflow.`
        : `${p} never reads \`args\`, so it reviews the folder it names itself.`;
      return `${why} Ask Claude to change the script so it takes the folder from \`args\` (Your turn step 2), run \`/reload-skills\`, and commit.`;
    }
    default: return `${p} never calls \`agent()\`, so it starts no agent. Have Claude write the review workflow again (Your turn step 1), save the run from \`/workflows\`, and commit.`;
  }
}

/** @param {{ path: string, rule: { line: number, source: string, pattern: string | undefined } | null }} script */
function uncommittedHint({ path, rule }) {
  if (!rule) return `${code(path)} isn't committed. Run \`git add ${shell(path)}\` and commit it (Your turn step 4).`;
  return `${code(path)} isn't committed, and line ${rule.line} of ${code(rule.source)}, ${code(rule.pattern)}, ignores it. Run \`git add -f ${shell(path)}\` and commit it.`;
}

const SAVE = 'When the review run finishes, run `/workflows`, select the run, press `s`, keep the project location and press `Enter` (Your turn step 2). Then commit the `.js` file it saves.';

// One committed script, judged: null when it passes, else its problem and
// how far it got (a later stage is a script nearer to passing).
/**
 * @param {{ path: string, text: string, changed: boolean }} script
 * @returns {{ hint: string, rank: number } | null}
 */
function judgeScript({ path, text, changed }) {
  const p = code(path);
  const pending = changed ? ` Your copy of ${p} has changes that aren't committed: if they fix this, commit them.` : '';
  const read = readWorkflow(text, { needArgs: true, needAgentCall: true });
  if (!read.ok) return { hint: `${staticHint(p, read)}${pending}`, rank: STAGES.indexOf(/** @type {string} */ (read.problem)) };
  const reach = reachesOut(text);
  if (reach) return { hint: `Line ${reach.line} of ${p} uses \`${reach.value}\`. A workflow script has no module, file or shell access of its own in Claude Code: its agents read the files. Have Claude take it out (Your turn step 2), and commit.${pending}`, rank: STAGES.length };
  for (const folder of Object.keys(STUB.folders)) {
    const problem = runProblem(p, text, folder);
    if (problem) return { hint: `${problem}${pending}`, rank: STAGES.length + 1 };
  }
  return null;
}

/** @type {Item} */
export const reviewWorkflow = {
  text: 'a committed workflow takes its folder from `args`, has an agent review each file and a second agent check each finding on its own, reports only the confirmed findings, and asks no agent to change a file',
  check(repo) {
    const { scripts, misplaced, uncommitted } = findWorkflows(repo);
    /** @type {{ hint: string, rank: number } | null} */
    let best = null;
    for (const s of scripts) {
      const judged = judgeScript(s);
      if (!judged) return true;
      if (!best || judged.rank > best.rank) best = judged;
    }
    const also = uncommitted[0] ? ` Also, ${uncommittedHint(uncommitted[0])}` : '';
    if (best) return `${best.hint}${also}`;
    if (misplaced.length) {
      const path = /** @type {string} */ (misplaced[0]);
      const at = path.lastIndexOf('.claude/workflows/') + '.claude/workflows/'.length;
      return `${code(path)} is under \`.claude/workflows/\`, but Claude Code reads only \`.js\` files directly in that folder, where \`/workflows\` saves them. Move it to ${code(`${path.slice(0, at)}${posix.basename(path).replace(/\.[^.]+$/, '')}.js`)} and commit.`;
    }
    if (uncommitted[0]) return uncommittedHint(uncommitted[0]);
    return `There is no workflow script in \`.claude/workflows/\`. ${SAVE}`;
  },
};

/** @type {Item} */
export const argsWorkflow = {
  text: 'a workflow in `.claude/workflows/` takes its folder from `args`',
  check(repo) {
    const { scripts, uncommitted } = findWorkflows(repo);
    const paths = [...scripts.map((s) => s.path), ...uncommitted.map((s) => s.path)];
    if (!paths.length) return `There is no workflow script in \`.claude/workflows/\` yet. ${SAVE.replace(' Then commit the `.js` file it saves.', '')}`;
    /** @type {string | null} */
    let hint = null;
    for (const path of paths) {
      const text = repo.read(path);
      if (text === null) continue;
      const p = code(path);
      const read = readWorkflow(text, { needArgs: true, needAgentCall: true });
      if (!read.ok) {
        hint ??= staticHint(p, read).replace(/,? and commit\.$|\. Have Claude fix it, and commit\.$/, '.');
        continue;
      }
      const reach = reachesOut(text);
      if (reach) {
        hint ??= `Line ${reach.line} of ${p} uses \`${reach.value}\`. A workflow script has no module, file or shell access of its own in Claude Code: its agents read the files. Have Claude take it out.`;
        continue;
      }
      const files = STUB.folders.payments;
      const { calls } = runScript(text, 'payments');
      if (calls.some((c) => c.files.some((f) => files.includes(f)) || c.folders.includes('payments'))) return true;
      hint ??= `Run on a folder \`payments/\` through \`args\`, ${p} never asks about that folder or its files, so it still reviews the folder it names itself. Ask Claude to change it so it reads the folder from \`args\`.`;
    }
    return hint ?? `There is no workflow script in \`.claude/workflows/\` yet. ${SAVE.replace(' Then commit the `.js` file it saves.', '')}`;
  },
};

/** @type {Item[]} */
export const items = [fixCommitted, reviewWorkflow, suitePasses, argsWorkflow];
