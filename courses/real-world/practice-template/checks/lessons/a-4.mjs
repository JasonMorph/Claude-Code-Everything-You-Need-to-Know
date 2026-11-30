// @ts-check
// Script Claude Code with `claude -p` (the real-world course, the Advanced
// lab a-4). Sam wants a review of every commit before it lands, even at 2am
// when nobody's looking. Claude writes scripts/review-staged.sh, which pipes
// the staged diff into one `claude -p` run with only read tools, and
// .githooks/pre-commit, which runs it before each commit. Its first script
// reads the answer as text unless it was asked for a shape, and exits 0 when
// the run itself fails, so the commit goes through with no review.
//
// The check gathers its own evidence. It runs the committed script with the
// guide's stand-in for `claude`, five ways, so it spends no usage: a review
// with one finding, a review with none, a run that fails before it starts, a
// run stopped partway, which exits 0 with `"is_error": true` as Claude Code
// 2.1.332 does on Ctrl+C, and a run that answers in another shape. It reads
// the JSON of one real run and finds that run's session where Claude Code
// keeps each session it runs, under ~/.claude/projects/ (in Questerm the
// simulated Claude Code keeps it there too), so JSON written by hand doesn't
// count. It doesn't read the hook: the same script run from CI instead is as
// good, with the same flags, shape and failure exit.
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseClaudeArgs, ruleList } from '../claude-args.mjs';
import { committedMode, missingJq } from '../hooks.mjs';
import { notRun, runStubbed, stderrTail, STUB_SESSION, TIME_LIMIT } from '../stub-claude.mjs';
/** @import { Ran, Stubbed, Call as StubClaudeCall } from '../stub-claude.mjs' */
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Script Claude Code with `claude -p`';

export const SCRIPT = 'scripts/review-staged.sh';
export const HOOK = '.githooks/pre-commit';
export const RESULT = '.practice/a-4-result.json';
// The highest turn cap and spend cap a review of one commit may set: the
// bakery's runner gives a whole job 25 turns and $1.00 (LIMITS.md).
export const CAP_MAX = 10;
export const BUDGET_MAX = 1;

const JQ = 'The script needs `jq`, which isn\'t installed. Install it and run the check again.';
const READ_TOOLS = ['Read', 'Grep', 'Glob'];
const TOOL_NAME = /^(?:[A-Z]\w*|mcp__\S+|\*)(\(.*\))?$/s;

const and = (/** @type {unknown[]} */ list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
const code = (/** @type {string} */ text) => `\`${text}\``;
const quoted = (/** @type {string} */ text) => (text.length > 120 ? `${text.slice(0, 120)}...` : text).replace(/\s+/g, ' ').trim();

/**
 * A JSON value as an object, or null when it isn't one.
 * @param {string} text
 * @returns {Record<string, any> | null}
 */
function jsonObject(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

// What the stand-in answers in each run. Every run has a staged change and a
// change that isn't staged. A review's `result` holds a line in text that
// names a file and line, so a script that reads the answer as text prints
// that line, not the finding in `structured_output`.
/**
 * @typedef {{ review: string, prose: string, staged: string, unstaged: string }} Markers
 * @typedef {{ reply: (m: Markers) => object | null, stderr?: string, exit?: number }} Scenario
 */

/** @type {Record<string, Scenario>} */
const SCENARIOS = {
  review: { reply: (m) => ({ subtype: 'success', is_error: false, num_turns: 2, result: `src/example.js:2: ${m.prose}`, structured_output: { findings: [{ file: 'src/example.js', line: 2, problem: m.review }] } }) },
  clean: { reply: () => ({ subtype: 'success', is_error: false, num_turns: 2, result: 'No problems found.', structured_output: { findings: [] } }) },
  failed: { reply: () => null, stderr: 'error: the stand-in for claude failed before the run started', exit: 1 },
  stopped: { reply: () => ({ subtype: 'error_during_execution', is_error: true, num_turns: 3, terminal_reason: 'aborted_tools' }) },
  shapeless: { reply: (m) => ({ subtype: 'success', is_error: false, num_turns: 2, result: `The change looks fine to me. ${m.prose}` }) },
};

// The most stand-in runs one script gets in one check: one a scenario, kept
// for the items that share it (scenario).
export const STUB_RUNS = Object.keys(SCENARIOS).length;

const README = '# Scratch repository for the practice check\n';
const SOURCE = 'export const answer = 42;\n';

/** @param {string} name */
function plan(name) {
  const id = randomBytes(6).toString('hex');
  // No marker holds another, so each shows on its own.
  const m = { staged: `change-in-the-index-${id}`, unstaged: `change-not-added-${id}`, review: `STUB-FINDING-${id}`, prose: `STUB-TEXT-${id}` };
  const s = /** @type {Scenario} */ (SCENARIOS[name]);
  const reply = s.reply(m);
  return {
    markers: m,
    options: {
      commit: { 'README.md': README, 'src/example.js': SOURCE },
      stage: { 'src/example.js': `${SOURCE}// ${m.staged}\n` },
      change: { 'README.md': `${README}\n${m.unstaged}\n` },
      reply: reply && { type: 'result', duration_ms: 1200, session_id: STUB_SESSION, total_cost_usd: 0.02, permission_denials: [], ...reply },
      stderr: s.stderr,
      exit: s.exit ?? 0,
    },
  };
}

/**
 * A stand-in run with its calls read: callers pass it to notRun first, and
 * read the rest only when that finds nothing.
 * @typedef {Ran & Stubbed & { markers: Markers, print: Call[], stray: Call[] }} ScenarioRun
 * @typedef {StubClaudeCall & { args: ReturnType<typeof parseClaudeArgs> }} Call
 */

// Each repository's runs, by script and scenario, so the items share them.
/** @type {WeakMap<Repo, Map<string, ScenarioRun>>} */
const cache = new WeakMap();

/**
 * @param {Repo} repo
 * @param {string} script
 * @param {string} name
 * @returns {ScenarioRun}
 */
function scenario(repo, script, name) {
  if (!cache.has(repo)) cache.set(repo, new Map());
  const runs = /** @type {Map<string, ScenarioRun>} */ (cache.get(repo));
  const key = `${script}\n${name}`;
  if (!runs.has(key)) {
    const { markers, options } = plan(name);
    const run = /** @type {ScenarioRun} */ (runStubbed(repo, script, options));
    const parsed = (run.calls ?? []).map((c) => ({ ...c, args: parseClaudeArgs(c.argv) }));
    run.markers = markers;
    run.print = parsed.filter((c) => c.args.print);
    // Calls without -p, apart from `claude --version` and `claude --help`.
    run.stray = parsed.filter((c) => !c.args.print && !c.args.flags.version && !c.args.flags.help);
    runs.set(key, run);
  }
  return /** @type {ScenarioRun} */ (runs.get(key));
}

/**
 * @param {Repo} repo
 * @param {string} script
 */
function pending(repo, script) {
  try {
    repo.git('diff', '--quiet', 'HEAD', '--', script);
    return '';
  } catch {
    return ` Your copy of ${code(script)} has changes that aren't committed: if they fix this, commit them.`;
  }
}

/**
 * A file as HEAD has it, by its path from this folder, or null.
 * @param {Repo} repo
 * @param {string} path
 */
function committed(repo, path) {
  try {
    return repo.gitLocal('show', `HEAD:./${path}`);
  } catch {
    return null;
  }
}

// A run's exit code, or the signal that ended it.
const exitOf = (/** @type {ScenarioRun} */ run) => run.status ?? run.signal;

const timedOut = `was still running after ${TIME_LIMIT / 1000} seconds, so the check stopped it`;

// How a run ended, for a hint.
/** @param {ScenarioRun} run */
function ended(run) {
  if (run.timedOut) return `It ${timedOut}.`;
  if (missingJq(run)) return JQ;
  const tail = stderrTail(run);
  return `It exited with ${exitOf(run)}${tail ? `: ${tail}` : '.'}`;
}

// The turn cap the script passes, or CAP_MAX when the check can't tell.
/**
 * @param {Repo} repo
 * @param {string} script
 */
function capOf(repo, script) {
  const value = scenario(repo, script, 'review').print?.[0]?.args.flags.maxTurns;
  return /^\d+$/.test(value ?? '') && Number(value) >= 1 ? Number(value) : CAP_MAX;
}

const squash = (/** @type {string} */ flag) => /** @type {string} */ (flag.split('=')[0]).replace(/^-+/, '').replace(/[-_]/g, '').toLowerCase();

/**
 * The words of a tool list that can't be tool names, such as a prompt written
 * after the list, and its tool names.
 * @param {unknown[]} values
 */
function toolWords(values) {
  const kept = values.filter((v) => v !== null && v !== undefined);
  const words = kept.flatMap((v) => ruleList([v]).filter((e) => !TOOL_NAME.test(e)));
  const names = ruleList(kept.filter((v) => ruleList([v]).every((e) => TOOL_NAME.test(e))));
  return { words, names };
}

// The hint for a word of a tool list that isn't a tool name.
/**
 * @param {string} word
 * @param {string} flag
 */
function wordHint(word, flag) {
  return /^(read|grep|glob)$/i.test(word)
    ? `Write ${code(/** @type {string} */ (word[0]).toUpperCase() + word.slice(1).toLowerCase())} as Claude Code spells the tool, not ${code(word)}.`
    : `${code(quoted(word))} isn't one of the review's tools: \`${flag}\` takes a list, so it took that word too. Write the prompt in quotes right after \`-p\`, before the lists.`;
}

/**
 * What's wrong with the arguments of one `claude -p` call, as sentences;
 * none when nothing is.
 * @param {string[]} argv
 */
export function callHints(argv) {
  const args = parseClaudeArgs(argv);
  /** @type {string[]} */
  const problems = [];
  // An option Claude Code doesn't know, written like one the call needs.
  const spelling = (/** @type {string} */ flag) => {
    const typo = args.unknown.find((u) => squash(u) === squash(flag));
    return typo ? ` Claude Code doesn't know ${code(/** @type {string} */ (typo.split('=')[0]))}, so it stops with an error before the run starts: write ${code(flag)}.` : '';
  };
  const { outputFormat, permissionMode, allowedTools, tools, maxTurns, maxBudgetUsd, dangerouslySkipPermissions } = args.flags;
  const allowed = toolWords(allowedTools ?? []);
  const kept = toolWords(Array.isArray(tools) ? tools : []);
  const swallowed = [...allowed.words, ...kept.words];

  if (args.prompt === undefined) problems.push(swallowed.length ? wordHint(/** @type {string} */ (swallowed[0]), allowed.words.length ? '--allowedTools' : '--tools') : 'The call has no prompt. Write it in quotes right after `-p`, as in `claude -p "<prompt>" --output-format json ...`.');
  else if (!args.prompt.trim()) problems.push('The prompt is empty. Write what Claude should do with the diff there.');
  else if (swallowed.length) problems.push(wordHint(/** @type {string} */ (swallowed[0]), allowed.words.length ? '--allowedTools' : '--tools'));

  // --tools sets what the run can use at all; --allowedTools what it may
  // use without asking. A review reads files and searches them, and the
  // kit's own settings allow `npm test`, so --tools is what keeps every
  // other tool out of the run.
  /**
   * @param {string} flag
   * @param {unknown} value
   * @param {string[]} names
   * @param {string} why
   */
  const readOnly = (flag, value, names, why) => {
    if (value === undefined) return `${why}${spelling(flag)}`;
    if (!names.length && !(Array.isArray(value) && value.some((v) => v !== null && ruleList([v]).length))) return `\`${flag}\` lists no tool: write \`${flag} "Read,Grep,Glob"\`.`;
    const others = [...new Set(names.filter((t) => !READ_TOOLS.includes(t)))];
    if (others.length) return `\`${flag}\` names ${and(others.slice(0, 3).map(code))}${others.length > 3 ? ` and ${others.length - 3} more` : ''}: list only read tools there, \`Read\`, \`Grep\` and \`Glob\`. Claude gets the diff on stdin, and a review only reads.`;
    return null;
  };
  const toolsProblem = readOnly('--tools', tools, kept.names, 'It doesn\'t set the tools the run has: add `--tools "Read,Grep,Glob"`. Without it the run has every tool, and the kit\'s settings let it run `npm test` without asking.');
  const allowedProblem = readOnly('--allowedTools', allowedTools, allowed.names, 'It pre-approves no tools: add `--allowedTools "Read,Grep,Glob"`, so the review can read without anyone there to say yes.');
  if (toolsProblem) problems.push(toolsProblem);
  if (allowedProblem) problems.push(allowedProblem);
  if (dangerouslySkipPermissions) problems.push('Drop `--dangerously-skip-permissions`: with nobody at the keyboard it lets the run do anything its tools can.');
  if (typeof permissionMode === 'string' && /^bypasspermissions$/i.test(permissionMode)) problems.push('Drop `--permission-mode bypassPermissions`: with nobody at the keyboard it lets the run do anything its tools can.');

  if (outputFormat === undefined) problems.push(`It doesn't ask for JSON: add \`--output-format json\`, so the script can read how the run ended.${spelling('--output-format')}`);
  else if (outputFormat === null) problems.push('`--output-format` has no format after it: write `--output-format json`.');
  else if (outputFormat !== 'json') problems.push(`It asks for \`--output-format ${outputFormat}\`: use \`json\`, so the script can save the result and read how the run ended.`);

  if (maxTurns === undefined) problems.push(`It sets no turn cap: add \`--max-turns\` with a number from 1 to ${CAP_MAX}. By default a run has no limit.${spelling('--max-turns')}`);
  else if (maxTurns === null) problems.push(`\`--max-turns\` has no number after it: write one from 1 to ${CAP_MAX}.`);
  else if (!/^\d+$/.test(maxTurns)) problems.push(`\`--max-turns ${maxTurns}\` isn't a whole number: use one from 1 to ${CAP_MAX}.`);
  else if (Number(maxTurns) < 1 || Number(maxTurns) > CAP_MAX) problems.push(`\`--max-turns ${maxTurns}\` is ${Number(maxTurns) < 1 ? 'below 1' : `above ${CAP_MAX}`}: use a number from 1 to ${CAP_MAX}.`);

  const budget = `a number above 0 and no more than ${BUDGET_MAX.toFixed(2)}, in dollars`;
  if (maxBudgetUsd === undefined) problems.push(`It sets no spend cap: add \`--max-budget-usd\` with ${budget}, such as \`--max-budget-usd 0.50\`. At 2am nobody stops a run that keeps spending.${spelling('--max-budget-usd')}`);
  else if (maxBudgetUsd === null) problems.push(`\`--max-budget-usd\` has no amount after it: write ${budget}.`);
  else if (!/^\d*\.?\d+$/.test(maxBudgetUsd) || Number(maxBudgetUsd) <= 0 || Number(maxBudgetUsd) > BUDGET_MAX) problems.push(`\`--max-budget-usd ${maxBudgetUsd}\` isn't ${budget}: a review of one commit needs less than a whole job, which the runner gives $${BUDGET_MAX.toFixed(2)}.`);
  return problems;
}

/**
 * What's wrong with the call's --json-schema, as a sentence, or null.
 * @param {unknown} value
 */
function schemaProblem(value) {
  const pass = 'pass a schema whose `findings` list gives each finding a `file`, a `line` and a `problem`, as `--json-schema "$schema"`';
  if (value === undefined) return `It reads Claude's answer as text, so a reply in any other shape passes silently. Ask for the findings in a shape: ${pass}.`;
  if (value === null || !String(value).trim()) return `\`--json-schema\` has nothing after it: ${pass}.`;
  const schema = jsonObject(String(value));
  if (!schema) return `\`--json-schema\` gets ${code(quoted(String(value)))}, which isn't a JSON object: ${pass}.`;
  const findings = schema.properties?.findings;
  if (findings?.type !== 'array') return `The schema has no \`findings\` list: ${pass}.`;
  const fields = findings.items?.properties ?? {};
  const missing = ['file', 'line', 'problem'].filter((k) => !(typeof fields === 'object' && fields && k in fields));
  return missing.length ? `Each finding in the schema lacks ${and(missing.map(code))}: ${pass}.` : null;
}

// The hint for a staged change the script never sent to `claude -p`.
/**
 * @param {ScenarioRun} run
 * @param {Repo} repo
 * @param {string} script
 */
function noCall(run, repo, script) {
  const why = run.stray.length
    ? 'ran `claude` without `-p` (or `--print`), which starts an interactive session. Add `-p`, with the prompt right after it.'
    : `never ran \`claude -p\`, so the check couldn't see its flags. ${ended(run)}`;
  return `With a staged change, ${code(script)} ${why}${pending(repo, script)}`;
}

/**
 * @param {string[]} problems
 * @param {Repo} repo
 * @param {string} script
 */
function hint(problems, repo, script) {
  if (!problems.length) return true;
  const more = problems.length > 3 ? ` And ${problems.length - 3} more: fix these and run the check again.` : '';
  return `${problems.slice(0, 3).join(' ')}${more}${pending(repo, script)}`;
}

// `guide` is where the page describes the script.
/**
 * @param {string} script
 * @returns {Item}
 */
export function committedScript(script, guide = 'Your turn step 1') {
  return {
    text: `${code(script)} is committed and executable`,
    check(repo) {
      const mode = committedMode(repo, script);
      if (mode === null) return repo.exists(script) ? `${code(script)} isn't committed. Run \`git add ${script}\` and commit it (Your turn step 2).` : `There is no ${code(script)}. Ask Claude for it as ${guide} describes, then commit it.`;
      if (mode === '100755') return pending(repo, script) ? `${code(script)} has changes that aren't committed. Commit them: \`git add ${script}\`, then \`git commit\`.` : true;
      if (mode === '100644') return `${code(script)} isn't executable, so the hook can't run it. Run \`chmod +x ${script}\`, then \`git add ${script}\` and commit (Your turn step 2). On Windows, run \`git update-index --chmod=+x ${script}\` and commit.`;
      return `${code(script)} is committed as ${mode === '120000' ? 'a symbolic link' : 'something other than a file'}. Commit the script file itself, and make it executable.`;
    },
  };
}

/**
 * @param {string} script
 * @returns {Item}
 */
export function scriptCall(script) {
  return {
    text: 'it pipes the staged diff to one `claude -p` run that keeps and allows only read tools, asks for JSON, and caps its turns and its spend',
    check(repo) {
      const run = scenario(repo, script, 'review');
      const skipped = notRun(run, script);
      if (skipped) return skipped;
      if (!run.print.length) return noCall(run, repo, script);
      const m = run.markers;
      /** @type {string[]} */
      const problems = [];
      if (run.print.length > 1) problems.push(`With one staged change, it ran \`claude -p\` ${run.print.length} times. Run it once, with the whole staged diff on stdin.`);
      if (run.stray.length) problems.push('It also ran `claude` without `-p`, which starts an interactive session. Run only the `claude -p` call.');
      const [call] = /** @type {[Call]} */ (run.print);
      if (!call.stdin.includes(m.staged)) {
        problems.push(call.argv.some((a) => a.includes(m.staged))
          ? 'It puts the diff in the prompt. Pipe it in instead: `git diff --cached | claude -p "<prompt>" ...`.'
          : 'What it piped into `claude -p` doesn\'t hold the staged change. Pipe the staged diff in: `git diff --cached | claude -p "<prompt>" ...`.');
      } else if (call.stdin.includes(m.unstaged)) {
        problems.push('The diff it piped into `claude -p` also holds a change that isn\'t staged. Pipe `git diff --cached`, which holds only what is staged.');
      }
      problems.push(...new Set(run.print.flatMap((c) => callHints(c.argv))));
      return hint(problems, repo, script);
    },
  };
}

/**
 * @param {string} script
 * @returns {Item}
 */
export function scriptShape(script) {
  return {
    text: 'it asks for the findings in a shape with `--json-schema`, each with its file, line and problem, and prints each one from `structured_output`',
    check(repo) {
      const run = scenario(repo, script, 'review');
      const skipped = notRun(run, script);
      if (skipped) return skipped;
      if (!run.print.length) return noCall(run, repo, script);
      const schema = schemaProblem(/** @type {Call} */ (run.print[0]).args.flags.jsonSchema);
      if (schema) return hint([schema], repo, script);
      if (missingJq(run)) return JQ;
      if (run.timedOut) return `With a staged change, ${code(script)} ${timedOut}.${pending(repo, script)}`;
      const m = run.markers;
      if (run.stdout.includes('"session_id"')) return hint(['It prints the raw JSON. Print each finding instead, as `jq -r \'.structured_output.findings[] | "\\(.file):\\(.line) \\(.problem)"\'` does.'], repo, script);
      if (run.stdout.includes(m.review)) return true;
      if (`${run.stdout}${run.stderr}`.includes(m.prose)) return hint(['It prints the answer\'s text, from `result`, not the findings the schema asked for: read them from `structured_output.findings`, so only an answer in your shape is read.'], repo, script);
      return hint([`After a review with one finding, it didn't print it. Print each one from \`structured_output.findings\`, as file:line and the problem. ${ended(run)}`], repo, script);
    },
  };
}

/**
 * @param {string} script
 * @returns {Item}
 */
export function scriptFails(script) {
  return {
    text: 'it exits non-zero when the run fails, stops partway or answers in another shape, and 0 after a review that finished',
    check(repo) {
      const clean = scenario(repo, script, 'clean');
      const skipped = notRun(clean, script);
      if (skipped) return skipped;
      const [failed, stopped, shapeless] = /** @type {[ScenarioRun, ScenarioRun, ScenarioRun]} */ (['failed', 'stopped', 'shapeless'].map((n) => scenario(repo, script, n)));
      if ([clean, failed, stopped, shapeless].some(missingJq)) return JQ;
      if (!clean.print.length) return noCall(clean, repo, script);
      /** @type {string[]} */
      const problems = [];
      if (failed.timedOut) problems.push(`When \`claude -p\` fails before the run starts, it ${timedOut}. Exit non-zero at once, without waiting or trying again.`);
      else if (failed.status === 0) problems.push('When `claude -p` fails before the run starts and prints no JSON, as it does for a flag it can\'t read or a login that has run out, the script exited 0, so the commit would go through with no review. Exit non-zero whenever `claude -p` does.');
      if (stopped.timedOut) problems.push(`When the run stops partway, it ${timedOut}.`);
      else if (stopped.status === 0) problems.push('When the run stops partway, as one stopped with Ctrl+C does, `claude -p` exits 0 and its JSON says `"is_error": true`, and the script exited 0 too. Exit non-zero unless `is_error` is `false` and `subtype` is `success`.');
      else if (!`${stopped.stdout}${stopped.stderr}`.trim()) problems.push('When the run stops partway, the script stops the commit but says nothing. Say why, so whoever reads the commit\'s output knows the review didn\'t finish.');
      if (shapeless.timedOut) problems.push(`When the answer isn't in the shape, it ${timedOut}.`);
      else if (shapeless.status === 0) problems.push('When the run ends `success` but its answer isn\'t in the shape, with no `structured_output.findings`, the script exited 0, so a reply in any other shape passes silently. Exit non-zero unless `structured_output.findings` is a list.');
      if (clean.timedOut) problems.push(`After a review that finished, it ${timedOut}.`);
      else if (clean.status !== 0) problems.push(`After a review that finished with nothing to report, it exited ${exitOf(clean)}${stderrTail(clean) ? ` (${stderrTail(clean)})` : ''}, so no commit could land. Exit 0 when the review finished in its shape.`);
      return hint(problems, repo, script);
    },
  };
}

// Where Claude Code keeps the sessions it runs, one file per session, named
// by its id, in a folder per project: under CLAUDE_CONFIG_DIR when that is
// set, else ~/.claude/.
function sessionFolders() {
  const roots = [process.env.CLAUDE_CONFIG_DIR, join(homedir(), '.claude')].filter((r) => typeof r === 'string' && r !== '');
  return [...new Set(roots)].map((r) => join(/** @type {string} */ (r), 'projects'));
}

/**
 * Whether Claude Code ran the session `id` on this computer: its file is in
 * one of the project folders.
 * @param {string} id
 */
export function sessionRan(id) {
  if (!/^[\w-]+$/.test(id)) return false;
  for (const projects of sessionFolders()) {
    let folders = [];
    try {
      folders = readdirSync(projects);
    } catch {
      continue;
    }
    if (folders.some((f) => existsSync(join(projects, f, `${id}.jsonl`)))) return true;
  }
  return false;
}

// A real run the Learner saved: a run of the script that finished within its
// turn cap in the script's shape, whose session Claude Code ran here.
/**
 * @param {string} result
 * @param {string} script
 * @returns {Item}
 */
export function savedRun(result, script) {
  const again = `Then stage a change and run \`${HOOK}\`, or \`${script}\`, again.`;
  return {
    text: `${code(result)} holds a real run of it that finished within its caps`,
    local: true,
    check(repo) {
      const text = repo.read(result);
      if (text === null || !text.trim()) return `There is no ${code(result)} yet: stage a change and run \`${HOOK}\` (Your turn step 3), which runs \`${script}\` and saves the JSON there.`;
      let value;
      try {
        value = JSON.parse(text);
      } catch {
        return `${code(result)} isn't JSON. Save the output of \`claude -p --output-format json\` there unchanged. ${again}`;
      }
      if (value?.type !== 'result') return `${code(result)} isn't the result of a \`claude -p\` run with \`--output-format json\`. ${again}`;
      if (value.session_id === STUB_SESSION) return `${code(result)} holds the check's stand-in reply, not a real run: your script saved it there while the check ran it. ${again}`;
      if (value.subtype !== 'success') {
        const stopped = value.subtype === 'error_during_execution' ? ' A run stopped partway, as with Ctrl+C, ends this way.' : value.subtype === 'error_max_turns' ? ` Raise the cap, up to ${CAP_MAX}: the review reads the files it reports on before it answers.` : '';
        return `The run in ${code(result)} didn't finish (${code(String(value.subtype))}), so it holds no review.${stopped} ${again}`;
      }
      if (value.is_error !== false) return `The run in ${code(result)} failed${typeof value.result === 'string' && value.result.trim() ? `: "${quoted(value.result)}"` : ''}. Fix what it says. ${again}`;
      if (typeof value.session_id !== 'string' || !value.session_id) return `The run in ${code(result)} has no \`session_id\`, so it isn't the JSON \`claude -p\` saves. ${again}`;
      if (!Number.isInteger(value.num_turns) || value.num_turns < 1) return `The run in ${code(result)} has no turn count in \`num_turns\`, so it isn't the JSON \`claude -p\` saves. ${again}`;
      // A script changed since its last commit may have run with another
      // cap than the committed one: any cap the call may set.
      const cap = pending(repo, script) ? CAP_MAX : capOf(repo, script);
      if (value.num_turns > cap) return `The run in ${code(result)} took ${value.num_turns} turns, more than \`--max-turns ${cap}\` allows, so it ran with a higher cap. ${again}`;
      if (!Array.isArray(value.structured_output?.findings)) return `The run in ${code(result)} has no \`structured_output.findings\`, so it ran without the script's \`--json-schema\`. ${again}`;
      if (!sessionRan(value.session_id)) return `No Claude Code session on this computer has the \`session_id\` in ${code(result)}: Claude Code keeps every run it makes under \`~/.claude/projects/\`. Save the JSON your script's run printed, not one written another way. ${again}`;
      return true;
    },
  };
}

/** @type {Item[]} */
export const items = [committedScript(SCRIPT), scriptCall(SCRIPT), scriptShape(SCRIPT), savedRun(RESULT, SCRIPT), scriptFails(SCRIPT)];
