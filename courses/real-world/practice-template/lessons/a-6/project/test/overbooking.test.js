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

const LAUNCH = new Date(2026, 11, 4, 9, 0);
const order = (name, source) => ({
  source,
  customer: { name, email: `${name.toLowerCase().replace(' ', '.')}@example.com` },
  pickup: { day: '2026-12-24', slot: '08:00' },
  items: [{ id: 'butter-croissant', quantity: 2 }],
});
const post = (dataDir, body) =>
  handle({ method: 'POST', path: '/api/orders', body: JSON.stringify(body) }, { dataDir, now: LAUNCH });
const read = (dataDir, name) => JSON.parse(readFileSync(join(dataDir, name), 'utf8'));
const at0800 = (orders) => orders.filter((o) => o.pickup.day === '2026-12-24' && o.pickup.slot === '08:00');

test('an online order and a phone order for the last place at 08:00: one is saved, one is refused, none is lost', async () => {
  const dataDir = freshData();
  const { capacity } = read(dataDir, 'slots.json');
  const before = read(dataDir, 'orders.json');
  for (let i = at0800(before).length; i < capacity - 1; i++) {
    assert.equal((await post(dataDir, order(`Early Bird${i}`, 'online'))).status, 201);
  }
  const [online, phone] = await Promise.all([post(dataDir, order('Nell Varga', 'online')), post(dataDir, order('Omar Haddad', 'phone'))]);
  assert.deepEqual([online.status, phone.status].sort(), [201, 409]);

  const saved = read(dataDir, 'orders.json');
  assert.equal(at0800(saved).length, capacity);
  assert.equal(saved.length, before.length + capacity - at0800(before).length);
  assert.equal(new Set(saved.map((o) => o.id)).size, saved.length);
});

test('orders for different slots that arrive together are all saved', async () => {
  const dataDir = freshData();
  const before = read(dataDir, 'orders.json').length;
  const slots = ['07:00', '07:15', '07:30', '07:45', '08:15'];
  const replies = await Promise.all(
    slots.map((slot, i) => post(dataDir, { ...order(`Same Moment${i}`, 'online'), pickup: { day: '2026-12-24', slot } })),
  );
  assert.deepEqual(replies.map((r) => r.status), [201, 201, 201, 201, 201]);
  assert.equal(read(dataDir, 'orders.json').length, before + slots.length);
});
