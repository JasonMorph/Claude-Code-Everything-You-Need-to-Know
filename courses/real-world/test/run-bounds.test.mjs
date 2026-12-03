// A run's bounds must not deny a path the runner's own jobs write. Inside
// run/run.sh's sandbox, Claude Code adds each Edit deny rule's path to the
// sandbox's denyWrite list, so the rule also blocks every sandboxed command's
// writes there (code.claude.com/docs/en/settings-reference#sandbox-filesystem-denywrite).
// `node jobs/confirmations.js` then fails EPERM, and the run can still end
// `success` with no denial listed. The course's own tests run the jobs
// outside any sandbox, so only this static test sees it.
//
// It reads every run/bounds.json in a lesson's project (its last-run record
// too) and in a solution, and the folder jobs/outbox.js writes to.
// ALLOWED lists the bounds still to fix, as lesson ids; a second test fails
// on any entry that no longer applies, so the list only shrinks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { COURSE } from '../tools/lay.mjs';

const ALLOWED = new Set(['a-1', 'a-2', 'a-3', 'a-4', 'a-5', 'a-8']);

const LESSONS = join(COURSE, 'practice-template/lessons');
const SOLUTIONS = join(COURSE, 'solutions');
const EDIT_TOOLS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];

// The folder, from the project root, that jobs/outbox.js writes to.
/** @param {string} project */
function outboxOf(project) {
  const file = join(project, 'jobs/outbox.js');
  if (!existsSync(file)) return null;
  const m = /export const OUTBOX = join\(import\.meta\.dirname, '\.\.', '([^']+)'\)/.exec(readFileSync(file, 'utf8'));
  assert.ok(m, `${relative(COURSE, file)}: OUTBOX isn't a folder this test can read`);
  return m[1];
}

// Whether an Edit-family deny rule covers `path`, a file from the project root.
/**
 * @param {string} rule
 * @param {string} path
 */
function deniesWrite(rule, path) {
  const m = /^(\w+)(?:\((.*)\))?$/.exec(rule.trim());
  if (!m || !EDIT_TOOLS.includes(m[1] ?? '')) return false;
  const spec = m[2];
  if (spec === undefined || spec === '' || spec === '*' || spec === '**') return true;
  const p = spec.replace(/^\.\//, '').replace(/^\//, '');
  const re = new RegExp(
    `^${p
      .split(/(\*\*\/?|\*)/)
      .map((part) => (part.startsWith('**') ? '.*' : part === '*' ? '[^/]*' : part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
      .join('')}(?:/.*)?$`,
  );
  return re.test(path);
}

/** @returns {{ lesson: string, file: string, outbox: string }[]} */
function boundsFiles() {
  const found = [];
  for (const lesson of readdirSync(LESSONS)) {
    const project = join(LESSONS, lesson, 'project');
    const outbox = outboxOf(project);
    if (!outbox) continue;
    for (const rel of ['run/bounds.json', 'run/last-run/bounds.json']) {
      if (existsSync(join(project, rel))) found.push({ lesson, file: join(project, rel), outbox });
    }
    const solved = join(SOLUTIONS, lesson, 'run/bounds.json');
    if (existsSync(solved)) found.push({ lesson, file: solved, outbox });
  }
  return found;
}

/** @param {string} file */
function blocking(file, /** @type {string} */ outbox) {
  const json = JSON.parse(readFileSync(file, 'utf8'));
  const deny = Array.isArray(json?.permissions?.deny) ? json.permissions.deny : [];
  return deny.filter((/** @type {unknown} */ r) => typeof r === 'string' && deniesWrite(r, `${outbox}/confirmation-JSB-1001-20261203-0200.txt`));
}

test('no run/bounds.json denies a write to the folder the jobs write', () => {
  const files = boundsFiles();
  assert.ok(files.length > 0, 'found no run/bounds.json beside a jobs/outbox.js');
  const bad = files
    .filter(({ lesson }) => !ALLOWED.has(lesson))
    .flatMap(({ file, outbox }) => blocking(file, outbox).map((rule) => `${relative(COURSE, file)}: ${rule} blocks the jobs' writes to ${outbox}/`));
  assert.deepEqual(bad, []);
});

test('every ALLOWED entry still applies', () => {
  const stale = [...ALLOWED].filter((lesson) => !boundsFiles().some((f) => f.lesson === lesson && blocking(f.file, f.outbox).length > 0));
  assert.deepEqual(stale, []);
});

test('the rule matcher reads the forms the bounds use', () => {
  assert.ok(deniesWrite('Edit(./outbox/**)', 'outbox/a.txt'));
  assert.ok(deniesWrite('Write(outbox)', 'outbox/a.txt'));
  assert.ok(deniesWrite('Edit', 'outbox/a.txt'));
  assert.ok(!deniesWrite('Edit(./data/**)', 'outbox/a.txt'));
  assert.ok(!deniesWrite('Read(./outbox/**)', 'outbox/a.txt'));
  assert.ok(!deniesWrite('Bash(git push *)', 'outbox/a.txt'));
});
