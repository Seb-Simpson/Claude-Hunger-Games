import * as THREE from 'three';

/**
 * The action HUD: health and stamina, the weapon in hand, a reticle when aiming (with the bow's draw), short
 * messages, and markers over other fighters (their health once you've fought them, an eye that fills as they
 * notice you, a diamond when you're locked on). Kept small and out of the middle of the screen.
 */
const v = new THREE.Vector3();
const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

export class HUD {
  constructor(root, game) {
    this.game = game;
    this.el = h(`<div class="hud hidden">
      <div class="vitals"><div class="vname"></div><div class="bar hp"><i></i></div><div class="bar st"><i></i></div></div>
      <div class="wpn"><b></b><span></span></div>
      <div class="reticle"><i></i><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/></svg></div>
      <div class="hitmark">×</div>
      <div class="toasts"></div>
      <div class="hurtfx"></div>
      <div class="sparboard hidden"></div>
      <div class="challenge hidden"></div>
      <div class="day"></div>
      <div class="markers"></div>
      <div class="helpcard hidden"></div>
    </div>`);
    root.appendChild(this.el);
    this.q = s => this.el.querySelector(s);
    this.markers = new Map();
    this.q('.helpcard').innerHTML = `<h4>Controls</h4><dl>
      <dt>WASD</dt><dd>move (jog)</dd><dt>Shift</dt><dd>sprint (uses stamina)</dd><dt>C / Ctrl</dt><dd>crouch: quiet, low, hidden in long grass</dd>
      <dt>Space</dt><dd>jump · climb a ledge or the next branch in front of you</dd><dt>Q</dt><dd>dodge roll (you can't be hit mid-roll)</dd>
      <dt>Sprint + C</dt><dd>slide (under the bar)</dd><dt>Left mouse</dt><dd>attack · hold for a heavy attack</dd>
      <dt>Right mouse</dt><dd>block (fists, knife) · aim (throwing knives, spear, bow)</dd><dt>Block late</dt><dd>block just before a hit lands to parry</dd>
      <dt>Bow</dt><dd>hold left mouse to draw, release to shoot; arrows drop with distance; hold too long and you shake</dd>
      <dt>Tab</dt><dd>lock on to the nearest opponent</dd><dt>1–5</dt><dd>fists · knife · throwing knives · spear · bow</dd>
      <dt>E</dt><dd>take weapons from racks, pick up what you've thrown</dd><dt>H</dt><dd>this card</dd><dt>T</dt><dd>test panel</dd></dl>`;
  }
  show(on, fighter) { this.el.classList.toggle('hidden', !on); this.f = fighter; if (fighter) this.weapon(fighter); }

  weapon(f) {
    const w = f.w, ammo = w.ammo ? f.ammo[w.ammo] : null;
    this.q('.wpn b').textContent = w.name;
    this.q('.wpn span').textContent = ammo === null ? '' : `${ammo} ${w.ammo}`;
  }
  toast(text) {
    const t = h(`<div class="toast">${text}</div>`); this.q('.toasts').appendChild(t);
    while (this.q('.toasts').children.length > 3) this.q('.toasts').firstChild.remove();
    setTimeout(() => t.classList.add('out'), 1800); setTimeout(() => t.remove(), 2400);
  }
  hurt() { const e = this.q('.hurtfx'); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  hitmark() { const e = this.q('.hitmark'); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  tell(f, dur) { const m = this.markers.get(f); if (m) { m.el.classList.add('tell'); setTimeout(() => m.el.classList.remove('tell'), dur * 1000); } }
  spar(s) { const b = this.q('.sparboard'); b.classList.toggle('hidden', !s?.on && !s?.show); if (s) b.innerHTML = `<span>You <b>${s.score.you}</b></span><span>Trainer <b>${s.score.trainer}</b></span><em>first to 3 clean hits</em>`; }
  /** A station challenge's panel: { title, big, sub, meter: 0..1, band: [a, b] } (null hides it). */
  challenge(c) {
    const el = this.q('.challenge'); el.classList.toggle('hidden', !c); if (!c) return;
    el.innerHTML = `<h5>${c.title}</h5><div class="big">${c.big ?? ''}</div>${c.sub ? `<div class="sub">${c.sub}</div>` : ''}${c.meter !== undefined ? `<div class="meter">${c.band ? `<b style="left:${c.band[0] * 100}%;width:${(c.band[1] - c.band[0]) * 100}%"></b>` : ''}<i style="width:${Math.max(0, Math.min(1, c.meter)) * 100}%"></i></div>` : ''}`;
  }
  /** The day and what's left to do, top left. */
  day(title, sub) { this.q('.day').innerHTML = title ? `${title}${sub ? `<span>${sub}</span>` : ''}` : ''; }
  help(toggle) { this.q('.helpcard').classList.toggle('hidden', toggle === undefined ? undefined : !toggle); }

  update(ctl) {
    const f = this.f; if (!f) return;
    this.q('.vname').textContent = f.name;
    this.q('.hp i').style.width = `${Math.max(0, f.hp / f.maxHp) * 100}%`;
    this.q('.st i').style.width = `${f.stamina}%`;
    this.q('.st').classList.toggle('low', f.stamina < 25);
    const ret = this.q('.reticle');
    ret.classList.toggle('on', !!ctl?.aiming);
    ret.querySelector('circle').style.strokeDashoffset = `${107 * (1 - (ctl?.draw || 0))}`;
    ret.classList.toggle('shake', (ctl?.drawT || 0) > 2.6);
    // markers over everyone else who fights
    const cam = this.game.camera, W = innerWidth, H = innerHeight;
    for (const o of this.game.combat.fighters) {
      if (o === f) continue;
      let m = this.markers.get(o);
      if (!m) { m = { el: h('<div class="mk"><i class="eye"></i><div class="mhp"><i></i></div><b class="lock">◆</b></div>') }; this.q('.markers').appendChild(m.el); this.markers.set(o, m); }
      v.set(o.pos.x, o.pos.y + 2.05, o.pos.z).project(cam);
      const on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && o.pos.distanceTo(f.pos) < 30 && !o.dead;
      m.el.style.display = on ? '' : 'none'; if (!on) continue;
      m.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * W}px, ${(-v.y * 0.5 + 0.5) * H}px)`;
      const ai = o.ai, alert = ai ? Math.min(1, ai.alert) : 0;
      const eye = m.el.querySelector('.eye');
      eye.style.setProperty('--a', alert); eye.classList.toggle('full', alert >= 1); eye.style.display = ai && !ai.spar && alert > 0.02 ? '' : 'none';
      m.el.querySelector('.mhp').style.display = o.hp < o.maxHp || ai?.state === 'engage' ? '' : 'none';
      m.el.querySelector('.mhp i').style.width = `${o.hp / o.maxHp * 100}%`;
      m.el.querySelector('.lock').style.display = ctl?.lock === o ? '' : 'none';
    }
  }
}
