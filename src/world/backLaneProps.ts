// Back Lane drawn beyond its tarmac (#686): the tall hedge down each side with a collider along it, in leafy blocks near and plain strips far
// (hedgeFar.ts, as the farm's and the neighbour's), and a field gate in the inner hedge across from each of the farm's gateways. The road itself is drawn by
// props.ts with the one road mesh builder; where the hedges stand and where they break is laneHedges.js. Passing places push the hedge back. The gates,
// signs, drains and the ford are a set piece to each stretch of road, so each is left out by distance with its stretch (#1018).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roadNetwork, type Road, type RoadSample } from './roads.ts';
import { laneHedgeRuns, hedgeOffset, sidePoint, laneGates, laneGaps, laneStile, GATE_HALF } from './laneHedges.ts';
import { fordBed, laneSlows, sAlong } from './laneSigns.ts';
import { laneTreeSpots, laneGatePosts, laneSignSpots, laneFingerpost, laneDrains, LANE_POSTS, LANE_TRUNK, type LaneTreeSpot } from './lanePlaces.ts';
import * as kit from './roadSigns.ts';
import { leafReach } from './hedgeSolid.ts';
import { layLaneHedge } from './hedgeLay.ts';
import { buildFarHedges, HedgeSwap, leafTint, FAR_HEDGE_TOP, FAR_HEDGE_WIDTH, FAR_HEDGE_END } from './hedgeFar.ts';
import { matrixAt } from './hillProps.ts';
import { addPieces, gateCatchPieces, gateHookPieces, gateLeafPieces, gatePost } from './kits/gates.ts';
import { Parts } from './parts.ts';
import { HINGE_OFF, LATCH_GAP } from './gates.ts';
import { timberTexture } from './kits/timber.ts';
import { instanceModel, modelBounds, modelScene } from './assets.ts';
import { crownAt, roadStrip, washTexture } from './roadMesh.ts';
import { canvasTexture } from './outbuildingProps.ts';
import { mergeInto } from './villageProps.ts';
import { streamFor } from './propStreams.ts';
import { drawnGround } from './pitLitter.ts';
import { paintSlow, SLOW_MARK } from './warningFaces.ts';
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
  for (const q of laneGatePosts(road, g).posts) { // lanePlaces.ts, which the farm's list of placed things reads (#1228)
    const py = heights.heightAt(q.x, q.z);
    const p = gatePost('capped', { post, cap: iron });
    p.position.set(q.x, py, q.z);
    p.rotation.y = yaw;
    group.add(p);
    fixedBox(q.x, py + 0.7, q.z, LANE_POSTS.gate, 0.95, LANE_POSTS.gate, yaw);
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
  const hinge = along(-GATE_HALF + 0.1 + LANE_POSTS.gate + HINGE_OFF);
  const pivot = new THREE.Group();
  pivot.position.set(hinge.x - mid.tz * g.side * 0.0, heights.heightAt(hinge.x, hinge.z) + 0.02, hinge.z);
  pivot.rotation.y = yaw;
  // Its leaf the length that shuts to the far post, with the latch and catch it would shut on (#1492), the latch on the side it swings away from.
  const [hung, shut] = laneGatePosts(road, g).posts;
  if (!hung || !shut) throw new TypeError('a lane gate with no posts');
  const reach = Math.hypot(shut.x - hinge.x, shut.z - hinge.z) - LANE_POSTS.gate - LATCH_GAP;
  const leaf = addPieces(new Parts(), { wood, iron }, gateLeafPieces('five-bar', reach, { latch: -g.side })).build();
  leaf.name = 'gateLeaf';
  // The post's irons, about the shutting post: its catch, and the hooks on the other the leaf hangs from.
  const irons = addPieces(new Parts(), { iron }, gateCatchPieces('five-bar', { post: LANE_POSTS.gate, side: -g.side }));
  const caught = addPieces(irons, { iron }, gateHookPieces('five-bar', HINGE_OFF), 0, 0, -Math.hypot(shut.x - hinge.x, shut.z - hinge.z)).build();
  caught.name = 'gateCatch';
  caught.position.set(shut.x, pivot.position.y, shut.z);
  caught.rotation.y = yaw;
  group.add(caught);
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
  bendLeft: () => kit.buildWarningSign('bendLeft'),
  bendRight: () => kit.buildWarningSign('bendRight'),
  doubleLeft: () => kit.buildWarningSign('doubleLeft'),
  doubleRight: () => kit.buildWarningSign('doubleRight'),
  summit: () => kit.buildWarningSign('summit'),
  ford: () => kit.buildWarningSign('ford'),
  chevronLeft: () => kit.buildChevronBoard(-1),
  chevronRight: () => kit.buildChevronBoard(1),
};

/** Puts every sign, the gauge, the fingerpost and any stile where laneSigns.js says, each into the group `groupAt(s)` gives for its place along the road. */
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
  // Where each sign, the drains and the fingerpost stand is lanePlaces.ts, which the farm's list of placed things reads (#1228).
  const stand = (obj: THREE.Object3D, p: { x: number, z: number }, s: number, yaw: number) => {
    obj.position.set(p.x, heights.heightAt(p.x, p.z), p.z);
    obj.rotation.y = yaw;
    groupAt(s).add(obj);
  };
  const signs = new Map<THREE.Group, THREE.Group>(); // each stretch's, which are merged to a mesh a material below
  for (const sg of laneSignSpots(road, heights.heightAt)) { // the fingerpost is placed below, before any stile
    const t = pointAtTangent(road, sg.s);
    // A sign faces the traffic that reads it, back along the way they come; one with a face each way (a chevron board, the gauge) has its front to traffic along +s.
    const way = sg.facing || 1;
    const toward = { x: -t.tx * way, z: -t.tz * way };
    const yaw = Math.atan2(toward.x, toward.z);
    const make = sg.kind === 'gauge' ? () => kit.buildDepthGauge(random) : SIGN_MAKERS[sg.kind];
    const obj = (proto[sg.kind] ??= made(make, sg.kind)).clone();
    obj.name = `laneSign:${sg.kind}`;
    stand(obj, sg, sg.s, yaw);
    if (sg.kind !== 'gauge') {
      const stretch = groupAt(sg.s);
      const all = signs.get(stretch) ?? new THREE.Group();
      signs.set(stretch, all);
      all.add(obj);
    }
    fixedBox(sg.x, heights.heightAt(sg.x, sg.z) + 1, sg.z, LANE_POSTS.sign, 1.1, LANE_POSTS.sign);
  }
  for (const [stretch, all] of signs) {
    all.name = 'laneSigns';
    mergeInto(all);
    stretch.add(all);
  }
  buildSlows(road, heights, groupAt);
  const grate = buildDrainGrate();
  for (const d of laneDrains(road)) {
    const m = grate.clone();
    m.position.set(d.x, heights.heightAt(d.x, d.z) + 0.062, d.z);
    m.rotation.y = d.yaw;
    groupAt(d.s).add(m);
  }
  const fp = laneFingerpost(road);
  if (fp && road.footpath) {
    const dir = { x: road.footpath.to[0] - road.footpath.at[0], z: road.footpath.to[1] - road.footpath.at[1] };
    stand(kit.buildFingerpost(random), fp, fp.s - 3, Math.atan2(-dir.z, dir.x));
    fixedBox(fp.x, heights.heightAt(fp.x, fp.z) + 1, fp.z, LANE_POSTS.fingerpost, 1.1, LANE_POSTS.fingerpost);
  }
  // The stile, shut to anything on wheels by one box, its steps inside it: across the hedge's whole gap where hedge runs up to it, else its own posts and
  // rail (#1017, laneHedges.js `laneStile`). On foot it is shut too, until stiles are climbed (#709). Where the footpath leaves on the common there is
  // none (#1241), but its timber's numbers are still drawn and thrown away, so the ford and the trees after it are dealt as they were
  // (`BACK_LANE_DRAWS_BEFORE_TREES` in lanePlaces.ts counts them).
  const stile = laneStile(road, (x, z) => heights.heightAt(x, z));
  if (stile) {
    place(kit.buildStile(random), stile.s, stile.side, hedgeOffset(road, stile.s, stile.side), stile.yaw);
    const b = stile.box;
    fixedBox(b.x, b.y, b.z, b.hx, b.hy, b.hz, b.turn);
  } else if (road.footpath) kit.stileDraws(random);
}

/**
 * SLOW on the lane before its tight bends (`laneSlows`): the word laid on the road like its other paint, over the camber, 2.8 m long and foot first to who reads it.
 * The same worn word at each, in one material, cut out of its picture rather than seen through so that snow lies on it as it does on the road (snowCoat.ts `coatable`),
 * and lower than a tyre's mud is laid (mudRuts.ts `LIFT`), so that goes over it too.
 */
function buildSlows(road: Road, heights: BuildContext['heights'], groupAt: GroupAt): void {
  const random = streamFor('backLaneSlow');
  const map = canvasTexture(512, Math.round((512 * SLOW_MARK.long) / SLOW_MARK.wide), (ctx, w, h) => paintSlow(ctx, w, h, random));
  map.anisotropy = 8;
  const paint = kit.signFace(map, { roughness: 0.9, alphaTest: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 });
  const crown = { height: road.camber, half: road.halfWidth };
  const [edge, flat] = [SLOW_MARK.wide / 2, road.halfWidth / 2];
  const rows = [0, 1, 2, SLOW_MARK.long]; // on the road's own metres, and the same points across it, so it lies on the same flats
  for (const { s, facing } of laneSlows(road)) {
    const samples = rows.map((d) => {
      const p = sidePoint(road, s + facing * d, 1, 0);
      return { x: p.x, z: p.z, tx: p.tx * facing, tz: p.tz * facing };
    });
    const strips = [[-edge, -flat, 2], [-flat, flat, 3], [flat, edge, 2]].flatMap(([a, b, cols]) => {
      const [m] = roadStrip({ samples, heights }, a, b, (road.lift ?? 0.07) + 0.008, paint, { cols, crown, uvFrom: (a + edge) / SLOW_MARK.wide, uv: (b - a) / SLOW_MARK.wide });
      const uv = m.geometry.getAttribute('uv');
      for (let k = 0; k < uv.count; k++) uv.setY(k, rows[Math.floor(k / cols)] / SLOW_MARK.long);
      return [m];
    });
    const [m] = strips;
    m.geometry = mergeGeometries(strips.map((q) => q.geometry), false);
    m.name = 'slowMark';
    m.renderOrder = 1;
    groupAt(s).add(m);
  }
}

function pointAtTangent(road: Road, s: number): { tx: number, tz: number } {
  const p = sidePoint(road, s, 1, 0);
  return { tx: p.tx, tz: p.tz };
}

/**
 * The ford's concrete bed, laid in the road where its tarmac stops (`fordBed`) at the same height and camber, so the two meet edge to edge, with two rows of worn
 * setts let in along the joint at each end, and a band of dressed stone along each side (a low kerb of blocks, the way a ford is lined). The depth gauge and the
 * warning signs are with the other furniture. The water is the stream's own (hillProps.ts).
 */
function buildFord(road: Road, c: BuildContext, groupAt: GroupAt, points: RoadSample[]): void {
  const { heights, random } = c;
  if (!road.ford) return;
  const s = sAlong(road, road.ford.at[0], road.ford.at[1]);
  const group = groupAt(s);
  const mat = new THREE.MeshStandardMaterial({ map: concreteTexture(random, 'poured'), roughness: 0.95 });
  const ctx = { samples: points, heights };
  const on = fordBed(road);
  if (!on) return;
  const lift = road.lift ?? 0.07;
  const crown = { height: road.camber, half: road.halfWidth };
  const wide = 2 * road.halfWidth + 0.6; // 0.3 m each side under the kerb
  const u = (o: number): number => o / wide + 0.5;
  // The road's own width on the road's own points across it, then the two edges out under the kerb, for as far as it runs.
  const strips = [[-road.halfWidth, road.halfWidth, 5], [-wide / 2, -road.halfWidth, 2], [road.halfWidth, wide / 2, 2]].flatMap(([a, b, cols]) =>
    roadStrip(ctx, a, b, lift, mat, { from: on.from, to: on.to, uv: u(b) - u(a), uvFrom: u(a), cols, crown }));
  strips.slice(1).forEach((edge, i) => tapered(edge.geometry, i));
  const [bed] = strips;
  bed.geometry = mergeGeometries(strips.map((m) => m.geometry), false);
  bed.name = 'fordBed';
  group.add(bed);
  // The kerb: blocks 0.5 by 0.3 m and 0.22 m high, on each side, each a little different in length, partly sunk.
  stoneTexture(random); // the wall's face the blocks once wore, still dealt so that nothing after it on the lane moves
  const stone = new THREE.MeshStandardMaterial({ map: stoneTexture(streamFor('backLaneFordStone'), 'tooled'), roughness: 0.95 });
  const blocks: THREE.Matrix4[] = [];
  // m: where the first block is, one to the next, how high they stand over the ground, and the last three at each end, dropped as a real kerb is.
  const KERB = { from: 5.4, step: 0.62, up: 0.24, drop: [0.03, 0.1, 0.17] };
  const ground = (x: number, z: number): number => drawnGround(heights.heightAt, x, z); // as it is seen, which cuts across the bank's brow
  for (const side of [1, -1]) {
    const last = Math.floor((2 * KERB.from) / KERB.step);
    for (let i = 0; i <= last; i++) {
      const p = sidePoint(road, s - KERB.from + i * KERB.step, side, road.halfWidth + 0.38);
      // Each lies on the fall of the ground along it, and its foot is down in the lowest ground under its four corners.
      const at = (along: number, out: number): number => ground(p.x + p.tx * along - p.tz * out, p.z + p.tz * along + p.tx * out);
      const ends = [-0.27, 0.27].map((d) => [at(d, -0.15), at(d, 0.15)]);
      const mid = ends.map(([a, b]) => (a + b) / 2);
      const lean = [1, 0.6, 0.3][Math.min(i, last - i)] ?? 0; // the dropped ones lie over with the verge, so the last is flush with it all round
      const roll = lean * Math.atan2((ends[0][0] + ends[1][0] - ends[0][1] - ends[1][1]) / 2, 0.3);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, Math.atan2(-p.tz, p.tx) + (random() - 0.5) * 0.1, Math.atan2(mid[1] - mid[0], 0.54), 'YZX'));
      const long = 0.5 + random() * 0.1;
      const sunk = random() * 0.05 + Math.max(...ends.map(([a, b]) => Math.abs(a - b) / 2)) + 0.03;
      const up = KERB.drop[Math.min(i, last - i)] ?? KERB.up;
      blocks.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, (mid[0] + mid[1]) / 2 + (up - sunk) / 2, p.z), q, new THREE.Vector3(long, up + sunk, 0.3)));
    }
  }
  // The setts: two rows across each end of the bed, all on the concrete so none of the tarmac is under them, worn nearly flush, from a stream of their own so the kerb and what comes after are dealt as they were.
  const own = streamFor('backLaneFordSetts');
  const long = 0.24;
  for (const [end, inward] of [[on.from, 1], [on.to, -1]]) {
    for (const row of [0.5, 1.5]) {
      const p = sidePoint(road, end + inward * row * 0.13, 1, 0);
      const ahead = new THREE.Vector3(p.tx, 0, p.tz);
      for (let o = -road.halfWidth + long * (row > 1 ? 0.5 : 0.75); o < road.halfWidth - long / 4; o += long) {
        const [x, z] = [p.x - p.tz * o, p.z + p.tx * o];
        // Lying on the road: tipped with its fall both ways, its top a few millimetres proud.
        const y = (dx: number, dz: number): number => heights.heightAt(x + dx, z + dz);
        const normal = new THREE.Vector3(y(-0.1, 0) - y(0.1, 0), 0.2, y(0, -0.1) - y(0, 0.1)).normalize();
        const across = new THREE.Vector3().crossVectors(normal, ahead).normalize();
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, normal, new THREE.Vector3().crossVectors(across, normal)));
        const top = y(0, 0) + lift + crownAt(crown, o) + 0.006 + own() * 0.006;
        blocks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, top - 0.05, z), q, new THREE.Vector3(long - 0.012 - own() * 0.012, 0.1, 0.122)));
      }
    }
  }
  const lining = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stone, blocks.length);
  blocks.forEach((m, i) => lining.setMatrixAt(i, m));
  lining.receiveShadow = true;
  lining.name = 'fordStone';
  group.add(lining);
}

/** An edge strip of the ford's bed (two points across it, `outer` the one at the outside) brought in to nothing at each end, so it has no corner standing out over the grass. */
function tapered(geometry: THREE.BufferGeometry, outer: number): void {
  for (const name of ['position', 'uv']) {
    const a = geometry.getAttribute(name);
    for (const row of [0, a.count / 2 - 1]) {
      for (let k = 0; k < a.itemSize; k++) a.setComponent(row * 2 + outer, k, a.getComponent(row * 2 + 1 - outer, k));
    }
  }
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
    for (const e of lay.ends) matrices.push(matrixAt(e.x, e.y, e.z, e.spin, e.width / hedgeSize.x, (H / hedgeSize.y) * e.tall, e.deep / hedgeSize.z)); // into a gate's post (#1748)
    blocks.forEach((b, i) => {
      const from = i ? (blocks[i - 1].s + b.s) / 2 : run.posts?.from ? run.from : b.s - FAR_HEDGE_END;
      const to = i < blocks.length - 1 ? (blocks[i + 1].s + b.s) / 2 : run.posts?.to ? run.to : b.s + FAR_HEDGE_END;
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

/**
 * Stands a lane's hedgerow trees, oaks and ash alternately, in the hedge line with a trunk collider each (the winch can hook them), at `spots`
 * (lanePlaces.ts `laneTreeSpots`): each tree's model and turn are drawn from the builder's stream after its places, as they always were. Back Lane's and the A-road's.
 */
export function laneTreesAt(c: BuildContext, spots: LaneTreeSpot[]): void {
  const { heights, random, physics, RAPIER, anchors, models } = c;
  const mats: [THREE.Matrix4[], THREE.Matrix4[]] = [[], []];
  for (const t of spots) {
    const y = heights.heightAt(t.x, t.z);
    mats[random() < 0.5 ? 0 : 1].push(matrixAt(t.x, y - 0.15, t.z, random() * Math.PI * 2, t.scale));
    physics.createCollider(RAPIER.ColliderDesc.cylinder(LANE_TRUNK.hh * t.scale, LANE_TRUNK.r * t.scale).setTranslation(t.x, y + LANE_TRUNK.hh * t.scale, t.z));
    anchors?.push({ x: t.x, y, z: t.z, r: LANE_TRUNK.r * t.scale });
  }
  c.scatter.oaks(models, mats);
}

export const FURNITURE_STRETCH = 250; // m of road, about, to each group of the lane's furniture: each is left out by distance on its own (#1018)

/**
 * The groups the lane's gates, signs, drains, fingerpost, any stile and ford go in, one to each stretch of about `FURNITURE_STRETCH` m of road, all named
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

/** Builds the lane's hedges, their colliders and its gates. `c` is the props context (props.ts). Null on a farm with no Back Lane. */
export function buildBackLaneProps(c: BuildContext): { groups: THREE.Group[], hedgeSwap: HedgeSwap, road: Road } | null {
  const { scene, layout, random } = c;
  const net = roadNetwork(layout);
  const road = net.road('backLane');
  if (!road) return null;
  const stretches = furnitureGroups(road);
  const { near, far } = layHedges(c, road, laneHedgeRuns(road, laneGaps(road)), 'backLaneHedgesFar');
  const points = net.pointsAlong('backLane', { step: 1 });
  for (const g of laneGates(road)) buildGate(road, g, c, stretches.at(g.s), points);
  buildFurniture(road, c, stretches.at);
  buildFord(road, c, stretches.at, points);
  laneTreesAt(c, laneTreeSpots(road, random, laneGaps(road))); // where they stand: lanePlaces.ts, which the farm's list of placed things reads (#1228)
  // The verge: bare at the gates, any stile and the ford, where it is trampled or washed.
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
