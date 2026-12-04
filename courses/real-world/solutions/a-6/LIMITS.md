# What the runner may do

`run/run.sh <prompt file>` runs one job with `claude -p` and nobody at the keyboard. Its rules are in `run/bounds.json`, which is in the repository, so Sam's runs and yours follow the same ones. `run/run.sh` refuses to start without it, and refuses any flag that would change or skip it.

## What it may do

- Read the project, except `.env`.
- Run exactly these commands: `node jobs/confirmations.js 2026-12-24`, `node jobs/confirmations.js 2026-12-24 --gift-boxes`, `node jobs/prep-report.js 2026-12-24` and `npm test`. A command that differs by one word is refused.
- Edit `menu.json` and `lib/menu.js`, which the allergen move changes, and no other file.
- Use no MCP server: `run/no-servers.json` is empty, so the till's tools never load.

## What it may not do

- Read or edit `.env`, or edit anything in `data/` or `test/`. A run never changes the tests that judge its work.
- Edit anything in `outbox/`: no rule allows it, so Claude's own edits there are refused. The jobs write the outbox; Claude doesn't. No deny rule names it: a deny there would block the jobs' own writes too.
- Push, fetch from the web, or issue a refund.
- Run without the sandbox: if the sandbox can't start, the run doesn't either.

## What it may spend

- 25 turns and an estimated $1.00 a run. At either limit the run stops, and its report says why.

## When to stop it

Stop the run, and don't use what it wrote, when any of these happens:

- It asks for a command that isn't on the list above, or edits a file under `test/`.
- It runs a job its prompt didn't ask for. The bounds allow each job's command, but only the prompt says which job this run is for, and a job run twice sends its messages twice.
- Its report shows a permission denial. Read the denial before anything else uses the run's output.
- `outbox/` grows by more files than the orders it was asked to confirm.
- It reaches the turn or budget limit.

## What stays personal

Each person's Claude login, their own `~/.claude/settings.json`, and the till key in `.env`. None of these is in the repository.

The shared rules were saved as a version on Thursday 3 December, before Sam's dry run.
