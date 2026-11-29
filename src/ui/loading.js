/**
 * The loading screen: slow cinematic stills of District 12 (rendered from the game itself), a line of
 * lore under each, an optional voice reading Capitol broadcast lines, controls tips, and a progress bar
 * that names what is actually being built. Shown from "Begin" until the first scene can play.
 */
const SLIDES = [
  { img: 'home.jpg', kicker: 'The Seam', text: 'Two rooms, one stove, three people. The coal dust gets in through the boards no matter how often you sweep.' },
  { img: 'road.jpg', kicker: 'The Seam road', text: 'Every family walks the same road on reaping day. Nobody talks much. Everybody knows how many times their name is in.' },
  { img: 'square.jpg', kicker: 'The square', text: 'The Capitol builds the stage the night before. By noon the square is roped into pens, twelve-year-olds at the back.' },
  { img: 'justice.jpg', kicker: 'The Justice Building', text: 'The only building in District 12 that was ever painted. Tributes go in through the front doors and do not come back out of them.' },
  { img: 'balls.jpg', kicker: 'The reaping balls', text: 'Girls on the left, boys on the right. Every slip is a name. Some names are in forty times, traded for a year of grain and oil.' },
  { img: 'hall.jpg', kicker: 'The goodbye room', text: 'Velvet chairs, a cold fireplace, a carpet worn pale from the door. Three minutes with each visitor.' },
  { img: 'station.jpg', kicker: 'The station', text: 'The Capitol train is the fastest thing anyone in the Seam has ever seen. Most of them only ever see it leave.' },
  { img: 'mine.jpg', kicker: 'The mines', text: 'Closed today, for the only holiday the Capitol gives District 12. Tomorrow the whistle blows at six as usual.' },
];

const VOICE = [
  'Happy Hunger Games. And may the odds be ever in your favour.',
  'Ladies first.',
  'Seventy-four years ago, the districts rose against the Capitol. They were defeated.',
  'As our reminder of the Dark Days, each district shall offer up one young man and one young woman.',
  'Every name entered is entered once more for each year of eligibility.',
  'Tesserae may be taken in exchange for additional entries.',
  'The tributes will be escorted to the Justice Building immediately following the reaping.',
];

const TIPS = [
  'WASD to move · Shift to jog · mouse to look',
  'E to interact when a prompt appears',
  'Space advances dialogue · 1 / 2 choose a reply',
  'Esc pauses · F shows the frame rate',
  'What you choose to carry from home goes with you into the arena',
  'People remember what you said to them',
];

export class LoadingScreen {
  constructor(base) {
    this.base = base + 'loading/';
    const el = this.el = document.createElement('div');
    el.className = 'loading-screen';
    el.innerHTML = `
      <div class="ls-slides"></div>
      <div class="ls-shade"></div>
      <div class="ls-top"><span class="ls-mark">THE HUNGER GAMES</span><button class="ls-voice" title="Broadcast voice on/off"></button></div>
      <div class="ls-caption"><div class="ls-kicker"></div><div class="ls-text"></div></div>
      <div class="ls-quote"></div>
      <div class="ls-bottom">
        <div class="ls-stage"><span class="ls-stage-text">Preparing</span><span class="ls-pct">0%</span></div>
        <div class="ls-bar"><i></i></div>
        <div class="ls-tip"></div>
      </div>`;
    document.body.appendChild(el);
    this.slidesEl = el.querySelector('.ls-slides');
    this.bar = el.querySelector('.ls-bar i');
    this.stageEl = el.querySelector('.ls-stage-text');
    this.pctEl = el.querySelector('.ls-pct');
    this.voiceBtn = el.querySelector('.ls-voice');
    let on = true; try { on = localStorage.getItem('hg-voice') !== 'off'; } catch { /* storage blocked */ }
    this.voiceOn = on && 'speechSynthesis' in window;
    this.voiceBtn.onclick = () => { this.voiceOn = !this.voiceOn; try { localStorage.setItem('hg-voice', this.voiceOn ? 'on' : 'off'); } catch { /* */ } if (!this.voiceOn) speechSynthesis.cancel(); this.paintVoice(); };
    if (!('speechSynthesis' in window)) this.voiceBtn.style.display = 'none';
    this.paintVoice();
    this.order = SLIDES.map((_, i) => i).sort(() => Math.random() - 0.5);
    this.k = 0; this.q = (Math.random() * VOICE.length) | 0; this.t = (Math.random() * TIPS.length) | 0;
    this.progress = 0; this.shown = 0;
  }

  paintVoice() { this.voiceBtn.textContent = this.voiceOn ? '◖ Broadcast: on' : '◖ Broadcast: off'; this.voiceBtn.classList.toggle('off', !this.voiceOn); }

  show() {
    this.el.classList.add('visible');
    this.next(); this.tip(); this.speak();
    this.slideTimer = setInterval(() => this.next(), 8000);
    this.tipTimer = setInterval(() => this.tip(), 6000);
    this.voiceTimer = setInterval(() => this.speak(), 13000);
    this.raf = requestAnimationFrame(this.tick);
  }

  next() {
    const s = SLIDES[this.order[this.k++ % SLIDES.length]];
    const img = document.createElement('div'); img.className = 'ls-slide';
    img.style.backgroundImage = `url(${this.base + s.img})`;
    img.style.setProperty('--dx', `${(Math.random() - 0.5) * 4}%`); img.style.setProperty('--dy', `${(Math.random() - 0.5) * 3}%`);
    this.slidesEl.appendChild(img);
    requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add('in')));
    const old = [...this.slidesEl.children].slice(0, -1);
    setTimeout(() => old.forEach(o => o.remove()), 2200);
    const cap = this.el.querySelector('.ls-caption'); cap.classList.remove('in');
    setTimeout(() => { cap.querySelector('.ls-kicker').textContent = s.kicker; cap.querySelector('.ls-text').textContent = s.text; cap.classList.add('in'); }, 600);
  }

  tip() { const el = this.el.querySelector('.ls-tip'); el.classList.remove('in'); setTimeout(() => { el.textContent = TIPS[this.t++ % TIPS.length]; el.classList.add('in'); }, 400); }

  speak() {
    const line = VOICE[this.q++ % VOICE.length];
    const qe = this.el.querySelector('.ls-quote'); qe.classList.remove('in');
    setTimeout(() => { qe.textContent = `“${line}”`; qe.classList.add('in'); }, 500);
    if (!this.voiceOn) return;
    try {
      const u = new SpeechSynthesisUtterance(line);
      const voices = speechSynthesis.getVoices();
      // a clipped, formal English voice suits a Capitol announcer
      u.voice = voices.find(v => /en-GB/i.test(v.lang) && /female|Serena|Kate|Libby|Sonia|Hazel/i.test(v.name)) || voices.find(v => /en-GB/i.test(v.lang)) || voices.find(v => /^en/i.test(v.lang)) || null;
      u.rate = 0.9; u.pitch = 1.05; u.volume = 0.75;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch { /* speech not available */ }
  }

  /** Overall progress 0..1 and the name of what's being built right now. */
  set(p, stage) { this.progress = Math.max(this.progress, Math.min(1, p)); if (stage) this.stageEl.textContent = stage; }

  tick = () => {
    // ease the bar toward the real value so it never jumps or stalls visibly
    this.shown += (this.progress - this.shown) * 0.06;
    this.bar.style.width = `${(this.shown * 100).toFixed(1)}%`;
    this.pctEl.textContent = `${Math.round(this.shown * 100)}%`;
    if (!this.closed) this.raf = requestAnimationFrame(this.tick);
  };

  hide() {
    this.closed = true;
    clearInterval(this.slideTimer); clearInterval(this.tipTimer); clearInterval(this.voiceTimer);
    try { speechSynthesis.cancel(); } catch { /* */ }
    this.set(1, 'Ready');
    this.el.classList.add('leaving');
    setTimeout(() => this.el.remove(), 1400);
  }
}
