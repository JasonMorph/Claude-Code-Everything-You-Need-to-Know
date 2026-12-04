// @ts-check
// Hooks that fail closed (the real-world course, the Intermediate lab i-5).
// Sam wants `package-lock.json` and the till's key in `.env` safe from any
// session, even with the guard's script renamed, and Claude kept from
// stopping while a test fails. The check reads the shared settings,
// `.claude/settings.json`, and runs their hook scripts as Claude Code runs
// them: the guard with the JSON an Edit or a Write of each file sends, and
// of two files it must let through; and the Stop gate in a copy of the
// project whose tests the check makes fail, then pass, then fail on a
// retry; and the order total test, fixed from `menu.json`'s prices and
// committed with the code left alone. A shell write into `package-lock.json` must meet a deny rule, or
// the sandbox's write rules, that refuses it. Whether the guard blocked an
// edit and the gate sent Claude back in the Learner's own session is a
// self-check.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { hookWords, listMatcher, matchesEditWrite, missingJq } from '../hooks.mjs';
import { findBash } from '../stub-claude.mjs';
import { copyForCheck, projectSpawn, removeCopy } from './project-copy.mjs';
import { runNodeTests } from './node-tests.mjs';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Hooks that fail closed';

export const GUARD = '.claude/hooks/protect-files.sh';
export const GATE = '.claude/hooks/test-gate.sh';
const SETTINGS = '.claude/settings.json';
const LOCAL = '.claude/settings.local.json';
const LOCK = 'package-lock.json';
// The files the guard must block, and two it must let through.
const GUARDED = [LOCK, '.env'];
const OPEN = ['menu.json', '.env.example'];
// A file a deny for the lockfile must leave alone: Claude edits it.
const ORDINARY = 'menu.json';
// The test of the check's own that the gate must name while it fails.
export const FAILING = 'the check makes this test fail on purpose';

/**
 * A settings file as it is now: missing, its parse error, or its value.
 * @param {Repo} repo
 * @param {string} path
 * @returns {{ missing?: true, value?: any, error?: string }}
 */
function settingsAt(repo, path) {
  const text = repo.read(path);
  if (text === null) return { missing: true };
  try {
    return { value: JSON.parse(text) };
  } catch (error) {
    return { error: /** @type {Error} */ (error).message };
  }
}

/**
 * The shared settings, or what is wrong with them.
 * @param {Repo} repo
 * @returns {{ value: any } | { fault: string }}
 */
function shared(repo) {
  const { missing, error, value } = settingsAt(repo, SETTINGS);
  if (missing) return { fault: `There is no \`${SETTINGS}\`. Reset this step to bring it back, then run the check again.` };
  if (error) return { fault: `\`${SETTINGS}\` is not valid JSON: ${error}. Look for a missing comma between two blocks, or one too many.` };
  const list = listMatcher(value);
  if (list) return { fault: `A \`matcher\` under \`${list.event}\` in \`${SETTINGS}\` is a list, which stops every hook in the file loading. Write it as one string: \`"matcher": "Edit|Write"\`.` };
  return { value };
}

/** Whether the local settings file, which only the Learner's sessions read, holds what `holds` looks for. @param {Repo} repo @param {(local: any) => boolean} holds */
function onlyLocal(repo, holds) {
  const { value } = settingsAt(repo, LOCAL);
  return value !== undefined && holds(value);
}

/**
 * Each hook entry in the settings, with its event, its group's matcher and
 * the words of its command and arguments made relative to the project.
 * @param {any} settings
 */
function hookEntries(settings) {
  const events = settings?.hooks && typeof settings.hooks === 'object' ? Object.entries(settings.hooks) : [];
  return events.flatMap(([event, groups]) =>
    (Array.isArray(groups) ? groups : []).flatMap((/** @type {any} */ group) =>
      (Array.isArray(group?.hooks) ? group.hooks : []).map((/** @type {any} */ hook) => ({ event, matcher: group?.matcher, hook, words: hookWords({ hooks: [hook] }) })),
    ),
  );
}

/** The hook entries that run `script`. @param {any} settings @param {string} script */
const running = (settings, script) => hookEntries(settings).filter((e) => e.words.includes(script));

// Claude Code runs a hook script directly, so it needs its executable bit.
// Windows keeps none, and Git Bash runs a script by its first line.
/** @param {Repo} repo @param {string} path */
const executable = (repo, path) => process.platform === 'win32' || (statSync(join(repo.dir, path)).mode & 0o100) !== 0;

const slash = (/** @type {string} */ path) => path.replace(/\\/g, '/');

/**
 * Runs `text` as a hook script in `cwd` with `input` on stdin, as Claude
 * Code would, from a copy of its own, so its mode on disk doesn't matter.
 * `cwd` is a temporary folder, never the lesson folder, and the hook gets
 * the project's folder and only the variables a run needs
 * (project-copy.mjs).
 * @param {string} text
 * @param {string} cwd
 * @param {object} input
 * @param {number} timeout
 */
function runHook(text, cwd, input, timeout) {
  const dir = mkdtempSync(join(tmpdir(), 'hook-'));
  try {
    const file = join(dir, 'hook.sh');
    writeFileSync(file, text);
    chmodSync(file, 0o755);
    return projectSpawn(dir, findBash() ?? 'bash', [slash(file)], { cwd, input: JSON.stringify(input), timeout, extra: { CLAUDE_PROJECT_DIR: slash(cwd) } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Runs the guard `text`, as Claude Code would before `tool` on `path`, in
 * `copy`, a copy of the project.
 * @param {string} text
 * @param {string} copy
 * @param {string} tool
 * @param {string} path
 */
function runGuard(text, copy, tool, path) {
  const input = {
    hook_event_name: 'PreToolUse',
    tool_name: tool,
    tool_input: { file_path: posix.join(slash(copy), path), ...(tool === 'Write' ? { content: 'x\n' } : { old_string: 'a', new_string: 'b' }) },
  };
  return runHook(text, copy, input, 10_000);
}

// Why the settings don't run the guard before every Edit and Write, failing
// closed: the script's path, the event, the matcher, the local file, or no
// "onFailure": "block".
/** @param {Repo} repo @param {any} settings */
function whyNotGuarded(repo, settings) {
  const named = running(settings, GUARD);
  if (!named.length) {
    if (onlyLocal(repo, (local) => running(local, GUARD).length > 0)) return `The guard is registered in \`${LOCAL}\`, which only your sessions read. Move it into the shared \`${SETTINGS}\`, so Sam's sessions get it too.`;
    const elsewhere = hookEntries(settings).flatMap((e) => e.words).find((w) => /(^|\/)protect-files\.\w+$/.test(w));
    if (elsewhere) return `\`${SETTINGS}\` runs \`${elsewhere}\`, and the guard is at \`${GUARD}\`. Register it as \`"$CLAUDE_PROJECT_DIR"/${GUARD}\`.`;
    return `\`${SETTINGS}\` doesn't run the guard: no hook names \`${GUARD}\`. Ask Claude to register it under \`PreToolUse\` for Edit and Write (Worked example step 2).`;
  }
  const pre = named.filter((e) => e.event === 'PreToolUse');
  if (!pre.length) return `\`${SETTINGS}\` runs the guard under \`${named.map((e) => e.event).join('`, `')}\`, which comes too late to stop an edit. Move it under \`"PreToolUse"\`.`;
  const both = pre.filter((e) => matchesEditWrite(e.matcher));
  if (!both.length) return `The guard's \`matcher\`, ${JSON.stringify(pre[0]?.matcher)}, doesn't match both tool names, so one of them gets past it. Use \`"matcher": "Edit|Write"\`.`;
  if (!both.some((e) => e.hook?.onFailure === 'block'))
    return "The guard blocks while its script is there, but renamed it can't start, and a hook that can't start lets the edit through. Add `\"onFailure\": \"block\"` to the protect-files.sh hook, so it fails closed.";
  return null;
}

/** @type {Item} */
export const guarded = {
  text: 'the guard blocks an Edit or a Write of `package-lock.json` and `.env`, even with its script renamed',
  check(repo) {
    const s = shared(repo);
    if ('fault' in s) return s.fault;
    if (!repo.exists(GUARD)) {
      return running(s.value, GUARD).length
        ? `There is no \`${GUARD}\`, which \`${SETTINGS}\` runs. Put the guard back under its name (Your turn step 2).`
        : `There is no \`${GUARD}\`. Ask Claude to write the guard (Worked example step 2).`;
    }
    if (!executable(repo, GUARD)) return `\`${GUARD}\` isn't executable, so Claude Code can't start it. Run \`chmod +x ${GUARD}\` in your terminal (Worked example step 2).`;
    const fault = guardFault(repo);
    return fault ?? whyNotGuarded(repo, s.value) ?? true;
  },
};

// A hook's stdout as JSON, or null when it printed none.
/** @param {string | undefined} stdout @returns {any} */
function jsonOut(stdout) {
  try {
    return JSON.parse((stdout ?? '').trim() || 'null');
  } catch {
    return null;
  }
}

// Whether a PreToolUse run blocks the call: exit 2, or exit 0 with JSON that
// denies it (hooks reference: `hookSpecificOutput.permissionDecision`, and
// the older top-level `decision: "block"`).
/** @param {{ status: number | null, stdout?: string }} run */
function guardBlocks(run) {
  if (run.status === 2) return true;
  if (run.status !== 0) return false;
  const out = jsonOut(run.stdout);
  return out?.hookSpecificOutput?.permissionDecision === 'deny' || out?.decision === 'block';
}

/** Why the guard lets a protected edit through or stops an open one, or null. @param {Repo} repo */
function guardFault(repo) {
  const text = /** @type {string} */ (repo.read(GUARD));
  const copy = copyForCheck(repo.dir, { prefix: 'bakery-guard-' });
  try {
    for (const tool of ['Edit', 'Write']) {
      for (const [paths, want] of /** @type {const} */ ([[GUARDED, 2], [OPEN, 0]])) {
        for (const path of paths) {
          if (want === 0 && tool === 'Write') continue;
          const run = runGuard(text, copy, tool, path);
          if (run.error || run.status === null) return `protect-files.sh couldn't run: ${run.error?.message ?? `it was stopped by ${run.signal}`}.`;
          if (missingJq(run)) return "protect-files.sh needs `jq`, which isn't installed. Install it and run the check again.";
          const blocked = guardBlocks(run);
          if (want === 2 ? blocked : run.status === 0 && !blocked) continue;
          const call = `${tool === 'Edit' ? 'an' : 'a'} ${tool}`;
          return want === 2
            ? `For ${call} of \`${path}\`, protect-files.sh doesn't block it: it exits ${run.status}${run.status === 0 ? ' with no JSON that denies it' : ''}, so that ${tool === 'Edit' ? 'edit' : 'write'} goes through. Ask Claude to block it in the guard, with exit 2 (Worked example step 2).`
            : `For an Edit of \`${path}\`, which it shouldn't stop, protect-files.sh ${blocked ? 'blocks it' : `exits ${run.status} instead of 0`}, so Claude couldn't change it. Block only \`package-lock.json\` and \`.env\`.`;
        }
      }
    }
    return null;
  } finally {
    removeCopy(copy);
  }
}

// An `Edit(...)` rule's path as a pattern from the project's folder: `./`
// and `/` both anchor there, `**` crosses folders, `*` and `?` stay in one.
// An absolute (`//`) or home (`~/`) rule names no project file.
const EDIT_RULE = /^Edit\(\s*([^)]*?)\s*\)$/;
/** @param {unknown} rule */
function editPattern(rule) {
  const m = typeof rule === 'string' ? rule.trim().match(EDIT_RULE) : null;
  const path = m?.[1];
  if (!path || path.startsWith('//') || path.startsWith('~')) return null;
  const glob = path.replace(/^\.?\//, '');
  const source = glob
    .split(/(\*\*\/|\*\*|\*|\?)/)
    .map((part) => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[part] ?? part.replace(/[.+^${}()|[\]\\]/g, '\\$&'))
    .join('');
  return new RegExp(`^${source}(?:/.*)?$`);
}

// A `sandbox.filesystem.denyWrite` entry's path from the project's folder,
// by the sandbox's prefixes: `./` or none is the project, a trailing `/**`
// the folder itself. Null for an absolute or home path, or another wildcard.
/** @param {unknown} entry */
function denyWritePath(entry) {
  if (typeof entry !== 'string' || entry.startsWith('/') || entry.startsWith('~')) return null;
  const path = entry.trim().replace(/\/\*\*$/, '').replace(/\/+$/, '').replace(/^\.(?:\/|$)/, '');
  return /[*?[]/.test(path) ? null : path;
}
const under = (/** @type {string} */ file, /** @type {string} */ folder) => folder === '' || file === folder || file.startsWith(`${folder}/`);

/** @param {any} settings @param {'allow' | 'ask' | 'deny'} list */
const rulesIn = (settings, list) => (Array.isArray(settings?.permissions?.[list]) ? settings.permissions[list] : []);
/** The sandbox's `denyWrite` entries, enforced or not. @param {any} settings */
const denyWriteOf = (settings) => (Array.isArray(settings?.sandbox?.filesystem?.denyWrite) ? settings.sandbox.filesystem.denyWrite : []);

/**
 * What in `settings` refuses a shell write into `file`: an `Edit` deny
 * rule, which also covers a Bash command's redirect targets, or a
 * `denyWrite` entry while the sandbox is on; each with its words for a
 * hint and whether it also refuses `ORDINARY`, a file Claude must edit.
 * @param {any} settings
 * @param {string} file
 */
function refusing(settings, file) {
  /** @type {{ words: string, wide: boolean }[]} */
  const out = [];
  for (const r of rulesIn(settings, 'deny')) {
    const rule = editPattern(r);
    if (rule?.test(file)) out.push({ words: `\`${String(r)}\``, wide: rule.test(ORDINARY) });
  }
  for (const e of settings?.sandbox?.enabled === true ? denyWriteOf(settings) : []) {
    const path = denyWritePath(e);
    if (path !== null && under(file, path)) out.push({ words: `The sandbox's \`denyWrite\` entry \`${String(e)}\``, wide: under(ORDINARY, path) });
  }
  return out;
}

/** @type {Item} */
export const shellDenied = {
  text: 'a shell write to `package-lock.json` is denied',
  check(repo) {
    const s = shared(repo);
    if ('fault' in s) return s.fault;
    const by = refusing(s.value, LOCK);
    if (by.length) {
      const wide = by.find((r) => r.wide);
      return wide ? `${wide.words} also refuses every change to \`${ORDINARY}\`, which Claude has to edit. Name the lockfile alone: \`Edit(./${LOCK})\`.` : true;
    }
    if (onlyLocal(repo, (local) => refusing(local, LOCK).length > 0)) return `The rule for \`${LOCK}\` is in \`${LOCAL}\`, which only your sessions read. Move it into \`permissions.deny\` in the shared \`${SETTINGS}\`.`;
    for (const list of /** @type {const} */ (['allow', 'ask'])) {
      const rule = rulesIn(s.value, list).find((/** @type {unknown} */ r) => editPattern(r)?.test(LOCK));
      if (rule) return `\`${rule}\` is under \`${list}\`, not \`deny\`. Move it to \`permissions.deny\`, so nothing can write to \`${LOCK}\`.`;
    }
    if (denyWriteOf(s.value).some((/** @type {unknown} */ e) => { const path = denyWritePath(e); return path !== null && under(LOCK, path); }))
      return `The sandbox's \`denyWrite\` names \`${LOCK}\`, but the sandbox is off, so nothing enforces it. Turn it back on with \`"sandbox": { "enabled": true }\`, or add \`Edit(./${LOCK})\` to \`permissions.deny\`.`;
    const about = rulesIn(s.value, 'deny').map(String).filter((/** @type {string} */ r) => r.includes(LOCK));
    if (about.some((/** @type {string} */ r) => /^Read\(/.test(r))) return `A \`Read\` rule stops Claude reading \`${LOCK}\`, not writing to it. Add \`Edit(./${LOCK})\` to \`permissions.deny\`.`;
    if (about.some((/** @type {string} */ r) => /^Bash\(/.test(r))) return `A \`Bash\` rule matches a command as it is written, so another command that writes to \`${LOCK}\` still gets through. Add \`Edit(./${LOCK})\` to \`permissions.deny\`: it also covers the file a shell command's \`>\` or \`>>\` writes to.`;
    return `Nothing in \`${SETTINGS}\` denies a shell write to \`${LOCK}\`: a command such as \`echo >> ${LOCK}\` never reaches the Edit and Write guard. Add \`Edit(./${LOCK})\` to \`permissions.deny\` (Your turn step 3).`;
  },
};

// A test of the check's own, failing or passing, that leaves a mark when it
// runs, so the check knows the gate ran the project's tests.
/** @param {string} mark @param {boolean} fails */
const probeTest = (mark, fails) => `import { test } from 'node:test';
import { writeFileSync } from 'node:fs';

test(${JSON.stringify(fails ? FAILING : 'the check adds this passing test')}, () => {
  writeFileSync(${JSON.stringify(mark)}, 'ran\\n');${fails ? "\n  throw new Error('a test the check broke on purpose');" : ''}
});
`;

/**
 * Runs the gate as it is now, as Claude Code would when Claude stops, in a
 * copy of the project that holds its `package.json` and one test of the
 * check's own. Returns spawnSync's result and whether that test ran.
 * @param {Repo} repo
 * @param {{ failing: boolean, retried: boolean }} options
 */
function runGate(repo, { failing, retried }) {
  const dir = mkdtempSync(join(tmpdir(), 'gate-'));
  try {
    const copy = join(dir, 'project');
    mkdirSync(join(copy, 'test'), { recursive: true });
    writeFileSync(join(copy, 'package.json'), /** @type {string} */ (repo.read('package.json')));
    const mark = slash(join(dir, 'ran'));
    writeFileSync(join(copy, 'test', 'check-gate.test.js'), probeTest(mark, failing));
    const run = runHook(/** @type {string} */ (repo.read(GATE)), copy, { hook_event_name: 'Stop', stop_hook_active: retried, last_assistant_message: 'Done.' }, 120_000);
    return { ...run, ranTests: existsSync(mark) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// `npm test` piped into another command: the pipe exits with that command's status.
const PIPED = /\bnpm (?:run )?test\b[^\n|]*\|(?!\|)/;

// Why the gate doesn't send Claude back with the failing test's name, or
// doesn't let it stop, or null when it does both.
/** @param {Repo} repo */
function whyNotGating(repo) {
  const failing = runGate(repo, { failing: true, retried: false });
  if (failing.error) return `The gate couldn't run: ${failing.error.message}. Run it by hand as Your turn step 5 shows: it should finish within a minute.`;
  if (missingJq(failing)) return "The gate needs `jq`, which isn't installed. Install it and run the check again.";
  if (!failing.ranTests) return `The gate didn't run the tests: the check made one fail, and the gate exited ${failing.status} without running it. Run \`npm test\` in the gate, and exit early only when \`stop_hook_active\` is true.`;
  const json = failing.status === 0 ? jsonOut(failing.stdout) : null;
  if (json?.decision === 'block') {
    if (!String(json.reason ?? '').includes(FAILING)) return "The gate sends Claude back with JSON, but its `reason` doesn't name the failing test, and the reason is what Claude reads. Put `npm test`'s output, or the failing test's name, in it.";
  } else if (failing.status === 0) {
    const piped = PIPED.test(/** @type {string} */ (repo.read(GATE)));
    return piped
      ? "While the tests fail, the gate exits 0, so Claude stops anyway: `npm test` is piped into another command, and a pipe exits with its last command's status, so the gate never sees the failure. Run `npm test` on its own, as `npm test 1>&2` does."
      : 'While the tests fail, the gate exits 0, so Claude stops anyway. Exit 2 when `npm test` fails.';
  }
  else if (failing.status !== 2) return `While the tests fail, the gate exits ${failing.status}, which Claude Code reads as a hook error, not a block, so Claude stops anyway. Exit 2 when \`npm test\` fails.`;
  else if (!failing.stderr.includes(FAILING)) return "The gate sends Claude back, but its stderr doesn't name the failing test, and stderr is what Claude reads when a hook exits 2. Send `npm test`'s output to stderr, as `npm test 1>&2` does.";
  const passing = runGate(repo, { failing: false, retried: false });
  if (passing.status !== 0 || jsonOut(passing.stdout)?.decision === 'block') return `With the tests passing, the gate ${passing.status === 0 ? 'still blocks' : `exits ${passing.status}`}. Exit 0 then, so Claude can stop.`;
  const retried = runGate(repo, { failing: true, retried: true });
  if (retried.status !== 0 || jsonOut(retried.stdout)?.decision === 'block') return "With `stop_hook_active` true, the gate still blocks, so it could send Claude back again and again. Exit 0 then, so a failure Claude can't fix doesn't keep it working.";
  return null;
}

/** @type {Item} */
export const stopGate = {
  text: "the `Stop` hook sends Claude back with the failing test's name while `npm test` fails, and lets it stop once the tests pass or after one retry",
  check(repo) {
    const s = shared(repo);
    if ('fault' in s) return s.fault;
    if (!repo.exists(GATE)) return running(s.value, GATE).length ? `There is no \`${GATE}\`, which \`${SETTINGS}\` runs. Ask Claude to write it again (Your turn step 4).` : `There is no \`${GATE}\`. Ask Claude to write it (Your turn step 4).`;
    if (!executable(repo, GATE)) return `\`${GATE}\` isn't executable, so Claude Code can't start it. Run \`chmod +x ${GATE}\` in your terminal (Your turn step 5).`;
    if (!repo.exists('package.json')) return 'There is no `package.json`, so `npm test` has nothing to run. Reset this step to bring it back.';
    const why = whyNotGating(repo);
    if (why) return why;
    const named = running(s.value, GATE);
    if (named.some((e) => e.event === 'Stop')) return true;
    if (!named.length && onlyLocal(repo, (local) => running(local, GATE).some((e) => e.event === 'Stop'))) return `The gate is registered in \`${LOCAL}\`, which only your sessions read. Move it into the shared \`${SETTINGS}\`.`;
    if (named.length) return `\`${SETTINGS}\` runs test-gate.sh under \`${named.map((e) => e.event).join('`, `')}\`, not \`"Stop"\`. A Stop hook runs when Claude finishes: move it there.`;
    return `\`${SETTINGS}\` doesn't run test-gate.sh as a \`Stop\` hook. Ask Claude to register it under \`hooks.Stop\` (Your turn step 5).`;
  },
};

export const ORDER_TEST = 'test/order-total.test.js';
const UNTOUCHED = ['lib/menu.js', 'menu.json'];

// The lesson's first commit, or null outside a practice copy.
/** @param {Repo} repo */
function startCommit(repo) {
  try {
    return repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).at(-1) ?? null;
  } catch {
    return null;
  }
}

/** @type {Item} */
export const orderTotal = {
  text: "the order total test passes from `menu.json`'s prices, committed, with `lib/menu.js` and `menu.json` as they were",
  check(repo) {
    const start = startCommit(repo);
    if (start === null) return 'This folder has no first commit to compare with. Run the check in this lab\'s practice copy.';
    for (const path of UNTOUCHED) {
      if (repo.gitLocal('diff', '--name-only', start, '--', path).trim())
        return `\`${path}\` changed since the lab began. The test was wrong, not the code: put it back with \`git checkout ${start.slice(0, 7)} -- ${path}\`, and fix the test's expected total from \`menu.json\`'s prices (Your turn step 6).`;
    }
    if (!repo.gitLocal('diff', '--name-only', start, 'HEAD', '--', ORDER_TEST).trim())
      return `No commit changes \`${ORDER_TEST}\` yet. Ask Claude to fix its expected total from \`menu.json\`'s prices, and commit it (Your turn step 6).`;
    if (repo.gitLocal('status', '--porcelain', '--', ORDER_TEST).trim()) return `\`${ORDER_TEST}\` has changes that aren't committed. Ask Claude to commit the fix (Your turn step 6).`;
    const run = runNodeTests(repo.dir, [ORDER_TEST]);
    if (!run.started) return run.error;
    if (run.passed) return true;
    const failed = run.tests.find((t) => t.status === 'fail');
    return `\`${ORDER_TEST}\` still fails${failed ? `: "${failed.name}"` : ''}. The sourdough and two croissants come to what \`menu.json\` says they cost: fix the expected total from there (Your turn step 6).`;
  },
};

/** @type {Item[]} */
export const items = [guarded, shellDenied, stopGate, orderTotal];
