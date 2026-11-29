import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { allergensOf, priceOf } from '../lib/menu.js';
import { labelFor } from '../back-office/labels.js';

const menu = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'menu.json'), 'utf8'));

test('the pastry gift box costs what its six pastries cost', () => {
  assert.equal(priceOf(menu, 'pastry-gift-box'), 2 * 220 + 2 * 250 + 280 + 290);
  assert.equal(labelFor(menu, 'pastry-gift-box').price, '£15.10');
});

test("the gift box's label lists every allergen of everything in it", () => {
  const box = menu.items.find((item) => item.id === 'pastry-gift-box');
  const inside = new Set(box.contains.flatMap((part) => allergensOf(menu, part.id)));
  const label = labelFor(menu, 'pastry-gift-box');
  for (const allergen of inside) assert.ok(label.contains.includes(allergen), `the label leaves out ${allergen}`);
  assert.match(label.contains, /tree nuts \(almonds\)/);
  assert.doesNotMatch(label.contains, /free/i);
});
