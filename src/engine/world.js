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
