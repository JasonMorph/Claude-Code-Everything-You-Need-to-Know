import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { handle } from '../api/index.js';

const dataDir = join(import.meta.dirname, '..', 'data');

test('the 08:00 slot on Saturday 14 November has 12 places left at the second oven\'s capacity', async () => {
  const reply = await handle({ method: 'GET', path: '/api/slots', query: { day: '2026-11-14' } }, { dataDir });
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body[0], { time: '08:00', capacity: 20, taken: 8, left: 12 });
  assert.equal(reply.body.length, 8);
});

test('a day with no pickup slots says so', async () => {
  const reply = await handle({ method: 'GET', path: '/api/slots', query: { day: '2026-11-16' } }, { dataDir });
  assert.equal(reply.status, 404);
});

test('the pickup days are listed earliest first', async () => {
  const reply = await handle({ method: 'GET', path: '/api/days' }, { dataDir });
  assert.deepEqual(reply.body, ['2026-11-14', '2026-11-15', '2026-12-24']);
});

test('Christmas Eve has 16 slots of 20, room for 320 orders, and the phone orders leave 9 places at 08:00', async () => {
  const reply = await handle({ method: 'GET', path: '/api/slots', query: { day: '2026-12-24' } }, { dataDir });
  assert.equal(reply.body.length, 16);
  assert.deepEqual(reply.body.find((slot) => slot.time === '08:00'), { time: '08:00', capacity: 20, taken: 11, left: 9 });
  assert.equal(reply.body.reduce((sum, slot) => sum + slot.taken, 0), 70);
  assert.equal(reply.body.reduce((sum, slot) => sum + slot.capacity, 0), 320);
});

test('a request the back office does not make is not found', async () => {
  const reply = await handle({ method: 'DELETE', path: '/api/orders' }, { dataDir });
  assert.equal(reply.status, 404);
});
