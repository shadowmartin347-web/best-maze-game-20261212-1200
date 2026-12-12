// audio.js — every sound is synthesised with WebAudio: no audio files.
// A low dripping-cave pad underfoot, soft steps, and bright little chimes
// for gems, keys and the gate, so a find is heard before it is read.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambient = null;
  }

  ensure() {
    if (this.ctx || typeof window === "undefined") return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = "sine", gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, gain = 0.08, freq = 900, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  startAmbient() {
    this.ensure();
    if (!this.ctx || this.ambient) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle"; osc.frequency.value = 55;
    osc2.type = "sine"; osc2.frequency.value = 82.5;
    g.gain.value = 0.035;
    osc.connect(g); osc2.connect(g); g.connect(this.master);
    osc.start(); osc2.start();
    this.ambient = { osc, osc2, g };
    this.drip();
  }

  drip() {
    if (!this.ctx) return;
    this.tone(1180, 0.18, "sine", 0.045, 620);
    this.dripTimer = setTimeout(() => this.drip(), 2600 + Math.random() * 4200);
  }

  step() { this.noise(0.05, 0.035, 500 + Math.random() * 250); }
  bump() { this.tone(96, 0.09, "square", 0.05, 70); }
  gem() { this.tone(1320, 0.16, "sine", 0.12); this.tone(1980, 0.22, "sine", 0.09, null, 0.06); }
  key() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.24, "triangle", 0.13, null, i * 0.08)); }
  heart() { this.tone(659, 0.2, "triangle", 0.12); this.tone(988, 0.3, "triangle", 0.12, null, 0.1); }
  chalk() { this.noise(0.12, 0.06, 2400); }
  flare() { this.noise(0.5, 0.14, 1600); this.tone(440, 0.45, "sawtooth", 0.05, 1320); }
  trap() { this.noise(0.16, 0.16, 3200); this.tone(220, 0.25, "square", 0.1, 110); }
  caught() { this.tone(392, 0.35, "sawtooth", 0.14, 98); this.noise(0.3, 0.12, 700); }
  wardenNear() { this.tone(146, 0.22, "triangle", 0.07, 138); }
  gateLocked() { this.tone(196, 0.18, "square", 0.09); this.tone(185, 0.24, "square", 0.09, null, 0.14); }
  gateOpen() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.4, "triangle", 0.13, null, i * 0.11)); }
  levelClear() { [659, 784, 988, 1318, 1568].forEach((f, i) => this.tone(f, 0.45, "triangle", 0.13, null, i * 0.1)); }
  gameOver() { [440, 349, 262, 196].forEach((f, i) => this.tone(f, 0.55, "triangle", 0.13, null, i * 0.18)); }
  victory() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.6, "triangle", 0.14, null, i * 0.14)); }
  tick() { this.tone(1568, 0.06, "square", 0.045); }
}
