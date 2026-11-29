import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SECTIONS, allergensOf, priceOf } from '../lib/menu.js';

const menu = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'menu.json'), 'utf8'));

test('every menu item and extra has its own id', () => {
  const ids = [...menu.items, ...menu.extras].map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every price is a whole number of pence', () => {
  for (const item of [...menu.items, ...menu.extras]) {
    const price = priceOf(menu, item.id);
    assert.ok(Number.isInteger(price) && price > 0, `${item.id} costs ${price}`);
  }
});

test('every item is in one of the menu sections', () => {
  for (const item of menu.items) assert.ok(SECTIONS.includes(item.section), `${item.id} is in ${item.section}`);
});

test('every menu item lists its allergens', () => {
  for (const item of menu.items) {
    const allergens = allergensOf(menu, item.id);
    assert.ok(Array.isArray(allergens) && allergens.length > 0, `${item.id} has no allergen list`);
  }
});

test('no item says it is free from an allergen', () => {
  for (const item of menu.items) {
    assert.doesNotMatch(JSON.stringify(item), /free/i, `${item.id} makes a "free from" claim`);
  }
});
