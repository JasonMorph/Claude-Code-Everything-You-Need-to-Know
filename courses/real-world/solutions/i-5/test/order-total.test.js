import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatPrice, orderTotal } from '../lib/menu.js';

const menu = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'menu.json'), 'utf8'));

test('an order total is whole pence', () => {
  const total = orderTotal(menu, [
    { id: 'juniper-sourdough', quantity: 1 },
    { id: 'butter-croissant', quantity: 2 },
  ]);
  // menu.json prices the sourdough at 520 and a butter croissant at 220.
  assert.equal(total, 960);
});

test('prices are shown in pounds and pence', () => {
  assert.equal(formatPrice(960), '£9.60');
  assert.equal(formatPrice(5), '£0.05');
  assert.equal(formatPrice(1510), '£15.10');
});

test('an item that is not on the menu has no price', () => {
  assert.throws(() => orderTotal(menu, [{ id: 'mince-pie', quantity: 1 }]), /no "mince-pie" on the menu/);
});

test('a paper bag and a cake box come to 30p', () => {
  const total = orderTotal(menu, [
    { id: 'paper-bag', quantity: 1 },
    { id: 'cake-box', quantity: 1 },
  ]);
  assert.equal(total, 30);
  assert.equal(formatPrice(total), '£0.30');
});
