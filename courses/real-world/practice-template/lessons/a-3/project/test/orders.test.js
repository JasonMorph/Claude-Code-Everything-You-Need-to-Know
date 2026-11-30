import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handle } from '../api/index.js';

const made = [];
function freshData() {
  const dir = mkdtempSync(join(tmpdir(), 'bakery-'));
  cpSync(join(import.meta.dirname, '..', 'data'), dir, { recursive: true });
  made.push(dir);
  return dir;
}
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const FRIDAY = new Date(2026, 10, 13, 10, 15);
const order = (slot, extra = {}) => ({
  customer: { name: 'Rosa Pryce', email: 'rosa.pryce@example.com' },
  pickup: { day: '2026-11-14', slot },
  items: [{ id: 'seeded-rye', quantity: 1 }, { id: 'morning-bun', quantity: 2 }],
  ...extra,
});
const post = (dataDir, body) =>
  handle({ method: 'POST', path: '/api/orders', body: JSON.stringify(body) }, { dataDir, now: FRIDAY });

test('a phone order is saved with its total in pence', async () => {
  const dataDir = freshData();
  const reply = await post(dataDir, order('09:30'));
  assert.equal(reply.status, 201);
  assert.equal(reply.body.total, 1040);
  assert.equal(reply.body.placed, '2026-11-13T10:15');
  const saved = JSON.parse(readFileSync(join(dataDir, 'orders.json'), 'utf8'));
  assert.deepEqual(saved.at(-1), reply.body);
});

test('a full slot is refused', async () => {
  const dataDir = freshData();
  const { capacity } = JSON.parse(readFileSync(join(dataDir, 'slots.json'), 'utf8'));
  for (let i = 8; i < capacity; i++) assert.equal((await post(dataDir, order('08:00'))).status, 201);
  const reply = await post(dataDir, order('08:00'));
  assert.equal(reply.status, 409);
  assert.match(reply.body.error, /full/);
});

test('an order for something that is not on the menu is refused', async () => {
  const reply = await post(freshData(), order('09:30', { items: [{ id: 'mince-pie', quantity: 1 }] }));
  assert.equal(reply.status, 400);
});

test('an order with no email for the confirmation is refused', async () => {
  const reply = await post(freshData(), order('09:30', { customer: { name: 'Rosa Pryce' } }));
  assert.equal(reply.status, 400);
});

test('a slot that does not exist is refused', async () => {
  const reply = await post(freshData(), order('12:00'));
  assert.equal(reply.status, 400);
});

test('the orders for one day can be listed', async () => {
  const reply = await handle({ method: 'GET', path: '/api/orders', query: { day: '2026-11-15' } }, { dataDir: freshData() });
  assert.equal(reply.status, 200);
  assert.equal(reply.body.length, 8);
  assert.ok(reply.body.every((o) => o.pickup.day === '2026-11-15'));
});

test('a pickup time that has passed is refused', async () => {
  const dataDir = freshData();
  const saturday = new Date(2026, 10, 14, 10, 30);
  const late = await handle({ method: 'POST', path: '/api/orders', body: JSON.stringify(order('08:00')) }, { dataDir, now: saturday });
  assert.equal(late.status, 400);
  assert.match(late.body.error, /passed/);
  const later = await handle({ method: 'POST', path: '/api/orders', body: JSON.stringify(order('11:00')) }, { dataDir, now: saturday });
  assert.equal(later.status, 201);
});

test('an order can include a paper bag', async () => {
  const reply = await post(freshData(), order('09:30', { items: [{ id: 'juniper-sourdough', quantity: 1 }, { id: 'paper-bag', quantity: 1 }] }));
  assert.equal(reply.status, 201);
  assert.equal(reply.body.total, 530);
});

test('a quantity that is not a whole number from 1 to 20 is refused', async () => {
  for (const quantity of [0, -2, 1.5, 21, '2', undefined]) {
    const reply = await post(freshData(), order('09:30', { items: [{ id: 'juniper-sourdough', quantity }] }));
    assert.equal(reply.status, 400, `quantity ${quantity}`);
    assert.match(reply.body.error, /quantity from 1 to 20/);
  }
});

test('an order whose source is neither phone nor online is refused', async () => {
  const dataDir = freshData();
  const reply = await post(dataDir, order('09:30', { source: 'email' }));
  assert.equal(reply.status, 400);
  const saved = JSON.parse(readFileSync(join(dataDir, 'orders.json'), 'utf8'));
  assert.equal(saved.length, 98);
});

test('the orders for one day come in slot order', async () => {
  const reply = await handle({ method: 'GET', path: '/api/orders', query: { day: '2026-11-15' } }, { dataDir: freshData() });
  assert.deepEqual(reply.body.map((o) => o.pickup.slot), ['09:00', '09:00', '09:00', '09:30', '09:30', '10:00', '10:00', '10:30']);
});
