// The hedgerow trees near enough to be looked at, stood from one set of species and shapes (#1490, `HEDGE_TREES` in treeSpots.ts): the farm's own two
// oaks through the scatter (scatter.ts), so theirs are the same batches as every other oak's, and the nature kit's ash in two shapes placed in numbers
// with its far version. Each sort is a model drawn out in proportion, so eight of them cost what four models do. The neighbour's hedges are the first
// to take them; any hedge can, by handing its spots (`HedgeTreeSpot`) here.

import * as THREE from 'three';
import { HEDGE_TREES, OAK_LEAN, type HedgeTreeSpot } from './treeSpots.ts';
import { matrixAt } from './tiledInstances.ts';
import { farTreeModel, hedgeAshModel, treeLeafMaterial } from './kits/nature.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { swayMaterials } from '../effects/windSway.ts';
import { streamFor } from './propStreams.ts';
import type { BuildContext } from './buildContext.ts';

/** What the ash is made to, metres, by which of its two shapes: `HEDGE_TREES` draws each out further. */
const ASH_HEIGHT = { ashA: 15, ashB: 14 } as const;
const OAK_SINK = 0.15; // m a scaled oak stands into the ground, as the farm's own do
const HEDGE_FAR = { keep: 2, grow: 1.35 }; // half its leaves, a little bigger: alone against the sky, one in four doubled in size showed as it changed
const ASH_TILE = 240; // m: they stand far apart along the hedges, so a model's own 60 m tiles would be a draw for each tree
const ASH_SINK = 0.2; // m at a scale of 1, as the wood's ash stands

/** What standing the trees takes of the props' context. */
type TreeContext = Pick<BuildContext, 'scene' | 'heights' | 'physics' | 'RAPIER' | 'anchors' | 'models' | 'scatter'>;

/** Stands `spots`, each with a trunk you can't ride through and the winch can hook. The ashes go in a group called `name`, in the scene. */
export function standHedgeTrees(c: TreeContext, spots: readonly HedgeTreeSpot[], name: string): THREE.Group {
  const { scene, heights, physics, RAPIER, anchors } = c;
  const oaks: [THREE.Matrix4[], THREE.Matrix4[]] = [[], []];
  const ashes: Record<keyof typeof ASH_HEIGHT, THREE.Matrix4[]> = { ashA: [], ashB: [] };
  for (const { x, z, sort, s, yaw } of spots) {
    const tree = HEDGE_TREES[sort];
    const y = heights.heightAt(x, z);
    const across = tree.wide * s;
    if (tree.model === 'oakA' || tree.model === 'oakB') {
      const v = tree.model === 'oakA' ? 0 : 1;
      // The model's origin, its trunk's lean turned with it and taken off, so the trunk stands on the hedge's line (as `hedgeOakSpots`, #1448).
      const [lx, lz] = OAK_LEAN[v];
      const ox = x - (lx * Math.cos(yaw) + lz * Math.sin(yaw)) * across;
      const oz = z - (-lx * Math.sin(yaw) + lz * Math.cos(yaw)) * across;
      oaks[v].push(matrixAt(ox, y - OAK_SINK, oz, yaw, across, tree.tall * s, across));
    } else ashes[tree.model].push(matrixAt(x, y - ASH_SINK * s, z, yaw, across, tree.tall * s, across));
    const r = tree.trunk * across;
    const half = 2.5 * s;
    physics.createCollider(RAPIER.ColliderDesc.cylinder(half, r).setTranslation(x, y + half, z));
    anchors.push({ x, y, z, r });
  }
  c.scatter.oaks(c.models, oaks);

  const random = streamFor('hedgeTreeShapes');
  const material = treeLeafMaterial('ash'); // the season turns it with the lone ash's (autumnView.ts)
  const group = new THREE.Group();
  group.name = name;
  for (const kind of ['ashA', 'ashB'] as const) {
    const geometry = hedgeAshModel(random, { height: ASH_HEIGHT[kind] }); // both drawn whatever is placed, so one shape's spots don't change the other's
    if (!ashes[kind].length) continue;
    group.add(placeInNumbers({ geometry, material }, ashes[kind], { name: `${name}-${kind}`, tileSize: ASH_TILE, castShadow: true, far: { geometry: farTreeModel(geometry, HEDGE_FAR), material } }));
  }
  swayMaterials(group, 'tree', 8); // over the height the oaks and the landmark trees lean by, as the lone ash shares the material
  scene.add(group);
  return group;
}
