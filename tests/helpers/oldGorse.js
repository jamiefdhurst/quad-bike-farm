import * as THREE from 'three';

// The hill's gorse clump as it was built before #2114: seven lumps of flat faces. Kept for tests/pitHillWoodPlaces.test.js, as the hill's stream still gives up as many numbers as it drew
// (GORSE_GEOMETRY_DRAWS), and the clumps' colliders and what keeps clear of them still go by its size (GORSE_HALF), which today's model is fitted to.

export function oldGorseGeometry(random) {
  const pos = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + random();
    const r = k === 0 ? 0 : 0.3 + random() * 0.25;
    const g = new THREE.IcosahedronGeometry(0.4 + random() * 0.2, 1).attributes.position;
    for (let i = 0; i < g.count; i += 3) {
      random(); // whether the face was in flower, and its shade
      random();
      for (let j = i; j < i + 3; j++) {
        const jitter = 0.85 + random() * 0.3;
        const lift = 0.45 + (k === 0 ? 0.25 : 0);
        pos.push(Math.cos(a) * r + g.getX(j) * jitter, lift + g.getY(j) * 1.1 * jitter, Math.sin(a) * r + g.getZ(j) * jitter);
      }
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
}
