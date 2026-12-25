// What makes the neighbour's fields read as working grassland from the lane (#1490): a field gate on posts in every gap her track or a working gate
// doesn't use (neighbourLand.ts `landGateways`), and by a gateway of each field a water trough and a ring feeder with what the herd leaves round them.
// The gates are placed in numbers with a plain far version, as an open gap in a hedge shows from right across the valley; a field's trough and feeder
// are one small set piece ('neighbourStock', farDetail.ts), a mesh a material. The mud in the gateways and round the troughs is in the ground (poachedGround.ts).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { landGateways, landGatePlan, landLeafLength, LAND_GATE, LAND_GATE_SWING, LAND_STOCK, type LandGateway, type LandGatewayLayout, type LandStock, type NeighbourLand } from './neighbourLand.ts';
import { addPieces, gateLeafPieces, gatePostPieces, slackRound, twineTie, type GateMaterials } from './kits/gates.ts';
import { silveredTimberMaterial } from './kits/timber.ts';
import { paletteMaterial } from './kits/palette.ts';
import { fieldGearMaterials, ringFeederModel, troughModel } from './kits/stockGear.ts';
import { hoseGeometry } from './kits/cables.ts';
import { cowpatModel, plantMaterial, weedMaterial, weedModel, type WeedKind } from './kits/nature.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { piece } from './dairyKit.ts';
import { chainAlong } from './entranceKit.ts';
import { Parts } from './parts.ts';
import { matrixAt } from './tiledInstances.ts';
import { enableShadows } from './assets.ts';
import { streamFor } from './propStreams.ts';
import type { BuildContext, FixedBox } from './buildContext.ts';

type HeightAt = (x: number, z: number) => number;

const POST = { w: LAND_GATE.post * 2, h: 2.1, mid: 0.55, tile: 1 }; // 1.6 m out of the ground and half a metre in it, so one on falling ground still stands in it
const STILE = 0.12; // m, the leaf's closing stile (kits/gates.ts `fieldLeaf`)
const CHAIN_Y = 1.02;

/** One of her field gates in its own frame (`landGatePlan`), put into `parts`: posts, leaf, hinges and its fastening, each in `mats` by role. */
function gateInto(parts: Parts, mats: GateMaterials, width: number, open: boolean): void {
  const len = landLeafLength(width);
  const hinge = -width / 2 + LAND_GATE.post + LAND_GATE.clear;
  for (const side of [-1, 1]) addPieces(parts, mats, gatePostPieces('square', POST), (side * width) / 2);
  const swing = open ? LAND_GATE_SWING : 0;
  addPieces(parts, mats, gateLeafPieces('field', len), hinge, 0, 0, -swing);
  const iron = mats.iron;
  const twine = mats.twine;
  if (!iron || !twine) throw new Error('no material for the gate\'s ironwork');
  // Two strap hinges along the top and bottom bars, each on a pin driven into the hinge post.
  for (const y of [0.22, 1.16]) {
    const strap = new THREE.BoxGeometry(0.62, 0.045, 0.084).translate(0.29, y, 0);
    strap.rotateY(-swing);
    parts.add(iron, strap.translate(hinge, 0, 0));
    parts.add(iron, new THREE.CylinderGeometry(0.014, 0.014, 0.17, 8).translate(hinge - 0.01, y, 0));
    parts.add(iron, new THREE.BoxGeometry(0.1, 0.03, 0.03).translate(hinge - 0.06, y - 0.04, 0));
  }
  if (!open) { // chained: round the closing stile and the shutting post together
    const from = hinge + len - STILE - 0.015;
    const to = width / 2 + LAND_GATE.post + 0.015;
    chainAlong(parts, iron, (t) => slackRound(t, (from + to) / 2, CHAIN_Y, 0, to - from, LAND_GATE.post * 2 + 0.03), 2 * (to - from) + 4 * LAND_GATE.post + 0.06);
    return;
  }
  // Tied back with baler twine to a stake at its closing end, the chain left hanging on the shutting post.
  const end = { x: hinge + Math.cos(swing) * (len - STILE / 2), z: Math.sin(swing) * (len - STILE / 2) };
  const stake = { x: end.x - 0.13, z: end.z };
  addPieces(parts, mats, gatePostPieces('square', { w: 0.09, h: 1.75, mid: 0.45, tile: 1 }), stake.x, 0, stake.z);
  twineTie(parts, twine, (end.x + stake.x) / 2, 0.98, end.z, 0.13 + 0.12, 0.14);
  // The chain looped once round the post, its loose end hanging down the post's inner face with a curl at its foot.
  const wrap = LAND_GATE.post * 2 + 0.03;
  chainAlong(parts, iron, (t) => slackRound(t, width / 2, CHAIN_Y, 0, wrap, wrap), 4 * wrap);
  const inner = width / 2 - LAND_GATE.post - 0.024;
  chainAlong(parts, iron, (t) => new THREE.Vector3(inner - 0.012 * Math.sin(t * 9), CHAIN_Y - 0.03 - t * 0.42, 0.03 + 0.02 * Math.sin(t * 5)), 0.42);
}

/** One of her field gates, `width` m between its posts' middles, shut and chained or tied open, about the middle of its gap with its hinges at -x. */
export function buildLandGate(width: number, open: boolean): THREE.Group {
  const parts = new Parts();
  gateInto(parts, { wood: silveredTimberMaterial('leaf'), post: silveredTimberMaterial('post'), iron: paletteMaterial('castIron', { wear: 0.5 }), twine: paletteMaterial('plastic', { colour: 0xe0782a }) }, width, open);
  const g = parts.build();
  // Long grass and a nettle or two at the foot of each post, where no hoof or mower gets.
  const random = streamFor('neighbourGateFeet');
  const feet: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const out = side * (width / 2 + 0.02 + random() * 0.4); // on the hedge's side of the post, clear of the way through
      feet.push(weedModel(i === 0 ? 'nettle' : 'grass', random, { light: true }).applyMatrix4(matrixAt(out, -0.05, (random() - 0.5) * 0.7, random() * Math.PI * 2, 0.6 + random() * 0.4)));
    }
  }
  const growth = new THREE.Mesh(mergeGeometries(feet.map((f) => (f.index ? f.toNonIndexed() : f))), weedMaterial('grass'));
  growth.name = 'growth';
  g.add(growth);
  g.name = open ? 'landGateOpen' : 'landGateShut';
  return g;
}

/** The same gate as it is drawn beyond `pieceFullDistance`: its posts and its leaf in the leaf's timber, one mesh. */
function farLandGate(width: number, open: boolean): { geometry: THREE.BufferGeometry, material: THREE.Material } {
  const material = silveredTimberMaterial('leaf');
  const parts = new Parts();
  const mats = { wood: material, post: material };
  for (const side of [-1, 1]) addPieces(parts, mats, gatePostPieces('square', POST), (side * width) / 2);
  addPieces(parts, mats, gateLeafPieces('field', landLeafLength(width)), -width / 2 + LAND_GATE.post + LAND_GATE.clear, 0, 0, open ? -LAND_GATE_SWING : 0);
  const [mesh] = parts.build().children;
  if (!(mesh instanceof THREE.Mesh)) throw new TypeError('A far gate is one mesh');
  return { geometry: mesh.geometry, material };
}

/** Stands her field gates in their gaps, each level at the middle of its gap's ground, with a collider to each post and leaf. */
function buildLandGates(gateways: readonly LandGateway[], heightAt: HeightAt, fixedBox: FixedBox): THREE.Group {
  const group = new THREE.Group();
  group.name = 'neighbourGates';
  const sorts = new Map<string, { width: number, open: boolean, at: THREE.Matrix4[] }>();
  for (const g of gateways) {
    const plan = landGatePlan(g);
    const y = plan.posts.reduce((s, p) => s + heightAt(p.x, p.z), 0) / plan.posts.length;
    const key = `${g.width.toFixed(2)} ${g.open}`;
    const sort = sorts.get(key) ?? { width: g.width, open: g.open, at: [] };
    sorts.set(key, sort);
    sort.at.push(matrixAt(g.x, y, g.z, plan.yaw, 1));
    for (const p of plan.posts) fixedBox(p.x, y + 0.7, p.z, LAND_GATE.post, 0.95, LAND_GATE.post);
    fixedBox(plan.leaf.x, y + 0.75, plan.leaf.z, plan.leaf.half, 0.6, 0.06, plan.leaf.turn);
  }
  for (const { width, open, at } of sorts.values()) {
    group.add(placeInNumbers(buildLandGate(width, open), at, { name: `neighbourGate-${open ? 'open' : 'shut'}`, far: farLandGate(width, open) }));
  }
  return group;
}

let patMat: THREE.Material | null = null;
/** The one material every field's cowpats are drawn in. */
const patMaterial = (): THREE.Material => (patMat ??= plantMaterial());

/** Stands `o` at (x, z) square to the ground's own slope there, turned `yaw`. */
function onSlope(o: THREE.Object3D, x: number, z: number, yaw: number, heightAt: HeightAt, y: number): void {
  const up = new THREE.Vector3(heightAt(x - 0.8, z) - heightAt(x + 0.8, z), 1.6, heightAt(x, z - 0.8) - heightAt(x, z + 0.8)).normalize();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
  o.position.set(x, heightAt(x, z) + y, z);
}

/** Every mesh under `root` as one a material, baked where it stands, about `root`'s own place. */
function mergedByMaterial(root: THREE.Object3D): THREE.Group {
  const parts = new Parts();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const geo: THREE.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    parts.add(o.material, geo.applyMatrix4(o.matrixWorld));
  });
  return parts.build();
}

/**
 * A field's water trough, with the pipe up from the ground to its ball cock, and its ring feeder with a part-eaten bale, standing on `heightAt`, and
 * round them docks and thistles nobody grazes, rough grass the herd leaves, and cowpats. Placed in game metres about the trough, one mesh a material.
 */
export function buildLandStock(k: LandStock, heightAt: HeightAt): THREE.Group {
  const m = fieldGearMaterials();
  const random = streamFor(`neighbourStock ${k.field}`);
  const at = (x: number, z: number): number => heightAt(k.trough.x + x, k.trough.z + z) - heightAt(k.trough.x, k.trough.z);
  const all = new THREE.Group();

  const T = piece(0, 'fieldTrough');
  const hx = LAND_STOCK.troughX - 0.05;
  troughModel({ kind: 'water', P: T, hx, m, finished: true });
  const pipe = hoseGeometry([[-hx + 0.14, -0.12, -0.46], [-hx + 0.15, 0.25, -0.44], [-hx + 0.18, 0.5, -0.4], [-hx + 0.2, 0.53, -0.325]], 0.017, { sag: 0, clamps: false, uvs: 'tube' });
  T.add(pipe.hose, m.rubber, 0, 0, 0);
  for (let i = 0; i < 12; i++) { // bits of hay dropped in as they drink, afloat
    const straw = new THREE.CylinderGeometry(0.003, 0.003, 0.08 + random() * 0.14, 4).rotateZ(Math.PI / 2);
    T.add(straw, m.hay, (random() - 0.35) * hx * 1.2, 0.411, (random() - 0.5) * 0.38, random() * Math.PI);
  }
  onSlope(T.group, 0, 0, k.trough.yaw, at, -0.03);

  const F = piece(0, 'fieldFeeder');
  ringFeederModel({ P: F, m, kind: 'sheeted', random });
  const f = { x: k.feeder.x - k.trough.x, z: k.feeder.z - k.trough.z };
  onSlope(F.group, f.x, f.z, random() * Math.PI, at, -0.03);
  all.add(T.group, F.group);
  const gear = mergedByMaterial(all);

  const pats: THREE.BufferGeometry[] = [];
  const weeds: THREE.BufferGeometry[] = [];
  const stand = (into: THREE.BufferGeometry[], geo: THREE.BufferGeometry, x: number, z: number, s: number, sink: number): void => {
    into.push(geo.applyMatrix4(matrixAt(x, at(x, z) - sink, z, random() * Math.PI * 2, s)));
  };
  /** A spot between `near` and `far` m from (x, z). */
  const round = (x: number, z: number, near: number, far: number): [number, number] => {
    const a = random() * Math.PI * 2;
    const r = near + random() * (far - near);
    return [x + Math.cos(a) * r, z + Math.sin(a) * r];
  };
  /** `n` clumps of a weed between `near` and `far` m from (x, z), in twos and threes as they seed. */
  const patch = (kind: WeedKind, n: number, x: number, z: number, near: number, far: number): void => {
    let foot: [number, number] = [x, z];
    for (let i = 0; i < n; i++) {
      foot = i % 3 === 0 ? round(x, z, near, far) : round(foot[0], foot[1], 0.35, 0.7);
      stand(weeds, weedModel(kind, random), foot[0], foot[1], 0.6 + random() * 0.5, 0.02);
      if (kind === 'grass') continue;
      for (let j = 0; j < 2; j++) stand(weeds, weedModel('grass', random, { light: true }), ...round(foot[0], foot[1], 0.15, 0.5), 0.35 + random() * 0.3, 0.02); // the grass grown up round it
    }
  };
  patch('dock', 5, 0, 0, 2.6, 4.2);
  patch('thistle', 5, 0, 0, 3.4, 5.5);
  patch('grass', 5, 0, 0, 1.6, 2.4); // where they can't reach round the trough
  patch('grass', 9, f.x, f.z, 5, 8);
  for (let i = 0; i < 8; i++) stand(pats, cowpatModel(random, { folded: true }), ...round(f.x, f.z, 1.9, 6.5), 0.7 + random() * 0.45, 0);
  const flat = (geos: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)));
  for (const growth of [new THREE.Mesh(flat(weeds), weedMaterial('dock')), new THREE.Mesh(flat(pats), patMaterial())]) {
    growth.name = 'growth';
    gear.add(growth);
  }
  gear.position.set(k.trough.x, heightAt(k.trough.x, k.trough.z), k.trough.z);
  gear.name = 'neighbourStock';
  return gear;
}

/** Builds her field gates, troughs and ring feeders into `scene`, with their colliders. */
export function buildLandDressing(
  { scene, layout, heights, fixedBox, physics, RAPIER }: Pick<BuildContext, 'scene' | 'heights' | 'fixedBox' | 'physics' | 'RAPIER'> & { layout: LandGatewayLayout & { neighbourLand?: Pick<NeighbourLand, 'lines' | 'gate' | 'open' | 'stock'> | null } },
): { gates: THREE.Group, stock: THREE.Group[] } {
  const heightAt: HeightAt = (x, z) => heights.heightAt(x, z);
  const gates = buildLandGates(landGateways(layout).filter((g) => g.kind === 'field'), heightAt, fixedBox);
  const stock = (layout.neighbourLand?.stock ?? []).map((k) => {
    const g = buildLandStock(k, heightAt);
    enableShadows(g);
    for (const o of g.children) if (o.name === 'growth') o.castShadow = false; // low growth: no shadow worth its draw
    const ground = heightAt(k.trough.x, k.trough.z);
    fixedBox(k.trough.x, ground + LAND_STOCK.troughTop / 2, k.trough.z, LAND_STOCK.troughX, LAND_STOCK.troughTop / 2, LAND_STOCK.troughZ, k.trough.yaw);
      const half = LAND_STOCK.feederTop / 2;
    physics.createCollider(RAPIER.ColliderDesc.cylinder(half, LAND_STOCK.feeder).setTranslation(k.feeder.x, heightAt(k.feeder.x, k.feeder.z) + half, k.feeder.z));
    return g;
  });
  scene.add(gates, ...stock);
  return { gates, stock };
}
