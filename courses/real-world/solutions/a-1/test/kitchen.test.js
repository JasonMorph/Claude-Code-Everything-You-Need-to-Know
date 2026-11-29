import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bakeTotals, kitchenHtml, kitchenList, nextPickupDay } from '../kitchen/list.js';

const read = (path) => JSON.parse(readFileSync(join(import.meta.dirname, '..', path), 'utf8'));
const menu = read('menu.json');
const orders = read('data/orders.json');
const slots = read('data/slots.json');
const CHRISTMAS_EVE = '2026-12-24';

test('the kitchen list covers the 70 Christmas Eve orders, slot by slot', () => {
  const list = kitchenList(menu, orders, CHRISTMAS_EVE, slots);
  assert.equal(list.title, 'Kitchen list for Thursday 24 December');
  assert.equal(list.orders, 70);
  assert.equal(list.slots.length, 16);
  assert.equal(list.slots.find((slot) => slot.time === '08:00').orders.length, 11);
});

test('each line on the kitchen list carries the allergens its label must show', () => {
  const list = kitchenList(menu, orders, CHRISTMAS_EVE, slots);
  const lines = list.slots.flatMap((slot) => slot.orders.flatMap((order) => order.lines));
  const praline = lines.find((line) => line.name === 'Praline twist');
  assert.deepEqual(praline.contains, ['gluten (wheat)', 'milk', 'eggs', 'tree nuts (almonds, hazelnuts)']);
  assert.match(kitchenHtml(list), /Praline twist <span class="contains">Contains: gluten \(wheat\), milk, eggs, tree nuts \(almonds, hazelnuts\)/);
});

test('a gift box is baked as the six pastries inside it, and packed as a box', () => {
  const box = [{ items: [{ id: 'pastry-gift-box', quantity: 2 }, { id: 'butter-croissant', quantity: 1 }] }];
  assert.deepEqual(bakeTotals(menu, box), [
    { id: 'butter-croissant', name: 'Butter croissant', quantity: 5 },
    { id: 'pain-au-chocolat', name: 'Pain au chocolat', quantity: 4 },
    { id: 'morning-bun', name: 'Morning bun', quantity: 2 },
    { id: 'cardamom-knot', name: 'Cardamom knot', quantity: 2 },
  ]);
  const list = kitchenList(menu, orders, CHRISTMAS_EVE, slots);
  assert.deepEqual(list.boxes, [{ id: 'pastry-gift-box', name: 'Pastry gift box', quantity: 12 }]);
  assert.ok(!list.totals.some((t) => t.id === 'pastry-gift-box'));
  assert.match(kitchenHtml(list), /<h2>To pack<\/h2>/);
});

test('the printed list gives each slot a page of its own, after the totals', () => {
  const html = kitchenHtml(kitchenList(menu, orders, CHRISTMAS_EVE, slots));
  assert.equal(html.match(/<section class="slot">/g).length, 16);
  const css = readFileSync(join(import.meta.dirname, '..', 'kitchen', 'style.css'), 'utf8');
  assert.match(css, /@media print \{[^@]*\.slot \{\s*break-before: page;/);
});

test('paper bags and cake boxes are not baked', () => {
  const totals = bakeTotals(menu, [{ items: [{ id: 'paper-bag', quantity: 2 }, { id: 'lemon-drizzle', quantity: 3 }] }]);
  assert.deepEqual(totals, [{ id: 'lemon-drizzle', name: 'Lemon drizzle slice', quantity: 3 }]);
});

test('npm run kitchen builds the next pickup day', () => {
  assert.equal(nextPickupDay(slots, new Date(2026, 11, 4, 9, 0)), CHRISTMAS_EVE);
  assert.equal(nextPickupDay(slots, new Date(2026, 11, 25, 9, 0)), undefined);
});
