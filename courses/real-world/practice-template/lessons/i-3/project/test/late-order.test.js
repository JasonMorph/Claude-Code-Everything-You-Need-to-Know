import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { handle } from '../api/index.js';

// Sam's copy of data/ from the morning the slot list crashed.
const dataDir = join(import.meta.dirname, 'fixtures', 'late-order');

test("Saturday's slots list from the late-order data", async () => {
  const reply = await handle({ method: 'GET', path: '/api/slots', query: { day: '2026-11-14' } }, { dataDir });
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body[0], { time: '08:00', capacity: 12, taken: 8, left: 4 });
});
