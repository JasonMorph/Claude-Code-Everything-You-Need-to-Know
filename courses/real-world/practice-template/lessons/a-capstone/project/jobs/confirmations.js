// Emails each customer with a pickup on the day to confirm their order.
//   node jobs/confirmations.js 2026-12-24               the orders without a gift box
//   node jobs/confirmations.js 2026-12-24 --gift-boxes  the orders with one
// Gift-box orders go out in their own run because their email lists what is
// in the box. Each email's file name carries the run's time, so running the
// same command twice sends everyone a second email.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { now } from '../lib/clock.js';
import { confirmationFor, confirmationsDue } from './messages.js';
import { OUTBOX, send, stamp } from './outbox.js';

const root = join(import.meta.dirname, '..');
const read = async (path) => JSON.parse(await readFile(join(root, path), 'utf8'));

const [day, flag] = process.argv.slice(2);
if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '') || (flag && flag !== '--gift-boxes')) {
  console.error('Usage: node jobs/confirmations.js <day> [--gift-boxes]');
  process.exit(2);
}
const giftBoxes = flag === '--gift-boxes';
const [menu, orders] = await Promise.all([read('menu.json'), read('data/orders.json')]);
const chosen = confirmationsDue(menu, orders, day, { giftBoxes });
const runAt = stamp(now());
for (const order of chosen) {
  await send(OUTBOX, `confirmation-${order.id}-${runAt}.txt`, confirmationFor(menu, order));
}
console.log(`${chosen.length} confirmations sent for ${day}${giftBoxes ? ', gift-box orders' : ', orders without a gift box'}.`);
