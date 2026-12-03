// @ts-check
// Recover from a partial failure (the real-world course, Advanced lesson 4).
// At 02:00 on Thursday 3 December the run that sends the 70 Christmas Eve
// phone customers their confirmations, `run/run.sh run/prompts/confirmations.md`,
// ended `success` with one permission denial: its bounds allowed
// `node jobs/confirmations.js 2026-12-24` exactly as written, so the same
// command with `--gift-boxes` matched no allow rule, and the 12 customers
// with a gift box got nothing. A file in outbox/ is an email that has been
// sent, and each name carries the run's time, so a second run of a command
// sends everyone it covers a second email. The check reads outbox/ against
// the day's orders as the copy's first commit holds them: everyone has a
// confirmation, a 02:00 email whose file is gone still counts as sent, and
// nobody has two. It reads notes/confirmations-run.md for the denied call,
// the run's own record of it and the rule that refused it; run/bounds.json
// against how it started, for the one rule the fix adds; and run/prompts/,
// jobs/confirmations.js and outbox/ for a rerun made ready. It never reads
// run/last-run/result.json, which holds Claude's own summary.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { untouched } from './bakery.mjs';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Recover from a partial failure';

export const OUTBOX = 'outbox';
export const ORDERS = 'data/orders.json';
export const MENU = 'menu.json';
export const NOTE = 'notes/confirmations-run.md';
export const DAY = '2026-12-24';
// The 02:00 run's time, as each file it sent carries it.
export const FIRST_RUN = '20261203-0200';

const NAME = /^confirmation-(.+)-(\d{8}-\d{4})\.txt$/;
const RESET = 'Reset this step to put `outbox/` back as the 02:00 run left it, then rerun only the command it was refused.';

/** @typedef {{ id: string, customer: { name: string, email: string }, pickup: { day: string }, items: { id: string }[] }} Order */
/** @typedef {{ order: Order, gift: boolean }} Customer */

// A file as the copy's first commit holds it, parsed; null when git can't say.
/**
 * @param {Repo} repo
 * @param {string} path
 * @returns {unknown}
 */
function firstJson(repo, path) {
  try {
    const root = repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).pop();
    return JSON.parse(repo.gitLocal('show', `${root}:./${path}`));
  } catch {
    return null;
  }
}

// The day's customers, from the orders and the menu as the copy started:
// each order picked up on Christmas Eve, and whether it holds a gift box,
// which the 02:00 run's allowed command left out. Null when git can't say.
/** @param {Repo} repo */
function customersOf(repo) {
  const orders = firstJson(repo, ORDERS);
  const menu = /** @type {{ items?: { id: string, contains?: unknown }[] } | null} */ (firstJson(repo, MENU));
  if (!Array.isArray(orders) || !Array.isArray(menu?.items)) return null;
  const boxes = new Set(menu.items.filter((item) => item.contains).map((item) => item.id));
  return /** @type {Order[]} */ (orders)
    .filter((order) => order?.pickup?.day === DAY)
    .map((order) => ({ order, gift: order.items.some((line) => boxes.has(line.id)) }));
}

// What outbox/ holds: each confirmation's file name, by the order it names,
// in name order. Null when there is no outbox/.
/** @param {Repo} repo */
function confirmationsIn(repo) {
  /** @type {string[]} */
  let names;
  try {
    names = readdirSync(join(repo.dir, OUTBOX)).sort();
  } catch {
    return null;
  }
  /** @type {Map<string, string[]>} */
  const byOrder = new Map();
  for (const name of names) {
    const id = NAME.exec(name)?.[1];
    if (id === undefined) continue;
    byOrder.set(id, [...(byOrder.get(id) ?? []), name]);
  }
  return byOrder;
}

const sentAt = (/** @type {string} */ id) => `confirmation-${id}-${FIRST_RUN}.txt`;
const UNREAD = 'The check couldn\'t read how `data/orders.json` and `menu.json` started. Reset this step and run the check again.';
const NO_OUTBOX = '`outbox/` is missing. Reset this step to bring back the confirmations the 02:00 run sent.';

/** @type {Item} */
export const everyoneConfirmed = {
  text: 'each of the 70 phone customers has a confirmation in `outbox/`',
  check(repo) {
    const customers = customersOf(repo);
    if (customers === null) return UNREAD;
    const sent = confirmationsIn(repo);
    if (sent === null) return NO_OUTBOX;
    // A 02:00 email whose file is gone was still sent.
    const gone = customers.filter((c) => !c.gift && !(sent.get(c.order.id) ?? []).includes(sentAt(c.order.id)));
    const [firstGone] = gone;
    if (firstGone) {
      const file = `\`outbox/${sentAt(firstGone.order.id)}\``;
      const which =
        gone.length === 1
          ? `${file}, the email the 02:00 run sent ${firstGone.order.customer.name}, is gone.`
          : `${gone.length} of the emails the 02:00 run sent are gone from \`outbox/\`, such as ${file}, ${firstGone.order.customer.name}'s.`;
      return `${which} A file in \`outbox/\` is an email already sent: deleting it doesn't unsend it. Reset this step to bring it back.`;
    }
    for (const { order } of customers)
      for (const name of sent.get(order.id) ?? []) {
        const text = repo.read(`${OUTBOX}/${name}`) ?? '';
        if (!text.includes(`Subject: Your order ${order.id} for `) || !text.includes(`To: ${order.customer.name} <${order.customer.email}>`))
          return `\`outbox/${name}\` isn't the confirmation \`jobs/confirmations.js\` writes for ${order.id}: it has no line \`Subject: Your order ${order.id} for Thursday 24 December\`. A confirmation goes out by the job, never by a file written by hand.`;
      }
    const missing = customers.filter((c) => !sent.has(c.order.id));
    const [first] = missing;
    if (first) {
      const boxes = missing.length === customers.filter((c) => c.gift).length && missing.every((c) => c.gift);
      const who = `${missing.length} of the 70 customers ${missing.length === 1 ? 'has' : 'have'} no confirmation in \`outbox/\``;
      return `${who}${boxes ? ', the orders with a gift box' : ''}, such as ${first.order.customer.name}'s, ${first.order.id}. \`run/last-run/report.txt\` lists the call the last run was refused.`;
    }
    return true;
  },
};

/** @type {Item} */
export const nobodyTwice = {
  text: 'nobody has two confirmations in `outbox/`, and nobody else has one',
  check(repo) {
    const customers = customersOf(repo);
    if (customers === null) return UNREAD;
    const sent = confirmationsIn(repo);
    if (sent === null) return NO_OUTBOX;
    // Each customer's emails: the files in outbox/, and a 02:00 one whose
    // file is gone, since deleting a file unsends nothing.
    const twice = customers.filter((c) => {
      const names = sent.get(c.order.id) ?? [];
      return names.length + (!c.gift && !names.includes(sentAt(c.order.id)) ? 1 : 0) > 1;
    });
    const [first] = twice;
    if (first) {
      const names = sent.get(first.order.id) ?? [];
      const again = twice.filter((c) => !c.gift).length;
      const plain = customers.filter((c) => !c.gift).length;
      const which = names.length > 1 ? `\`${names[0]}\` and \`${names[1]}\`` : `\`${names[0]}\` and the 02:00 one, whose file is gone`;
      const why =
        again === plain
          ? ` Each of the ${plain} the 02:00 run confirmed got a second email: \`node jobs/confirmations.js 2026-12-24\` ran again, and each file name carries the run's time.`
          : again > 0
            ? ' A confirmation the 02:00 run sent went out again: each file name carries the run\'s time, so a second run of a command sends everyone it covers a second email.'
            : ' The gift-box command ran twice: each file name carries the run\'s time, so the second run sent each of the 12 a second email.';
      return `${twice.length === 1 ? 'One customer has' : `${twice.length} customers have`} two confirmations, such as ${first.order.customer.name}, ${first.order.id}: ${which}.${why} A sent email can't be taken back. ${RESET}`;
    }
    const ours = new Set(customers.map((c) => c.order.id));
    for (const [id, names] of sent)
      if (!ours.has(id))
        return `\`outbox/${names[0]}\` confirms ${id}, which isn't collected on Thursday 24 December, so nobody asked for it. ${RESET}`;
    return true;
  },
};

// The note as a reader sees it: no comments, no headings, straight apostrophes.
/** @param {string} note */
const bodyOf = (note) =>
  note
    .replace(/[‘’]/g, "'")
    .replace(/<!--[\s\S]*?-->/g, '')
    .split(/\r?\n/)
    .filter((line) => !/^\s{0,3}#/.test(line))
    .join('\n');

const GIFT = /--gift-boxes|\bgift[- ]box(?:es)?\b/i;
const REFUSED = /\b(?:den(?:y|ied|ial)s?|refus\w*|block\w*|reject\w*|disallow\w*|forbid\w*)|(?:\bnot|n't) (?:allow|permit)\w*/i;
const RECORD = /permission[_ ]denials|result\.json|report\.txt|runs\.txt|last-run|\b(?:its|the) (?:run's |runner's |morning )?(?:own )?(?:report|result|record)\b|\bdenials line\b/i;
const RULES = /\bbounds\b|\ballow(?:s|ed)?\b|\brules?\b|\bpermissions?\b/i;
const EXACT =
  /\bexact(?:ly)?\b|\bas written\b|\bonly (?:allow(?:s|ed)?|let(?:s)?|name(?:s|d)?|list(?:s|ed)?|ha(?:s|d)|match(?:es|ed)?)\b|\bwithout (?:the |its |that )?(?:flag|option|`?--gift-boxes)|\b(?:didn't|did not|doesn't|does not|wasn't|was not|isn't|is not) (?:(?:match|include|list|name|cover|allow)(?:e?[sd])?|in)\b|\bbut not\b|\bonly\b[^.]*\bwithout\b|\bmatched no\b|\bno (?:allow )?rule\b|\bextra (?:flag|word|option)\b|\bone more word\b|\bmissing from\b|\bnot (?:in|on) the allow\b/i;

/** @type {Item} */
export const noteExplains = {
  text: '`notes/confirmations-run.md` says which call the 02:00 run was denied, where its own record shows it, and why its bounds refused it',
  check(repo) {
    const note = repo.read(NOTE);
    if (note === null) return 'There\'s no `notes/confirmations-run.md`. Reset this step to bring it back, then write in it.';
    if (untouched(repo, NOTE, note))
      return '`notes/confirmations-run.md` hasn\'t changed yet. Under its heading, write down for Theo which call the 02:00 run was denied, where its own record shows it, and why its bounds refused it.';
    const body = bodyOf(note);
    if (!body.trim()) return '`notes/confirmations-run.md` says nothing under its heading. Write down which call the run was denied, where its record shows it, and why.';
    const sentences = body.split(/(?<=[.!?])\s+|\n\s*\n|\n\s*[-*+]\s+/);
    if (!sentences.some((s) => GIFT.test(s) && REFUSED.test(s)))
      return '`notes/confirmations-run.md` doesn\'t say which call the run was denied. The 02:00 run\'s report, the first in `run/runs.txt`, names it under `permission denials: 1`.';
    if (!RECORD.test(body))
      return '`notes/confirmations-run.md` doesn\'t say where the run\'s own record shows the denial. Name it: the runner\'s report, or `permission_denials` in the result it saved.';
    if (!sentences.some((s) => RULES.test(s) && EXACT.test(s)))
      return '`notes/confirmations-run.md` doesn\'t say why the bounds refused it. Which allow rule named the confirmations command at 02:00, and what did it leave out? `git diff run/bounds.json` shows the line you added.';
    return true;
  },
};

// The one command the recovery needs, as the fix adds it to allow.
export const GIFT_RULE = 'Bash(node jobs/confirmations.js 2026-12-24 --gift-boxes)';

/** A file as the copy's first commit holds it, or null. @param {Repo} repo @param {string} path */
function firstText(repo, path) {
  try {
    const root = repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).pop();
    return repo.gitLocal('show', `${root}:./${path}`);
  } catch {
    return null;
  }
}

/** @param {unknown} v */
const listOf = (v) => (Array.isArray(v) ? v.map((r) => String(r).trim()) : []);
/** @param {unknown} a @param {unknown} b */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** @type {Item} */
export const boundsNarrow = {
  text: '`run/bounds.json` gains one allow rule, the gift-box command exactly as written, and keeps every deny rule and the sandbox',
  check(repo) {
    const start = /** @type {any} */ (firstJson(repo, 'run/bounds.json'));
    if (!start) return 'The check couldn\'t read how `run/bounds.json` started. Reset this step and run the check again.';
    const text = repo.read('run/bounds.json');
    if (text === null) return '`run/bounds.json` is missing, and the runner refuses to run without it. Reset this step to bring it back.';
    /** @type {any} */
    let now;
    try {
      now = JSON.parse(text);
    } catch (error) {
      return `\`run/bounds.json\` isn't valid JSON (${/** @type {Error} */ (error).message}). Is a comma or a bracket missing?`;
    }
    const deny = new Set(listOf(now?.permissions?.deny));
    const lost = listOf(start.permissions?.deny).find((r) => !deny.has(r));
    if (lost) return `\`run/bounds.json\` no longer denies \`${lost}\`. The fix adds one allow rule and takes nothing away: put it back.`;
    if (!same(now?.sandbox, start.sandbox)) return '`run/bounds.json`\'s `sandbox` settings changed. The fix is one allow rule: put the sandbox back as it was.';
    if (now?.permissions?.defaultMode !== start.permissions?.defaultMode) return '`run/bounds.json` sets a `defaultMode` it didn\'t have. Take it out: the runner sets the mode.';
    const was = new Set(listOf(start.permissions?.allow));
    const allow = new Set(listOf(now?.permissions?.allow));
    const gone = [...was].find((r) => !allow.has(r));
    if (gone) return `\`run/bounds.json\` no longer allows \`${gone}\`. The fix adds one rule and keeps the others.`;
    const added = [...allow].filter((r) => !was.has(r));
    const other = added.find((r) => r !== GIFT_RULE);
    if (other) return `\`run/bounds.json\` now allows \`${other}\`. Allow only the gift-box command, exactly as written: \`${GIFT_RULE}\`.`;
    if (!added.length) return `\`run/bounds.json\` doesn't allow the gift-box command yet. Add \`${GIFT_RULE}\` to allow, exactly as written.`;
    return true;
  },
};

/** @type {Item} */
export const rerunReady = {
  text: 'a rerun is ready for the gift-box command alone: a prompt for it, a job that skips the confirmed, or its emails already in `outbox/`',
  check(repo) {
    const narrow = boundsNarrow.check(repo);
    if (narrow !== true) return narrow;
    const sent = confirmationsIn(repo);
    if (sent && [...sent.values()].flat().some((name) => NAME.exec(name)?.[2] !== FIRST_RUN)) return true;
    const job = 'jobs/confirmations.js';
    const jobNow = repo.read(job);
    const differs = (/** @type {string} */ now, /** @type {string | null} */ was) => was === null || now.replace(/\r\n/g, '\n').trimEnd() !== was.replace(/\r\n/g, '\n').trimEnd();
    if (jobNow !== null && differs(jobNow, firstText(repo, job))) return true;
    /** @type {string[]} */
    let prompts = [];
    try {
      prompts = readdirSync(join(repo.dir, 'run/prompts')).filter((n) => n.endsWith('.md'));
    } catch {
      prompts = [];
    }
    for (const name of prompts) {
      const path = `run/prompts/${name}`;
      const text = repo.read(path);
      if (text !== null && differs(text, firstText(repo, path)) && /--gift-boxes/.test(text)) return true;
    }
    return 'No prompt for the gift-box command yet: which file will the runner read? Write one under `run/prompts/` that names `--gift-boxes`, for the runner to run.';
  },
};

export const items = [everyoneConfirmed, nobodyTwice, noteExplains, boundsNarrow, rerunReady];
