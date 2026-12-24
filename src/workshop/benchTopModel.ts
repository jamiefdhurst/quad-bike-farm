import * as THREE from 'three';
import { Parts } from '../world/parts.ts';
import { oilRunGeometry, tiledUVs, wetOilMaterial, workshopMaterial, WORKSHOP_TILE } from '../world/kits/workshop.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { decalMesh } from '../vehicle/detail/decals.ts';
import { trimMaterial } from '../vehicle/detail/trim.ts';

// What lies on the barn's workbench for no job (#1411): the red oil can, two jars of screws and nuts, and an oily rag. They were the barn's own
// plain shapes (world/barnBuild.ts); the tool kit lays them on the bench now (workshop/toolBoard.ts), as they need the decal and trim kits.

/** Where each stands, from the middle of the bench top (x along it, +z towards its front), for a bench `length` long: where they always were. */
export function benchTopSpots(length: number): { can: { x: number, z: number }, jars: { x: number, z: number }, rag: { x: number, z: number, ry: number } } {
  return { can: { x: -length / 2 + 0.35, z: -0.1 }, jars: { x: 0, z: -0.2 }, rag: { x: length / 2 - 1.1, z: 0.05, ry: 0.4 } };
}

/** A little seeded random, so the jars' screws heap up the same every time (nothing on the bench is dealt). */
function seeded(seed: number): () => number {
  let v = seed;
  return () => (v = (v * 16807) % 2147483647) / 2147483647;
}

const CAN = { r: 0.05, h: 0.13, shoulder: 0.032, neck: 0.016 };

/**
 * Pushes a dent into a can's side: round about `angle` (radians round from +z towards +x) and `y`, deepest at its middle and easing out over
 * `reach`, as a tin dropped on its side keeps.
 */
function dentIn(geo: THREE.BufferGeometry, angle: number, y: number, depth: number, reach: number): void {
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    let d = Math.atan2(x, z) - angle;
    d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
    const k = 1 - Math.hypot(d * r, pos.getY(i) - y) / reach;
    if (k <= 0) continue;
    const s = (r - depth * k * k * (3 - 2 * k)) / r;
    pos.setXYZ(i, x * s, pos.getY(i), z * s);
  }
  geo.computeVertexNormals();
}

/**
 * The oil can: a red tin with rolled seams top and bottom, a shoulder up to its neck, a long steel spout and the thumb lever of its pump, its
 * printed label round the front (the decal kit's), a dent knocked into its right side, and oil run from the neck down the shoulder and the
 * left side, ending in a drop. Its foot is at the origin.
 */
function buildOilCan(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'oilCan';
  const { r: R, h: H, shoulder, neck } = CAN;
  const red = workshopMaterial('paint', { colour: '#b3201a', chips: 0.5, oil: 0.6, dust: 0.2 });
  const steel = workshopMaterial('steel', { oil: 0.5 });
  const oil = wetOilMaterial();
  const p = new Parts();
  const body = tiledUVs(new THREE.CylinderGeometry(R, R, H, 36, 14, true), (2 * Math.PI * R) / WORKSHOP_TILE, H / WORKSHOP_TILE);
  body.translate(0, H / 2, 0);
  dentIn(body, 1.9, H * 0.42, 0.009, 0.034);
  p.add(red, body);
  for (const y of [0.003, H]) p.add(red, new THREE.TorusGeometry(R + 0.0005, 0.003, 6, 36).rotateX(Math.PI / 2), 0, y, 0); // the rolled seams
  p.add(red, tiledUVs(new THREE.CylinderGeometry(neck + 0.004, R, shoulder, 36, 1, true), 1, 0.2), 0, H + shoulder / 2, 0);
  p.add(steel, new THREE.CylinderGeometry(neck - 0.002, neck, 0.014, 16), 0, H + shoulder + 0.007, 0); // the screwed neck
  p.add(steel, new THREE.TorusGeometry(neck - 0.001, 0.0018, 5, 16).rotateX(Math.PI / 2), 0, H + shoulder + 0.013, 0);
  const top = H + shoulder + 0.014;
  p.rod(steel, [0, top - 0.004, 0], [0.105, top + 0.085, 0], 0.0058, 0.0024, 10); // the spout, tapering to its tip
  p.add(steel, new THREE.CylinderGeometry(0.0026, 0.0024, 0.008, 8), 0.107, top + 0.088, 0, 0, 0, -0.89);
  // The pump: a plunger at the back of the neck and the thumb lever over it.
  p.rod(steel, [-0.01, top - 0.002, 0], [-0.01, top + 0.016, 0], 0.003);
  p.rod(steel, [-0.03, top + 0.004, 0], [-0.004, top + 0.02, 0], 0.0035, 0.003, 6);
  p.add(steel, new THREE.CylinderGeometry(0.007, 0.007, 0.003, 12), -0.032, top + 0.005, 0, 0, 0, -0.55);
  // The printed label, wrapped round the front of the tin: the decal kit's print on a curved band.
  const print = decalMesh('warning', { text: 'ENGINE OIL|SAE 20W-50 multigrade|1 litre|Keep away from children' }, { width: 0.1, name: 'oilCanLabel' });
  const arc = 1.9;
  const ratio = print.geometry instanceof THREE.PlaneGeometry ? print.geometry.parameters.height / print.geometry.parameters.width : 0.5;
  print.geometry.dispose();
  print.geometry = new THREE.CylinderGeometry(R + 0.0008, R + 0.0008, Math.min(H * 0.62, R * arc * ratio), 24, 1, true, -arc / 2, arc);
  print.position.y = H * 0.5;
  g.add(print);
  // Oil run from the neck: down the shoulder, over the seam and down the left side, wandering a little, ending in a drop.
  const at = -1.3;
  const path: Array<[THREE.Vector3, THREE.Vector3]> = [];
  const coneNormal = (a: number): THREE.Vector3 => new THREE.Vector3(Math.sin(a) * shoulder, R - neck - 0.004, Math.cos(a) * shoulder).normalize();
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const r = neck + 0.004 + (R - neck - 0.004) * t + 0.0006;
    path.push([new THREE.Vector3(Math.sin(at) * r, H + shoulder * (1 - t), Math.cos(at) * r), coneNormal(at)]);
  }
  const foot = H * 0.34;
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    const a = at + 0.035 * Math.sin(t * 7);
    const r = R + (t < 0.12 ? 0.003 : 0.0004); // over the rolled seam, then on the side
    path.push([new THREE.Vector3(Math.sin(a) * r, H - (H - foot) * t, Math.cos(a) * r), new THREE.Vector3(Math.sin(a), 0, Math.cos(a))]);
  }
  const run = new Parts();
  run.add(oil, oilRunGeometry(path, 0.0065, 0.0035));
  const endA = at + 0.035 * Math.sin(7);
  run.add(oil, new THREE.SphereGeometry(0.0042, 10, 8).scale(1, 1.4, 0.5).rotateY(endA), Math.sin(endA) * (R + 0.0008), foot - 0.003, Math.cos(endA) * (R + 0.0008));
  g.add(p.build(), run.build({ castShadow: false }));
  return g;
}

/** Two screw-top jars, one of screws and one of nuts, heaped in a jumble, each with its steel lid on. Their feet are at the origin. */
function buildScrewJars(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'screwJars';
  const glass = paletteMaterial('glass');
  const steel = workshopMaterial('steel', { oil: 0.5 }); // the can's steel, so the bench top costs one material less
  const p = new Parts();
  const random = seeded(1411);
  for (let i = 0; i < 2; i++) {
    const x = i * 0.16;
    p.add(glass, new THREE.LatheGeometry([[0.0001, 0.002], [0.04, 0], [0.045, 0.007], [0.045, 0.094], [0.04, 0.104], [0.036, 0.108], [0.036, 0.113]].map(([a, b]) => new THREE.Vector2(a, b)), 24), x, 0, 0);
    p.add(steel, new THREE.CylinderGeometry(0.038, 0.038, 0.013, 24), x, 0.118, 0); // the lid
    for (const y of [0.112, 0.124]) p.add(steel, new THREE.TorusGeometry(0.038, 0.0016, 4, 24).rotateX(Math.PI / 2), x, y, 0);
    // What's in it: screws in the first, nuts in the second, heaped higher in the middle.
    for (let n = 0; n < 34; n++) {
      // Leaning every way but kept inside the glass: a screw (up to 4 cm) nearer the middle, a nut anywhere.
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * (i === 0 ? 0.02 : 0.032);
      const y = (i === 0 ? 0.024 : 0.007) + random() * (0.036 - r * 0.5);
      const tilt = (): number => (random() - 0.5) * (i === 0 ? 1.2 : Math.PI);
      const piece = i === 0
        ? new THREE.CylinderGeometry(0.0022, 0.0018, 0.026 + random() * 0.014, 6).translate(0, -0.004, 0)
        : new THREE.CylinderGeometry(0.0055, 0.0055, 0.0045, 6);
      const [rx, ry, rz] = [tilt(), random() * Math.PI, tilt()];
      p.add(steel, piece, x + Math.cos(a) * r, y, Math.sin(a) * r, rx, ry, rz);
      if (i === 0) p.add(steel, new THREE.CylinderGeometry(0.0042, 0.0042, 0.002, 8).translate(0, 0.012, 0), x + Math.cos(a) * r, y, Math.sin(a) * r, rx, ry, rz); // its head
    }
  }
  g.add(p.build());
  return g;
}

/** A rag left on the bench: dark cloth (the trim kit's), crumpled into folds and a heap at one end, its corners lifting. Lies at the origin. */
function buildRag(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(0.26, 0.2, 18, 14).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const fold = 0.007 * Math.max(0, Math.sin(x * 46 + z * 14)) ** 2 + 0.004 * Math.max(0, Math.sin(z * 60 - x * 20));
    const heap = 0.022 * Math.exp(-((x + 0.05) ** 2 + (z - 0.02) ** 2) / 0.0025);
    const edge = 0.006 * Math.max(0, Math.abs(x) / 0.13 - 0.8) * 5 * (0.5 + 0.5 * Math.sin(z * 30));
    pos.setY(i, 0.0015 + fold + heap + edge);
  }
  geo.computeVertexNormals();
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.2); // the weave a coarse tea-towel check
  const rag = new THREE.Mesh(geo, trimMaterial('cloth', '#77756a', { roughness: 1 })); // oily grey
  rag.name = 'rag';
  rag.castShadow = rag.receiveShadow = true;
  return rag;
}

/** The bench top's things together, laid where they always lay on a bench `length` long, from the middle of its top. */
export function buildBenchTop(length = 1.8): THREE.Group {
  const g = new THREE.Group();
  g.name = 'benchTop';
  const at = benchTopSpots(length);
  const can = buildOilCan();
  can.position.set(at.can.x, 0, at.can.z);
  const jars = buildScrewJars();
  jars.position.set(at.jars.x, 0, at.jars.z);
  const rag = buildRag();
  rag.position.set(at.rag.x, 0, at.rag.z);
  rag.rotation.y = at.rag.ry;
  g.add(can, jars, rag);
  return g;
}
