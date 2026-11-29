// Serves the project for `npm run preview`: every file as it is on disk, at
// its path in the project (so /website/menu.html is website/menu.html), and
// requests under /api/ to the request handlers in api/, when there are any.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const ROOT = import.meta.dirname;
const PORT = Number(process.env.PORT) || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function send(res, status, type, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.end(data);
}

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

async function readBody(req) {
  let text = '';
  for await (const chunk of req) text += chunk;
  return text;
}

async function api(req, res, url) {
  if (!existsSync(join(ROOT, 'api', 'index.js'))) {
    return send(res, 404, TYPES['.txt'], 'This project has no api/ folder yet.');
  }
  const { handle } = await import('./api/index.js');
  const reply = await handle({
    method: req.method,
    path: url.pathname,
    query: Object.fromEntries(url.searchParams),
    body: await readBody(req),
  });
  send(res, reply.status, TYPES['.json'], JSON.stringify(reply.body));
}

async function file(res, pathname) {
  // Files and folders whose names start with a dot, such as .env, are never served.
  if (pathname.split('/').some((part) => part.startsWith('.'))) {
    return send(res, 404, TYPES['.txt'], 'Not found');
  }
  let path = normalize(join(ROOT, pathname));
  if (path !== ROOT && !path.startsWith(ROOT + sep)) return send(res, 404, TYPES['.txt'], 'Not found');
  try {
    if ((await stat(path)).isDirectory()) {
      if (!pathname.endsWith('/')) return redirect(res, `${pathname}/`);
      path = join(path, 'index.html');
    }
    send(res, 200, TYPES[extname(path)] ?? 'application/octet-stream', await readFile(path));
  } catch {
    send(res, 404, TYPES['.txt'], 'Not found');
  }
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') return redirect(res, '/website/');
    if (pathname.startsWith('/api/')) return await api(req, res, url);
    return await file(res, pathname);
  } catch (error) {
    send(res, 500, TYPES['.txt'], `Something went wrong: ${error.message}`);
  }
}).listen(PORT, () => {
  console.log(`Juniper Street Bakery is on http://localhost:${PORT}/`);
});
