// Phone orders: Theo takes them on the counter's tablet, and they are saved
// in data/orders.json.
import { hasItem, orderTotal } from '../lib/menu.js';
import { slotsFor } from './slots.js';
import { readData, readMenu, writeData } from './store.js';

const refuse = (status, error) => ({ status, body: { error } });
const pad = (n) => String(n).padStart(2, '0');

/** A time as the files write it, such as 2026-11-13T09:05, in the shop's own time. */
export function localTime(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function nextId(orders) {
  const last = Math.max(1000, ...orders.map((o) => Number(o.id.slice(4))));
  return `JSB-${last + 1}`;
}

/** GET /api/orders?day=2026-11-14: that day's orders in slot order, or every order. */
export async function listOrders({ query }, { dataDir }) {
  const orders = await readData(dataDir, 'orders.json');
  if (!query.day) return { status: 200, body: orders };
  const day = orders.filter((o) => o.pickup.day === query.day);
  return { status: 200, body: day.sort((a, b) => (a.pickup.slot < b.pickup.slot ? -1 : a.pickup.slot > b.pickup.slot ? 1 : 0)) };
}

// One order at a time: each order's read, check and write finish before the
// next order's read starts, so two orders that arrive together can't both take
// a slot's last place, and neither write can replace the other. This holds
// within the one server process; a database transaction is the real version.
let queue = Promise.resolve();
function oneAtATime(work) {
  const turn = queue.then(work, work);
  queue = turn.catch(() => {});
  return turn;
}

/** POST /api/orders: saves an order if its slot has room. */
export function createOrder(request, context) {
  return oneAtATime(() => saveOrder(request, context));
}

async function saveOrder({ body }, { dataDir, now }) {
  let input;
  try {
    input = JSON.parse(body);
  } catch {
    return refuse(400, 'The order could not be read.');
  }
  const { source = 'phone', customer = {}, pickup = {}, items = [], notes = '' } = input;
  if (source !== 'phone' && source !== 'online') return refuse(400, 'An order comes by phone or online.');
  if (!customer.name?.trim()) return refuse(400, 'Give the customer\'s name.');
  if (!customer.email?.includes('@')) return refuse(400, 'Give an email address for the confirmation.');
  if (items.length === 0) return refuse(400, 'The order has no items.');
  if (items.some((line) => !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20)) {
    return refuse(400, 'Each item needs a quantity from 1 to 20.');
  }

  const menu = await readMenu();
  if (items.some((line) => !hasItem(menu, line.id))) {
    return refuse(400, 'The order has an item that isn\'t on the menu.');
  }
  const slots = await readData(dataDir, 'slots.json');
  if (!slots.days[pickup.day]?.includes(pickup.slot)) {
    return refuse(400, `There is no ${pickup.slot ?? ''} pickup slot on ${pickup.day ?? 'that day'}.`);
  }
  if (`${pickup.day}T${pickup.slot}` <= localTime(now)) {
    return refuse(400, `The ${pickup.slot} pickup on ${pickup.day} has already passed.`);
  }

  const orders = await readData(dataDir, 'orders.json');
  const slot = slotsFor(pickup.day, slots, orders).find((s) => s.time === pickup.slot);
  if (slot.left <= 0) return refuse(409, `The ${pickup.slot} slot on ${pickup.day} is full.`);

  const order = {
    id: nextId(orders),
    placed: localTime(now),
    source,
    customer: { name: customer.name.trim(), email: customer.email.trim() },
    pickup: { day: pickup.day, slot: pickup.slot },
    items: items.map((line) => ({ id: line.id, quantity: line.quantity })),
    total: orderTotal(menu, items),
    notes,
  };
  orders.push(order);
  await writeData(dataDir, 'orders.json', orders);
  return { status: 201, body: order };
}
