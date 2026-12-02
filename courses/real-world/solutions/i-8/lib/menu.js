// What the website, the back office and the request handlers all need to
// know about menu.json. Prices are whole pence everywhere; only
// formatPrice turns them into pounds, for people to read.

/** The menu's sections, in the order the website and the back office show them. */
export const SECTIONS = ['Bread', 'Pastries', 'Cakes and biscuits', 'Gift boxes'];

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

/** What `quantity` of this item come to, in pence: one, unless the caller says. A gift box costs what its contents cost. */
export function priceOf(menu, id, quantity = 1) {
  const item = findItem(menu, id);
  if (!item.contains) return item.price * quantity;
  return quantity * item.contains.reduce((sum, part) => sum + priceOf(menu, part.id, part.quantity), 0);
}

/** The allergens in this item. A gift box has every allergen of everything in it. */
export function allergensOf(menu, id) {
  const item = findItem(menu, id);
  if (!item.contains) return item.allergens;
  const all = new Set();
  for (const part of item.contains) {
    for (const allergen of allergensOf(menu, part.id)) all.add(allergen);
  }
  return [...all];
}

/** What an order's lines come to, in pence. Each line is { id, quantity }. */
export function orderTotal(menu, lines) {
  return lines.reduce((sum, line) => sum + priceOf(menu, line.id, line.quantity), 0);
}
