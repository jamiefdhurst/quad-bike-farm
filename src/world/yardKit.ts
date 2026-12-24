// What the farmstead's yard and stackyard are dressed with (#817), from the kits' boxes and textures: the barn wall's hose reel, brush, shovel, bucket and twine on a
// nail; a stack of pallets and a pile of old tyres; the gully grate; the steel gates at the yard's ways out on their stone or timber posts; the stackyard's bales, loose
// straw and bale spike; nettles and weeds along the walls; and the gloss of standing water. Each group's parts are merged by material (a handful of draw calls) with a
// collider for whatever you could ride into. Places are `layout.farmstead.yard` (layout.js `yardKitLayout`); the painted ground is yardGround.ts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldBox, canvasTexture } from './outbuildingProps.ts';
import { stoneTexture } from './kits/stone.ts';
import { galvanisedTexture } from './kits/metal.ts';
import { timberTexture } from './kits/timber.ts';
import { tiledInstances } from './tiledInstances.ts';
import { hoseGeometry } from '../vehicle/detail/cables.ts';
import { mergedGroup } from './farmsteadProps.ts';
import { gatePostPieces, gateLeafPieces, addPieces } from './kits/gates.ts';
import { gratePieces } from './kits/ground.ts';
import { paletteMaterial } from './kits/palette.ts';
import { GUTTER_CUT, GUTTER_LIFT, gutterParts } from './yardGutter.ts';
import { brassMaterial, gardenHoseMaterial } from './kits/workshop.ts';
import { LAYOUT } from './layout.ts';
import { createTerrainHeight } from './terrainHeight.ts';
import { Track } from './track.ts';
import { sampleRandom, texturePanel, type Kit } from './kits/catalogue.ts';
import { gatePosts, weedSpots, yardExits, yardFurniturePlaces, stackyardPlaces, baleJitter, GEAR_AT, YARD_POST } from './yardPlaces.ts';
import type { Random } from '../core/saveData.ts';
import type { BuildContext } from './buildContext.ts';
import type { DrawDistance } from './tiledInstances.ts';

/** How much brighter, in linear light, the gutter's concrete is than the palette's, so its lips match the slab beside them on screen: (135 / 77) ** 2.2. */
const GUTTER_MATCH = 3.4;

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

// The steel gates at the yard's ways out -------------------------------------------------------------------------------------------------------------------------------

const POST = YARD_POST;

/**
 * A steel field gate at each way out of the yard that is a gateway (`layout.farmstead.yard.gates`), hung open: two yard leaves laid back along the fence, each hinged
 * on a post (stone at the Home Ground rail, timber at the hay field's hedge) with hanging straps, posts and leaves from the gates kit (kits/gates.ts). Posts are
 * solid, leaves are not. Where each stands is `yardExits` (yardPlaces.ts), which the placement list reads (#1227).
 */
export function buildYardGates({ scene, layout, heights, fixedBox, random }: YardContext): THREE.Group | null {
  const gates = layout.farmstead?.yard?.gates;
  if (!gates?.length) return null;
  const steel = new THREE.MeshStandardMaterial({ map: galvanisedTexture(random, 'dull'), roughness: 0.5, metalness: 0.55 });
  const stone = new THREE.MeshStandardMaterial({ map: stoneTexture(random, 'rubble', { damp: false }), roughness: 0.95 });
  const timber = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [92, 72, 50]), roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.6, metalness: 0.5 });
  const b = bag();
  for (const { x, z, gate, leaf } of yardExits(gates)) {
    const alongZ = gate.along === 'z';
    const y = restingHeight((px, pz) => heights.heightAt(px, pz), x, z, POST.cap / 2, POST.cap / 2);
    // The rail's end is stone, the hedge's timber.
    addPieces(b, { post: alongZ ? stone : timber, footing: timber }, gatePostPieces(alongZ ? 'stone' : 'timber', POST), x, y, z);
    // The leaf lies back along the fence on the yard side of its line, its hinge straps on the post.
    addPieces(b, { steel }, gateLeafPieces('yard', leaf.length), leaf.x, y, leaf.z, leaf.yaw);
    for (const hy of [0.26, 1.1]) b.add(dark, put(worldBox(0.1, 0.05, 0.1, 1), leaf.x, y + hy, leaf.z));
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
  const hoseGreen = gardenHoseMaterial(); // the hose's ribbed green with its stripe, and its worn brass, from the workshop kit (#1358)
  const brass = brassMaterial();
  const bristle = new THREE.MeshStandardMaterial({ color: 0x4a3c2a, roughness: 1 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x2c5fae, roughness: 0.8 });
  const b = bag();
  const ground = (x: number, z: number): number => heights.heightAt(x, z);
  // The gear on the barn's east end wall, built in its own frame (x along the wall, z out of it, y up from the ground) and then turned and set down at `k.wall`.
  const gear = bag();
  const g = gear.add;
  {
    // The hose reel: a backplate on two screws, a drum between flanges with the hose wound on it, a crank, and the hose's tail going down to a brass nozzle on the ground.
    const [x, z] = GEAR_AT.reel; // the backplate sunk a centimetre into the wall
    const y = 1.15;
    g(oldTimber, put(worldBox(0.5, 0.5, 0.05, 0.5), x, y, z + 0.025));
    g(iron, put(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 20), x, y, z + 0.1, 0, Math.PI / 2));
    g(iron, put(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 20), x, y, z + 0.27, 0, Math.PI / 2));
    g(hoseGreen, put(new THREE.CylinderGeometry(0.17, 0.17, 0.155, 20), x, y, z + 0.185, 0, Math.PI / 2));
    g(iron, put(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8), x, y, z + 0.3, 0, Math.PI / 2));
    g(iron, put(worldBox(0.17, 0.02, 0.02, 1), x + 0.07, y, z + 0.34));
    g(iron, put(new THREE.CylinderGeometry(0.014, 0.014, 0.07, 8), x + 0.15, y, z + 0.37, 0, Math.PI / 2));
    for (const dx of [-0.2, 0.2]) g(steel, put(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 8), x + dx, y + 0.2, z + 0.055, 0, Math.PI / 2));
    const { hose, clamps } = hoseGeometry([[x, y - 0.17, z + 0.19], [x + 0.05, y - 0.5, z + 0.3], [x - 0.2, 0.03, z + 0.75], [x - 0.35, 0.025, z + 1.3]], 0.014, { sag: 0.1, steps: 8 });
    g(hoseGreen, hose);
    if (clamps) g(steel, clamps);
    g(brass, put(new THREE.CylinderGeometry(0.02, 0.028, 0.14, 10), x + GEAR_AT.nozzle[0], 0.03, z + GEAR_AT.nozzle[1], 0, 0, Math.PI / 2));
  }
  {
    // The yard brush and the shovel leaning on the wall.
    const { brush, shovel, bucket: [bx, bz], pallet } = GEAR_AT;
    g(timber, put(new THREE.CylinderGeometry(0.014, 0.014, 1.45, 8), brush, 0.72, 0.1, 0, 0.12));
    g(timber, put(worldBox(0.5, 0.045, 0.085, 0.25), brush, 0.065, 0.2));
    g(bristle, put(worldBox(0.48, 0.045, 0.075, 0.25), brush, 0.02, 0.2));
    g(timber, put(new THREE.CylinderGeometry(0.016, 0.016, 1.0, 8), shovel, 0.55, 0.12, 0, 0.18));
    g(timber, put(worldBox(0.17, 0.035, 0.035, 1), shovel, 1.06, 0.04));
    g(steel, put(new THREE.BoxGeometry(0.24, 0.012, 0.28), shovel, 0.04, 0.3, 0, -0.14));
    // The bucket: a galvanised pail, rim rolled over, a bail across it.
    g(steel, put(new THREE.CylinderGeometry(0.15, 0.115, 0.3, 16, 1, true), bx, 0.15, bz));
    g(steel, put(new THREE.CylinderGeometry(0.115, 0.115, 0.012, 16), bx, 0.006, bz));
    g(steel, put(new THREE.TorusGeometry(0.152, 0.01, 6, 16), bx, 0.3, bz, 0, Math.PI / 2));
    g(iron, put(new THREE.TorusGeometry(0.15, 0.005, 5, 12, Math.PI), bx, 0.3, bz));
    // The coil of blue baler twine on a nail, a loose end hanging.
    g(iron, put(new THREE.CylinderGeometry(0.006, 0.006, 0.09, 6), 1.4, 1.55, 0.04, 0, Math.PI / 2));
    g(blue, put(new THREE.TorusGeometry(0.075, 0.032, 8, 16), 1.4, 1.49, 0.08));
    g(blue, put(new THREE.CylinderGeometry(0.004, 0.004, 0.32, 5), 1.45, 1.29, 0.09, 0, 0, 0.1));
    // A pallet leaned on the wall, on its edge and tipped back: five boards across three blocks.
    for (let i = 0; i < 5; i++) g(oldTimber, put(worldBox(1.2, 0.022, 0.1, 0.6), pallet, 0.4 + (i - 2) * 0.175 * 0.97, 0.13 - (i - 2) * 0.03, 0, -0.17));
    for (const dx of [-0.5, 0, 0.5]) g(oldTimber, put(worldBox(0.1, 0.8, 0.09, 0.5), pallet + dx, 0.4, 0.16, 0, -0.17));
  }
  const gearY = restingHeight(ground, k.wall.x + 0.6, k.wall.z - 1.2, 0.6, 2.4); // 1.2 m out of the wall and 3.6 m along it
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
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.map((v) => v * 0.5), 2)); // the poured concrete's tile is 2 m
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3)); // the dish's own curve, smooth across it (yardGutter.ts)
    // The slab's concrete on the lips, only darkened down the dish to the damp, silted invert, about an eighth darker and a touch cooler.
    g.setAttribute('color', new THREE.Float32BufferAttribute(wet.flatMap((w) => [1 - 0.13 * w, 1 - 0.125 * w, 1 - 0.11 * w]), 3));
    // Drawn in front of the slab where they meet it, so no seam flickers between (yardGutter.ts): its own copy of the shared concrete, its texture kept.
    const concrete = paletteMaterial('concrete', { colour: 0x76726b, wear: 0.8 }); // the slab's own weathered grey (yardGround.ts)
    const material = Object.assign(concrete.clone(), { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexColors: true });
    // The slab is the ground's shader painting its own map, not this material, and the palette's concrete drew at 0.58 of its brightness on screen
    // (round 6: lips 77 against the slab's 135). Lifted in linear light by that ratio to the screen's power, so its lips land on the slab's grey.
    material.color.multiplyScalar(GUTTER_MATCH);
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
  // The bale spike: a steel stand on a plate, a tapering spike on top, a gusset each side.
  {
    const { x, z } = P.spike;
    const y0 = restingHeight(ground, x, z, 0.35, 0.35);
    b.add(steel, put(worldBox(0.7, 0.04, 0.7, 0.5), x, y0 + 0.02, z));
    b.add(steel, put(worldBox(0.1, 0.45, 0.1, 0.5), x, y0 + 0.27, z));
    b.add(steel, put(new THREE.CylinderGeometry(0.012, 0.042, 1.2, 10), x, y0 + 1.07, z));
    for (const s of [-1, 1]) {
      b.add(steel, put(worldBox(0.035, 0.32, 0.035, 0.5), x + s * 0.12, y0 + 0.2, z, 0, 0, s * -0.5));
      b.add(steel, put(worldBox(0.035, 0.32, 0.035, 0.5), x, y0 + 0.2, z + s * 0.12, 0, s * 0.5, 0));
    }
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
  },
  pieces: [
    { name: 'ironTexture', about: 'Black wrought iron, hammered and pitted, with a brown rust bloom', takes: 'random', sample: () => texturePanel(ironTexture(sampleRandom())) },
    { name: 'rubberTexture', about: 'Worn black rubber for tyres and hose', takes: 'random', sample: () => texturePanel(rubberTexture(sampleRandom())) },
    { name: 'strawTexture', about: 'Straw stalks for bales and loose straw', takes: 'random', sample: () => texturePanel(strawTexture(sampleRandom())) },
    { name: 'nettleTexture', about: 'A clump of nettles on a transparent card', takes: 'random', sample: () => texturePanel(nettleTexture(sampleRandom())) },
    {
      name: 'buildYardGates', about: 'The steel field gates at the yard\'s ways out, hung open on stone or timber posts; set down at its middle on the real farm\'s ground',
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
