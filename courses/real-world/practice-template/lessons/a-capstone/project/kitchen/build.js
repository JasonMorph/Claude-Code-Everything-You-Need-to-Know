// npm run kitchen: writes kitchen/index.html, the kitchen list for the next
// pickup day, or for the day you name: node kitchen/build.js 2026-12-24
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { now } from '../lib/clock.js';
import { kitchenHtml, kitchenList, nextPickupDay } from './list.js';

const root = join(import.meta.dirname, '..');
const read = async (path) => JSON.parse(await readFile(join(root, path), 'utf8'));
const [menu, orders, slots] = await Promise.all([read('menu.json'), read('data/orders.json'), read('data/slots.json')]);

const day = process.argv[2] ?? nextPickupDay(slots, now());
if (!slots.days[day]) {
  console.error(day ? `There are no pickup slots on ${day}.` : 'There is no pickup day from today on.');
  process.exit(1);
}
const list = kitchenList(menu, orders, day, slots);
await writeFile(join(import.meta.dirname, 'index.html'), kitchenHtml(list));
console.log(`kitchen/index.html: ${list.title}, ${list.orders} orders`);
