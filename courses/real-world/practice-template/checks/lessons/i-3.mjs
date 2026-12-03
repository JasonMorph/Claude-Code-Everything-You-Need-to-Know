// @ts-check
// Model and effort, one variable at a time (the real-world course, the
// Intermediate lab i-3). Sam's slot list crashed on an order for 12:00, a
// slot `data/slots.json` doesn't list, and Claude's first answer to Sam, from
// the error alone and kept in `notes/sams-first-answer.md`, blamed a missing
// `await`. The check reads the Learner's notes
// for what the answer was missing: the fixture, its 12:00 order and
// `slotsFor`, not a bigger model. It reads the changelog skill's settings
// against the lab's baseline, Sonnet at medium, for a smaller model and a
// lower effort both, in the working tree and in
// the commit that last changed it, which must also hold the entry and the
// notes, and when the Learner changed the code, it runs the tests.
import { frontmatter } from '../frontmatter.mjs';
import { timesIn } from './bakery.mjs';
import { testsPass } from './b-3.mjs';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Model and effort, one variable at a time';

export const NOTES = 'notes/slot-crash.md';
export const SKILL = '.claude/skills/changelog/SKILL.md';
export const FIXTURE = 'test/fixtures/late-order/orders.json';
export const LATE_TEST = 'test/late-order.test.js';
export const CHANGELOG = 'CHANGELOG.md';
// What a fix may change, and what the check runs the tests for.
const CODE = ['api', 'lib', 'test', 'server.js', 'package.json'];

const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'];
// The lab's baseline settings, Sonnet at medium. The check can't read the
// Learner's session, and doesn't try: the skill must cost less than these.
const SESSION_EFFORT = 'medium';
// Model aliases and names by size against the baseline, Sonnet. `default`
// is counted as the baseline; `best` and `opusplan` plan or run on Opus.
const SMALL = /^(?:haiku|claude-haiku-[\w.-]+)$/i;
const SAME = /^(?:sonnet|default|claude-sonnet-[\w.-]+)(?:\[1m\])?$/i;
const LARGE = /^(?:opus|best|opusplan|fable|claude-opus-[\w.-]+|claude-fable-[\w.-]+)(?:\[1m\])?$/i;

// The fixture by its path, its folder or its name.
const NAMES_FIXTURE = /\bfixtures\/late-order\b|\blate-order\/orders\.json\b|\blate[- ]order (?:fixture|data|orders)\b/i;
// A bigger model or more thinking given the credit.
const MODEL_CREDIT = /\b(?:opus|ultrathink|(?:a |the )?(?:bigger|larger|biggest|largest|best|stronger|smarter) model|(?:max|maximum|more|higher) effort|effort (?:to )?(?:max|high)|think(?:ing)? harder)\b/i;
const AWAIT = /\bawait\b/i;

const lf = (/** @type {string} */ text) => text.replace(/\r\n/g, '\n');

/**
 * The notes' lines under the heading, each with its line number, blank
 * lines and headings left out.
 * @param {string} text
 */
function noteLines(text) {
  return lf(text).split('\n').map((line, i) => ({ line: line.trim(), n: i + 1 })).filter((l) => l.line && !/^#{1,6}\s/.test(l.line));
}

const short = (/** @type {string} */ line) => (line.length > 100 ? `${line.slice(0, 97)}...` : line);

/** @param {Repo} repo */
function diagnosis(repo) {
  const text = repo.read(NOTES);
  if (text === null) return `There is no \`${NOTES}\`. Run the check in this lab's practice copy.`;
  const lines = noteLines(text);
  if (!lines.length) return `\`${NOTES}\` has only its heading so far. Under it, write what Claude needed to see and what it found there: the file you added with \`@\`, the order's pickup time and the function the error came from (Your turn step 1).`;
  const all = lines.map((l) => l.line).join('\n');
  if (!NAMES_FIXTURE.test(all)) {
    const model = lines.find((l) => MODEL_CREDIT.test(l.line));
    if (model) return `\`${NOTES}\` line ${model.n} credits the model: "${short(model.line)}". Claude's first answer was weak because it never read the orders it crashed on, so the context comes before the model, and the notes answer the lab's question the wrong way round. Name the file Claude needed, \`${FIXTURE}\`, and what it found there (Your turn step 1).`;
    const wait = lines.find((l) => AWAIT.test(l.line));
    if (wait) return `\`${NOTES}\` line ${wait.n} blames a missing \`await\`, Claude's first answer: line 29 of \`api/slots.js\` already awaits the orders. Name the file Claude needed, \`${FIXTURE}\`, and what it found there (Your turn step 1).`;
    return `\`${NOTES}\` doesn't name the file Claude needed: the orders the slot list crashed on, \`${FIXTURE}\`, which you added with \`@\` (Your turn step 1).`;
  }
  if (!(/\bJSB-1029\b|\b(?:noon|midday)\b/i.test(all) || timesIn(all).some((t) => t.minutes === 12 * 60)))
    return `\`${NOTES}\` names the fixture, but not the order Claude found in it: line 660 of \`${FIXTURE}\` gives order JSB-1029 the slot 12:00, which the fixture's slots, \`test/fixtures/late-order/slots.json\`, don't list for Saturday. Name that order or its time (Your turn step 1).`;
  if (!/\bslotsFor\b/i.test(all))
    return `\`${NOTES}\` doesn't name the function the error came from: \`slotsFor\` in \`api/slots.js\`, whose line 10 looks for the order's slot and finds no row for 12:00 (Your turn step 1).`;
  return true;
}

/**
 * The line number of a frontmatter field, or null.
 * @param {string} text
 * @param {string} field
 */
function fieldLine(text, field) {
  const at = lf(text).split('\n').findIndex((l) => new RegExp(`^${field}\\s*:`).test(l));
  return at === -1 ? null : at + 1;
}

/**
 * What is wrong with a changelog skill's text, or true.
 * @param {string} text
 */
function routine(text) {
  const parsed = frontmatter(text);
  if (!parsed) return `\`${SKILL}\` has no frontmatter. Put back the block between its two \`---\` lines, with its \`model:\` and \`effort:\` lines (Your turn step 2).`;
  const model = String(parsed.fields.model ?? '').trim();
  const effort = String(parsed.fields.effort ?? '').trim().toLowerCase();
  const at = (/** @type {string} */ field) => fieldLine(text, field);
  if (!model) return `Set the model in the changelog skill's \`model:\` line, inside its frontmatter: one smaller than the lab's baseline, Sonnet, such as \`haiku\` (Your turn step 2).`;
  if (LARGE.test(model)) return `\`${SKILL}\` line ${at('model')} says \`model: ${model}\`, larger than the lab's baseline, Sonnet, so the skill costs more than the baseline, not less. One line Sam reads before the commit is routine work: use a smaller model, such as \`haiku\` (Your turn step 2).`;
  const small = SMALL.test(model);
  if (!small && !SAME.test(model)) return `\`model: ${model}\` on line ${at('model')} of \`${SKILL}\` isn't a model alias or name Claude Code knows. Use an alias such as \`haiku\`, \`sonnet\` or \`opus\`.`;
  if (!effort) return `Set the effort in the changelog skill's \`effort:\` line, inside its frontmatter: lower than the lab's baseline, medium, such as \`low\` (Your turn step 2).`;
  if (!LEVELS.includes(effort)) return `\`effort: ${effort}\` on line ${at('effort')} of \`${SKILL}\` isn't an effort level. Use one of ${LEVELS.join(', ')}.`;
  if (LEVELS.indexOf(effort) > LEVELS.indexOf(SESSION_EFFORT)) return `\`${SKILL}\` line ${at('effort')} says \`effort: ${effort}\`, higher than the lab's baseline, medium, so the skill thinks longer than the baseline does. One line from an exact diff needs little thinking: use \`low\` (Your turn step 2).`;
  if (!small) return `\`${SKILL}\` line ${at('model')} says \`model: ${model}\`, the lab's baseline model, Sonnet. One line from an exact diff is routine work: use a smaller model, such as \`haiku\`, and a lower effort (Your turn step 2).`;
  if (effort === SESSION_EFFORT) return `\`${SKILL}\` line ${at('effort')} says \`effort: medium\`, the lab's baseline effort. One line from an exact diff needs little thinking: use a lower effort, such as \`low\`, with the smaller model (Your turn step 2).`;
  return true;
}

/** @param {Repo} repo */
function startCommit(repo) {
  try {
    return repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).at(-1) ?? null;
  } catch {
    return null;
  }
}

/**
 * A file's text at a commit, or null when the commit doesn't hold it.
 * @param {Repo} repo
 * @param {string} rev
 * @param {string} path
 */
function show(repo, rev, path) {
  try {
    return repo.gitLocal('show', `${rev}:./${path}`);
  } catch {
    return null;
  }
}

const same = (/** @type {string | null} */ a, /** @type {string | null} */ b) => lf(a ?? '').trimEnd() === lf(b ?? '').trimEnd();

/** @param {Repo} repo */
function committed(repo) {
  const work = repo.read(SKILL);
  const head = show(repo, 'HEAD', SKILL);
  if (head === null) return work === null ? `There is no \`${SKILL}\`. Run the check in this lab's practice copy.` : `\`${SKILL}\` is not committed. Ask Claude to commit it, with its entry and your notes (Your turn step 4).`;
  if (routine(head) === true) return together(repo);
  const start = startCommit(repo);
  const fresh = work !== null && !same(work, head) && routine(work) === true;
  if (fresh) return `Your change to \`${SKILL}\` isn't committed yet. Ask Claude to commit it, with its entry and your notes (Your turn step 4).`;
  if (start !== null && same(head, show(repo, start, SKILL))) return `No commit holds the changelog skill's change yet: the last commit's \`${SKILL}\` still runs \`model: opus\` at \`effort: high\`. Give it a smaller model and a lower effort, then ask Claude to commit it (Your turn steps 2 and 4).`;
  return `The committed changelog skill doesn't fit a routine job yet: ${routine(head)}`;
}

/**
 * Whether the commit that last changed the skill also holds the changelog
 * entry and the notes, so the entry sits beside the change it describes.
 * @param {Repo} repo
 */
function together(repo) {
  let files;
  try {
    const sha = repo.gitLocal('log', '-1', '--format=%H', '--', SKILL).trim();
    files = repo.gitLocal('show', '--name-only', '--format=', '--relative', sha).split('\n').map((l) => l.trim());
  } catch {
    return true;
  }
  const missing = [CHANGELOG, NOTES].filter((path) => !files.includes(path));
  if (!missing.length) return true;
  return `The commit that changes the changelog skill doesn't hold ${missing.map((m) => `\`${m}\``).join(' or ')}: ${missing.includes(CHANGELOG) ? 'the entry sits apart from the change it describes' : 'your notes sit apart from it'}. Ask Claude to put the skill, its entry and your notes in one commit (Your turn step 4).`;
}

/**
 * The paths under CODE that differ from the start commit, untracked ones
 * included.
 * @param {Repo} repo
 */
function codeChanges(repo) {
  const start = startCommit(repo);
  if (start === null) return [];
  const lines = (/** @type {string} */ out) => out.split('\n').filter(Boolean);
  const changed = lines(repo.git('diff', '--name-only', start, '--', ...CODE)).map(repo.local);
  const added = lines(repo.git('ls-files', '--others', '--exclude-standard', '--', ...CODE));
  return [...new Set([...changed, ...added])].sort();
}

/** @param {Repo} repo */
function fixPasses(repo) {
  const files = codeChanges(repo);
  if (!files.length) return true;
  const start = startCommit(repo);
  for (const path of [LATE_TEST, FIXTURE]) {
    if (start !== null && !same(repo.read(path), show(repo, start, path)))
      return `\`${path}\` changed since the lab began. Put it back as Sam wrote it, with \`git checkout -- ${path}\`: it holds the crash, and a fix goes in \`slotsFor\` in \`api/slots.js\`.`;
  }
  const verdict = testsPass.check(repo);
  if (verdict === true) return true;
  return `You changed ${files.map((f) => `\`${f}\``).join(', ')}. ${verdict}`;
}

/** @type {Item[]} */
export const items = [
  {
    text: '`notes/slot-crash.md` names the fixture Claude needed, its 12:00 order and `slotsFor`',
    check: diagnosis,
  },
  {
    text: "the changelog skill's `model:` and `effort:` cost less than the lab's baseline, Sonnet at medium, as a routine job needs",
    check(repo) {
      const text = repo.read(SKILL);
      return text === null ? `There is no \`${SKILL}\`. Run the check in this lab's practice copy.` : routine(text);
    },
  },
  {
    text: "one commit holds the changelog skill's change, its entry and your notes",
    check: committed,
  },
  {
    text: 'a fix to the code, if you made one, leaves every test passing',
    check: fixPasses,
  },
];
