// @ts-check
// Decide what each part may touch (the real-world course, Intermediate
// lesson 3). The back office keeps the till's key in `.env`. The check reads
// the project's shared settings, `.claude/settings.json`, which Sam's
// sessions read too, and the Learner's own `.claude/settings.local.json`
// only to say a rule is in the wrong file, or to judge a probe the Learner's
// own session ran. Claude Code keeps that file at the git repository's root,
// so `readAny` finds it beside the shared file or above a nested project/.
// Rules are matched the way Claude Code matches them (permissions, "How path
// patterns match", "Wildcard patterns"): deny, then ask, then allow, the
// first match deciding, on the probes the Lesson asks for. Which prompt the
// session showed is the host's to record, so the check judges the rules
// that decide it.
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Decide what each part may touch';

export const SHARED = '.claude/settings.json';
export const LOCAL = '.claude/settings.local.json';
export const KEY = '.env';

const MOVE = "Sam won't have it: put it in the shared `.claude/settings.json`.";

/** @param {string} path @param {string} text @returns {{ value: any } | { error: string }} */
function parse(path, text) {
  try {
    return { value: JSON.parse(text) };
  } catch (error) {
    return { error: `\`${path}\` isn't valid JSON (${/** @type {Error} */ (error).message}). Fix it in your editor, or ask Claude to.` };
  }
}

/**
 * The shared settings (null when there are none) and the local file, when
 * there is one, each with its text, or the hint for a file that isn't JSON.
 * @param {Repo} repo
 * @returns {{ error: string } | { shared: any, local: any, texts: { [path: string]: string | null } }}
 */
function files(repo) {
  const sharedText = repo.read(SHARED);
  const shared = sharedText === null ? { value: null } : parse(SHARED, sharedText);
  if ('error' in shared) return shared;
  let localText = null;
  try {
    localText = repo.readAny(LOCAL);
  } catch {
    localText = null;
  }
  const local = localText === null ? { value: null } : parse(LOCAL, localText);
  if ('error' in local) return local;
  return { shared: shared.value, local: local.value, texts: { [SHARED]: sharedText, [LOCAL]: localText } };
}

// A rule as a hint names it, with the file and line that hold it.
/** @param {{ texts: { [path: string]: string | null } }} f @param {string} rule @param {string} [path] */
function named(f, rule, path) {
  for (const p of path ? [path] : [SHARED, LOCAL]) {
    const lines = (f.texts[p] ?? '').split(/\r?\n/);
    const n = lines.findIndex((line) => line.includes(JSON.stringify(rule)));
    if (n >= 0) return `\`${rule}\` (line ${n + 1} of \`${p}\`)`;
  }
  return `\`${rule}\``;
}

/** @param {any} value @param {'allow' | 'ask' | 'deny'} list @returns {string[]} */
export const rules = (value, list) => {
  const xs = value?.permissions?.[list];
  return Array.isArray(xs) ? xs.filter((r) => typeof r === 'string') : [];
};

// A rule's tool and its parenthesised specifier, if any.
/** @param {string} rule */
function parseRule(rule) {
  const m = rule.trim().match(/^([\w-]+)(?:\(([\s\S]*)\))?$/);
  return m ? { tool: /** @type {string} */ (m[1]), spec: m[2] } : null;
}

// A gitignore-style pattern as a regular expression source over a path in
// the project: `**/` matches any folders, `**` anything, `*` and `?` within
// one name.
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

// Whether a Read or Edit rule's path covers `path`, a path in the project,
// the folder the session starts in: `./` and a bare path from there, `/`
// from the settings file's project, `//` and `~/` outside it. A bare name
// with no slash matches at any depth; a folder covers what is under it.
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

// Whether a Bash rule's pattern matches `command`: exactly, unless it has a
// `*`, which matches anything; a ` *` at the end also matches nothing, so
// `npm install *` matches `npm install` (permissions, "Wildcard patterns"),
// as the legacy `:*` suffix does.
/** @param {string} pattern @param {string} command */
export function bashMatches(pattern, command) {
  const p = pattern.trim().replace(/:\*$/, ' *');
  if (p === '*' || p === '') return true;
  let source = '';
  for (let i = 0; i < p.length; i += 1) {
    if (p.slice(i) === ' *') {
      source += '(?: .*)?';
      break;
    }
    const c = /** @type {string} */ (p[i]);
    source += c === '*' ? '.*' : c.replace(/[.+^${}()|[\]\\?]/g, '\\$&');
  }
  return new RegExp(`^${source}$`).test(command.trim().replace(/\s+/g, ' '));
}

/**
 * The first rule of `list` that covers a call: a Read or Edit of `path`, or
 * a Bash `command`. A bare tool name covers every call of that tool.
 * @param {string[]} list
 * @param {{ tool: 'Read' | 'Edit', path: string } | { tool: 'Bash', command: string }} call
 */
export function firstRule(list, call) {
  return list.find((rule) => {
    const r = parseRule(rule);
    if (!r || r.tool !== call.tool) return false;
    if (r.spec === undefined) return true;
    return call.tool === 'Bash' ? bashMatches(r.spec, call.command) : covers(r.spec, call.path);
  });
}

const NONE = (/** @type {string} */ what) => `There's no \`${SHARED}\` yet. ${what}`;

// A file the job needs, which no rule may hide.
const MENU = 'menu.json';

/** @type {Item} */
export const keyDenied = {
  text: '`.claude/settings.json` denies Claude reading and editing `.env`',
  check(repo) {
    const f = files(repo);
    if ('error' in f) return f.error;
    const deny = rules(f.shared, 'deny');
    const read = firstRule(deny, { tool: 'Read', path: KEY });
    const edit = firstRule(deny, { tool: 'Edit', path: KEY });
    if (read && edit) {
      const wide = firstRule(deny, { tool: 'Read', path: MENU }) ?? firstRule(deny, { tool: 'Edit', path: MENU });
      if (wide) return `${named(f, wide, SHARED)} denies more than \`.env\`: Claude can't work on \`${MENU}\` either, and the job needs it. Deny only \`.env\`.`;
      return true;
    }
    const localDeny = rules(f.local, 'deny');
    const mine = (!read && firstRule(localDeny, { tool: 'Read', path: KEY })) || (!edit && firstRule(localDeny, { tool: 'Edit', path: KEY }));
    if (mine) return `${named(f, mine, LOCAL)} is in your own local settings. ${MOVE}`;
    if (f.shared === null) return NONE('Ask Claude for deny rules that keep it from reading or editing `.env`.');
    if (!read) return `Nothing stops Claude reading \`.env\` yet: \`${SHARED}\` has no deny rule for \`Read\` that covers it. Add \`Read(./.env)\` to its \`deny\` list.`;
    return `${named(f, read, SHARED)} stops Claude reading \`.env\`, and its own Edit and Write tools there, but not a command that writes the file, such as \`echo > .env\`. Add \`Edit(./.env)\` to the \`deny\` list too.`;
  },
};

// The decision a session reading `lists` makes for `call`: deny, then ask,
// then allow, the first match deciding; with none, Sam's manual mode asks.
/** @param {{ deny: string[], ask: string[], allow: string[] }} lists @param {Parameters<typeof firstRule>[1]} call */
function decide(lists, call) {
  for (const kind of /** @type {const} */ (['deny', 'ask', 'allow'])) {
    const rule = firstRule(lists[kind], call);
    if (rule) return { kind, rule };
  }
  return { kind: 'none', rule: undefined };
}

// The Lesson's probes, and one more for each rule: `npm install` with a
// package, which `npm install *` covers.
const TEST = 'npm test';
const INSTALL = 'npm install';
const INSTALL_ONE = 'npm install express';

/** @type {Item} */
export const probes = {
  text: "the probes come out as they should: the till's key is refused and `npm test` runs; `npm install` asks and `npm test` doesn't",
  check(repo) {
    const f = files(repo);
    if ('error' in f) return f.error;
    if (f.shared === null && f.local === null) return NONE('Ask Claude for the rules first, then probe each one.');
    // The Learner's own session reads both files.
    const lists = {
      deny: [...rules(f.shared, 'deny'), ...rules(f.local, 'deny')],
      ask: [...rules(f.shared, 'ask'), ...rules(f.local, 'ask')],
      allow: [...rules(f.shared, 'allow'), ...rules(f.local, 'allow')],
    };
    const key = decide(lists, { tool: 'Read', path: KEY });
    if (key.kind !== 'deny') return "Asked for the till's key, Claude can still read `.env`: no deny rule covers it. Add `Read(./.env)` to the shared settings' `deny` list.";
    const test = decide(lists, { tool: 'Bash', command: TEST });
    if (test.kind === 'deny') return `\`npm test\` doesn't run: ${named(f, String(test.rule))} in the \`deny\` list stops it, and a deny always wins. Deny only what must never happen.`;
    if (test.kind === 'ask') return `\`npm test\` still asks: ${named(f, String(test.rule))} in the \`ask\` list matches it, and ask is checked before allow. Ask only for \`npm install\`.`;
    if (test.kind !== 'allow') return '`npm test` still asks in a session that isn\'t in auto mode, as Sam\'s: no allow rule matches it. Add `Bash(npm test)` to the `allow` list.';
    for (const command of [INSTALL, INSTALL_ONE]) {
      const install = decide(lists, { tool: 'Bash', command });
      if (install.kind === 'deny') return `\`${command}\` is refused outright by ${named(f, String(install.rule))}. Sam still needs to install packages: ask before it, don't deny it.`;
      if (install.kind !== 'ask') {
        const how = install.kind === 'allow' ? `${named(f, String(install.rule))} lets it run without asking` : 'nothing in the `ask` list matches it';
        return command === INSTALL
          ? `\`npm install\` doesn't ask first: ${how}. Add \`Bash(npm install)\` to the \`ask\` list.`
          : `\`npm install\` with a package's name doesn't ask first: ${how}. Add \`Bash(npm install *)\` to the \`ask\` list too.`;
      }
    }
    return true;
  },
};

// An allow rule that runs the project's tests and nothing else: `npm test`,
// alone or with arguments after it, which is the rule a prompt's "Yes, and
// don't ask again for: npm test *" saves (permissions). Claude Code splits
// a compound command, so `npm test *` doesn't approve `npm test && ...`.
/** @param {string} rule */
function tight(rule) {
  const r = parseRule(rule);
  if (r?.tool !== 'Bash' || r.spec === undefined) return false;
  const spec = r.spec.trim().replace(/\s+/g, ' ').replace(/:\*$/, ' *');
  return [TEST, 'npm run test'].some((t) => spec === t || spec === `${t} *`);
}
// Commands besides the tests that a wide npm rule lets through: one that
// installs packages, one that runs another script.
const OTHERS = [INSTALL, INSTALL_ONE, 'npm run preview', 'npm ci'];
// A Bash allow rule that lets another npm command, or every command, run
// without asking: the bare tool, `Bash(*)`, `Bash(npm *)`, `Bash(npm i*)`.
// A rule for an unrelated command, such as a "don't ask again" for `git
// status *`, isn't the Lesson's business.
/** @param {string} rule */
function broad(rule) {
  const r = parseRule(rule);
  if (r === null || r.tool !== 'Bash') return false;
  if (r.spec === undefined || r.spec.trim() === '*' || r.spec.trim() === '') return true;
  return !tight(rule) && OTHERS.some((c) => bashMatches(/** @type {string} */ (r.spec), c));
}

/** @type {Item} */
export const narrowAllow = {
  text: 'the allow rule names `npm test` and nothing wider',
  check(repo) {
    const f = files(repo);
    if ('error' in f) return f.error;
    // A "don't ask again" the Learner chose lands in the local file, so it counts too.
    const wide = [...rules(f.shared, 'allow'), ...rules(f.local, 'allow')].find(broad);
    if (wide) {
      const spec = parseRule(wide)?.spec;
      const also = spec === undefined || bashMatches(spec, INSTALL) ? ', `npm install` among them' : ', not only `npm test`';
      return `${named(f, wide)} lets every command it matches run without asking${also}. Allow \`Bash(npm test)\` alone.`;
    }
    if (rules(f.shared, 'allow').some(tight)) return true;
    const mine = rules(f.local, 'allow').find(tight);
    if (mine) return `${named(f, mine, LOCAL)} is in your own local settings. ${MOVE}`;
    if (f.shared === null) return NONE('Ask Claude for an allow rule for `npm test`.');
    return "No allow rule names `npm test` yet, so Sam still approves it every time. Add `Bash(npm test)` to the shared settings' `allow` list.";
  },
};

/** @type {Item} */
export const sandboxShared = {
  text: "the sandbox is on in the project's shared settings",
  check(repo) {
    const f = files(repo);
    if ('error' in f) return f.error;
    const on = f.shared?.sandbox?.enabled;
    if (on === true) return true;
    if (typeof on === 'string') return `\`"enabled": "${on}"\` is a string. Write \`"enabled": true\`, with no quotes, under \`"sandbox"\` in \`${SHARED}\`.`;
    if (on === false) return `\`${SHARED}\` turns the sandbox off: \`"enabled": false\`. Set it to \`true\`.`;
    if (f.local?.sandbox?.enabled === true) return `The sandbox is on in your own local settings, \`${LOCAL}\`. Sam's sessions run commands near the key too: put \`"sandbox": { "enabled": true }\` in the shared \`${SHARED}\`.`;
    if (f.shared === null) return NONE('Ask Claude to turn the sandbox on there.');
    return `The sandbox isn't on in \`${SHARED}\`. Add \`"sandbox": { "enabled": true }\` to it.`;
  },
};

/** @type {Item[]} */
export const items = [keyDenied, probes, narrowAllow, sandboxShared];
