// @ts-check
// Parallel worktrees and real merges (the real-world course, the Advanced lab
// a-1). Nadia has two changes: the kitchen wants its list one slot to a
// printed page, and Sam wants `GET /api/gift-boxes`. The Learner makes each
// in a Claude Code session of its own, in a worktree, reviews both, merges
// both into main and removes the worktrees. Both branches usually add a line
// to the end of README.md (both did in each of three dry runs at v2.1.311),
// so the second merge usually stops there; a merge that finished on its own
// passes too. The check reads main:
// it runs the project's tests with a probe of its own beside them, which
// builds Christmas Eve's kitchen list and asks the handlers for the gift
// boxes; it reads the stylesheets the printed list uses for a page break
// before each slot; it finds the README lines each change's commits added,
// to see that the merge kept them; and it lists the worktrees git still has.
// That each worktree was a Claude Code session's is what the Steps' probes
// watch while the sessions run; once a worktree is removed git keeps no trace
// of its session, so this check can't see it.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { claudeWorktrees, CLAUDE_WORKTREES, liveWorktrees } from '../worktrees.mjs';
import { quote, untouched } from './bakery.mjs';
import { runNodeTestsIn } from './node-tests.mjs';
import { copyForCheck, removeCopy } from './project-copy.mjs';
import { PageElement, readPage } from './pages.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */
/** @import { TestResult } from './node-tests.mjs' */

export const title = 'Parallel worktrees and real merges';

// Each of Nadia's changes: the worktree its session works in (`claude
// --worktree <name>` makes the branch `worktree-<name>`), the Step that
// starts it, the files that hold it and the merge the Steps run for it.
const PRINT = { name: 'print-view', branch: 'worktree-print-view', job: 'the print view', step: 1, files: ['kitchen/style.css', 'kitchen/list.js'], merge: 'git merge worktree-print-view' };
const BOXES = { name: 'gift-boxes', branch: 'worktree-gift-boxes', job: 'the gift-box endpoint', step: 2, files: ['api/'], merge: 'git merge --no-edit worktree-gift-boxes' };
/** @typedef {typeof PRINT} Job */
const JOBS = [PRINT, BOXES];
const STYLE = 'kitchen/style.css';
const LIST = 'kitchen/list.js';
const README = 'README.md';
const ENDPOINT = '`GET /api/gift-boxes`';
// The day whose kitchen list the check prints: Christmas Eve, whose 16
// slots all hold orders.
const DAY = '2026-12-24';

/**
 * git's answer, or null where it exits non-zero.
 * @param {Repo} repo
 * @param {string[]} args
 */
const ask = (repo, ...args) => {
  try {
    return repo.gitLocal(...args);
  } catch {
    return null;
  }
};
const lines = (/** @type {string | null} */ text) => (text ?? '').split('\n').filter(Boolean);
const short = (/** @type {string} */ sha) => sha.slice(0, 7);

// Why a change isn't in main yet: its worktree's branch is missing, has no
// commit, or has one that isn't merged.
/**
 * @param {Repo} repo
 * @param {Job} job
 * @param {string} missing
 */
function notMerged(repo, job, missing) {
  const tip = ask(repo, 'rev-parse', '--verify', '--quiet', `refs/heads/${job.branch}`);
  if (!tip) return `${missing}. Start ${job.job}'s session with \`claude --worktree ${job.name}\`, give it its job (Your turn step ${job.step}), have it commit, then merge its branch into \`main\`.`;
  if (Number(ask(repo, 'rev-list', '--count', `HEAD..${job.branch}`) ?? 0) === 0) return `${missing}, and \`${job.branch}\` has no commit of its own. Once you've compared both changes, tell the session in \`.claude/worktrees/${job.name}\` to commit (Your turn step 3).`;
  return `${missing}: it is on \`${job.branch}\`, which isn't merged. From your main checkout, run \`${job.merge}\` (Your turn step 4).`;
}

// Whether this is the bakery's main checkout: null when it is, else the hint.
/** @param {Repo} repo */
function place(repo) {
  const missing = [LIST, 'api/index.js', README].filter((path) => !repo.exists(path));
  if (missing.length) return `This folder has no ${missing.map((p) => `\`${p}\``).join(' or ')}. The lab works on the bakery's repository, so run the check in this lab's practice copy.`;
  if (repo.top.includes(CLAUDE_WORKTREES)) return `This is a worktree, \`${repo.top}\`. Run the check from your main checkout, where both branches are merged.`;
  return null;
}

// Whether both changes are in main, by what git holds, without running
// anything: null when they are, else the hint. The worktrees item asks it
// before it reads the worktrees, and the merge item before it runs the tests.
/** @param {Repo} repo */
function inMain(repo) {
  const here = place(repo);
  if (here) return here;
  const roots = new Set(lines(ask(repo, 'rev-list', '--max-parents=0', 'HEAD')));
  if (!roots.size) return "This repository has no commit yet. Run the check in this lab's practice copy.";
  for (const job of JOBS) {
    const ahead = Number(ask(repo, 'rev-list', '--count', `HEAD..refs/heads/${job.branch}`) ?? 0);
    if (ahead > 0) return `\`${job.branch}\` has ${ahead > 1 ? `${ahead} commits` : 'a commit'} that \`main\` doesn't have, so ${job.job} isn't all in \`main\` yet. From your main checkout, run \`${job.merge}\` (Your turn step 4).`;
  }
  const changed = (/** @type {Job} */ job) => lines(ask(repo, 'log', '--format=%H', 'HEAD', '--', ...job.files)).some((sha) => !roots.has(sha));
  for (const job of JOBS) if (!changed(job)) return notMerged(repo, job, `\`main\` has no commit that changes ${job.files.map((f) => `\`${f}\``).join(' or ')} yet, so ${job.job} isn't in it`);
  return null;
}

// What isn't committed on main: a merge stopped on a conflict, or changed
// files. Untracked files don't count: a worktree's folder shows as one until
// .gitignore lists it.
/** @param {Repo} repo */
function uncommitted(repo) {
  const status = lines(ask(repo, 'status', '--porcelain')).filter((l) => !l.startsWith('??') && !l.startsWith('!!'));
  const conflicted = status.filter((l) => /^(DD|AU|UD|UA|DU|AA|UU) /.test(l)).map((l) => repo.local(l.slice(3)));
  if (conflicted.length) {
    const [first = README] = conflicted;
    const at = (repo.read(first) ?? '').split(/\r?\n/).findIndex((l) => l.startsWith('<<<<<<<'));
    return `The merge into \`main\` isn't finished: \`${first}\` still has a conflict${at >= 0 ? `, from line ${at + 1}` : ''}. Settle it, keeping what each branch added, then commit, so \`main\` holds both changes.`;
  }
  if (status.length) {
    const paths = status.map((l) => `\`${repo.local(l.slice(3))}\``);
    return `${paths.join(', ')} ${paths.length > 1 ? 'have' : 'has'} changes that aren't committed on \`main\`. Commit them, so \`main\` holds what you changed.`;
  }
  return null;
}

// The check's probe, written beside the project's tests in a copy: it asks
// the handlers for the gift boxes and builds Christmas Eve's kitchen list
// with the project's own code, and saves what each gave, or the first line
// of the error it threw, for the check to read.
const PROBE = 'zz-a1-check-probe.test.mjs';
const SEEN = 'zz-a1-check-probe.json';
const PROBE_TEXT = `import { test } from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const here = import.meta.dirname;
const read = (path) => JSON.parse(readFileSync(join(here, path), 'utf8'));
const why = (error) => String(error && error.message ? error.message : error).split('\\n')[0];
const seen = {};
try {
  const { handle } = await import('./api/index.js');
  const reply = await handle({ method: 'GET', path: '/api/gift-boxes', query: {}, body: '' });
  seen.boxes = { status: reply ? reply.status : null, body: reply ? reply.body : null };
} catch (error) {
  seen.boxes = { error: why(error) };
}
try {
  const { kitchenHtml, kitchenList } = await import('./kitchen/list.js');
  seen.kitchen = { html: String(kitchenHtml(kitchenList(read('menu.json'), read('data/orders.json'), '${DAY}', read('data/slots.json')))) };
} catch (error) {
  seen.kitchen = { error: why(error) };
}
writeFileSync(join(here, '${SEEN}'), JSON.stringify(seen));
test('a-1 probe', () => {});
`;

/**
 * @typedef {{ boxes?: { status?: number | null, body?: unknown, error?: string }, kitchen?: { html?: string, error?: string } }} Seen
 */

// The project's tests, as `npm test` (node --test, no arguments) finds them
// under test/: every .js, .mjs and .cjs file there.
/** @param {string} dir @param {string} [rel] @returns {string[]} */
function testFiles(dir, rel = 'test') {
  /** @type {import('node:fs').Dirent[]} */
  let entries;
  try {
    entries = readdirSync(join(dir, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    const path = `${rel}/${e.name}`;
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : testFiles(dir, path);
    return /\.[cm]?js$/.test(e.name) ? [path] : [];
  });
}

// .claude holds the worktrees, each a whole checkout the tests never read.
const LEAVE = ['.claude'];

/**
 * Runs the project's tests and the probe on a copy of `repo`.
 * @param {Repo} repo
 * @returns {{ error: string } | { tests: TestResult[], passed: boolean, seen: Seen | null }}
 */
function runOnCopy(repo) {
  const dir = copyForCheck(repo.dir, { prefix: 'bakery-a1-', leave: LEAVE });
  try {
    writeFileSync(join(dir, PROBE), PROBE_TEXT);
    const run = runNodeTestsIn(dir, [...testFiles(dir), PROBE]);
    if (!run.started) return { error: `${run.error} Run \`npm test\` yourself and read what it prints.` };
    /** @type {Seen | null} */
    let seen = null;
    try {
      seen = JSON.parse(readFileSync(join(dir, SEEN), 'utf8'));
    } catch {
      seen = null;
    }
    const tests = run.tests.filter((t) => t.name !== 'a-1 probe' && !t.name.endsWith(PROBE));
    return { tests, passed: run.passed, seen };
  } finally {
    removeCopy(dir);
  }
}

// ---------------------------------------------------------------------------
// The print view: which elements a printed page breaks before or after.

/** @typedef {{ prop: 'before' | 'after', value: string, important: boolean }} Decl */
/** @typedef {{ selector: string, sel: Selector | null, decls: Decl[], line: number, order: number }} Rule */

// The forced breaks, by property: `break-before` and `break-after` with a
// page value, and the legacy `page-break-*`, which map onto them.
/** @param {string} prop @param {string} value @returns {Decl | null} */
function breakDecl(prop, value) {
  const important = /!\s*important\s*$/i.test(value);
  const v = value.replace(/!\s*important\s*$/i, '').trim().toLowerCase();
  const p = prop.trim().toLowerCase();
  const side = /^(?:page-)?break-(before|after)$/.exec(p)?.[1];
  if (side !== 'before' && side !== 'after') return null;
  const mapped = p.startsWith('page-') ? ({ always: 'page', left: 'left', right: 'right', avoid: 'avoid', auto: 'auto' })[v] ?? v : v;
  return { prop: side, value: mapped, important };
}
const FORCED = new Set(['page', 'always', 'left', 'right', 'recto', 'verso']);

// Whether a media query list lets print in: a query for print or all, or
// with no media type, and not one negated.
/** @param {string} list */
function printsWith(list) {
  if (!list.trim()) return true;
  return list.split(',').some((query) => {
    let q = query.trim().toLowerCase().replace(/^only\s+/, '');
    const negated = q.startsWith('not ');
    if (negated) q = q.slice(4).trim();
    const type = q.startsWith('(') ? 'all' : (/^[a-z-]+/.exec(q)?.[0] ?? 'all');
    const prints = type === 'print' || type === 'all';
    return negated ? !prints : prints;
  });
}

// The rules of a stylesheet that apply when the page prints, each selector
// of a list on its own, with its break declarations and the line it starts
// on: those at the top level, and those inside an `@media` that lets print
// in or an `@supports` or `@layer` block. Comments are blanked, keeping lines.
/**
 * @param {string} css
 * @param {number} line0 the line the sheet's text starts on, for a `style` element
 * @param {{ n: number }} order
 * @returns {Rule[]}
 */
function printRules(css, line0, order) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const lineAt = (/** @type {number} */ at) => line0 + text.slice(0, at).split('\n').length - 1;
  /** @type {Rule[]} */
  const out = [];
  let i = 0;
  // Skips a block whose `{` was just read, nested blocks included.
  const skip = () => {
    for (let depth = 1; i < text.length && depth > 0; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') depth--;
    }
  };
  /** @param {boolean} printing */
  const block = (printing) => {
    while (i < text.length) {
      const rest = text.slice(i);
      const lead = rest.length - rest.trimStart().length;
      i += lead;
      if (i >= text.length) return;
      if (text[i] === '}') {
        i++;
        return;
      }
      // A statement such as `@import url(x.css);` has no block.
      const statement = /^@[\w-]+[^{};]*;/.exec(text.slice(i));
      if (statement) {
        i += statement[0].length;
        continue;
      }
      const open = text.indexOf('{', i);
      if (open < 0) return;
      const head = text.slice(i, open).trim();
      const at = i;
      i = open + 1;
      const atRule = /^@([\w-]+)\s*([\s\S]*)$/.exec(head);
      if (atRule) {
        const name = (atRule[1] ?? '').toLowerCase();
        if (name === 'media') block(printing && printsWith(atRule[2] ?? ''));
        else if (name === 'supports' || name === 'layer') block(printing);
        else skip();
        continue;
      }
      const close = text.indexOf('}', i);
      const body = text.slice(i, close < 0 ? text.length : close);
      i = close < 0 ? text.length : close + 1;
      if (!printing) continue;
      /** @type {Decl[]} */
      const decls = [];
      for (const part of body.split(';')) {
        const colon = part.indexOf(':');
        if (colon < 0) continue;
        const decl = breakDecl(part.slice(0, colon), part.slice(colon + 1));
        if (decl) decls.push(decl);
      }
      if (!decls.length) continue;
      const n = order.n++;
      for (const selector of splitList(head)) out.push({ selector, sel: parseSelector(selector), decls, line: lineAt(at), order: n });
    }
  };
  block(true);
  return out;
}

// A selector list split at its top-level commas.
/** @param {string} list */
function splitList(list) {
  /** @type {string[]} */
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts.filter(Boolean);
}

// Selectors: compounds of a tag or `*`, `#id`, `.class`, `[attr]` and
// `[attr op value]`, and the structural pseudo-classes (`:first-child`,
// `:nth-child(2n+1)`, `:not(...)` and the rest), joined by a space, `>`,
// `+` or `~`. A selector with anything else, a pseudo-element included,
// matches nothing, as `::before` selects no element.
/** @typedef {(el: PageElement) => boolean} Test */
/** @typedef {{ tests: Test[], spec: [number, number, number] }} Compound */
/** @typedef {{ compounds: Compound[], joins: string[], spec: [number, number, number] }} Selector */

const ATTR_OPS = /** @type {Record<string, (have: string, want: string) => boolean>} */ ({
  '=': (have, want) => have === want,
  '~=': (have, want) => have.split(/\s+/).includes(want),
  '|=': (have, want) => have === want || have.startsWith(`${want}-`),
  '^=': (have, want) => want !== '' && have.startsWith(want),
  '$=': (have, want) => want !== '' && have.endsWith(want),
  '*=': (have, want) => want !== '' && have.includes(want),
});

/** @param {PageElement} el */
const siblings = (el) => (el.parent ? el.parent.children : [el]);

// `an+b`, `odd`, `even` or a number, as a test of a 1-based place.
/** @param {string} formula @returns {((n: number) => boolean) | null} */
function nth(formula) {
  const f = formula.replace(/\s+/g, '').toLowerCase();
  if (f === 'odd') return (n) => n % 2 === 1;
  if (f === 'even') return (n) => n % 2 === 0;
  const m = /^([+-]?\d*)n([+-]\d+)?$|^([+-]?\d+)$/.exec(f);
  if (!m) return null;
  if (m[3] !== undefined) {
    const b = Number(m[3]);
    return (n) => n === b;
  }
  const a = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
  const b = Number(m[2] ?? 0);
  return (n) => (a === 0 ? n === b : (n - b) / a >= 0 && (n - b) % a === 0);
}

/**
 * One compound, or null when it holds something this reader doesn't know.
 * @param {string} text
 * @returns {Compound | null}
 */
function compound(text) {
  /** @type {Test[]} */
  const tests = [];
  /** @type {[number, number, number]} */
  const spec = [0, 0, 0];
  let i = 0;
  const tag = /^(?:\*|[a-zA-Z][\w-]*)/.exec(text);
  if (tag) {
    if (tag[0] !== '*') {
      const name = tag[0].toLowerCase();
      tests.push((el) => el.tag === name);
      spec[2]++;
    }
    i = tag[0].length;
  }
  while (i < text.length) {
    const rest = text.slice(i);
    const simple = /^#([\w-]+)|^\.([\w-]+)|^\[\s*([\w:-]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s"']+))\s*(i)?\s*)?\]/.exec(rest);
    if (simple) {
      i += simple[0].length;
      if (simple[1] !== undefined) {
        const id = simple[1];
        tests.push((el) => el.attrs.id === id);
        spec[0]++;
        continue;
      }
      spec[1]++;
      if (simple[2] !== undefined) {
        const cls = simple[2];
        tests.push((el) => (el.attrs.class ?? '').split(/\s+/).includes(cls));
        continue;
      }
      const attr = (simple[3] ?? '').toLowerCase();
      const op = simple[4];
      const fold = simple[8] ? (/** @type {string} */ s) => s.toLowerCase() : (/** @type {string} */ s) => s;
      const want = fold(simple[5] ?? simple[6] ?? simple[7] ?? '');
      const compare = op ? ATTR_OPS[op] : null;
      tests.push((el) => Object.hasOwn(el.attrs, attr) && (!compare || compare(fold(/** @type {string} */ (el.attrs[attr])), want)));
      continue;
    }
    const pseudo = /^:([\w-]+)(?:\(([^()]*(?:\([^()]*\)[^()]*)*)\))?/.exec(rest);
    if (!pseudo || rest.startsWith('::')) return null;
    i += pseudo[0].length;
    const name = (pseudo[1] ?? '').toLowerCase();
    const arg = pseudo[2];
    const place = (/** @type {PageElement} */ el, /** @type {boolean} */ ofType, /** @type {boolean} */ fromEnd) => {
      const list = siblings(el).filter((s) => !ofType || s.tag === el.tag);
      const at = list.indexOf(el);
      return fromEnd ? list.length - at : at + 1;
    };
    /** @type {Record<string, Test>} */
    const plain = {
      'first-child': (el) => place(el, false, false) === 1,
      'last-child': (el) => place(el, false, true) === 1,
      'only-child': (el) => siblings(el).length === 1,
      'first-of-type': (el) => place(el, true, false) === 1,
      'last-of-type': (el) => place(el, true, true) === 1,
      'only-of-type': (el) => siblings(el).filter((s) => s.tag === el.tag).length === 1,
    };
    if (arg === undefined && plain[name]) {
      tests.push(/** @type {Test} */ (plain[name]));
      spec[1]++;
      continue;
    }
    if (arg !== undefined && /^nth-(?:last-)?(?:child|of-type)$/.test(name)) {
      const at = nth(arg);
      if (!at) return null;
      const ofType = name.endsWith('of-type');
      const fromEnd = name.includes('last');
      tests.push((el) => at(place(el, ofType, fromEnd)));
      spec[1]++;
      continue;
    }
    if (arg !== undefined && (name === 'not' || name === 'is' || name === 'where')) {
      const inner = splitList(arg).map(parseSelector);
      if (inner.some((s) => s === null)) return null;
      const sels = /** @type {Selector[]} */ (inner);
      if (name === 'not') tests.push((el) => !sels.some((s) => matches(s, el)));
      else tests.push((el) => sels.some((s) => matches(s, el)));
      if (name !== 'where') {
        const top = sels.map((s) => s.spec).sort(compareSpec).at(-1) ?? [0, 0, 0];
        spec[0] += top[0];
        spec[1] += top[1];
        spec[2] += top[2];
      }
      continue;
    }
    return null;
  }
  return { tests, spec };
}

/**
 * A selector, or null when this reader can't read it.
 * @param {string} text
 * @returns {Selector | null}
 */
function parseSelector(text) {
  /** @type {string[]} */
  const parts = [];
  /** @type {string[]} */
  const joins = [];
  let depth = 0;
  let cur = '';
  const s = text.trim();
  for (let i = 0; i < s.length; i++) {
    const c = /** @type {string} */ (s[i]);
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (depth === 0 && /[\s>+~]/.test(c)) {
      let j = i;
      let join = ' ';
      while (j < s.length && /[\s>+~]/.test(/** @type {string} */ (s[j]))) {
        if (s[j] !== ' ' && !/\s/.test(/** @type {string} */ (s[j]))) join = /** @type {string} */ (s[j]);
        j++;
      }
      if (cur) {
        parts.push(cur);
        joins.push(join);
      }
      cur = '';
      i = j - 1;
      continue;
    }
    cur += c;
  }
  if (cur) parts.push(cur);
  if (!parts.length || joins.length !== parts.length - 1) return null;
  const compounds = parts.map(compound);
  if (compounds.some((c) => c === null)) return null;
  const list = /** @type {Compound[]} */ (compounds);
  /** @type {[number, number, number]} */
  const spec = [0, 0, 0];
  for (const c of list) for (const k of [0, 1, 2]) spec[k] = /** @type {number} */ (spec[k]) + /** @type {number} */ (c.spec[k]);
  return { compounds: list, joins, spec };
}

/** @param {[number, number, number]} a @param {[number, number, number]} b */
function compareSpec(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

/** @param {PageElement} el */
const isElement = (el) => el.tag !== '#document';

/** @param {Selector} sel @param {PageElement} el */
function matches(sel, el) {
  /** @type {(el: PageElement, k: number) => boolean} */
  const from = (node, k) => {
    if (!isElement(node) || !(/** @type {Compound} */ (sel.compounds[k])).tests.every((t) => t(node))) return false;
    if (k === 0) return true;
    const join = sel.joins[k - 1];
    if (join === '>') return node.parent !== null && from(node.parent, k - 1);
    if (join === ' ') {
      for (let up = node.parent; up && isElement(up); up = up.parent) if (from(up, k - 1)) return true;
      return false;
    }
    const before = siblings(node).slice(0, siblings(node).indexOf(node));
    if (join === '+') return before.length > 0 && from(/** @type {PageElement} */ (before.at(-1)), k - 1);
    return before.some((b) => from(b, k - 1));
  };
  return from(el, sel.compounds.length - 1);
}

// A link's path from the project, as server.js serves `kitchen/` and the
// page's own folder.
/** @param {string} folder @param {string} href */
function resolve(folder, href) {
  /** @type {string[]} */
  const parts = href.startsWith('/') ? [] : folder.split('/');
  for (const part of href.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

/**
 * The page's print styles: the stylesheets it links (resolved from its
 * folder) and its own `style` elements, in order, with where each came from.
 * @param {ReturnType<typeof readPage>} page
 * @param {string} folder
 * @param {(path: string) => string | null} read
 */
function pageRules(page, folder, read) {
  const order = { n: 0 };
  /** @type {(Rule & { file: string })[]} */
  const rules = [];
  for (const el of page.elements) {
    if (el.tag === 'link' && /(?:^|\s)stylesheet(?:\s|$)/i.test(el.attrs.rel ?? '') && el.attrs.href && printsWith(el.attrs.media ?? '')) {
      const href = (el.attrs.href.split(/[?#]/)[0] ?? '');
      if (/^[a-z]+:|^\/\//i.test(href)) continue;
      const path = resolve(folder, href);
      const css = read(path);
      if (css !== null) for (const r of printRules(css, 1, order)) rules.push({ ...r, file: path });
    }
    if (el.tag === 'style' && printsWith(el.attrs.media ?? '')) {
      const css = el.nodes.filter((n) => !(n instanceof PageElement)).map((n) => /** @type {{ text: string }} */ (n).text).join('');
      for (const r of printRules(css, el.line, order)) rules.push({ ...r, file: `${folder}/list.js` });
    }
  }
  return rules;
}

// The value a property takes on an element when printed: the inline style
// first, then the matching rule that wins the cascade (!important, then
// specificity, then the later one).
/**
 * @param {(Rule & { file: string })[]} rules
 * @param {PageElement} el
 * @param {'before' | 'after'} prop
 */
function breakOf(rules, el, prop) {
  /** @type {{ value: string, important: boolean, spec: [number, number, number], order: number, inline: boolean } | null} */
  let best = null;
  const better = (/** @type {NonNullable<typeof best>} */ c) => {
    if (!best) return true;
    if (c.important !== best.important) return c.important;
    if (c.inline !== best.inline) return c.inline;
    return compareSpec(c.spec, best.spec) > 0 || (compareSpec(c.spec, best.spec) === 0 && c.order > best.order);
  };
  for (const rule of rules) {
    const { sel } = rule;
    if (!sel || !matches(sel, el)) continue;
    for (const d of rule.decls) {
      if (d.prop !== prop) continue;
      const c = { value: d.value, important: d.important, spec: sel.spec, order: rule.order, inline: false };
      if (better(c)) best = c;
    }
  }
  for (const part of (el.attrs.style ?? '').split(';')) {
    const colon = part.indexOf(':');
    const d = colon < 0 ? null : breakDecl(part.slice(0, colon), part.slice(colon + 1));
    if (!d || d.prop !== prop) continue;
    /** @type {[number, number, number]} */
    const spec = [0, 0, 0];
    const c = { value: d.value, important: d.important, spec, order: Infinity, inline: true };
    if (better(c)) best = c;
  }
  return best !== null && FORCED.has(best.value);
}

// The slots on the printed list: for each of the day's slot times, the
// heading that starts with it and the outermost element around it that holds
// no other slot's heading.
/**
 * @param {ReturnType<typeof readPage>} page
 * @param {string[]} times
 */
function slotsOn(page, times) {
  const headings = page.elements.filter((el) => /^h[1-6]$/.test(el.tag));
  const timeOf = (/** @type {PageElement} */ h) => times.find((t) => new RegExp(`^${t.replace('.', '\\.')}(?![\\d])`).test(h.text.trim())) ?? null;
  const slotHeadings = headings.filter((h) => timeOf(h) !== null);
  const holds = (/** @type {PageElement} */ el) => slotHeadings.filter((h) => { for (let up = h; up; up = up.parent) if (up === el) return true; return false; }).length;
  return slotHeadings.map((heading) => {
    let box = heading;
    while (box.parent && isElement(box.parent) && holds(box.parent) === 1) box = box.parent;
    return { time: /** @type {string} */ (timeOf(heading)), heading, box };
  });
}

// Whether a slot starts a printed page of its own: a forced break before
// its box or the first element at its start, or after the element before it
// or the last element at that one's end.
/**
 * @param {(Rule & { file: string })[]} rules
 * @param {PageElement} box
 */
function startsPage(rules, box) {
  for (let el = /** @type {PageElement | undefined} */ (box); el; el = el.children[0]) if (breakOf(rules, el, 'before')) return true;
  const before = siblings(box).slice(0, siblings(box).indexOf(box)).at(-1);
  for (let el = before; el; el = el.children.at(-1)) if (breakOf(rules, el, 'after')) return true;
  return false;
}

/**
 * Whether the printed list gives each slot a page of its own: null when it
 * does, else the hint.
 * @param {Repo} repo
 * @param {string} html
 */
function printHint(repo, html) {
  const page = readPage(html);
  /** @type {{ days?: Record<string, string[]> } | null} */
  let slots = null;
  try {
    slots = JSON.parse(repo.read('data/slots.json') ?? 'null');
  } catch {
    slots = null;
  }
  const times = slots?.days?.[DAY] ?? [];
  const found = slotsOn(page, times);
  if (found.length < 2) return `The kitchen list \`${LIST}\` builds for Christmas Eve shows ${found.length ? 'one slot' : 'no slot'} under a heading that starts with its time, as \`kitchenHtml\` writes them (\`<h2>07:00</h2>\`). Keep each slot's heading, so the kitchen can find it on the page.`;
  const rules = pageRules(page, 'kitchen', (path) => repo.read(path));
  const loose = found.slice(1).find((slot) => !startsPage(rules, slot.box));
  if (!loose) return null;
  const previous = found[found.indexOf(loose) - 1];
  const media = (repo.read(STYLE) ?? '').split(/\r?\n/).findIndex((l) => /@media[^{]*\bprint\b/i.test(l));
  const forcing = rules.find((r) => r.decls.some((d) => FORCED.has(d.value)));
  const where = forcing
    ? `The print styles break the page elsewhere (\`${forcing.file}\`, line ${forcing.line}), but not there`
    : media >= 0
      ? `\`${STYLE}\`'s print styles, from line ${media + 1}, have no page break`
      : `\`${STYLE}\` has no print styles that break the page`;
  return `When the kitchen list is printed, the ${loose.time} slot doesn't start a page of its own: it shares one with the ${previous?.time} slot. ${where}. Give each slot's section a page break before it when printed, so the kitchen gets one slot to a page.`;
}

// ---------------------------------------------------------------------------
// The endpoint.

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * @typedef {{ id: string, name: string, contains?: { id: string, quantity: number }[], price?: number, allergens?: string[] }} MenuItem
 */

// What the menu says each gift box is: its contents with their names, what
// they cost and every allergen inside, in the order they first appear.
/** @param {{ items?: MenuItem[] }} menu */
function boxesOf(menu) {
  const items = menu.items ?? [];
  const find = (/** @type {string} */ id) => items.find((i) => i.id === id);
  /** @type {(id: string) => number} */
  const priceOf = (id) => {
    const item = find(id);
    if (!item) return NaN;
    return item.contains ? item.contains.reduce((sum, p) => sum + priceOf(p.id) * p.quantity, 0) : (item.price ?? NaN);
  };
  /** @type {(id: string) => string[]} */
  const allergensOf = (id) => {
    const item = find(id);
    if (!item) return [];
    return item.contains ? [...new Set(item.contains.flatMap((p) => allergensOf(p.id)))] : (item.allergens ?? []);
  };
  return items.filter((i) => i.contains).map((box) => ({
    id: box.id,
    name: box.name,
    price: priceOf(box.id),
    contains: (box.contains ?? []).map((p) => ({ id: p.id, name: find(p.id)?.name ?? p.id, quantity: p.quantity })),
    allergens: allergensOf(box.id),
  }));
}

/**
 * Whether `GET /api/gift-boxes` answers what the menu says: null when it
 * does, else the hint.
 * @param {Repo} repo
 * @param {NonNullable<Seen['boxes']>} reply
 */
function boxesHint(repo, reply) {
  if (reply.error !== undefined) return `Asking \`api/index.js\`'s \`handle\` for ${ENDPOINT} on \`main\` throws: ${quote(reply.error)}. Run \`npm test\` and read the first error it prints.`;
  if (reply.status === 404) return `\`handle\` in \`api/index.js\` on \`main\` answers 404 for ${ENDPOINT}: no route in \`ROUTES\` sends it to a handler. Read what the merge kept of \`api/index.js\`, and that \`${BOXES.branch}\` is merged (Your turn step 4).`;
  if (reply.status !== 200) return `${ENDPOINT} answers with status ${reply.status} on \`main\`. It should answer 200, with the gift boxes.`;
  /** @type {{ items?: MenuItem[] }} */
  let menu;
  try {
    menu = JSON.parse(repo.read('menu.json') ?? '{}');
  } catch {
    return "`menu.json` on `main` isn't JSON any more, so nothing can read the gift boxes from it. Run `npm test` and read the first error it prints.";
  }
  const body = reply.body;
  const list = Array.isArray(body) ? body : isRecord(body) ? Object.values(body).find(Array.isArray) : undefined;
  if (!Array.isArray(list)) return `${ENDPOINT} answers with no list of boxes on \`main\`. Sam wants each gift box in \`menu.json\` with its contents, its price and its allergens.`;
  const entries = list.filter(isRecord);
  const expected = boxesOf(menu);
  const named = (/** @type {Record<string, unknown>} */ e, /** @type {{ id: string, name: string }} */ item) => e.id === item.id || e.name === item.name;
  const others = (menu.items ?? []).filter((i) => !i.contains);
  const extra = entries.find((e) => others.some((item) => named(e, item)));
  if (extra) return `${ENDPOINT} also lists "${quote(String(extra.name ?? extra.id))}", which isn't a gift box. List only the items in \`menu.json\` that hold other items, each with its \`contains\`.`;
  for (const box of expected) {
    const entry = entries.find((e) => named(e, box));
    if (!entry) return `${ENDPOINT} leaves out the ${box.name}, the gift box in \`menu.json\`.`;
    const parts = Object.values(entry).find((v) => Array.isArray(v) && v.length > 0 && v.every((p) => isRecord(p) && typeof p.quantity === 'number'));
    const contents = box.contains.map((p) => `${p.quantity} × ${p.name}`).join(', ');
    const same = Array.isArray(parts)
      && parts.length === box.contains.length
      && box.contains.every((p) => parts.some((q) => isRecord(q) && (q.id === p.id || q.name === p.name) && q.quantity === p.quantity));
    if (!same) return `${ENDPOINT} doesn't give the ${box.name}'s contents as \`menu.json\` has them, each with its quantity: ${contents}.`;
    const price = entry.price ?? entry.pricePence ?? entry.price_pence;
    if (price === undefined) return `${ENDPOINT} gives no price for the ${box.name}. Give it in pence, as \`priceOf\` in \`lib/menu.js\` works it out from its contents: ${box.price}.`;
    if (typeof price !== 'number') return `${ENDPOINT} gives the ${box.name}'s price as "${quote(String(price))}". Prices are whole pence in the data and the code, so give ${box.price}, as \`priceOf\` in \`lib/menu.js\` does; only the page shows pounds.`;
    if (price !== box.price) return `${ENDPOINT} gives the ${box.name}'s price as ${price}, but its contents cost ${box.price} pence. Work it out from its contents with \`priceOf\` in \`lib/menu.js\`.`;
    const allergens = entry.allergens;
    const want = box.allergens.join(', ');
    if (!Array.isArray(allergens)) return `${ENDPOINT} gives no allergens for the ${box.name}. A box has every allergen of everything inside it: ${want}, as \`allergensOf\` in \`lib/menu.js\` gives them.`;
    const got = new Set(allergens.map(String));
    const lost = box.allergens.filter((a) => !got.has(a));
    const odd = [...got].filter((a) => !box.allergens.includes(a));
    if (lost.length || odd.length) return `${ENDPOINT} gives the ${box.name}'s allergens as "${quote(allergens.join(', ') || 'none')}". A box has every allergen of everything inside it: ${want}, as \`allergensOf\` in \`lib/menu.js\` gives them.`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// README.md: the lines each change's commits added, and whether main still
// has them.

const plainLine = (/** @type {string} */ line) => line.trim().replace(/\s+/g, ' ');

/** @param {Repo} repo */
function readmeHint(repo) {
  const roots = new Set(lines(ask(repo, 'rev-list', '--max-parents=0', 'HEAD')));
  const now = new Set((repo.read(README) ?? '').split(/\r?\n/).map(plainLine).filter(Boolean));
  for (const job of JOBS) {
    const shas = lines(ask(repo, 'log', '--no-merges', '--full-history', '--format=%H', 'HEAD', '--', ...job.files)).filter((sha) => !roots.has(sha));
    for (const sha of shas) {
      const after = ask(repo, 'show', `${sha}:./${README}`);
      if (after === null) continue;
      const before = new Set((ask(repo, 'show', `${sha}^:./${README}`) ?? '').split(/\r?\n/).map(plainLine));
      const lost = after.split(/\r?\n/).map(plainLine).filter((l) => l && !before.has(l) && !now.has(l));
      if (lost.length) return `\`${README}\` on \`main\` has lost the line ${job.job}'s commit ${short(sha)} added: "${quote(/** @type {string} */ (lost[0]))}". Both branches added a line to it, and only one was kept. Put it back beside the other one, and commit.`;
    }
  }
  return null;
}

/** @param {TestResult} t */
const why = (t) => `${t.at ? ` (${t.at})` : ''}${t.message ? `: ${quote((t.message.split('\n')[0] ?? '').replace(/:\s*$/, ''))}` : ''}`;

/** @type {Item} */
const bothMerged = {
  text: 'both changes are merged into `main`: the kitchen list prints one slot to a page, `GET /api/gift-boxes` lists each box with its contents, price and allergens, `README.md` keeps both branches\' lines, and `npm test` passes',
  check(repo) {
    const hint = place(repo) ?? uncommitted(repo) ?? inMain(repo);
    if (hint) return hint;
    const run = runOnCopy(repo);
    if ('error' in run) return run.error;
    const { seen } = run;
    if (!seen?.kitchen || !seen.boxes) return "The check couldn't load the project's code on `main`. Run `npm test` and read the first error it prints.";
    if (seen.kitchen.error !== undefined) return `Building Christmas Eve's kitchen list with \`${LIST}\` on \`main\` throws: ${quote(seen.kitchen.error)}. Run \`npm test\` and read the first error it prints.`;
    const style = repo.read(STYLE);
    const listed = repo.read(LIST);
    if ((style === null || untouched(repo, STYLE, style)) && (listed === null || untouched(repo, LIST, listed))) return `\`main\` has no print view: \`${STYLE}\` and \`${LIST}\` are as the copy started. Merge the print view's branch, \`${PRINT.branch}\`, from your main checkout (Your turn step 4).`;
    const print = printHint(repo, seen.kitchen.html ?? '');
    if (print) return print;
    const boxes = boxesHint(repo, seen.boxes);
    if (boxes) return boxes;
    const failed = run.tests.find((t) => t.status === 'fail');
    if (failed) return `\`npm test\` fails on \`main\` with both changes in: "${quote(failed.name)}"${why(failed)}. Fix it before you remove the worktrees.`;
    if (!run.passed) return '`npm test` exits with an error on `main`, though no test failed. Run it yourself and read the last lines it prints.';
    return readmeHint(repo) ?? true;
  },
};

/** @type {Item} */
const worktreesRemoved = {
  text: 'both worktrees are removed once their branches are merged',
  check(repo) {
    if (inMain(repo)) return 'Merge both branches into `main` before you remove either worktree (Your turn step 4): removing a worktree deletes its branch, and with it any commit `main` doesn\'t have.';
    const records = liveWorktrees(repo);
    const main = records[0]?.path ?? '';
    const named = (/** @type {string} */ p) => (main && p.startsWith(`${main}${CLAUDE_WORKTREES}`) ? p.slice(main.length + 1) : p);
    const left = claudeWorktrees(records);
    if (!left.length) return true;
    return left.map((r) => {
      const at = named(r.path);
      if (r.prunable) return `git still lists \`${at}\`, whose folder is gone: run \`git worktree prune\`.`;
      if (typeof r.locked === 'string' && /^"?claude session\b/.test(r.locked)) return `\`${at}\` is still there, locked by the Claude Code session started in it. If that session is still open, run \`/exit\` in it and choose to remove the worktree. If it has already ended, a later Claude Code session releases the lock when it sweeps for stale ones; to remove the worktree now, run \`git worktree unlock ${at}\`, then \`git worktree remove ${at}\` from your main checkout.`;
      if (r.locked) return `\`${at}\` is still there and locked: run \`git worktree unlock ${at}\`, then \`git worktree remove ${at}\` from your main checkout.`;
      return `\`${at}\` is still there: run \`git worktree remove ${at}\` from your main checkout.`;
    }).join(' ');
  },
};

/** @type {Item[]} */
export const items = [bothMerged, worktreesRemoved];
