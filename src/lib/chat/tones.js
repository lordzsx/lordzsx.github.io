/* Original sounds, made in the browser: no files, no borrowed music. A note is [start, pitch, length]. */
export const RINGS = {
  zord: ['نداء زورد', 'Zord call', 'triangle', 2.4, [[0, 587, 0.25], [0.12, 880, 0.25], [0.24, 1175, 0.4], [0.5, 1109, 0.25], [0.62, 880, 0.5], [1, 988, 0.25], [1.12, 1319, 0.25], [1.24, 1760, 0.9]]],
  town: ['صباح البلدة', 'Town morning', 'sine', 2.6, [[0, 784, 0.3], [0.22, 988, 0.3], [0.44, 1175, 0.3], [0.66, 1047, 0.5], [1.1, 880, 0.3], [1.32, 988, 0.3], [1.54, 784, 0.8]]],
  mecha: ['إنذار الآلي', 'Mecha alert', 'square', 1.6, [[0, 440, 0.14], [0.18, 660, 0.14], [0.36, 440, 0.14], [0.54, 660, 0.14], [0.72, 1320, 0.4]]],
  night: ['ليل هادئ', 'Quiet night', 'sine', 3.2, [[0, 349, 1.4], [0, 440, 1.4], [0, 523, 1.4], [1.5, 392, 1.5], [1.5, 494, 1.5], [1.5, 587, 1.5]]],
};
export const TONES = {
  quest: ['مهمة جديدة', 'New quest', 'triangle', 0, [[0, 1047, 0.25], [0.11, 1568, 0.6]]],
  sparkle: ['بريق', 'Sparkle', 'sine', 0, [[0, 1319, 0.2], [0.07, 1661, 0.2], [0.14, 1976, 0.2], [0.21, 2637, 0.5]]],
  pop: ['فقاعة', 'Pop', 'sine', 0, [[0, 520, 0.09], [0.06, 880, 0.14]]],
  blade: ['غمد السيف', 'Blade', 'sawtooth', 0, [[0, 2400, 0.08], [0.05, 3100, 0.18], [0.16, 120, 0.25]]],
  blip: ['نقرتان', 'Double blip', 'square', 0, [[0, 988, 0.08], [0.12, 1319, 0.14]]],
};
export const chosen = (key, all, fallback) => { try { const v = localStorage.getItem(key); return all[v] ? v : fallback; } catch { return fallback; } };
export const choose = (key, id) => { try { localStorage.setItem(key, id); } catch { /* kept until the page closes */ } };

let ctx = null;
const audio = () => { ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; };
// Browsers stay silent until the person has touched the page once.
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => { try { audio(); } catch { /* no sound here */ } }, { once: true });

/** Play a tone once; returns a function that cuts it off. */
export function play(tone, loud = 0.14) {
  try {
    const [, , type, , notes] = tone;
    const a = audio(); const out = a.createGain(); out.connect(a.destination);
    const soft = type === 'square' || type === 'sawtooth' ? 0.4 : 1;
    for (const [start, pitch, len] of notes) {
      const t = a.currentTime + 0.03 + start; const osc = a.createOscillator(); const gain = a.createGain();
      osc.type = type; osc.frequency.value = pitch; osc.connect(gain); gain.connect(out);
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(loud * soft, t + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.start(t); osc.stop(t + len);
    }
    return () => out.disconnect();
  } catch { return () => {}; }
}
export const messageSound = (open) => play(TONES[open ? 'pop' : chosen('zord-tone', TONES, 'quest')], open ? 0.05 : 0.14);
