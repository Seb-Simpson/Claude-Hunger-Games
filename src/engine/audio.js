import { Music } from './music.js';

/**
 * Procedural sound (no files yet): layered ambience beds, one-shots and a "muffle" for shock moments.
 * Everything routes through a lowpass so the world can go underwater when your name is called.
 */
export class Audio {
  constructor() {
    this.ctx = null; this.beds = {}; this.targets = {};
    // the player's volumes (pause menu), kept in this browser
    this.volumes = { music: 0.8, sound: 1 };
    try { Object.assign(this.volumes, JSON.parse(localStorage.getItem('hg-volume') || '{}')); } catch { /* defaults */ }
  }

  /** Set and remember volumes: { music, sound } each 0..1 (sound is everything but the score). */
  setVolumes(v) {
    Object.assign(this.volumes, v);
    try { localStorage.setItem('hg-volume', JSON.stringify(this.volumes)); } catch { /* not saved: still applies now */ }
    if (this.ctx) { this.music?.setVolume(this.volumes.music); this.master.gain.setTargetAtTime(0.9 * this.volumes.sound, this.ctx.currentTime, 0.05); }
  }

  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = 0.9 * this.volumes.sound;
    this.out = ctx.createGain(); // music bypasses the effects volume: it has its own
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = 0.4;
    this.verb = this.#reverb(2.6);
    this.wet = ctx.createGain(); this.wet.gain.value = 0.18;
    this.master.connect(this.lp); this.out.connect(this.lp); this.lp.connect(ctx.destination);
    this.wet.connect(this.verb); this.verb.connect(this.lp);
    this.noiseBuf = this.#noise(4, 'pink');
    this.brownBuf = this.#noise(4, 'brown');
    this.#makeBeds();
    this.music = new Music(this);
  }

  #noise(seconds, color) {
    const ctx = this.ctx, n = ctx.sampleRate * seconds, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    }
    return b;
  }
  #reverb(sec) {
    const ctx = this.ctx, n = ctx.sampleRate * sec, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    const cv = ctx.createConvolver(); cv.buffer = b; return cv;
  }
  #loop(buf) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random() * 3); return s; }

  #makeBeds() {
    const ctx = this.ctx;
    const bed = (name, src, filters, wet = 0.1) => {
      const g = ctx.createGain(); g.gain.value = 0;
      let node = src; for (const f of filters) { node.connect(f); node = f; }
      node.connect(g); g.connect(this.master);
      if (wet) { const wg = ctx.createGain(); wg.gain.value = wet; g.connect(wg); wg.connect(this.wet); }
      this.beds[name] = g; this.targets[name] = 0;
      return g;
    };
    const bp = (f, q) => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; return b; };
    const lp = f => { const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; return b; };
    const hp = f => { const b = ctx.createBiquadFilter(); b.type = 'highpass'; b.frequency.value = f; return b; };

    // wind: brown noise, slowly breathing
    const wind = lp(520); bed('wind', this.#loop(this.brownBuf), [wind, hp(40)], 0);
    this.windFilter = wind;
    // crowd: several voice-band layers with independent swells
    const crowd = ctx.createGain(); crowd.gain.value = 1;
    for (let i = 0; i < 4; i++) {
      const s = this.#loop(this.noiseBuf), f = bp(320 + i * 260, 1.6), g = ctx.createGain(); g.gain.value = 0.25;
      s.connect(f); f.connect(g); g.connect(crowd);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13 + Math.random() * 0.3; const lg = ctx.createGain(); lg.gain.value = 0.18;
      lfo.connect(lg); lg.connect(g.gain); lfo.start();
    }
    bed('crowd', crowd, [lp(1800)], 0.25);
    // room tone (interiors)
    bed('room', this.#loop(this.brownBuf), [lp(180)], 0);
    // electrical hum from the PA and the Capitol screens
    const hum = ctx.createGain();
    for (const [f, a] of [[60, 0.5], [120, 0.25], [180, 0.12]]) { const o = ctx.createOscillator(); o.frequency.value = f; const g = ctx.createGain(); g.gain.value = a; o.connect(g); g.connect(hum); o.start(); }
    bed('hum', hum, [lp(400)], 0.3);
    // distant mine machinery
    const mine = ctx.createGain();
    const mo = ctx.createOscillator(); mo.type = 'sawtooth'; mo.frequency.value = 38; const mg = ctx.createGain(); mg.gain.value = 0.15; mo.connect(mg); mg.connect(mine); mo.start();
    const mn = this.#loop(this.brownBuf); const mng = ctx.createGain(); mng.gain.value = 0.6; mn.connect(mng); mng.connect(mine);
    bed('mine', mine, [lp(140)], 0.5);
    this.birdTimer = 2; this.clankTimer = 6;
  }

  /** Target levels for ambience beds (0..1), faded over `time` seconds. */
  setBeds(levels, time = 2) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const scale = { wind: 0.5, crowd: 0.55, room: 0.25, hum: 0.05, mine: 0.6 };
    for (const [k, v] of Object.entries(levels)) {
      if (k === 'birds' || k === 'clanks' || k === 'dogs') { this.targets[k] = v; continue; }
      const g = this.beds[k]; if (!g) continue;
      g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(v * (scale[k] ?? 1), now + time);
      this.targets[k] = v;
    }
  }

  /** 0 = clear, 1 = underwater. */
  muffle(amount, time = 0.8) {
    if (!this.ctx) return;
    const f = 20000 * Math.pow(400 / 20000, amount), now = this.ctx.currentTime;
    this.lp.frequency.cancelScheduledValues(now); this.lp.frequency.setValueAtTime(this.lp.frequency.value, now);
    this.lp.frequency.exponentialRampToValueAtTime(f, now + time);
  }

  #env(node, peak, a, d, when = 0) {
    const g = this.ctx.createGain(), t = this.ctx.currentTime + when;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    node.connect(g); return g;
  }

  /** Fight and field sounds, synthesised: swing, hit, block, parry, bow, arrow, land, cannon. */
  sfx(kind, loud = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const noise = (buf, f0, f1, type, q, peak, a, d, rate = 1) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
      const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
      s.connect(f); const g = this.#env(f, peak * loud, a, d); g.connect(this.master); s.start(t, Math.random() * 2); s.stop(t + a + d + 0.1); return g;
    };
    const tone = (f0, f1, type, peak, a, d) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
      const g = this.#env(o, peak * loud, a, d); g.connect(this.master); o.start(t); o.stop(t + a + d + 0.1); return g;
    };
    if (kind === 'swing') noise(this.noiseBuf, 500, 2400, 'bandpass', 1.2, 0.35, 0.05, 0.16);
    else if (kind === 'hit') { noise(this.brownBuf, 300, 120, 'lowpass', 0.8, 1.1, 0.003, 0.14); tone(110, 55, 'sine', 0.5, 0.003, 0.12); }
    else if (kind === 'block') { noise(this.noiseBuf, 2600, 1800, 'bandpass', 6, 0.5, 0.002, 0.18); tone(1450, 1300, 'triangle', 0.12, 0.002, 0.25); }
    else if (kind === 'parry') { tone(2100, 1900, 'triangle', 0.22, 0.002, 0.5); noise(this.noiseBuf, 3200, 2400, 'bandpass', 8, 0.5, 0.002, 0.25); }
    else if (kind === 'twang') { tone(180, 150, 'sawtooth', 0.12, 0.002, 0.22); noise(this.noiseBuf, 900, 400, 'bandpass', 2, 0.25, 0.002, 0.1); }
    else if (kind === 'thunk') { noise(this.brownBuf, 600, 200, 'lowpass', 1, 0.9, 0.002, 0.09); tone(220, 140, 'sine', 0.25, 0.002, 0.08); }
    else if (kind === 'land') noise(this.brownBuf, 400, 150, 'lowpass', 0.7, 0.8, 0.003, 0.12);
    else if (kind === 'whiff') noise(this.noiseBuf, 900, 3000, 'bandpass', 1.5, 0.22, 0.03, 0.12);
    // doors: a dry hinge creak rising in pitch as it swings, a wooden knock as it shuts against the stops
    else if (kind === 'cough') {
      noise(this.noiseBuf, 1500, 480, 'bandpass', 1.1, 0.9, 0.012, 0.18);
      tone(145, 85, 'triangle', 0.14, 0.018, 0.12);
    }
    else if (kind === 'creak') { tone(170, 260, 'sawtooth', 0.035, 0.08, 0.55); noise(this.noiseBuf, 700, 1100, 'bandpass', 9, 0.08, 0.1, 0.5, 0.6); }
    else if (kind === 'thud') { noise(this.brownBuf, 260, 90, 'lowpass', 0.9, 0.9, 0.002, 0.16); tone(95, 70, 'sine', 0.3, 0.002, 0.14); }
    else if (kind === 'ding') { tone(1318, 1318, 'sine', 0.18, 0.005, 1.2); setTimeout(() => this.sfx?.('dong', loud), 260); }
    else if (kind === 'dong') tone(1046, 1046, 'sine', 0.16, 0.005, 1.4);
    else if (kind === 'cannon') { noise(this.brownBuf, 200, 40, 'lowpass', 0.7, 2.2, 0.005, 2.2); tone(60, 30, 'sine', 1.2, 0.005, 1.6); const w = this.ctx.createGain(); w.gain.value = 0.6; }
  }

  bell(when = 0, pitch = 1) {
    if (!this.ctx) return;
    for (const [r, a, d] of [[0.5, 0.25, 6], [1, 0.3, 4.5], [1.19, 0.18, 3], [1.56, 0.12, 2.4], [2, 0.1, 2], [2.74, 0.06, 1.4]]) {
      const o = this.ctx.createOscillator(); o.frequency.value = 196 * r * pitch;
      const g = this.#env(o, a * 0.5, 0.005, d, when); g.connect(this.master); const wg = this.ctx.createGain(); wg.gain.value = 0.6; g.connect(wg); wg.connect(this.wet);
      o.start(this.ctx.currentTime + when); o.stop(this.ctx.currentTime + when + d + 0.2);
    }
  }

  step(surface = 'stone', loud = 1) {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.value = { stone: 900, dirt: 380, wood: 260, metal: 1600, carpet: 220, marble: 1300 }[surface] ?? 700; f.Q.value = surface === 'wood' ? 2.5 : 0.9;
    if (surface === 'carpet') loud *= 0.35;
    s.connect(f);
    const g = this.#env(f, 0.35 * loud, 0.004, surface === 'wood' ? 0.12 : 0.08); g.connect(this.master);
    s.start(0, Math.random() * 3); s.stop(this.ctx.currentTime + 0.25);
  }

  heartbeat(on, bpm = 72) {
    if (!this.ctx) return;
    clearInterval(this.hb);
    if (!on) return;
    const beat = () => {
      for (const [when, amp] of [[0, 0.7], [0.18, 0.45]]) {
        const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(70, this.ctx.currentTime + when); o.frequency.exponentialRampToValueAtTime(38, this.ctx.currentTime + when + 0.15);
        const g = this.#env(o, amp, 0.01, 0.2, when); g.connect(this.ctx.destination); // bypasses the muffle on purpose
        o.start(this.ctx.currentTime + when); o.stop(this.ctx.currentTime + when + 0.3);
      }
    };
    beat(); this.hb = setInterval(beat, 60000 / bpm);
  }

  /** Microphone tap and a short feedback whine through the PA. */
  micTap() {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(); o.frequency.value = 2400; o.type = 'sine';
    const g = this.#env(o, 0.04, 0.2, 0.6, 0.1); g.connect(this.master); g.connect(this.wet); o.start(); o.stop(this.ctx.currentTime + 1);
    const s = this.ctx.createBufferSource(); s.buffer = this.brownBuf; const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; s.connect(f);
    const g2 = this.#env(f, 0.8, 0.003, 0.15); g2.connect(this.master); g2.connect(this.wet); s.start(); s.stop(this.ctx.currentTime + 0.3);
  }

  /** The Capitol anthem: a slow brass chord progression. */
  anthem(seconds = 14) {
    if (!this.ctx) return;
    if (this.music) { const h = this.music.anthem({ level: 1.1 }); setTimeout(() => this.music.stop(2.5), seconds * 1000); return h; }
    const chords = [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7, 12]];
    const root = 146.83, len = seconds / chords.length;
    chords.forEach((c, i) => c.forEach(st => {
      for (const det of [-4, 4]) {
        const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = root * 2 ** (st / 12); o.detune.value = det;
        const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; o.connect(f);
        const g = this.ctx.createGain(), t = this.ctx.currentTime + i * len;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + len * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + len * 1.05);
        f.connect(g); g.connect(this.master); const wg = this.ctx.createGain(); wg.gain.value = 1.5; g.connect(wg); wg.connect(this.wet);
        o.start(t); o.stop(t + len * 1.1);
      }
    }));
  }

  /** A low string swell under emotional beats. */
  swell(seconds = 6, notes = [55, 82.4, 110], level = 0.05) {
    if (!this.ctx) return;
    for (const n of notes) {
      const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = n;
      const g = this.ctx.createGain(), t = this.ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + seconds * 0.5); g.gain.linearRampToValueAtTime(0.0001, t + seconds);
      o.connect(g); g.connect(this.master); g.connect(this.wet); o.start(); o.stop(t + seconds + 0.1);
    }
  }

  /** Crowd reaction: a quick rise and fall in murmur. */
  ripple(amount = 0.6, seconds = 3) {
    if (!this.ctx) return;
    const g = this.beds.crowd.gain, now = this.ctx.currentTime, base = (this.targets.crowd ?? 0) * 0.55;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(base + amount * 0.5, now + 0.6); g.linearRampToValueAtTime(base, now + seconds);
  }

  murmur() {}

  /** Wheels over rail joints: a pair of clacks per 20 m of rail, so the rhythm follows the train's speed. */
  setTrain(speed) { this.trainSpeed = speed; }
  #clack(level) {
    for (const [dt, amp] of [[0, 1], [0.09, 0.75]]) {
      const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 180 + Math.random() * 60; f.Q.value = 3;
      s.connect(f); const g = this.#env(f, 0.5 * level * amp, 0.003, 0.12, dt); g.connect(this.master); s.start(this.ctx.currentTime + dt, Math.random() * 2); s.stop(this.ctx.currentTime + dt + 0.2);
    }
  }

  /** The Capitol roar: a bright, fast-moving crowd layer plus whistles and shrieks. */
  cheer(level, seconds = 0) {
    if (!this.ctx) return;
    if (!this.cheerBed) {
      const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.master);
      for (let i = 0; i < 5; i++) {
        const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.start(0, Math.random() * 3);
        const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700 + i * 450; f.Q.value = 1.2;
        const a = this.ctx.createGain(); a.gain.value = 0.25; const lfo = this.ctx.createOscillator(); lfo.frequency.value = 2 + Math.random() * 5; const lg = this.ctx.createGain(); lg.gain.value = 0.15;
        lfo.connect(lg); lg.connect(a.gain); lfo.start(); s.connect(f); f.connect(a); a.connect(g);
      }
      const wg = this.ctx.createGain(); wg.gain.value = 0.4; g.connect(wg); wg.connect(this.wet);
      this.cheerBed = g;
    }
    const now = this.ctx.currentTime; this.cheerLevel = level;
    this.cheerBed.gain.cancelScheduledValues(now); this.cheerBed.gain.setValueAtTime(this.cheerBed.gain.value, now); this.cheerBed.gain.linearRampToValueAtTime(level * 0.5, now + 1.2);
    if (seconds) this.cheerBed.gain.linearRampToValueAtTime(level * 0.2, now + seconds);
  }
  #whistle(level) {
    const o = this.ctx.createOscillator(), t = this.ctx.currentTime, f0 = 1800 + Math.random() * 1400;
    o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (Math.random() < 0.5 ? 1.4 : 0.8), t + 0.4);
    const g = this.#env(o, 0.03 * level, 0.04, 0.45); g.connect(this.master); g.connect(this.wet); o.start(t); o.stop(t + 0.6);
  }
  #dog(level) {
    for (let k = 0; k < 2 + (Math.random() * 3 | 0); k++) {
      const o = this.ctx.createOscillator(), t = this.ctx.currentTime + k * 0.32; o.type = 'sawtooth';
      o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(300, t + 0.12);
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 2; o.connect(f);
      const g = this.#env(f, 0.06 * level, 0.01, 0.14, k * 0.32); const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600; g.connect(lp); lp.connect(this.wet); lp.connect(this.master);
      o.start(t); o.stop(t + 0.2);
    }
  }
  /** Camera shutter and flash: a click and a short bright burst. */
  flash() {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000; s.connect(f);
    const g = this.#env(f, 0.12, 0.001, 0.05); g.connect(this.master); s.start(0, Math.random()); s.stop(this.ctx.currentTime + 0.1);
  }
  /** A long, low mine whistle drifting over the Seam. */
  mineWhistle() {
    if (!this.ctx) return;
    for (const f of [220, 277]) { const o = this.ctx.createOscillator(); o.frequency.value = f; const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; o.connect(lp);
      const g = this.ctx.createGain(), t = this.ctx.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + 0.6); g.gain.linearRampToValueAtTime(0.0001, t + 3.2);
      lp.connect(g); g.connect(this.wet); g.connect(this.master); o.start(); o.stop(t + 3.4); }
  }

  update(dt) {
    if (!this.ctx) return;
    if (this.trainSpeed > 2) { this.clackT = (this.clackT ?? 0) - dt; if (this.clackT <= 0) { this.clackT = 20 / this.trainSpeed; this.#clack(Math.min(1, this.trainSpeed / 40) * (this.clackLevel ?? 1)); } }
    if ((this.cheerLevel ?? 0) > 0.2 && Math.random() < dt * 2.5 * this.cheerLevel) this.#whistle(this.cheerLevel);
    if ((this.targets.dogs ?? 0) > 0 && (this.dogT = (this.dogT ?? 4) - dt) < 0) { this.dogT = 6 + Math.random() * 14; this.#dog(this.targets.dogs); }
    if ((this.targets.birds ?? 0) > 0 && (this.birdTimer -= dt) < 0) { this.birdTimer = 1.5 + Math.random() * 5; this.#bird(this.targets.birds); }
    if ((this.targets.clanks ?? 0) > 0 && (this.clankTimer -= dt) < 0) { this.clankTimer = 5 + Math.random() * 9; this.#clank(this.targets.clanks); }
    if (this.windFilter) this.windFilter.frequency.value = 380 + Math.sin(performance.now() / 4100) * 160 + Math.sin(performance.now() / 1700) * 60;
  }
  #bird(level) {
    const n = 2 + (Math.random() * 4 | 0), base = 2600 + Math.random() * 1800;
    for (let i = 0; i < n; i++) {
      const o = this.ctx.createOscillator(), t = this.ctx.currentTime + i * (0.09 + Math.random() * 0.05);
      o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.6), t + 0.07);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03 * level, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      o.connect(g); g.connect(this.master); g.connect(this.wet); o.start(t); o.stop(t + 0.1);
    }
  }
  #clank(level) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 600; f.Q.value = 8;
    s.connect(f); const g = this.#env(f, 0.12 * level, 0.002, 0.6); const l = this.ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 900; g.connect(l); l.connect(this.wet);
    s.start(); s.stop(this.ctx.currentTime + 0.8);
  }
}
