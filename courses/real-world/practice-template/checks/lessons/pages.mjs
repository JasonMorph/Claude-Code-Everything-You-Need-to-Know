// @ts-check
// Shared by the real-world course's Checks: a page of the bakery's projects
// read as a browser shows it, with no DOM, since Checks run in a Worker and
// in Node. readPage parses real-world HTML (unclosed `p` and `li`, entities,
// stray end tags) into its visible text, one block per line with the line it
// starts on in the source, its elements with their attributes, its links and
// its comments. openSite reads a project's pages and resolves a link the way
// the project's server.js serves it, so a Check can name a broken link and
// the line it is on.

// Elements with no content and no end tag.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// Elements whose content is text up to their end tag: RAW as written, RCDATA
// with its entities decoded.
const RAW = new Set(['script', 'style', 'noscript', 'xmp']);
const RCDATA = new Set(['title', 'textarea']);
// Elements a browser never renders as page text.
const INVISIBLE = new Set(['head', 'script', 'style', 'noscript', 'template', 'title', 'xmp']);
// What may sit in `head`; any other start tag ends it.
const HEAD_CONTENT = new Set(['base', 'link', 'meta', 'noscript', 'script', 'style', 'template', 'title']);
const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
// Start tags that end an open `p`.
const CLOSES_P = new Set([
  'address', 'article', 'aside', 'blockquote', 'dd', 'details', 'dialog', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure',
  'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li', 'main', 'menu', 'nav', 'ol', 'p', 'pre',
  'section', 'table', 'ul',
]);
// Where the search for an open `p` stops.
const P_SCOPE = new Set(['button', 'caption', 'html', 'object', 'table', 'td', 'template', 'th']);
// Containers an `li`, `dd` or `dt` cannot be implied closed across.
const ITEM_SCOPE = new Set([
  'article', 'aside', 'blockquote', 'body', 'button', 'caption', 'details', 'dialog', 'dl', 'fieldset', 'figure', 'footer', 'form',
  'header', 'html', 'main', 'menu', 'nav', 'ol', 'section', 'select', 'table', 'td', 'template', 'th', 'tr', 'ul',
]);
// Elements that start a new line of text.
const BLOCK = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'caption', 'dd', 'details', 'dialog', 'div', 'dl', 'dt', 'fieldset',
  'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'html', 'legend', 'li',
  'main', 'menu', 'nav', 'ol', 'option', 'p', 'pre', 'section', 'summary', 'table', 'tbody', 'tfoot', 'thead', 'tr', 'ul',
]);

// The named entities a hand-written page uses; any other stays as written.
/** @type {Record<string, string>} */
const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', shy: '\u00ad', copy: '©', reg: '®', trade: '™',
  hellip: '…', ndash: '–', mdash: '—', minus: '−', lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„',
  laquo: '«', raquo: '»', middot: '·', bull: '•', deg: '°', times: '×', divide: '÷', plusmn: '±', frac12: '½', frac14: '¼',
  frac34: '¾', pound: '£', euro: '€', cent: '¢', yen: '¥', sect: '§', para: '¶', ensp: '\u2002', emsp: '\u2003',
  thinsp: '\u2009', zwnj: '\u200c', zwj: '\u200d', aacute: 'á', agrave: 'à', acirc: 'â', auml: 'ä', aring: 'å', ccedil: 'ç',
  eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', iacute: 'í', igrave: 'ì', icirc: 'î', iuml: 'ï', ntilde: 'ñ', oacute: 'ó',
  ograve: 'ò', ocirc: 'ô', ouml: 'ö', oslash: 'ø', uacute: 'ú', ugrave: 'ù', ucirc: 'û', uuml: 'ü', szlig: 'ß', Eacute: 'É',
  Agrave: 'À', Ccedil: 'Ç', Ouml: 'Ö', Uuml: 'Ü', Auml: 'Ä', larr: '←', rarr: '→', uarr: '↑', darr: '↓', check: '✓',
  hearts: '♥', star: '☆',
};

/** @param {string} text */
function decode(text) {
  return text.replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z][a-zA-Z0-9]*));?/g, (whole, dec, hex, name) => {
    if (name !== undefined) return whole.endsWith(';') && Object.hasOwn(ENTITIES, name) ? /** @type {string} */ (ENTITIES[name]) : whole;
    const code = dec !== undefined ? Number(dec) : Number.parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : '\ufffd';
  });
}

// Text as it reads: runs of white space as one space, soft hyphens and
// zero-width spaces gone. JavaScript's \s takes in the no-break space.
/** @param {string} text */
const collapse = (text) => text.replace(/[\u00ad\u200b]/g, '').replace(/\s+/g, ' ').trim();

/**
 * One line of a page's visible text: a run of text inside one block
 * element, ended by the next block or a `br`. `line` is where its first
 * word is in the source, `element` the block that holds it.
 * @typedef {{ text: string, line: number, element: PageElement }} Block
 */
/** @typedef {{ href: string, text: string, line: number, element: PageElement }} Link */
/** @typedef {{ text: string, line: number }} Comment */
/** @typedef {{ text: string, line: number }} TextNode */

/** An element as the source wrote it, with what a Check reads of it. */
export class PageElement {
  /**
   * @param {string} tag
   * @param {Record<string, string>} attrs
   * @param {number} line
   * @param {PageElement | null} parent
   */
  constructor(tag, attrs, line, parent) {
    /** Lower case, as `select` takes it. */
    this.tag = tag;
    /** Names in lower case, values with entities decoded; the first of a repeated name wins, as in a browser. */
    this.attrs = attrs;
    /** The line of its start tag. */
    this.line = line;
    this.parent = parent;
    /** @type {(PageElement | TextNode)[]} */
    this.nodes = [];
  }

  /** @returns {PageElement[]} */
  get children() {
    return this.nodes.filter((node) => node instanceof PageElement);
  }

  /** Its visible text, one block per line, without what it hides below it. */
  get text() {
    return blocksOf(this).map((block) => block.text).join('\n');
  }

  /**
   * It or an element around it has `hidden` or an inline `display: none`, so no one sees it.
   * @returns {boolean}
   */
  get hidden() {
    return hiddenItself(this) || Boolean(this.parent?.hidden);
  }

  /**
   * It or an element around it has `aria-hidden="true"`: seen, but skipped by a screen reader.
   * @returns {boolean}
   */
  get ariaHidden() {
    return this.attrs['aria-hidden']?.trim().toLowerCase() === 'true' || Boolean(this.parent?.ariaHidden);
  }

  /** The elements below it that match `selector`, in source order. */
  select(/** @type {string} */ selector) {
    const match = compile(selector);
    return descendants(this).filter(match);
  }

  /** The first element below it that matches `selector`, or null. */
  first(/** @type {string} */ selector) {
    return this.select(selector)[0] ?? null;
  }
}

/** @param {PageElement} el */
function hiddenItself(el) {
  return Object.hasOwn(el.attrs, 'hidden') || /(?:^|;)\s*display\s*:\s*none\b/i.test(el.attrs.style ?? '');
}

/** @param {PageElement} el */
function descendants(el) {
  /** @type {PageElement[]} */
  const out = [];
  const walk = (/** @type {PageElement} */ node) => {
    for (const child of node.children) {
      out.push(child);
      if (child.tag !== 'template') walk(child);
    }
  };
  walk(el);
  return out;
}

/**
 * The visible text below `root` as blocks. What `root` itself is does not
 * matter, so a hidden element's own text can still be read.
 * @param {PageElement} root
 * @returns {Block[]}
 */
function blocksOf(root) {
  /** @type {Block[]} */
  const blocks = [];
  let buffer = '';
  let line = 0;
  let owner = root;
  const flush = () => {
    const text = collapse(buffer);
    if (text) blocks.push({ text, line, element: owner });
    buffer = '';
    line = 0;
  };
  const visit = (/** @type {PageElement} */ el, /** @type {PageElement} */ block) => {
    for (const node of el.nodes) {
      if (!(node instanceof PageElement)) {
        if (!line && /\S/.test(node.text)) {
          line = node.line;
          owner = block;
        }
        buffer += node.text;
        continue;
      }
      if (INVISIBLE.has(node.tag) || hiddenItself(node)) continue;
      if (node.tag === 'br') {
        flush();
        continue;
      }
      // Cells of a row read on one line, apart.
      if (node.tag === 'td' || node.tag === 'th') buffer += ' ';
      const isBlock = BLOCK.has(node.tag);
      if (isBlock) flush();
      visit(node, isBlock ? node : block);
      if (isBlock) flush();
    }
  };
  visit(root, root);
  flush();
  return blocks;
}

/**
 * A page's HTML, read as a browser reads it.
 * @param {string} html
 */
export function readPage(html) {
  const starts = [0];
  for (let i = html.indexOf('\n'); i >= 0; i = html.indexOf('\n', i + 1)) starts.push(i + 1);
  const lineAt = (/** @type {number} */ offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (/** @type {number} */ (starts[mid]) <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };

  const document = new PageElement('#document', Object.create(null), 1, null);
  /** @type {PageElement[]} */
  const stack = [document];
  /** @type {PageElement[]} */
  const elements = [];
  /** @type {Comment[]} */
  const comments = [];
  const current = () => /** @type {PageElement} */ (stack.at(-1));
  const openAt = (/** @type {string} */ tag) => stack.findLastIndex((el) => el.tag === tag);

  // Pops back to the nearest open element named in `names`, searching from
  // the innermost and giving up at a `scope` element; with `keep`, the found
  // element stays open.
  const closeBack = (/** @type {readonly string[]} */ names, /** @type {Set<string>} */ scope, keep = false) => {
    for (let k = stack.length - 1; k > 0; k--) {
      const tag = /** @type {PageElement} */ (stack[k]).tag;
      if (names.includes(tag)) {
        stack.length = keep ? k + 1 : k;
        return;
      }
      if (scope.has(tag)) return;
    }
  };
  const TABLE_SCOPE = new Set(['html', 'template']);

  const addText = (/** @type {string} */ raw, /** @type {number} */ offset, decoded = true) => {
    if (!raw) return;
    const lead = raw.search(/\S/);
    if (lead >= 0 && current().tag === 'head') stack.pop();
    current().nodes.push({ text: decoded ? decode(raw) : raw, line: lineAt(offset + Math.max(lead, 0)) });
  };

  const open = (/** @type {string} */ tag, /** @type {Record<string, string>} */ attrs, /** @type {number} */ line) => {
    if (!HEAD_CONTENT.has(tag) && current().tag === 'head') stack.pop();
    if ((tag === 'html' || tag === 'head' || tag === 'body') && openAt(tag) >= 0) return null;
    if (CLOSES_P.has(tag)) closeBack(['p'], P_SCOPE);
    if (tag === 'li') closeBack(['li'], ITEM_SCOPE);
    if (tag === 'dd' || tag === 'dt') closeBack(['dd', 'dt'], ITEM_SCOPE);
    if (HEADINGS.has(tag) && HEADINGS.has(current().tag)) stack.pop();
    if (tag === 'a' && openAt('a') > 0) stack.length = openAt('a');
    if (tag === 'option' || tag === 'optgroup') {
      if (current().tag === 'option') stack.pop();
      if (tag === 'optgroup' && current().tag === 'optgroup') stack.pop();
    }
    if (tag === 'tr') closeBack(['table', 'tbody', 'thead', 'tfoot'], TABLE_SCOPE, true);
    if (tag === 'td' || tag === 'th') closeBack(['tr', 'table', 'tbody', 'thead', 'tfoot'], TABLE_SCOPE, true);
    if (tag === 'tbody' || tag === 'thead' || tag === 'tfoot') closeBack(['table'], TABLE_SCOPE, true);
    const el = new PageElement(tag, attrs, line, current());
    current().nodes.push(el);
    // A template's content is no part of the page until a script uses it.
    if (openAt('template') < 0) elements.push(el);
    if (!VOID.has(tag)) stack.push(el);
    return el;
  };

  const close = (/** @type {string} */ tag) => {
    if (VOID.has(tag)) return;
    const at = openAt(tag);
    if (at > 0) stack.length = at;
  };

  const n = html.length;
  let i = 0;
  while (i < n) {
    const lt = html.indexOf('<', i);
    addText(html.slice(i, lt < 0 ? n : lt), i);
    if (lt < 0) break;
    i = lt;
    if (html.startsWith('<!--', i)) {
      // `<!-->` and `<!--->` are empty comments.
      const end = html.indexOf('-->', i + 2);
      comments.push({ text: html.slice(i + 4, end < 0 ? n : end).trim(), line: lineAt(i) });
      i = end < 0 ? n : end + 3;
      continue;
    }
    const name = /<(\/?)([a-zA-Z][^\s/>]*)/y;
    name.lastIndex = i;
    const m = name.exec(html);
    if (!m) {
      // A doctype, `<?...>` or `</>` is skipped; any other `<` is text.
      if (/^<[!?/]/.test(html.slice(i, i + 2))) {
        const gt = html.indexOf('>', i);
        i = gt < 0 ? n : gt + 1;
      } else {
        addText('<', i);
        i++;
      }
      continue;
    }
    const tag = /** @type {string} */ (m[2]).toLowerCase();
    const line = lineAt(i);
    let j = i + m[0].length;
    if (m[1]) {
      const gt = html.indexOf('>', j);
      i = gt < 0 ? n : gt + 1;
      close(tag);
      continue;
    }
    /** @type {Record<string, string>} */
    const attrs = Object.create(null);
    let selfClosing = false;
    while (j < n) {
      while (j < n && /[\s/]/.test(/** @type {string} */ (html[j]))) {
        selfClosing = html[j] === '/' && html[j + 1] === '>';
        j++;
      }
      if (j >= n) break;
      if (html[j] === '>') {
        j++;
        break;
      }
      selfClosing = false;
      let k = j;
      while (k < n && !/[\s/>=]/.test(/** @type {string} */ (html[k]))) k++;
      if (k === j) k++;
      const attr = html.slice(j, k).toLowerCase();
      j = k;
      while (j < n && /\s/.test(/** @type {string} */ (html[j]))) j++;
      let value = '';
      if (html[j] === '=') {
        j++;
        while (j < n && /\s/.test(/** @type {string} */ (html[j]))) j++;
        const quote = html[j];
        if (quote === '"' || quote === "'") {
          const end = html.indexOf(quote, j + 1);
          value = html.slice(j + 1, end < 0 ? n : end);
          j = end < 0 ? n : end + 1;
        } else {
          k = j;
          while (k < n && !/[\s>]/.test(/** @type {string} */ (html[k]))) k++;
          value = html.slice(j, k);
          j = k;
        }
      }
      if (attr !== '=' && !Object.hasOwn(attrs, attr)) attrs[attr] = decode(value);
    }
    i = j;
    const el = open(tag, attrs, line);
    // Only SVG and MathML honour `/>` on an element that has an end tag.
    if (el && selfClosing && !VOID.has(tag) && (openAt('svg') > 0 || openAt('math') > 0) && current() === el) stack.pop();
    if (el && (RAW.has(tag) || RCDATA.has(tag)) && current() === el) {
      const end = new RegExp(`</${tag}[\\s/>]`, 'ig');
      end.lastIndex = i;
      const found = end.exec(html);
      const stop = found ? found.index : n;
      addText(html.slice(i, stop), i, RCDATA.has(tag));
      stack.pop();
      const gt = found ? html.indexOf('>', stop) : -1;
      i = gt < 0 ? n : gt + 1;
    }
  }

  const blocks = blocksOf(document);
  /** @type {Link[]} */
  const links = elements
    .filter((el) => el.tag === 'a' && Object.hasOwn(el.attrs, 'href'))
    .map((el) => ({ href: /** @type {string} */ (el.attrs.href), text: el.text, line: el.line, element: el }));
  const titleElement = elements.find((el) => el.tag === 'title');
  return {
    /** The `title` element's text, '' when there is none. */
    title: titleElement?.text ?? '',
    /** The visible text, one block per line. */
    text: blocks.map((block) => block.text).join('\n'),
    blocks,
    /** Every element, in source order, but a template's content. */
    elements,
    /** Every `a` with an `href`, hidden ones too (see `element.hidden`). */
    links,
    comments,
    /** The elements that match `selector`, in source order. */
    select: (/** @type {string} */ selector) => elements.filter(compile(selector)),
    /** The first element that matches `selector`, or null. */
    first: (/** @type {string} */ selector) => elements.find(compile(selector)) ?? null,
  };
}

/** @typedef {ReturnType<typeof readPage>} Page */

// Selectors: a tag or `*`, `#id`, `.class`, `[name]` and `[name op value]`
// with op one of = ~= ^= $= *=, joined by a space (inside) or `>` (directly
// inside). A Check's selector is fixed text, so anything else throws.
/** @typedef {{ tag: string | null, tests: ((el: PageElement) => boolean)[] }} Compound */
/** @type {Record<string, (have: string, want: string) => boolean>} */
const OPS = {
  '=': (have, want) => have === want,
  '~=': (have, want) => have.split(/\s+/).includes(want),
  '^=': (have, want) => want !== '' && have.startsWith(want),
  '$=': (have, want) => want !== '' && have.endsWith(want),
  '*=': (have, want) => want !== '' && have.includes(want),
};
const TOKEN = /\s*(>)\s*|(\s+)|([a-zA-Z][\w-]*|\*)|#([\w-]+)|\.([\w-]+)|\[\s*([\w:-]+)\s*(?:([~^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s"']+))\s*)?\]/y;
/** @type {Map<string, (el: PageElement) => boolean>} */
const compiled = new Map();

/** @param {string} selector */
function compile(selector) {
  const known = compiled.get(selector);
  if (known) return known;
  /** @type {Compound[]} */
  const compounds = [];
  /** @type {('>' | ' ')[]} */
  const joins = [];
  /** @type {Compound | null} */
  let part = null;
  const text = selector.trim();
  const fail = () => new Error(`pages.mjs: the selector \`${selector}\` is not one select() reads (tag, #id, .class, [attr], [attr=value], with a space or >).`);
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const t = TOKEN.exec(text);
    if (!t || TOKEN.lastIndex === at) throw fail();
    if (t[1] || t[2]) {
      if (!part) throw fail();
      compounds.push(part);
      joins.push(t[1] ? '>' : ' ');
      part = null;
      continue;
    }
    if (t[3]) {
      if (part) throw fail();
      part = { tag: t[3] === '*' ? null : t[3].toLowerCase(), tests: [] };
      continue;
    }
    part ??= { tag: null, tests: [] };
    if (t[4] !== undefined) {
      const id = t[4];
      part.tests.push((el) => el.attrs.id === id);
    } else if (t[5] !== undefined) {
      const cls = t[5];
      part.tests.push((el) => (el.attrs.class ?? '').split(/\s+/).includes(cls));
    } else {
      const attr = /** @type {string} */ (t[6]).toLowerCase();
      const op = t[7];
      const want = t[8] ?? t[9] ?? t[10] ?? '';
      const test = op ? /** @type {(have: string, want: string) => boolean} */ (OPS[op]) : null;
      part.tests.push((el) => Object.hasOwn(el.attrs, attr) && (!test || test(/** @type {string} */ (el.attrs[attr]), want)));
    }
  }
  if (!part) throw fail();
  compounds.push(part);
  const one = (/** @type {Compound} */ c, /** @type {PageElement} */ el) => (c.tag === null || c.tag === el.tag) && c.tests.every((test) => test(el));
  /** @type {(el: PageElement, k: number) => boolean} */
  const matchFrom = (el, k) => {
    if (!one(/** @type {Compound} */ (compounds[k]), el)) return false;
    if (k === 0) return true;
    if (joins[k - 1] === '>') return el.parent !== null && el.parent.tag !== '#document' && matchFrom(el.parent, k - 1);
    for (let up = el.parent; up && up.tag !== '#document'; up = up.parent) if (matchFrom(up, k - 1)) return true;
    return false;
  };
  const match = (/** @type {PageElement} */ el) => matchFrom(el, compounds.length - 1);
  compiled.set(selector, match);
  return match;
}

// The project's server.js redirects `/` here (ticket 63's contract).
const HOME = 'website/';

/**
 * Where a link goes, from a page at a project-relative path. A `file`
 * target is broken when no file is there, or when its `#fragment` names no
 * element on that page.
 * @typedef {{ kind: 'file', path: string, fragment: string, broken: null | 'file' | 'fragment' }
 *   | { kind: 'external', url: string }
 *   | { kind: 'tel', number: string }
 *   | { kind: 'mailto', address: string }
 *   | { kind: 'other', scheme: string }} Target
 */

/** @param {string} text */
const percentDecoded = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/**
 * A project's pages, read through `read` (a project-relative path to its
 * text, or null: a Check passes `repo.read`), and its links resolved as the
 * project's server.js serves them: a path from the project's root, `/`
 * redirected to `website/`, a folder served as its `index.html`.
 * @param {(path: string) => string | null} read
 */
export function openSite(read) {
  /** @type {Map<string, string | null>} */
  const texts = new Map();
  /** @type {Map<string, Page | null>} */
  const pages = new Map();
  const textOf = (/** @type {string} */ path) => {
    if (!texts.has(path)) {
      let text = null;
      try {
        text = read(path);
      } catch {
        // A folder, or a file that can't be read: no page.
      }
      texts.set(path, text);
    }
    return texts.get(path) ?? null;
  };
  /** The page at a project-relative path, or null when there is no file. */
  const page = (/** @type {string} */ path) => {
    if (!pages.has(path)) {
      const text = textOf(path);
      pages.set(path, text === null ? null : readPage(text));
    }
    return pages.get(path) ?? null;
  };
  /**
   * Where `href` goes from the page at `from`.
   * @param {string} href
   * @param {string} from
   * @returns {Target}
   */
  const resolve = (href, from) => {
    const target = href.trim();
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(target)?.[1]?.toLowerCase();
    if (scheme === 'tel') return { kind: 'tel', number: percentDecoded(target.slice(4)).trim() };
    if (scheme === 'mailto') return { kind: 'mailto', address: percentDecoded(target.slice(7).split('?')[0] ?? '').trim() };
    if (scheme === 'http' || scheme === 'https' || target.startsWith('//')) return { kind: 'external', url: target };
    if (scheme) return { kind: 'other', scheme };
    let url;
    try {
      url = new URL(target, new URL(from, 'file:///'));
    } catch {
      return { kind: 'other', scheme: '' };
    }
    let path = percentDecoded(url.pathname).replace(/^\/+/, '');
    if (path === '') path = HOME;
    if (path.endsWith('/')) path += 'index.html';
    else if (textOf(path) === null && textOf(`${path}/index.html`) !== null) path += '/index.html';
    const fragment = percentDecoded(url.hash.slice(1));
    if (textOf(path) === null) return { kind: 'file', path, fragment, broken: 'file' };
    const anchored =
      !fragment ||
      !/\.html?$/i.test(path) ||
      fragment.toLowerCase() === 'top' ||
      /** @type {Page} */ (page(path)).elements.some((el) => el.attrs.id === fragment || (el.tag === 'a' && el.attrs.name === fragment));
    return { kind: 'file', path, fragment, broken: anchored ? null : 'fragment' };
  };
  /**
   * The links on the page at `path` whose file or fragment is missing, in
   * source order, or null when there is no page there.
   * @param {string} path
   * @returns {{ link: Link, target: Target & { kind: 'file' } }[] | null}
   */
  const brokenLinks = (path) => {
    const at = page(path);
    if (!at) return null;
    return at.links.flatMap((link) => {
      const target = resolve(link.href, path);
      return target.kind === 'file' && target.broken ? [{ link, target }] : [];
    });
  };
  return { page, resolve, brokenLinks };
}
