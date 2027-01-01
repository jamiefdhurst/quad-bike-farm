// The verge of Back Lane (#686): cow parsley, nettles and dock between the tarmac and the hedge, where the lane's mower doesn't go. `vergePlants` is the pure
// placement (where each stands, which kind, how big); the three plants are the nature kit's weeds (#1422), and `buildVerge` puts them in the scene in
// tiles that the ground cover's draw distance hides.

import * as THREE from 'three';
import { sidePoint, hedgeOffset } from './laneHedges.ts';
import { matrixAt } from './tiledInstances.ts';
import { weedModels, weedMaterial } from './kits/nature.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { streamFor, skipDraws } from './propStreams.ts';
import type { BuildContext } from './buildContext.ts';
import type { Road } from './roads.ts';

/** One of the verge's weeds. */
export type VergeKind = 'parsley' | 'nettle' | 'dock';

/** A verge plant: its kind, which side of the road, how far along and out, its size and its turn. */
export interface VergePlant { kind: VergeKind; side: number; s: number; off: number; scale: number; yaw: number }

/** The road as the verge reads it. */
type VergeRoad = Pick<Road, 'halfWidth' | 'pavement' | 'verge' | 'bays' | 'samples' | 'length'>;

/** The cards' numbers as they are built: positions, uvs and vertex colours. */


export const VERGE_KINDS = { parsley: 0.45, nettle: 0.3, dock: 0.25 }; // the share of the verge each takes
export const VERGE_WORN = 0.05; // how worn the ground may be (laneGateways.ts `gatewayWorn`) where one still grows
export const VERGE_STEP = 1.5; // m along the road between plants on a side, on average

/** m from `road`'s edge that a passing place is kept clear of weeds on `side` at `s` m along: the bay's full width over its length, beside its tapered ends too, so who pulls in sees it whole, else 0. */
function bayAt(road: Pick<Road, 'bays'>, s: number, side: number): number {
  let w = 0;
  for (const b of road.bays ?? []) if (b.side === side && Math.abs(s - b.s) <= b.length / 2 + 0.5) w = Math.max(w, b.bay);
  return w;
}

/**
 * Where the verge plants go: [{ kind, side, s, off, scale, yaw }] down both sides, `off` m out from the middle, between the carriageway's edge (and the
 * grit beyond it) and a hedge's width short of the hedge. None on ground `worn(x, z)` bare (a gate's, #1747), and none where `skip(s, side)` says (a gate, the ford, a passing place's bay where the grit is).
 */
export function vergePlants(
  road: VergeRoad, random: () => number, skip: (s: number, side: number) => boolean = () => false, worn: (x: number, z: number) => number = () => 0,
): VergePlant[] {
  const out: VergePlant[] = [];
  for (const side of [1, -1]) {
    for (let s = 6; s < road.length - 6; s += VERGE_STEP * (0.5 + random())) {
      if (skip(s, side)) continue;
      const from = road.halfWidth + 0.35;
      const to = hedgeOffset(road, s, side) - 1.3; // a hedge block is up to 2.4 m through
      if (to <= from) continue;
      const pick = random();
      const kind: VergeKind = pick < VERGE_KINDS.parsley ? 'parsley' : pick < VERGE_KINDS.parsley + VERGE_KINDS.nettle ? 'nettle' : 'dock';
      // They crowd to the hedge's foot, thinner towards the road.
      const off = from + (to - from) * Math.sqrt(random());
      const plant = { kind, side, s, off, scale: 0.7 + random() * 0.7, yaw: random() * Math.PI * 2 };
      // None on a passing place's tarmac: dropped after its draws, so every other plant stands where it did (found testing #1236).
      if (off < road.halfWidth + bayAt(road, s, side) + 0.35) continue;
      const at = sidePoint(road, s, side, off);
      if (worn(at.x, at.z) <= VERGE_WORN) out.push(plant); // dropped after its draws too
    }
  }
  return out;
}

/** The leaf material: lit by the cards' own upward normals from either side (both windings are in the geometry), alpha-tested, tinted by vertex colour. */
/**
 * The numbers the verge's own three plants (their cards and textures) drew from a builder's stream before they came from the nature kit (#1422), still
 * drawn wherever they were made so everything built after stands where it stood.
 */
export const OLD_VERGE_DRAWS = 497;

/** The verge's three weeds from the nature kit (#1422), cut light as a lane stands thousands, in the order the verge has always made them. */
export const vergeWeeds = (): Array<[VergeKind, THREE.BufferGeometry]> => weedModels(streamFor('vergeWeeds'), ['parsley', 'nettle', 'dock'], { light: true });

/** Puts the verge plants of `road` in the scene as three tiled instance groups. `skip(s, side)` leaves a stretch bare, `worn(x, z)` a patch. Returns the groups. */
export function buildVerge(
  { scene, heights, random, drawDistance }: Pick<BuildContext, 'scene' | 'heights' | 'random' | 'drawDistance'>, road: VergeRoad, skip?: (s: number, side: number) => boolean, worn?: (x: number, z: number) => number,
): THREE.Object3D[] {
  const plants = vergePlants(road, random, skip, worn);
  skipDraws(random, OLD_VERGE_DRAWS);
  const groups: THREE.Object3D[] = [];
  for (const [kind, geometry] of vergeWeeds()) {
    const matrices = plants.filter((p) => p.kind === kind).map((p) => {
      const at = sidePoint(road, p.s, p.side, p.off);
      return matrixAt(at.x, heights.heightAt(at.x, at.z) - 0.02, at.z, p.yaw, p.scale);
    });
    if (!matrices.length) continue;
    const group = placeInNumbers({ geometry, material: weedMaterial(kind) }, matrices, { name: `lane-${kind}`, receiveShadow: false });
    scene.add(drawDistance.add(group, 'coverDistance'));
    groups.push(group);
  }
  return groups;
}
