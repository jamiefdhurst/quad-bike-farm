// What makes the lane one other people use (#687): the pair of cottages on its east side with their gardens and front wall, one more field
// gateway in her hedge, a grit bin on the outside of the northern bend, and at the end of our drive a postbox on its post and a bin stand. Where each goes is
// `layout.laneFittings` (layout.js `laneFittingsLayout`); the cottages are the village's (villageBuildings.ts `buildCottage`, villageKit.ts) turned to face the lane.

import * as THREE from 'three';
import { roadNetwork } from './roads.ts';
import { bendBins } from './aRoadFittings.ts';
import { makeVillageMaterials } from './villageMaterials.ts';
import { buildCottage } from './villageBuildings.ts';
import { gateLeaf, gatePost } from './kits/gates.ts';
import { timberTexture } from './kits/timber.ts';
import { worldBox } from './outbuildingProps.ts';
import { stoneTexture } from './kits/stone.ts';
import * as furniture from './roadFurniture.ts';
import { groundDisc } from './landmarkProps.ts';
import { wornEarthTexture } from './landmarkTextures.ts';
import { streamFor } from './propStreams.ts';
import { cottagePlans, cottageBoxes, frontWallRuns, FRONT_WALL } from './lanePlaces.ts';
import type { BuildContext } from './buildContext.ts';

// Where the cottages, their garden hedges and their front wall stand: pure, so the farm's list of placed things reads the same (#1228).
export { cottagePlans, cottageBoxes, COTTAGE_FRONT, type CottagePlan, type CottageBox } from './lanePlaces.ts';

const SINK = 0.04; // m a post stands into the ground

/**
 * The worn patch in front of the bin stand (#1474), where the bins are wheeled out to the lane: an ellipse of the landmark kit's worn earth, its
 * centre `dx` east and `dz` south of the stand's, `rx` by `rz` m. It keeps to the wedge of grass between the stand's front and the bellmouth's
 * tarmac, which narrows to the north, so it sits towards the stand's south end, in front of the green and the black bin.
 */
export const BIN_STAND_PATCH = { dx: 0.7, dz: 0.3, rx: 0.45, rz: 0.85 }; // from under the deck's front edge

/** Builds the lane's fittings. `c` is the props context (props.ts). Null on a farm without them. */
export function buildLaneFittings(c: BuildContext): { group: THREE.Group } | null {
  const { scene, layout, heights, fixedBox, random } = c;
  const F = layout.laneFittings;
  if (!F) return null;
  const group = new THREE.Group();
  group.name = 'laneCottages';
  const at = (obj: THREE.Object3D, x: number, z: number, yaw: number, sink = SINK): THREE.Object3D => {
    obj.position.set(x, heights.heightAt(x, z) - sink, z);
    obj.rotation.y = yaw;
    group.add(obj);
    return obj;
  };

  // The cottages, built with the village's kit and materials, and one wall of drystone across the front of their plot with a gap at each path.
  const plans = cottagePlans(F.cottages);
  const M = makeVillageMaterials(random, { doorColours: plans.map((b) => b.door), renders: plans.filter((b) => b.paint).map((b) => b.paint) });
  const depth = F.cottages.gardenDepth;
  const ctx = { root: group, S: { gardenDepth: () => depth }, M, heights, fixedBox: () => {}, random, groups: [], night: [] }; // its colliders are cottageBoxes
  plans.forEach((b, i) => {
    buildCottage(ctx, b, i, { hollow: true });
    const y = heights.heightAt(b.x, b.z);
    for (const q of cottageBoxes(b, depth)) fixedBox(q.x, y + q.h / 2, q.z, q.hx, q.h / 2 + 0.3, q.hz);
  });
  const stone = new THREE.MeshStandardMaterial({ map: stoneTexture(random), roughness: 0.95 });
  const frontX = F.cottages.minX + FRONT_WALL.in;
  for (const [z0, z1] of frontWallRuns(F.cottages, plans)) {
    const len = z1 - z0;
    const y = heights.heightAt(frontX, (z0 + z1) / 2);
    const wall = new THREE.Mesh(worldBox(0.45, 0.95, len, 1), stone);
    wall.position.set(frontX, y + 0.4, (z0 + z1) / 2);
    group.add(wall);
    const coping = new THREE.Mesh(worldBox(0.55, 0.1, len + 0.06, 1), stone);
    coping.position.set(frontX, y + 0.93, (z0 + z1) / 2);
    group.add(coping);
    fixedBox(frontX, y + 0.5, (z0 + z1) / 2, FRONT_WALL.half, 0.55, len / 2);
  }

  // One more field gateway in her hedge (none at the small farm's track, which is open, #1082): a timber post each side and a shut five-bar leaf between, the leaf hung from the south post.
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [128, 120, 108]), roughness: 0.95 });
  const postWood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare'), roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x24282a, metalness: 0.6, roughness: 0.5 });
  for (const g of F.gateways) {
    const y = heights.heightAt(g.x, g.z);
    const half = g.width / 2;
    for (const dz of [-half, half]) {
      const post = gatePost('capped', { post: postWood, cap: iron });
      post.position.set(g.x, y, g.z + dz);
      group.add(post);
      fixedBox(g.x, y + 0.7, g.z + dz, 0.12, 0.95, 0.12);
    }
    const leaf = gateLeaf('five-bar', g.width - 0.34, { wood, iron });
    leaf.position.set(g.x, y + 0.02, g.z - half + 0.15);
    group.add(leaf);
    fixedBox(g.x, y + 0.9, g.z, 0.1, 0.9, half - 0.1);
  }

  // A grit bin on the outside of the northern bend, facing the road.
  const lane = roadNetwork(layout).road('lane');
  if (!lane) throw new TypeError('The lane\'s fittings need the lane');
  for (const b of bendBins(lane, F.gritBins.map((p) => [p.x, p.z]))) {
    at(furniture.buildGritBin(), b.x, b.z, b.yaw, 0);
    fixedBox(b.x, heights.heightAt(b.x, b.z) + 0.35, b.z, 0.5, 0.35, 0.32, b.yaw);
  }

  // The postbox on its post and the bin stand, at the end of our drive, facing the lane.
  const face = Math.PI / 2; // looking east, to the lane
  at(furniture.buildPostbox(random), F.postbox.x, F.postbox.z, face);
  fixedBox(F.postbox.x, heights.heightAt(F.postbox.x, F.postbox.z) + 1, F.postbox.z, 0.1, 1.1, 0.1);
  at(furniture.buildBinStand(random), F.binStand.x, F.binStand.z, face, 0);
  fixedBox(F.binStand.x, heights.heightAt(F.binStand.x, F.binStand.z) + 0.5, F.binStand.z, 0.4, 0.5, 0.9);
  const patch = { x: F.binStand.x + BIN_STAND_PATCH.dx, z: F.binStand.z + BIN_STAND_PATCH.dz };
  const worn = groundDisc(heights, { ...patch, y: heights.heightAt(patch.x, patch.z) }, BIN_STAND_PATCH.rx, BIN_STAND_PATCH.rz,
    wornEarthTexture(streamFor('bin stand worn patch'), { bare: true }), { segs: 20 });
  worn.name = 'binStandWorn';
  group.add(worn);
  scene.add(group);
  return { group };
}
