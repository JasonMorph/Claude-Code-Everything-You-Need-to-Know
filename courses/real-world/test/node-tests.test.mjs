// The test runner helper a Check runs a project's own tests with
// (practice-template/checks/lessons/node-tests.mjs): `node --test <files>`
// through the shared command.mjs, each test's name, suites, status and
// failure, and a run that could not start. The projects are written to a
// temporary folder here, since a .js file under test/ would be one of this
// folder's own tests to `node --test courses/real-world/test/`. Run under
// node --test, so NODE_TEST_CONTEXT is set, as when a Check runs in a test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { layChecks } from '../tools/lay.mjs';

const { runNodeTests } = await import(pathToFileURL(join(layChecks(), 'lessons/node-tests.mjs')).href);

/** @param {Record<string, string>} files */
function project(files) {
  const dir = mkdtempSync(join(tmpdir(), 'node-tests-'));
  for (const [path, text] of Object.entries({ 'package.json': '{ "type": "module", "scripts": { "test": "node --test" } }\n', ...files })) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

const SLOTS = `import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book } from '../api/slots.js';

describe('pickup slots', () => {
  test('a slot with room takes an order', () => {
    assert.equal(book({ left: 2 }).left, 1);
  });
  test('a full slot is refused', () => {
    assert.equal(book({ left: 0 }).left, 0, 'the 08:00 slot took a fifth order');
  });
});

test('the 05:00 kitchen list', { skip: 'not built yet' }, () => {});
test('confirmations are sent once', { todo: true }, () => {});
`;
// The slot code with the bug a Lesson's near miss leaves: a full slot still books.
const API = `export function book(slot) {
  return { ...slot, left: slot.left - 1 };
}
`;
const MENU = `import { test } from 'node:test';
import assert from 'node:assert/strict';

test('every item lists its allergens', () => {
  assert.ok(true);
});
`;

test("each test's name, suites, status and failure, with the file and line it failed at", () => {
  const dir = project({ 'api/slots.js': API, 'test/slots.test.js': SLOTS, 'test/menu.test.js': MENU });
  const run = runNodeTests(dir, ['test/slots.test.js', 'test/menu.test.js']);
  assert.equal(run.started, true, run.error);
  assert.equal(run.passed, false);
  assert.deepEqual(run.tests, [
    { name: 'every item lists its allergens', suites: [], status: 'pass', message: null, at: null },
    { name: 'a slot with room takes an order', suites: ['pickup slots'], status: 'pass', message: null, at: null },
    {
      name: 'a full slot is refused',
      suites: ['pickup slots'],
      status: 'fail',
      message: 'AssertionError [ERR_ASSERTION]: the 08:00 slot took a fifth order\n\n-1 !== 0',
      at: `test/slots.test.js:${SLOTS.split('\n').findIndex((line) => line.includes("'a full slot is refused'")) + 1}:3`,
    },
    { name: 'the 05:00 kitchen list', suites: [], status: 'skip', message: null, at: null },
    { name: 'confirmations are sent once', suites: [], status: 'todo', message: null, at: null },
  ]);
  assert.match(run.output, /ℹ fail 1/);
});

test('a run whose tests all pass has passed', () => {
  const fixed = API.replace('slot.left - 1', 'Math.max(slot.left - 1, 0)');
  const run = runNodeTests(project({ 'api/slots.js': fixed, 'test/slots.test.js': SLOTS }), ['test/slots.test.js']);
  assert.equal(run.passed, true);
  assert.deepEqual(run.tests.map((/** @type {{ status: string }} */ t) => t.status), ['pass', 'pass', 'skip', 'todo']);
});

test('a test file that cannot load fails as a test named by its path, with the error that stopped it', () => {
  const dir = project({ 'test/slots.test.js': SLOTS, 'test/menu.test.js': MENU, 'test/syntax.test.js': 'export const = 1;\n' });
  const run = runNodeTests(dir, ['test/syntax.test.js', 'test/slots.test.js', 'test/menu.test.js']);
  assert.equal(run.started, true, run.error);
  const byName = Object.fromEntries(run.tests.map((/** @type {{ name: string }} */ t) => [t.name, t]));
  assert.equal(byName['every item lists its allergens'].status, 'pass');
  const slots = byName['test/slots.test.js'];
  assert.deepEqual([slots.status, slots.at], ['fail', 'test/slots.test.js:1:1']);
  assert.match(slots.message, /^Error \[ERR_MODULE_NOT_FOUND\]: Cannot find module '.*api\/slots\.js'/);
  assert.match(byName['test/syntax.test.js'].message, /^SyntaxError: /);
});

test('a run that cannot start says why: a missing test file, or a run that never finished', () => {
  const dir = project({ 'test/menu.test.js': MENU });
  assert.deepEqual(runNodeTests(dir, ['test/menu.test.js', 'test/slots.test.js']), {
    started: false,
    error: '`node --test` could not find `test/slots.test.js`.',
  });
  const slow = runNodeTests(dir, ['test/menu.test.js'], { timeout: 1 });
  assert.equal(slow.started, false);
  assert.match(slow.error, /^`node --test` did not finish \(.+\)\.$/);
});
