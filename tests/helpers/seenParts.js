import * as THREE from 'three';
import { quickRays } from './rays.js';

// Which of a vehicle's named parts can't be seen from anywhere round it (#2332). A part looked for by its name alone passes while it is
// buried: the Bruin's filler cap stayed where the old tank's top was, inside the new one, and every test that asks for it was content.

/** Eyes round a vehicle: low, at the axles' height, standing and from above, all the way round it, then straight over it and where you sit. */
const eyesRound = (off, sat) => [
  ...[0.15, 0.7, 1.7, 2.6].flatMap((y) => Array.from({ length: 12 }, (_, i) => new THREE.Vector3(Math.sin((i / 6) * Math.PI) * off, y, Math.cos((i / 6) * Math.PI) * off))),
  new THREE.Vector3(0, 3, 0), new THREE.Vector3(...sat),
];
/** Points tried on each part, and how many of them one eye has to see for it to count. */
const POINTS = 30;
const ENOUGH = 0.1;
/** Metres short of a point a ray may stop and still have met it: the part's own face, not what it stands on. */
const NEAR = 0.003;

const drawn = (o) => {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
};

/**
 * Those of `names` that `model` draws but no eye sees a tenth of. A name with nothing drawn (a marker, a part not out yet) isn't counted. `off` is how far
 * from its middle the eyes stand (further for one longer than a quad) and `sat` where yours are, sat on it.
 */
export function unseenParts(model, names, { off = 1.8, sat = [0, 1.69, -0.22] } = {}) {
  const EYES = eyesRound(off, sat);
  quickRays(model);
  model.updateMatrixWorld(true);
  const solid = [];
  model.traverse((o) => { if (o.isMesh && drawn(o)) solid.push(o); });
  const ray = new THREE.Raycaster();
  return names.filter((name) => {
    const mine = new Set();
    for (const part of model.getObjectsByProperty('name', name)) part.traverse((o) => { if (o.isMesh && drawn(o)) mine.add(o); });
    if (!mine.size) return false;
    const points = [];
    for (const m of mine) {
      const p = m.geometry.attributes.position;
      const step = Math.max(1, Math.floor((p.count * mine.size) / POINTS));
      for (let i = 0; i < p.count; i += step) points.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
    }
    return !EYES.some((eye) => {
      let left = Math.ceil(points.length * ENOUGH);
      return points.some((v) => {
        ray.set(eye, v.clone().sub(eye).normalize());
        ray.far = eye.distanceTo(v) + NEAR;
        return mine.has(ray.intersectObjects(solid, false)[0]?.object) && --left === 0;
      });
    });
  }).sort();
}
