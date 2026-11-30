import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { handle } from '../api/index.js';
import { stockText } from '../back-office/view.js';

const dataDir = join(import.meta.dirname, '..', 'data');

test("the stock report gives the till's count from today", async () => {
  const reply = await handle({ method: 'GET', path: '/api/stock' }, { dataDir, now: new Date(2026, 10, 13, 16, 0) });
  assert.equal(reply.status, 200);
  assert.equal(reply.body.known, true);
  assert.equal(reply.body.items['pumpkin-loaf'], 9);
});

test("yesterday's count is not today's stock", async () => {
  const reply = await handle({ method: 'GET', path: '/api/stock' }, { dataDir, now: new Date(2026, 10, 14, 10, 5) });
  assert.equal(reply.body.known, false);
  assert.equal(reply.body.items, undefined);
  assert.equal(stockText(reply.body, 'pumpkin-loaf'), 'Stock unknown, check the shelf');
});
