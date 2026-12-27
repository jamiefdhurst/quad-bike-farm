// The village drawn (world/village.ts has its shapes): the side road off the lane with its pavements and kerbs, the pub with its car park and beer
// garden, the shop you can walk into, the garage and its pumps, five cottages, the green with its oak, the phone box, the bus shelter, lamps,
// the village sign and the speed limit signs, drystone walls shutting the village in and a gate across the road's end. All procedural, with
// colliders. Everything is merged into a few meshes per building, and the whole lot hides when you are a long way off (villageHost.ts).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { villageShape, roadMarks, pavementSkip, STREET_LIFT, PAVEMENT_LIFT, PAVEMENT_FROM, PAVING_LONG, TERRACE_LIFT, PAVEMENT_END, pavementEndRun, pavementEndRows, besideRun } from './village.ts';
import { roadStrip as sharedStrip, paintMarks as sharedMarks, kerbFace as sharedKerb, topOf, mouthedStrip, mouthKerbMeshes, raisedPaint, FLAT_PAINT } from './roadMesh.ts';
import { approachSlabs, giveWaySlabs, triangleSlabs } from './roadMouth.ts';
import { buildGiveWaySign } from './roadSigns.ts';
import { makeVillageMaterials } from './villageMaterials.ts';
import { buildGarageCorner, buildLaneFootway } from './garageCornerProps.ts';
import { buildCottage, buildPub, buildCarPark, buildShop, buildGarage } from './villageBuildings.ts';
import { buildHouse } from './villageHouses.ts';
import { lampSpots, limitSignSpots, giveWaySpot, greenSpots, HOUSE_DESIGNS, VILLAGE_SOLID } from './villagePlaces.ts';
import { buildFarm, apronTop } from './villageFarm.ts';
import { frontPaving, pavementEdgeAt, streetTurnAt, type FrontPaving } from './villageFronts.ts';
import { BENCH_PAD } from './streetCastings.ts';
import { LANE_GARDEN_GROUND } from './laneGardenProps.ts';
import { gardenAprons, gardenPaths } from './streetGardens.ts';
import { buildStreetGarden, STREET_GARDEN_GROUND } from './streetGardenProps.ts';
import { buildCarParkEdge, CAR_PARK_GROUND } from './carParkProps.ts';
import { buildPubGarden } from './pubGardenProps.ts';
import { lampPost, limitPost, streetBench, approachSigns, footwaySigns } from './villageFurniture.ts';
import { roadClosedTexture, noticeTexture, shopGoodsMaterial, VILLAGE_SIGN_DRAWS } from './villageTextures.ts';
import { buildShopFront } from './shopFrontProps.ts';
import { phoneBox } from './phoneKioskProps.ts';
import { shopGoodsTexture } from './shopFrontTextures.ts';
import { stream } from '../core/random.ts';
import { skipDraws, streamFor } from './propStreams.ts';
import { paletteMaterial } from './kits/palette.ts';
import { gravelEnd } from './kits/ground.ts';
import { worldBox } from './outbuildingProps.ts';
import { gateLeaf, gatePost } from './kits/gates.ts';
import { drystoneWall, type WallSide } from './kits/walls.ts';
import { enableShadows } from './assets.ts';
import { cone } from './startLine.ts';
import { buildFarVersion, buildFarGlow, type FarShapes } from './farVersion.ts';
import { garageFarShapes } from './garageFar.ts';
import type { FarShare } from './farDetail.ts';
import type { VillageContext, VillageProxy, PumpProxy, VillageBuilding } from './villageBuildings.ts';
import type { RoadMark } from './roadMesh.ts';
import type { BuildContext } from './buildContext.ts';
import type { VillageShape } from './village.ts';
import type { TerrainHeight } from './terrainHeight.ts';

/** The village's context before its root has a group for the street furniture (`into`). */
type VillageBase = Omit<VillageContext, 'furniture' | 'rootGroup'>;

/** A vertex of a sheet: where it is and its texture's place. */
interface SheetVertex { x: number; y: number; z: number; u: number; v: number }

/** The sheets of one material, building up. */
interface SheetPart { pos: number[]; uv: number[]; idx: number[] }

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const ROAD_LIFT = STREET_LIFT;
const KIOSK_DRAWS = 3044; // what the old kiosk's sign and notice drew (#1545), so all after it is as it was
const BEYOND_OUTER = 2.3; // m the road past the gate's hedges stand out from its edge, at their outer face
const BEYOND_HEDGE = 2.4; // m the hedges stand over that road

/** A mesh in several materials as one mesh for each, where it stands, as a merged geometry keeps no groups and would draw nothing of it (#1514); any other as it is. */
function inOneMaterial(o: THREE.Mesh): THREE.Mesh[] {
  const { material } = o;
  if (!Array.isArray(material)) return [o];
  const whole = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
  const parts = whole.groups.map(({ start, count, materialIndex }) => {
    const geo = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(whole.attributes)) geo.setAttribute(name, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize, a.normalized));
    const part = new THREE.Mesh(geo, material[materialIndex ?? 0]);
    part.matrixWorld.copy(o.matrixWorld);
    return part;
  });
  o.removeFromParent();
  o.geometry.dispose();
  return parts;
}

/**
 * Merges every mesh under `root` (its sub-groups too) into one mesh per material, baked into `root`'s frame. Walls, roofs and windows never move,
 * so nothing is lost; meshes with `userData.proxyId` (things to look at and press E on) and cars are left as they are.
 */
export function mergeInto(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const byMaterial = new Map<THREE.Material | THREE.Material[], THREE.BufferGeometry[]>();
  const unshadowed: typeof byMaterial = new Map(); // what says it throws no shadow, by itself (#1546)
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && !o.userData.proxyId && !o.userData.keep) meshes.push(o);
  });
  for (const o of meshes.flatMap(inOneMaterial)) {
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
    const kept = ['position', 'normal', 'uv', ...(o.material instanceof THREE.Material && o.material.vertexColors ? ['color'] : [])]; // the bedding's shade (#1511)
    for (const name of Object.keys(geo.attributes)) if (!kept.includes(name)) geo.deleteAttribute(name);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    const into = o.userData.noShadow ? unshadowed : byMaterial;
    const geos = into.get(o.material) ?? [];
    if (!into.has(o.material)) into.set(o.material, geos);
    geos.push(geo);
    o.removeFromParent(); // (each was found under the root, so it has a parent)
    o.geometry.dispose();
  }
  for (const into of [byMaterial, unshadowed]) for (const [material, geos] of into) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    if (into === unshadowed) mesh.userData.noShadow = true;
    root.add(mesh);
  }
}

/** A strip along the road's samples from offset `a` to `b` across (positive is the right of the way it runs: the north side heading west, the south heading east), lying `lift` m over the ground. */
function roadStrip(
  ctx: Pick<VillageContext, 'S' | 'heights' | 'root'>, a: number, b: number, lift: number, material: THREE.Material,
  opts: Parameters<typeof sharedStrip>[5] = {},
): THREE.Mesh[] {
  const strips = sharedStrip({ samples: ctx.S.road, heights: ctx.heights }, a, b, lift, material, opts);
  for (const m of strips) ctx.root.add(m);
  return strips;
}

/** Paint on the road: each mark is { s, len, a, b } (world/roadMesh.ts), merged into one mesh. */
function paintMarks(ctx: Pick<VillageContext, 'S' | 'heights' | 'root'>, marks: readonly RoadMark[], material: THREE.Material, lift: number): void {
  const mesh = sharedMarks({ samples: ctx.S.road, heights: ctx.heights }, marks, material, lift);
  if (mesh) ctx.root.add(mesh);
}

/**
 * The two pavements' ends by the A-road (#1531): the paving carried on down a dropped kerb and in to a point beside the road, in a bed of gravel that runs out into
 * the verge, with loose chips over it. In the street's own paving and kerb; the chips' places come from a stream of their own, so nothing after them moves.
 */
function pavementEnds(ctx: Pick<VillageContext, 'S' | 'M' | 'heights' | 'root'>, layout: Parameters<typeof pavementEndRun>[0]): void {
  const run = pavementEndRun(layout);
  if (!run) return;
  const { S, M, heights } = ctx;
  const random = streamFor('pavementEnds');
  const [hw, curb] = [S.roadHalfWidth, S.curb];
  const rows = pavementEndRows(hw, curb);
  const gravel = paletteMaterial('gravel');
  const { drop, bed, beyond } = PAVEMENT_END;
  const parts = new Map<THREE.Material, SheetPart>();
  const chips: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    /** A vertex `o` m out from the road's middle on this side, `up` m over the ground there. */
    const at = (s: number, o: number, up: number, u: number, v: number): SheetVertex => {
      const { x, z } = besideRun(run, s, side * o);
      return { x, y: heights.heightAt(x, z) + up, z, u, v };
    };
    /** Rows wound to face up on either side of the road. */
    const facing = (list: SheetVertex[][]): SheetVertex[][] => (side > 0 ? list.map((r) => [...r].reverse()) : list);
    const last = S.road.length - 1;
    sheet(parts, facing(rows.map(({ s, outer, top }) => [0, 0.5, 1].map((t) => {
      const o = hw + (outer - hw) * t;
      return at(s, o, top, (side < 0 ? curb - o : o - hw) / (curb - hw), (last + s) / PAVING_LONG);
    }))), M.paving);
    // Its kerb, dropping with it, and an edging down its outer side into the gravel.
    sheet(parts, facing(rows.map(({ s, top }) => [at(s, hw, ROAD_LIFT - 0.03, 0, s), at(s, hw, top, 1, s)])), M.kerb);
    sheet(parts, facing(rows.map(({ s, outer, top }) => [at(s, outer, top, 0, s), at(s, outer, -0.05, 1, s)])), M.kerb);
    // The gravel: under the paving's edge and out past it, sinking into the verge all round, so its own edge is where the ground comes up through it.
    const outside = (s: number): number => {
      const wide = curb + beyond;
      const end = clamp01((s - drop) / (bed - drop));
      return (hw + 0.1 + (wide - hw - 0.1) * (1 - smooth(end))) * clamp01(0.9 + s * 0.2);
    };
    const swing = [random(), random(), random()].map((v) => v * 6);
    const end = gravelEnd({
      from: -0.6, to: bed, step: 0.15, clear: 2, chips: 150, heightAt: heights.heightAt, sunk: (s) => (s < 0 ? 0.1 : 0),
      at: (s, t) => {
        const ragged = Math.sin(s * 2.1 + swing[0]) * 0.09 + Math.sin(s * 6.7 + swing[1]) * 0.06 + Math.sin(s * 15 + swing[2]) * 0.05; // it wanders in and out rather than in steps
        const o = hw + 0.005 + (Math.max(0.05, outside(s) - hw + ragged)) * t;
        return { ...besideRun(run, s, side * o), u: o, v: s };
      },
    }, random);
    sheet(parts, facing(end.rows), gravel);
    chips.push(...end.chips);
  }
  benchPad(ctx, (rows, material) => sheet(parts, rows, material)); // in the same sheets, as it is by the north one's end (#1546)
  for (const m of [...[...parts].map(([material, part]) => sheetMesh(part, material)), new THREE.Mesh(mergeGeometries(chips), gravel)]) {
    m.name = 'pavementEnd';
    ctx.root.add(m);
  }
}

/** The paved pad the bench at the street's far end stands on (#1546), from under the pavement's back edge out behind it, an edging down each of its other sides into the grass. */
function benchPad({ S, M, heights }: Pick<VillageContext, 'S' | 'M' | 'heights'>, lay: (rows: SheetVertex[][], material: THREE.Material) => void): void {
  const { half, deep } = BENCH_PAD;
  const cx = S.v.farBench.x;
  const at = (x: number, out: number, sunk = 0): SheetVertex => { // `out` m behind the pavement's back edge
    const z = pavementEdgeAt(S, x, false) - out;
    const top = PAVEMENT_LIFT - UNDER_PAVEMENT.below + (TERRACE_LIFT - PAVEMENT_LIFT + UNDER_PAVEMENT.below) * clamp01(out / 0.3);
    return { x, y: heights.heightAt(x, z) + (sunk ? -0.05 : top), z, u: x / 1.2, v: z / 1.2 };
  };
  const along = Array.from({ length: 6 }, (_, i) => cx - half + (i / 5) * 2 * half);
  const outs = [-UNDER_PAVEMENT.in, 0.3, deep / 2, deep];
  lay(along.map((x) => outs.map((o) => at(x, o))), M.paving);
  const skirt = (line: readonly (readonly [number, number])[]): void => lay(line.map(([x, o]) => [at(x, o), at(x, o, 1)]), M.kerb);
  skirt(along.map((x) => [x, deep] as const));
  skirt([...outs].map((o) => [along[0], o] as const));
  skirt([...outs].reverse().map((o) => [along[5], o] as const));
  // The pavement's own back edge on from it: to where its end's edging starts, and back to the garden's hedge.
  const last = S.road[S.road.length - 1];
  const edgeEnd = last.x + (S.eastward ? 1 : -1) * last.tz * S.curb;
  for (const [from, to] of [[cx - half - 1, cx - half], [cx + half, edgeEnd]]) {
    const back = [0, 0.5, 1].map((t) => from + (to - from) * t);
    lay(back.map((x) => [{ ...at(x, 0), y: heights.heightAt(x, pavementEdgeAt(S, x, false)) + PAVEMENT_LIFT }, at(x, 0, 1)]), M.kerb);
  }
}

/** m: how far the paving before a building goes in under the pavement's edge, and how far below its top. */
const UNDER_PAVEMENT = { in: 0.04, below: 0.006 };

/** A flat patch of paving over the ground from (x0, z0) to x1 and, at each x, the z `to` gives, following it on a 1 m grid, `lift` m up.
 * Where it `meets` the pavement its last metre comes up to the pavement's height and goes in under its edge, or the grass showed between them from over it (#1537). */
function groundPatch(ctx: Pick<VillageContext, 'heights' | 'root'>, { minX: x0, maxX: x1, from: z0, to, meets }: FrontPaving, lift: number, material: THREE.Material): void {
  const nx = Math.max(1, Math.ceil(x1 - x0));
  const nz = Math.max(1, Math.ceil(Math.max(Math.abs(to(x0) - z0), Math.abs(to(x1) - z0))));
  const south = to(x0) > z0; // which way it runs from the building: the way its triangles are wound to face up
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = x0 + ((x1 - x0) * i) / nx;
      const last = meets && j === nz;
      const z = z0 + ((to(x) - z0) * j) / nz + (last ? (south ? UNDER_PAVEMENT.in : -UNDER_PAVEMENT.in) : 0);
      pos.push(x, ctx.heights.heightAt(x, z) + (last ? PAVEMENT_LIFT - UNDER_PAVEMENT.below : lift), z);
      uv.push(x / 1.2, z / 1.2);
      if (i > 0 && j > 0) {
        const a = j * (nx + 1) + i;
        const b = (j - 1) * (nx + 1) + i;
        if (south) idx.push(b - 1, a - 1, b, b, a - 1, a);
        else idx.push(b - 1, b, a - 1, b, a, a - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  m.userData.keep = true;
  m.frustumCulled = false;
  ctx.root.add(m);
}

/** A vertical face along the road at offset `off`, from `y0` to `y1` over the ground: a kerb. */
function kerbFace(
  ctx: Pick<VillageContext, 'S' | 'heights' | 'root'>, off: number, y0: number, y1: number, material: THREE.Material, opts?: Parameters<typeof sharedKerb>[5],
): void {
  ctx.root.add(sharedKerb({ samples: ctx.S.road, heights: ctx.heights }, off, y0, y1, material, opts));
}

/** A bus shelter: timber posts and roof rail, glazed back and ends, a bench, a timetable, facing the road. */
function busShelter(ctx: VillageContext): void {
  const { M, S, heights, random } = ctx;
  const { x, z } = S.v.busStop;
  const y = heights.heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const turn = streetTurnAt(S, x);
  g.rotation.y = Math.PI + turn; // open to the north, along the kerb
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number): THREE.Mesh => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(px, py, pz);
    g.add(o);
    return o;
  };
  const W = VILLAGE_SOLID.shelter.w; // as the placement list has it (villagePlaces.ts, #1228)
  const D = VILLAGE_SOLID.shelter.d;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.BoxGeometry(0.12, 2.5, 0.12), M.timber, sx * W / 2, 1.25, sz * D / 2);
  add(worldBox(W + 0.4, 0.1, D + 0.4, 0.6), M.timber, 0, 2.55, 0);
  const roof = add(new THREE.BoxGeometry(W + 0.5, 0.06, D + 0.5), M.lead, 0, 2.66, 0);
  roof.rotation.x = 0.06;
  add(new THREE.PlaneGeometry(W - 0.1, 1.9), M.clear, 0, 1.4, -D / 2);
  for (const sx of [-1, 1]) {
    const e = add(new THREE.PlaneGeometry(D - 0.1, 1.9), M.clear, sx * W / 2, 1.4, 0);
    e.rotation.y = Math.PI / 2;
  }
  add(new THREE.BoxGeometry(W - 0.2, 0.05, 0.4), M.timber, 0, 0.5, -D / 2 + 0.3);
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.05, 0.5, 0.35), M.iron, sx * (W / 2 - 0.3), 0.25, -D / 2 + 0.3);
  add(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshStandardMaterial({ map: noticeTexture(random, 'BUS TIMES', 10), roughness: 0.6 }), 0.9, 1.3, -D / 2 + 0.03);
  add(new THREE.BoxGeometry(0.7, 0.12, 0.05), M.signGlow, 0, 2.45, -D / 2 + 0.05);
  ctx.root.add(g);
  ctx.groups.push(g);
  ctx.fixedBox(x, y + 1.2, z, W / 2 + VILLAGE_SOLID.shelter.over, 1.25, D / 2 + VILLAGE_SOLID.shelter.over, turn);
}

/** An oak: a tapering trunk, three boughs and a crown of leafy blobs. Solid at the trunk. */
function oak(ctx: VillageContext, x: number, z: number, scale = 1): void {
  const { M, heights, random } = ctx;
  const y = heights.heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 4, 9), M.bark);
  trunk.position.y = 1.9;
  g.add(trunk);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + 0.4;
    const bough = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 2.6, 7), M.bark);
    bough.position.set(Math.cos(a) * 0.9, 4.6, Math.sin(a) * 0.9);
    bough.rotation.set(Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65);
    g.add(bough);
  }
  for (let i = 0; i < 12; i++) {
    const a = random() * Math.PI * 2;
    const r = 0.8 + random() * 2.1;
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 + random() * 1.0, 1), M.crown);
    blob.position.set(Math.cos(a) * r, 5.6 + random() * 2.2, Math.sin(a) * r);
    blob.scale.y = 0.8;
    g.add(blob);
  }
  ctx.root.add(g);
  ctx.groups.push(g);
  ctx.fixedBox(x, y + 2, z, VILLAGE_SOLID.oak * scale, 2, VILLAGE_SOLID.oak * scale);
}

/** The green: an oak, a bench to look at it from, the war memorial's cross, a flower tub, and a cast-iron litter bin. */
function green(ctx: VillageContext): void {
  const { M, S, heights } = ctx;
  const spots = greenSpots(S); // where the placement list has them (villagePlaces.ts, #1228)
  // The bench.
  const bx = spots.bench.x;
  const bz = spots.bench.z;
  const y = heights.heightAt(bx, bz);
  const g = new THREE.Group();
  g.position.set(bx, y, bz);
  g.rotation.y = 0; // faces south, to the road
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number): THREE.Mesh => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(px, py, pz);
    g.add(o);
    return o;
  };
  for (const dz of [-0.14, 0, 0.14]) add(worldBox(1.6, 0.04, 0.12, 0.6), M.weathered, 0, 0.47, dz);
  for (const dy of [0.72, 0.86]) add(worldBox(1.6, 0.1, 0.03, 0.6), M.weathered, 0, dy, -0.22);
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.06, 0.48, 0.5), M.iron, sx * 0.72, 0.24, 0);
    add(new THREE.BoxGeometry(0.06, 0.5, 0.05), M.iron, sx * 0.72, 0.72, -0.22);
  }
  add(new THREE.BoxGeometry(0.3, 0.16, 0.04), M.brass, 0, 0.9, -0.24); // the memorial plaque on the back
  ctx.root.add(g);
  ctx.groups.push(g);
  ctx.fixedBox(bx, y + 0.45, bz, VILLAGE_SOLID.greenBench[0], 0.45, VILLAGE_SOLID.greenBench[1]);
  // The memorial cross on three steps.
  const mx = spots.memorial.x;
  const mz = spots.memorial.z;
  const my = heights.heightAt(mx, mz);
  const mem = new THREE.Group();
  mem.position.set(mx, my, mz);
  const padd = (w: number, h: number, d: number, px: number, py: number, pz: number): void => {
    const o = new THREE.Mesh(worldBox(w, h, d, 1), M.stone);
    o.position.set(px, py, pz);
    mem.add(o);
  };
  padd(1.6, 0.14, 1.6, 0, 0.07, 0);
  padd(1.2, 0.14, 1.2, 0, 0.21, 0);
  padd(0.8, 0.14, 0.8, 0, 0.35, 0);
  padd(0.5, 0.9, 0.5, 0, 0.87, 0);
  padd(0.34, 1.6, 0.34, 0, 2.1, 0);
  padd(1.0, 0.3, 0.3, 0, 2.55, 0);
  ctx.root.add(mem);
  ctx.groups.push(mem);
  ctx.fixedBox(mx, my + 1.3, mz, VILLAGE_SOLID.memorial, 1.3, VILLAGE_SOLID.memorial);
}

/**
 * Drystone walls along the village's north, south and west edges, the walls kit's: in runs of 4 m standing on the highest of the ground at their middles and
 * ends, 60 cm in it, under a plain coping 5 cm proud all round, with no through-stones; the lane's own barrier is the east. A collider a wall, not a piece.
 */
function boundaryWalls(ctx: VillageContext): void {
  const { M, S, heights, fixedBox, random } = ctx;
  const t = 0.55;
  const h = 1.25;
  const run = 4;
  const cap = new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.95 });
  const group = ctx.rootGroup('village-walls');
  const sides: WallSide[] = [];
  for (const w of S.walls) {
    const alongX = w.hx > w.hz;
    const len = (alongX ? w.hx : w.hz) * 2;
    // The wall stops at the hedge either side of the road that goes on past the gate (`beyondRoad`), tucked a hand into it; the collider below stays whole,
    // so nothing rides out that way. The road crosses at the beyond sample nearest the wall's line.
    const mid = alongX ? w.x : w.z;
    const q = S.beyond.reduce((best, p) => (Math.abs((alongX ? p.z - w.z : p.x - w.x)) < Math.abs((alongX ? best.z - w.z : best.x - w.x)) ? p : best));
    const crossing = Math.abs(alongX ? q.z - w.z : q.x - w.x) < 1 ? (alongX ? q.x : q.z) - mid : null;
    const gap = S.roadHalfWidth + BEYOND_OUTER - 0.1;
    const spans = crossing === null ? [[-len / 2, len / 2]] : [[-len / 2, crossing - gap], [crossing + gap, len / 2]].filter(([lo, hi]) => hi - lo > 0.05);
    // A wall along z is laid north to south, which turns its stone's texture the way it has always lain.
    for (const [lo, hi] of spans) sides.push(alongX ? { from: [w.x + lo, w.z], to: [w.x + hi, w.z] } : { from: [w.x, w.z + hi], to: [w.x, w.z + lo] });
    fixedBox(w.x, heights.heightAt(w.x, w.z) + 1, w.z, w.hx, 1.5, w.hz);
  }
  group.add(drystoneWall({
    sides, heights, fixedBox, random, stone: M.stone, cap, collider: null,
    look: { height: h, thickness: t, piece: run, sink: 0.6, tile: 1, coping: 0.1, copingOver: 0.1, copingLonger: 0.1, copingSink: 0, copingTile: 1, footing: 'highest', throughStones: false },
  }));
}

/** Rows of vertices { x, y, z, u, v } (the same count in each) joined into a sheet added to `parts` under its material (drawn both sides). */
function sheet(parts: Map<THREE.Material, SheetPart>, rows: readonly (readonly SheetVertex[])[], material: THREE.Material): void {
  const part = parts.get(material) ?? { pos: [], uv: [], idx: [] };
  parts.set(material, part);
  const w = rows[0].length;
  rows.forEach((row, r) => {
    const base = part.pos.length / 3;
    for (const v of row) {
      part.pos.push(v.x, v.y, v.z);
      part.uv.push(v.u, v.v);
    }
    if (r > 0) {
      for (let c = 0; c < w - 1; c++) {
        const a = base - w + c;
        const b = base + c;
        part.idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  });
}

/** One mesh for each material's sheets, so a whole stretch of road and hedge is three draw calls. */
function flushSheets(ctx: Pick<VillageContext, 'root'>, parts: Map<THREE.Material, SheetPart>): void {
  for (const [material, part] of parts) ctx.root.add(sheetMesh(part, material));
}

/** A material's sheets as a mesh over the ground. */
function sheetMesh(part: SheetPart, material: THREE.Material): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(part.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(part.uv, 2));
  g.setIndex(part.idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  m.userData.keep = true;
  m.frustumCulled = false;
  return m;
}

/**
 * The road past the closed gate: it carries on between tall hedges, bending away and climbing out of reach, and ends behind a hedge and trees,
 * so it reads as shut and not as never having gone anywhere. Only seen; the village's west wall still keeps you in.
 */
function beyondRoad(ctx: VillageContext): void {
  const { S, M, heights } = ctx;
  const pts = S.beyond;
  const parts = new Map<THREE.Material, SheetPart>();
  const last = pts.length - 1;
  const hw = S.roadHalfWidth;
  const both = (mat: THREE.Material): THREE.Material => {
    const m = mat.clone();
    m.side = THREE.DoubleSide;
    return m;
  };
  const tarmac = new THREE.MeshStandardMaterial({ map: ctx.tarmac, roughness: 0.92, side: THREE.DoubleSide });
  const verge = new THREE.MeshStandardMaterial({ color: 0x55672f, roughness: 1, side: THREE.DoubleSide });
  const hedge = both(M.hedge);
  const level = (i: number): number => heights.heightAt(pts[i].x, pts[i].z) + ROAD_LIFT + S.beyondRise * smooth(clamp01(i / last));
  const vert = (i: number, o: number, y: number, u: number, v: number): SheetVertex => ({ x: pts[i].x - pts[i].tz * o, y, z: pts[i].z + pts[i].tx * o, u, v });
  const rowsOf = (make: (i: number) => SheetVertex[]): SheetVertex[][] => pts.map((_, i) => make(i));
  sheet(parts, rowsOf((i) => [-hw, 0, hw].map((o, k) => vert(i, o, level(i), k / 2, i / 4))), tarmac);
  for (const side of [-1, 1]) {
    const inner = side * (hw + 0.9);
    const outer = side * (hw + BEYOND_OUTER);
    sheet(parts, rowsOf((i) => [side * (hw - 0.1), inner].map((o, k) => vert(i, o, level(i) - 0.02, k, i / 2))), verge);
    sheet(parts, rowsOf((i) => [level(i) - 0.02, level(i) + BEYOND_HEDGE].map((y, k) => vert(i, inner, y, i / 3, k * 0.5))), hedge);
    // The hedge's near end, by the gate, is shut with a face, so there is no looking up into its hollow.
    sheet(parts, [level(0) - 0.02, level(0) + BEYOND_HEDGE].map((y, k) => [inner, outer].map((o, j) => vert(0, o, y, j * 0.5, k * 0.5))), hedge);
    sheet(parts, rowsOf((i) => [inner, outer].map((o, k) => vert(i, o, level(i) + BEYOND_HEDGE, i / 3, 0.5 + k * 0.25))), hedge);
    sheet(parts, rowsOf((i) => {
      const x = pts[i].x - pts[i].tz * outer;
      const z = pts[i].z + pts[i].tx * outer;
      return [level(i) + BEYOND_HEDGE, heights.heightAt(x, z) - 1.5].map((y, k) => vert(i, outer, y, i / 3, 0.75 + k * 0.25));
    }), hedge);
  }
  // A hedge across the end, and trees behind it.
  const end = [last, last].map((i, k) => [-1, 1].map((side) => vert(i, side * (hw + BEYOND_OUTER), k ? level(i) + BEYOND_HEDGE : level(i) - 0.02, 0.5 + side * 0.5, k * 0.5)));
  sheet(parts, end, hedge);
  flushSheets(ctx, parts);
  const tip = pts[last];
  oak(ctx, tip.x + tip.tx * 2.5 - tip.tz * 3, tip.z + tip.tz * 2.5 + tip.tx * 3, 1.1);
  oak(ctx, tip.x + tip.tx * 3 + tip.tz * 3, tip.z + tip.tz * 3 - tip.tx * 3, 0.9);
}

/**
 * The road's end: a five-bar gate across it, a "road closed" board on a stand, two cones and a hedge each side. The group is built facing west
 * (+x is back along the road) and turned to the road's heading at the gate, which runs south now.
 */
function roadEnd(ctx: VillageContext): void {
  const { M, S, heights } = ctx;
  const gate = S.gate;
  if (!gate) throw new TypeError('a closed road with no gate'); // reading it threw
  const { x, z: rz, tx, tz } = gate;
  const y = heights.heightAt(x, rz);
  const g = new THREE.Group();
  g.position.set(x, y + ROAD_LIFT, rz); // on the road's surface, not the ground under it
  g.rotation.y = Math.atan2(tz, -tx);
  const half = S.roadHalfWidth + S.v.road.pavement;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number): THREE.Mesh => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(px, py, pz);
    g.add(o);
    return o;
  };
  for (const s of [-1, 1]) {
    const post = gatePost('square', { post: M.timber }, { w: 0.3, h: 1.7, mid: 0.85, tile: 0.6 });
    post.position.z = s * (half + 0.2);
    g.add(post);
  }
  for (const s of [-1, 1]) {
    const leaf = gateLeaf('five-bar', half, { wood: M.weathered, iron: M.iron });
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.02, s * (half + 0.05));
    if (s > 0) leaf.rotation.y = Math.PI;
    pivot.add(leaf);
    g.add(pivot);
  }
  // The "road closed" board stands in the road in front of the gate (on the village side), on two legs with feet, facing the traffic; its back is plain.
  const bx = 1.3;
  const faceMat = new THREE.MeshStandardMaterial({ map: roadClosedTexture(), roughness: 0.6 });
  const front = add(new THREE.PlaneGeometry(1.6, 0.6), faceMat, bx + 0.012, 1.1, 0);
  front.rotation.y = Math.PI / 2;
  const back = add(new THREE.PlaneGeometry(1.6, 0.6), M.iron, bx - 0.052, 1.1, 0);
  back.rotation.y = -Math.PI / 2;
  add(worldBox(0.05, 0.64, 1.66, 1), M.iron, bx - 0.02, 1.1, 0); // its frame
  for (const s of [-0.65, 0.65]) {
    add(worldBox(0.06, 1.1, 0.06, 1), M.iron, bx - 0.02, 0.55, s); // legs
    add(worldBox(0.5, 0.05, 0.06, 1), M.iron, bx - 0.02, 0.025, s); // and feet
  }
  for (const s of [-1.6, 1.8]) {
    const c = cone(); // the same cone as the lap line and the climbs
    c.position.set(2.4, 0, s);
    g.updateMatrixWorld();
    const at = g.localToWorld(c.position.clone());
    c.position.y = heights.heightAt(at.x, at.z) + ROAD_LIFT + 0.02 - g.position.y; // each on the road where it stands, the road being on a cross-slope
    g.add(c);
  }
  ctx.root.add(g);
  ctx.groups.push(g);
  // Colliders are upright boxes, so they are laid across or along the road by which way it runs at the gate.
  const alongX = Math.abs(tx) > Math.abs(tz);
  const box = (along: number, across: number, hAlong: number, hAcross: number, up: number, hUp: number): void => {
    const [px, pz] = alongX ? [x + along, rz + across] : [x + across, rz + along];
    ctx.fixedBox(px, y + up, pz, alongX ? hAlong : hAcross, hUp, alongX ? hAcross : hAlong);
  };
  box(0, 0, 0.3, half + 0.3, 1, 1.2);
  // Back to the village's wall past the gate, so there is no way round it.
  const wall = alongX ? (tx < 0 ? S.area.minX : S.area.maxX) : tz > 0 ? S.area.maxZ : S.area.minZ;
  const ahead = Math.abs(wall - (alongX ? x : rz));
  for (const s of [-1, 1]) box(Math.sign(alongX ? tx : tz) * ahead / 2, s * (half + 3.2), ahead / 2, 3.2, 0.9, 0.9);
}

/** Builds the village and its colliders. `c` is the props context (props.ts). Returns null on a farm without one. */
/** The village from afar (world/farVersion.ts): each building a box with a gabled roof in the colour of its walls and its roof. `list` is the street's
 * buildings for the village and the lane's for its approach (#1087), each its own far version under `name`; `more` is what goes after them (the garage's, #1518). */
const WALLS: Record<string, string> = { stone: '#8c877a', brick: '#9a5c48' };
export function farVillage(S: VillageShape, heights: Pick<TerrainHeight, 'heightAt'>, list: readonly VillageBuilding[], name: string, more: FarShapes = {}): THREE.Object3D {
  const buildings = list.map((b) => {
    const wall = b.kind === 'cottage' || b.kind === 'farmhouse' || b.kind === 'barn' ? (b.wall === 'render' ? ('paint' in b ? b.paint : undefined) : WALLS[b.wall]) : b.kind === 'shop' ? WALLS.brick : b.kind === 'pub' ? '#ece5d0' : WALLS.brick;
    const roof = b.kind === 'garage' || b.kind === 'barn' ? '#8d9294' : ('design' in b ? b.design : undefined) === 'thatched' ? '#8a7440' : b.kind === 'cottage' && b.wall !== 'stone' ? '#a85a3e' : '#42474c';
    const turned = Math.abs(Math.sin(b.yaw ?? 0)) > 0.5; // a house facing the lane has its frontage, and its ridge, along z
    return { x: b.x, z: b.z, y: heights.heightAt(b.x, b.z), halfX: turned ? b.halfZ : b.halfX, halfZ: turned ? b.halfX : b.halfZ, turned, wallHeight: b.wallHeight, ridge: b.ridge, wall, roof };
  });
  return buildFarVersion(name, { ...more, buildings });
}

/** The approach's signs (the 30 posts and the village sign on the lane, #819) are with its houses within this of them; the lane's southern ones are the street's. */
export const APPROACH_SIGN_REACH = 15; // m

export function buildVillage(c: Pick<BuildContext, 'scene' | 'layout' | 'heights' | 'fixedBox' | 'random'> & { laneTexture(): HTMLCanvasElement }): {
  group: THREE.Group, far: THREE.Object3D, approach: { group: THREE.Group, far: THREE.Object3D | null } | null, garage: { group: THREE.Group, far: THREE.Object3D }, shape: VillageShape,
  cars: ReturnType<typeof buildCarPark>, shopProxies: VillageContext['shopProxies'], partProxies: VillageContext['partProxies'], pumpProxies: PumpProxy[],
  motProxy: VillageProxy | undefined, motBay: { x: number, z: number, yaw: number } | undefined, setNight(darkness: number): void, setDate(date: { weekday: number }): void, readonly pubDay: number,
} | null {
  const { scene, layout, heights, fixedBox, random } = c;
  const S = villageShape(layout);
  if (!S) return null;
  const root = new THREE.Group();
  root.name = 'village';
  root.userData.still = true; // merged whole once behind the start card (FarDetail.settleStill, #2276)
  // The lane's approach (#819) is a set piece of its own (#1087): in the village's group it stretched the village's bounds 140 m up the lane, so the
  // whole street, the pub and its cars drew in full from the lane and the field across it.
  const approach = S.laneBuildings.length ? new THREE.Group() : null;
  if (approach) {
    approach.name = 'villageApproach';
    approach.userData.still = true;
  }
  // The garage and its corner are one too (#1518): from the lane it is in sight past the houses, so it comes in full from where they do, and the street doesn't.
  const garage = new THREE.Group();
  garage.name = 'villageGarage';
  garage.userData.still = true;
  garage.userData.fullDistanceKey = 'garageFullDistance';
  const homes = [...layout.village.cottages, ...(layout.village.approach?.houses ?? []), ...(layout.village.approach ? [layout.village.approach.farm.house] : [])];
  // Every home's door is a paint.
  const doorColours = ['#2d4a3a', '#7a1f2b', ...homes.flatMap((b) => [...(typeof b.door === 'string' ? [b.door] : []), ...(('doors' in b ? b.doors : undefined) ?? [])])];
  const renders = ['#ece5d0', ...homes.flatMap((b) => ('paint' in b && b.paint ? [b.paint] : []))];
  const M = makeVillageMaterials(random, { doorColours: [...new Set(doorColours)], renders: [...new Set(renders)] });
  const tarmac = new THREE.CanvasTexture(c.laneTexture());
  tarmac.wrapS = tarmac.wrapT = THREE.RepeatWrapping;
  tarmac.colorSpace = THREE.SRGBColorSpace;
  /** The context for building into `r`, sharing the materials, the lists and the night's glow with the rest. */
  const into = (r: THREE.Object3D, base: VillageBase): VillageContext => {
    const rootGroup = (name: string, y = 0): THREE.Group => {
      const g = new THREE.Group();
      g.name = name;
      g.position.y = y;
      r.add(g);
      base.groups.push(g);
      return g;
    };
    // Every lamp post and road sign in one group, so the street's lot merge into a mesh or two a material, not two a post.
    return { ...base, root: r, rootGroup, furniture: rootGroup(`${r.name}-furniture`) };
  };
  const ctx = into(root, { root, S, M, heights, fixedBox, random, tarmac, groups: [], night: [], shopProxies: [], partProxies: [], pumpProxies: [] });
  const actx = approach ? into(approach, ctx) : ctx;
  const gctx = into(garage, ctx);

  // The road and its pavements. The road is the lane's tarmac; the pavements stand 8 cm proud with a kerb; they stop for the
  // garage's forecourt and the car park's mouth.
  const poly = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 };
  const road = new THREE.MeshStandardMaterial({ map: tarmac, roughness: 0.92, ...poly });
  const hw = S.roadHalfWidth;
  const curb = S.curb;
  // The street's two sides are the sign of an offset across it: positive is the right of the way it is drawn, the north heading west and the south
  // heading east. The pavement and the road's edge line stop where the car park opens onto the road (a dropped kerb), and for the garage's forecourt
  // has its way out onto the street, up to which the footway round the garage's corner comes (village.ts `pavementSkip`).
  const skipFor = (side: number): ((p: { x: number }, i?: number) => boolean) => pavementSkip(S, side);
  // The road stops at the lane's edge, its mouth laid and marked by the code its other end's is, onto the A-road (roadMouth.ts, #1531, #2299).
  const m = S.laneMouth;
  const carriageway = mouthedStrip({ samples: S.road, heights }, m, ROAD_LIFT, road, null);
  root.add(carriageway);
  // A broken line down the middle and a pale edge line either side.
  const line = new THREE.MeshStandardMaterial({ color: 0xcfcfc4, roughness: 0.9, ...poly, polygonOffsetFactor: -5 });
  // Laid on the tarmac as it is drawn, which runs straight between its points where the ground swells: over the ground, the lines went under it in places, by up to 1.5 cm (#1531).
  const top = topOf(carriageway.geometry);
  const onTarmac = { ...ctx, heights: { ...ctx.heights, heightAt: (x: number, z: number): number => top(x, z) - ROAD_LIFT } };
  paintMarks(onTarmac, roadMarks(S), line, ROAD_LIFT + FLAT_PAINT);
  // The give-way line, the triangle, the longer warning line and the edge line beside them, in raised paint as far as `markedTo`; the garage's way out has the north one's place.
  const { giveWayAt: clear = 0, warning = 0 } = S.street.markings;
  const wayUp = [{ x: m.x, z: m.z, tx: S.road[0].tx, tz: S.road[0].tz }, ...S.road.slice(0, S.markedTo + 1)];
  const lines = approachSlabs(m, wayUp, clear, { warning, dash: [Infinity, 0], width: 0.1, edge: S.street.markings.edge ? [1] : [] });
  root.add(raisedPaint([...giveWaySlabs(m, clear), ...triangleSlabs(m, clear), ...lines], top, line), ...mouthKerbMeshes(m, heights, ROAD_LIFT));
  for (const side of S.street.markings.edge ? [-1, 1] : []) {
    // (from its lower offset to its higher, whichever side it is on: the other way round the north one faced the ground and was never seen, #1531)
    const [near, far] = [side * (hw - 0.3), side * (hw - 0.2)].sort((p, q) => p - q);
    roadStrip(onTarmac, near, far, ROAD_LIFT + FLAT_PAINT, line, { from: side > 0 ? S.markedTo : 14, skip: skipFor(side), cols: 2 });
  }
  // Pavements start past the mouth (the road is wider there), one each side, with kerbs.
  for (const side of [-1, 1]) {
    const skip = skipFor(side);
    const [a, b] = side < 0 ? [-curb, -hw] : [hw, curb];
    roadStrip(ctx, a, b, PAVEMENT_LIFT, M.paving, { from: PAVEMENT_FROM, skip, uv: 1, along: PAVING_LONG });
    kerbFace(ctx, side * hw, ROAD_LIFT, PAVEMENT_LIFT, M.kerb, { from: PAVEMENT_FROM, skip });
  }

  pavementEnds(ctx, layout);

  // Paving from each building's front to the pavement (the cottages' doorsteps, the shop's frontage, the pub's terrace). Where a building stands well back
  // (the new farm's, whose fronts are 10 m and more from the street) it is a terrace by the door of the depth it needs and a path across the rest,
  // each to the pavement's edge as it bends (villageFronts.ts, #1537).
  for (const p of frontPaving(S)) groundPatch(ctx, p, TERRACE_LIFT, M.paving);

  // Buildings.
  // The street's cottages and the lane's houses: the plain pair of storeys, or one of the other designs (#543).
  [...S.buildings.filter((b) => b.kind === 'cottage'), ...S.laneBuildings.filter((b) => b.kind !== 'barn')].forEach((b, i) => {
    const c = 'approach' in b && b.approach ? actx : ctx;
    const yard = S.v.approach?.farm;
    return b.design !== undefined && HOUSE_DESIGNS.includes(b.design) ? buildHouse(c, b, i, yard && b.kind === 'farmhouse' ? apronTop(heights, yard) : undefined) : buildCottage(c, b, i);
  });
  buildFarm(actx);
  const pub = buildPub(ctx, S.pub);
  const cars = buildCarPark(ctx, line);
  const officeSigns = buildShop(ctx, S.shop);
  buildGarageCorner(gctx, buildGarage(gctx, S.garage).group);

  // Street furniture.
  // Each stands where the placement list has it (villagePlaces.ts, #1228).
  lampSpots(S).forEach((p, i) => lampPost(ctx, p.x, p.z, p.towards, i + 1)); // numbered from the lane
  skipDraws(random, KIOSK_DRAWS);
  phoneBox(ctx, S.v.phone, streetTurnAt(S, S.v.phone.x));
  busShelter(ctx);
  green(ctx);
  skipDraws(random, 4 * VILLAGE_SIGN_DRAWS); // what the two village signs at the junction drew before they went (#1530), so all after stands where it stood
  if (!S.closed) {
    streetBench(ctx, S.v.farBench, streetTurnAt(S, S.v.farBench.x) + Math.PI, TERRACE_LIFT); // its back to the street
    const near = (s: { x: number, z: number }): boolean => S.nearApproach(s.x, s.z, APPROACH_SIGN_REACH);
    approachSigns(ctx, (s) => !near(s));
    skipDraws(random, 2 * VILLAGE_SIGN_DRAWS); // and the one at the A-road's end of the street
    approachSigns(actx, near);
  }
  const at = (i: number, side: number): { x: number, z: number } => {
    const p = S.road[Math.min(S.road.length - 2, i)];
    const off = side * (curb + 0.1);
    return { x: p.x + -p.tz * off, z: p.z + p.tx * off };
  };
  if (S.closed) {
    // A sign each side as you turn in, and repeaters (a 20 on a lamp-height post) through the village.
    for (const [i, side] of [[18, 1], [18, -1], [58, 1], [92, -1]]) {
      const { x, z } = at(i, side);
      if (S.builtAt(x, z, 0.6)) continue;
      limitPost(ctx, { x, z, yaw: side * (S.eastward ? -1 : 1) < 0 ? Math.PI / 2 : -Math.PI / 2, front: S.limit, repeater: i > 18 });
    }
  } else {
    // The 20 mph limit (#537), a pair at each end of the street and one halfway; the lane's 30s are `approachSigns`.
    for (const p of limitSignSpots(S)) limitPost(ctx, p);
  }
  if (S.closed) {
    boundaryWalls(ctx);
    roadEnd(ctx);
    beyondRoad(ctx);
  }
  // The oaks: the green's, and two in the gaps behind the houses (layout.village.trees, kept clear of every building).
  for (const t of S.v.trees) oak(ctx, t.x, t.z, t.scale);

  // The footway past the lane's houses and the signs for where it stops at the bridge (#1520), last, so everything before them is made in the order it was.
  if (approach) {
    const north = (s: { x: number, z: number }): boolean => S.nearApproach(s.x, s.z, APPROACH_SIGN_REACH);
    buildLaneFootway(actx);
    footwaySigns(actx, north);
    footwaySigns(ctx, (s) => !north(s));
  }
  // The give-way sign at the lane end (#2299), the A-road end's.
  const giveWay = giveWaySpot(S);
  if (giveWay) {
    const sign = buildGiveWaySign();
    const y = heights.heightAt(giveWay.x, giveWay.z);
    sign.position.set(giveWay.x, y, giveWay.z);
    sign.rotation.y = giveWay.yaw;
    ctx.furniture.add(sign);
    fixedBox(giveWay.x, y + 1, giveWay.z, VILLAGE_SOLID.signPost, 1.1, VILLAGE_SOLID.signPost);
  }

  // The street houses' gardens (#1528), last, on numbers of their own, so all before them is made in the order it was.
  for (const p of [...gardenPaths(S), ...gardenAprons(S)]) groundPatch(ctx, p, TERRACE_LIFT, M.paving);
  for (const b of S.buildings) if (b.kind === 'cottage') buildStreetGarden(ctx, b);
  // And the car park's wall, strip, way to the pub and board, and the pavement's ends by its way in (#1536).
  buildCarParkEdge(ctx);
  // And the pub's sign by the pavement and its round tables (#1543).
  buildPubGarden(ctx, pub);
  // And what stands before the shop, with the post office's sign (#1544).
  const goods = shopGoodsMaterial(shopGoodsTexture(stream(1544, 'shopGoods')));
  buildShopFront(ctx, { signs: officeSigns, goods });

  for (const g of ctx.groups) mergeInto(g);
  for (const place of [root, garage]) enableShadows(place);
  for (const g of root.children) if (g.name === STREET_GARDEN_GROUND || g.name === CAR_PARK_GROUND) g.traverse((o) => { o.castShadow = false; });
  // What lies flat on the ground (the tarmac, its lines, the forecourt's concrete and the paint on it) throws no shadow to draw.
  // Nor do the shop's goods and signs, whose stand, pallets and bracket do: its front faces north, in the shop's own shadow (#1544).
  for (const m of [road, line, M.groundPaint, M.grating, goods, officeSigns]) m.userData.flat = true;
  for (const place of [root, garage]) place.traverse((o) => { if (o instanceof THREE.Mesh && (o.userData.noShadow || (o.material instanceof THREE.Material && o.material.userData.flat))) o.castShadow = false; });
  scene.add(root, garage);
  // The garage's far shapes are the last of the village's, so the two are one mesh while both are far, and a mesh of its own while the street alone is full (`FarShare`).
  const { shapes: garageMore, lit } = garageFarShapes(S, heights.heightAt) ?? { shapes: {}, lit: {} };
  const others = S.buildings.filter((b) => b.kind !== 'garage');
  const garages = S.buildings.filter((b) => b.kind === 'garage');
  const far = farVillage(S, heights, [...others, ...garages], 'villageFar', garageMore);
  root.userData.farVersion = far;
  root.userData.boundsWith = [garage]; // the street comes in from where it did
  far.visible = false; // FarDetail shows it, and hides the full village, from a distance
  const garageFar = farVillage(S, heights, garages, 'villageGarageFar', garageMore);
  garage.userData.farVersion = garageFar;
  garageFar.visible = false;
  const [farMesh, tail] = [far, garageFar].map((g) => g.children[0]);
  const garageGlow = buildFarGlow('villageGarageFarGlow', lit);
  if (farMesh instanceof THREE.Mesh && tail instanceof THREE.Mesh) {
    const share: FarShare = { piece: root, mesh: farMesh, from: farMesh.geometry.getAttribute('position').count - tail.geometry.getAttribute('position').count, glow: garageGlow.mesh, lit: false };
    garage.userData.farShare = share;
  }
  scene.add(far, garageFar, garageGlow.mesh);
  let approachFar: THREE.Object3D | null = null;
  if (approach) {
    enableShadows(approach);
    // 16 cm high and less: they throw none you would see
    for (const g of approach.children) if (g.name === 'lane-footway' || g.name === LANE_GARDEN_GROUND) g.traverse((o) => { o.castShadow = false; });
    scene.add(approach);
    approachFar = farVillage(S, heights, S.laneBuildings, 'villageApproachFar');
    approach.userData.farVersion = approachFar;
    approachFar.visible = false; // swapped on its own bounds, like the village's
    scene.add(approachFar);
  }

  return {
    group: root,
    far,
    /** The lane's approach, its houses, the small farm and its signs, swapped on its own (#1087); null on a farm without one. */
    approach: approach ? { group: approach, far: approachFar } : null,
    /** The garage, its forecourt and its corner's walls and footway, swapped on their own (#1518). */
    garage: { group: garage, far: garageFar },
    shape: S,
    cars,
    shopProxies: ctx.shopProxies,
    partProxies: ctx.partProxies,
    pumpProxies: ctx.pumpProxies,
    motProxy: gctx.motProxy,
    motBay: gctx.motBay,
    /** The farm's date: what is chalked on the pub's board by the door (#1543). */
    setDate({ weekday }: { weekday: number }): void {
      pub.board.setDay(weekday);
    },
    /** The day the pub's board is chalked for, 0 Monday to 6 Sunday. */
    get pubDay(): number { return pub.board.weekday; },
    /** 0..1 how dark it is: the windows, lamps and lit signs glow once it is (never a light). */
    setNight(darkness: number): void {
      M.setNight(darkness);
      const k = Math.max(0, Math.min(1, (darkness - 0.3) / 0.5));
      for (const n of ctx.night) n.mat.emissiveIntensity = k * n.strength;
      garageGlow.setLit(k);
      if (garage.userData.farShare) garage.userData.farShare.lit = k > 0;
    },
  };
}
