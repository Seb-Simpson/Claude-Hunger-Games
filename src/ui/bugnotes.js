/**
 * "Something's wrong here" notes, for playtesting. Press B anywhere: the game freezes on the frame you're looking at,
 * you type a few words, and the note is kept with a picture and everything needed to find the spot again (scene,
 * objective, your position and facing, the camera, quality, frame rate). Notes stay in this browser until you
 * download them: one .html file you can open to read them back, and send on. tools/qa/notes.cjs reads that file,
 * lists the notes and re-shoots each one from the same camera in the current build.
 */
const KEY = 'hg-notes';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const store = list => { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function installNotes({ game, renderer, canvas, setPause, isPaused }) {
  let notes = load();
  const el = document.createElement('div'); el.className = 'notes hidden';
  el.innerHTML = `<div class="np"><img alt=""><div class="nf"><label>What's wrong here?</label>
    <textarea rows="3" maxlength="400" placeholder="e.g. she's floating above the chair · you can see through the door · walked out through this wall"></textarea>
    <div class="nb"><button class="btn primary" data-a="save">Save note</button><button class="btn" data-a="cancel">Cancel</button></div>
    <p class="nn"></p><div class="nb"><button class="btn" data-a="download">Download notes</button><button class="btn" data-a="clear">Clear saved notes</button></div></div></div>`;
  document.body.appendChild(el);
  const ta = el.querySelector('textarea'), img = el.querySelector('img'), count = el.querySelector('.nn');
  const tally = () => { count.textContent = notes.length ? `${notes.length} note${notes.length > 1 ? 's' : ''} saved in this browser.` : 'No notes saved yet.'; };
  let pending = null, wasPaused = false;

  function capture() {
    // draw this exact frame and grab it before the browser clears the canvas
    renderer.render(0, performance.now() / 1000);
    const small = document.createElement('canvas'); small.width = 960; small.height = Math.round(960 * canvas.height / canvas.width);
    small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
    const cam = game.camera, dir = cam.getWorldDirection(cam.position.clone());
    const p = game.player?.position, info = renderer.renderer.info.render;
    return {
      id: Date.now().toString(36), time: new Date().toISOString(), note: '',
      scene: game.sceneId || location.search, objective: document.querySelector('.objective .what')?.innerText || '',
      subtitle: (document.querySelector('.subtitle')?.innerText || '').replace(/\s+/g, ' ').slice(0, 160),
      player: p ? { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +(game.player.actor?.yaw ?? 0).toFixed(2), mode: game.player.mode } : null,
      camera: { pos: cam.position.toArray().map(v => +v.toFixed(2)), dir: dir.toArray().map(v => +v.toFixed(3)), fov: cam.fov },
      quality: renderer.quality + (renderer.adaptLevel ? ' −' + renderer.adaptLevel : ''), triangles: info.triangles,
      cutscene: !!game.director?.active, image: small.toDataURL('image/jpeg', 0.72),
    };
  }
  function open() {
    if (!el.classList.contains('hidden')) return;
    pending = capture(); wasPaused = isPaused(); setPause(true, { quiet: true });
    img.src = pending.image; ta.value = ''; tally(); el.classList.remove('hidden'); setTimeout(() => ta.focus(), 30);
  }
  function close() { el.classList.add('hidden'); pending = null; if (!wasPaused) setPause(false); }
  function download() {
    const blob = new Blob([report(notes)], { type: 'text/html' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `hunger-games-notes-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.html`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  el.addEventListener('click', e => {
    const a = e.target.dataset?.a; if (!a) return;
    if (a === 'save') { pending.note = ta.value.trim(); notes.push(pending); if (!store(notes)) { download(); notes = notes.slice(-1); store(notes); } close(); }
    if (a === 'cancel') close();
    if (a === 'download') download();
    if (a === 'clear' && confirm('Delete all saved notes from this browser?')) { notes = []; store(notes); tally(); }
  });
  ta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) el.querySelector('[data-a=save]').click(); if (e.key === 'Escape') close(); });
  addEventListener('keydown', e => { if (e.code === 'KeyB' && !e.repeat && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); open(); } });
  return { open, download, count: () => notes.length };
}

/** The downloaded file: readable as a page, and machine-readable (the notes as JSON in a script tag). */
function report(notes) {
  return `<!doctype html><meta charset="utf-8"><title>Playtest notes</title><style>body{font:15px system-ui;background:#151311;color:#e8e2d6;max-width:1000px;margin:24px auto;padding:0 16px}
article{margin:0 0 28px;border-top:1px solid #3a342c;padding-top:14px}img{width:100%;border-radius:6px}h2{font-size:17px;margin:6px 0}p{margin:4px 0;color:#b8ae9c;font-size:13px}</style>
<h1>Playtest notes (${notes.length})</h1>
${notes.map((n, i) => `<article><h2>${i + 1}. ${esc(n.note || '(no words)')}</h2><img src="${n.image}"><p>${esc(n.scene)} · ${esc(n.objective)}${n.subtitle ? ' · “' + esc(n.subtitle) + '”' : ''}</p>
<p>player ${n.player ? `${n.player.x}, ${n.player.y}, ${n.player.z}` : '—'} · camera ${n.camera.pos.join(', ')} · ${esc(n.quality)} · ${(n.triangles / 1e6).toFixed(1)}M triangles · ${esc(n.time)}</p></article>`).join('\n')}
<script type="application/json" id="notes">${JSON.stringify(notes.map(n => ({ ...n, image: undefined }))).replace(/</g, '\\u003c')}</script>`;
}
