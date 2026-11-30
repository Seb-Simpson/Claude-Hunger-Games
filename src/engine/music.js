/**
 * The score, synthesised live in Web Audio. All original compositions:
 *   sting   the Capitol broadcast fanfare: timpani roll, brass stabs, a rising trumpet call. Plays whenever the
 *           broadcast comes on, so "the cameras are on you" always sounds the same.
 *   anthem  the Capitol anthem: a pompous march in D major, brass melody over timpani and snare. Celebratory,
 *           and wrong in every place it plays (the reaping, the recaps, the arrival).
 *   train   a quiet piano and strings theme in A minor for the journey.
 *   reveal  a long string-and-choir swell for the first sight of the Capitol.
 *
 * Your own copies: if public/assets/audio/capitol_theme.mp3 (or broadcast_sting.mp3, train_theme.mp3) exists, the
 * game plays that file in place of the synthesised piece. Personal use only; the files are not part of this project.
 */
const midi = n => 440 * 2 ** ((n - 69) / 12);

export class Music {
  constructor(audio) {
    this.a = audio; const ctx = this.ctx = audio.ctx;
    this.bus = ctx.createGain(); this.bus.gain.value = 1.6; // present, not background: you should feel the score
    this.bus.connect(audio.master);
    this.send = ctx.createGain(); this.send.gain.value = 0.9; this.bus.connect(this.send); this.send.connect(audio.wet);
    this.files = {};
    this.playing = new Set();
    // look for the player's own files (silently: missing files are the normal case)
    const base = (import.meta.env?.BASE_URL || './') + 'assets/audio/';
    for (const [key, file] of [['anthem', 'capitol_theme.mp3'], ['sting', 'broadcast_sting.mp3'], ['train', 'train_theme.mp3']]) {
      fetch(base + file).then(r => (r.ok && /audio|octet|mpeg/.test(r.headers.get('content-type') || 'audio') ? r.arrayBuffer() : null))
        .then(b => b && ctx.decodeAudioData(b)).then(buf => { if (buf) this.files[key] = buf; }).catch(() => {});
    }
  }

  /** Fade the whole score (dialogue ducking, scene changes). */
  level(v, t = 1) { const g = this.bus.gain, now = this.ctx.currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(v, now + t); }

  /** Stop everything that's playing, with a short fade. */
  stop(fade = 1.5) {
    const now = this.ctx.currentTime;
    for (const n of this.playing) { try { n.gain.gain.cancelScheduledValues(now); n.gain.gain.setValueAtTime(n.gain.gain.value, now); n.gain.gain.linearRampToValueAtTime(0.0001, now + fade); n.src?.stop(now + fade + 0.1); } catch { /* already stopped */ } }
    this.playing.clear();
  }

  #out(level = 1) { const g = this.ctx.createGain(); g.gain.value = level; g.connect(this.bus); const h = { gain: g }; this.playing.add(h); return h; }

  #file(key, { loop = false, level = 1, fadeIn = 0.4 } = {}) {
    const buf = this.files[key]; if (!buf) return null;
    const h = this.#out(0.0001), s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = loop; s.connect(h.gain);
    const now = this.ctx.currentTime; h.gain.gain.linearRampToValueAtTime(level, now + fadeIn); s.start(); h.src = s; return h;
  }

  // ── instruments ───────────────────────────────────────────────────────────
  brass(t, n, dur, vel = 1, out) {
    const ctx = this.ctx, f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(350, t); f.frequency.linearRampToValueAtTime(900 + 2200 * vel, t + 0.06); f.frequency.exponentialRampToValueAtTime(1100 + 800 * vel, t + Math.max(0.12, dur));
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09 * vel, t + 0.035); g.gain.linearRampToValueAtTime(0.06 * vel, t + 0.15); g.gain.setValueAtTime(0.06 * vel, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.18);
    for (const det of [-7, 0, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.25); }
    f.connect(g); g.connect(out.gain);
  }
  strings(t, n, dur, vel = 1, out, attack = 0.5) {
    const ctx = this.ctx, f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; f.Q.value = 0.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035 * vel, t + attack); g.gain.setValueAtTime(0.035 * vel, t + Math.max(attack, dur - 0.4)); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2; const lg = ctx.createGain(); lg.gain.value = 4; lfo.connect(lg); lfo.start(t); lfo.stop(t + dur + 0.7);
    for (const det of [-9, -3, 4, 10]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det; lg.connect(o.detune); o.connect(f); o.start(t); o.stop(t + dur + 0.7); }
    f.connect(g); g.connect(out.gain);
  }
  choir(t, n, dur, vel = 1, out) {
    const ctx = this.ctx, g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * vel, t + 1.2); g.gain.setValueAtTime(0.05 * vel, t + dur - 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 1);
    for (const fq of [700, 1150]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = 6;
      for (const det of [-6, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det; o.connect(bp); o.start(t); o.stop(t + dur + 1.1); }
      bp.connect(g);
    }
    g.connect(out.gain);
  }
  piano(t, n, vel = 1, out) {
    const ctx = this.ctx, g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06 * vel, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    for (const [h, a] of [[1, 1], [2, 0.35], [3, 0.12], [4, 0.05]]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = midi(n) * h * (1 + (h - 1) * 0.0008); const ga = ctx.createGain(); ga.gain.value = a; o.connect(ga); ga.connect(g); o.start(t); o.stop(t + 3); }
    g.connect(out.gain);
  }
  timpani(t, n, vel = 1, out) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(midi(n) * 1.5, t); o.frequency.exponentialRampToValueAtTime(midi(n), t + 0.08);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32 * vel, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g); g.connect(out.gain); o.start(t); o.stop(t + 1.7);
    this.noiseHit(t, 300, 0.12, 0.08 * vel, out, 'lowpass');
  }
  noiseHit(t, freq, decay, level, out, type = 'highpass') {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.a.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    s.connect(f); f.connect(g); g.connect(out.gain); s.start(t, Math.random() * 2); s.stop(t + decay + 0.05);
  }
  snare(t, vel, out) { this.noiseHit(t, 1800, 0.16, 0.16 * vel, out); }
  cymbal(t, vel, out) { this.noiseHit(t, 6500, 2.2, 0.07 * vel, out); }

  // ── pieces ────────────────────────────────────────────────────────────────
  /** The broadcast fanfare (about 4 s). */
  sting(level = 1) {
    if (!this.ctx) return;
    if (this.#file('sting', { level })) return;
    const out = this.#out(level), t0 = this.ctx.currentTime + 0.05;
    for (let k = 0; k < 14; k++) this.timpani(t0 + k * 0.085, 38, 0.25 + k * 0.05, out); // roll, swelling
    this.brass(t0 + 1.25, 62, 0.16, 1, out); this.brass(t0 + 1.25, 66, 0.16, 1, out); this.brass(t0 + 1.25, 69, 0.16, 1, out);
    this.brass(t0 + 1.55, 67, 0.16, 1, out); this.brass(t0 + 1.55, 71, 0.16, 1, out); this.brass(t0 + 1.55, 74, 0.16, 1, out);
    // the call: a rising arpeggio that lands on a held major chord
    [[69, 0], [74, 0.14], [78, 0.28], [81, 0.42]].forEach(([n, dt]) => this.brass(t0 + 1.85 + dt, n, dt === 0.42 ? 1.5 : 0.12, 1.1, out));
    for (const n of [50, 62, 66, 69, 74]) this.brass(t0 + 2.27, n, 1.5, 0.8, out);
    this.timpani(t0 + 2.27, 38, 1, out); this.cymbal(t0 + 2.27, 1, out);
    return out;
  }

  /** The Capitol anthem: a march, 16 bars at 92 bpm (~42 s), looping if asked. */
  anthem({ level = 1, bars = 16, loop = false } = {}) {
    if (!this.ctx) return;
    const f = this.#file('anthem', { level, loop }); if (f) return f;
    const out = this.#out(level), beat = 60 / 92, t0 = this.ctx.currentTime + 0.1;
    const chords = [[50, 62, 66, 69], [43, 59, 62, 67], [50, 62, 66, 69], [45, 61, 64, 69], [47, 59, 62, 66], [43, 59, 62, 67], [45, 61, 64, 69], [50, 62, 66, 69],
      [50, 62, 66, 69], [42, 61, 66, 69], [43, 59, 62, 67], [50, 62, 66, 69], [40, 59, 64, 67], [45, 61, 64, 69], [50, 62, 66, 69], [50, 62, 66, 74]];
    const melody = [[[74, 1], [78, 0.5], [76, 0.5], [74, 1], [69, 1]], [[71, 1.5], [74, 0.5], [79, 1], [78, 1]], [[76, 1], [74, 1], [78, 1], [81, 1]], [[81, 2], [79, 1], [76, 1]],
      [[78, 1.5], [76, 0.5], [74, 1], [71, 1]], [[67, 1], [71, 1], [74, 1], [79, 1]], [[78, 1], [76, 1], [73, 1], [76, 1]], [[74, 3], [null, 1]]];
    const play = start => {
      for (let b = 0; b < bars; b++) {
        const tb = start + b * 4 * beat, ch = chords[b % 16];
        this.strings(tb, ch[1], 4 * beat - 0.05, 0.7, out, 0.08);
        for (const n of ch.slice(1)) this.brass(tb, n, 1.6 * beat, 0.45, out);
        for (const n of ch.slice(1)) this.brass(tb + 2 * beat, n, 1.6 * beat, 0.4, out);
        this.timpani(tb, ch[0] - 12 < 36 ? ch[0] : ch[0] - 12, 0.8, out); this.timpani(tb + 2 * beat, ch[0], 0.5, out);
        this.snare(tb + beat, 0.7, out); this.snare(tb + 3 * beat, 0.7, out);
        if (b % 8 === 7) for (let k = 0; k < 8; k++) this.snare(tb + 3 * beat + k * beat / 8, 0.3 + k * 0.08, out);
        if (b % 8 === 0) this.cymbal(tb, 0.8, out);
        let mt = tb; const oct = b >= 8 ? 0 : 0;
        for (const [n, d] of melody[b % 8]) { if (n) this.brass(mt, n + oct, d * beat * 0.92, 1, out); mt += d * beat; }
      }
    };
    play(t0);
    if (loop) { const len = bars * 4 * beat; let k = 1; out.timer = setInterval(() => play(t0 + len * k++), len * 1000); const st = out; const old = this.stop.bind(this); void old; st.src = { stop: () => clearInterval(out.timer) }; }
    return out;
  }

  /** The journey: piano arpeggios over a string bed in A minor, 66 bpm, gentle and a little sad (~29 s, loops). */
  train({ level = 0.7 } = {}) {
    if (!this.ctx) return;
    const f = this.#file('train', { level, loop: true }); if (f) return f;
    const out = this.#out(level), beat = 60 / 66;
    const chords = [[57, 60, 64, 71], [53, 57, 60, 67], [48, 55, 60, 64], [55, 59, 62, 67], [57, 60, 64, 72], [53, 60, 65, 69], [52, 56, 59, 64], [52, 56, 59, 64]];
    const play = start => chords.forEach((c, i) => {
      const tb = start + i * 4 * beat;
      this.strings(tb, c[0] - 12, 4 * beat, 0.6, out, 1.2);
      this.strings(tb, c[2], 4 * beat, 0.35, out, 1.2);
      [0, 1, 2, 3, 2, 1, 3, 2].forEach((k, j) => this.piano(tb + j * beat / 2, c[k] + 12, j === 0 ? 0.9 : 0.55, out));
    });
    const len = chords.length * 4 * beat; let k = 0;
    const t0 = this.ctx.currentTime + 0.1; play(t0);
    out.timer = setInterval(() => play(t0 + len * ++k), len * 1000);
    out.src = { stop: () => clearInterval(out.timer) };
    return out;
  }

  /** The first sight of the Capitol: strings and choir climbing into a huge D major (~9 s). */
  reveal(level = 1) {
    if (!this.ctx) return;
    const out = this.#out(level), t0 = this.ctx.currentTime + 0.05;
    const steps = [[50, 57, 62], [52, 59, 64], [54, 61, 66], [55, 62, 67], [57, 62, 66, 69, 74]];
    steps.forEach((c, i) => { for (const n of c) { this.strings(t0 + i * 1.4, n, 1.6 + (i === 4 ? 4 : 0), 0.6 + i * 0.15, out, 0.4); this.choir(t0 + i * 1.4, n + 12, 1.6 + (i === 4 ? 4 : 0), 0.4 + i * 0.12, out); } });
    this.timpani(t0 + 5.6, 38, 1, out); this.cymbal(t0 + 5.6, 1, out);
    for (const n of [62, 66, 69, 74]) this.brass(t0 + 5.6, n, 3.2, 0.9, out);
    return out;
  }
}
