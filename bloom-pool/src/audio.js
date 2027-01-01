// Everything is synthesised; the context is only created by the Sound button.
export class Audio {
  constructor() { this.on = false; this.last = 0; }
  toggle() {
    if (!this.ctx) this.init(); this.on = !this.on; this.ctx.resume();
    const g = this.master.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(this.on ? .8 : 0, t, .25); return this.on;
  }
  init() {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = c.createGain(); this.master.gain.value = 0; const lim = c.createDynamicsCompressor(); this.master.connect(lim).connect(c.destination);
    const n = c.sampleRate * 4, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let p = 0;
    for (let i = 0; i < n; i++) { p = p * .97 + (Math.random() * 2 - 1) * .2; d[i] = p; }
    for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); } // soften the loop seam
    const bed = (f, q, g, lfo, rate) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; const flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = f; flt.Q.value = q;
      const a = c.createGain(); a.gain.value = g; const o = c.createOscillator(), og = c.createGain(); o.frequency.value = lfo; og.gain.value = g * .6; o.connect(og).connect(a.gain); o.start(); s.connect(flt).connect(a).connect(this.master); s.start(); return a; };
    bed(420, .7, .16, .13, 1); bed(950, 1.1, .07, .31, .8); this.swirlGain = bed(300, 1.3, .0001, .9, .6);
    const loop = () => { if (this.on && !document.hidden) this.plink(.035 + Math.random() * .04, Math.random() * 1.6 - .8); setTimeout(loop, 500 + Math.random() * 1900); }; loop();
  }
  out(pan, g) { const a = this.ctx.createGain(); a.gain.value = g; if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-.8, Math.min(.8, pan)); a.connect(p).connect(this.master); } else a.connect(this.master); return a; }
  plink(g, pan, f = 500 + Math.random() * 700) {
    if (!this.on) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), a = c.createGain();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + .07); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(1, t + .005); a.gain.exponentialRampToValueAtTime(.001, t + .13);
    o.connect(a).connect(this.out(pan, g)); o.start(t); o.stop(t + .15);
  }
  splash(s, pan) {
    if (!this.on) return; const c = this.ctx, t = c.currentTime; if (t - this.last < .04) return; this.last = t; s = Math.min(1, s);
    const n = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); n.buffer = this.noise; f.type = 'bandpass'; f.Q.value = .8;
    f.frequency.setValueAtTime(900 + 1500 * s, t); f.frequency.exponentialRampToValueAtTime(380, t + .45); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(1, t + .012); a.gain.exponentialRampToValueAtTime(.001, t + .25 + .4 * s);
    n.connect(f).connect(a).connect(this.out(pan, .25 + 1.1 * s)); n.start(t, Math.random() * 3, .8);
    const o = c.createOscillator(), b = c.createGain(); o.frequency.setValueAtTime(210 - 60 * s, t); o.frequency.exponentialRampToValueAtTime(75, t + .16); b.gain.setValueAtTime(.45 * s, t); b.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(b).connect(this.out(pan, .7)); o.start(t); o.stop(t + .25);
    for (let i = 0; i < 2 + s * 4; i++) setTimeout(() => this.plink(.05 + .05 * s, pan + Math.random() * .4 - .2), 90 + Math.random() * 380);
  }
  swirl(s) { if (this.ctx) this.swirlGain.gain.setTargetAtTime(.0001 + .28 * s, this.ctx.currentTime, .2); }
  hide(h) { if (this.ctx) h ? this.ctx.suspend() : this.on && this.ctx.resume(); }
}
