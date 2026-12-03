# Reviewer run, Friday 6 November 2026

Sam's run of a reviewer agent on the phone-order form, kept for the next review. Nobody has checked these yet.

1. `back-office/app.js:21`: the quantity boxes have no labels, so a screen reader can't name them. Fairly sure.
2. `api/orders.js:44-50`: `createOrder` checks that the slot exists and has room, and never compares it with `now`. No test in `test/orders.test.js` sends a pickup time that has passed. Sure.
