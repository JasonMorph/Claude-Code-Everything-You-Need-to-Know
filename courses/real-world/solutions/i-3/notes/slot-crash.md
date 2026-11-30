# Why the slot list crashed on Saturday's orders

Claude's first answer, from the error alone, blamed a missing `await`, but line 29 of `api/slots.js` already awaits the orders. It was missing the orders it crashed on, not a bigger model.

With `test/fixtures/late-order/orders.json` added with `@`, on the same model and effort, it found the cause: order JSB-1029 is for 12:00 on Saturday 14 November, a slot `slots.json` doesn't list, so `slotsFor` finds no row for it at line 10 of `api/slots.js`, and line 11 throws the TypeError.
