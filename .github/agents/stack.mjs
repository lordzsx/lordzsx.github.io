// Turns the minified frames of a user's stack trace into source positions.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export function resolveStack(stack, mapsDir, root) {
  const out = [];
  let tracer;
  try { tracer = createRequire(path.join(root, 'package.json'))('@jridgewell/trace-mapping'); } catch { return out; }
  const maps = new Map();
  for (const m of String(stack || '').matchAll(/\/assets\/([A-Za-z0-9_.-]+\.js):(\d{1,7}):(\d{1,7})/g)) {
    if (out.length >= 12) break;
    const [, file, line, column] = m;
    if (!maps.has(file)) {
      const p = path.join(mapsDir, 'assets', `${path.basename(file)}.map`);
      maps.set(file, fs.existsSync(p) ? new tracer.TraceMap(fs.readFileSync(p, 'utf8')) : null);
    }
    const map = maps.get(file);
    if (!map) continue;
    const pos = tracer.originalPositionFor(map, { line: Number(line), column: Math.max(0, Number(column) - 1) });
    const at = pos.source?.match(/(?:^|\/)(src\/.+)$/)?.[1];
    if (at) out.push(`${at}:${pos.line}${pos.name ? ` (${pos.name})` : ''}`);
  }
  return [...new Set(out)];
}
