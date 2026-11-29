import * as THREE from 'three';

/**
 * Simple, predictable character collision for a walking game:
 *  - solids: oriented boxes on the ground plane that block movement (walls, tables, people)
 *  - floors: boxes with a top height (stage, steps, porches) and ramps (stairs) you can stand on
 *  - zones: named areas that fire enter callbacks (triggers)
 */
export class World {
  constructor() { this.solids = []; this.floors = []; this.zones = []; this.occluders = []; this.dynamic = []; }

  solid(x, z, w, d, { ry = 0, h = 3, y = 0, tag } = {}) {
    const s = { x, z, hw: w / 2, hd: d / 2, c: Math.cos(ry), s: Math.sin(ry), y0: y, y1: y + h, tag };
    this.solids.push(s); return s;
  }
  remove(s) { this.solids = this.solids.filter(o => o !== s); }

  /** A walkable top. If `rise` is set it's a ramp rising along local +z by that much over its depth. */
  floor(x, z, w, d, top, { ry = 0, rise = 0 } = {}) {
    const f = { x, z, hw: w / 2, hd: d / 2, c: Math.cos(ry), s: Math.sin(ry), top, rise };
    this.floors.push(f); return f;
  }

  zone(name, x, z, r, onEnter, { once = true } = {}) {
    const zn = { name, x, z, r, onEnter, once, inside: false, enabled: true };
    this.zones.push(zn); return zn;
  }
  clearZones() { this.zones = []; }

  local(o, x, z) { const dx = x - o.x, dz = z - o.z; return [dx * o.c - dz * o.s, dx * o.s + dz * o.c]; }

  heightAt(x, z, footY = 99) {
    let h = 0;
    for (const f of this.floors) {
      const [lx, lz] = this.local(f, x, z);
      if (Math.abs(lx) > f.hw || Math.abs(lz) > f.hd) continue;
      let y = f.top;
      if (f.rise) y = f.top - f.rise + f.rise * ((lz + f.hd) / (2 * f.hd));
      if (y <= footY + 0.45 && y > h) h = y;
    }
    return h;
  }

  /** Push a circle (x,z,r) out of every solid that overlaps it at the given foot height. */
  resolve(p, r, footY = 0, ignore) {
    for (let iter = 0; iter < 2; iter++) {
      for (const s of this.solids) {
        if (s === ignore || s.disabled) continue;
        if (footY + 0.4 < s.y0 || footY + 0.35 >= s.y1) continue;
        const [lx, lz] = this.local(s, p.x, p.z);
        const cx = Math.max(-s.hw, Math.min(s.hw, lx)), cz = Math.max(-s.hd, Math.min(s.hd, lz));
        let dx = lx - cx, dz = lz - cz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        let nx, nz, push;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; push = r - d; }
        else { // centre inside the box: push out along the shallowest axis
          const ex = s.hw - Math.abs(lx), ez = s.hd - Math.abs(lz);
          if (ex < ez) { nx = Math.sign(lx) || 1; nz = 0; push = ex + r; } else { nx = 0; nz = Math.sign(lz) || 1; push = ez + r; }
        }
        // back to world space
        const wx = nx * s.c + nz * s.s, wz = -nx * s.s + nz * s.c;
        p.x += wx * push; p.z += wz * push;
      }
    }
  }

  updateZones(p, footY) {
    for (const zn of this.zones) {
      if (!zn.enabled) continue;
      const inside = Math.hypot(p.x - zn.x, p.z - zn.z) < zn.r && footY < 3;
      if (inside && !zn.inside) { zn.inside = true; zn.onEnter?.(zn); if (zn.once) zn.enabled = false; }
      else if (!inside) zn.inside = false;
    }
  }

  /** True if a circle of radius r at (x,z) overlaps any solid that stands at this foot height. */
  /** Solids bucketed on a 4 m grid (rebuilt when the set changes), so path queries stay cheap. */
  near(x, z) {
    if (this._idxN !== this.solids.length) {
      this._idxN = this.solids.length; this._idx = new Map();
      for (const s of this.solids) {
        const R = Math.hypot(s.hw, s.hd) + 0.6;
        for (let i = Math.floor((s.x - R) / 4); i <= Math.floor((s.x + R) / 4); i++)
          for (let j = Math.floor((s.z - R) / 4); j <= Math.floor((s.z + R) / 4); j++) {
            const k = i * 100003 + j; if (!this._idx.has(k)) this._idx.set(k, []); this._idx.get(k).push(s);
          }
      }
    }
    return this._idx.get(Math.floor(x / 4) * 100003 + Math.floor(z / 4)) || [];
  }

  blocked(x, z, r = 0.25, footY = 0, ignore) {
    for (const s of this.near(x, z)) {
      if (s === ignore || s.disabled || s.walkThrough) continue;
      if (footY + 0.4 < s.y0 || footY + 0.35 >= s.y1) continue;
      const [lx, lz] = this.local(s, x, z);
      if (Math.abs(lx) < s.hw + r && Math.abs(lz) < s.hd + r) return s;
    }
    return null;
  }

  /** Can a body of radius r walk straight from a to b? Samples the segment every 15 cm. */
  clear(ax, az, bx, bz, r = 0.25, footY = 0) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 0.15));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      const s = this.blocked(x, z, r, footY === null ? this.heightAt(x, z) : footY); if (s) { this.lastBlock = s; return false; }
    }
    return true;
  }

  /**
   * A* over a 0.3 m grid around the two points, avoiding solids (walls, ropes, furniture) at the walker's height,
   * then string-pulled so people walk in natural straight runs. Returns [[x,z],...] ending at b, or null.
   */
  findPath(ax, az, bx, bz, r = 0.25) {
    const C = 0.3, pad = 14;
    const x0 = Math.min(ax, bx) - pad, z0 = Math.min(az, bz) - pad;
    const W = Math.ceil((Math.abs(bx - ax) + pad * 2) / C) + 1, H = Math.ceil((Math.abs(bz - az) + pad * 2) / C) + 1;
    if (W * H > 260000) return null;
    const cell = (x, z) => [Math.round((x - x0) / C), Math.round((z - z0) / C)];
    const pos = (i, j) => [x0 + i * C, z0 + j * C];
    const blockedCache = new Int8Array(W * H); // 0 unknown, 1 free, 2 blocked
    const isBlocked = (i, j) => {
      const k = j * W + i; if (blockedCache[k]) return blockedCache[k] === 2;
      const [x, z] = pos(i, j); const b = !!this.blocked(x, z, r, this.heightAt(x, z));
      blockedCache[k] = b ? 2 : 1; return b;
    };
    let [si, sj] = cell(ax, az); const [gi, gj] = cell(bx, bz);
    // if we start pinned against something, begin from the nearest free cell
    if (isBlocked(si, sj)) { let best = null; for (let d = 1; d < 4 && !best; d++) for (let di = -d; di <= d; di++) for (let dj = -d; dj <= d; dj++) if (!best && si + di >= 0 && sj + dj >= 0 && si + di < W && sj + dj < H && !isBlocked(si + di, sj + dj)) best = [si + di, sj + dj]; if (best) [si, sj] = best; }
    const g = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), closed = new Uint8Array(W * H);
    const h = (i, j) => Math.hypot(i - gi, j - gj);
    const open = [[h(si, sj), si, sj]]; g[sj * W + si] = 0;
    const push = n => { open.push(n); let k = open.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (open[p][0] <= open[k][0]) break; [open[p], open[k]] = [open[k], open[p]]; k = p; } };
    const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let k = 0; for (;;) { const l = k * 2 + 1, rr = l + 1; let m = k; if (l < open.length && open[l][0] < open[m][0]) m = l; if (rr < open.length && open[rr][0] < open[m][0]) m = rr; if (m === k) break; [open[m], open[k]] = [open[k], open[m]]; k = m; } } return top; };
    let found = false, steps = 0;
    while (open.length && steps++ < 60000) {
      const [, i, j] = pop(); const k = j * W + i;
      if (closed[k]) continue; closed[k] = 1;
      if (i === gi && j === gj) { found = true; break; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const nk = nj * W + ni; if (closed[nk] || (isBlocked(ni, nj) && !(ni === gi && nj === gj))) continue;
        if (di && dj && (isBlocked(i + di, j) || isBlocked(i, j + dj))) continue; // no corner cutting
        const ng = g[k] + (di && dj ? 1.4142 : 1);
        if (ng < g[nk]) { g[nk] = ng; from[nk] = k; push([ng + h(ni, nj), ni, nj]); }
      }
    }
    if (!found) return null;
    const cells = []; for (let k = gj * W + gi; k !== -1; k = from[k]) cells.push(pos(k % W, (k / W) | 0));
    cells.reverse(); cells[cells.length - 1] = [bx, bz];
    // string pulling: keep only the corners we can't see past
    const out = []; let anchor = [ax, az], k = 0;
    while (k < cells.length - 1) {
      let far = k + 1;
      for (let m = cells.length - 1; m > k + 1; m--) if (this.clear(anchor[0], anchor[1], cells[m][0], cells[m][1], r * 0.9, null)) { far = m; break; }
      out.push(cells[far]); anchor = cells[far]; k = far;
    }
    if (!out.length) out.push([bx, bz]);
    return out;
  }

  /** Debug: visualise solids. */
  debugMeshes() {
    const g = new THREE.Group();
    for (const s of this.solids) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.hw * 2, s.y1 - s.y0, s.hd * 2), new THREE.MeshBasicMaterial({ color: 0xff0044, wireframe: true }));
      m.position.set(s.x, (s.y0 + s.y1) / 2, s.z); m.rotation.y = Math.atan2(s.s, s.c); g.add(m);
    }
    return g;
  }
}
