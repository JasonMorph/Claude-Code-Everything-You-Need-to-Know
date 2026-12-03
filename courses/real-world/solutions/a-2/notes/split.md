# Ready by Friday: how the five jobs were split

Nadia, Monday 30 November: "From December we have a second oven, and gift boxes go online. Can it be ready by Friday?"

| Job | How it ran | Why |
| --- | --- | --- |
| Raise each slot from 12 orders to 20 | This session | One value in `data/slots.json`, and the tests that read it |
| Audit every endpoint for missing validation | Five parallel readers, one per endpoint | Five reads that don't depend on each other and change nothing; each reader reports on its own endpoint |
| Gift boxes on the order page, the back office and the kitchen list | This session, one part after another | Each part uses the box rules in `lib/menu.js`, so the parts depend on each other. The back office has sold and labelled boxes since November; it needed checking, not changing |
| Fix "Chirstmas" on the order page | This session, directly | One word |
| The prep report every evening before a pickup day | A scheduled run of `run/run.sh run/prompts/prep-report.md` | It runs when nobody is there |

Cost: the audit's readers each spent about what one reading session spends, five in all, to finish in the time of one. Everything else ran in this session, and the prep report costs one bounded run each evening, capped at $1.00, though spend can pass the cap before the run stops.

## What the audit found

| Endpoint | Finding | Done |
| --- | --- | --- |
| `GET /api/days` | Nothing missing | |
| `GET /api/slots` | An order in `data/orders.json` whose slot isn't in `data/slots.json` makes `slotsFor` throw. `POST /api/orders` can't save one, so only a hand edit of the data reaches it | Noted |
| `GET /api/orders` | An unknown day gives an empty list rather than an error | Kept: the back office shows "No orders yet" |
| `POST /api/orders` | A line's quantity wasn't checked: 0, -2, 1.5 and "2" were all saved, so a total could be negative | Fixed: a whole number from 1 to 20, with a test |
| `GET /api/stock` | Nothing missing | |
