# Juniper Street Bakery

The bakery's website (`website/`, with the online order page `website/order.html`), the back office Theo uses on the counter's tablet (`back-office/`), and the request handlers both call (`api/`), which keep their data in `data/`. `kitchen/` builds the kitchen list, and `jobs/` sends the confirmations and the prep report to `outbox/`.

## Rules

- Prices are whole pence everywhere: 520 means £5.20. Never write a price as a decimal. Only `formatPrice` in `lib/menu.js` turns pence into pounds, for people to read.
- Allergens come from `menu.json`, which comes from Nadia's recipe sheet, `brief/recipe-sheet.md`. Never type an allergen anywhere else, and never add an item without its allergens.
- Never say that an item is free from an allergen, such as "nut-free" or "allergen-free". Say what it contains. The kitchen handles nuts, sesame, soya, milk, eggs and wheat.
- The only phone number on a public page or a label is the shop's, 555-0142. Every other phone number and email address is private, wherever you find it.
- Run `npm test` before you say a change is done.
- Every change adds one line at the end of `README.md` that says how to use it.
- Every file in `outbox/` is a message that has been sent. Never write, change or delete one yourself, and never run a job twice to fix a run that went wrong: find out what was not sent and send only that.

## Commands

- `npm test` runs every test.
- `npm run preview` serves the project. The website is at `/website/`, the order page at `/website/order.html`, the back office at `/back-office/` and the kitchen list, once built, at `/kitchen/`.
- `npm run kitchen` builds the kitchen list for the next pickup day.
