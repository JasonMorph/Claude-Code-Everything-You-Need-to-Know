# Can the 08:00 slot be overbooked?

Two reviewers disagreed on Tuesday 1 December. The first said an online order and a phone order that arrive together can both take the 08:00 slot's last place. The second said the capacity check is fine.

The first was right. `createOrder` read `data/orders.json`, checked the slot's room and wrote the file, with an `await` between each step. Two orders that arrive together both read the same room, both pass the check and both get status 201, and the second write replaces the first, so one of them is lost as well. The second reviewer read the check, which is right for one order at a time, and didn't follow two orders through it at once.

`test/overbooking.test.js` sends both orders at once for the last place. On the old handler it fails: both get 201, and one order is missing from the file. On the fix it passes: one 201, one 409, and every saved order is in the file.

The fix runs each order's read, check and write one after another inside the server process. That holds while there is one process and one JSON file. The real version is a database transaction.
