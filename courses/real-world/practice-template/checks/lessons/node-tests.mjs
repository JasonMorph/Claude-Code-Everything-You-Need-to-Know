// @ts-check
// Shared by the real-world course's Checks: runs a project's own tests,
// `node --test <files>`, and reads each test's result from Node's spec
// reporter, the one real Node 26 prints to a pipe and the practice
// workspace's Node shim prints too, so both give the same results. A
// behaviour a Lesson promises is a node:test test in the project; the Check
// runs it and quotes its name and failure.
import { existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { shellNotFound } from '../command.mjs';
import { copyForCheck, removeCopy, runProjectCode } from './project-copy.mjs';

// The longest a run may take, in milliseconds.
export const NODE_TEST_LIMIT = 120_000;

/**
 * One test as the run reported it. `suites` are the `describe` blocks (or
 * parent tests) around it, outermost first. `message` and `at` (its
 * `file:line:column`) are set for a failing test. A file that could not
 * load fails as a test named by its path, with the error that stopped it.
 * @typedef {{ name: string, suites: string[], status: 'pass' | 'fail' | 'skip' | 'todo', message: string | null, at: string | null }} TestResult
 */
/**
 * A run that started has each test's result and passed when node exited 0;
 * one that could not start says why, as a sentence a hint can use.
 * @typedef {{ started: true, passed: boolean, tests: TestResult[], output: string }
 *   | { started: false, error: string }} TestRun
 */

const RESULT = /^( *)([✔✖﹣]) (.*) \(\d+(?:\.\d+)?ms\)(?: # (.*))?$/;
const OPENER = /^( *)▶ (.*)$/;
const SUMMARY = /^ℹ tests \d+$/m;
const ERROR_LINE = /^\s*((?:[A-Z]\w*)?Error\b.*)$/m;

/**
 * Runs `node --test` on `files` (paths from `dir`) in a copy of `dir`
 * (project-copy.mjs): the project's code never runs in the lesson folder or
 * with the Learner's environment.
 * @param {string} dir
 * @param {readonly string[]} files
 * @param {{ timeout?: number }} [options]
 * @returns {TestRun}
 */
export function runNodeTests(dir, files, { timeout = NODE_TEST_LIMIT } = {}) {
  // Node runs the files it finds and skips a missing one without a word.
  const absent = files.filter((file) => !/[*?[\]{}]/.test(file) && !existsSync(join(dir, file)));
  if (absent.length) return { started: false, error: `\`node --test\` could not find ${absent.map((f) => `\`${f}\``).join(', ')}.` };
  const copy = copyForCheck(dir, { prefix: 'bakery-tests-' });
  try {
    return runNodeTestsIn(copy, files, { timeout });
  } finally {
    removeCopy(copy);
  }
}

/**
 * Runs `node --test` on `files` in `dir`, a copy the caller made with
 * `copyForCheck` and reads after the run (a probe's own output file).
 * @param {string} dir
 * @param {readonly string[]} files
 * @param {{ timeout?: number }} [options]
 * @returns {TestRun}
 */
export function runNodeTestsIn(dir, files, { timeout = NODE_TEST_LIMIT } = {}) {
  // Real Node reports files in the order given, the shim in sorted order.
  // The run's environment has no NODE_TEST_CONTEXT, which inside another
  // node --test run would make it report to its parent.
  const run = runProjectCode(dir, 'node', ['--test', ...[...files].sort()], { timeout });
  const stdout = stripVTControlCharacters(run.stdout ?? '');
  const stderr = stripVTControlCharacters(run.stderr ?? '').trim();
  if (run.error || run.signal || run.status === null) {
    const reason = /** @type {NodeJS.ErrnoException | undefined} */ (run.error)?.code || run.signal || run.error?.message || 'no exit status';
    return { started: false, error: `\`node --test\` did not finish (${reason}).` };
  }
  if (shellNotFound(run)) return { started: false, error: '`node --test` could not start: there is no `node` command.' };
  const missing = /^Could not find '(.*)'$/m.exec(stderr);
  if (missing) return { started: false, error: `\`node --test\` could not find ${missing[1]}.` };
  if (!SUMMARY.test(stdout)) {
    const first = stderr.split('\n')[0];
    return { started: false, error: `\`node --test\` printed no test results${first ? `: ${first}` : ` (exit code ${run.status})`}.` };
  }
  return { started: true, passed: run.status === 0, tests: parse(stdout, relative(dir)), output: stdout };
}

// Takes the project's own folder out of a message, so a path reads as the
// Learner sees it from the project, on any machine.
/** @param {string} dir */
function relative(dir) {
  const roots = [dir];
  try {
    roots.push(realpathSync(dir));
  } catch {
    // The folder's own name is all there is.
  }
  const prefixes = [...new Set(roots)].flatMap((root) => [`file://${root}/`, `${root}/`]).sort((a, b) => b.length - a.length);
  return (/** @type {string} */ text) => prefixes.reduce((out, prefix) => out.split(prefix).join(''), text);
}

/**
 * The spec reporter's results, then its failing tests with their errors.
 * @param {string} stdout
 * @param {(text: string) => string} clean
 * @returns {TestResult[]}
 */
function parse(stdout, clean) {
  const lines = stdout.split(/\r?\n/);
  const summary = lines.findIndex((line) => SUMMARY.test(line));
  /** @type {TestResult[]} */
  const tests = [];
  // What a file printed before each result, such as the error it failed to load with.
  /** @type {string[][]} */
  const printed = [];
  /** @type {string[]} */
  const suites = [];
  /** @type {string[]} */
  let loose = [];
  for (const line of lines.slice(0, summary)) {
    const opener = OPENER.exec(line);
    if (opener) {
      suites.length = (/** @type {string} */ (opener[1])).length / 2;
      suites.push(/** @type {string} */ (opener[2]));
      loose = [];
      continue;
    }
    const result = RESULT.exec(line);
    if (!result) {
      loose.push(line);
      continue;
    }
    const depth = (/** @type {string} */ (result[1])).length / 2;
    const [, , symbol, name = '', directive] = result;
    // A suite's own line closes it after its tests.
    if (suites.length === depth + 1 && suites[depth] === name) {
      suites.length = depth;
      loose = [];
      continue;
    }
    suites.length = Math.min(suites.length, depth);
    const status = symbol === '﹣' ? 'skip' : directive !== undefined ? 'todo' : symbol === '✔' ? 'pass' : 'fail';
    tests.push({ name, suites: [...suites], status, message: null, at: null });
    printed.push(loose);
    loose = [];
  }
  // Each failing test's entry: `test at <file:line:col>`, its `✖` line, then
  // its error indented two spaces, the message before the stack.
  const failing = lines.indexOf('✖ failing tests:', summary);
  if (failing >= 0) {
    const entries = lines.slice(failing + 1).join('\n').split(/^test at /m).slice(1);
    for (const entry of entries) {
      const [at = '', head = '', ...body] = entry.split('\n');
      const name = RESULT.exec(head)?.[3];
      const index = tests.findIndex((t) => t.status === 'fail' && t.at === null && t.name === name);
      const test = tests[index];
      if (!test) continue;
      const error = body.map((line) => line.replace(/^ {2}/, ''));
      const stack = error.findIndex((line) => /^\s*at /.test(line));
      let message = error.slice(0, stack < 0 ? error.length : stack).join('\n').trim();
      if (message === "'test failed'") message = ERROR_LINE.exec((printed[index] ?? []).join('\n'))?.[1]?.trim() ?? message;
      test.at = clean(at.trim());
      test.message = clean(message);
    }
  }
  return tests;
}
