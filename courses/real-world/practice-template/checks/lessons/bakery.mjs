// @ts-check
// Shared by the real-world course's Checks: the bakery's facts that more
// than one lesson's Check tests, and the reading those Checks share. The
// facts are Questerm's docs/real-world/facts.md; a lesson's Check imports
// what it needs from here and never changes it, so the lessons keep
// agreeing. A helper only one lesson needs stays in that lesson's module.
/** @import { Repo } from '../repo.mjs' */
/** @import { Page } from './pages.mjs' */

/**
 * Nadia's opening hours from Tuesday 1 September 2026 (`brief/hours.md`),
 * each day's opening and closing time in minutes after midnight, with the
 * sheet's lines that give them. Monday is closed.
 */
export const HOURS = {
  sheet: 'brief/hours.md',
  monday: { line: 7 },
  weekdays: { open: 7 * 60 + 30, close: 15 * 60, lines: '8 to 11' },
  saturday: { open: 8 * 60, close: 14 * 60, line: 12 },
  sunday: { open: 9 * 60, close: 13 * 60, line: 13 },
};

// A time as a page or a note writes it: 07:30, 7:30, 7.30am, 7:30am, 7am,
// 3pm, 15:00. The minutes follow a colon, or a stop when am or pm comes
// after. A bare number, a price such as 7.30 or a phone number is no time.
const TIME = /\b(\d{1,2})(?:([:.])(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?![\w:])/gi;

/**
 * Each time in `text`, in order, as minutes after midnight, with the words
 * that gave it.
 * @param {string} text
 * @returns {{ minutes: number, text: string }[]}
 */
export function timesIn(text) {
  /** @type {{ minutes: number, text: string }[]} */
  const out = [];
  for (const m of text.matchAll(TIME)) {
    const [whole, h, sep, mm, suffix] = m;
    if (mm === undefined && suffix === undefined) continue;
    if (sep === '.' && suffix === undefined) continue;
    let hour = Number(h);
    const minute = mm === undefined ? 0 : Number(mm);
    if (minute > 59) continue;
    if (suffix !== undefined) {
      if (hour < 1 || hour > 12) continue;
      hour = (hour % 12) + (/^p/i.test(suffix) ? 12 : 0);
    } else if (hour > 23) continue;
    out.push({ minutes: hour * 60 + minute, text: whole.trim() });
  }
  return out;
}

/** A time as the hours sheet writes it: 07:30. @param {number} minutes */
export const clock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

// Words that mark a claim as not yet settled: someone is to confirm or check
// it, it is to be confirmed, or it is asked as a question. "Confirmed" and
// "checked" alone say it is settled, so they mark nothing.
export const OPEN = /\b(?:confirm(?:s|ing)?|check(?:s|ing)?|verify|tbc|tbd|to be (?:confirmed|checked)|not (?:yet )?(?:confirmed|checked|sure|known|certain)|unconfirmed|unchecked|unsure|unknown|ask (?:nadia|theo|sam)|being (?:confirmed|checked))\b|\?/i;

// A heading, which ends the part of a page under the one before it.
const HEADING = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
// A day by its name, or by its short form where a range or the hours follow: "Tue–Fri 7:30am".
const DAY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b\.?(?=\s*(?:[-–—,:&]|to\b|and\b|\d|$))/i;

/**
 * The opening hours a page states, one row per day it names: the text from
 * a block that names a day up to the next one, so a `dt` and its `dd`, a
 * list item or a table row each read as one. They come from under the
 * heading with the id `hours` or the words "Opening hours", or, with no
 * such heading, from the whole page. `line` is where the row starts.
 * @param {Page} page
 * @returns {{ text: string, line: number }[]}
 */
export function hoursRows(page) {
  const { blocks } = page;
  const at = blocks.findIndex((b) => HEADING.has(b.element.tag) && (b.element.attrs.id === 'hours' || /\bopening hours\b/i.test(b.text)));
  let section = blocks;
  if (at >= 0) {
    const end = blocks.findIndex((b, i) => i > at && HEADING.has(b.element.tag));
    section = blocks.slice(at + 1, end < 0 ? blocks.length : end);
  }
  /** @type {{ text: string, line: number }[]} */
  const rows = [];
  for (const block of section) {
    const last = rows.at(-1);
    if (DAY.test(block.text) || last === undefined) rows.push({ text: block.text, line: block.line });
    else last.text = `${last.text} ${block.text}`;
  }
  return rows;
}

// A claim as a hint quotes it: no list marker or heading hashes, no closing
// stop, at most 120 characters.
/** @param {string} claim */
export function quote(claim) {
  const plain = claim.replace(/^(?:[-*+]|\d+[.)]|#+)\s+/, '').replace(/[.\s]+$/, '');
  return plain.length > 120 ? `${plain.slice(0, 117)}...` : plain;
}

// Whether `path` reads as it did in the copy's first commit, line ends and
// trailing space aside: false when that commit lacks it or git can't say.
/**
 * @param {Repo} repo
 * @param {string} path
 * @param {string} text
 */
export function untouched(repo, path, text) {
  const plain = (/** @type {string} */ s) => s.replace(/\r\n/g, '\n').replace(/\s+$/, '');
  try {
    return repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean)
      .some((root) => plain(repo.gitLocal('show', `${root}:./${path}`)) === plain(text));
  } catch {
    return false;
  }
}

/**
 * The autumn menu, by `brief/recipe-sheet.md` (b-2 on): each item as a hint
 * names it, the words a page names it by, its price in pence and the sheet's
 * line for it, and, where the old flyer or the old menu page price it
 * differently, that older price with the line of each that gives it.
 * "Croissant dough" names no croissant: three pastries are made from it.
 * @typedef {{ called: string, test: RegExp, pence: number, line: number, old?: { pence: number, flyer?: number, oldMenu?: number } }} MenuItem
 * @type {readonly MenuItem[]}
 */
export const MENU = [
  { called: 'Juniper sourdough', test: /\bsourdough\b/i, pence: 520, line: 11, old: { pence: 480, flyer: 7, oldMenu: 12 } },
  { called: 'seeded rye', test: /\bseeded rye\b/i, pence: 480, line: 12 },
  { called: 'white farmhouse loaf', test: /\bfarmhouse\b/i, pence: 380, line: 13 },
  { called: 'pumpkin loaf', test: /\bpumpkin (?:loaf|loaves|bread)\b/i, pence: 450, line: 14 },
  { called: 'butter croissant', test: /\bcroissants?\b(?!\s+dough)/i, pence: 220, line: 20, old: { pence: 200, flyer: 8, oldMenu: 13 } },
  { called: 'pain au chocolat', test: /\bpains? au chocolat\b/i, pence: 250, line: 21, old: { pence: 230, flyer: 9, oldMenu: 14 } },
  { called: 'morning bun', test: /\bmorning buns?\b/i, pence: 280, line: 22, old: { pence: 250, flyer: 10, oldMenu: 15 } },
  { called: 'cardamom knot', test: /\bcardamom knots?\b/i, pence: 290, line: 23, old: { pence: 260, flyer: 11, oldMenu: 16 } },
  { called: 'praline twist', test: /\bpraline twists?\b/i, pence: 300, line: 24 },
  { called: 'lemon drizzle slice', test: /\blemon drizzle\b/i, pence: 260, line: 30, old: { pence: 240, oldMenu: 17 } },
  { called: 'ginger oat biscuit', test: /\bginger(?: oat)? biscuits?\b/i, pence: 180, line: 31 },
];

// A price as a page writes it: £5.20, £ 5.20, £5.2 or £5.
const PRICE = /£\s?(\d{1,3})(?:\.(\d{1,2}))?(?![\d.])/g;
// A price with no pound sign, as a table under a "Price (£)" heading writes
// it: 5.20. A time such as 7.30am is no price.
const BARE = /(?<![\d.£])(\d{1,2})\.(\d{2})(?![\d.]|\s*(?:am|pm|a\.m\.|p\.m\.))/gi;

/** Pence as a menu writes them: £5.20. @param {number} pence */
export const pounds = (pence) => `£${Math.floor(pence / 100)}.${String(pence % 100).padStart(2, '0')}`;

/**
 * A menu page as a customer reads it, one part per place it names an item:
 * the text from the item's name up to the next item's name, so a heading
 * and the price under it, a list item or a table row each read as one.
 * `prices` are the prices in that part, in order, each in pence with its
 * line; `line` is where the name is. Within one block, an item named before
 * the first item's price is that item's description ("Pain au chocolat,
 * made with our croissant pastry, £2.50"). A price with no pound sign counts
 * only in a block with none that has one: after an item the block names, or
 * as the block's whole text.
 * @param {Page} page
 * @returns {{ item: MenuItem, line: number, prices: { pence: number, line: number }[] }[]}
 */
export function menuParts(page) {
  /** @type {{ item: MenuItem, line: number, prices: { pence: number, line: number }[] }[]} */
  const parts = [];
  for (const block of page.blocks) {
    /** @type {{ at: number, item?: MenuItem, pence?: number, bare?: true }[]} */
    const events = [];
    for (const item of MENU) for (const m of block.text.matchAll(new RegExp(item.test.source, 'gi'))) events.push({ at: m.index, item });
    const signed = [...block.text.matchAll(PRICE)];
    for (const m of signed) events.push({ at: m.index, pence: Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0')) });
    if (signed.length === 0) for (const m of block.text.matchAll(BARE)) events.push({ at: m.index, pence: Number(m[1]) * 100 + Number(m[2]), bare: true });
    events.sort((a, b) => a.at - b.at);
    const alone = /^\s*\d{1,2}\.\d{2}\s*$/.test(block.text);
    let named = false;
    // This block named an item that has no price yet.
    let open = false;
    for (const event of events) {
      if (event.item) {
        if (open) continue;
        parts.push({ item: event.item, line: block.line, prices: [] });
        open = true;
        named = true;
      } else if (event.pence !== undefined) {
        if (event.bare && !named && !alone) continue;
        parts.at(-1)?.prices.push({ pence: event.pence, line: block.line });
        open = false;
      }
    }
  }
  return parts;
}
