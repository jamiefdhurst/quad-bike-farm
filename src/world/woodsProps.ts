// The things in the wood through the north gate (world/woods.ts): oaks, ash, birch and a dead oak with hazel and holly between the trunks
// you steer round, fallen logs across the Hollow Run and branches in the leaf litter, and the pond. The farm's own oaks (fieldOaks.ts), the nature
// kit's for the rest (#848); the logs are procedural.

import * as THREE from 'three';
import { modelBounds } from './assets.ts';
import { matrixAt, buildPond } from './hillProps.ts';
import { woodsPlants, TRUNK_RADIUS, type MixKind, type WoodsMixDeal } from './woods.ts';
import { buildConkers, WOOD_AUTUMN, WOOD_WINTER, type WoodKind } from './autumnView.ts';
import { ashModel, beechModel, birchModel, hazelModel, hollyModel, snagModel, farTreeModel, farShrubModel, plantMaterial as natureMaterial, type Tint } from './kits/nature.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { MODEL_TILE } from './tiledInstances.ts';
import { streamFor } from './propStreams.ts';
import { CONKERS_PER_TREE } from './autumn.ts';
import { buildTrail } from './trailProps.ts';
import { buildLogYardScenery } from './logYardProps.ts';
import { buildVeteranOak } from './landmarkProps.ts';
import { barkTexture, logEndTexture } from './neighbourTextures.ts';
import { plantMaterial, brambleLeafTexture, brambleGeometry } from './woodPlants.ts';
import { tiledInstances } from './tiledInstances.ts';
import { polygonEdges } from './polygons.ts';
import { modelScene } from './assets.ts';
import type { BuildContext } from './buildContext.ts';
import type { Random } from '../core/saveData.ts';
import type { Woods } from './woods.ts';
import { snowPlant } from './snowCoat.ts';
import { keepsFullFarOff } from './leafCutOut.ts';

/** The wood as world/woods.ts builds it. */
type Wood = NonNullable<Woods>;

/** Builds the wood's props and their colliders. `c` is the props context (props.ts). */
export function buildWoods(c: BuildContext): object {
  const { fields } = c;
  const woods = fields.woods;
  if (!woods) throw new TypeError('the farm has no wood'); // dealing its trees threw
  buildTrees(c, woods);
  buildLogs(c, woods);
  buildTrail(c, woods);
  if (woods.outline) buildEdgeScrub(c, woods);
  buildLogYardScenery(c); // the woodpile's lean-to and block, on every farm with the wood (the new farm's, #683)
  const oak = c.layout.woods?.oak; // the new farm's wood has one oak over the rest (#683)
  if (oak) {
    const tree = buildVeteranOak(c, { at: [oak.x, oak.z] });
    c.scene.add(tree, tree.userData.body);
  }
  if (woods.pond) buildPond(c, woods, () => false);
  return {};
}

/**
 * Oaks of all sizes with trunks you can't ride through, and between them the mix (#848): more oaks, ash, a birch stand, the beeches the layout asks for (none yet), the snag, and
 * hazel and holly where the bushes were. The oaks are the wood's frame cost, so each tile of them is drawn in full within `treeFullDistance` and as the
 * far oak (treeFar.ts) beyond, scattered with the farm's other oaks and bushes (scatter.ts); the mix's trees are the nature kit's, each with its far
 * version beyond `pieceFullDistance` (kits/inNumbers.ts). The first deal draws from the wood's stream as it always did, and the mix from its own.
 */
function buildTrees(c: BuildContext, woods: Wood): void {
  const { models, layout, heights, physics, RAPIER, random, anchors } = c;
  const mixRandom = streamFor('woodTrees');
  const { trees, bushes, mix } = woodsPlants(woods, layout, random, mixRandom);
  const mats: THREE.Matrix4[][] = [[], []];
  for (const [x, z, s] of trees) {
    const y = heights.heightAt(x, z);
    mats[random() < 0.5 ? 0 : 1].push(matrixAt(x, y - 0.15, z, random() * Math.PI * 2, s));
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2.5 * s, 0.32 * s).setTranslation(x, y + 2.5 * s, z));
    anchors.push({ x, y, z, r: 0.32 * s });
  }
  const moreOaks = (mix?.trees ?? []).filter((t) => t.kind === 'oak');
  for (const { x, z, s, yaw } of moreOaks) {
    const y = heights.heightAt(x, z);
    const r = TRUNK_RADIUS.oak * s;
    mats[mixRandom() < 0.5 ? 0 : 1].push(matrixAt(x, y - 0.15, z, yaw, s));
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2.5 * s, r).setTranslation(x, y + 2.5 * s, z));
    anchors.push({ x, y, z, r });
  }
  // Dealt fresh each load, so the map (hud/farmMap.ts) reads them from here: every tree of the canopy, the first deal's oaks first.
  woods.oaks = [...trees.map(([x, z, s]) => ({ x, z, s })), ...(mix?.trees ?? []).map(({ x, z, s }) => ({ x, z, s }))];
  c.scatter.oaks(mats); // with the farm's other oaks, the far oak beyond treeFullDistance (scatter.ts)
  if (c.autumn) buildConkers(c, woods, trees, CONKERS_PER_TREE, random);
  // The bush spots draw their turn and size from the wood's stream as they always did, whatever grows there now.
  const bushSize = modelBounds(modelScene(models, 'bush')).getSize(new THREE.Vector3());
  const spots = bushes.map(([x, z]) => ({ x, y: heights.heightAt(x, z), z, yaw: random() * Math.PI * 2, tall: 1.2 + random() * 1.4 }));
  if (!mix) {
    c.scatter.bushes(models, spots.map(({ x, y, z, yaw, tall }) => matrixAt(x, y - 0.2, z, yaw, tall / bushSize.y)));
    return;
  }
  // The conkers and the trees' shapes each from a stream of their own, so the trees come out the same in every season.
  if (c.autumn && moreOaks.length) buildConkers(c, woods, moreOaks.map(({ x, z, s }) => [x, z, s]), CONKERS_PER_TREE, streamFor('woodConkers'));
  buildMix(c, mix, spots, streamFor('woodTreeShapes'));
}

/** What each of the mix's kinds is drawn as: its models, how far its foot sinks, whether it casts a shadow, and its far version (a shrub's is lighter). */
interface MixKindLook { models: THREE.BufferGeometry[]; sink: number; shadow: boolean; far?: (geo: THREE.BufferGeometry) => THREE.BufferGeometry }

/**
 * The mix's trees and the hazel and holly at the bush spots (#848), each kind the nature kit's model in the plants' one material (two of ash, birch
 * and hazel, so a stand is not one tree over and over), placed in numbers with its far version, a trunk you can't ride through and one the winch can
 * hook. Their leaves are turned on an autumn day and dulled on a winter's one.
 */
function buildMix(c: BuildContext, mix: WoodsMixDeal, spots: Array<{ x: number, y: number, z: number, yaw: number, tall: number }>, random: () => number): void {
  const { scene, physics, RAPIER, anchors, heights } = c;
  const turned = c.autumn ? WOOD_AUTUMN : c.winter ? WOOD_WINTER : null;
  const leaf = (k: WoodKind): Tint => turned?.[k] ?? [1, 1, 1];
  const looks: Record<LookKind, MixKindLook> = {
    ash: { models: [ashModel(random, { leaf: leaf('ash') }), ashModel(random, { height: 16, leaf: leaf('ash') })], sink: 0.2, shadow: true },
    beech: { models: [beechModel(random, { leaf: leaf('beech') })], sink: 0.2, shadow: true },
    birch: { models: [birchModel(random, { height: 12, mature: true, leaf: leaf('birch') }), birchModel(random, { height: 11, mature: true, leaf: leaf('birch') })], sink: 0.1, shadow: true },
    snag: { models: [snagModel(random)], sink: 0.2, shadow: true },
    hazel: { models: [hazelModel(random, { leaf: leaf('hazel') }), hazelModel(random, { height: 4, leaf: leaf('hazel') })], sink: 0.1, shadow: false, far: farShrubModel },
    holly: { models: [hollyModel(random, { leaf: leaf('holly') })], sink: 0.1, shadow: false, far: farShrubModel },
  };
  const placed = new Map<LookKind, THREE.Matrix4[][]>();
  const put = (kind: LookKind, x: number, z: number, yaw: number, s: number, y = heights.heightAt(x, z)): void => {
    const look = looks[kind];
    let lists = placed.get(kind);
    if (!lists) placed.set(kind, (lists = look.models.map(() => [])));
    lists[look.models.length > 1 && random() < 0.5 ? 1 : 0].push(matrixAt(x, y - look.sink * s, z, yaw, s));
    const r = TRUNK_RADIUS[kind] * s;
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2.5 * s, r).setTranslation(x, y + 2.5 * s, z));
    anchors.push({ x, y, z, r });
  };
  for (const t of mix.trees) if (t.kind !== 'oak') put(t.kind, t.x, t.z, t.yaw, t.s);
  spots.forEach((p, i) => {
    const kind = mix.bushKinds[i];
    if (kind) put(kind, p.x, p.z, p.yaw, 0.7 + ((p.tall - 1.2) / 1.4) * 0.4, p.y); // the bush's 1.2 to 2.6 m as a hazel or holly of 0.7 to 1.1 of its size
  });
  const material = keepsFullFarOff(natureMaterial());
  const group = new THREE.Group();
  group.name = 'woodTrees';
  for (const [kind, lists] of placed) {
    const look = looks[kind];
    look.models.forEach((geometry, i) => {
      if (!lists[i].length) return;
      group.add(placeInNumbers({ geometry, material }, lists[i], {
        name: `wood-${kind}`, tileSize: MODEL_TILE, castShadow: look.shadow, far: { geometry: (look.far ?? farTreeModel)(geometry), material },
      }));
    });
  }
  scene.add(group);
}

/** The kinds the mix draws from the nature kit: its trees but the oaks (fieldOaks.ts), and the hazel and holly at the bush spots. */
type LookKind = Exclude<MixKind, 'oak'> | 'hazel' | 'holly';

/** How far apart along the wood's hedges the edge scrub stands, how far in from the hedge's line it stands, and how far it keeps from a gate. */
const EDGE_EVERY = 2.2;
const EDGE_IN = [1.1, 3.4];
const EDGE_GATE_CLEAR = 5.5;

/**
 * Where the thorn and bramble edge goes along the wood's outline, as { x, z, bramble } (a clump of bramble, else a thorn bush): a spot every ~2 m along every
 * hedge, 1 to 3.4 m in from it, none within 5.5 m of a gate (the Wet Meadow's and Back Lane's) or 3 m of the lead-in, the Run or the Trail, or the pond. Pure.
 */
export function edgeScrubSpots(
  woods: Pick<Wood, 'outline' | 'inWoods' | 'trackDistance' | 'halfWidth' | 'waterAt'>, gates: readonly { x: number, z?: number | null }[], random: Random,
): { x: number, z: number, bramble: boolean }[] {
  const spots: { x: number, z: number, bramble: boolean }[] = [];
  if (!woods.outline) throw new TypeError('the wood has no outline'); // walking its edges threw
  const edges = polygonEdges(woods.outline);
  for (const e of edges) {
    // The way in: whichever side of the edge's own normal is inside the wood.
    const mx = (e.x1 + e.x2) / 2;
    const mz = (e.z1 + e.z2) / 2;
    const sign = woods.inWoods(mx - e.dz * 0.5, mz + e.dx * 0.5) ? 1 : -1;
    const nx = -e.dz * sign;
    const nz = e.dx * sign;
    for (let s = EDGE_EVERY / 2; s < e.length; s += EDGE_EVERY * (0.7 + random() * 0.6)) {
      const inward = EDGE_IN[0] + random() * (EDGE_IN[1] - EDGE_IN[0]);
      const x = e.x1 + e.dx * s + nx * inward;
      const z = e.z1 + e.dz * s + nz * inward;
      if (!woods.inWoods(x, z, 0.8)) continue;
      if (gates.some((g) => Math.hypot(g.x - x, Number(g.z) - z) < EDGE_GATE_CLEAR)) continue; // a gate with no z: as the JavaScript read it, null as 0
      if (woods.trackDistance(x, z) < woods.halfWidth + 3 || woods.waterAt(x, z) > 0) continue;
      spots.push({ x, z, bramble: random() < 0.6 });
    }
  }
  return spots;
}

/** How far apart the thorn thickening the wood's arable sides stands (#848), and how far in from the hedge's line. */
const ARABLE_EVERY = 2.6;
const ARABLE_IN = [1.0, 4.5];

/**
 * Where the thorn goes that thickens the wood's sides against arable fields (#848), as { x, z }: along each boundary between the wood and a field
 * `kinds` calls arable, a spot every ~2.6 m, 1 to 4.5 m in, none within 5.5 m of a gate or 3 m of a track or the water, between the edge's own. Pure.
 */
export function arableThornSpots(
  woods: Pick<Wood, 'inWoods' | 'trackDistance' | 'halfWidth' | 'waterAt'>, boundaries: ReadonlyArray<{ points: number[][], between?: string[] | null }>,
  kinds: Record<string, string | undefined>, gates: readonly { x: number, z?: number | null }[], random: () => number,
): { x: number, z: number }[] {
  const out: { x: number, z: number }[] = [];
  for (const b of boundaries) {
    const other = b.between?.find((k) => k !== 'wood');
    if (!b.between?.includes('wood') || other === undefined || kinds[other] !== 'arable') continue;
    for (let i = 0; i + 1 < b.points.length; i++) {
      const [ax, az] = b.points[i];
      const [bx, bz] = b.points[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const dx = (bx - ax) / len;
      const dz = (bz - az) / len;
      const sign = woods.inWoods((ax + bx) / 2 - dz * 2, (az + bz) / 2 + dx * 2) ? 1 : -1; // the wood's side of the line
      for (let s = ARABLE_EVERY / 2; s < len; s += ARABLE_EVERY * (0.75 + random() * 0.5)) {
        const inward = ARABLE_IN[0] + random() * (ARABLE_IN[1] - ARABLE_IN[0]);
        const x = ax + dx * s - dz * sign * inward;
        const z = az + dz * s + dx * sign * inward;
        if (!woods.inWoods(x, z, 0.8)) continue;
        if (gates.some((g) => Math.hypot(g.x - x, Number(g.z) - z) < EDGE_GATE_CLEAR)) continue;
        if (woods.trackDistance(x, z) < woods.halfWidth + 3 || woods.waterAt(x, z) > 0) continue;
        out.push({ x, z });
      }
    }
  }
  return out;
}

/** The thorn and bramble edge (#683): against the hedges, the thorn and bramble that close a wood's edge so the middle stays open in glades. Brambles are the trail's, textured (woodPlants.ts); thorns are the farm's bush, larger. */
function buildEdgeScrub(c: BuildContext, woods: Wood): void {
  const { scene, models, heights, random, drawDistance, autumn } = c;
  const w = c.layout.woods;
  const spots = edgeScrubSpots(woods, [w.gate, w.backLane].filter(Boolean), random);
  // The sides against the arable thickened with more thorn (#848), from a stream of their own so the edge's own stand where they did.
  const more = streamFor('woodThorns');
  const bushHeight = modelBounds(modelScene(models, 'bush')).getSize(new THREE.Vector3()).y;
  const thick = arableThornSpots(woods, c.layout.boundaries, c.fields.kinds, [w.gate, w.backLane].filter(Boolean), more)
    .map(({ x, z }) => matrixAt(x, heights.heightAt(x, z) - 0.25, z, more() * Math.PI * 2, (1.6 + more() * 1.2) / bushHeight));
  c.scatter.bushes(models, thick, { castShadow: false });
  const brambles: THREE.Matrix4[] = [];
  const thorns: THREE.Matrix4[] = [];
  const bushSize = modelBounds(modelScene(models, 'bush')).getSize(new THREE.Vector3());
  for (const { x, z, bramble } of spots) {
    const y = heights.heightAt(x, z);
    if (bramble) {
      const s = 1.3 + random() * 0.9;
      brambles.push(matrixAt(x, y - 0.04, z, random() * Math.PI * 2, s, s * (0.9 + random() * 0.5), s));
    } else thorns.push(matrixAt(x, y - 0.25, z, random() * Math.PI * 2, (1.6 + random() * 1.2) / bushSize.y));
  }
  c.scatter.bushes(models, thorns);
  const material = snowPlant(plantMaterial(brambleLeafTexture(random)));
  for (const turn of autumn ? [0.3, 0.75] : [0, 0.2]) {
    const mine = brambles.filter((_, i) => (i % 2 === 0) === (turn < 0.5));
    if (mine.length) scene.add(drawDistance.add(tiledInstances(brambleGeometry(random, { autumn, turn }), material, mine, { name: 'edgeBrambles' }), 'roughDistance'));
  }
}

/** Fallen logs: the chicane across the circuit and the dead branches lying off it, each with a box you bump into. Few enough for a mesh apiece. */
function buildLogs({ scene, heights, fixedBox, random }: Pick<BuildContext, 'scene' | 'heights' | 'fixedBox' | 'random'>, woods: Wood): void {
  const bark = new THREE.MeshStandardMaterial({ map: barkTexture(random), roughness: 1 }); // the hop log's bark and sawn ends (trailProps.ts), #738's part of the logs
  const cut = new THREE.MeshStandardMaterial({ map: logEndTexture(random), roughness: 0.9 });
  const group = new THREE.Group();
  group.name = 'logs';
  for (const l of [...woods.logs, ...woods.deadwood]) {
    const y = heights.heightAt(l.x, l.z);
    const log = new THREE.Group();
    log.position.set(l.x, y + l.r * 0.85, l.z);
    log.rotation.y = l.yaw;
    const trunkGeometry = new THREE.CylinderGeometry(l.r, l.r * 1.12, l.len, 14, 6);
    const uv = trunkGeometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * Math.max(1, l.len / 1.1)); // the bark's grain runs along the log, repeated over its length
    // No log grows straight (#738): each bows sideways along its length, its own way from where it lies, so no stream's draws move.
    const bow = l.len * 0.035 * Math.sin(l.x * 12.9898 + l.z * 78.233);
    const sideways = (y: number): number => bow * Math.sin(Math.PI * (y / l.len + 0.5));
    const pos = trunkGeometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + sideways(pos.getY(i)));
    trunkGeometry.computeVertexNormals();
    const trunk = new THREE.Mesh(trunkGeometry, bark);
    trunk.rotation.z = Math.PI / 2;
    log.add(trunk);
    for (const end of [-1, 1]) {
      const face = new THREE.Mesh(new THREE.CircleGeometry(l.r * (end < 0 ? 1.12 : 1) * 0.96, 14), cut);
      face.position.x = (end * l.len) / 2 + end * 0.002;
      face.rotation.y = end * (Math.PI / 2);
      log.add(face);
    }
    // A couple of snapped-off stubs where the branches were.
    for (const [at, ang] of [[-0.25, 0.9], [0.2, -1.1]]) {
      const stub = new THREE.Mesh(new THREE.CylinderGeometry(l.r * 0.22, l.r * 0.3, l.r * 1.6, 5), bark);
      stub.position.set(at * l.len, l.r * 0.55, sideways(-at * l.len)); // on the bowed trunk, where it bends to
      stub.rotation.x = ang;
      log.add(stub);
    }
    group.add(log);
    fixedBox(l.x, y + l.r, l.z, l.len / 2, l.r, l.r, l.yaw);
  }
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  scene.add(group);
}
