/**
 * Opens a novel file and hands the reader one shape for every format:
 * { title, author, dir, subjects, cover, chapters: [{ title, size }], toc,
 *   render(index) -> { nodes, ... }, close() }
 *
 * Text from a book is never put on the page as HTML. Each chapter is rebuilt
 * from a short list of allowed tags with no attributes copied over, so a file
 * from the internet cannot run a script, load a tracker or restyle the site.
 */
import { decodeText, resolvePath, splitChapters, textDirection } from './text';

export class BookError extends Error {
  constructor(code) { super(code); this.name = 'BookError'; this.code = code; }
}

export const MAX_BOOK_BYTES = 80 * 1024 * 1024;

const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };
const extOf = (name) => String(name || '').toLowerCase().split('.').pop();
/** Drawings (svg) are skipped: they can carry scripts and links. */
const imageType = (path) => MIME[extOf(path)] || '';

const parseXml = (text) => {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (!doc.getElementsByTagName('parsererror').length) return doc;
  return new DOMParser().parseFromString(text, 'text/html');
};
/** Tag lookup that ignores the prefix, since books write both dc:title and title. */
const all = (root, name) => [...root.getElementsByTagName('*')].filter((el) => el.localName.toLowerCase() === name);
const textOf = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

/** XHTML first: the HTML parser misreads <title/> and <a id="x"/>. */
function bodyOf(text) {
  let doc = new DOMParser().parseFromString(text, 'application/xhtml+xml');
  if (doc.getElementsByTagName('parsererror').length) doc = new DOMParser().parseFromString(text, 'text/html');
  return all(doc, 'body')[0] || doc.documentElement;
}

const KEEP = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'em', 'i', 'strong', 'b', 'u', 's', 'sub', 'sup', 'small', 'br', 'hr', 'blockquote', 'ul', 'ol', 'li', 'ruby', 'rt', 'rp', 'pre', 'code', 'table', 'tbody', 'thead', 'tr', 'td', 'th', 'figure', 'figcaption', 'dl', 'dt', 'dd']);
const DROP = new Set(['script', 'style', 'head', 'title', 'meta', 'link', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'video', 'audio', 'canvas', 'template', 'noscript', 'math']);
const BOX = new Set(['div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'center', 'body', 'nav']);
const BLOCK_INSIDE = /^(p|div|section|article|h[1-6]|ul|ol|table|blockquote|figure|hr|pre|dl|center|aside|header|footer|main)$/;

function rebuild(source, target, ctx) {
  for (const node of source.childNodes) {
    if (node.nodeType === 3 || node.nodeType === 4) {
      if (node.nodeValue) target.append(document.createTextNode(node.nodeValue));
      continue;
    }
    if (node.nodeType !== 1) continue;
    const name = node.localName.toLowerCase();
    if (DROP.has(name)) continue;
    const id = node.getAttribute('id') || node.getAttribute('name');
    if (name === 'img' || name === 'image') {
      const href = node.getAttribute('src') || node.getAttribute('href') || node.getAttribute('xlink:href');
      const { path } = resolvePath(ctx.path, href);
      if (!href || !ctx.hasImage(path)) continue;
      const img = document.createElement('img');
      img.dataset.path = path;
      img.alt = node.getAttribute('alt') || '';
      img.decoding = 'async';
      ctx.images.push(img);
      target.append(img);
      continue;
    }
    let el;
    if (KEEP.has(name)) el = document.createElement(name);
    else if (name === 'a') {
      const href = node.getAttribute('href') || '';
      if (href && !/^[a-z][a-z0-9+.-]*:/i.test(href)) {
        el = document.createElement('a');
        const to = resolvePath(ctx.path, href);
        el.dataset.path = to.path;
        el.dataset.anchor = to.anchor;
        el.setAttribute('role', 'link');
        el.tabIndex = 0;
      } else el = document.createElement('span');
    } else if (BOX.has(name)) {
      // A box that only holds words is a paragraph; one that holds blocks is not.
      const holdsBlocks = [...node.children].some((child) => BLOCK_INSIDE.test(child.localName.toLowerCase()));
      el = document.createElement(holdsBlocks || !node.textContent.trim() ? 'div' : 'p');
    } else el = document.createElement('span');
    if (id) el.dataset.id = id;
    if (name === 'td' || name === 'th') {
      const span = Number(node.getAttribute('colspan'));
      if (span > 1 && span < 50) el.colSpan = span;
    }
    target.append(el);
    rebuild(node, el, ctx);
  }
}

async function openEpub(buffer) {
  const { default: JSZip } = await import('jszip');
  let zip;
  try { zip = await JSZip.loadAsync(buffer); } catch { throw new BookError('broken'); }
  const byLower = new Map(Object.keys(zip.files).map((name) => [name.toLowerCase(), name]));
  const entry = (path) => zip.file(path) || zip.file(byLower.get(String(path).toLowerCase()) || '\u0000');
  const read = async (path) => { const file = entry(path); return file ? decodeText(await file.async('arraybuffer')) : ''; };

  const container = await read('META-INF/container.xml');
  const opfPath = all(parseXml(container || '<x/>'), 'rootfile')[0]?.getAttribute('full-path')
    || Object.keys(zip.files).find((name) => /\.opf$/i.test(name));
  if (!opfPath || !entry(opfPath)) throw new BookError('broken');
  const opf = parseXml(await read(opfPath));

  const manifest = new Map();
  for (const item of all(opf, 'item')) {
    const { path } = resolvePath(opfPath, item.getAttribute('href'));
    manifest.set(item.getAttribute('id'), { path, type: item.getAttribute('media-type') || '', props: item.getAttribute('properties') || '' });
  }
  const spineEl = all(opf, 'spine')[0];
  const spine = all(opf, 'itemref')
    .map((ref) => manifest.get(ref.getAttribute('idref')))
    .filter((item) => item && entry(item.path) && !/image\//.test(item.type));
  if (!spine.length) throw new BookError('empty');

  // Shop copy protection encrypts the chapters themselves. Encrypted fonts are
  // common in free books and do not matter here.
  const locked = await read('META-INF/encryption.xml');
  if (locked) {
    const names = new Set(all(parseXml(locked), 'cipherreference').map((el) => resolvePath('', el.getAttribute('URI')).path));
    if (spine.some((item) => names.has(item.path))) throw new BookError('locked');
  }

  const indexOf = new Map(spine.map((item, i) => [item.path, i]));
  const toc = [];
  const addToc = (from, href, label, depth) => {
    const to = resolvePath(from, href);
    const chapter = indexOf.get(to.path);
    if (chapter != null && label) toc.push({ title: label, chapter, anchor: to.anchor, depth });
  };
  const nav = [...manifest.values()].find((item) => /\bnav\b/.test(item.props));
  if (nav) {
    const doc = parseXml(await read(nav.path));
    const navs = all(doc, 'nav');
    const list = navs.find((el) => /toc/.test(el.getAttribute('epub:type') || el.getAttribute('type') || '')) || navs[0];
    for (const link of list ? all(list, 'a') : []) {
      let depth = -1;
      for (let up = link.parentElement; up && up !== list; up = up.parentElement) if (up.localName.toLowerCase() === 'ol') depth += 1;
      addToc(nav.path, link.getAttribute('href'), textOf(link), Math.max(0, depth));
    }
  }
  const ncx = manifest.get(spineEl?.getAttribute('toc')) || [...manifest.values()].find((item) => /ncx/.test(item.type));
  if (!toc.length && ncx) {
    for (const point of all(parseXml(await read(ncx.path)), 'navpoint')) {
      let depth = 0;
      for (let up = point.parentElement; up; up = up.parentElement) if (up.localName.toLowerCase() === 'navpoint') depth += 1;
      addToc(ncx.path, all(point, 'content')[0]?.getAttribute('src'), textOf(all(point, 'text')[0]), depth);
    }
  }

  const metaCover = all(opf, 'meta').find((el) => el.getAttribute('name') === 'cover')?.getAttribute('content');
  const coverItem = [...manifest.values()].find((item) => /cover-image/.test(item.props))
    || manifest.get(metaCover)
    || [...manifest.entries()].find(([id, item]) => /cover/i.test(`${id} ${item.path}`) && imageType(item.path))?.[1];
  const blobOf = async (path) => {
    const type = imageType(path);
    const file = type ? entry(path) : null;
    return file ? new Blob([await file.async('arraybuffer')], { type }) : null;
  };

  const urls = new Map();
  const titles = new Map();
  for (const item of toc) if (!titles.has(item.chapter)) titles.set(item.chapter, item.title);
  const lang = textOf(all(opf, 'language')[0]).toLowerCase();
  let dir = /^(ar|fa|he|ur|ps|ckb)\b/.test(lang) ? 'rtl' : lang ? 'ltr' : '';
  if (!dir || dir === 'ltr') {
    // Many Arabic books are saved with the language left on English.
    const middle = spine[Math.floor(spine.length / 2)];
    const words = bodyOf(await read(middle.path)).textContent || '';
    if (words.trim()) dir = textDirection(words);
  }

  return {
    format: 'epub',
    title: textOf(all(opf, 'title')[0]),
    author: all(opf, 'creator').map(textOf).filter(Boolean).join(', '),
    subjects: all(opf, 'subject').flatMap((el) => textOf(el).split(/\s*[/,;]\s*/)).filter(Boolean).slice(0, 20),
    dir: dir || 'ltr',
    cover: coverItem ? await blobOf(coverItem.path) : null,
    chapters: spine.map((item, i) => ({ title: titles.get(i) || '', size: Math.max(1, entry(item.path)._data?.uncompressedSize || 1) })),
    toc: toc.length ? toc : spine.map((_, i) => ({ title: '', chapter: i, anchor: '', depth: 0 })),
    chapterAt: (path) => indexOf.get(path),
    async render(index) {
      const item = spine[index];
      const body = bodyOf(await read(item.path));
      const root = document.createElement('div');
      const ctx = { path: item.path, images: [], hasImage: (path) => !!(imageType(path) && entry(path)) };
      rebuild(body, root, ctx);
      await Promise.all(ctx.images.map(async (img) => {
        const { path } = img.dataset;
        if (!urls.has(path)) urls.set(path, blobOf(path).then((blob) => (blob ? URL.createObjectURL(blob) : '')));
        const url = await urls.get(path);
        if (url) img.src = url; else img.remove();
      }));
      return [...root.childNodes];
    },
    close() { urls.forEach((url) => url.then((u) => u && URL.revokeObjectURL(u)).catch(() => {})); urls.clear(); },
  };
}

function openText(buffer, name) {
  const text = decodeText(buffer);
  if (!text.trim()) throw new BookError('empty');
  // A renamed picture or program decodes to control characters.
  // eslint-disable-next-line no-control-regex
  if ((text.slice(0, 4000).match(/[\u0000-\u0008\u000E-\u001F]/g) || []).length > 20) throw new BookError('unsupported');
  const parts = splitChapters(text);
  return {
    format: 'txt',
    title: String(name || '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim(),
    author: '',
    subjects: [],
    dir: textDirection(text),
    cover: null,
    chapters: parts.map((part) => ({ title: part.title, size: Math.max(1, part.paragraphs.join('').length) })),
    toc: parts.map((part, i) => ({ title: part.title, chapter: i, anchor: '', depth: 0 })),
    chapterAt: () => undefined,
    async render(index) {
      const part = parts[index];
      const nodes = [];
      if (part.title) { const h = document.createElement('h2'); h.textContent = part.title; nodes.push(h); }
      for (const line of part.paragraphs) { const p = document.createElement('p'); p.textContent = line; nodes.push(p); }
      return nodes;
    },
    close() {},
  };
}

/** Open the bytes of a .epub or .txt file. Throws BookError with a short code. */
export async function openBook(buffer, name = '') {
  if (!buffer?.byteLength) throw new BookError('empty');
  if (buffer.byteLength > MAX_BOOK_BYTES) throw new BookError('tooBig');
  const head = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  if (head[0] === 0x50 && head[1] === 0x4b) return openEpub(buffer);
  if (['epub', 'pdf', 'mobi', 'azw', 'azw3', 'doc', 'docx', 'rar'].includes(extOf(name))) {
    throw new BookError(extOf(name) === 'epub' ? 'broken' : 'unsupported');
  }
  return openText(buffer, name);
}
