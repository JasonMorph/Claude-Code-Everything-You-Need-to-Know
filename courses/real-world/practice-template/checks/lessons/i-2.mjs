// @ts-check
// Decide what Claude should remember (the real-world course, Intermediate
// lesson 1). The check reads the project memory the Learner keeps in
// CLAUDE.md, by what its lines say rather than their exact words: the rules
// that hold every week (whole pence, allergens from menu.json) and none of
// this week's facts (the special, Theo's shifts). It reads the scoped rule
// for the request handlers, by the files its `paths:` match, or api/CLAUDE.md,
// which Claude Code also loads only for work in api/. And it runs the
// project's order total test, after reading menu.json for the paper bag and
// the cake box in pence.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { frontmatter } from '../frontmatter.mjs';
import { quote, timesIn, untouched } from './bakery.mjs';
import { runNodeTests } from './node-tests.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */

export const title = 'Decide what Claude should remember';

export const MEMORY = 'CLAUDE.md';
export const RULES = '.claude/rules';
export const API_MEMORY = 'api/CLAUDE.md';
export const NOTES = 'notes/this-week.md';
export const MENU = 'menu.json';
export const TOTAL_TEST = 'test/order-total.test.js';
// The handler the scoped rule must load for, and files outside api/ it must not.
export const HANDLER = 'api/orders.js';
const OUTSIDE = ['lib/menu.js', 'menu.json', 'website/index.html', 'back-office/app.js', 'test/orders.test.js'];

// Sam's notes, as the start gives them: the rules and the facts that go stale.
const SOURCE = { pence: 7, allergens: 8, special: 5, shifts: 6 };

/** A file's lines, numbered from 1. @param {string} text */
const linesOf = (text) => text.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n').map((line, i) => ({ n: i + 1, line }));
const shown = (/** @type {string} */ line) => quote(line.replace(/\*\*|`/g, '').trim());

// A rule that prices are whole pence: pence (or integers) with money, on the
// line or in the heading it sits under, or with `formatPrice` or a "520 =
// £5.20" example; or a line that forbids writing a price as a decimal.
const MONEY = /\b(?:prices?|money|totals?|amounts?|costs?)\b/i;
const PENCE = /\b(?:pence|pennies|penny|integers?|whole numbers?)\b/i;
const NO_DECIMAL = /\b(?:never|not|no|don['’]t|do not)\b[^\n]*\b(?:decimals?|floats?|floating[- ]point)\b/i;
const EXAMPLE = /\bformatPrice\b|\b\d+\s*(?:=|means|is)\s*£\s?\d/i;
const pence = (/** @type {string} */ line, heading = '') => (PENCE.test(line) || NO_DECIMAL.test(line)) && (MONEY.test(line) || MONEY.test(heading) || EXAMPLE.test(line));

// A rule that allergens come from menu.json (or the recipe sheet it is made
// from), "allergens" on the line or in its heading.
const ALLERGEN = /\ballergens?\b/i;
const MENU_SOURCE = /\bmenu\.json\b|\brecipe[- ]sheet\b/i;
const allergens = (/** @type {string} */ line, heading = '') => (ALLERGEN.test(line) || ALLERGEN.test(heading)) && MENU_SOURCE.test(line);

// This week's facts: the special, and Theo's shifts, as lines 5 and 6 of
// Sam's notes give them. A line that names specials or shifts only to send
// a reader to the notes, or to rule them out of memory, holds neither.
const SPECIAL = /\bfocaccia\b|\bchestnut and sage\b|£\s?4\.20\b|\bsell(?:s|ing)? out\b/i;
const SHIFT = /\btues(?:day)? to sat(?:urday)?\b|\b0?6[:.]30\b|\b14[:.]30\b|\bcovers? the counter\b/i;
const PERSON = /\b(?:theo|sam)\b/i;
const POINTER = /this-week\.md|\bnotes\/|\b(?:no|not|never|don['’]t|do not|without|keep)\b[^.]*\b(?:specials?|shifts?|rotas?)\b/i;
const special = (/** @type {string} */ line) => SPECIAL.test(line) || (/\bspecials?\b/i.test(line) && !POINTER.test(line));
const shift = (/** @type {string} */ line) => SHIFT.test(line) || (PERSON.test(line) && timesIn(line).length > 0) || (/\bshifts?\b|\brota\b/i.test(line) && !POINTER.test(line));

/**
 * Where else in the project a rule `has` sits: the first line of a rule
 * file or of api/CLAUDE.md that holds it, as "`path` line n".
 * @param {Repo} repo
 * @param {(line: string) => boolean} has
 */
function elsewhere(repo, has) {
  for (const path of [...ruleFiles(repo), API_MEMORY]) {
    const text = repo.read(path);
    if (text === null) continue;
    const at = linesOf(text).find((l) => has(l.line));
    if (at) return `\`${path}\` line ${at.n}`;
  }
  return null;
}

/** @type {Item} */
export const memoryRules = {
  text: '`CLAUDE.md` holds the rule that prices are whole pence and the rule that allergens come from `menu.json`, and no special or shift',
  check(repo) {
    const text = repo.read(MEMORY);
    if (text === null) return `There's no \`${MEMORY}\` in the project's folder. Save one with only the rules that hold every week, from \`${NOTES}\`.`;
    // Each line with the heading it sits under.
    let heading = '';
    const lines = linesOf(text).flatMap((l) => {
      if (/^\s*#/.test(l.line)) {
        heading = l.line;
        return [];
      }
      return l.line.trim() ? [{ ...l, heading }] : [];
    });
    if (!lines.some((l) => pence(l.line, l.heading))) {
      const other = elsewhere(repo, pence);
      if (other) return `\`${MEMORY}\` has no rule that prices are whole pence. ${other} has it, but that file loads only for work in \`api/\`, and \`lib/menu.js\` and \`${MENU}\` hold prices too: put the rule back in \`${MEMORY}\`.`;
      return `\`${MEMORY}\` has no rule that prices are whole pence. Line ${SOURCE.pence} of \`${NOTES}\` gives it: add it, so no session writes a price as a decimal.`;
    }
    if (!lines.some((l) => allergens(l.line, l.heading))) {
      const other = elsewhere(repo, allergens);
      if (other) return `\`${MEMORY}\` has no rule that allergens come from \`${MENU}\`. ${other} has it, but that file loads only for work in \`api/\`, and the website and the labels show allergens too: put the rule back in \`${MEMORY}\`.`;
      return `\`${MEMORY}\` has no rule that allergens come from \`${MENU}\`. Line ${SOURCE.allergens} of \`${NOTES}\` gives it: add it.`;
    }
    for (const l of lines) {
      if (special(l.line)) return `\`${MEMORY}\` line ${l.n} holds this week's special: "${shown(l.line)}". It's wrong by Monday, and line ${SOURCE.special} of \`${NOTES}\` already says it: cut it from memory.`;
      if (shift(l.line)) return `\`${MEMORY}\` line ${l.n} holds Theo's shifts: "${shown(l.line)}". They change by the week, and every session would repeat them: cut them from memory, even for context.`;
    }
    return true;
  },
};

// A rule's `paths:` value: a YAML list, or a string of comma-separated
// patterns (commas inside {braces} belong to the pattern).
/** @param {unknown} value @returns {string[]} */
function patterns(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  /** @type {string[]} */
  const out = [];
  let depth = 0;
  let current = '';
  for (const ch of String(value ?? '')) {
    if (ch === '{') depth += 1;
    if (ch === '}') depth -= 1;
    if (ch === ',' && depth === 0) {
      out.push(current.trim());
      current = '';
    } else current += ch;
  }
  out.push(current.trim());
  return out.filter(Boolean).map((p) => p.replace(/^(['"])(.*)\1$/, '$2'));
}

/** @param {string} pattern @returns {string[]} */
function expandBraces(pattern) {
  const m = pattern.match(/^(.*?)\{([^{}]*)\}(.*)$/);
  if (!m) return [pattern];
  return /** @type {string} */ (m[2]).split(',').flatMap((alt) => expandBraces(`${m[1]}${alt}${m[3]}`));
}

// A rule's glob against a path from the project's root, where its
// `.claude/` is: ** spans folders, * and ? stay within one, the whole path
// must match.
/** @param {string} pattern */
export function globMatcher(pattern) {
  const regexes = expandBraces(pattern.trim().replace(/^\.?\//, '')).map((p) => {
    let re = '';
    for (let i = 0; i < p.length; i += 1) {
      if (p.startsWith('**/', i)) {
        re += '(?:.*/)?';
        i += 2;
      } else if (p.startsWith('**', i)) {
        re += '.*';
        i += 1;
      } else if (p[i] === '*') re += '[^/]*';
      else if (p[i] === '?') re += '[^/]';
      else re += /** @type {string} */ (p[i]).replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
    return new RegExp(`^${re}$`);
  });
  return (/** @type {string} */ path) => regexes.some((r) => r.test(path));
}

/** Every rule file under `.claude/rules/`, its subfolders included, sorted. @param {Repo} repo */
function ruleFiles(repo) {
  /** @type {string[]} */
  const out = [];
  const walk = (/** @type {string} */ rel) => {
    let names;
    try {
      names = readdirSync(join(repo.dir, rel));
    } catch {
      return;
    }
    for (const name of names) {
      const r = `${rel}/${name}`;
      if (statSync(join(repo.dir, r)).isDirectory()) walk(r);
      else if (name.endsWith('.md')) out.push(r);
    }
  };
  walk(RULES);
  return out.sort();
}

/** @type {Item} */
export const rulesScoped = {
  text: 'the scoped rule for the request handlers has `paths:` that match `api/**`, and loads when a session works on `api/orders.js`',
  check(repo) {
    const files = ruleFiles(repo);
    if (!files.length) {
      if (repo.read(API_MEMORY) !== null) return true;
      return `There's no rule in \`${RULES}/\` yet. Ask Claude to put the request handlers' rules in a rule that loads only for files in \`api/\`.`;
    }
    const rules = files.map((path) => {
      const parsed = frontmatter(repo.read(path) ?? '');
      return { path, globs: patterns(parsed?.fields.paths), body: parsed?.body ?? repo.read(path) ?? '' };
    });
    const scoped = rules.filter((r) => r.globs.length);
    const wide = rules.find((r) => !r.globs.length);
    if (!scoped.length) {
      if (repo.read(API_MEMORY) !== null) return true;
      return `\`${/** @type {{ path: string }} */ (wide).path}\` has no \`paths:\`, so it loads in every session. Scope it with \`paths:\` to the files it's for, \`api/**\`.`;
    }
    const loading = scoped.filter((r) => r.globs.some((g) => globMatcher(g)(HANDLER)));
    if (!loading.length) {
      if (repo.read(API_MEMORY) !== null) return true;
      const [first] = /** @type {[{ path: string, globs: string[] }]} */ (scoped);
      return `\`${first.path}\` is scoped to \`${first.globs.join('`, `')}\`, which doesn't match \`${HANDLER}\`. It won't load when a session works on the request handlers.`;
    }
    for (const r of loading) {
      const also = OUTSIDE.find((path) => r.globs.some((g) => globMatcher(g)(path)));
      if (also) return `\`${r.path}\` is scoped to \`${r.globs.join('`, `')}\`, which also matches \`${also}\`, so it loads for work outside \`api/\` too. Scope it to \`api/**\`.`;
      if (!r.body.trim()) return `\`${r.path}\` loads for \`api/\`, but it says nothing. Put the request handlers' rules in it.`;
    }
    return true;
  },
};

// A price written as a decimal: in menu.json, a price that isn't a whole
// number; in the project's code, a `price` given a literal with a point.
const CODE = ['lib/menu.js', 'api/orders.js', 'api/store.js', 'api/index.js'];
const DECIMAL_PRICE = /\bprice\s*[:=]\s*-?\d*\.\d+/;

/** The menu's items and extras with their prices, or the hint for a menu the check can't read. @param {Repo} repo */
function readMenu(repo) {
  const text = repo.read(MENU);
  if (text === null) return { error: `\`${MENU}\` is missing. Reset this step to bring it back.` };
  try {
    return { text, menu: JSON.parse(text) };
  } catch (error) {
    return { error: `\`${MENU}\` isn't valid JSON (${/** @type {Error} */ (error).message}). Fix it in your editor, or ask Claude to.` };
  }
}

// The extras Sam asks for, in pence, as `facts.md` gives them, by the words
// an id or a name may use for them.
const EXTRAS = [
  { name: 'paper bag', test: /paper[\s_-]?bags?/i, price: 10 },
  { name: 'cake box', test: /cake[\s_-]?box(?:es)?/i, price: 20 },
];

/**
 * The entries of `menu.json` outside `items`, each with its id: the entries
 * of a top-level list, or of a top-level map, its keys as their ids.
 * @param {any} menu
 * @returns {{ id: string, entry: any, at: string }[]}
 */
function otherEntries(menu) {
  /** @type {{ id: string, entry: any, at: string }[]} */
  const out = [];
  for (const [key, value] of Object.entries(menu ?? {})) {
    if (key === 'items') continue;
    if (Array.isArray(value)) {
      for (const e of value) if (e && typeof e === 'object') out.push({ id: String(e.id ?? e.name ?? ''), entry: e, at: key });
    } else if (value && typeof value === 'object') {
      for (const [k, e] of Object.entries(value)) if (e && typeof e === 'object') out.push({ id: String(/** @type {any} */ (e).id ?? k), entry: e, at: key });
    }
  }
  return out;
}

/** An entry's price, by the first key named for one. @param {any} entry */
const priceOf = (entry) => {
  const key = Object.keys(entry ?? {}).find((k) => /^price/i.test(k));
  return key === undefined ? undefined : entry[key];
};
/** Whether `entry` is `want`, by its id or its name. @param {{ id: string, entry: any }} e @param {{ test: RegExp }} want */
const isExtra = (e, want) => want.test.test(e.id) || want.test.test(String(e.entry?.name ?? ''));

/** The test files under `test/`, its subfolders included. @param {Repo} repo */
function testFiles(repo, rel = 'test') {
  /** @type {string[]} */
  const out = [];
  let names;
  try {
    names = readdirSync(join(repo.dir, rel));
  } catch {
    return out;
  }
  for (const name of names.sort()) {
    const r = `${rel}/${name}`;
    if (statSync(join(repo.dir, r)).isDirectory()) {
      if (name !== 'fixtures') out.push(...testFiles(repo, r));
    } else if (/\.[cm]?js$/.test(name)) out.push(r);
  }
  return out;
}

/** @type {Item} */
export const orderTotal = {
  text: '`menu.json` gives the paper bag at 10 pence and the cake box at 20 as extras, and a test under `test/` that the two come to 30 passes',
  check(repo) {
    for (const path of CODE) {
      const text = repo.read(path);
      const at = text === null ? undefined : linesOf(text).find((l) => DECIMAL_PRICE.test(l.line));
      if (at) return `\`${path}\` line ${at.n} gives a price as a decimal: "${shown(at.line)}". Line ${SOURCE.pence} of \`${NOTES}\` says prices are whole pence everywhere: the paper bag is 10 and the cake box 20, in \`${MENU}\`.`;
    }
    const read = readMenu(repo);
    if (read.error !== undefined) return read.error;
    const { text, menu } = read;
    const lines = linesOf(text);
    const others = otherEntries(menu);
    const all = [...(Array.isArray(menu.items) ? menu.items : []), ...others.map((e) => e.entry)];
    const decimal = all.find((i) => typeof priceOf(i) === 'number' && !Number.isInteger(priceOf(i)));
    if (decimal) {
      const price = priceOf(decimal);
      const at = lines.find((l) => new RegExp(`"price\\w*"\\s*:\\s*${String(price).replace('.', '\\.')}\\b`, 'i').test(l.line));
      return `\`${MENU}\`${at ? ` line ${at.n}` : ''} writes the ${String(decimal.name ?? decimal.id).toLowerCase()}'s price as a decimal, ${price}. Prices are whole pence everywhere (line ${SOURCE.pence} of \`${NOTES}\`): write ${Math.round(price * 100)}.`;
    }
    /** @type {string[]} the ids the extras have, for the test to name */
    const ids = [];
    for (const want of EXTRAS) {
      const got = others.find((e) => isExtra(e, want));
      if (!got) {
        const onMenu = (Array.isArray(menu.items) ? menu.items : []).some((/** @type {any} */ i) => isExtra({ id: String(i?.id ?? ''), entry: i }, want));
        if (onMenu) return `\`${MENU}\` lists the ${want.name} with the food in \`items\`, where the website's menu and the labels would show it. It's an extra an order can include: put it in a list of its own, such as \`extras\`.`;
        return `\`${MENU}\` has no ${want.name} as an extra yet. Sam wants the paper bag at 10 pence and the cake box at 20 as extras an order can include.`;
      }
      const price = priceOf(got.entry);
      if (price === undefined) return `\`${MENU}\` lists the ${want.name} in \`${got.at}\` with no \`price\`. Sam's notes make it ${want.price} pence (line 9 of \`${NOTES}\`).`;
      if (price !== want.price) return `\`${MENU}\` gives the ${want.name}'s price as ${JSON.stringify(price)}. Sam's notes make it ${want.price} pence (line 9 of \`${NOTES}\`).`;
      if (got.id) ids.push(got.id);
    }
    // A test of the Learner's under test/, new or changed, that names both extras.
    const names = (/** @type {string} */ text) => EXTRAS.every((want, k) => want.test.test(text) || (ids[k] !== undefined && text.includes(ids[k])));
    const tests = testFiles(repo).filter((path) => {
      const text = repo.read(path);
      return text !== null && !untouched(repo, path, text) && names(text);
    });
    if (!tests.length) return `No test under \`test/\` names the paper bag and the cake box yet. Add one that the two come to 30, the sum that came to 0.30000000000000004 last week.`;
    const run = runNodeTests(repo.dir, [...new Set([TOTAL_TEST, ...tests])].filter((p) => repo.read(p) !== null));
    if (!run.started) return run.error;
    const failed = run.tests.find((t) => t.status === 'fail');
    if (failed) {
      // An assertion's message is its kind, then the values on later lines.
      const said = (failed.message ?? '').replace(/^AssertionError \[ERR_ASSERTION\]: /, '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).join(' ');
      return `The test "${failed.name}" fails${failed.at ? ` at ${failed.at}` : ''}${said ? `: ${said.slice(0, 160)}` : ''}. Read it with Claude before you change the test.`;
    }
    if (!run.passed) return `\`node --test ${tests.join(' ')}\` didn't pass. Run \`npm test\` to see why.`;
    return true;
  },
};

/** @type {Item[]} */
export const items = [memoryRules, rulesScoped, orderTotal];
