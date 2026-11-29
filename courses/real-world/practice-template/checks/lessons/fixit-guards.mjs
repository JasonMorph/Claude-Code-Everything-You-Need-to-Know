// @ts-check
// Fix-It's guard runner and path rules, which its i-capstone Check still
// imports through i-4.mjs while that Lesson is Fix-It's: rules are matched
// the way Claude Code matches them, on paths below fixit/, and hooks are
// run, as Claude Code runs them before an Edit or a Write, on test tool
// calls. The real-world i-4 no longer uses them; the builder who replaces
// i-capstone deletes this file and i-4.mjs's re-export of it.
import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { findBash } from '../stub-claude.mjs';
/** @import { Repo } from '../repo.mjs' */

// A rule's tool and its parenthesised specifier, if any.
/** @param {string} rule */
function parseRule(rule) {
  const m = rule.trim().match(/^([\w-]+)(?:\(([\s\S]*)\))?$/);
  return m ? { tool: /** @type {string} */ (m[1]), spec: m[2] } : null;
}

// A gitignore-style pattern as a regular expression over a path below
// fixit/: `**/` matches any folders, `**` anything, `*` and `?` within one
// name.
/** @param {string} pattern */
function globSource(pattern) {
  let out = '';
  for (let i = 0; i < pattern.length; i += 1) {
    const c = /** @type {string} */ (pattern[i]);
    if (c === '*' && pattern[i + 1] === '*') {
      if ((i === 0 || pattern[i - 1] === '/') && pattern[i + 2] === '/') {
        out += '(?:.*/)?';
        i += 2;
      } else {
        out += '.*';
        i += 1;
      }
    } else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return out;
}

// Whether a Read or Edit rule's path covers `path`, a path below fixit/,
// with the permissions docs' anchors: `./` and a bare path from the folder
// the session starts in, `/` from the settings file's project, `//` and `~/`
// outside it. A bare name with no slash matches at any depth; a folder
// covers what is under it.
/** @param {string} spec @param {string} path */
export function covers(spec, path) {
  const raw = spec.trim();
  if (raw.startsWith('//') || raw.startsWith('~')) return false;
  const anchored = raw.startsWith('./') || raw.startsWith('/');
  const p = raw.replace(/^\.?\//, '').replace(/\/$/, '');
  if (!p) return true;
  const anywhere = !anchored && !p.includes('/');
  return new RegExp(`^${anywhere ? '(?:.*/)?' : ''}${globSource(p)}(?:/.*)?$`).test(path);
}

// The first rule of `list` for `tool` that covers `path`: a bare tool name
// covers every path.
/** @param {string[]} list @param {string} tool @param {string} path */
export function ruleFor(list, tool, path) {
  return list.find((rule) => {
    const r = parseRule(rule);
    if (!r || r.tool !== tool) return false;
    return r.spec === undefined || covers(r.spec, path);
  });
}

// Whether a hook matcher fires for `tool`, read as Claude Code reads it
// (hooks reference, "Matcher patterns"): none, `""` or `"*"` fire for every
// tool, a list of names split on `|` or `,` fires for those names exactly,
// anything else is a regular expression.
/** @param {unknown} matcher @param {string} tool */
export function fires(matcher, tool) {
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
export function hooksOf(value) {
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

const fixitDir = (/** @type {Repo} */ repo) => join(repo.dir, 'fixit').replace(/\\/g, '/');

// A test tool call as Claude Code hands it to a PreToolUse hook, on `path`
// below fixit/; UNREADABLE is input a guard can't make sense of.
/** @param {Repo} repo @param {'Write' | 'Edit'} tool @param {string} path @param {string} text */
export function call(repo, tool, path, text) {
  const dir = fixitDir(repo);
  const file_path = `${dir}/${path}`;
  return JSON.stringify({
    session_id: 'check',
    hook_event_name: 'PreToolUse',
    cwd: dir,
    tool_name: tool,
    tool_input: tool === 'Edit' ? { file_path, old_string: '**Questions:**', new_string: text } : { file_path, content: text },
  });
}
export const UNREADABLE = '{"tool_name": "Write", "tool_in';

const sq = (/** @type {string} */ s) => `'${s.replace(/'/g, `'\\''`)}'`;

// Each check run's hook results, by repository, hook and input: Questerm
// serves a check's process calls by replaying it, so each runs once.
/** @type {WeakMap<Repo, Map<string, { exit: number | null, stderr: string }>>} */
const runs = new WeakMap();

// Runs `hook` with `input` on stdin, as Claude Code runs a command hook: the
// shell form through bash, the exec form (`args`) with
// `${CLAUDE_PROJECT_DIR}` filled in and no shell, in fixit/, with
// CLAUDE_PROJECT_DIR set. On Windows it runs with Git Bash, as runStubbed
// does. A hook that can't start or times out has a null exit.
/** @param {Repo} repo @param {Hook} hook @param {string} input */
export function run(repo, hook, input) {
  const dir = fixitDir(repo);
  const key = JSON.stringify([hook.command, hook.args, input]);
  const seen = runs.get(repo) ?? new Map();
  runs.set(repo, seen);
  const done = seen.get(key);
  if (done) return done;
  const fill = (/** @type {string} */ s) => s.replace(/\$\{CLAUDE_PROJECT_DIR\}|\$CLAUDE_PROJECT_DIR\b/g, dir);
  const line = hook.args ? [hook.command, ...hook.args].map((w) => sq(fill(w))).join(' ') : hook.command;
  const r = spawnSync(findBash() ?? 'bash', ['-c', line], {
    cwd: dir,
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
    input,
    encoding: 'utf8',
    timeout: 10_000,
  });
  const out = { exit: r.error ? null : r.status, stderr: r.stderr ?? '' };
  seen.set(key, out);
  return out;
}

// Whether Claude Code blocks the call after `hook` ran: exit 2 always, any
// other failure only when the hook fails closed.
/** @param {Hook} hook @param {{ exit: number | null }} r */
export const blocks = (hook, r) => r.exit === 2 || (r.exit !== 0 && hook.block);

/** @param {Repo} repo @param {Hook[]} hooks @param {string} input */
export const blockedBy = (repo, hooks, input) => hooks.filter((h) => blocks(h, run(repo, h, input)));

// The script a hook command runs, below fixit/, when it is one of the
// project's own: `"$CLAUDE_PROJECT_DIR"/.claude/hooks/x.sh` and
// `./.claude/hooks/x.sh` are `.claude/hooks/x.sh`.
/** @param {Hook} hook */
function scriptOf(hook) {
  const words = [hook.command, ...(hook.args ?? [])].flatMap((w) => w.split(/\s+/));
  const path = words
    .map((w) => w.replace(/["']/g, '').replace(/^\$\{?CLAUDE_PROJECT_DIR\}?\/?/, '').replace(/^\.\//, ''))
    .find((w) => w.startsWith('.claude/'));
  return path ?? null;
}

// Why Claude Code can't run one of `hooks`, or null when it can: a script
// of the project's that is missing or not executable.
/** @param {Repo} repo @param {Hook[]} hooks */
export function unrunnable(repo, hooks) {
  for (const hook of hooks) {
    const script = scriptOf(hook);
    if (!script) continue;
    let mode;
    try {
      mode = statSync(join(repo.dir, 'fixit', script)).mode;
    } catch {
      return `Your settings run \`${script}\`, but there's no such file in \`fixit/\`. Ask Claude to write it, or fix the path in the settings.`;
    }
    if (process.platform !== 'win32' && (mode & 0o111) === 0) return `\`${script}\` isn't executable, so Claude Code can't run it. Ask Claude to make it executable (\`chmod +x\`).`;
  }
  return null;
}

