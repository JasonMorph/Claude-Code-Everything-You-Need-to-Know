// What the jobs write: the confirmation each customer gets and the prep
// report the kitchen reads. Kept apart from the outbox so the tests can read
// the words without writing files.
import { allergensOf, findItem, formatPrice, priceOf } from '../lib/menu.js';
import { dayName } from '../back-office/view.js';
import { bakeTotals, boxesToPack } from '../kitchen/list.js';

export const SHOP = 'Juniper Street Bakery, 14 Juniper Street, Kettleford';
export const SHOP_PHONE = '555-0142';

/** Whether an order holds a gift box. */
export const hasGiftBox = (menu, order) => order.items.some((line) => findItem(menu, line.id).contains);

/** The day's orders that one run confirms: those without a gift box, or with giftBoxes those with one. */
export function confirmationsDue(menu, orders, day, { giftBoxes = false } = {}) {
  return orders.filter((order) => order.pickup.day === day && hasGiftBox(menu, order) === giftBoxes);
}

/** The email that confirms one order. */
export function confirmationFor(menu, order) {
  const lines = order.items.flatMap((line) => {
    const item = findItem(menu, line.id);
    const out = [`${line.quantity} × ${item.name}, ${formatPrice(priceOf(menu, line.id) * line.quantity)}`];
    if (item.contains) out.push(`    ${item.description}`);
    if (item.contains || item.allergens) out.push(`    Contains: ${allergensOf(menu, line.id).join(', ')}`);
    return out;
  });
  const first = order.customer.name.split(' ')[0];
  return [
    `To: ${order.customer.name} <${order.customer.email}>`,
    `Subject: Your order ${order.id} for ${dayName(order.pickup.day)}`,
    '',
    `Hello ${first},`,
    '',
    `Thank you for your order. Please collect it on ${dayName(order.pickup.day)} at ${order.pickup.slot}, from 14 Juniper Street.`,
    '',
    ...lines,
    `Total: ${formatPrice(order.total)}, paid when you collect.`,
    '',
    `To change or cancel your order, ring us on ${SHOP_PHONE}.`,
    '',
    SHOP,
    '',
  ].join('\n');
}

/** The prep report for one day: how many orders, and how many of each item to bake. */
export function prepReport(menu, orders, day) {
  const todays = orders.filter((order) => order.pickup.day === day);
  const rows = bakeTotals(menu, todays).map((t) => `| ${t.name} | ${t.quantity} |`);
  const boxes = boxesToPack(menu, todays).map((b) => `| ${b.name} | ${b.quantity} |`);
  return [
    `# Prep for ${dayName(day)}`,
    '',
    `${todays.length} orders.`,
    '',
    '| Item | To bake |',
    '| --- | --- |',
    ...rows,
    ...(boxes.length ? ['', '| Box | To pack |', '| --- | --- |', ...boxes] : []),
    '',
  ].join('\n');
}

/** The day is today or later: written as 2026-12-24, compared as text. */
const today = (now) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** The orders not yet collected that hold this item, on its own or inside a gift box. */
export function affectedOrders(menu, orders, itemId, now) {
  const holds = (id) => id === itemId || (findItem(menu, id).contains ?? []).some((part) => holds(part.id));
  return orders.filter((order) => order.pickup.day >= today(now) && order.items.some((line) => holds(line.id)));
}

/** The email that tells a customer an item in their order now has different allergens. */
export function noticeFor(menu, order, itemId) {
  const item = findItem(menu, itemId);
  const first = order.customer.name.split(' ')[0];
  return [
    `To: ${order.customer.name} <${order.customer.email}>`,
    `Subject: A change to the ${item.name.toLowerCase()} in your order ${order.id}`,
    '',
    `Hello ${first},`,
    '',
    `The ${item.name.toLowerCase()} in your order for ${dayName(order.pickup.day)} has changed. It now contains: ${allergensOf(menu, itemId).join(', ')}.`,
    '',
    `If you'd like to change or cancel your order, ring us on ${SHOP_PHONE}.`,
    '',
    SHOP,
    '',
  ].join('\n');
}
