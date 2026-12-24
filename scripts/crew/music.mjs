/**
 * Composes and plays a short tune for a clip, from numbers only: no samples,
 * no recordings, nothing borrowed. Key, tempo, chords and melody come from the
 * clip's seed, and the hits land on its cuts.
 */
import { dice } from './plan.js';

const RATE = 44100;
const MOODS = {
  // Fast cuts land on the beat: clips.mjs counts on 130.
  phonk: { bpm: [130, 130], scale: [0, 1, 3, 5, 7, 8, 10], chords: [[0, 0, 5, 6], [0, 0, 1, 0]], kick: [0, 1, 2, 3], hat: true, bass: 0.46 },
  drive: { bpm: [112, 128], scale: [0, 2, 3, 5, 7, 8, 10], chords: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6]], kick: [0, 1, 2, 3], hat: true, bass: 0.34 },
  build: { bpm: [104, 118], scale: [0, 2, 3, 5, 7, 8, 11], chords: [[0, 0, 5, 4], [0, 3, 0, 4]], kick: [0, 2], hat: true, bass: 0.3 },
  ticks: { bpm: [96, 108], scale: [0, 2, 3, 5, 7, 9, 10], chords: [[0, 3, 0, 3], [0, 1, 0, 6]], kick: [0], hat: true, bass: 0.26 },
  calm: { bpm: [84, 96], scale: [0, 2, 4, 5, 7, 9, 11], chords: [[0, 4, 5, 3], [0, 2, 3, 4]], kick: [0, 2], hat: false, bass: 0.24 },
  warm: { bpm: [72, 84], scale: [0, 2, 4, 7, 9, 12, 14], chords: [[0, 3, 1, 4], [0, 1, 3, 2]], kick: [], hat: false, bass: 0.2 },
};

export function compose(mood, seconds, cuts, seed) {
  const roll = dice(`${seed}-music`);
  const m = MOODS[mood];
  const out = new Float32Array(Math.ceil(seconds * RATE));
  const beat = 60 / (m.bpm[0] + roll() * (m.bpm[1] - m.bpm[0]));
  const root = 45 + Math.floor(roll() * 10);
  const chords = m.chords[Math.floor(roll() * m.chords.length)];
  const note = (degree, octave = 0) => 440 * 2 ** ((root + m.scale[((degree % 7) + 7) % 7] + 12 * (Math.floor(degree / 7) + octave) - 69) / 12);
  const add = (at, length, play) => {
    const start = Math.max(0, Math.floor(at * RATE));
    for (let i = 0; i < length * RATE && start + i < out.length; i += 1) out[start + i] += play(i / RATE);
  };
  const tau = 2 * Math.PI;
  const soft = (f, t) => Math.sin(tau * f * t) + 0.35 * Math.sin(tau * 2 * f * t) + 0.12 * Math.sin(tau * 3 * f * t);
  const pluck = (at, f, v) => add(at, 0.5, (t) => v * Math.exp(-t * 9) * soft(f, t) * Math.min(1, t * 400));
  const bars = Math.ceil(seconds / (beat * 4));
  const shape = Array.from({ length: 8 }, () => (roll() < 0.72 ? [0, 2, 4, 7, 9][Math.floor(roll() * 5)] : null));
  for (let bar = 0; bar < bars; bar += 1) {
    const at = bar * beat * 4;
    const chord = chords[bar % 4];
    for (const d of [0, 2, 4]) for (const off of [0.997, 1.003]) {
      const f = note(chord + d, 1) * off;
      const long = beat * 4;
      add(at, long + 0.3, (t) => 0.028 * Math.min(1, t * 3) * Math.min(1, Math.max(0, (long + 0.3 - t) * 3)) * soft(f, t));
    }
    for (let i = 0; i < 4; i += 1) add(at + i * beat, beat * 0.9, (t) => m.bass * 0.5 * Math.exp(-t * 4) * Math.min(1, t * 200) * soft(note(chord, -1), t));
    shape.forEach((d, i) => { if (d !== null) pluck(at + i * beat / 2, note(chord + d, 2), 0.085); });
    for (const k of m.kick) add(at + k * beat, 0.3, (t) => 0.42 * Math.exp(-t * 15) * Math.sin(tau * (46 * t + 6 * (1 - Math.exp(-t * 32)))));
    if (m.hat) for (let i = 0; i < 8; i += 1) add(at + i * beat / 2, 0.05, (t) => (i % 2 ? 0.05 : 0.025) * Math.exp(-t * 90) * (roll() * 2 - 1));
  }
  // A breath of air into every cut.
  for (const cut of cuts) {
    let low = 0;
    add(cut - 0.28, 0.45, (t) => { low += (roll() * 2 - 1 - low) * (0.05 + t * 0.7); return 0.2 * Math.sin(Math.PI * Math.min(1, t / 0.45)) ** 2 * low; });
  }
  for (let i = 0; i < out.length; i += 1) {
    const t = i / RATE;
    out[i] = Math.tanh(out[i] * 1.25) * 0.8 * Math.min(1, t * 20) * Math.min(1, (seconds - t) * 1.6);
  }
  return wav(out);
}

function wav(samples) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
  return b;
}
