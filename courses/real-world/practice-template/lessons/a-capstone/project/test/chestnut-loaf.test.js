import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { labelFor } from '../back-office/labels.js';

const menu = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'menu.json'), 'utf8'));

test('the chestnut loaf costs £4.60 and its label lists its allergens', () => {
  const label = labelFor(menu, 'chestnut-loaf');
  assert.equal(label.price, '£4.60');
  assert.equal(label.contains, 'Contains: gluten (wheat), milk');
});
