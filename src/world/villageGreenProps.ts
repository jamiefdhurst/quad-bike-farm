// Nether Thornby's green drawn (#1547), where villageGreen.ts has it: the war memorial, the bench with its plate, the oak's bed, the notice board, the two bins, the posts and their
// chains, and the grass mown inside them. In the street's own materials and one sheet of its own (villageGreenTextures.ts), so the street's merge draws it for a call more. The street's
// three oaks are here too, one tree of the oak kit's in two sizes.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stream } from '../core/random.ts';
import { swayMaterials } from '../effects/windSway.ts';
import { boxCorners } from './farmPlacement.ts';
import { GroundGrid } from './groundTiles.ts';
import { oakBarkMaterial, oakModel } from './kits/oak.ts';
import { BEDDING_INSET, BEDDING_PAGE, treeLeafMaterial } from './kits/nature.ts';
import { binPart, wheelieBinMaterial } from './kits/streetFurniture.ts';
import { layFlags } from './laneGardenProps.ts';
import { worldBox } from './outbuildingProps.ts';
import { litterBin } from './shopFrontProps.ts';
import { onSheet, type Patch } from './shopFrontTextures.ts';
import { BENCH, SLATS } from './streetCastings.ts';
import { stripedLawn } from './streetGardenProps.ts';
import { streetBench } from './villageFurniture.ts';
import { flowerClump } from './villageKit.ts';
import { chainSpans, greenChain, greenLawn, greenSpots, greenWorn, BED, GREEN_SOLID, MEMORIAL, NOTICE_BOARD, PLAQUE, POST } from './villageGreen.ts';
import { CHAIN_PATCH, GREEN_PATCHES, GREEN_SHEET, greenSheetMaterial } from './villageGreenTextures.ts';
import type { VillageContext } from './villageBuildings.ts';

type GreenContext = Pick<VillageContext, 'M' | 'S' | 'root' | 'groups' | 'fixedBox'> & { heights: { heightAt: (x: number, z: number) => number } };
type GroundOf = (x: number, z: number) => number;
type Placed = { x: number, z: number, yaw: number };

const TAU = Math.PI * 2;
/** m over the drawn ground: the mown grass, and the flags the bench is on. */
const LIFT = { lawn: 0.05, flags: 0.032 };
const FLAGS_TOP = LIFT.flags + 0.042; // (layFlags lays them 4 cm over what it is given)

const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
};
/** On the sheet, and too fine for a shadow. */
const flat = (g: THREE.Object3D, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0): THREE.Mesh => {
  const m = put(g, geo, greenSheetMaterial(), x, y, z);
  m.userData.noShadow = true;
  return m;
};

const grounds = new WeakMap<object, GroundOf>();
/** The ground as it is drawn over the green, a metre's triangles, as the feet of what stands on it need. */
function groundOf({ S, heights }: Pick<GreenContext, 'S' | 'heights'>): GroundOf {
  const made = grounds.get(heights);
  if (made) return made;
  const { x, z } = S.v.green;
  const grid = new GroundGrid({ minX: Math.floor(x) - 30, maxX: Math.ceil(x) + 30, minZ: Math.floor(z) - 20, maxZ: Math.ceil(z) + 25 }, heights.heightAt);
  const at: GroundOf = (px, pz) => grid.surfaceAt(px, pz);
  grounds.set(heights, at);
  return at;
}

/** A collider `high` m up from the ground at `p`, turned as it is, its foot under the lowest ground beneath it. */
function solid(ctx: GreenContext, p: Placed, hx: number, hz: number, high: number): void {
  const ground = groundOf(ctx);
  const low = Math.min(ground(p.x, p.z), ...boxCorners(p.x, p.z, hx, hz, p.yaw).map(([x, z]) => ground(x, z))) - 0.05;
  const half = (ground(p.x, p.z) + high - low) / 2;
  ctx.fixedBox(p.x, low + half, p.z, hx, half, hz, p.yaw);
}

/** A group on the green at `p`, turned as it is, `y` its own ground. */
function standing(ctx: GreenContext, name: string, p: Placed): { g: THREE.Group, at: GroundOf } {
  const ground = groundOf(ctx);
  const y = ground(p.x, p.z);
  const g = new THREE.Group();
  g.name = name;
  g.position.set(p.x, y, p.z);
  g.rotation.y = p.yaw;
  ctx.root.add(g);
  ctx.groups.push(g);
  const [c, s] = [Math.cos(p.yaw), Math.sin(p.yaw)];
  return { g, at: (x, z) => ground(p.x + x * c + z * s, p.z - x * s + z * c) - y };
}

// The oaks -------------------------------------------------------------------------------------------------------------------------------------------------------------------

/** How each of the street's oaks is grown, by its place on the list: the green's, old and broad and cut high enough to walk under, then the two between the houses. */
const OAKS = [
  { s: 0.84, bole: 3.1, cards: 1140, shoots: 54, wood: 1, spray: 1.12, girth: 1.5 },
  { s: 0.5, bole: 2.3, cards: 420, shoots: 30, wood: 0, spray: 1.15 },
  { s: 0.5, bole: 2.3, cards: 420, shoots: 30, wood: 0, spray: 1.15 },
];
const SWAY_HEIGHT = 8; // m, as the farm's other trees lean

/**
 * The street's oaks (`layout.village.trees`), all their bark one mesh and all their leaves another. They sway from the group's own foot, which is at the highest of the three's, so no trunk
 * slides on its ground, and are left out of the street's merge (`apart`), which would put that foot at the sea's height.
 */
export function villageOaks({ v: { trees } }: { v: { trees: ReadonlyArray<{ x: number, z: number }> } }, heightAt: GroundOf): THREE.Group {
  const g = new THREE.Group();
  g.name = 'village-oaks';
  g.userData.apart = true;
  const foot = Math.max(...trees.map((t) => heightAt(t.x, t.z)));
  g.position.y = foot;
  const grown = trees.map((t, i) => {
    const { bark, leaves } = oakModel(stream(1547, 'villageOaks', i), OAKS[i % OAKS.length]);
    for (const geo of [bark, leaves]) geo.translate(t.x, heightAt(t.x, t.z) - foot, t.z);
    return { bark, leaves };
  });
  put(g, mergeGeometries(grown.map((o) => o.bark)), oakBarkMaterial()).name = 'villageOakBark';
  put(g, mergeGeometries(grown.map((o) => o.leaves)), treeLeafMaterial('oak')).name = 'villageOakLeaves';
  swayMaterials(g, 'tree', SWAY_HEIGHT);
  return g;
}

/** The low stone edge round the oak, the soil in it and the flowers. */
function buildBed(ctx: GreenContext): void {
  const { bed } = greenSpots(ctx.S);
  const { g, at } = standing(ctx, 'green-bed', { ...bed, yaw: 0 });
  const random = stream(1547, 'greenBed');
  const stones: THREE.BufferGeometry[] = [];
  const n = 19;
  const mid = BED.r - BED.edge / 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const top = BED.h - 0.025 + random() * 0.03;
    const [x, z] = [Math.cos(a) * mid, Math.sin(a) * mid];
    const low = Math.min(at(x * 0.95, z * 0.95), at(x * 1.05, z * 1.05)) - 0.08;
    const stone = worldBox(BED.edge, at(x, z) + top - low, 1, 1);
    const pos = stone.getAttribute('position'); // cut to a wedge, a joint's gap short of the next one
    for (let k = 0; k < pos.count; k++) pos.setZ(k, pos.getZ(k) * (2 * Math.tan(Math.PI / n) * (mid + pos.getX(k)) - 0.014));
    stone.computeVertexNormals();
    stones.push(stone.translate(mid + (random() - 0.5) * 0.02, (at(x, z) + top + low) / 2, 0).rotateY(-a));
  }
  put(g, mergeGeometries(stones), ctx.M.stone).name = 'bedEdge';
  // The soil, a little heaped to the trunk, in rings; its picture is mirrored spoke by spoke, so it meets itself all the way round.
  const [u0, u1] = [BEDDING_PAGE.soil[0] + BEDDING_INSET, BEDDING_PAGE.soil[1] - BEDDING_INSET];
  const pos: number[] = [];
  const uv: number[] = [];
  const spokes = 16;
  const rings = [0.45, 1.1, BED.r - BED.edge * 0.6];
  const point = (k: number, r: number): void => {
    const a = (k / spokes) * TAU;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    pos.push(x, at(x, z) + 0.13 + 0.07 * (1 - r / BED.r), z);
    uv.push(k % 2 ? u1 : u0, 0.05 + 0.3 * r);
  };
  for (let k = 0; k < spokes; k++) for (let i = 0; i + 1 < rings.length; i++) for (const [q, r] of [[k, i], [k + 1, i], [k, i + 1], [k + 1, i], [k + 1, i + 1], [k, i + 1]]) point(q, rings[r]);
  const soil = new THREE.BufferGeometry();
  soil.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  soil.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  soil.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0.9), 3));
  soil.computeVertexNormals();
  const clumps = Array.from({ length: 12 }, (_, i) => {
    const a = ((i + (random() - 0.5) * 0.4) / 12) * TAU;
    const r = 1.42 + random() * 0.06;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    return flowerClump(random, { r: 0.23, index: i, trails: false, size: 1.2 }).rotateY(random() * TAU).translate(x, at(x, z) + 0.145, z);
  });
  for (let i = 0; i < 9; i++) { // and a row of taller ones behind, between those
    const a = ((i + 0.5 + (random() - 0.5) * 0.3) / 9) * TAU;
    const r = 1.02 + random() * 0.08;
    clumps.push(flowerClump(random, { r: 0.24, index: i + 2, trails: false, size: 1.55 }).rotateY(random() * TAU).translate(Math.cos(a) * r, at(Math.cos(a) * r, Math.sin(a) * r) + 0.15, Math.sin(a) * r));
  }
  put(g, mergeGeometries([soil, ...clumps]), ctx.M.bedding).name = 'bedFlowers';
  solid(ctx, { ...bed, yaw: 0 }, GREEN_SOLID.bed, GREEN_SOLID.bed, BED.h);
}

// The memorial ---------------------------------------------------------------------------------------------------------------------------------------------------------------

/** A block with `sides` flat sides, `r0` from its middle to them at the foot and `r1` at the head, from `y0` to `y1`, a flat to the front, its stone a metre a tile. */
function facets(sides: number, r0: number, r1: number, y0: number, y1: number, top = true): THREE.BufferGeometry {
  const out = 1 / Math.cos(Math.PI / sides);
  const around: THREE.Vector3[][] = [[r0, y0], [r1, y1]].map(([r, y]) => Array.from({ length: sides + 1 }, (_, i) => {
    const a = ((i + 0.5) / sides) * TAU;
    return new THREE.Vector3(Math.sin(a) * r * out, y, Math.cos(a) * r * out);
  }));
  const pos: number[] = [];
  const uv: number[] = [];
  const corner = (p: THREE.Vector3, u: number, v: number): void => { pos.push(p.x, p.y, p.z); uv.push(u, v); };
  for (let i = 0; i < sides; i++) {
    const [a, b, c, d] = [around[0][i], around[0][i + 1], around[1][i + 1], around[1][i]];
    const [w, w1, from, slant] = [a.distanceTo(b), d.distanceTo(c), i * 0.37, Math.hypot(y1 - y0, r1 - r0)];
    const q = [[a, from, y0], [b, from + w, y0], [c, from + (w + w1) / 2, y0 + slant], [d, from + (w - w1) / 2, y0 + slant]] as const;
    for (const k of [0, 1, 2, 0, 2, 3]) corner(...q[k]);
    if (top) for (const p of [d, c, new THREE.Vector3(0, y1, 0)]) corner(p, p.x, p.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** The cross's outline, its arms and its head splayed a little to their ends: up the right side from its foot, and down the left. */
function crossOutline(): THREE.Shape {
  const { from, top, arm, arms } = MEMORIAL.cross;
  const [w, end, half] = [0.085, 0.115, 0.08]; // half its width at the middle and at an end, and half an arm's depth there
  const foot = MEMORIAL.shaft.head - 0.035;
  const right: Array<[number, number]> = [[foot, from], [w, arms - half - 0.04], [w + 0.035, arms - half], [arm, arms - end], [arm, arms + end], [w + 0.035, arms + half], [w, arms + half + 0.04], [end, top]];
  return new THREE.Shape([...right, ...right.map(([x, y]): [number, number] => [-x, y]).reverse()].map(([x, y]) => new THREE.Vector2(x, y)));
}

/** The memorial's stone, standing on y 0 and facing +z: its steps, its plinth and shaft, and its cross. Its names, railing and wreath are #716's. */
export function memorialGeometry(): THREE.BufferGeometry[] {
  const { steps, plinth, shaft, cross } = MEMORIAL;
  const [foot, parts, top]: THREE.BufferGeometry[][] = [[], [], []];
  let y = 0;
  for (const [i, { r, h }] of steps.entries()) {
    const ease = 0.025; // each step's edge, worn off
    foot.push(facets(8, r, r, i ? y - 0.02 : -0.35, y + h - ease, false), facets(8, r, r - ease, y + h - ease, y + h));
    y += h;
  }
  const { half, h } = plinth;
  const waist = half - 0.07;
  parts.push(
    facets(4, half, half, y - 0.02, y + 0.12, false), facets(4, half, waist, y + 0.12, y + 0.18, false), // a base mould, the die, and a cap thrown out over it and sloped up to the shaft
    facets(4, waist, waist - 0.015, y + 0.18, y + h - 0.13, false), facets(4, waist - 0.015, half - 0.01, y + h - 0.13, y + h - 0.07, false), facets(4, half - 0.01, half - 0.01, y + h - 0.07, y + h, false),
    facets(4, half - 0.01, shaft.foot + 0.03, y + h, shaft.from),
    facets(8, shaft.foot, shaft.head, shaft.from - 0.03, shaft.to - 0.05, false),
    facets(8, shaft.head, shaft.head + 0.045, shaft.to - 0.15, shaft.to - 0.09, false), facets(8, shaft.head + 0.045, shaft.head + 0.045, shaft.to - 0.09, shaft.to - 0.04, false), facets(8, shaft.head + 0.045, shaft.head - 0.02, shaft.to - 0.04, shaft.to + 0.02),
  );
  for (let i = 0; i < 4; i++) { // a raised frame round each face of the die: #716's names go in it
    const [w, h0, h1, rail] = [waist - 0.055, y + 0.23, y + plinth.h - 0.18, 0.045];
    const bar = (bw: number, bh: number, x: number, by: number): void => void parts.push(worldBox(bw, bh, 0.04, 1).translate(x, by, waist - 0.008).rotateY((i * Math.PI) / 2));
    for (const by of [h0 + rail / 2, h1 - rail / 2]) bar(w * 2, rail, 0, by);
    for (const s of [-1, 1]) bar(rail, h1 - h0 - rail * 2, s * (w - rail / 2), (h0 + h1) / 2);
  }
  for (const s of [-1, 1]) top.push(facets(8, 0.075, 0.055, 0, 0.022).rotateX((s * Math.PI) / 2).translate(0, cross.arms, s * (cross.thick / 2 - 0.004))); // a boss where the arms cross
  parts.push(facets(8, shaft.foot + 0.035, shaft.foot + 0.005, shaft.from - 0.02, shaft.from + 0.07, false)); // the shaft's foot mould
  const bevel = 0.02;
  const head = new THREE.ExtrudeGeometry(crossOutline(), { depth: cross.thick - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1 });
  top.push(head.translate(0, 0, -(cross.thick - bevel * 2) / 2));
  return [foot, parts, top].map((list) => mergeGeometries(list.map((p) => (p.index ? p.toNonIndexed() : p))));
}

/** The joints between the steps' stones: a dark line up each side's middle and in over the tread to the step above, 8 mm wide and a hair proud of the stone. */
function stepJoints(): THREE.BufferGeometry {
  const { steps, plinth } = MEMORIAL;
  const lines: THREE.BufferGeometry[] = [];
  let y = 0;
  steps.forEach(({ r, h }, i) => {
    const inner = steps[i + 1]?.r ?? plinth.half;
    for (let k = 0; k < 8; k++) {
      const [side, a] = [((k % 3) - 1) * r * 0.16, (k / 8) * TAU]; // not all at a side's middle, as a mason breaks them
      const riser = new THREE.PlaneGeometry(0.008, h - 0.03).translate(side, y + (h - 0.03) / 2, r + 0.003);
      const tread = new THREE.PlaneGeometry(0.008, r - inner - 0.03).rotateX(-Math.PI / 2).translate(side, y + h + 0.003, (r + inner) / 2 - 0.015);
      lines.push(riser.rotateY(a), tread.rotateY(a));
    }
    y += h;
  });
  return mergeGeometries(lines);
}

/** The war memorial, on its steps by the street. */
export function buildMemorial(ctx: GreenContext): void {
  const { memorial } = greenSpots(ctx.S);
  const { g } = standing(ctx, 'memorial', memorial);
  for (const geo of memorialGeometry()) put(g, geo, ctx.M.dressed);
  put(g, stepJoints(), ctx.M.lead);
  const high = MEMORIAL.steps.reduce((n, s) => n + s.h, 0);
  solid(ctx, memorial, GREEN_SOLID.steps, GREEN_SOLID.steps, high);
}

// The bench ------------------------------------------------------------------------------------------------------------------------------------------------------------------

/** `geo`'s uvs, 0 to 1 over each face, laid on `patch`. */
function onPatch(geo: THREE.BufferGeometry, patch: Patch): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...onSheet(patch, GREEN_SHEET, uv.getX(i), uv.getY(i)));
  return geo;
}

/** The engraved plate on the bench's top back slat, in the bench's own frame: its back let a hair into the wood, so it is screwed flat to it however the bench leans. */
function plaque(): THREE.Mesh {
  const slat = SLATS[SLATS.length - 1];
  const [c, s] = [Math.cos(slat.lean), Math.sin(slat.lean)];
  const out = new THREE.Vector3(0, c, -s); // the way the slat's face looks
  const up = new THREE.Vector3(0, -s, -c);
  const { w, h, thick } = PLAQUE;
  const box = new THREE.BoxGeometry(w, h, thick).toNonIndexed();
  const uv = box.getAttribute('uv');
  const normal = box.getAttribute('normal');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...onSheet(normal.getZ(i) > 0.5 ? GREEN_PATCHES.plaque : GREEN_PATCHES.brass, GREEN_SHEET, uv.getX(i), uv.getY(i)));
  const m = new THREE.Mesh(box, greenSheetMaterial());
  m.name = 'benchPlaque';
  m.userData.noShadow = true;
  const at = new THREE.Vector3(0, slat.y, slat.z).addScaledVector(out, BENCH.slat / 2 + thick / 2 - 0.001);
  m.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), up, out).setPosition(at));
  m.updateMatrix();
  return m;
}

/** The bench on its flags, its plate on its back rail. */
export function buildGreenBench(ctx: GreenContext): void {
  const { bench } = greenSpots(ctx.S);
  const ground = groundOf(ctx);
  streetBench({ ...ctx, heights: { heightAt: ground } }, bench, bench.yaw, FLAGS_TOP).add(plaque());
  const { g, at } = standing(ctx, 'green-flags', bench);
  const { flags } = layFlags({ r: { minX: -1.16, maxX: 1.16, minZ: -0.52, maxZ: 0.98 } }, (x, z) => at(x, z) + LIFT.flags);
  put(g, mergeGeometries(flags), ctx.M.paving).userData.noShadow = true;
}

// Round it -------------------------------------------------------------------------------------------------------------------------------------------------------------------

/** The line a chain hangs in from post to post: on the ground's own height at each end, in the middle of each post. */
export function chainLine({ a, b }: { a: { x: number, z: number }, b: { x: number, z: number } }, ground: GroundOf): THREE.Vector3[] {
  const [from, to] = [a, b].map((p) => new THREE.Vector3(p.x, ground(p.x, p.z) + POST.eye, p.z));
  const n = Math.round(from.distanceTo(to) / CHAIN_PATCH.long);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const p = from.clone().lerp(to, t);
    p.y -= POST.sag * 4 * t * (1 - t);
    return p;
  });
}

/** A chain: two ribbons crossed along its line, the links from the side on one and from over them on the other. */
function chainGeometry(line: THREE.Vector3[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const half = (CHAIN_PATCH.long * GREEN_PATCHES.side.h) / GREEN_PATCHES.side.w / 2;
  const along = line[line.length - 1].clone().sub(line[0]).setY(0).normalize();
  const flatWay = new THREE.Vector3(-along.z, 0, along.x);
  const across = (i: number, over: boolean): THREE.Vector3 => {
    if (over) return flatWay;
    const way = line[Math.min(line.length - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize();
    return new THREE.Vector3().crossVectors(flatWay, way).normalize();
  };
  for (const [patch, over] of [[GREEN_PATCHES.side, false], [GREEN_PATCHES.over, true]] as const) {
    for (let i = 0; i + 1 < line.length; i++) {
      const at = (k: number, s: number): readonly [THREE.Vector3, number, number] => [line[k].clone().addScaledVector(across(k, over), s * half), k - i, (s + 1) / 2];
      const q = [at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1)];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [p, u, v] = q[k];
        pos.push(p.x, p.y, p.z);
        uv.push(...onSheet(patch, GREEN_SHEET, u, v));
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** The white posts, each square to its chain with a pointed head, and the chains between them. */
function buildChain(ctx: GreenContext): void {
  const ground = groundOf(ctx);
  const g = new THREE.Group(); // the chains are laid in the world's own metres
  g.name = 'green-posts';
  ctx.root.add(g);
  ctx.groups.push(g);
  const spans = chainSpans(ctx.S);
  const half = POST.side / 2;
  const posts = greenChain(ctx.S).flatMap((line) => line.map((p) => {
    const span = spans.find((s) => s.a === p || s.b === p) ?? spans.find((s) => Math.hypot(s.a.x - p.x, s.a.z - p.z) < 1e-6 || Math.hypot(s.b.x - p.x, s.b.z - p.z) < 1e-6);
    const parts = [
      facets(4, half, half, -0.12, POST.h - 0.075, false), facets(4, half + 0.012, half + 0.012, POST.h - 0.075, POST.h - 0.05), facets(4, half + 0.012, 0.004, POST.h - 0.05, POST.h),
    ];
    return mergeGeometries(parts).rotateY(span?.yaw ?? 0).translate(p.x, ground(p.x, p.z), p.z);
  }));
  put(g, mergeGeometries(posts), ctx.M.paint);
  flat(g, mergeGeometries(spans.map((s) => chainGeometry(chainLine(s, ground))))).name = 'greenChain';
  for (const s of spans) solid(ctx, s, s.half, GREEN_SOLID.chain, POST.h);
}

/** The parish's notice board: a framed board on two posts under a little boarded roof, its papers to the pavement. */
function buildNoticeBoard(ctx: GreenContext): void {
  const { board } = greenSpots(ctx.S);
  const { M } = ctx;
  const { g } = standing(ctx, 'green-notices', board);
  const { w, h, mid, posts, post, ridge } = NOTICE_BOARD;
  const eaves = mid + h / 2 + 0.11;
  for (const s of [-1, 1]) put(g, worldBox(post, eaves + 0.2, post, 0.6), M.timber, s * posts, eaves / 2 - 0.06, 0);
  put(g, worldBox(posts * 2 - post + 0.02, h + 0.1, 0.036, 0.6), M.weathered, 0, mid, -0.016);
  for (const s of [-1, 1]) {
    put(g, worldBox(posts * 2 - post + 0.02, 0.07, 0.066, 0.6), M.timber, 0, mid + s * (h / 2 + 0.03), 0.006);
    put(g, worldBox(0.05, h, 0.056, 0.6), M.timber, s * (w / 2 + 0.018), mid, 0.006);
  }
  flat(g, onPatch(new THREE.PlaneGeometry(w, h), GREEN_PATCHES.papers), 0, mid, 0.0055).name = 'greenPapers';
  // The roof: two boards a side, lapped, meeting in a ridge board, on a gable piece over each post.
  const rise = ridge - eaves;
  const out = 0.27;
  const pitch = Math.atan2(rise, out);
  const slope = Math.hypot(rise, out);
  for (const s of [-1, 1]) {
    for (const [k, t] of [0.26, 0.74].entries()) {
      const b = put(g, worldBox(posts * 2 + 0.42 + k * 0.012, 0.022, slope * 0.54 + 0.02, 0.6), M.timber, 0, ridge - rise * t + 0.012 - k * 0.012, s * out * t);
      b.rotation.x = s * pitch;
    }
    const gable = new THREE.Shape([new THREE.Vector2(-out * 0.94, 0), new THREE.Vector2(out * 0.94, 0), new THREE.Vector2(0, rise * 0.94)]);
    put(g, new THREE.ExtrudeGeometry(gable, { depth: 0.04, bevelEnabled: false }).rotateY(Math.PI / 2), M.timber, s * (posts + 0.02) - 0.02, eaves + 0.012, 0);
  }
  put(g, worldBox(posts * 2 + 0.46, 0.05, 0.06, 0.6), M.timber, 0, ridge + 0.02, 0);
  solid(ctx, board, GREEN_SOLID.board[0], GREEN_SOLID.board[1], ridge);
}

const RED = new THREE.Color('#a9191f').toArray();
const DARK = new THREE.Color('#571014').toArray();

/** The parish's dog bin: a red box with a sloped lid and its flap's pull, strapped to a galvanised post, its label to the pavement. */
function buildDogBin(ctx: GreenContext): void {
  const { dogBin } = greenSpots(ctx.S);
  const { g } = standing(ctx, 'green-dog-bin', dogBin);
  put(g, new THREE.CylinderGeometry(0.028, 0.028, 1.5, 8), ctx.M.lead, 0, 0.61, -0.12);
  const body = (w: number, h: number, d: number, by: number, bz: number, lean = 0, colour = RED): THREE.BufferGeometry => binPart(new THREE.BoxGeometry(w, h, d).rotateX(lean).translate(0, by, bz), [colour[0], colour[1], colour[2]]);
  const plastic = [
    body(0.32, 0.46, 0.22, 0.86, 0.02), body(0.35, 0.05, 0.25, 1.085, 0.02), body(0.34, 0.035, 0.27, 1.145, 0.025, 0.28), body(0.28, 0.075, 0.21, 1.115, 0.012, 0, DARK), // the lid stands a little open on its hood
    body(0.12, 0.02, 0.035, 1.108, 0.165, 0, DARK), body(0.335, 0.03, 0.235, 0.655, 0.02), body(0.07, 0.03, 0.03, 0.75, -0.1, 0, DARK), body(0.07, 0.03, 0.03, 1.0, -0.1, 0, DARK),
  ];
  put(g, mergeGeometries(plastic), wheelieBinMaterial()).name = 'dogBinBody';
  flat(g, onPatch(new THREE.PlaneGeometry(0.265, 0.345), GREEN_PATCHES.dog), 0, 0.872, 0.1335);
  solid(ctx, dogBin, GREEN_SOLID.dogBin, GREEN_SOLID.dogBin, 1.2);
}

/** m: the grid the mown grass is laid on, coarse where it is all one and fine where it is worn; how wide a mower's stripe is, and how much darker every other one is. */
const LAWN = { coarse: 1.5, fine: 0.45, stripe: 1.5, darker: 0.93 };
/** What the trodden grass is tinted to, over the lawn's own green. */
const WORN = [1.95, 1.04, 1.15] as const;

/** The mown grass inside the chains, in the street gardens' own, its worn ways in its vertices' colours. */
function buildLawn(ctx: GreenContext): void {
  const { S } = ctx;
  const ground = groundOf(ctx);
  const lawn = greenLawn(S);
  const worn = greenWorn(S);
  const gr = S.v.green;
  const steps = (from: number, to: number, fine: readonly [number, number]): number[] => {
    const out = [from];
    for (let v = from; v < to - 1e-6;) out.push(v = Math.min(to, v + (v >= fine[0] - 1e-6 && v < fine[1] ? LAWN.fine : LAWN.coarse)));
    return out;
  };
  const [w0, w1] = lawn.ends(1);
  const us = steps(0, w1 - w0, [gr.x - 10.5 - w0, gr.x + 7 - w0]).map((v) => v / (w1 - w0));
  const deep = lawn.to(gr.x) - lawn.from(gr.x);
  const vs = steps(0, deep, [deep - 13.5, deep]).map((v) => v / deep);
  const pos: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  const at = (u: number, v: number): readonly [number, number] => {
    const [x0, x1] = lawn.ends(v);
    const x = x0 + (x1 - x0) * u;
    return [x, lawn.from(x) + (lawn.to(x) - lawn.from(x)) * v];
  };
  const corner = ([x, z]: readonly [number, number], shade: number, down = 0): void => {
    const k = worn(x, z);
    pos.push(x, ground(x, z) + LIFT.lawn - down, z);
    uv.push(x, z);
    for (const c of WORN) colour.push(shade * (1 + (c - 1) * k));
  };
  const quad = (c: ReadonlyArray<readonly [number, number]>, shade: number, down: readonly number[] = [0, 0, 0, 0]): void => { for (const i of [0, 1, 2, 0, 2, 3]) corner(c[i], shade, down[i]); };
  const out = ([x, z]: readonly [number, number], dx: number, dz: number): readonly [number, number] => [x + dx, z + dz];
  const slope = [0, 0, 0.12, 0.12]; // at its sides and its back it runs down into the rougher grass over 30 cm
  for (let i = 0; i + 1 < us.length; i++) {
    for (let k = 0; k + 1 < vs.length; k++) {
      const [a, b, c, d] = [at(us[i], vs[k]), at(us[i], vs[k + 1]), at(us[i + 1], vs[k + 1]), at(us[i + 1], vs[k])];
      const shade = Math.floor((a[0] + c[0]) / 2 / LAWN.stripe) % 2 ? LAWN.darker : 1;
      quad([a, b, c, d], shade);
      if (k === 0) quad([a, d, out(d, 0, -0.3), out(a, 0, -0.3)], shade, slope);
      if (i === 0) quad([b, a, out(a, -0.3, 0), out(b, -0.3, 0)], shade, slope);
      if (i + 2 === us.length) quad([d, c, out(c, 0.3, 0), out(d, 0.3, 0)], shade, slope);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geo.computeVertexNormals();
  const g = new THREE.Group();
  g.name = 'green-lawn';
  ctx.root.add(g);
  ctx.groups.push(g);
  put(g, geo, stripedLawn()).userData.noShadow = true;
}

/** All of the green but its bench, its memorial and its oak, which stand in the street's order: last of the village, so all before it is made as it was. `goods` is the shop's sheet, which its litter bin is painted on. */
export function buildGreen(ctx: GreenContext, { goods }: { goods: THREE.Material }): void {
  const { memorial, litterBin: bin } = greenSpots(ctx.S);
  solid(ctx, memorial, GREEN_SOLID.plinth, GREEN_SOLID.plinth, MEMORIAL.cross.top);
  buildBed(ctx);
  solid(ctx, { ...greenSpots(ctx.S).bed, yaw: 0 }, GREEN_SOLID.trunk, GREEN_SOLID.trunk, 2.9); // as stout as it is now: the one in the street's order is the old tree's
  buildNoticeBoard(ctx);
  const { g, at } = standing(ctx, 'green-litter-bin', bin);
  litterBin(g, ctx.M, goods, at);
  solid(ctx, bin, GREEN_SOLID.litterBin, GREEN_SOLID.litterBin, 1);
  buildDogBin(ctx);
  buildChain(ctx);
  buildLawn(ctx);
}
