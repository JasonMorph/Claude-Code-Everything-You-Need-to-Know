// @ts-check
// Choose how to split the work (the real-world course, Advanced lesson 1).
// Nadia has five jobs for Friday: raise each slot to 20 orders, audit every
// endpoint for missing validation, add gift boxes in three places, fix a
// typo and schedule the prep report. The check reads the Learner's record of
// how each ran, notes/split.md: each job's pattern and its reason, with the
// audit run by parallel readers, the gift boxes one part after another and
// the prep report on a schedule; the audit's finding for each of the five
// endpoints; and the line on what the split cost. It also judges the work
// itself: the slots' capacity, the order handler refusing a bad quantity,
// the kitchen list counting a box as its pastries, the order page offering
// the box with every allergen, the typo, and the tests, running the
// project's code only in a copy (project-copy.mjs). Which helper ran each
// part can't be seen in the folder, and the app reads no record of the
// session: the Lesson's self-check asks the Learner.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { quote } from './bakery.mjs';
import { runNodeTests, runNodeTestsIn } from './node-tests.mjs';
import { copyForCheck, removeCopy, runProjectCode } from './project-copy.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */

export const title = 'Choose how to split the work';

export const NOTE = 'notes/split.md';

/**
 * One thing the note says, where a job, an endpoint or the cost can be read:
 * a table row, a list item, a paragraph, or a heading with what is under it.
 * `name` is the part that names what it is about (a row's first cell, the
 * words before a colon, a heading), `how` the part that says how it ran,
 * `why` a separate reason (a row's Why cell) or null when the reason is in
 * `how`, and `line` where it starts in the note.
 * @typedef {{ line: number, name: string, how: string, why: string | null, text: string }} Entry
 */

/** A table row's cells, with the outer pipes gone. @param {string} line */
const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim());

const SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const ITEM = /^\s*(?:[-*+]|\d+[.)])\s+/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;

/** Splits text into the words before its first colon or dash and the rest; no colon, all of it is both. @param {string} text */
function named(text) {
  const at = text.search(/:\s|\s[-–—]\s/);
  if (at === -1) return { name: text, how: text };
  return { name: text.slice(0, at), how: text.slice(at + 1).replace(/^[-–—]?\s*/, '') };
}

/**
 * The note as entries, in order. A table's header names its columns (Job,
 * How, Why); a table without one reads them in that order.
 * @param {string} note
 * @returns {Entry[]}
 */
export function entriesOf(note) {
  const lines = note.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, '')).split(/\r?\n/);
  /** @type {Entry[]} */
  const out = [];
  /** @type {{ job: number, how: number, why: number } | null} */
  let columns = null;
  /** @type {Entry | null} */
  let section = null;
  /** @type {Entry | null} */
  let open = null;
  const plain = (/** @type {string} */ s) => s.replace(/`|\*\*|__/g, '').replace(/\\\|/g, '|').trim();
  lines.forEach((raw, i) => {
    const line = i + 1;
    const text = raw.trim();
    if (text === '') {
      open = null;
      columns = null;
      return;
    }
    const heading = HEADING.exec(raw);
    if (heading) {
      open = null;
      columns = null;
      section = { line, name: plain(heading[2] ?? ''), how: '', why: null, text: plain(heading[2] ?? '') };
      out.push(section);
      return;
    }
    if (text.startsWith('|')) {
      open = null;
      if (SEPARATOR.test(text)) return;
      const row = cells(text).map(plain);
      const next = lines[i + 1]?.trim() ?? '';
      if (columns === null && SEPARATOR.test(next)) {
        const find = (/** @type {RegExp} */ re, /** @type {number} */ fallback) => {
          const at = row.findIndex((cell) => re.test(cell));
          return at === -1 ? fallback : at;
        };
        columns = { job: find(/\b(?:job|task|what|work|endpoint)\b/i, 0), how: find(/\b(?:how|ran|run|pattern|way|finding|found)\b/i, 1), why: find(/\b(?:why|reason|because)\b/i, 2) };
        return;
      }
      const cols = columns ?? { job: 0, how: 1, why: 2 };
      const why = row.filter((_, at) => at !== cols.job && at !== cols.how).join(' ').trim();
      out.push({ line, name: row[cols.job] ?? '', how: row[cols.how] ?? '', why: row.length > 2 ? why : null, text: row.join(' ') });
      return;
    }
    columns = null;
    const body = plain(text.replace(ITEM, '').replace(/^>\s?/, ''));
    if (open !== null && !ITEM.test(raw)) {
      const entry = /** @type {Entry} */ (open);
      entry.text = `${entry.text} ${body}`;
      entry.how = `${entry.how} ${body}`;
    } else {
      const { name, how } = named(body);
      open = { line, name, how, why: null, text: body };
      out.push(open);
    }
    if (section !== null) {
      section.how = `${section.how} ${body}`.trim();
      section.text = `${section.text} ${body}`;
    }
  });
  return out;
}

// The five endpoints, as api/index.js routes them, each by the words that
// name it in a note.
export const ENDPOINTS = [
  { name: 'GET /api/days', test: /\bGET\s+\/api\/days\b|(?<![A-Z]\s)\/api\/days\b|\blistDays\b/ },
  { name: 'GET /api/slots', test: /\bGET\s+\/api\/slots\b|(?<![A-Z]\s)\/api\/slots\b|\blistSlots\b/ },
  { name: 'GET /api/orders', test: /\bGET\s+\/api\/orders\b|\/api\/orders\b[^\n.;]{0,12}\bGET\b|\blistOrders\b/ },
  { name: 'POST /api/orders', test: /\bPOST\s+\/api\/orders\b|\/api\/orders\b[^\n.;]{0,12}\bPOST\b|\bcreateOrder\b/ },
  { name: 'GET /api/stock', test: /\bGET\s+\/api\/stock\b|(?<![A-Z]\s)\/api\/stock\b|\bstockReport\b/ },
];
const ANY_ENDPOINT = /\b(?:GET|POST)\s+\/api\/\w+|\/api\/\w+/;

// The ways a job can run, each by the words a note uses for it.
const WAYS = {
  parallel: /\bparallel\b|\bat once\b|\bat the same time\b|\bconcurrent(?:ly)?\b|\bsimultaneous(?:ly)?\b|\bside by side\b|\bfan(?:ned)?[\s-]out\b|\bin the background\b|\bone (?:read-only )?(?:reader|subagent|sub-agent|agent|helper)s? (?:per|for each|each)\b|\b(?:five|5|three|3) (?:parallel |read-only )*(?:readers|subagents|sub-agents|agents|helpers)\b/i,
  helpers: /\b(?:readers|sub[\s-]?agents|agents|helpers)\b/i,
  helper: /\b(?:reader|sub[\s-]?agent|agent|helper)\b/i,
  session: /\b(?:this|one|the main|the same|a single|my own|our) (?:session|conversation)\b|\bin[\s-]session\b|\bdirectly\b|\bby hand\b|\bmyself\b|\bin the files tab\b|\bno (?:sub[\s-]?agents?|helpers?|readers?)\b/i,
  order: /\bone (?:\w+ )?after (?:another|the other)\b|\b(?:first|before)\b.*\b(?:then|after|next)\b|\bin (?:that )?order\b|\bin turn\b|\bin sequence\b|\bsequential(?:ly)?\b|\bone (?:part|step|place|endpoint|job) at a time\b|\bstep by step\b|\bthen\b.*\bthen\b/i,
  workflow: /\b(?:saved |dynamic )?workflows?\b/i,
  schedule: /\bschedul(?:e|ed|es|ing)\b|\bcron\b|\bon a timer\b|\bevery (?:evening|night|day)\b|\bnightly\b|\bloop\b/i,
  worktree: /\bworktrees?\b|\bparallel sessions\b/i,
  team: /\bagent[\s-]+teams?\b|\bteammates?\b/i,
};
// A way the note turns down, such as "not in parallel" or "no workflow": the
// rest of that clause names no way it ran.
const NOT = /\b(?:not|no|never|don't|didn't|doesn't|isn't|wasn't|rather than|instead of|without)\b[^.;,|()]*/gi;

/** The ways `how` names, once the ways it turns down are gone. @param {string} how */
export function waysOf(how) {
  const kept = how.replace(/’/g, "'").replace(/\bno (?:sub[\s-]?agents?|helpers?|readers?)\b/gi, ' in-session ').replace(NOT, ' ');
  return Object.fromEntries(Object.entries(WAYS).map(([way, re]) => [way, re.test(kept)]));
}

// Words that join a way to its reason, and so are no reason of their own.
const FILLER = /\b(?:because|since|as|so|an?|the|it|its|run|ran|runs|with|in|on|by|for|of|to|and|then|this|that|one|each|per|all|five|three|session|sessions|conversation)\b/gi;

/** Whether an entry gives a reason beside its way. @param {Entry} entry @param {RegExp} job */
function hasReason(entry, job) {
  if (entry.why !== null) return /\p{L}{2,}/u.test(entry.why);
  let rest = entry.how.replace(job, ' ');
  for (const re of Object.values(WAYS)) rest = rest.replace(new RegExp(re.source, 'gi'), ' ');
  return (rest.replace(FILLER, ' ').match(/\p{L}{3,}/gu) ?? []).length >= 2;
}

// What the parts of the gift boxes share, as a reason says it.
const DEPENDS = /\bdepend|\bshare|\bshared\b|\bsame (?:box )?rules\b|\bbox rules\b|lib\/menu\.js|\bmust match\b|\bmatch(?:es)? what\b|\bin step\b|\bneeds? what\b|\bwaits? for\b|\buses? (?:what|the)\b/i;

/**
 * Nadia's five jobs: the words that name each, in the order a row is
 * matched (a row that names the gift boxes is theirs, even on the order
 * page), and what each needs, as a hint for each other way.
 * @typedef {{ id: string, label: string, test: RegExp, judge: (ways: Record<string, boolean>, entry: Entry) => string | null }} Job
 */

/** @type {Job[]} */
export const JOBS = [
  {
    id: 'prep',
    label: 'the prep report',
    test: /\bprep(?:aration)?\b/i,
    judge: (w) =>
      w.schedule ? null : 'runs every evening before a pickup day, when nobody is there: that is a scheduled run, such as `run/run.sh run/prompts/prep-report.md` on a timer.',
  },
  {
    id: 'gift',
    label: 'the gift boxes',
    test: /\bgift[\s-]?box/i,
    judge: (w, entry) => {
      if ((w.parallel || w.worktree || w.team || (w.helpers && !w.order)) && !(w.order && !w.parallel))
        return 'can\'t run its three parts at once: all three use the box rules in `lib/menu.js`, and the kitchen list\'s totals must match what the order page sells, so they run one after another.';
      if (w.workflow || w.schedule) return 'is one job in three dependent parts, done once: run it one part after another in this session, or with one subagent that does the parts in order.';
      if (!(w.order || w.session || w.helper)) return null;
      if (!DEPENDS.test(entry.why ?? entry.how)) return 'runs in order, but its reason doesn\'t say why: what do the three parts share, and which one needs another\'s result?';
      return null;
    },
  },
  {
    id: 'typo',
    label: 'the typo',
    test: /\btypo\b|\bchirstmas\b|\bspelling\b|\bmisspel/i,
    judge: (w) => {
      if (w.workflow) return 'is one word: a saved workflow is a script you write and read before it runs, which costs more to set up than the fix. Fix it in this session.';
      if (w.parallel || w.helper || w.helpers || w.worktree || w.team || w.schedule) return 'is one word: splitting it costs more than the fix. Fix it in this session.';
      return null;
    },
  },
  {
    id: 'audit',
    label: 'the audit',
    test: /\baudit|\bvalidation\b|\bevery endpoint\b|\bthe endpoints\b/i,
    judge: (w) => {
      if (w.parallel || (w.helpers && !w.order && !w.session)) return null;
      if (w.worktree) return 'only reads: nothing collides, so worktrees add setup and a merge for nothing. Its five reads run as parallel readers, one per endpoint.';
      if (w.team) return 'has readers that only report back, and none needs another\'s findings: subagents fit, and an agent team costs significantly more.';
      return 'ran in one place, one endpoint after another. Its five reads don\'t depend on each other and change nothing: that is the job for parallel readers, one per endpoint.';
    },
  },
  {
    id: 'capacity',
    label: 'raising each slot to 20',
    test: /\bcapacity\b|\bsecond oven\b|\b20 orders\b|\bslots?\b.*\b20\b|\b20\b.*\bslots?\b|\braise\b/i,
    judge: (w) =>
      w.parallel || w.helper || w.helpers || w.worktree || w.team || w.workflow || w.schedule
        ? 'is one value in `data/slots.json` and the tests that read it: splitting it costs more than the change. Run it in this session.'
        : null,
  },
];

/** Whether an entry names a way at all. @param {Record<string, boolean>} w */
const namesAWay = (w) => Object.values(w).some(Boolean);

/** The note, or the hint for a note the check can't read. @param {Repo} repo */
function readNote(repo) {
  const text = repo.read(NOTE);
  if (text === null) return { error: `There's no \`${NOTE}\`. Write it in your editor: a row for each of Nadia's five jobs with how it ran and why, the audit's finding for each endpoint, and a line on what the split cost.` };
  return { entries: entriesOf(text) };
}

/** The entries that can say how a job ran: none that names an endpoint or the audit's findings. @param {Entry[]} entries */
const jobEntries = (entries) => entries.filter((e) => !ANY_ENDPOINT.test(e.name) && !/\bfound\b|\bfindings?\b/i.test(e.name));

/** The entry that says how `job` ran: the first that names it and a way, else the first that names it. @param {Entry[]} entries @param {Job} job */
function entryFor(entries, job) {
  const named = jobEntries(entries).filter((e) => JOBS.find((j) => j.test.test(e.name)) === job);
  return named.find((e) => namesAWay(waysOf(e.how))) ?? named[0];
}

/** @type {Item} */
export const patterns = {
  text: "each of Nadia's five jobs has its pattern and its reason in `notes/split.md`",
  check(repo) {
    const note = readNote(repo);
    if (note.error !== undefined) return note.error;
    const found = JOBS.map((job) => ({ job, entry: entryFor(note.entries, job) }));
    if (found.every((f) => f.entry === undefined)) return `\`${NOTE}\` doesn't say how any of Nadia's five jobs ran yet. Add a row for each: the job, how it ran, and why.`;
    // In the order Nadia gave them, so a Learner's first gap is the first
    // she named.
    for (const id of ['capacity', 'audit', 'gift', 'typo', 'prep']) {
      const { job, entry: first } = /** @type {{ job: Job, entry: Entry | undefined }} */ (found.find((f) => f.job.id === id));
      // Any entry for the job that names a way, fits it and gives a reason
      // passes it: Claude's own heading for the audit may come first.
      const fits = jobEntries(note.entries)
        .filter((e) => JOBS.find((j) => j.test.test(e.name)) === job)
        .find((e) => namesAWay(waysOf(e.how)) && !job.judge(waysOf(e.how), e) && hasReason(e, job.test));
      if (fits) continue;
      const entry = first;
      if (entry === undefined) return `\`${NOTE}\` has no row for ${job.label}. Add one: how it ran, and why.`;
      const ways = waysOf(entry.how);
      const at = `Line ${entry.line} of \`${NOTE}\``;
      if (!namesAWay(ways)) return `${at} names ${job.label} but not how it ran: "${quote(entry.text)}". Say which way ran it (this session, subagents, parallel readers, a saved workflow or a scheduled run), and why.`;
      const wrong = job.judge(ways, entry);
      if (wrong) return `${at} gives ${job.label} as "${quote(entry.how)}". It ${wrong}`;
      if (!hasReason(entry, job.test)) return `${at} says how ${job.label} ran but not why. Add "because" and your reason.`;
    }
    return true;
  },
};

// What a finding says when the reader found nothing.
const NOTHING = /\bnothing (?:missing|to fix|found)\b|\bno (?:problems?|gaps?|findings?|issues?)\b|\bnone\b|\bfine\b|\bok\b|\ball (?:checked|validated)\b/i;

/** @type {Item} */
export const findings = {
  text: 'the audit has a finding, or "nothing missing", for each of the five endpoints',
  check(repo) {
    const note = readNote(repo);
    if (note.error !== undefined) return note.error;
    for (const endpoint of ENDPOINTS) {
      const byName = note.entries.filter((e) => endpoint.test.test(e.name));
      const entries = byName.length > 0 ? byName : note.entries.filter((e) => endpoint.test.test(e.text));
      if (entries.length === 0) return `\`${NOTE}\` has no finding for \`${endpoint.name}\`. The audit read all five endpoints: write what its reader found, or "nothing missing".`;
      const said = entries.find((e) => {
        const rest = e.text.replace(new RegExp(endpoint.test.source, 'g'), ' ').replace(/\b(?:GET|POST)\b|\/api\/\w+/g, ' ');
        return NOTHING.test(rest) || (rest.match(/\p{L}{3,}/gu) ?? []).length >= 2;
      });
      if (said === undefined) {
        const first = /** @type {Entry} */ (entries[0]);
        return `Line ${first.line} of \`${NOTE}\` names \`${endpoint.name}\` but gives no finding. Write what its reader found, or "nothing missing".`;
      }
    }
    return true;
  },
};

// A line on what the split cost: a cost word, and what spent it.
const COST = /\bcosts?\b|\bcosting\b|\bspen[dt]s?\b|\bspending\b|\btokens?\b|\busage\b|\bbudget\b|\$\d/i;
const SPENDER = /\b(?:readers?|sub[\s-]?agents?|agents?|helpers?|audit|sessions?|runs?|conversation)\b/i;

/** @type {Item} */
export const cost = {
  text: 'the cost line is there',
  check(repo) {
    const note = readNote(repo);
    if (note.error !== undefined) return note.error;
    // A row's cost is in its cells beside the job and the way, as a Cost
    // column gives it; a paragraph or a list item says it in full.
    const said = (/** @type {Entry} */ e) => e.why ?? e.text;
    const line = note.entries.find((e) => COST.test(said(e)) && SPENDER.test(said(e)) && (said(e).match(/\p{L}{3,}/gu) ?? []).length >= 5);
    if (line === undefined) return `\`${NOTE}\` doesn't say what the split cost. Add a line: what the audit's readers spent against one session, and what the prep report's run costs each evening.`;
    return true;
  },
};

/** @type {Item} */
export const capacity = {
  text: 'each slot takes 20 orders in `data/slots.json`',
  check(repo) {
    const text = repo.read('data/slots.json');
    if (text === null) return 'There\'s no `data/slots.json`. Put it back with `git checkout -- data/slots.json`, then raise its capacity.';
    let value;
    try {
      value = JSON.parse(text);
    } catch (error) {
      return `\`data/slots.json\` isn't valid JSON (${/** @type {Error} */ (error).message}). Fix it in your editor, or ask Claude to.`;
    }
    if (value?.capacity === 20) return true;
    return `\`data/slots.json\` gives each slot a capacity of ${JSON.stringify(value?.capacity)}. Nadia's second oven takes 20 orders a slot: set \`capacity\` to 20, with the tests that read it (Your turn step 3).`;
  },
};

const PROBE_LIMIT = 60_000;

// The check's probe of the project's own code, run in a copy: each case gets
// a fresh copy of data/, and it prints what it found as JSON.
const PROBE = `import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = import.meta.dirname;
const load = (path) => import(pathToFileURL(join(ROOT, path)).href);
const menu = JSON.parse(readFileSync(join(ROOT, 'menu.json'), 'utf8'));
const out = {};
const safely = async (name, run) => {
  try {
    out[name] = await run();
  } catch (error) {
    out[name] = { error: String(error?.message ?? error).split('\\n')[0] };
  }
};

await safely('quantity', async () => {
  const { handle } = await load('api/index.js');
  const results = {};
  for (const q of [0, -2, 1.5, 1]) {
    const dataDir = mkdtempSync(join(tmpdir(), 'a2-data-'));
    try {
      cpSync(join(ROOT, 'data'), dataDir, { recursive: true });
      const before = JSON.parse(readFileSync(join(dataDir, 'orders.json'), 'utf8')).length;
      const body = JSON.stringify({ customer: { name: 'Check Order', email: 'check@example.invalid' }, pickup: { day: '2026-12-24', slot: '07:00' }, items: [{ id: 'butter-croissant', quantity: q }] });
      const res = await handle({ method: 'POST', path: '/api/orders', query: {}, body }, { dataDir, now: new Date(2026, 11, 4, 9, 0) });
      const after = JSON.parse(readFileSync(join(dataDir, 'orders.json'), 'utf8')).length;
      results[String(q)] = { status: res.status, saved: after > before };
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  }
  return results;
});

await safely('kitchen', async () => {
  const { kitchenList } = await load('kitchen/list.js');
  const slots = JSON.parse(readFileSync(join(ROOT, 'data/slots.json'), 'utf8'));
  const order = { id: 'JSB-9999', placed: '2026-12-04T09:00', source: 'phone', customer: { name: 'Check Order', email: 'check@example.invalid' }, pickup: { day: '2026-12-24', slot: slots.days['2026-12-24'][0] }, items: [{ id: 'pastry-gift-box', quantity: 1 }], notes: '' };
  const list = kitchenList(menu, [order], '2026-12-24', slots);
  return { totals: Object.fromEntries((list.totals ?? []).map((t) => [t.id, t.quantity])) };
});

await safely('page', async () => {
  const { onlineItems, itemRow } = await load('website/order.js');
  const { allergensOf } = await load('lib/menu.js');
  const box = (menu.items ?? []).find((i) => i.id === 'pastry-gift-box');
  const offered = (onlineItems(menu) ?? []).some((i) => i.id === 'pastry-gift-box');
  return { offered, row: box ? String(itemRow(menu, box)) : '', allergens: allergensOf(menu, 'pastry-gift-box') ?? [] };
});

process.stdout.write(JSON.stringify(out));
`;

/**
 * The probe's findings for the project as it is now, or the reason it
 * couldn't run. Runs the project's code in a copy, never in the lesson folder.
 * @param {Repo} repo
 * @returns {{ error: string } | { found: any }}
 */
function probe(repo) {
  const dir = copyForCheck(repo.dir, { prefix: 'bakery-split-' });
  try {
    writeFileSync(join(dir, 'split-probe.mjs'), PROBE);
    const run = runProjectCode(dir, 'node', ['split-probe.mjs'], { timeout: PROBE_LIMIT, tz: 'UTC' });
    if (run.error || run.status !== 0) {
      const why = String(run.stderr ?? '').split('\n').find((l) => /Error/.test(l)) ?? run.error?.message ?? `exit ${String(run.status)}`;
      return { error: `The check couldn't load the project's code: ${quote(why)}. Run \`npm test\` and fix what it reports first.` };
    }
    return { found: JSON.parse(run.stdout) };
  } catch (error) {
    return { error: `The check couldn't read the project's code: ${/** @type {Error} */ (error).message}.` };
  } finally {
    removeCopy(dir);
  }
}

/** @param {any} part */
const broke = (part) => (part && typeof part === 'object' && 'error' in part ? String(part.error) : null);

/** @type {Item} */
export const quantity = {
  text: '`POST /api/orders` refuses a line whose quantity is 0, negative or not a whole number, and saves one of 1',
  check(repo) {
    const p = probe(repo);
    if ('error' in p) return p.error;
    const q = p.found.quantity;
    const err = broke(q);
    if (err) return `Sending an order to \`POST /api/orders\` stopped with an error: ${quote(err)}.`;
    for (const bad of ['0', '-2', '1.5']) {
      const r = q[bad];
      if (r.saved || r.status < 400 || r.status >= 500) return `\`POST /api/orders\` ${r.saved ? 'saved' : `answered ${String(r.status)} to`} an order for ${bad} butter croissants. The audit's finding: \`createOrder\` never checks a line's quantity. Refuse any quantity that isn't a whole number above 0, with a 400 and a test (Your turn step 3).`;
    }
    const one = q['1'];
    if (one.status !== 201 || !one.saved) return `\`POST /api/orders\` refused an order for one butter croissant (${String(one.status)}): the quantity check stops good orders too. A whole number above 0 must still be saved.`;
    return true;
  },
};

const BOX = { 'butter-croissant': 2, 'pain-au-chocolat': 2, 'morning-bun': 1, 'cardamom-knot': 1 };

/** @type {Item} */
export const kitchen = {
  text: "the kitchen list counts a gift box as its six pastries",
  check(repo) {
    const p = probe(repo);
    if ('error' in p) return p.error;
    const k = p.found.kitchen;
    const err = broke(k);
    if (err) return `\`kitchenList\` in \`kitchen/list.js\` stopped with an error for an order of one gift box: ${quote(err)}.`;
    const short = Object.entries(BOX).find(([id, n]) => (k.totals[id] ?? 0) < n);
    if (!short) return true;
    return `For one gift box, the kitchen list's totals give ${String(k.totals[short[0]] ?? 0)} of \`${short[0]}\`, not ${String(short[1])}: it counts the box as itself, not the pastries the kitchen bakes. Count each item the box \`contains\` in \`menu.json\` (Your turn step 3).`;
  },
};

/** @type {Item} */
export const page = {
  text: 'the order page offers the gift box with every allergen of what it holds, and no free-from claim',
  check(repo) {
    const p = probe(repo);
    if ('error' in p) return p.error;
    const g = p.found.page;
    const err = broke(g);
    if (err) return `The order page's code in \`website/order.js\` stopped with an error: ${quote(err)}. The check calls \`onlineItems\` and \`itemRow\` from it.`;
    if (!g.offered) return '`onlineItems` in `website/order.js` doesn\'t offer the pastry gift box: Nadia wants it ordered online too (Your turn step 3).';
    const missing = g.allergens.filter((/** @type {string} */ a) => !g.row.toLowerCase().includes(String(a).toLowerCase()));
    if (missing.length) return `The gift box's row on the order page leaves out ${missing.map((/** @type {string} */ m) => `"${m}"`).join(', ')}, which what it holds contains. Show \`allergensOf\` for the box, from \`lib/menu.js\`.`;
    if (/nut[\s-]?free|\bfree from\b/i.test(g.row)) return 'The gift box\'s row on the order page says it is free from something: Sam\'s note says nut-free, but the morning bun has almonds. Say what it contains, never what it\'s free from.';
    return true;
  },
};

/** @type {Item} */
export const typo = {
  text: 'the order page\'s heading says "Christmas"',
  check(repo) {
    const html = repo.read('website/order.html');
    if (html === null) return 'There\'s no `website/order.html`. Put it back with `git checkout -- website/order.html`, then fix its heading.';
    if (/Chirstmas/.test(html)) return '`website/order.html` still says "Chirstmas". Fix the one word in this session (Your turn step 3).';
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (!h1 || !/Christmas/.test(h1[1] ?? '')) return 'The order page\'s heading no longer says "Christmas". Fix only the misspelt word, and keep the heading.';
    return true;
  },
};

/** @type {Item} */
export const tests = {
  text: '`npm test` passes, with a test for the quantity check',
  check(repo) {
    const run = runNodeTests(repo.dir, ['test/*.test.js']);
    if (!run.started) return `${run.error} Run \`npm test\` yourself and read what it prints.`;
    const failed = run.tests.find((t) => t.status === 'fail');
    if (failed) return `\`npm test\` fails: "${quote(failed.name)}"${failed.message ? `: ${quote(failed.message.split('\n')[0] ?? '')}` : ''}. Fix the code or the test that's wrong, not the test's reason.`;
    let changed = '';
    try {
      const start = repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).at(-1) ?? 'HEAD';
      changed = `${repo.gitLocal('diff', '--name-only', start, '--', 'test')}\n${repo.gitLocal('ls-files', '--others', '--exclude-standard', '--', 'test')}`;
    } catch {
      return true;
    }
    const files = changed.split('\n').map((l) => l.trim().replace(/^.*?(?=test\/)/, '')).filter((f) => f && f !== 'test/slots.test.js');
    if (!files.length) return 'No test changed but `test/slots.test.js`: the kit asks for a test with a handler change. Ask Claude to add one that sends a bad quantity to `POST /api/orders`.';
    // A test for the quantity check fails without it: run the suite again
    // with `api/orders.js` as the copy started, and one passing test must fail.
    let original;
    try {
      const start = repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).at(-1) ?? 'HEAD';
      original = repo.gitLocal('show', `${start}:./api/orders.js`);
    } catch {
      return true;
    }
    const copy = copyForCheck(repo.dir, { prefix: 'a2-unfixed-' });
    let unfixed;
    try {
      writeFileSync(join(copy, 'api/orders.js'), original);
      unfixed = runNodeTestsIn(copy, ['test/*.test.js']);
    } finally {
      removeCopy(copy);
    }
    if (!unfixed.started) return true;
    const caught = run.tests.some((t) => t.status === 'pass' && unfixed.tests.some((u) => u.name === t.name && u.suites.join('>') === t.suites.join('>') && u.status === 'fail'));
    if (!caught) return 'Every test still passes with `api/orders.js` as it started, so no test checks the quantity check. Ask Claude to add a test that sends a quantity of 0, a negative one and one that isn\'t a whole number to `POST /api/orders`, and expects each refused.';
    return true;
  },
};

/** @type {Item[]} */
export const items = [patterns, findings, cost, capacity, quantity, kitchen, page, typo, tests];
