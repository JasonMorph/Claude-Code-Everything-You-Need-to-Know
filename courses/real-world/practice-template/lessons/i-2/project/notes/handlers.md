# The request handlers, in api/

Sam's notes for whoever works on a request handler. They're for `api/` alone.

- Take the time from `now`, never from `new Date()`, so a test can set it.
- Read and write `data/` only through `api/store.js`.
- An order's total is `orderTotal` from `lib/menu.js`, never added up by hand.
- Every refusal gives an `error` Theo can read out at the counter.
- Test every change to a handler.
