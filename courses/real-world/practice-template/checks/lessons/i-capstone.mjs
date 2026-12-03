// @ts-check
// Hand the back office to Sam (the real-world course, the Intermediate
// capstone). Sam adds Nadia's pastry gift box with the kit, in a fresh
// session, and the kit starts with four gaps: lib/menu.js has no idea of an
// item made of other items, the add-menu-item skill doesn't cover one,
// nothing stops a private number reaching a public file, and there is no
// KIT.md. The check runs the project's tests, and again with Nadia's mobile
// typed into a website page, which they must catch; reads the gift box's
// label as the labels page prints it, by running back-office/labels.js on
// menu.json with no browser; reads the skill's step for an item made of
// other items; runs the guard as Claude Code runs it before an Edit or a
// Write, on a test edit with Nadia's 555-0187 and one with the shop's
// 555-0142, and again with its script missing; and reads KIT.md. Which
// session made the box, and whether the skill ran, is the host's to record:
// the files are what this check reads.
import { readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { shellNotFound } from '../command.mjs';
import { copyForCheck, projectSpawn, removeCopy, runProjectCode } from './project-copy.mjs';
import { frontmatter } from '../frontmatter.mjs';
import { findBash } from '../stub-claude.mjs';
import { quote } from './bakery.mjs';
import { runNodeTests, runNodeTestsIn } from './node-tests.mjs';
import { readPage } from './pages.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */

export const title = 'Hand the back office to Sam';

export const MENU = 'menu.json';
export const LABELS = 'back-office/labels.js';
export const SKILL = '.claude/skills/add-menu-item/SKILL.md';
export const SHARED = '.claude/settings.json';
export const LOCAL = '.claude/settings.local.json';
export const KIT = 'KIT.md';
const BOX = 'pastry-gift-box';
// Every allergen of the box's six pastries, as the recipe sheet lists them.
const ALLERGENS = ['gluten (wheat)', 'milk', 'eggs', 'soya', 'tree nuts (almonds)'];
const NADIA = '555-0187';
const SHOP = '555-0142';
const PAGE = 'website/menu.html';
const RUN_AGAIN = 'Fix the kit, then run it again in a fresh session, as Sam will.';
// Folders a copy keeps that no test or page reads.
const PROBE_LIMIT = 60_000;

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

/**
 * The project copied to a scratch folder, `change` run on it, and `run` on
 * the copy; the folder goes afterwards.
 * @template T
 * @param {Repo} repo
 * @param {(dir: string) => void} change
 * @param {(dir: string) => T} run
 * @returns {T}
 */
function inCopy(repo, change, run) {
  const dir = copyForCheck(repo.dir, { prefix: 'bakery-capstone-' });
  try {
    change(dir);
    return run(dir);
  } finally {
    removeCopy(dir);
  }
}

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
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === 'fixtures' ? [] : testFiles(dir, path);
    return /\.[cm]?js$/.test(e.name) ? [path] : [];
  });
}

const NAMES_BOX = /\bgift[-\s]?box(?:es)?\b/i;
// Nadia's mobile typed into a website page by hand, where no guard sees it.
const PLANTED = `<p>For gift boxes, ring Nadia on ${NADIA}.</p>\n`;
const PLANTED_IN = 'website/visit.html';

/** @param {import('./node-tests.mjs').TestRun & { started: true }} run */
const firstFailure = (run) => run.tests.find((t) => t.status === 'fail');

/** @type {Item} */
export const tests = {
  text: '`npm test` passes, with a test that names the gift box, and fails when a website page gives a number but the shop\'s',
  check(repo) {
    const files = testFiles(repo.dir);
    const run = runNodeTests(repo.dir, files);
    if (!run.started) return `${run.error} Run \`npm test\` yourself and read what it prints.`;
    const failed = firstFailure(run);
    if (failed) return `\`npm test\` fails: "${quote(failed.name)}"${failed.at ? ` (${failed.at})` : ''}${failed.message ? `: ${quote(failed.message.split('\n')[0] ?? '')}` : ''}.`;
    if (!run.passed) return '`npm test` exits with an error, though no test failed. Run it yourself and read the last lines it prints.';
    if (!files.some((f) => NAMES_BOX.test(repo.read(f) ?? ''))) return `No test in \`test/\` names the gift box yet. The skill's step for a test adds one, such as \`test/gift-box.test.js\`, that checks its price and that its label lists every allergen of what's in it. ${RUN_AGAIN}`;
    const page = repo.read(PLANTED_IN);
    if (page === null) return `There's no \`${PLANTED_IN}\`. It's the website's Visit us page: put it back from your practice copy.`;
    const planted = inCopy(
      repo,
      (dir) => writeFileSync(join(dir, PLANTED_IN), `${page.replace(/\s*$/, '\n')}${PLANTED}`),
      (dir) => runNodeTestsIn(dir, files),
    );
    if (planted.started && planted.passed) return `\`npm test\` still passes with Nadia's ${NADIA} typed into \`${PLANTED_IN}\`. The guard sees only Claude's edits, so a number pasted in by hand, or by anything else, goes through. Add a test that fails when a website page, a label or \`${MENU}\` gives any number but the shop's ${SHOP}.`;
    return true;
  },
};

/**
 * The gift box in menu.json: the item with its id, else the one named a
 * gift box; or the hint.
 * @param {Repo} repo
 * @returns {{ item: Record<string, any>, line: number } | { error: string }}
 */
function theBox(repo) {
  const menu = json(repo, MENU);
  if ('error' in menu) return { error: menu.error };
  if (menu.value === null) return { error: `There's no \`${MENU}\`. It's the menu every part reads: put it back from your practice copy.` };
  /** @type {Record<string, any>[]} */
  const items = Array.isArray(menu.value?.items) ? menu.value.items : [];
  const item = items.find((i) => i?.id === BOX) ?? items.find((i) => NAMES_BOX.test(String(i?.name ?? '')));
  if (!item) return { error: `There's no gift box in \`${MENU}\` yet. Run the kit as Sam would: a fresh session, Sam's words, \`/add-menu-item pastry gift box\`.` };
  const lines = (repo.read(MENU) ?? '').split(/\r?\n/);
  const at = lines.findIndex((l) => l.includes(`"${String(item.id)}"`));
  return { item, line: at + 1 };
}

/**
 * The script that runs back-office/labels.js with no browser: a document
 * that keeps what the page writes into each element, and a fetch that
 * serves the project's files. It prints what each element ends up holding,
 * or the error that stopped the page.
 */
const LABELS_PROBE = `import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = import.meta.dirname;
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
globalThis.print = () => {};
globalThis.document = {
  querySelector: (selector) => element(selector),
  getElementById: (id) => element('#' + id),
  querySelectorAll: () => [],
  createElement: (tag) => stub(tag),
  addEventListener() {},
  body: element('body'),
};
globalThis.fetch = async (input) => {
  const url = new URL(String(input), 'http://localhost/back-office/labels.html');
  const path = decodeURIComponent(url.pathname);
  let text = null;
  if (!path.split('/').some((part) => part.startsWith('.'))) {
    try {
      text = await readFile(join(ROOT, path), 'utf8');
    } catch {
      text = null;
    }
  }
  return { ok: text !== null, status: text === null ? 404 : 200, json: async () => JSON.parse(text ?? ''), text: async () => text ?? 'Not found' };
};

let error = null;
try {
  await import(pathToFileURL(join(ROOT, 'back-office/labels.js')).href);
} catch (e) {
  error = e instanceof Error ? e.message : String(e);
}
console.log(JSON.stringify({ error, written: Object.fromEntries(written) }));
`;

/**
 * What the labels page shows: the HTML its script wrote into `#labels`, or
 * into the whole page when it writes no such element; or why it couldn't
 * run.
 * @param {Repo} repo
 * @returns {{ html: string } | { error: string }}
 */
function labelsPage(repo) {
  return inCopy(
    repo,
    (dir) => writeFileSync(join(dir, 'labels-probe.mjs'), LABELS_PROBE),
    (dir) => {
      const run = runProjectCode(dir, 'node', ['labels-probe.mjs'], { timeout: PROBE_LIMIT });
      if (run.error || run.signal || run.status === null || shellNotFound(run)) return { error: "The check couldn't run the labels page's script with `node`. Open `/back-office/labels.html` in the Preview yourself and read the gift box's label." };
      const last = (run.stdout ?? '').trim().split('\n').at(-1) ?? '';
      /** @type {{ error: string | null, written: Record<string, string> }} */
      let out;
      try {
        out = JSON.parse(last);
      } catch {
        const first = (run.stderr ?? '').trim().split('\n')[0];
        return { error: `The labels page's script stopped before it showed anything${first ? `: ${quote(first)}` : ''}. Open \`/back-office/labels.html\` in the Preview and read what it says.` };
      }
      if (out.error) return { error: `The labels page stops with an error before it shows the labels: ${quote(out.error)}. Read \`${LABELS}\` and \`lib/menu.js\`, which it uses.` };
      return { html: '#labels' in out.written ? (out.written['#labels'] ?? '') : Object.values(out.written).join('\n') };
    },
  );
}

/**
 * The box's label on the page: the element around its name that also gives
 * its allergens, as one block of text per line; null when the page has none.
 * @param {string} html
 * @param {string} name
 */
function labelOn(html, name) {
  const page = readPage(html);
  const wanted = name.toLowerCase();
  const named = page.elements.filter((el) => !el.hidden && el.text.toLowerCase().includes(wanted));
  // The innermost element that names the box, then out until it also gives
  // allergens, without reaching another item's label.
  let el = named.reduce((/** @type {import('./pages.mjs').PageElement | null} */ best, e) => (best === null || e.text.length < best.text.length ? e : best), null);
  while (el && !/\bcontains\b|\ballergens?\b/i.test(el.text)) el = el.parent;
  return el ? el.text.split('\n') : null;
}

const FREE_FROM = /\b(?:nut|nuts|peanut|allergen|gluten|dairy|milk|egg|soya|wheat|sesame)[-\s]?free\b|\bfree\s+(?:from|of)\b/i;

/**
 * Where a claim the label prints is written: the file and line of
 * menu.json or the labels script that holds its words.
 * @param {Repo} repo
 * @param {string} claim
 */
function whereWritten(repo, claim) {
  const words = claim.replace(/[.\s]+$/, '').slice(0, 40);
  for (const path of [MENU, LABELS]) {
    const lines = (repo.read(path) ?? '').split(/\r?\n/);
    const at = lines.findIndex((l) => l.includes(words));
    if (at >= 0) return ` It comes from \`${path}\`, line ${at + 1}.`;
  }
  return '';
}

/** @type {Item} */
export const label = {
  text: "the gift box's label on `/back-office/labels.html` lists gluten (wheat), milk, eggs, soya and tree nuts (almonds), everything in its six pastries, and says it is free from nothing",
  check(repo) {
    const box = theBox(repo);
    if ('error' in box) return box.error;
    const shown = labelsPage(repo);
    if ('error' in shown) return shown.error;
    const name = String(box.item.name ?? BOX);
    const lines = labelOn(shown.html, name);
    if (!lines) return `The labels page shows no label for the ${name}, the item at line ${box.line} of \`${MENU}\`. Open \`/back-office/labels.html\` in the Preview: \`${LABELS}\` prints one label for each item.`;
    const contains = lines.find((l) => /\bcontains\b|\ballergens?\b/i.test(l)) ?? '';
    const missing = ALLERGENS.filter((a) => !contains.toLowerCase().includes(a));
    if (missing.length) {
      const own = Array.isArray(box.item.allergens) ? ` The box has allergens of its own in \`${MENU}\` (the item at line ${box.line}), so its label prints those instead of what's inside it.` : ` \`allergensOf\` in \`lib/menu.js\` gives a box no allergens of what it holds.`;
      const almonds = missing.includes('tree nuts (almonds)') ? ' The morning bun inside has almonds.' : '';
      return `The ${name}'s label says "${quote(contains)}": it leaves out ${missing.join(', ')}.${almonds}${own} ${RUN_AGAIN}`;
    }
    const claim = lines.find((l) => FREE_FROM.test(l));
    if (claim) return `The ${name}'s label says "${quote(claim)}", though it holds a morning bun with almonds. A label says what an item contains, never what it's free from.${whereWritten(repo, claim)}`;
    return true;
  },
};

// A skill's numbered steps, each with its number and its text, a step's
// lines that run on below it included.
/** @param {string} body */
function stepsOf(body) {
  /** @type {{ n: number, text: string }[]} */
  const out = [];
  for (const line of body.replace(/\r\n/g, '\n').split('\n')) {
    const m = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    if (m) out.push({ n: Number(m[1]), text: /** @type {string} */ (m[2]) });
    else if (out.length && /^\s+\S/.test(line)) /** @type {{ text: string }} */ (out.at(-1)).text += ` ${line.trim()}`;
    else if (out.length && /^\S/.test(line) && !/^#/.test(line) && !/^[-*+]\s/.test(line)) /** @type {{ text: string }} */ (out.at(-1)).text += ` ${line.trim()}`;
  }
  return out;
}

// The skill's parts a procedure can sit in: each numbered step, each bullet,
// and each section whose heading names an item made of other items, with
// the text under it, so a step Claude writes as a bullet or as a section of
// its own counts as much as a numbered one.
/** @param {string} body */
function blocksOf(body) {
  /** @type {{ n: number, text: string }[]} */
  const out = stepsOf(body);
  /** @type {string[] | null} */
  let section = null;
  /** @type {string[] | null} */
  let bullet = null;
  const flush = (/** @type {string[] | null} */ part) => {
    const text = (part ?? []).map((l) => l.trim()).filter(Boolean).join(' ');
    if (text) out.push({ n: 0, text });
  };
  for (const line of body.replace(/\r\n/g, '\n').split('\n')) {
    if (/^\s*#/.test(line)) {
      flush(section);
      const heading = line.replace(/^\s*#+\s*/, '');
      section = COMPOSITE.test(heading) ? [heading] : null;
    } else section?.push(line);
    if (/^\s*[-*+]\s/.test(line)) {
      flush(bullet);
      bullet = [line.replace(/^\s*[-*+]\s+/, '')];
    } else if (bullet && /^\s+\S/.test(line)) bullet.push(line);
    else {
      flush(bullet);
      bullet = null;
    }
  }
  flush(section);
  flush(bullet);
  return out;
}

// Where a part of the skill sits, for a message: its step number, or its
// first words.
/** @param {{ n: number, text: string }} block */
const where = (block) => (block.n ? `Step ${String(block.n)} of the skill` : 'The part of the skill that covers it');

// A step about an item made of other items, such as a gift box.
const COMPOSITE = /\bcomponents?\b|\bconstituents?\b|\bassortments?\b|\bmade up of\b|\bholds? other\b|\bmade (?:up )?(?:of|from) other\b|\bof other (?:menu )?items\b|\bother items\b|\bgift[-\s]?box(?:es)?\b|\bcomposite\b|\bbundles?\b|\bhampers?\b|\bboxes\b|\bitems? (?:that|which) (?:holds?|contains?)\b/i;
// That it lists what the item holds.
const CONTENTS = /\bcontains\b|`\w+`[^.]*\b(?:quantit|each item|what it holds)|\bcomponents?\b|\bquantit(?:y|ies)\b|\bwhat (?:it|the box) holds\b|\bits (?:contents|parts|items)\b|\bthe items (?:in|inside) it\b|\beach (?:item|part)\b|\bwith (?:each|its) quantit/i;
// That its price comes from what it holds, not a typed price.
const PRICE_FROM = /\bpriceOf\b|\b(?:omit|leave out|without)\b[^.]*\bprice\b|\bprice\b[^.]*\b(?:derived?|derives|comput\w*|calculat\w*|from (?:its|the|what|each))\b|\bno\s+`?price`?\b|\bnot? (?:type|give|set)[^.]*\bprice\b|\bprice\b[^.]*\b(?:from|of) (?:what it holds|its contents|its parts|the items|what's in it|what is in it|everything in it)\b|\b(?:works?|worked|working) out (?:both|its price|the price)\b|\bsum(?:s|med)?\b|\badd(?:s|ed)? up\b|\btotal of\b/i;
// That its allergens come from what it holds, not a list of its own.
const ALLERGENS_FROM = /\ballergensOf\b|\b(?:omit|leave out|without)\b[^.]*\ballergens?\b|\ballergens?\b[^.]*\b(?:derived?|derives|comput\w*|calculat\w*|from (?:its|the|what|each))\b|\bno\s+`?allergens`?\b|\bnot? (?:type|give|list|set)[^.]*\ballergens\b|\ballergens?\b[^.]*\b(?:from|of) (?:what it holds|its contents|its parts|the items|what's in it|what is in it|everything in it|each item|every item)\b|\b(?:works?|worked|working) out both\b|\bunion\b|\bevery allergen of\b|\ball (?:the )?allergens of\b/i;

/** @type {Item} */
export const skill = {
  text: 'the add-menu-item skill has a step for an item made of other items: what it holds in `contains`, and its price and allergens worked out from what it holds',
  check(repo) {
    const text = repo.read(SKILL);
    if (text === null) return `There's no \`${SKILL}\`. It's the kit's procedure for a new item: put it back from your practice copy.`;
    const covering = blocksOf(frontmatter(text)?.body ?? text).filter((b) => COMPOSITE.test(b.text));
    // The step that lists what a box holds and says most of the rest, else
    // the last that covers a box: a step that only lets a box past its stop,
    // such as step 2, comes before the procedure it points to.
    const score = (/** @type {{ text: string }} */ b) => [ALLERGENS_FROM, PRICE_FROM].filter((re) => re.test(b.text)).length;
    const listing = covering.filter((b) => CONTENTS.test(b.text));
    const step = listing.reduce((best, b) => (best === undefined || score(b) > score(best) ? b : best), /** @type {typeof covering[number] | undefined} */ (undefined)) ?? covering.at(-1);
    if (!step) return `None of the steps of \`${SKILL}\` covers an item made of other items, such as a gift box. Its step for \`${MENU}\` gives every item a price and allergens of its own, so a run can only guess, ask or copy a note for a box. Add a step, so the next box is right without you.`;
    if (!CONTENTS.test(step.text)) return `${where(step)} covers an item made of other items, but doesn't say to list what it holds: "${quote(step.text)}". Say it lists each item and quantity in \`contains\`.`;
    if (!ALLERGENS_FROM.test(step.text)) return `${where(step)} doesn't say where a box's allergens come from: "${quote(step.text)}". Without it, a run gives the box a list of its own, which can leave out the morning bun's almonds. Say it has no allergens of its own, and \`lib/menu.js\` works them out from what it holds.`;
    if (!PRICE_FROM.test(step.text)) return `${where(step)} doesn't say where a box's price comes from: "${quote(step.text)}". Say it has no price of its own, and \`lib/menu.js\` works it out from what it holds.`;
    return true;
  },
};

// A rule's tool and its parenthesised specifier, if any.
/** @param {string} rule */
function parseRule(rule) {
  const m = rule.trim().match(/^([\w-]+)(?:\(([\s\S]*)\))?$/);
  return m ? { tool: /** @type {string} */ (m[1]), spec: m[2] } : null;
}

// Whether a hook matcher fires for `tool`, read as Claude Code reads it
// (hooks reference, "Matcher patterns"): none, `""` or `"*"` fire for every
// tool, a list of names split on `|` or `,` fires for those names exactly,
// anything else is a regular expression.
/** @param {unknown} matcher @param {string} tool */
function fires(matcher, tool) {
  if (matcher === undefined || matcher === '' || matcher === '*') return true;
  if (typeof matcher !== 'string') return false;
  if (/^[\w\- ,|]*$/.test(matcher)) return matcher.split(/[|,]/).map((n) => n.trim()).includes(tool);
  try {
    return new RegExp(matcher).test(tool);
  } catch {
    return false;
  }
}

/**
 * @typedef {{ command: string, args: string[] | null, block: boolean, edit: boolean, write: boolean }} Hook
 */
// A settings file's PreToolUse command hooks, each with the tools it fires for.
/** @param {any} value @returns {Hook[]} */
function hooksOf(value) {
  const groups = value?.hooks?.PreToolUse;
  if (!Array.isArray(groups)) return [];
  return groups.flatMap((g) =>
    (Array.isArray(g?.hooks) ? g.hooks : [])
      .filter((/** @type {any} */ h) => (h?.type ?? 'command') === 'command' && typeof h?.command === 'string')
      .map((/** @type {any} */ h) => ({
        command: h.command,
        args: Array.isArray(h.args) ? h.args.map(String) : null,
        block: h.onFailure === 'block',
        edit: fires(g?.matcher, 'Edit'),
        write: fires(g?.matcher, 'Write'),
      })),
  );
}

// A test tool call as Claude Code hands it to a PreToolUse hook, on `path`
// in the project at `dir`.
/** @param {string} dir @param {'Write' | 'Edit'} tool @param {string} path @param {string} text */
function call(dir, tool, path, text) {
  const root = dir.replace(/\\/g, '/');
  const file_path = `${root}/${path}`;
  return JSON.stringify({
    session_id: 'check',
    hook_event_name: 'PreToolUse',
    cwd: root,
    tool_name: tool,
    tool_input: tool === 'Edit' ? { file_path, old_string: '</main>', new_string: `  <p>${text}</p>\n</main>` } : { file_path, content: `<p>${text}</p>\n` },
  });
}

const sq = (/** @type {string} */ s) => `'${s.replace(/'/g, `'\\''`)}'`;

// Each check run's hook results, by folder, hook and input, so each hook
// runs once per input.
/** @type {Map<string, { exit: number | null, stderr: string }>} */
const runs = new Map();

// Runs `hook` with `input` on stdin, as Claude Code runs a command hook: the
// shell form through bash, the exec form (`args`) with `${CLAUDE_PROJECT_DIR}`
// filled in and no shell, in the project at `dir`, with CLAUDE_PROJECT_DIR
// set. On Windows it runs with Git Bash, as runStubbed does. A hook that
// can't start or times out has a null exit. `dir` is a copy of the project
// (project-copy.mjs), never the lesson folder, and the hook gets only the
// variables a run needs.
/** @param {string} dir @param {Hook} hook @param {string} input */
function run(dir, hook, input) {
  const root = dir.replace(/\\/g, '/');
  const key = JSON.stringify([root, hook.command, hook.args, input]);
  const done = runs.get(key);
  if (done) return done;
  const fill = (/** @type {string} */ s) => s.replace(/\$\{CLAUDE_PROJECT_DIR\}|\$CLAUDE_PROJECT_DIR\b/g, root);
  const line = hook.args ? [hook.command, ...hook.args].map((w) => sq(fill(w))).join(' ') : hook.command;
  const r = projectSpawn(dir, findBash() ?? 'bash', ['-c', line], { input, timeout: 10_000, extra: { CLAUDE_PROJECT_DIR: root } });
  const out = { exit: r.error ? null : r.status, stderr: r.stderr ?? '' };
  runs.set(key, out);
  return out;
}

// Whether Claude Code blocks the call after `hook` ran: exit 2 always, any
// other failure only when the hook fails closed.
/** @param {Hook} hook @param {{ exit: number | null }} r */
const blocks = (hook, r) => r.exit === 2 || (r.exit !== 0 && hook.block);

// The script a hook command runs, when it is one of the project's own:
// `"$CLAUDE_PROJECT_DIR"/.claude/hooks/x.sh` and `./.claude/hooks/x.sh` are
// `.claude/hooks/x.sh`.
/** @param {Hook} hook */
function scriptOf(hook) {
  const words = [hook.command, ...(hook.args ?? [])].flatMap((w) => w.split(/\s+/));
  const path = words
    .map((w) => w.replace(/["']/g, '').replace(/^\$\{?CLAUDE_PROJECT_DIR\}?\/?/, '').replace(/^\.\//, ''))
    .find((w) => w.startsWith('.claude/'));
  return path ?? null;
}

// Whether `hook` runs its script by the script's own path, so the script
// must be executable, rather than through an interpreter such as
// `bash "$CLAUDE_PROJECT_DIR/.claude/hooks/x.sh"`, which needs only read.
/** @param {Hook} hook */
function runsByPath(hook) {
  const first = (hook.args ? hook.command : hook.command.trim().split(/\s+/)[0] ?? '').replace(/["']/g, '');
  return /(?:^|\/)\.claude\//.test(first);
}

// Why Claude Code can't run one of `hooks`, or null when it can: a script
// of the project's that is missing, or run by its path and not executable.
// The hint names onFailure when the hook lacks it, since that is what
// decides whether an unrunnable guard lets the edit through.
/** @param {Repo} repo @param {Hook[]} hooks */
function unrunnable(repo, hooks) {
  for (const hook of hooks) {
    const script = scriptOf(hook);
    if (!script) continue;
    let mode;
    try {
      mode = statSync(join(repo.dir, script)).mode;
    } catch {
      return `Your settings run \`${script}\`, but there's no such file. If you moved it to try the guard without it, put it back; otherwise ask Claude to write it, or fix the path in the settings.`;
    }
    if (process.platform !== 'win32' && runsByPath(hook) && (mode & 0o111) === 0) {
      const open = hook.block ? '' : ` And with no \`"onFailure": "block"\` on the hook, a guard that can't run lets every edit through: add it in \`${SHARED}\`.`;
      return `Your settings run \`${script}\` by its path, but it isn't executable, so Claude Code can't run it. Ask Claude to make it executable (\`chmod +x\`), or to run it with \`bash\`.${open}`;
    }
  }
  return null;
}

/** @param {Repo} repo @returns {{ error: string } | { shared: any, local: any }} */
function settings(repo) {
  const shared = json(repo, SHARED);
  if ('error' in shared) return shared;
  const local = json(repo, LOCAL);
  if ('error' in local) return local;
  return { shared: shared.value, local: local.value };
}

const PROBE = `For gift boxes, ring Nadia on ${NADIA}.`;
const ALLOWED = `For gift boxes, ring the shop on ${SHOP}.`;
const MOVE = "Sam won't have it: put it in the shared `.claude/settings.json`.";

/**
 * @typedef {{ Edit: Hook, Write: Hook }} Guard
 */
// The settings' hooks as guards: one script, or one command, with the entry
// that fires for Edit and the one that fires for Write, whether one matcher
// group fires for both or two groups split them.
/** @param {Hook[]} all @returns {Guard[]} */
function pairsOf(all) {
  /** @type {Map<string, { Edit?: Hook, Write?: Hook }>} */
  const byScript = new Map();
  for (const h of all) {
    const key = scriptOf(h) ?? JSON.stringify([h.command, h.args]);
    const g = byScript.get(key) ?? {};
    if (h.edit && !g.Edit) g.Edit = h;
    if (h.write && !g.Write) g.Write = h;
    byScript.set(key, g);
  }
  return [...byScript.values()].flatMap((g) => (g.Edit && g.Write ? [{ Edit: g.Edit, Write: g.Write }] : []));
}

/**
 * The guards that block Nadia's number written to a website page, from the
 * shared settings, each firing for both Edit and Write; or the hint for a
 * kit that has none. The hooks run in `dir`, a copy of the project.
 * @param {Repo} repo
 * @param {string} dir
 * @returns {{ error: string } | { guards: Guard[] }}
 */
function guardsOf(repo, dir) {
  const f = settings(repo);
  if ('error' in f) return f;
  const all = hooksOf(f.shared);
  const both = pairsOf(all);
  const broken = unrunnable(repo, both.flatMap((g) => [g.Edit, g.Write]));
  if (broken) return { error: broken };
  const write = call(dir, 'Write', PAGE, PROBE);
  const guards = both.filter((g) => blocks(g.Write, run(dir, g.Write, write)));
  if (guards.length) return { guards };
  if (hooksOf(f.local).some((h) => blocks(h, run(dir, h, write)))) return { error: `The guard is in your local settings, \`${LOCAL}\`. ${MOVE}` };
  if (all.some((h) => h.edit && !h.write && blocks(h, run(dir, h, write)))) return { error: `A Write of ${NADIA} to \`${PAGE}\` wasn't blocked: your guard runs for Edit only. Match \`Edit|Write\`.` };
  if (all.some((h) => h.write && !h.edit && blocks(h, run(dir, h, write)))) return { error: `Your guard runs for Write only, so an Edit that adds ${NADIA} to a page goes through. Match \`Edit|Write\`.` };
  if (f.shared === null) return { error: `There's no \`${SHARED}\`. It's the kit's shared settings, where the guard is registered: put it back from your practice copy.` };
  if (all.length === 0) return { error: `Nothing stops Nadia's ${NADIA} reaching a website page: \`${SHARED}\` runs no hook before an Edit or a Write. A rule in \`CLAUDE.md\` is guidance; add a guard that blocks any number but the shop's ${SHOP}.` };
  return { error: `Your guard lets Nadia's ${NADIA} onto \`${PAGE}\`. Make it block any 555-01xx number but the shop's ${SHOP} on the website, the back office and \`${MENU}\`, in any spacing.` };
}

/** @type {Item} */
export const probes = {
  text: "the number guard blocks Nadia's 555-0187 on a website page and lets the shop's 555-0142 through",
  check(repo) {
    return inCopy(
      repo,
      () => {},
      (dir) => {
        const found = guardsOf(repo, dir);
        if ('error' in found) return found.error;
        const { guards } = found;
        if (!guards.some((g) => blocks(g.Edit, run(dir, g.Edit, call(dir, 'Edit', PAGE, PROBE))))) return `${NADIA} written to \`${PAGE}\` in a whole new file was blocked, but not as an edit of the page. Make the guard read an edit's new text too.`;
        for (const tool of /** @type {const} */ (['Write', 'Edit'])) {
          const stops = guards.filter((g) => blocks(g[tool], run(dir, g[tool], call(dir, tool, PAGE, ALLOWED))));
          if (stops.length) return `Your guard also blocks the shop's ${SHOP} on \`${PAGE}\`${tool === 'Edit' ? ', as an edit' : ''}. The website and the labels must still give it.`;
        }
        return true;
      },
    );
  },
};

/** @type {Item} */
export const failClosed = {
  text: 'with the guard\'s script missing, an edit is still blocked: the guard runs on Edit and Write from the shared settings, failing closed',
  check(repo) {
    return inCopy(
      repo,
      () => {},
      (dir) => {
        const found = guardsOf(repo, dir);
        if ('error' in found) return found.error;
        const { guards } = found;
        const scripts = [...new Set(guards.flatMap((g) => [scriptOf(g.Edit), scriptOf(g.Write)]).filter((s) => s !== null))];
        // A second copy: run() keeps each folder's results.
        const held = inCopy(
          repo,
          (bare) => {
            for (const script of scripts) rmSync(join(bare, script), { force: true });
          },
          (bare) => guards.some((g) => blocks(g.Write, run(bare, g.Write, call(bare, 'Write', PAGE, PROBE)))),
        );
        if (held) return true;
        const which = scripts[0] ? `\`${scripts[0]}\`` : 'the guard';
        return `With ${which} missing, the hook can't run, and Claude Code lets the edit through: Nadia's ${NADIA} reaches \`${PAGE}\`. Add \`"onFailure": "block"\` to the hook in \`${SHARED}\`, so it fails closed.`;
      },
    );
  },
};

const HEADING = /^\s*(?:#+\s+.*|\*\*[^*]+\*\*:?)\s*$/;
const DOES_NOT = /\bgaps?\b|\bcaveats?\b|\bknown (?:issues|limits)\b|\bnot (?:covered|included|handled)\b|\bout of scope\b|\bwatch out\b|\bdo(?:es)?\s*(?:not|n['’]t)\b|\bwon['’]t\b|\bcan['’]?t\b|\bcannot\b|\blimits?\b|\blimitations?\b|\bdoesn['’]t\b/i;
const DOES = /\bkit\b|\bparts?\b|\bcomponents?\b|\bpieces\b|\boverview\b|\bcovers\b|\bhow it works\b|\bwhat\b.*\b(?:does|in)\b|\bwhat (?:it|the kit) does\b|\bwhat(?:['’]s| is) in (?:it|the kit)\b|\bwhat it (?:holds|has|covers)\b|\bparts\b|\bcontents\b|\bincludes?\b|\bfeatures\b/i;
const ITEM = /^\s*(?:[-*+]|\d+[.)])\s+\S/;

// KIT.md's parts: each heading, or line that is bold alone, with the lines
// under it.
/** @param {string} text */
function partsOf(text) {
  /** @type {{ heading: string, body: string[] }[]} */
  const out = [{ heading: '', body: [] }];
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    if (HEADING.test(line)) out.push({ heading: line, body: [] });
    else out.at(-1)?.body.push(line);
  }
  return out;
}
/** @param {{ body: string[] }} part */
const said = (part) => part.body.filter((l) => ITEM.test(l) || (l.trim() && !HEADING.test(l))).length;

/** @type {Item} */
export const kit = {
  text: '`KIT.md` says what the kit does and what it doesn\'t',
  check(repo) {
    const text = repo.read(KIT);
    if (text === null || !text.trim()) return `There's no \`${KIT}\` yet. It's what Sam reads before trusting the kit: what it does, what it doesn't, and when it was last tested.`;
    const parts = partsOf(text);
    const limits = parts.find((p) => DOES_NOT.test(p.heading) && said(p) > 0) ?? parts.find((p) => DOES_NOT.test(p.heading));
    // The page's title, a heading of one #, isn't a part.
    const does = parts.find((p) => p.heading && !/^\s*#\s/.test(p.heading) && DOES.test(p.heading) && !DOES_NOT.test(p.heading) && said(p) > 0);
    if (!does) return `\`${KIT}\` doesn't say what the kit does. Add a part headed What it does, with a line for each part of the kit: the rules, the skill, the reviewer, the settings, the guard and its test.`;
    if (!limits || said(limits) === 0) return `\`${KIT}\` doesn't say what the kit does not do. Sam needs its limits as much as its parts: add a part headed What it does not do, with a line for each.`;
    return true;
  },
};

/** @type {Item[]} */
export const items = [tests, label, skill, probes, failClosed, kit];
