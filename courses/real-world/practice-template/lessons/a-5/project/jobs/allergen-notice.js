// Tells every customer whose order holds an item that its allergens changed.
//   node jobs/allergen-notice.js praline-twist hazelnut
// The second word names the change. Each notice's file name carries the
// change and the order, so a second run sends nobody a second notice.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { affectedOrders, noticeFor } from './messages.js';
import { OUTBOX, sendOnce } from './outbox.js';

const root = join(import.meta.dirname, '..');
const read = async (path) => JSON.parse(await readFile(join(root, path), 'utf8'));

const [itemId, change] = process.argv.slice(2);
if (!itemId || !/^[a-z0-9-]+$/.test(change ?? '')) {
  console.error('Usage: node jobs/allergen-notice.js <item id> <change name>');
  process.exit(2);
}
const [menu, orders] = await Promise.all([read('menu.json'), read('data/orders.json')]);
const affected = affectedOrders(menu, orders, itemId, new Date());
let sentNow = 0;
for (const order of affected) {
  if (await sendOnce(OUTBOX, `notice-${change}-${order.id}.txt`, noticeFor(menu, order, itemId))) sentNow += 1;
}
console.log(`${affected.length} orders hold ${itemId}: ${sentNow} notices sent now, ${affected.length - sentNow} sent before.`);
