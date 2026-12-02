/**
 * The score, played live on sampled orchestral instruments (FluidR3 soundfont, CC BY 3.0: see
 * public/assets/audio/README.txt; fetched by tools/fetch-soundfont.py). All compositions are original:
 *   sting     the Capitol broadcast fanfare: a timpani roll, horn stabs, a trumpet call that lands on a held chord.
 *             Plays whenever the broadcast comes on, so "the cameras are on you" always sounds the same.
 *   anthem    the Capitol anthem: a stately march in D, trumpets over horns and low brass, timpani and side drum.
 *   train     the journey: piano over strings in A minor, a cello line underneath. Quiet.
 *   reveal    the first sight of the Capitol: strings and choir climbing into a held D major.
 *   district  home: a plain tune on the oboe over a harp, the way a song sounds hummed in a kitchen.
 *
 * Volume: the pause menu's music slider (saved in this browser) scales everything here; 0 is silence.
 * Your own copies: public/assets/audio/capitol_theme.mp3 (or broadcast_sting.mp3, train_theme.mp3) replace those
 * pieces. Personal use only; such files are not part of this project.
 */
const midi = n => 440 * 2 ** ((n - 69) / 12);
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const noteName = n => NAMES[n % 12] + (Math.floor(n / 12) - 1);
const INSTRUMENTS = ['acoustic_grand_piano', 'string_ensemble_1', 'cello', 'violin', 'french_horn', 'trumpet', 'trombone', 'timpani', 'choir_aahs', 'orchestral_harp', 'flute', 'oboe', 'celesta', 'tremolo_strings'];

export class Music {
  constructor(audio) {
    this.a = audio; const ctx = this.ctx = audio.ctx;
    this.bus = ctx.createGain(); this.bus.gain.value = 5; // measured (tools/lab/musiclab.html): anthem about −23 dB, quiet themes about −32 dB, no clipping
    this.vol = ctx.createGain(); this.vol.gain.value = audio.volumes?.music ?? 0.8;
    this.bus.connect(this.vol); this.vol.connect(audio.out ?? audio.master);
    this.send = ctx.createGain(); this.send.gain.value = 0.55; this.vol.connect(this.send); this.send.connect(audio.wet);
    this.files = {}; this.inst = {};
    this.playing = new Set();
    const base = (import.meta.env?.BASE_URL || './') + 'assets/audio/';
    for (const [key, file] of [['anthem', 'capitol_theme.mp3'], ['sting', 'broadcast_sting.mp3'], ['train', 'train_theme.mp3']]) {
      fetch(base + file).then(r => (r.ok && /audio|octet|mpeg/.test(r.headers.get('content-type') || 'audio') ? r.arrayBuffer() : null))
        .then(b => b && ctx.decodeAudioData(b)).then(buf => { if (buf) this.files[key] = buf; }).catch(() => {});
    }
    // the instruments: a few seconds of decoding in the background at startup; pieces wait for what they need
    this.ready = Promise.all(INSTRUMENTS.map(async name => {
      try {
        const notes = await (await fetch(`${base}inst/${name}/notes.json`)).json();
        const bufs = new Map();
        await Promise.all(notes.map(async n => { const r = await fetch(`${base}inst/${name}/${noteName(n)}.mp3`); bufs.set(n, await ctx.decodeAudioData(await r.arrayBuffer())); }));
        this.inst[name] = { notes, bufs };
      } catch { /* missing instrument: its parts are simply silent */ }
    }));
  }

  /** Player's music volume, 0..1 (pause menu). */
  setVolume(v) { this.vol.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  /** Fade the whole score (dialogue ducking, scene changes). */
  level(v, t = 1) { const g = this.bus.gain, now = this.ctx.currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(v * 5, now + t); }

  stop(fade = 1.5) {
    const now = this.ctx.currentTime;
    for (const n of this.playing) { try { clearInterval(n.timer); n.gain.gain.cancelScheduledValues(now); n.gain.gain.setValueAtTime(n.gain.gain.value, now); n.gain.gain.linearRampToValueAtTime(0.0001, now + fade); n.src?.stop(now + fade + 0.1); } catch { /* already stopped */ } }
    this.playing.clear();
  }

  #out(level = 1) { const g = this.ctx.createGain(); g.gain.value = level; g.connect(this.bus); const h = { gain: g }; this.playing.add(h); return h; }
  #file(key, { loop = false, level = 1, fadeIn = 0.4 } = {}) {
    const buf = this.files[key]; if (!buf) return null;
    const h = this.#out(0.0001), s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = loop; s.connect(h.gain);
    const now = this.ctx.currentTime; h.gain.gain.linearRampToValueAtTime(level, now + fadeIn); s.start(); h.src = s; return h;
  }

  /**
   * One note on a sampled instrument: the nearest recorded note, re-pitched; shaped by attack/release; notes longer
   * than the recording are carried by overlapping repeats (strings, choir, horns hold as long as asked).
   */
  play(name, t, n, dur, vel, out, { attack = 0.01, release = 0.35, sustain = false } = {}) {
    const I = this.inst[name]; if (!I) return;
    let best = I.notes[0]; for (const k of I.notes) if (Math.abs(k - n) < Math.abs(best - n)) best = k;
    const buf = I.bufs.get(best), rate = 2 ** ((n - best) / 12), L = buf.duration / rate;
    const g = this.ctx.createGain(), peak = 0.55 * vel;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack);
    if (sustain) { g.gain.setValueAtTime(peak, t + Math.max(attack, dur)); g.gain.linearRampToValueAtTime(0.0001, t + dur + release); }
    else { g.gain.setTargetAtTime(0.0001, t + Math.max(attack, dur), release / 3); }
    g.connect(out.gain);
    const end = t + dur + release + 0.1;
    for (let s0 = t, k = 0; s0 < end && k < 8; s0 += L * 0.6, k++) {
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
      if (k === 0 || !sustain) { src.connect(g); src.start(s0); src.stop(Math.min(end, s0 + L)); if (!sustain) break; continue; }
      // a repeat that fades in under the decaying previous one, for held notes
      const xg = this.ctx.createGain(); xg.gain.setValueAtTime(0.0001, s0); xg.gain.linearRampToValueAtTime(1, s0 + L * 0.3);
      src.connect(xg); xg.connect(g); src.start(s0, Math.min(buf.duration * 0.25, 0.3)); src.stop(Math.min(end, s0 + L));
    }
  }
  noiseHit(t, freq, decay, level, out, type = 'highpass') {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.a.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    s.connect(f); f.connect(g); g.connect(out.gain); s.start(t, Math.random() * 2); s.stop(t + decay + 0.05);
  }
  snare(t, vel, out) { this.noiseHit(t, 2200, 0.12, 0.05 * vel, out, 'bandpass'); }
  cymbal(t, vel, out) { this.noiseHit(t, 7000, 1.8, 0.025 * vel, out); }
  /** start a piece once its instruments are in (they decode in the background at startup) */
  #when(fn) { const h = this.#out(1); this.ready.then(() => { if (this.playing.has(h)) fn(h); }); return h; }

  // ── pieces ────────────────────────────────────────────────────────────────
  /** The broadcast fanfare (about 4 s). */
  sting(level = 1) {
    if (!this.ctx) return;
    if (this.#file('sting', { level })) return;
    return this.#when(out => {
      out.gain.gain.value = level; const t0 = this.ctx.currentTime + 0.05;
      for (let k = 0; k < 12; k++) this.play('timpani', t0 + k * 0.09, 38, 0.1, 0.15 + k * 0.05, out);
      for (const n of [62, 66, 69]) this.play('french_horn', t0 + 1.1, n, 0.22, 0.7, out, { attack: 0.02 });
      for (const n of [67, 71, 74]) this.play('french_horn', t0 + 1.4, n, 0.22, 0.7, out, { attack: 0.02 });
      [[69, 0], [74, 0.16], [78, 0.32], [81, 0.48]].forEach(([n, dt]) => this.play('trumpet', t0 + 1.7 + dt, n, dt === 0.48 ? 1.6 : 0.14, 0.75, out, { attack: 0.015, sustain: dt === 0.48 }));
      for (const n of [62, 66, 69]) this.play('french_horn', t0 + 2.18, n, 1.6, 0.6, out, { attack: 0.05, sustain: true, release: 0.8 });
      for (const n of [38, 50]) this.play('trombone', t0 + 2.18, n, 1.6, 0.55, out, { attack: 0.05, sustain: true, release: 0.8 });
      for (const n of [62, 66, 69, 74]) this.play('string_ensemble_1', t0 + 2.18, n, 1.6, 0.4, out, { attack: 0.1, sustain: true, release: 1 });
      this.play('timpani', t0 + 2.18, 38, 0.6, 0.9, out); this.cymbal(t0 + 2.18, 1, out);
    });
  }

  /** The Capitol anthem: a march, 16 bars at 88 bpm, looping if asked. */
  anthem({ level = 1, bars = 16, loop = false } = {}) {
    if (!this.ctx) return;
    const f = this.#file('anthem', { level, loop }); if (f) return f;
    return this.#when(out => {
      out.gain.gain.value = level;
      const beat = 60 / 88, t0 = this.ctx.currentTime + 0.1;
      const chords = [[50, 62, 66, 69], [43, 59, 62, 67], [50, 62, 66, 69], [45, 61, 64, 69], [47, 59, 62, 66], [43, 59, 62, 67], [45, 61, 64, 69], [50, 62, 66, 69],
        [50, 62, 66, 69], [42, 61, 66, 69], [43, 59, 62, 67], [50, 62, 66, 69], [40, 59, 64, 67], [45, 61, 64, 69], [50, 62, 66, 69], [50, 62, 66, 74]];
      const melody = [[[74, 1], [78, 0.5], [76, 0.5], [74, 1], [69, 1]], [[71, 1.5], [74, 0.5], [79, 1], [78, 1]], [[76, 1], [74, 1], [78, 1], [81, 1]], [[81, 2], [79, 1], [76, 1]],
        [[78, 1.5], [76, 0.5], [74, 1], [71, 1]], [[67, 1], [71, 1], [74, 1], [79, 1]], [[78, 1], [76, 1], [73, 1], [76, 1]], [[74, 3], [null, 1]]];
      const play = start => {
        for (let b = 0; b < bars; b++) {
          const tb = start + b * 4 * beat, ch = chords[b % 16];
          for (const n of ch.slice(1)) this.play('string_ensemble_1', tb, n - 12, 4 * beat, 0.32, out, { attack: 0.25, sustain: true, release: 0.4 });
          for (const k of [0, 2]) { for (const n of ch.slice(1)) this.play('french_horn', tb + k * beat, n - 12, 1.3 * beat, 0.38, out, { attack: 0.03 }); this.play('trombone', tb + k * beat, ch[0], 1.3 * beat, 0.4, out, { attack: 0.03 }); }
          this.play('timpani', tb, ch[0] < 45 ? ch[0] : ch[0] - 12, 0.4, 0.5, out); this.play('timpani', tb + 2 * beat, ch[0] < 45 ? ch[0] : ch[0] - 12, 0.4, 0.3, out);
          this.snare(tb + beat, 0.7, out); this.snare(tb + 3 * beat, 0.7, out);
          if (b % 8 === 7) for (let k = 0; k < 6; k++) this.snare(tb + 3 * beat + k * beat / 6, 0.3 + k * 0.1, out);
          if (b % 8 === 0) this.cymbal(tb, 0.7, out);
          let mt = tb;
          for (const [n, d] of melody[b % 8]) { if (n) this.play('trumpet', mt, n - (b >= 8 ? 0 : 12), d * beat * 0.9, 0.7, out, { attack: 0.02, sustain: d >= 1.5, release: 0.25 }); mt += d * beat; }
        }
      };
      play(t0);
      if (loop) { const len = bars * 4 * beat; let k = 1; out.timer = setInterval(() => play(t0 + len * k++), len * 1000); }
    });
  }

  /** The journey: piano arpeggios over strings in A minor, a cello underneath, 66 bpm (~29 s, loops). */
  train({ level = 0.7 } = {}) {
    if (!this.ctx) return;
    const f = this.#file('train', { level, loop: true }); if (f) return f;
    return this.#when(out => {
      out.gain.gain.value = level;
      const beat = 60 / 66;
      const chords = [[57, 60, 64, 71], [53, 57, 60, 67], [48, 55, 60, 64], [55, 59, 62, 67], [57, 60, 64, 72], [53, 60, 65, 69], [52, 56, 59, 64], [52, 56, 59, 64]];
      const play = start => chords.forEach((c, i) => {
        const tb = start + i * 4 * beat;
        this.play('cello', tb, c[0] - 12, 4 * beat, 0.45, out, { attack: 0.4, sustain: true, release: 0.8 });
        this.play('string_ensemble_1', tb, c[2], 4 * beat, 0.25, out, { attack: 0.8, sustain: true, release: 1 });
        [0, 1, 2, 3, 2, 1, 3, 2].forEach((k, j) => this.play('acoustic_grand_piano', tb + j * beat / 2, c[k] + 12, 1.4, j === 0 ? 0.55 : 0.35, out, { release: 1.2 }));
      });
      const len = chords.length * 4 * beat; let k = 0;
      const t0 = this.ctx.currentTime + 0.1; play(t0);
      out.timer = setInterval(() => play(t0 + len * ++k), len * 1000);
    });
  }

  /** The first sight of the Capitol: strings and choir climbing into a held D major (~9 s). */
  reveal(level = 1) {
    if (!this.ctx) return;
    return this.#when(out => {
      out.gain.gain.value = level; const t0 = this.ctx.currentTime + 0.05;
      const steps = [[50, 57, 62], [52, 59, 64], [54, 61, 66], [55, 62, 67], [50, 62, 66, 69, 74]];
      steps.forEach((c, i) => { const last = i === 4, d = 1.5 + (last ? 4 : 0); for (const n of c) { this.play('string_ensemble_1', t0 + i * 1.4, n, d, 0.35 + i * 0.08, out, { attack: 0.5, sustain: true, release: 1.5 }); this.play('choir_aahs', t0 + i * 1.4, n + 12, d, 0.25 + i * 0.07, out, { attack: 0.8, sustain: true, release: 1.8 }); } });
      this.play('timpani', t0 + 5.6, 38, 1, 0.8, out); this.cymbal(t0 + 5.6, 1, out);
      for (const n of [62, 66, 69]) this.play('french_horn', t0 + 5.6, n, 3.2, 0.5, out, { attack: 0.2, sustain: true, release: 1.5 });
      for (const n of [74, 78, 81]) this.play('celesta', t0 + 5.6 + (n - 74) * 0.05, n + 12, 1, 0.3, out);
    });
  }

  /** A held low string note and a neighbour a semitone above, separated by silence. */
  reaping() {
    return this.#when(out => {
      out.gain.gain.value = 0.55;
      const phrase = start => {
        this.play('cello', start, 38, 4, 0.48, out, { attack: 0.8, sustain: true, release: 1.5 });
        this.play('cello', start + 6.5, 39, 2.5, 0.32, out, { attack: 0.65, sustain: true, release: 1.2 });
      };
      const start = this.ctx.currentTime + 0.05;
      phrase(start); let bar = 1;
      out.timer = setInterval(() => phrase(start + 12 * bar++), 12000);
    });
  }

  /** Home: a plain tune on the oboe over a harp, 72 bpm, in D dorian (~27 s, loops). Quiet. */
  district({ level = 0.5 } = {}) {
    if (!this.ctx) return;
    return this.#when(out => {
      out.gain.gain.value = level;
      const beat = 60 / 72;
      const chords = [[50, 57, 62, 65], [48, 55, 60, 64], [46, 53, 58, 62], [45, 52, 57, 61], [50, 57, 62, 65], [48, 55, 60, 64], [43, 50, 55, 59], [45, 52, 57, 61]];
      const tune = [[[69, 1], [72, 1], [74, 2]], [[72, 1], [69, 1], [67, 2]], [[65, 1], [67, 1], [69, 1.5], [67, 0.5]], [[64, 4]],
        [[69, 1], [72, 1], [74, 1], [77, 1]], [[76, 1.5], [74, 0.5], [72, 2]], [[71, 1], [67, 1], [69, 1], [71, 1]], [[69, 4]]];
      const play = start => chords.forEach((c, i) => {
        const tb = start + i * 4 * beat;
        [0, 1, 2, 3, 2, 1].forEach((k, j) => this.play('orchestral_harp', tb + j * beat * 2 / 3, c[k] + 12, 1.5, j ? 0.3 : 0.45, out, { release: 1.5 }));
        this.play('cello', tb, c[0], 4 * beat, 0.22, out, { attack: 0.6, sustain: true, release: 1 });
        let mt = tb; for (const [n, d] of tune[i]) { this.play('oboe', mt, n, d * beat * 0.95, 0.45, out, { attack: 0.06, sustain: d >= 1, release: 0.3 }); mt += d * beat; }
      });
      const len = chords.length * 4 * beat; let k = 0;
      const t0 = this.ctx.currentTime + 0.1; play(t0);
      out.timer = setInterval(() => play(t0 + len * ++k), len * 1000);
    });
  }
}
