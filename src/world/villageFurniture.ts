// The village's street furniture (world/villageProps.ts): cast-iron lamp posts, the speed limit and village signs and a street bench (the telephone kiosk is phoneKioskProps.ts). Each
// piece is joined to what it stands on or hangs from (#539, #537): a sign's plate is clamped to its post. The lamp
// posts and the bench are the street furniture kit's (#1546), stood here. All procedural, with colliders; `ctx` is the village's (villageProps.ts).

import * as THREE from 'three';
import { worldBox } from './outbuildingProps.ts';
import { villageSignTexture, VILLAGE_SIGN_DRAWS } from './villageTextures.ts';
import { buildNoFootwaySign, limitDiscsOn } from './roadSigns.ts';
import { paletteMaterial } from './kits/palette.ts';
import { streetBench as bench, streetLamp } from './kits/streetFurniture.ts';
import { plank } from './kits/timber.ts';
import { BENCH, BENCH_FEET, lampRadius } from './streetCastings.ts';
import { skipDraws } from './propStreams.ts';
import { signMaterial, type VillageContext } from './villageBuildings.ts';
import { approachSignSpecs, noFootwaySigns } from './village.ts';
import { flowerClump } from './villageKit.ts';
import { stream } from '../core/random.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import { VILLAGE_SOLID, type LimitSign } from './villagePlaces.ts'; // each collider's size, as the placement list has it (#1228)

/** Some of the village's context, with only the ground's height of its ground. */
type OnGround<K extends keyof VillageContext> = Pick<VillageContext, K> & { heights: Pick<VillageContext['heights'], 'heightAt'> };
/** What a lamp post and a limit sign read of it. */
type StreetContext = OnGround<'M' | 'furniture' | 'fixedBox'>;

/** A mesh at (px, py, pz) in group `g`. */
const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number): THREE.Mesh => {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(px, py, pz);
  g.add(o);
  return o;
};

/** A cast-iron lamp post at (x, z), its lantern over the road and its `number` on it (kits/streetFurniture.ts `streetLamp`, #1546). */
export function lampPost(ctx: StreetContext, x: number, z: number, towards: { x: number, z: number }, number = 1): void {
  const y = ctx.heights.heightAt(x, z);
  const g = streetLamp(number);
  g.position.set(x, y, z);
  g.rotation.y = Math.atan2(towards.x - x, towards.z - z);
  ctx.furniture.add(g);
  ctx.fixedBox(x, y + 1.6, z, VILLAGE_SOLID.lamp, 1.6, VILLAGE_SOLID.lamp);
}

/** The grey paint on the village sign's bare back. */
const SIGN_BACK = { colour: 0xa3a8aa, wear: 0.3 };

/**
 * The village sign at (x, z), its face looking along `yaw`: a painted board hung between two posts under a little pitched roof that sits on their tops, with a stone
 * planter of flowers in front (the flowers are #540's). The board's lettering is fitted to it (`villageSignTexture`).
 */
export function villageSignAt(ctx: OnGround<'M' | 'root' | 'groups' | 'night' | 'random' | 'fixedBox'> & { S: { name: string } }, x: number, z: number, yaw: number): void {
  const { M, S, heights, random } = ctx;
  const y = heights.heightAt(x, z);
  const g = new THREE.Group();
  g.name = 'village-sign';
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const box = (w: number, h: number, d: number, mat: THREE.Material, px: number, py: number, pz: number): THREE.Mesh => put(g, worldBox(w, h, d, 0.6), mat, px, py, pz);
  for (const sx of [-1, 1]) {
    box(0.14, 3.5, 0.14, M.timber, sx * 1.1, 1.75, 0); // the posts, up into the roof's ridge board
    box(0.22, 0.12, 0.22, M.stone, sx * 1.1, 0.04, 0); // a stone footing, under the post's foot
  }
  box(2.5, 0.16, 0.16, M.timber, 0, 2.6, 0); // the head rail the board hangs from
  box(2.5, 0.12, 0.16, M.timber, 0, 0.7, 0); // and the sill under it
  box(2.1, 1.4, 0.11, M.paintDark, 0, 1.65, 0); // the board's frame, 8 mm behind the plate on each side (3 mm flickered from across the road)
  // Its back is bare painted plate, as whoever sees it is leaving (#1529). It was lettered too, so its grain's draws are still taken before the face's.
  skipDraws(random, VILLAGE_SIGN_DRAWS);
  const bare = new THREE.PlaneGeometry(1.95, 1.3);
  const uv = bare.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * 1.3) / 1.95); // one tile of the paint across the board, so none of it repeats
  const plate = put(g, bare, paletteMaterial('paintedTimber', SIGN_BACK), 0, 1.65, -0.063);
  for (const dy of [-0.42, 0.42]) put(g, plank(0.09, 1.95, 0.05, 2).rotateZ(Math.PI / 2), paletteMaterial('paintedTimber', SIGN_BACK), 0, 1.65 + dy, -0.085); // two battens across it, the grain along them
  plate.name = 'villageSignBack';
  plate.rotation.y = Math.PI;
  put(g, new THREE.PlaneGeometry(1.95, 1.3), signMaterial(ctx, villageSignTexture(random, S.name), 0.2), 0, 1.65, 0.063);
  // The roof: two boards in a ridge, each from the ridge down to an eave over the posts, the posts' tops inside them, with a ridge board and the gable boards.
  const rise = 0.55;
  const half = 0.62;
  const ang = Math.atan2(rise, half);
  const slope = Math.hypot(half, rise) + 0.1;
  for (const s of [-1, 1]) {
    const slab = put(g, worldBox(s > 0 ? 2.91 : 2.9, 0.07, slope, 1), M.clay, 0, 2.95 + rise / 2 - 0.02, s * half / 2);
    slab.rotation.x = s * ang;
  }
  put(g, new THREE.BoxGeometry(2.95, 0.1, 0.1), M.timber, 0, 2.95 + rise + 0.02, 0);
  for (const sx of [-1, 1]) {
    const gable = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
    const geo = new THREE.ExtrudeGeometry(gable, { depth: 0.05, bevelEnabled: false });
    put(g, geo, M.timber, sx > 0 ? 1.39 : -1.4, 2.93, 0).rotation.y = Math.PI / 2;
  }
  // The planter: a stone trough of soil with a rim, the plants sunk in it.
  box(2.4, 0.34, 0.8, M.stone, 0, 0.17, 0.95);
  box(2.32, 0.08, 0.74, M.bark, 0, 0.315, 0.95); // its top a finger over the stone's
  put(g, flowerClump(stream(1511, 'signPlanter'), { r: 0.4, along: 2.2, index: 0 }), M.bedding, 0, 0.352, 0.95);
  ctx.root.add(g);
  ctx.groups.push(g);
  ctx.fixedBox(x, y + 0.8, z, VILLAGE_SOLID.villageSign[0], 0.8, VILLAGE_SOLID.villageSign[1]);
}

/**
 * A street bench at (x, z) facing along `yaw` (0 south), `lift` m over the ground there (the paving's thickness): the kit's (kits/streetFurniture.ts), leant with the ground so all four of its feet are down.
 */
export function streetBench(ctx: Pick<VillageContext, 'root' | 'groups' | 'fixedBox'> & { heights: Pick<TerrainHeight, 'heightAt'> }, at: { x: number, z: number }, yaw = 0, lift = 0): THREE.Group {
  const { x, z } = at;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const [a, b, d, e] = BENCH_FEET.map(([along, out]) => ctx.heights.heightAt(x + along * c + out * s, z - along * s + out * c) + lift); // back and front at one end, then at the other
  const deep = BENCH_FEET[1][1] - BENCH_FEET[0][1];
  const pitch = ((b + e) - (a + d)) / 2 / deep;
  const y = (a + b + d + e) / 4 - pitch * (BENCH_FEET[0][1] + BENCH_FEET[1][1]) / 2; // at its middle, which isn't quite between its feet
  const g = bench();
  g.position.set(x, y, z);
  g.rotation.set(-Math.atan(pitch), yaw, Math.atan(((d + e) - (a + b)) / 2 / (2 * BENCH.ends)), 'YXZ');
  const own = new THREE.Group();
  own.name = 'street-bench';
  own.add(g);
  ctx.root.add(own);
  ctx.groups.push(own);
  ctx.fixedBox(x, y + 0.45, z, VILLAGE_SOLID.bench[0], 0.45, VILLAGE_SOLID.bench[1], yaw);
  return g;
}

/** m: a limit disc's width where a limit starts, and a repeater's, a third smaller (#1529); and how high a repeater's middle is, its foot over a head. */
const LIMIT_ACROSS = 0.75;
const REPEATER_ACROSS = 0.5;
const REPEATER_AT = 2.45;

/**
 * A speed limit sign (`limitSignSpots`): its `front` disc looks along `yaw` and its `back`, if it has one, the other way, each mph or the national limit. It has a
 * post of its own, or is strapped to the shaft of the lamp post it is given.
 */
export function limitPost(ctx: StreetContext, spec: LimitSign): void {
  const { M, heights } = ctx;
  const { x, z } = spec.lamp ?? spec;
  const y = heights.heightAt(x, z);
  const across = spec.repeater ? REPEATER_ACROSS : LIMIT_ACROSS;
  const at = spec.repeater ? REPEATER_AT : 1.925;
  const g = new THREE.Group();
  g.name = 'limitSign';
  g.position.set(x, y, z);
  g.rotation.y = spec.yaw;
  if (!spec.lamp) {
    const top = at + across / 2 - 0.03; // the post, from 10 cm in the ground to just short of the discs' top, so no grey shows over them
    put(g, new THREE.CylinderGeometry(0.035, 0.04, top + 0.1, 8), M.lead, 0, (top - 0.1) / 2, 0);
    ctx.fixedBox(x, y + 1, z, VILLAGE_SOLID.signPost, 1.1, VILLAGE_SOLID.signPost);
  }
  const discs = limitDiscsOn(spec.lamp ? lampRadius(at - 0.12) : 0.037, spec.front, spec.back ?? null, across);
  discs.position.y = at;
  g.add(discs);
  ctx.furniture.add(g);
}

/** The 30 mph signs and the village signs on the lane's approach to Nether Thornby (`approachSignSpecs`). */
export function approachSigns(ctx: VillageContext, which: (s: ReturnType<typeof approachSignSpecs>[number]) => boolean = () => true): void {
  for (const s of approachSignSpecs(ctx.S.v).filter(which)) {
    if (s.village) villageSignAt(ctx, s.x, s.z, s.yaw);
    else limitPost(ctx, s);
  }
}

/** The signs for the stretch without a footway over the lane's bridge (#1520, village.ts `noFootwaySigns`), those `which` takes, each on its own post. */
export function footwaySigns(ctx: StreetContext & Pick<VillageContext, 'S'>, which: (s: { x: number, z: number }) => boolean): void {
  for (const { x, z, yaw, yards } of noFootwaySigns(ctx.S).filter(which)) {
    const y = ctx.heights.heightAt(x, z);
    const g = buildNoFootwaySign(yards);
    g.name = 'noFootwaySign';
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    ctx.furniture.add(g);
    ctx.fixedBox(x, y + 1.1, z, VILLAGE_SOLID.signPost, 1.2, VILLAGE_SOLID.signPost);
  }
}
