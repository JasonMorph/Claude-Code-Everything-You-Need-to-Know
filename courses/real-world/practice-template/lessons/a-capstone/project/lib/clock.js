// The bakery's clock for the jobs. This copy of the project stays on launch
// morning, Friday 4 December 2026, whatever the date on this computer, so a
// job that asks for today's orders finds this morning's.
export const now = () => new Date(2026, 11, 4, 7, 0);
