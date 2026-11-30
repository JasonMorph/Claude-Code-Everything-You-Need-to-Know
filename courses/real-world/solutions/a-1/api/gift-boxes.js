// Gift boxes: what is in each box, what it costs and every allergen inside
// it, all worked out from its contents in menu.json.
import { allergensOf, findItem, priceOf } from '../lib/menu.js';
import { readMenu } from './store.js';

/** GET /api/gift-boxes: each gift box with its contents, its price in pence and its allergens. */
export async function listGiftBoxes() {
  const menu = await readMenu();
  const boxes = menu.items
    .filter((item) => item.contains)
    .map((box) => ({
      id: box.id,
      name: box.name,
      price: priceOf(menu, box.id),
      contains: box.contains.map((part) => ({ id: part.id, name: findItem(menu, part.id).name, quantity: part.quantity })),
      allergens: allergensOf(menu, box.id),
    }));
  return { status: 200, body: boxes };
}
