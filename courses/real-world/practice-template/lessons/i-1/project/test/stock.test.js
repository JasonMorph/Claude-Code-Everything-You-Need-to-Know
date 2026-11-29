import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { handle } from '../api/index.js';

const dataDir = join(import.meta.dirname, '..', 'data');

test('the stock report gives the till count and when it was taken', async () => {
  const reply = await handle({ method: 'GET', path: '/api/stock' }, { dataDir, now: new Date(2026, 10, 13, 16, 0) });
  assert.equal(reply.status, 200);
  assert.equal(reply.body.counted, '2026-11-13T15:05');
  assert.equal(reply.body.items['pumpkin-loaf'], 9);
});
