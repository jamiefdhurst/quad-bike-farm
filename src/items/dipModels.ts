// The things you look at to check the oil and the fuel by eye (#224): the dipstick, the rag you wipe it on, the inside of the tank seen
// down its filler neck, and the stick you dip it with. Built at real size in their own space; heldView.ts HELD places the dipstick, the
// rag and the stick in front of the camera with the place you'd hold them just out of shot, and dipView.ts shows and moves them.

import * as THREE from 'three';
import { STICK, TANK_STICK } from '../vehicle/dipCheck.ts';
import { DEFAULT_DIP_PARAMS } from '../vehicle/tankDip.ts';
import { ragMesh } from '../world/kits/workshop.ts';

const std = (color: number, roughness = 0.6, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

const add = <M extends THREE.Material>(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: M, x = 0, y = 0, z = 0): THREE.Mesh<THREE.BufferGeometry, M> => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};

/**
 * The dipstick, tip at the origin and the blade up +Y to its handle: a pressed steel blade with a rounded tip, the bottom and top marks
 * stamped through it with the hatched band between them, and a yellow plastic loop handle on a short stem. `userData.film` is the oil on
 * it, one unit high, which dipView.ts scales to the film's length; its colour is the oil's.
 */
export function buildDipstick(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'held-dipstick';
  const steel = std(0x8c8d88, 0.38, 0.85);
  const w = 0.007;
  const t = 0.0012;
  add(g, new THREE.BoxGeometry(w, STICK.length - 0.004, t), steel, 0, STICK.length / 2 + 0.002, 0);
  add(g, new THREE.CylinderGeometry(w / 2, w / 2, t, 16).rotateX(Math.PI / 2), steel, 0, 0.0035, 0); // the rounded tip
  // The marks: a notch at each, cut into both edges, and the hatching stamped between them.
  const stamp = std(0x4a4a46, 0.7, 0.6);
  for (const y of [STICK.lowMark, STICK.highMark]) {
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.0016, 0.0022, t + 0.0004), stamp, s * (w / 2 - 0.0007), y, 0);
    add(g, new THREE.BoxGeometry(w * 0.7, 0.0007, t + 0.0003), stamp, 0, y, 0);
  }
  const hatch = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const y = STICK.lowMark + 0.004 + i * 0.0042;
    for (const s of [-1, 1]) {
      const m = add(hatch, new THREE.BoxGeometry(0.0003, 0.0058, t + 0.0002), stamp, 0, y, 0);
      m.rotation.z = s * 0.7;
    }
  }
  g.add(hatch);
  // The handle: a stem off the top of the blade and a flat loop to pull it by.
  const plastic = std(0xe0b21c, 0.45);
  add(g, new THREE.CylinderGeometry(0.004, 0.005, 0.014, 12), std(0x2a2a28, 0.5), 0, STICK.length + 0.006, 0);
  add(g, new THREE.TorusGeometry(0.016, 0.0045, 8, 24), plastic, 0, STICK.length + 0.028, 0);
  // The oil film: a skin over both faces from the tip, one unit high, scaled to the film.
  const film = add(g, new THREE.BoxGeometry(w + 0.0005, 1, t + 0.0006).translate(0, 0.5, 0), std(0x9b6a1c, 0.08, 0.2, { transparent: true, opacity: 0.92 }), 0, 0, 0);
  film.name = 'oilFilm';
  film.scale.y = 0.0001;
  // A bead of oil hanging at the tip, shown with the film.
  const bead = add(g, new THREE.SphereGeometry(0.0022, 10, 8), film.material, 0, -0.0012, 0);
  bead.name = 'oilBead';
  g.userData.film = film;
  g.userData.bead = bead;
  return g;
}

/**
 * The rag, bunched up: the workshop kit's rag (#2238) cut from an old checked shirt, its middle pushed up into a mound by your fingers and
 * the rest gathered down round it into your hand in pleats, oily where it has wiped sticks before, and its frayed hem corner hanging loose
 * out over the side. Its bottom is where your hand holds it. Laid once, as it is built: the wipe only moves it.
 */
export function buildDipRag(): THREE.Mesh {
  const rag = ragMesh((u, s, out) => {
    const ds = s - 0.5;
    const a = Math.atan2(ds, u);
    const c = Math.min(1, Math.max(Math.abs(u), Math.abs(ds)) * 2); // 0 at the middle of the cloth, 1 at its edges
    // Pleats that deepen as it gathers, a fold pushed in on one side, and the cloth's own soft creases over all of it.
    const r = 0.04 * (1 + 0.2 * c * c * Math.sin(a * 7 + c * 5) - 0.16 * Math.exp(-(((a - 2.2) / 0.5) ** 2)) * c
      + 0.04 * Math.sin(u * 23 + s * 17) * Math.cos(s * 19 - u * 11));
    const down = c * Math.PI * 0.86; // from the top of the mound
    out.set(r * Math.sin(down) * Math.cos(a), r * Math.cos(down) * 0.85, r * Math.sin(down) * Math.sin(a));
  }, { across: 26, along: 26, pattern: 'check' });
  rag.name = 'held-rag';
  // The hem's corner, pulled out from under the mound and hanging over its side towards you, gathered narrower as it falls.
  const [u0, s0] = [0.62, 0.66];
  const corner = ragMesh((u, s, out) => {
    const k = (u + 0.5 - u0) / (1 - u0) - 0.5; // across it, -0.5 to 0.5
    const t = (s - s0) / (1 - s0); // 0 under the mound to 1 at its tip
    // Its root and its cut inner edge are tucked under the mound, so only the loose fold and the frayed hem show.
    const reach = t * 0.055 * (0.55 + 0.45 * (k + 0.5));
    out.set(0.008 + reach, 0.012 - t * t * 0.055 + 0.005 * Math.sin(k * 11), 0.015 + k * 0.045 * (1 - 0.3 * t) + 0.004 * Math.sin(t * 7));
  }, { across: 10, along: 10, pattern: 'check', part: [u0, 1, s0, 1] });
  rag.add(corner);
  return rag;
}

/**
 * Looking down the filler neck into the tank, the neck's axis up +Y and its lip at the origin: the tank's top round the neck, the neck's
 * threaded lip, the neck itself, the inside of the tank below it (its walls and floor seen from inside, a baffle across it) and the fuel's
 * surface, which dipView.ts sets to its depth and tilts as it slops. `userData.lit` are the materials the torch lights.
 */
export function buildTankNeck({ diesel = false, depth = DEFAULT_DIP_PARAMS.tankDepth, neck = DEFAULT_DIP_PARAMS.neckDepth } = {}): THREE.Group {
  const g = new THREE.Group();
  g.name = 'tank-neck';
  const top = std(0xffffff, 0.6, 0.15, { vertexColors: true }); // coloured per vertex below
  top.userData.glow = new THREE.Color(0x2e2f2c); // what the torch lights it as (its colour is white under the vertex colours)
  const lip = std(0x1c1c1b, 0.4, 0.5);
  const inside = std(0x4a4740, 0.5, 0.6, { side: THREE.BackSide });
  const tube = std(0x77736a, 0.4, 0.7, { side: THREE.DoubleSide });
  // The tank's top round the neck, filling the view as you bend over it to look in: moulded, falling away from the neck, ribbed where the cap's tether is moulded in, a vent pipe to one side.
  const shell = new THREE.RingGeometry(0.031, 0.8, 64, 8).rotateX(-Math.PI / 2);
  const sp = shell.attributes.position;
  const shellColours = [];
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    const z = sp.getZ(i);
    const r = Math.hypot(x, z);
    sp.setY(i, -0.25 * (r - 0.031) ** 2);
    // The plastic's grain, dust settled in further out, and a darker run of spilt fuel from the neck down one side.
    const grain = 0.92 + 0.08 * Math.sin(x * 210 + z * 37) * Math.sin(z * 190 - x * 23);
    const dust = Math.min(0.35, Math.max(0, (r - 0.08) * 0.8));
    const spill = Math.max(0, 1 - Math.abs(x + 0.01 + 0.15 * z) / 0.015) * Math.max(0, 1 - (r - 0.03) / 0.12) * (z > 0 ? 1 : 0);
    const shade = grain * (1 - spill * 0.45);
    shellColours.push(...[0.26, 0.27, 0.25].map((c, k) => (c * (1 - dust) + [0.42, 0.37, 0.3][k] * dust) * shade));
  }
  shell.setAttribute('color', new THREE.Float32BufferAttribute(shellColours, 3));
  shell.computeVertexNormals();
  add(g, shell, top);
  add(g, new THREE.TorusGeometry(0.033, 0.004, 8, 32).rotateX(Math.PI / 2), lip, 0, 0.002, 0);
  for (let i = 0; i < 3; i++) add(g, new THREE.TorusGeometry(0.0305, 0.0009, 4, 32).rotateX(Math.PI / 2), lip, 0, -0.004 - i * 0.004, 0);
  add(g, new THREE.BoxGeometry(0.012, 0.006, 0.02), lip, -0.05, -0.002, 0.01); // the cap's tether boss
  add(g, new THREE.CylinderGeometry(0.004, 0.004, 0.03, 8).rotateZ(Math.PI / 2), lip, 0.07, -0.003, -0.03);
  // The neck, open both ends, its inside bright metal so you see it go down, and the tank under it.
  const neckTube = add(g, new THREE.CylinderGeometry(0.03, 0.03, 1, 24, 1, true), tube); // a unit high, stretched to the neck's depth (fitTankNeck)
  const tank = add(g, new THREE.BoxGeometry(0.2, 1, 0.16), inside);
  const baffle = add(g, new THREE.BoxGeometry(0.004, 0.6, 0.16), inside, 0.06); // a baffle
  // The fuel: dark and shining, petrol gold, red diesel pink, with the light from the neck caught on it as a glint that slides as it slops.
  const fuel = add(g, new THREE.CircleGeometry(0.078, 40).rotateX(-Math.PI / 2), std(diesel ? 0x6e1f2a : 0x6a5422, 0.04, 0.5));
  fuel.name = 'fuel';
  const glint = add(fuel, new THREE.CircleGeometry(0.006, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff4d8, transparent: true, opacity: 0.45 }), 0.006, 0.0005, -0.004);
  glint.scale.set(1.6, 1, 0.8);
  g.userData.fuel = fuel;
  g.userData.glint = glint;
  g.userData.parts = { neckTube, tank, baffle };
  g.userData.lit = [top, lip, inside, tube, fuel.material];
  fitTankNeck(g, { depth, neck });
  return g;
}

/** Sets a tank neck's depth and the tank's under it, in place: the view is built once and the depths are tunings (#1806). */
export function fitTankNeck(g: THREE.Object3D, { depth = DEFAULT_DIP_PARAMS.tankDepth, neck = DEFAULT_DIP_PARAMS.neckDepth } = {}): void {
  const { neckTube, tank, baffle } = g.userData.parts;
  neckTube.scale.y = neck;
  neckTube.position.y = -neck / 2;
  tank.scale.y = depth;
  tank.position.y = -neck - depth / 2;
  baffle.scale.y = depth;
  baffle.position.y = -neck - depth * 0.7;
  g.userData.fuel.position.y = -neck - depth / 2;
  g.userData.floorY = -neck - depth;
}

/**
 * The stick you dip a tank with: a length of dowel, its end at the origin and up +Y. `userData.wet` is the darkened, shining wood where the
 * fuel came up to, one unit high, which dipView.ts scales to the wet line, and a drip at the end.
 */
export function buildTankStick({ diesel = false } = {}): THREE.Group {
  const g = new THREE.Group();
  g.name = 'held-tank-stick';
  const wood = std(0xc8a675, 0.85);
  add(g, new THREE.CylinderGeometry(0.0055, 0.0055, TANK_STICK.length, 12).translate(0, TANK_STICK.length / 2, 0), wood);
  add(g, new THREE.SphereGeometry(0.0055, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), wood); // its end, rounded with use
  // Notches cut every 5 cm up it, as someone once marked it to read it by.
  const cut = std(0x6e5434, 0.9);
  for (let y = 0.05; y < TANK_STICK.length - 0.05; y += 0.05) add(g, new THREE.TorusGeometry(0.0056, 0.0007, 4, 16).rotateX(Math.PI / 2), cut, 0, y, 0);
  const wetMat = std(diesel ? 0x7a3b38 : 0x8a6a42, 0.25, 0.05);
  const wet = add(g, new THREE.CylinderGeometry(0.0058, 0.0058, 1, 12, 1, true).translate(0, 0.5, 0), wetMat);
  wet.scale.y = 0.0001;
  const drip = add(g, new THREE.SphereGeometry(0.0025, 8, 6), wetMat, 0, -0.006, 0);
  g.userData.wet = wet;
  g.userData.drip = drip;
  g.userData.lit = [wood, cut, wetMat];
  return g;
}
