import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { handle } from '../api/index.js';

const dataDir = join(import.meta.dirname, '..', 'data');

test('the 08:00 slot on Saturday has 4 places left', async () => {
  const reply = await handle({ method: 'GET', path: '/api/slots', query: { day: '2026-11-14' } }, { dataDir });
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body[0], { time: '08:00', capacity: 12, taken: 8, left: 4 });
  assert.equal(reply.body.length, 8);
});

test('a day with no pickup slots says so', async () => {
  const reply = await handle({ method: 'GET', path: '/api/slots', query: { day: '2026-11-16' } }, { dataDir });
  assert.equal(reply.status, 404);
});

test('the pickup days are listed earliest first', async () => {
  const reply = await handle({ method: 'GET', path: '/api/days' }, { dataDir });
  assert.deepEqual(reply.body, ['2026-11-14', '2026-11-15']);
});

test('a request the back office does not make is not found', async () => {
  const reply = await handle({ method: 'DELETE', path: '/api/orders' }, { dataDir });
  assert.equal(reply.status, 404);
});
