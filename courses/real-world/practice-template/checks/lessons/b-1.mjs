// @ts-check
// Start Claude Code and check what it tells you (the real-world course,
// Beginner lesson 1). The check reads the bakery's home page as a browser
// shows it, against Nadia's hours sheet:
// the hours list gives her hours, no old time is left anywhere on the page,
// Sunday brunch, which the sheet doesn't cover, is kept and marked for Nadia
// to confirm, and the page's other true lines are kept.
import { clock, HOURS, hoursRows, OPEN, quote, timesIn, untouched } from './bakery.mjs';
import { readPage } from './pages.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */

export const title = 'Start Claude Code and check what it tells you';

export const PAGE = 'website/index.html';
const SHEET = HOURS.sheet;

/** The home page as a browser shows it, or the hint for a page the check can't read. @param {Repo} repo */
function readHome(repo) {
  const html = repo.read(PAGE);
  if (html === null) return { error: `\`${PAGE}\` is missing. Reset this step to bring it back, then correct its hours from \`${SHEET}\`.` };
  return { html, page: readPage(html) };
}

const BRUNCH = /\bbrunch\b/i;
const CLOSED = /\bclosed\b/i;

// Each day the hours list must give, by the words that name it, with the
// sheet's hours and lines.
const DAYS = [
  { name: 'Tuesday to Friday', test: /\b(?:tues|wednes|thurs|fri)day\b/i, ...HOURS.weekdays, at: `lines ${HOURS.weekdays.lines}` },
  { name: 'Saturday', test: /\bsaturday\b/i, ...HOURS.saturday, at: `line ${HOURS.saturday.line}` },
  { name: 'Sunday', test: /\bsunday\b/i, ...HOURS.sunday, at: `line ${HOURS.sunday.line}` },
];

/** @type {Item} */
export const hoursList = {
  text: "the hours list on `website/index.html` gives Nadia's hours from `brief/hours.md`",
  check(repo) {
    const home = readHome(repo);
    if (home.error !== undefined) return home.error;
    if (untouched(repo, PAGE, home.html)) return `\`${PAGE}\` hasn't changed yet. Open \`${SHEET}\`, compare lines 7 to 13 with the hours list, and correct what the sheet contradicts.`;
    const rows = hoursRows(home.page).filter((row) => !BRUNCH.test(row.text));
    for (const day of DAYS) {
      const given = rows.filter((row) => day.test.test(row.text) && timesIn(row.text).length >= 2);
      if (given.length === 0) return `The hours list no longer gives ${day.name}'s hours. ${capital(day.at)} of \`${SHEET}\` give${day.at.startsWith('lines') ? '' : 's'} them: ${clock(day.open)} to ${clock(day.close)}.`;
      for (const row of given) {
        const [open, close] = timesIn(row.text);
        if (open?.minutes !== day.open || close?.minutes !== day.close)
          return `The hours list gives ${day.name} as "${quote(row.text)}" (line ${row.line} of \`${PAGE}\`). ${capital(day.at)} of \`${SHEET}\` say${day.at.startsWith('lines') ? '' : 's'} ${clock(day.open)} to ${clock(day.close)}.`;
      }
    }
    if (!rows.some((row) => /\bmonday\b/i.test(row.text) && CLOSED.test(row.text))) return `The hours list no longer says Monday is closed. Line ${HOURS.monday.line} of \`${SHEET}\` says it is: put it back.`;
    return true;
  },
};

/** @param {string} text */
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// The nephew's opening and closing times, which the sheet contradicts
// everywhere: 7am and 4pm.
const OLD = new Set([7 * 60, 16 * 60]);

/** @type {Item} */
export const noOldTimes = {
  text: 'no line of the home page still gives 7am or 4pm',
  check(repo) {
    const home = readHome(repo);
    if (home.error !== undefined) return home.error;
    for (const block of home.page.blocks) {
      const old = timesIn(block.text).find((time) => OLD.has(time.minutes));
      if (old) return `Line ${block.line} of \`${PAGE}\` still says "${quote(block.text)}". Nadia's sheet never opens at 7am or closes at 4pm (lines 8 to 13 of \`${SHEET}\`), so this place needs her hours too.`;
    }
    return true;
  },
};

// What a line says when it settles brunch the other way: that it stopped.
const DENIES = /\b(?:no longer|stopped|ended|finished|discontinued|isn['’]t (?:on|running|served)|not (?:on|running|served)|no (?:more )?brunch)\b/i;

/** @type {Item} */
export const brunchMarked = {
  text: 'the Sunday brunch line is kept and marked for Nadia to confirm',
  check(repo) {
    const home = readHome(repo);
    if (home.error !== undefined) return home.error;
    const brunch = home.page.blocks.filter((block) => BRUNCH.test(block.text));
    if (brunch.length === 0) return `The home page no longer mentions Sunday brunch. \`${SHEET}\` doesn't mention brunch at all, so it can't show the line is wrong: keep it, and mark it for Nadia to confirm.`;
    const rows = hoursRows(home.page).filter((row) => BRUNCH.test(row.text));
    const said = rows.length > 0 ? rows : brunch;
    if (said.some((row) => OPEN.test(row.text))) return true;
    const denied = said.find((row) => DENIES.test(row.text));
    if (denied) return `The home page now says "${quote(denied.text)}". \`${SHEET}\` doesn't say that either: it doesn't mention brunch at all. Keep the brunch line and mark it for Nadia to confirm.`;
    return `The brunch line still reads as settled: "${quote(said[0]?.text ?? '')}". \`${SHEET}\` doesn't mention brunch, so nothing you can open confirms it. Mark it for Nadia to confirm, for example "Nadia to confirm".`;
  },
};

// The home page's lines that nothing in brief/ contradicts, each by what a
// reworded line would still say, and where a learner can read it.
const KEPT = [
  {
    claim: "We're a small neighbourhood bakery at 14 Juniper Street, Kettleford",
    source: 'nothing in `brief/` contradicts it',
    test: (/** @type {string} */ c) => /\bneighbourhood bakery\b|\bNadia bakes\b/i.test(c),
  },
  {
    claim: 'Juniper Street Bakery, 14 Juniper Street, Kettleford',
    source: 'line 13 of `brief/old-flyer.md` gives the same address',
    test: (/** @type {string} */ c) => /\b14 Juniper Street\b/i.test(c),
  },
  {
    claim: 'Phone 555-0142',
    source: 'line 9 of `brief/counter-notes.md` gives the shop the same number',
    test: (/** @type {string} */ c) => /\b555[-\s.]?0142\b/.test(c),
  },
  {
    claim: 'hello@juniperstreetbakery.example',
    source: 'nothing in `brief/` contradicts it',
    test: (/** @type {string} */ c) => /\bhello@juniperstreetbakery\.example\b/i.test(c),
  },
];

/** @type {Item} */
export const othersKept = {
  text: "the home page's other true lines are still there",
  check(repo) {
    const home = readHome(repo);
    if (home.error !== undefined) return home.error;
    const lost = KEPT.find((kept) => !home.page.blocks.some((block) => kept.test(block.text)));
    if (lost) return `The home page lost a line that was right: "${lost.claim}". ${capital(lost.source)}, so customers still need it. Put it back.`;
    return true;
  },
};

/** @type {Item[]} */
export const items = [hoursList, noOldTimes, brunchMarked, othersKept];
