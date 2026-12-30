import * as THREE from 'three';

// Two things made for the first Hornet that other machines wear: the frame's silver, and the choke's symbol. The Hornet's own parts are in
// hornetChassis.ts, hornetBars.ts and hornetPlastics.ts (#2334).

/** The frame's silver: bare steel tube with a clear coat, as in all three photos (metalness 0.5 so the wear layer dulls it rather than rusting it). */
export function silverMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0xb4b8bb, roughness: 0.4, metalness: 0.5 });
}

/** The choke's symbol on its knob's face: a ring with a bar across it (the usual choke picture, as geometry so it takes no texture). */
export function chokeSymbol(material: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.0022), material);
  bar.rotation.z = Math.PI / 4;
  g.add(new THREE.Mesh(new THREE.RingGeometry(0.005, 0.0072, 14), material), bar);
  return g;
}
