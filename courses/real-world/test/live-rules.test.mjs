// The rules that keep this course playable in the Local app, where the
// Learner runs their own Claude Code in a real terminal and the app collects
// nothing (validation map, section 4):
//   - A Check never runs `claude`, never reads outside the lesson folder
//     (the Learner's home, `~/.claude`), never uses the network (`gh`, a
//     registry, a fetch), never copies a `.env` file, and runs the project's
//     own code only through project-copy.mjs, never with the app's whole
//     environment.
//   - An item that starts a process (other than git) is listed in its
//     lesson's `slow`, so the app runs it only when the Learner asks, never
//     on the 2-second poll.
//   - A step file never narrates a mistake Claude made as a fact (an ask's
//     premise), and an expect on a Claude step never says what Claude will
//     answer: live Claude may do otherwise.
//   - A lesson page never says the course is simulated (Questerm's words),
//     and has no "On your own computer" section: the Learner is on it.
// ALLOWED lists what the lesson rewrites (ticket L10) still have to fix,
// rule by rule; a second test fails on any entry that no longer applies, so
// the list only shrinks, and ends empty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';
import { layOrigin } from '../practice-template/origin/lay-origin.mjs';

const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/host/src/inert-names.ts')).href);
const manifest = JSON.parse(readFileSync(join(COURSE, 'course/manifest.json'), 'utf8'));
const LESSONS = manifest.lessons.map((/** @type {{ id: string }} */ l) => l.id);
const CHECKS = join(COURSE, 'practice-template/checks/lessons');

/**
 * What the rewrites still have to fix: `lesson:rule` pairs. Rules: claude,
 * home, network, env-copy, whole-env, raw-spawn, spawn-not-slow, premise,
 * narrated,
 * page-words.
 * @type {Set<string>}
 */
const ALLOWED = new Set([
  'b-2:page-words',
  'b-2:premise',
  'b-6:page-words',
  'b-6:premise',
  'b-4:page-words',
  'b-4:premise',
  'b-5:page-words',
  'b-capstone:page-words',
  'b-3:page-words',
  'i-2:page-words',
  'i-2:premise',
  'i-1:page-words',
  'i-1:premise',
  'i-4:page-words',
  'i-4:premise',
  'i-6:page-words',
  'i-7:page-words',
  'i-capstone:page-words',
  'i-3:page-words',
  'i-5:page-words',
  'a-2:page-words',
  'a-2:premise',
  'a-8:page-words',
  'a-8:premise',
  'a-7:page-words',
  'a-9:narrated',
  'a-9:page-words',
  'a-9:premise',
  'a-6:page-words',
  'a-capstone:network',
  'a-capstone:page-words',
  'a-capstone:raw-spawn',
  'a-1:page-words',
  'a-3:page-words',
  'a-4:page-words',
]);

/** @type {Map<string, string[]>} lesson:rule to what was found */
const found = new Map();
/** @param {string} lesson @param {string} rule @param {string} what */
const flag = (lesson, rule, what) => {
  const key = `${lesson}:${rule}`;
  found.set(key, [...(found.get(key) ?? []), what]);
};

// --- The Checks, read as text ---

const SPAWN = String.raw`(?<![\w.])(?:runCommand|spawn(?:Sync)?|exec(?:File)?(?:Sync)?)\(\s*`;
const STATIC = [
  { rule: 'claude', re: new RegExp(`${SPAWN}['"]claude['"]|@anthropic-ai/claude-code`) },
  { rule: 'home', re: /\bhomedir\(|process\.env\.HOME\b|process\.env\.CLAUDE_CONFIG_DIR|\.claude\/projects|installed_plugins/ },
  { rule: 'network', re: new RegExp(`${SPAWN}['"](?:gh|curl|wget|npx|bunx)['"]|\\bfetch\\(|['"]node:(?:https?|net)['"]|['"]npm['"],\\s*\\[\\s*['"](?:install|ci|view)['"]`) },
  { rule: 'env-copy', re: /\bcpSync\(\s*repo\.dir\b/ },
  { rule: 'whole-env', re: /\.\.\.process\.env\b/, unless: /['"]git['"]/ },
  // Project code runs through project-copy.mjs (runProjectCode, projectSpawn, runNodeTests).
  { rule: 'raw-spawn', re: new RegExp(`${SPAWN}(?!['"]git['"])`), unless: /^\s*(?:export )?(?:async )?function\b/ },
];

/** The lesson a Check module belongs to, or null for a shared module. @param {string} file */
const lessonOf = (file) => {
  const id = file.replace(/(?:-run)?\.mjs$/, '');
  return LESSONS.includes(id) ? id : null;
};

for (const file of readdirSync(CHECKS).filter((f) => f.endsWith('.mjs') && f !== 'project-copy.mjs')) {
  const lesson = lessonOf(file) ?? `shared/${file}`;
  const lines = readFileSync(join(CHECKS, file), 'utf8').split('\n');
  lines.forEach((line, i) => {
      if (/^\s*(?:\/\/|\*|\/\*)/.test(line)) return;
      for (const { rule, re, unless } of STATIC) {
        if (!re.test(line) || unless?.test(line)) continue;
        // A run the module sandboxes itself (a stub `claude`, a home and config of its own) says so on the line before.
        if (rule === 'raw-spawn' && /live-rules: sandboxed/.test(lines[i - 1] ?? '')) continue;
        flag(lesson, rule, `${file}:${i + 1}`);
      }
    });
}

// --- Each item run on the lesson's start and on its solution ---

const checks = layChecks();
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);

/** @type {string[] | null} the commands started while an item runs */
let started = null;
const SPAWNERS = /** @type {const} */ (['spawnSync', 'execFileSync', 'execSync', 'spawn', 'execFile', 'exec']);
for (const name of SPAWNERS) {
  const real = childProcess[name];
  // @ts-ignore: wrapped for the run's own record only
  childProcess[name] = function (/** @type {unknown[]} */ ...args) {
    const [command, rest] = args;
    const words = typeof command === 'string' && (name === 'execSync' || name === 'exec' || (rest && !Array.isArray(rest) && /** @type {any} */ (rest).shell)) ? command.trim().split(/\s+/) : [String(command)];
    started?.push(basename(words[0] ?? ''));
    return real.apply(this, args);
  };
}
syncBuiltinESMExports();

// Nothing this file runs reaches the Learner's tools, home or the network:
// a hook or script a solution commits (a-4's pre-commit review) would
// otherwise start the real Claude Code. `claude` answers as a clean review;
// the others refuse.
const SANDBOX = mkdtempSync(join(tmpdir(), 'live-rules-sandbox-'));
const BIN = join(SANDBOX, 'bin');
mkdirSync(BIN);
mkdirSync(join(SANDBOX, 'home'));
const CLEAN_REVIEW = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, num_turns: 1, result: '{"findings":[]}', structured_output: { findings: [] } });
writeFileSync(join(BIN, 'claude'), `#!/bin/sh\ncase " $* " in *" --version "*) echo "0.0.0 (stub)"; exit 0;; esac\ncat > /dev/null\necho '${CLEAN_REVIEW}'\n`);
for (const name of ['gh', 'npx', 'curl', 'wget']) writeFileSync(join(BIN, name), `#!/bin/sh\necho "${name} isn't run by live-rules.test.mjs" >&2\nexit 1\n`);
for (const name of readdirSync(BIN)) chmodSync(join(BIN, name), 0o755);
process.env.PATH = `${BIN}:${process.env.PATH}`;
process.env.HOME = join(SANDBOX, 'home');
delete process.env.CLAUDE_CONFIG_DIR;

const gitEnv = { ...process.env, GIT_AUTHOR_NAME: 'Practice Learner', GIT_AUTHOR_EMAIL: 'learner@example.invalid', GIT_COMMITTER_NAME: 'Practice Learner', GIT_COMMITTER_EMAIL: 'learner@example.invalid', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
delete gitEnv.NODE_TEST_CONTEXT;

/** @param {string} dir */
function restoreNames(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    let name = entry.name;
    if (Object.hasOwn(RESTORE, name)) {
      renameSync(join(dir, name), join(dir, RESTORE[name]));
      name = RESTORE[name];
    }
    if (entry.isDirectory()) restoreNames(join(dir, name));
  }
}

/** Lays lesson `id`'s start as the app does: its files, live names, one commit, and its origin where it has one. @param {string} id */
function layStart(id) {
  const dir = mkdtempSync(join(tmpdir(), `live-rules-${id}-`));
  cpSync(join(COURSE, 'practice-template/lessons', id, 'project'), dir, { recursive: true });
  restoreNames(dir);
  const git = (/** @type {string[]} */ ...args) => childProcess.execFileSync('git', args, { cwd: dir, env: gitEnv, stdio: 'pipe' });
  git('-c', 'init.defaultBranch=main', 'init', '-q');
  git('add', '-A');
  git('commit', '-q', '--no-verify', '-m', 'Start from the practice template');
  layOrigin(dir, join(COURSE, 'practice-template/lessons', id), gitEnv);
  return dir;
}

/** @type {Map<string, string>} */
const replayErrors = new Map();
const OUTSIDE = /(?:^|[;&|(]\s*|\$\(\s*)(?:(?:npm|pnpm|yarn)\s+(?:install|i|add|ci)\b|gh\s|curl\s|wget\s|npx\s|claude\s)/m;

/** Runs lesson `id`'s solution in `dir`, if it has one; whether it ran. @param {string} id @param {string} dir */
function solve(id, dir) {
  const source = join(COURSE, 'solutions', id);
  if (!existsSync(join(source, 'steps.sh'))) return false;
  // A solution that installs packages or uses GitHub would change this
  // machine or reach the network: it is never run here.
  const outside = OUTSIDE.exec(readFileSync(join(source, 'steps.sh'), 'utf8').replace(/^\s*#.*$/gm, ''));
  if (outside) {
    replayErrors.set(id, `not replayed: it runs ${outside[0].trim()}`);
    return false;
  }
  const solution = mkdtempSync(join(tmpdir(), `live-rules-solution-${id}-`));
  try {
    cpSync(source, solution, { recursive: true, filter: (p) => p !== join(source, 'steps.sh') });
    restoreNames(solution);
    // Belt and braces: npm, if a solution reaches it anyway, installs offline into the solution's folder.
    const env = { ...gitEnv, SOLUTION: solution, COPY: dir, npm_config_prefix: join(solution, '.npm-prefix'), npm_config_offline: 'true' };
    childProcess.execFileSync('sh', [join(source, 'steps.sh')], { cwd: dir, env, stdio: 'pipe' });
    return true;
  } catch (error) {
    replayErrors.set(id, `${/** @type {any} */ (error).stderr ?? error}`.trim().split('\n').slice(-3).join(' / '));
    return false;
  } finally {
    rmSync(solution, { recursive: true, force: true });
  }
}

/** The non-git commands each item starts, by index, on `dir`. @param {any[]} items @param {string} dir */
async function spawnsOf(items, dir) {
  const repo = openRepo(dir);
  /** @type {Set<number>} */
  const spawning = new Set();
  /** @type {Set<string>} */
  const commands = new Set();
  for (const [index, item] of items.entries()) {
    started = [];
    try {
      await item.check(repo);
    } catch {
      // An item that throws is the lesson tests' business.
    }
    const others = started.filter((c) => c !== 'git');
    started = null;
    if (others.length) spawning.add(index);
    for (const c of others) commands.add(c);
  }
  return { spawning, commands };
}

/** @type {Map<string, { slow: number[], spawning: number[], commands: string[], solved: boolean }>} */
const runs = new Map();
for (const lesson of manifest.lessons) {
  const module = await import(pathToFileURL(join(checks, 'lessons', `${lesson.id}.mjs`)).href);
  const dir = layStart(lesson.id);
  try {
    const before = await spawnsOf(module.items, dir);
    const solved = solve(lesson.id, dir);
    const after = solved ? await spawnsOf(module.items, dir) : { spawning: new Set(), commands: new Set() };
    const spawning = [...new Set([...before.spawning, ...after.spawning])].sort((a, b) => a - b);
    const commands = [...new Set([...before.commands, ...after.commands])].sort();
    runs.set(lesson.id, { slow: lesson.slow ?? [], spawning, commands, solved });
    if (commands.includes('claude')) flag(lesson.id, 'claude', 'an item started claude');
    for (const network of ['gh', 'curl', 'wget', 'npx']) if (commands.includes(network)) flag(lesson.id, 'network', `an item started ${network}`);
    const notSlow = spawning.filter((i) => !(lesson.slow ?? []).includes(i));
    if (notSlow.length) flag(lesson.id, 'spawn-not-slow', `items ${notSlow.join(', ')} start ${commands.join(', ')} but slow is [${(lesson.slow ?? []).join(', ')}]`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
rmSync(join(checks, '..'), { recursive: true, force: true });
rmSync(SANDBOX, { recursive: true, force: true });

// --- The step files ---

const PREMISE = /\bClaude(?:'s)? (?:suggest|propos|said|gave|wrote|sides|first try|plan|review|report)/;
const HYPOTHETICAL = /\b(?:Suppose|Say|If|if)\b/;
const NARRATED = /^(?:Claude (?:says|answers|replies|reports)|Answers|Replies|Reports)\b/;

for (const id of LESSONS) {
  const text = readFileSync(join(COURSE, 'course/steps', `${id}.md`), 'utf8');
  let where = '';
  text.split('\n').forEach((line, i) => {
    if (line.startsWith('### ')) where = '';
    const kv = /^- ([a-z-]+): ?(.*)$/.exec(line);
    if (!kv) return;
    const [, key, raw] = kv;
    const value = raw.replace(/^"(.*)"$/, '$1');
    if (key === 'where') where = value;
    if (['ask', 'option', 'right', 'wrong'].includes(key) && PREMISE.test(value) && !HYPOTHETICAL.test(value)) {
      const paths = [...value.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
      if (!paths.some((p) => existsSync(join(COURSE, 'practice-template/lessons', id, 'project', p)))) flag(id, 'premise', `${id}.md:${i + 1}`);
    }
    if (key === 'expect' && /^claude/.test(where) && NARRATED.test(value) && !/^If\b/.test(value) && !/\b(?:may|might)\b/.test(value)) flag(id, 'narrated', `${id}.md:${i + 1}`);
  });
}

// --- The lesson pages ---

const PAGE_WORDS = /questerm|written in advance|practice workspace|practice terminal|practice account|simulat|in this practice|^## On your own computer/im;
for (const lesson of manifest.lessons) {
  const text = readFileSync(join(COURSE, lesson.page), 'utf8');
  text.split('\n').forEach((line, i) => {
    if (PAGE_WORDS.test(line)) flag(lesson.id, 'page-words', `${lesson.page}:${i + 1}`);
  });
}

test('the Checks and step files keep the live rules, but for what the rewrites still have to fix', () => {
  const broken = [...found].filter(([key]) => !ALLOWED.has(key)).map(([key, what]) => `${key}: ${what.join('; ')}`);
  assert.deepEqual(broken, []);
});

test('every allowance is still needed, so the list only shrinks', () => {
  assert.deepEqual([...ALLOWED].filter((key) => !found.has(key)), []);
});

// Solutions this file can't replay: i-8's has the Learner install the
// language server for good; a-capstone's pushes to GitHub until its rewrite
// gives it a practice origin (ticket L10).
const NOT_REPLAYED = new Set(['i-8', 'a-capstone']);

test('every other lesson with a solution replays it, so its items run on a solved project too', () => {
  const unsolved = [...runs].filter(([id, run]) => !run.solved && !NOT_REPLAYED.has(id) && existsSync(join(COURSE, 'solutions', id, 'steps.sh'))).map(([id]) => `${id}: ${replayErrors.get(id)}`);
  assert.deepEqual(unsolved, []);
  assert.deepEqual([...NOT_REPLAYED].filter((id) => runs.get(id)?.solved), []);
});
