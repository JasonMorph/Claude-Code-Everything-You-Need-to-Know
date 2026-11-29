---
name: add-menu-item
description: Use for any change to the menu or prices.
argument-hint: "<item name>"
---

# Add a menu item

1. Find the item in `brief/recipe-sheet.md`. If the sheet gives no allergens for it, stop and ask Nadia. Never add an item without its allergens.
2. Add it to `menu.json`, after the last item in its section, with every field: an id in kebab case, its name, its section, its price in whole pence, a description from what's in it, its allergens and `keepsDays`.
3. Add a test in `test/`, named after the item, that checks its price and that its label lists every allergen in it.
4. Run `npm test`, then open `/back-office/labels.html` in the Preview tab and read the new label.
