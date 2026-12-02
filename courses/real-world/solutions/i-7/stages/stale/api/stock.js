// Stock: the till writes data/stock.json when it exports at closing time.
import { localTime } from './orders.js';
import { readData } from './store.js';

/** GET /api/stock: how many of each item the till last counted, and when. */
export async function stockReport(request, { dataDir, now }) {
  const stock = await readData(dataDir, 'stock.json');
  const today = stock.counted.slice(0, 10) === localTime(now).slice(0, 10);
  return { status: 200, body: { known: true, today, counted: stock.counted, items: stock.items } };
}
