# The back office kit

What lets Sam, or anyone after him, extend the back office in a fresh session without the person who built it.

## What it does

- `CLAUDE.md` holds the rules every session follows: whole pence, allergens only from `menu.json`, no "free from" claims, and only the shop's number in public.
- `.claude/rules/api.md` holds the request-handler rules. It loads only when a session works on a file in `api/`.
- `/add-menu-item <item>` adds an item with its price, allergens, label and test, including a gift box made of other items. It stops when the recipe sheet gives no allergens for the item.
- The `back-office-reviewer` agent reads a change without editing anything and reports problems with their file and line. The skill hands it every new item.
- `.claude/settings.json` is shared by everyone: Claude can't read or edit `.env`, `npm test` runs without asking, `npm install` asks first, the sandbox is on, and the till's refund tool is denied.
- The number guard, `.claude/hooks/no-private-numbers.sh`, blocks any edit through Claude's Edit or Write tools that would put a phone number other than 555-0142 on the website, the back office or `menu.json`. It also blocks when it can't read the edit, and the settings block the edit if the guard can't run at all.
- `npm test` fails if a public page, a label or a menu item gives any number but 555-0142, so the rule holds for an edit the guard never saw.
- The till connection, in `.mcp.json`, runs `juniper-till-mcp` pinned at version 2.3.1, and the settings allow only its read tools. When it's down, the skill carries on from the recipe sheet and says so, and the back office shows "Stock unknown, check the shelf".

## What it does not do

- It doesn't know an item's allergens unless the recipe sheet gives them. It stops and asks.
- It doesn't see an edit made by hand outside Claude Code, or one Claude makes with a shell command such as `sed`, except through `npm test`.
- It doesn't add the item to the till. Nadia does that.
- It doesn't check that a slot's time has passed for an order already saved, only for a new one.

## Last tested

Monday 16 November 2026: Sam added the pastry gift box from a fresh session with `/add-menu-item pastry gift box`. `npm test` passed, the box's label lists the allergens of all six pastries, and the guard blocked Nadia's mobile on the website and let the shop's number through.
