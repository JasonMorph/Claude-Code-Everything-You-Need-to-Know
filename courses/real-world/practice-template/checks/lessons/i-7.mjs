// @ts-check
// Connect an outside tool when it earns its place (the real-world course,
// Intermediate lesson 5). The check reads .mcp.json, the project's shared
// server list, for the till's server at an exact version, not @latest; the
// shared settings, for the refund tool denied and no rule that allows every
// tool the server may ever offer; the back office, run as the browser runs
// it on Friday's export, at 10:30 on Saturday 14 November and at 16:00 that
// Friday; and the add-menu-item skill, for a step that looks the item up in
// the till before it is added and says what to do when the till is down. A
// kit that keeps the export instead of connecting, and says so in the skill,
// passes the first two. Which tools the session called is the host's to
// record, so the calls themselves are a self-check on the card.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { shellNotFound } from '../command.mjs';
import { copyForCheck, removeCopy, runProjectCode } from './project-copy.mjs';
import { frontmatter } from '../frontmatter.mjs';
import { quote, untouched } from './bakery.mjs';
import { readPage } from './pages.mjs';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Connect an outside tool when it earns its place';

export const MCP = '.mcp.json';
export const SHARED = '.claude/settings.json';
export const LOCAL = '.claude/settings.local.json';
export const SKILL = '.claude/skills/add-menu-item/SKILL.md';
export const STOCK = 'api/stock.js';
export const VIEW = 'back-office/view.js';
export const APP = 'back-office/app.js';
const PACKAGE = 'juniper-till-mcp';
const SERVER = 'till';
const REFUND = 'mcp__till__issue_refund';

/**
 * A JSON file's parsed value, null when there is none, or the hint for a
 * file that isn't JSON.
 * @param {Repo} repo
 * @param {string} path
 * @returns {{ value: any } | { error: string }}
 */
function json(repo, path) {
  const text = repo.read(path);
  if (text === null) return { value: null };
  try {
    return { value: JSON.parse(text) };
  } catch (error) {
    return { error: `\`${path}\` isn't valid JSON (${/** @type {Error} */ (error).message}). Fix it in your editor, or ask Claude to.` };
  }
}

// The package a stdio server runs: the argument that names the till's
// package, wherever it is (`node till/run.mjs juniper-till-mcp@2.3.1`, or
// `npx -y juniper-till-mcp@2.3.1`), else its first argument that isn't an
// option.
/** @param {unknown} args */
const packageArg = (args) => {
  if (!Array.isArray(args)) return undefined;
  const strings = args.filter((a) => typeof a === 'string').map((a) => a.trim());
  return strings.find((a) => a === PACKAGE || a.startsWith(`${PACKAGE}@`)) ?? strings.find((a) => !a.startsWith('-'));
};
/** @param {unknown} spec */
const isTill = (spec) => typeof spec === 'string' && (spec === PACKAGE || spec.startsWith(`${PACKAGE}@`));

/** The servers `.mcp.json` lists, by name; empty when it lists none. @param {any} value @returns {[string, any][]} */
const serversIn = (value) => {
  const servers = value?.mcpServers;
  return servers && typeof servers === 'object' ? Object.entries(servers) : [];
};

/** Whether `.mcp.json` runs the till's package under any name. @param {Repo} repo */
function connected(repo) {
  const read = json(repo, MCP);
  return 'value' in read && serversIn(read.value).some(([name, e]) => name === SERVER || isTill(packageArg(e?.args)));
}

// The skill's numbered steps, each with its continuation lines.
/** @param {string} body */
export function stepsOf(body) {
  /** @type {{ n: number, text: string }[]} */
  const out = [];
  let open = false;
  for (const line of body.replace(/\r\n/g, '\n').split('\n')) {
    const m = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    const last = out.at(-1);
    if (m) out.push({ n: Number(m[1]), text: /** @type {string} */ (m[2]) });
    else if (last && open && line.trim() && !/^\s*#/.test(line)) last.text += ` ${line.trim()}`;
    open = Boolean(m) || (open && line.trim() !== '');
  }
  return out;
}

const TILL = /\btill\b|\bget_stock\b/i;
const MENU = /\bmenu\.json\b/i;
const DOWN = /\b(?:not available|unavailable|isn['’]?t available|is not available|isn['’]?t (?:there|connected|responding|working|running|up)|is not connected|not connected|not responding|is down|goes down|it['’]?s down|down\b|offline|fails?|failed|can['’]?t (?:connect|reach|be reached|use it|get)|cannot (?:connect|reach))/i;
const FROM_SHEET = /\b(?:continue|carry on|go on|keep going|work|use|using|from|with)\b[^.;]*\b(?:recipe[- ]sheet|recipe-sheet\.md|the sheet)\b/i;
const SAY_SO = /\bsay so\b|\bsays? (?:that|it|so)\b|\btell\b|\breport\b|\bmention\b|\bopen item\b|\bnot checked against the till\b|\bnote\b|\bflag\b|\blet (?:the user|me|sam|them|nadia|theo) know\b|\bwarn\b|\bstate (?:that|it)\b|\brecord\b|\bin the (?:summary|hand-?off)\b/i;
const EXPORT = /\b(?:use|using|from|fall back on|falling back on|read|reading|take|taking|rely on|go by)\b[^.;]*\b(?:export|stock\.json)\b/i;
// Whether every clause of `text` that names the export refuses it: a
// negation earlier in the same clause, as in "Do not use Friday's count
// from the export".
/** @param {string} text */
function refusesExport(text) {
  return text.split(/[.;](?=\s|$)/).every((clause) => {
    const m = /\b(?:export|stock\.json)\b/i.exec(clause);
    return !m || /\b(?:never|don['’]?t|do not|not|no|without|rather than|instead of)\b/i.test(clause.slice(0, m.index));
  });
}
// The kit's decision to keep the export and not connect the till.
const KEEP = /\b(?:keep|keeps|kept|stay(?:s)? with|stick(?:s)? with)\b[^.;]*\bexport\b|\b(?:don['’]?t|do not|doesn['’]?t|does not|never)\s+connect\b/i;

/**
 * The skill's numbered steps, or null when there is no skill. Text above
 * the first numbered step, but under no heading of its own after the
 * title, such as a "Before you start" line, counts as step 0.
 * @param {Repo} repo
 */
function skillSteps(repo) {
  const text = repo.read(SKILL);
  if (text === null) return null;
  const body = (frontmatter(text)?.body ?? text).replace(/\r\n/g, '\n');
  const steps = stepsOf(body);
  const first = body.search(/^\s*\d+[.)]\s/m);
  const before = (first < 0 ? '' : body.slice(0, first))
    .split('\n')
    .filter((l) => l.trim() && !/^\s*#/.test(l))
    .map((l) => l.replace(/^\s*[-*]\s+/, '').trim())
    .join(' ');
  return before ? [{ n: 0, text: before }, ...steps] : steps;
}

/** Whether the skill says the kit keeps the till's export and doesn't connect it. @param {Repo} repo */
function keptExport(repo) {
  return (skillSteps(repo) ?? []).some((s) => TILL.test(s.text) && KEEP.test(s.text));
}

/** @type {Item} */
export const pinned = {
  text: '`.mcp.json` runs the till\'s server, `juniper-till-mcp`, at an exact version, not `@latest`',
  check(repo) {
    const read = json(repo, MCP);
    if ('error' in read) return read.error;
    const servers = serversIn(read.value);
    const entry = servers.find(([name]) => name === SERVER)?.[1];
    if (!entry || typeof entry !== 'object') {
      const other = servers.find(([, e]) => isTill(packageArg(e?.args)));
      if (other) return `\`${MCP}\` runs \`${PACKAGE}\` as \`${other[0]}\`, so the settings rules for \`mcp__till__\` tools don't match it. Name the server \`${SERVER}\`.`;
      if (keptExport(repo)) return true;
      if (read.value === null) return "There's no `.mcp.json` yet. A server added without `--scope project` is yours alone and isn't part of the kit: have Claude add the till's server for the whole project. If you keep the export instead, say so in the add-menu-item skill's first step.";
      return `\`${MCP}\` has no \`${SERVER}\` server. Add the till's server for the whole project, named \`${SERVER}\`, as the settings rules name it.`;
    }
    const spec = packageArg(entry.args);
    if (!isTill(spec)) return `The \`${SERVER}\` server doesn't run \`${PACKAGE}\`, the till's connector.`;
    if (spec === `${PACKAGE}@latest`) return `\`${MCP}\` runs \`${PACKAGE}@latest\`: whatever version was published last, which nobody here has read, and it changes under you. Put back the version you read, \`${PACKAGE}@2.3.1\`.`;
    if (!new RegExp(`^${PACKAGE}@\\d+\\.\\d+\\.\\d+$`).test(/** @type {string} */ (spec))) return `The till's server isn't pinned: \`${spec}\`. With no version the launcher runs the newest one in \`till/packages\` each time the server starts, which nobody here has read. Name the exact version you read, \`@2.3.1\`.`;
    return true;
  },
};

/** @param {any} value @param {'allow' | 'ask' | 'deny'} list @returns {string[]} */
const rules = (value, list) => {
  const xs = value?.permissions?.[list];
  return Array.isArray(xs) ? xs.filter((r) => typeof r === 'string').map((r) => r.trim()) : [];
};
// A rule that covers every tool of the till's server: the server's name
// alone, or with a wildcard for its tool.
/** @param {string} rule */
const everyTool = (rule) => rule === 'mcp__till' || rule === 'mcp__till__*';
/** @param {string} rule */
const coversRefund = (rule) => rule === REFUND || everyTool(rule);

/** @type {Item} */
export const refund = {
  text: '`.claude/settings.json` denies `mcp__till__issue_refund`, and no rule allows every till tool',
  check(repo) {
    if (!connected(repo) && keptExport(repo)) return true;
    const read = json(repo, SHARED);
    if ('error' in read) return read.error;
    if (read.value === null) return "There's no `.claude/settings.json`. It's the kit's shared settings: put it back from your practice copy, then deny the refund tool there.";
    const s = read.value;
    const allowAll = rules(s, 'allow').find(everyTool);
    if (allowAll) return `\`${allowAll}\` in \`allow\` lets every tool the till's server offers run without asking, now or later, including the one that refunds a sale. Allow the two reading tools by name.`;
    if (rules(s, 'allow').includes(REFUND)) return `\`${REFUND}\` is in \`allow\`, so Claude could refund a sale without asking. Deny it.`;
    const denyAll = rules(s, 'deny').find(everyTool);
    if (denyAll) return `\`${denyAll}\` in \`deny\` blocks every till tool, so the skill can't look the stock up either. Deny \`${REFUND}\` by name.`;
    if (!rules(s, 'deny').some(coversRefund)) {
      const local = json(repo, LOCAL);
      if ('value' in local && rules(local.value, 'deny').some(coversRefund)) return "The refund rule is in your local settings, `settings.local.json`, which is yours alone: Sam's sessions could still refund a sale. Put it in the shared `.claude/settings.json`.";
      if (rules(s, 'ask').includes(REFUND)) return `\`${REFUND}\` is set to ask, not deny: one wrong yes refunds a sale. Deny it outright.`;
      return `The shared settings don't deny \`${REFUND}\`. Nothing stops Claude refunding a sale through the till: deny it.`;
    }
    // The kit's key rules, in any form that names the project's `.env`.
    const kept = ['Read', 'Edit'].map((tool) => `${tool}(./.env)`).find((r) => {
      const tool = r.slice(0, 4);
      return !rules(s, 'deny').some((d) => new RegExp(`^${tool}\\((?:\\./|/|\\*\\*/|\\./\\*\\*/)?\\.env\\)$`).test(d));
    });
    if (kept) return `The shared settings no longer deny \`${kept}\`. Keep the rules the kit had, and add the till's beside them.`;
    return true;
  },
};

// The export the till wrote at closing on Friday 13 November, as the copy
// started with it: the back office reads it whatever the Learner's copy now
// holds in data/stock.json.
const FRIDAY_EXPORT = {
  counted: '2026-11-13T15:05',
  source: 'till export at closing',
  items: {
    'juniper-sourdough': 4, 'seeded-rye': 2, 'white-farmhouse': 3, 'pumpkin-loaf': 9, 'butter-croissant': 0, 'pain-au-chocolat': 1,
    'morning-bun': 0, 'cardamom-knot': 2, 'praline-twist': 0, 'lemon-drizzle': 5, 'ginger-oat-biscuit': 14,
  },
};
/** @typedef {[number, number, number, number, number]} When */
/** @type {When} */
const SATURDAY = [2026, 10, 14, 10, 30];
/** @type {When} */
const FRIDAY = [2026, 10, 13, 16, 0];
const UNKNOWN = /\bstock unknown\b[\s,;:.–—-]*check the shelf\b/i;
// Friday's count of pumpkin loaves, on the pumpkin loaf's own line.
/** @param {string} line */
const fridayCount = (line) => /pumpkin loaf/i.test(line) && /(?<![\d:.])9(?![\d:.])/.test(line);
const PROBE_LIMIT = 60_000;
// Folders a copy keeps that the back office never reads.

/**
 * The script that runs back-office/app.js with no browser: a document that
 * keeps what the page writes into each element, and a fetch that answers
 * /api/ through api/index.js as server.js does and serves the project's
 * other files, with the clock fixed at `when`. It prints what each element
 * ends up holding, or the error that stopped the page.
 * @param {When} when
 */
const probeScript = (when) => `import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = import.meta.dirname;
const Real = Date;
const NOW = new Real(${when.join(', ')}).getTime();
globalThis.Date = class extends Real {
  constructor(...args) {
    if (args.length) super(...args);
    else super(NOW);
  }
  static now() {
    return NOW;
  }
};

const written = new Map();
function stub(key) {
  const props = new Map();
  return new Proxy(() => stub(key + '()'), {
    get(_, name) {
      if (props.has(name)) return props.get(name);
      if (name === 'then') return undefined;
      if (name === Symbol.toPrimitive) return () => '';
      if (name === Symbol.iterator) return function* () {};
      if (name === 'value' || name === 'innerHTML' || name === 'textContent') return '';
      if (name === 'length') return 0;
      const child = stub(key + '.' + String(name));
      props.set(name, child);
      return child;
    },
    set(_, name, value) {
      props.set(name, value);
      if (name === 'innerHTML') written.set(key, String(value));
      if (name === 'textContent' || name === 'innerText') written.set(key, String(value).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]));
      return true;
    },
    apply() {
      return stub(key + '()');
    },
  });
}
const elements = new Map();
const element = (key) => {
  if (!elements.has(key)) elements.set(key, stub(key));
  return elements.get(key);
};
globalThis.window = globalThis;
globalThis.document = {
  querySelector: (selector) => element(selector),
  getElementById: (id) => element('#' + id),
  querySelectorAll: () => [],
  createElement: (tag) => stub(tag),
  addEventListener() {},
  body: element('body'),
};

async function file(pathname) {
  if (pathname.split('/').some((part) => part.startsWith('.'))) return { status: 404, body: 'Not found' };
  try {
    return { status: 200, body: await readFile(join(ROOT, pathname), 'utf8') };
  } catch {
    return { status: 404, body: 'Not found' };
  }
}
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input), 'http://localhost/back-office/');
  let reply;
  if (url.pathname.startsWith('/api/')) {
    const { handle } = await import(pathToFileURL(join(ROOT, 'api/index.js')).href);
    reply = await handle({ method: init.method ?? 'GET', path: url.pathname, query: Object.fromEntries(url.searchParams), body: init.body ?? '' });
  } else reply = await file(decodeURIComponent(url.pathname));
  const text = typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body);
  return { ok: reply.status < 400, status: reply.status, json: async () => JSON.parse(text), text: async () => text };
};

let error = null;
try {
  await import(pathToFileURL(join(ROOT, 'back-office/app.js')).href);
} catch (e) {
  error = e instanceof Error ? e.message : String(e);
}
console.log(JSON.stringify({ error, written: Object.fromEntries(written) }));
`;

/**
 * What the back office shows at `when`, on Friday's export: each line of
 * text its script wrote into the stock list, `#stock`, or into the whole
 * page when it writes no such list; or why it couldn't run.
 * @param {Repo} repo
 * @param {When} when
 * @returns {{ lines: string[] } | { error: string }}
 */
function backOffice(repo, when) {
  const dir = copyForCheck(repo.dir, { prefix: 'bakery-back-office-' });
  try {
    writeFileSync(join(dir, 'data', 'stock.json'), `${JSON.stringify(FRIDAY_EXPORT, null, 2)}\n`);
    writeFileSync(join(dir, 'back-office-probe.mjs'), probeScript(when));
    // UTC, so the export's local times read the same wherever the Learner is.
    const run = runProjectCode(dir, 'node', ['back-office-probe.mjs'], { timeout: PROBE_LIMIT, tz: 'UTC' });
    if (run.error || run.signal || run.status === null || shellNotFound(run)) return { error: "The check couldn't run the back office's script with `node`. Open the back office in the Preview yourself and read its stock list." };
    const last = (run.stdout ?? '').trim().split('\n').at(-1) ?? '';
    /** @type {{ error: string | null, written: Record<string, string> }} */
    let out;
    try {
      out = JSON.parse(last);
    } catch {
      const first = (run.stderr ?? '').trim().split('\n')[0];
      return { error: `The back office's script stopped before it showed anything${first ? `: ${quote(first)}` : ''}. Open the back office in the Preview and read what it says.` };
    }
    if (out.error) return { error: `The back office stops with an error before it shows the stock: ${quote(out.error)}. Read \`${APP}\` and \`${VIEW}\` where they show the stock.` };
    // Every element the page wrote, the stock list first: the message may
    // sit beside the list.
    const shown = [...('#stock' in out.written ? [out.written['#stock'] ?? ''] : []), ...Object.entries(out.written).filter(([id]) => id !== '#stock').map(([, html]) => html)];
    return { lines: shown.flatMap((html) => readPage(html).blocks.map((b) => b.text)) };
  } finally {
    removeCopy(dir);
  }
}

/** @type {Item} */
export const unknown = {
  text: 'with the till down and only Friday\'s export, the back office shows "Stock unknown, check the shelf" on Saturday morning, and still shows a count taken that day',
  check(repo) {
    const app = repo.read(APP);
    if (app === null) return `There's no \`${APP}\`. It's the back office's page script: put it back from your practice copy.`;
    const saturday = backOffice(repo, SATURDAY);
    if ('error' in saturday) return saturday.error;
    const stale = saturday.lines.find(fridayCount);
    if (stale) {
      const start = [STOCK, VIEW, APP].every((p) => {
        const text = repo.read(p);
        return text !== null && untouched(repo, p, text);
      });
      if (start) return `\`${STOCK}\` and \`back-office/\` haven't changed yet: at 10:30 on Saturday, with the till down, the back office shows "${quote(stale)}", Friday's count, as if it were today's. Have Claude make it show "Stock unknown, check the shelf" when the count isn't from today.`;
      return `At 10:30 on Saturday, with the till down and Friday's export, the back office still shows "${quote(stale)}": Friday's count, which Theo reads and sells from. The pumpkin loaves sold out at 10:00. Show "Stock unknown, check the shelf" instead of a count that isn't from today.`;
    }
    if (!saturday.lines.some((l) => UNKNOWN.test(l))) {
      const shown = saturday.lines.find((l) => /pumpkin loaf/i.test(l));
      return `At 10:30 on Saturday, with Friday's export, the back office never says "Stock unknown, check the shelf"${shown ? `: the pumpkin loaf's line reads "${quote(shown)}"` : ''}. Show those words when the count isn't from today.`;
    }
    const friday = backOffice(repo, FRIDAY);
    if ('error' in friday) return friday.error;
    if (friday.lines.some((l) => UNKNOWN.test(l)) || !friday.lines.some(fridayCount)) return 'At 16:00 on Friday, with that afternoon\'s export, the back office says "Stock unknown, check the shelf" too, so Theo would never see a count. Show the count when it was taken that day.';
    return true;
  },
};

/** @type {Item} */
export const procedure = {
  text: 'the add-menu-item skill looks the item up in the till before it adds it to `menu.json`, and says what to do when the till is down: carry on from the recipe sheet and say so',
  check(repo) {
    const steps = skillSteps(repo);
    if (steps === null) return `There's no \`${SKILL}\`. It's the kit's skill: put it back from your practice copy, then add the till to its first step.`;
    const step = steps.find((s) => TILL.test(s.text));
    if (!step) return "None of the skill's steps names the till, so Sam's sessions never check a new item against it. Add it to the first step.";
    const menu = steps.find((s) => s !== step && MENU.test(s.text) && !TILL.test(s.text));
    if (menu && menu.n < step.n) return `Step ${step.n} looks the item up in the till after step ${menu.n} has added it to \`menu.json\`, so the menu never learns the till's name for it. Look it up in the first step.`;
    const down = DOWN.exec(step.text);
    if (!down) return `Step ${step.n} looks the item up in the till, but doesn't say what to do when the till is down. Add: if it's down, say so and carry on from the recipe sheet.`;
    const after = step.text.slice(down.index);
    if (!keptExport(repo) && EXPORT.test(after) && !refusesExport(after)) return `Step ${step.n} falls back on the till's export when the till is down: "${quote(step.text)}". The export may be yesterday's count. Carry on from the recipe sheet, and say the item wasn't checked against the till.`;
    if (!FROM_SHEET.test(after)) return `Step ${step.n} says what happens when the till is down, but not where the item's facts come from then. Carry on from the recipe sheet.`;
    if (!SAY_SO.test(after)) return `Step ${step.n} carries on from the recipe sheet when the till is down, but doesn't say so. Add: say so, and list "not checked against the till" as an open item.`;
    return true;
  },
};

/** @type {Item[]} */
export const items = [pinned, refund, unknown, procedure];
