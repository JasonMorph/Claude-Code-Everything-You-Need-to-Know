// The online order page. Customers choose a Christmas Eve slot and what they
// want, and the order goes to the same POST /api/orders as Theo's phone
// orders, marked "online".
import { SECTIONS, allergensOf, formatPrice, orderTotal, priceOf } from '../lib/menu.js';
import { slotText } from '../back-office/view.js';

export const CHRISTMAS_EVE = '2026-12-24';

const escape = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** What a customer can order online: every menu item, gift boxes included, in the menu's order. */
export function onlineItems(menu) {
  return SECTIONS.flatMap((section) => menu.items.filter((item) => item.section === section));
}

/** One line of the form: a quantity box, the item, its price, what's in a gift box and its allergens. */
export function itemRow(menu, item) {
  const allergens = allergensOf(menu, item.id);
  const contains = allergens ? `Contains: ${allergens.join(', ')}` : 'Ask us about allergens.';
  const inside = item.contains ? `\n    <p class="inside">${escape(item.description)}</p>` : '';
  return `<li>
    <label for="qty-${item.id}">${escape(item.name)}, ${formatPrice(priceOf(menu, item.id))}</label>
    <input id="qty-${item.id}" name="${item.id}" type="number" min="0" max="20" value="0" inputmode="numeric">${inside}
    <p class="contains">${escape(contains)}</p>
  </li>`;
}

/** A slot as the select shows it: the time and its room, or that it's full. */
export function slotOption(slot) {
  const full = slot.left <= 0;
  return `<option value="${slot.time}"${full ? ' disabled' : ''}>${slot.time}, ${slotText(slot)}</option>`;
}

/** The body the page posts: the customer, the slot and every line with a quantity. */
export function orderRequest({ name, email, slot, quantities }) {
  return {
    source: 'online',
    customer: { name, email },
    pickup: { day: CHRISTMAS_EVE, slot },
    items: Object.entries(quantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([id, quantity]) => ({ id, quantity })),
  };
}

if (typeof document !== 'undefined') {
  const $ = (selector) => document.querySelector(selector);
  const form = $('#order-form');
  const message = $('#order-message');
  const menu = await (await fetch('../menu.json')).json();
  const items = onlineItems(menu);
  $('#order-items').innerHTML = items.map((item) => itemRow(menu, item)).join('');

  const quantities = () =>
    Object.fromEntries(items.map((item) => [item.id, Number(form.elements[item.id].value) || 0]));
  const showTotal = () => {
    const lines = orderRequest({ quantities: quantities() }).items;
    $('#order-total').textContent = formatPrice(orderTotal(menu, lines));
  };
  const showSlots = async () => {
    const slots = await (await fetch(`/api/slots?day=${CHRISTMAS_EVE}`)).json();
    $('#slot').innerHTML = slots.map(slotOption).join('');
  };
  form.addEventListener('input', showTotal);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = orderRequest({
      name: form.elements.name.value,
      email: form.elements.email.value,
      slot: form.elements.slot.value,
      quantities: quantities(),
    });
    const response = await fetch('/api/orders', { method: 'POST', body: JSON.stringify(body) });
    const reply = await response.json();
    message.textContent = response.ok
      ? `Thank you. Your order ${reply.id} is booked for ${reply.pickup.slot} on Christmas Eve. We'll email your confirmation before Christmas Eve.`
      : reply.error;
    if (response.ok) form.reset();
    await showSlots();
    showTotal();
  });
  await showSlots();
}
