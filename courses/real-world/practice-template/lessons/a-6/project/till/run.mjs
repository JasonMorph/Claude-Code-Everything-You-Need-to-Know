// The practice till's launcher: `node till/run.mjs <package>[@<version>]`
// runs that version of a package in till/packages, as a package runner
// would fetch and run it. With no version, or `@latest`, it runs the newest
// one there. While `till/offline` exists the till is down: it says so and
// stops, as a server that can't reach its till would.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const till = import.meta.dirname;

/** @param {string} message @returns {never} */
function stop(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const spec = process.argv[2] ?? '';
const at = spec.lastIndexOf('@');
const name = at > 0 ? spec.slice(0, at) : spec;
const asked = at > 0 ? spec.slice(at + 1) : 'latest';
if (name === '') stop('Usage: node till/run.mjs <package>[@<version>], such as juniper-till-mcp@2.3.1');

const folder = join(till, 'packages', name);
if (!existsSync(folder)) stop(`No package ${name} in till/packages.`);
const parts = (/** @type {string} */ v) => v.split('.').map(Number);
const versions = readdirSync(folder)
  .filter((v) => /^\d+\.\d+\.\d+$/.test(v))
  .sort((a, b) => {
    const [x, y] = [parts(a), parts(b)];
    return (x[0] - y[0]) || (x[1] - y[1]) || (x[2] - y[2]);
  });
const version = asked === 'latest' ? versions.at(-1) : asked;
if (version === undefined || !versions.includes(version)) stop(`No version ${asked} of ${name}: till/packages has ${versions.join(', ')}.`);
if (existsSync(join(till, 'offline'))) stop("The till is offline: the server can't reach it. (Delete till/offline to bring it back.)");

const { serve } = await import(pathToFileURL(join(folder, version, 'server.mjs')).href);
serve({ till });
