/**
 * Browser side of the translation team (supabase/functions/translate-team).
 * Order of work: translate → review → every line under 90 takes the reviewer's
 * rewrite → only those lines are reviewed again. A line that is still under 90
 * is marked for a human, never shown as approved.
 * Pure on purpose (the network call is passed in) so it can be tested.
 */
export const PASS = 90;
export const BATCH_LINES = 40;
const BATCH_CHARS = 4000;

export class TeamError extends Error {
  constructor(code) { super(code); this.code = code; }
}

/** One line of pasted text = one bubble. */
export function parseLines(text) {
  return String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
    .map((original, i) => ({ id: i + 1, original }));
}

const stamp = (s) => {
  const m = s.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/);
  return m ? (Number(m[1] || 0) * 3600) + (Number(m[2]) * 60) + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000 : NaN;
};

/** SRT or VTT → lines that remember their timing. */
export function parseSubtitles(text) {
  const out = [];
  for (const block of String(text || '').replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n(?:[ \t]*\n)+/)) {
    const rows = block.split('\n');
    const at = rows.findIndex((row) => row.includes('-->'));
    if (at < 0) continue;
    const time = rows[at].trim();
    const [from, to] = time.split('-->').map(stamp);
    const original = rows.slice(at + 1).join('\n').replace(/<[^>]+>|\{\\[^}]*\}/g, '').trim();
    if (!original || !(to > from)) continue;
    out.push({ id: out.length + 1, original, time, seconds: Math.round((to - from) * 100) / 100 });
  }
  return out;
}

export function toSrt(lines) {
  const clock = (s) => {
    const ms = Math.round(stamp(s) * 1000);
    const pad = (n, w = 2) => String(n).padStart(w, '0');
    return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
  };
  return lines.map((l, i) => {
    const [from, to] = l.time.split('-->');
    return `${i + 1}\n${clock(from)} --> ${clock(to)}\n${l.text}\n`;
  }).join('\n');
}

export function toBatches(lines) {
  const out = [];
  let size = 0;
  for (const line of lines) {
    const last = out[out.length - 1];
    if (!last || last.length >= BATCH_LINES || size + line.original.length > BATCH_CHARS) { out.push([line]); size = line.original.length; }
    else { last.push(line); size += line.original.length; }
  }
  return out;
}

const norm = (s) => String(s || '').trim().toLowerCase();

/** New terms are added; an entry that already exists always wins. */
export function mergeGlossary(current = [], found = []) {
  const known = new Set(current.map((g) => norm(g.term)));
  const out = [...current];
  for (const g of found) {
    if (!norm(g.term) || !String(g.translation || '').trim() || known.has(norm(g.term))) continue;
    known.add(norm(g.term));
    out.push(g);
  }
  return out;
}

const withReview = (line, r) => ({
  ...line, score: r.score, issue: r.issue,
  parts: { accuracy: r.accuracy, voice: r.voice, consistency: r.consistency, fit: r.fit },
});

async function runBatch(call, job, lines, image, onStep) {
  const base = { lang: job.lang, kind: job.kind, work: job.work, brief: job.brief };
  onStep('translate');
  const first = await call({ ...base, step: 'translate', glossary: job.glossary, lines, image });
  const glossary = mergeGlossary(job.glossary, first.glossary);
  const source = new Map(lines.map((l) => [l.id, l]));
  let done = first.lines.map((l) => ({ ...source.get(l.id), ...l }));
  if (!done.length) return { lines: [], glossary };

  const review = (list) => call({ ...base, step: 'review', glossary, image, lines: list });
  try {
    onStep('review');
    const marks = new Map((await review(done)).lines.map((r) => [r.id, r]));
    done = done.map((l) => withReview(l, marks.get(l.id)));
    const retry = done.filter((l) => l.score < PASS && marks.get(l.id).rewrite && marks.get(l.id).rewrite !== l.text)
      .map((l) => ({ ...l, text: marks.get(l.id).rewrite }));
    if (retry.length) {
      onStep('rewrite');
      const again = new Map((await review(retry)).lines.map((r) => [r.id, r]));
      const better = new Map(retry.map((l) => [l.id, withReview(l, again.get(l.id))]));
      done = done.map((l) => {
        const next = better.get(l.id);
        return next && next.score > l.score ? { ...next, before: l.text, beforeScore: l.score } : l;
      });
    }
  } catch (e) {
    // The translation is already here; losing the review must not lose it.
    return { lines: done, glossary, error: e };
  }
  return { lines: done, glossary };
}

/**
 * Run the whole job. `onUpdate({ lines, glossary, step, batch, batches })` fires
 * as work finishes. Returns the same shape with `error` when it stopped early:
 * finished batches are always kept.
 */
export async function runTeam(call, job, onUpdate = () => {}, cancelled = () => false) {
  const batches = job.image ? [[]] : toBatches(job.lines);
  let lines = [];
  let glossary = job.glossary || [];
  for (let i = 0; i < batches.length; i += 1) {
    if (cancelled()) return { lines, glossary, error: new TeamError('cancelled') };
    let part;
    try {
      part = await runBatch(call, { ...job, glossary }, batches[i], job.image || null,
        (step) => onUpdate({ lines, glossary, step, batch: i + 1, batches: batches.length }));
    } catch (error) { return { lines, glossary, error }; }
    lines = [...lines, ...part.lines];
    glossary = part.glossary;
    onUpdate({ lines, glossary, step: 'done', batch: i + 1, batches: batches.length });
    if (part.error) return { lines, glossary, error: part.error };
  }
  return { lines, glossary };
}

export function summary(lines) {
  const scored = lines.filter((l) => Number.isFinite(l.score));
  return {
    score: scored.length ? Math.round(scored.reduce((n, l) => n + l.score, 0) / scored.length) : null,
    approved: scored.filter((l) => l.score >= PASS).length,
    weak: scored.filter((l) => l.score < PASS).length,
    unscored: lines.length - scored.length,
    rewritten: lines.filter((l) => l.before).length,
  };
}
