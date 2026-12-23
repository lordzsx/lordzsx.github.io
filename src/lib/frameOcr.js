// Tesseract is loaded only when the viewer asks for a frame scan: the initial
// player bundle stays untouched, and the model survives for the whole session.
let workerPromise = null;
let activeProgress = null;

const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/;

function linesFrom(data) {
  if (Array.isArray(data?.lines) && data.lines.length) return data.lines;
  if (Array.isArray(data?.paragraphs)) return data.paragraphs.flatMap(p => p.lines || []);
  return [];
}

export async function ocrJapaneseFrame(canvas, onProgress = null) {
  const { createWorker } = await import('tesseract.js');
  if (!workerPromise) {
    workerPromise = createWorker('jpn+jpn_vert', 1, {
      logger: (m) => {
        if (m?.status === 'recognizing text' && activeProgress) activeProgress(m.progress || 0);
      },
    }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  const worker = await workerPromise;
  activeProgress = onProgress;
  try {
    const { data } = await worker.recognize(canvas);
    const width = canvas.width || 1;
    const height = canvas.height || 1;
    return linesFrom(data)
      .map((line) => {
        const text = String(line?.text || '').replace(/\s+/g, ' ').trim();
        const b = line?.bbox;
        if (!text || !b || !JAPANESE.test(text)) return null;
        return {
          original: text,
          text,
          box: {
            x: (Number(b.x0) / width) * 100,
            y: (Number(b.y0) / height) * 100,
            w: Math.max(0.8, ((Number(b.x1) - Number(b.x0)) / width) * 100),
            h: Math.max(0.8, ((Number(b.y1) - Number(b.y0)) / height) * 100),
          },
          kind: 'ocr',
        };
      })
      .filter(Boolean)
      .slice(0, 60);
  } finally {
    activeProgress = null;
  }
}
