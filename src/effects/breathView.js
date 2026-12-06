import * as THREE from 'three';
import { ExhaustSmoke, DEFAULT_SMOKE_PARAMS } from './exhaustSmoke.js';
import { Breath } from './coldBreath.js';

// Draws breath in the cold (#181): coldBreath.js says when a puff is due, and the exhaust's cold vapour (exhaustSmoke.js),
// small, white and short-lived, carries it from her mouth into the wind. One set of points for both girls and you, hidden
// whenever nobody has breathed for a while, so a warm day costs nothing to draw.

const PUFF = { opacity: 0.95, startSize: 0.05, exitSpeed: 0.7, drag: 2.4, buoyancy: 0.15, spread: 0.1, coldGray: 1 };

const _at = new THREE.Vector3();
const _ahead = new THREE.Vector3();
const _dir = new THREE.Vector3();

export class BreathView {
  constructor(scene, heightAt, params) {
    this.p = params;
    this.smoke = new ExhaustSmoke(scene, heightAt, { ...DEFAULT_SMOKE_PARAMS, ...PUFF });
    this.material = this.smoke.material;
    this.girls = new Map(); // girl -> Breath
    this.yours = new Breath(params);
    this.quiet = Infinity; // s since anyone breathed
    this.smoke.points.visible = false;
  }

  setViewport(heightPx, fovDeg) {
    this.smoke.setViewport(heightPx, fovDeg);
  }

  /**
   * `girls`: [{ who, mouth (her mouth's mesh on her Head bone, face.js), loudness, laughing, jogging, shown }];
   * `camera` for your own breath, `you` { speed, onFoot }; `wind` { x, z } in m/s; `temperature` the air's in °C.
   */
  update(dt, { girls, camera, you, wind, temperature }) {
    const p = this.p;
    const s = this.smoke.params;
    Object.assign(s, { windX: wind.x, windZ: wind.z, endSize: p.puffSize, lifeMin: p.puffLife * 0.7, lifeMax: p.puffLife * 1.3 });
    this.quiet += dt;
    for (const g of girls) {
      let b = this.girls.get(g.who);
      if (!b) this.girls.set(g.who, (b = new Breath(p)));
      const k = b.girl(dt, { temperature, loudness: g.loudness, laughing: g.laughing, jogging: g.jogging });
      if (!k || !g.shown || !g.mouth) continue;
      const c = g.mouth.geometry.boundingSphere.center;
      g.mouth.localToWorld(_at.copy(c));
      g.mouth.localToWorld(_ahead.copy(c).add(_dir.set(0, -0.2, 1))); // out of her mouth and a little down, as a breath goes
      this.puff(_at, _dir.subVectors(_ahead, _at).normalize(), k);
    }
    const k = this.yours.you(dt, { temperature, speed: you.speed, onFoot: you.onFoot });
    if (k && camera) {
      // Just under your nose, so it rises into the bottom of the view and drifts off: seen at the edge, never in your face.
      camera.getWorldDirection(_dir);
      _at.copy(camera.position).addScaledVector(_dir, 0.22);
      _at.y -= 0.16;
      _dir.y -= 0.3;
      this.puff(_at, _dir.normalize(), k);
    }
    const awake = this.quiet < p.puffLife * 1.5;
    this.smoke.points.visible = awake;
    if (awake) this.smoke.simulate(dt);
  }

  puff(at, dir, strength) {
    this.smoke.breath(at, dir, strength);
    this.quiet = 0;
  }
}
