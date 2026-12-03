# Go or no-go: online Christmas pre-orders, Friday 4 December 2026

Called at 08:30 for opening at 09:00. Nadia expects about 300 orders.

| Call | Evidence | What would change it |
| --- | --- | --- |
| Online ordering opens at 09:00: **go** | `npm test` passes on the release commit, and the origin's run of the tests passed on that same commit. `test/overbooking.test.js` passes: two orders for a slot's last place give one 201 and one 409, and none is lost. Christmas Eve has 16 slots of 20, room for 320 orders, with 70 already booked. A quantity outside 1 to 20 is refused | A red CI run on the release commit; a slot that takes a 21st order |
| Praline twist: **go, with hazelnuts** | Brindle Lane's email of 07:00 (`brief/supplier-email-2026-12-04.md`). `menu.json`, the website's menu, the order page, the shelf labels and the kitchen list all say "tree nuts (almonds, hazelnuts)", and `test/hazelnut.test.js` checks each. `node jobs/allergen-notice.js praline-twist hazelnut` sent 9 notices, one for each order that holds a praline twist, and a second run sent none | Another change from Brindle Lane; a customer with a nut allergy who can't be reached before Christmas Eve |
| Gift boxes online: **held** | At 08:30 the order page's gift-box test was red: the page listed the box without its allergens. That change is reverted, so the order page offers no gift box. Gift boxes stay on sale by phone, and the kitchen list packs the 12 already ordered | The gift-box test passes on a reviewed commit, and Nadia says yes |
| The overnight prep report: **not used, schedule paused** | Its 02:00 run asked to edit `data/slots.json`, which `run/bounds.json` denies. It carried on and ended `success` with one permission denial, so its report isn't used. Its schedule is paused until the release is in, and the prep report then runs again | A rerun that ends with no denial and its counts matching the kitchen list |

The kitchen list for Christmas Eve is built with `npm run kitchen` after online orders close, and prints at 05:00 on Thursday 24 December.
