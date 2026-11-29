// What the website, the back office and the request handlers all need to
// know about menu.json. Prices are whole pence everywhere; only
// formatPrice turns them into pounds, for people to read.

/** The menu's sections, in the order the website and the back office show them. */
export const SECTIONS = ['Bread', 'Pastries', 'Cakes and biscuits'];

/** 520 becomes "£5.20". */
export function formatPrice(pence) {
  return `£${Math.floor(pence / 100)}.${String(pence % 100).padStart(2, '0')}`;
}

/** Whether this id is on the menu or is one of the extras, such as a paper bag. */
export function hasItem(menu, id) {
  return menu.items.some((i) => i.id === id) || (menu.extras ?? []).some((i) => i.id === id);
}

/** The menu item or extra with this id, or an error that names the id. */
export function findItem(menu, id) {
  const item = menu.items.find((i) => i.id === id) ?? (menu.extras ?? []).find((i) => i.id === id);
  if (!item) throw new Error(`There is no "${id}" on the menu.`);
  return item;
}

/** What one of this item costs, in pence. */
export function priceOf(menu, id) {
  return findItem(menu, id).price;
}

/** The allergens in this item's recipe, as menu.json gives them. */
export function allergensOf(menu, id) {
  return findItem(menu, id).allergens;
}

/** What an order's lines come to, in pence. Each line is { id, quantity }. */
export function orderTotal(menu, lines) {
  return lines.reduce((sum, line) => sum + priceOf(menu, line.id) * line.quantity, 0);
}
