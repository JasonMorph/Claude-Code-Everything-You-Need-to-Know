// Writes, or with --check compares, the practice till in every lesson that
// connects to it: i-7, the lesson that adds the connection, holds the till
// (`till/`, a launcher and the juniper-till-mcp packages it runs); each
// later lesson that ships `dot-mcp.json` gets the same `till/`, a project
// MCP config that runs it pinned through the launcher, and `till/offline`
// in its ignore list. Nothing reaches a registry: the till is in the folder.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { COURSE } from './lay.mjs';

export const LESSONS = join(COURSE, 'practice-template/lessons');
export const SOURCE = join(LESSONS, 'i-7/project/till');

/** The project MCP config each lesson after i-7 ships, as `dot-mcp.json`. */
export const MCP_CONFIG = `${JSON.stringify(
  {
    mcpServers: {
      till: {
        type: 'stdio',
        command: 'node',
        args: ['${CLAUDE_PROJECT_DIR:-.}/till/run.mjs', 'juniper-till-mcp@2.3.1'],
        env: { TILL_API_KEY: '${TILL_API_KEY}' },
      },
    },
  },
  null,
  2,
)}\n`;

const IGNORED = 'till/offline';

/** The lessons that ship `dot-mcp.json`, by id. */
export const tillLessons = () => readdirSync(LESSONS).filter((id) => existsSync(join(LESSONS, id, 'project/dot-mcp.json'))).sort();

/** Every file under `dir`, as paths from it. @param {string} dir @returns {string[]} */
export function filesIn(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)))
    .sort();
}

/** What differs in lesson `id` from what this tool writes. @param {string} id */
export function differences(id) {
  const project = join(LESSONS, id, 'project');
  const out = [];
  const till = join(project, 'till');
  const want = filesIn(SOURCE);
  const have = existsSync(till) ? filesIn(till) : [];
  if (want.join('\n') !== have.join('\n')) out.push(`${id}: till/ holds ${have.length} files, i-7's ${want.length}`);
  else for (const file of want) if (readFileSync(join(SOURCE, file), 'utf8') !== readFileSync(join(till, file), 'utf8')) out.push(`${id}: till/${file} differs from i-7's`);
  if (readFileSync(join(project, 'dot-mcp.json'), 'utf8') !== MCP_CONFIG) out.push(`${id}: dot-mcp.json isn't the launcher config`);
  const ignore = join(project, 'dot-gitignore');
  if (!existsSync(ignore) || !readFileSync(ignore, 'utf8').split('\n').includes(IGNORED)) out.push(`${id}: dot-gitignore doesn't list ${IGNORED}`);
  return out;
}

/** @param {string} id */
function write(id) {
  const project = join(LESSONS, id, 'project');
  rmSync(join(project, 'till'), { recursive: true, force: true });
  cpSync(SOURCE, join(project, 'till'), { recursive: true });
  writeFileSync(join(project, 'dot-mcp.json'), MCP_CONFIG);
  const ignore = join(project, 'dot-gitignore');
  const text = existsSync(ignore) ? readFileSync(ignore, 'utf8') : '';
  if (!text.split('\n').includes(IGNORED)) writeFileSync(ignore, `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${IGNORED}\n`);
}

if (import.meta.main) {
  const ids = tillLessons();
  if (process.argv.includes('--check')) {
    const found = ids.flatMap(differences);
    if (found.length) {
      console.error(`${found.join('\n')}\nRun node courses/real-world/tools/till.mjs`);
      process.exit(1);
    }
  } else for (const id of ids) write(id);
}
