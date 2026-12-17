// Back Lane drawn beyond its tarmac (#686): the tall hedge down each side with a collider along it, in leafy blocks near and plain strips far
// (hedgeFar.ts, as the farm's and the neighbour's), and a field gate in the inner hedge across from each of the farm's gateways. The road itself is drawn by
// props.js with the one road mesh builder; where the hedges stand and where they break is laneHedges.js. Passing places push the hedge back. The gates,
// signs, drains and the ford are a set piece to each stretch of road, so each is left out by distance with its stretch (#1018).

import * as THREE from 'three';
import { roadNetwork, type Road, type RoadSample } from './roads.ts';
import { laneHedgeRuns, laneTrees, hedgeOffset, sidePoint, laneGates, laneGaps, laneStile, GATE_HALF } from './laneHedges.ts';
import { laneSigns, laneGrates, sAlong, footpathSide } from './laneSigns.ts';
import * as kit from './roadSigns.js';
import { leafReach } from './hedgeSolid.ts';
import { layLaneHedge } from './hedgeLay.ts';
import { buildFarHedges, HedgeSwap, leafTint, FAR_HEDGE_TOP, FAR_HEDGE_WIDTH, FAR_HEDGE_END } from './hedgeFar.ts';
import { matrixAt } from './hillProps.ts';
import { gateLeaf, gatePost } from './kits/gates.ts';
import { timberTexture } from './kits/timber.ts';
import { instanceModel, modelBounds, modelScene } from './assets.ts';
import { roadStrip, washTexture } from './roadMesh.js';
import { buildVerge } from './laneVerge.ts';
import { concreteTexture } from './kits/concrete.ts';
import { stoneTexture } from './kits/stone.ts';
import { buildDrainGrate } from './kits/ground.ts';
import type { HedgeRun } from './laneHedges.ts';
import type { FarPiece } from './hedgeFar.ts';
import type { BuildContext } from './buildContext.ts';

type GroupAt = (s: number) => THREE.Group;

export const LANE_HEDGE_HEIGHT = 2.5; // m: a tall hedge on a single-track lane, taller than the farm's
export { GATE_HALF, FORD_OPEN, STILE_HALF, MOOR_SIDE, BRIDLE_GATE_OFFSET, BRIDLE_HALF, laneGates, moorStretch, laneGaps } from './laneHedges.ts'; // where the hedge breaks: pure, so the farm's list of placed things can read it (farmPlacement.js, #1187)

function buildGate(road: Road, g: { s: number, side: number }, c: BuildContext, group: THREE.Group, points: RoadSample[]): void {
  const { heights, fixedBox, random } = c;
  const off = hedgeOffset(road, g.s, g.side);
  const mid = sidePoint(road, g.s, g.side, off);
  const yaw = Math.atan2(mid.tx, mid.tz); // the leaf lies along +z: turn it to lie along the road
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [128, 120, 108]), roughness: 0.95 });
  const post = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare'), roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x24282a, metalness: 0.6, roughness: 0.5 });
  const along = (d: number) => ({ x: mid.x + mid.tx * d, z: mid.z + mid.tz * d });
  for (const d of [-GATE_HALF + 0.1, GATE_HALF - 0.1]) {
    const q = along(d);
    const py = heights.heightAt(q.x, q.z);
    const p = gatePost('capped', { post, cap: iron });
    p.position.set(q.x, py, q.z);
    p.rotation.y = yaw;
    group.add(p);
    fixedBox(q.x, py + 0.7, q.z, 0.12, 0.95, 0.12, yaw);
  }
  // Mud and gravel washed out across the gateway onto the road, from the tarmac to a metre past the gate.
  const wash = washTexture({ seed: 21 + Math.round(g.s) });
  wash.wrapS = wash.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.MeshStandardMaterial({ map: wash, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const inner = road.halfWidth - 0.3;
  const outer = off + 1.6;
  const [a, b] = g.side > 0 ? [-outer, -inner] : [inner, outer]; // roadStrip's offsets run the other way round from sidePoint's sides
  for (const m of roadStrip({ samples: points, heights }, a, b, 0.07, mat, { from: Math.floor(g.s - GATE_HALF - 0.5), to: Math.ceil(g.s + GATE_HALF + 0.5), cols: 4 })) {
    m.renderOrder = 2;
    // The strip's own uv repeats every 4 m along the road; the wash is one patch, its edges fading at the ends too, so it takes 0..1 along its length.
    const uv = m.geometry.getAttribute('uv');
    const rows = uv.count / 4;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), Math.floor(i / 4) / Math.max(1, rows - 1));
    group.add(m);
  }
  // Hung from the hinge post and swung open back along the hedge, as a gate left open for the tractor.
  const hinge = along(-GATE_HALF + 0.25);
  const pivot = new THREE.Group();
  pivot.position.set(hinge.x - mid.tz * g.side * 0.0, heights.heightAt(hinge.x, hinge.z) + 0.02, hinge.z);
  pivot.rotation.y = yaw;
  const leaf = gateLeaf('five-bar', 2 * GATE_HALF - 0.5, { wood, iron });
  const swing = new THREE.Group();
  swing.add(leaf);
  swing.rotation.y = g.side * 1.35;
  pivot.add(swing);
  group.add(pivot);
}

/** What each kind of sign is made with: a builder, and how high it stands off the verge's ground. */
const SIGN_MAKERS: Partial<Record<string, () => THREE.Object3D>> = {
  singleTrack: () => kit.buildSingleTrackSign(),
  nationalLimit: () => kit.buildNationalLimitSign(),
  passingPlace: () => kit.buildPassingPlaceSign(),
  bends: () => kit.buildBendsSign(),
  chevron: () => kit.buildChevronBoard(),
  ford: () => kit.buildFordSign(),
};

/** Puts every sign, the gauge, the fingerpost and the stile where laneSigns.js says, each into the group `groupAt(s)` gives for its place along the road. */
function buildFurniture(road: Road, c: BuildContext, groupAt: GroupAt): void {
  const { heights, fixedBox, random } = c;
  const proto: Partial<Record<string, THREE.Object3D>> = {};
  const place = (obj: THREE.Object3D, s: number, side: number, offset: number, yaw: number) => {
    const p = sidePoint(road, s, side, offset);
    obj.position.set(p.x, heights.heightAt(p.x, p.z), p.z);
    obj.rotation.y = yaw;
    groupAt(s).add(obj);
    return p;
  };
  for (const sg of laneSigns(road)) {
    if (sg.kind === 'fingerpost') continue; // placed with the stile below
    const off = hedgeOffset(road, sg.s, sg.side) - 1.3;
    const t = pointAtTangent(road, sg.s);
    // A sign faces the traffic that reads it: back along the way they come, or across the road for a chevron or the gauge.
    const toward = sg.facing === 0 ? { x: -t.tz * sg.side, z: t.tx * sg.side } : { x: -t.tx * sg.facing, z: -t.tz * sg.facing };
    const yaw = Math.atan2(toward.x, toward.z);
    const make = sg.kind === 'gauge' ? () => kit.buildDepthGauge(random) : SIGN_MAKERS[sg.kind];
    const obj = (proto[sg.kind] ??= made(make, sg.kind)).clone();
    const p = place(obj, sg.s, sg.side, sg.kind === 'gauge' ? road.halfWidth + 0.9 : off, yaw);
    fixedBox(p.x, heights.heightAt(p.x, p.z) + 1, p.z, 0.07, 1.1, 0.07);
  }
  const grate = buildDrainGrate();
  for (const g of laneGrates(road)) {
    const p = sidePoint(road, g.s, g.side, road.halfWidth - 0.3);
    const m = grate.clone();
    m.position.set(p.x, heights.heightAt(p.x, p.z) + 0.062, p.z);
    m.rotation.y = Math.atan2(-p.tz, p.tx);
    groupAt(g.s).add(m);
  }
  if (road.footpath) {
    const s = sAlong(road, road.footpath.at[0], road.footpath.at[1]);
    const side = footpathSide(road);
    const dir = { x: road.footpath.to[0] - road.footpath.at[0], z: road.footpath.to[1] - road.footpath.at[1] };
    const post = place(kit.buildFingerpost(random), s - 3, side, road.halfWidth + 0.8, Math.atan2(-dir.z, dir.x));
    fixedBox(post.x, heights.heightAt(post.x, post.z) + 1, post.z, 0.1, 1.1, 0.1);
  }
  // The stile, shut to anything on wheels by one box, its steps inside it: across the hedge's whole gap where hedge runs up to it, else its own posts and
  // rail (#1017, laneHedges.js `laneStile`). On foot it is shut too, until stiles are climbed (#709).
  const stile = laneStile(road, (x, z) => heights.heightAt(x, z));
  if (stile) {
    place(kit.buildStile(random), stile.s, stile.side, hedgeOffset(road, stile.s, stile.side), stile.yaw);
    const b = stile.box;
    fixedBox(b.x, b.y, b.z, b.hx, b.hy, b.hz, b.turn);
  }
}

function pointAtTangent(road: Road, s: number): { tx: number, tz: number } {
  const p = sidePoint(road, s, 1, 0);
  return { tx: p.tx, tz: p.tz };
}

/**
 * The ford's concrete bed laid over the road for 11 m, a band of dressed stone laid along each edge of it (a low kerb of blocks, the way a ford is lined), and the
 * depth gauge and the warning signs are with the other furniture. The water is the stream's own (hillProps.ts).
 */
function buildFord(road: Road, c: BuildContext, groupAt: GroupAt, points: RoadSample[]): void {
  const { heights, random } = c;
  if (!road.ford) return;
  const s = sAlong(road, road.ford.at[0], road.ford.at[1]);
  const group = groupAt(s);
  const mat = new THREE.MeshStandardMaterial({ map: concreteTexture(random, 'poured'), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const ctx = { samples: points, heights };
  for (const m of roadStrip(ctx, -road.halfWidth - 0.3, road.halfWidth + 0.3, 0.08, mat, { from: Math.floor(s - 6), to: Math.ceil(s + 6), uv: 1, cols: 3 })) group.add(m);
  // The kerb: blocks 0.5 by 0.3 m and 0.22 m high, on each side, each a little different in length, partly sunk.
  const stone = new THREE.MeshStandardMaterial({ map: stoneTexture(random), roughness: 0.95 });
  const blocks: THREE.Matrix4[] = [];
  for (const side of [1, -1]) {
    for (let d = -5.4; d <= 5.4; d += 0.62) {
      const p = sidePoint(road, s + d, side, road.halfWidth + 0.38);
      const yaw = Math.atan2(-p.tz, p.tx);
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + (random() - 0.5) * 0.1);
      const long = 0.5 + random() * 0.1;
      blocks.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, heights.heightAt(p.x, p.z) + 0.1, p.z), q, new THREE.Vector3(long, 0.26 + random() * 0.05, 0.3)));
    }
  }
  const lining = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stone, blocks.length);
  blocks.forEach((m, i) => lining.setMatrixAt(i, m));
  lining.receiveShadow = true;
  group.add(lining);
}

/**
 * Lays hedge along `runs` of `road` (laneHedges.js `laneHedgeRuns`): leafy blocks near, plain strips far, and a collider every 6 m (hedgeLay.js `layLaneHedge`). Added to the scene;
 * returns the near and far meshes, which the game swaps by distance (`HedgeSwap`). `name` names the far strips. Back Lane's and the A-road's.
 */
export function layHedges(c: BuildContext, road: Road, runs: HedgeRun[], name: string, height = LANE_HEDGE_HEIGHT): { near: THREE.Group, far: THREE.Group } {
  const { scene, layout, heights, fixedBox, models, random } = c;
  const hedge = modelScene(models, 'hedge');
  const hedgeSize = modelBounds(hedge).getSize(new THREE.Vector3());
  const T = layout.hedgeThickness;
  const blockReach = leafReach(hedge, hedgeSize);
  const H = height;
  const matrices: THREE.Matrix4[] = [];
  const farPieces: FarPiece[] = [];
  for (const run of runs) {
    const lay = layLaneHedge(road, run, { T, H, heightAt: heights.heightAt, random, blockReach }); // where each block and box goes (hedgeLay.js)
    const { at } = lay;
    const blocks: Array<{ s: number, x: number, z: number, top: number, width: number }> = [];
    for (const b of lay.blocks) {
      matrices.push(matrixAt(b.x, b.y, b.z, b.spin, b.width / hedgeSize.x, (H / hedgeSize.y) * b.tall, b.width / hedgeSize.z));
      blocks.push({ s: b.s, x: b.x, z: b.z, top: b.y + H * b.tall * FAR_HEDGE_TOP, width: b.width * FAR_HEDGE_WIDTH });
    }
    blocks.forEach((b, i) => {
      const from = i ? (blocks[i - 1].s + b.s) / 2 : b.s - FAR_HEDGE_END;
      const to = i < blocks.length - 1 ? (blocks[i + 1].s + b.s) / 2 : b.s + FAR_HEDGE_END;
      const a = at(from);
      const e = at(to);
      const len = Math.hypot(e.x - a.x, e.z - a.z) || 1;
      farPieces.push({
        x: b.x, z: b.z, cx: (a.x + e.x) / 2, cz: (a.z + e.z) / 2, along: [(e.x - a.x) / len, (e.z - a.z) / len], length: len, width: b.width, top: b.top,
        gap: i === 0, kind: 'hedge', groundA: heights.heightAt(a.x, a.z), groundB: heights.heightAt(e.x, e.z),
      });
    });
    for (const k of lay.colliders) fixedBox(k.x, k.y, k.z, k.hx, k.hy, k.hz, k.turn);
  }
  const near = instanceModel(hedge, matrices, { castShadow: false });
  const far = buildFarHedges(farPieces, { tint: leafTint(hedge), name: name });
  scene.add(near, far);
  return { near, far };
}

export const FURNITURE_STRETCH = 250; // m of road, about, to each group of the lane's furniture: each is left out by distance on its own (#1018)

/**
 * The groups the lane's gates, signs, drains, fingerpost, stile and ford go in, one to each stretch of about `FURNITURE_STRETCH` m of road, all named
 * `backLane` (a set piece in farDetail.ts). One group round the whole loop was 0 m from anywhere inside it and never left out (#1018). `at(s)` is the group
 * for a place `s` m along; `used()` the ones with something in them, in order along the road.
 */
export function furnitureGroups(road: Pick<Road, 'length'>): { at: GroupAt, used: () => THREE.Group[] } {
  const n = Math.max(1, Math.round(road.length / FURNITURE_STRETCH));
  const stretch = road.length / n;
  const groups = Array.from({ length: n }, (_, i) => {
    const g = new THREE.Group();
    g.name = 'backLane';
    g.userData.from = i * stretch;
    g.userData.to = (i + 1) * stretch;
    return g;
  });
  return {
    at: (s: number) => groups[Math.min(n - 1, Math.max(0, Math.floor(s / stretch)))],
    used: () => groups.filter((g) => g.children.length),
  };
}

/** Builds the lane's hedges, their colliders and its gates. `c` is the props context (props.js). Null on a farm with no Back Lane. */
export function buildBackLaneProps(c: BuildContext): { groups: THREE.Group[], hedgeSwap: HedgeSwap, road: Road } | null {
  const { scene, layout, heights, models, random } = c;
  const net = roadNetwork(layout);
  const road = net.road('backLane');
  if (!road) return null;
  const stretches = furnitureGroups(road);
  const { near, far } = layHedges(c, road, laneHedgeRuns(road, laneGaps(road)), 'backLaneHedgesFar');
  const points = net.pointsAlong('backLane', { step: 1 });
  for (const g of laneGates(road)) buildGate(road, g, c, stretches.at(g.s), points);
  buildFurniture(road, c, stretches.at);
  buildFord(road, c, stretches.at, points);
  // Hedgerow trees, oaks and ash alternately, in the hedge line with a trunk collider each (the winch can hook them).
  const { physics, RAPIER, anchors } = c;
  const mats: [THREE.Matrix4[], THREE.Matrix4[]] = [[], []];
  for (const t of laneTrees(road, random, laneGaps(road))) {
    const p = sidePoint(road, t.s, t.side, hedgeOffset(road, t.s, t.side));
    const y = heights.heightAt(p.x, p.z);
    mats[random() < 0.5 ? 0 : 1].push(matrixAt(p.x, y - 0.15, p.z, random() * Math.PI * 2, t.scale));
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2.5 * t.scale, 0.32 * t.scale).setTranslation(p.x, y + 2.5 * t.scale, p.z));
    anchors?.push({ x: p.x, y, z: p.z, r: 0.32 * t.scale });
  }
  c.scatter.oaks(models, mats);
  // The verge: bare at the gates, the stile and the ford, where it is trampled or washed.
  const gaps = laneGaps(road);
  buildVerge(c, road, (s: number, side: number) => gaps.some((g) => Math.abs(s - g.s) < g.half + 1 && (g.side === undefined || g.side === side)));
  const groups = stretches.used();
  scene.add(...groups);
  return { groups, hedgeSwap: new HedgeSwap(near, far), road };
}

/** A sign made by its kind's maker; a kind with no maker throws, as calling the missing one did. */
function made(make: (() => THREE.Object3D) | undefined, kind: string): THREE.Object3D {
  if (!make) throw new TypeError(`no lane sign called ${kind}`);
  return make();
}
