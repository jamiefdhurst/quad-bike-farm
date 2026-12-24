// What the farmstead's yard and stackyard are dressed with (#817), from the kits' boxes and textures: the barn wall's hose reel, brush, shovel, bucket and twine on a
// nail; a stack of pallets and a pile of old tyres; the gully grate; the steel gates at the yard's ways out on their stone or timber posts; the stackyard's bales, loose
// straw and bale spike; nettles and weeds along the walls; and the gloss of standing water. Each group's parts are merged by material (a handful of draw calls) with a
// collider for whatever you could ride into. Places are `layout.farmstead.yard` (layout.js `yardKitLayout`); the painted ground is yardGround.ts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldBox, canvasTexture } from './outbuildingProps.ts';
import { stoneTexture } from './kits/stone.ts';
import { galvanisedTexture, paintedSteelTexture } from './kits/metal.ts';
import { spareBaleSpike, spikeMaterials } from './kits/baleSpike.ts';
import { timberTexture } from './kits/timber.ts';
import { tiledInstances } from './tiledInstances.ts';
import { cableGeometry, hoseGeometry } from '../vehicle/detail/cables.ts';
import { concreteTexture } from './kits/concrete.ts';
import { streamFor } from './propStreams.ts';
import { mergedGroup } from './farmsteadProps.ts';
import { gatePostPieces, addPieces } from './kits/gates.ts';
import { gratePieces } from './kits/ground.ts';
import { paletteMaterial } from './kits/palette.ts';
import { yardBaysTexture } from './kits/concrete.ts';
import { GUTTER_CUT, GUTTER_LIFT, gutterParts } from './yardGutter.ts';
import { brassMaterial, gardenHoseMaterial } from './kits/workshop.ts';
import { LAYOUT } from './layout.ts';
import { createTerrainHeight } from './terrainHeight.ts';
import { Track } from './track.ts';
import { sampleRandom, texturePanel, type Kit } from './kits/catalogue.ts';
import { gatePosts, weedSpots, yardExits, yardFurniturePlaces, stackyardPlaces, baleJitter, GEAR_AT, YARD_POST, yardTieBack } from './yardPlaces.ts';
import type { Random } from '../core/saveData.ts';
import type { BuildContext } from './buildContext.ts';
import type { DrawDistance } from './tiledInstances.ts';

/** The builders' context as the yard's pieces read it. */
type YardContext = Pick<BuildContext, 'scene' | 'layout' | 'heights' | 'fixedBox' | 'random'>;

const rgb = (r: number, g: number, b: number): string => `rgb(${r},${g},${b})`;

/** Black wrought iron, hammered and pitted, with a brown rust bloom where the paint has gone. */
export function ironTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = rgb(34, 34, 36);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(${random() > 0.6 ? '90,92,96' : '8,8,9'},${0.12 + random() * 0.3})`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
    }
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = `rgba(${110 + random() * 40},${60 + random() * 20},30,${0.25 + random() * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 1 + random() * 4, 1 + random() * 3, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Old rubber: near black, flecked grey, with a pale bloom where the sun has had it. */
export function rubberTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = rgb(30, 30, 31);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? '120,118,112' : '8,8,8'},${0.1 + random() * 0.3})`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1 + random() * 2);
    }
    ctx.fillStyle = 'rgba(150,146,138,0.12)'; // the grey bloom of old rubber, in bands round the tyre
    for (let y = 0; y < h; y += 32) ctx.fillRect(0, y + random() * 10, w, 8);
  });
}

/** Straw: pale gold stalks every way, darker where it has lain damp. */
export function strawTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = rgb(196, 168, 96);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const shade = (random() - 0.5) * 80;
      ctx.strokeStyle = `rgba(${shade > 0 ? '240,214,140' : '96,70,32'},${0.2 + Math.abs(shade) / 120})`;
      ctx.lineWidth = 1 + random();
      const x = random() * w;
      const y = random() * h;
      const a = (random() - 0.5) * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * (14 + random() * 30), y + Math.sin(a) * 14);
      ctx.stroke();
    }
  });
}

/** A nettle clump on a transparent card: serrated leaves up a stem, dark green. */
export function nettleTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let s = 0; s < 4; s++) {
      const x0 = 22 + s * 28 + random() * 8;
      ctx.strokeStyle = 'rgb(54,86,38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, h);
      ctx.lineTo(x0 + (random() - 0.5) * 14, 14 + random() * 20);
      ctx.stroke();
      for (let k = 0; k < 5; k++) {
        const y = h - 18 - k * 20 - random() * 6;
        for (const side of [-1, 1]) {
          ctx.fillStyle = `rgb(${40 + random() * 22},${88 + random() * 36},${30 + random() * 18})`;
          ctx.beginPath();
          ctx.moveTo(x0, y);
          for (let t = 0; t <= 6; t++) ctx.lineTo(x0 + side * (4 + t * 3.4), y - 6 + (t % 2 ? 3 : -3) - t * 1.2);
          for (let t = 6; t >= 0; t--) ctx.lineTo(x0 + side * (4 + t * 3.4), y + 6 + (t % 2 ? -3 : 3) - t * 1.2);
          ctx.fill();
        }
      }
    }
  });
}

/** The opacity of the water standing in the yard's low spots for ground `wet` (0..1): none on a dry day, a full sheet once it has been wet a while. */
export const standingWater = (wet: number): number => Math.max(0, Math.min(1, (wet - 0.15) / 0.5)) * 0.78;

/** Geometry bag: `add(material, geometry)` then `group()` merges each material's. */
export interface Bag {
  add(material: THREE.Material, geo: THREE.BufferGeometry): void;
  entries(): Map<THREE.Material, THREE.BufferGeometry[]>;
  group(): THREE.Group;
}

export function bag(): Bag {
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  return {
    add(material: THREE.Material, geo: THREE.BufferGeometry): void {
      let list = by.get(material);
      if (!list) by.set(material, (list = []));
      const g = geo.index ? geo.toNonIndexed() : geo;
      if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((g.getAttribute('position').count) * 2), 2));
      list.push(g);
    },
    entries: () => by,
    group(): THREE.Group {
      for (const geos of by.values()) for (const g of geos) for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
      return mergedGroup(by);
    },
  };
}

/** The height to set something with a footprint of half-sizes (hx, hz) about (x, z) on: the highest ground under it, so on a slope the low side is buried a little rather than floating. */
export function restingHeight(ground: (x: number, z: number) => number, x: number, z: number, hx: number, hz: number): number {
  let y = -Infinity;
  for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) y = Math.max(y, ground(x + dx * hx, z + dz * hz));
  return y;
}

/** `geo` turned about x, z then y, and set at (x, y, z). */
export const put = <G extends THREE.BufferGeometry>(geo: G, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): G => {
  if (rx) geo.rotateX(rx);
  if (rz) geo.rotateZ(rz);
  if (ry) geo.rotateY(ry);
  return geo.translate(x, y, z);
};

// The barn wall's gear (#1405) -----------------------------------------------------------------------------------------------------------------------------------------

/** One part of the wall gear: its material and its geometry in the gear's frame (x along the wall, z out of it, y up from the gear's ground). */
export type GearPart = [THREE.Material, THREE.BufferGeometry];

/** The materials the yard already makes from its stream for the gear: the handles' bare timber, their hand-darkened grips and dull galvanised steel. */
export interface BarnGearMats { timber: THREE.Material; worn: THREE.Material; steel: THREE.Material }

/** The hose reel: its axle 1.15 m up and 0.25 m out, so the hose you pull leaves the back of its coil 0.1 m out, where items/hose.ts takes it. */
const REEL = { y: 1.15, z: 0.25, half: 0.17, core: 0.1, flange: 0.2, hose: 0.0115, pitch: 0.024, turns: [13, 10], perTurn: 16 };
/** The bucket's pressed pail as [radius, height]: its foot, the tapered side, the rim rolled outwards, then down the inside to its floor. */
const side = (a: readonly [number, number], b: readonly [number, number], n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
/** The pail's outside as [radius, height] (its foot, the tapered side in steps so it can dent, the rim rolled outwards) and its inside, down to its floor. */
const PAIL_OUT: readonly (readonly [number, number])[] = [[0, 0], [0.112, 0], ...side([0.116, 0.005], [0.15, 0.288], 12), [0.156, 0.294], [0.155, 0.3], [0.149, 0.302]];
const PAIL_IN: readonly (readonly [number, number])[] = [[0.149, 0.302], ...side([0.145, 0.296], [0.111, 0.016], 12), [0, 0.016]];
const NAIL = { x: 1.4, y: 1.55, r: 0.003 };
const TWINE = 0.0018; // a strand of baler twine's radius

/**
 * The gear on the barn's east end wall by piece, each a list of parts in the gear's frame: a green steel hose reel on a backplate with its hose
 * wound on in turns and its tail on the ground to the nozzle, a dented galvanised bucket beside it with water in the bottom, a yard broom and a
 * square shovel leant on the wall, and a hank of blue baler twine on a nail. `floor(x, z)` is the ground's height there, so what stands on it
 * stands on it where it is. The pieces are named for tests/barnGear.test.js, which checks each meets the ground, the wall or what it hangs on.
 */
export function barnGearPieces({ timber, worn, steel }: BarnGearMats, floor: (x: number, z: number) => number): Map<string, GearPart[]> {
  const pieces = new Map<string, GearPart[]>();
  const add = (name: string, material: THREE.Material, geo: THREE.BufferGeometry): void => {
    const list = pieces.get(name) ?? [];
    list.push([material, geo]);
    pieces.set(name, list);
  };
  const green = new THREE.MeshStandardMaterial({ map: paintedSteelTexture(streamFor('barnGearPaint'), '#2f6a39', 0.12, { grime: 0.35, chalk: 0.15 }), roughness: 0.55, metalness: 0.3 });
  const grip = paletteMaterial('plastic', { colour: 0x1d1d1d });
  const hose = gardenHoseMaterial(); // the same hose you pull off it (items/hose.ts)
  const random = streamFor('barnGear');
  const cyl = (r: number, len: number, sides = 12, r2 = r): THREE.CylinderGeometry => new THREE.CylinderGeometry(r, r2, len, sides);

  // The hose reel: a backplate with its edges folded out on four coach screws, two arms out to the axle, a deep drum between pressed flanges with
  // the hose wound on it in two layers, a crank on the side, and the hose's tail falling from the front of the coil to the ground and the nozzle.
  const rx = GEAR_AT.reel[0];
  const { y: ry, z: rz } = REEL;
  add('backplate', green, put(worldBox(0.46, 0.3, 0.012), rx, ry, 0.004));
  for (const s of [-1, 1]) add('backplate', green, put(worldBox(0.44, 0.012, 0.026), rx, ry + s * 0.143, 0.023));
  for (const dx of [-0.2, 0.2]) for (const dy of [-0.11, 0.11]) add('backplate', steel, put(cyl(0.009, 0.008, 8), rx + dx, ry + dy, 0.012, 0, Math.PI / 2));
  for (const s of [-1, 1]) {
    add('bracket', green, put(worldBox(0.008, 0.07, 0.272), rx + s * 0.195, ry, 0.142));
    add('bracket', green, put(worldBox(0.006, 0.03, 0.12), rx + s * 0.189, ry - 0.07, 0.056, 0, -0.625)); // a gusset welded inside each arm
    add('bracket', green, put(cyl(0.035, 0.02, 16), rx + s * 0.195, ry, rz, 0, 0, Math.PI / 2));
  }
  add('axle', steel, put(cyl(0.012, 0.43, 10), rx, ry, rz, 0, 0, Math.PI / 2));
  add('drum', green, put(new THREE.CylinderGeometry(REEL.core, REEL.core, 2 * REEL.half, 24, 1, true), rx, ry, rz, 0, 0, Math.PI / 2));
  for (const s of [-1, 1]) {
    const fx = rx + s * (REEL.half + 0.004);
    add('drum', green, put(cyl(REEL.flange, 0.006, 32), fx, ry, rz, 0, 0, Math.PI / 2));
    add('drum', green, put(new THREE.TorusGeometry(REEL.flange, 0.008, 6, 32), fx, ry, rz, Math.PI / 2));
    add('drum', green, put(cyl(0.04, 0.012, 16, 0.045), fx + s * 0.007, ry, rz, 0, 0, Math.PI / 2));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      add('drum', green, put(worldBox(0.004, 0.012, 0.09), fx + s * 0.005, ry + 0.12 * Math.sin(a), rz + 0.12 * Math.cos(a), 0, -a)); // pressed ribs
    }
  }
  const ra = REEL.core + REEL.hose - 0.001;
  const rb = ra + 2 * REEL.hose - 0.001;
  const [n1, n2] = REEL.turns.map((t) => t * REEL.perTurn);
  const coil: number[][] = [];
  for (let i = -4; i < 0; i++) { // its inner end, down through the drum into the hub, where it is clipped
    const t = (2 * Math.PI * i) / REEL.perTurn + Math.PI / 2;
    const r = ra + (i / 4) * 0.05;
    coil.push([rx - 0.156, ry + r * Math.cos(t), rz + r * Math.sin(t)]);
  }
  for (let i = 0; i <= n1 + n2; i++) {
    const t = (2 * Math.PI * i) / REEL.perTurn + Math.PI / 2; // from the front, so it ends at the front heading down
    const j = i - n1;
    const x = j <= 0 ? -0.156 + (0.312 * i) / n1 : 0.156 - (REEL.pitch / 2) * Math.min(1, j / (REEL.perTurn / 2)) - (REEL.pitch * j) / REEL.perTurn; // the second layer into the first's grooves
    const r = j <= 0 ? ra : ra + (rb - ra) * Math.min(1, j / (REEL.perTurn / 2));
    coil.push([rx + x, ry + r * Math.cos(t), rz + r * Math.sin(t)]);
  }
  const [ex, ey, ez] = coil[coil.length - 1];
  const nx = rx + GEAR_AT.nozzle[0];
  const nz = GEAR_AT.reel[1] + GEAR_AT.nozzle[1];
  const lie = (x: number, z: number): number[] => [x, floor(x, z) + REEL.hose - 0.001, z];
  const tail = [[ex, ey, ez], [ex - 0.004, ey - 0.25, ez + 0.006], [ex - 0.02, 0.5, ez + 0.03], [ex - 0.06, floor(ex - 0.06, 0.56) + 0.12, 0.56], lie(rx - 0.17, 0.72),
    lie(rx - 0.24, 0.98), lie(nx + 0.13, nz - 0.03), lie(nx + 0.07, nz)];
  // One hose from its first turn to the nozzle, so it runs off the coil without a seam; the kit's ribs and stripe repeat over 2 m of the texture's u.
  const path = [...coil, ...new THREE.CatmullRomCurve3(tail.map(([x, y, z]) => new THREE.Vector3(x, y, z))).getPoints(48).slice(1).map((p) => [p.x, p.y, p.z])];
  const wound = hoseGeometry(path, REEL.hose, { sag: 0, steps: 1, radial: 8, clamps: false }).hose;
  // The sweep has no uv: u is the length along it (the kit's ribs every 2.3 cm), 8 vertices round each point of the path (quadGeometry.ts sweepGeometry) with no seam vertex, so v runs
  // round and back (0 to 1 to 0) and no face wraps the whole texture; its caps' are 0.
  const uvs: number[] = [];
  for (let i = 0, along = 0; i < path.length; i++) {
    if (i) along += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]);
    for (let j = 0; j < 8; j++) uvs.push(along / 30, 1 - Math.abs(j / 4 - 1)); // the kit's texture is 1,280 ribs to a u: one every 2.3 cm, coarse enough not to shimmer
  }
  while (uvs.length < wound.getAttribute('position').count * 2) uvs.push(0, 0);
  wound.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const lp = wound.getAttribute('position');
  for (let v = 0; v < lp.count; v++) lp.setY(v, Math.max(lp.getY(v), floor(lp.getX(v), lp.getZ(v)) - 0.002)); // flat under its weight where it lies, never into the ground
  wound.computeVertexNormals();
  add('hose', hose, wound);
  const brass = brassMaterial();
  const ny = floor(nx, nz) + 0.025;
  add('nozzle', brass, put(cyl(0.02, 0.1, 12, 0.023), nx + 0.02, ny, nz, 0, 0, Math.PI / 2));
  add('nozzle', brass, put(cyl(0.026, 0.026, 12), nx - 0.045, ny, nz, 0, 0, Math.PI / 2));
  add('crank', green, put(cyl(0.022, 0.024, 12), rx + 0.21, ry, rz, 0, 0, Math.PI / 2));
  const dir = [-0.6, 0.8]; // the crank's arm, down and out from the axle
  add('crank', green, put(worldBox(0.01, 0.13, 0.026), rx + 0.226, ry + dir[0] * 0.065, rz + dir[1] * 0.065, 0, Math.atan2(dir[1], dir[0])));
  add('crank', grip, put(cyl(0.014, 0.067, 10), rx + 0.2625, ry + dir[0] * 0.13, rz + dir[1] * 0.13, 0, 0, Math.PI / 2));

  // The bucket: a galvanised pail with a rolled rim and two pressed bands, dented on its front, its bail flopped back onto the rim, a little
  // water in the bottom, standing on the ground beside the hose where it falls from the reel, clear of the weed at the wall's foot in front of the drum.
  const [bx, bz] = GEAR_AT.bucket;
  const by = floor(bx, bz) - 0.002;
  // Two dents: a flat-bottomed knock in its side, round to the left where it breaks its outline, and a ding in its rim. Its inside is duller and darker, stained by what it has held.
  const turn = (a: number, at: number): number => Math.atan2(Math.sin(a - at), Math.cos(a - at)) ** 2;
  const dent = (x: number, y: number, z: number): number => {
    const a = Math.atan2(z, x);
    return 1 - 0.2 * Math.exp(-((turn(a, 2.9) / 0.06 + ((y - 0.15) ** 2) / 0.0035) ** 2)) - 0.07 * Math.exp(-(turn(a, 2.3) / 0.03 + ((y - 0.3) ** 2) / 0.0015));
  };
  const inside = new THREE.MeshStandardMaterial({ map: galvanisedTexture(streamFor('barnGearPail'), 'dull'), color: 0x8c8b80, roughness: 0.75, metalness: 0.35 });
  for (const [profile, material] of [[PAIL_OUT, steel], [PAIL_IN, inside]] as const) {
    const pail = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 40);
    const at = pail.getAttribute('position');
    const tex = pail.getAttribute('uv');
    for (let v = 0; v < at.count; v++) {
      const [x, y, z] = [at.getX(v), at.getY(v), at.getZ(v)];
      tex.setX(v, tex.getX(v) * 3); // the zinc's grain three times round
      if (Math.hypot(x, z) < 0.05) continue;
      const kk = dent(x, y, z);
      at.setXYZ(v, x * kk, y, z * kk);
    }
    pail.computeVertexNormals();
    add('bucket', material, put(pail, bx, by, bz));
  }
  const outside = (y: number): number => 0.116 + ((0.15 - 0.116) * (y - 0.005)) / 0.283;
  for (const y of [0.06, 0.245]) {
    const band = new THREE.TorusGeometry(outside(y) + 0.001, 0.0035, 5, 40).rotateX(Math.PI / 2).translate(0, y, 0);
    const p = band.getAttribute('position');
    for (let v = 0; v < p.count; v++) p.setXYZ(v, p.getX(v) * dent(p.getX(v), p.getY(v), p.getZ(v)), p.getY(v), p.getZ(v) * dent(p.getX(v), p.getY(v), p.getZ(v))); // dented with the side
    band.computeVertexNormals();
    add('bucket', steel, band.translate(bx, by, bz));
  }
  for (const s of [-1, 1]) add('bucket', steel, put(worldBox(0.008, 0.035, 0.022), bx + s * 0.15, by + 0.27, bz));
  add('bucket', steel, put(new THREE.TorusGeometry(0.156, 0.0035, 5, 20, Math.PI), bx, by + 0.27, bz, 0, -1.345));
  const water = new THREE.MeshStandardMaterial({ map: canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#22231b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = 'rgba(170,182,188,0.22)'; // the sky in it, in streaks
      ctx.fillRect(random() * w, random() * h, 10 + random() * 30, 1 + random() * 2);
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(96,86,60,0.3)'; // silt
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1 + random() * 3);
    }
  }), roughness: 0.02, metalness: 0.3 });
  add('water', water, put(new THREE.CircleGeometry(0.118, 24), bx, by + 0.06, bz, 0, -Math.PI / 2));

  // A tool leant on the wall: its parts built upright in their own frame, tipped back about x by `tip`, along to `x`, out until the nearest
  // point of its handle touches the wall, and down until the lowest point of it is on the ground.
  const lean = (parts: [string, THREE.Material, THREE.BufferGeometry][], x: number, tip: number, handle: string): void => {
    for (const [, , geo] of parts) geo.rotateX(tip).translate(x, 0, 0);
    const box = new THREE.Box3();
    for (const [name, , geo] of parts) {
      geo.computeBoundingBox();
      if (name === handle && geo.boundingBox) box.union(geo.boundingBox);
    }
    let low = Infinity;
    for (const [, , geo] of parts) {
      geo.translate(0, 0, 0.0005 - box.min.z);
      const p = geo.getAttribute('position');
      for (let v = 0; v < p.count; v++) low = Math.min(low, p.getY(v) - floor(p.getX(v), p.getZ(v)));
    }
    for (const [name, material, geo] of parts) add(name, material, geo.translate(0, -0.003 - low, 0));
  };
  const along = (geo: THREE.BufferGeometry, from: number[], to: number[]): THREE.BufferGeometry => {
    const d = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    return geo.translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
  };
  // The yard broom: two rows of stiff tufts in a timber stock, the handle in a galvanised socket on the stock's top at the angle you push it,
  // dark from hands at its top; it rests on the front of its bristles.
  {
    const bristle = [paletteMaterial('plastic', { colour: 0x4b3b27 }), paletteMaterial('plastic', { colour: 0x3a2d1f })];
    const parts: [string, THREE.Material, THREE.BufferGeometry][] = [];
    for (const [row, z] of [-0.017, 0.017].entries()) {
      for (let i = 0; i < 16; i++) parts.push(['broomHead', bristle[(i + row) % 2], put(cyl(0.011, 0.105, 6, 0.0135), -0.225 + i * 0.03, 0.0525, z)]);
    }
    parts.push(['broomHead', timber, put(worldBox(0.5, 0.05, 0.072), 0, 0.125, 0)]);
    parts.push(['broomHead', steel, put(worldBox(0.1, 0.006, 0.05), 0, 0.152, 0)]);
    const alpha = 0.5;
    const d = [0, Math.cos(alpha), -Math.sin(alpha)];
    const p = (t: number): number[] => [0, 0.15 + d[1] * t, d[2] * t];
    parts.push(['broomHead', steel, along(cyl(0.02, 0.07, 12), p(-0.01), p(0.06))]);
    parts.push(['broomHandle', timber, along(cyl(0.0145, 1.05, 8), p(-0.03), p(1.02))]);
    parts.push(['broomHandle', worn, along(cyl(0.0145, 0.37, 8), p(1.02), p(1.39))]);
    lean(parts, GEAR_AT.brush, alpha - 0.21, 'broomHandle');
  }
  // The square shovel: a pressed blade with its sides turned up, on a socket and frog cranked forward from the shaft, a timber shaft and a D
  // handle worn dark; it rests on the edge of its blade.
  {
    const parts: [string, THREE.Material, THREE.BufferGeometry][] = [];
    const blade = [put(worldBox(0.24, 0.28, 0.003), 0, -0.14, 0), put(worldBox(0.003, 0.26, 0.032), -0.1175, -0.15, 0.0175),
      put(worldBox(0.003, 0.26, 0.032), 0.1175, -0.15, 0.0175), put(worldBox(0.06, 0.12, 0.006), 0, -0.05, -0.0045)];
    for (const geo of blade) parts.push(['shovelBlade', steel, geo.rotateX(-0.3)]);
    parts.push(['shovelBlade', steel, put(cyl(0.021, 0.2, 12, 0.027), 0, 0.09, -0.004)]);
    parts.push(['shovelShaft', timber, put(cyl(0.017, 0.7, 8), 0, 0.52, -0.004)]);
    parts.push(['shovelShaft', worn, put(cyl(0.017, 0.16, 8), 0, 0.95, -0.004)]);
    for (const s of [-1, 1]) parts.push(['shovelShaft', worn, along(cyl(0.011, 0.17, 8), [0, 1.0, -0.004], [s * 0.057, 1.16, -0.004])]);
    parts.push(['shovelShaft', worn, put(cyl(0.016, 0.13, 10), 0, 1.16, -0.004, 0, 0, Math.PI / 2)]);
    lean(parts, GEAR_AT.shovel, -0.2, 'shovelShaft');
  }

  // A hank of blue baler twine on a nail: a dozen loops over it, gathered under it by a few turns of twine round them, their folds hanging
  // at different lengths against the wall, and three loose ends hanging longer.
  add('nail', steel, put(cyl(NAIL.r, 0.085, 6), NAIL.x, NAIL.y, 0.0175, 0, Math.PI / 2));
  add('nail', steel, put(cyl(0.007, 0.002, 10), NAIL.x, NAIL.y, 0.061, 0, Math.PI / 2));
  const blue = [paletteMaterial('plastic', { colour: 0x2b5fb8 }), paletteMaterial('plastic', { colour: 0x1f4c9c })];
  const top = NAIL.y + NAIL.r + TWINE - 0.0004;
  const side = NAIL.r + TWINE - 0.0002;
  const strand = (pts: number[][], i: number): void => add('twine', blue[i % 2], cableGeometry(pts, TWINE, { sag: 0, steps: 3, radial: 4 }));
  for (let i = 0; i < 22; i++) {
    const z = 0.009 + (0.04 * (i + 0.5)) / 22;
    const gather = 0.024 + (z - 0.026) * 0.4;
    const low = gather + (random() - 0.5) * 0.012;
    const off = (random() - 0.5) * 0.016; // where its fold hangs across the hank
    const w = 0.003 + random() * 0.004; // half its fold's width
    const yb = 1.08 + random() * 0.12;
    const x0 = NAIL.x + off;
    const mid = (low + gather) / 2;
    strand([[x0, yb, low], [x0 + w * 0.8, yb + 0.004, low], [x0 + w, yb + 0.02, low], [NAIL.x + off * 0.6 + w, 1.3, mid], [NAIL.x + 0.006 + random() * 0.004, 1.47, gather],
      [NAIL.x + side, NAIL.y, z], [NAIL.x + side * 0.7, NAIL.y + side * 0.7, z], [NAIL.x, top, z], [NAIL.x - side * 0.7, NAIL.y + side * 0.7, z], [NAIL.x - side, NAIL.y, z],
      [NAIL.x - 0.006 - random() * 0.004, 1.47, gather], [NAIL.x + off * 0.6 - w, 1.3, mid], [x0 - w, yb + 0.02, low], [x0 - w * 0.8, yb + 0.004, low], [x0, yb, low]], i);
  }
  const wrap: number[][] = [];
  for (let i = 0; i <= 64; i++) {
    const t = (i / 16) * Math.PI * 2;
    wrap.push([NAIL.x + 0.018 * Math.cos(t), 1.487 - 0.02 * (i / 64), 0.027 + 0.017 * Math.sin(t)]);
  }
  const [wx, wy, wz] = wrap[wrap.length - 1];
  strand([...wrap, [wx + 0.004, wy - 0.06, wz], [wx + 0.006, 1.2, wz - 0.004], [wx + 0.002, 1.0, wz - 0.006], [wx - 0.012, 0.975, wz - 0.004], [wx - 0.016, 0.99, wz]], 0);
  for (const [dx, end] of [[-0.01, 0.94], [0.006, 1.02]]) {
    strand([[NAIL.x + dx, 1.5, 0.03], [NAIL.x + dx * 1.5, 1.44, 0.028], [NAIL.x + dx * 2.2, 1.2, 0.022], [NAIL.x + dx * 2.6, end + 0.03, 0.02], [NAIL.x + dx * 2.6 + 0.01, end, 0.022]], 1);
  }
  return pieces;
}

/** The barn wall's gear alone, on flat ground, for the look bench (src/debug/benchPieces.ts): merged by material as the yard merges it. */
export function buildBarnGear(): THREE.Group {
  const random = streamFor('barnGearBench');
  const steel = new THREE.MeshStandardMaterial({ map: galvanisedTexture(random, 'dull'), roughness: 0.5, metalness: 0.5 });
  const timber = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [118, 98, 72]), roughness: 0.95 });
  const worn = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [96, 82, 62]), roughness: 0.97 });
  const b = bag();
  for (const parts of barnGearPieces({ timber, worn, steel }, () => 0).values()) for (const [material, geo] of parts) b.add(material, geo);
  const group = b.group();
  group.name = 'barnGear';
  return group;
}

/** A black halogen floodlight, built facing local +z with its mounting plate at the origin: bracket, finned housing, hood, glass, a PIR sensor under it. */
export function floodlight(b: Bag, mats: LampMaterials, lens: THREE.Material): { head: THREE.Group, sensor: THREE.Mesh, plate: Bag } {
  const { black, grey } = mats;
  b.add(grey, put(worldBox(0.14, 0.2, 0.025, 1), 0, 0, 0.0125)); // the mounting plate, bolted to the wall or arm
  b.add(black, put(worldBox(0.05, 0.05, 0.22, 1), 0, 0.02, 0.13)); // the arm it hangs from
  const head = new THREE.Group();
  const h = bag();
  h.add(black, put(worldBox(0.34, 0.25, 0.12, 1), 0, 0, 0));
  for (let i = -3; i <= 3; i++) h.add(black, put(worldBox(0.012, 0.22, 0.05, 1), i * 0.045, 0, -0.085)); // the cooling fins on the back
  h.add(black, put(worldBox(0.38, 0.015, 0.1, 1), 0, 0.135, 0.07)); // the hood over the glass
  for (const s of [-1, 1]) h.add(black, put(worldBox(0.015, 0.25, 0.09, 1), s * 0.18, 0, 0.055)); // and its cheeks
  h.add(grey, put(worldBox(0.31, 0.015, 0.14, 1), 0, -0.1325, 0.0)); // a steel lip along the bottom edge
  for (const [x, y] of [[-0.15, 0.1], [0.15, 0.1], [-0.15, -0.1], [0.15, -0.1]]) h.add(grey, put(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 6), x, y, 0.062, 0, Math.PI / 2)); // screws
  const body = h.group();
  body.name = 'floodlightBody';
  head.add(body);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.2), lens);
  glass.name = 'lens';
  glass.position.set(0, 0, 0.0615);
  glass.userData.keepFar = true;
  head.add(glass);
  head.position.set(0, 0.02, 0.26);
  head.rotation.x = TILT; // tipped down: +z forward, rotating about x by +tilt turns the face towards -y
  const sensor = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.pir);
  sensor.rotation.x = Math.PI;
  sensor.position.set(0, -0.19, 0.28);
  return { head, sensor, plate: b };
}

// The yard's floodlight pole (#1405), for yardLights.ts --------------------------------------------------------------------------------------------------------------

/** The floodlights' materials. */
export type LampMaterials = Record<'black' | 'grey' | 'pir' | 'lens', THREE.MeshStandardMaterial>;
export const POLE = { h: 6.2, r: 0.115, sunk: 0.4 }; // its height from its foot, sunk 0.4 m, and its radius there; it tapers to 0.85 of that at the top
export const TILT = 0.7; // radians a floodlight's face is tipped down

/** The pole's creosoted timber and its collar's precast concrete, drawn from `random` after the lamps' materials, as the yard always drew them. */
export function poleMaterials(random: () => number): { timber: THREE.MeshStandardMaterial, concrete: THREE.MeshStandardMaterial } {
  return {
    timber: new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [66, 52, 38]), roughness: 0.95 }),
    concrete: new THREE.MeshStandardMaterial({ map: concreteTexture(random, 'precast'), roughness: 0.95 }),
  };
}

/** The floodlights' materials, drawn from `random` in the order the yard always drew them. */
export function lampMaterials(random: () => number): LampMaterials {
  return {
    black: new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.5, metalness: 0.55 }),
    grey: new THREE.MeshStandardMaterial({ map: galvanisedTexture(random, 'dull'), roughness: 0.5, metalness: 0.5 }),
    pir: new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.35, transparent: true, opacity: 0.9 }),
    lens: new THREE.MeshStandardMaterial({ color: 0xcfd6d8, roughness: 0.08, metalness: 0.1, emissive: 0xfff0c8, emissiveIntensity: 0 }),
  };
}

/** One part of the pole: a piece's name (for tests/barnGear.test.js), its material and its geometry in the pole's frame (its axis at x = z = 0, the ground at 0). */
export interface PolePart { name: string; material: THREE.Material; geo: THREE.BufferGeometry }

/** The pole's radius `y` metres above the ground. */
const poleRadius = (y: number): number => POLE.r * (1 - (0.15 * (y + POLE.sunk)) / POLE.h);
const LAMP = { y: 5.62, clampY: [5.49, 5.75] }; // the lamp's plate's height up the pole, and the two bands' that hold its bracket

/**
 * The timber pole and its floodlight (#1405), in the pole's frame: a creosoted pole in a concrete collar, a galvanised flat bracket held to it
 * just under its top by two clamp bands bolted at the sides, a short knuckle arm off the bracket with the PIR under it, and on it the yard's own
 * galvanised floodlight, its glass with prisms, tipped down at the yard to the south (+z), nothing standing out past it but the lamp's own head. The conduit
 * runs up the pole from the junction box and the lamp's cable comes out of it to the lamp's back. Returns its parts and where the lamp's
 * glass is and faces, for the light.
 */
export function lampPoleParts(mats: LampMaterials, timber: THREE.Material, concrete: THREE.Material): { parts: PolePart[], glass: THREE.Vector3, facing: THREE.Vector3, lens: THREE.MeshStandardMaterial } {
  const parts: PolePart[] = [];
  const add = (name: string, material: THREE.Material, geo: THREE.BufferGeometry): void => { parts.push({ name, material, geo }); };
  const top = POLE.h - POLE.sunk;
  add('pole', timber, put(new THREE.CylinderGeometry(poleRadius(top), POLE.r, POLE.h, 12), 0, POLE.h / 2 - POLE.sunk, 0));
  add('pole', timber, put(new THREE.CylinderGeometry(poleRadius(top) * 0.82, poleRadius(top), 0.05, 12), 0, top + 0.025, 0)); // the cut top, bevelled
  add('collar', concrete, put(new THREE.CylinderGeometry(0.26, 0.32, 0.3, 12), 0, 0.1, 0));
  add('junction', mats.black, put(worldBox(0.2, 0.26, 0.1, 1), -0.18, 1.6, 0.04)); // the junction box low on the pole
  // The bracket: a flat bar down the pole's face, held by the two bands.
  const face = (y: number): number => poleRadius(y) - 0.001;
  add('bracket', mats.grey, put(worldBox(0.05, 0.32, 0.006), 0, LAMP.y, face(LAMP.y) + 0.003));
  for (const y of LAMP.clampY) {
    const r = poleRadius(y);
    add('band', mats.grey, new THREE.LatheGeometry([[r - 0.002, -0.02], [r + 0.011, -0.02], [r + 0.011, 0.02], [r - 0.002, 0.02], [r - 0.002, -0.02]].map(([a, b]) => new THREE.Vector2(a, b)), 20).translate(0, y, 0));
    for (const s of [-1, 1]) {
      add('band', mats.grey, put(worldBox(0.026, 0.03, 0.018), s * (r + 0.02), y, 0));
      add('band', mats.grey, put(new THREE.CylinderGeometry(0.005, 0.005, 0.034, 6), s * (r + 0.024), y, 0, 0, Math.PI / 2)); // its bolt
    }
  }
  // The lamp: the yard's floodlight in galvanised steel, its mounting plate bolted to the bracket's face, its own short arm out to the head
  // tipped down at the yard, the PIR under it.
  const lamp = new THREE.Group();
  const plate = bag();
  const fl = floodlight(plate, { ...mats, black: mats.grey }, mats.lens);
  fl.sensor.name = 'pir';
  const lens = Object.assign(mats.lens.clone(), { map: canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#d8dee0';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) { // the glass's prisms, and the reflector's shine through them
      ctx.fillStyle = 'rgba(70,80,86,0.35)';
      ctx.fillRect(x, 0, 1, h);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(x + 2, 0, 1, h);
    }
    ctx.fillStyle = 'rgba(40,46,50,0.25)';
    ctx.fillRect(0, h * 0.42, w, h * 0.16); // the lamp tube's shadow across it
  }) }); // the pole's glass, lit with the gable's by yardLights.ts
  fl.sensor.position.set(0, -0.003, 0.06); // hung under the lamp's arm, clear of its head
  lamp.add(plate.group(), fl.head, fl.sensor);
  lamp.position.set(0, LAMP.y, face(LAMP.y) + 0.004);
  lamp.updateMatrixWorld(true);
  let glass = new THREE.Vector3();
  lamp.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.name === 'lens') glass = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    add(o.name === 'pir' ? 'pir' : 'lamp', o.name === 'lens' ? lens : o.material instanceof THREE.Material ? o.material : mats.grey, o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  const facing = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(1, 0, 0), TILT);
  // The conduit up the pole's south-west face from the junction box to under the lower band, and the lamp's cable out of it to the plate.
  const hug = (y: number, k = 0.012): number[] => [-(poleRadius(y) + k) * 0.8, y, (poleRadius(y) + k) * 0.6];
  const conduit = [1.65, 2.5, 3.5, 4.5, 5.42].map((y) => hug(y));
  add('conduit', mats.black, cableGeometry(conduit, 0.014, { sag: 0, steps: 2, radial: 8 }));
  for (const y of [2.2, 3.2, 4.2, 5.2]) {
    const [x, , z] = hug(y);
    add('conduit', mats.grey, put(new THREE.TorusGeometry(0.016, 0.004, 4, 10), x, y, z, 0, Math.PI / 2)); // its saddles
  }
  const end = conduit[conduit.length - 1];
  const into = [-0.05, LAMP.y - 0.08, face(LAMP.y) + 0.016]; // the gland at the plate's lower corner
  add('cable', mats.black, cableGeometry([[end[0], end[1] - 0.02, end[2]], [end[0] * 0.8, end[1] + 0.04, end[2] + 0.02], [into[0] - 0.01, into[1] - 0.03, into[2] + 0.005], into],
    0.006, { sag: 0, steps: 4, radial: 6 }));
  return { parts, glass, facing, lens };
}

/** The pole and its floodlight alone, for the look bench (src/debug/benchPieces.ts). */
export function buildLampPole(): THREE.Group {
  const random = streamFor('lampPoleBench');
  const mats = lampMaterials(random);
  const { timber, concrete } = poleMaterials(random);
  const b = bag();
  const group = new THREE.Group();
  const { parts, lens } = lampPoleParts(mats, timber, concrete);
  for (const p of parts) {
    if (p.material === lens) group.add(Object.assign(new THREE.Mesh(p.geo, lens), { name: 'lens' }));
    else b.add(p.material, p.geo);
  }
  group.add(b.group());
  group.name = 'lampPole';
  return group;
}

// The steel gates at the yard's ways out -------------------------------------------------------------------------------------------------------------------------------

const POST = YARD_POST;

/**
 * The posts of a steel field gate at each way out of the yard that is a gateway (`layout.farmstead.yard.gates`): stone at the Home Ground rail, timber at
 * a hedge, from the gates kit (kits/gates.ts), with the pins the leaves hang on. The leaves are working gates (#1419, props.ts `buildYardLeaves`). Posts are
 * solid. Where each stands is `yardExits` (yardPlaces.ts), which the placement list reads (#1227).
 */
export function buildYardGates({ scene, layout, heights, fixedBox, random }: YardContext): THREE.Group | null {
  const gates = layout.farmstead?.yard?.gates;
  if (!gates?.length) return null;
  const steel = new THREE.MeshStandardMaterial({ map: galvanisedTexture(random, 'dull'), roughness: 0.5, metalness: 0.55 });
  const stone = new THREE.MeshStandardMaterial({ map: stoneTexture(random, 'rubble', { damp: false }), roughness: 0.95 });
  const timber = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [92, 72, 50]), roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.6, metalness: 0.5 });
  const b = bag();
  for (const { x, z, side, gate } of yardExits(gates)) {
    const alongZ = gate.along === 'z';
    const y = restingHeight((px, pz) => heights.heightAt(px, pz), x, z, POST.cap / 2, POST.cap / 2);
    // The rail's end is stone, the hedge's timber.
    addPieces(b, { post: alongZ ? stone : timber, footing: timber }, gatePostPieces(alongZ ? 'stone' : 'timber', POST), x, y, z);
    // The pins the leaf's strap hinges drop over (#1419: the leaves are working gates now, props.ts `buildYardLeaves`), on the face towards the gateway.
    const { out } = yardTieBack(gate); // at the face's yard-side edge where the leaves fold back past it
    const fx = alongZ ? x + out : x - side * (POST.w / 2 + 0.015);
    const fz = alongZ ? z - side * (POST.w / 2 + 0.015) : z + Math.sign(gate.inward) * out;
    for (const hy of [0.26, 1.1]) b.add(steel, put(worldBox(0.05, 0.05, 0.05, 1), fx, y + hy + 0.035, fz));
    for (const hy of [0.26, 1.1]) b.add(dark, put(worldBox(alongZ ? 0.1 : 0.03, 0.03, alongZ ? 0.03 : 0.1, 1), alongZ ? fx - out / 3 : x - side * (POST.w / 2 + 0.006), y + hy - 0.07, alongZ ? z - side * (POST.w / 2 + 0.006) : fz));
    fixedBox(x, y + POST.h / 2, z, POST.w / 2, POST.h / 2, POST.w / 2, 0);
  }
  const group = b.group();
  group.name = 'yardGates';
  scene.add(group);
  return group;
}

// The yard's furniture ------------------------------------------------------------------------------------------------------------------------------------------------

/** The barn's east wall's gear and the heaps at its ends, the gully grate, nettles and the standing water. Returns the group (`userData.setWet(wet)` sets the water). */
export function buildYardFurniture({ scene, layout, heights, fixedBox, random, drawDistance }: YardContext & { drawDistance?: DrawDistance | null }): THREE.Group | null {
  const k = layout.farmstead?.yard;
  if (!k) return null;
  const P = yardFurniturePlaces(k, layout.farmstead.keptClear); // where the heaps, the gully and the weeds stand, which the placement list reads (yardPlaces.ts, #1227)
  const steel = new THREE.MeshStandardMaterial({ map: galvanisedTexture(random, 'dull'), roughness: 0.5, metalness: 0.5 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2c2d2f, roughness: 0.6, metalness: 0.6 });
  const timber = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [118, 98, 72]), roughness: 0.95 });
  const oldTimber = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [96, 82, 62]), roughness: 0.97 });
  const rubber = new THREE.MeshStandardMaterial({ map: rubberTexture(random), roughness: 0.95 });
  const b = bag();
  const ground = (x: number, z: number): number => heights.heightAt(x, z);
  // The gear on the barn's east end wall, built in its own frame (x along the wall, z out of it, y up from the ground) and then turned and set down at `k.wall`.
  // What stands on the ground stands on it where it is (`floor`), as the yard falls along the wall (#1405).
  const gearY = restingHeight(ground, k.wall.x + 0.6, k.wall.z - 1.2, 0.6, 2.4); // 1.2 m out of the wall and 3.6 m along it
  const [cos, sin] = [Math.cos(k.wall.yaw), Math.sin(k.wall.yaw)];
  const floor = (x: number, z: number): number => ground(k.wall.x + x * cos + z * sin, k.wall.z - x * sin + z * cos) - gearY;
  const gear = bag();
  const g = gear.add;
  for (const parts of barnGearPieces({ timber, worn: oldTimber, steel }, floor).values()) for (const [material, geo] of parts) g(material, geo);
  {
    // A pallet leaned on the wall, on its edge and tipped back: five boards across three blocks.
    const { pallet } = GEAR_AT;
    for (let i = 0; i < 5; i++) g(oldTimber, put(worldBox(1.2, 0.022, 0.1, 0.6), pallet, 0.4 + (i - 2) * 0.175 * 0.97, 0.13 - (i - 2) * 0.03, 0, -0.17));
    for (const dx of [-0.5, 0, 0.5]) g(oldTimber, put(worldBox(0.1, 0.8, 0.09, 0.5), pallet + dx, 0.4, 0.16, 0, -0.17));
  }
  for (const [material, geos] of gear.entries()) {
    for (const geo of geos) b.add(material, geo.rotateY(k.wall.yaw).translate(k.wall.x, gearY, k.wall.z));
  }
  // A stack of pallets, each as it was dropped: a Euro pallet's five deck boards on three cross boards, on nine blocks, on three bottom boards.
  {
    const { x, z, yaw } = k.pallets;
    const y0 = restingHeight(ground, x, z, 0.65, 0.5);
    for (let n = 0; n < 5; n++) {
      const dy = y0 + n * 0.166;
      const jy = yaw + (n % 2 ? 0.07 : -0.05) * (n + 1) * 0.3;
      const jx = x + ((n % 3) - 1) * 0.04;
      const m = (geo: THREE.BufferGeometry, ox: number, oy: number, oz: number): void => b.add(oldTimber, put(geo, jx + ox * Math.cos(jy) + oz * Math.sin(jy), dy + oy, z - ox * Math.sin(jy) + oz * Math.cos(jy), jy));
      for (let i = 0; i < 5; i++) m(worldBox(1.2, 0.022, 0.1, 0.6), 0, 0.155, -0.35 + i * 0.175);
      for (let j = 0; j < 3; j++) m(worldBox(0.1, 0.022, 0.8, 0.6), -0.5 + j * 0.5, 0.133, 0); // the cross boards that tie each row of blocks to the deck
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m(worldBox(0.1, 0.09, 0.1, 0.5), -0.5 + j * 0.5, 0.077, -0.35 + i * 0.35);
      for (let i = 0; i < 3; i++) m(worldBox(1.2, 0.022, 0.1, 0.6), 0, 0.011, -0.35 + i * 0.35);
    }
    fixedBox(x, y0 + 0.415, z, P.pallets.hx, 0.415, P.pallets.hz, P.pallets.turn);
  }
  // A pile of old tyres: three lying flat, two on those, one on top, and one stood against the pile. Each ring sits on the ground under it, or on the rings it rests on.
  {
    const { x, z } = k.tyres;
    const ring = (cx: number, cz: number, under: readonly { x: number, top: number }[]): { x: number, top: number } => {
      const y = under.length ? Math.max(...under.map((r) => r.top)) : restingHeight(ground, cx, cz, 0.4, 0.4);
      b.add(rubber, put(new THREE.TorusGeometry(0.3, 0.1, 10, 20), cx, y + 0.1, cz, 0, Math.PI / 2));
      return { x: cx, top: y + 0.2 };
    };
    const low = [0, 1, 2].map((i) => ring(x + (i - 1) * 0.82, z + (i % 2) * 0.06, []));
    const mid = [0, 1].map((i) => ring(x + (i - 0.5) * 0.82, z + 0.02, low.filter((r) => Math.abs(r.x - (x + (i - 0.5) * 0.82)) < 0.5)));
    ring(x, z, mid);
    const lean = P.leaning;
    const leanY = restingHeight(ground, lean.x, lean.z, 0.2, 0.35);
    b.add(rubber, put(new THREE.TorusGeometry(0.3, 0.1, 10, 20), lean.x, leanY + 0.4, lean.z, lean.turn, 0.05));
    fixedBox(x, restingHeight(ground, x, z, P.tyres.hx, P.tyres.hz) + 0.25, z, P.tyres.hx, 0.27, P.tyres.hz, P.tyres.turn);
  }
  // The gully grate (the ground kit's): a kerbed frame flush with the concrete, a dark sump, slots across it. On the slab (#1404) it is cast iron
  // the gutter's width, set in its north end on its line, so it lies in the ground's cut with its frame's top on the slab's surface.
  if (k.drain) {
    const fit = (1.7 * GUTTER_CUT) / 0.71; // the ground kit's grate is 0.71 m across its frame: inside the dish's lips
    const z = k.drain.z1 + Math.sign(k.drain.z0 - k.drain.z1) * GUTTER_CUT;
    const pieces = gratePieces('gully').map((p) => ({ ...p, geo: p.geo.clone().scale(fit, 1, fit) }));
    addPieces(b, { sump: iron, bars: iron }, pieces, k.drain.x, ground(k.drain.x, z) + GUTTER_LIFT - 0.029, z); // its frame's top level with the gutter's edge
  }
  else {
    const { x, z } = P.gully;
    addPieces(b, { sump: iron, bars: steel }, gratePieces('gully'), x, restingHeight(ground, x, z, 0.4, 0.4) - 0.044, z);
  }
  const group = b.group();
  group.name = 'yardFurniture';
  // The drain: a dished concrete gutter cast into the slab, falling north to the gully under the grate (yardGutter.ts, #1404). The ground isn't drawn
  // over it. Its own mesh, not the bag's: the bag keeps only position, normal and uv when it merges, and the dish's grading is in its colours.
  if (k.drain) {
    const { positions, uvs, normals, wet } = gutterParts(k.drain, ground);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.map((v) => v / 12), 2)); // the slab's bays, 12 m to a tile, as the ground lays them
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3)); // the dish's own curve, smooth across it (yardGutter.ts)
    // The slab's concrete on the lips, only darkened down the dish to the damp, silted invert, about an eighth darker and a touch cooler.
    g.setAttribute('color', new THREE.Float32BufferAttribute(wet.flatMap((w) => [1 - 0.13 * w, 1 - 0.125 * w, 1 - 0.11 * w]), 3));
    // The slab is the ground's shader, not a material: its painted grey (yardGround.ts) times its bays' light and shade, doubled (terrain.ts). The
    // gutter is drawn the same, the bays' own texture over that grey, so its lips are the slab's concrete; drawn in front of the slab where they meet it.
    const material = Object.assign(paletteMaterial('concrete', { wear: 0.8 }).clone(), {
      map: yardBaysTexture(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexColors: true,
    });
    material.color.set(0x7d786d).multiplyScalar(2);
    const gutter = new THREE.Mesh(g, material);
    gutter.name = 'yardGutter';
    gutter.receiveShadow = true;
    group.add(gutter);
  }
  // Standing water: a flat gloss disc over each low spot that shows with the ground's wetness (`standingWater`).
  const water = k.puddles.map((p) => {
    const material = new THREE.MeshStandardMaterial({ color: 0x353a3f, roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0, depthWrite: false });
    const geo = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
    const at = geo.getAttribute('position');
    for (let v = 0; v < at.count; v++) at.setY(v, ground(p.x + at.getX(v) * p.rx, p.z + at.getZ(v) * p.rz) - ground(p.x, p.z)); // lies on the ground, each vertex
    const disc = new THREE.Mesh(geo, material);
    disc.scale.set(p.rx, 1, p.rz);
    disc.position.set(p.x, ground(p.x, p.z) + 0.012, p.z);
    disc.receiveShadow = true;
    disc.visible = false;
    disc.userData.keepFar = true;
    group.add(disc);
    return disc;
  });
  /** Sets each puddle's sheet for `wet`; off altogether when dry, so it costs nothing then. */
  group.userData['setWet'] = (wet: number): void => {
    const o = standingWater(wet);
    for (const d of water) {
      d.material.opacity = o;
      d.visible = o > 0.01;
    }
  };
  group.add(nettles({ layout, heights, random, drawDistance }));
  scene.add(group);
  return group;
}

// Where the gate posts and the weeds stand are worked out in yardPlaces.ts (#1227), with the rest of the yard's places; here too for the kit's list.
export { gatePosts, weedSpots };

/** Nettles and weeds as crossed cards, instanced by tile, at `weedSpots` (whose patches the placement list reads). */
function nettles({ layout, heights, random, drawDistance }: Pick<BuildContext, 'layout' | 'heights' | 'random'> & { drawDistance?: DrawDistance | null }): THREE.Group {
  const material = new THREE.MeshStandardMaterial({ map: nettleTexture(random), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  const card = mergeGeometries([new THREE.PlaneGeometry(0.45, 0.45).translate(0, 0.22, 0), new THREE.PlaneGeometry(0.45, 0.45).rotateY(Math.PI / 2).translate(0, 0.22, 0)]);
  const up = new THREE.Vector3(0, 1, 0);
  const matrices = weedSpots(layout, random).map((p) => {
    const s = 0.5 + random() * 0.8;
    return new THREE.Matrix4().compose(new THREE.Vector3(p.x, heights.heightAt(p.x, p.z) - 0.02, p.z), new THREE.Quaternion().setFromAxisAngle(up, random() * 3.14), new THREE.Vector3(s, s, s));
  });
  const group = tiledInstances(card, material, matrices, { name: 'yardWeeds' });
  return drawDistance ? drawDistance.add(group, 'coverDistance') : group;
}

// The stackyard -------------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * The stackyard's gear (the floor is `paintHardcore`): square bales stacked in bond at the Dutch barn's back, two round bales beside them, loose straw over the
 * hardcore, and a bale spike on its stand. Colliders for the stack and the round bales.
 */
export function buildStackyardKit({ scene, layout, heights, fixedBox, random }: YardContext): THREE.Group | null {
  const k = layout.farmstead?.yard;
  if (!k) return null;
  const straw = new THREE.MeshStandardMaterial({ map: strawTexture(random), roughness: 1 });
  const twine = new THREE.MeshStandardMaterial({ color: 0x8b6a2c, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ map: galvanisedTexture(random, 'dull'), roughness: 0.5, metalness: 0.5 });
  const looseStraw = new THREE.MeshStandardMaterial({ map: strawTexture(random), roughness: 1, side: THREE.DoubleSide });
  const b = bag();
  const ground = (x: number, z: number): number => heights.heightAt(x, z);
  // Square bales, 0.8 by 0.45 by 0.4: three along, two deep, four courses, each course shifted half a bale so it ties. Stacked by hand, so no bale sits square to the
  // next: each is a little out and turned, with gaps between, the courses step back as they rise, two have been taken off the top and one lies dropped at the foot.
  // Where each stands is `stackyardPlaces` (yardPlaces.ts), which the placement list reads (#1227); the jitter is drawn here, from this builder's stream, as it always was.
  const P = stackyardPlaces(k);
  {
    const { x, z } = k.stack;
    const y0 = restingHeight(ground, x + 0.6, z + 0.2, 1.4, 0.5);
    const bale = (bx: number, y: number, bz: number, yaw: number, tip = 0): void => {
      b.add(straw, put(worldBox(0.72, 0.444, 0.37, 0.8), bx, y, bz, yaw, 0, tip)); // a hair short of a course, so no face lies on the next bale's
      for (const dx of [-0.18, 0.18]) b.add(twine, put(worldBox(0.012, 0.43, 0.382, 1), bx + dx * Math.cos(yaw), y + dx * Math.sin(tip), bz - dx * Math.sin(yaw), yaw, 0, tip));
    };
    for (const slot of P.slots) { // layer, row, along, as the jitter was always drawn
      // Out a little and turned 3 to 5 degrees one way or the other, but never into the next bale: turned that far, no face of one lies flat on another's.
      const jitter = baleJitter(random);
      if (slot.taken) continue;
      bale(slot.x + jitter[0], y0 + slot.layer * 0.45 + 0.224, slot.z + jitter[1], jitter[2]);
    }
    // The one that fell off as the stack was fed out: on the ground at the stack's front, turned across and tipped on its edge.
    const fall = P.dropped;
    bale(fall.x, restingHeight(ground, fall.x, fall.z, 0.4, 0.4) + 0.25, fall.z, fall.turn, fall.tip);
    fixedBox(P.stack.x, y0 + 0.9, P.stack.z, P.stack.hx, 0.9, P.stack.hz, 0);
  }
  // Round bales on their sides, 1.2 m across and wide, string in bands round the curved face.
  for (const { x: rx, z: rz, hx, hz } of P.round) {
    const y0 = restingHeight(ground, rx, rz, 0.6, 0.6);
    b.add(straw, put(new THREE.CylinderGeometry(0.6, 0.6, 1.2, 24), rx, y0 + 0.6, rz, 0, 0, Math.PI / 2));
    for (let i = 0; i < 4; i++) b.add(twine, put(new THREE.CylinderGeometry(0.606, 0.606, 0.014, 24), rx - 0.45 + i * 0.3, y0 + 0.6, rz, 0, 0, Math.PI / 2));
    fixedBox(rx, y0 + 0.6, rz, hx, 0.6, hz, 0);
  }
  // Loose straw: short stalks scattered flat on the hardcore, thickest by the stack.
  for (const [i, s] of k.straw.entries()) {
    for (let n = 0; n < 48; n++) {
      const r = 0.4 + random() * 2.0;
      const a = random() * 6.28;
      const px = s.x + Math.cos(a) * r;
      const pz = s.z + Math.sin(a) * r;
      // a stalk lies a little off flat, so no two lie on one plane
      b.add(looseStraw, put(new THREE.PlaneGeometry(0.3 + random() * 0.4, 0.05).rotateX(-Math.PI / 2), px, ground(px, pz) + 0.02 + ((i + n) % 5) * 0.004, pz, random() * 3.14, 0.08 + random() * 0.1, 0.05 + random() * 0.1));
    }
  }
  // A spare of the tractor's own bale spike (#1420), from the one builder its mast uses, parked on its stand with the spike pointing east along the
  // stackyard; its stand's pins in the yard's galvanised steel. Merged into the yard's bag by material like the rest.
  {
    const { x, z } = P.spike;
    const y0 = restingHeight(ground, x, z, P.spike.hx, P.spike.hz);
    const spare = spareBaleSpike({ ...spikeMaterials(random), pin: steel });
    spare.position.set(x, y0, z);
    spare.rotation.y = -Math.PI / 2;
    spare.updateMatrixWorld(true);
    spare.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) b.add(o.material, o.geometry.clone().applyMatrix4(o.matrixWorld));
    });
    fixedBox(x, y0 + 0.5, z, P.spike.hx, 0.5, P.spike.hz, 0);
  }
  const group = b.group();
  group.name = 'stackyardKit';
  scene.add(group);
  return group;
}

/** One of the yard's place builders on the real farm's ground, then lifted off it and set down at the origin, to be priced and looked at. */
let sampleHeights: ReturnType<typeof createTerrainHeight> | null = null; // the farm's ground, worked out once for all three samples

function sampleYard(build: (c: YardContext) => THREE.Group | null): THREE.Group {
  const scene = new THREE.Group();
  const heights = (sampleHeights ??= createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)));
  build({ scene, layout: LAYOUT, heights, fixedBox: () => undefined, random: sampleRandom() });
  const box = new THREE.Box3().setFromObject(scene);
  if (!box.isEmpty()) scene.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  const wrap = new THREE.Group();
  wrap.add(scene);
  return wrap;
}

/** What the yard kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'The yard',
  about: 'What the farmstead\'s yard and stackyard are dressed with: the barn wall\'s gear, pallets and tyres, the steel gates, bales and straw, nettles',
  helpers: {
    standingWater: 'how much water stands, a number',
    bag: 'a geometry bag the yard\'s builders fill',
    restingHeight: 'a height, a number',
    put: 'puts a geometry into a bag',
    gatePosts: 'where the gate posts stand, as positions',
    weedSpots: 'where the weeds grow, as positions',
    barnGearPieces: 'the barn wall\'s gear as named parts, for the yard\'s furniture and the test that checks what each meets',
    buildBarnGear: 'the barn wall\'s gear alone for the look bench, the yard\'s own built with its furniture',
    lampMaterials: 'the floodlights\' materials, for yardLights.ts, which is not a kit',
    poleMaterials: 'the floodlight pole\'s timber and concrete, for yardLights.ts, which is not a kit',
    floodlight: 'the yard\'s floodlight, for yardLights.ts and the pole',
    lampPoleParts: 'the floodlight pole as named parts, for yardLights.ts and the test that checks what each meets',
    buildLampPole: 'the floodlight pole alone for the look bench, the yard\'s own built with its lights',
  },
  pieces: [
    { name: 'ironTexture', about: 'Black wrought iron, hammered and pitted, with a brown rust bloom', takes: 'random', sample: () => texturePanel(ironTexture(sampleRandom())) },
    { name: 'rubberTexture', about: 'Worn black rubber for tyres and hose', takes: 'random', sample: () => texturePanel(rubberTexture(sampleRandom())) },
    { name: 'strawTexture', about: 'Straw stalks for bales and loose straw', takes: 'random', sample: () => texturePanel(strawTexture(sampleRandom())) },
    { name: 'nettleTexture', about: 'A clump of nettles on a transparent card', takes: 'random', sample: () => texturePanel(nettleTexture(sampleRandom())) },
    {
      name: 'buildYardGates', about: 'The posts of the steel field gates at the yard\'s ways out, stone or timber with their hinge pins; set down at its middle on the real farm\'s ground',
      takes: '{ scene, layout, heights, fixedBox, random }', sample: () => sampleYard(buildYardGates),
    },
    {
      name: 'buildYardFurniture', about: 'The barn wall\'s gear (hose reel, brush, shovel, bucket), the pallets and tyres, the gully grate, nettles and standing water',
      takes: '{ scene, layout, heights, fixedBox, random, drawDistance }', sample: () => sampleYard(buildYardFurniture),
    },
    {
      name: 'buildStackyardKit', about: 'The stackyard\'s square bales stacked in bond, two round bales, loose straw and the bale spike',
      takes: '{ scene, layout, heights, fixedBox, random }', sample: () => sampleYard(buildStackyardKit),
    },
  ],
};
