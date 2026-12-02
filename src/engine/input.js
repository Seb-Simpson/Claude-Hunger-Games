/** Named actions from keyboard, mouse and touch. Gameplay code reads only actions. */
const BINDINGS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'], interact: ['KeyE', 'Enter'], advance: ['Space', 'Enter', 'KeyE'],
  pause: ['Escape', 'KeyP'],
  // action (training and the arena)
  jump: ['Space'], crouch: ['KeyC', 'ControlLeft'], dodge: ['KeyQ'], lock: ['Tab'], help: ['KeyH'], panel: ['KeyT'],
  slot1: ['Digit1'], slot2: ['Digit2'], slot3: ['Digit3'], slot4: ['Digit4'], slot5: ['Digit5'],
};
const MOUSE = { attack: 0, aim: 2 };

export class Input {
  constructor(canvas) {
    this.down = new Set();
    this.pressed = new Set();
    this.look = { x: 0, y: 0 };
    this.move = { x: 0, y: 0 }; // touch stick
    this.canvas = canvas;
    this.pointerLocked = false;
    addEventListener('keydown', e => {
      if (e.repeat) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      this.down.add(e.code);
      for (const [a, keys] of Object.entries(BINDINGS)) if (keys.includes(e.code)) this.pressed.add(a);
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('mousemove', e => {
      if (this.pointerLocked || this.dragging) { this.look.x += e.movementX; this.look.y += e.movementY; }
    });
    this.buttons = new Set();
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('mousedown', e => {
      this.buttons.add(e.button);
      if (e.button === 0) this.pressed.add('attackDown');
      if (e.button === 2) this.pressed.add('aimDown');
      if (e.button !== 0) return;
      this.pressed.add('click');
      if (!(this.allowLock && this.wantLock) || this.lockFailedAt) this.dragging = true; // no lock (touch, menus, or the browser refused it): drag to look
    });
    addEventListener('mouseup', e => { this.dragging = false; this.buttons.delete(e.button); if (e.button === 0) this.pressed.add('attackUp'); });
    // a lock change or a hidden tab can swallow key-ups: forget what was held, so nobody walks on by themselves
    this.touches = new Map();
    this.releaseCount = 0;
    const release = () => {
      this.down.clear(); this.buttons.clear(); this.pressed.clear(); this.touches.clear();
      this.move.x = this.move.y = this.look.x = this.look.y = 0;
      this.dragging = false; this.releaseCount++;
    };
    addEventListener('blur', release);
    document.addEventListener('pointerlockchange', () => { this.pointerLocked = document.pointerLockElement === canvas; if (this.pointerLocked) this.lockFailedAt = 0; else release(); });
    document.addEventListener('pointerlockerror', () => { this.lockFailedAt = performance.now(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
    // take the mouse back as soon as the player acts: a click anywhere that isn't on a button, or a movement key
    // (both count as the user gesture browsers require). `wantLock` is set by the game while the player has control.
    addEventListener('mousedown', e => { if (e.button === 0 && !e.target.closest?.('button, input, textarea, .choice, .notes, .testpanel')) this.lock(); }, true);
    addEventListener('keydown', e => { if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'Space'].includes(e.code) && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'INPUT') this.lock(); }, true);
    this.#touch(canvas);
  }

  #touch(canvas) {
    const touches = this.touches;
    canvas.addEventListener('touchstart', e => {
      for (const t of e.changedTouches) touches.set(t.identifier, { x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, left: t.clientX < innerWidth * 0.45, t0: performance.now() });
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        const s = touches.get(t.identifier); if (!s) continue;
        if (s.left) { this.move.x = clamp((t.clientX - s.sx) / 50); this.move.y = clamp((t.clientY - s.sy) / 50); }
        else { this.look.x += (t.clientX - s.x) * 1.6; this.look.y += (t.clientY - s.y) * 1.6; }
        s.x = t.clientX; s.y = t.clientY;
      }
      e.preventDefault();
    }, { passive: false });
    const end = e => {
      for (const t of e.changedTouches) {
        const s = touches.get(t.identifier);
        if (s?.left) this.move.x = this.move.y = 0;
        if (s && performance.now() - s.t0 < 220 && Math.hypot(t.clientX - s.sx, t.clientY - s.sy) < 12) this.pressed.add('click');
        touches.delete(t.identifier);
      }
    };
    canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
  }

  held(action) { if (action in MOUSE) return this.buttons.has(MOUSE[action]); return BINDINGS[action]?.some(k => this.down.has(k)) ?? false; }
  /** True once per press; consumed by the read. */
  take(action) { const p = this.pressed.has(action); this.pressed.delete(action); return p; }
  axis() {
    let x = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0) + this.move.x;
    let y = (this.held('forward') ? 1 : 0) - (this.held('back') ? 1 : 0) - this.move.y;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  consumeLook() { const l = { ...this.look }; this.look.x = this.look.y = 0; return l; }
  endFrame() { this.pressed.clear(); }
  releaseLock() { if (document.pointerLockElement) document.exitPointerLock(); }
  /** Lock the pointer to the game if it's wanted and allowed (no-op otherwise; failures are remembered, not thrown). */
  lock() {
    if (!this.allowLock || !this.wantLock || this.pointerLocked || document.pointerLockElement) return;
    const failed = () => { this.lockFailedAt = performance.now(); this.dragging = this.buttons.has(0); };
    if (!this.canvas.requestPointerLock) { failed(); return; }
    try { this.canvas.requestPointerLock()?.catch?.(failed); } catch { failed(); }
  }
}
const clamp = v => Math.max(-1, Math.min(1, v));
