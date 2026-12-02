// The back office page: a pickup day's orders by slot, the phone-order form
// and the till's stock. Everything it shows comes from the request handlers
// in api/ and from menu.json.
import { SECTIONS, formatPrice, orderTotal, priceOf } from '../lib/menu.js';
import { STOCK_UNKNOWN, dayName, slotText, stockText } from './view.js';

const $ = (selector) => document.querySelector(selector);
const escape = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const get = async (path) => (await fetch(path)).json();

const menu = await get('../menu.json');
const form = $('#order-form');
// Everything Theo can sell: the menu by section, then the extras.
const sellable = [
  ...SECTIONS.flatMap((section) => menu.items.filter((item) => item.section === section)),
  ...(menu.extras ?? []),
];
const nameOf = (id) => sellable.find((i) => i.id === id)?.name ?? id;

function showItems() {
  $('#order-items').innerHTML = sellable
    .map(
      (item) => `<label class="qty">
        <span>${escape(item.name)} <small>${formatPrice(priceOf(menu, item.id, 1))}</small></span>
        <input type="number" name="qty-${item.id}" min="0" max="20" value="0" inputmode="numeric">
      </label>`,
    )
    .join('');
}

function chosenLines() {
  return sellable
    .map((item) => ({ id: item.id, quantity: Number(form.elements[`qty-${item.id}`].value) }))
    .filter((line) => line.quantity > 0);
}

function showTotal() {
  $('#order-total').textContent = formatPrice(orderTotal(menu, chosenLines()));
}

async function showDay(day) {
  const [slots, orders, stock] = await Promise.all([
    get(`/api/slots?day=${day}`),
    get(`/api/orders?day=${day}`),
    get('/api/stock'),
  ]);
  $('#slots').innerHTML = slots
    .map((slot) => {
      const here = orders.filter((o) => o.pickup.slot === slot.time);
      const rows = here
        .map((o) => {
          const items = o.items.map((l) => `${l.quantity} × ${escape(nameOf(l.id))}`).join(', ');
          return `<li><strong>${escape(o.customer.name)}</strong> ${items} <span class="total">${formatPrice(o.total)}</span></li>`;
        })
        .join('');
      return `<section class="slot${slot.left > 0 ? '' : ' full'}">
        <h3>${slot.time} <span class="room">${slotText(slot)}</span></h3>
        ${rows ? `<ul>${rows}</ul>` : '<p class="empty">No orders yet</p>'}
      </section>`;
    })
    .join('');
  form.elements.slot.innerHTML = slots
    .map((slot) => `<option value="${slot.time}"${slot.left > 0 ? '' : ' disabled'}>${slot.time}, ${slotText(slot)}</option>`)
    .join('');
  $('#stock').innerHTML = stock.known
    ? menu.items
        .filter((item) => !item.contains)
        .map((item) => `<li>${escape(item.name)} <span>${stockText(stock, item.id)}</span></li>`)
        .join('')
    : `<li class="unknown">${STOCK_UNKNOWN}</li>`;
}

form.addEventListener('input', showTotal);
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const day = $('#day').value;
  const response = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: 'phone',
      customer: { name: form.elements.name.value, email: form.elements.email.value },
      pickup: { day, slot: form.elements.slot.value },
      items: chosenLines(),
      notes: form.elements.notes.value,
    }),
  });
  const reply = await response.json();
  if (response.ok) {
    $('#form-message').textContent = `Saved ${reply.id} for ${reply.customer.name}: ${dayName(day)} at ${reply.pickup.slot}, ${formatPrice(reply.total)}.`;
    form.reset();
    showTotal();
    await showDay(day);
  } else {
    $('#form-message').textContent = reply.error;
  }
});

const days = await get('/api/days');
$('#day').innerHTML = days.map((d) => `<option value="${d}">${dayName(d)}</option>`).join('');
$('#day').addEventListener('change', () => showDay($('#day').value));
showItems();
showTotal();
await showDay(days[0]);
