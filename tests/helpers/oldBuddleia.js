import * as THREE from 'three';

// The buddleia as it was built before #1567: bent canes, a few leaves and a cone at each tip, four meshes. Kept for tests/weedKitStill.test.js, whose hash of
// everything the pit draws besides its weeds was taken with these bushes in it: with them stood in for today's, the hash still holds all the rest where it was.

const TAU = Math.PI * 2;

export function oldBuddleiaMaterials() {
  return { stem: new THREE.MeshStandardMaterial(), leaf: new THREE.MeshLambertMaterial(), flower: new THREE.MeshStandardMaterial(), old: new THREE.MeshStandardMaterial() };
}

export function addOldBuddleia(parts, mats, x, y, z, h, random) {
  const stems = 8 + Math.floor(random() * 4);
  parts.add(mats.stem, new THREE.CylinderGeometry(0.09, 0.14, 0.35, 8), x, y + 0.15, z);
  for (let s = 0; s < stems; s++) {
    const yaw = (s / stems) * TAU + random() * 0.5;
    const out = (0.35 + random() * 0.45) * h;
    const up = (0.7 + random() * 0.3) * h;
    const dx = Math.cos(yaw);
    const dz = Math.sin(yaw);
    const pts = [
      [x + dx * 0.05, y + 0.2, z + dz * 0.05],
      [x + dx * out * 0.3, y + up * 0.55, z + dz * out * 0.3],
      [x + dx * out * 0.7, y + up * 0.92, z + dz * out * 0.7],
      [x + dx * out, y + up * 0.8, z + dz * out],
    ];
    for (let i = 0; i < 3; i++) parts.rod(mats.stem, pts[i], pts[i + 1], 0.024 - i * 0.005, 0.019 - i * 0.005, 5);
    for (let i = 1; i < 3; i++) {
      for (let k = 0; k < 3; k++) {
        const f = (k + 0.5) / 3;
        const p = pts[i].map((c, j) => c + (pts[i + 1][j] - c) * f);
        for (const side of [-1, 1]) {
          const a = yaw + side * (Math.PI / 2) + (random() - 0.5) * 0.6;
          const len = 0.16 + random() * 0.08;
          const leaf = new THREE.PlaneGeometry(0.05, len).translate(0, len / 2, 0).rotateX(-1.1 - random() * 0.5);
          parts.add(mats.leaf, leaf, p[0], p[1], p[2], 0, -a + Math.PI / 2, 0);
        }
      }
    }
    const tip = pts[3];
    const spike = new THREE.ConeGeometry(0.055, 0.3, 7).translate(0, -0.15, 0);
    parts.add(random() < 0.8 ? mats.flower : mats.old, spike, tip[0], tip[1], tip[2], 0.3 * dz, 0, -0.3 * dx);
  }
}
