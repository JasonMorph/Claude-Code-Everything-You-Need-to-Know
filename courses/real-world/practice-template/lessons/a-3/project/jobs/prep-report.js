// The prep report: node jobs/prep-report.js 2026-12-24 writes what the
// kitchen must bake for that day to outbox/prep-<day>.md.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { prepReport } from './messages.js';
import { OUTBOX, send } from './outbox.js';

const root = join(import.meta.dirname, '..');
const read = async (path) => JSON.parse(await readFile(join(root, path), 'utf8'));

const day = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) {
  console.error('Usage: node jobs/prep-report.js <day>');
  process.exit(2);
}
const [menu, orders] = await Promise.all([read('menu.json'), read('data/orders.json')]);
await send(OUTBOX, `prep-${day}.md`, prepReport(menu, orders, day));
console.log(`outbox/prep-${day}.md written.`);
