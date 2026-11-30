import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { allergensOf } from '../lib/menu.js';
import { menuHtml } from '../website/menu.js';
import { itemRow } from '../website/order.js';
import { labelFor } from '../back-office/labels.js';
import { kitchenHtml, kitchenList } from '../kitchen/list.js';
import { affectedOrders, confirmationFor, noticeFor } from '../jobs/messages.js';
import { sendOnce, sent } from '../jobs/outbox.js';

const read = (path) => JSON.parse(readFileSync(join(import.meta.dirname, '..', path), 'utf8'));
const menu = read('menu.json');
const orders = read('data/orders.json');
const slots = read('data/slots.json');
const praline = menu.items.find((item) => item.id === 'praline-twist');
const HAZELNUT = 'tree nuts (almonds, hazelnuts)';
const LAUNCH_MORNING = new Date(2026, 11, 4, 7, 30);
const made = [];
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

test("the praline twist's allergens in menu.json follow Brindle Lane's email", () => {
  assert.deepEqual(allergensOf(menu, 'praline-twist'), ['gluten (wheat)', 'milk', 'eggs', HAZELNUT]);
  assert.match(praline.description, /hazelnut/);
});

test('the website, the order page and the shelf label all say hazelnuts', () => {
  assert.match(menuHtml(menu), /Contains: gluten \(wheat\), milk, eggs, tree nuts \(almonds, hazelnuts\)/);
  assert.match(itemRow(menu, praline), /tree nuts \(almonds, hazelnuts\)/);
  assert.equal(labelFor(menu, 'praline-twist').contains, `Contains: gluten (wheat), milk, eggs, ${HAZELNUT}`);
});

test("the kitchen list's labels say hazelnuts", () => {
  const html = kitchenHtml(kitchenList(menu, orders, '2026-12-24', slots));
  assert.match(html, /Praline twist <span class="contains">Contains: gluten \(wheat\), milk, eggs, tree nuts \(almonds, hazelnuts\)/);
  assert.doesNotMatch(html, /Praline twist <span class="contains">[^<]*tree nuts \(almonds\)</);
});

test('each of the 9 orders that hold a praline twist gets one notice, and a second run sends none', async () => {
  const affected = affectedOrders(menu, orders, 'praline-twist', LAUNCH_MORNING);
  assert.equal(affected.length, 9);
  assert.ok(affected.every((order) => order.pickup.day === '2026-12-24'));

  const outbox = mkdtempSync(join(tmpdir(), 'outbox-'));
  made.push(outbox);
  for (let run = 0; run < 2; run++) {
    for (const order of affected) await sendOnce(outbox, `notice-hazelnut-${order.id}.txt`, noticeFor(menu, order, 'praline-twist'));
  }
  const notices = await sent(outbox);
  assert.equal(notices.length, 9);
  const text = readFileSync(join(outbox, notices[0]), 'utf8');
  assert.match(text, /now contains: gluten \(wheat\), milk, eggs, tree nuts \(almonds, hazelnuts\)/);
  assert.match(text, /ring us on 555-0142/);
});

test('a confirmation sent from now on says hazelnuts', () => {
  const order = read('data/orders.json').find((o) => o.items.some((line) => line.id === 'praline-twist'));
  assert.match(confirmationFor(menu, order), /tree nuts \(almonds, hazelnuts\)/);
});
