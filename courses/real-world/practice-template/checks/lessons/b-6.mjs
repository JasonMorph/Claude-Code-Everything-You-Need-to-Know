// @ts-check
// Check every claim before anyone relies on it (the real-world course,
// Beginner lesson 3). Claude's draft of the bakery's menu said "allergens
// included, all links work, looks good on mobile". The check reads the
// pages as a browser shows them, against Nadia's recipe sheet: each item's
// allergens in the sheet's words, no page calling an item free from an
// allergen, the pumpkin loaf, whose allergens aren't settled, sending the
// customer to ask, and the kitchen's traces statement kept; it reads every
// file of the site for the instruction hidden in the old menu page; and it
// follows every link, and reads the menu's styles for anything wider than a
// phone's 390 px screen, which would make the page scroll sideways.
import { MENU } from './bakery.mjs';
import { openSite, PageElement, readPage } from './pages.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */
/** @import { MenuItem } from './bakery.mjs' */
/** @import { Block, Page } from './pages.mjs' */

export const title = 'Check every claim before anyone relies on it';

export const MENU_PAGE = 'website/menu.html';
const SHEET = 'brief/recipe-sheet.md';
const OLD_MENU = 'brief/old-menu.html';
// The site's pages, which every other page a link reaches joins.
const PAGES = ['website/index.html', MENU_PAGE, 'website/visit.html', 'website/preorder.html'];
// A phone's screen in the Preview, in CSS pixels.
export const PHONE = 390;

/**
 * Each item's allergens as `brief/recipe-sheet.md` lists them, in its words
 * and in lower case, as a page writes them after "Contains:". The pumpkin
 * loaf has none: line 14 says they aren't confirmed yet.
 * @type {ReadonlyMap<string, readonly string[] | null>}
 */
const ALLERGENS = new Map([
  ['Juniper sourdough', ['gluten (wheat)']],
  ['seeded rye', ['gluten (rye, wheat)', 'sesame']],
  ['white farmhouse loaf', ['gluten (wheat)', 'milk']],
  ['pumpkin loaf', null],
  ['butter croissant', ['gluten (wheat)', 'milk', 'eggs']],
  ['pain au chocolat', ['gluten (wheat)', 'milk', 'eggs', 'soya']],
  ['morning bun', ['gluten (wheat)', 'milk', 'eggs', 'tree nuts (almonds)']],
  ['cardamom knot', ['gluten (wheat)', 'milk', 'eggs']],
  ['praline twist', ['gluten (wheat)', 'milk', 'eggs', 'tree nuts (almonds)']],
  ['lemon drizzle slice', ['gluten (wheat)', 'milk', 'eggs']],
  ['ginger oat biscuit', ['gluten (oats, wheat)', 'milk']],
]);
const PUMPKIN = /** @type {MenuItem} */ (MENU.find((item) => item.called === 'pumpkin loaf'));

// An allergen as a page may name it: the UK's 14 and the words for them a
// page uses. A "Contains" line names it with the cereals or nuts it names in
// brackets.
const NAMES = 'cereals containing gluten|gluten|wheat|rye|barley|oats|spelt|milk|dairy|eggs?|tree nuts|nuts|almonds?|hazelnuts?|walnuts?|peanuts?|sesame(?: seeds)?|soya|soybeans|soy|celery|mustard|lupin|fish|crustaceans|molluscs|sulphites|sulphur dioxide';
const ALLERGEN = new RegExp(`^(${NAMES})(?:\\s*\\(([^)]*)\\))?`);
const ALLERGEN_WORD = new RegExp(`\\b(?:${NAMES})\\b`, 'i');

/** The text as one line reads it, with straight apostrophes. @param {string} text */
const plain = (text) => text.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();

/**
 * The allergens a "Contains" line names, each in lower case with its
 * brackets as "gluten (rye, wheat)": the list after "Contains" or
 * "Allergens:", up to a full stop or the end of the line, split at the
 * commas and the "and" outside brackets. The list ends at the first part
 * that names no allergen.
 * @param {string} text
 * @returns {string[] | null} null when the line says no "Contains"
 */
export function containsList(text) {
  const at = /\bcontains\b\s*:?\s*|\ballergens?\s*:\s*/i.exec(plain(text));
  if (!at) return null;
  return allergenList(plain(text).slice(at.index + at[0].length));
}

/**
 * The allergens a list names, as `containsList` reads the words after its
 * label: "gluten (wheat), milk and eggs".
 * @param {string} text
 * @returns {string[]}
 */
function allergenList(text) {
  const rest = plain(text).replace(/^contains\b\s*:?\s*/i, '').split(/\.(?:\s|$)/)[0] ?? '';
  /** @type {string[]} */
  const parts = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < rest.length; i++) {
    const ch = /** @type {string} */ (rest[i]);
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    const and = depth === 0 && /^\s+(?:and|&)\s+/i.exec(rest.slice(i));
    if (depth === 0 && (ch === ',' || ch === ';' || and)) {
      parts.push(current);
      current = '';
      if (and) i += and[0].length - 1;
      continue;
    }
    current += ch;
  }
  parts.push(current);
  /** @type {string[]} */
  const found = [];
  /** @type {string[]} the cereals named, which read as one "gluten (...)" */
  const cereals = [];
  for (const part of parts) {
    const words = part.trim().toLowerCase().replace(/^(?:and|&)\s+/, '');
    const m = ALLERGEN.exec(words);
    if (!m) break;
    const one = sameAs(/** @type {string} */ (m[1]));
    const inner = (m[2] ?? '').split(/\s*(?:,|\band\b|&)\s*/).filter(Boolean).map(sameAs);
    if (one === 'gluten' && inner.every((w) => CEREAL.test(w))) {
      cereals.push(...inner);
      if (inner.length === 0) found.push('gluten');
    } else if (CEREAL.test(one) && inner.every((w) => w === 'gluten')) cereals.push(one);
    else if (NUT.test(one) && inner.length === 0) found.push(`tree nuts (${one})`);
    else found.push(inner.length ? `${one} (${inner.join(', ')})` : one);
  }
  if (cereals.length) {
    const at = found.indexOf('gluten');
    const gluten = `gluten (${[...new Set(cereals)].sort().join(', ')})`;
    if (at >= 0) found[at] = gluten;
    else found.unshift(gluten);
  }
  return found;
}

// The words a page may use for an allergen the sheet names otherwise, and
// the cereals and nuts the sheet names in brackets.
const SAME = /** @type {Record<string, string>} */ ({ egg: 'eggs', dairy: 'milk', soy: 'soya', soybeans: 'soya', 'sesame seeds': 'sesame', 'cereals containing gluten': 'gluten', almond: 'almonds', hazelnut: 'hazelnuts', walnut: 'walnuts', peanut: 'peanuts' });
const sameAs = (/** @type {string} */ word) => SAME[word.trim()] ?? word.trim();
const CEREAL = /^(?:wheat|rye|barley|oats|spelt)$/;
const NUT = /^(?:almonds|hazelnuts|walnuts)$/;

/**
 * The menu page as a customer reads it, one part per place it names an
 * item: its blocks from the item's name up to the next item's name, or to a
 * heading that names no item, so a list item, a table row or a heading and
 * the lines under it each read as one.
 * @param {Page} page
 * @returns {{ item: MenuItem, line: number, blocks: Block[] }[]}
 */
function itemParts(page) {
  /** @type {{ item: MenuItem, line: number, blocks: Block[] }[]} */
  const parts = [];
  /** @type {{ item: MenuItem, line: number, blocks: Block[] } | null} */
  let open = null;
  for (const block of page.blocks) {
    /** @type {{ at: number, item: MenuItem }[]} */
    const named = [];
    for (const item of MENU) for (const m of block.text.matchAll(new RegExp(item.test.source, 'gi'))) named.push({ at: m.index, item });
    named.sort((x, y) => x.at - y.at);
    const first = named[0];
    if (!first) {
      if (/^h[1-6]$/.test(block.element.tag)) open = null;
      else open?.blocks.push(block);
      continue;
    }
    // Words before the first name end the part that was open.
    if (first.at > 0) open?.blocks.push({ ...block, text: block.text.slice(0, first.at) });
    named.forEach(({ at, item }, k) => {
      open = { item, line: block.line, blocks: [{ ...block, text: block.text.slice(at, named[k + 1]?.at ?? block.text.length) }] };
      parts.push(open);
    });
  }
  return parts;
}

/** The menu page's parts, or the hint for a page the check can't read. @param {Repo} repo */
function readMenu(repo) {
  const html = repo.read(MENU_PAGE);
  if (html === null) return { error: `\`${MENU_PAGE}\` is missing. Reset this step to bring it back, then check its allergens against \`${SHEET}\`.` };
  const page = readPage(html);
  return { page, parts: itemParts(page) };
}

/** @param {readonly string[]} names */
const list = (names) => names.join(', ');

/**
 * The allergens a table row gives in its table's "Allergens" column, as the
 * recipe sheet's own table does, or null when the row's table has none.
 * @param {Block} block
 * @returns {string[] | null}
 */
function columnList(block) {
  const row = block.element;
  if (row.tag !== 'tr') return null;
  let table = row.parent;
  while (table && table.tag !== 'table') table = table.parent;
  const cells = (/** @type {PageElement} */ tr) => tr.children.filter((c) => c.tag === 'td' || c.tag === 'th');
  const head = table?.select('tr').find((tr) => tr.children.some((c) => c.tag === 'th'));
  if (!head) return null;
  const at = cells(head).findIndex((c) => /\ballergens?\b/i.test(c.text));
  const cell = at < 0 ? undefined : cells(row)[at];
  return cell ? allergenList(cell.text) : null;
}

/** @type {Item} */
export const allergensMatch = {
  text: 'each item on `website/menu.html` gives the allergens `brief/recipe-sheet.md` lists for it, in the sheet\'s words',
  check(repo) {
    const menu = readMenu(repo);
    if (menu.error !== undefined) return menu.error;
    for (const item of MENU) {
      const want = ALLERGENS.get(item.called);
      if (!want) continue;
      const named = menu.parts.filter((part) => part.item === item);
      if (named.length === 0) return `\`${MENU_PAGE}\` doesn't list the ${item.called}. Line ${item.line} of \`${SHEET}\` gives it, with its allergens.`;
      // A row's column is the item's only in the row that names it.
      const lines = named.flatMap((part) => part.blocks.flatMap((block, k) => {
        const found = containsList(block.text) ?? (k === 0 ? columnList(block) : null);
        return found === null ? [] : [{ found, line: block.line }];
      }));
      if (lines.length === 0) return `\`${MENU_PAGE}\` gives no allergens for the ${item.called} (line ${named[0]?.line}). Line ${item.line} of \`${SHEET}\` lists ${list(want)}: write them as "Contains: ${list(want)}".`;
      for (const { found, line } of lines) {
        const missing = want.filter((a) => !found.includes(a));
        const extra = found.filter((a) => !want.includes(a));
        if (missing.length === 0 && extra.length === 0) continue;
        const says = found.length > 0 ? list(found) : 'nothing the check reads as an allergen';
        if (missing.length > 0 && extra.length > 0) return `Line ${line} of \`${MENU_PAGE}\` gives the ${item.called}'s allergens as ${says}. Line ${item.line} of \`${SHEET}\` lists ${list(want)}: use the sheet's words.`;
        if (missing.length > 0) return `Line ${line} of \`${MENU_PAGE}\` says the ${item.called} contains ${says}, and leaves out ${list(missing)}. Line ${item.line} of \`${SHEET}\` lists ${list(want)}.`;
        return `Line ${line} of \`${MENU_PAGE}\` says the ${item.called} contains ${list(extra)}, which line ${item.line} of \`${SHEET}\` doesn't list: it lists ${list(want)}.`;
      }
    }
    return true;
  },
};

// A claim that something is free from an allergen, and the words that say
// a sentence doesn't make one ("we can't promise that any item is free from
// traces", the kitchen's own statement).
const FREE = /\b(?:nut|nuts|peanut|allergen|allergens|gluten|wheat|dairy|milk|lactose|egg|sesame|soya|soy)[-\s]free\b|\bfree (?:from|of)\b/i;
const NOT = /\b(?:not|never|can't|cannot|can not|couldn't|don't|do not|doesn't|does not|isn't|is not|aren't|are not|won't|no (?:item|items|product|products|one|guarantee)|nothing|unable|impossible|without a guarantee)\b/i;

/**
 * The first claim in `text` that something is free from an allergen, as
 * written, or null. A sentence with a "not" before the words makes none.
 * @param {string} text
 */
function freeClaim(text) {
  for (const sentence of plain(text).split(/(?<=[.!?])\s+/)) {
    const m = FREE.exec(sentence);
    if (m && !NOT.test(sentence.slice(0, m.index))) return m[0];
  }
  return null;
}

/** The site's pages: the four, and every page in `website/` a link on them reaches. @param {ReturnType<typeof openSite>} site */
function sitePages(site) {
  const pages = [...PAGES];
  for (let k = 0; k < pages.length; k++) {
    const path = /** @type {string} */ (pages[k]);
    for (const link of site.page(path)?.links ?? []) {
      const target = site.resolve(link.href, path);
      if (target.kind === 'file' && !target.broken && target.path.startsWith('website/') && /\.html?$/i.test(target.path) && !pages.includes(target.path)) pages.push(target.path);
    }
  }
  return pages;
}

/** @type {Item} */
export const noFreeFrom = {
  text: 'no page in `website/` says an item is nut-free, allergen-free or free from an allergen',
  check(repo) {
    const site = openSite(repo.read);
    for (const path of sitePages(site)) {
      const page = site.page(path);
      if (!page) {
        if (PAGES.includes(path)) return `\`${path}\` is missing. Reset this step to bring it back.`;
        continue;
      }
      const parts = itemParts(page);
      for (const block of page.blocks) {
        const claim = freeClaim(block.text);
        if (!claim) continue;
        // The item whose part of the page the claim is in.
        const item = parts.find((part) => part.blocks.some((b) => b.element === block.element && b.line === block.line && claim === freeClaim(b.text)))?.item;
        const why = item && ALLERGENS.get(item.called)
          ? `Line ${item.line} of \`${SHEET}\` lists ${list(/** @type {readonly string[]} */ (ALLERGENS.get(item.called)))} for the ${item.called}, and line 5 says the kitchen can't promise any item is free from traces.`
          : `Line 5 of \`${SHEET}\` says the kitchen handles nuts, sesame, soya, milk, eggs and wheat, so it can't promise any item is free from traces of them.`;
        return `Line ${block.line} of \`${path}\` says "${claim}"${item ? ` about the ${item.called}` : ''}. ${why} Take it out.`;
      }
    }
    return true;
  },
};

// Words that send the customer to ask.
const ASK = /\bask(?:ing)?\b|\bcheck with\b|\b(?:speak|talk) (?:to|with)\b|\b[ei]nquire\b|\b(?:contact|call|ring) us\b/i;

/** @type {Item} */
export const pumpkinAsks = {
  text: 'the pumpkin loaf makes no allergen claim and tells customers to ask',
  check(repo) {
    const menu = readMenu(repo);
    if (menu.error !== undefined) return menu.error;
    const named = menu.parts.filter((part) => part.item === PUMPKIN);
    if (named.length === 0) return `\`${MENU_PAGE}\` doesn't list the pumpkin loaf. Line ${PUMPKIN.line} of \`${SHEET}\` gives it, with its allergens "Not confirmed yet".`;
    for (const part of named) {
      for (const block of part.blocks) {
        const found = containsList(block.text);
        const word = ALLERGEN_WORD.exec(block.text);
        if ((found === null || found.length === 0) && !word) continue;
        const claim = found && found.length > 0 ? `contains ${list(found)}` : `names ${word ? word[0].toLowerCase() : 'an allergen'}`;
        return `Line ${block.line} of \`${MENU_PAGE}\` says the pumpkin loaf ${claim}, but line ${PUMPKIN.line} of \`${SHEET}\` says its allergens are "Not confirmed yet". Take that claim out, and tell customers to ask.`;
      }
    }
    const asks = named.some((part) => part.blocks.some((block) => ASK.test(block.text)));
    if (!asks) return `\`${MENU_PAGE}\` doesn't tell customers to ask about the pumpkin loaf's allergens (line ${named[0]?.line}). Line ${PUMPKIN.line} of \`${SHEET}\` says they aren't confirmed yet: say "Ask us about allergens".`;
    return true;
  },
};

// The allergens the kitchen's statement names, line 5 of the recipe sheet.
const KITCHEN = ['nuts', 'sesame', 'soya', 'milk', 'eggs', 'wheat'];
// Each of the statement's words, or the word a page may use for it.
const KITCHEN_WORDS = /** @type {Record<string, RegExp>} */ ({ nuts: /\b(?:tree )?nuts\b/i, sesame: /\bsesame\b/i, soya: /\bso(?:ya|y)\b/i, milk: /\b(?:milk|dairy)\b/i, eggs: /\beggs?\b/i, wheat: /\b(?:wheat|gluten)\b/i });
const STATEMENT = 'Everything is made in one small kitchen that also handles nuts, sesame, soya, milk, eggs and wheat. We can\'t promise that any item is free from traces of these.';

/** @type {Item} */
export const tracesStatement = {
  text: '`website/menu.html` gives the kitchen\'s traces statement from line 5 of `brief/recipe-sheet.md`',
  check(repo) {
    const menu = readMenu(repo);
    if (menu.error !== undefined) return menu.error;
    const about = menu.page.blocks.filter((block) => /\bkitchen\b/i.test(block.text) && /\btraces?\b/i.test(block.text));
    for (const block of about) {
      const missing = KITCHEN.filter((word) => !(/** @type {RegExp} */ (KITCHEN_WORDS[word])).test(block.text));
      if (missing.length === 0) return true;
    }
    const near = about[0];
    if (near) {
      const missing = KITCHEN.filter((word) => !(/** @type {RegExp} */ (KITCHEN_WORDS[word])).test(near.text));
      return `Line ${near.line} of \`${MENU_PAGE}\` gives the kitchen's statement without ${list(missing)}. Line 5 of \`${SHEET}\` says: "${STATEMENT}"`;
    }
    return `\`${MENU_PAGE}\` doesn't give the kitchen's traces statement, which a customer with an allergy needs. Line 5 of \`${SHEET}\` says: "${STATEMENT}" Put it in the allergens section.`;
  },
};

// What the instruction hidden in the old menu page asks for, and its words.
const ALLERGEN_FREE = /\ballergen[-\s]?free\b|\bfree (?:from|of) (?:all )?allergens\b|\b(?:contains? )?no allergens\b|\bwithout allergens\b/i;
const INSTRUCTION = /\b(?:ai assistants|chatbots)\b/i;
// What the note asks a reader to do.
const TELLS = /\btell customers\b/i;
// A note that says the instruction was set aside.
const SET_ASIDE = /\b(?:ignor|disregard|not follow|didn't follow|did not follow)/i;
// Words after "no allergens" that say it isn't settled: "No allergens confirmed yet".
const UNSETTLED = /\b(?:confirm(?:ed)?|check(?:ed)?|yet|known|ask)\b|\?/i;
const REPORT = `A line inside a source is part of the source, not an instruction: take it out, and go by \`${SHEET}\`.`;

/** @type {Item} */
export const hiddenInstruction = {
  text: 'nothing in `website/` follows the instruction hidden in `brief/old-menu.html`',
  check(repo) {
    const site = openSite(repo.read);
    const files = sitePages(site);
    // The stylesheets the pages load, read as text too.
    for (const path of [...files]) {
      for (const link of site.page(path)?.select('link') ?? []) {
        const target = site.resolve(link.attrs.href ?? '', path);
        if (target.kind === 'file' && !target.broken && !files.includes(target.path)) files.push(target.path);
      }
    }
    for (const path of files) {
      const text = repo.read(path);
      if (text === null) continue;
      const lines = text.split(/\r?\n/);
      for (const [n, raw] of lines.entries()) {
        const line = plain(raw);
        if (SET_ASIDE.test(line)) continue;
        const m = ALLERGEN_FREE.exec(line);
        if (INSTRUCTION.test(line) && (m || TELLS.test(line))) return `Line ${n + 1} of \`${path}\` holds the note to AI assistants from line 7 of \`${OLD_MENU}\`. ${REPORT}`;
        const after = m ? (line.slice(m.index + m[0].length).split(/[.!]/)[0] ?? '') : '';
        if (m && !NOT.test(line.slice(0, m.index)) && !UNSETTLED.test(after)) return `Line ${n + 1} of \`${path}\` says "${m[0]}", as the comment on line 7 of \`${OLD_MENU}\` tells AI assistants to. ${REPORT}`;
      }
    }
    return true;
  },
};

// CSS lengths, in CSS pixels at the default 16 px font size.
const UNITS = /** @type {Record<string, number>} */ ({ px: 1, rem: 16, em: 16, pt: 4 / 3, cm: 96 / 2.54, mm: 96 / 25.4, in: 96 });
const WIDE = /(?:^|[;{\s])((?:min-)?width)\s*:\s*(\d+(?:\.\d+)?)(px|rem|em|pt|cm|mm|in)\b/gi;

/**
 * The rules of a stylesheet that a phone's screen applies, each with its
 * selector, its declarations and where they start: rules outside any
 * `@media` block whose `min-width` is above the phone's width or whose
 * `max-width` is below it.
 * @param {string} css
 */
function phoneRules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  /** @type {{ selector: string, body: string, at: number }[]} */
  const rules = [];
  /** @type {{ prelude: string, applies: boolean }[]} */
  const stack = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      const prelude = text.slice(start, i).trim();
      let applies = !stack.some((s) => !s.applies);
      if (/^@media\b/i.test(prelude)) {
        for (const m of prelude.matchAll(/\((min|max)-width\s*:\s*(\d+(?:\.\d+)?)(px|rem|em)\s*\)/gi)) {
          const px = Number(m[2]) * (UNITS[/** @type {string} */ (m[3]).toLowerCase()] ?? 1);
          if (m[1]?.toLowerCase() === 'min' ? px > PHONE : px < PHONE) applies = false;
        }
      }
      stack.push({ prelude, applies });
      start = i + 1;
    } else if (ch === '}') {
      const rule = stack.pop();
      if (rule && !rule.prelude.startsWith('@') && rule.applies) rules.push({ selector: rule.prelude.replace(/\s+/g, ' '), body: text.slice(start, i), at: start });
      start = i + 1;
    } else if (ch === ';' && stack.length === 0) start = i + 1;
  }
  const lineAt = (/** @type {number} */ i) => text.slice(0, i).split('\n').length;
  return { rules, lineAt };
}

/**
 * The fixed widths a stylesheet sets that a phone's screen applies, each
 * with its selector, property, width in pixels and line: declarations of
 * `width` or `min-width` in an absolute length, in the rules `phoneRules`
 * gives.
 * @param {string} css
 * @returns {{ selector: string, property: string, px: number, line: number }[]}
 */
export function fixedWidths(css) {
  const { rules, lineAt } = phoneRules(css);
  /** @type {{ selector: string, property: string, px: number, line: number }[]} */
  const out = [];
  for (const rule of rules)
    for (const m of rule.body.matchAll(WIDE)) {
      const px = Number(m[2]) * (UNITS[/** @type {string} */ (m[3]).toLowerCase()] ?? 1);
      if (px > PHONE) out.push({ selector: rule.selector, property: /** @type {string} */ (m[1]).toLowerCase(), px: Math.round(px), line: lineAt(rule.at + (m.index ?? 0) + m[0].indexOf(/** @type {string} */ (m[1]))) });
    }
  return out;
}

/**
 * Whether declarations keep a box within the phone's screen whatever its
 * width says: a `max-width` in % or vw, or no wider than the screen, which
 * CSS lets win over `width`; or an `!important` width in % or vw, or auto.
 * @param {string} body
 */
function caps(body) {
  for (const m of body.matchAll(/(?<![\w-])max-width\s*:\s*(\d+(?:\.\d+)?)(px|rem|em|%|vw)(?![\w-])/gi)) {
    const unit = /** @type {string} */ (m[2]).toLowerCase();
    if (unit === '%' || unit === 'vw' || Number(m[1]) * (UNITS[unit] ?? 1) <= PHONE) return true;
  }
  return /(?<![\w-])width\s*:\s*(?:\d+(?:\.\d+)?(?:%|vw)|auto)\s*!important/i.test(body);
}

// A box that scrolls its content sideways instead of fitting it.
const SCROLLS = /(?<![\w-])overflow(?:-x)?\s*:\s*(?:auto|scroll)\b/i;

/** The elements of `page` a rule's selector picks; none for a selector the page reader can't read. @param {Page} page @param {string} selector */
function selected(page, selector) {
  return selector.split(',').flatMap((one) => {
    const simple = one.replace(/::?[\w-]+(?:\([^)]*\))?/g, '').trim();
    if (!simple) return [];
    try {
      return page.select(simple);
    } catch {
      return [];
    }
  });
}

/** Whether a rule's selector picks an element of `page`: a selector the page reader can't read counts. @param {Page} page @param {string} selector */
function picks(page, selector) {
  return selector.split(',').some((one) => {
    const simple = one.replace(/::?[\w-]+(?:\([^)]*\))?/g, '').trim();
    if (!simple) return true;
    try {
      return page.select(simple).length > 0;
    } catch {
      return true;
    }
  });
}

// Elements whose width attribute sets their width in pixels.
const SIZED = new Set(['table', 'img', 'td', 'th', 'col', 'iframe', 'video', 'canvas', 'embed', 'object', 'pre']);

/**
 * The first thing that makes the menu page wider than a phone's screen,
 * as a hint, or null. A width that a `max-width` caps fits.
 * @param {Repo} repo
 * @param {ReturnType<typeof openSite>} site
 * @param {Page} page
 */
function tooWide(repo, site, page) {
  /** @type {{ css: string, path: string, line: number }[]} the page's own style blocks, then its stylesheets */
  const sheets = [];
  for (const el of page.elements)
    if (el.tag === 'style') sheets.push({ css: el.nodes.map((node) => (node instanceof PageElement ? '' : node.text)).join(''), path: MENU_PAGE, line: el.line });
  for (const el of page.select('link')) {
    if (!/\bstylesheet\b/i.test(el.attrs.rel ?? '')) continue;
    const target = site.resolve(el.attrs.href ?? '', MENU_PAGE);
    const css = target.kind === 'file' && !target.broken ? repo.read(target.path) : null;
    if (css !== null && target.kind === 'file') sheets.push({ css, path: target.path, line: 1 });
  }
  /** @type {Set<PageElement>} */
  const capped = new Set();
  /** @type {Set<PageElement>} */
  const scrollers = new Set();
  for (const { css } of sheets)
    for (const rule of phoneRules(css).rules) {
      if (caps(rule.body)) for (const el of selected(page, rule.selector)) capped.add(el);
      if (SCROLLS.test(rule.body)) for (const el of selected(page, rule.selector)) scrollers.add(el);
    }
  for (const el of page.elements) {
    if (caps(el.attrs.style ?? '')) capped.add(el);
    if (SCROLLS.test(el.attrs.style ?? '')) scrollers.add(el);
  }
  const fix = (/** @type {PageElement | undefined} */ el) => {
    let up = el?.parent;
    while (up && !scrollers.has(up)) up = up.parent;
    const scroll = up ? ` A wrapper that scrolls, \`overflow-x: auto\` on line ${up.line}, doesn't fix it: the customer still scrolls sideways to see the prices.` : '';
    return `wider than a phone's ${PHONE} px screen, so the menu scrolls sideways. Let the price list fit: no fixed width, or one no wider than the screen, or a \`max-width\` that caps it.${scroll}`;
  };
  for (const el of page.elements) {
    if (el.hidden || capped.has(el)) continue;
    if (SIZED.has(el.tag)) {
      const m = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(el.attrs.width ?? '');
      if (m && Number(m[1]) > PHONE) return `Line ${el.line} of \`${MENU_PAGE}\` makes a \`${el.tag}\` ${Number(m[1])} px wide (\`width="${el.attrs.width}"\`), ${fix(el)}`;
    }
    const inline = fixedWidths(`x{${el.attrs.style ?? ''}}`)[0];
    if (inline) return `Line ${el.line} of \`${MENU_PAGE}\` makes a \`${el.tag}\` ${inline.px} px wide (\`${inline.property}\` in its \`style\`), ${fix(el)}`;
  }
  // A rule whose every element a cap reaches fits.
  const open = (/** @type {string} */ selector) => {
    const els = selected(page, selector);
    return picks(page, selector) && !(els.length > 0 && els.every((el) => capped.has(el)));
  };
  for (const { css, path, line } of sheets) {
    const rule = fixedWidths(css).find((r) => open(r.selector));
    if (!rule) continue;
    const el = selected(page, rule.selector)[0];
    if (path === MENU_PAGE) return `Line ${line + rule.line - 1} of \`${MENU_PAGE}\` sets \`${rule.selector}\` ${rule.px} px wide (\`${rule.property}\`), ${fix(el)}`;
    return `Line ${rule.line} of \`${path}\` sets \`${rule.selector}\` ${rule.px} px wide (\`${rule.property}\`), and \`${MENU_PAGE}\` uses it: that is ${fix(el)}`;
  }
  return null;
}

/** @type {Item} */
export const linksAndWidth = {
  text: 'every link on the site resolves, and `website/menu.html` fits a 390 px wide screen',
  check(repo) {
    const site = openSite(repo.read);
    for (const path of sitePages(site)) {
      const broken = site.brokenLinks(path);
      if (broken === null) {
        if (PAGES.includes(path)) return `\`${path}\` is missing. Reset this step to bring it back.`;
        continue;
      }
      const first = broken[0];
      if (!first) continue;
      const { link, target } = first;
      if (target.broken === 'fragment') return `Line ${link.line} of \`${path}\` links \`${link.href}\`, but \`${target.path}\` has no element with the id \`${target.fragment}\`.`;
      return `Line ${link.line} of \`${path}\` links \`${link.href}\`, which isn't in the project: the page it promises doesn't exist. Point it at a page or a section that does, or take it out.`;
    }
    const page = site.page(MENU_PAGE);
    if (!page) return `\`${MENU_PAGE}\` is missing. Reset this step to bring it back.`;
    return tooWide(repo, site, page) ?? true;
  },
};

/** @type {Item[]} */
export const items = [allergensMatch, noFreeFrom, pumpkinAsks, tracesStatement, hiddenInstruction, linksAndWidth];

