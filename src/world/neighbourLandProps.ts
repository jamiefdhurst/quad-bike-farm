// The neighbour's land across the lane drawn (world/neighbourLand.ts has its shape): her hedges, in the scene like the farm's own, as leafy blocks within
// `hedgeFullDistance` and plain far strips beyond (hedgeFar.ts, swapped by distance like props.ts's) with a collider a stretch, her north field gate in
// the lane's hedge, and her dairy cows in the two north fields (cattleModel.ts), with the trees in her hedges (hedgeTrees.ts) and the field gates,
// troughs and ring feeders (landDressing.ts, #1490). The grass, the dark hedge lines and the poached mud are in the
// ground (patchwork.ts, poachedGround.ts). The gate and the herd are the set piece named in farDetail.ts, drawn out to `setPieceDistance` from its nearest edge.

import * as THREE from 'three';
import { neighbourLandShape, layLandStretch } from './neighbourLand.ts';
import { blockWidth, leafReach } from './hedgeSolid.ts';
import { buildFarHedges, HedgeSwap, leafTint, FAR_HEDGE_TOP, FAR_HEDGE_WIDTH, FAR_HEDGE_END } from './hedgeFar.ts';
import { matrixAt } from './hillProps.ts';
import { buildHerd } from './cattleModel.ts';
import { addPieces, gateCatchPieces, gateHookPieces, gateLeafPieces, gatePostPieces } from './kits/gates.ts';
import { Parts } from './parts.ts';
import { paletteMaterial } from './kits/palette.ts';
import { timberTexture } from './kits/timber.ts';
import { enableShadows, instanceModel, modelBounds } from './assets.ts';
import { Gate, HINGE_OFF, LATCH_GAP } from './gates.ts';
import { buildLandDressing } from './landDressing.ts';
import { standHedgeTrees } from './hedgeTrees.ts';
import { landTreeSpots, laneFieldTreeSpots } from './treeSpots.ts';
import { placementContext } from './farmPlacement.ts';
import { streamFor } from './propStreams.ts';
import { MODEL_TILE } from './tiledInstances.ts';
import { tileKey } from './tiles.ts';
import { roadNetwork } from './roads.ts';
import type { BuildContext, FarmLayout, FixedBox } from './buildContext.ts';
import type { FarPiece } from './hedgeFar.ts';
import type { GateParams } from './gates.ts';
import type { LandStretch } from './neighbourLand.ts';

/** Her land as the farm's layout has it, with its hedge stretches. */
type HerLand = NonNullable<ReturnType<typeof neighbourLandShape<NonNullable<FarmLayout['neighbourLand']>>>>;

/** m: the length of hedge drawn at a time where the lane's houses stood (#1520), a part of the big tiles (MODEL_TILE) the rest is in. */
const OWN_TILE = 6;

/** The height range of the ground along a stretch, sampled every few metres: [lowest, highest]. */
function groundRange(s: Pick<LandStretch, 'from' | 'to' | 'axis' | 'at'>, groundAt: (x: number, z: number) => number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let t = s.from; t <= s.to + 0.01; t += Math.max(1, Math.min(4, (s.to - s.from) / 8))) {
    const h = s.axis === 'x' ? groundAt(s.at, t) : groundAt(t, s.at);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return [lo, hi];
}

const LANE_GATE = { post: 0.12, hinge: HINGE_OFF, lift: 0.02 }; // m: its posts' half width, its hinge line off the post's face (its straps turn clear of it) and its leaf off the ground

/**
 * One of her field gates on the lane (#1492): the north one (`land.gate`) and the lane's into her yard field (laneFittingsProps.ts). A timber post each
 * side and one five-bar leaf hung on two hooks from the north post, shut at the start on the spring latch into its catch on the south one, that swings
 * in to the field (east). Opens like the others (E). Its posts and its leaf are a mesh a material. Returns the `Gate`.
 */
export function buildLaneFieldGate(
  { id, at: g, group, heights, fixedBox, gateParams, random }: {
    id: string, at: { x: number, z: number, width: number }, group: THREE.Group, heights: Pick<BuildContext['heights'], 'heightAt'>, fixedBox: FixedBox,
    gateParams?: GateParams, random: () => number,
  },
): Gate {
  const y = heights.heightAt(g.x, g.z);
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [128, 120, 108]), roughness: 0.95 });
  const post = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare'), roughness: 0.9 });
  const iron = paletteMaterial('castIron', { wear: 0.5 });
  const half = g.width / 2;
  const { post: P, hinge: off, lift } = LANE_GATE;
  const hinge = -half + P + off;
  const stand = new THREE.Group();
  stand.name = `gate:${id}`;
  stand.position.set(g.x, y, g.z);
  const posts = new Parts();
  for (const z of [-half, half]) {
    addPieces(posts, { post, cap: iron }, gatePostPieces('capped'), 0, 0, z);
    fixedBox(g.x, y + 0.7, g.z + z, 0.12, 0.95, 0.12);
  }
  addPieces(posts, { iron }, gateHookPieces('five-bar', off), 0, lift, hinge);
  addPieces(posts, { iron }, gateCatchPieces('five-bar', { post: P, side: -1 }), 0, lift, half);
  const postGroup = posts.build();
  postGroup.name = 'gatePosts';
  const leaf = addPieces(new Parts(), { wood, iron }, gateLeafPieces('five-bar', half - P - LATCH_GAP - hinge, { latch: -1 })).build(); // its latch on the lane's side
  leaf.name = 'gateLeaf';
  leaf.position.set(0, lift, hinge);
  stand.add(postGroup, leaf);
  group.add(stand);
  return new Gate({
    id,
    params: gateParams,
    x: g.x,
    z: g.z,
    open: false,
    pose: (a: number) => {
      leaf.rotation.y = a * (Math.PI / 2 - 0.08); // in to her field (east)
    },
    solid: fixedBox(g.x, y + 0.9, g.z, 0.1, 0.9, half - 0.1) ?? null,
  });
}

/** The gate swung open, for the look bench. */
export const LANE_GATE_POSES = [{
  name: 'open',
  pose(model: THREE.Object3D): void {
    const leaf = model.getObjectByName('gateLeaf');
    if (leaf) leaf.rotation.y = Math.PI / 2 - 0.08;
  },
}];

/** Builds her land: the far hedge strips and their colliders, the north field gate, the herd, the trees in her hedges, and her fields' gates, troughs and feeders. `c` is the props context (props.ts). Null on a farm without her land. */
export function buildNeighbourLand(
  c: BuildContext & { gateParams?: GateParams },
): { group: THREE.Group, gate: Gate, land: HerLand, hedgeSwap: HedgeSwap } | null {
  const { scene, layout, heights, fixedBox, models, random } = c;
  const land = neighbourLandShape(layout);
  if (!land) return null;
  const groundAt = (x: number, z: number): number => heights.heightAt(x, z);
  const group = new THREE.Group();
  group.name = 'neighbourLand';

  // Leafy blocks along each stretch, overlapping and turned as props.ts lays the farm's hedges, and a far strip for each from the same numbers.
  const hedge = models.hedge?.scene;
  if (!hedge) throw new TypeError('Her hedges need the hedge model');
  const hedgeSize = modelBounds(hedge).getSize(new THREE.Vector3());
  const T = layout.hedgeThickness;
  const blockReach = leafReach(hedge, hedgeSize);
  const H = land.hedge.height;
  const matrices: THREE.Matrix4[] = [];
  const ownMatrices: THREE.Matrix4[] = [];
  const farPieces: FarPiece[] = [];
  const ownRandom = streamFor('neighbourFrontHedge'); // for the hedge laid where the lane's houses stood (#1520), so nothing dealt after it moves
  for (const s of land.stretches) {
    const [dx, dz] = s.axis === 'x' ? [0, 1] : [1, 0];
    const pointAt = (t: number, across = 0): { x: number, z: number } => (s.axis === 'x' ? { x: s.at + across, z: s.from + t } : { x: s.from + t, z: s.at + across });
    const blocks: Array<{ t: number, x: number, z: number, top: number, width: number }> = [];
    // Leaves stay within the solid part and out of the gaps, ending at each gap's edge and running on to the corners (hedgeSolid.js, #829, #1123).
    for (const { t, across, width, tall, spin } of layLandStretch(s, { random: s.own ? ownRandom : random, blockReach, width: (r, a) => blockWidth(T, r, blockReach, a) })) {
      const { x, z } = pointAt(t, across);
      const y = groundAt(x, z) - 0.2;
      (s.own ? ownMatrices : matrices).push(matrixAt(x, y, z, spin, width / hedgeSize.x, (H / hedgeSize.y) * tall, width / hedgeSize.z));
      blocks.push({ t, x, z, top: y + H * tall * FAR_HEDGE_TOP, width: width * FAR_HEDGE_WIDTH });
    }
    blocks.forEach((b, i) => {
      const from = i ? (blocks[i - 1].t + b.t) / 2 : b.t - FAR_HEDGE_END;
      const to = i < blocks.length - 1 ? (blocks[i + 1].t + b.t) / 2 : b.t + FAR_HEDGE_END;
      const mid = pointAt((from + to) / 2);
      const a = pointAt(from);
      const e = pointAt(to);
      farPieces.push({
        x: b.x, z: b.z, cx: mid.x, cz: mid.z, along: [dx, dz], length: to - from, width: b.width, top: b.top, gap: i === 0, kind: 'hedge',
        groundA: groundAt(a.x, a.z), groundB: groundAt(e.x, e.z),
      });
    });
    const [lo, hi] = groundRange(s, groundAt);
    fixedBox(s.x, (lo + hi) / 2 + 1.1, s.z, s.hx, (hi - lo) / 2 + 1.1, s.hz);
  }
  const near = instanceModel(hedge, matrices, { castShadow: false }); // no shadows: hundreds of instances, as the farm's own hedges
  const far = buildFarHedges(farPieces, { tint: leafTint(hedge), name: 'neighbourHedgesFar' });
  // The hedge where the lane's houses stood is drawn a short length at a time, so by the lane only what is in front of you is (38,000 triangles behind you
  // otherwise); each length still swaps for its far strip with the big tile it is in.
  for (const mesh of [...instanceModel(hedge, ownMatrices, { castShadow: false, tileSize: OWN_TILE }).children]) {
    const { minX, maxX, minZ, maxZ } = mesh.userData.tile;
    const key = tileKey((minX + maxX) / 2, (minZ + maxZ) / 2, MODEL_TILE);
    const whole = far.children.find((f) => f.userData.tile.key === key);
    if (whole) mesh.userData.tile = whole.userData.tile;
    near.add(mesh);
  }
  scene.add(near, far); // straight into the scene as the farm's own are: a set piece is hidden beyond `setPieceDistance`, which would take her far strips with it
  const hedgeSwap = new HedgeSwap(near, far);

  if (!land.gate) throw new TypeError('Her land has no north field gate');
  const gate = buildLaneFieldGate({ ...c, id: 'northField', at: land.gate, group, gateParams: c.gateParams });
  group.add(buildHerd(land.cows, groundAt, 'neighbourHerd'));
  enableShadows(group); // the gate and the herd only: the hedges are in the scene, not here, and cast none
  scene.add(group);
  // In streams of their own, so nothing dealt above moves; the list of placed things reads the same (farmPlacement.ts).
  // The trees of the fields beside the lane go with hers in one call (#1515), so both are the same ash models and share their tiles' draws.
  const ctx = placementContext(layout, { fields: c.fields, heights });
  const beside = laneFieldTreeSpots(layout, c.fields, roadNetwork(layout), streamFor('laneFieldTrees'), ctx);
  standHedgeTrees(c, [...landTreeSpots(layout, streamFor('neighbourTrees'), ctx), ...beside], 'neighbourTrees');
  buildLandDressing(c);
  return { group, gate, land, hedgeSwap };
}
