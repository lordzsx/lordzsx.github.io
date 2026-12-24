// A map of the source for the writing agent: which files fit the request and
// what is inside them. Built without AI, so it costs no request and saves the
// many searches an agent otherwise starts with.
import fs from 'node:fs';
import path from 'node:path';

const STOP = new Set('the and for with that this from into when what where which must stay unchanged user users admin site page want wants should make change changes task words team lead own all any are not only also have has they them their every each new use used using text show shown shows file files component code currently ensure existing keep add src lib components pages jsx const return import export function true false null'.split(' '));

/** Names defined at the top level of a file, with their lines. */
export function outline(text) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    const m = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/.exec(line);
    if (m && m[1].length > 2) out.push(`${m[1]}:${i + 1}`);
  });
  return out;
}

/** camelCase, paths and sentences as plain lowercase words. */
export function words(text) {
  return (String(text).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z][a-z0-9]{2,}|[\u0600-\u06ff]{3,}/g) || []).filter((w) => !STOP.has(w));
}

export function rank(request, files) {
  const wanted = [...new Set(words(request))].slice(0, 80);
  const literal = [...String(request).matchAll(/["'`«“]([^"'`»”\n]{4,60})["'`»”]/g)].map((m) => m[1]);
  const bags = files.map((f) => ({ ...f, names: new Set(words(`${f.path} ${f.symbols.join(' ')}`)), body: new Set(words(f.text)) }));
  const rarity = new Map(wanted.map((w) => [w, Math.log(1 + bags.length / (1 + bags.filter((b) => b.body.has(w)).length))]));
  return bags.map((b) => {
    let score = 0;
    for (const w of wanted) score += (b.names.has(w) ? 3 : b.body.has(w) ? 1 : 0) * rarity.get(w);
    for (const l of literal) if (b.text.includes(l)) score += 12;
    if (/\.test\.js$/.test(b.path)) score *= 0.4;
    // Very long files contain every word; that says little about them.
    return { path: b.path, symbols: b.symbols, lines: b.lines, score: score / (1 + Math.log10(1 + b.lines / 400)) };
  }).filter((b) => b.score > 0).sort((a, b) => b.score - a.score);
}

export function repoMap(root, request, limit = 12) {
  const files = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && /\.(jsx?|css)$/.test(e.name)) {
        const text = fs.readFileSync(path.join(root, p), 'utf8');
        files.push({ path: p, text, symbols: outline(text), lines: text.split('\n').length });
      }
    }
  }('src'));
  return rank(request, files).slice(0, limit).map((f) => `${f.path} (${f.lines} lines) ${f.symbols.slice(0, 14).join(' ')}`);
}
