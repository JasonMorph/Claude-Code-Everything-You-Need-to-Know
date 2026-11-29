import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { brokenLinks } from '../tools/links.js';

const PHONE = join(import.meta.dirname, 'fixtures', 'phone');

test('skips tel: links, and still reports a missing page whose name starts with tel', () => {
  assert.deepEqual(brokenLinks(PHONE), [{ page: 'index.html', href: 'telephone-orders.html' }]);
});
