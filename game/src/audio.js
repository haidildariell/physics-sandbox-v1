// WRECKYARD sounds — every effect is synthesised with WebAudio at run
// time, so the game ships zero audio files and makes zero requests.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.unlocked = false; // sound only starts after a user gesture:
    // creating an AudioContext during a scripted scene just spams the
    // console with autoplay warnings and plays nothing.
    this.lastThud = 0;
    window.addEventListener('pointerdown', () => { this.unlocked = true; }, { once: true });
    window.addEventListener('keydown', () => { this.unlocked = true; }, { once: true });
  }

  ensure() {
    if (!this.unlocked) return null;
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, dur, type = 'sine', vol = 0.12, slideTo = 0) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  noise(dur, vol = 0.2, lowpass = 1200) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  thud(speed) {
    const now = performance.now();
    if (now - this.lastThud < 90) return;
    this.lastThud = now;
    const v = Math.min(0.25, speed / 2400);
    this.tone(90 + speed * 0.08, 0.12, 'triangle', v, 45);
  }

  snap() {
    this.noise(0.09, 0.16, 2400);
    this.tone(420, 0.08, 'square', 0.06, 140);
  }

  boom() {
    this.noise(0.7, 0.4, 700);
    this.tone(120, 0.6, 'sine', 0.35, 28);
  }

  pop() {
    this.tone(660, 0.1, 'sine', 0.1, 990);
  }

  star() {
    this.tone(880, 0.12, 'sine', 0.12);
    setTimeout(() => this.tone(1318, 0.18, 'sine', 0.12), 90);
  }

  launch() {
    this.noise(0.5, 0.12, 3000);
    this.tone(180, 0.5, 'sawtooth', 0.05, 720);
  }
}
