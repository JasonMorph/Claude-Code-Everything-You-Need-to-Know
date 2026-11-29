// Pickup slots: data/slots.json lists each pickup day's slots and how many
// orders one slot can take; data/orders.json says how many each has.
import { readData } from './store.js';

/** Each of the day's slots with its capacity, the orders it has, and the places left. */
export function slotsFor(day, slots, orders) {
  const rows = slots.days[day].map((time) => ({ time, capacity: slots.capacity, taken: 0, left: slots.capacity }));
  for (const order of orders) {
    if (order.pickup.day !== day) continue;
    const row = rows.find((r) => r.time === order.pickup.slot);
    row.taken += 1;
    row.left -= 1;
  }
  return rows;
}

/** GET /api/days: the pickup days, earliest first. */
export async function listDays(request, { dataDir }) {
  const slots = await readData(dataDir, 'slots.json');
  return { status: 200, body: Object.keys(slots.days).sort() };
}

/** GET /api/slots?day=2026-11-14 */
export async function listSlots({ query }, { dataDir }) {
  const slots = await readData(dataDir, 'slots.json');
  if (!slots.days[query.day]) {
    return { status: 404, body: { error: `There are no pickup slots on ${query.day ?? 'that day'}.` } };
  }
  const orders = await readData(dataDir, 'orders.json');
  return { status: 200, body: slotsFor(query.day, slots, orders) };
}
