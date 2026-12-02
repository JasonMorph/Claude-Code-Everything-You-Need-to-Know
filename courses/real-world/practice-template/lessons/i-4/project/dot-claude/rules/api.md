---
paths:
  - "api/**"
---

# Request handlers

- A handler takes the request, `{ method, path, query, body }`, and the context, `{ dataDir, now }`, and returns `{ status, body }`.
- Read the time from `now`, never from `new Date()`, so a test can set it.
- Read and write `data/` only through `api/store.js`.
- Money stays in pence. An order's `total` is `orderTotal` from `lib/menu.js`.
- A refusal has a status and an `error` that Theo can read out at the counter.
- Every change to a handler comes with a test in `test/` that calls `handle` with a copy of `data/`.
