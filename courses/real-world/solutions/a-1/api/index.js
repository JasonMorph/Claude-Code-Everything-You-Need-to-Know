// The back office's requests, by method and path. server.js passes each
// /api/ request here; the tests call handle() or a handler directly.
import { listGiftBoxes } from './gift-boxes.js';
import { createOrder, listOrders } from './orders.js';
import { listDays, listSlots } from './slots.js';
import { stockReport } from './stock.js';
import { DATA } from './store.js';

export const ROUTES = {
  'GET /api/days': listDays,
  'GET /api/slots': listSlots,
  'GET /api/orders': listOrders,
  'POST /api/orders': createOrder,
  'GET /api/stock': stockReport,
  'GET /api/gift-boxes': listGiftBoxes,
};

/**
 * Answers one request: { method, path, query, body } in, { status, body } out.
 * The context says where the data is and what time it is, for tests.
 */
export async function handle(request, { dataDir = DATA, now = new Date() } = {}) {
  const route = ROUTES[`${request.method} ${request.path}`];
  if (!route) return { status: 404, body: { error: `There is no ${request.method} ${request.path}.` } };
  return route({ query: {}, body: '', ...request }, { dataDir, now });
}
