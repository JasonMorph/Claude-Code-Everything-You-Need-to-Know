// The link checker: finds the links on the website's pages that lead
// nowhere, an href or src naming a file the project doesn't have.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Links the checker leaves alone: other websites, email addresses and places on the same page. */
export function isExternal(href) {
  return /^(https?:|mailto:|tel:)/i.test(href) || href.startsWith('#');
}

/** Every href and src on a page, in the order they appear. */
export function linksIn(html) {
  return [...html.matchAll(/\b(?:href|src)\s*=\s*(["'])(.*?)\1/gi)].map((m) => m[2]);
}

/** The pages directly in a folder. */
export function pagesIn(dir) {
  return readdirSync(dir).filter((name) => name.endsWith('.html')).sort();
}

/** Each link on each page in `dir` whose target doesn't exist, as { page, href }. */
export function brokenLinks(dir) {
  const broken = [];
  for (const page of pagesIn(dir)) {
    for (const href of linksIn(readFileSync(join(dir, page), 'utf8'))) {
      if (isExternal(href)) continue;
      const path = href.split(/[?#]/)[0];
      let target = join(dir, path);
      if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
      if (!existsSync(target)) broken.push({ page, href });
    }
  }
  return broken;
}
