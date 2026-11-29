// Stock: the till writes data/stock.json when it exports at closing time.
import { readData } from './store.js';

/** GET /api/stock: how many of each item the till last counted, and when. */
export async function stockReport(request, { dataDir }) {
  const stock = await readData(dataDir, 'stock.json');
  return { status: 200, body: { known: true, counted: stock.counted, items: stock.items } };
}
