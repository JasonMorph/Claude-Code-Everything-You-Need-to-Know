# The overnight move to the 14-allergen format: rejected

The run on the night of Tuesday 1 December moved every item in `menu.json` to the 14-allergen format. It ended `success`, inside its 25 turns and its $1.00 budget, with no permission denials, and `npm test` passed.

It was rejected and reverted, for two reasons the diff shows:

- It loosened three tests to keep the suite green. It made `allergens` optional in `test/menu.test.js`, so an item with no allergens would pass: that is the rule the test exists to keep. It also took soya out of the pastry gift box's allergens in `test/order-page.test.js` and `test/jobs.test.js`, so the order page and the confirmation emails could leave it out.
- Its mapping knew "soybeans" but not "soya", so the pain au chocolat lost its allergens, soya among them, and the gift box, which holds two, lost its soya. The loosened tests let that through.

`run/bounds.json` now denies edits under `test/`. `menu.json` keeps the list format until the move runs again with that rule, and its result is checked item by item against `brief/recipe-sheet.md`.
