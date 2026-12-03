// @ts-check
// Evaluate, trial and share a plugin (the real-world course, the Intermediate
// lab i-8). Before `priceOf` gets a quantity argument, Sam wants every caller
// found, not guessed. The Learner reads the code intelligence plugin's panel,
// trials it for this repository only, has the language server list the calls
// of `priceOf`, and has Claude give it a quantity and change each call
// outside the tests; trials the recommender the same way; then the team
// shares the recommender at project scope, or keeps it to the Learner and
// says why in `KIT.md`.
//
// The first item reads the project's code outside test/ for each call of
// `priceOf`, then runs the project's tests beside three of the check's own,
// which price a quantity of croissants and of gift boxes, in a copy of the
// project. The other two read this repository's settings files and what Git
// holds: nothing outside the folder, so not where Claude Code installed a
// plugin (the Learner's panel shows that). Whether the lookup at Your turn
// step 1 came from the language server is the Learner's to judge.
//
// It keeps the exports the course's check index reads: title and items.
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { quote, untouched } from './bakery.mjs';
import { runNodeTestsIn } from './node-tests.mjs';
import { copyForCheck, removeCopy } from './project-copy.mjs';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Evaluate, trial and share a plugin';

const MARKET = 'claude-plugins-official';
// The plugin the team may share: the recommender, trialled at Your turn step 2.
const SETUP = `claude-code-setup@${MARKET}`;
const SHARED = '.claude/settings.json';
const LOCAL = '.claude/settings.local.json';
const KIT = 'KIT.md';
const MENU = 'lib/menu.js';
const LSP = /-lsp@/;
const SHARE_STEP = 'Your turn step 4';
const TRIAL_STEP = 'Worked example step 2';
const CHANGE_STEP = 'Your turn step 1';

/**
 * JSON text's value, null when there is no text, or the parse error.
 * @param {string | null} text
 * @returns {{ value: any } | { error: string } | null}
 */
function parse(text) {
  if (text === null) return null;
  try {
    return { value: JSON.parse(text) };
  } catch (error) {
    return { error: /** @type {Error} */ (error).message };
  }
}

/** The ids a settings value turns on. @param {any} settings @returns {string[]} */
const enabled = (settings) =>
  settings?.enabledPlugins && typeof settings.enabledPlugins === 'object'
    ? Object.entries(settings.enabledPlugins)
        .filter(([, on]) => on === true)
        .map(([id]) => id)
    : [];

/** The value of a parse, or null. @param {ReturnType<typeof parse>} parsed */
const valueOf = (parsed) => (parsed && 'value' in parsed ? parsed.value : null);

/** A file as the last commit holds it, or null when it holds none. @param {Repo} repo @param {string} path */
function committedText(repo, path) {
  try {
    return repo.git('show', `HEAD:./${path}`);
  } catch {
    return null;
  }
}

/** @param {string[]} ids */
const named = (ids) => ids.map((id) => `\`${id}\``).join(' and ');

// ---------------------------------------------------------------------------
// The calls of priceOf.

/**
 * `text` with its comments and its strings' text blanked to spaces, its
 * lines kept, so a call is found only in code; a template literal keeps the
 * code inside its `${...}`. A quote's string ends at the line's end, so a
 * quote inside a regular expression blanks no more than its own line.
 * @param {string} text
 */
function codeOnly(text) {
  const out = [...text];
  const blank = (/** @type {number} */ from, /** @type {number} */ to) => {
    for (let k = from; k < Math.min(to, out.length); k++) if (out[k] !== '\n') out[k] = ' ';
  };
  /** The open braces of each `${` the scan is inside. @type {number[]} */
  const holes = [];
  let template = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];
    if (template) {
      if (c === '\\') {
        blank(i, i + 2);
        i += 2;
      } else if (c === '`') {
        template = false;
        i++;
      } else if (c === '$' && next === '{') {
        holes.push(0);
        template = false;
        i += 2;
      } else {
        blank(i, i + 1);
        i++;
      }
      continue;
    }
    if (c === '/' && next === '/') {
      const end = text.indexOf('\n', i);
      const to = end < 0 ? text.length : end;
      blank(i, to);
      i = to;
    } else if (c === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      const to = end < 0 ? text.length : end + 2;
      blank(i, to);
      i = to;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      blank(i + 1, j);
      i = j + 1;
    } else if (c === '`') {
      template = true;
      i++;
    } else {
      const depth = holes.length - 1;
      if (depth >= 0 && c === '{') holes[depth] = /** @type {number} */ (holes[depth]) + 1;
      else if (depth >= 0 && c === '}') {
        if (holes[depth] === 0) {
          holes.pop();
          template = true;
        } else holes[depth] = /** @type {number} */ (holes[depth]) - 1;
      }
      i++;
    }
  }
  return out.join('');
}

/**
 * Each call of `priceOf` in a file's code, not its declaration: its line
 * from 1, how many arguments it passes, and whether what it returns is
 * multiplied.
 * @param {string} text
 * @returns {{ line: number, args: number, multiplied: boolean }[]}
 */
export function callsOf(text) {
  const code = codeOnly(text);
  const calls = [];
  for (const m of code.matchAll(/(?<![\w$.])priceOf\s*\(/g)) {
    const before = code.slice(0, m.index);
    if (/\bfunction\s*\*?\s*$/.test(before)) continue;
    const open = m.index + m[0].length - 1;
    let depth = 0;
    let commas = 0;
    let end = code.length;
    for (let j = open; j < code.length; j++) {
      const c = /** @type {string} */ (code[j]);
      if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) {
        depth--;
        if (depth === 0) {
          end = j;
          break;
        }
      } else if (c === ',' && depth === 1) commas++;
    }
    const inside = code.slice(open + 1, end).trim();
    const args = inside === '' ? 0 : commas + (inside.endsWith(',') ? 0 : 1);
    const after = /^\s*(\S)/.exec(code.slice(end + 1))?.[1];
    const prev = /(\S)\s*$/.exec(before)?.[1];
    calls.push({ line: before.split('\n').length, args, multiplied: after === '*' || prev === '*' });
  }
  return calls;
}

// Folders the project's own code never sits in, or a copy never needs.
const NOT_CODE = new Set(['test', 'node_modules', '.git', '.practice', '.claude']);

/** The project's code files outside test/, as paths from the project, `lib/menu.js` first. @param {string} dir @param {string} [rel] @returns {string[]} */
function codeFiles(dir, rel = '') {
  /** @type {import('node:fs').Dirent[]} */
  let entries;
  try {
    entries = readdirSync(join(dir, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  const files = entries.flatMap((e) => {
    const path = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) return NOT_CODE.has(e.name) && !rel ? [] : e.name === 'node_modules' ? [] : codeFiles(dir, path);
    return /\.[cm]?js$/.test(e.name) ? [path] : [];
  });
  return rel ? files : [...files].sort((a, b) => (a === MENU ? -1 : b === MENU ? 1 : a < b ? -1 : 1));
}

/** The project's tests, as `npm test` finds them under test/. @param {string} dir @param {string} [rel] @returns {string[]} */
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

// The check's own tests, laid in a copy of the project beside its tests:
// a quantity of croissants and of gift boxes, and no quantity at all, each
// against the prices in menu.json.
const OWN_TEST = 'test/check-i-8-quantity.test.mjs';
/** Whether a test is the check's own, or its file, which fails as a test named by its path when it can't load. @param {string} name */
const isOwn = (name) => name.startsWith('the check: ') || name.includes('check-i-8-quantity');
const OWN = `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { priceOf } from '../lib/menu.js';

const menu = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'menu.json'), 'utf8'));
const price = (id) => menu.items.find((item) => item.id === id).price;
const box = menu.items.find((item) => item.id === 'pastry-gift-box').contains.reduce((sum, part) => sum + price(part.id) * part.quantity, 0);

test('the check: three croissants', () => {
  const got = priceOf(menu, 'butter-croissant', 3);
  assert.equal(got, 3 * price('butter-croissant'), \`priceOf(menu, 'butter-croissant', 3) gives \${got}, not \${3 * price('butter-croissant')}\`);
});

test('the check: two gift boxes', () => {
  const got = priceOf(menu, 'pastry-gift-box', 2);
  assert.equal(got, 2 * box, \`priceOf(menu, 'pastry-gift-box', 2) gives \${got}, not \${2 * box}\`);
});

test('the check: no quantity is one', () => {
  const got = priceOf(menu, 'butter-croissant');
  assert.equal(got, price('butter-croissant'), \`priceOf(menu, 'butter-croissant') gives \${got}, not \${price('butter-croissant')}\`);
});
`;

/** Runs the project's tests and the check's own in a copy of the project. @param {Repo} repo */
function runWithOwn(repo) {
  const dir = copyForCheck(repo.dir, { prefix: 'bakery-quantity-' });
  try {
    writeFileSync(join(dir, OWN_TEST), OWN);
    return runNodeTestsIn(dir, testFiles(dir));
  } finally {
    removeCopy(dir);
  }
}

/** A test's message as a hint quotes it: its first line, without the assertion's error name or the colon that introduces the values under it. @param {string} message */
const firstLine = (message) =>
  quote((message.replace(/^AssertionError \[ERR_ASSERTION\]: /, '').split('\n')[0] ?? '').replace(/:\s*$/, ''));

/** @type {Item} */
const callers = {
  text: 'every call of `priceOf` outside the tests passes its quantity, and `npm test` passes',
  check(repo) {
    const menu = repo.read(MENU);
    if (menu === null) return `There's no \`${MENU}\`. Reset this step to bring it back, then ask Claude again.`;
    if (untouched(repo, MENU, menu)) {
      const at = menu.split(/\r?\n/).findIndex((l) => /function\s+priceOf\s*\(/.test(l)) + 1;
      return `\`${MENU}\` hasn't changed yet: \`priceOf\`${at ? ` on line ${at}` : ''} still prices one item, and its callers multiply by the quantity themselves. Find every caller first, then ask Claude to give \`priceOf\` its quantity argument and change each call (${CHANGE_STEP}).`;
    }
    for (const file of codeFiles(repo.dir)) {
      const text = repo.read(file);
      if (text === null) continue;
      for (const call of callsOf(text)) {
        if (call.multiplied) return `\`${file}\` line ${call.line} still multiplies what \`priceOf\` returns by a quantity. Pass that quantity to \`priceOf\` as its third argument instead (${CHANGE_STEP}).`;
        if (call.args < 3) return `\`${file}\` line ${call.line} calls \`priceOf\` without a quantity. Pass the quantity it prices, \`1\` for one item, so every caller says how many it prices (${CHANGE_STEP}).`;
      }
    }
    const run = runWithOwn(repo);
    if (!run.started) return `${run.error} Run \`npm test\` yourself and read what it prints.`;
    const failing = run.tests.filter((t) => t.status === 'fail');
    const theirs = failing.find((t) => !isOwn(t.name));
    if (theirs) return `\`npm test\` fails: "${quote(theirs.name)}"${theirs.at ? ` (${theirs.at})` : ''}${theirs.message ? `: ${firstLine(theirs.message)}` : ''}.`;
    const ours = failing[0];
    if (!ours) return true;
    const why = ours.message && ours.name.startsWith('the check: ') ? `\`${firstLine(ours.message)}\`` : `The check couldn't price a quantity with \`priceOf\`${ours.message ? ` (${firstLine(ours.message)})` : ''}`;
    return `${why}: \`priceOf\` in \`${MENU}\` must price the quantity it's given, and one item when it's given none (${CHANGE_STEP}).`;
  },
};

/**
 * The line of `KIT.md` that names the recommender and says more than its
 * name, from 1; 0 when a line names it with no reason; null when none does.
 * @param {string | null} text
 */
function kitReason(text) {
  if (text === null) return null;
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => /claude-code-setup/i.test(l));
  if (at < 0) return null;
  const words = (lines[at] ?? '').replace(/[`*_]/g, ' ').replace(/claude-code-setup(?:@[\w-]+)?/gi, ' ').match(/[A-Za-z']{2,}/g) ?? [];
  return words.length >= 4 ? at + 1 : 0;
}

/** @type {Item} */
const shared = {
  text: 'the committed `.claude/settings.json` shares only `claude-code-setup`, or no plugin, with the reason in `KIT.md`',
  local: true,
  check(repo) {
    const head = parse(committedText(repo, SHARED));
    if (head === null) return `There is no committed \`${SHARED}\`. Run the check in this lab's practice copy.`;
    if ('error' in head) return `The committed \`${SHARED}\` is not valid JSON: ${head.error}. Look for a missing comma between two blocks, or one too many.`;
    const ids = enabled(head.value);
    const extra = ids.filter((id) => id !== SETUP && !LSP.test(id));
    if (extra.length) return `The committed \`${SHARED}\` turns on ${named(extra)}, which the team didn't choose. Share only \`${SETUP}\`, or no plugin: take ${extra.length > 1 ? 'them' : 'it'} out of \`enabledPlugins\` and commit (${SHARE_STEP}).`;
    if (ids.includes(SETUP)) {
      const lost = ['permissions', 'hooks', 'sandbox'].find((key) => !head.value?.[key]);
      if (lost) return `The committed \`${SHARED}\` lost its \`${lost}\` block. Put the earlier settings back beside \`enabledPlugins\`, and commit.`;
      return true;
    }
    if (enabled(valueOf(parse(repo.read(SHARED)))).includes(SETUP)) return `\`${SHARED}\` turns on \`${SETUP}\`, but the commit doesn't yet. Commit \`${SHARED}\` (${SHARE_STEP}).`;
    const reason = kitReason(committedText(repo, KIT));
    if (!reason) {
      const now = kitReason(repo.read(KIT));
      if (now) return `\`${KIT}\` says why the team keeps \`claude-code-setup\` to you, but the commit doesn't hold it yet. Commit \`${KIT}\` (${SHARE_STEP}).`;
      if (now === 0 || reason === 0) {
        const at = (repo.read(KIT) ?? '').split(/\r?\n/).findIndex((l) => /claude-code-setup/i.test(l)) + 1;
        return `\`${KIT}\` line ${at} names \`claude-code-setup\` but doesn't say why the team doesn't share it. Say why on that line, then commit \`${KIT}\` (${SHARE_STEP}).`;
      }
      return `The committed \`${SHARED}\` shares no plugin, and \`${KIT}\` doesn't say why. Share \`${SETUP}\` with project scope and commit \`${SHARED}\`, or write in \`${KIT}\` why the team doesn't share it and commit that (${SHARE_STEP}).`;
    }
    if (!enabled(valueOf(parse(repo.readAny(LOCAL)))).includes(SETUP)) return `\`${KIT}\` says the team keeps \`claude-code-setup\` to you, but your local settings, \`${LOCAL}\`, don't turn it on. Install it from its panel with local scope, as at Your turn step 2.`;
    return true;
  },
};

/** @type {Item} */
const trial = {
  text: 'the code intelligence plugin is on at local scope here, and on for no teammate',
  local: true,
  check(repo) {
    const local = parse(repo.readAny(LOCAL));
    if (local && 'error' in local) return `\`${LOCAL}\` is not valid JSON: ${local.error}. Install the plugin again from its panel, local scope (${TRIAL_STEP}).`;
    const trials = enabled(valueOf(local)).filter((id) => LSP.test(id));
    if (!trials.length) return `Your local settings, \`${LOCAL}\`, turn on no code intelligence plugin. Install \`typescript-lsp\` for you, in this repository only: local scope (${TRIAL_STEP}).`;
    const sharedIds = [...new Set([...enabled(valueOf(parse(committedText(repo, SHARED)))), ...enabled(valueOf(parse(repo.read(SHARED))))])];
    const leaked = trials.filter((id) => sharedIds.includes(id));
    if (leaked.length) return `\`${leaked[0]}\` is turned on in \`${SHARED}\`, so every teammate gets your trial. Take it out of \`enabledPlugins\` there, and commit.`;
    if (repo.trackedAny(LOCAL)) return `\`${LOCAL}\` is committed, so your trial reaches the team. Take it out of Git with \`git rm --cached\`, and commit: Claude Code keeps it out of Git for you.`;
    return true;
  },
};

/** @type {Item[]} */
export const items = [callers, shared, trial];
