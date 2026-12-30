// Procedural Web Audio horror soundscape + selected CC0 Kenney samples (from the user's Google Drive).
const SAMPLES = {
  step0: "footstep00.ogg", step1: "footstep01.ogg", step2: "footstep02.ogg", step3: "footstep03.ogg", step4: "footstep04.ogg", step5: "footstep05.ogg",
  bell0: "impactBell_heavy_000.ogg", bell1: "impactBell_heavy_002.ogg", glass: "impactGlass_heavy_001.ogg",
  punch: "impactPunch_medium_001.ogg", metal: "impactMetal_heavy_001.ogg", slice: "knifeSlice.ogg",
  creak: "creak1.ogg", door: "doorOpen_1.ogg", latch: "metalLatch.ogg", book: "bookOpen.ogg", cloth: "cloth1.ogg",
  draw: "drawKnife1.ogg", click: "metalClick.ogg", coins: "handleCoins.ogg",
};

export class AudioEngine {
  constructor() {
    this.ctx = null; this.buffers = {}; this.muted = false; this.heartRate = 0; this.heartTimer = 0;
    this.whisperTimer = 6; this.droneGain = null;
  }
  async unlock() {
    if (this.ctx) { if (this.ctx.state === "suspended") await this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.master.connect(this.comp); this.comp.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.amb = ctx.createGain(); this.amb.gain.value = 0.8; this.amb.connect(this.master);
    // noise buffer
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.startDrone();
    // load samples
    await Promise.all(Object.entries(SAMPLES).map(async ([k, f]) => {
      try {
        const r = await fetch("./assets/audio/" + f);
        const ab = await r.arrayBuffer();
        this.buffers[k] = await ctx.decodeAudioData(ab);
      } catch (e) { /* sample optional */ }
    }));
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05); }
  startDrone() {
    const ctx = this.ctx;
    const g = this.droneGain = ctx.createGain(); g.gain.value = 0.0; g.connect(this.amb);
    g.gain.setTargetAtTime(0.22, ctx.currentTime, 3);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 320; lp.Q.value = 2; lp.connect(g);
    const freqs = [55, 55.6, 82.4, 110.3, 77.8];
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? "sawtooth" : "sine"; o.frequency.value = f;
      const og = ctx.createGain(); og.gain.value = i === 4 ? 0.08 : 0.18;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.03 + i * 0.017;
      const lg = ctx.createGain(); lg.gain.value = 0.08;
      lfo.connect(lg); lg.connect(og.gain); lfo.start();
      o.connect(og); og.connect(lp); o.start();
    });
    // wind noise
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 420; bp.Q.value = 0.7;
    const ng = ctx.createGain(); ng.gain.value = 0.05;
    const wlfo = ctx.createOscillator(); wlfo.frequency.value = 0.07; const wg = ctx.createGain(); wg.gain.value = 0.035;
    wlfo.connect(wg); wg.connect(ng.gain); wlfo.start();
    n.connect(bp); bp.connect(ng); ng.connect(this.amb); n.start();
    // sub rumble
    const sub = ctx.createOscillator(); sub.type = "sine"; sub.frequency.value = 32;
    const sg = ctx.createGain(); sg.gain.value = 0.12; sub.connect(sg); sg.connect(this.amb); sub.start();
  }
  env(gain, t, a, peak, d) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  tone(freq, dur, type = "sine", vol = 0.3, slide = 0, dest = null) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = ctx.createGain(); this.env(g, t, 0.01, vol, dur);
    o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, vol = 0.3, filter = "bandpass", freq = 1200, q = 1, slide = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filter; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    const g = ctx.createGain(); this.env(g, t, 0.005, vol, dur);
    n.connect(f); f.connect(g); g.connect(this.sfx); n.start(t); n.stop(t + dur + 0.05);
  }
  sample(name, vol = 1, rate = 1) {
    if (!this.ctx || !this.buffers[name]) return false;
    const s = this.ctx.createBufferSource(); s.buffer = this.buffers[name]; s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = vol;
    s.connect(g); g.connect(this.sfx); s.start();
    return true;
  }
  footstep() { const i = Math.floor(Math.random() * 6); if (!this.sample("step" + i, 0.35, 0.85 + Math.random() * 0.2)) this.noise(0.08, 0.15, "lowpass", 600); }
  swing() { this.noise(0.18, 0.25, "bandpass", 2400, 0.8, -1800); }
  hit() { if (!this.sample("slice", 0.7, 0.9 + Math.random() * 0.2)) this.noise(0.12, 0.4, "bandpass", 1800); this.tone(90, 0.12, "sine", 0.35, -40); }
  hurt() { if (!this.sample("punch", 0.9, 0.8)) this.noise(0.2, 0.5, "lowpass", 500); this.tone(140, 0.3, "sawtooth", 0.12, -90); }
  bell(v = 1) { if (!this.sample(Math.random() < 0.5 ? "bell0" : "bell1", 0.8 * v, 0.8 + Math.random() * 0.15)) { this.tone(520, 1.6, "sine", 0.3 * v); this.tone(1310, 1.2, "sine", 0.12 * v); } }
  dash() { this.noise(0.25, 0.25, "bandpass", 900, 0.6, 1200); if (this.buffers.cloth) this.sample("cloth", 0.5, 1.1); }
  lantern(on) { this.sample("click", 0.6, on ? 1 : 0.8); this.noise(0.12, 0.08, "highpass", 3000); if (on) this.tone(1800, 0.08, "triangle", 0.05); }
  urn() { if (!this.sample("glass", 0.8, 0.7)) this.noise(0.3, 0.4, "highpass", 2500); }
  chest() { this.sample("creak", 0.8, 0.8); setTimeout(() => this.sample("latch", 0.7), 350); }
  door() { this.sample("door", 0.6, 0.7); }
  pickup() { this.tone(660, 0.25, "triangle", 0.18); setTimeout(() => this.tone(990, 0.4, "triangle", 0.14), 90); }
  coins() { if (!this.sample("coins", 0.6)) this.pickup(); }
  brazier() { this.noise(0.9, 0.35, "lowpass", 800, 0.5, 600); this.tone(70, 0.6, "sine", 0.3); }
  ritual() { this.bell(0.8); this.tone(110, 2.2, "sawtooth", 0.08, -30); }
  heartbeat() { this.tone(58, 0.12, "sine", 0.55, -20); setTimeout(() => this.tone(50, 0.16, "sine", 0.4, -15), 160); }
  whisper() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 6;
    bp.frequency.setValueAtTime(900 + Math.random() * 600, t);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    const syll = 3 + Math.floor(Math.random() * 4);
    let tt = t;
    for (let i = 0; i < syll; i++) {
      const d = 0.08 + Math.random() * 0.12;
      g.gain.exponentialRampToValueAtTime(0.05 + Math.random() * 0.06, tt + d * 0.4);
      g.gain.exponentialRampToValueAtTime(0.004, tt + d);
      bp.frequency.linearRampToValueAtTime(700 + Math.random() * 1400, tt + d);
      tt += d + Math.random() * 0.06;
    }
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    n.connect(bp); bp.connect(g);
    if (pan) { pan.pan.value = Math.random() * 2 - 1; g.connect(pan); pan.connect(this.amb); } else g.connect(this.amb);
    n.start(t); n.stop(tt + 0.1);
  }
  sting() { this.tone(45, 1.4, "sawtooth", 0.35, 20); this.noise(1.0, 0.3, "bandpass", 300, 0.5, 2000); this.bell(1); }
  death() { this.tone(220, 3, "sawtooth", 0.2, -190); this.bell(1); }
  descend() { this.bell(1); this.tone(80, 2.5, "sine", 0.3, -40); }
  update(dt, sanity01, inDanger) {
    if (!this.ctx) return;
    const rate = sanity01 < 0.35 ? 1.6 : sanity01 < 0.6 ? 0.9 : inDanger ? 0.5 : 0;
    this.heartRate = rate;
    if (rate > 0) { this.heartTimer -= dt * rate; if (this.heartTimer <= 0) { this.heartbeat(); this.heartTimer = 1; } }
    this.whisperTimer -= dt * (sanity01 < 0.5 ? 2.2 : 1);
    if (this.whisperTimer <= 0) { this.whisper(); this.whisperTimer = 5 + Math.random() * 9; }
    if (this.droneGain) this.droneGain.gain.setTargetAtTime(0.2 + (1 - sanity01) * 0.18, this.ctx.currentTime, 0.5);
  }
}
