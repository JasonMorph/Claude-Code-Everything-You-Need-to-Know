// Stock: the till writes data/stock.json when it exports at closing time.
// A count from an earlier day says nothing about today's shelves.
import { localTime } from './orders.js';
import { readData } from './store.js';

/** GET /api/stock: today's till count, or that nobody knows the stock yet today. */
export async function stockReport(request, { dataDir, now }) {
  const stock = await readData(dataDir, 'stock.json');
  if (stock.counted.slice(0, 10) !== localTime(now).slice(0, 10)) {
    return { status: 200, body: { known: false, counted: stock.counted } };
  }
  return { status: 200, body: { known: true, counted: stock.counted, items: stock.items } };
}
