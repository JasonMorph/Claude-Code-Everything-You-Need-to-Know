import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../api/index.js';

test('GET /api/gift-boxes lists each gift box with its contents, price and allergens', async () => {
  const reply = await handle({ method: 'GET', path: '/api/gift-boxes' });
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body, [
    {
      id: 'pastry-gift-box',
      name: 'Pastry gift box',
      price: 1510,
      contains: [
        { id: 'butter-croissant', name: 'Butter croissant', quantity: 2 },
        { id: 'pain-au-chocolat', name: 'Pain au chocolat', quantity: 2 },
        { id: 'morning-bun', name: 'Morning bun', quantity: 1 },
        { id: 'cardamom-knot', name: 'Cardamom knot', quantity: 1 },
      ],
      allergens: ['gluten (wheat)', 'milk', 'eggs', 'soya', 'tree nuts (almonds)'],
    },
  ]);
});
