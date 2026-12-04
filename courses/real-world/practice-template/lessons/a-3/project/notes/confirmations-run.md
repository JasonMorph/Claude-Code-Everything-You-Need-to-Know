# The confirmations run of 02:00, Thursday 3 December

Its report said `exit status: 0`, `result subtype: success` and `permission denials: 1`. The one denial was `Bash: node jobs/confirmations.js 2026-12-24 --gift-boxes`. The 58 customers without a gift box got their confirmation; the 12 with one got nothing.

The cause is in `run/last-run/bounds.json`: it allowed `node jobs/confirmations.js 2026-12-24` exactly, and the gift-box command, with its extra flag, matched no allow rule, so the run was refused it and carried on. A run that ends `success` can still have been stopped from doing part of its job; the denials line says which part.

The rerun sent only what failed: `run/run.sh` with a prompt for the gift-box command alone, and that one exact command added to `run/bounds.json`. The turn cap, the budget and the sandbox stayed as they were. The full job was not run again, because each confirmation's file name carries the run's time, so the 58 would each have had a second email.

After the rerun, `outbox/` holds 70 confirmations, one for each customer.
