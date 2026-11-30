// The words the back office shows, kept apart from the page so the tests
// can check them without a browser.

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-11-14" becomes "Saturday 14 November". */
export function dayName(day) {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return `${DAYS[date.getDay()]} ${d} ${MONTHS[m - 1]}`;
}

/** How much room a slot has left, as Theo reads it. */
export function slotText(slot) {
  return slot.left > 0 ? `${slot.left} left` : 'Full';
}

export const STOCK_UNKNOWN = 'Stock unknown, check the shelf';

/** How many of an item the stock report says are left, or that nobody knows. */
export function stockText(report, id) {
  if (!report.known) return STOCK_UNKNOWN;
  return `${report.items[id] ?? 0} left`;
}
