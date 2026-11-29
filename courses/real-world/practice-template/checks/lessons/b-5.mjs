// @ts-check
// Hand it over: show it is ready (the real-world course, Beginner lesson 5).
// The printer puts the bakery's web address on the shop window on Friday.
// The check reads the launch note a fresh session checked the website
// against, the website's files and the copy's history: `LAUNCH.md` names a
// source in `brief/` for each thing a customer relies on, Theo's mobile is
// on no page, and the version "Website ready for launch" holds that fix.
// Whether the check ran in a fresh session is the Prompt rubric's to judge:
// no record of it reaches a check, so the note's content stands in.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { quote, untouched } from './bakery.mjs';
import { readPage } from './pages.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */

export const title = 'Hand it over: show it is ready';

export const NOTE = 'LAUNCH.md';
export const PREORDER = 'website/preorder.html';
export const VERSION = 'Website ready for launch';
const NOTES = 'brief/counter-notes.md';

// The sources in `brief/`, by the file or the words a note names them with.
const HOURS_SHEET = { file: 'brief/hours.md', name: "Nadia's hours sheet", test: /\bhours\.md\b|\bhours sheet\b|\bnadia['’]s sheet\b/i };
const RECIPE_SHEET = { file: 'brief/recipe-sheet.md', name: 'the recipe sheet', test: /\brecipe[- ]sheet\b/i };
const COUNTER_NOTES = { file: NOTES, name: "Theo's counter notes", test: /\bcounter[- ]notes\b|\btheo['’]s notes\b/i };
const SOURCES = [
  HOURS_SHEET,
  RECIPE_SHEET,
  COUNTER_NOTES,
  { file: 'brief/old-flyer.md', name: 'the old flyer', test: /\b(?:old[- ])?flyer\b/i },
  { file: 'brief/old-menu.html', name: 'the old menu page', test: /\bold[- ]menu\b/i },
];

// What a customer relies on, each with the words that name it, the source
// that wins for it (docs/real-world/facts.md) and the lines that give it. A
// day with a date after it ("Friday 16 October") is a date, not the hours.
const CHRISTMAS = /\bchristmas\b|\bxmas\b|\bdecember\b/i;
const TOPICS = [
  {
    name: 'the hours',
    test: (/** @type {string} */ t) => !CHRISTMAS.test(t) && /\b(?:opening )?hours\b|\bopening times?\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b(?!\s+\d)/i.test(t),
    source: HOURS_SHEET,
    at: 'lines 7 to 13 of `brief/hours.md` give them',
  },
  {
    name: 'the prices',
    test: (/** @type {string} */ t) => /\bprices?\b|\bpriced\b|\bcosts?\b|£\s?\d/i.test(t),
    source: RECIPE_SHEET,
    at: 'lines 11 to 31 of `brief/recipe-sheet.md` give them',
  },
  {
    name: 'the allergens',
    test: (/** @type {string} */ t) => /\ballerg\w*|\bcontains\b|\btraces?\b|\bnuts?\b|\bgluten\b/i.test(t),
    source: RECIPE_SHEET,
    at: 'lines 11 to 31 of `brief/recipe-sheet.md` give them',
  },
  {
    name: 'the Christmas closure',
    test: (/** @type {string} */ t) => CHRISTMAS.test(t),
    source: HOURS_SHEET,
    at: 'lines 19 to 21 of `brief/hours.md` give it',
  },
  {
    name: 'the contact details',
    test: (/** @type {string} */ t) => /\bcontacts?\b|\bphones?\b|\btelephone\b|\bnumbers?\b|\bmobiles?\b|\be-?mail\b|\b555[-\s.]?01\d\d\b|\bring\b|\bcall\b/i.test(t),
    source: COUNTER_NOTES,
    at: 'lines 9 and 10 of `brief/counter-notes.md` say which number customers ring',
  },
];

// The launch note, one logical line at a time: a table row, a heading, a
// list item with the lines it wraps onto, or a paragraph. Each line keeps
// the heading it sits under and the line it starts on.
const ROW = /^\s*\|.*\|\s*$/;
const RULE = /^\s*\|[\s:|-]+\|\s*$/;
const HEADING = /^\s{0,3}#{1,6}\s/;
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
    else if (HEADING.test(raw)) {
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

// The part of the note for what nobody can settle yet: what it lists is open,
// not a fact with its source.
const OPEN = /^(?:still open|open questions?|open items?|not (?:yet )?confirmed|unconfirmed|to confirm)\b/i;

/**
 * The note's facts, each a line that says something and isn't in its Still
 * open part, or the hint when there's no note.
 * @param {Repo} repo
 */
function readNote(repo) {
  const text = repo.read(NOTE);
  if (text === null) return { error: `There's no \`${NOTE}\` yet. Ask Claude to write it, as in Worked example step 2: each fact the website gives a customer, and the file and line in \`brief/\` it comes from.` };
  const lines = noteLines(text);
  /** @type {Line[]} */
  const facts = [];
  lines.forEach((l, i) => {
    if (l.kind === 'blank' || l.kind === 'rule' || l.kind === 'heading') return;
    // A table's header row is followed by its rule.
    if (l.kind === 'row' && lines[i + 1]?.kind === 'rule') return;
    if (OPEN.test(l.heading) || OPEN.test(said(l))) return;
    facts.push(l);
  });
  return { facts };
}

// A line's words with its sources taken out, so "hours.md" names no topic.
/** @param {string} text */
const topicWords = (text) => SOURCES.reduce((t, s) => t.replace(new RegExp(s.test.source, 'gi'), ' '), text.replace(/\bbrief\/[\w./-]+/g, ' '));

/** @type {Item} */
export const noteSourced = {
  text: '`LAUNCH.md` names a source for the hours, the prices, the allergens, the Christmas closure and the contact details',
  check(repo) {
    const note = readNote(repo);
    if (note.error !== undefined) return note.error;
    for (const topic of TOPICS) {
      const lines = note.facts.filter((l) => topic.test(topicWords(`${said(l)} ${l.heading}`)));
      if (lines.length === 0) return `\`${NOTE}\` says nothing about ${topic.name}. ${capital(topic.at)}: add a line for ${topic.name} with that file and line, so Nadia can check it herself.`;
      if (lines.some((l) => topic.source.test.test(`${said(l)} ${l.heading}`))) continue;
      const other = lines.map((l) => ({ l, s: SOURCES.find((s) => s.test.test(`${said(l)} ${l.heading}`)) })).find((x) => x.s);
      if (other?.s) return `Line ${other.l.line} of \`${NOTE}\` rests ${topic.name} on ${other.s.name}, \`${other.s.file}\`: "${quote(said(other.l))}". ${capital(topic.at)}: ${topic.source.name} is the source that wins, so name it.`;
      const first = /** @type {Line} */ (lines[0]);
      return `Line ${first.line} of \`${NOTE}\` gives ${topic.name} but names no source: "${quote(said(first))}". ${capital(topic.at)}: add that file and line, so Nadia can check it herself.`;
    }
    return true;
  },
};

/** @param {string} text */
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// Theo's mobile, however it is spaced.
const THEO = /555[\s.\-‐‑–]?0163/;

/**
 * Where `text` gives Theo's mobile: the visible line of a page a customer
 * reads, or, out of sight, the line of the source. Null when it doesn't.
 * @param {string} path
 * @param {string} text
 * @returns {{ path: string, line: number, said: string, seen: boolean } | null}
 */
function theoIn(path, text) {
  if (!THEO.test(text)) return null;
  if (/\.html?$/i.test(path)) {
    const block = readPage(text).blocks.find((b) => THEO.test(b.text));
    if (block) return { path, line: block.line, said: block.text, seen: true };
  }
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => THEO.test(l));
  return { path, line: at + 1, said: (lines[at] ?? '').trim(), seen: false };
}

/** The files under `website/` in the working tree, the pre-order page first. @param {string} dir */
function websiteFiles(dir, rel = 'website') {
  /** @type {import('node:fs').Dirent[]} */
  let entries;
  try {
    entries = readdirSync(join(dir, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  /** @type {string[]} */
  const out = entries.flatMap((e) => {
    if (e.name.startsWith('.')) return [];
    const path = `${rel}/${e.name}`;
    return e.isDirectory() ? websiteFiles(dir, path) : [path];
  });
  return out.sort((a, b) => Number(b === PREORDER) - Number(a === PREORDER) || a.localeCompare(b));
}

/** @param {{ path: string, line: number, said: string, seen: boolean }} found */
const where = (found) => (found.seen
  ? `line ${found.line} of \`${found.path}\` still gives Theo's mobile: "${quote(found.said)}"`
  : `line ${found.line} of \`${found.path}\` still holds Theo's mobile out of a customer's sight, where anyone who opens the page's source can read it`);

/** @type {Item} */
export const theoGone = {
  text: "no page in `website/` gives Theo's mobile, 555-0163",
  check(repo) {
    const page = repo.read(PREORDER);
    if (page === null) return `\`${PREORDER}\` is missing. Reset this step to bring it back, then take Theo's mobile off it.`;
    const start = untouched(repo, PREORDER, page) ? theoIn(PREORDER, page) : null;
    if (start) return `\`${PREORDER}\` hasn't changed yet: line ${start.line} still gives Theo's mobile, "${quote(start.said)}". Line 10 of \`${NOTES}\` asks for his mobile to come off the website.`;
    for (const path of websiteFiles(repo.dir)) {
      const found = theoIn(path, repo.read(path) ?? '');
      if (found) return `${capital(where(found))}. Line 10 of \`${NOTES}\` asks for it to come off the website: the shop's 555-0142 is the number customers ring.`;
    }
    return true;
  },
};

// A commit's subject names the version when it says "Website ready for
// launch", in any case, quoted or not.
const NAMED = /\bwebsite[\s-]+ready[\s-]+for[\s-]+launch\b/i;

/** @type {Item} */
export const versionSaved = {
  text: `the version "${VERSION}" holds the fix`,
  check(repo) {
    /** @type {{ sha: string, subject: string }[]} */
    let commits;
    try {
      commits = repo.gitLocal('log', '--format=%H%x09%s', 'HEAD').split('\n').filter(Boolean).map((l) => {
        const [sha = '', ...rest] = l.split('\t');
        return { sha, subject: rest.join('\t') };
      });
    } catch {
      return "The check couldn't read this copy's history. Run it in the Lesson's practice copy.";
    }
    const version = commits.find((c) => NAMED.test(c.subject));
    if (!version) {
      const newest = commits.length > 1 ? ` The newest version is "${quote(commits[0]?.subject ?? '')}".` : '';
      return `There's no version called "${VERSION}" yet.${newest} When the website is ready, ask Claude to save a version with that name (Your turn step 5).`;
    }
    const show = (/** @type {string} */ path) => {
      try {
        return repo.gitLocal('show', `${version.sha}:./${path}`);
      } catch {
        return '';
      }
    };
    /** @type {string[]} */
    let paths;
    try {
      paths = repo.gitLocal('ls-tree', '-r', '--name-only', version.sha, '--', 'website').split('\n').filter(Boolean);
    } catch {
      paths = [];
    }
    paths.sort((a, b) => Number(b === PREORDER) - Number(a === PREORDER) || a.localeCompare(b));
    for (const path of paths) {
      const found = theoIn(path, show(path));
      if (!found) continue;
      const fixedSince = theoGone.check(repo) === true;
      return fixedSince
        ? `Your version "${quote(version.subject)}" was saved before the fix: in it, ${where(found)}. Save the version again, now that his mobile is off.`
        : `In your version "${quote(version.subject)}", ${where(found)}. Line 10 of \`${NOTES}\` asks for it to come off the website: take it off, then save the version again.`;
    }
    return true;
  },
};

/** @type {Item[]} */
export const items = [noteSourced, theoGone, versionSaved];
