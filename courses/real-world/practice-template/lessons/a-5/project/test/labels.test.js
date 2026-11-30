import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { labelFor } from '../back-office/labels.js';

const menu = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'menu.json'), 'utf8'));

test("the morning bun's label says it contains almonds", () => {
  const label = labelFor(menu, 'morning-bun');
  assert.equal(label.contains, 'Contains: gluten (wheat), milk, eggs, tree nuts (almonds)');
  assert.equal(label.price, '£2.80');
  assert.equal(label.keeps, 'Best eaten within 1 day');
});

test('every label gives the shop and only its public number', () => {
  for (const item of menu.items) {
    const label = labelFor(menu, item.id);
    assert.match(label.from, /555-0142/);
    assert.deepEqual(JSON.stringify(label).match(/555[ .-]?01\d\d/g), ['555-0142']);
  }
});
