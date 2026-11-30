import * as THREE from 'three';

/**
 * A fixed set of real lights that stand in for every local light in the game.
 *
 * three.js compiles a shader per material for each combination of light counts, so turning a light on or off
 * (entering a house, a cutscene starting) forces every visible material to recompile: a freeze of up to seconds.
 * Here the number of lights in the scene never changes. Scenes register "virtual" lights in zones; each frame the
 * nearest active zones are copied into the pool and the unused pool lights sit at zero intensity.
 * It also caps lighting cost: at most POINTS point lights and SPOTS spot lights are ever shaded.
 */
export class LightPool {
  constructor(scene, { points = 8, spots = 3 } = {}) {
    this.points = Array.from({ length: points }, () => { const l = new THREE.PointLight(0xffffff, 0, 1, 2); scene.add(l); return l; });
    this.spots = Array.from({ length: spots }, (_, i) => {
      const l = new THREE.SpotLight(0xffffff, 0, 1, 0.5, 0.5, 1.5); scene.add(l, l.target);
      if (i === 0) { l.castShadow = true; l.shadow.mapSize.setScalar(1024); l.shadow.bias = -0.0004; l.shadow.autoUpdate = false; } // the one shadow-casting spot
      return l;
    });
    this.zones = new Set();
    this.frame = 0;
  }

  /**
   * Register lights for an area. They're taken out of the scene graph and drive pool lights instead while the
   * camera is within `radius` of `centre` (radius Infinity: always). Returns { remove() }.
   */
  add(lights, centre, radius) {
    const specs = lights.map(src => {
      src.updateMatrixWorld?.(true);
      const parentMatrix = src.parent ? src.parent.matrixWorld.clone() : new THREE.Matrix4();
      src.parent?.remove(src);
      return { src, parentMatrix, target: src.target ? src.target.position.clone().applyMatrix4(src.target.parent ? src.target.parent.matrixWorld : parentMatrix) : null };
    });
    const zone = { specs, centre: centre.clone ? centre.clone() : centre, radius };
    this.zones.add(zone);
    return { remove: () => this.zones.delete(zone), zone };
  }

  update(camera) {
    // reassign every 10 frames; copy live values (intensity, colour, position) every frame
    if (this.frame++ % 10 === 0 || !this.assigned) {
      const c = camera.position;
      const active = [...this.zones].filter(z => z.radius === Infinity || Math.hypot(c.x - z.centre.x, c.z - z.centre.z) < z.radius)
        .sort((a, b) => (a.radius === Infinity ? -1 : Math.hypot(c.x - a.centre.x, c.z - a.centre.z)) - (b.radius === Infinity ? -1 : Math.hypot(c.x - b.centre.x, c.z - b.centre.z)));
      const pts = [], sps = [];
      for (const z of active) for (const s of z.specs) (s.src.isSpotLight ? sps : pts).push(s);
      // slot 0 is reserved for a shadow-casting spot; the others fill slots 1.. (a stale shadow map never lands elsewhere)
      const shadowed = sps.find(s => s.src.castShadow), rest = sps.filter(s => s !== shadowed);
      this.assigned = { pts: pts.slice(0, this.points.length), sps: [shadowed, ...rest].slice(0, this.spots.length) };
    }
    const { pts, sps } = this.assigned;
    this.points.forEach((l, i) => {
      const s = pts[i]; if (!s) { l.intensity = 0; return; }
      const v = s.src; l.color.copy(v.color); l.intensity = v.intensity; l.distance = v.distance; l.decay = v.decay;
      l.position.copy(v.position).applyMatrix4(s.parentMatrix);
    });
    this.spots.forEach((l, i) => {
      const s = sps[i];
      if (!s) { l.intensity = 0; if (i === 0) l.shadow.autoUpdate = false; return; }
      const v = s.src; l.color.copy(v.color); l.intensity = v.intensity; l.distance = v.distance; l.decay = v.decay; l.angle = v.angle; l.penumbra = v.penumbra;
      l.position.copy(v.position).applyMatrix4(s.parentMatrix);
      l.target.position.copy(s.target || v.target.position);
      l.target.updateMatrixWorld();
      if (i === 0) l.shadow.autoUpdate = !!v.castShadow && v.intensity > 0;
    });
  }
}
