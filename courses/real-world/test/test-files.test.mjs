// This folder's own test files, as `node --test courses/real-world/test/`
// runs them. A file that clears NODE_TEST_CONTEXT at its top level, before
// its first test() call, makes node:test take it for a run of its own: it
// prints a second summary and reports the file to the runner as one test, so
// the run undercounts (ticket 70). A file that must keep the variable out of
// the commands its Check runs clears it in a before() hook instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOP_LEVEL_CLEAR = /^(?:delete\s+process\.env\.NODE_TEST_CONTEXT\b|process\.env\.NODE_TEST_CONTEXT\s*=)/m;

test('no test file clears NODE_TEST_CONTEXT at its top level', () => {
  const files = readdirSync(HERE).filter((f) => f.endsWith('.test.mjs'));
  assert.ok(files.length > 1, 'the folder lists its test files');
  const offenders = files.filter((f) => TOP_LEVEL_CLEAR.test(readFileSync(`${HERE}/${f}`, 'utf8')));
  assert.deepEqual(offenders, []);
});
