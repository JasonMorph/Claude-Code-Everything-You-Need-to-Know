// Allergen labels for the shelf and the boxes, printed from menu.json.
import { allergensOf, findItem, formatPrice, priceOf } from '../lib/menu.js';

export const SHOP = 'Juniper Street Bakery, 14 Juniper Street, Kettleford. 555-0142';

/** What one item's label says. */
export function labelFor(menu, id) {
  const item = findItem(menu, id);
  const allergens = allergensOf(menu, id);
  return {
    name: item.name,
    price: formatPrice(priceOf(menu, id, 1)),
    contains: allergens ? `Contains: ${allergens.join(', ')}` : 'Ask us about allergens',
    keeps: `Best eaten within ${item.keepsDays} ${item.keepsDays === 1 ? 'day' : 'days'}`,
    from: SHOP,
  };
}

if (typeof document !== 'undefined') {
  const menu = await (await fetch('../menu.json')).json();
  const escape = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  document.querySelector('#labels').innerHTML = menu.items
    .map((item) => {
      const label = labelFor(menu, item.id);
      return `<article class="label">
        <h2>${escape(label.name)} <span>${label.price}</span></h2>
        <p class="label-contains">${escape(label.contains)}</p>
        <p>${escape(label.keeps)}</p>
        <p class="label-from">${escape(label.from)}</p>
      </article>`;
    })
    .join('');
  document.querySelector('#print').addEventListener('click', () => print());
}
