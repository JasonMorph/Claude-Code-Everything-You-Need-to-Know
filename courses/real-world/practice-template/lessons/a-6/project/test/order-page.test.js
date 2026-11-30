import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handle } from '../api/index.js';
import { itemRow, onlineItems, orderRequest, slotOption } from '../website/order.js';

const menu = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'menu.json'), 'utf8'));
const made = [];
function freshData() {
  const dir = mkdtempSync(join(tmpdir(), 'bakery-'));
  cpSync(join(import.meta.dirname, '..', 'data'), dir, { recursive: true });
  made.push(dir);
  return dir;
}
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

test('the order page offers every item on the menu, the gift boxes included', () => {
  const ids = onlineItems(menu).map((item) => item.id);
  assert.equal(ids.length, menu.items.length);
  assert.ok(ids.includes('praline-twist'));
  assert.ok(ids.includes('pastry-gift-box'));
});

test('a gift box on the order page shows its price and every allergen of everything inside it', () => {
  const row = itemRow(menu, menu.items.find((item) => item.id === 'pastry-gift-box'));
  assert.match(row, /Pastry gift box, £15\.10/);
  assert.match(row, /Contains: gluten \(wheat\), milk, eggs, soya, tree nuts \(almonds\)/);
  assert.doesNotMatch(row, /free/i);
});

test('each item on the order page shows its price and its allergens', () => {
  const row = itemRow(menu, menu.items.find((item) => item.id === 'morning-bun'));
  assert.match(row, /Morning bun, £2\.80/);
  assert.match(row, /Contains: gluten \(wheat\), milk, eggs, tree nuts \(almonds\)/);
});

test('a full slot cannot be chosen', () => {
  assert.match(slotOption({ time: '08:00', capacity: 12, taken: 12, left: 0 }), /disabled/);
  assert.match(slotOption({ time: '08:00', capacity: 12, taken: 11, left: 1 }), /08:00, 1 left/);
});

test('the order the page sends is saved as an online order, priced from the menu', async () => {
  const body = orderRequest({
    name: 'Ines Okafor',
    email: 'ines.okafor@example.com',
    slot: '09:30',
    quantities: { 'praline-twist': 2, 'juniper-sourdough': 1, 'morning-bun': 0 },
  });
  const now = new Date(2026, 11, 4, 9, 5);
  const reply = await handle({ method: 'POST', path: '/api/orders', body: JSON.stringify(body) }, { dataDir: freshData(), now });
  assert.equal(reply.status, 201);
  assert.equal(reply.body.source, 'online');
  assert.deepEqual(reply.body.items, [{ id: 'praline-twist', quantity: 2 }, { id: 'juniper-sourdough', quantity: 1 }]);
  assert.equal(reply.body.total, 1120);
});
