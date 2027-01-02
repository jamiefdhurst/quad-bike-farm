// The small farm on the lane's approach to Nether Thornby (#819): a stone farmhouse (villageHouses.ts) and a stone barn round a walled yard, its gateway on a track
// from the lane. The yard is concrete laid in bays inside a drystone wall with coping, with a trough, barrels, used pallets, milk churns, a muddy pick-up backed up to the barn and the farm's name on the
// wall by the gateway (#1514). Built from the village kit in the
// village's `ctx` (villageProps.ts); the farmhouse itself is `buildHouse`.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldBox } from './outbuildingProps.ts';
import { barrelTexture } from './neighbourTextures.ts';
import { frameFor, mixed, parkedGroup, parkVehicle, type VillageContext, type BuildingOf } from './villageBuildings.ts';
import { shellAndRoof, type Frame } from './villageKit.ts';
import { dressBarn } from './stoneBarn.ts';
import { paletteMaterial } from './kits/palette.ts';
import { drystoneWall, type WallSide } from './kits/walls.ts';
import { YARD_LIFT, type VillageShape } from './village.ts';
import type { Random } from '../core/saveData.ts';
import { laySlab, layGarden, growWeeds } from './smallFarmGarden.ts';
import { smallFarmWallRuns, smallFarmYardSpots, barnLeanToPosts, SMALL_FARM_PIECE, SMALL_FARM_BOARD, SMALL_FARM_NAME, SMALL_FARM_PARKED, VILLAGE_SOLID } from './villagePlaces.ts';
import { CHURN, fieldGearMaterials, milkChurn, pipedTrough, troughMud } from './kits/stockGear.ts';
import { shadedTimberMaterial, usedPallet, weatherBoard } from './kits/timber.ts';
import { nameBoard } from './kits/streetFurniture.ts';
import { streamFor } from './propStreams.ts';
import { MudCoat } from '../effects/mudCoat.ts';

/** The small farm as the village's layout has it: its yard, wall and gateway, and its house and barn. */
type SmallFarm = NonNullable<VillageShape['v']['approach']>['farm'];

/** What of the village's context the yard is built with. */
type YardContext = Pick<VillageContext, 'root' | 'groups' | 'M' | 'fixedBox' | 'random'> & { heights: Pick<VillageContext['heights'], 'heightAt'> };

/**
 * The stone barn, in its own frame (its front, with the cart door, faces the yard): rubble walls on a plinth with dressed quoins at the corners, a pair of painted board
 * doors for the machinery under a stone lintel, louvred windows and rows of splayed ventilation slits set into the stone (stoneBarn.ts, #1510), a tin roof with gutters and a
 * lean-to cart shed on posts at the east end. `yardTop` is the height of the yard's concrete, which the doors' sill meets (the barn's own floor if not given).
 */
export function buildBarn(ctx: Parameters<typeof frameFor>[0] & Pick<VillageContext, 'M'>, b: BuildingOf<'barn'> | undefined, yardTop?: number): Frame {
  if (!b) throw new TypeError('the small farm has no barn'); // framing it threw
  const { M } = ctx;
  const f = frameFor(ctx, b);
  const m = mixed(M, { wall: M.stone, roof: M.tin, ridgeCap: M.tin, iron: M.gutter }); // its downpipes in the gutters' metal
  // Its downpipes stand on the stone between the last slit and the corner's quoins, clear of the lean-to's roof.
  const down = [1 - b.halfX, b.halfX - 1];
  shellAndRoof(f, b, m, { eave: 0.45, solidWalls: false, gables: false, pipes: { front: down, back: down }, ground: yardTop === undefined ? () => 0 : () => yardTop - f.y0 });
  dressBarn(f, b, M, 0.7, yardTop === undefined ? 0 : yardTop - f.y0);
  f.solid(0, b.wallHeight / 2, 0, b.halfX, b.wallHeight / 2 + 0.6, b.halfZ);
  // The lean-to cart shed on the east end: a roof sloping down from the end wall on three posts, open to the yard, with a cart wheel leant against the wall.
  const L = VILLAGE_SOLID.leanTo;
  const pitch = 0.22;
  const rx = b.halfX + L / 2; // the roof sheet's middle
  const ry = b.wallHeight - 0.9;
  const roof = f.box(L + 0.5, 0.1, b.halfZ * 2 + 0.6, M.tin, rx, ry, 0, 1);
  roof.rotation.z = -pitch;
  // The sheet's underside at x, so the rafters, the plate and the posts all reach it rather than stopping short (found testing #1204: it floated over the posts).
  const under = (x: number): number => ry - (x - rx) * Math.tan(pitch) - 0.05 / Math.cos(pitch);
  for (const z of [-b.halfZ - 0.1, b.halfZ + 0.1]) f.box(L + 0.4, 0.14, 0.12, M.timber, rx, under(rx) - 0.065, z, 0.6).rotation.z = -pitch;
  const posts = barnLeanToPosts(b); // where the placement list has them (villagePlaces.ts, #1228)
  const px = posts[0]?.x ?? NaN;
  const plateTop = under(px + 0.1) + 0.03; // a few cm into the sheet at its low edge, so no light shows between them
  f.box(0.22, 0.2, b.halfZ * 2 + 0.4, M.timber, px, plateTop - 0.1, 0, 0.6); // the wall plate along the post tops
  const postH = plateTop - 0.18;
  for (const { z } of posts) {
    f.box(0.2, postH, 0.2, M.timber, px, postH / 2, z, 0.6);
    f.box(0.5, 0.2, 0.5, paletteMaterial('dressedStone'), px, -0.1, z, 1);
    f.solid(px, postH / 2, z, VILLAGE_SOLID.barnPost, postH / 2, VILLAGE_SOLID.barnPost);
  }
  // A cart wheel leant against the end wall: iron tyre, felloes, ten spokes and a hub, its foot on the ground and its top on the wall.
  const R = 0.56;
  const lean = 0.2;
  const wheel = new THREE.Group();
  wheel.position.set(b.halfX + 2 * R * Math.sin(lean) + 0.08, yardTop === undefined ? 0 : yardTop - f.y0, 1.0); // on the yard's concrete, which is lower than the barn's floor
  wheel.rotation.z = lean; // its top towards the wall
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
    const o = new THREE.Mesh(geo, mat);
    o.position.y = R;
    wheel.add(o);
    return o;
  };
  part(new THREE.TorusGeometry(R, 0.035, 6, 24), M.gutter).rotation.y = Math.PI / 2;
  part(new THREE.TorusGeometry(R - 0.06, 0.04, 6, 24), M.weathered).rotation.y = Math.PI / 2;
  part(new THREE.CylinderGeometry(0.09, 0.11, 0.24, 10), M.weathered).rotation.z = Math.PI / 2;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, R - 0.12, 6), M.weathered); // from inside the hub to inside the felloe
    spoke.position.set(0, R + Math.cos(a) * (R / 2), Math.sin(a) * (R / 2));
    spoke.rotation.x = a;
    wheel.add(spoke);
  }
  f.group.add(wheel);
  return f;
}

/** The height of the top of the yard's concrete, a flat slab a hand over the ground in the yard's middle. */
export const apronTop = (heights: YardContext['heights'], { yard: y }: SmallFarm): number => heights.heightAt((y.minX + y.maxX) / 2, (y.minZ + y.maxZ) / 2) + YARD_LIFT;

/**
 * The yard's drystone wall along `sides` (each straight along x or z), `h` above the ground and `d` thick: the walls kit's, laid as this yard's always was,
 * in pieces no longer than 6 m, each meeting the next end to end under a 7 mm joint in the coping (where they lapped they flickered), standing on the ground at their middles with 60 cm in it, under a rounded coping of the same stone 16 cm deep and 8 cm proud of
 * each face, and solid a piece from 10 cm under the ground to 10 cm over the wall's top, as thick as the coping.
 * The `lower` run's foot is 2 cm further down and its coping a centimetre less proud, so at a corner neither is level with the other run's.
 */
function wallRun(ctx: YardContext, sides: readonly WallSide[], d: number, h: number, lower: boolean): THREE.Group {
  const { M, heights, fixedBox, random } = ctx;
  return drystoneWall({
    sides, heights, fixedBox, random, stone: M.stone, cap: M.stone,
    look: { height: h, thickness: d, piece: SMALL_FARM_PIECE, sink: lower ? 0.62 : 0.6, tile: 0.8, coping: 0.16, copingOver: lower ? 0.14 : 0.16, copingLonger: -0.027, copingEnds: 0.033, stoneLonger: -0.02, copingSink: 0.02, copingTile: 0.5, footing: 'middle', throughStones: false },
    collider: (p) => {
      const along = p.length / 2;
      const across = (d + 0.16) / 2;
      const alongZ = Math.abs(Math.sin(p.yaw)) > 0.5;
      fixedBox(p.x, p.ground + h / 2, p.z, alongZ ? across : along, h / 2 + 0.1, alongZ ? along : across);
    },
  });
}

/** A stone gatepier: a squared block with a capstone, 0.6 m square and `h` tall, standing on the ground. */
function pier(ctx: YardContext, x: number, z: number, h: number): void {
  const { M, heights } = ctx;
  const gy = heights.heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, gy, z);
  const block = new THREE.Mesh(worldBox(0.6, h + 0.6, 0.6, 0.6), M.stone);
  block.position.y = (h - 0.6) / 2;
  g.add(block);
  const cap = new THREE.Mesh(worldBox(0.76, 0.14, 0.76, 0.5), M.render);
  cap.position.y = h + 0.07;
  g.add(cap);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.render);
  ball.position.y = h + 0.14;
  g.add(ball);
  ctx.root.add(g);
  ctx.groups.push(g);
  ctx.fixedBox(x, gy + h / 2, z, VILLAGE_SOLID.pier, h / 2 + 0.1, VILLAGE_SOLID.pier);
}

/**
 * The walled yard: its concrete and the farmhouse's front garden (smallFarmGarden.ts, #1513) on the levelled ground, the drystone wall round it with its gateway in the west wall between two piers and an open five-bar gate
 * tied back along the wall inside, barrels, and what the yard is worked with (`dressYard`).
 */
export function buildFarmYard(ctx: YardContext, farm: SmallFarm): void {
  const { M, heights } = ctx;
  const y = farm.yard;
  const wall = farm.wall;
  const gz = farm.gateway.z;
  const half = farm.gateway.width / 2;
  const top = apronTop(heights, farm);
  laySlab(ctx, farm, top);
  layGarden(ctx, farm, top);
  growWeeds(ctx, farm, top);
  // At each corner the north and south walls run on to the outside of the corner and the east and west walls stand 2 cm lower, so their copings, which overlap
  // there, are never in one plane: they flickered at every corner when they were (found testing #1204).
  // The east and west walls are laid north to south, which turns their stone's texture the way it has always lain.
  // The runs, the piers and the yard's things stand where the placement list has them (villagePlaces.ts, #1228).
  const walls = new THREE.Group();
  walls.name = 'village-farm-walls';
  for (const run of smallFarmWallRuns(farm)) walls.add(wallRun(ctx, run.sides, wall, run.h, run.h < farm.wallHeight));
  ctx.root.add(walls);
  ctx.groups.push(walls);
  const spots = smallFarmYardSpots(farm);
  for (const p of spots.piers) pier(ctx, p.x, p.z, 1.9);
  // The gate, open and tied back to the wall inside: five bars on two ends and a diagonal brace. It hangs on the north pier's inside face at its gateway corner,
  // 12 cm proud of the stone on two iron hinge pins set into it, and swings back along the inside of the wall (it stood loose in the gateway before, then
  // flickered against the pier when its stile sat in the stone: found testing #1204).
  {
    const proud = 0.12;
    const hx = y.minX + 0.3 + proud;
    const hz = gz - half;
    const gy = heights.heightAt(hx, hz);
    const g = new THREE.Group();
    g.name = 'village-farm-gate';
    g.position.set(hx, gy, hz);
    g.rotation.y = Math.PI / 2;
    const L = 3.6;
    const bar = (w: number, hh: number, d: number, px: number, py: number, pz = 0): THREE.Mesh => {
      const o = new THREE.Mesh(worldBox(w, hh, d, 0.6), M.timber);
      o.position.set(px, py, pz);
      g.add(o);
      return o;
    };
    for (const py of [0.25, 0.5, 0.75, 1.0, 1.25]) bar(L - 0.02, 0.08, 0.04, L / 2, py); // each a centimetre short of the stiles' outer edges
    for (const px of [0.05, L - 0.05]) bar(0.1, 1.4, 0.05, px, 0.65);
    bar(0.08, 0.08, 0.06, 0, 0.5);
    const brace = bar(Math.hypot(L, 1) - 0.2, 0.08, 0.03, L / 2, 0.75); // thinner than the bars it crosses
    brace.rotation.z = Math.atan2(1, L);
    for (const py of [0.3, 1.2]) {
      bar(0.34, 0.06, 0.07, 0.1, py); // the strap along the top and bottom rails
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, proud + 0.04), M.iron); // across to the pier, 3 cm into the stone (local z is outwards from the pier)
      pin.position.set(0.05, py, -(proud + 0.04) / 2 + 0.01);
      g.add(pin);
    }
    ctx.root.add(g);
    ctx.groups.push(g);
  }
  dressYard(ctx, spots, top);
  // Barrels.
  const barrel = new THREE.MeshStandardMaterial({ map: barrelTexture(), roughness: 0.8 });
  const prop = (build: (g: THREE.Group) => void, x: number, z: number, hh: number, hx: number, hz: number): void => {
    const gy = heights.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, gy, z);
    build(g);
    ctx.root.add(g);
    ctx.groups.push(g);
    ctx.fixedBox(x, gy + hh / 2, z, hx, hh / 2, hz);
  };
  for (const p of spots.barrels) {
    prop((g) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.85, 14), barrel);
      b.position.y = 0.42;
      g.add(b);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.04, 14), M.weathered);
      lid.position.y = 0.86;
      g.add(lid);
    }, p.x, p.z, 0.9, VILLAGE_SOLID.barrel, VILLAGE_SOLID.barrel);
  }
}

/** How many pallets are in the yard's tall stack and its short one, and how far apart they sit: a pallet's height, less the few millimetres its boards press into the next. */
const PALLETS = { tall: 5, short: 2, up: 0.12 };

/** Half a deck board, `l` m long, broken across at its `end` (-1 or 1 along x): each strip of the grain torn off at its own length. */
function snappedBoard(l: number, end: number, random: Random): THREE.BufferGeometry {
  const strips = [0.03, 0.022, 0.034, 0.026];
  let z = -0.06;
  return weatherBoard(joined(strips.map((w) => {
    const torn = 0.015 + random() * 0.1;
    const strip = worldBox(l + torn, 0.022, w, 1).translate((end * torn) / 2, 0, z + w / 2);
    z += w + 0.0015;
    const pos = strip.getAttribute('position');
    const skew = (random() - 0.5) * 0.06;
    for (let i = 0; i < pos.count; i++) if (pos.getX(i) * end > 0.1) pos.setX(i, pos.getX(i) + Math.sign(pos.getZ(i) - (z - w / 2)) * skew); // its end off square
    return strip;
  })), random);
}

/** Dirt splashed up off the yard over the lowest hand's breadth. */
function grubby(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const [pos, colour] = [geo.getAttribute('position'), geo.getAttribute('color')];
  for (let i = 0; i < pos.count; i++) {
    const k = 0.45 * Math.max(0, 1 - Math.max(0, pos.getY(i)) / 0.16);
    colour.setXYZ(i, colour.getX(i) * (1 - k), colour.getY(i) * (1 - k * 1.12), colour.getZ(i) * (1 - k * 1.3));
  }
  return geo;
}

/** The yard's pallets (#1514) as one geometry a stack, each about its own spot with its foot on y 0: every one shoved on a little askew and the tall stack gone over to one side. */
export function yardPallets(random: Random): { tall: THREE.BufferGeometry, short: THREE.BufferGeometry, leaning: THREE.BufferGeometry } {
  const at = new THREE.Matrix4();
  const turn = (x: number, y: number, z: number): THREE.Quaternion => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  const one = new THREE.Vector3(1, 1, 1);
  const board = (w: number, h: number, d: number): THREE.BufferGeometry => weatherBoard(worldBox(w, h, d, 1), random);
  const stack = (n: number, lean: number): THREE.BufferGeometry => {
    const geos: THREE.BufferGeometry[] = [];
    const tilt = lean ? 0.036 : 0; // from the third up they sit on a batten left on one side of the second
    for (let k = 0; k < n; k++) {
      const over = tilt && k > 1 ? tilt : 0;
      const x = (k - (n - 1) / 2) * lean + (random() - 0.5) * 0.05;
      const y = k * PALLETS.up + 0.002 + (over ? 0.6 * Math.sin(over) : 0) + (over ? (k - 2) * -0.0002 : 0);
      geos.push(usedPallet(random, { sprung: k === n - 1 }).applyMatrix4(at.compose(new THREE.Vector3(x, y, (random() - 0.5) * 0.07), turn(0, (random() - 0.5) * 0.16, -over), one)));
    }
    if (tilt) geos.push(board(0.07, 0.042, 0.96).translate(-0.5 + (1.5 - (n - 1) / 2) * lean, 2 * PALLETS.up + 0.02, 0));
    return joined(geos);
  };
  const tall = stack(PALLETS.tall, 0.026);
  const short = stack(PALLETS.short, 0);
  // On its long edge, its deck to the yard, its top tipped back on the wall, and a board that has come off it lying snapped at its foot.
  const leaning = usedPallet(random).applyMatrix4(at.compose(new THREE.Vector3(), turn(-Math.PI / 2 + 0.17, 0, 0.012), one));
  leaning.computeBoundingBox();
  const foot = leaning.boundingBox;
  if (!foot) throw new TypeError('a pallet with no size');
  leaning.translate(0, -foot.min.y, 0.17 - foot.max.z); // its top edge on the wall's face
  const snapped = [snappedBoard(0.56, -1, random).translate(0.2, 0.011, -0.42), snappedBoard(0.4, 1, random).rotateY(0.5).translate(-0.36, 0.011, -0.5)];
  return { tall: grubby(tall), short: grubby(short), leaning: grubby(joined([leaning, ...snapped])) };
}

const joined = (geos: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const all: THREE.BufferGeometry | null = mergeGeometries(geos);
  if (!all) throw new Error('the pallets did not merge');
  return all;
};

let palletWood: THREE.Material | null = null;
/** The yard's pallets' wood: rough sawn, gone grey and dirty. Made once. */
const palletTimber = (): THREE.Material => (palletWood ??= shadedTimberMaterial(streamFor('small farm pallet wood'), [142, 128, 106]));

/** The yard's pallets stood each at its spot on the concrete at `top`. */
export function standPallets(random: Random, spots: ReturnType<typeof smallFarmYardSpots>['pallets'], top: number): THREE.Mesh[] {
  const stacks = yardPallets(random);
  return ([[stacks.tall, spots.tall], [stacks.short, spots.short], [stacks.leaning, spots.leaning]] as const).map(([geo, p]) => {
    const stack = new THREE.Mesh(geo, palletTimber());
    stack.name = 'used pallets';
    stack.position.set(p.x, top, p.z);
    stack.rotation.y = p.yaw;
    return stack;
  });
}

/** One of the milk churns by the farmhouse door. */
export const yardChurn = (random: Random): THREE.Group => new THREE.Group().add(...milkChurn(random).map((geo) => new THREE.Mesh(geo, fieldGearMaterials().galv)));

/** The yard's trough on its pipe, with the mud the stock have trodden at its foot, on y = 0. */
export function yardTrough(): THREE.Group {
  const mud = troughMud();
  mud.position.z = -0.2;
  return new THREE.Group().add(pipedTrough(), mud);
}

/** The farm's name for its wall, the back and the edges in the village's own timber and dark paint. */
export const laneEndFarmName = (M: Pick<YardContext['M'], 'weathered' | 'paintDark'>): THREE.Group =>
  nameBoard(streamFor('small farm name board'), { text: SMALL_FARM_NAME, w: SMALL_FARM_BOARD.w, h: SMALL_FARM_BOARD.h, timber: M.weathered, edge: M.paintDark });

/** Takes out of a vehicle parked for good what nobody will see: what is hidden (the engine under its bonnet) and the small things in its cab (belts, knobs, tell-tales). */
export function stripParked(body: ReturnType<typeof parkVehicle>): void {
  const { object, bodyRoot } = body;
  object.updateMatrixWorld(true);
  const gone: THREE.Object3D[] = [];
  const at = new THREE.Vector3();
  const visit = (o: THREE.Object3D): void => {
    if (!o.visible || o.name.startsWith('belt_')) return void gone.push(o);
    if (o instanceof THREE.Mesh && bodyRoot) {
      const box = new THREE.Box3().setFromObject(o);
      bodyRoot.worldToLocal(box.getCenter(at));
      if (box.getSize(new THREE.Vector3()).length() < 0.13 && Math.abs(at.x) < 0.72 && at.z > -0.7 && at.z < 0.42 && at.y > 0.7) gone.push(o); // in the Tor's cab, inside its doors
    }
    for (const c of o.children) visit(c);
  };
  visit(object);
  for (const o of gone) o.removeFromParent();
  // Its doors, bonnet and wipers never swing, so their dirt lies with the body's (effects/mudCoat.ts).
  object.traverse((o) => {
    delete o.userData.mudRest;
    delete o.userData.wiperSweep;
  });
}

/**
 * What the yard is worked with (#1514), each where the placement list has it and standing on the concrete at `top`: a galvanised trough on its pipe with the mud trodden round it,
 * used pallets, the milk churns by the farmhouse door, a pick-up left backed up to the barn (scenery: `parkVehicle`), and the farm's name on the wall by the gateway.
 */
function dressYard(ctx: YardContext, spots: ReturnType<typeof smallFarmYardSpots>, top: number): void {
  const { M, fixedBox } = ctx;
  const random = streamFor('small farm yard things');
  const group = new THREE.Group();
  group.name = 'small farm things';
  const { trough, pallets, churns, parked, board } = spots;
  const water = yardTrough();
  water.position.set(trough.x, top, trough.z);
  group.add(water);
  fixedBox(trough.x, top + 0.3, trough.z, VILLAGE_SOLID.trough[0], 0.3, VILLAGE_SOLID.trough[1]);
  group.add(...standPallets(random, pallets, top));
  for (const p of Object.values(pallets)) fixedBox(p.x, top + p.h / 2, p.z, p.hx, p.h / 2, p.hz, p.yaw);
  churns.forEach((p, k) => {
    const churn = yardChurn(random);
    churn.name = 'milk churn';
    churn.position.set(p.x, top, p.z);
    churn.rotation.y = 0.5 - k * 0.9;
    group.add(churn);
    fixedBox(p.x, top + CHURN.height / 2, p.z, VILLAGE_SOLID.churn, CHURN.height / 2, VILLAGE_SOLID.churn);
  });
  const name = laneEndFarmName(M);
  name.position.set(board.x, top + SMALL_FARM_BOARD.y, board.z);
  name.rotation.y = board.yaw;
  group.add(name);
  ctx.root.add(group);
  ctx.groups.push(group);
  // The Tor, in a group of its own, as the pub's car park has its cars: old, faded blue, and mud up its sides, half dried.
  const tor = parkVehicle(ctx, parkedGroup(ctx.root), { kind: SMALL_FARM_PARKED.kind, size: SMALL_FARM_PARKED, colour: 0x4d6878, reg: SMALL_FARM_PARKED.reg, x: parked.x, y: top, z: parked.z, yaw: parked.yaw });
  stripParked(tor);
  new MudCoat({ model: tor.object, wheels: [] }).update({ body: 0.6, wheels: 0, wet: 0.45, washed: 0 }); // (its wheels take the body's: nothing on it turns, and the village's merge leaves no part its own frame)
}

/** The farm's own pieces: the walled yard and the barn (the farmhouse is `buildHouse`, called with the village's). */
export function buildFarm(ctx: VillageContext): void {
  const farm = ctx.S.v.approach?.farm;
  if (!farm) return;
  buildFarmYard(ctx, farm);
  buildBarn(ctx, ctx.S.laneBuildings.find((b): b is BuildingOf<'barn'> => b.kind === 'barn'), apronTop(ctx.heights, farm));
}
