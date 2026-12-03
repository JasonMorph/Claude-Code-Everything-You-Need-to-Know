// @ts-check
// Shared by the real-world course's Checks: the one way a Check runs the
// project's own code (its tests, a probe, a script the Learner committed).
// It runs in a copy in the system's temporary folder, never in the lesson
// folder, so nothing it writes wakes the app's watcher; the copy leaves out
// git, installed packages, the app's own `.practice/` and every `.env` file
// but `.env.example`; and it runs with only the variables a run needs, so
// code Claude wrote never sees the Learner's shell environment or home.
import { cpSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, sep } from 'node:path';
import { runCommand } from '../command.mjs';

// Top-level folders a copy never holds.
const LEFT_OUT = new Set(['.git', 'node_modules', '.practice']);

/** Whether a file's name is a `.env` file the copy leaves out. @param {string} name */
export const isEnvFile = (name) => (name === '.env' || name.startsWith('.env.')) && name !== '.env.example';

/**
 * Copies the project at `dir` to a new temporary folder and returns its path.
 * `leave` names more top-level entries to leave out, such as `.claude`. The
 * caller removes the copy with `removeCopy`.
 * @param {string} dir
 * @param {{ prefix?: string, leave?: readonly string[] }} [options]
 */
export function copyForCheck(dir, { prefix = 'bakery-check-', leave = [] } = {}) {
  const out = mkdtempSync(join(tmpdir(), prefix));
  const skip = new Set([...LEFT_OUT, ...leave]);
  cpSync(dir, out, {
    recursive: true,
    filter: (src) => {
      const rel = relative(dir, src);
      if (rel === '') return true;
      if (skip.has(rel.split(sep)[0] ?? '')) return false;
      return !isEnvFile(basename(src));
    },
  });
  return out;
}

/** @param {string} dir a folder `copyForCheck` made */
export function removeCopy(dir) {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}

/**
 * The environment the project's code runs with: the PATH to find `node`,
 * a home of its own, the temporary folder, and `TZ` when the caller fixes
 * the day's clock. On Windows, the variables its shell needs to start.
 * @param {string} home
 * @param {{ tz?: string, extra?: Record<string, string> }} [options]
 */
export function projectEnv(home, { tz, extra = {} } = {}) {
  /** @type {Record<string, string>} */
  const env = { PATH: process.env.PATH ?? '', HOME: home, USERPROFILE: home, npm_config_update_notifier: 'false', NO_COLOR: '1' };
  for (const name of ['TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'ComSpec', 'PATHEXT', 'WINDIR']) {
    const value = process.env[name];
    if (value !== undefined) env[name] = value;
  }
  if (tz !== undefined) env.TZ = tz;
  return { ...env, ...extra };
}

/**
 * Runs `command args` in `dir`, a copy `copyForCheck` made, with
 * `projectEnv`: its home is a folder inside the copy's own temporary parent.
 * @param {string} dir
 * @param {string} command
 * @param {readonly string[]} args
 * @param {{ timeout: number, tz?: string, extra?: Record<string, string> }} options
 */
export function runProjectCode(dir, command, args, { timeout, tz, extra }) {
  const home = `${dir}-home`;
  mkdirSync(home, { recursive: true });
  try {
    return runCommand(command, [...args], { cwd: dir, encoding: 'utf8', timeout, env: projectEnv(home, { tz, extra }) });
  } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 3 });
  }
}
