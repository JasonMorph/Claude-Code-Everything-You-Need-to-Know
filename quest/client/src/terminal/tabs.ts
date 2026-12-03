// Roving focus in a tablist (the WAI-ARIA tabs pattern): the arrows go
// round the tabs, and Home and End go to the ends. Kept apart from the
// pane, so it is tested without a terminal.

/** The tab a key moves to from tab `at` of `count`, or null for any other key. */
export function rove(key: string, at: number, count: number): number | null {
  if (count < 1) return null;
  const last = count - 1;
  switch (key) {
    case "ArrowLeft":
      return at <= 0 ? last : at - 1;
    case "ArrowRight":
      return at >= last ? 0 : at + 1;
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return null;
  }
}
