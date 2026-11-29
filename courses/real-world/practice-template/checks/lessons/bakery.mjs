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
const DAY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i;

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
