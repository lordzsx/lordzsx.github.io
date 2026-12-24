// The only hands the writing agent has: read, search and edit site files.
// It cannot run commands, open the network or reach any other path.
import fs from 'node:fs';
import path from 'node:path';
import { editable } from './guard.mjs';
import { outline } from './repomap.mjs';

const str = { type: 'STRING' };
const int = { type: 'INTEGER' };
const fn = (name, description, properties, required) => ({ name, description, parameters: { type: 'OBJECT', properties, required } });

export const DECLARATIONS = [
  fn('list_files', 'List site source files whose path contains the text (all when empty).', { contains: str }, []),
  fn('search', 'Find a literal text in the source, case-insensitive. Returns path:line: text.', { text: str, path_contains: str }, ['text']),
  fn('outline', 'Names defined in a file with their line numbers. Use it before reading a long file.', { path: str }, ['path']),
  fn('read_file', 'Read lines of a file (up to 400 per call). Read only the part you need. Files under supabase/functions and workers can be read, not edited.', { path: str, start: int, end: int }, ['path']),
  fn('replace', 'Replace one exact piece of a file. old_text must occur exactly once; copy it without the line numbers.', { path: str, old_text: str, new_text: str }, ['path', 'old_text', 'new_text']),
  fn('create_file', 'Create a new file under src/.', { path: str, content: str }, ['path', 'content']),
  fn('delete_file', 'Delete a file under src/ that nothing uses any more.', { path: str }, ['path']),
  fn('finish', 'The change is complete.', { summary_ar: { type: 'STRING', description: 'What changed for users and why, 1-3 plain Arabic sentences, no code' } }, ['summary_ar']),
  fn('no_change', 'Nothing in the site files should change (question answered, outside cause, not reproducible in code, or out of reach).', { reason_ar: { type: 'STRING', description: 'Plain Arabic explanation or answer for the admin' } }, ['reason_ar']),
];

/** Skills nobody handed over: the agent reads the list and opens what fits by itself. */
export const OPEN_SKILL = fn('open_skill', 'Read the know-how of a skill from the list "More skills". Open one as soon as the work touches its subject.', { name: str }, ['name']);
const MAX_OPENED = 4; // each one stays in the conversation, and room is scarce
export function skillOpener(library, opened) {
  return ({ name }) => {
    const found = library.find((s) => s.name === name);
    if (!found) throw new Error('There is no such skill in the list.');
    if (!opened.has(name) && opened.size >= MAX_OPENED) throw new Error('You have opened enough skills. Go on with the work.');
    opened.add(name);
    return { skill: name, content: found.content };
  };
}

export function makeTools(root) {
  const real = (p) => {
    if (!editable(p)) throw new Error('This path is outside the site files you may use.');
    const full = path.join(root, p);
    let probe = full;
    while (!fs.existsSync(probe)) probe = path.dirname(probe);
    const base = fs.realpathSync(root);
    const resolved = fs.realpathSync(probe);
    if (resolved !== base && !resolved.startsWith(base + path.sep)) throw new Error('This path leaves the site.');
    return full;
  };
  // Server code explains many failures. It can be read here but never changed.
  const readable = (p) => {
    if (typeof p === 'string' && /^(supabase\/functions|workers)\/[\w./-]+\.(ts|js|mjs)$/.test(p) && !p.split('/').some((x) => ['', '.', '..'].includes(x))) {
      const full = path.join(root, p);
      if (fs.existsSync(full) && fs.realpathSync(full) === path.join(fs.realpathSync(root), p)) return full;
      throw new Error('There is no such file.');
    }
    return real(p);
  };
  const all = () => {
    const out = ['index.source.html', 'sw.js', 'manifest.json', 'tailwind.config.js'].filter((f) => fs.existsSync(path.join(root, f)));
    const walk = (dir) => {
      for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(p);
        else if (e.isFile() && editable(p)) out.push(p);
      }
    };
    walk('src');
    return out.sort();
  };
  return {
    list_files: ({ contains = '' }) => ({ files: all().filter((f) => f.toLowerCase().includes(String(contains).toLowerCase())) }),
    search: ({ text, path_contains = '' }) => {
      const needle = String(text || '').toLowerCase();
      if (needle.length < 2) throw new Error('Search text is too short.');
      const hits = [];
      for (const f of all()) {
        if (!f.toLowerCase().includes(String(path_contains).toLowerCase())) continue;
        const lines = fs.readFileSync(path.join(root, f), 'utf8').split('\n');
        for (let i = 0; i < lines.length; i += 1) {
          if (!lines[i].toLowerCase().includes(needle)) continue;
          hits.push(`${f}:${i + 1}: ${lines[i].trim().slice(0, 180)}`);
          if (hits.length >= 40) return { hits, note: 'Only the first 40 are shown. Narrow the search.' };
        }
      }
      return { hits };
    },
    outline: ({ path: p }) => {
      const text = fs.readFileSync(readable(p), 'utf8');
      return { total_lines: text.split('\n').length, names: outline(text).slice(0, 200).join(' ') };
    },
    read_file: ({ path: p, start = 1, end }) => {
      const lines = fs.readFileSync(readable(p), 'utf8').split('\n');
      const from = Math.max(1, Number(start) || 1);
      const to = Math.min(lines.length, Number(end) || from + 249, from + 399);
      return { total_lines: lines.length, text: lines.slice(from - 1, to).map((l, i) => `${from + i}| ${l.length > 1200 ? `${l.slice(0, 1200)}…[cut]` : l}`).join('\n') };
    },
    replace: ({ path: p, old_text, new_text }) => {
      const full = real(p);
      const before = fs.readFileSync(full, 'utf8');
      // Files with Windows line ends keep them.
      const crlf = before.includes('\r\n');
      const fit = (t) => { const n = String(t ?? '').replace(/\r\n/g, '\n'); return crlf ? n.replace(/\n/g, '\r\n') : n; };
      const from = fit(old_text);
      if (!from) throw new Error('old_text is empty.');
      const count = before.split(from).length - 1;
      if (count !== 1) throw new Error(count ? `old_text occurs ${count} times. Include more surrounding lines.` : 'old_text was not found. Read the file again and copy it exactly.');
      const at = before.indexOf(from);
      fs.writeFileSync(full, before.slice(0, at) + fit(new_text) + before.slice(at + from.length));
      return { ok: true };
    },
    delete_file: ({ path: p }) => {
      const full = real(p);
      if (!p.startsWith('src/') || !fs.lstatSync(full).isFile()) throw new Error('Only files under src/ can be deleted.');
      fs.unlinkSync(full);
      return { ok: true };
    },
    create_file: ({ path: p, content }) => {
      const full = real(p);
      if (!p.startsWith('src/')) throw new Error('New files belong under src/.');
      if (fs.existsSync(full)) throw new Error('The file exists. Use replace.');
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, String(content ?? ''));
      return { ok: true };
    },
  };
}
