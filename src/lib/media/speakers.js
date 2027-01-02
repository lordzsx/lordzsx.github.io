/* When people talk over each other: the line that was there first stays at the bottom, the rest go to the top. */
export function splitSpeakers(cues) {
  let texts = [...cues].sort((a, b) => a.start - b.start).map((c) => String(c.text || '').trim()).filter(Boolean);
  // One cue can hold two people, each line starting with a dash.
  if (texts.length === 1) {
    const lines = texts[0].split('\n');
    if (lines.length > 1 && lines.every((l) => /^\s*[-–—]/.test(l))) texts = lines;
  }
  return { main: texts[0] || '', others: texts.slice(1).join('\n') };
}
