const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor(root) {
    this.root = root;
    this.el = {};
    const add = (k, html) => (this.el[k] = root.appendChild(h(html)));
    add('top', '<div class="bar top"></div>');
    add('bottom', '<div class="bar bottom"></div>');
    add('broadcast', `<div class="broadcast"><div class="bug"><span class="live">LIVE</span><span class="seal">P</span>CAPITOL TV</div>
      <div class="lower"><div class="a">The Reaping</div><div class="b"><span class="t">District 12</span><small class="s">Live from the Justice Building</small></div></div></div>`);
    add('objective', '<div class="objective hidden"><div class="where"></div><div class="what"></div></div>');
    add('prompt', '<div class="prompt hidden"><span class="key">E</span><span class="label"></span></div>');
    add('hint', '<div class="hint hidden"></div>');
    add('subtitle', '<div class="subtitle" style="opacity:0"></div>');
    add('choices', '<div class="choices hidden"></div>');
    add('card', '<div class="card hidden"><div><div class="k"></div><h2></h2><p></p></div></div>');
  }

  letterbox(on) { this.root.classList.toggle('letterbox', on); if (on) this.prompt(null); }

  broadcast(on, info) {
    this.el.broadcast.classList.toggle('on', !!on);
    if (info) {
      this.el.broadcast.querySelector('.lower .a').textContent = info.tag ?? 'The Reaping';
      this.el.broadcast.querySelector('.lower .t').textContent = info.title ?? 'District 12';
      this.el.broadcast.querySelector('.lower .s').textContent = info.sub ?? '';
    }
  }

  objective(where, what) {
    const o = this.el.objective;
    if (!what) { o.classList.add('hidden'); return; }
    o.querySelector('.where').textContent = where; o.querySelector('.what').textContent = what;
    o.classList.remove('hidden'); o.style.opacity = 0; requestAnimationFrame(() => (o.style.opacity = 1));
  }

  prompt(label, key = 'E') {
    const p = this.el.prompt;
    if (!label) { p.classList.add('hidden'); return; }
    p.querySelector('.label').textContent = label; p.querySelector('.key').textContent = key; p.classList.remove('hidden');
  }

  hint(html) { this.el.hint.innerHTML = html || ''; this.el.hint.classList.toggle('hidden', !html); }

  subtitle(speaker, text) {
    const s = this.el.subtitle;
    if (!text) { s.style.opacity = 0; return; }
    s.innerHTML = (speaker ? `<b>${esc(speaker)}</b>` : '') + esc(text);
    s.style.opacity = 1;
  }

  /** Resolves with the chosen option. Keys 1-n, arrows + Enter, or click. */
  choice(question, options, input) {
    const c = this.el.choices;
    c.innerHTML = (question ? `<div class="q">${esc(question)}</div>` : '') + options.map((o, i) =>
      `<button class="choice" data-i="${i}"><span class="n">${i + 1}</span><span>${esc(o.label)}${o.detail ? `<small>${esc(o.detail)}</small>` : ''}</span></button>`).join('');
    c.classList.remove('hidden'); input.releaseLock();
    let sel = 0; const btns = [...c.querySelectorAll('.choice')];
    const mark = () => btns.forEach((b, i) => b.classList.toggle('sel', i === sel)); mark();
    return new Promise(res => {
      const done = i => { removeEventListener('keydown', key, true); c.classList.add('hidden'); res(options[i]); };
      const key = e => {
        const n = parseInt(e.key, 10);
        if (n >= 1 && n <= options.length) { e.stopImmediatePropagation(); done(n - 1); }
        else if (e.key === 'ArrowDown' || e.key === 's') { sel = (sel + 1) % options.length; mark(); }
        else if (e.key === 'ArrowUp' || e.key === 'w') { sel = (sel - 1 + options.length) % options.length; mark(); }
        else if (e.key === 'Enter' || e.key === ' ' || e.key === 'e') { e.preventDefault(); e.stopImmediatePropagation(); done(sel); }
      };
      addEventListener('keydown', key, true);
      btns.forEach((b, i) => b.addEventListener('click', () => done(i)));
    });
  }

  async card(kicker, title, sub, hold = 3) {
    const c = this.el.card;
    c.querySelector('.k').textContent = kicker; c.querySelector('h2').textContent = title; c.querySelector('p').textContent = sub || '';
    c.classList.remove('hidden'); await new Promise(r => requestAnimationFrame(r)); c.classList.add('on');
    await sleep(hold * 1000 + 1200);
    c.classList.remove('on'); await sleep(1200); c.classList.add('hidden');
  }

  screen(html, bg) {
    const s = h(`<div class="screen">${html}</div>`);
    if (bg) s.style.backgroundImage = `url(${bg})`;
    this.root.appendChild(s); return s;
  }
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export { esc };
