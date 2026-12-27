// What stands outside the Plough & Harrow drawn (#1543), where pubGarden.ts has it: the picnic tables, the round tables with their chairs, the parasols, the pub's sign on its
// post by the pavement and the chalked board by the door. All of it is the village's own timber and iron, the parasols one cloth and the sign the wall sign's own picture, so
// the street's merge draws it in the calls it had.

import * as THREE from 'three';
import { stream } from '../core/random.ts';
import { boltGeometry } from './kits/fixings.ts';
import { linkChainGeometry } from './kits/linkChain.ts';
import { sawnTimber } from './kits/timber.ts';
import { boardLines, postSign, roundTables, GARDEN_CHAIR, PARASOL, POST_SIGN, PUB_BOARD, ROUND_TABLE, type GardenChair } from './pubGarden.ts';
import { TERRACE_LIFT, type VillageShape } from './village.ts';
import { frontPaving } from './villageFronts.ts';
import { VILLAGE_SOLID } from './villagePlaces.ts';
import { chalkBoardTexture } from './villageTextures.ts';
import type { FixedBox } from './buildContext.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import type { VillageMaterials } from './villageMaterials.ts';

/** The height of what you stand on at a place in the world. */
export type SurfaceAt = (x: number, z: number) => number;

/** What this reads of the village's context (villageBuildings.ts `VillageContext`). */
export interface PubGardenContext {
  M: VillageMaterials;
  heights: Pick<TerrainHeight, 'heightAt'>;
  root: THREE.Object3D;
  groups: THREE.Object3D[];
  fixedBox: FixedBox;
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
/** m: how far a foot goes into what it stands on, so no light shows under it on a slope. */
const SUNK = 0.012;

/** A group in the world, merged with the rest of the village's. */
function stand(ctx: PubGardenContext, name: string, x: number, y: number, z: number, yaw = 0): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  ctx.root.add(g);
  ctx.groups.push(g);
  return g;
}

const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh => {
  const m = new THREE.Mesh(geo, material);
  g.add(m);
  return m;
};
/** A piece of sawn timber `w` by `h` by `d` about (x, y, z), its grain along its longest side. */
const wood = (g: THREE.Object3D, material: THREE.Material, [w, h, d]: readonly number[], [x, y, z]: readonly number[]): THREE.Mesh => put(g, sawnTimber(w, h, d, 0.6).translate(x, y, z), material);

/** A square timber `w` by `d` from `a` to `b`, its `w` kept along x. */
function strut(a: THREE.Vector3, b: THREE.Vector3, w: number, d: number): THREE.BufferGeometry {
  const way = b.clone().sub(a);
  return sawnTimber(w, way.length(), d, 0.6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** A round bar of radius `r` from `a` to `b`, without ends unless `ends`, as nearly all of them are in something. */
function bar(a: THREE.Vector3, b: THREE.Vector3, r: number, sides = 6, ends = false): THREE.BufferGeometry {
  const way = b.clone().sub(a);
  return new THREE.CylinderGeometry(r, r, way.length(), sides, 1, !ends).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** `from` carried on past `through` until it is `sunk` below the ground, which `at` has in the group's own frame. */
function toGround(from: THREE.Vector3, through: THREE.Vector3, at: SurfaceAt, sunk: number): THREE.Vector3 {
  const way = through.clone().sub(from);
  let foot = through.clone();
  for (let i = 0; i < 4; i++) foot = from.clone().addScaledVector(way, (at(foot.x, foot.z) - sunk - from.y) / way.y);
  return foot;
}

/** What keeps you out of a thing `h` m high and `half` m each way, from under the ground beneath all of it. */
function solidUnder(ctx: PubGardenContext, x: number, y: number, z: number, h: number, half: number, yaw = 0): void {
  const under = 0.25;
  ctx.fixedBox(x, y + (h - under) / 2, z, half, (h + under) / 2, half, yaw);
}

/** The ground of `surface` in a group's own frame. */
function groundIn(g: THREE.Object3D, surface: SurfaceAt): SurfaceAt {
  const [c, s] = [Math.cos(g.rotation.y), Math.sin(g.rotation.y)];
  return (x, z) => surface(g.position.x + x * c + z * s, g.position.z - x * s + z * c) - g.position.y;
}

/** What you stand on before the pub: its terrace's paving and its path's over the ground, and the ground beside them. */
export function pubGround(S: VillageShape, heightAt: SurfaceAt): SurfaceAt {
  const mine = frontPaving(S).filter((p) => p.id === S.pub?.id);
  return (x, z) => heightAt(x, z) + (mine.some((p) => x > p.minX && x < p.maxX && z > p.from && z < p.to(x)) ? TERRACE_LIFT : 0);
}

// Tables and chairs ---------------------------------------------------------------------------------------------------------------------------------------------------------

/** m: a picnic table's boards and frames. Its top and its benches are where a girl sits at them (npc/sitSpots.ts). */
const PICNIC = { long: 1.9, top: 0.77, bench: 0.47, benchAt: 0.7, frame: 0.7225, leg: 0.045, wide: 0.095 };

/**
 * A picnic table at the world position, its long side along x: five boards on a bearer at each end, two boards a bench on a longer one under them both, and a splayed leg either side
 * bolted across the outsides of the two bearers, each cut to the ground where it stands. A brace runs from the middle of each bench bearer up to the middle of the top.
 */
export function picnicTable(ctx: PubGardenContext, x: number, z: number, { surface = ctx.heights.heightAt, parasol = null }: { surface?: SurfaceAt, parasol?: THREE.Material | null } = {}): THREE.Group {
  const { M } = ctx;
  const y = ctx.heights.heightAt(x, z);
  const g = stand(ctx, 'pub-picnic-table', x, y, z);
  const at = groundIn(g, surface);
  const P = PICNIC;
  for (let k = -2; k <= 2; k++) wood(g, M.timber, [P.long, 0.045, 0.14], [0, P.top, k * 0.155]);
  for (const sz of [-1, 1]) for (const dz of [-0.0695, 0.0695]) wood(g, M.timber, [P.long, 0.04, 0.131], [0, P.bench, sz * P.benchAt + dz]);
  for (const sx of [-1, 1]) {
    const inside = sx * (P.frame - P.leg + 0.002); // flat against the legs' inner faces
    wood(g, M.timber, [P.leg, 0.07, 0.72], [inside, P.top - 0.0555, 0]);
    wood(g, M.timber, [P.leg, 0.08, 1.66], [inside, P.bench - 0.058, 0]);
    for (const sz of [-1, 1]) {
      const top = V(sx * P.frame, P.top - 0.03, sz * 0.3);
      const knee = V(sx * P.frame, 0, sz * 0.8);
      const foot = toGround(top, knee, at, SUNK + 0.026); // (its end is cut square, so its corner is 2.6 cm higher)
      put(g, strut(top, foot, P.leg, P.wide), M.timber);
      // The bolts through it and each bearer.
      for (const by of [P.top - 0.066, P.bench - 0.058]) {
        const bz = top.z + ((foot.z - top.z) * (top.y - by)) / (top.y - foot.y);
        put(g, boltGeometry({ size: 0.024, washer: false }).rotateZ((-sx * Math.PI) / 2).translate(sx * (P.frame + P.leg / 2 - 0.002), by, bz), M.iron);
      }
    }
    put(g, strut(V(inside - sx * 0.01, P.bench - 0.05, 0), V(sx * 0.14, P.top - 0.03, 0), 0.07, 0.04), M.timber);
  }
  if (parasol) parasolIn(g, M, parasol, at, P.top + 0.0225);
  ctx.fixedBox(x, y + 0.45, z, VILLAGE_SOLID.picnic[0], 0.45, VILLAGE_SOLID.picnic[1]);
  return g;
}

/** A slat cut from a round of radius `r`, from `z0` to `z1` across it and `t` thick, its underside at y = 0, with its grain along it. */
function roundSlat(r: number, z0: number, z1: number, t: number): THREE.BufferGeometry {
  const N = 3;
  const edge = Array.from({ length: N + 1 }, (_, i) => { const z = z0 + ((z1 - z0) * i) / N; return [Math.sqrt(Math.max(0.0004, r * r - z * z)), z]; });
  const shape = new THREE.Shape([...edge, ...edge.toReversed().map(([x, z]) => [-x, z])].map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getZ(i) + pos.getY(i) + 1.3) / 0.6, pos.getX(i) / 0.6);
  return geo;
}

/** A round table: a slatted top in an iron band, on four splayed iron legs tied by a ring low down, the parasol's pole through the middle of it. */
function roundTable(ctx: PubGardenContext, surface: SurfaceAt, x: number, z: number, parasol: THREE.Material, furled: boolean): void {
  const { M } = ctx;
  const { r, h } = ROUND_TABLE;
  const y = surface(x, z);
  const g = stand(ctx, 'pub-round-table', x, y, z, furled ? 0.5 : -0.35);
  const at = groundIn(g, surface);
  const slats = 9;
  const pitch = (2 * r) / slats;
  for (let k = 0; k < slats; k++) put(g, roundSlat(r - 0.004, -r + k * pitch + 0.005, -r + (k + 1) * pitch - 0.005, 0.026).translate(0, h - 0.026, 0), M.timber);
  put(g, new THREE.TorusGeometry(r, 0.011, 4, 28).rotateX(Math.PI / 2).scale(1, 1.5, 1).translate(0, h - 0.02, 0), M.iron);
  for (const dz of [-0.2, 0.2]) put(g, sawnTimber(0.78, 0.03, 0.045, 0.6).rotateY(Math.PI / 2).translate(dz, h - 0.039, 0), M.timber); // the two battens the slats are screwed to
  put(g, new THREE.TorusGeometry(0.2, 0.009, 4, 16).rotateX(Math.PI / 2).translate(0, 0.24, 0), M.iron);
  for (let i = 0; i < 4; i++) {
    const [c, s] = [Math.cos(Math.PI / 4 + (i * Math.PI) / 2), Math.sin(Math.PI / 4 + (i * Math.PI) / 2)];
    const head = V(c * 0.26, h - 0.03, s * 0.26);
    const waist = V(c * 0.2, 0.24, s * 0.2);
    const foot = toGround(waist, V(c * 0.34, 0, s * 0.34), at, SUNK);
    put(g, bar(head, waist, 0.011), M.iron);
    put(g, bar(waist, foot, 0.011), M.iron);
    put(g, new THREE.SphereGeometry(0.0145, 4, 2).translate(waist.x, waist.y, waist.z), M.iron); // the bend
    put(g, new THREE.CylinderGeometry(0.02, 0.024, 0.02, 8).translate(foot.x, foot.y + 0.012, foot.z), M.iron);
  }
  parasolIn(g, M, parasol, at, h, furled);
  solidUnder(ctx, x, y, z, h, VILLAGE_SOLID.roundTable);
}

/** A garden chair on its spot: a slatted seat and three back slats on an iron frame, each of its four legs to the ground where it stands. It faces local +z. */
function gardenChair(ctx: PubGardenContext, surface: SurfaceAt, c: GardenChair): void {
  const { M } = ctx;
  const { w, d, seat, back } = GARDEN_CHAIR;
  const y = surface(c.x, c.z);
  const g = stand(ctx, 'pub-chair', c.x, y, c.z, c.yaw);
  const at = groundIn(g, surface);
  const R = 0.0105;
  for (let i = 0; i < 5; i++) wood(g, M.timber, [w, 0.02, 0.068], [0, seat - 0.01, -d / 2 + 0.04 + i * 0.08]);
  const lean = (h: number): number => -d / 2 - 0.005 - ((h - seat) * 0.09) / (back - seat); // how far back the back is at a height
  for (let i = 0; i < 3; i++) put(g, sawnTimber(w, 0.075, 0.018, 0.6).rotateX(-0.2).translate(0, 0.62 + i * 0.105, lean(0.62 + i * 0.105) + 0.018), M.timber);
  for (const sx of [-1, 1]) {
    const px = sx * (w / 2 - 0.035);
    const rail = seat - 0.029;
    const fore = V(px, rail, d / 2 - 0.03);
    const aft = V(px, rail, lean(seat));
    put(g, bar(fore, aft, R), M.iron); // under the seat's slats
    put(g, bar(fore, toGround(fore, V(px * 1.12, 0, d / 2 + 0.02), at, SUNK), R), M.iron);
    put(g, bar(aft, toGround(aft, V(px * 1.12, 0, -d / 2 - 0.07), at, SUNK), R), M.iron);
    put(g, bar(aft, V(px, back, lean(back)), R), M.iron); // up behind the slats
    put(g, new THREE.SphereGeometry(R * 1.3, 4, 2).translate(aft.x, aft.y, aft.z), M.iron);
    put(g, new THREE.SphereGeometry(R * 1.3, 4, 2).translate(fore.x, fore.y, fore.z), M.iron);
  }
  put(g, bar(V(-w / 2 + 0.035 - R, back, lean(back)), V(w / 2 - 0.035 + R, back, lean(back)), R, 6, true), M.iron); // the top rail
  put(g, bar(V(-w / 2 + 0.029, 0.2, -d / 2 - 0.046), V(w / 2 - 0.029, 0.2, -d / 2 - 0.046), R * 0.8), M.iron); // the stretcher between the back legs
  solidUnder(ctx, c.x, y, c.z, back, VILLAGE_SOLID.gardenChair, c.yaw);
}

// The parasols ----------------------------------------------------------------------------------------------------------------------------------------------------------------

/** A sheet of cloth of `nu` by `nv` squares with its points from `at(u, v)`, on the half of the cloth's texture that is panel `i`'s colour: green, cream and green again. */
function clothSheet(i: number, nu: number, nv: number, at: (u: number, v: number) => THREE.Vector3): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let b = 0; b <= nv; b++) {
    for (let a = 0; a <= nu; a++) {
      const [u, v] = [a / nu, b / nv];
      const p = at(u, v);
      pos.push(p.x, p.y, p.z);
      uv.push((i % 2 ? 0.5 : 0) + 0.02 + 0.46 * u, 0.02 + 0.96 * v);
      const k = b * (nu + 1) + a;
      if (a < nu && b < nv) idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * A parasol through the middle of a table whose top is at `table`: a turned pole in the socket of a weighted base, eight ribs from a hub at the crown with a stay to each from
 * the runner below, and a panel of cloth between every two ribs, sagging a little, with a scalloped valance and a cap over the vent. `furled`, its cloth hangs in folds round the pole, tied.
 */
function parasolIn(g: THREE.Object3D, M: VillageMaterials, cloth: THREE.Material, at: SurfaceAt, table: number, furled = false): void {
  const { pole, crown, edge, r, panels, valance, base } = PARASOL;
  const low = Math.min(...[0, 1, 2, 3, 4, 5].map((i) => at(Math.cos((i * Math.PI) / 3) * base, Math.sin((i * Math.PI) / 3) * base)), at(0, 0)) - SUNK;
  // The base: an iron weight with a rounded shoulder, down to the lowest of the ground under it, and the socket the pole stands in.
  const weight: ReadonlyArray<readonly [number, number]> = [[base, low], [base, at(0, 0) + 0.045], [base - 0.03, at(0, 0) + 0.07], [0.055, at(0, 0) + 0.09], [0.034, at(0, 0) + 0.11], [0.034, at(0, 0) + 0.34], [pole, at(0, 0) + 0.345]];
  put(g, new THREE.LatheGeometry(weight.map(([x, y]) => new THREE.Vector2(x, y)), 16), M.iron);
  put(g, new THREE.CylinderGeometry(0.007, 0.007, 0.05, 6).rotateX(Math.PI / 2).translate(0, at(0, 0) + 0.27, 0.05), M.iron); // the screw that holds it
  put(g, new THREE.CylinderGeometry(pole, pole, crown + 0.03 - at(0, 0) - 0.1, 10).translate(0, (crown + 0.03 + at(0, 0) + 0.1) / 2, 0), M.timber);
  put(g, new THREE.CylinderGeometry(0.042, 0.042, 0.012, 12).translate(0, table + 0.004, 0), M.iron); // the ring in the table's hole
  put(g, new THREE.LatheGeometry([[0, 0.17], [0.018, 0.15], [0.026, 0.12], [0.014, 0.09], [0.03, 0.06], [0.03, 0.02]].map(([x, y]) => new THREE.Vector2(x, crown + y)).toReversed(), 8), M.timber); // the finial
  put(g, new THREE.CylinderGeometry(0.045, 0.045, 0.05, 10).translate(0, crown - 0.03, 0), M.timber); // the hub
  const turn = (i: number): number => (i * 2 * Math.PI) / panels;
  const out = (a: number, d: number, y: number): THREE.Vector3 => V(Math.cos(a) * d, y, Math.sin(a) * d);
  if (furled) {
    // The cloth in folds, one a panel, drawn in at the tie and loose at the hem, the ribs' ends below it.
    const [foot, tie] = [crown - 1.3, crown - 0.82];
    const round = (y: number): number => (y > tie ? 0.052 + 0.05 * Math.sin(((crown - y) / (crown - tie)) * Math.PI) : 0.055 + (0.075 * (tie - y)) / (tie - foot));
    for (let i = 0; i < panels; i++) {
      put(g, clothSheet(i, 4, 8, (u, v) => { // (its fourth row of points is at the tie, where it is narrowest)
        const y = foot + (crown - 0.02 - foot) * v + (v === 0 ? 0.03 * Math.cos(u * 2 * Math.PI) : 0);
        const fold = 1 + 0.42 * Math.sin(u * Math.PI);
        return out(-turn(i + u) - 0.5 * Math.sin(u * Math.PI) * (1 - v), v === 1 ? 0.0455 : (round(y) + 0.004) * fold, y);
      }), cloth);
      put(g, bar(out(turn(i), 0.042, crown - 0.03), out(turn(i), 0.055, foot - 0.045), 0.007, 5), M.timber);
    }
    const strap = new THREE.CylinderGeometry(0.0895, 0.0895, 0.035, 24, 1, true).translate(0, tie, 0); // round the outside of every fold
    const uv = strap.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.55 + 0.4 * uv.getX(i), 0.4 + 0.03 * uv.getY(i)); // of the cream cloth
    put(g, strap, cloth);
    put(g, new THREE.CylinderGeometry(0.036, 0.036, 0.07, 10).translate(0, foot + 0.14, 0), M.timber); // the runner, let down
    return;
  }
  const slope = (d: number): number => crown - 0.015 - (crown - 0.015 - edge) * Math.pow(d / r, 1.12); // a rib's top, bending a little under the cloth
  const runner = 1.72;
  put(g, new THREE.CylinderGeometry(0.036, 0.036, 0.09, 10).translate(0, runner, 0), M.timber);
  put(g, new THREE.CylinderGeometry(0.006, 0.006, 0.09, 6).rotateX(Math.PI / 2).translate(0, runner - 0.055, 0), M.iron); // the pin it rests on
  for (let i = 0; i < panels; i++) {
    const a = turn(i); // (each rib stops just inside the cloth's corner, so its end doesn't show past it)
    for (const [d0, d1] of [[0.03, r * 0.52], [r * 0.52, r - 0.022]]) {
      const [p, q] = [out(a, d0, slope(d0) - 0.0135), out(a, d1, slope(d1) - 0.0135)];
      put(g, sawnTimber(Math.hypot(d1 - d0, q.y - p.y) + 0.006, 0.02, 0.018, 0.6).rotateZ(Math.atan2(q.y - p.y, d1 - d0)).translate((d0 + d1) / 2, (p.y + q.y) / 2, 0).rotateY(-a), M.timber);
    }
    put(g, bar(out(a, 0.03, runner), out(a, r * 0.5, slope(r * 0.5) - 0.022), 0.008, 5), M.timber); // its stay
    // The panel from the vent to the edge: straight between its ribs at the edge, dipping between them.
    const vent = 0.16;
    const at2 = (u: number, d: number): THREE.Vector3 => {
      const p = out(a, d, 0).lerp(out(turn(i + 1), d, 0), u);
      p.y = slope(d) - 0.035 * (d / r) * Math.sin(u * Math.PI);
      return p;
    };
    put(g, clothSheet(i, 6, 4, (u, v) => at2(1 - u, r + (vent - r) * v)), cloth);
    // The valance, hung from the edge in two scallops a panel, its top lapping the panel's a little, so no daylight shows between them.
    put(g, clothSheet(i, 20, 1, (u, v) => {
      const p = at2(1 - u, r);
      p.y += 0.002 - (1 - v) * valance * (0.62 + 0.38 * Math.abs(Math.sin(u * 2 * Math.PI)));
      return p;
    }), cloth);
    // The cap over the vent, a hand's breadth wider than it.
    put(g, clothSheet(i, 2, 2, (u, v) => {
      const d = 0.27 * (1 - v) + 0.02 * v;
      const p = out(turn(i + 1), d, 0).lerp(out(a, d, 0), u);
      p.y = crown + 0.035 - 0.075 * (d / 0.27);
      return p;
    }), cloth);
  }
}

// The sign on its post and the board by the door ------------------------------------------------------------------------------------------------------------------------

/** The board of the pub's sign in the plane of local z and y, about (0, y, z): a boarded core in a moulded frame, `face`'s picture on both sides, the right way round on each. */
function swingBoard(g: THREE.Object3D, M: VillageMaterials, face: THREE.Material, y: number, z: number): void {
  const { w, h, frame } = PUB_BOARD;
  put(g, sawnTimber(0.05, h + 0.02, w + 0.02, 0.6).translate(0, y, z), M.timber);
  for (const s of [-1, 1]) {
    wood(g, M.paintDark, [0.084, frame, w + 2 * frame], [0, y + s * (h / 2 + frame / 2), z]);
    wood(g, M.paintDark, [0.08, h + 0.004, frame], [0, y, z + s * (w / 2 + frame / 2)]);
    put(g, new THREE.PlaneGeometry(w, h).rotateY((s * Math.PI) / 2).translate(s * 0.029, y, z), face);
  }
  wood(g, M.brass, [0.1, 0.022, w + 2 * frame + 0.04], [0, y + h / 2 + frame + 0.009, z]); // a capping to shed the rain
}

/** The pub's sign on a tall timber post behind the pavement: an arm out over it on a brace, strapped and pegged, and the board hung from it by two chains. It hangs still, as the one on the wall does. */
function buildPostSign(ctx: PubGardenContext, S: VillageShape, surface: SurfaceAt, face: THREE.Material): void {
  const { M } = ctx;
  const { post, high, arm, board, chains } = POST_SIGN;
  const p = postSign(S);
  const y = surface(p.x, p.z);
  const g = stand(ctx, 'pub-post-sign', p.x, y, p.z, p.yaw);
  const at = groundIn(g, surface);
  const low = Math.min(...[-1, 1].flatMap((i) => [-1, 1].map((k) => at(i * 0.16, k * 0.16)))) - 0.08;
  put(g, sawnTimber(post, high - low, post, 0.6).translate(0, (high + low) / 2, 0), M.timber);
  // Boards round its foot, their tops cut to a slope, and a cap of lead at its head.
  put(g, sawnTimber(post + 0.09, 0.39 - low, post + 0.09, 0.6).translate(0, (0.45 + low) / 2, 0), M.timber);
  put(g, new THREE.CylinderGeometry((post + 0.004) / Math.SQRT2, (post + 0.09) / Math.SQRT2, 0.05, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.445, 0), M.timber);
  put(g, sawnTimber(post + 0.07, 0.035, post + 0.07, 0.6).translate(0, high + 0.0125, 0), M.lead);
  put(g, new THREE.ConeGeometry((post + 0.03) / Math.SQRT2, 0.1, 4).rotateY(Math.PI / 4).translate(0, high + 0.078, 0), M.lead);
  // The arm, let into the post, its end past the board, and the brace below it, clear of the board.
  const mid = arm.under + arm.deep / 2;
  put(g, sawnTimber(0.11, arm.deep, arm.long - 0.04, 0.6).translate(0, mid, arm.long / 2 + 0.02), M.timber);
  put(g, strut(V(0, arm.under - 0.36, post / 2 - 0.03), V(0, arm.under + 0.03, 0.46), 0.09, 0.09), M.timber);
  // An iron strap round the post holds the arm in, with a bolt through each side.
  for (const s of [-1, 1]) {
    put(g, new THREE.BoxGeometry(0.008, 0.05, 0.52).translate(s * 0.0575, mid, 0.33), M.iron);
    put(g, new THREE.BoxGeometry(0.008, 0.05, post + 0.012).translate(s * (post / 2 + 0.003), mid, 0), M.iron);
    for (const bz of [0.24, 0.52]) put(g, boltGeometry({ size: 0.028, washer: false }).rotateZ((-s * Math.PI) / 2).translate(s * 0.06, mid, bz), M.iron);
  }
  const { h, frame } = PUB_BOARD;
  const middle = board.under + frame + h / 2;
  swingBoard(g, M, face, middle, board.out);
  for (const s of [-1, 1]) {
    const cz = board.out + s * chains;
    const [foot, head] = [middle + h / 2 + frame + 0.02, arm.under];
    for (const [ey, r] of [[foot + 0.012, 0.024], [head - 0.012, 0.024]]) put(g, new THREE.TorusGeometry(r, 0.006, 4, 8).translate(0, ey, cz), M.iron); // the eyes it hooks into
    put(g, linkChainGeometry([V(0, foot + 0.02, cz), V(0, head - 0.018, cz)], { link: 0.05, wire: 0.011, normal: () => V(1, 0, 0) }), M.iron);
  }
  solidUnder(ctx, p.x, y, p.z, high, VILLAGE_SOLID.pubSignPost, p.yaw);
}

/** Everything new outside the pub but its picnic tables (`picnicTable`), which are built with it: the sign by the pavement and the round tables and their chairs. Last of the village, so all before it is made in the order it was. */
export function buildPubGarden(ctx: PubGardenContext & { S: VillageShape }, { sign, cloth }: { sign: THREE.Material, cloth: THREE.Material }): void {
  const { S } = ctx;
  if (!S.pub) return;
  const surface = pubGround(S, ctx.heights.heightAt);
  buildPostSign(ctx, S, surface, sign);
  for (const t of roundTables(S.pub)) {
    roundTable(ctx, surface, t.x, t.z, cloth, t.parasol === 'furled');
    for (const c of t.chairs) gardenChair(ctx, surface, c);
  }
}

/** The A-board's two leaves into `g`, whose floor is y = 0, about (x, z) with the ground there from `at`: each a slate in a timber frame, hinged at the top, chalked on its outside, with a chain to stop them. */
export function pubABoard(g: THREE.Object3D, M: VillageMaterials, face: THREE.Material, x: number, z: number, at: SurfaceAt): void {
  const [w, h, rail, lean] = [0.6, 0.98, 0.05, 0.2];
  const top = at(x, z) + h * Math.cos(lean) - 0.004;
  for (const s of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(x, top, z + s * 0.012);
    leaf.rotation.set(-s * lean, 0, 0);
    g.add(leaf);
    // Down from the hinge: y 0 is its top and z its outside, for the back one turned round.
    const face1 = new THREE.Group();
    face1.rotation.y = s > 0 ? 0 : Math.PI;
    leaf.add(face1);
    const reach = (sx: number): number => { // how far down each side of the frame goes to reach the ground
      let long = h;
      for (let k = 0; k < 3; k++) long = (top - at(x + sx * (w / 2 - rail / 2), z + s * (0.012 + Math.sin(lean) * long)) + SUNK) / Math.cos(lean);
      return long;
    };
    for (const sx of [-1, 1]) {
      const long = reach(sx * s);
      put(face1, sawnTimber(rail, long, 0.032, 0.6).translate(sx * (w / 2 - rail / 2), -long / 2, 0.016), M.weathered);
    }
    for (const [y, tall] of [[-rail / 2 - 0.002, rail], [-0.84, rail]]) put(face1, sawnTimber(w - 2 * rail + 0.01, tall, 0.028, 0.6).translate(0, y, 0.016), M.weathered);
    put(face1, new THREE.BoxGeometry(w - 2 * rail + 0.01, 0.78, 0.012).translate(0, -0.435, 0.01), M.weathered); // the slate's back
    put(face1, new THREE.PlaneGeometry(w - 2 * rail, 0.765).translate(0, -0.4335, 0.0195), face);
    for (const hx of [-0.19, 0.19]) put(face1, new THREE.BoxGeometry(0.055, 0.05, 0.005).translate(hx, -0.027, 0.0315), M.iron); // the hinge's leaves
  }
  for (const hx of [-0.19, 0.19]) put(g, new THREE.CylinderGeometry(0.0135, 0.0135, 0.06, 8).rotateZ(Math.PI / 2).translate(x + hx, top - 0.002, z), M.iron);
  const [y, half] = [top - 0.62 * Math.cos(lean), 0.012 + 0.62 * Math.sin(lean)];
  put(g, linkChainGeometry([V(x + w / 2 - rail / 2, y, z - half), V(x + w / 2 - rail / 2, y - 0.045, z), V(x + w / 2 - rail / 2, y, z + half)], { link: 0.03, wire: 0.006 }), M.iron);
}

/** What the pub's board by the door says, chalked anew when the farm's day of the week is another (`setDay`) and only then, the picture before it let go. */
export class PubBoard {
  material: THREE.MeshStandardMaterial;
  weekday = 0;

  /** `random` is the pub's own stream, which the board has always drawn its smudges from, and `material` what the board is drawn in. */
  constructor(random: () => number, material: THREE.MeshStandardMaterial) {
    this.material = material;
    material.map = chalkBoardTexture(random, boardLines(this.weekday));
  }

  setDay(weekday: number): void {
    if (weekday === this.weekday) return;
    const map = chalkBoardTexture(stream(1543, 'pubBoard', weekday), boardLines(weekday)); // (throws for no such day before anything is let go)
    this.material.map?.dispose();
    this.material.map = map;
    this.weekday = weekday;
  }
}
