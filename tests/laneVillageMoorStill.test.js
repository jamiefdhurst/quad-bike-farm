import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT, fromPlan } from '../src/world/layout.ts';
import { junctionSites, junctionFittings, directionSignsOf } from '../src/world/aRoadFittings.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createFields } from '../src/world/fields.ts';
import { Track } from '../src/world/track.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { buildBackLaneProps } from '../src/world/backLaneProps.ts';
import { buildARoadProps } from '../src/world/aRoadProps.ts';
import { buildMoorProps } from '../src/world/moorProps.ts';
import { WATER_ORDER } from '../src/world/kits/water.ts';
import { buildLaneFittings } from '../src/world/laneFittingsProps.ts';
import { buildVillage } from '../src/world/villageProps.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { gardenHedges, villageShape, streetLimitSigns } from '../src/world/village.ts';
import { CORNER_WALL } from '../src/world/garageCorner.ts';
import { piecesAlong } from '../src/world/wallLay.ts';
import { shopFrontThings } from '../src/world/shopFront.ts';
import { greenSpots, greenThings } from '../src/world/villageGreen.ts';
import { frameWorld } from '../src/world/buildingFrame.ts';
import { streetTurnAt } from '../src/world/villageFronts.ts';
import { busStops } from '../src/world/busStops.ts';
import { carParkThings, cottageShed, giveWaySpot, pubGardenThings, shopParts, smallFarmGarden, smallFarmYardSpots, VILLAGE_SOLID } from '../src/world/villagePlaces.ts';
import { sidePoint, hedgeOffset } from '../src/world/laneHedges.ts';
import { sAlong, footpathSide, outsideOf } from '../src/world/laneSigns.ts';
import { laneFingerpost, laneSignSpots } from '../src/world/lanePlaces.ts';
import { buildStile, buildNationalLimitSign, buildFingerpostArms } from '../src/world/roadSigns.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { glbModel } from './helpers/hedgeModels.js';

// The lanes', the village's and the Moor's fittings stand where they stood (#1228). Their five builders work their places out in pure modules, which the
// placement list reads, and each draws its random numbers in the order it did; these are the numbers main built before that move: every fixed box and
// every collider made in the physics world (the trees' and the cairn's trunks, the outcrops'), every oak handed to the scatter, and every mesh's
// vertices, matrix and instances, built on the farm's ground from each builder's own stream as buildProps runs it. A change that moves anything of
// theirs, or draws one number more or less before something it places, changes a hash here.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const fields = createFields(LAYOUT);
const BUILDERS = { buildBackLaneProps, buildARoadProps, buildMoorProps, buildLaneFittings, buildVillage };

/** FNV-1a over a string, as hex. */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const fixed = (list, dp) => Array.from(list, (v) => (Math.abs(v) < 0.5 * 10 ** -dp ? 0 : v).toFixed(dp)).join(',');

/** The hedge model as the game loads it, from its .glb: the lanes' hedges lay their blocks by its reach. */
function hedgeModel() {
  const { verts } = glbModel('hedge');
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts.flat(), 3));
  return new THREE.Mesh(geo);
}
const stand = () => ({ scene: new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1)), scenes: [], animations: [] });

/** Main's box round the telephone kiosk in place of the one it has on the pavement (#1545): 2.42 m further back, 2.5 m high from the ground there. */
function withMainsKiosk(boxes) {
  const { x, z } = villageShape(LAYOUT).v.phone;
  const i = boxes.findIndex((b) => b[0] === x && b[2] === z);
  expect(i).toBeGreaterThan(-1);
  const back = fromPlan([1002, 730.3])[1];
  boxes[i] = [x, heights.heightAt(x, back) + 1.25, back, 0.5, 1.25, 0.5, boxes[i][6]];
}

/** Main's boxes round the pillar box, on the grass past the shop's paving, and round the bench at the street's far end, on its other verge, in place of the ones they have now (#1546). */
function withMainsCastings(boxes) {
  const S = villageShape(LAYOUT);
  const b = S.shop;
  const { pillarBox } = shopParts(b);
  const was = frameWorld(b, b.halfX + 1.2, b.halfZ + 1.4);
  const post = boxes.findIndex(([x, , z, hx]) => hx === VILLAGE_SOLID.pillarBox && Math.hypot(x - (b.x - pillarBox.x), z - (b.z - pillarBox.z)) < 1e-6);
  expect(post).toBeGreaterThan(-1);
  boxes[post] = [was.x, heights.heightAt(b.x, b.z) + 0.75, was.z, ...boxes[post].slice(3)];
  const { x, z } = S.v.farBench;
  const i = boxes.findIndex((q) => q[0] === x && q[2] === z);
  expect(i).toBeGreaterThan(-1);
  const [mx, mz] = fromPlan([1208, 712.6]);
  boxes[i] = [mx, heights.heightAt(mx, mz) + 0.45, mz, VILLAGE_SOLID.bench[0], 0.45, VILLAGE_SOLID.bench[1], streetTurnAt(S, mx)];
}

/** Takes out the two bus stops #1548 made, the last things the village makes, and puts main's one box round its shelter back, straight after the phone box. */
function withMainsBusStop(boxes) {
  const S = villageShape(LAYOUT);
  const stops = busStops(S);
  const cut = boxes.splice(-BUS_STOP_BOXES * stops.length);
  for (const [i, stop] of stops.entries()) {
    const mine = cut.slice(i * BUS_STOP_BOXES, (i + 1) * BUS_STOP_BOXES);
    for (const [x, , z] of mine) expect(Math.hypot(x - stop.x, z - stop.z)).toBeLessThan(4);
    expect([mine[BUS_STOP_BOXES - 1][0], mine[BUS_STOP_BOXES - 1][2]]).toEqual([stop.flag.x, stop.flag.z]);
  }
  const phone = boxes.findIndex(([x, , z]) => x === S.v.phone.x && z === S.v.phone.z);
  expect(phone).toBeGreaterThan(-1);
  const { x, z } = S.v.busStop;
  boxes.splice(phone + 1, 0, [x, heights.heightAt(x, z) + 1.2, z, 1.7, 1.25, 0.75, streetTurnAt(S, x)]);
}
const BUS_STOP_BOXES = 6; // a slab, a back, two ends, a bench and a flag's post

/** Takes out what #1547 stood on the green, the last things the village makes, and puts main's boxes back round its bench and its memorial in place of the ones they have now. */
function withMainsGreen(boxes) {
  const S = villageShape(LAYOUT);
  const mine = greenThings(S);
  const cut = boxes.splice(-mine.length);
  expect(cut.map(([x, , z]) => [x, z])).toEqual(mine.map((t) => [t.x, t.z]));
  const { bench, memorial } = greenSpots(S);
  const back = (now, [px, pz], high, hx, hz) => {
    const i = boxes.findIndex((q) => q[0] === now.x && q[2] === now.z);
    expect(i).toBeGreaterThan(-1);
    const [x, z] = fromPlan([px, pz]);
    boxes[i] = [x, heights.heightAt(x, z) + high, z, hx, high, hz];
  };
  back(bench, [1022.4, 710.4], 0.45, 0.85, 0.3);
  back(memorial, [1025.2, 707.8], 1.3, 0.8, 0.8);
}

/** Main's boxes, by where each came among its builder's, round the two bridle gates in Back Lane's hedge and the short stretch of hedge between each and its grid (#1760). */
const MAINS_GRID_BOXES = {
  buildBackLaneProps: [[612, [-457.83688654793036, 26.069149925263115, -329.2160433761834, 1.199819642894075, 1.3158576128392738, 1.3, -2.7217158119051983]], [613, [-539.3223364042442, 36.40982842375918, 448.3267545911545, 1.1609655144915645, 1.4251495455253682, 1.3, -2.4176447306034836]]],
  buildMoorProps: [[301, [-455.9466402158459, 25.605787816618843, -330.05299559861425, 0.75, 0.6, 0.08, -2.7315210612053877]], [306, [-540.8279629707446, 36.36167751576266, 449.6538248059815, 0.75, 0.6, 0.08, -2.4211683282226915]]],
};
/** Puts them back: in the lane's hedge in place of the stretch that is there now, and on the Moor in place of each grid's gate and its three lengths of rail. */
function withMainsGrids(name, boxes) {
  const took = name === 'buildMoorProps' ? 4 : 1;
  for (const [i, box] of MAINS_GRID_BOXES[name]) {
    if (took === 4) expect(boxes.slice(i, i + 4).map((b) => b[5])).toEqual([0.08, 0.07, 0.07, 0.07]);
    boxes.splice(i, took, box);
  }
}

/**
 * What one builder stands: its colliders' count and hash (fixed boxes, then the physics world's), and a hash of everything it drew and scattered.
 * `alter(scene, boxes)` changes what it built before it is counted, and `random` is the stream it draws from; `putBack(boxes)` changes the boxes alone.
 */
function built(name, alter = null, random = streamFor(name), putBack = null) {
  const scene = new THREE.Scene();
  const boxes = [];
  const cylinders = [];
  const oaks = [];
  const RAPIER = {
    ColliderDesc: {
      cylinder: (hh, r) => ({ setTranslation: (x, y, z) => ({ shape: 'cylinder', at: [x, y, z, hh, r] }) }),
      ball: (r) => ({ setTranslation: (x, y, z) => ({ shape: 'ball', at: [x, y, z, r] }) }),
    },
  };
  const physics = { createCollider: (d) => cylinders.push(d.at) };
  const hedge = hedgeModel();
  const c = {
    scene, layout: LAYOUT, heights, fields, track: new Track(LAYOUT.trackPoints),
    fixedBox: (...a) => void boxes.push(a), random, streamFor, later: [], anchors: [], gateParams: {},
    physics, RAPIER,
    drawDistance: { add: (o) => o },
    scatter: { oaks: (lists) => oaks.push(...lists.map((l, i) => `${i}:${l.map((m) => fixed(m.elements, 4)).join(';')}`)), bushes: () => {} },
    models: new Proxy({}, { get: (_t, k) => (k === 'hedge' ? { scene: hedge, scenes: [], animations: [] } : stand()) }),
    laneTexture: () => fakeCanvas(),
  };
  BUILDERS[name](c);
  if (name === 'buildVillage' && (alter || putBack) && putBack !== withMainsBusStop) withMainsBusStop(boxes); // (#1548)
  if (name === 'buildVillage' && (alter || putBack) && ![withMainsGreen, withMainsBusStop].includes(putBack)) withMainsGreen(boxes); // (#1547)
  if (putBack === withMainsKiosk) withMainsCastings(boxes); // (#1546)
  if (alter && name === 'buildVillage') withMainsShopFront(boxes); // (#1544)
  if (alter && name === 'buildVillage') withMainsCastings(boxes); // (it finds the shop's pillar box where it is now, so after that)
  if (alter && name === 'buildVillage') withMainsKiosk(boxes); // (#1545)
  if (alter && MAINS_GRID_BOXES[name]) withMainsGrids(name, boxes); // (#1760)
  putBack?.(boxes);
  alter?.(scene, boxes);
  scene.updateMatrixWorld(true);
  const drawn = [];
  scene.traverse((o) => {
    if (o.isMesh) {
      drawn.push(`${o.name}|${fixed(o.matrixWorld.elements, 4)}|${fixed(o.geometry.getAttribute('position').array, 3)}`);
      if (o.isInstancedMesh) drawn.push(`${o.count}|${fixed(o.instanceMatrix.array.slice(0, o.count * 16), 4)}`);
    }
  });
  drawn.push(...oaks);
  const colliders = [...boxes.map((b) => `box|${fixed(b, 5)}`), ...cylinders.map((k) => `cyl|${fixed(k, 5)}`)];
  return { colliders: colliders.length, colliderHash: hash(colliders.join(';')), drawnHash: hash(drawn.join(';')) };
}

/**
 * Main's, before #1228; Back Lane's since its stile came off the common (#1241), main's before that being `WITH_STILE`. The village's and the
 * lane's drawn hashes since #1358 re-dressed the cottages' garden sheds (the lane's hollow cottages build them too) and the pub's kitchen
 * extension: their colliders are main's.
 */
const BEFORE = {
  // #1422 grew its weeds from the nature kit: drawn re-recorded, colliders and colliderHash exactly main's (Jamie, 24 December 2026, "OK sure": a pinned
  // drawn hash may be re-recorded when the issue rebuilds that builder's pieces, its colliders and colliderHash exactly the same).
  // #1492 latched and re-hung its field gates' leaves: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule, 24 December 2026).
  // #1529 clipped its national limit signs' discs to their posts: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule, 24 December 2026).
  // The follow-up to #1567 stood the verges' light nettles up as clumps: drawn re-recorded here and in the tests below, colliders and colliderHash exactly main's (Jamie's rule above), and
  // with the nettle's `lightLean` left out everything drawn is main's, by main's own hashes.
  // #1651, #1652, #1653 and #1650 redrew its signs, stood its warnings, chevrons and depth gauge where its bends, blind summits and ford are, painted SLOW and laid the ford's bed
  // anew: re-recorded for those signs' posts, and with main's eleven put back every collider is main's 862 and d3319881 (the test below). No chance drawn is another's.
  // #1744, #1751, #1745 and #1752 swung its hedge out further round the passing places, solid in shorter pieces there, moved its signs and seated the ford's kerb ends: re-recorded, and
  // all else that is solid is main's (the test below, by its passing places). No chance drawn is another's.
  // #1749, #1748 and #1747 graded the ground through its five gates, ran the hedge into their posts and built the gates again: re-recorded. Box by box against main, all 925 are where they
  // were and as wide; only the height of the ten gateposts and of the twelve lengths of hedge beside them went with the ground. No chance drawn is another's.
  // #1756, #1759 and #1753 stood give-way signs and their warnings at its two ends in place of the national limit discs, and built its drains and the fingerpost again: re-recorded, and with
  // the two discs' posts put back for those four every collider is main's (`withMainsEnds`, in the test of its signs below). No chance drawn is another's.
  // #1760 grew its hedge over the gaps of the Moor's two bridle gates and stopped it short of their grids: re-recorded for those two lengths, and with main's two put back every
  // collider is main's (`withMainsGrids`, in every test below). No chance drawn is another's.
  buildBackLaneProps: { colliders: 927, colliderHash: 'afa1461a', drawnHash: 'e3c7f0a9' },
  // #1422, as buildBackLaneProps', and #1529's national limit discs the same way; #1530 took out the one across from the village street: put back, all is main's (the test below).
  // #1532 stood its direction signs at the village's turning, six posts, and a flag where the fingerpost was: with them out and it back, all is main's (the test below).
  // #1534 took out the national limit disc across from the lane's north junction: re-recorded, and with it put back all is main's (`withNorthDisc`, in the tests below).
  // #1548 rebuilt the bus bay's flag from the street furniture kit and turned it to the traffic: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule, 24 December 2026),
  // and with main's flag put back everything drawn is main's (`withMainsFlag`, in the tests below).
  // #1757 built the grit bin again: drawn re-recorded here and in the three tests below that count all this builder draws, colliders and colliderHash exactly main's (Jamie's rule, 24 December 2026).
  // #1675 set its cat's eyes a metre sooner, clear of the dashes: drawn re-recorded here and in the three tests below that count all this builder draws, and with the eyes left out all is main's (the last test).
  // #2249 made the channel down the bus bay's flag 3 mm deeper, in the street furniture kit: drawn re-recorded here and in the cat's eyes' test below, colliders and colliderHash exactly main's
  // (Jamie's rule above), and with main's flag put back the rest hashes as it did (the flag's test below).
  buildARoadProps: { colliders: 375, colliderHash: 'b0bf522a', drawnHash: '4fbca247' },
  // #1472 stood the standard warning triangle at the Moor's grids: drawn re-recorded, colliders and colliderHash exactly main's (Jamie, 24 December 2026,
  // "OK sure": a pinned drawn hash may be re-recorded when the issue rebuilds that builder's pieces, its colliders and colliderHash exactly the same).
  // #1492 latched the bridle gates and hung them on hooks: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule, 24 December 2026).
  // #1651 drew its grid and sheep signs as the regulations have them: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above).
  // #1752 moved its grid and sheep sign at the south grid out of a passing place and the chevrons: re-recorded for their posts, and all else is main's (the test below, by the lane's passing places).
  // The spring's pool laid in a lip of wet earth and its stones bedded in the slope: drawn re-recorded, its colliders main's, and with the spring left out every other mesh is
  // main's (the test at the end).
  // #1760 sank its two grids, hung each bridle gate in its grid's line and railed the rest of it: re-recorded for those, and with main's two gates put back in place of the two and
  // the six lengths of rail every collider is main's (`withMainsGrids`, in every test below), and with the grids, gates and rails left out every other mesh is (the test at the end).
  buildMoorProps: { colliders: 369, colliderHash: '6715e959', drawnHash: '748d98fb' },
  // The lane fittings' drawn hash re-recorded for the drive's lamp box (#1473), its colliders and colliderHash exactly main's (Jamie, 24 December 2026, "OK sure").
  // #1474 rebuilt the bin stand from the Street furniture kit: drawn re-recorded, colliders and colliderHash exactly main's (Jamie, 24 December 2026,
  // "OK sure": a pinned drawn hash may be re-recorded when the issue rebuilds that builder's pieces).
  // #1474 then moved the postbox 2.3 m and the bin stand 2.15 m west, clear of the bellmouth's tarmac, and laid a worn patch in front of the stand
  // (Jamie, 25 December 2026, "Yes"): re-recorded, and with the two at main's places the colliderHash is main's b0a780e1, so only their two moved.
  // #1492 made the lane's field gateway a working gate, latched: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule, 24 December 2026).
  // #1511 re-hung the front doors of the lane's hollow cottages (`buildCottage`'s) with the village's: drawn re-recorded, colliders and colliderHash exactly main's.
  // #1512 hung the two cottages' gutters outside their fascias with new downpipes and ran the soffits into the fascias, and merged each cottage to a mesh a material: drawn re-recorded, colliders and colliderHash exactly main's.
  // #1513 took the two cottages' walls and garden hedges down to the ground behind them and stood their sheds on stone: drawn re-recorded, colliders and colliderHash exactly main's.
  // #1517 set the two cottages' window glass back 2 cm in its frames: drawn re-recorded, colliders and colliderHash exactly main's, and with the panes left out
  // every other mesh hashes as main's.
  // #1520 hung a second field gate, where the lane's houses had been: re-recorded for its three colliders, and with them taken out every collider is main's (the test below).
  // #1757 built the grit bin again: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule, 24 December 2026).
  // #1077 moved the faces of the lane's pair of cottages that shared a plane a few millimetres, in the village's kit: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above).
  buildLaneFittings: { colliders: 20, colliderHash: '838812d1', drawnHash: '54087812' },
  // #2238 ran the filling station pump's hoses through the cable kit's hose, the same points: drawn re-recorded, colliders and colliderHash
  // exactly main's (Jamie's rule above, 24 December 2026).
  // #1510 rebuilt the small farm's barn round its openings: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above), and with the
  // barn's own group left out every other mesh, its texture's place too, hashes as main's.
  // #1511 rebuilt every front door, tub and window box and moved the roofs' and porches' crossing ends clear of each other: drawn re-recorded, colliders and
  // colliderHash exactly main's (Jamie's rule above).
  // #2276 shared the pumps', drums' and pasties' materials, so fewer meshes are merged in another order: drawn re-recorded, colliders and colliderHash exactly
  // main's (Jamie's rule above), and every triangle, its material's look and its shadow main's (373,170 of them, sorted and hashed on both). Then the shop's
  // door jambs were made 1 cm thicker, as they lay in one plane with the bricks beside them.
  // #1512 did the same to every eave of the village's: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above), and every piece but the
  // gutters, the pipes and the soffits where main had it.
  // #1513 laid the small farm's yard anew and gave its farmhouse a front garden, whose wall, gateposts and gate are colliders of their own: re-recorded for
  // those, and with them taken out the colliders and colliderHash are main's 208 and 79903ef5 (the test below).
  // #1514 replaced that yard's trough, pallets and churns and added a pallet on its side, a short stack and a parked pick-up: re-recorded for those, and with
  // them taken out the colliders and colliderHash are main's without the four it had there (the test below).
  // #1517 set the glass of every window back 2 cm in its frame (the shop's clear bow window with them): drawn re-recorded, colliders and colliderHash exactly
  // main's, and with those panes left out every other mesh hashes as main's.
  // #1529 redrew the limit signs' discs, bared the village signs' backs and strapped the street's repeater to a lamp post: re-recorded for the post that
  // went, and with its collider put back every collider is main's (the test below).
  // #1530 stood the speed limit and village signs where British roads have them: re-recorded for the posts that went, moved or were added, and with main's nine
  // sign posts and three village signs' colliders put back every collider is main's (the test below).
  // #1531 ended the pavements in dropped kerbs and gravel, turned the street's north edge line face up, laid its lines on the tarmac and lit its kerbs both
  // sides: drawn re-recorded, colliders and colliderHash exactly main's, and with the lines, the kerbs' faces and the ends left out the rest hashes as main's (2d1d73c8).
  // #1520 moved the garage to the corner of the lane and the street, with walls beside its forecourt, and the 20s past its way out: re-recorded for those, and
  // with them taken out every collider is main's (the test below). Its building was then turned to face the lane, with its tyres, drums and rack, and merged with its
  // forecourt and footway: re-recorded for those, and with the garage's colliders taken out the rest are main's still, by the same hash.
  // #1520 then moved the lane's houses and its northern signs down to the bridge, their hedges in pieces that lie on the ground, and added the footway past them
  // and the two no footway signs: re-recorded for those, and with them taken out every collider is main's (the test below).
  // #1533 walled the rest of the garage's forecourt, stood the signs by its two ways and narrowed the footway's loose ends: re-recorded for those, and with its
  // walls, piers and posts taken out every collider is main's, by main's own hashes in every test below (`withoutForecourtEdge`).
  // #2299 finished the street's end at the lane as its end at the A-road, with a GIVE WAY sign: re-recorded for its post, and with that taken out every
  // collider is main's, by main's own hashes in every test below (`withoutForecourtEdge`).
  // #1518 made the garage a set piece of its own with more to its far version: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above),
  // and with the far versions and the canopy (its white core drawn in, its navy band and its posts each in two so nothing shows through them) left out every mesh hashes as main's, sorted, as the garage's now come after the street's.
  // #1537 bent the street and moved its houses, shop, green and furniture with it: both re-recorded, and what it left alone is main's, colliders and chance (the last test below).
  // #1528 stood the street houses' hedges and sheds on the ground and closed, paved and binned their gardens: re-recorded for those, and with them taken out and main's hedges and
  // sheds put back every collider is main's, by main's own hashes in every test below (`withMainsGardens`).
  // #2313 lay the shared seat belt's tongue flat on its strap and ran the strap to its reel, so in the small farm's parked pick-up too: drawn re-recorded, colliders
  // and colliderHash exactly main's (Jamie's rule above), and with main's belts.ts put back everything drawn is main's, by main's own hash.
  // #1536 walled the pub's car park, after everything else, and drew its bays and pavement anew: re-recorded for the wall's, piers', handrail's and board's
  // colliders, and with them taken out every collider is main's 790 and 68adae68 (the last test below).
  // #2329 made the vehicle kit's smallest rounded corners one step round, so the small farm's parked pick-up is drawn with fewer triangles: drawn re-recorded, colliders and
  // colliderHash exactly main's (Jamie's rule above), and with main's detail/parts.ts, dashParts.ts, quadModel.ts and wiperModel.ts put back everything drawn is main's, by main's own hash.
  // #2330 gave the shared seat belt a slotted loop, a lap belt no reel, and the trucks' pedals arms that meet the backs of their pads, so in the small farm's
  // parked pick-up too: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above), and with main's detail/belts.ts and cabModel.ts put
  // back everything drawn is main's, by main's own hash.
  // #1543 stood the pub's sign on a post, round tables and chairs outside it, after everything else, and rebuilt its picnic tables and its A-board: re-recorded for the new
  // things' 13 colliders, and with them taken out every collider is main's 846 and f98deec5 (the last test below). No chance drawn is another's, and of what is drawn every mesh
  // is main's but the picnic tables, and the A-board's, its timber's and its iron's in the pub.
  // #1544 rebuilt what stands before the shop, after everything else, hung the post office's signs, plastered the shop inside and made the pub's barrels oak: re-recorded for its
  // seven colliders in place of three crates', and with those put back every collider is main's 859 and 2fc386d7 (the last test below), and no chance drawn is another's.
  // #1545 rebuilt the telephone kiosk and stood it on the pavement: re-recorded for its one collider, and with main's put back every collider is main's 863 and cbb82d64 (the last
  // test below). No chance drawn is another's, and every triangle drawn more than 3 m from it is main's.
  // #1546 rebuilt the pillar box, the lamp posts and the far bench, and moved the box on to the shop's paving and the bench to face the fields: re-recorded for the two colliders, and
  // with main's put back every collider is main's 863 and e439f508 (the last test below). No chance drawn is another's.
  // #1547 rebuilt the green: re-recorded for the 38 colliders of what it added, made after everything else, and its bench's and memorial's, and with those taken out and main's two
  // put back every collider is main's 863 and 969934df (the last test below). No chance drawn is another's.
  // #2301 gave the parked Tors real number plates: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above), and of every triangle drawn, sorted
  // and compared with main's 655,139, only the 8 of their old plates have gone and only the 368 of the new ones, at the same four places, have come.
  // #2344 rebuilt the Yak, and the pub's car park has one parked in it: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above), and with main's
  // src/vehicle put back everything drawn is main's, by main's own hash.
  // #2345 rebuilt the Tor, and the village and its small farm have some parked in them: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above),
  // and with main's src/vehicle put back everything drawn is main's, by main's own hash.
  // #1548 built a bus stop each side of the street in place of the one shelter, after everything else, and closed the pavement's back edge: re-recorded for its twelve colliders, and with
  // them taken out and main's one box put back every collider is main's 901 and ba3bd1e8 (the last test below). No chance drawn is another's.
  // #1077 did the same for every house, the farmhouse, the barn, the pub and the shop: drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above).
  // #2249 did the same for the garage and its corner, the small farm's yard wall and gate, the street's gardens, the village signs, the benches, the lamps' brackets and the bus stops' flags:
  // drawn re-recorded, colliders and colliderHash exactly main's (Jamie's rule above).
  buildVillage: { colliders: 912, colliderHash: '1877087f', drawnHash: '75db9431' }, // the gardens' two apple trees' bark run on up their trunks, and every other mesh as it was; the lane houses' gardens closed and furnished (#1516); without those houses it is main's (the two counts below)
};

describe("the lanes', the village's and the Moor's fittings stand where they stood (#1228)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it.each(Object.keys(BUILDERS))('%s: every collider and everything drawn as main built it', (name) => {
    const now = built(name);
    if (process.env.LANE_VILLAGE_MOOR_HASHES) console.log(`${name}: ${JSON.stringify(now)}`);
    expect(now).toEqual(BEFORE[name]);
  });

  it("fills the Moor's spring with the farm's one water, in the water's own place among what is see-through (#563)", () => {
    const pools = [];
    built('buildMoorProps', (scene) => scene.traverse((o) => { if (o.isMesh && o.geometry.getAttribute('water')) pools.push(o); }));
    expect(pools).toHaveLength(1);
    expect(pools[0].renderOrder).toBe(WATER_ORDER.water);
    expect(pools[0].material.customProgramCacheKey()).toBe('water');
  });
});

/** The colliders of the signs before #1530, in the order main made them, at their plan places: two village signs at the junction, then (after a bench) the lane's southern
 * three and the A-road end's, the lane's northern three and the street's two 20s. */
function signsBefore1530() {
  const S = villageShape(LAYOUT);
  const at = (x, z) => { const [gx, gz] = fromPlan([x, z]); return { x: gx, z: gz }; };
  const name = ({ x, z }) => [x, heights.heightAt(x, z) + 0.8, z, 1.3, 0.8, 0.9];
  const post = ({ x, z }) => [x, heights.heightAt(x, z) + 1, z, 0.08, 1.1, 0.08];
  const beside = (i, side) => { const p = S.road[i]; const off = side * (S.curb + 0.1); return { x: p.x - p.tz * off, z: p.z + p.tx * off }; };
  const north = at(917, 714);
  return {
    junction: [name(north), name({ x: north.x, z: 2 * S.roadAt(north.x, north.z).at.z - north.z })],
    rest: [
      post(at(900.8, 800)), post(at(909.2, 800)), name(at(900.8, 805)), post(at(1262, 711.7)), post(at(1262, 723.3)), name(at(1267, 723.3)),
      post(at(909.2, 486)), post(at(900.8, 486)), name(at(909.2, 481)), post(beside(18, -1)), post(beside(S.road.length - 12, 1)),
    ],
  };
}

/**
 * Takes out the street houses' gardens as #1528 laid them, made after everything else, and puts main's hedges and sheds back, each house's after its own walls and what stands
 * by them: all else is then main's, by main's own hashes.
 */
function withMainsGardens(boxes) {
  const S = villageShape(LAYOUT);
  const giveWay = giveWaySpot(S);
  const last = boxes.findIndex(([x, , z]) => x === giveWay.x && z === giveWay.z);
  if (last < 0 || last === boxes.length - 1) return; // done already
  boxes.splice(last + 1);
  const homes = [...S.buildings.filter((b) => b.kind === 'cottage'), ...S.laneBuildings.filter((b) => b.kind !== 'barn')];
  const wallsOf = (b) => boxes.findIndex(([x, , z, hx, , hz]) => x === b.x && z === b.z && Math.max(hx, hz) === Math.max(b.halfX, b.halfZ) && Math.min(hx, hz) === Math.min(b.halfX, b.halfZ));
  homes.forEach((b, i) => {
    if (b.approach || b.kind !== 'cottage') return;
    const y = heights.heightAt(b.x, b.z);
    const face = Math.cos(b.yaw) < 0 ? -1 : 1;
    const depth = S.gardenDepth(b);
    const main = gardenHedges(b, depth).map((p) => [b.x + face * p.x, y + 0.75, b.z + face * p.z, p.w / 2, 0.75, p.d / 2]);
    const shed = b.design ? null : cottageShed(b, depth);
    if (shed) main.push([b.x + face * shed.x, y + 1, b.z + face * shed.z, VILLAGE_SOLID.shed[0], 1, VILLAGE_SOLID.shed[1]]);
    boxes.splice(wallsOf(homes[i + 1]), 0, ...main);
  });
}

/** Takes out what #1543 stood outside the pub, the last things the village makes: its sign's post, the round tables and their chairs. */
function withoutPubGarden(boxes) {
  const mine = pubGardenThings(villageShape(LAYOUT));
  const cut = boxes.splice(-mine.length);
  expect(cut.map(([x, , z]) => [x, z])).toEqual(mine.map((t) => [t.x, t.z]));
}

/** Takes out what #1544 stood before the shop, the last things the village makes, and puts back main's three crates of produce, straight after the pillar box. */
function withMainsShopFront(boxes) {
  const S = villageShape(LAYOUT);
  const b = S.shop;
  const mine = shopFrontThings(b);
  const cut = boxes.splice(-mine.length);
  expect(cut.map(([x, , z]) => [x, z].map((v) => v.toFixed(3)))).toEqual(mine.map((t) => [b.x - t.x, b.z - t.z].map((v) => v.toFixed(3))));
  const { pillarBox } = shopParts(b);
  const post = boxes.findIndex(([x, , z, hx]) => hx === VILLAGE_SOLID.pillarBox && Math.hypot(x - (b.x - pillarBox.x), z - (b.z - pillarBox.z)) < 1e-6);
  const main = [[-4.6, 0.9], [-3.8, 0.9], [-3.0, 1.0]].map(([x, out]) => frameWorld(b, x, b.halfZ + out));
  boxes.splice(post + 1, 0, ...main.map((p) => [p.x, heights.heightAt(b.x, b.z) + 0.2, p.z, 0.35, 0.2, 0.25]));
}

/** Takes out what #1533 added at the garage: the rest of the forecourt's wall, the piers its lengths end on, and the two signs' posts. The two lengths #1520 built stay. And #2299's give-way sign, across the street's mouth from it. */
function withoutForecourtEdge(boxes) {
  withMainsGardens(boxes);
  const S = villageShape(LAYOUT);
  const { walls, signs } = S.corner;
  const giveWay = giveWaySpot(S);
  const mine = [[giveWay.x, giveWay.z], ...walls.slice(2).flatMap(({ sides }) => piecesAlong(sides, CORNER_WALL.piece).map((p) => [p.mx, p.mz])), ...signs.map((s) => [s.x, s.z])];
  boxes.splice(0, boxes.length, ...boxes.filter(([x, , z]) => !mine.some(([a, b]) => a === x && b === z)));
}

/**
 * Takes out what the last part of #1520 moved or added: everything the village stands along the lane between the small farm and the bridge (plan x 900 to 940,
 * z 480.6 to 646: the three houses, their gardens and the lane's northern signs, where they are and where they were before), and the two no footway signs.
 */
function withoutLaneHouses(boxes) {
  withoutForecourtEdge(boxes);
  const [ox, oz] = fromPlan([0, 0]);
  const signs = LAYOUT.village.approach.noFootway ?? [];
  const mine = ([x, , z]) => (x - ox > 900 && x - ox < 940 && z - oz > 480.6 && z - oz < 646) || signs.some((s) => s.x === x && s.z === z);
  boxes.splice(0, boxes.length, ...boxes.filter((b) => !mine(b)));
}

/** Puts the colliders of every speed limit and village sign back as main had them before #1530, in place of today's: all else is then main's. */
function withOldSigns(boxes) {
  withoutForecourtEdge(boxes);
  const footway = LAYOUT.village.approach.noFootway ?? []; // (#1520's, made after everything else)
  boxes.splice(0, boxes.length, ...boxes.filter(([x, , z]) => !footway.some((s) => s.x === x && s.z === z)));
  const sign = ([, , , hx, hy, hz]) => (hx === 0.08 && hy === 1.1 && hz === 0.08) || (hx === 1.3 && hy === 0.8 && hz === 0.9);
  const first = boxes.findIndex(sign);
  const now = boxes.filter(sign).length;
  expect(boxes.slice(first, first + now).every(sign)).toBe(true); // made one after the other, straight after the bench at the street's far end
  const { junction, rest } = signsBefore1530();
  boxes.splice(first, now, ...rest);
  boxes.splice(first - 1, 0, ...junction);
  withoutLaneHouses(boxes); // moved since (#1520)
}

/** Puts back the collider of the post the street's repeater had to itself before #1529, where main had it: straight after the two 20s at the street's ends. */
function withRepeaterPost(boxes) {
  withOldSigns(boxes);
  const repeater = streetLimitSigns(villageShape(LAYOUT)).find((s) => s.repeater);
  const before = signsBefore1530().rest.at(-1);
  const i = boxes.findIndex(([x, , z]) => x === before[0] && z === before[2]);
  boxes.splice(i + 1, 0, [repeater.x, heights.heightAt(repeater.x, repeater.z) + 1, repeater.z, 0.08, 1.1, 0.08]);
}

/** Puts main's flag back at the bus bay in place of the kit's (#1548), its box where it was all along: facing the road, on its concrete foot. */
function withMainsFlag(scene) {
  let flag;
  scene.traverse((o) => { if (o.name === 'busStopFlag') flag = o.parent; });
  flag.clear();
  flag.rotation.y += Math.PI / 2;
  const add = (geo, x, y, z) => { const m = new THREE.Mesh(geo); m.position.set(x, y, z); flag.add(m); };
  add(new THREE.CylinderGeometry(0.035, 0.04, 3.1, 8), 0, 1.4, 0);
  add(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), 0, 2.96, 0);
  add(new THREE.BoxGeometry(0.4, 0.12, 0.4), 0, -0.12, 0);
  add(new THREE.PlaneGeometry(0.42, 0.56), 0, 2.55, 0.06);
  add(new THREE.BoxGeometry(0.44, 0.58, 0.02), 0, 2.55, 0.045);
  for (const y of [2.35, 2.75]) add(new THREE.BoxGeometry(0.1, 0.04, 0.1), 0, y, 0.02);
  add(new THREE.BoxGeometry(0.34, 0.46, 0.05), 0, 1.55, 0.07);
  add(new THREE.PlaneGeometry(0.28, 0.4), 0, 1.55, 0.0955);
}

/** Puts back the national limit disc that stood across the A-road from the lane's north junction (#1534 took it out), where main had it, after the junction's grit bin. */
function withNorthDisc(scene, boxes) {
  withMainsFlag(scene);
  const [s, ...rest] = junctionSites(roadNetwork(LAYOUT), LAYOUT.junctions);
  const bin = junctionFittings([s, ...rest]).find((f) => f.kind === 'gritBin');
  const [x, z] = [s.mouth.x + s.out.x * (s.aHalf + 2.4), s.mouth.z + s.out.z * (s.aHalf + 2.4)];
  const y = heights.heightAt(x, z);
  const group = scene.children.find((g) => g.children.some((o) => o.position.x === bin.x && o.position.z === bin.z));
  const disc = buildNationalLimitSign();
  disc.position.set(x, y - 0.04, z);
  disc.rotation.y = Math.atan2(-s.out.x, -s.out.z);
  group.add(disc);
  group.children.splice(group.children.findIndex((o) => o.position.x === bin.x && o.position.z === bin.z) + 1, 0, group.children.pop());
  boxes.splice(boxes.findIndex((b) => b[0] === bin.x && b[2] === bin.z) + 1, 0, [x, y + 1.1, z, 0.07, 1.1, 0.07, 0]);
}

/** Takes out the A-road's direction signs and their posts and puts back the fingerpost the village's flag replaced (#1532), where main had it. */
function withFingerpost(scene, boxes) {
  withNorthDisc(scene, boxes);
  const net = roadNetwork(LAYOUT);
  const posts = directionSignsOf(net, LAYOUT).flatMap((s) => s.posts);
  boxes.splice(0, boxes.length, ...boxes.filter((b) => !posts.some((p) => p.x === b[0] && p.z === b[2])));
  const group = scene.children.find((g) => g.children.some((o) => o.name === 'directionSigns'));
  group.remove(group.children.find((o) => o.name === 'directionSigns'));
  const site = junctionSites(net, LAYOUT.junctions).find((s) => s.id === 'village');
  const flag = junctionFittings([site]).find((f) => f.kind === 'placeFlag');
  const old = buildFingerpostArms(() => 0.5, [{ lines: site.lines, yaw: 0 }]);
  old.position.set(flag.x, heights.heightAt(flag.x, flag.z) - 0.04, flag.z);
  old.rotation.y = Math.atan2(-site.aDir.z, site.aDir.x);
  const heap = junctionFittings(junctionSites(net, LAYOUT.junctions)).find((f) => f.kind === 'gritHeap'); // the fitting made after it
  const before = group.children.findIndex((o) => o.position.x === heap.x && o.position.z === heap.z);
  group.add(old);
  group.children.splice(before, 0, group.children.pop());
}

describe("the A-road's direction signs (#1532)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("are all the A-road changed: taken out, with the fingerpost put back, every collider and everything drawn is main's", () => {
    expect(built('buildARoadProps', withFingerpost)).toEqual({ colliders: 370, colliderHash: '30153484', drawnHash: '8fe5281e' });
  });
});

describe('the speed limit and village signs where British roads have them (#1530)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('are all the village changed: with the signs back where main had them, every collider is main\'s', () => {
    const now = built('buildVillage', (_scene, boxes) => withOldSigns(boxes));
    if (process.env.LANE_VILLAGE_MOOR_HASHES) console.log(`HASH ${expect.getState().currentTestName}: ${now.colliders}, '${now.colliderHash}'`);
    expect([now.colliders, now.colliderHash]).toEqual([201, 'e8ebfea6']); // main's, counted the same way (and before the garage and the lane's houses moved, main's 219, 2b1a827a: #1520); 13dc9d4c before the street was bent (#1537)
  });

  it('are all the A-road changed: with the disc across from the village street put back, every collider and everything drawn is main\'s', () => {
    const now = built('buildARoadProps', (scene, boxes) => {
      withFingerpost(scene, boxes);
      const sites = junctionSites(roadNetwork(LAYOUT), LAYOUT.junctions);
      const s = sites.find((j) => j.id === 'village');
      const mine = junctionFittings(sites).filter((f) => f.site === 'village');
      const [x, z] = [s.mouth.x + s.out.x * (s.aHalf + 2.4), s.mouth.z + s.out.z * (s.aHalf + 2.4)];
      const y = heights.heightAt(x, z);
      const heap = mine.find((f) => f.kind === 'gritHeap'); // the last fitting made before it
      const group = scene.children.find((g) => g.children.some((o) => o.position.x === heap.x && o.position.z === heap.z));
      const after = group.children.findIndex((o) => o.position.x === heap.x && o.position.z === heap.z);
      const disc = buildNationalLimitSign();
      disc.position.set(x, y - 0.04, z);
      disc.rotation.y = Math.atan2(-s.out.x, -s.out.z);
      group.add(disc);
      group.children.splice(after + 1, 0, group.children.pop());
      const post = mine.find((f) => f.kind === 'placeFlag'); // the last with a collider, where the fingerpost was (#1532)
      boxes.splice(boxes.findIndex((b) => b[0] === post.x && b[2] === post.z) + 1, 0, [x, y + 1.1, z, 0.07, 1.1, 0.07, 0]);
    });
    expect(now).toEqual({ colliders: 371, colliderHash: '0c9dcf25', drawnHash: '6aa46ca9' });
  });
});

describe("the street's repeater strapped to a lamp post (#1529)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('is all the village lost: with its old post put back, every collider is where main had it', () => {
    const now = built('buildVillage', (_scene, boxes) => withRepeaterPost(boxes));
    if (process.env.LANE_VILLAGE_MOOR_HASHES) console.log(`HASH ${expect.getState().currentTestName}: ${now.colliders}, '${now.colliderHash}'`);
    expect([now.colliders, now.colliderHash]).toEqual([202, '3c40d7b5']); // main's, counted without the lane's houses, as they have moved since (#1520); 7828f513 before the street was bent (#1537)
  });
});

/** Whether a collider is one of the small farm's yard things (#1514). */
const yardThing = ([x, , z]) => {
  const { trough, pallets, churns, parked } = smallFarmYardSpots(LAYOUT.village.approach.farm);
  return [trough, ...Object.values(pallets), ...churns, parked].some((p) => p.x === x && p.z === z);
};

describe('the garage moved to the corner of the lane and the street (#1520)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("is all the village changed: with its colliders and the lane end's two 20s taken out, every collider is where main had it", () => {
    const [ox, oz] = fromPlan([0, 0]);
    const within = (x, z, [x0, z0, x1, z1]) => x - ox > x0 && x - ox < x1 && z - oz > z0 && z - oz < z1;
    const now = built('buildVillage', (_scene, boxes) => {
      const garage = ([x, , z]) => within(x, z, [907.7, 667, 929, 714]) || within(x, z, [940, 586, 956, 614]); // where it is and where it was (the lane's houses stand on the west of that now, and go with their old plots below)
      const sign = ([x, , z, hx, hy]) => hx === 0.08 && hy === 1.1 && within(x, z, [920, 715, 929, 727]);
      boxes.splice(0, boxes.length, ...boxes.filter((b) => !garage(b) && !sign(b)));
      withoutLaneHouses(boxes);
    });
    if (process.env.LANE_VILLAGE_MOOR_HASHES) console.log(`HASH ${expect.getState().currentTestName}: ${now.colliders}, '${now.colliderHash}'`);
    expect([now.colliders, now.colliderHash]).toEqual([172, '603856f6']); // main's, counted the same way (203, 95e4003f with the lane's houses in, and the same with the garage up the lane); 01ffccdf before the street was bent (#1537)
  });
});

describe('the houses, the signs and the footway of the lane (#1520)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('are all the village changed: with them out, where they are and where they were, every collider is where main had it', () => {
    const now = built('buildVillage', (_scene, boxes) => withoutLaneHouses(boxes));
    if (process.env.LANE_VILLAGE_MOOR_HASHES) console.log(`HASH ${expect.getState().currentTestName}: ${now.colliders}, '${now.colliderHash}'`);
    expect([now.colliders, now.colliderHash]).toEqual([198, 'f00075ae']); // main's, counted the same way; 71306733 before the street was bent (#1537)
  });

  it("and the gate where they were is all the lane's fittings gained: taken out, every collider is where main had it", () => {
    const now = built('buildLaneFittings', (_scene, boxes) => {
      const [x, z] = fromPlan([912.8, 520]);
      boxes.splice(0, boxes.length, ...boxes.filter((b) => !(Math.abs(b[0] - x) < 1 && Math.abs(b[2] - z) < 3)));
    });
    if (process.env.LANE_VILLAGE_MOOR_HASHES) console.log(`HASH ${expect.getState().currentTestName}: ${now.colliders}, '${now.colliderHash}'`);
    expect([now.colliders, now.colliderHash]).toEqual([BEFORE_GATE.colliders, BEFORE_GATE.colliderHash]);
  });
});

/** The lane's fittings before the gate where the houses were (#1520). */
const BEFORE_GATE = { colliders: 17, colliderHash: '2ebb3e35' };

describe("the small farmhouse's garden (#1513)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('is all the village gained: its wall, two gateposts and gate taken out, every collider is where main had it', () => {
    const garden = smallFarmGarden(LAYOUT.village.approach.farm);
    const [x0, x1, z0, z1] = [garden.outside.minX - 0.1, garden.outside.maxX + 0.1, garden.outside.minZ - 0.1, garden.outside.maxZ + 0.1];
    let taken = 0;
    const now = built('buildVillage', (_scene, boxes) => {
      const left = boxes.filter(([x, , z, hx, , hz]) => !(x - hx > x0 && x + hx < x1 && z - hz > z0 && z + hz < z1 && !(hx === 0.2 && hz === 0.2))); // (the churns, 0.2 m, were there)
      taken = boxes.length - left.length;
      boxes.splice(0, boxes.length, ...left.filter((b) => !yardThing(b)));
      withRepeaterPost(boxes);
    });
    expect(taken).toBe(9); // six runs of wall, two posts, the gate
    if (process.env.LANE_VILLAGE_MOOR_HASHES) console.log(`HASH ${expect.getState().currentTestName}: ${now.colliders}, '${now.colliderHash}'`);
    expect([now.colliders, now.colliderHash]).toEqual([186, 'ce8a460d']); // main's, counted without the lane's houses (#1520); with them, 217, 6bd9e314: main's 208 (79903ef5) without the yard's trough, pallets and churns, which #1514 replaced; a4ea1d13 before the street was bent (#1537)
  });
});

describe("the small farm's yard things (#1514)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('are all the village changed: with the trough, the pallets, the churns and the pick-up taken out, every collider is where main had it', () => {
    let taken = 0;
    const now = built('buildVillage', (_scene, boxes) => {
      const left = boxes.filter((b) => !yardThing(b));
      taken = boxes.length - left.length;
      boxes.splice(0, boxes.length, ...left);
      withRepeaterPost(boxes);
    });
    expect(taken).toBe(7);
    if (process.env.LANE_VILLAGE_MOOR_HASHES) console.log(`HASH ${expect.getState().currentTestName}: ${now.colliders}, '${now.colliderHash}'`);
    expect([now.colliders, now.colliderHash]).toEqual([195, '8914d920']); // main's, counted without the lane's houses (#1520); with them, 226, 094789eb: main's 217 without the four it had for its trough, pallets and churns; 6ea9588a before the street was bent (#1537)
  });
});

/** Back Lane as main built it before #1241, with the footpath's stile standing on the common. */
// #1422 grew its weeds from the nature kit: drawn re-recorded, colliders and colliderHash exactly main's (Jamie, 24 December 2026, "OK sure": a pinned
// drawn hash may be re-recorded when the issue rebuilds that builder's pieces, its colliders and colliderHash exactly the same).
// #1492 latched and re-hung its field gates' leaves, re-recorded the same way.
// #1529 clipped its national limit signs' discs to their posts, re-recorded the same way.
// #1651, #1652, #1653 and #1650 changed its signs and its ford: re-recorded the same way as `BEFORE`'s, and with main's signs back the colliders are main's 863 and c0e5abde still.
// #1744, #1751, #1745 and #1752 moved its hedge and signs round the passing places: re-recorded the same way.
// #1749, #1748 and #1747 graded, closed and rebuilt its gateways: re-recorded the same way.
// #1756, #1759 and #1753 changed its end signs, its drains and its fingerpost: re-recorded the same way.
// #1760 grew its hedge over the Moor's bridle gates' gaps: its drawn re-recorded the same way, and with main's two lengths back the colliders are main's still.
const WITH_STILE = { colliders: 928, colliderHash: 'd20cf2b1', drawnHash: 'f986acb2' };
/** That stile's one fixed box as main made it on the farm's ground: x, y, z, its half sizes and its turn. */
const MAIN_STILE_BOX = [-522.02458, 34.84812, 425.79887, 0.62, 0.84769, 0.45, -1.86083];

/** Takes out the give-way signs and their warnings #1756 stood at Back Lane's two ends, and puts main's two national limit discs back, each after its end's single track sign. */
function withMainsEnds(boxes) {
  const road = roadNetwork(LAYOUT).road('backLane');
  const spots = laneSignSpots(road, heights.heightAt);
  const at = ({ x, z }) => boxes.findIndex((b) => b[0] === x && b[2] === z);
  for (const s of spots.filter((q) => q.kind === 'giveWay' || q.kind === 'giveWayAhead')) {
    expect(at(s)).toBeGreaterThan(-1);
    boxes.splice(at(s), 1);
  }
  for (const [i, s] of spots.filter((q) => q.kind === 'singleTrack').entries()) {
    const p = sidePoint(road, i ? s.s + 5 : 5, s.side, hedgeOffset(road, i ? s.s + 5 : 5, s.side) - 1.3);
    boxes.splice(at(s) + 1, 0, [p.x, heights.heightAt(p.x, p.z) + 1, p.z, 0.07, 1.1, 0.07]);
  }
}

/**
 * Puts main's boxes back round the posts of the warnings, chevrons and depth gauge Back Lane had before #1651, #1652, #1653 and #1650, in place of the ones it has now. They are
 * made together, after the passing places' and before the fingerpost's.
 */
function withMainsLaneSigns(boxes) {
  const road = roadNetwork(LAYOUT).road('backLane');
  const at = ({ x, z }) => boxes.findIndex((b) => b[0] === x && b[2] === z);
  const fp = at(laneFingerpost(road));
  const last = laneSignSpots(road, heights.heightAt).filter((s) => s.kind === 'passingPlace').at(-1);
  const from = boxes.findLastIndex((b) => b[0] === last.x && b[2] === last.z) + 1;
  expect(from).toBeGreaterThan(0);
  const hairpins = road.hairpins.map(([x, z]) => sAlong(road, x, z));
  const ford = sAlong(road, road.ford.at[0], road.ford.at[1]);
  const spots = [
    [Math.min(...hairpins) - 55, 1], [Math.max(...hairpins) + 55, -1],
    ...hairpins.flatMap((h) => [-9, 0, 9].map((d) => [h + d, outsideOf(road, h + d)])),
    [ford - road.ford.reach - 8, 1], [ford + road.ford.reach + 8, -1],
  ].map(([s, side]) => sidePoint(road, s, side, hedgeOffset(road, s, side) - 1.3));
  spots.push(sidePoint(road, ford - 4, 1, road.halfWidth + 0.9));
  const now = boxes.splice(from, fp - from, ...spots.map((p) => [p.x, heights.heightAt(p.x, p.z) + 1, p.z, 0.07, 1.1, 0.07]));
  return now.length;
}

describe("Back Lane's signs (#1651, #1652, #1653, #1650)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("are the only colliders that changed: with main's eleven put back, every one is main's", () => {
    let mine = 0;
    const now = built('buildBackLaneProps', (_scene, boxes) => {
      withMainsEnds(boxes);
      mine = withMainsLaneSigns(boxes);
    });
    expect(mine).toBe(17); // twelve warnings, four chevron boards and the gauge
    expect([now.colliders, now.colliderHash]).toEqual([919, 'ecbea717']); // main's were 862 and d3319881 before the hedge and the other signs moved round the passing places (#1744, #1751, #1745, #1752); df852467 before the gates' ground was graded (#1749)
  });
});

describe("Back Lane's hedge, trees and signs round its passing places (#1744, #1751, #1745, #1752)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  const HEDGE_HALF = 1.3; // hedgeSolid.ts `HEDGE_SOLID_HALF`, the half thickness of no other box of these builders'
  const SIGN_POST = 0.07;
  // 0429be28 since #1749 graded the ground at its gates: a1edf6fe with the ten gateposts at their old heights.
  // Main's own, counted the same way, but for Back Lane's: f8ac5494 there, as one tree in the hedge, 675 m along where it starts to swing out, stands a centimetre further out with it.
  const LEFT = { buildBackLaneProps: [84, '0429be28', 0.8302248258425154], buildMoorProps: [355, '61a9d7f0', 0.26137244027235773], buildARoadProps: [35, '8a7f2d2c', 0.3628073603499749] };
  it.each(Object.entries(LEFT))('are all the colliders that moved: without the hedge boxes and the sign posts, every one of %s is main\'s, in its order, and no chance drawn is another\'s', (name, main) => {
    const chance = streamFor(name);
    const now = built(name, (_scene, boxes) => boxes.splice(0, boxes.length, ...boxes.filter((b) => b[5] !== HEDGE_HALF && b[3] !== SIGN_POST)), chance);
    expect([now.colliders, now.colliderHash, chance()]).toEqual(main);
  });
});

describe("Back Lane's stile taken off the common (#1241)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('is all that went: put back where main had it, after the fingerpost, every collider and everything drawn is main\'s', () => {
    const road = roadNetwork(LAYOUT).road('backLane');
    const fp = laneFingerpost(road);
    const now = built('buildBackLaneProps', (scene, boxes) => {
      // The stile's box was made straight after the fingerpost's, and its model added to the same group straight after the fingerpost's.
      const at = boxes.findIndex((b) => b[0] === fp.x && b[2] === fp.z);
      expect(at).toBeGreaterThan(-1);
      boxes.splice(at + 1, 0, MAIN_STILE_BOX);
      const post = scene.getObjectsByProperty('name', 'backLane').flatMap((g) => g.children).find((o) => o.position.x === fp.x && o.position.z === fp.z);
      const s = sAlong(road, road.footpath.at[0], road.footpath.at[1]);
      const side = footpathSide(road);
      const p = sidePoint(road, s, side, hedgeOffset(road, s, side));
      const stile = buildStile(() => 0.5);
      stile.position.set(p.x, heights.heightAt(p.x, p.z), p.z);
      stile.rotation.y = Math.atan2(-p.tz, p.tx);
      const group = post.parent;
      group.children.splice(group.children.indexOf(post) + 1, 0, stile);
      stile.parent = group;
    });
    expect(now).toEqual(WITH_STILE);
    expect(BEFORE.buildBackLaneProps.colliders).toBe(WITH_STILE.colliders - 1);
  });
});

/** What the street's bends left alone, by plan place: the garage and the lane's mouth, the pub and its car park, the last house and the A-road's end, and everything along the lane; but for the lamp posts, which are set out along the street. */
const LEFT_ALONE = [[880, 440, 966, 712.5], [966, 685, 992.5, 712.5], [1216, 690, 1300, 704], [1230, 705, 1300, 730]];

describe("the street houses' gardens (#1528)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("changed no collider but their own: with them out and main's hedges and sheds back, every one is main's, and no chance drawn is another's", () => {
    const chance = streamFor('buildVillage');
    const now = built('buildVillage', (_scene, boxes) => withMainsGardens(boxes), chance);
    expect([now.colliders, now.colliderHash]).toEqual([389, '4778657a']);
  });
});

describe('the village street bent (#1537)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("moved nothing at the lane's end, the garage, the pub, its car park and what is parked in it, the last house or the A-road's end, nor any chance drawn", () => {
    const [ox, oz] = fromPlan([0, 0]);
    const chance = streamFor('buildVillage');
    const still = built('buildVillage', (_scene, boxes) => {
      withMainsGardens(boxes);
      const stays = ([x, , z, hx]) => hx !== VILLAGE_SOLID.lamp && LEFT_ALONE.some(([x0, z0, x1, z1]) => x - ox > x0 && x - ox < x1 && z - oz > z0 && z - oz < z1);
      boxes.splice(0, boxes.length, ...boxes.filter(stays));
    }, chance);
    const next = chance(); // as many drawn as on main leaves the stream where main left it
    if (process.env.LANE_VILLAGE_MOOR_HASHES) console.log(`HASH ${expect.getState().currentTestName}: ${still.colliders}, '${still.colliderHash}', ${next}`);
    expect([still.colliders, still.colliderHash, next]).toEqual([265, 'f61ae3fe', 0.5856729686126793]); // main's, counted the same way
  });
});

describe("the pub's car park walled (#1536)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("is made after everything else: with its colliders taken out every other is main's", () => {
    const mine = carParkThings(villageShape(LAYOUT));
    const now = built('buildVillage', (_scene, boxes) => {
      withoutPubGarden(boxes); // made after it since (#1543)
      const cut = boxes.splice(-mine.length);
      expect(cut.map(([x, , z]) => [x, z].map((v) => v.toFixed(3)).join())).toEqual(expect.arrayContaining(mine.map((t) => [t.x, t.z].map((v) => v.toFixed(3)).join())));
    });
    expect([now.colliders, now.colliderHash]).toEqual([790, '68adae68']);
  });
});

describe("the pub's sign, tables and chairs (#1543)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("are made after everything else: with their colliders taken out every other is main's, and no chance drawn is another's", () => {
    const chance = streamFor('buildVillage');
    const now = built('buildVillage', (_scene, boxes) => withoutPubGarden(boxes), chance);
    expect([now.colliders, now.colliderHash, chance()]).toEqual([846, 'f98deec5', 0.5856729686126793]);
  });
});

describe("the shop's front (#1544)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("is made after everything else: with main's three crates back in its place every collider is main's, and no chance drawn is another's", () => {
    const chance = streamFor('buildVillage');
    const now = built('buildVillage', () => {}, chance);
    expect([now.colliders, now.colliderHash, chance()]).toEqual([859, '2fc386d7', 0.5856729686126793]);
  });
});

describe('the telephone kiosk (#1545)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("is all that moved: with its box back where main had it every collider is main's, and no chance drawn is another's", () => {
    const chance = streamFor('buildVillage');
    const now = built('buildVillage', null, chance, withMainsKiosk);
    expect([now.colliders, now.colliderHash, chance()]).toEqual([863, 'cbb82d64', 0.5856729686126793]);
  });
});

describe("the street's pillar box and far bench (#1546)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("are all that moved: with their boxes back where main had them every collider is main's, and no chance drawn is another's", () => {
    const chance = streamFor('buildVillage');
    const now = built('buildVillage', null, chance, withMainsCastings);
    expect([now.colliders, now.colliderHash, chance()]).toEqual([863, 'e439f508', 0.5856729686126793]);
  });
});

describe('the green (#1547)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("is all that changed: without what it added, and its bench and memorial where main had them, every collider is main's, and no chance drawn is another's", () => {
    const chance = streamFor('buildVillage');
    const now = built('buildVillage', null, chance, withMainsGreen);
    expect([now.colliders, now.colliderHash, chance()]).toEqual([863, '969934df', 0.5856729686126793]);
  });
});

describe('the bus stops (#1548)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("are all that changed: without them, and main's one box round its shelter back, every collider is main's, and no chance drawn is another's", () => {
    const chance = streamFor('buildVillage');
    const now = built('buildVillage', null, chance, withMainsBusStop);
    expect([now.colliders, now.colliderHash, chance()]).toEqual([901, 'ba3bd1e8', 0.5856729686126793]);
  });
  it("are all the A-road changed: with main's flag back at its bus bay every collider and everything drawn is main's", () => {
    expect(built('buildARoadProps', withMainsFlag)).toEqual({ colliders: 375, colliderHash: 'b0bf522a', drawnHash: '8a0f939a' });
  });
});

describe("the A-road's cat's eyes, clear of its dashes (#1675)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it("are all that changed: with them left out every collider and everything drawn is main's", () => {
    const without = (scene) => {
      const eyes = scene.getObjectByName('catsEyes');
      expect(eyes).toBeDefined();
      eyes.removeFromParent();
    };
    expect(built('buildARoadProps', without)).toEqual({ colliders: 375, colliderHash: 'b0bf522a', drawnHash: 'c9b89668' });
  });
});

describe("the Moor's spring", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('is all of the Moor that changed when its water was laid in a lip of earth: without it every mesh is where it was, and no chance drawn is another\'s', () => {
    const chance = streamFor('buildMoorProps');
    const [sx, sz] = LAYOUT.moor.spring.at;
    const without = (scene) => {
      const its = ['moorGrid', 'bridleGate', 'moorGridRails'].flatMap((n) => scene.getObjectsByProperty('name', n)); // rebuilt since (#1760): left out of main's too, whose hash was c548d915 with them
      scene.updateMatrixWorld(true);
      scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && Math.hypot(o.matrixWorld.elements[12] - sx, o.matrixWorld.elements[14] - sz) < 1.2 && !its.includes(o)) its.push(o); });
      const lip = scene.getObjectByName('springLip'); // laid out where it is, so its own place is the farm's middle
      for (const o of [...its, lip, scene.getObjectByName('springRunnel')]) o?.removeFromParent(); // (the runnel the stream rises in came with #1760)
    };
    const now = built('buildMoorProps', without, chance);
    expect([now.colliders, now.colliderHash, now.drawnHash, chance()]).toEqual([363, '029fb73f', 'bb2d623c', 0.26137244027235773]);
  });
});
