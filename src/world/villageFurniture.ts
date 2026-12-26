// The village's street furniture (world/villageProps.ts): cast-iron lamp posts, the speed limit and village signs, the red telephone kiosk and a street bench. Each
// piece is joined to what it stands on or hangs from (#539, #537): a lamp's head is hung from its arm and the arm sunk into the post, a sign's plate is clamped
// to its post, a bench's seat and back are bolted to its ends. All procedural, with colliders; `ctx` is the village's (villageProps.ts).

import * as THREE from 'three';
import { worldBox } from './outbuildingProps.ts';
import { villageSignTexture, VILLAGE_SIGN_DRAWS, fasciaTexture, noticeTexture } from './villageTextures.ts';
import { buildNoFootwaySign, limitDiscsOn } from './roadSigns.ts';
import { paletteMaterial } from './kits/palette.ts';
import { plank } from './kits/timber.ts';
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

/** A thin rod of `r` radius from local point `a` to local point `b` in group `g`. */
function rod(g: THREE.Object3D, mat: THREE.Material, a: [number, number, number], b: [number, number, number], r: number): THREE.Mesh {
  const d = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a));
  const mid = new THREE.Vector3(...a).add(d.clone().multiplyScalar(0.5));
  const o = put(g, new THREE.CylinderGeometry(r, r, d.length(), 6), mat, mid.x, mid.y, mid.z);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
}

/** How thick a lamp post's shaft is at `y` m up: it tapers from 0.11 m at 0.7 to 0.06 at 4.2. */
const lampRadius = (y: number): number => 0.11 - (0.05 * (y - 0.7)) / 3.5;

/**
 * A cast-iron lamp post at (x, z) with its arm over the road: a fluted base, a tapering post that runs up through the arm's root, a strut under the arm, and the lantern
 * hung from the arm's end on a rod, with a cap over it. Nothing hangs in the air: the arm is sunk into the post, the rod into the arm and the lantern's cap.
 */
export function lampPost(ctx: StreetContext, x: number, z: number, towards: { x: number, z: number }): void {
  const { M, heights } = ctx;
  const y = heights.heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = Math.atan2(towards.x - x, towards.z - z);
  put(g, new THREE.CylinderGeometry(0.17, 0.2, 0.8, 8), M.iron, 0, 0.3, 0); // the base, sunk 0.1 below the ground
  put(g, new THREE.CylinderGeometry(0.2, 0.2, 0.06, 8), M.iron, 0, 0.72, 0);
  put(g, new THREE.CylinderGeometry(0.06, 0.11, 3.5, 8), M.iron, 0, 2.45, 0); // the post, 0.7 to 4.2
  put(g, new THREE.CylinderGeometry(0.09, 0.09, 0.05, 8), M.iron, 0, 4.2, 0); // its cap
  put(g, new THREE.SphereGeometry(0.06, 8, 6), M.iron, 0, 4.26, 0);
  const armY = 3.95;
  const reach = 0.9;
  rod(g, M.iron, [0, armY, 0], [0, armY, reach + 0.04], 0.025); // the arm, starting inside the post
  rod(g, M.iron, [0, armY - 0.55, 0], [0, armY - 0.02, reach * 0.62], 0.022); // the strut from the post up under the arm
  rod(g, M.iron, [0, armY - 0.2, reach], [0, armY + 0.02, reach], 0.014); // the hanger from the arm down to the lantern's cap
  put(g, new THREE.ConeGeometry(0.2, 0.15, 6), M.iron, 0, armY - 0.27, reach); // the cap, over the lantern
  put(g, new THREE.CylinderGeometry(0.14, 0.09, 0.3, 6), M.lampGlow, 0, armY - 0.44, reach); // the lantern, its top under the cap's rim
  put(g, new THREE.CylinderGeometry(0.1, 0.1, 0.03, 6), M.iron, 0, armY - 0.6, reach); // its foot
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
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const box = (w: number, h: number, d: number, mat: THREE.Material, px: number, py: number, pz: number): THREE.Mesh => put(g, worldBox(w, h, d, 0.6), mat, px, py, pz);
  for (const sx of [-1, 1]) {
    box(0.14, 3.5, 0.14, M.timber, sx * 1.1, 1.75, 0); // the posts, up into the roof's ridge board
    box(0.22, 0.1, 0.22, M.stone, sx * 1.1, 0.05, 0); // a stone footing
  }
  box(2.5, 0.16, 0.16, M.timber, 0, 2.6, 0); // the head rail the board hangs from
  box(2.5, 0.12, 0.16, M.timber, 0, 0.7, 0); // and the sill under it
  box(2.1, 1.4, 0.12, M.paintDark, 0, 1.65, 0); // the board's frame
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
    const slab = put(g, worldBox(2.9, 0.07, slope, 1), M.clay, 0, 2.95 + rise / 2 - 0.02, s * half / 2);
    slab.rotation.x = s * ang;
  }
  put(g, new THREE.BoxGeometry(2.95, 0.1, 0.1), M.timber, 0, 2.95 + rise + 0.02, 0);
  for (const sx of [-1, 1]) {
    const gable = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
    const geo = new THREE.ExtrudeGeometry(gable, { depth: 0.05, bevelEnabled: false });
    put(g, geo, M.timber, sx * 1.4, 2.93, 0).rotation.y = Math.PI / 2;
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
 * The red telephone kiosk (a K6): a cast frame on a concrete base with three columns of eight small panes on each face, a red kick panel, a top panel with the lit
 * TELEPHONE sign and a crown, a domed top, a door with its long handle, and inside a shelf, the handset on its cord and a notice. The door faces the street, north, with the kiosk turned `turn` to stand along the kerb.
 */
export function phoneBox(ctx: VillageContext, at: { x: number, z: number }, turn = 0): void {
  const { M, heights, random } = ctx;
  const { x, z } = at;
  const y = heights.heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = Math.PI + turn;
  const w = 0.95;
  const h = 2.4;
  const half = w / 2;
  put(g, worldBox(w + 0.14, 0.2, w + 0.14, 1), M.concrete, 0, 0.0, 0); // the base, sunk
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, new THREE.BoxGeometry(0.08, h, 0.08), M.red, sx * half, h / 2 + 0.05, sz * half); // the corner columns
  const sign = signMaterial(ctx, fasciaTexture(random, { text: 'TELEPHONE', bg: '#f3eedb', fg: '#202020', accent: '#b4141b', width: 512, height: 128, font: 'bold 64px Arial, Helvetica, sans-serif' }), 0.8);
  for (let side = 0; side < 4; side++) {
    const f = new THREE.Group();
    f.rotation.y = (side * Math.PI) / 2;
    g.add(f);
    const o = half - 0.01;
    put(f, new THREE.BoxGeometry(w, 0.3, 0.05), M.red, 0, 0.3, o); // the kick panel
    put(f, new THREE.BoxGeometry(w, 0.38, 0.06), M.red, 0, 2.17, o); // the top panel
    put(f, new THREE.BoxGeometry(w, 0.06, 0.05), M.red, 0, 0.5, o); // the bottom rail of the glazing
    put(f, new THREE.PlaneGeometry(w - 0.1, 1.64), M.clear, 0, 1.32, o - 0.02); // the glass
    for (const bx of [-w / 6, w / 6]) put(f, new THREE.BoxGeometry(0.025, 1.64, 0.035), M.red, bx, 1.32, o); // the two inner columns
    for (let r = 1; r < 8; r++) put(f, new THREE.BoxGeometry(w - 0.06, 0.02, 0.03), M.red, 0, 0.5 + (1.64 / 8) * r + 0.0, o); // the glazing bars
    const plate = put(f, new THREE.PlaneGeometry(0.6, 0.15), sign, 0, 2.2, o + 0.035);
    plate.userData.lit = true;
    // The crown over the sign: a little band with three points, in brass.
    put(f, new THREE.BoxGeometry(0.2, 0.04, 0.02), M.brass, 0, 2.32, o + 0.035);
    for (const cx of [-0.07, 0, 0.07]) put(f, new THREE.ConeGeometry(0.025, 0.07, 4), M.brass, cx, 2.37, o + 0.035);
  }
  // The door on the front face: the frame is on the face above; its long handle stands off the edge on two stays.
  put(g, new THREE.CylinderGeometry(0.014, 0.014, 0.55, 6), M.brass, half - 0.1, 1.15, half + 0.08);
  for (const hy of [0.9, 1.4]) put(g, new THREE.BoxGeometry(0.02, 0.02, 0.08), M.brass, half - 0.1, hy, half + 0.04);
  put(g, new THREE.BoxGeometry(w + 0.2, 0.14, w + 0.2), M.red, 0, h + 0.05, 0); // the cornice
  const dome = put(g, new THREE.SphereGeometry(0.66, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.red, 0, h + 0.1, 0);
  dome.scale.set(1, 0.28, 1);
  // Inside: the shelf, the telephone, its handset and cord, and a notice.
  put(g, new THREE.BoxGeometry(0.5, 0.04, 0.2), M.iron, 0, 1.0, -half + 0.1); // the shelf, its back edge in the wall's glazing bars
  put(g, new THREE.BoxGeometry(0.22, 0.22, 0.1), M.iron, 0, 1.12, -half + 0.08); // the telephone's body on it
  put(g, new THREE.BoxGeometry(0.05, 0.2, 0.05), M.iron, -0.15, 1.2, -half + 0.08); // the handset on its cradle
  put(g, new THREE.TorusGeometry(0.06, 0.008, 4, 10, Math.PI), M.iron, -0.15, 1.1, -half + 0.08); // and its cord, looped down to the shelf
  put(g, new THREE.PlaneGeometry(0.25, 0.3), new THREE.MeshStandardMaterial({ map: noticeTexture(random, 'EMERGENCY', 4), roughness: 0.6 }), 0.28, 1.5, -half + 0.025);
  ctx.root.add(g);
  ctx.groups.push(g);
  ctx.fixedBox(x, y + 1.25, z, VILLAGE_SOLID.phone, 1.25, VILLAGE_SOLID.phone, turn);
}

/** A street bench at (x, z) facing along `yaw` (0 south): two cast ends running from the ground up to the backrest, a slatted seat and back bolted through them. */
export function streetBench(ctx: Pick<VillageContext, 'M' | 'root' | 'groups' | 'fixedBox'> & { heights: Pick<TerrainHeight, 'heightAt'> }, at: { x: number, z: number }, yaw = 0): void {
  const { M, heights } = ctx;
  const { x, z } = at;
  const y = heights.heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  for (const sx of [-1, 1]) {
    put(g, new THREE.BoxGeometry(0.06, 0.5, 0.5), M.iron, sx * 0.78, 0.2, 0); // the leg and seat support
    put(g, new THREE.BoxGeometry(0.06, 0.5, 0.06), M.iron, sx * 0.78, 0.62, -0.22).rotation.x = -0.18; // the back's upright, leaning
    put(g, new THREE.BoxGeometry(0.06, 0.06, 0.5), M.iron, sx * 0.78, 0.46, 0); // the arm rest/seat rail
    put(g, new THREE.BoxGeometry(0.12, 0.04, 0.5), M.iron, sx * 0.78, -0.03, 0); // the foot
  }
  for (const dz of [-0.17, 0, 0.17]) put(g, worldBox(1.7, 0.04, 0.14, 0.6), M.weathered, 0, 0.5, dz);
  for (const dy of [0.68, 0.84]) {
    const slat = put(g, worldBox(1.7, 0.12, 0.03, 0.6), M.weathered, 0, dy, -0.25 - (dy - 0.5) * 0.18);
    slat.rotation.x = -0.18;
  }
  ctx.root.add(g);
  ctx.groups.push(g);
  ctx.fixedBox(x, y + 0.45, z, VILLAGE_SOLID.bench[0], 0.45, VILLAGE_SOLID.bench[1], yaw);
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
