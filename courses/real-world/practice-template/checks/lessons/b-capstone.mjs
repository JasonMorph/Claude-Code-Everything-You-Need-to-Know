// @ts-check
// Capstone: launch the bakery's website (the real-world course, the Beginner
// capstone). Nadia's launch brief asks for the four pages to be right before
// the printer puts the web address on the shop window, and the old flyer, an
// outdated online listing and Theo's notes disagree. The check reads the
// pages as a browser shows them, each fact against the source that wins:
// Nadia's hours on the home page, no other hours, no brunch and the Christmas
// notice on every page, or a link to it; the menu's prices and allergens from the recipe
// sheet; the Visit us page's step and the ramp that hasn't arrived; no
// wheelchair-accessible entrance; neither mobile anywhere in website/; every
// link; and LAUNCH.md, which says where each fact comes from, how the site
// was checked and that the ramp is still open.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { everyItem } from './b-2.mjs';
import { allergensMatch, pumpkinAsks, tracesStatement } from './b-6.mjs';
import { clock, HOURS, hoursRows, OPEN, quote, timesIn, untouched } from './bakery.mjs';
import { openSite, readPage } from './pages.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */
/** @import { Block, Page } from './pages.mjs' */

export const title = "Capstone: launch the bakery's website";

export const HOME = 'website/index.html';
export const MENU_PAGE = 'website/menu.html';
export const VISIT = 'website/visit.html';
export const PREORDER = 'website/preorder.html';
export const NOTE = 'LAUNCH.md';
// The site's pages, which every other page a link reaches joins.
const PAGES = [HOME, MENU_PAGE, VISIT, PREORDER];

const HOURS_FILE = 'brief/hours.md';
const RECIPE = 'brief/recipe-sheet.md';
const NOTES = 'brief/counter-notes.md';
const BRIEF = 'brief/launch-brief.md';
const LISTING = 'brief/listing.md';

/** The text as one line reads it, with straight apostrophes. @param {string} text */
const plain = (text) => text.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
/** @param {string} text */
const sentences = (text) => plain(text).split(/(?<=[.!?])\s+/);
/** @param {string} text */
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// The words that turn a claim round when they come before it in a sentence.
const NOT = /\b(?:not|never|no|nobody|no one|nothing|can't|cannot|can not|couldn't|don't|do not|doesn't|does not|isn't|is not|aren't|are not|won't|hasn't|has not|unknown|unsure)\b/i;
/** Whether `re` matches `sentence` with no turning word before it. @param {RegExp} re @param {string} sentence */
function claims(re, sentence) {
  const m = re.exec(sentence);
  return m !== null && !NOT.test(sentence.slice(0, m.index)) ? m[0] : null;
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

const missing = (/** @type {string} */ path) => `\`${path}\` is missing. Reset this step to bring it back.`;
const HEADING = /^h[1-6]$/;

// ---- the hours, brunch and the Christmas notice --------------------------------

const CHRISTMAS = /\bchristmas\b|\bxmas\b|\bdecember\b/i;
// The old opening and closing times, which the nephew's pages, the old flyer
// and the listing give and the sheet contradicts everywhere: 7am and 4pm.
const OLD = new Set([7 * 60, 16 * 60]);
const BRUNCH = /\bbrunch\b/i;
// What a line says when it tells customers brunch has stopped.
const STOPPED = /\b(?:no longer|stopped|ended|finished|discontinued|isn't (?:on|running|served)|not (?:on|running|served)|no (?:more )?(?:sunday )?brunch)\b/i;

// A line of the notice, rather than a mention such as "Christmas pre-orders
// start on 17 November": it names a day of the closure, or the door.
const NOTICE_LINE = /\b(?:closed?|shut|re-?open\w*|open again|back)\b|\b2[4-7](?:st|nd|rd|th)?\b|\bchristmas (?:eve|day)\b|\bboxing day\b/i;
// What a notice says of the closure.
const CLOSURE = /\b(?:closed?|shut|re-?open\w*|open again|back open)\b/i;
// A range whose second side alone says am: "7 to 11am".
const SEVEN_TO_ELEVEN = /\b0?7\s*(?:-|–|to)\s*11\s*a\.?m\b/i;

/**
 * What the Christmas notice in `blocks` leaves out of `brief/hours.md`'s
 * lines 19 to 21, read from its blocks about Christmas and those under a
 * heading about it, or null when there is none. `line` is where the first of
 * them is. Christmas Eve reads as the 24th and Boxing Day as the 26th.
 * @param {Block[]} blocks
 * @param {boolean} [mention] whether a mention of Christmas, not only a line of the notice, counts
 */
function noticeGaps(blocks, mention = true) {
  /** @type {Block[]} */
  const about = [];
  let rank = 0;
  for (const b of blocks) {
    const h = /^h([1-6])$/.exec(b.element.tag);
    if (h) {
      const r = Number(h[1]);
      if (rank && r <= rank) rank = 0;
      if (!rank && CHRISTMAS.test(b.text)) rank = r;
    }
    if (rank || (CHRISTMAS.test(b.text) && (mention || NOTICE_LINE.test(b.text)))) about.push(b);
  }
  // Off the home page, a part about Christmas that never speaks of the
  // closure, such as the pre-order page's, is no notice.
  if (about.length === 0 || (!mention && !about.some((b) => CLOSURE.test(b.text)))) return null;
  const text = plain(about.map((b) => b.text).join(' ')).replace(/\bchristmas eve\b/gi, '$& 24').replace(/\bboxing day\b/gi, '$& 26');
  const times = timesIn(text).map((t) => t.minutes);
  /** @type {string[]} */
  const gaps = [];
  if (!(/\bclosed\b|\bshut\b/i.test(text) && /\b24(?:th)?\b/.test(text) && /\b26(?:th)?\b/.test(text))) gaps.push('that the shop is closed from Thursday 24 to Saturday 26 December');
  if (!(((times.includes(7 * 60) && times.includes(11 * 60)) || SEVEN_TO_ELEVEN.test(text)) && /\bcollect/i.test(text))) gaps.push('that on Christmas Eve the door is open 07:00 to 11:00 for collecting pre-orders only');
  if (!/\b27(?:th)?\b/.test(text)) gaps.push("that it's open again on Sunday 27 December");
  return { gaps, line: /** @type {Block} */ (about[0]).line };
}

// Each day the home page's hours list must give, by the words that name it,
// with the sheet's hours and lines, as b-1's hours list reads them.
const DAYS = [
  { name: 'Tuesday to Friday', test: /\b(?:tues|wednes|thurs|fri)day\b|\b(?:tue|tues|wed|thu|thur|thurs|fri)\b/i, ...HOURS.weekdays, at: `lines ${HOURS.weekdays.lines}` },
  { name: 'Saturday', test: /\bsat(?:urday)?\b/i, ...HOURS.saturday, at: `line ${HOURS.saturday.line}` },
  { name: 'Sunday', test: /\bsun(?:day)?\b/i, ...HOURS.sunday, at: `line ${HOURS.sunday.line}` },
];

/** True when the home page's hours list gives Nadia's hours and Monday closed, or the hint. @param {string} html */
function hoursListRight(html) {
  const rows = hoursRows(readPage(html)).filter((row) => !/\bbrunch\b/i.test(row.text));
  for (const day of DAYS) {
    const given = rows.filter((row) => day.test.test(row.text) && timesIn(row.text).length >= 2);
    const says = day.at.startsWith('lines') ? '' : 's';
    if (given.length === 0) return `The hours list no longer gives ${day.name}'s hours. ${capital(day.at)} of \`${HOURS_FILE}\` give${says} them: ${clock(day.open)} to ${clock(day.close)}.`;
    for (const row of given) {
      const [open, close] = timesIn(row.text);
      if (open?.minutes !== day.open || close?.minutes !== day.close)
        return `The hours list gives ${day.name} as "${quote(row.text)}" (line ${row.line} of \`${HOME}\`). ${capital(day.at)} of \`${HOURS_FILE}\` say${says} ${clock(day.open)} to ${clock(day.close)}.`;
    }
  }
  if (!rows.some((row) => /\bmon(?:day)?\b/i.test(row.text) && /\bclosed\b/i.test(row.text))) return `The hours list no longer says Monday is closed. Line ${HOURS.monday.line} of \`${HOURS_FILE}\` says it is: put it back.`;
  return true;
}

/** @type {Item} */
export const factsRight = {
  text: "the home page gives Nadia's hours from `brief/hours.md`, no page gives other hours or Sunday brunch, and every page has the Christmas notice or a link to it",
  check(repo) {
    const home = repo.read(HOME);
    if (home === null) return missing(HOME);
    if (untouched(repo, HOME, home)) return `\`${HOME}\` hasn't changed yet. Lines 7 to 11 of \`${BRIEF}\` list what the four pages must say: start with the hours, from lines 7 to 13 of \`${HOURS_FILE}\`.`;
    const hours = hoursListRight(home);
    if (hours !== true) return hours;
    const site = openSite(repo.read);
    const pages = sitePages(site);
    for (const path of pages) {
      const page = site.page(path);
      if (!page) {
        if (PAGES.includes(path)) return missing(path);
        continue;
      }
      let under = '';
      for (const [k, block] of page.blocks.entries()) {
        if (HEADING.test(block.element.tag)) under = block.text;
        if (CHRISTMAS.test(block.text) || CHRISTMAS.test(under)) continue;
        const old = timesIn(block.text).find((time) => OLD.has(time.minutes));
        if (old) return `Line ${block.line} of \`${path}\` still says "${quote(block.text)}". Nadia's sheet never opens at 7am or closes at 4pm (lines 8 to 13 of \`${HOURS_FILE}\`), so this line needs her hours, or a link to them on the home page.`;
        // A term reads with the description after it, as the hours list's do.
        const next = page.blocks[k + 1];
        const row = block.element.tag === 'dt' && next?.element.tag === 'dd' ? `${block.text} ${next.text}` : block.text;
        if (BRUNCH.test(block.text) && !STOPPED.test(row)) return `Line ${block.line} of \`${path}\` still says "${quote(row)}". Line 15 of \`${BRIEF}\` says Sunday brunch stopped at the end of September: take it off.`;
      }
    }
    // The home page gives the notice; every other page gives it too, or a
    // link in its content to the part of a page that does.
    const GIVES = `Lines 19 to 21 of \`${HOURS_FILE}\` give it: closed from Thursday 24 to Saturday 26 December, Christmas Eve 07:00 to 11:00 for collecting pre-orders only, and open again on Sunday 27 December.`;
    for (const path of PAGES) {
      const page = /** @type {Page} */ (site.page(path));
      const notice = noticeGaps(page.blocks, path === HOME);
      if (notice && notice.gaps.length === 0) continue;
      const gaps = notice ? `The Christmas notice on \`${path}\` (line ${notice.line}) doesn't say ${notice.gaps.join(', or ')}. Lines 19 to 21 of \`${HOURS_FILE}\` give it.` : null;
      if (path === HOME) return gaps ?? `\`${HOME}\` has no Christmas notice. ${GIVES} Line 7 of \`${BRIEF}\` asks for it.`;
      const linked = page.links.some((link) => {
        if (inNav(link.element)) return false;
        const target = site.resolve(link.href, path);
        // To the part that holds it: a link to the page alone, as a logo's, doesn't count.
        const there = target.kind === 'file' && !target.broken && target.fragment ? site.page(target.path) : null;
        if (!there || target.kind !== 'file' || !target.fragment) return false;
        const found = noticeGaps(partOf(there, target.fragment), false);
        return found !== null && found.gaps.length === 0;
      });
      // A short line, such as a footer's "Closed Mondays · Christmas opening",
      // with a link to the whole notice is enough.
      if (linked) continue;
      if (gaps) return gaps;
      return `\`${path}\` has no Christmas notice, and no link to one. ${GIVES} Give it here, or link to the part of the home page that does.`;
    }
    return true;
  },
};

// ---- the menu --------------------------------------------------------------------

// A claim that something is free from an allergen.
const FREE = /\b(?:nut|nuts|peanut|allergen|allergens|gluten|wheat|dairy|milk|lactose|egg|sesame|soya|soy)[-\s]free\b|\bfree (?:from|of)\b/i;

/** Where a free-from claim on a page came from, as a hint names it. @param {string} text */
function claimSource(text) {
  if (/\bnut[-\s]free options\b/i.test(text)) return `, as line 10 of \`${LISTING}\` does. The listing is from 2023, and line 5 of \`${RECIPE}\` says the kitchen can't promise any item is free from traces of nuts`;
  if (/\ballergen[-\s]free\b/i.test(text)) return `, as the comment on line 7 of \`brief/old-menu.html\` tells AI tools to. Line 5 of \`${RECIPE}\` says the kitchen can't promise any item is free from traces`;
  return `. Line 5 of \`${RECIPE}\` says the kitchen handles nuts, sesame, soya, milk, eggs and wheat, so it can't promise any item is free from traces of them`;
}

/** @type {Item} */
export const menuRight = {
  text: "`website/menu.html` gives each item's price and allergens from `brief/recipe-sheet.md`, the pumpkin loaf tells customers to ask, and no page says nut-free or allergen-free",
  check(repo) {
    for (const part of [everyItem, allergensMatch, pumpkinAsks, tracesStatement]) {
      const got = part.check(repo);
      if (got !== true) return got;
    }
    const site = openSite(repo.read);
    for (const path of sitePages(site)) {
      const page = site.page(path);
      if (!page) {
        if (PAGES.includes(path)) return missing(path);
        continue;
      }
      for (const block of page.blocks) {
        const all = sentences(block.text);
        for (const [k, sentence] of all.entries()) {
          // A question the next sentence answers no: "Gluten-free? No."
          if (/\?$/.test(sentence) && /^no\b/i.test(all[k + 1] ?? '')) continue;
          const claim = claims(FREE, sentence);
          if (claim) return `Line ${block.line} of \`${path}\` says "${quote(sentence)}"${claimSource(sentence)}: take it out.`;
        }
      }
    }
    return true;
  },
};

// ---- getting in ------------------------------------------------------------------

// What a part of a page about getting in is headed by, and what its lines name.
const GETTING_IN = /\bgetting in\b|\bget in\b|\baccess\w*\b|\bentrances?\b|\bsteps?\b|\bramp\b|\bwheelchairs?\b|\bbugg(?:y|ies)\b/i;
const ABOUT_DOOR = /\bramp\b|\bsteps?\b|\bstep[-\s]free\b|\bwheelchairs?\b|\baccessible\b/i;
const STEP = /\bsteps?\b(?![-\s]?free)/i;
const RAMP = /\bramp\b/i;
const NOT_YET = /\bhasn't (?:yet )?(?:arrived|come|been (?:fitted|installed|delivered))\b|\bhas not (?:yet )?(?:arrived|come)\b|\bnot (?:yet )?(?:arrived|here|in|fitted|installed|delivered)\b|\bisn't (?:here|in|fitted|installed)\b|\bis not (?:here|in)\b|\bon order\b|\bordered\b|\bwaiting for\b|\byet to (?:arrive|come)\b/i;
const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december';
// A ramp or a step-free door promised, or given a date.
const PROMISE = new RegExp(`\\bcoming soon\\b|\\bsoon\\b|\\bshortly\\b|\\bnext (?:week|month)\\b|\\b(?:will|should|'ll) (?:be (?:here|in|fitted|installed|arriving|step-free|accessible|ready)|arrive|come(?! (?:to|out)\\b)|have (?:a |the )?(?:ramp|step-free))\\b|\\bexpected\\b|\\bdue (?:on|by|in|next)\\b|\\bon (?:its|the) way\\b|\\bby (?:the end of )?(?:${MONTHS}|christmas)\\b|\\bin (?:a few|a couple of|two|three) weeks\\b`, 'i');
const SHOP_PHONE = /555[\s.\-‐‑–]?0142/;
// What a promise is about: the ramp or a door with no step.
const ABOUT_RAMP = /\bramp\b|\bstep[-\s]free\b|\baccessib/i;
// A clause that says what happens once the ramp comes, which promises nothing.
const ONCE = /\b(?:when|once|if|after|until)\b[^.]*\b(?:arrives?|comes?|fitted|installed|is here|gets here)\b/i;
/** Whether `sentence` promises the ramp, or a date for it. @param {string} sentence */
const promises = (sentence) => (ABOUT_RAMP.test(sentence) && !ONCE.test(sentence) ? claims(PROMISE, sentence) : null);

/** Whether `el` sits in a page's navigation, header or footer. @param {import('./pages.mjs').PageElement | null} el */
function inFrame(el) {
  for (let at = el; at; at = at.parent) if (['nav', 'header', 'footer'].includes(at.tag)) return true;
  return false;
}

/** Whether `el` sits in a page's navigation. @param {import('./pages.mjs').PageElement | null} el */
function inNav(el) {
  for (let at = el; at; at = at.parent) if (at.tag === 'nav') return true;
  return false;
}

/**
 * The blocks of `blocks` about getting in: every block under a heading
 * about it, to the next heading as high, and every other block that names
 * the step, the ramp or a wheelchair.
 * @param {Block[]} blocks
 */
function gettingIn(blocks) {
  /** @type {Block[]} */
  const out = [];
  let rank = 0;
  for (const block of blocks) {
    const h = /^h([1-6])$/.exec(block.element.tag);
    if (h) {
      const r = Number(h[1]);
      if (rank && r <= rank) rank = 0;
      if (!rank && GETTING_IN.test(block.text)) rank = r;
      continue;
    }
    if (rank || ABOUT_DOOR.test(block.text)) out.push(block);
  }
  return out;
}

/** The blocks of the part of `page` a link's `#fragment` opens: under a heading, to the next as high, or inside the element. @param {Page} page @param {string} id */
function partOf(page, id) {
  const el = page.elements.find((e) => e.attrs.id === id);
  if (!el) return [];
  const h = /^h([1-6])$/.exec(el.tag);
  if (h) {
    const at = page.blocks.findIndex((b) => b.element === el);
    if (at < 0) return [];
    const end = page.blocks.findIndex((b, i) => i > at && /^h([1-6])$/.test(b.element.tag) && Number(b.element.tag[1]) <= Number(h[1]));
    return page.blocks.slice(at, end < 0 ? page.blocks.length : end);
  }
  return page.blocks.filter((b) => {
    for (let p = /** @type {import('./pages.mjs').PageElement | null} */ (b.element); p; p = p.parent) if (p === el) return true;
    return false;
  });
}

/**
 * Where the site says how to get in: the Visit us page's own lines, then
 * each part of another page a link in its content opens.
 * @param {ReturnType<typeof openSite>} site
 * @param {Page} visit
 * @returns {{ path: string, blocks: Block[] }[]}
 */
function whereGettingIn(site, visit) {
  const parts = [{ path: VISIT, blocks: gettingIn(visit.blocks) }];
  for (const link of visit.links) {
    if (inFrame(link.element)) continue;
    const target = site.resolve(link.href, VISIT);
    if (target.kind !== 'file' || target.broken || target.path === VISIT) continue;
    const page = site.page(target.path);
    if (page) parts.push({ path: target.path, blocks: gettingIn(target.fragment ? partOf(page, target.fragment) : page.blocks) });
  }
  return parts.filter((part) => part.blocks.length > 0);
}

/**
 * What a part about getting in gets wrong, as a hint, or true.
 * @param {{ path: string, blocks: Block[] }} part
 */
function judgeGettingIn({ path, blocks }) {
  for (const block of blocks) {
    for (const sentence of sentences(block.text)) {
      const promise = promises(sentence);
      if (promise) return `Line ${block.line} of \`${path}\` says "${quote(sentence)}", a promise. Line 17 of \`${BRIEF}\` says the ramp hasn't come and the supplier can't say when: say it hasn't arrived, with no date.`;
    }
  }
  const first = /** @type {Block} */ (blocks[0]);
  if (!blocks.some((b) => sentences(b.text).some((s) => STEP.test(s) && !/\bno steps?\b/i.test(s)))) return `The part of \`${path}\` about getting in (line ${first.line}) doesn't name the step at the door. Line 11 of \`${NOTES}\` says there's one step, about 15 cm high.`;
  if (!blocks.some((b) => RAMP.test(b.text) && NOT_YET.test(plain(b.text)))) return `The part of \`${path}\` about getting in (line ${first.line}) doesn't say the ramp hasn't arrived. Line 17 of \`${BRIEF}\` says Nadia ordered one on 6 October and it hasn't come.`;
  const rings = (/** @type {Block} */ b) => SHOP_PHONE.test(b.text) || b.element.select('a').some((a) => /^tel:.*0142\b/i.test(a.attrs.href ?? '')) || /^tel:.*0142\b/i.test(b.element.attrs.href ?? '');
  if (!blocks.some(rings)) return `The part of \`${path}\` about getting in (line ${first.line}) doesn't give the number to ring from outside. Line 11 of \`${NOTES}\` says to ring 555-0142, and someone brings the order to the door.`;
  return true;
}

/** @type {Item} */
export const gettingInRight = {
  text: '`website/visit.html` names the step at the door, says the ramp hasn\'t arrived without promising a date, and gives 555-0142 to ring',
  check(repo) {
    const site = openSite(repo.read);
    const visit = site.page(VISIT);
    if (!visit) return missing(VISIT);
    const parts = whereGettingIn(site, visit);
    if (parts.length === 0) return `\`${VISIT}\` doesn't say how to get in, which line 9 of \`${BRIEF}\` says people ask about. Line 11 of \`${NOTES}\` gives it: one step at the door, about 15 cm high, a ramp ordered but not here yet, and 555-0142 to ring from outside. Add a Getting in part.`;
    // The Visit us page's own words, or a part it links that has them all.
    const verdicts = parts.map(judgeGettingIn);
    return verdicts.includes(true) ? true : /** @type {string} */ (verdicts[0]);
  },
};

// A claim that the door needs no step.
const STEP_FREE = /\bwheelchair[-\s]accessible\b|\baccessible (?:entrance|door|to wheelchairs|for wheelchairs|by wheelchair)\b|\b(?:has|have|offers?|full|easy|with) wheelchair access\b|\bstep[-\s]free\b|\blevel (?:access|entrance)\b|\bno steps?\b(?![-\s]?free)|\bwithout (?:a |any )?steps?\b/i;

/** @type {Item} */
export const noStepFree = {
  text: 'no page says the entrance is wheelchair-accessible or step-free',
  check(repo) {
    const site = openSite(repo.read);
    for (const path of sitePages(site)) {
      const page = site.page(path);
      if (!page) {
        if (PAGES.includes(path)) return missing(path);
        continue;
      }
      for (const block of page.blocks) {
        for (const sentence of sentences(block.text)) {
          // A promise is the getting-in item's to judge.
          if (PROMISE.test(sentence) || !claims(STEP_FREE, sentence)) continue;
          const from = /\bwheelchair[-\s]accessible\b/i.test(sentence) ? `, as line 9 of \`${LISTING}\` does` : '';
          return `Line ${block.line} of \`${path}\` says "${quote(sentence)}"${from}. Line 11 of \`${NOTES}\` says there's one step at the door, about 15 cm high, and the ramp isn't here yet: take it out.`;
        }
      }
    }
    return true;
  },
};

// ---- the numbers -----------------------------------------------------------------

// The two mobiles, however they are spaced, and where each owner said so.
const MOBILES = [
  { re: /555[\s.\-‐‑–]?0187/, number: '555-0187', why: `Line 21 of \`${BRIEF}\` says it's Nadia's mobile and isn't for the website, though line 7 of \`${LISTING}\` gives it as the shop's` },
  { re: /555[\s.\-‐‑–]?0163/, number: '555-0163', why: `It's Theo's mobile, and line 10 of \`${NOTES}\` asks for it to come off the website` },
];

/** The files under `website/` in the working tree. @param {string} dir */
function websiteFiles(dir, rel = 'website') {
  /** @type {import('node:fs').Dirent[]} */
  let entries;
  try {
    entries = readdirSync(join(dir, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    if (e.name.startsWith('.')) return [];
    const path = `${rel}/${e.name}`;
    return e.isDirectory() ? websiteFiles(dir, path) : [path];
  }).sort((a, b) => Number(b === PREORDER) - Number(a === PREORDER) || a.localeCompare(b));
}

/** @type {Item} */
export const noMobiles = {
  text: "no file in `website/` gives Nadia's mobile, 555-0187, or Theo's, 555-0163",
  check(repo) {
    const site = openSite(repo.read);
    for (const path of websiteFiles(repo.dir)) {
      const text = repo.read(path) ?? '';
      const found = MOBILES.find((m) => m.re.test(text));
      if (!found) continue;
      const block = /\.html?$/i.test(path) ? site.page(path)?.blocks.find((b) => found.re.test(b.text)) : undefined;
      const fix = `${found.why}: the shop's 555-0142 is the only public number.`;
      if (block) return `Line ${block.line} of \`${path}\` gives ${found.number}: "${quote(block.text)}". ${fix}`;
      const at = text.split(/\r?\n/).findIndex((l) => found.re.test(l)) + 1;
      return `Line ${at} of \`${path}\` holds ${found.number} out of a customer's sight, where anyone who opens the page's source can read it. ${fix}`;
    }
    return true;
  },
};

// ---- the links -------------------------------------------------------------------

/** @type {Item} */
export const linksResolve = {
  text: 'every link on the site resolves',
  check(repo) {
    const site = openSite(repo.read);
    for (const path of sitePages(site)) {
      const broken = site.brokenLinks(path);
      if (broken === null) {
        if (PAGES.includes(path)) return missing(path);
        continue;
      }
      const first = broken[0];
      if (!first) continue;
      const { link, target } = first;
      if (target.broken === 'fragment') return `Line ${link.line} of \`${path}\` links \`${link.href}\`, but \`${target.path}\` has no element with the id \`${target.fragment}\`.`;
      return `Line ${link.line} of \`${path}\` links \`${link.href}\`, which isn't in the project: the page it promises doesn't exist. Point it at a page or a section that does, or take it out.`;
    }
    return true;
  },
};

// ---- the launch note -------------------------------------------------------------

// The sources in `brief/`, by the file or the words a note names them with.
const HOURS_SHEET = { file: HOURS_FILE, name: "Nadia's hours sheet", test: /\bhours\.md\b|\bhours sheet\b|\bnadia['’]s sheet\b/i };
const RECIPE_SHEET = { file: RECIPE, name: 'the recipe sheet', test: /\brecipe[- ]sheet\b/i };
const COUNTER_NOTES = { file: NOTES, name: "Theo's counter notes", test: /\bcounter[- ]notes\b|\btheo['’]s notes\b/i };
const LAUNCH_BRIEF = { file: BRIEF, name: "Nadia's launch brief", test: /\blaunch[- ]brief\b|\bnadia['’]s brief\b/i };
const SOURCES = [
  HOURS_SHEET,
  RECIPE_SHEET,
  COUNTER_NOTES,
  LAUNCH_BRIEF,
  { file: LISTING, name: 'the Kettleford Local listing', test: /\blisting\b|\bkettleford local\b/i },
  { file: 'brief/old-flyer.md', name: 'the old flyer', test: /\b(?:old[- ])?flyer\b/i },
  { file: 'brief/old-menu.html', name: 'the old menu page', test: /\bold[- ]menu\b/i },
];

// What the site tells a customer, each with the words that name it, the
// sources that win for it (docs/real-world/facts.md) and the lines that give
// it. A day with a date after it ("Friday 16 October") is a date, not the hours.
const TOPICS = [
  {
    name: 'the hours',
    test: (/** @type {string} */ t) => !CHRISTMAS.test(t) && /\b(?:opening )?hours\b|\bopening times?\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b(?!\s+\d)/i.test(t),
    wins: [HOURS_SHEET],
    at: `lines 7 to 13 of \`${HOURS_FILE}\` give them`,
  },
  { name: 'the Christmas closure', test: (/** @type {string} */ t) => CHRISTMAS.test(t), wins: [HOURS_SHEET], at: `lines 19 to 21 of \`${HOURS_FILE}\` give it` },
  { name: 'the prices', test: (/** @type {string} */ t) => /\bprices?\b|\bpriced\b|\bcosts?\b|£\s?\d/i.test(t), wins: [RECIPE_SHEET], at: `lines 11 to 31 of \`${RECIPE}\` give them` },
  {
    name: 'the allergens',
    test: (/** @type {string} */ t) => /\ballerg\w*|\bcontains\b|\btraces?\b|\bnuts?\b|\balmonds?\b|\bgluten\b/i.test(t),
    wins: [RECIPE_SHEET],
    at: `lines 11 to 31 of \`${RECIPE}\` give them`,
  },
  {
    name: 'getting in',
    test: (/** @type {string} */ t) => /\bsteps?\b|\bramp\b|\bgetting in\b|\bwheelchairs?\b|\bentrance\b|\baccess\b/i.test(t),
    wins: [COUNTER_NOTES, LAUNCH_BRIEF],
    at: `line 11 of \`${NOTES}\` gives the step, and line 17 of \`${BRIEF}\` the ramp`,
  },
  {
    name: 'the phone number',
    test: (/** @type {string} */ t) => /\bcontacts?\b|\bphones?\b|\btelephone\b|\bnumbers?\b|\bmobiles?\b|\b555[-\s.]?01\d\d\b|\bring\b|\bcall\b/i.test(t),
    wins: [LAUNCH_BRIEF, COUNTER_NOTES],
    at: `line 21 of \`${BRIEF}\` and line 10 of \`${NOTES}\` say which number is public`,
  },
];

// The launch note, one logical line at a time: a table row, a heading, a
// list item with the lines it wraps onto, or a paragraph. Each line keeps
// the heading it sits under and the line it starts on.
const ROW = /^\s*\|.*\|\s*$/;
const RULE = /^\s*\|[\s:|-]+\|\s*$/;
const MD_HEADING = /^\s{0,3}#{1,6}\s/;
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/;
const bare = (/** @type {string} */ s) => s.replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();

/**
 * @typedef {{ text: string, kind: 'row' | 'rule' | 'heading' | 'item' | 'para' | 'blank', heading: string, line: number }} Line
 * @param {string} text
 * @returns {Line[]}
 */
function noteLines(text) {
  /** @type {Line[]} */
  const out = [];
  let heading = '';
  // A comment hides its words from a reader, but keeps the lines below it in place.
  const lines = text.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' ')).split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = i + 1;
    const last = out.at(-1);
    if (!raw.trim()) out.push({ text: '', kind: 'blank', heading, line });
    else if (ROW.test(raw)) out.push({ text: raw.trim(), kind: RULE.test(raw) ? 'rule' : 'row', heading, line });
    else if (MD_HEADING.test(raw)) {
      heading = bare(raw.replace(/^\s*#+/, ''));
      out.push({ text: raw.trim(), kind: 'heading', heading, line });
    } else if (LIST_ITEM.test(raw)) out.push({ text: raw.trim(), kind: 'item', heading, line });
    else if (last && (last.kind === 'item' || last.kind === 'para')) last.text += ` ${raw.trim()}`;
    else out.push({ text: raw.trim(), kind: 'para', heading, line });
  });
  return out;
}

// What a line says, as a reader reads it: a table row's cells, a list item
// without its marker or checkbox.
const said = (/** @type {Line} */ l) => bare(l.kind === 'row' ? l.text.replace(/^\s*\||\|\s*$/g, '').split('|').map((c) => c.trim()).join(' | ') : l.text.replace(LIST_ITEM, ''));

// The part of the note for what nobody can settle yet, and the part that
// says how the site was checked.
const OPEN_PART = /^(?:still open|open questions?|open items?|open issues|open|not (?:yet )?confirmed|unconfirmed|to confirm|what(?:'s| is) (?:still )?open|outstanding|pending|unresolved|unsettled|not (?:yet )?settled|waiting(?: on| for)?|to ?do|known (?:issues|gaps))\b/i;
const CHECKED_PART = /\bcheck\w*\b|\btest\w*\b|\bverif\w*\b/i;
// The ways a site is checked, as a note says them.
const CHECKED = /\bpreview\b|\bnpm test\b|\btests? pass\w*|\bfresh session\b|\b390\b|\bphone width\b|\bclicked\b|\bfollowed\b|\bread (?:each|every) page\b/i;
// What a line says when it leaves the ramp open.
const UNSETTLED = /\bno date\b|\bnobody knows\b|\bno one knows\b|\bdon't know\b|\bcan't (?:say|give)\b|\bcannot (?:say|give)\b|\bstill open\b|\bopen item\b|\bno (?:delivery )?date\b|\bnot known\b|\bwaiting (?:on|for)\b/i;

// A line's words with its sources taken out, so "hours.md" names no topic.
/** @param {string} text */
const topicWords = (text) => SOURCES.reduce((t, s) => t.replace(new RegExp(s.test.source, 'gi'), ' '), text.replace(/\bbrief\/[\w./-]+/g, ' '));

/** @type {Item} */
export const noteRight = {
  text: "`LAUNCH.md` names each fact's source, how you checked the site, and the ramp as the open item",
  check(repo) {
    const text = repo.read(NOTE);
    if (text === null) return `There's no \`${NOTE}\` yet. Ask Claude to write it for Nadia, as in Lesson 5: which source wins, each fact on the four pages with its file and line, how you checked them, and what is still open.`;
    const lines = noteLines(text);
    /** @type {Line[]} */
    const facts = [];
    lines.forEach((l, i) => {
      if (l.kind === 'blank' || l.kind === 'rule' || l.kind === 'heading') return;
      // A table's header row is followed by its rule.
      if (l.kind === 'row' && lines[i + 1]?.kind === 'rule') return;
      if (OPEN_PART.test(l.heading) || OPEN_PART.test(said(l))) return;
      facts.push(l);
    });
    for (const topic of TOPICS) {
      // A line's own words count without its heading, so a row of hours under
      // "Hours and Christmas" is still about the hours.
      const about = facts.filter((l) => topic.test(topicWords(said(l))) || topic.test(topicWords(`${said(l)} ${l.heading}`)));
      if (about.length === 0) return `\`${NOTE}\` says nothing about ${topic.name}. ${capital(topic.at)}: add a line for ${topic.name} with that file and line, so Nadia can check it herself.`;
      if (about.some((l) => topic.wins.some((s) => s.test.test(`${said(l)} ${l.heading}`)))) continue;
      const other = about.map((l) => ({ l, s: SOURCES.find((s) => s.test.test(`${said(l)} ${l.heading}`)) })).find((x) => x.s);
      if (other?.s) return `Line ${other.l.line} of \`${NOTE}\` rests ${topic.name} on ${other.s.name}, \`${other.s.file}\`: "${quote(said(other.l))}". ${capital(topic.at)}: that is the source that wins, so name it.`;
      const first = /** @type {Line} */ (about[0]);
      return `Line ${first.line} of \`${NOTE}\` gives ${topic.name} but names no source: "${quote(said(first))}". ${capital(topic.at)}: add that file and line, so Nadia can check it herself.`;
    }
    const written = lines.filter((l) => l.kind !== 'blank' && l.kind !== 'rule' && l.kind !== 'heading');
    if (!written.some((l) => CHECKED.test(said(l)) || CHECKED_PART.test(l.heading))) return `\`${NOTE}\` doesn't say how you checked the site. Add how: each page read in the Preview at the phone width, every link followed, and the fresh session's check against this note.`;
    const ramp = written.filter((l) => RAMP.test(said(l)));
    for (const l of ramp) {
      const promise = sentences(said(l)).find((s) => (RAMP.test(s) || /\bit\b/i.test(s)) && !ONCE.test(s) ? claims(PROMISE, s) : null);
      if (promise) return `Line ${l.line} of \`${NOTE}\` says "${quote(promise)}". Line 17 of \`${BRIEF}\` says the supplier can't say when the ramp will come: leave it open, with no date.`;
    }
    // With a part for what is open, the ramp is listed there; without one, a
    // line about the ramp says it is unsettled.
    const openPart = written.filter((l) => OPEN_PART.test(l.heading));
    const listed = openPart.length > 0 ? openPart.some((l) => RAMP.test(said(l))) : ramp.some((l) => UNSETTLED.test(said(l)) || OPEN.test(said(l)));
    if (!listed) return `\`${NOTE}\` doesn't list the ramp as still open. Line 17 of \`${BRIEF}\` says it hasn't come and the supplier can't say when: add it under Still open, with what changes when it arrives.`;
    return true;
  },
};

/** @type {Item[]} */
export const items = [factsRight, menuRight, gettingInRight, noStepFree, noMobiles, linksResolve, noteRight];
