import { world } from '../game/GameLoop';
import type { GameEvent } from '../game/events';
import { clamp } from '../game/math';

/**
 * Everything you hear is synthesised here with WebAudio: no samples, so nothing
 * to license and nothing to download. Swap any method for a sample player later.
 */
class AudioManager {
  private ctx: AudioContext | null = null;
  private sfx!: GainNode; private music!: GainNode; private noise!: AudioBuffer;
  private roll!: { gain: GainNode; filter: BiquadFilterNode; hum: GainNode; osc: OscillatorNode };
  private slide!: GainNode; private windGain!: GainNode;
  private vol = { sound: 0.8, music: 0.5 };
  private nextBeat = 0; private beat = 0; private timer: number | undefined;
  private paused = false;

  /** Must be called from a user gesture; safe to call repeatedly. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; }
    const Ctx = window.AudioContext;
    if (!Ctx) return;
    const ctx = (this.ctx = new Ctx());
    const out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.music = ctx.createGain();
    this.sfx.connect(out); this.music.connect(out);
    this.setVolumes(this.vol.sound, this.vol.music);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const loop = (type: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = this.noise; src.loop = true; filter.type = type; filter.frequency.value = freq; filter.Q.value = q; gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.sfx); src.start();
      return { filter, gain };
    };
    const osc = ctx.createOscillator(), hum = ctx.createGain();
    osc.type = 'triangle'; osc.frequency.value = 60; hum.gain.value = 0; osc.connect(hum).connect(this.sfx); osc.start();
    this.roll = { ...loop('bandpass', 400, 0.7), hum, osc };
    this.slide = loop('bandpass', 1900, 1.6).gain;
    this.windGain = loop('highpass', 1400, 0.3).gain;
    this.nextBeat = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 60);
  }

  setVolumes(sound: number, music: number) {
    this.vol = { sound, music };
    if (!this.ctx) return;
    this.sfx.gain.setTargetAtTime(sound, this.ctx.currentTime, 0.03);
    this.music.gain.setTargetAtTime(music * 0.55 * (this.paused ? 0.35 : 1), this.ctx.currentTime, 0.08);
  }
  setPaused(p: boolean) { this.paused = p; this.setVolumes(this.vol.sound, this.vol.music); }
  resume() { void this.ctx?.resume(); }
  suspend() { void this.ctx?.suspend(); }

  /** Continuous sounds follow the rider; called once per frame. */
  update(silent: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, p = world.player, v = clamp(p.speed / 27, 0, 1);
    const on = !silent && p.grounded && !p.bailed && world.mode !== 'countdown' ? 1 : 0;
    const quiet = world.mode === 'attract' ? 0.25 : 1;
    this.roll.gain.gain.setTargetAtTime(on * quiet * v * 0.34, t, 0.04);
    this.roll.filter.frequency.setTargetAtTime(260 + v * 900, t, 0.06);
    this.roll.hum.gain.setTargetAtTime(on * quiet * v * 0.1, t, 0.05);
    this.roll.osc.frequency.setTargetAtTime(38 + v * 80, t, 0.06);
    this.slide.gain.setTargetAtTime(on * quiet * (p.sliding ? 0.5 * clamp(v + 0.2, 0, 1) : 0), t, 0.03);
    this.windGain.gain.setTargetAtTime(silent ? 0 : quiet * v * v * 0.07, t, 0.1);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, when = 0, bus = this.sfx) {
    const ctx = this.ctx!, t = Math.max(ctx.currentTime, when), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }
  private burst(type: BiquadFilterType, freq: number, dur: number, vol: number, when = 0, bus = this.sfx) {
    const ctx = this.ctx!, t = Math.max(ctx.currentTime, when), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  ui(kind: 'hover' | 'press' = 'press') {
    this.unlock();
    if (this.ctx) this.tone('square', kind === 'press' ? 520 : 760, kind === 'press' ? 880 : 760, 0.07, kind === 'press' ? 0.12 : 0.04);
  }

  onEvent(e: GameEvent) {
    if (!this.ctx || world.mode === 'attract') return;
    switch (e.type) {
      case 'jump': this.burst('bandpass', 2200, 0.07, 0.9); this.tone('triangle', 210, 90, 0.09, 0.5); break;
      case 'land': this.tone('sine', 130, 48, 0.16, e.hard ? 0.9 : 0.6); this.burst('lowpass', 1400, 0.1, e.hard ? 0.8 : 0.5); break;
      case 'trickStart': this.burst('bandpass', 3200, 0.16, 0.22); break;
      case 'hit': this.tone('square', 180, 60, 0.14, 0.35); this.burst('bandpass', 900, 0.18, 0.8); break;
      case 'bail': this.tone('sine', 120, 34, 0.4, 1); this.burst('lowpass', 900, 0.45, 1); break;
      case 'score': [0, 4, 7, ...(e.big ? [12] : [])].forEach((n, i) => this.tone('triangle', 660 * 2 ** ((n + (e.multiplier - 1) * 2) / 12), 660 * 2 ** ((n + (e.multiplier - 1) * 2) / 12), 0.16, 0.2, this.ctx!.currentTime + i * 0.05)); break;
      case 'comboLost': this.tone('triangle', 420, 200, 0.22, 0.2); break;
      case 'respawn': this.tone('triangle', 300, 600, 0.18, 0.2); break;
      case 'count': this.tone('square', e.n ? 440 : 880, e.n ? 440 : 880, e.n ? 0.14 : 0.45, 0.2); break;
      case 'finish': [0, 4, 7, 12, 16].forEach((n, i) => this.tone('sawtooth', 523 * 2 ** (n / 12), 523 * 2 ** (n / 12), 0.45, 0.16, this.ctx!.currentTime + i * 0.09)); break;
      case 'failed': [0, -3, -7].forEach((n, i) => this.tone('sawtooth', 330 * 2 ** (n / 12), 320 * 2 ** (n / 12), 0.4, 0.15, this.ctx!.currentTime + i * 0.18)); break;
    }
  }

  // --- music: an original eight-bar loop, sequenced just ahead of the clock ---
  private schedule() {
    const ctx = this.ctx!;
    if (ctx.state !== 'running') return;
    if (this.nextBeat < ctx.currentTime) this.nextBeat = ctx.currentTime + 0.05;
    while (this.nextBeat < ctx.currentTime + 0.2) { this.sixteenth(this.beat, this.nextBeat); this.nextBeat += 60 / 138 / 4; this.beat = (this.beat + 1) % 128; }
  }
  private sixteenth(n: number, t: number) {
    const bar = Math.floor(n / 16), i = n % 16, full = world.mode === 'racing' || world.mode === 'countdown';
    const roots = [5, 7, 4, 9, 5, 7, 0, 0], minor = [0, 0, 1, 1, 0, 0, 0, 0];
    const root = roots[bar], third = minor[bar] ? 3 : 4, hz = (s: number, oct: number) => 32.703 * 2 ** (oct + s / 12);
    const b = this.music;
    if (full) {
      if (i % 4 === 0) this.tone('sine', 150, 44, 0.16, 0.85, t, b);
      if (i === 4 || i === 12) { this.burst('highpass', 1600, 0.13, 0.4, t, b); this.tone('triangle', 240, 150, 0.09, 0.25, t, b); }
      if (i % 2 === 0) this.burst('highpass', 7500, i % 4 === 2 ? 0.09 : 0.03, 0.16, t, b);
    }
    if (i % 2 === 0 || i === 7) this.tone('sawtooth', hz(root, i % 8 === 6 ? 2 : 1), hz(root, i % 8 === 6 ? 2 : 1), 0.13, full ? 0.17 : 0.09, t, b);
    const arp = [0, third, 7, 12, 7, third, 11 - (minor[bar] ? 1 : 0), 7];
    if (i % 2 === 1 || !full) this.tone('triangle', hz(root + arp[(i + bar) % 8], 4), hz(root + arp[(i + bar) % 8], 4), 0.18, 0.1, t, b);
    // Lead: pentatonic phrase, answered every other bar.
    const lead: (number | null)[][] = [
      [9, null, null, 7, null, null, 4, null, 7, null, null, null, 9, null, 12, null], [14, null, null, 12, null, null, 9, null, 7, null, null, null, null, null, null, null],
      [4, null, null, 7, null, null, 9, null, 7, null, 4, null, 2, null, 4, null], [0, null, null, null, 4, null, 7, null, 9, null, null, null, null, null, null, null],
    ];
    const note = lead[bar % 4][i];
    if (full && note !== null) this.tone('square', hz(note, 4), hz(note, 4), 0.22, 0.075, t, b);
  }
  dispose() { clearInterval(this.timer); void this.ctx?.close(); this.ctx = null; }
}

export const audio = new AudioManager();
