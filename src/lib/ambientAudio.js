// Ambient soundscape generated live with the Web Audio API (no audio files, no
// network). Each mood is a slow pad of detuned oscillators through a low-pass
// filter; changing mood cross-fades between layers.
const MOODS = {
  calm:    { notes: [261.6, 329.6, 392.0, 523.3], cutoff: 900,  lfo: 0.10, wave: 'sine' },      // C major
  warm:    { notes: [174.6, 220.0, 261.6, 329.6], cutoff: 800,  lfo: 0.14, wave: 'triangle' },  // F maj7
  sad:     { notes: [220.0, 261.6, 329.6, 440.0], cutoff: 600,  lfo: 0.07, wave: 'sine' },      // A minor
  tense:   { notes: [98.0, 116.5, 146.8, 196.0],  cutoff: 420,  lfo: 0.22, wave: 'sawtooth' },  // G minor low
  intense: { notes: [110.0, 164.8, 220.0, 329.6], cutoff: 1200, lfo: 0.45, wave: 'sawtooth' },  // pulsing A5
};

export class Ambient {
  constructor() { this.ctx = null; this.master = null; this.layers = {}; this.mood = null; this.vol = 0.35; }
  _init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no-webaudio');
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.ctx.destination);
  }
  _layer(mood) {
    if (this.layers[mood]) return this.layers[mood];
    const c = this.ctx, def = MOODS[mood];
    const gain = c.createGain(); gain.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = def.cutoff; lp.Q.value = 0.7;
    lp.connect(gain); gain.connect(this.master);
    const lfo = c.createOscillator(); lfo.frequency.value = def.lfo;
    const lfoGain = c.createGain(); lfoGain.gain.value = def.cutoff * 0.35;
    lfo.connect(lfoGain); lfoGain.connect(lp.frequency); lfo.start();
    const oscs = def.notes.flatMap((f) => [-5, 5].map((cents) => {
      const o = c.createOscillator(); o.type = def.wave; o.frequency.value = f; o.detune.value = cents;
      const g = c.createGain(); g.gain.value = 0.05 / def.notes.length * 2;
      o.connect(g); g.connect(lp); o.start(); return o;
    }));
    this.layers[mood] = { gain, oscs, lfo };
    return this.layers[mood];
  }
  async start(mood = 'calm') {
    this._init();
    await this.ctx.resume();
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.linearRampToValueAtTime(this.vol, this.ctx.currentTime + 1.5);
    this.setMood(mood);
  }
  setMood(mood) {
    if (!this.ctx || !MOODS[mood] || mood === this.mood) return;
    const t = this.ctx.currentTime;
    Object.entries(this.layers).forEach(([m, l]) => { if (m !== mood) { l.gain.gain.cancelScheduledValues(t); l.gain.gain.linearRampToValueAtTime(0, t + 3); } });
    const l = this._layer(mood);
    l.gain.gain.cancelScheduledValues(t); l.gain.gain.linearRampToValueAtTime(1, t + 3);
    this.mood = mood;
  }
  setVolume(v) { this.vol = v; if (this.ctx) this.master.gain.linearRampToValueAtTime(v, this.ctx.currentTime + 0.2); }
  stop() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.linearRampToValueAtTime(0, t + 0.8);
    const ctx = this.ctx, layers = this.layers;
    this.ctx = null; this.master = null; this.layers = {}; this.mood = null;
    setTimeout(() => { Object.values(layers).forEach((l) => { l.oscs.forEach((o) => { try { o.stop(); } catch { /* stopped */ } }); try { l.lfo.stop(); } catch { /* stopped */ } }); ctx.close().catch(() => {}); }, 1000);
  }
}
