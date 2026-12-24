// Every sound is made here from oscillators and noise: no recordings, nothing to license.
import { englishVoice } from '../core/voice';
import { clamp } from '../core/math';
import type { Settings } from '../core/settings';
import type { Sound } from '../enemies/enemy';

type Ear = { x: number; y: number; z: number; yaw: number };
interface Tone { f: number; to?: number; time: number; type?: OscillatorType; gain: number; at?: number; attack?: number }
interface Hiss { from: number; to?: number; q?: number; time: number; gain: number; at?: number; kind?: BiquadFilterType; attack?: number }

export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private effects!: GainNode; private music!: GainNode; private echo!: ConvolverNode; private wet!: GainNode;
  private noise!: AudioBuffer;
  private layers: Record<'pad' | 'pulse' | 'wind' | 'hum' | 'shield' | 'cloak' | 'surge', GainNode> | null = null;
  private ear: Ear = { x: 0, y: 0, z: 0, yaw: 0 };
  private beat = 0; private nextBeat = 0; private tension = 0;
  private voiceOn = false;

  constructor(private settings: Settings) {}

  /** Browsers only allow sound after a click or key press. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {}); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const c = this.ctx = new Ctx();
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -14; limiter.ratio.value = 8; limiter.release.value = 0.18;
    this.master = c.createGain(); this.effects = c.createGain(); this.music = c.createGain();
    this.effects.connect(this.master); this.music.connect(this.master); this.master.connect(limiter); limiter.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.echo = c.createConvolver();
    const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 3.2 * (i < 900 ? i / 900 : 1); }
    this.echo.buffer = ir;
    this.wet = c.createGain(); this.wet.gain.value = 0.16;
    this.effects.connect(this.echo); this.echo.connect(this.wet); this.wet.connect(this.master);
    this.buildLayers(c);
    this.apply();
  }

  apply() {
    if (!this.ctx) return;
    const s = this.settings, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.mute ? 0 : s.master, t, 0.05);
    this.effects.gain.setTargetAtTime(s.effects, t, 0.05);
    this.music.gain.setTargetAtTime(s.music * 0.8, t, 0.05);
    if (s.mute || !s.spokenLogs) this.hush();
  }

  suspend(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); if (on) this.hush(); }

  private buildLayers(c: AudioContext) {
    const layer = (out: AudioNode) => { const g = c.createGain(); g.gain.value = 0; g.connect(out); return g; };
    const osc = (f: number, type: OscillatorType, to: AudioNode, gain: number, detune = 0) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; o.detune.value = detune; g.gain.value = gain; o.connect(g); g.connect(to); o.start(); return o; };
    const filter = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    const loop = (to: AudioNode, rate = 1) => { const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; n.playbackRate.value = rate; n.connect(to); n.start(); };
    const wobble = (p: AudioParam, f: number, depth: number) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.value = depth; o.connect(g); g.connect(p); o.start(); };
    const pad = layer(this.music), pulse = layer(this.music), wind = layer(this.effects), hum = layer(this.effects), shield = layer(this.effects), cloak = layer(this.effects), surge = layer(this.music);
    // Slow minor chord with a filter that opens and closes like breathing.
    const pf = filter('lowpass', 420, 1.2, pad); wobble(pf.frequency, 0.045, 190);
    for (const [f, g] of [[55, 0.2], [82.41, 0.12], [110, 0.09], [130.81, 0.075], [164.81, 0.045], [246.94, 0.03]]) { osc(f, 'sawtooth', pf, g, -5); osc(f, 'sawtooth', pf, g, 6); }
    const bell = filter('bandpass', 1300, 6, pad); wobble(bell.frequency, 0.07, 500); osc(659.25, 'triangle', bell, 0.05); osc(987.77, 'triangle', bell, 0.03, 4);
    const wf = filter('bandpass', 420, 0.7, wind); wobble(wf.frequency, 0.11, 190); loop(wf, 0.6);
    const hf = filter('lowpass', 170, 2, hum); osc(50, 'sawtooth', hf, 0.4); osc(100.6, 'square', hf, 0.12); loop(filter('bandpass', 900, 3, layerGain(c, hum, 0.03)), 0.8);
    osc(180, 'sine', shield, 0.3); osc(271, 'sine', shield, 0.14); wobble(shield.gain, 7, 0.02);
    const cf = filter('bandpass', 2400, 9, cloak); wobble(cf.frequency, 0.6, 900); loop(cf, 1);
    const sf = filter('lowpass', 900, 3, surge); for (const f of [55, 110, 165, 220.6, 330]) osc(f, 'sawtooth', sf, 0.09);
    this.layers = { pad, pulse, wind, hum, shield, cloak, surge };
    this.nextBeat = c.currentTime;
  }

  private place(p: { x: number; y: number; z: number } | null, volume: number): { out: AudioNode; gain: number } | null {
    if (!this.ctx) return null;
    if (!p) return { out: this.effects, gain: volume };
    const dx = p.x - this.ear.x, dz = p.z - this.ear.z, d = Math.hypot(dx, p.y - this.ear.y, dz);
    const gain = (volume * 1.15) / (1 + (d / 9) ** 1.6);
    if (gain < 0.012) return null;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = clamp((dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / (d + 2), -0.85, 0.85);
    if (d > 14) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 9000 / (1 + (d - 14) / 14); pan.connect(f); f.connect(this.effects); } else pan.connect(this.effects);
    return { out: pan, gain };
  }

  private play(tones: Tone[], hisses: Hiss[] = [], p: { x: number; y: number; z: number } | null = null, volume = 1) {
    const spot = this.place(p, volume);
    if (!spot || !this.ctx) return;
    const c = this.ctx, now = c.currentTime + 0.002;
    const shape = (g: GainNode, at: number, time: number, peak: number, attack: number) => { g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak * spot.gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + time); };
    for (const t of tones) {
      const o = c.createOscillator(), g = c.createGain(), at = now + (t.at ?? 0);
      o.type = t.type ?? 'sine'; o.frequency.setValueAtTime(t.f, at);
      if (t.to) o.frequency.exponentialRampToValueAtTime(t.to, at + t.time);
      shape(g, at, t.time, t.gain, t.attack ?? 0.004); o.connect(g); g.connect(spot.out); o.start(at); o.stop(at + t.time + 0.02);
    }
    for (const h of hisses) {
      const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), at = now + (h.at ?? 0);
      n.buffer = this.noise; f.type = h.kind ?? 'bandpass'; f.Q.value = h.q ?? 1; f.frequency.setValueAtTime(h.from, at);
      if (h.to) f.frequency.exponentialRampToValueAtTime(h.to, at + h.time);
      shape(g, at, h.time, h.gain, h.attack ?? 0.003); n.connect(f); f.connect(g); g.connect(spot.out); n.start(at, Math.random()); n.stop(at + h.time + 0.02);
    }
  }

  enemy(name: Sound, p: { x: number; y: number; z: number }, v = 1) {
    const r = 0.94 + Math.random() * 0.12;
    switch (name) {
      case 'charge': return this.play([{ f: 220 * r, to: 1250, time: 0.55, type: 'sawtooth', gain: 0.1, attack: 0.3 }, { f: 440, to: 2500, time: 0.55, gain: 0.09, attack: 0.3 }], [], p, v);
      case 'shot': return this.play([{ f: 720 * r, to: 130, time: 0.16, type: 'sawtooth', gain: 0.24 }, { f: 1500 * r, to: 300, time: 0.08, type: 'square', gain: 0.09 }], [{ from: 3200, to: 600, time: 0.1, gain: 0.3 }], p, v);
      case 'heavy': return this.play([{ f: 300, to: 34, time: 0.7, type: 'sawtooth', gain: 0.5 }, { f: 90, to: 28, time: 0.9, gain: 0.8 }], [{ from: 2500, to: 150, time: 0.6, gain: 0.7 }], p, v);
      case 'alert': return this.play([{ f: 520, time: 0.09, type: 'square', gain: 0.12 }, { f: 780, time: 0.09, type: 'square', gain: 0.12, at: 0.11 }, { f: 1040, time: 0.18, type: 'square', gain: 0.12, at: 0.22 }], [], p, v);
      case 'lost': return this.play([{ f: 700, to: 340, time: 0.35, type: 'square', gain: 0.08 }], [], p, v);
      case 'hurt': return this.play([{ f: 900 * r, to: 340, time: 0.07, type: 'square', gain: 0.1 }], [{ from: 4200 * r, to: 1500, time: 0.09, q: 2, gain: 0.4 }], p, v);
      case 'armour': return this.play([{ f: 2100 * r, to: 1700, time: 0.16, type: 'triangle', gain: 0.16 }], [{ from: 6000, time: 0.05, q: 3, gain: 0.3 }], p, v);
      case 'explode': return this.play([{ f: 130, to: 26, time: 0.9, gain: 1 }], [{ from: 1800, to: 70, time: 1.3, kind: 'lowpass', gain: 1.2 }, { from: 5000, to: 900, time: 0.25, gain: 0.5 }], p, v);
      case 'step': return this.play([{ f: 74 * r, to: 30, time: 0.2, gain: 0.8 }], [{ from: 700, to: 160, time: 0.14, gain: 0.5 }, { from: 2600, time: 0.05, q: 3, gain: 0.12, at: 0.05 }], p, v);
      case 'slam': return this.play([{ f: 95, to: 22, time: 1.1, gain: 1.2 }], [{ from: 900, to: 60, time: 1.2, kind: 'lowpass', gain: 1.4 }], p, v);
      case 'stun': return this.play([{ f: 1300, to: 70, time: 0.75, type: 'sawtooth', gain: 0.2 }], [{ from: 5200, to: 700, time: 0.6, q: 4, gain: 0.35 }], p, v);
      case 'leap': return this.play([{ f: 180, to: 620, time: 0.3, type: 'sawtooth', gain: 0.2 }], [{ from: 700, to: 3400, time: 0.3, gain: 0.35 }], p, v);
      case 'hum': return;
    }
  }

  pulse() { const r = 0.96 + Math.random() * 0.08; this.play([{ f: 1500 * r, to: 210, time: 0.13, type: 'sawtooth', gain: 0.17 }, { f: 190, to: 62, time: 0.13, gain: 0.5 }], [{ from: 5200, to: 900, time: 0.09, gain: 0.3 }]); }
  shock() { this.play([{ f: 460, to: 36, time: 0.45, type: 'sawtooth', gain: 0.34 }, { f: 120, to: 30, time: 0.6, gain: 0.95 }, { f: 2400, to: 300, time: 0.25, type: 'square', gain: 0.07 }], [{ from: 3600, to: 180, time: 0.42, kind: 'lowpass', gain: 0.8 }]); }
  pistol() { const r = 0.97 + Math.random() * 0.06; this.play([{ f: 980 * r, to: 120, time: 0.17, type: 'sawtooth', gain: 0.2 }, { f: 240, to: 55, time: 0.17, gain: 0.6 }], [{ from: 4200, to: 700, time: 0.12, gain: 0.45 }]); }
  bow() { this.play([{ f: 210, to: 90, time: 0.16, type: 'triangle', gain: 0.3 }, { f: 1900, to: 700, time: 0.12, gain: 0.05 }], [{ from: 2600, to: 900, time: 0.14, q: 2, gain: 0.16 }]); }
  rail() { this.play([{ f: 3200, to: 90, time: 0.5, type: 'sawtooth', gain: 0.2 }, { f: 160, to: 26, time: 0.9, gain: 1 }, { f: 700, to: 2600, time: 0.5, gain: 0.06, at: 0.35 }], [{ from: 7000, to: 300, time: 0.55, gain: 0.7 }]); }
  empty() { this.play([{ f: 320, to: 250, time: 0.06, type: 'square', gain: 0.09 }]); }
  recharge(done: boolean) { if (done) this.play([{ f: 620, to: 1240, time: 0.16, gain: 0.16 }], [{ from: 3800, time: 0.04, q: 4, gain: 0.3 }]); else this.play([{ f: 900, to: 200, time: 0.3, type: 'triangle', gain: 0.12 }, { f: 160, to: 820, time: 0.85, type: 'sawtooth', gain: 0.045, at: 0.3, attack: 0.5 }], [{ from: 2100, time: 0.05, q: 3, gain: 0.3 }, { from: 2700, time: 0.05, q: 3, gain: 0.3, at: 0.22 }]); }
  mode() { this.play([{ f: 440, time: 0.05, type: 'square', gain: 0.07 }, { f: 660, time: 0.07, type: 'square', gain: 0.07, at: 0.07 }], [{ from: 3000, time: 0.04, q: 4, gain: 0.25 }]); }
  hit(weak: boolean, kill: boolean) { if (kill) this.play([{ f: 880, time: 0.07, gain: 0.2 }, { f: 1320, time: 0.16, gain: 0.2, at: 0.06 }]); else this.play([{ f: weak ? 2100 : 1400, time: 0.045, gain: weak ? 0.2 : 0.11 }]); }
  hurt(shielded: boolean) { if (shielded) this.play([{ f: 520, to: 210, time: 0.22, gain: 0.3 }], [{ from: 2600, to: 700, time: 0.16, q: 3, gain: 0.35 }]); else this.play([{ f: 150, to: 50, time: 0.22, gain: 0.8 }], [{ from: 1300, to: 300, time: 0.18, gain: 0.6 }]); }
  step(strong: boolean, metal: boolean) { const r = 0.85 + Math.random() * 0.3; this.play([{ f: (metal ? 190 : 88) * r, to: 48, time: 0.08, gain: strong ? 0.24 : 0.14 }], [{ from: (metal ? 2300 : 1050) * r, to: 380, time: metal ? 0.09 : 0.11, q: metal ? 2.4 : 0.8, gain: strong ? 0.26 : 0.15 }]); }
  jump() { this.play([{ f: 130, to: 240, time: 0.12, gain: 0.16 }], [{ from: 900, to: 1900, time: 0.12, gain: 0.12 }]); }
  land(speed: number) { this.play([{ f: 85, to: 34, time: 0.18, gain: clamp(speed / 14, 0.2, 0.8) }], [{ from: 800, to: 200, time: 0.15, gain: clamp(speed / 16, 0.15, 0.6) }]); }
  scanner() { this.play([{ f: 760, to: 1900, time: 0.5, gain: 0.2 }, { f: 1900, to: 760, time: 0.9, gain: 0.08, at: 0.24 }], [{ from: 1200, to: 7000, time: 0.7, q: 6, gain: 0.2 }]); }
  ability(on: boolean, name: 'shield' | 'cloak') { const f = name === 'shield' ? 180 : 520; this.play([{ f: on ? f : f * 2, to: on ? f * 2.4 : f * 0.6, time: 0.35, type: 'triangle', gain: 0.24 }], [{ from: on ? 600 : 3000, to: on ? 4000 : 500, time: 0.35, q: 2, gain: 0.25 }]); }
  refuse() { this.play([{ f: 210, time: 0.09, type: 'square', gain: 0.08 }, { f: 170, time: 0.12, type: 'square', gain: 0.08, at: 0.1 }]); }
  beep(good = true) { this.play(good ? [{ f: 880, time: 0.07, gain: 0.14 }, { f: 1175, time: 0.12, gain: 0.14, at: 0.08 }] : [{ f: 330, time: 0.12, type: 'square', gain: 0.1 }, { f: 233, time: 0.24, type: 'square', gain: 0.1, at: 0.13 }]); }
  tick() { this.play([{ f: 1250, time: 0.03, type: 'square', gain: 0.03 }]); }
  objective() { this.play([{ f: 392, time: 0.5, gain: 0.12, attack: 0.03 }, { f: 587, time: 0.7, gain: 0.12, at: 0.12, attack: 0.03 }]); }
  boot() { this.play([{ f: 60, to: 240, time: 1.8, type: 'sawtooth', gain: 0.12, attack: 1 }, ...[523, 659, 784, 1047].map((f, i) => ({ f, time: 0.9, gain: 0.13, at: 0.7 + i * 0.16 }))], [{ from: 300, to: 5000, time: 1.6, q: 2, gain: 0.2, attack: 1 }]); }
  door(p: { x: number; y: number; z: number }) { this.play([{ f: 52, to: 40, time: 2.6, type: 'sawtooth', gain: 0.5, attack: 0.2 }, { f: 70, to: 30, time: 0.6, gain: 1, at: 2.5 }], [{ from: 500, to: 240, time: 2.7, gain: 0.8, attack: 0.2 }], p, 1.4); }
  zap(p: { x: number; y: number; z: number }, v = 1) { this.play([{ f: 95 + Math.random() * 50, time: 0.12, type: 'sawtooth', gain: 0.25 }], [{ from: 5200, to: 2600, time: 0.1, q: 1.4, gain: 0.6 }], p, v); }
  thunder() { this.play([{ f: 60, to: 26, time: 3.4, gain: 0.5, at: 0.7, attack: 0.3 }], [{ from: 420, to: 60, time: 3.8, kind: 'lowpass', gain: 0.9, at: 0.7, attack: 0.25 }, { from: 1400, to: 200, time: 0.8, kind: 'lowpass', gain: 0.35, at: 0.9 }]); }
  boom() { this.play([{ f: 48, to: 24, time: 3, gain: 1.1 }, { f: 72, to: 30, time: 2.2, type: 'triangle', gain: 0.5 }], [{ from: 300, to: 50, time: 2.4, kind: 'lowpass', gain: 0.9 }]); }

  /** Reads a log aloud when the browser has an English voice. The text is always on screen as well. */
  speak(text: string, pitch = 1, rate = 1) {
    if (!this.settings.spokenLogs || this.settings.mute || !('speechSynthesis' in window)) return;
    try {
      const english = englishVoice(speechSynthesis.getVoices());
      if (!english) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      // Android goes by the language, not the voice; without it the phone's own language reads the English text.
      u.voice = english.voice; u.lang = english.lang;
      u.pitch = pitch; u.rate = rate; u.volume = clamp(this.settings.master * this.settings.effects, 0, 1);
      this.voiceOn = true; speechSynthesis.speak(u);
    } catch { /* speech is an extra */ }
  }
  hush() { if (this.voiceOn) { this.voiceOn = false; try { speechSynthesis.cancel(); } catch { /* fine */ } } }

  /** @param tension 0 calm .. 1 fight @param surge the phenomenon */
  update(dt: number, ear: Ear, s: { tension: number; indoor: number; shield: boolean; cloak: boolean; surge: number; active: boolean }) {
    this.ear = ear;
    if (!this.ctx || !this.layers || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, set = (g: GainNode, v: number, k = 0.4) => g.gain.setTargetAtTime(v, t, k);
    this.tension += (s.tension - this.tension) * Math.min(1, dt * (s.tension > this.tension ? 1.6 : 0.35));
    set(this.layers.pad, 0.5 - this.tension * 0.22, 0.8); set(this.layers.wind, s.active ? 0.13 * (1 - s.indoor * 0.85) : 0.05, 0.8);
    set(this.layers.hum, s.active ? 0.02 + s.indoor * 0.17 : 0, 0.6); set(this.layers.shield, s.shield ? 0.16 : 0, 0.08); set(this.layers.cloak, s.cloak ? 0.14 : 0, 0.12); set(this.layers.surge, s.surge * 0.5, 0.8);
    this.wet.gain.setTargetAtTime(0.14 + s.indoor * 0.3, t, 0.4);
    // Fight music: a low sequence at 112 beats a minute that only sounds while there is danger.
    while (this.nextBeat < t + 0.12) {
      const at = Math.max(this.nextBeat, t + 0.005), i = this.beat % 16, k = this.tension;
      if (k > 0.05) {
        const note = [55, 55, 0, 55, 65.41, 0, 55, 0, 55, 55, 0, 73.42, 0, 65.41, 49, 0][i];
        if (note) this.note(at, note, 0.17, 'sawtooth', 0.32 * k, 260 + 900 * k);
        if (i % 4 === 0) this.drum(at, 0.75 * k);
        if (i % 8 === 4) this.snare(at, 0.22 * k);
        if (i % 2 === 1) this.snare(at, 0.05 * k, 8000);
      }
      this.beat++; this.nextBeat = at + 60 / 112 / 4;
    }
  }
  private note(at: number, f: number, time: number, type: OscillatorType, gain: number, cut: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), b = c.createBiquadFilter();
    o.type = type; o.frequency.value = f; b.type = 'lowpass'; b.Q.value = 6; b.frequency.setValueAtTime(cut, at); b.frequency.exponentialRampToValueAtTime(120, at + time);
    g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.001, at + time); o.connect(b); b.connect(g); g.connect(this.music); o.start(at); o.stop(at + time + 0.02);
  }
  private drum(at: number, gain: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(125, at); o.frequency.exponentialRampToValueAtTime(36, at + 0.16); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.28); o.connect(g); g.connect(this.music); o.start(at); o.stop(at + 0.3);
  }
  private snare(at: number, gain: number, f = 1900) {
    const c = this.ctx!, n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noise; b.type = f > 5000 ? 'highpass' : 'bandpass'; b.frequency.value = f; g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.001, at + (f > 5000 ? 0.04 : 0.16)); n.connect(b); b.connect(g); g.connect(this.music); n.start(at, Math.random()); n.stop(at + 0.2);
  }
}

function layerGain(c: AudioContext, to: AudioNode, v: number) { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }
