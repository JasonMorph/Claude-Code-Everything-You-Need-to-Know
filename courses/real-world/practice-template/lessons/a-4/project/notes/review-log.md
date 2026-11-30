# Review of the phone-order form, Friday 13 November 2026

The back-office-reviewer read `back-office/index.html`, `back-office/app.js`, `api/orders.js` and `test/orders.test.js`.

1. "The quantity boxes have no labels, so a screen reader can't name them." Not acted on. Each box sits inside its own `<label>` with the item's name, in `back-office/app.js` where `showItems` builds them.
2. "The form accepts a pickup time that has already passed, and no test covers it." Acted on. The test "a pickup time that has passed is refused" in `test/orders.test.js` failed before the change to `api/orders.js` and passes after it.
