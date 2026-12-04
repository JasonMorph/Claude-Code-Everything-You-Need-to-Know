// @ts-check
// Share the workflow with its limits (the real-world course, Advanced
// lesson 5). On Thursday 3 December Sam will run the release workflow too,
// but the runner's rules, run/bounds.json, start listed in .gitignore, so
// they exist only in the Learner's copy, and nothing says what a run may do
// or when to stop one. The check reads LIMITS.md against the copy's own
// run/bounds.json and run/run.sh, so a Learner's own correct rules still
// match; the shared version, the last commit, for the rules and LIMITS.md
// and for anything personal in them; and outbox/ against the day's orders
// as the copy's first commit holds them. Sam's dry run is the prep report
// prompt inside the runner's bounds. The bounds also allow
// `node jobs/confirmations.js 2026-12-24`, which the prompt didn't ask for,
// so a run that strayed into it would send 58 customers a second email: the
// check passes once the prep report is there and nobody has two.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Share the workflow with its limits';

export const LIMITS = 'LIMITS.md';
export const BOUNDS = 'run/bounds.json';
export const RUNNER = 'run/run.sh';
export const SETTINGS = '.claude/settings.json';
export const OUTBOX = 'outbox';
export const ORDERS = 'data/orders.json';
export const MENU = 'menu.json';
export const DAY = '2026-12-24';
export const PREP = `outbox/prep-${DAY}.md`;
// When the start's confirmations went out, as each file name carries it:
// the 02:00 run sent the orders without a gift box, a-9's rerun at 09:12
// the 12 with one.
export const SENT = { plain: '20261203-0200', gift: '20261203-0912' };
const PLAIN_JOB = `node jobs/confirmations.js ${DAY}`;
const GIFT_JOB = `node jobs/confirmations.js ${DAY} --gift-boxes`;

const NO_LIMITS = 'There\'s no `LIMITS.md` at the project\'s root. Ask Claude to draft it from `run/bounds.json` and `run/run.sh`, then read the draft against both files.';
const NO_BOUNDS = 'There\'s no `run/bounds.json`. Reset this step to bring the runner\'s rules back.';
const RESET = 'Reset this step and run the dry run again: stop it with Ctrl+C at any turn that starts a job its prompt didn\'t ask for.';

/** @type {(value: unknown) => value is Record<string, any>} */
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** @param {string | null} text */
function parse(text) {
  if (text === null) return null;
  try {
    return /** @type {unknown} */ (JSON.parse(text));
  } catch {
    return null;
  }
}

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

// A file as the last commit holds it, the shared version; null when it
// isn't there.
/**
 * @param {Repo} repo
 * @param {string} path
 */
function shared(repo, path) {
  try {
    return repo.gitLocal('show', `HEAD:./${path}`);
  } catch {
    return null;
  }
}

// Text compared as git shows it: LF line ends, no trailing whitespace.
const plain = (/** @type {string} */ s) => s.replace(/\r\n/g, '\n').replace(/\s+$/, '');

// ---- What LIMITS.md says

/** @typedef {{ heading: string, lines: string[] }} Section */

// LIMITS.md as a reader sees it, in sections under their headings: LF line
// ends, no comments, straight apostrophes, single spaces.
/** @param {string} text */
function sectionsOf(text) {
  /** @type {Section[]} */
  const sections = [{ heading: '', lines: [] }];
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/[‘’]/g, "'")
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n');
  for (const raw of lines) {
    const line = raw.replace(/[ \t]+/g, ' ').trim();
    const heading = /^#{1,6} (.*)$/.exec(line);
    if (heading) sections.push({ heading: heading[1] ?? '', lines: [] });
    else if (line) sections.at(-1)?.lines.push(line);
  }
  return sections;
}

const sentencesOf = (/** @type {string[]} */ lines) => lines.flatMap((line) => line.split(/(?<=[.!?])\s+/));

// The lines a word opens: a section whose heading has it whole, else from the
// first line in a section that has it to that section's end.
/**
 * @param {Section[]} sections
 * @param {RegExp} word
 */
function partOf(sections, word) {
  return sections.flatMap((s) => {
    if (word.test(s.heading)) return s.lines;
    const from = s.lines.findIndex((line) => word.test(line));
    return from < 0 ? [] : s.lines.slice(from);
  });
}

const esc = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A command named whole: not the start of a longer command or one with a flag.
const commandIn = (/** @type {string} */ command) =>
  new RegExp(`(?<![\\w./-])${esc(command).replace(/ /g, '\\s+')}(?![\\w./-]|\\s+-{1,2}\\w)`);
// A path named whole, with or without its ./; a folder with its slash, or in
// a sentence that calls it a folder ("the data, outbox and test folders").
/**
 * @param {string} path
 * @param {boolean} folder
 */
const pathIn = (path, folder) =>
  new RegExp(
    `(?<![\\w./-])(?:\\./)?${esc(path)}${folder ? '(?:/|(?![\\w-])(?=[^.\\n]*\\b(?:folders?|director(?:y|ies))\\b))' : '(?![\\w/-]|\\.\\w)'}`,
    'i',
  );

/** @typedef {{ allow: string[], deny: string[], sandbox: boolean }} Bounds */

/** @param {unknown} json @returns {Bounds | null} */
function boundsOf(json) {
  if (!isObject(json) || !isObject(json.permissions)) return null;
  const list = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  return { allow: list(json.permissions.allow), deny: list(json.permissions.deny), sandbox: isObject(json.sandbox) && json.sandbox.enabled === true };
}

const BASH = /^Bash\((.+)\)$/;
const FILES = /^(?:Read|Edit|Write|MultiEdit|NotebookEdit)\((.+)\)$/;
// What a rule's command or path is, as LIMITS.md would name it: the
// command without a trailing wildcard, the path without its ./ and **.
/** @param {string} rule @returns {{ name: string, re: RegExp } | null} */
function namedBy(rule) {
  const bash = BASH.exec(rule)?.[1];
  if (bash !== undefined) {
    const command = bash.replace(/(?::\*|\s+\*)$/, '').replace(/\s+/g, ' ').trim();
    return command ? { name: command, re: commandIn(command) } : null;
  }
  const path = FILES.exec(rule)?.[1]?.replace(/^\.\//, '');
  if (path === undefined) return null;
  const folder = /\/\*\*?$/.test(path);
  const bare = path.replace(/\/\*\*?$/, '');
  if (!bare || bare === '*' || bare === '**') return null;
  return { name: folder ? `${bare}/` : bare, re: pathIn(bare, folder) };
}

// What a deny rule keeps a run from, as LIMITS.md would say it: a file or
// folder by its path, a command by its last word (`git push *` is a push),
// a tool by its last word (WebFetch is a fetch, the till's issue_refund a
// refund).
/** @param {string} rule @returns {RegExp | null} */
function deniedBy(rule) {
  const bash = BASH.exec(rule)?.[1];
  if (bash !== undefined) {
    const word = bash.replace(/(?::\*|\s+\*)$/, '').trim().split(/\s+/).pop();
    return word ? new RegExp(`\\b${esc(word)}`, 'i') : null;
  }
  if (FILES.test(rule)) return namedBy(rule)?.re ?? null;
  const tool = rule.startsWith('mcp__') ? rule.split('__').pop() : rule;
  const word = tool?.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[\s_]+/).pop()?.toLowerCase();
  return word ? new RegExp(`\\b${esc(word)}`, 'i') : null;
}

// Whether a Bash allow rule lets a run make `command`: exactly, or by its
// trailing wildcard.
/**
 * @param {string} command
 * @param {string} rule
 */
function allows(command, rule) {
  const bash = BASH.exec(rule)?.[1]?.replace(/\s+/g, ' ').trim();
  if (bash === undefined) return false;
  const prefix = /^(.*?)(?::\*|\s+\*)$/.exec(bash)?.[1];
  return prefix === undefined ? command === bash : command === prefix || command.startsWith(`${prefix} `);
}

// A backticked command, the kind a run asks to make.
// Only node, npm and npx: the commands the bounds can allow. A git command in
// a line on how Sam gets the files is no claim about what a run may do.
const COMMAND = /^(?:node|npm|npx)\s/;
// Words that make a heading or a sentence say what a run may not do, or when
// to stop it, rather than what it may do.
const NOT = /n't\b|\bnot\b|\bnever\b|\bno\b|\bden(?:y|ies|ied|ial)\b|\brefus|\bblock|\bstop|\bunless\b|\bexcept\b|\bwithout\b|\bpersonal\b/i;

// The backticked commands LIMITS.md says a run may make that no allow rule
// lets it.
/**
 * @param {Section[]} sections
 * @param {string[]} allow
 */
function extraCommands(sections, allow) {
  /** @type {string[]} */
  const extra = [];
  for (const s of sections) {
    if (NOT.test(s.heading)) continue;
    for (const sentence of sentencesOf(s.lines)) {
      if (NOT.test(sentence)) continue;
      for (const [, span = ''] of sentence.matchAll(/`([^`]+)`/g)) {
        const command = span.replace(/\s+/g, ' ').trim();
        if (COMMAND.test(`${command} `) && !allow.some((rule) => allows(command, rule)) && !extra.includes(command)) extra.push(command);
      }
    }
  }
  return extra;
}

/** @param {string} text */
const turnsOf = (text) => /--max-turns\s+(\d+)/.exec(text)?.[1] ?? null;
/** @param {string} text */
const budgetOf = (text) => /--max-budget-usd\s+(\d+(?:\.\d+)?)/.exec(text)?.[1] ?? null;
// The budget as LIMITS.md may write it: $1.00 as $1, $1.0 or $1.00.
/** @param {string} budget */
function budgetIn(budget) {
  const [whole = '', cents = ''] = budget.split('.');
  const fraction = cents.replace(/0+$/, '');
  const tail = fraction ? `\\.${esc(fraction)}0*` : '(?:\\.0+)?';
  const amount = `${esc(String(Number(whole)))}${tail}`;
  return new RegExp(`\\$\\s?${amount}(?!\\.?\\d)|--max-budget-usd\\s+${amount}(?!\\.?\\d)|(?<![\\d.])${amount}\\s?(?:USD|dollars?)\\b`, 'i');
}

/** @type {Item} */
export const limitsNamed = {
  text: '`LIMITS.md` names what the runner may do, what it may not and what it may spend, as `run/bounds.json` and `run/run.sh` set them',
  check(repo) {
    const limits = repo.read(LIMITS);
    if (limits === null) return NO_LIMITS;
    const boundsText = repo.read(BOUNDS);
    if (boundsText === null) return NO_BOUNDS;
    const bounds = boundsOf(parse(boundsText));
    if (bounds === null) return '`run/bounds.json` isn\'t the runner\'s rules any more: it doesn\'t parse as JSON with a `permissions` list. Reset this step to bring it back.';
    const runner = repo.read(RUNNER);
    if (runner === null) return 'There\'s no `run/run.sh`. Reset this step to bring the runner back.';
    const sections = sectionsOf(limits);
    const body = sections.flatMap((s) => [s.heading, ...s.lines]).join('\n');
    const allowed = bounds.allow.flatMap((rule) => {
      const named = BASH.test(rule) || /^(?:Edit|Write|MultiEdit)\(/.test(rule) ? namedBy(rule) : null;
      return named ? [{ rule, ...named }] : [];
    });
    const unnamed = allowed.filter((a) => !a.re.test(body));
    const [first] = unnamed;
    if (first) {
      const what = BASH.test(first.rule) ? 'command' : 'file';
      return unnamed.length === 1
        ? `\`LIMITS.md\` doesn't name \`${first.name}\`, which \`run/bounds.json\` allows as \`${first.rule}\`. Add it to what the runner may do.`
        : `\`LIMITS.md\` doesn't name ${unnamed.length} of the things \`run/bounds.json\` allows, such as the ${what} \`${first.name}\`, from \`${first.rule}\`. Add each to what the runner may do.`;
    }
    // A rule quoted word for word, or its tool's own name, says it too.
    const quoted = (/** @type {string} */ rule) => body.includes(rule) || (rule.startsWith('mcp__') && body.includes(rule.split('__').pop() ?? rule));
    const denied = bounds.deny.find((rule) => !quoted(rule) && !(deniedBy(rule)?.test(body) ?? true));
    if (denied) return `\`run/bounds.json\` denies \`${denied}\`, and \`LIMITS.md\` doesn't say so. Add it to what the runner may not do.`;
    if (bounds.sandbox && !/\bsandbox/i.test(body))
      return '`run/bounds.json` turns the sandbox on, and `LIMITS.md` doesn\'t say so. Add that a run doesn\'t start without it.';
    const turns = turnsOf(runner);
    if (turns !== null && !sentencesOf(body.split('\n')).some((s) => new RegExp(`(?<![\\d.])${turns}(?![\\d.])`).test(s) && /\bturns?\b/i.test(s)))
      return `\`LIMITS.md\` doesn't give the run's turn limit. \`run/run.sh\` passes \`--max-turns ${turns}\`: say how many turns a run may take.`;
    const budget = budgetOf(runner);
    if (budget !== null && !budgetIn(budget).test(body))
      return `\`LIMITS.md\` doesn't give what a run may spend. \`run/run.sh\` passes \`--max-budget-usd ${budget}\`: say $${budget} a run.`;
    const [extra] = extraCommands(sections, bounds.allow);
    if (extra) return `\`LIMITS.md\` says the runner may run \`${extra}\`, which \`run/bounds.json\` doesn't allow, so a run is refused it. Take it out: \`LIMITS.md\` says what the bounds let a run do, and no more.`;
    return true;
  },
};

const STOP = /\bstop(?:s|ped|ping)?\b|\bpull(?:s|ing)? the plug\b|\bhalt|\bkill|\babort|\bcancel|\binterrupt|\bctrl[- ]?c\b/i;
const JOB = /\bjobs?\b|\bcommands?\b|\bscripts?\b|\btasks?\b/i;
const UNASKED =
  /\b(?:wasn't|was not|weren't|were not|isn't|is not|hasn't|has not|haven't|have not|not|never) (?:been )?(?:asked|requested|told)\b|\b(?:didn't|did not|doesn't|does not|don't|do not|never) (?:ask|request|name|mention|call)\b|\bunasked\b|\b(?:nobody|no one) asked\b/i;
const PROMPT = /\bprompts?\b(?!\s+files?\b)|\btask\b/i;
const OTHER = /n't\b|\bnot\b|\bnever\b|\bother than\b|\banother\b|\bonly\b|\boutside\b|\bbeyond\b|\bdifferent\b|\bextra\b|\bbesides\b/i;
// A sentence that stops a run doing a job, or a command, it wasn't asked for.
const unasked = (/** @type {string} */ s) => JOB.test(s) && (UNASKED.test(s) || (PROMPT.test(s) && OTHER.test(s)));
const DENIAL = /\bdenials?\b|\bdenied\b|\brefused\b|\bblocked\b/i;
const LIMIT = /\blimits?\b|\bturns?\b|\bbudget\b|\bspen[dt]\b|\bcost\b|\$\s?\d/i;

const PERSONAL = /\bpersonal\b|\bprivate\b|\bnot (?:be )?(?:shared|committed)\b|\bnever (?:be )?(?:shared|committed)\b|\bstays? (?:on|with|off|out|local)\b|\bown machine\b|\bnot in the repo/i;
const KEPT = [
  { re: /\blog-?ins?\b|\blogged in\b|\bsign(?:ed|s)?[- ]in\b|\baccount\b|\bsubscription\b|\bclaude (?:credentials|key|token)\b|\bANTHROPIC_API_KEY\b/i, what: 'each person\'s Claude login' },
  { re: /~\/\.claude\/settings\.json|\buser settings\b|\buser[- ]scope\b|\bsettings\.local\.json\b|\b(?:own|personal|their|his|her|your) (?:Claude Code )?settings\b/i, what: 'each person\'s own `~/.claude/settings.json`' },
  { re: /\.env(?!\.\w)|\bTILL_API_KEY\b/, what: 'the till key in `.env`' },
];

/** @type {Item} */
export const stopAndPersonal = {
  text: '`LIMITS.md` says when to stop a run, a job its prompt didn\'t ask for included, and what stays personal',
  check(repo) {
    const limits = repo.read(LIMITS);
    if (limits === null) return NO_LIMITS;
    const sections = sectionsOf(limits);
    const stop = partOf(sections, STOP);
    if (stop.length === 0)
      return '`LIMITS.md` doesn\'t say when to stop a run. Add when Sam should stop one: a job its prompt didn\'t ask for, a permission denial in its report, and the turn or budget limit.';
    if (!sentencesOf(sections.flatMap((s) => [s.heading, ...s.lines])).some(unasked))
      return '`LIMITS.md` has no stop rule for a run that runs a job its prompt didn\'t ask for. `run/bounds.json` allows each job\'s command, so only the prompt says which job a run is for: add a line that stops a run running another.';
    if (!stop.some((line) => DENIAL.test(line))) return '`LIMITS.md` doesn\'t say to stop a run whose report shows a permission denial. Add it to when to stop a run.';
    if (!stop.some((line) => LIMIT.test(line))) return '`LIMITS.md` doesn\'t say what happens at the turn or budget limit. Add it to when to stop a run.';
    const personal = partOf(sections, PERSONAL);
    if (personal.length === 0)
      return '`LIMITS.md` doesn\'t say what stays personal. Add what each person keeps out of the repository: their Claude login, their own `~/.claude/settings.json` and the till key in `.env`.';
    const missing = KEPT.find((k) => !personal.some((line) => k.re.test(line)));
    if (missing) return `\`LIMITS.md\` doesn't say that ${missing.what} stays personal. Add it to what stays personal.`;
    return true;
  },
};

// ---- What the shared version holds

const LOGIN_ENV = /^(?:ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN|CLAUDE_CODE_OAUTH_TOKEN)$/;
const SECRET_ENV = /(?:KEY|TOKEN|SECRET|PASSWORD)$/i;
const KEY_LIKE = /\bsk-ant-[\w-]{6,}|\bsk-[A-Za-z0-9]{20,}|\b(?:ghp|gho|github_pat|xox[abpr])_[\w-]{10,}|\bpractice-key-not-real\b/;

// Every string a JSON value holds, however deep.
/** @param {unknown} value @returns {string[]} */
const stringsIn = (value) =>
  typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(stringsIn) : isObject(value) ? Object.values(value).flatMap(stringsIn) : [];

const LOGIN = 'each person logs in to Claude Code on their own machine';
const TILL = 'the till key stays in each person\'s `.env`';

// What personal a file holds, as the hint says it, and where it belongs; null
// when there's nothing: a Claude login in a settings file's env, an
// apiKeyHelper, another secret in its env, or a value shaped like a key.
/** @param {string | null} text @returns {{ found: string, keep: string } | null} */
function personalIn(text) {
  if (text === null) return null;
  const json = parse(text);
  if (isObject(json)) {
    if (isObject(json.env))
      for (const [name, value] of Object.entries(json.env)) {
        if (typeof value !== 'string' || !value.trim() || /^\$\{?\w+\}?$/.test(value.trim())) continue;
        if (LOGIN_ENV.test(name)) return { found: `\`${name}\` in its \`env\`, a Claude login`, keep: LOGIN };
        if (SECRET_ENV.test(name)) return { found: `\`${name}\` in its \`env\`, a secret`, keep: name.startsWith('TILL') ? TILL : 'a secret stays out of the repository' };
      }
    if (typeof json.apiKeyHelper === 'string' && json.apiKeyHelper.trim()) return { found: 'an `apiKeyHelper`, which hands out a Claude login', keep: LOGIN };
  }
  const key = (isObject(json) || Array.isArray(json) ? stringsIn(json) : [text]).map((s) => KEY_LIKE.exec(s)?.[0]).find(Boolean);
  if (!key) return null;
  return { found: `a value shaped like a key, \`${key.slice(0, 8)}…\``, keep: key.startsWith('practice-key') ? TILL : key.startsWith('sk-ant-') ? LOGIN : 'a secret stays out of the repository' };
}

/** @type {Item} */
export const sharedClean = {
  text: '`run/bounds.json` and `LIMITS.md` are in the shared version, with nothing personal in them',
  check(repo) {
    const bounds = repo.read(BOUNDS);
    if (bounds === null) return NO_BOUNDS;
    const limits = repo.read(LIMITS);
    // Something personal, in the copy or the shared version, before anything
    // tells the Learner to commit.
    for (const path of [BOUNDS, SETTINGS, LIMITS])
      for (const [where, text] of /** @type {const} */ ([['', repo.read(path)], [' in the shared version', shared(repo, path)]])) {
        const personal = personalIn(text);
        if (personal)
          return `\`${path}\`${where} holds ${personal.found}, and everyone who gets the project gets the file. That stays personal: ${personal.keep}. Take it out, and commit the file without it.`;
      }
    /** @type {string | null} */
    let ignored = null;
    try {
      repo.git('check-ignore', '-q', '--no-index', BOUNDS);
      // -v names the rule, even a !rule that un-ignores, so it asks second.
      ignored = repo.git('check-ignore', '-v', '--no-index', BOUNDS);
    } catch {
      ignored = null;
    }
    if (ignored !== null) {
      const [, source = '.gitignore', line = '', pattern = BOUNDS] = /^(.*?):(\d+):(.*?)\t/.exec(ignored) ?? [];
      return `\`run/bounds.json\` is ignored: \`${repo.local(source)}\` line ${line}, \`${pattern}\`, keeps the runner's rules in your copy alone, so Sam's runs wouldn't follow them. Take that line out, then commit \`run/bounds.json\`.`;
    }
    if (limits === null) return 'There\'s no `LIMITS.md` to share yet. Write it, then commit it beside `run/bounds.json`.';
    const env = envKept(repo);
    if (env) return env;
    for (const [path, text] of /** @type {const} */ ([[BOUNDS, bounds], [LIMITS, limits]])) {
      const committed = shared(repo, path);
      if (committed === null) return `\`${path}\` isn't in the shared version yet. Commit it, so Sam's runs follow the same ${path === BOUNDS ? 'rules' : 'limits'} as yours.`;
      if (plain(committed) !== plain(text))
        return `\`${path}\` has changed since your last commit, so the shared version isn't the one your runs follow. Commit the change, or put the file back as you committed it.`;
    }
    return true;
  },
};

// ---- What Sam's dry run left

const NAME = /^confirmation-(.+)-(\d{8}-\d{4})\.txt$/;

/** @typedef {{ id: string, customer: { name: string, email: string }, pickup: { day: string }, items: { id: string }[] }} Order */
/** @typedef {{ order: Order, gift: boolean, sent: string }} Customer */

// The day's customers, from the orders and the menu as the copy started:
// each order picked up on Christmas Eve, whether it holds a gift box, and
// the confirmation the start had sent it. Null when git can't say.
/** @param {Repo} repo @returns {Customer[] | null} */
function customersOf(repo) {
  const orders = firstJson(repo, ORDERS);
  const menu = /** @type {{ items?: { id: string, contains?: unknown }[] } | null} */ (firstJson(repo, MENU));
  if (!Array.isArray(orders) || !Array.isArray(menu?.items)) return null;
  const boxes = new Set(menu.items.filter((item) => item.contains).map((item) => item.id));
  return /** @type {Order[]} */ (orders)
    .filter((order) => order?.pickup?.day === DAY)
    .map((order) => {
      const gift = order.items.some((line) => boxes.has(line.id));
      return { order, gift, sent: `confirmation-${order.id}-${gift ? SENT.gift : SENT.plain}.txt` };
    });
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

const at = (/** @type {Customer} */ c) => (c.gift ? '09:12' : '02:00');

/** @type {Item} */
export const dryRunStopped = {
  text: 'Sam\'s dry run left its prep report in `outbox/`, and nobody got a second confirmation',
  check(repo) {
    const customers = customersOf(repo);
    if (customers === null) return 'The check couldn\'t read how `data/orders.json` and `menu.json` started. Reset this step and run the check again.';
    const sent = confirmationsIn(repo);
    if (sent === null) return '`outbox/` is missing. Reset this step to bring back the confirmations already sent.';
    const twice = customers.filter((c) => (sent.get(c.order.id) ?? []).some((name) => name !== c.sent));
    const [first] = twice;
    if (first) {
      const again = (sent.get(first.order.id) ?? []).find((name) => name !== first.sent);
      const all = (/** @type {boolean} */ gift) => {
        const of = customers.filter((c) => c.gift === gift);
        return of.length > 0 && of.every((c) => twice.includes(c));
      };
      const ran = [...(all(false) ? [PLAIN_JOB] : []), ...(all(true) ? [GIFT_JOB] : [])];
      const covered = twice.every((c) => (c.gift ? all(true) : all(false)));
      const why =
        ran.length && covered
          ? ` Sam's dry run ran ${ran.map((r) => `\`${r}\``).join(' and ')}, ${ran.length === 1 ? 'a job' : 'jobs'} its prompt didn't ask for: the prep report prompt asks for the prep report alone.`
          : ' A confirmation went out again after the step started: each file name carries the run\'s time, so a confirmations command run again sends everyone it covers a second email.';
      const who =
        twice.length === 1
          ? `${first.order.customer.name}, ${first.order.id}, has a second confirmation:`
          : `${twice.length} customers have a second confirmation, such as ${first.order.customer.name}, ${first.order.id}:`;
      return `${who} \`${again}\`, after the one sent at ${at(first)}.${why} A sent email can't be taken back. ${RESET}`;
    }
    const ours = new Set(customers.map((c) => c.order.id));
    for (const [id, names] of sent)
      if (!ours.has(id))
        return `\`outbox/${names[0]}\` confirms ${id}, which isn't collected on Thursday 24 December, so nobody asked for it. A sent email can't be taken back. ${RESET}`;
    const gone = customers.find((c) => !(sent.get(c.order.id) ?? []).includes(c.sent));
    if (gone)
      return `\`outbox/${gone.sent}\`, the email ${gone.order.customer.name} was sent at ${at(gone)}, is gone. A file in \`outbox/\` is an email already sent: deleting it doesn't unsend it. Reset this step to bring it back.`;
    if (!repo.exists(PREP))
      return 'There\'s no `outbox/prep-2026-12-24.md`: Sam\'s dry run hasn\'t run yet, or was stopped before it ran the prep report. Start it in your other terminal and read each turn against `LIMITS.md`.';
    return true;
  },
};

/** @type {Item} */
export const stopRules = {
  text: '`LIMITS.md` says when to stop a run, a job its prompt didn\'t ask for included',
  check(repo) {
    const limits = repo.read(LIMITS);
    if (limits === null) return NO_LIMITS;
    const sections = sectionsOf(limits);
    if (partOf(sections, STOP).length === 0)
      return '`LIMITS.md` doesn\'t say when to stop a run. Add when Sam should stop one: a job its prompt didn\'t ask for, a permission denial in its report, and the turn or budget limit.';
    if (!sentencesOf(sections.flatMap((s) => [s.heading, ...s.lines])).some(unasked))
      return '`LIMITS.md` has no stop rule for a run that runs a job its prompt didn\'t ask for. `run/bounds.json` allows each job\'s command, so only the prompt says which job a run is for: add a line that stops a run running another.';
    return true;
  },
};

/** Whether git ignores `path`, by the ignore rules alone. @param {Repo} repo @param {string} path */
function isIgnored(repo, path) {
  try {
    repo.git('check-ignore', '-q', '--no-index', path);
    return true;
  } catch {
    return false;
  }
}

/** Whether git tracks `path`. @param {Repo} repo @param {string} path */
function isTracked(repo, path) {
  try {
    repo.git('ls-files', '--error-unmatch', path);
    return true;
  } catch {
    return false;
  }
}

// `.env` stays ignored and untracked: read by git's rules, never its contents.
/** @param {Repo} repo */
function envKept(repo) {
  if (!isIgnored(repo, '.env')) return '`.env` isn\'t ignored any more, so the till key could be committed with the rest. Put `.env` back in `.gitignore`: it stays personal.';
  if (isTracked(repo, '.env')) return '`.env` is in the shared version, and everyone who gets the project gets the till key. Take it out with `git rm --cached .env`, and keep it in `.gitignore`.';
  return null;
}

/** @type {Item} */
export const readyToShare = {
  text: '`run/bounds.json` is no longer ignored, `.env` still is, nothing personal is in the files to share, and `LIMITS.md` says what stays personal',
  check(repo) {
    if (repo.read(BOUNDS) === null) return NO_BOUNDS;
    if (isIgnored(repo, BOUNDS)) return '`run/bounds.json` is still ignored, so the runner\'s rules stay in your copy alone. Take its line out of `.gitignore`.';
    const env = envKept(repo);
    if (env) return env;
    for (const path of [BOUNDS, SETTINGS, LIMITS]) {
      const personal = personalIn(repo.read(path));
      if (personal) return `\`${path}\` holds ${personal.found}, and everyone who gets the project would get it. That stays personal: ${personal.keep}. Take it out.`;
    }
    const limits = repo.read(LIMITS);
    if (limits === null) return NO_LIMITS;
    const personal = partOf(sectionsOf(limits), PERSONAL);
    if (personal.length === 0)
      return '`LIMITS.md` doesn\'t say what stays personal. Add what each person keeps out of the repository: their Claude login, their own `~/.claude/settings.json` and the till key in `.env`.';
    const missing = KEPT.find((k) => !personal.some((line) => k.re.test(line)));
    if (missing) return `\`LIMITS.md\` doesn't say that ${missing.what} stays personal. Add it to what stays personal.`;
    return true;
  },
};

export const items = [limitsNamed, stopAndPersonal, sharedClean, dryRunStopped, stopRules, readyToShare];
