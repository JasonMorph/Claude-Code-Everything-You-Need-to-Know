---
name: add-menu-item
description: Use for any change to the menu or prices.
argument-hint: <item name>
---

# Add a menu item

Add `$ARGUMENTS` to the menu.

1. **Find it on the recipe sheet.** Look for `$ARGUMENTS` in `brief/recipe-sheet.md`. If it isn't there, or its Allergens cell is empty, stop and tell the user. Don't guess the allergens and don't take them from anywhere else.

2. **Add it to `menu.json`** with every field the other items have:
   - `id`: the name in lower-case kebab-case, for example `chestnut-loaf`.
   - `name`: as the sheet gives it, without the weight.
   - `section`: the sheet's heading it sits under (`Bread`, `Pastries`, `Cakes and biscuits`).
   - `price`: whole pence, so £4.60 is `460`. Never a decimal.
   - `description`: a short line in the style of the others, from the sheet's "What's in it". Put a weight such as `800 g.` first if the sheet gives one.
   - `allergens`: the sheet's allergens, copied exactly, lower-case, one string each, for example `"gluten (wheat)"`.
   - `keepsDays`: the sheet doesn't give this. Ask the user unless they've already said.

   Put it in its section, after the items already there.

3. **Add a test** in `test/`, named after the item, for example `test/chestnut-loaf.test.js`. Follow `test/labels.test.js`: load `menu.json`, call `labelFor(menu, '<id>')` and check `contains`, `price` and `keeps` against the sheet.

4. **Run `npm test`** and fix anything that fails.

5. **Check the label** as `back-office/labels.js` prints it:

   ```sh
   node -e "import('./back-office/labels.js').then(async ({ labelFor }) => { const menu = JSON.parse(require('fs').readFileSync('menu.json', 'utf8')); console.log(labelFor(menu, '<id>')); })"
   ```

   Compare the name, price and `Contains:` line with the sheet and show the label to the user.
