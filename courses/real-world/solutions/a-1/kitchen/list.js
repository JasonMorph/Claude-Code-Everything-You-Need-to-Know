// The kitchen list: what to bake for a pickup day, and each order's items
// with the allergens its label must show. kitchen/build.js writes it to
// kitchen/index.html for printing.
import { allergensOf, findItem } from '../lib/menu.js';
import { dayName } from '../back-office/view.js';

const escape = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** The first pickup day on or after this date, or undefined when there is none. */
export function nextPickupDay(slots, now) {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return Object.keys(slots.days).sort().find((day) => day >= today);
}

/**
 * How many of each menu item the day's orders need, in the menu's order. A
 * gift box counts as the pastries inside it. Extras such as paper bags are
 * not baked.
 */
export function bakeTotals(menu, orders) {
  const count = new Map();
  const add = (id, quantity) => {
    const item = menu.items.find((i) => i.id === id);
    if (!item) return;
    if (item.contains) {
      for (const part of item.contains) add(part.id, part.quantity * quantity);
      return;
    }
    count.set(id, (count.get(id) ?? 0) + quantity);
  };
  for (const order of orders) for (const line of order.items) add(line.id, line.quantity);
  return menu.items
    .filter((item) => count.has(item.id))
    .map((item) => ({ id: item.id, name: item.name, quantity: count.get(item.id) }));
}

/** How many of each gift box to pack for the day's orders. */
export function boxesToPack(menu, orders) {
  const count = new Map();
  for (const order of orders) {
    for (const line of order.items) {
      if (menu.items.find((i) => i.id === line.id)?.contains) count.set(line.id, (count.get(line.id) ?? 0) + line.quantity);
    }
  }
  return menu.items
    .filter((item) => count.has(item.id))
    .map((item) => ({ id: item.id, name: item.name, quantity: count.get(item.id) }));
}

/** The kitchen list for one day: the totals, then each slot's orders with their labels. */
export function kitchenList(menu, orders, day, slots) {
  const todays = orders.filter((order) => order.pickup.day === day);
  return {
    day,
    title: `Kitchen list for ${dayName(day)}`,
    orders: todays.length,
    totals: bakeTotals(menu, todays),
    boxes: boxesToPack(menu, todays),
    slots: slots.days[day].map((time) => ({
      time,
      orders: todays
        .filter((order) => order.pickup.slot === time)
        .map((order) => ({
          id: order.id,
          name: order.customer.name,
          notes: order.notes,
          lines: order.items.map((line) => {
            const item = findItem(menu, line.id);
            const allergens = item.contains || item.allergens ? allergensOf(menu, line.id) : null;
            return { quantity: line.quantity, name: item.name, contains: allergens };
          }),
        })),
    })),
  };
}

/** The kitchen list as a page to print. */
export function kitchenHtml(list) {
  const totals = list.totals.map((t) => `<tr><td>${escape(t.name)}</td><td>${t.quantity}</td></tr>`).join('\n');
  const boxes = list.boxes.length
    ? `<h2>To pack</h2>\n<table class="totals"><thead><tr><th>Box</th><th>How many</th></tr></thead>\n  <tbody>\n${list.boxes
        .map((b) => `<tr><td>${escape(b.name)}</td><td>${b.quantity}</td></tr>`)
        .join('\n')}\n  </tbody></table>`
    : '';
  const slots = list.slots
    .filter((slot) => slot.orders.length > 0)
    .map((slot) => {
      const orders = slot.orders.map((order) => {
        const lines = order.lines
          .map((line) => {
            const label = line.contains ? `<span class="contains">Contains: ${escape(line.contains.join(', '))}</span>` : '';
            return `<li>${line.quantity} × ${escape(line.name)} ${label}</li>`;
          })
          .join('\n');
        const notes = order.notes ? `<p class="notes">${escape(order.notes)}</p>` : '';
        return `<article class="order"><h3>${order.id} · ${escape(order.name)}</h3><ul>${lines}</ul>${notes}</article>`;
      });
      return `<section class="slot"><h2>${slot.time}</h2>\n${orders.join('\n')}</section>`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(list.title)} · Juniper Street Bakery</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1>${escape(list.title)}</h1>
  <p>${list.orders} orders. Built by <code>npm run kitchen</code> from <code>data/orders.json</code> and <code>menu.json</code>.</p>
  <h2>To bake</h2>
  <table class="totals"><thead><tr><th>Item</th><th>How many</th></tr></thead>
  <tbody>
${totals}
  </tbody></table>
${boxes}
${slots}
</body>
</html>
`;
}
