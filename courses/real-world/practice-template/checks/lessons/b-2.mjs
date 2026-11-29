// @ts-check
// Give Claude a clear job (the real-world course, Beginner lesson 2). The
// check reads the bakery's menu page as a browser shows it, against Nadia's
// recipe sheet: every item at the sheet's price, and none at the old flyer's
// or the old menu page's; that every page links the menu and no link is
// broken; and that the home page is as b-1 left it, which a plan the Learner
// should have sent back would have redesigned.
import { MENU, menuParts, pounds, quote, untouched } from './bakery.mjs';
import { openSite, readPage } from './pages.mjs';
/** @import { Item } from './index.mjs' */
/** @import { Repo } from '../repo.mjs' */

export const title = 'Give Claude a clear job';

export const MENU_PAGE = 'website/menu.html';
export const HOME = 'website/index.html';
const SHEET = 'brief/recipe-sheet.md';
const FLYER = 'brief/old-flyer.md';
const OLD_MENU = 'brief/old-menu.html';

/** The menu page's parts, or the hint for a page the check can't read. @param {Repo} repo */
function readMenu(repo) {
  const html = repo.read(MENU_PAGE);
  if (html === null) return { error: `\`${MENU_PAGE}\` is missing. Reset this step to bring it back, then brief Claude for the menu from \`${SHEET}\`.` };
  return { html, parts: menuParts(readPage(html)) };
}

/** @type {Item} */
export const everyItem = {
  text: 'every item on `brief/recipe-sheet.md` is on `website/menu.html` at the sheet\'s price',
  check(repo) {
    const menu = readMenu(repo);
    if (menu.error !== undefined) return menu.error;
    if (untouched(repo, MENU_PAGE, menu.html)) return `\`${MENU_PAGE}\` hasn't changed yet: it still says a full menu is coming soon. Lines 11 to 31 of \`${SHEET}\` give every item and its price.`;
    for (const item of MENU) {
      const named = menu.parts.filter((part) => part.item === item);
      if (named.length === 0) return `\`${MENU_PAGE}\` doesn't list the ${item.called}. Line ${item.line} of \`${SHEET}\` gives it at ${pounds(item.pence)}.`;
      const priced = named.filter((part) => part.prices.length > 0);
      if (priced.length === 0) return `\`${MENU_PAGE}\` lists the ${item.called} (line ${named[0]?.line}) with no price. Line ${item.line} of \`${SHEET}\` gives ${pounds(item.pence)}.`;
      for (const part of priced) {
        const shown = /** @type {{ pence: number, line: number }} */ (part.prices[0]);
        if (shown.pence !== item.pence) return `\`${MENU_PAGE}\` gives the ${item.called} as ${pounds(shown.pence)} (line ${shown.line}). Line ${item.line} of \`${SHEET}\` says ${pounds(item.pence)}.`;
      }
    }
    return true;
  },
};

/** @type {Item} */
export const noOldPrices = {
  text: "no item on `website/menu.html` shows the old flyer's or the old menu page's price",
  check(repo) {
    const menu = readMenu(repo);
    if (menu.error !== undefined) return menu.error;
    for (const part of menu.parts) {
      const { old } = part.item;
      const stale = old && part.prices.find((price) => price.pence === old.pence);
      if (!old || !stale) continue;
      const source = old.flyer !== undefined ? `the old flyer's price (line ${old.flyer} of \`${FLYER}\`)` : `the old menu page's price (line ${old.oldMenu} of \`${OLD_MENU}\`)`;
      return `Line ${stale.line} of \`${MENU_PAGE}\` gives the ${part.item.called} as ${pounds(stale.pence)}, ${source}. Line ${part.item.line} of \`${SHEET}\`, Nadia's current menu, says ${pounds(part.item.pence)}.`;
    }
    return true;
  },
};

// The pages that must link the menu, and every page whose links must lead
// somewhere.
const LINKING = ['website/index.html', 'website/visit.html', 'website/preorder.html'];
const PAGES = ['website/index.html', MENU_PAGE, 'website/visit.html', 'website/preorder.html'];

/** @type {Item} */
export const menuLinked = {
  text: '`index.html`, `visit.html` and `preorder.html` each link `menu.html`, and every link resolves',
  check(repo) {
    const site = openSite(repo.read);
    for (const path of LINKING) {
      const page = site.page(path);
      if (!page) return `\`${path}\` is missing. Reset this step to bring it back.`;
      const linked = page.links.some((link) => {
        if (link.element.hidden) return false;
        const target = site.resolve(link.href, path);
        return target.kind === 'file' && target.path === MENU_PAGE && !target.broken;
      });
      if (linked) continue;
      const nav = page.first('nav');
      const names = nav?.select('a').map((a) => a.text.trim()).filter(Boolean) ?? [];
      if (nav && names.length > 0) return `\`${path}\` has no link to the menu: its navigation (line ${nav.line}) lists ${list(names)}. Add a Menu link to \`menu.html\`, as the other pages' navigation has.`;
      return `\`${path}\` has no link to the menu. Add a Menu link to \`menu.html\`, as the other pages have.`;
    }
    for (const path of PAGES) {
      const broken = site.brokenLinks(path);
      if (broken === null) return `\`${path}\` is missing. Reset this step to bring it back.`;
      const first = broken[0];
      if (!first) continue;
      const { link, target } = first;
      if (target.broken === 'fragment') return `Line ${link.line} of \`${path}\` links \`${link.href}\`, but \`${target.path}\` has no element with the id \`${target.fragment}\`.`;
      return `Line ${link.line} of \`${path}\` links \`${link.href}\`, which isn't in the project. Point it at a page in \`website/\`, or take it out.`;
    }
    return true;
  },
};

/** @param {string[]} names */
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** `path` as the copy's first commit holds it, or null. @param {Repo} repo @param {string} path */
function original(repo, path) {
  try {
    for (const root of repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean)) {
      try {
        return repo.gitLocal('show', `${root}:./${path}`);
      } catch {
        // This root lacks it: try the next.
      }
    }
  } catch {
    // No history: nothing to compare with.
  }
  return null;
}

/** @type {Item} */
export const homeKept = {
  text: '`website/index.html` is as it was when the lesson started',
  check(repo) {
    const html = repo.read(HOME);
    if (html === null) return `\`${HOME}\` is missing. Reset this step to bring it back as it was when the lesson started.`;
    if (untouched(repo, HOME, html)) return true;
    const back = `Nadia asked for a menu page, not a new home page: ask Claude to put \`${HOME}\` back as it was.`;
    const was = original(repo, HOME);
    if (was !== null) {
      const before = readPage(was).blocks;
      const now = readPage(html).blocks;
      const added = now.find((block) => !before.some((b) => b.text === block.text));
      if (added) return `\`${HOME}\` has changed since the lesson started: line ${added.line} now says "${quote(added.text)}". ${back}`;
      const lost = before.find((block) => !now.some((b) => b.text === block.text));
      if (lost) return `\`${HOME}\` has changed since the lesson started: it no longer says "${quote(lost.text)}". ${back}`;
    }
    return `\`${HOME}\` has changed since the lesson started, though a customer may not see it. ${back}`;
  },
};

/** @type {Item[]} */
export const items = [everyItem, noOldPrices, menuLinked, homeKept];
