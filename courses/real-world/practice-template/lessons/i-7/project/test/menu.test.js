import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SECTIONS } from '../lib/menu.js';

const menu = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'menu.json'), 'utf8'));

test('every menu item has its own id', () => {
  const ids = menu.items.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every price is a whole number of pence', () => {
  for (const item of menu.items) {
    assert.ok(Number.isInteger(item.price) && item.price > 0, `${item.id} costs ${item.price}`);
  }
});

test('every item is in one of the menu sections', () => {
  for (const item of menu.items) assert.ok(SECTIONS.includes(item.section), `${item.id} is in ${item.section}`);
});

test('every menu item lists its allergens', () => {
  for (const item of menu.items) {
    assert.ok(Array.isArray(item.allergens) && item.allergens.length > 0, `${item.id} has no allergen list`);
  }
});
