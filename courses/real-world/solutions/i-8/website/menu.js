// Fills the menu page from menu.json, the file the back office reads too.
import { SECTIONS, allergensOf, formatPrice, priceOf } from '../lib/menu.js';

const escape = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** The menu's items as HTML, a heading and a list for each section. */
export function menuHtml(menu) {
  return SECTIONS.map((section) => {
    const items = menu.items.filter((item) => item.section === section);
    if (items.length === 0) return '';
    const rows = items.map((item) => {
      const allergens = allergensOf(menu, item.id);
      const contains = allergens
        ? `Contains: ${allergens.join(', ')}`
        : 'Ask us about allergens.';
      return `<li>
        <div class="item"><h3>${escape(item.name)}</h3><span class="price">${formatPrice(priceOf(menu, item.id, 1))}</span></div>
        <p>${escape(item.description)}</p>
        <p class="contains">${escape(contains)}</p>
      </li>`;
    });
    return `<h2>${section}</h2>\n<ul class="menu">${rows.join('')}</ul>`;
  }).join('\n');
}

if (typeof document !== 'undefined') {
  const target = document.querySelector('#menu-items');
  try {
    const response = await fetch('../menu.json');
    target.innerHTML = menuHtml(await response.json());
  } catch {
    target.innerHTML = '<p>The menu didn\'t load. Ring us on 555-0142 to hear what\'s on today.</p>';
  }
}
