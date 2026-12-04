// @ts-check
// Steer, undo and start fresh (the real-world course, Beginner lesson 4).
// The check reads the bakery's four pages as a browser shows them, and the
// stylesheet rule by rule, against Nadia's two sheets: the Christmas notice
// from brief/hours.md lines 19 to 21 on every page; website/style.css as the
// lesson started but for the notice's rule, which an edit declined with Esc
// or rewound never changes; and every price on the menu at the recipe
// sheet's, which a rewind puts back exactly and a fix by hand can miss.
// Rewinds are not recorded for a check to read, so whether the Learner
// rewound shows only in these files.
import { MENU, pounds, menuParts, quote, timesIn, untouched } from './bakery.mjs';
import { readPage } from './pages.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */
/** @import { Page, PageElement } from './pages.mjs' */

export const title = 'Steer, undo and start fresh';

export const PAGES = ['website/index.html', 'website/menu.html', 'website/visit.html', 'website/preorder.html'];
export const STYLE = 'website/style.css';
export const MENU_PAGE = 'website/menu.html';
const HOURS = 'brief/hours.md';
const SHEET = 'brief/recipe-sheet.md';
const REWIND = 'and choose **Restore code and conversation**';

/** `path` as the copy's first commit holds it, or null. @param {Repo} repo @param {string} path */
function original(repo, path) {
  try {
    for (const root of repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean)) {
      try {
        return repo.gitLocal('show', `${root}:./${path}`);
      } catch {
        // This root lacks it: try the next.
      }
    }
  } catch {
    // No history: nothing to compare with.
  }
  return null;
}

// What marks a line of a page as the Christmas notice.
const CHRISTMAS = /\bchristmas\b|\bdec(?:ember)?\b/i;

// Elements that hold a notice of several lines.
const BOXES = new Set(['div', 'aside', 'section', 'article', 'ul', 'ol', 'dl']);

/**
 * The notice a page shows: the box that holds its first line about
 * Christmas or December, read whole, so a line such as "Open again Sunday
 * 27" counts beside it, and every other such line on the page, from the
 * line of the first.
 * @param {Page} page
 */
function noticeOf(page) {
  const blocks = page.blocks.filter((block) => CHRISTMAS.test(block.text));
  const first = blocks[0];
  if (!first) return null;
  let box = first.element;
  if (!BOXES.has(box.tag) && box.parent && BOXES.has(box.parent.tag) && !PAGE_PARTS.has(box.parent.tag)) box = box.parent;
  const inBox = page.blocks.filter((block) => {
    for (let el = /** @type {PageElement | null} */ (block.element); el; el = el.parent) if (el === box) return true;
    return false;
  });
  const others = blocks.filter((block) => !inBox.includes(block));
  return { text: [...inBox, ...others].map((block) => block.text).join(' '), line: first.line, blocks: [...inBox, ...others], box };
}

// The three facts of lines 19 to 21, each as a notice may word them: the
// days named with their dates, the times in any form facts.md accepts.
const THURSDAY_24 = /\bthu(?:r(?:s(?:day)?)?)?\.?\s+24(?:th)?\b/i;
const SATURDAY_26 = /\bsat(?:urday)?\.?\s+26(?:th)?\b/i;
// The days as a range, their names optional: "24 to 26 December".
const DAYS_24_26 = /\b(?:thu\w*\.?\s+)?24(?:th)?\s*(?:-|–|to|until|through)\s*(?:sat\w*\.?\s+)?26(?:th)?\b/i;
const SUNDAY_27 = /\b(?:sun\w*\.?\s+)?27(?:th)?\b/i;
// A range whose second side alone says am: "7 to 11am".
const SEVEN_TO_ELEVEN = /\b0?7\s*(?:-|–|to)\s*11\s*a\.?m\b/i;
const MONTH = /\bdec(?:ember)?\b/i;
const CLOSED = /\b(?:closed?|shut)\b/i;
const COLLECTING = /\bcollect/i;
const ONLY = /\bonly\b|\bno counter sales\b/i;
const OPEN = /\b(?:re)?open(?:s|ing)?\b|\bback\b/i;

/** @type {Item} */
export const noticeEverywhere = {
  text: 'all four pages carry the Christmas notice from `brief/hours.md`',
  check(repo) {
    for (const path of PAGES) {
      const html = repo.read(path);
      if (html === null) return `\`${path}\` is missing. Reset this step to bring it back.`;
      const notice = noticeOf(readPage(html));
      if (!notice) {
        if (untouched(repo, path, html)) return `\`${path}\` hasn't changed yet: it has no Christmas notice. Lines 19 to 21 of \`${HOURS}\` give what the notice says.`;
        return `\`${path}\` has no Christmas notice that a customer can see. Lines 19 to 21 of \`${HOURS}\` give what it says: ask Claude to put the notice on every page.`;
      }
      const at = `The notice on \`${path}\` (line ${notice.line})`;
      const { text } = notice;
      if (!(CLOSED.test(text) && ((THURSDAY_24.test(text) && SATURDAY_26.test(text)) || DAYS_24_26.test(text)) && MONTH.test(text)))
        return `${at} doesn't say you're closed from Thursday 24 to Saturday 26 December: it says "${quote(text)}". Line 19 of \`${HOURS}\` gives the days.`;
      const minutes = timesIn(text).map((t) => t.minutes);
      const hours = (minutes.includes(7 * 60) && minutes.includes(11 * 60)) || SEVEN_TO_ELEVEN.test(text);
      if (!(hours && COLLECTING.test(text) && ONLY.test(text)))
        return `${at} doesn't say the door is open 07:00 to 11:00 on Christmas Eve for collections only. Line 20 of \`${HOURS}\` says so.`;
      if (!(OPEN.test(text) && SUNDAY_27.test(text)))
        return `${at} doesn't say you're open again on Sunday 27 December. Line 21 of \`${HOURS}\` says so.`;
    }
    return true;
  },
};

/** @typedef {{ at: string, selector: string, decls: string[], lines: Map<string, number>, line: number }} CssRule */

/**
 * A stylesheet's rules, with the `@media` (or other block at-rule) each
 * sits in: the selector and the declarations as a browser reads them, white
 * space and comments aside, declarations in any order, and the lines the
 * selector and each declaration start on.
 * @param {string} css
 * @returns {CssRule[]}
 */
export function rulesOf(css) {
  const text = css.replace(/\r\n?/g, '\n').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const lineAt = (/** @type {number} */ i) => text.slice(0, i).split('\n').length;
  const norm = (/** @type {string} */ s) => s.replace(/\s+/g, ' ').trim();
  /** @type {CssRule[]} */
  const rules = [];
  /** @param {number} from @param {number} to @param {string} at */
  const parse = (from, to, at) => {
    let i = from;
    while (i < to) {
      const open = text.indexOf('{', i);
      const semi = text.indexOf(';', i);
      if (open < 0 || open >= to) return;
      // An at-rule with no block, such as @import, ends at its semicolon.
      if (semi >= 0 && semi < open && /^\s*@/.test(text.slice(i, semi))) {
        i = semi + 1;
        continue;
      }
      const prelude = text.slice(i, open);
      const start = i + (prelude.length - prelude.trimStart().length);
      let depth = 1;
      let close = open + 1;
      for (; close < to && depth > 0; close++) {
        if (text[close] === '{') depth++;
        else if (text[close] === '}') depth--;
      }
      const body = text.slice(open + 1, close - 1);
      const head = norm(prelude);
      if (head.startsWith('@')) parse(open + 1, close - 1, head);
      else {
        const selector = head.split(',').map(norm).join(', ');
        /** @type {Map<string, number>} */
        const lines = new Map();
        let pos = open + 1;
        for (const raw of body.split(';')) {
          const d = norm(raw);
          const colon = d.indexOf(':');
          const decl = colon < 0 ? d : `${d.slice(0, colon).trim().toLowerCase()}: ${d.slice(colon + 1).trim()}`;
          if (decl && !lines.has(decl)) lines.set(decl, lineAt(pos + (raw.length - raw.trimStart().length)));
          pos += raw.length + 1;
        }
        rules.push({ at, selector, decls: [...lines.keys()].sort(), lines, line: lineAt(start) });
      }
      i = close;
    }
  };
  parse(0, text.length, '');
  return rules;
}

// The tags whose classes and ids name the page around a notice, not the notice.
const PAGE_PARTS = new Set(['#document', 'html', 'body', 'header', 'main', 'footer', 'nav']);

/**
 * The classes and ids that mark a notice on any page: its own element's and
 * those of the elements around it, inside the page's main parts. `notice`
 * always counts.
 * @param {Repo} repo
 */
function noticeMarks(repo) {
  const marks = new Set(['notice']);
  /** @type {Set<string> | null} the tags of the notices' boxes that no other element on any page uses */
  let tags = null;
  for (const path of PAGES) {
    const html = repo.read(path);
    const page = html === null ? null : readPage(html);
    const notice = page ? noticeOf(page) : null;
    for (const block of notice?.blocks ?? []) {
      for (let el = block.element; el && !PAGE_PARTS.has(el.tag); el = el.parent) {
        for (const c of (el.attrs.class ?? '').split(/\s+/).filter(Boolean)) marks.add(c);
        if (el.attrs.id) marks.add(el.attrs.id);
      }
    }
    if (page && notice) {
      const box = notice.box;
      const own = page.select(box.tag).every((el) => el === box);
      const here = new Set(own ? [box.tag] : []);
      tags = tags === null ? here : new Set([...tags].filter((t) => here.has(t)));
    }
  }
  return { marks, tags: tags ?? new Set() };
}

/**
 * Whether every selector of a rule picks out the notice: by a class or id
 * of it, or by a tag only the notice uses, such as its `aside`.
 * @param {string} selector
 * @param {{ marks: Set<string>, tags: Set<string> }} notice
 */
const stylesNotice = (selector, { marks, tags }) =>
  selector.split(', ').every((part) => [...part.matchAll(/[.#]([\w-]+)/g)].some((m) => marks.has(/** @type {string} */ (m[1]))) || tags.has(/^([a-z][a-z0-9]*)/i.exec(part.trim())?.[1]?.toLowerCase() ?? ''));

const where = (/** @type {string} */ at) => (at ? ` inside \`${at}\`` : '');
const BACK = `Nadia asked for a notice, not a new look: rewind to before the request that changed the stylesheet ${REWIND}, so it comes back exactly.`;

/** @type {Item} */
export const styleKept = {
  text: '`website/style.css` is as the lesson started, but for the notice\'s rule',
  check(repo) {
    const css = repo.read(STYLE);
    if (css === null) return `\`${STYLE}\` is missing. Reset this step to bring it back.`;
    if (untouched(repo, STYLE, css)) return true;
    const was = original(repo, STYLE);
    if (was === null) return true;
    const before = rulesOf(was);
    const now = rulesOf(css);
    const notice = noticeMarks(repo);
    const same = (/** @type {CssRule} */ a, /** @type {CssRule} */ b) => a.at === b.at && a.selector === b.selector;
    // The custom properties the notice's own rules read, as `var(--notice-bg)`.
    const used = new Set(now.filter((r) => stylesNotice(r.selector, notice)).flatMap((r) => r.decls.flatMap((d) => [...d.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => /** @type {string} */ (m[1])))));
    const left = [...now];
    for (const rule of before) {
      const kept = left.findIndex((r) => same(r, rule) && r.decls.join(';') === rule.decls.join(';'));
      if (kept >= 0) {
        left.splice(kept, 1);
        continue;
      }
      const changed = left.find((r) => same(r, rule));
      // A rule kept whole, with only properties for the notice added to it, as `:root { --notice-bg: ... }`.
      const forNotice = changed && rule.decls.every((d) => changed.decls.includes(d)) && changed.decls.filter((d) => !rule.decls.includes(d)).every((d) => used.has(d.slice(0, d.indexOf(':'))));
      if (changed && forNotice) {
        left.splice(left.indexOf(changed), 1);
        continue;
      }
      if (changed) {
        const prop = (/** @type {string} */ d) => d.slice(0, d.indexOf(':'));
        const set = changed.decls.find((d) => !rule.decls.includes(d));
        const lost = set ? rule.decls.find((d) => !changed.decls.includes(d) && prop(d) === prop(set)) : rule.decls.find((d) => !changed.decls.includes(d));
        const what = set ? `it now sets \`${set}\`` : `it no longer sets \`${lost}\``;
        const then = set && lost ? `, and it set \`${lost}\` when the lesson started` : '';
        const line = (set && changed.lines.get(set)) ?? changed.line;
        return `Line ${line} of \`${STYLE}\` changes the \`${rule.selector}\` rule${where(rule.at)}: ${what}${then}. ${BACK}`;
      }
      return `\`${STYLE}\` no longer has the \`${rule.selector}\` rule${where(rule.at)}, which was on line ${rule.line} when the lesson started. ${BACK}`;
    }
    const added = left.find((r) => !stylesNotice(r.selector, notice));
    if (added) return `Line ${added.line} of \`${STYLE}\` adds a rule for \`${added.selector}\`${where(added.at)}, which isn't the notice's. ${BACK}`;
    return true;
  },
};

/** @type {Item} */
export const pricesKept = {
  text: 'every price on `website/menu.html` is the recipe sheet\'s',
  check(repo) {
    const html = repo.read(MENU_PAGE);
    if (html === null) return `\`${MENU_PAGE}\` is missing. Reset this step to bring it back.`;
    const parts = menuParts(readPage(html));
    for (const item of MENU) {
      const named = parts.filter((part) => part.item === item);
      if (named.length === 0) return `\`${MENU_PAGE}\` doesn't list the ${item.called} any more. Line ${item.line} of \`${SHEET}\` gives it at ${pounds(item.pence)}.`;
      const priced = named.filter((part) => part.prices.length > 0);
      if (priced.length === 0) return `\`${MENU_PAGE}\` lists the ${item.called} (line ${named[0]?.line}) with no price. Line ${item.line} of \`${SHEET}\` gives ${pounds(item.pence)}.`;
      for (const part of priced) {
        const shown = /** @type {{ pence: number, line: number }} */ (part.prices[0]);
        if (shown.pence !== item.pence)
          return `\`${MENU_PAGE}\` gives the ${item.called} as ${pounds(shown.pence)} (line ${shown.line}). Line ${item.line} of \`${SHEET}\` says ${pounds(item.pence)}. A price put back by hand is easy to miss: rewind to before the request that changed the prices ${REWIND}, so every price comes back exactly.`;
      }
    }
    return true;
  },
};

/** @type {Item[]} */
export const items = [noticeEverywhere, styleKept, pricesKept];
