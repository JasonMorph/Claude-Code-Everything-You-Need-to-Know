import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { confirmationFor, confirmationsDue, prepReport } from '../jobs/messages.js';
import { send, sent, stamp } from '../jobs/outbox.js';

const read = (path) => JSON.parse(readFileSync(join(import.meta.dirname, '..', path), 'utf8'));
const menu = read('menu.json');
const orders = read('data/orders.json');
const CHRISTMAS_EVE = '2026-12-24';
const made = [];
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

test('the 70 phone customers are confirmed in two runs: 58 without a gift box, 12 with one', () => {
  assert.equal(confirmationsDue(menu, orders, CHRISTMAS_EVE).length, 58);
  assert.equal(confirmationsDue(menu, orders, CHRISTMAS_EVE, { giftBoxes: true }).length, 12);
});

test('a gift-box confirmation lists what is in the box and its allergens', () => {
  const order = orders.find((o) => o.id === 'JSB-1033');
  const text = confirmationFor(menu, order);
  assert.match(text, /^To: Tess Carver <tess\.carver@example\.com>/);
  assert.match(text, /1 × Pastry gift box, £15\.10/);
  assert.match(text, /two butter croissants, two pains au chocolat, a morning bun and a cardamom knot/);
  assert.match(text, /Contains: gluten \(wheat\), milk, eggs, soya, tree nuts \(almonds\)/);
  assert.match(text, /Thursday 24 December at 07:00/);
  assert.match(text, /ring us on 555-0142/);
});

test('the prep report counts what to bake for the day', () => {
  const report = prepReport(menu, orders, CHRISTMAS_EVE);
  assert.match(report, /^# Prep for Thursday 24 December/);
  assert.match(report, /70 orders\./);
});

test('a sent message is a file in the outbox, named with the run time', async () => {
  const outbox = mkdtempSync(join(tmpdir(), 'outbox-'));
  made.push(outbox);
  assert.equal(stamp(new Date(2026, 11, 3, 2, 0)), '20261203-0200');
  await send(outbox, 'confirmation-JSB-1033-20261203-0200.txt', 'Hello');
  assert.deepEqual(await sent(outbox), ['confirmation-JSB-1033-20261203-0200.txt']);
});
